import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Bluetooth,
  Check,
  Info,
  Lock,
  MapPin,
  Monitor,
  Radio,
  Send,
  ShieldBan,
  ShieldCheck,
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
  const [zone, setZone] = useState('Within ~8m (Cafe / Meetup)');
  const [proximityMode, setProximityMode] = useState('demo'); // 'demo' | 'beacon' | 'oneshot-10m'
  const [beaconName, setBeaconName] = useState('');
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

  const handleToggleVisibility = async () => {
    setBusy(true);
    try {
      const next = !profile?.pop_enabled;
      let proximityHash = 'global-demo-space';
      let resolvedZone = zone;

      if (next) {
        if (proximityMode === 'oneshot-10m') {
          const cell = await getOneShotHashedProximityCell();
          proximityHash = cell.hash;
          resolvedZone = `Within ~${Math.max(10, Math.min(20, cell.accuracyMeters))}m (Hashed Grid)`;
        } else if (proximityMode === 'beacon') {
          if (!beaconName.trim()) {
            throw new Error('Enter a shared Space / Venue Beacon name (e.g. "BlueCafe-Floor1").');
          }
          proximityHash = await hashVenueBeacon(beaconName);
          resolvedZone = `Space: ${beaconName.trim()}`;
        }
      }

      const updated = await heyoApi.setPopVisibility(next, {
        proximityZone: resolvedZone,
        proximityHash,
        deviceType: detectDeviceCategory(),
      });
      await updateProfile({ pop_enabled: next });
      setPopState(updated);
      await refreshPop();
      notify(
        next
          ? 'HEYO POP visibility turned ON over internet.'
          : 'HEYO POP visibility paused.'
      );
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
      notify('Browser POP alerts enabled for background tabs!');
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
      notify('Gentle POP request sent. Nothing is shared unless they accept.');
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
      notify(accept ? 'Mutual consent confirmed! Approved POP fields are now visible.' : 'Request declined quietly.');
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
      notify('User blocked and hidden from POP.');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const isVisible = Boolean(popState?.pop_enabled);

  return (
    <div className="heyo-container py-8 sm:py-12 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-3xl font-bold text-heyo-ink">HEYO POP</h1>
            <StatusBadge tone="amber">Web Prototype</StatusBadge>
          </div>
          <p className="mt-1 text-sm text-heyo-muted">
            Gentle, opt-in nearby presence (~10m target). Zero continuous GPS. Mutual consent required before sharing any profile details.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {heyoApi.mode === 'local-demo' && (
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                setBusy(true);
                try {
                  const updated = await simulatePopPing();
                  setPopState(updated);
                  notify('Simulated nearby POP ping! Check the floating popup.');
                } catch (err) {
                  notify(err.message, 'error');
                } finally {
                  setBusy(false);
                }
              }}
              disabled={busy || popState?.global_enabled === false}
            >
              Simulate POP Ping
            </Button>
          )}
          {isVisible && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setPopPillDismissed(false);
                setPopPopupOpen(true);
              }}
            >
              Open Floating Popup
            </Button>
          )}
          <Button
            variant={isVisible ? 'sage' : 'primary'}
            onClick={handleToggleVisibility}
            disabled={busy || popState?.global_enabled === false}
          >
            <Radio className="h-4 w-4" />
            {isVisible ? 'POP Visibility: ON (Tap to Pause)' : 'Turn ON POP Visibility'}
          </Button>
        </div>
      </div>

      {popState?.global_enabled === false && (
        <Alert type="error" title="HEYO POP is temporarily paused platform-wide">
          Administrators have paused POP discovery. HEYO QR remains available.
        </Alert>
      )}

      {/* Ephemeral Session Controls & Internet Proximity Mode (No Bluetooth) */}
      <Card className="space-y-5">
        <div className="grid gap-4 md:grid-cols-12 items-center">
          <div className="md:col-span-7 space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-heyo-muted">
              Your Internet POP Presence ({detectDeviceCategory()})
            </p>
            <h2 className="font-display text-xl font-bold text-heyo-ink">
              {isVisible
                ? `Visible as "${popState?.my_session?.ephemeral_alias || 'Ephemeral Alias'}"`
                : 'Currently invisible to nearby POP devices'}
            </h2>
            <p className="text-xs text-heyo-muted">
              Works over Wi-Fi / mobile internet without Bluetooth. Other opted-in smartphones or PCs only see an ephemeral alias and 1–2 broad interests until mutual consent.
            </p>
          </div>
          <div className="md:col-span-5 flex flex-wrap justify-start md:justify-end gap-2">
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
                {notifStatus === 'granted' ? 'Browser Alerts ON' : 'Enable Browser Alerts'}
              </Button>
            )}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-12 pt-4 border-t border-heyo-border">
          <div className="md:col-span-6 space-y-2">
            <span className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
              Bluetooth-Free Proximity Mode
            </span>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'demo', label: 'Open Space', icon: Wifi },
                { id: 'beacon', label: 'Space Beacon', icon: Radio },
                { id: 'oneshot-10m', label: '~10m Hash', icon: MapPin },
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setProximityMode(m.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors ${
                      proximityMode === m.id
                        ? 'border-heyo-coral bg-heyo-coralSoft text-heyo-coralHover'
                        : 'border-heyo-border bg-heyo-canvas text-heyo-muted hover:text-heyo-ink'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {m.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-heyo-muted">
              {proximityMode === 'oneshot-10m'
                ? 'Takes one single location snapshot, hashes the ~12m cell with SHA-256 locally, and never tracks continuous GPS.'
                : proximityMode === 'beacon'
                ? 'Works on any PC or smartphone without GPS: everyone who types the same room/cafe code pops up together.'
                : 'Default space so you can immediately see nearby opted-in demo peers across smartphone & PC.'}
            </p>
          </div>

          <div className="md:col-span-6">
            {proximityMode === 'beacon' ? (
              <div>
                <label htmlFor="pop-beacon" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                  Shared Room / Cafe Beacon Code
                </label>
                <input
                  id="pop-beacon"
                  type="text"
                  maxLength={40}
                  value={beaconName}
                  onChange={(e) => setBeaconName(e.target.value)}
                  placeholder="e.g. Library-2ndFloor or CoffeeBar"
                  className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2 text-sm focus:border-heyo-coral focus:outline-none"
                />
              </div>
            ) : (
              <div>
                <label htmlFor="pop-zone" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                  Optional Venue Label (No GPS)
                </label>
                <input
                  id="pop-zone"
                  type="text"
                  maxLength={50}
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2 text-sm focus:border-heyo-coral focus:outline-none"
                />
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* Incoming Mutual Consent Requests */}
      {popState?.incoming_requests?.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-display text-xl font-bold text-heyo-ink">
            Incoming POP Hellos ({popState.incoming_requests.length})
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {popState.incoming_requests.map((req) => (
              <Card key={req.id} className="border-heyo-amber bg-heyo-amberSoft/35 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-heyo-ink">{req.from_alias}</p>
                    <p className="text-xs text-heyo-muted">{req.proximity_zone}</p>
                  </div>
                  <StatusBadge tone="amber">Pending consent</StatusBadge>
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
                    <Check className="h-4 w-4" /> Accept & Share POP Card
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
            Nearby Opted-in People (~10m target)
          </h2>
          {isVisible && (
            <input
              type="text"
              maxLength={140}
              value={icebreaker}
              onChange={(e) => setIcebreaker(e.target.value)}
              placeholder="Optional gentle note with your hello..."
              className="w-full sm:w-80 rounded-2xl border border-heyo-border bg-heyo-surface px-4 py-2 text-xs focus:border-heyo-coral focus:outline-none"
            />
          )}
        </div>

        {!isVisible ? (
          <Card className="text-center py-10 space-y-3">
            <Lock className="mx-auto h-7 w-7 text-heyo-muted" />
            <p className="text-sm font-medium text-heyo-ink">POP visibility is turned off</p>
            <p className="text-xs text-heyo-muted max-w-md mx-auto">
              Turn on POP visibility above only when you are in a space where you want to discover other opted-in HEYO users nearby.
            </p>
          </Card>
        ) : popState?.nearby?.length === 0 ? (
          <Card className="text-center py-10 space-y-2">
            <p className="text-sm font-medium text-heyo-ink">No opted-in HEYO users detected nearby right now</p>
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
                        {peer.handshake_status === 'pending' ? 'Waiting for consent' : 'Identity hidden'}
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
                          Request pending—no personal data shared yet.
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() => handleSendHello(peer.user_id)}
                          disabled={busy}
                        >
                          <Send className="h-3.5 w-3.5" /> Ask to say hello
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

      {/* Honest Internet POP vs. Headphone Bluetooth Architecture */}
      <Card className="bg-heyo-sand/55 space-y-4">
        <div className="flex items-center gap-2 text-heyo-ink">
          <Wifi className="h-5 w-5 text-heyo-coral" />
          <h2 className="font-display text-xl font-bold">
            How Internet POP Works (No Bluetooth) vs. Headphone Pairing
          </h2>
        </div>
        <div className="grid gap-4 md:grid-cols-2 text-xs leading-relaxed text-heyo-muted">
          <div className="rounded-2xl bg-heyo-surface p-4 border border-heyo-border space-y-2">
            <p className="font-semibold text-heyo-ink flex items-center gap-1.5">
              <Info className="h-4 w-4 text-heyo-amber" /> What Works Over the Internet (Today)
            </p>
            <p>
              Any <strong>smartphone or PC</strong> that has HEYO open (or Browser Alerts enabled) in the same <strong>Space Beacon</strong> or <strong>~10m Hashed Grid</strong> receives an instant AirPods-style slide-up popup via real-time WebSockets/Supabase Realtime—without Bluetooth. However, because iOS, Android, Windows, and macOS block unsolicited popups from websites, an unrelated stranger’s device that has never opened HEYO cannot be woken up over the internet.
            </p>
          </div>
          <div className="rounded-2xl bg-heyo-surface p-4 border border-heyo-border space-y-2">
            <p className="font-semibold text-heyo-ink flex items-center gap-1.5">
              <Bluetooth className="h-4 w-4 text-heyo-sage" /> Why Headphones Pop Up Automatically (Future Native BLE)
            </p>
            <p>
              Wireless headphones trigger OS-level popups using built-in Bluetooth chips (Apple W1/H1 or Google Fast Pair). For true locked-screen ~10m discovery without opening a browser tab first, our native iOS/Android roadmap pairs this exact Supabase backend with rotating 15-minute BLE identifiers calibrated by RSSI—never tracking continuous GPS.
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
