-- HEYO (heyo.) — Migration 004:
-- Private Profile Photos, Hidden 8-Digit Admin User IDs,
-- Append-Only Security Audit Logs, and Strict Admin / Superadmin RBAC

-- 1. Extend existing profiles table safely
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS profile_photo_path TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS share_photo BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'active'
    CHECK (account_status IN ('active', 'suspended', 'deleted'));

-- Keep account_status aligned when is_suspended changes
UPDATE public.profiles
SET account_status = CASE WHEN is_suspended THEN 'suspended' ELSE 'active' END
WHERE account_status IS DISTINCT FROM (CASE WHEN is_suspended THEN 'suspended' ELSE 'active' END);

-- 2. Private Admin Directory (Hidden 8-Digit Numeric User ID)
-- Strictly separated from public.profiles. Never exposed to ordinary users.
CREATE TABLE IF NOT EXISTS public.admin_directory (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  admin_user_id CHAR(8) NOT NULL UNIQUE CHECK (admin_user_id ~ '^[0-9]{8}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.admin_directory ENABLE ROW LEVEL SECURITY;

-- Ordinary users are denied all direct access to admin_directory.
-- Only Admin / Superadmin can read via audited SECURITY DEFINER RPCs or explicit policy.
CREATE POLICY "admin_directory_admin_select" ON public.admin_directory
  FOR SELECT USING (public.current_user_role() IN ('admin', 'superadmin'));

-- 3. Append-Only Security & Admin Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_role TEXT NOT NULL CHECK (actor_role IN ('admin', 'superadmin')),
  action TEXT NOT NULL CHECK (char_length(action) BETWEEN 2 AND 80),
  target_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reason TEXT NOT NULL DEFAULT '' CHECK (char_length(reason) <= 300),
  mfa_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs(actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_target ON public.audit_logs(target_user_id, created_at DESC);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Only Super Admins can read audit logs; nobody can UPDATE or DELETE them.
CREATE POLICY "audit_logs_superadmin_select" ON public.audit_logs
  FOR SELECT USING (public.current_user_role() = 'superadmin');

-- 4. Server-Side Cryptographic 8-Digit ID Generator (10000000 - 99999999)
CREATE OR REPLACE FUNCTION public.generate_admin_user_id(p_user_id UUID)
RETURNS CHAR(8)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing CHAR(8);
  v_bytes BYTEA;
  v_num BIGINT;
  v_candidate CHAR(8);
  v_attempt INTEGER;
BEGIN
  SELECT admin_user_id INTO v_existing FROM public.admin_directory WHERE user_id = p_user_id;
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  FOR v_attempt IN 1..25 LOOP
    v_bytes := gen_random_bytes(4);
    v_num := (
      (get_byte(v_bytes, 0)::bigint << 24) |
      (get_byte(v_bytes, 1)::bigint << 16) |
      (get_byte(v_bytes, 2)::bigint << 8) |
      get_byte(v_bytes, 3)::bigint
    );
    v_candidate := (10000000 + (v_num % 90000000))::text;

    BEGIN
      INSERT INTO public.admin_directory (user_id, admin_user_id)
      VALUES (p_user_id, v_candidate);
      RETURN v_candidate;
    EXCEPTION WHEN unique_violation THEN
      -- Retry if this 8-digit ID already exists
      CONTINUE;
    END;
  END LOOP;

  RAISE EXCEPTION 'Could not generate a unique 8-digit admin user ID.';
END;
$$;

CREATE OR REPLACE FUNCTION public.assign_hidden_admin_id_on_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.generate_admin_user_id(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assign_hidden_admin_id ON public.profiles;
CREATE TRIGGER trg_assign_hidden_admin_id
  AFTER INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.assign_hidden_admin_id_on_profile();

-- Backfill any existing profiles without an 8-digit admin ID
DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN SELECT id FROM public.profiles LOOP
    PERFORM public.generate_admin_user_id(rec.id);
  END LOOP;
END;
$$;

-- 5. Private Storage Bucket for Profile Photos (JPG, PNG, WebP, max 2MB)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'heyo-profile-photos',
  'heyo-profile-photos',
  FALSE,
  2097152,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = FALSE,
    file_size_limit = 2097152,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- Owners can upload/update/delete/read only inside their own <auth.uid()>/ folder
DROP POLICY IF EXISTS "heyo_photos_owner_select" ON storage.objects;
CREATE POLICY "heyo_photos_owner_select" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'heyo-profile-photos'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "heyo_photos_owner_insert" ON storage.objects;
CREATE POLICY "heyo_photos_owner_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'heyo-profile-photos'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "heyo_photos_owner_update" ON storage.objects;
CREATE POLICY "heyo_photos_owner_update" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'heyo-profile-photos'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "heyo_photos_owner_delete" ON storage.objects;
CREATE POLICY "heyo_photos_owner_delete" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'heyo-profile-photos'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- 6. Update Admin Overview RPC to expose hidden 8-digit IDs ONLY to Admins / Super Admins
CREATE OR REPLACE FUNCTION public.admin_get_overview()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT := public.current_user_role();
BEGIN
  IF v_role NOT IN ('admin', 'superadmin') THEN
    RAISE EXCEPTION 'Forbidden: Admin role required.';
  END IF;

  RETURN jsonb_build_object(
    'total_users', (SELECT COUNT(*) FROM public.profiles),
    'suspended_users', (SELECT COUNT(*) FROM public.profiles WHERE is_suspended = TRUE),
    'active_qr_tokens', (SELECT COUNT(*) FROM public.qr_tokens WHERE revoked_at IS NULL AND expires_at > NOW()),
    'total_qr_scans', (SELECT COUNT(*) FROM public.qr_scans),
    'open_reports', (SELECT COUNT(*) FROM public.reports WHERE status IN ('open', 'reviewing')),
    'active_pop_sessions', (SELECT COUNT(*) FROM public.pop_sessions WHERE status = 'active' AND expires_at > NOW()),
    'users', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', p.id,
        'admin_user_id', ad.admin_user_id,
        'username', p.username,
        'role', p.role,
        'is_suspended', p.is_suspended,
        'account_status', p.account_status,
        'private_mode', p.private_mode,
        'has_photo', (p.profile_photo_path IS NOT NULL OR COALESCE(p.avatar_url, '') <> ''),
        'has_e2ee_vault', (p.encrypted_vault_note IS NOT NULL),
        'created_at', p.created_at
      ) ORDER BY p.created_at DESC), '[]'::jsonb)
      FROM public.profiles p
      LEFT JOIN public.admin_directory ad ON ad.user_id = p.id
    )
  );
