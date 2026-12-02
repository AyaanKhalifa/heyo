import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Flag, Lock, ShieldBan } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { heyoApi } from '../services/heyoApi';
import { ProfileCard } from '../components/ProfileCard';
import { Alert, Button, Card } from '../components/UI';

export function PublicProfilePage() {
  const { username } = useParams();
  const { profile: viewer, notify } = useAuth();

  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    heyoApi
      .getPublicProfile(username)
      .then((res) => {
        if (active) setResult(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [username]);

  const handleBlock = async () => {
    if (!result?.profile?.owner_id) return;
    try {
      await heyoApi.blockUser(result.profile.owner_id);
      notify(`Blocked @${result.profile.username}. They can no longer view or reach you.`);
      setResult({ ok: false, status: 'not_found' });
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleReport = async (e) => {
    e.preventDefault();
    try {
      await heyoApi.submitReport({
        reportedUserId: result?.profile?.owner_id || null,
        context: 'profile',
        reason: reportReason,
      });
      notify('Report submitted to moderation team.');
      setReportOpen(false);
      setReportReason('');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  if (loading) {
    return (
      <div className="heyo-container py-16 max-w-xl">
        <Card className="animate-pulse space-y-4">
          <div className="h-8 w-44 rounded-xl bg-heyo-sand" />
          <div className="h-24 rounded-2xl bg-heyo-sand" />
        </Card>
      </div>
    );
  }

  if (!result?.ok) {
    return (
      <div className="heyo-container py-16 max-w-xl text-center space-y-4">
        <Card className="py-12 space-y-3">
          <h1 className="font-display text-2xl font-bold text-heyo-ink">Profile unavailable</h1>
          <p className="text-sm text-heyo-muted">
            @{username} does not exist, is suspended, or is not available to view.
          </p>
          <div className="pt-2">
            <Link to="/" className="text-sm font-semibold text-heyo-coral hover:underline">
              Return home
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  if (result.private_mode) {
    return (
      <div className="heyo-container py-16 max-w-xl">
        <Card className="text-center py-12 space-y-4">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-heyo-sageSoft text-heyo-sage">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-heyo-ink">@{result.profile.username}</h1>
          <p className="mx-auto max-w-sm text-sm text-heyo-muted">
            This person has <strong>Private Mode</strong> enabled. Their introduction card is only shared in person via a temporary HEYO QR or mutual-consent HEYO POP.
          </p>
          <div className="pt-2 flex justify-center gap-3">
            <Link
              to="/scan"
              className="rounded-2xl bg-heyo-coral px-5 py-2.5 text-sm font-semibold text-white hover:bg-heyo-coralHover"
            >
              Scan their QR instead
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const isOwnCard = viewer?.username === result.profile.username;

  return (
    <div className="heyo-container py-10 max-w-2xl space-y-5">
      <ProfileCard
        profile={result.profile}
        channelBadge="Public Card"
        footerSlot={
          viewer && !isOwnCard && result.profile.owner_id ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-heyo-muted">Safety tools</span>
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
            <Alert type="info" title="Report profile">
              Reports go to the safety team. Only share what is needed.
            </Alert>
            <input
              type="text"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Reason (e.g. spam links, impersonation)"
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
