import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  AtSign,
  CheckCircle2,
  Lock,
  Shield,
  ShieldAlert,
  Users,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { heyoApi } from '../services/heyoApi';
import { Alert, Button, Card, StatusBadge } from '../components/UI';

export function AdminDashboardPage() {
  const { profile, refreshPlatformSettings, notify } = useAuth();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('users');

  // Superadmin reserved username assignment form
  const [targetUserId, setTargetUserId] = useState('');
  const [shortUsername, setShortUsername] = useState('');
  const [assignNote, setAssignNote] = useState('');

  // Maintenance settings
  const [maintMode, setMaintMode] = useState(false);
  const [maintMessage, setMaintMessage] = useState('');
  const [popGlobal, setPopGlobal] = useState(true);
  const [busy, setBusy] = useState(false);

  const isSuperadmin = profile?.role === 'superadmin';

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await heyoApi.adminGetOverview();
      setOverview(data);
      setMaintMode(Boolean(data.platform_settings?.maintenance_mode));
      setMaintMessage(data.platform_settings?.maintenance_message || '');
      setPopGlobal(Boolean(data.platform_settings?.pop_global_enabled));
      if (!targetUserId && data.users?.length) {
        setTargetUserId(data.users[0].id);
      }
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [notify, targetUserId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleToggleSuspend = async (user) => {
    setBusy(true);
    try {
      await heyoApi.adminSetUserSuspension(user.id, !user.is_suspended);
      notify(user.is_suspended ? `@${user.username} unsuspended.` : `@${user.username} suspended.`);
      await loadOverview();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignShortUsername = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await heyoApi.superadminAssignReservedUsername({
        targetUserId,
        shortUsername,
        note: assignNote,
      });
      notify(`Reserved handle @${shortUsername.trim().toLowerCase()} assigned.`);
      setShortUsername('');
      setAssignNote('');
      await loadOverview();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateReport = async (reportId, status) => {
    setBusy(true);
    try {
      await heyoApi.adminUpdateReportStatus(reportId, status, `Updated by ${profile.role}`);
      notify(`Report marked ${status}.`);
      await loadOverview();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePlatform = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await heyoApi.adminUpdatePlatformSettings({
        maintenance_mode: maintMode,
        maintenance_message: maintMessage,
        pop_global_enabled: popGlobal,
      });
      await refreshPlatformSettings();
      await loadOverview();
      notify('Platform status updated.');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !overview) {
    return (
      <div className="heyo-container py-12">
        <Card className="py-12 text-center text-sm text-heyo-muted">Loading admin overview...</Card>
      </div>
    );
  }

  return (
    <div className="heyo-container py-8 sm:py-12 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-3xl font-bold text-heyo-ink">Admin & Trust Console</h1>
            <StatusBadge tone={isSuperadmin ? 'coral' : 'sage'}>
              <Shield className="h-3.5 w-3.5" />
              {profile?.role?.toUpperCase()}
            </StatusBadge>
          </div>
          <p className="mt-1 text-sm text-heyo-muted">
            Privacy-scoped moderation: admins see safety metadata & reports—never private intros, hidden fields, or E2EE vault notes.
          </p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        {[
          { label: 'Users', value: overview?.stats?.total_users ?? 0 },
          { label: 'Suspended', value: overview?.stats?.suspended_users ?? 0 },
          { label: 'Active QRs', value: overview?.stats?.active_qr_tokens ?? 0 },
          { label: 'Total Scans', value: overview?.stats?.total_qr_scans ?? 0 },
          { label: 'Open Reports', value: overview?.stats?.open_reports ?? 0 },
          { label: 'POP Active', value: overview?.stats?.active_pop_sessions ?? 0 },
        ].map((stat) => (
          <Card key={stat.label} className="p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-heyo-muted">{stat.label}</p>
            <p className="mt-1 font-display text-2xl font-bold text-heyo-ink">{stat.value}</p>
          </Card>
        ))}
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-heyo-border pb-3">
        {[
          { id: 'users', label: 'User Management', icon: Users },
          { id: 'usernames', label: 'Reserved Usernames (1–6 chars)', icon: AtSign },
          { id: 'reports', label: 'Reports & Abuse', icon: ShieldAlert },
          { id: 'platform', label: 'Platform & Maintenance', icon: Wrench },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-sm font-semibold transition-colors ${
                tab === item.id
                  ? 'bg-heyo-ink text-white'
                  : 'bg-heyo-sand text-heyo-muted hover:text-heyo-ink'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Users */}
      {tab === 'users' && (
        <Card className="space-y-4 overflow-x-auto">
          <Alert type="privacy">
            <Lock className="inline h-4 w-4 mr-1 text-heyo-sage" />
            Enforced Least-Privilege: this table intentionally omits users' private introductions, social links, and encrypted vault notes.
          </Alert>
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-heyo-border text-xs uppercase tracking-wider text-heyo-muted">
                <th className="py-3 pr-4">Username</th>
                <th className="py-3 pr-4">Role</th>
                <th className="py-3 pr-4">Privacy</th>
                <th className="py-3 pr-4">E2EE Vault</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-heyo-border">
              {overview?.users?.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 pr-4 font-mono font-semibold">@{u.username}</td>
                  <td className="py-3 pr-4 capitalize">{u.role}</td>
                  <td className="py-3 pr-4">
                    <StatusBadge tone={u.private_mode ? 'sage' : 'amber'}>
                      {u.private_mode ? 'Private' : 'Public Card'}
                    </StatusBadge>
                  </td>
                  <td className="py-3 pr-4 text-xs text-heyo-muted">
                    {u.has_e2ee_vault ? 'Ciphertext stored (unreadable)' : 'None'}
                  </td>
                  <td className="py-3 pr-4">
                    <StatusBadge tone={u.is_suspended ? 'danger' : 'sage'}>
                      {u.is_suspended ? 'Suspended' : 'Active'}
                    </StatusBadge>
                  </td>
                  <td className="py-3 text-right">
                    {u.role !== 'superadmin' && u.id !== profile?.id && (
                      <Button
                        variant={u.is_suspended ? 'sage' : 'secondary'}
                        size="sm"
                        onClick={() => handleToggleSuspend(u)}
                        disabled={busy}
                      >
                        {u.is_suspended ? 'Reinstate' : 'Suspend'}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* Tab 2: Reserved Short Usernames */}
      {tab === 'usernames' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5 space-y-4">
            <h2 className="font-display text-xl font-bold text-heyo-ink">
              Assign Reserved Short Handle (1–6 chars)
            </h2>
            {!isSuperadmin ? (
              <Alert type="error" title="Superadmin permission required">
                Your role is <strong>admin</strong>. Only authorized <strong>superadmin</strong> accounts can assign 1–6 character reserved usernames.
              </Alert>
            ) : (
              <form onSubmit={handleAssignShortUsername} className="space-y-4">
                <div>
                  <label htmlFor="res-user" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                    Target Account
                  </label>
                  <select
                    id="res-user"
                    value={targetUserId}
                    onChange={(e) => setTargetUserId(e.target.value)}
                    className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-3.5 py-2.5 text-sm"
                  >
                    {overview?.users?.map((u) => (
                      <option key={u.id} value={u.id}>
                        @{u.username} ({u.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="res-handle" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                    Short Username (1–6 chars)
                  </label>
                  <input
                    id="res-handle"
                    type="text"
                    maxLength={6}
                    value={shortUsername}
                    onChange={(e) => setShortUsername(e.target.value)}
                    placeholder="maya"
                    className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2.5 font-mono text-sm"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="res-note" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                    Assignment Note
                  </label>
                  <input
                    id="res-note"
                    type="text"
                    value={assignNote}
                    onChange={(e) => setAssignNote(e.target.value)}
                    placeholder="e.g. Community host handle"
                    className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2.5 text-sm"
                  />
                </div>

                <Button type="submit" className="w-full" disabled={busy}>
                  Assign reserved username
                </Button>
              </form>
            )}
          </Card>

          <Card className="lg:col-span-7 space-y-4">
            <h2 className="font-display text-xl font-bold text-heyo-ink">Reserved Registry</h2>
            <div className="divide-y divide-heyo-border">
              {overview?.reserved_usernames?.map((item) => {
                const assignee = overview.users?.find((u) => u.id === item.assigned_to_user_id);
                return (
                  <div key={item.username} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <div>
                      <span className="font-mono font-bold text-heyo-ink">@{item.username}</span>
                      {item.note && <p className="text-xs text-heyo-muted">{item.note}</p>}
                    </div>
                    <StatusBadge tone={assignee ? 'sage' : 'neutral'}>
                      {assignee ? `Assigned to @${assignee.username}` : 'Unassigned'}
                    </StatusBadge>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* Tab 3: Reports */}
      {tab === 'reports' && (
        <Card className="space-y-4">
          <h2 className="font-display text-xl font-bold text-heyo-ink">Abuse & Safety Reports</h2>
          {overview?.reports?.length === 0 ? (
            <p className="text-sm text-heyo-muted">No safety reports at this time.</p>
          ) : (
            <div className="divide-y divide-heyo-border">
              {overview.reports.map((rep) => (
                <div key={rep.id} className="py-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StatusBadge tone={rep.status === 'open' ? 'danger' : rep.status === 'resolved' ? 'sage' : 'amber'}>
                        {rep.status}
                      </StatusBadge>
                      <span className="text-xs uppercase font-semibold text-heyo-muted">{rep.context}</span>
                      <span className="font-semibold text-sm text-heyo-ink">{rep.reason}</span>
                    </div>
                    <span className="text-xs text-heyo-muted">
                      {new Date(rep.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs text-heyo-muted">
                    Reporter: <span className="font-mono">@{rep.reporter_username}</span> · Target:{' '}
                    <span className="font-mono">@{rep.reported_username}</span>
                  </p>
                  {rep.details && <p className="text-sm text-heyo-ink bg-heyo-canvas rounded-xl p-3">{rep.details}</p>}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {['reviewing', 'resolved', 'dismissed'].map((nextStatus) => (
                      <Button
                        key={nextStatus}
                        variant="secondary"
                        size="sm"
                        onClick={() => handleUpdateReport(rep.id, nextStatus)}
                        disabled={busy || rep.status === nextStatus}
                      >
                        Mark {nextStatus}
                      </Button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Tab 4: Platform Status & Maintenance Mode */}
      {tab === 'platform' && (
        <Card className="max-w-2xl space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-heyo-ink">Platform Controls</h2>
            <StatusBadge tone={maintMode ? 'danger' : 'sage'}>
              {maintMode ? (
                <>
                  <AlertTriangle className="h-3.5 w-3.5" /> Maintenance ON
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Operational
                </>
              )}
            </StatusBadge>
          </div>

          <form onSubmit={handleSavePlatform} className="space-y-4">
            <label className="flex items-center justify-between rounded-2xl border border-heyo-border bg-heyo-canvas p-4 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-heyo-ink">Maintenance Mode</p>
                <p className="text-xs text-heyo-muted">
                  Routes non-admin visitors to the Maintenance page during critical updates.
                </p>
              </div>
              <input
                type="checkbox"
                checked={maintMode}
                onChange={(e) => setMaintMode(e.target.checked)}
                className="h-5 w-5 accent-heyo-coral"
              />
            </label>

            <div>
              <label htmlFor="maint-msg" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Maintenance Banner Message
              </label>
              <textarea
                id="maint-msg"
                rows={2}
                value={maintMessage}
                onChange={(e) => setMaintMessage(e.target.value)}
                className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2 text-sm"
              />
            </div>

            <label className="flex items-center justify-between rounded-2xl border border-heyo-border bg-heyo-canvas p-4 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-heyo-ink">Global HEYO POP Discovery</p>
                <p className="text-xs text-heyo-muted">
                  Kill switch to pause POP proximity matching platform-wide if needed.
                </p>
              </div>
              <input
                type="checkbox"
                checked={popGlobal}
                onChange={(e) => setPopGlobal(e.target.checked)}
                className="h-5 w-5 accent-heyo-sage"
              />
            </label>

            <Button type="submit" disabled={busy}>
              <Activity className="h-4 w-4" /> Save platform status
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}
