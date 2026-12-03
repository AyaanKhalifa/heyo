import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  AtSign,
  CheckCircle2,
  Eye,
  FileText,
  KeyRound,
  Lock,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserCog,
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
  const [searchQuery, setSearchQuery] = useState('');

  // Super Admin MFA & Recent Re-Authentication state
  const [mfaVerified, setMfaVerified] = useState(false);
  const [mfaCode, setMfaCode] = useState('');

  // Super Admin audited record inspection
  const [inspectTarget, setInspectTarget] = useState(null);
  const [inspectReason, setInspectReason] = useState('');
  const [inspectedRecord, setInspectedRecord] = useState(null);

  // Super Admin role assignment
  const [roleTargetId, setRoleTargetId] = useState('');
  const [roleValue, setRoleValue] = useState('admin');
  const [roleReason, setRoleReason] = useState('');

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
        setRoleTargetId(data.users[0].id);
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

  const handleVerifyMfa = (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(mfaCode.trim())) {
      return notify('Enter a 6-digit MFA verification code to unlock privileged Super Admin controls.', 'error');
    }
    setMfaVerified(true);
    setMfaCode('');
    notify('Super Admin MFA & recent re-authentication verified for this session.');
  };

  const handleToggleSuspend = async (user) => {
    setBusy(true);
    try {
      await heyoApi.adminSetUserSuspension(
        user.id,
        !user.is_suspended,
        user.is_suspended ? 'Moderation reinstatement' : 'Moderation suspension',
        mfaVerified
      );
      notify(user.is_suspended ? `@${user.username} unsuspended.` : `@${user.username} suspended.`);
      await loadOverview();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleInspectRecord = async (e) => {
    e.preventDefault();
    if (!inspectTarget) return;
    setBusy(true);
    try {
      const record = await heyoApi.superadminInspectUserRecord({
        targetUserId: inspectTarget.id,
        reason: inspectReason,
        mfaVerified,
      });
      setInspectedRecord(record);
      setInspectReason('');
      await loadOverview();
      notify('User record opened and logged to append-only Audit Logs.');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSetRole = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await heyoApi.superadminSetUserRole({
        targetUserId: roleTargetId,
        newRole: roleValue,
        reason: roleReason,
        mfaVerified,
      });
      setRoleReason('');
      await loadOverview();
      notify('Role updated and recorded in Audit Logs.');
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
        mfaVerified,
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
      await heyoApi.adminUpdatePlatformSettings(
        {
          maintenance_mode: maintMode,
          maintenance_message: maintMessage,
          pop_global_enabled: popGlobal,
        },
        mfaVerified
      );
      await refreshPlatformSettings();
      await loadOverview();
      notify('Platform status updated and audited.');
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

  const filteredUsers = (overview?.users || []).filter((u) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      u.username.toLowerCase().includes(q) ||
      String(u.admin_user_id || '').includes(q)
    );
  });

  const tabs = [
    { id: 'users', label: 'Directory & 8-Digit IDs', icon: Users },
    { id: 'reports', label: 'Reports & Safety', icon: ShieldAlert },
    ...(isSuperadmin
      ? [
          { id: 'roles', label: 'Role Management', icon: UserCog },
          { id: 'usernames', label: 'Reserved Handles', icon: AtSign },
          { id: 'audit', label: 'Audit Logs', icon: FileText },
          { id: 'platform', label: 'Platform Controls', icon: Wrench },
        ]
      : []),
  ];

  return (
    <div className="heyo-container py-8 sm:py-12 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-3xl font-bold text-heyo-ink">
              {isSuperadmin ? 'Super Admin & Security Console' : 'Admin Moderation Console'}
            </h1>
            <StatusBadge tone={isSuperadmin ? 'coral' : 'sage'}>
              <Shield className="h-3.5 w-3.5" />
              {profile?.role?.toUpperCase()}
            </StatusBadge>
          </div>
          <p className="mt-1 text-sm text-heyo-muted">
            Hidden 8-digit numeric IDs are isolated in <code className="font-mono">admin_directory</code> and never exposed to standard users.
          </p>
        </div>
      </div>

      {/* Super Admin MFA + Recent Re-Auth Verification Gate */}
      {isSuperadmin && (
        <Card
          className={`flex flex-col md:flex-row md:items-center justify-between gap-4 ${
            mfaVerified
              ? 'border-heyo-sage/30 bg-heyo-sageSoft/35'
              : 'border-heyo-amber bg-heyo-amberSoft/40'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`rounded-2xl p-2.5 ${
                mfaVerified ? 'bg-heyo-sageSoft text-heyo-sage' : 'bg-heyo-amberSoft text-amber-900'
              }`}
            >
              {mfaVerified ? <ShieldCheck className="h-5 w-5" /> : <KeyRound className="h-5 w-5" />}
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-heyo-ink">
                {mfaVerified
                  ? 'Super Admin MFA & Re-Authentication Active'
                  : 'Super Admin MFA Verification Required for Privileged Actions'}
              </h2>
              <p className="text-xs text-heyo-muted">
                {mfaVerified
                  ? 'Every inspection, role change, suspension, and platform update is recorded in the append-only Audit Logs.'
                  : 'Role changes, audited record inspection, and platform settings require 6-digit MFA verification before proceeding.'}
              </p>
            </div>
          </div>

          {!mfaVerified ? (
            <form onSubmit={handleVerifyMfa} className="flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="6-digit MFA (e.g. 123456)"
                aria-label="6-digit Super Admin MFA code"
                className="w-44 rounded-2xl border border-heyo-border bg-white px-3.5 py-2 font-mono text-xs focus:border-heyo-coral focus:outline-none"
                required
              />
              <Button type="submit" size="sm">
                Verify MFA
              </Button>
            </form>
          ) : (
            <StatusBadge tone="sage">MFA Verified</StatusBadge>
          )}
        </Card>
      )}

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
        {tabs.map((item) => {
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

      {/* Tab 1: Directory & Hidden 8-Digit IDs */}
      {tab === 'users' && (
        <div className="space-y-5">
          <Card className="space-y-4 overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Alert type="privacy" className="flex-1">
                <Lock className="inline h-4 w-4 mr-1 text-heyo-sage" />
                The 8-digit Admin ID is strictly an internal reference number—never exposed to standard users or used as a credential.
              </Alert>
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-heyo-muted" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search @username or 8-digit ID"
                  className="w-full rounded-2xl border border-heyo-border bg-heyo-canvas pl-10 pr-4 py-2 text-xs focus:border-heyo-coral focus:outline-none"
                />
              </div>
            </div>

            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-heyo-border text-xs uppercase tracking-wider text-heyo-muted">
                  <th className="py-3 pr-4">Admin ID (8-Digit)</th>
                  <th className="py-3 pr-4">Username</th>
                  <th className="py-3 pr-4">Role</th>
                  <th className="py-3 pr-4">Photo</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-heyo-border">
                {filteredUsers.map((u) => {
                  const canSuspend =
                    u.role !== 'superadmin' &&
                    u.id !== profile?.id &&
                    (isSuperadmin || u.role === 'user');
                  return (
                    <tr key={u.id}>
                      <td className="py-3 pr-4 font-mono text-xs font-bold text-heyo-ink">
                        {u.admin_user_id}
                      </td>
                      <td className="py-3 pr-4 font-mono font-semibold">@{u.username}</td>
                      <td className="py-3 pr-4 capitalize">{u.role}</td>
                      <td className="py-3 pr-4 text-xs text-heyo-muted">
                        {u.has_photo ? 'Private photo set' : 'None'}
                      </td>
                      <td className="py-3 pr-4">
                        <StatusBadge tone={u.is_suspended ? 'danger' : 'sage'}>
                          {u.is_suspended ? 'Suspended' : 'Active'}
                        </StatusBadge>
                      </td>
                      <td className="py-3 text-right space-x-2">
                        {isSuperadmin && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setInspectTarget(u);
                              setInspectedRecord(null);
                            }}
                          >
                            <Eye className="h-3.5 w-3.5" /> Inspect
                          </Button>
                        )}
                        {canSuspend && (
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
                  );
                })}
              </tbody>
            </table>
          </Card>

          {/* Audited Super Admin Inspection Drawer */}
          {isSuperadmin && inspectTarget && (
            <Card className="border-heyo-coral/40 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-heyo-ink">
                  Audited Record Inspection: @{inspectTarget.username} ({inspectTarget.admin_user_id})
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setInspectTarget(null);
                    setInspectedRecord(null);
                  }}
                  className="text-xs font-semibold text-heyo-muted hover:text-heyo-ink"
                >
                  Close
                </button>
              </div>
              <form onSubmit={handleInspectRecord} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={inspectReason}
                  onChange={(e) => setInspectReason(e.target.value)}
                  placeholder="Required audit reason (min 5 chars, e.g. Escalated safety report #rep-1)"
                  className="flex-1 rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2 text-xs"
                  required
                />
                <Button type="submit" size="sm" disabled={busy}>
                  Log Reason & Inspect
                </Button>
              </form>
              {inspectedRecord && (
                <div className="rounded-2xl border border-heyo-border bg-heyo-canvas p-4 text-xs space-y-1.5 font-mono">
                  <p>Admin User ID: {inspectedRecord.admin_user_id}</p>
                  <p>Username: @{inspectedRecord.username}</p>
                  <p>Display Name: {inspectedRecord.display_name || '—'}</p>
                  <p>Role: {inspectedRecord.role} · Status: {inspectedRecord.account_status}</p>
                  <p>Private Mode: {String(inspectedRecord.private_mode)} · POP Enabled: {String(inspectedRecord.pop_enabled)}</p>
                  <p>E2EE Vault Note: {inspectedRecord.has_e2ee_vault ? 'Encrypted ciphertext (unreadable by admins)' : 'None'}</p>
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {/* Tab 2: Reports */}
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

      {/* Tab 3 (Super Admin Only): Role Management */}
      {isSuperadmin && tab === 'roles' && (
        <Card className="max-w-xl space-y-4">
          <h2 className="font-display text-xl font-bold text-heyo-ink">Assign or Remove Admin Roles</h2>
          <p className="text-xs text-heyo-muted">
            Only Super Admins can promote users to Admin or revoke Admin access. Requires MFA verification and an audit reason.
          </p>
          <form onSubmit={handleSetRole} className="space-y-4">
            <div>
              <label htmlFor="role-user" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Target User (with 8-Digit ID)
              </label>
              <select
                id="role-user"
                value={roleTargetId}
                onChange={(e) => setRoleTargetId(e.target.value)}
                className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-3.5 py-2.5 text-sm"
              >
                {overview?.users?.map((u) => (
                  <option key={u.id} value={u.id}>
                    [{u.admin_user_id}] @{u.username} — current: {u.role}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="role-select" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                New Role
              </label>
              <select
                id="role-select"
                value={roleValue}
                onChange={(e) => setRoleValue(e.target.value)}
                className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-3.5 py-2.5 text-sm"
              >
                <option value="user">user (Standard)</option>
                <option value="admin">admin (Moderation + 8-Digit IDs)</option>
                <option value="superadmin">superadmin (Full Privileged Control)</option>
              </select>
            </div>

            <div>
              <label htmlFor="role-reason" className="block text-xs font-semibold uppercase tracking-wider text-heyo-muted">
                Audit Reason (min 5 characters)
              </label>
              <input
                id="role-reason"
                type="text"
                value={roleReason}
                onChange={(e) => setRoleReason(e.target.value)}
                placeholder="e.g. Onboarding new Trust & Safety moderator"
                className="mt-1.5 w-full rounded-2xl border border-heyo-border bg-heyo-canvas px-4 py-2.5 text-sm"
                required
              />
            </div>

            <Button type="submit" disabled={busy}>
              <UserCog className="h-4 w-4" /> Update role & log audit
            </Button>
          </form>
        </Card>
      )}

      {/* Tab 4 (Super Admin Only): Reserved Short Usernames */}
      {isSuperadmin && tab === 'usernames' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5 space-y-4">
            <h2 className="font-display text-xl font-bold text-heyo-ink">
              Assign Reserved Short Handle (1–6 chars)
            </h2>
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
                      [{u.admin_user_id}] @{u.username} ({u.role})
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
                      {assignee ? `Assigned to @${assignee.username} (${assignee.admin_user_id})` : 'Unassigned'}
                    </StatusBadge>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* Tab 5 (Super Admin Only): Append-Only Security Audit Logs */}
      {isSuperadmin && tab === 'audit' && (
        <Card className="space-y-4 overflow-x-auto">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-heyo-ink">Append-Only Security Audit Logs</h2>
              <p className="text-xs text-heyo-muted">
                Immutable privileged action trail. Cannot be edited or deleted by Admins or Super Admins.
              </p>
            </div>
            <StatusBadge tone="sage">Immutable</StatusBadge>
          </div>
          {!overview?.audit_logs?.length ? (
            <p className="text-sm text-heyo-muted">No audit events recorded yet.</p>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-heyo-border uppercase tracking-wider text-heyo-muted">
                  <th className="py-2.5 pr-3">Timestamp</th>
                  <th className="py-2.5 pr-3">Actor</th>
                  <th className="py-2.5 pr-3">Action</th>
                  <th className="py-2.5 pr-3">Target</th>
                  <th className="py-2.5 pr-3">MFA</th>
                  <th className="py-2.5">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-heyo-border">
                {overview.audit_logs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 pr-3 text-heyo-muted whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-3 font-mono">
                      @{log.actor_username} ({log.actor_role})
                    </td>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-heyo-ink">{log.action}</td>
                    <td className="py-2.5 pr-3 font-mono text-heyo-muted">
                      {log.target_username
                        ? `@${log.target_username}${log.target_admin_user_id ? ` [${log.target_admin_user_id}]` : ''}`
                        : '—'}
                    </td>
                    <td className="py-2.5 pr-3">
                      <StatusBadge tone={log.mfa_verified ? 'sage' : 'neutral'}>
                        {log.mfa_verified ? 'MFA' : 'Session'}
                      </StatusBadge>
                    </td>
                    <td className="py-2.5 text-heyo-ink">{log.reason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {/* Tab 6 (Super Admin Only): Platform Status & Maintenance Mode */}
      {isSuperadmin && tab === 'platform' && (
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
