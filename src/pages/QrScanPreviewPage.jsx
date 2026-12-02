import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Clock,
  Flag,
  QrCode,
  Search,
  ShieldAlert,
  ShieldBan,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { heyoApi } from '../services/heyoApi';
import { ProfileCard } from '../components/ProfileCard';
import { Alert, Button, Card } from '../components/UI';

export function QrScanPreviewPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { profile: viewer, notify } = useAuth();

  const [manualInput, setManualInput] = useState('');
  const [loading, setLoading] = useState(Boolean(token));
  const [result, setResult] = useState(null);
  const [pickedStarter, setPickedStarter] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');

  useEffect(() => {
    if (!token) {
      setLoading(false);
      setResult(null);
      return undefined;
    }

    let active = true;
    setLoading(true);
    const hint = /Mobi|Android|iPhone/i.test(navigator.userAgent)
      ? 'Mobile Web Browser'
      : 'Desktop Web Browser';

    heyoApi
      .resolveQrToken(token, hint)
      .then((res) => {
        if (active) setResult(res);
      })
      .catch((err) => {
        if (active) setResult({ ok: false, status: 'error', message: err.message });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const trimmed = manualInput.trim();
    if (!trimmed) return;
    // Extract token if full URL was pasted
    const parts = trimmed.split('/scan/');
    const extracted = parts.length > 1 ? parts[1].split(/[?#]/)[0] : trimmed;
    navigate(`/scan/${encodeURIComponent(extracted)}`);
  };

  const handleCopyStarter = async (starter) => {
    setPickedStarter(starter);
    try {
      await navigator.clipboard.writeText(starter);
      notify('Conversation starter copied! Say hello naturally.');
    } catch {
      notify('Conversation starter selected.');
    }
  };

  const handleBlock = async () => {
    if (!result?.profile?.owner_id) return;
    try {
      await heyoApi.blockUser(result.profile.owner_id);
      notify('User blocked. Their cards are now hidden from you.');
      setResult({ ok: false, status: 'unavailable', message: 'This introduction is unavailable.' });
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleReport = async (e) => {
    e.preventDefault();
    try {
      await heyoApi.submitReport({
        reportedUserId: result?.profile?.owner_id || null,
        context: 'qr',
        reason: reportReason,
      });
      notify('Report submitted for safety review.');
      setReportOpen(false);
      setReportReason('');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  if (!token) {
    return (
      <div className="heyo-container py-12 max-w-xl space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-heyo-coralSoft text-heyo-coral">
            <QrCode className="h-6 w-6" />
          </div>
          <h1 className="font-display text-3xl font-bold text-heyo-ink">Scan or open a HEYO QR</h1>
          <p className="text-sm text-heyo-muted">
            Paste a scanned HEYO link or token below to verify it with the server and view approved intro details.
          </p>
        </div>

        <Card className="space-y-4">
          <form onSubmit={handleManualSubmit} className="space-y-3">
            <label htmlFor="qr-token-input" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
              QR Scan URL or Token
            </label>
            <input
              id="qr-token-input"
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="Paste token or https://.../scan/..."
              className="w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2.5 font-mono text-sm focus:border-heyo-coral focus:outline-none"
              required
            />
            <Button type="submit" className="w-full">
              <Search className="h-4 w-4" /> Verify & Open Intro Card
            </Button>
          </form>

          {heyoApi.mode === 'local-demo' && (
            <div className="border-t border-heyo-border pt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-heyo-muted">Want to test how scanning looks?</span>
              <div className="flex gap-3">
                <Link
                  to="/scan/demo_live_token_maya_intro_9f8e7d6c5b4a"
                  className="font-semibold text-heyo-coral hover:underline"
                >
                  Test valid scan
                </Link>
                <Link
                  to="/scan/demo_expired_token_maya_88a77b66c55d"
                  className="font-semibold text-heyo-muted hover:underline"
                >
                  Test expired scan
                </Link>
              </div>
            </div>
          )}
        </Card>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="heyo-container py-16 max-w-xl">
        <Card className="text-center py-12 space-y-3">
          <Clock className="mx-auto h-8 w-8 animate-spin text-heyo-coral" />
          <p className="text-sm font-medium text-heyo-muted">Verifying temporary QR token with server...</p>
        </Card>
      </div>
    );
  }

  if (!result?.ok) {
    return (
      <div className="heyo-container py-14 max-w-xl space-y-5">
        <Card className="text-center py-12 space-y-4">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-heyo-ink">
            {result?.status === 'revoked'
              ? 'QR Code Revoked'
              : result?.status === 'expired'
              ? 'QR Code Expired'
              : result?.status === 'rate_limited'
              ? 'Too Many Attempts'
              : 'Introduction Unavailable'}
          </h1>
          <p className="mx-auto max-w-sm text-sm text-heyo-muted">{result?.message}</p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <Link
              to="/scan"
              className="rounded-2xl bg-heyo-sand px-5 py-2.5 text-sm font-semibold text-heyo-ink hover:bg-heyo-sandDark"
            >
              Try another token
            </Link>
            <Link
              to="/"
              className="rounded-2xl px-5 py-2.5 text-sm font-semibold text-heyo-muted hover:text-heyo-ink"
            >
              Back home
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="heyo-container py-10 max-w-2xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-heyo-muted">
        <span className="inline-flex items-center gap-1.5 font-medium text-heyo-sage">
          <Sparkles className="h-3.5 w-3.5" />
          Verified temporary QR introduction
        </span>
        {result.profile.expires_at && (
          <span>Token expires {new Date(result.profile.expires_at).toLocaleTimeString()}</span>
        )}
      </div>

      {pickedStarter && (
        <Alert type="success" title="Nice icebreaker picked!">
          You can start with: <strong>“{pickedStarter}”</strong>
        </Alert>
      )}

      <ProfileCard
        profile={result.profile}
        channelBadge="HEYO QR · Consented"
        onPickStarter={handleCopyStarter}
        footerSlot={
          viewer && result.profile.owner_id !== viewer.id ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-heyo-muted">Safety controls</span>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={() => setReportOpen((v) => !v)}>
                  <Flag className="h-3.5 w-3.5" /> Report
                </Button>
                <Button variant="ghost" size="sm" onClick={handleBlock}>
                  <ShieldBan className="h-3.5 w-3.5" /> Block
                </Button>
              </div>
            </div>
          ) : null
        }
      />

      {reportOpen && (
        <Card>
          <form onSubmit={handleReport} className="space-y-3">
            <input
              type="text"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="What happened?"
              className="w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2 text-sm"
              required
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setReportOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm">
                Submit report
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
