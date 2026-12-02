import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Check,
  ChevronDown,
  Lock,
  Monitor,
  Power,
  Radio,
  Send,
  ShieldBan,
  Smartphone,
  Volume2,
  Wifi,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { heyoApi } from '../services/heyoApi';
import {
  detectDeviceCategory,
  getOneShotHashedProximityCell,
  hashVenueBeacon,
} from '../utils/proximity';
import { ProfileCard } from '../components/ProfileCard';
import { Alert, Button, Card, StatusBadge } from '../components/UI';

export function PopPage() {
  const {
    profile,
    updateProfile,
    refreshPop,
    simulatePopPing,
    setPopPopupOpen,
    setPopPillDismissed,
    popChimeEnabled,
    setPopChimeEnabled,
    notify,
  } = useAuth();
  const [popState, setPopState] = useState(null);
  const [zone, setZone] = useState('Within ~10m (Nearby)');
  const [proximityMode, setProximityMode] = useState('demo');
  const [beaconName, setBeaconName] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [notifStatus, setNotifStatus] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [icebreaker, setIcebreaker] = useState('');
  const [busy, setBusy] = useState(false);

  const loadPop = useCallback(async () => {
    try {
      const state = await heyoApi.getPopState();
      setPopState(state);
      await refreshPop();
    } catch (err) {
      notify(err.message, 'error');
    }
  }, [notify, refreshPop]);

  useEffect(() => {
    loadPop();
  }, [loadPop]);

  const handleSetVisibility = async (enable) => {
    setBusy(true);
    try {
      let proximityHash = 'global-demo-space';
      let resolvedZone = zone;

      if (enable) {
        if (proximityMode === 'oneshot-10m') {
          const cell = await getOneShotHashedProximityCell();
          proximityHash = cell.hash;
          resolvedZone = `Within ~${Math.max(10, Math.min(20, cell.accuracyMeters))}m`;
        } else if (proximityMode === 'beacon') {
          if (!beaconName.trim()) {
            throw new Error('Enter a Space Code first, or switch to Open Space.');
          }
          proximityHash = await hashVenueBeacon(beaconName);
          resolvedZone = `Space: ${beaconName.trim()}`;
        }
      }

      const updated = await heyoApi.setPopVisibility(enable, {
        proximityZone: resolvedZone,
        proximityHash,
        deviceType: detectDeviceCategory(),
      });
      await updateProfile({ pop_enabled: enable });
      setPopState(updated);
      await refreshPop();
      if (enable) {
        setPopPillDismissed(false);
      } else {
        setPopPopupOpen(false);
      }
      notify(enable ? 'POP is now ON.' : 'POP is now OFF.');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleEnableNotifications = async () => {
    if (typeof Notification === 'undefined') {
      return notify('Browser notifications are not supported here.', 'error');
    }
    const perm = await Notification.requestPermission();
    setNotifStatus(perm);
    if (perm === 'granted') {
      notify('Browser POP alerts enabled!');
    } else {
      notify('Notification permission not granted.', 'error');
    }
  };

  const handleSendHello = async (toUserId) => {
    setBusy(true);
    try {
      await heyoApi.sendPopRequest({
        toUserId,
        icebreaker: icebreaker || 'Hey! Open to sharing our intro cards?',
      });
      setIcebreaker('');
      await loadPop();
      notify('Hello sent! Nothing is shared unless they accept.');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRespond = async (requestId, accept) => {
    setBusy(true);
    try {
      await heyoApi.respondPopRequest({ requestId, accept });
      await loadPop();
      notify(accept ? 'Connected! Shared POP card unlocked.' : 'Declined quietly.');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleBlock = async (targetUserId) => {
    try {
      await heyoApi.blockUser(targetUserId);
      await loadPop();
      notify('User blocked and hidden.');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const isVisible = Boolean(popState?.pop_enabled);

  return (
    <div className="heyo-container py-8 sm:py-12 max-w-4xl space-y-6">
      {/* Simple Header + Two Clear ON / OFF Buttons */}
      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-3xl font-bold text-heyo-ink">HEYO POP</h1>
            <StatusBadge tone={isVisible ? 'sage' : 'neutral'}>
              <Radio className="h-3.5 w-3.5" />
              {isVisible ? 'POP is ON' : 'POP is OFF'}
            </StatusBadge>
          </div>
          <p className="text-sm text-heyo-muted">
            {isVisible
              ? `Visible as "${popState?.my_session?.ephemeral_alias || 'Ephemeral Alias'}" (~10m internet discovery).`
              : 'Turn POP ON to see opted-in people nearby. Turn OFF anytime to disappear immediately.'}
          </p>
        </div>

        {/* Two explicit working buttons: ON and OFF */}
        <div className="flex flex-wrap items-center gap-2.5" role="group" aria-label="POP visibility switch">
          <Button
            variant={isVisible ? 'sage' : 'outline'}
            onClick={() => handleSetVisibility(true)}
            disabled={busy || popState?.global_enabled === false}
            aria-pressed={isVisible}
          >
            <Power className="h-4 w-4" />
            POP ON
          </Button>
          <Button
            variant={!isVisible ? 'danger' : 'outline'}
            onClick={() => handleSetVisibility(false)}
            disabled={busy}
            aria-pressed={!isVisible}
          >
            <Power className="h-4 w-4" />
            POP OFF
          </Button>
        </div>
      </Card>

      {popState?.global_enabled === false && (
        <Alert type="error" title="HEYO POP is temporarily paused platform-wide">
          Administrators have paused POP discovery. HEYO QR remains available.
        </Alert>
      )}

      {/* Quick Popup Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {isVisible && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setPopPillDismissed(false);
                setPopPopupOpen(true);
              }}
            >
              Open Floating Popup
            </Button>
          )}
          {heyoApi.mode === 'local-demo' && (
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                setBusy(true);
                try {
                  const updated = await simulatePopPing();
                  setPopState(updated);
                  notify('Incoming POP hello simulated!');
                } catch (err) {
                  notify(err.message, 'error');
                } finally {
                  setBusy(false);
                }
              }}
              disabled={busy || popState?.global_enabled === false}
            >
              Test Incoming Popup
            </Button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-heyo-muted hover:text-heyo-ink"
        >
          <span>{showAdvanced ? 'Hide extra options' : 'More options & how it works'}</span>
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showAdvanced ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {/* Collapsible Simple Options */}
      {showAdvanced && (
        <Card className="bg-heyo-sand/40 space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <span className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Proximity Mode (No Bluetooth Needed)
              </span>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'demo', label: 'Open Space' },
                  { id: 'beacon', label: 'Space Code' },
                  { id: 'oneshot-10m', label: '~10m Hash' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setProximityMode(m.id)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                      proximityMode === m.id
                        ? 'border-heyo-coral bg-heyo-coralSoft text-heyo-coralHover'
                        : 'border-heyo-border bg-heyo-surface text-heyo-muted'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              {proximityMode === 'beacon' && (
                <input
                  type="text"
                  maxLength={40}
                  value={beaconName}
                  onChange={(e) => setBeaconName(e.target.value)}
                  placeholder="Room or cafe code (e.g. Cafe-1)"
                  className="w-full rounded-xl border border-heyo-border bg-heyo-surface px-3 py-2 text-xs"
                />
              )}
              {proximityMode !== 'beacon' && (
                <input
                  type="text"
                  maxLength={50}
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                  placeholder="Optional venue label"
                  className="w-full rounded-xl border border-heyo-border bg-heyo-surface px-3 py-2 text-xs"
                />
              )}
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Popup Alerts & Privacy Note
              </span>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant={popChimeEnabled ? 'secondary' : 'outline'}
                  size="sm"
                  onClick={() => setPopChimeEnabled((v) => !v)}
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Chime: {popChimeEnabled ? 'ON' : 'Muted'}
                </Button>
                {notifStatus !== 'unsupported' && (
                  <Button
                    variant={notifStatus === 'granted' ? 'sage' : 'outline'}
                    size="sm"
                    onClick={handleEnableNotifications}
                  >
                    <Bell className="h-3.5 w-3.5" />
                    {notifStatus === 'granted' ? 'Browser Alerts ON' : 'Browser Alerts'}
                  </Button>
                )}
              </div>
              <p className="text-[11px] leading-relaxed text-heyo-muted">
                <Wifi className="inline h-3 w-3 mr-1 text-heyo-sage" />
                Works over the internet across smartphones & PCs with HEYO open. Nothing is shared until both people say yes.
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* Incoming Mutual Consent Requests */}
      {popState?.incoming_requests?.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-display text-xl font-bold text-heyo-ink">
            Incoming Hellos ({popState.incoming_requests.length})
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {popState.incoming_requests.map((req) => (
              <Card key={req.id} className="border-heyo-amber bg-heyo-amberSoft/35 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-heyo-ink">{req.from_alias}</p>
                    <p className="text-xs text-heyo-muted">{req.proximity_zone}</p>
                  </div>
                  <StatusBadge tone="amber">Consent needed</StatusBadge>
                </div>
                {req.icebreaker && (
                  <p className="rounded-xl bg-heyo-surface p-3 text-sm text-heyo-ink border border-heyo-border">
                    “{req.icebreaker}”
                  </p>
                )}
                <div className="flex gap-2">
                  <Button
                    variant="sage"
                    size="sm"
                    onClick={() => handleRespond(req.id, true)}
                    disabled={busy}
                  >
                    <Check className="h-4 w-4" /> Accept & Share
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleRespond(req.id, false)}
                    disabled={busy}
                  >
                    <X className="h-4 w-4" /> Decline
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Nearby Opted-in Discovery */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold text-heyo-ink">
            Nearby People (~10m)
          </h2>
          {isVisible && (
            <input
              type="text"
              maxLength={140}
              value={icebreaker}
              onChange={(e) => setIcebreaker(e.target.value)}
              placeholder="Optional short note when saying hello..."
              className="w-full sm:w-72 rounded-2xl border border-heyo-border bg-heyo-surface px-4 py-2 text-xs focus:border-heyo-coral focus:outline-none"
            />
          )}
        </div>

        {!isVisible ? (
          <Card className="text-center py-10 space-y-3">
            <Lock className="mx-auto h-7 w-7 text-heyo-muted" />
            <p className="text-sm font-medium text-heyo-ink">POP is currently OFF</p>
            <p className="text-xs text-heyo-muted max-w-md mx-auto">
              Click <strong>POP ON</strong> above when you want to see and connect with nearby opted-in users.
            </p>
          </Card>
        ) : popState?.nearby?.length === 0 ? (
          <Card className="text-center py-10 space-y-2">
            <p className="text-sm font-medium text-heyo-ink">No opted-in people nearby right now</p>
            <p className="text-xs text-heyo-muted">
              Check back in a moment, or use HEYO QR to introduce yourself directly.
            </p>
          </Card>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {popState.nearby.map((peer) => (
              <div key={peer.session_id} className="space-y-3">
                {peer.handshake_status === 'accepted' && peer.revealed_profile ? (
                  <ProfileCard
                    profile={peer.revealed_profile}
                    channelBadge="POP Mutual Consent"
                    footerSlot={
                      <div className="flex justify-end">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleBlock(peer.user_id)}
                        >
                          <ShieldBan className="h-3.5 w-3.5" /> Block
                        </Button>
                      </div>
                    }
                  />
                ) : (
                  <Card className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-1.5">
                          {peer.device_type === 'Desktop PC' ? (
                            <Monitor className="h-4 w-4 text-heyo-muted" />
                          ) : (
                            <Smartphone className="h-4 w-4 text-heyo-muted" />
                          )}
                          <p className="font-display text-lg font-bold text-heyo-ink">
                            {peer.ephemeral_alias}
                          </p>
                        </div>
                        <p className="text-xs text-heyo-muted">
                          {peer.device_type || 'Smartphone'} · {peer.proximity_zone}
                        </p>
                      </div>
                      <StatusBadge tone={peer.handshake_status === 'pending' ? 'amber' : 'neutral'}>
                        {peer.handshake_status === 'pending' ? 'Waiting' : 'Hidden'}
                      </StatusBadge>
                    </div>

                    {peer.shared_topics?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {peer.shared_topics.map((topic) => (
                          <span
                            key={topic}
                            className="rounded-full bg-heyo-sand px-3 py-1 text-xs font-medium text-heyo-ink"
                          >
                            {topic}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-heyo-border">
                      {peer.handshake_status === 'pending' ? (
                        <span className="text-xs text-heyo-muted">
                          Waiting for mutual consent...
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() => handleSendHello(peer.user_id)}
                          disabled={busy}
                        >
                          <Send className="h-3.5 w-3.5" /> Say hello
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleBlock(peer.user_id)}
                        aria-label="Block nearby user"
                      >
                        <ShieldBan className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </Card>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
