import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Ban,
  Clock,
  Copy,
  ExternalLink,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { heyoApi } from '../services/heyoApi';
import { QR_EXPIRY_OPTIONS } from '../utils/validation';
import { Alert, Button, Card, StatusBadge } from '../components/UI';

export function QrGeneratorPage() {
  const { notify } = useAuth();
  const [duration, setDuration] = useState(60);
  const [label, setLabel] = useState('');
  const [activeToken, setActiveToken] = useState(null);
  const [recentTokens, setRecentTokens] = useState([]);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [busy, setBusy] = useState(false);

  const loadTokens = useCallback(async () => {
    try {
      const list = await heyoApi.listMyQrTokens();
      setRecentTokens(list);
      const live = list.find(
        (t) => !t.revoked_at && new Date(t.expires_at).getTime() > Date.now()
      );
      if (live) {
        setActiveToken(live);
      }
    } catch {
      // ignore initial load error
    }
  }, []);

  useEffect(() => {
    loadTokens();
  }, [loadTokens]);

  useEffect(() => {
    if (!activeToken || activeToken.revoked_at) {
      setSecondsLeft(0);
      return undefined;
    }

    const updateTick = () => {
      const diff = Math.max(
        0,
        Math.ceil((new Date(activeToken.expires_at).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(diff);
    };

    updateTick();
    const timer = setInterval(updateTick, 500);
    return () => clearInterval(timer);
  }, [activeToken]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await heyoApi.createQrToken({ durationSeconds: duration, label });
      setActiveToken(created);
      setLabel('');
      await loadTokens();
      notify(`Temporary ${duration}s QR code ready.`);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (tokenId) => {
    setBusy(true);
    try {
      const revoked = await heyoApi.revokeQrToken(tokenId);
      if (activeToken?.id === tokenId) setActiveToken(revoked);
      await loadTokens();
      notify('QR code revoked immediately. Scans will now be rejected.');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const origin = import.meta.env.VITE_APP_URL || window.location.origin;
  const scanUrl = activeToken ? `${origin}/scan/${activeToken.token}` : '';
  const isLive = Boolean(activeToken && !activeToken.revoked_at && secondsLeft > 0);

  const handleCopy = async () => {
    if (!scanUrl) return;
    try {
      await navigator.clipboard.writeText(scanUrl);
      notify('Temporary scan link copied.');
    } catch {
      notify('Could not copy automatically. Copy the link below manually.', 'error');
    }
  };

  return (
    <div className="heyo-container py-8 sm:py-12 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-heyo-ink">HEYO QR Generator</h1>
          <p className="mt-1 text-sm text-heyo-muted">
            Create an unguessable, short-lived QR code. Zero personal information is stored inside the QR itself.
          </p>
        </div>
        <Link
          to="/activity"
          className="rounded-2xl border border-heyo-border bg-heyo-surface px-4 py-2 text-sm font-semibold hover:bg-heyo-sand"
        >
          View scan activity →
        </Link>
      </div>

      <div className="grid gap-8 lg:grid-cols-12 items-start">
        {/* Controls */}
        <Card className="lg:col-span-5 space-y-6">
          <form onSubmit={handleGenerate} className="space-y-5">
            <div>
              <span className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Expiry Window
              </span>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {QR_EXPIRY_OPTIONS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setDuration(sec)}
                    className={`rounded-2xl border py-2.5 text-sm font-bold transition-colors ${
                      duration === sec
                        ? 'border-heyo-coral bg-heyo-coralSoft text-heyo-coralHover'
                        : 'border-heyo-border bg-heyo-canvas text-heyo-ink hover:bg-heyo-sand'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="qr-label" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Optional Context Label (shown on card)
              </label>
              <input
                id="qr-label"
                type="text"
                maxLength={60}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Coffee meetup, Design workshop"
                className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2.5 text-sm focus:border-heyo-coral focus:outline-none"
              />
            </div>

            <Button type="submit" className="w-full" size="lg" disabled={busy}>
              <QrCode className="h-4 w-4" />
              {busy ? 'Generating...' : `Generate ${duration}s HEYO QR`}
            </Button>
          </form>

          <Alert type="privacy" title="How token security works">
            The QR contains only an opaque 192-bit random URL (<span className="font-mono">/scan/&lt;token&gt;</span>). The server checks expiry, revocation, block list, and your{' '}
            <Link to="/privacy" className="underline font-semibold">
              QR permissions
            </Link>{' '}
            on every scan.
          </Alert>
        </Card>

        {/* Active QR Display */}
        <Card className="lg:col-span-7 flex flex-col items-center text-center space-y-5">
          {activeToken ? (
            <>
              <div className="flex w-full items-center justify-between gap-2">
                <StatusBadge tone={isLive ? 'sage' : activeToken.revoked_at ? 'danger' : 'amber'}>
                  <Clock className="h-3.5 w-3.5" />
                  {isLive
                    ? `Live · ${secondsLeft}s remaining`
                    : activeToken.revoked_at
                    ? 'Revoked'
                    : 'Expired'}
                </StatusBadge>
                <span className="text-xs font-medium text-heyo-muted">
                  Scans: <strong className="text-heyo-ink">{activeToken.scan_count}</strong>
                </span>
              </div>

              <div
                className={`rounded-3xl border-2 p-6 transition-opacity ${
                  isLive
                    ? 'border-heyo-ink bg-white shadow-soft'
                    : 'border-dashed border-heyo-border bg-heyo-sand/40 opacity-50'
                }`}
              >
                <QRCodeSVG
                  value={scanUrl}
                  size={220}
                  level="M"
                  bgColor="#FFFFFF"
                  fgColor="#1C1917"
                />
              </div>

              <div className="w-full max-w-md space-y-2">
                {activeToken.label && (
                  <p className="text-sm font-semibold text-heyo-ink">{activeToken.label}</p>
                )}
                <p className="truncate rounded-xl border border-heyo-border bg-heyo-canvas px-3 py-2 font-mono text-[11px] text-heyo-muted">
                  {scanUrl}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {isLive && (
                  <>
                    <Button variant="danger" size="sm" onClick={() => handleRevoke(activeToken.id)} disabled={busy}>
                      <Ban className="h-4 w-4" /> Revoke instantly
                    </Button>
                    <Button variant="secondary" size="sm" onClick={handleCopy}>
                      <Copy className="h-4 w-4" /> Copy scan link
                    </Button>
                    <Link
                      to={`/scan/${activeToken.token}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-heyo-border bg-heyo-surface px-3.5 py-2 text-xs font-semibold hover:bg-heyo-sand"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Test scan preview
                    </Link>
                  </>
                )}
                {!isLive && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleGenerate({ preventDefault: () => {} })}
                    disabled={busy}
                  >
                    <RefreshCw className="h-4 w-4" /> Issue fresh {duration}s QR
                  </Button>
                )}
              </div>
            </>
          ) : (
            <div className="py-14 space-y-3 max-w-sm">
              <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-heyo-coralSoft text-heyo-coral">
                <QrCode className="h-7 w-7" />
              </div>
              <h2 className="font-display text-xl font-bold text-heyo-ink">Ready when you are</h2>
              <p className="text-sm text-heyo-muted">
                Pick an expiry duration on the left and generate a one-time intro QR code in one click.
              </p>
            </div>
          )}
        </Card>
      </div>

      {/* Recent QR Sessions */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-heyo-ink">Recent QR Codes</h2>
          <Button variant="ghost" size="sm" onClick={loadTokens}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        </div>

        {recentTokens.length === 0 ? (
          <p className="text-sm text-heyo-muted">No temporary QR codes generated yet.</p>
        ) : (
          <div className="divide-y divide-heyo-border">
            {recentTokens.slice(0, 8).map((item) => {
              const active = !item.revoked_at && new Date(item.expires_at).getTime() > Date.now();
              return (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <div>
                    <p className="font-semibold text-heyo-ink">
                      {item.label || 'Untitled intro QR'}{' '}
                      <span className="font-mono text-xs text-heyo-muted">({item.duration_seconds}s)</span>
                    </p>
                    <p className="text-xs text-heyo-muted">
                      Created {new Date(item.created_at).toLocaleString()} · Scans: {item.scan_count}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge tone={active ? 'sage' : item.revoked_at ? 'danger' : 'neutral'}>
                      {active ? 'Active' : item.revoked_at ? 'Revoked' : 'Expired'}
                    </StatusBadge>
                    {active && (
                      <Button variant="secondary" size="sm" onClick={() => handleRevoke(item.id)}>
                        Revoke
                      </Button>
                    )}
                    <Link
                      to={`/scan/${item.token}`}
                      className="text-xs font-semibold text-heyo-coral hover:underline"
                    >
                      Check status
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
