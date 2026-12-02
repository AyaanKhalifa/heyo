import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, RotateCcw, ShieldBan, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { heyoApi } from '../services/heyoApi';
import { Alert, Button, Card } from '../components/UI';

export function SettingsPage() {
  const { profile, permissions, signOut, refreshSession, notify } = useAuth();
  const navigate = useNavigate();

  const [blocked, setBlocked] = useState([]);
  const [confirmDelete, setConfirmDelete] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    heyoApi.listBlockedUsers().then(setBlocked).catch(() => {});
  }, []);

  const handleUnblock = async (targetUserId) => {
    try {
      await heyoApi.unblockUser(targetUserId);
      setBlocked((prev) => prev.filter((b) => b.blocked_id !== targetUserId));
      notify('User unblocked.');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleExportData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      profile,
      sharingPermissions: permissions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `heyo-profile-${profile?.username || 'export'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Your profile data JSON has been downloaded.');
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    if (confirmDelete.trim().toLowerCase() !== profile?.username) {
      return notify(`Type "${profile?.username}" exactly to confirm deletion.`, 'error');
    }
    setBusy(true);
    try {
      await heyoApi.deleteAccount();
      await signOut();
      notify('Your account and data have been permanently deleted.');
      navigate('/');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleResetDemo = async () => {
    heyoApi.resetDemoData();
    await refreshSession();
    notify('Local preview data reset to defaults.');
    navigate('/');
  };

  return (
    <div className="heyo-container py-8 sm:py-12 max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-heyo-ink">Account & Safety Settings</h1>
        <p className="mt-1 text-sm text-heyo-muted">
          Manage blocked users, export your information, or permanently delete your account.
        </p>
      </div>

      {/* Blocked Users */}
      <Card className="space-y-4">
        <div className="flex items-center gap-2">
          <ShieldBan className="h-5 w-5 text-heyo-coral" />
          <h2 className="font-display text-xl font-bold text-heyo-ink">Blocked Users</h2>
        </div>
        {blocked.length === 0 ? (
          <p className="text-sm text-heyo-muted">You have not blocked anyone.</p>
        ) : (
          <div className="divide-y divide-heyo-border">
            {blocked.map((item) => (
              <div key={item.blocked_id} className="flex items-center justify-between py-2.5 text-sm">
                <span className="font-mono">@{item.username}</span>
                <Button variant="secondary" size="sm" onClick={() => handleUnblock(item.blocked_id)}>
                  Unblock
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Export Data */}
      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-heyo-ink">Export your data</h2>
          <p className="text-xs text-heyo-muted">
            Download a JSON copy of your profile and sharing permissions anytime.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={handleExportData}>
          <Download className="h-4 w-4" /> Download JSON
        </Button>
      </Card>

      {heyoApi.mode === 'local-demo' && (
        <Card className="flex flex-wrap items-center justify-between gap-4 bg-heyo-sand/50">
          <div>
            <h2 className="font-display text-lg font-bold text-heyo-ink">Reset Local Preview Sandbox</h2>
            <p className="text-xs text-heyo-muted">
              Restores initial demo users, reserved usernames, and sample QR/POP state.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={handleResetDemo}>
            <RotateCcw className="h-4 w-4" /> Reset demo data
          </Button>
        </Card>
      )}

      {/* Permanent Account Deletion */}
      <Card className="border-red-200 bg-red-50/40 space-y-4">
        <div className="flex items-center gap-2 text-red-700">
          <Trash2 className="h-5 w-5" />
          <h2 className="font-display text-xl font-bold">Delete Account</h2>
        </div>
        <Alert type="error">
          This permanently deletes your profile, QR tokens, scan logs, POP sessions, and encrypted vault note. This cannot be undone.
        </Alert>
        <form onSubmit={handleDeleteAccount} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={confirmDelete}
            onChange={(e) => setConfirmDelete(e.target.value)}
            placeholder={`Type "${profile?.username}" to confirm`}
            className="flex-1 rounded-2xl border border-red-200 bg-white px-4 py-2 text-sm focus:outline-none focus:border-red-500"
          />
          <Button type="submit" variant="danger" disabled={busy}>
            {busy ? 'Deleting...' : 'Delete permanently'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
