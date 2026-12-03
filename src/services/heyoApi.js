import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';
import { fileToSafeImageDataUrl, validateProfilePhotoFile } from '../utils/imageUpload';
import {
  QR_EXPIRY_OPTIONS,
  sanitizeText,
  validateEmail,
  validateSafeUrl,
  validateUsername,
} from '../utils/validation';
import { mockBackend } from './mockBackend';
import { DEFAULT_PERMISSIONS, mergePermissions } from './permissions';

/**
 * Unified HEYO Backend Service Boundary.
 * - When VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are provided, talks directly to Supabase Auth, PostgreSQL RLS, and RPCs.
 * - Otherwise uses the local sandbox backend so all 20 pages and security validations can be tested immediately.
 */
export const heyoApi = {
  mode: isSupabaseConfigured ? 'supabase' : 'local-demo',

  resetDemoData() {
    if (!isSupabaseConfigured) {
      return mockBackend.resetDemoData();
    }
    return null;
  },

  async getPlatformSettings() {
    if (!isSupabaseConfigured) return mockBackend.getPlatformSettings();
    const { data, error } = await supabase.from('platform_settings').select('*').eq('id', 1).single();
    if (error) throw new Error(error.message);
    return data;
  },

  async getSession() {
    if (!isSupabaseConfigured) return mockBackend.getSession();
    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    if (sessionErr) throw new Error(sessionErr.message);
    const user = sessionData?.session?.user;
    if (!user) return null;

    const [{ data: profile, error: profErr }, { data: permRow }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).single(),
      supabase.from('sharing_permissions').select('permissions').eq('user_id', user.id).single(),
    ]);

    if (profErr) throw new Error(profErr.message);
    return {
      user: { id: user.id, email: user.email },
      profile,
      permissions: mergePermissions(permRow?.permissions),
    };
  },

  async signUp({ email, password, username, displayName }) {
    if (!isSupabaseConfigured) return mockBackend.signUp({ email, password, username, displayName });

    const emailCheck = validateEmail(email);
    if (!emailCheck.valid) throw new Error(emailCheck.error);
    const userCheck = validateUsername(username, { allowReserved: false });
    if (!userCheck.valid) throw new Error(userCheck.error);

    const cleanDisplayName = sanitizeText(displayName || userCheck.normalized, 60);

    const { data, error } = await supabase.auth.signUp({
      email: emailCheck.email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
        data: {
          username: userCheck.normalized,
          display_name: cleanDisplayName,
        },
      },
    });
    if (error) throw new Error(error.message);

    const user = data.user;
    if (!user) throw new Error('Check your email to confirm your account before signing in.');

    if (!data.session) {
      throw new Error('Account created! Please check your email and click the confirmation link, then log in.');
    }

    // Ensure profile + sharing_permissions exist if trigger wasn't applied
    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', user.id)
      .maybeSingle();

    if (!existingProfile) {
      const { error: profError } = await supabase.from('profiles').insert({
        id: user.id,
        username: userCheck.normalized,
        display_name: cleanDisplayName,
        private_mode: true,
        pop_enabled: false,
      });
      if (profError) throw new Error(profError.message);

      await supabase.from('sharing_permissions').upsert({
        user_id: user.id,
        permissions: DEFAULT_PERMISSIONS,
      });
    }

    return this.getSession();
  },

  async signIn({ email, password }) {
    if (!isSupabaseConfigured) return mockBackend.signIn({ email, password });
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw new Error(error.message);
    return this.getSession();
  },

  async signInDemo(roleOrEmail) {
    if (isSupabaseConfigured) {
      throw new Error('Quick demo sign-in is only available in local preview mode.');
    }
    return mockBackend.signInDemo(roleOrEmail);
  },

  async signOut() {
    if (!isSupabaseConfigured) return mockBackend.signOut();
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
  },

  async uploadProfilePhoto(file) {
    const validated = await validateProfilePhotoFile(file);
    if (!isSupabaseConfigured) {
      const dataUrl = await fileToSafeImageDataUrl(file, validated.mime);
      return mockBackend.uploadProfilePhoto({
        dataUrl,
        randomFileName: validated.randomFileName,
      });
    }

    const session = await this.getSession();
    if (!session) throw new Error('Authentication required.');

    const storagePath = `${session.user.id}/${validated.randomFileName}`;
    const { error: uploadErr } = await supabase.storage
      .from('heyo-profile-photos')
      .upload(storagePath, file, {
        contentType: validated.mime,
        upsert: false,
      });
    if (uploadErr) throw new Error(uploadErr.message);

    // Clean up old photo if present
    if (session.profile?.profile_photo_path) {
      await supabase.storage
        .from('heyo-profile-photos')
        .remove([session.profile.profile_photo_path])
        .catch(() => {});
    }

    // Generate short-lived signed URL for owner preview
    const { data: signed } = await supabase.storage
      .from('heyo-profile-photos')
      .createSignedUrl(storagePath, 3600);

    return this.updateProfile({
      profile_photo_path: storagePath,
      avatar_url: signed?.signedUrl || '',
    });
  },

  async removeProfilePhoto() {
    if (!isSupabaseConfigured) return mockBackend.removeProfilePhoto();
    const session = await this.getSession();
    if (!session) throw new Error('Authentication required.');
    if (session.profile?.profile_photo_path) {
      await supabase.storage
        .from('heyo-profile-photos')
        .remove([session.profile.profile_photo_path])
        .catch(() => {});
    }
    return this.updateProfile({ profile_photo_path: null, avatar_url: '' });
  },

  async updateProfile(updates) {
    if (!isSupabaseConfigured) return mockBackend.updateProfile(updates);
    const session = await this.getSession();
    if (!session) throw new Error('Authentication required.');

    if (updates.avatar_url) {
      const check = validateSafeUrl(updates.avatar_url);
      if (!check.valid) throw new Error(check.error);
    }

    const { data, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', session.user.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  async updatePermissions(nextPermissions) {
    if (!isSupabaseConfigured) return mockBackend.updatePermissions(nextPermissions);
    const session = await this.getSession();
    if (!session) throw new Error('Authentication required.');
    const merged = mergePermissions(nextPermissions);
    const { error } = await supabase
      .from('sharing_permissions')
      .upsert({ user_id: session.user.id, permissions: merged, updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
    return merged;
  },

  async deleteAccount() {
    if (!isSupabaseConfigured) return mockBackend.deleteAccount();
    const session = await this.getSession();
    if (!session) throw new Error('Authentication required.');
    const { error } = await supabase.from('profiles').delete().eq('id', session.user.id);
    if (error) throw new Error(error.message);
    await supabase.auth.signOut();
    return true;
  },

  async createQrToken({ durationSeconds, label = '' }) {
    if (!isSupabaseConfigured) return mockBackend.createQrToken({ durationSeconds, label });
    if (!QR_EXPIRY_OPTIONS.includes(Number(durationSeconds))) {
      throw new Error('QR expiry must be 10, 30, 60, or 120 seconds.');
    }
    const { data, error } = await supabase.rpc('create_qr_token', {
      p_duration_seconds: Number(durationSeconds),
      p_label: sanitizeText(label, 60),
    });
    if (error) throw new Error(error.message);
    return data;
  },

  async revokeQrToken(tokenId) {
    if (!isSupabaseConfigured) return mockBackend.revokeQrToken(tokenId);
    const { data, error } = await supabase
      .from('qr_tokens')
      .update({ revoked_at: new Date().toISOString() })
      .eq('id', tokenId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  async listMyQrTokens() {
    if (!isSupabaseConfigured) return mockBackend.listMyQrTokens();
    const { data, error } = await supabase
      .from('qr_tokens')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return data || [];
  },

  async listMyScanHistory() {
    if (!isSupabaseConfigured) return mockBackend.listMyScanHistory();
    const { data, error } = await supabase
      .from('qr_scans')
      .select('*, qr_tokens(label, duration_seconds)')
      .order('scanned_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []).map((row) => ({
      ...row,
      qr_label: row.qr_tokens?.label || 'Temporary QR',
      duration_seconds: row.qr_tokens?.duration_seconds || 30,
    }));
  },

  async clearMyScanHistory() {
    if (!isSupabaseConfigured) return mockBackend.clearMyScanHistory();
    const session = await this.getSession();
    if (!session) throw new Error('Authentication required.');
    const { error } = await supabase.from('qr_scans').delete().eq('owner_id', session.user.id);
    if (error) throw new Error(error.message);
  },

  async resolveQrToken(tokenStr, clientHint = 'Web Browser') {
    if (!isSupabaseConfigured) return mockBackend.resolveQrToken(tokenStr, clientHint);
    const { data, error } = await supabase.rpc('resolve_qr_token', {
      p_token: tokenStr,
      p_client_hint: sanitizeText(clientHint, 80),
    });
    if (error) throw new Error(error.message);
    return data;
  },

  async getPublicProfile(username) {
    if (!isSupabaseConfigured) return mockBackend.getPublicProfile(username);
    const { data, error } = await supabase.rpc('get_public_profile', { p_username: username });
    if (error) throw new Error(error.message);
    return data;
  },

  async getPopState() {
    if (!isSupabaseConfigured) return mockBackend.getPopState();
    const { data, error } = await supabase.rpc('get_pop_state');
    if (error) throw new Error(error.message);
    return data;
  },

  async setPopVisibility(enabled, options) {
    if (!isSupabaseConfigured) return mockBackend.setPopVisibility(enabled, options);
    const session = await this.getSession();
    if (!session) throw new Error('Authentication required.');
    await this.updateProfile({ pop_enabled: Boolean(enabled) });
    const { data, error } = await supabase.rpc('upsert_pop_session', {
      p_enabled: Boolean(enabled),
      p_zone: sanitizeText(options?.proximityZone || 'Within ~8m', 50),
      p_proximity_hash: sanitizeText(options?.proximityHash || 'global-demo-space', 64),
      p_device_type: sanitizeText(options?.deviceType || 'Web Browser', 32),
    });
    if (error) throw new Error(error.message);
    return data;
  },

  /**
   * Subscribes to real-time internet POP updates (no Bluetooth required):
   * - Supabase Realtime Postgres Changes + Broadcast channel when Supabase is configured.
   * - BroadcastChannel + localStorage storage events across browser tabs in local preview mode.
   */
  subscribeToPopRealtime({ userId, proximityHash = 'global-demo-space', onUpdate }) {
    if (!userId || typeof onUpdate !== 'function') return () => {};

    if (isSupabaseConfigured && supabase) {
      const channel = supabase
        .channel(`heyo-pop-${proximityHash}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'pop_requests', filter: `to_user_id=eq.${userId}` },
          () => onUpdate({ reason: 'pop_request' })
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'pop_sessions' },
          () => onUpdate({ reason: 'pop_session' })
        )
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    }

    let bc = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('heyo_pop_realtime');
        bc.onmessage = (event) => onUpdate(event?.data || { reason: 'broadcast' });
      }
    } catch {
      bc = null;
    }

    const handleStorage = (e) => {
      if (e.key === 'heyo_local_db_v1') {
        onUpdate({ reason: 'storage' });
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      if (bc) bc.close();
      window.removeEventListener('storage', handleStorage);
    };
  },

  async sendPopRequest(payload) {
    if (!isSupabaseConfigured) return mockBackend.sendPopRequest(payload);
    const session = await this.getSession();
    if (!session) throw new Error('Authentication required.');
    const { data, error } = await supabase
      .from('pop_requests')
      .insert({
        from_user_id: session.user.id,
        to_user_id: payload.toUserId,
        icebreaker: sanitizeText(payload.icebreaker || '', 140),
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  async respondPopRequest(payload) {
    if (!isSupabaseConfigured) return mockBackend.respondPopRequest(payload);
    const { data, error } = await supabase
      .from('pop_requests')
      .update({
        status: payload.accept ? 'accepted' : 'declined',
        responded_at: new Date().toISOString(),
      })
      .eq('id', payload.requestId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  async simulateIncomingPopPing() {
    if (isSupabaseConfigured) {
      throw new Error('POP ping simulation is only available in local preview mode.');
    }
    return mockBackend.simulateIncomingPopPing();
  },

  async blockUser(targetUserId) {
    if (!isSupabaseConfigured) return mockBackend.blockUser(targetUserId);
    const session = await this.getSession();
    if (!session) throw new Error('Authentication required.');
    const { error } = await supabase.from('blocks').insert({
      blocker_id: session.user.id,
      blocked_id: targetUserId,
    });
    if (error) throw new Error(error.message);
    return true;
  },

  async unblockUser(targetUserId) {
    if (!isSupabaseConfigured) return mockBackend.unblockUser(targetUserId);
    const session = await this.getSession();
    if (!session) throw new Error('Authentication required.');
    const { error } = await supabase
      .from('blocks')
      .delete()
      .eq('blocker_id', session.user.id)
      .eq('blocked_id', targetUserId);
    if (error) throw new Error(error.message);
    return true;
  },

  async listBlockedUsers() {
    if (!isSupabaseConfigured) return mockBackend.listBlockedUsers();
    const { data, error } = await supabase.from('blocks').select('blocked_id, created_at');
    if (error) throw new Error(error.message);
    return data || [];
  },

  async submitReport(payload) {
    if (!isSupabaseConfigured) return mockBackend.submitReport(payload);
    const session = await this.getSession();
    if (!session) throw new Error('Authentication required.');
    const { data, error } = await supabase
      .from('reports')
      .insert({
        reporter_id: session.user.id,
        reported_user_id: payload.reportedUserId || null,
        context: payload.context || 'general',
        reason: sanitizeText(payload.reason, 120),
        details: sanitizeText(payload.details, 800),
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  async submitContactMessage(payload) {
    if (!isSupabaseConfigured) return mockBackend.submitContactMessage(payload);
    const { data, error } = await supabase
      .from('contact_messages')
      .insert({
        name: sanitizeText(payload.name, 80),
        email: payload.email.trim().toLowerCase(),
        topic: sanitizeText(payload.topic || 'general', 40),
        message: sanitizeText(payload.message, 2000),
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  async adminGetOverview() {
    if (!isSupabaseConfigured) return mockBackend.adminGetOverview();
    const { data: overview, error } = await supabase.rpc('admin_get_overview');
    if (error) throw new Error(error.message);

    const [{ data: reports }, { data: reserved }, { data: settings }, auditRes] = await Promise.all([
      supabase.from('reports').select('*').order('created_at', { ascending: false }),
      supabase.from('reserved_usernames').select('*'),
      supabase.from('platform_settings').select('*').eq('id', 1).single(),
      supabase.rpc('superadmin_get_audit_logs').then((r) => r).catch(() => ({ data: null })),
    ]);

    return {
      stats: {
        total_users: overview.total_users,
        suspended_users: overview.suspended_users,
        active_qr_tokens: overview.active_qr_tokens,
        total_qr_scans: overview.total_qr_scans,
        open_reports: overview.open_reports,
        active_pop_sessions: overview.active_pop_sessions,
      },
      users: overview.users || [],
      reports: reports || [],
      reserved_usernames: reserved || [],
      platform_settings: settings || {},
      audit_logs: auditRes?.data || null,
    };
  },

  async adminSetUserSuspension(targetUserId, suspended, reason = 'Moderation review', mfaVerified = false) {
    if (!isSupabaseConfigured) {
      return mockBackend.adminSetUserSuspension(targetUserId, suspended, reason, mfaVerified);
    }
    const { error } = await supabase.rpc('admin_set_user_suspension', {
      p_target_user_id: targetUserId,
      p_suspended: Boolean(suspended),
      p_reason: sanitizeText(reason, 300),
    });
    if (error) throw new Error(error.message);
    return true;
  },

  async adminUpdateReportStatus(reportId, status, resolutionNote = '') {
    if (!isSupabaseConfigured) return mockBackend.adminUpdateReportStatus(reportId, status, resolutionNote);
    const { data, error } = await supabase
      .from('reports')
      .update({ status, resolution_note: sanitizeText(resolutionNote, 300) })
      .eq('id', reportId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  async adminUpdatePlatformSettings(updates, mfaVerified = false) {
    if (!isSupabaseConfigured) return mockBackend.adminUpdatePlatformSettings(updates, mfaVerified);
    const { data, error } = await supabase
      .from('platform_settings')
      .update(updates)
      .eq('id', 1)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  async superadminSetUserRole({ targetUserId, newRole, reason, mfaVerified = false }) {
    if (!isSupabaseConfigured) {
      return mockBackend.superadminSetUserRole({ targetUserId, newRole, reason, mfaVerified });
    }
    const { data, error } = await supabase.rpc('superadmin_set_user_role', {
      p_target_user_id: targetUserId,
      p_new_role: newRole,
      p_reason: sanitizeText(reason, 300),
    });
    if (error) throw new Error(error.message);
    return data;
  },

  async superadminInspectUserRecord({ targetUserId, reason, mfaVerified = false }) {
    if (!isSupabaseConfigured) {
      return mockBackend.superadminInspectUserRecord({ targetUserId, reason, mfaVerified });
    }
    const { data, error } = await supabase.rpc('superadmin_inspect_user_record', {
      p_target_user_id: targetUserId,
      p_reason: sanitizeText(reason, 300),
    });
    if (error) throw new Error(error.message);
    return data;
  },

  async superadminAssignReservedUsername(payload) {
    if (!isSupabaseConfigured) return mockBackend.superadminAssignReservedUsername(payload);
    const { data, error } = await supabase.rpc('assign_reserved_username', {
      p_target_user_id: payload.targetUserId,
      p_short_username: payload.shortUsername,
      p_note: payload.note || '',
    });
    if (error) throw new Error(error.message);
    return data;
  },
};
