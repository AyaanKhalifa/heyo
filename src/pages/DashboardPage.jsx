import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Edit3,
  ExternalLink,
  Lock,
  QrCode,
  Radio,
  Shield,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { heyoApi } from '../services/heyoApi';
import { Avatar, Card, StatusBadge } from '../components/UI';

export function DashboardPage() {
  const {
    profile,
    permissions,
    popSnapshot,
    updateProfile,
    refreshPop,
    setPopPopupOpen,
    setPopPillDismissed,
    simulatePopPing,
    notify,
  } = useAuth();
  const [recentScans, setRecentScans] = useState([]);
  const [qrCount, setQrCount] = useState(0);
  const [popBusy, setPopBusy] = useState(false);

  const handleDashboardPopToggle = async (enable) => {
    setPopBusy(true);
    try {
      await heyoApi.setPopVisibility(enable);
      await updateProfile({ pop_enabled: enable });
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
      setPopBusy(false);
    }
  };

  useEffect(() => {
    Promise.all([heyoApi.listMyScanHistory(), heyoApi.listMyQrTokens()])
      .then(([scans, tokens]) => {
        setRecentScans(scans.slice(0, 4));
        setQrCount(
          tokens.filter((t) => !t.revoked_at && new Date(t.expires_at).getTime() > Date.now()).length
        );
      })
      .catch(() => {});
  }, []);

  const qrEnabledCount = Object.values(permissions || {}).filter((p) => p?.qr).length;

  return (
    <div className="heyo-container py-8 sm:py-12 space-y-8">
      {/* Greeting header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar
            name={profile?.display_name || profile?.username}
            src={profile?.avatar_url}
            size="lg"
          />
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-heyo-ink">
              Hello, {profile?.display_name || `@${profile?.username}`}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-heyo-muted">
              <span className="font-mono">@{profile?.username}</span>
              <span>·</span>
              <StatusBadge tone={profile?.private_mode ? 'sage' : 'amber'}>
                <Lock className="h-3 w-3" />
                {profile?.private_mode ? 'Private Mode ON' : 'Public Card Active'}
              </StatusBadge>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/qr"
            className="inline-flex items-center gap-2 rounded-2xl bg-heyo-coral px-5 py-2.5 text-sm font-semibold text-white shadow-soft hover:bg-heyo-coralHover transition-colors"
          >
            <QrCode className="h-4 w-4" />
            Generate HEYO QR
          </Link>
          <Link
            to="/profile/edit"
            className="inline-flex items-center gap-2 rounded-2xl border border-heyo-border bg-heyo-surface px-4 py-2.5 text-sm font-semibold hover:bg-heyo-sand"
          >
            <Edit3 className="h-4 w-4" />
            Edit profile
          </Link>
        </div>
      </div>

      {/* Quick Action Cards */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="rounded-xl bg-heyo-coralSoft p-2 text-heyo-coral">
              <QrCode className="h-5 w-5" />
            </span>
            <span className="font-display text-2xl font-bold">{qrCount}</span>
          </div>
          <div>
            <h2 className="font-semibold text-heyo-ink">Active QR Codes</h2>
            <p className="text-xs text-heyo-muted">Short-lived 10–120s tokens</p>
          </div>
          <Link to="/qr" className="inline-flex items-center gap-1 text-xs font-semibold text-heyo-coral hover:underline">
            Open generator <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="rounded-xl bg-heyo-amberSoft p-2 text-amber-800">
              <Radio className="h-5 w-5" />
            </span>
            <StatusBadge tone={profile?.pop_enabled ? 'sage' : 'neutral'}>
              {profile?.pop_enabled ? 'Visible' : 'Off'}
            </StatusBadge>
          </div>
          <div>
            <h2 className="font-semibold text-heyo-ink">HEYO POP Nearby</h2>
            <p className="text-xs text-heyo-muted">
              {profile?.pop_enabled
                ? `${popSnapshot?.nearby?.length || 0} opted-in people nearby`
                : 'POP is turned off'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleDashboardPopToggle(true)}
              disabled={popBusy}
              className={`rounded-xl px-2.5 py-1 text-xs font-bold transition-colors ${
                profile?.pop_enabled
                  ? 'bg-heyo-sage text-white'
                  : 'border border-heyo-border bg-heyo-canvas text-heyo-ink hover:bg-heyo-sand'
              }`}
            >
              ON
            </button>
            <button
              type="button"
              onClick={() => handleDashboardPopToggle(false)}
              disabled={popBusy}
              className={`rounded-xl px-2.5 py-1 text-xs font-bold transition-colors ${
                !profile?.pop_enabled
                  ? 'bg-red-600 text-white'
                  : 'border border-heyo-border bg-heyo-canvas text-heyo-muted hover:text-red-600'
              }`}
            >
              OFF
            </button>
            <button
              type="button"
              onClick={() => {
                setPopPillDismissed(false);
                setPopPopupOpen(true);
              }}
              className="text-xs font-semibold text-heyo-coral hover:underline ml-1"
            >
              Open popup
            </button>
            <Link to="/pop" className="inline-flex items-center gap-1 text-xs font-semibold text-heyo-sage hover:underline ml-auto">
              POP page <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="rounded-xl bg-heyo-sageSoft p-2 text-heyo-sage">
              <Shield className="h-5 w-5" />
            </span>
            <span className="font-display text-2xl font-bold">{qrEnabledCount}/8</span>
          </div>
          <div>
            <h2 className="font-semibold text-heyo-ink">QR Shared Fields</h2>
            <p className="text-xs text-heyo-muted">Explicitly approved fields</p>
          </div>
          <Link to="/privacy" className="inline-flex items-center gap-1 text-xs font-semibold text-heyo-coral hover:underline">
            Adjust permissions <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="rounded-xl bg-heyo-sand p-2 text-heyo-ink">
              <ExternalLink className="h-5 w-5" />
            </span>
            <span className="text-xs font-mono text-heyo-muted">/u/{profile?.username}</span>
          </div>
          <div>
            <h2 className="font-semibold text-heyo-ink">Public Card Link</h2>
            <p className="text-xs text-heyo-muted">
              {profile?.private_mode ? 'Locked by Private Mode' : 'Selective fields visible'}
            </p>
          </div>
          <Link
            to={`/u/${profile?.username}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-heyo-coral hover:underline"
          >
            View public card <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Card>
      </div>

      {/* Lower Split: Recent Scan Activity + Conversation Starters Check */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-heyo-coral" />
              <h2 className="font-display text-xl font-bold text-heyo-ink">Recent Scan Activity</h2>
            </div>
            <Link to="/activity" className="text-xs font-semibold text-heyo-coral hover:underline">
              Full history →
            </Link>
          </div>

          {recentScans.length === 0 ? (
            <p className="text-sm text-heyo-muted py-4">
              No QR scans recorded yet. Generate a temporary QR when meeting someone in person.
            </p>
          ) : (
            <div className="divide-y divide-heyo-border">
              {recentScans.map((scan) => (
                <div key={scan.id} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <p className="font-medium text-heyo-ink">{scan.qr_label}</p>
                    <p className="text-xs text-heyo-muted">
                      {new Date(scan.scanned_at).toLocaleString()} · {scan.client_hint}
                    </p>
                  </div>
                  <StatusBadge
                    tone={
                      scan.status === 'success'
                        ? 'sage'
                        : scan.status === 'revoked'
                        ? 'danger'
                        : 'neutral'
                    }
                  >
                    {scan.status}
                  </StatusBadge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-5 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-heyo-coral" />
            <h2 className="font-display text-xl font-bold text-heyo-ink">Your Icebreakers</h2>
          </div>

          {profile?.conversation_starters?.length ? (
            <ul className="space-y-2">
              {profile.conversation_starters.map((s, idx) => (
                <li
                  key={idx}
                  className="rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2.5 text-sm text-heyo-ink"
                >
                  “{s}”
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-heyo-muted">
              Add 2–3 gentle conversation starters so people know an easy first thing to ask you.
            </p>
          )}

          <Link
            to="/profile/edit"
            className="inline-block text-xs font-semibold text-heyo-coral hover:underline"
          >
            Update intro & icebreakers →
          </Link>
        </Card>
      </div>
    </div>
  );
}