END;
$$;

-- 7. Audited Account Suspension RPC (Admins cannot suspend Admins or Super Admins)
CREATE OR REPLACE FUNCTION public.admin_set_user_suspension(
  p_target_user_id UUID,
  p_suspended BOOLEAN,
  p_reason TEXT DEFAULT 'Moderation review'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor UUID := auth.uid();
  v_actor_role TEXT := public.current_user_role();
  v_target public.profiles%ROWTYPE;
  v_aal TEXT := COALESCE(auth.jwt()->>'aal', 'aal1');
BEGIN
  IF v_actor_role NOT IN ('admin', 'superadmin') THEN
    RAISE EXCEPTION 'Forbidden: Admin or Superadmin role required.';
  END IF;

  SELECT * INTO v_target FROM public.profiles WHERE id = p_target_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target user not found.';
  END IF;

  IF v_target.role = 'superadmin' THEN
    RAISE EXCEPTION 'Forbidden: Superadmin accounts cannot be suspended here.';
  END IF;

  IF v_target.role = 'admin' AND v_actor_role <> 'superadmin' THEN
    RAISE EXCEPTION 'Forbidden: Only a superadmin can suspend or restore an admin account.';
  END IF;

  UPDATE public.profiles
  SET is_suspended = p_suspended,
      account_status = CASE WHEN p_suspended THEN 'suspended' ELSE 'active' END,
      updated_at = NOW()
  WHERE id = p_target_user_id;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, target_user_id, reason, mfa_verified)
  VALUES (
    v_actor,
    v_actor_role,
    CASE WHEN p_suspended THEN 'USER_SUSPENDED' ELSE 'USER_REINSTATED' END,
    p_target_user_id,
    left(coalesce(nullif(trim(p_reason), ''), 'Moderation action'), 300),
    (v_aal = 'aal2')
  );

  RETURN jsonb_build_object('ok', TRUE, 'is_suspended', p_suspended);
END;
$$;

