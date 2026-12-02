-- HEYO (heyo.) — Row Level Security (RLS) Policies
-- Every user-owned table enforces strict RLS.
-- Admins CANNOT unrestrictedly read private user content or encrypted_vault_note.

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reserved_usernames ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sharing_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pop_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pop_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

-- Helper: Current user's role
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT role FROM public.profiles WHERE id = auth.uid()), 'user');
$$;

-- 1. Platform Settings: readable by everyone (to check maintenance mode), writable only by admin/superadmin
CREATE POLICY "platform_settings_read_all" ON public.platform_settings
  FOR SELECT USING (TRUE);

CREATE POLICY "platform_settings_admin_update" ON public.platform_settings
  FOR UPDATE USING (public.current_user_role() IN ('admin', 'superadmin'))
  WITH CHECK (public.current_user_role() IN ('admin', 'superadmin'));

-- 2. Profiles:
-- Owner can read/update their own profile (except role escalation!)
-- Public access to other profiles goes ONLY through vetted RPCs (get_public_profile_by_username / resolve_qr_token)
-- Admins only read non-private moderation metadata via RPC, NOT direct unrestricted SELECT * on private profiles.
CREATE POLICY "profiles_owner_select" ON public.profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "profiles_owner_insert" ON public.profiles
  FOR INSERT WITH CHECK (
    auth.uid() = id
    AND role = 'user'
    AND is_suspended = FALSE
    AND char_length(username) >= 7
  );

CREATE POLICY "profiles_owner_update" ON public.profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND is_suspended = (SELECT p.is_suspended FROM public.profiles p WHERE p.id = auth.uid())
  );

CREATE POLICY "profiles_owner_delete" ON public.profiles
  FOR DELETE USING (auth.uid() = id);

-- 3. Reserved Usernames: superadmin only for management
CREATE POLICY "reserved_usernames_superadmin_all" ON public.reserved_usernames
  FOR ALL USING (public.current_user_role() = 'superadmin')
  WITH CHECK (public.current_user_role() = 'superadmin');

-- 4. Sharing Permissions: owner only
CREATE POLICY "sharing_permissions_owner_all" ON public.sharing_permissions
  FOR ALL USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 5. QR Tokens: owner only
CREATE POLICY "qr_tokens_owner_all" ON public.qr_tokens
  FOR ALL USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

-- 6. QR Scans: owner can read/delete their own scan history; inserts happen via SECURITY DEFINER RPC
CREATE POLICY "qr_scans_owner_select" ON public.qr_scans
  FOR SELECT USING (auth.uid() = owner_id);

CREATE POLICY "qr_scans_owner_delete" ON public.qr_scans
  FOR DELETE USING (auth.uid() = owner_id);

-- 7. POP Sessions: owner manages their own session; opted-in users discover sanitized active sessions via RPC
CREATE POLICY "pop_sessions_owner_all" ON public.pop_sessions
  FOR ALL USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 8. POP Requests: sender or recipient can see & respond
CREATE POLICY "pop_requests_participant_select" ON public.pop_requests
  FOR SELECT USING (auth.uid() = from_user_id OR auth.uid() = to_user_id);

CREATE POLICY "pop_requests_sender_insert" ON public.pop_requests
  FOR INSERT WITH CHECK (
    auth.uid() = from_user_id
    AND NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = to_user_id AND b.blocked_id = auth.uid())
         OR (b.blocker_id = auth.uid() AND b.blocked_id = to_user_id)
    )
  );

CREATE POLICY "pop_requests_recipient_update" ON public.pop_requests
  FOR UPDATE USING (auth.uid() = to_user_id OR auth.uid() = from_user_id);

-- 9. Blocks: blocker only
CREATE POLICY "blocks_owner_all" ON public.blocks
  FOR ALL USING (auth.uid() = blocker_id)
  WITH CHECK (auth.uid() = blocker_id);

-- 10. Reports: reporter can create & view own reports; admins/superadmins can review & update status
CREATE POLICY "reports_reporter_insert" ON public.reports
  FOR INSERT WITH CHECK (auth.uid() = reporter_id);

CREATE POLICY "reports_reporter_select" ON public.reports
  FOR SELECT USING (
    auth.uid() = reporter_id OR public.current_user_role() IN ('admin', 'superadmin')
  );

CREATE POLICY "reports_admin_update" ON public.reports
  FOR UPDATE USING (public.current_user_role() IN ('admin', 'superadmin'))
  WITH CHECK (public.current_user_role() IN ('admin', 'superadmin'));

-- 11. Contact Messages: anyone can insert (rate-limited via Edge Function/RPC); admins can read
CREATE POLICY "contact_messages_insert_any" ON public.contact_messages
  FOR INSERT WITH CHECK (TRUE);

CREATE POLICY "contact_messages_admin_select" ON public.contact_messages
  FOR SELECT USING (public.current_user_role() IN ('admin', 'superadmin'));

-- 12. Rate Limits: accessed only via SECURITY DEFINER functions
CREATE POLICY "rate_limits_deny_direct" ON public.rate_limits
  FOR ALL USING (FALSE);
