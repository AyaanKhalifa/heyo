import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ChevronDown,
  Lock,
  Monitor,
  Radio,
  Send,
  ShieldBan,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wifi,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { heyoApi } from '../services/heyoApi';
import { Avatar, Button, SafeExternalLink, StatusBadge } from './UI';

export function PopFloatingPopup() {
  const {
    profile,
    platformSettings,
    popSnapshot,
    popPopupOpen,
    setPopPopupOpen,
    popPillDismissed,
    setPopPillDismissed,
    refreshPop,
    updateProfile,
    simulatePopPing,
    notify,
  } = useAuth();

  const [tab, setTab] = useState('incoming');
  const [icebreaker, setIcebreaker] = useState('');
  const [busy, setBusy] = useState(false);

  const incoming = popSnapshot?.incoming_requests || [];
  const nearby = popSnapshot?.nearby || [];
  const acceptedPeers = nearby.filter((p) => p.handshake_status === 'accepted' && p.revealed_profile);

  useEffect(() => {
    if (incoming.length > 0) {
      setTab('incoming');
    } else if (nearby.length > 0 && tab === 'incoming') {
      setTab('nearby');
    }
  }, [incoming.length, nearby.length, tab]);

  const isPopOn = Boolean(profile?.pop_enabled);
  const shouldRender =
    Boolean(profile) &&
    Boolean(platformSettings.pop_global_enabled) &&
    !popPillDismissed &&
    (popPopupOpen || (isPopOn && (incoming.length > 0 || nearby.length > 0)));

  if (!shouldRender) return null;

  const handleRespond = async (requestId, accept) => {
    setBusy(true);
    try {
      await heyoApi.respondPopRequest({ requestId, accept });
      await refreshPop();
      if (accept) {
        setTab('nearby');
        notify('Mutual consent confirmed! Approved POP details unlocked.');
      } else {
        notify('Declined quietly. Nothing was shared.');
      }
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSendHello = async (toUserId) => {
    setBusy(true);
    try {
      await heyoApi.sendPopRequest({
        toUserId,
        icebreaker: icebreaker.trim() || 'Hey! Open to sharing our intro cards?',
      });
      setIcebreaker('');
      await refreshPop();
      notify('Gentle POP hello sent. Waiting for mutual consent.');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleBlock = async (targetUserId) => {
    setBusy(true);
    try {
      await heyoApi.blockUser(targetUserId);
      await refreshPop();
      notify('User blocked and hidden from POP.');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSetPop = async (enable) => {
    setBusy(true);
    try {
      await heyoApi.setPopVisibility(enable);
      await updateProfile({ pop_enabled: enable });
      await refreshPop();
      notify(enable ? 'POP is now ON.' : 'POP is now OFF.');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-5 sm:right-6 z-40">
      <AnimatePresence mode="wait">
        {!popPopupOpen ? (
          <motion.div
            key="pop-pill"
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.95 }}
            className="flex items-center gap-1.5 rounded-2xl border border-heyo-border bg-heyo-surface/95 p-1.5 pr-2 shadow-float backdrop-blur-md"
          >
            <button
              type="button"
              onClick={() => setPopPopupOpen(true)}
              aria-label="Open HEYO POP nearby popup"
              className="flex items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-heyo-sand/60 transition-colors"
            >
              <span className="relative flex h-3 w-3 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-heyo-amber opacity-75" />
                <span className="relative inline-flex rounded-full h-3 w-3 bg-heyo-amber" />
              </span>
              <div>
                <p className="text-xs font-semibold text-heyo-ink">
                  {incoming.length > 0
                    ? `${incoming.length} gentle POP ${incoming.length === 1 ? 'hello' : 'hellos'} waiting`
                    : `${nearby.length} opted-in HEYO ${nearby.length === 1 ? 'person' : 'people'} nearby`}
                </p>
                <p className="text-[11px] text-heyo-muted">
                  Tap to preview · Nothing shared until mutual yes
                </p>
              </div>
              <Radio className="h-4 w-4 text-heyo-coral shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => setPopPillDismissed(true)}
              aria-label="Dismiss POP notification pill"
              className="rounded-xl p-1.5 text-heyo-muted hover:bg-heyo-sand hover:text-heyo-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ) : (
          <motion.section
            key="pop-card"
            aria-label="HEYO POP nearby popup"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            className="flex w-[calc(100vw-2rem)] sm:w-[390px] max-h-[80vh] flex-col overflow-hidden rounded-3xl border border-heyo-border bg-heyo-surface shadow-float"
          >
            {/* Header — AirPods-style Internet POP Card */}
            <div className="flex items-center justify-between border-b border-heyo-border bg-heyo-sand/50 px-4 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="relative inline-flex h-8 w-8 items-center justify-center rounded-2xl bg-heyo-coral text-white shadow-soft">
                  <Radio className="h-4 w-4" />
                  <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-heyo-surface bg-heyo-amber" />
                </span>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h2 className="font-display text-sm font-bold text-heyo-ink">heyo. POP</h2>
                    <span className="inline-flex items-center gap-1 rounded-full bg-heyo-sageSoft px-2 py-0.5 text-[10px] font-semibold text-heyo-sage">
                      <Wifi className="h-2.5 w-2.5" /> Internet ~10m
                    </span>
                  </div>
                  <p className="text-[11px] text-heyo-muted">
                    Visible as {popSnapshot?.my_session?.ephemeral_alias || 'Ephemeral Alias'} · No Bluetooth
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPopPopupOpen(false)}
                aria-label="Minimize POP popup"
                className="rounded-xl p-1.5 text-heyo-muted hover:bg-heyo-sand hover:text-heyo-ink"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex gap-1 border-b border-heyo-border bg-heyo-canvas/60 px-4 py-2">
              <button
                type="button"
                onClick={() => setTab('incoming')}
                className={`flex-1 rounded-xl py-1.5 text-xs font-semibold transition-colors ${
                  tab === 'incoming'
                    ? 'bg-heyo-surface text-heyo-ink shadow-sm border border-heyo-border'
                    : 'text-heyo-muted hover:text-heyo-ink'
                }`}
              >
                Hellos ({incoming.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('nearby')}
                className={`flex-1 rounded-xl py-1.5 text-xs font-semibold transition-colors ${
                  tab === 'nearby'
                    ? 'bg-heyo-surface text-heyo-ink shadow-sm border border-heyo-border'
                    : 'text-heyo-muted hover:text-heyo-ink'
                }`}
              >
                Nearby ({nearby.length})
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {!isPopOn && (
                <div className="rounded-2xl border border-dashed border-heyo-border bg-heyo-canvas/70 p-4 text-center space-y-2">
                  <Lock className="mx-auto h-5 w-5 text-heyo-muted" />
                  <p className="text-xs font-semibold text-heyo-ink">POP is currently OFF</p>
                  <p className="text-[11px] text-heyo-muted">
                    Click <strong>ON</strong> below to appear to opted-in people nearby (~10m).
                  </p>
                </div>
              )}
              {isPopOn && tab === 'incoming' && (
                <>
                  {incoming.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-heyo-border bg-heyo-canvas/50 p-5 text-center space-y-2">
                      <p className="text-xs font-semibold text-heyo-ink">No pending POP hellos</p>
                      <p className="text-[11px] text-heyo-muted">
                        When another opted-in user asks to connect, their anonymous alias appears here.
                      </p>
                      {heyoApi.mode === 'local-demo' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={simulatePopPing}
                          disabled={busy}
                        >
                          <Sparkles className="h-3.5 w-3.5" /> Simulate incoming hello
                        </Button>
                      )}
                    </div>
                  ) : (
                    incoming.map((req) => (
                      <div
                        key={req.id}
                        className="rounded-2xl border border-heyo-amber/60 bg-heyo-amberSoft/35 p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-heyo-ink">{req.from_alias}</p>
                            <p className="text-[11px] text-heyo-muted">{req.proximity_zone}</p>
                          </div>
                          <StatusBadge tone="amber">Consent needed</StatusBadge>
                        </div>

                        {req.shared_topics?.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {req.shared_topics.map((t) => (
                              <span
                                key={t}
                                className="rounded-full bg-heyo-surface px-2 py-0.5 text-[11px] font-medium text-heyo-ink border border-heyo-border"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        )}

                        {req.icebreaker && (
                          <p className="rounded-xl bg-heyo-surface p-2.5 text-xs text-heyo-ink border border-heyo-border">
                            “{req.icebreaker}”
                          </p>
                        )}

                        <div className="flex gap-2">
                          <Button
                            variant="sage"
                            size="sm"
                            className="flex-1"
                            onClick={() => handleRespond(req.id, true)}
                            disabled={busy}
                          >
                            <Check className="h-3.5 w-3.5" /> Accept & Share
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleRespond(req.id, false)}
                            disabled={busy}
                          >
                            <X className="h-3.5 w-3.5" /> Decline
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </>
              )}

              {isPopOn && tab === 'nearby' && (
                <>
                  {nearby.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-heyo-border bg-heyo-canvas/50 p-5 text-center space-y-1.5">
                      <Lock className="mx-auto h-5 w-5 text-heyo-muted" />
                      <p className="text-xs font-semibold text-heyo-ink">No opted-in people nearby</p>
                      <p className="text-[11px] text-heyo-muted">
                        Only opted-in HEYO users within ~10m appear here.
                      </p>
                    </div>
                  ) : (
                    <>
                      <input
                        type="text"
                        maxLength={140}
                        value={icebreaker}
                        onChange={(e) => setIcebreaker(e.target.value)}
                        placeholder="Optional icebreaker note before saying hello..."
                        className="w-full rounded-xl border border-heyo-border bg-heyo-canvas px-3 py-2 text-xs focus:border-heyo-coral focus:outline-none"
                      />

                      {nearby.map((peer) =>
                        peer.handshake_status === 'accepted' && peer.revealed_profile ? (
                          <div
                            key={peer.session_id}
                            className="rounded-2xl border border-heyo-sage/30 bg-heyo-sageSoft/25 p-3.5 space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5">
                                <Avatar
                                  name={peer.revealed_profile.display_name || peer.revealed_profile.username}
                                  src={peer.revealed_profile.avatar_url}
                                  size="sm"
                                />
                                <div>
                                  <p className="text-sm font-bold text-heyo-ink">
                                    {peer.revealed_profile.display_name || `@${peer.revealed_profile.username}`}
                                  </p>
                                  <p className="font-mono text-[11px] text-heyo-muted">
                                    @{peer.revealed_profile.username}
                                  </p>
                                </div>
                              </div>
                              <StatusBadge tone="sage">
                                <ShieldCheck className="h-3 w-3" /> Connected
                              </StatusBadge>
                            </div>

                            {peer.revealed_profile.short_intro && (
                              <p className="text-xs text-heyo-ink/90 leading-relaxed">
                                {peer.revealed_profile.short_intro}
                              </p>
                            )}

                            {peer.revealed_profile.conversation_starters?.length > 0 && (
                              <div className="rounded-xl bg-heyo-surface p-2.5 border border-heyo-border space-y-1">
                                <p className="text-[10px] font-semibold uppercase tracking-wider text-heyo-coralHover">
                                  Try saying:
                                </p>
                                <p className="text-xs text-heyo-ink">
                                  “{peer.revealed_profile.conversation_starters[0]}”
                                </p>
                              </div>
                            )}

                            {peer.revealed_profile.social_links?.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {peer.revealed_profile.social_links.map((l, idx) => (
                                  <SafeExternalLink key={idx} href={l.url} label={l.label} />
                                ))}
                              </div>
                            )}

                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() => handleBlock(peer.user_id)}
                                className="inline-flex items-center gap-1 text-[11px] text-heyo-muted hover:text-red-600"
                              >
                                <ShieldBan className="h-3 w-3" /> Block
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div
                            key={peer.session_id}
                            className="rounded-2xl border border-heyo-border bg-heyo-canvas/60 p-3.5 space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-1.5">
                                  {peer.device_type === 'Desktop PC' ? (
                                    <Monitor className="h-3.5 w-3.5 text-heyo-muted" />
                                  ) : (
                                    <Smartphone className="h-3.5 w-3.5 text-heyo-muted" />
                                  )}
                                  <p className="text-sm font-bold text-heyo-ink">{peer.ephemeral_alias}</p>
                                </div>
                                <p className="text-[11px] text-heyo-muted">
                                  {peer.device_type || 'Smartphone'} · {peer.proximity_zone}
                                </p>
                              </div>
                              <StatusBadge tone={peer.handshake_status === 'pending' ? 'amber' : 'neutral'}>
                                {peer.handshake_status === 'pending' ? 'Waiting' : 'Hidden'}
                              </StatusBadge>
                            </div>

                            {peer.shared_topics?.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {peer.shared_topics.map((t) => (
                                  <span
                                    key={t}
                                    className="rounded-full bg-heyo-surface px-2 py-0.5 text-[11px] font-medium text-heyo-ink border border-heyo-border"
                                  >
                                    {t}
                                  </span>
                                ))}
                              </div>
                            )}

                            <div className="flex items-center justify-between pt-1">
                              {peer.handshake_status === 'pending' ? (
                                <span className="text-[11px] text-heyo-muted">
                                  No details revealed until they accept.
                                </span>
                              ) : (
                                <Button
                                  size="sm"
                                  onClick={() => handleSendHello(peer.user_id)}
                                  disabled={busy}
                                >
                                  <Send className="h-3 w-3" /> Ask to say hello
                                </Button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleBlock(peer.user_id)}
                                aria-label={`Block ${peer.ephemeral_alias}`}
                                className="rounded-lg p-1.5 text-heyo-muted hover:text-red-600"
                              >
                                <ShieldBan className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        )
                      )}
                    </>
                  )}
                </>
              )}

              {acceptedPeers.length > 0 && tab === 'incoming' && (
                <button
                  type="button"
                  onClick={() => setTab('nearby')}
                  className="w-full rounded-xl bg-heyo-sageSoft/70 py-2 text-xs font-semibold text-heyo-sage hover:bg-heyo-sageSoft"
                >
                  View {acceptedPeers.length} consented POP {acceptedPeers.length === 1 ? 'card' : 'cards'} in Nearby →
                </button>
              )}
            </div>

            {/* Footer with two clear working ON / OFF buttons */}
            <div className="flex items-center justify-between gap-2 border-t border-heyo-border bg-heyo-canvas/80 px-4 py-2.5 text-xs">
              <div className="inline-flex items-center gap-1.5" role="group" aria-label="Popup ON OFF controls">
                <button
                  type="button"
                  onClick={() => handleSetPop(true)}
                  disabled={busy}
                  aria-pressed={isPopOn}
                  className={`rounded-xl px-3 py-1 text-xs font-bold transition-colors ${
                    isPopOn
                      ? 'bg-heyo-sage text-white'
                      : 'border border-heyo-border bg-heyo-surface text-heyo-ink hover:bg-heyo-sand'
                  }`}
                >
                  ON
                </button>
                <button
                  type="button"
                  onClick={() => handleSetPop(false)}
                  disabled={busy}
                  aria-pressed={!isPopOn}
                  className={`rounded-xl px-3 py-1 text-xs font-bold transition-colors ${
                    !isPopOn
                      ? 'bg-red-600 text-white'
                      : 'border border-heyo-border bg-heyo-surface text-heyo-muted hover:text-red-600'
                  }`}
                >
                  OFF
                </button>
              </div>
              <Link
                to="/pop"
                onClick={() => setPopPopupOpen(false)}
                className="font-semibold text-heyo-coral hover:underline"
              >
                Full POP page →
              </Link>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