-- 8. Super Admin Role Management (Requires Reason + Audit Log)
CREATE OR REPLACE FUNCTION public.superadmin_set_user_role(
  p_target_user_id UUID,
  p_new_role TEXT,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor UUID := auth.uid();
  v_actor_role TEXT := public.current_user_role();
  v_aal TEXT := COALESCE(auth.jwt()->>'aal', 'aal1');
  v_clean_reason TEXT := left(trim(coalesce(p_reason, '')), 300);
BEGIN
  IF v_actor_role <> 'superadmin' THEN
    RAISE EXCEPTION 'Forbidden: Superadmin role required.';
  END IF;

  IF p_new_role NOT IN ('user', 'admin', 'superadmin') THEN
    RAISE EXCEPTION 'Invalid role.';
  END IF;

  IF char_length(v_clean_reason) < 5 THEN
    RAISE EXCEPTION 'A descriptive reason (min 5 chars) is required for role changes.';
  END IF;

  IF p_target_user_id = v_actor AND p_new_role <> 'superadmin' THEN
    RAISE EXCEPTION 'Cannot demote your own superadmin account.';
  END IF;

  UPDATE public.profiles
  SET role = p_new_role,
      updated_at = NOW()
  WHERE id = p_target_user_id;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, target_user_id, reason, mfa_verified)
  VALUES (v_actor, 'superadmin', 'ROLE_CHANGED:' || upper(p_new_role), p_target_user_id, v_clean_reason, (v_aal = 'aal2'));

  RETURN jsonb_build_object('ok', TRUE, 'target_user_id', p_target_user_id, 'role', p_new_role);
END;
$$;

-- 9. Audited Super Admin Record Inspection (Requires explicit reason)
CREATE OR REPLACE FUNCTION public.superadmin_inspect_user_record(
  p_target_user_id UUID,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor UUID := auth.uid();
  v_aal TEXT := COALESCE(auth.jwt()->>'aal', 'aal1');
  v_clean_reason TEXT := left(trim(coalesce(p_reason, '')), 300);
  v_profile public.profiles%ROWTYPE;
  v_admin_id CHAR(8);
BEGIN
  IF public.current_user_role() <> 'superadmin' THEN
    RAISE EXCEPTION 'Forbidden: Superadmin role required.';
  END IF;

  IF char_length(v_clean_reason) < 5 THEN
    RAISE EXCEPTION 'An explicit audit reason (min 5 characters) is required before inspecting a user record.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = p_target_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found.';
  END IF;

  SELECT admin_user_id INTO v_admin_id FROM public.admin_directory WHERE user_id = p_target_user_id;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, target_user_id, reason, mfa_verified)
  VALUES (v_actor, 'superadmin', 'INSPECT_USER_RECORD', p_target_user_id, v_clean_reason, (v_aal = 'aal2'));

  -- Never exposes passwords, auth tokens, or plaintext E2EE vault notes
  RETURN jsonb_build_object(
    'id', v_profile.id,
    'admin_user_id', v_admin_id,
    'username', v_profile.username,
    'display_name', v_profile.display_name,
    'role', v_profile.role,
    'account_status', v_profile.account_status,
    'private_mode', v_profile.private_mode,
    'pop_enabled', v_profile.pop_enabled,
    'has_profile_photo', (v_profile.profile_photo_path IS NOT NULL OR COALESCE(v_profile.avatar_url, '') <> ''),
    'has_e2ee_vault', (v_profile.encrypted_vault_note IS NOT NULL),
    'created_at', v_profile.created_at,
    'updated_at', v_profile.updated_at
  );
END;
$$;

-- 10. Super Admin Audit Log Reader (Read-only, append-only)
CREATE OR REPLACE FUNCTION public.superadmin_get_audit_logs()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.current_user_role() <> 'superadmin' THEN
    RAISE EXCEPTION 'Forbidden: Superadmin role required.';
  END IF;

  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', l.id,
      'actor_id', l.actor_id,
      'actor_username', COALESCE(ap.username, 'unknown'),
      'actor_role', l.actor_role,
      'action', l.action,
      'target_user_id', l.target_user_id,
      'target_username', tp.username,
      'target_admin_user_id', ad.admin_user_id,
      'reason', l.reason,
      'mfa_verified', l.mfa_verified,
      'created_at', l.created_at
    ) ORDER BY l.created_at DESC), '[]'::jsonb)
    FROM public.audit_logs l
    LEFT JOIN public.profiles ap ON ap.id = l.actor_id
    LEFT JOIN public.profiles tp ON tp.id = l.target_user_id
    LEFT JOIN public.admin_directory ad ON ad.user_id = l.target_user_id
    LIMIT 200
  );
END;
$$;
