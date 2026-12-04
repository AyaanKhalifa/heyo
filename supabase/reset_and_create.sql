-- ============================================================================
-- HEYO (heyo.) — Clean Database Reset & Simple Schema
-- Run this single script in Supabase SQL Editor to delete old tables
-- and create the new simple, privacy-first database.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. DROP OLD & EXISTING TABLES / TRIGGERS / FUNCTIONS CLEANLY
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS on_auth_user_created_heyo ON auth.users;

-- Drop old complex table names (from previous setup)
DROP TABLE IF EXISTS public.audit_logs CASCADE;
DROP TABLE IF EXISTS public.admin_directory CASCADE;
DROP TABLE IF EXISTS public.rate_limits CASCADE;
DROP TABLE IF EXISTS public.contact_messages CASCADE;
DROP TABLE IF EXISTS public.reports CASCADE;
DROP TABLE IF EXISTS public.blocks CASCADE;
DROP TABLE IF EXISTS public.pop_requests CASCADE;
DROP TABLE IF EXISTS public.pop_sessions CASCADE;
DROP TABLE IF EXISTS public.qr_scans CASCADE;
DROP TABLE IF EXISTS public.qr_tokens CASCADE;
DROP TABLE IF EXISTS public.sharing_permissions CASCADE;
DROP TABLE IF EXISTS public.reserved_usernames CASCADE;
DROP TABLE IF EXISTS public.profiles CASCADE;
DROP TABLE IF EXISTS public.platform_settings CASCADE;

-- Drop new simple table names if re-running this script
DROP TABLE IF EXISTS public.messages CASCADE;
DROP TABLE IF EXISTS public.pop_hellos CASCADE;
DROP TABLE IF EXISTS public.pop_live CASCADE;
DROP TABLE IF EXISTS public.qr_codes CASCADE;
DROP TABLE IF EXISTS public.reserved_names CASCADE;
DROP TABLE IF EXISTS public.admin_ids CASCADE;
DROP TABLE IF EXISTS public.users CASCADE;
DROP TABLE IF EXISTS public.settings CASCADE;

-- Drop old helper functions
DROP FUNCTION IF EXISTS public.current_user_role() CASCADE;
DROP FUNCTION IF EXISTS public.validate_profile_before_write() CASCADE;
DROP FUNCTION IF EXISTS public.validate_user_before_write() CASCADE;
DROP FUNCTION IF EXISTS public.check_rate_limit(TEXT, INTEGER, INTEGER) CASCADE;
DROP FUNCTION IF EXISTS public.create_qr_token(INTEGER, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.resolve_qr_token(TEXT, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.get_public_profile(TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.assign_reserved_username(UUID, TEXT, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.admin_get_overview() CASCADE;
DROP FUNCTION IF EXISTS public.get_pop_state() CASCADE;
DROP FUNCTION IF EXISTS public.upsert_pop_session(BOOLEAN, TEXT, TEXT, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.generate_admin_user_id(UUID) CASCADE;
DROP FUNCTION IF EXISTS public.assign_hidden_admin_id_on_profile() CASCADE;
DROP FUNCTION IF EXISTS public.admin_set_user_suspension(UUID, BOOLEAN, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.superadmin_set_user_role(UUID, TEXT, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.superadmin_inspect_user_record(UUID, TEXT) CASCADE;
DROP FUNCTION IF EXISTS public.superadmin_get_audit_logs() CASCADE;
DROP FUNCTION IF EXISTS public.handle_new_auth_user() CASCADE;

-- ----------------------------------------------------------------------------
-- 2. CREATE SIMPLE TABLES
-- ----------------------------------------------------------------------------

-- A. settings (Platform maintenance & global POP switch)
CREATE TABLE public.settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
  maintenance_message TEXT NOT NULL DEFAULT 'We are performing scheduled maintenance. Back shortly.',
  pop_global_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.settings (id) VALUES (1);

-- B. users (Profiles + per-field sharing permissions)
CREATE TABLE public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT DEFAULT '',
  profile_photo_path TEXT DEFAULT NULL,
  short_intro TEXT NOT NULL DEFAULT '' CHECK (char_length(short_intro) <= 240),
  interests TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(interests) <= 12),
  hobbies TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(hobbies) <= 12),
  skills TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(skills) <= 12),
  social_links JSONB NOT NULL DEFAULT '[]'::jsonb,
  conversation_starters TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(conversation_starters) <= 5),
  permissions JSONB NOT NULL DEFAULT '{
    "display_name":          {"qr": true,  "pop": true,  "public": false},
    "avatar_url":            {"qr": false, "pop": false, "public": false},
    "short_intro":           {"qr": true,  "pop": false, "public": false},
    "interests":             {"qr": true,  "pop": true,  "public": false},
    "hobbies":               {"qr": false, "pop": false, "public": false},
    "skills":                {"qr": false, "pop": false, "public": false},
    "social_links":          {"qr": false, "pop": false, "public": false},
    "conversation_starters": {"qr": true,  "pop": true,  "public": false}
  }'::jsonb,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin', 'superadmin')),
  is_suspended BOOLEAN NOT NULL DEFAULT FALSE,
  private_mode BOOLEAN NOT NULL DEFAULT TRUE,
  pop_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  encrypted_vault_note JSONB DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT username_format_check CHECK (username ~ '^[a-z0-9_]{1,30}$'),
  CONSTRAINT avatar_url_https_check CHECK (
    avatar_url IS NULL OR avatar_url = '' OR avatar_url ~* '^https://.+'
  )
);

-- C. admin_ids (Hidden 8-digit IDs — never visible to normal users)
CREATE TABLE public.admin_ids (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  admin_user_id CHAR(8) NOT NULL UNIQUE CHECK (admin_user_id ~ '^[0-9]{8}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- D. reserved_names (1-6 character handles controlled by Super Admin)
CREATE TABLE public.reserved_names (
  username TEXT PRIMARY KEY CHECK (username ~ '^[a-z0-9_]{1,6}$'),
  assigned_to_user_id UUID UNIQUE REFERENCES public.users(id) ON DELETE SET NULL,
  assigned_by_superadmin_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  note TEXT DEFAULT '',
  assigned_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- E. qr_codes (Temporary QR tokens: 10, 30, 60, 120 seconds)
CREATE TABLE public.qr_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  duration_seconds INTEGER NOT NULL CHECK (duration_seconds IN (10, 30, 60, 120)),
  label TEXT NOT NULL DEFAULT '' CHECK (char_length(label) <= 60),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ DEFAULT NULL,
  scan_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_qr_codes_owner ON public.qr_codes(owner_id, created_at DESC);
CREATE INDEX idx_qr_codes_token ON public.qr_codes(token);

-- F. qr_scans (Scan timestamps & outcomes)
CREATE TABLE public.qr_scans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  qr_token_id UUID NOT NULL REFERENCES public.qr_codes(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  scanner_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'expired', 'revoked', 'blocked', 'rate_limited')),
  client_hint TEXT NOT NULL DEFAULT 'Web Browser' CHECK (char_length(client_hint) <= 80),
  scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_qr_scans_owner ON public.qr_scans(owner_id, scanned_at DESC);

-- G. pop_live (Opt-in nearby presence)
CREATE TABLE public.pop_live (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  ephemeral_alias TEXT NOT NULL,
  proximity_zone TEXT NOT NULL DEFAULT 'Within ~10m',
  proximity_hash TEXT NOT NULL DEFAULT 'global-demo-space',
  device_type TEXT NOT NULL DEFAULT 'Web Browser',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused')),
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 minutes'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- H. pop_hellos (Mutual-consent POP requests)
CREATE TABLE public.pop_hellos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  to_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'expired')),
  icebreaker TEXT NOT NULL DEFAULT '' CHECK (char_length(icebreaker) <= 140),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  responded_at TIMESTAMPTZ,
  CONSTRAINT no_self_hello CHECK (from_user_id <> to_user_id)
);

-- I. blocks
CREATE TABLE public.blocks (
  blocker_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT no_self_block CHECK (blocker_id <> blocked_id)
);

-- J. reports
CREATE TABLE public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  reported_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  context TEXT NOT NULL DEFAULT 'general' CHECK (context IN ('qr', 'pop', 'profile', 'general')),
  reason TEXT NOT NULL CHECK (char_length(reason) BETWEEN 3 AND 120),
  details TEXT NOT NULL DEFAULT '' CHECK (char_length(details) <= 800),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  reviewed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  resolution_note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- K. messages (Contact form)
CREATE TABLE public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  email TEXT NOT NULL CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  topic TEXT NOT NULL DEFAULT 'general',
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 10 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- L. audit_logs (Append-only Admin & Super Admin logs)
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  actor_role TEXT NOT NULL CHECK (actor_role IN ('admin', 'superadmin')),
  action TEXT NOT NULL CHECK (char_length(action) BETWEEN 2 AND 80),
  target_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  reason TEXT NOT NULL DEFAULT '' CHECK (char_length(reason) <= 300),
  mfa_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_created ON public.audit_logs(created_at DESC);

-- M. rate_limits (Internal rate limiting)
CREATE TABLE public.rate_limits (
  bucket_key TEXT PRIMARY KEY,
  window_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  request_count INTEGER NOT NULL DEFAULT 1
);

-- ----------------------------------------------------------------------------
-- 3. ENABLE ROW LEVEL SECURITY (RLS) & POLICIES
-- ----------------------------------------------------------------------------
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_ids ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reserved_names ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pop_live ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pop_hellos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT COALESCE((SELECT role FROM public.users WHERE id = auth.uid()), 'user');
$$;

-- settings
CREATE POLICY "settings_read_all" ON public.settings FOR SELECT USING (TRUE);
CREATE POLICY "settings_superadmin_update" ON public.settings
  FOR UPDATE USING (public.current_user_role() = 'superadmin')
  WITH CHECK (public.current_user_role() = 'superadmin');

-- users (owner-only direct read/write; cannot self-escalate role)
CREATE POLICY "users_owner_select" ON public.users FOR SELECT USING (auth.uid() = id);
CREATE POLICY "users_owner_insert" ON public.users
  FOR INSERT WITH CHECK (auth.uid() = id AND role = 'user' AND is_suspended = FALSE AND char_length(username) >= 7);
CREATE POLICY "users_owner_update" ON public.users
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT u.role FROM public.users u WHERE u.id = auth.uid())
    AND is_suspended = (SELECT u.is_suspended FROM public.users u WHERE u.id = auth.uid())
  );
CREATE POLICY "users_owner_delete" ON public.users FOR DELETE USING (auth.uid() = id);

-- admin_ids (Admins & Superadmins only)
CREATE POLICY "admin_ids_admin_select" ON public.admin_ids
  FOR SELECT USING (public.current_user_role() IN ('admin', 'superadmin'));

-- reserved_names (Superadmin only)
CREATE POLICY "reserved_names_superadmin_all" ON public.reserved_names
  FOR ALL USING (public.current_user_role() = 'superadmin')
  WITH CHECK (public.current_user_role() = 'superadmin');

-- qr_codes & qr_scans
CREATE POLICY "qr_codes_owner_all" ON public.qr_codes
  FOR ALL USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
CREATE POLICY "qr_scans_owner_select" ON public.qr_scans FOR SELECT USING (auth.uid() = owner_id);
CREATE POLICY "qr_scans_owner_delete" ON public.qr_scans FOR DELETE USING (auth.uid() = owner_id);

-- pop_live & pop_hellos
CREATE POLICY "pop_live_owner_all" ON public.pop_live
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "pop_hellos_participant_select" ON public.pop_hellos
  FOR SELECT USING (auth.uid() = from_user_id OR auth.uid() = to_user_id);
CREATE POLICY "pop_hellos_sender_insert" ON public.pop_hellos
  FOR INSERT WITH CHECK (
    auth.uid() = from_user_id
    AND NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = to_user_id AND b.blocked_id = auth.uid())
         OR (b.blocker_id = auth.uid() AND b.blocked_id = to_user_id)
    )
  );
CREATE POLICY "pop_hellos_participant_update" ON public.pop_hellos
  FOR UPDATE USING (auth.uid() = to_user_id OR auth.uid() = from_user_id);

-- blocks
CREATE POLICY "blocks_owner_all" ON public.blocks
  FOR ALL USING (auth.uid() = blocker_id) WITH CHECK (auth.uid() = blocker_id);

-- reports
CREATE POLICY "reports_insert" ON public.reports FOR INSERT WITH CHECK (auth.uid() = reporter_id);
CREATE POLICY "reports_select" ON public.reports
  FOR SELECT USING (auth.uid() = reporter_id OR public.current_user_role() IN ('admin', 'superadmin'));
CREATE POLICY "reports_admin_update" ON public.reports
  FOR UPDATE USING (public.current_user_role() IN ('admin', 'superadmin'))
  WITH CHECK (public.current_user_role() IN ('admin', 'superadmin'));

-- messages
CREATE POLICY "messages_insert_any" ON public.messages FOR INSERT WITH CHECK (TRUE);
CREATE POLICY "messages_admin_select" ON public.messages
  FOR SELECT USING (public.current_user_role() IN ('admin', 'superadmin'));

-- audit_logs (Superadmin read-only, append-only)
CREATE POLICY "audit_logs_superadmin_select" ON public.audit_logs
  FOR SELECT USING (public.current_user_role() = 'superadmin');

-- rate_limits
CREATE POLICY "rate_limits_deny" ON public.rate_limits FOR ALL USING (FALSE);

-- ----------------------------------------------------------------------------
-- 4. PRIVATE PHOTO STORAGE BUCKET (JPG, PNG, WebP, max 2MB)
-- ----------------------------------------------------------------------------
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

DROP POLICY IF EXISTS "heyo_photos_owner_select" ON storage.objects;
CREATE POLICY "heyo_photos_owner_select" ON storage.objects
  FOR SELECT USING (bucket_id = 'heyo-profile-photos' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "heyo_photos_owner_insert" ON storage.objects;
CREATE POLICY "heyo_photos_owner_insert" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'heyo-profile-photos' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "heyo_photos_owner_update" ON storage.objects;
CREATE POLICY "heyo_photos_owner_update" ON storage.objects
  FOR UPDATE USING (bucket_id = 'heyo-profile-photos' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "heyo_photos_owner_delete" ON storage.objects;
CREATE POLICY "heyo_photos_owner_delete" ON storage.objects
  FOR DELETE USING (bucket_id = 'heyo-profile-photos' AND auth.uid()::text = (storage.foldername(name))[1]);

-- ----------------------------------------------------------------------------
-- 5. VALIDATION TRIGGERS, 8-DIGIT ID GENERATOR & AUTH SIGNUP HOOK
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_user_before_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  link_item JSONB;
  link_url TEXT;
  is_reserved BOOLEAN;
BEGIN
  NEW.username := lower(trim(NEW.username));

  IF NEW.username !~ '^[a-z0-9_]{1,30}$' THEN
    RAISE EXCEPTION 'Username must only contain lowercase letters, numbers, and underscores (max 30 chars).';
  END IF;

  IF char_length(NEW.username) < 7 THEN
    SELECT EXISTS (
      SELECT 1 FROM public.reserved_names r
      WHERE r.username = NEW.username AND r.assigned_to_user_id = NEW.id
    ) INTO is_reserved;

    IF NOT is_reserved THEN
      RAISE EXCEPTION 'Usernames between 1 and 6 characters are reserved for superadmin assignment. Minimum 7 characters required.';
    END IF;
  END IF;

  IF jsonb_typeof(NEW.social_links) <> 'array' THEN
    RAISE EXCEPTION 'social_links must be a JSON array.';
  END IF;

  IF jsonb_array_length(NEW.social_links) > 5 THEN
    RAISE EXCEPTION 'Maximum 5 social links are allowed.';
  END IF;

  FOR link_item IN SELECT * FROM jsonb_array_elements(NEW.social_links)
  LOOP
    link_url := COALESCE(link_item->>'url', '');
    IF link_url <> '' AND link_url !~* '^https://[a-z0-9.-]+\.[a-z]{2,}(/.*)?$' THEN
      RAISE EXCEPTION 'Invalid URL detected. Only valid https:// links are permitted.';
    END IF;
  END LOOP;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_user
  BEFORE INSERT OR UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.validate_user_before_write();

CREATE OR REPLACE FUNCTION public.generate_admin_user_id(p_user_id UUID)
RETURNS CHAR(8)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_existing CHAR(8);
  v_bytes BYTEA;
  v_num BIGINT;
  v_candidate CHAR(8);
  v_attempt INTEGER;
BEGIN
  SELECT admin_user_id INTO v_existing FROM public.admin_ids WHERE user_id = p_user_id;
  IF FOUND THEN RETURN v_existing; END IF;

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
      INSERT INTO public.admin_ids (user_id, admin_user_id) VALUES (p_user_id, v_candidate);
      RETURN v_candidate;
    EXCEPTION WHEN unique_violation THEN
      CONTINUE;
    END;
  END LOOP;

  RAISE EXCEPTION 'Could not generate a unique 8-digit admin user ID.';
END;
$$;

CREATE OR REPLACE FUNCTION public.assign_hidden_admin_id_on_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM public.generate_admin_user_id(NEW.id);
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_assign_hidden_admin_id
  AFTER INSERT ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.assign_hidden_admin_id_on_user();

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_username TEXT;
  v_display_name TEXT;
BEGIN
  v_username := lower(trim(coalesce(NEW.raw_user_meta_data->>'username', '')));
  v_display_name := left(trim(coalesce(NEW.raw_user_meta_data->>'display_name', v_username)), 60);

  IF v_username <> '' THEN
    INSERT INTO public.users (id, username, display_name, private_mode, pop_enabled)
    VALUES (NEW.id, v_username, v_display_name, TRUE, FALSE)
    ON CONFLICT (id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created_heyo
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ----------------------------------------------------------------------------
-- 6. APPLICATION RPCs
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_bucket TEXT,
  p_max_requests INTEGER,
  p_window_seconds INTEGER
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_row public.rate_limits%ROWTYPE;
BEGIN
  SELECT * INTO v_row FROM public.rate_limits WHERE bucket_key = p_bucket FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.rate_limits (bucket_key, window_start, request_count) VALUES (p_bucket, v_now, 1);
    RETURN TRUE;
  END IF;
  IF v_now - v_row.window_start > make_interval(secs => p_window_seconds) THEN
    UPDATE public.rate_limits SET window_start = v_now, request_count = 1 WHERE bucket_key = p_bucket;
    RETURN TRUE;
  END IF;
  IF v_row.request_count >= p_max_requests THEN RETURN FALSE; END IF;
  UPDATE public.rate_limits SET request_count = request_count + 1 WHERE bucket_key = p_bucket;
  RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_qr(p_seconds INTEGER, p_label TEXT DEFAULT '')
RETURNS public.qr_codes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_token TEXT;
  v_row public.qr_codes;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  IF p_seconds NOT IN (10, 30, 60, 120) THEN RAISE EXCEPTION 'QR expiry must be 10, 30, 60, or 120 seconds.'; END IF;
  IF NOT public.check_rate_limit('qr_create:' || v_uid::text, 20, 60) THEN
    RAISE EXCEPTION 'Rate limit exceeded. Please wait a moment.';
  END IF;

  v_token := rtrim(replace(replace(encode(gen_random_bytes(24), 'base64'), '+', '-'), '/', '_'), '=');
  INSERT INTO public.qr_codes (owner_id, token, duration_seconds, label, expires_at)
  VALUES (v_uid, v_token, p_seconds, left(coalesce(p_label, ''), 60), NOW() + make_interval(secs => p_seconds))
  RETURNING * INTO v_row;
  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.scan_qr(p_token TEXT, p_hint TEXT DEFAULT 'Web Browser')
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_qr public.qr_codes%ROWTYPE;
  v_user public.users%ROWTYPE;
  v_perms JSONB;
  v_scanner UUID := auth.uid();
  v_payload JSONB := '{}'::jsonb;
BEGIN
  IF NOT public.check_rate_limit('qr_scan:' || left(coalesce(p_token, ''), 32), 30, 60) THEN
    RETURN jsonb_build_object('ok', FALSE, 'status', 'rate_limited', 'message', 'Too many scan attempts.');
  END IF;

  SELECT * INTO v_qr FROM public.qr_codes WHERE token = p_token;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'status', 'invalid', 'message', 'This QR code is invalid or expired.');
  END IF;

  SELECT * INTO v_user FROM public.users WHERE id = v_qr.owner_id;
  IF NOT FOUND OR v_user.is_suspended THEN
    RETURN jsonb_build_object('ok', FALSE, 'status', 'unavailable', 'message', 'This introduction is unavailable.');
  END IF;

  IF v_scanner IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.blocks b
    WHERE (b.blocker_id = v_qr.owner_id AND b.blocked_id = v_scanner)
       OR (b.blocker_id = v_scanner AND b.blocked_id = v_qr.owner_id)
  ) THEN
    INSERT INTO public.qr_scans (qr_token_id, owner_id, scanner_user_id, status, client_hint)
    VALUES (v_qr.id, v_qr.owner_id, v_scanner, 'blocked', left(coalesce(p_hint, 'Web Browser'), 80));
    RETURN jsonb_build_object('ok', FALSE, 'status', 'unavailable', 'message', 'This introduction is unavailable.');
  END IF;

  IF v_qr.revoked_at IS NOT NULL THEN
    INSERT INTO public.qr_scans (qr_token_id, owner_id, scanner_user_id, status, client_hint)
    VALUES (v_qr.id, v_qr.owner_id, v_scanner, 'revoked', left(coalesce(p_hint, 'Web Browser'), 80));
    RETURN jsonb_build_object('ok', FALSE, 'status', 'revoked', 'message', 'The owner revoked this QR code.');
  END IF;

  IF NOW() > v_qr.expires_at THEN
    INSERT INTO public.qr_scans (qr_token_id, owner_id, scanner_user_id, status, client_hint)
    VALUES (v_qr.id, v_qr.owner_id, v_scanner, 'expired', left(coalesce(p_hint, 'Web Browser'), 80));
    RETURN jsonb_build_object('ok', FALSE, 'status', 'expired', 'message', 'This temporary QR code has expired.');
  END IF;

  v_perms := v_user.permissions;
  v_payload := jsonb_build_object('username', v_user.username, 'label', v_qr.label, 'expires_at', v_qr.expires_at);

  IF COALESCE((v_perms->'display_name'->>'qr')::boolean, FALSE) THEN v_payload := v_payload || jsonb_build_object('display_name', v_user.display_name); END IF;
  IF COALESCE((v_perms->'avatar_url'->>'qr')::boolean, FALSE) THEN v_payload := v_payload || jsonb_build_object('avatar_url', v_user.avatar_url); END IF;
  IF COALESCE((v_perms->'short_intro'->>'qr')::boolean, FALSE) THEN v_payload := v_payload || jsonb_build_object('short_intro', v_user.short_intro); END IF;
  IF COALESCE((v_perms->'interests'->>'qr')::boolean, FALSE) THEN v_payload := v_payload || jsonb_build_object('interests', v_user.interests); END IF;
  IF COALESCE((v_perms->'hobbies'->>'qr')::boolean, FALSE) THEN v_payload := v_payload || jsonb_build_object('hobbies', v_user.hobbies); END IF;
  IF COALESCE((v_perms->'skills'->>'qr')::boolean, FALSE) THEN v_payload := v_payload || jsonb_build_object('skills', v_user.skills); END IF;
  IF COALESCE((v_perms->'social_links'->>'qr')::boolean, FALSE) THEN v_payload := v_payload || jsonb_build_object('social_links', v_user.social_links); END IF;
  IF COALESCE((v_perms->'conversation_starters'->>'qr')::boolean, FALSE) THEN v_payload := v_payload || jsonb_build_object('conversation_starters', v_user.conversation_starters); END IF;

  UPDATE public.qr_codes SET scan_count = scan_count + 1 WHERE id = v_qr.id;
  INSERT INTO public.qr_scans (qr_token_id, owner_id, scanner_user_id, status, client_hint)
  VALUES (v_qr.id, v_qr.owner_id, v_scanner, 'success', left(coalesce(p_hint, 'Web Browser'), 80));

  RETURN jsonb_build_object('ok', TRUE, 'status', 'success', 'profile', v_payload);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_public_user(p_username TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_perms JSONB;
  v_viewer UUID := auth.uid();
  v_payload JSONB := '{}'::jsonb;
BEGIN
  SELECT * INTO v_user FROM public.users WHERE username = lower(trim(p_username));
  IF NOT FOUND OR v_user.is_suspended THEN
    RETURN jsonb_build_object('ok', FALSE, 'status', 'not_found');
  END IF;

  IF v_viewer IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.blocks b
    WHERE (b.blocker_id = v_user.id AND b.blocked_id = v_viewer)
       OR (b.blocker_id = v_viewer AND b.blocked_id = v_user.id)
  ) THEN
    RETURN jsonb_build_object('ok', FALSE, 'status', 'not_found');
  END IF;

  IF v_user.private_mode THEN
    RETURN jsonb_build_object('ok', TRUE, 'private_mode', TRUE, 'profile', jsonb_build_object('username', v_user.username));
  END IF;

  v_perms := v_user.permissions;
  v_payload := jsonb_build_object('username', v_user.username);

  IF COALESCE((v_perms->'display_name'->>'public')::boolean, FALSE) THEN v_payload := v_payload || jsonb_build_object('display_name', v_user.display_name); END IF;
  IF COALESCE((v_perms->'avatar_url'->>'public')::boolean, FALSE) THEN v_payload := v_payload || jsonb_build_object('avatar_url', v_user.avatar_url); END IF;
  IF COALESCE((v_perms->'short_intro'->>'public')::boolean, FALSE) THEN v_payload := v_payload || jsonb_build_object('short_intro', v_user.short_intro); END IF;
  IF COALESCE((v_perms->'interests'->>'public')::boolean, FALSE) THEN v_payload := v_payload || jsonb_build_object('interests', v_user.interests); END IF;
  IF COALESCE((v_perms->'hobbies'->>'public')::boolean, FALSE) THEN v_payload := v_payload || jsonb_build_object('hobbies', v_user.hobbies); END IF;
  IF COALESCE((v_perms->'skills'->>'public')::boolean, FALSE) THEN v_payload := v_payload || jsonb_build_object('skills', v_user.skills); END IF;
  IF COALESCE((v_perms->'social_links'->>'public')::boolean, FALSE) THEN v_payload := v_payload || jsonb_build_object('social_links', v_user.social_links); END IF;
  IF COALESCE((v_perms->'conversation_starters'->>'public')::boolean, FALSE) THEN v_payload := v_payload || jsonb_build_object('conversation_starters', v_user.conversation_starters); END IF;

  RETURN jsonb_build_object('ok', TRUE, 'private_mode', FALSE, 'profile', v_payload);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_pop_state()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_me public.users%ROWTYPE;
  v_my_live public.pop_live%ROWTYPE;
  v_global_pop BOOLEAN;
  v_my_active BOOLEAN;
  v_nearby JSONB := '[]'::jsonb;
  v_incoming JSONB := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;

  SELECT * INTO v_me FROM public.users WHERE id = v_uid;
  SELECT pop_global_enabled INTO v_global_pop FROM public.settings WHERE id = 1;
  SELECT * INTO v_my_live FROM public.pop_live WHERE user_id = v_uid;
  v_my_active := COALESCE(v_me.pop_enabled, FALSE) AND COALESCE(v_my_live.status = 'active', FALSE);

  IF v_my_active AND COALESCE(v_global_pop, TRUE) THEN
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'session_id', s.id,
        'user_id', s.user_id,
        'ephemeral_alias', s.ephemeral_alias,
        'proximity_zone', s.proximity_zone,
        'device_type', s.device_type,
        'shared_topics', COALESCE(u.interests[1:2], '{}'),
        'handshake_status', CASE
          WHEN EXISTS (
            SELECT 1 FROM public.pop_hellos r
            WHERE r.status = 'accepted'
              AND ((r.from_user_id = v_uid AND r.to_user_id = s.user_id)
                OR (r.from_user_id = s.user_id AND r.to_user_id = v_uid))
          ) THEN 'accepted'
          WHEN EXISTS (
            SELECT 1 FROM public.pop_hellos r
            WHERE r.status = 'pending'
              AND ((r.from_user_id = v_uid AND r.to_user_id = s.user_id)
                OR (r.from_user_id = s.user_id AND r.to_user_id = v_uid))
          ) THEN 'pending'
          ELSE 'none'
        END,
        'revealed_profile', CASE
          WHEN EXISTS (
            SELECT 1 FROM public.pop_hellos r
            WHERE r.status = 'accepted'
              AND ((r.from_user_id = v_uid AND r.to_user_id = s.user_id)
                OR (r.from_user_id = s.user_id AND r.to_user_id = v_uid))
          ) THEN (
            jsonb_build_object('username', u.username)
              || CASE WHEN COALESCE((u.permissions->'display_name'->>'pop')::boolean, FALSE) THEN jsonb_build_object('display_name', u.display_name) ELSE '{}'::jsonb END
              || CASE WHEN COALESCE((u.permissions->'avatar_url'->>'pop')::boolean, FALSE) THEN jsonb_build_object('avatar_url', u.avatar_url) ELSE '{}'::jsonb END
              || CASE WHEN COALESCE((u.permissions->'short_intro'->>'pop')::boolean, FALSE) THEN jsonb_build_object('short_intro', u.short_intro) ELSE '{}'::jsonb END
              || CASE WHEN COALESCE((u.permissions->'interests'->>'pop')::boolean, FALSE) THEN jsonb_build_object('interests', u.interests) ELSE '{}'::jsonb END
              || CASE WHEN COALESCE((u.permissions->'hobbies'->>'pop')::boolean, FALSE) THEN jsonb_build_object('hobbies', u.hobbies) ELSE '{}'::jsonb END
              || CASE WHEN COALESCE((u.permissions->'skills'->>'pop')::boolean, FALSE) THEN jsonb_build_object('skills', u.skills) ELSE '{}'::jsonb END
              || CASE WHEN COALESCE((u.permissions->'social_links'->>'pop')::boolean, FALSE) THEN jsonb_build_object('social_links', u.social_links) ELSE '{}'::jsonb END
              || CASE WHEN COALESCE((u.permissions->'conversation_starters'->>'pop')::boolean, FALSE) THEN jsonb_build_object('conversation_starters', u.conversation_starters) ELSE '{}'::jsonb END
          )
          ELSE NULL
        END
      )
    ), '[]'::jsonb) INTO v_nearby
    FROM public.pop_live s
    JOIN public.users u ON u.id = s.user_id
    WHERE s.user_id <> v_uid
      AND s.status = 'active'
      AND s.expires_at > NOW()
      AND u.pop_enabled = TRUE
      AND u.is_suspended = FALSE
      AND (v_my_live.proximity_hash = 'global-demo-space' OR s.proximity_hash = v_my_live.proximity_hash)
      AND NOT EXISTS (
        SELECT 1 FROM public.blocks b
        WHERE (b.blocker_id = v_uid AND b.blocked_id = s.user_id)
           OR (b.blocker_id = s.user_id AND b.blocked_id = v_uid)
      );
  END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', r.id,
      'from_user_id', r.from_user_id,
      'to_user_id', r.to_user_id,
      'status', r.status,
      'icebreaker', r.icebreaker,
      'created_at', r.created_at,
      'from_alias', COALESCE(s.ephemeral_alias, 'Nearby Visitor'),
      'proximity_zone', COALESCE(s.proximity_zone, 'Within ~10m')
    ) ORDER BY r.created_at DESC
  ), '[]'::jsonb) INTO v_incoming
  FROM public.pop_hellos r
  LEFT JOIN public.pop_live s ON s.user_id = r.from_user_id
  WHERE r.to_user_id = v_uid
    AND r.status = 'pending'
    AND NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = v_uid AND b.blocked_id = r.from_user_id)
         OR (b.blocker_id = r.from_user_id AND b.blocked_id = v_uid)
    );

  RETURN jsonb_build_object(
    'pop_enabled', COALESCE(v_me.pop_enabled, FALSE),
    'global_enabled', COALESCE(v_global_pop, TRUE),
    'my_session', to_jsonb(v_my_live),
    'nearby', v_nearby,
    'incoming_requests', v_incoming
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.set_pop_state(
  p_enabled BOOLEAN,
  p_zone TEXT DEFAULT 'Within ~10m',
  p_hash TEXT DEFAULT 'global-demo-space',
  p_device TEXT DEFAULT 'Web Browser'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_aliases TEXT[] := ARRAY['Cedar', 'Cloud', 'Pebble', 'Sage', 'Linen', 'Maple'];
  v_alias TEXT;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required.'; END IF;
  v_alias := v_aliases[1 + (abs(hashtext(v_uid::text)) % array_length(v_aliases, 1))]
    || '-' || lpad((abs(hashtext(now()::text)) % 90 + 10)::text, 2, '0');

  IF p_enabled THEN
    INSERT INTO public.pop_live (user_id, ephemeral_alias, proximity_zone, proximity_hash, device_type, status, last_heartbeat_at, expires_at)
    VALUES (
      v_uid, v_alias, left(coalesce(p_zone, 'Within ~10m'), 50),
      left(coalesce(p_hash, 'global-demo-space'), 64), left(coalesce(p_device, 'Web Browser'), 32),
      'active', NOW(), NOW() + INTERVAL '30 minutes'
    )
    ON CONFLICT (user_id) DO UPDATE
    SET proximity_zone = EXCLUDED.proximity_zone,
        proximity_hash = EXCLUDED.proximity_hash,
        device_type = EXCLUDED.device_type,
        status = 'active',
        last_heartbeat_at = NOW(),
        expires_at = NOW() + INTERVAL '30 minutes';
  ELSE
    UPDATE public.pop_live SET status = 'paused' WHERE user_id = v_uid;
  END IF;

  RETURN public.get_pop_state();
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. ADMIN & SUPER ADMIN RPCs
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_overview()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF public.current_user_role() NOT IN ('admin', 'superadmin') THEN
    RAISE EXCEPTION 'Forbidden: Admin role required.';
  END IF;

  RETURN jsonb_build_object(
    'total_users', (SELECT COUNT(*) FROM public.users),
    'suspended_users', (SELECT COUNT(*) FROM public.users WHERE is_suspended = TRUE),
    'active_qr_tokens', (SELECT COUNT(*) FROM public.qr_codes WHERE revoked_at IS NULL AND expires_at > NOW()),
    'total_qr_scans', (SELECT COUNT(*) FROM public.qr_scans),
    'open_reports', (SELECT COUNT(*) FROM public.reports WHERE status IN ('open', 'reviewing')),
    'active_pop_sessions', (SELECT COUNT(*) FROM public.pop_live WHERE status = 'active' AND expires_at > NOW()),
    'users', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', u.id,
        'admin_user_id', ad.admin_user_id,
        'username', u.username,
        'role', u.role,
        'is_suspended', u.is_suspended,
        'private_mode', u.private_mode,
        'has_photo', (u.profile_photo_path IS NOT NULL OR COALESCE(u.avatar_url, '') <> ''),
        'has_e2ee_vault', (u.encrypted_vault_note IS NOT NULL),
        'created_at', u.created_at
      ) ORDER BY u.created_at DESC), '[]'::jsonb)
      FROM public.users u
      LEFT JOIN public.admin_ids ad ON ad.user_id = u.id
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_suspend_user(
  p_user_id UUID,
  p_suspended BOOLEAN,
  p_reason TEXT DEFAULT 'Moderation review'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor UUID := auth.uid();
  v_actor_role TEXT := public.current_user_role();
  v_target public.users%ROWTYPE;
  v_aal TEXT := COALESCE(auth.jwt()->>'aal', 'aal1');
BEGIN
  IF v_actor_role NOT IN ('admin', 'superadmin') THEN
    RAISE EXCEPTION 'Forbidden: Admin role required.';
  END IF;
  SELECT * INTO v_target FROM public.users WHERE id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found.'; END IF;
  IF v_target.role = 'superadmin' THEN RAISE EXCEPTION 'Cannot suspend superadmin.'; END IF;
  IF v_target.role = 'admin' AND v_actor_role <> 'superadmin' THEN
    RAISE EXCEPTION 'Forbidden: Only superadmin can suspend an admin.';
  END IF;

  UPDATE public.users SET is_suspended = p_suspended, updated_at = NOW() WHERE id = p_user_id;
  INSERT INTO public.audit_logs (actor_id, actor_role, action, target_user_id, reason, mfa_verified)
  VALUES (v_actor, v_actor_role, CASE WHEN p_suspended THEN 'USER_SUSPENDED' ELSE 'USER_REINSTATED' END, p_user_id, left(coalesce(nullif(trim(p_reason), ''), 'Moderation action'), 300), (v_aal = 'aal2'));
  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.superadmin_set_role(p_user_id UUID, p_role TEXT, p_reason TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor UUID := auth.uid();
  v_aal TEXT := COALESCE(auth.jwt()->>'aal', 'aal1');
  v_reason TEXT := left(trim(coalesce(p_reason, '')), 300);
BEGIN
  IF public.current_user_role() <> 'superadmin' THEN RAISE EXCEPTION 'Forbidden: Superadmin required.'; END IF;
  IF p_role NOT IN ('user', 'admin', 'superadmin') THEN RAISE EXCEPTION 'Invalid role.'; END IF;
  IF char_length(v_reason) < 5 THEN RAISE EXCEPTION 'Audit reason (min 5 chars) required.'; END IF;
  IF p_user_id = v_actor AND p_role <> 'superadmin' THEN RAISE EXCEPTION 'Cannot demote yourself.'; END IF;

  UPDATE public.users SET role = p_role, updated_at = NOW() WHERE id = p_user_id;
  INSERT INTO public.audit_logs (actor_id, actor_role, action, target_user_id, reason, mfa_verified)
  VALUES (v_actor, 'superadmin', 'ROLE_CHANGED:' || upper(p_role), p_user_id, v_reason, (v_aal = 'aal2'));
  RETURN jsonb_build_object('ok', TRUE, 'role', p_role);
END;
$$;

CREATE OR REPLACE FUNCTION public.superadmin_inspect_user(p_user_id UUID, p_reason TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor UUID := auth.uid();
  v_aal TEXT := COALESCE(auth.jwt()->>'aal', 'aal1');
  v_reason TEXT := left(trim(coalesce(p_reason, '')), 300);
  v_user public.users%ROWTYPE;
  v_admin_id CHAR(8);
BEGIN
  IF public.current_user_role() <> 'superadmin' THEN RAISE EXCEPTION 'Forbidden: Superadmin required.'; END IF;
  IF char_length(v_reason) < 5 THEN RAISE EXCEPTION 'Audit reason (min 5 chars) required.'; END IF;

  SELECT * INTO v_user FROM public.users WHERE id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found.'; END IF;
  SELECT admin_user_id INTO v_admin_id FROM public.admin_ids WHERE user_id = p_user_id;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, target_user_id, reason, mfa_verified)
  VALUES (v_actor, 'superadmin', 'INSPECT_USER_RECORD', p_user_id, v_reason, (v_aal = 'aal2'));

  RETURN jsonb_build_object(
    'id', v_user.id,
    'admin_user_id', v_admin_id,
    'username', v_user.username,
    'display_name', v_user.display_name,
    'role', v_user.role,
    'account_status', CASE WHEN v_user.is_suspended THEN 'suspended' ELSE 'active' END,
    'private_mode', v_user.private_mode,
    'pop_enabled', v_user.pop_enabled,
    'has_profile_photo', (v_user.profile_photo_path IS NOT NULL OR COALESCE(v_user.avatar_url, '') <> ''),
    'has_e2ee_vault', (v_user.encrypted_vault_note IS NOT NULL),
    'created_at', v_user.created_at,
    'updated_at', v_user.updated_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.assign_short_name(p_user_id UUID, p_username TEXT, p_note TEXT DEFAULT '')
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor UUID := auth.uid();
  v_clean TEXT := lower(trim(p_username));
BEGIN
  IF public.current_user_role() <> 'superadmin' THEN RAISE EXCEPTION 'Forbidden: Superadmin required.'; END IF;
  IF v_clean !~ '^[a-z0-9_]{1,6}$' THEN RAISE EXCEPTION 'Reserved username must be 1 to 6 chars.'; END IF;

  INSERT INTO public.reserved_names (username, assigned_to_user_id, assigned_by_superadmin_id, note, assigned_at)
  VALUES (v_clean, p_user_id, v_actor, left(coalesce(p_note, ''), 160), NOW())
  ON CONFLICT (username) DO UPDATE
  SET assigned_to_user_id = EXCLUDED.assigned_to_user_id,
      assigned_by_superadmin_id = EXCLUDED.assigned_by_superadmin_id,
      note = EXCLUDED.note,
      assigned_at = NOW();

  UPDATE public.users SET username = v_clean WHERE id = p_user_id;
  RETURN jsonb_build_object('ok', TRUE, 'username', v_clean);
END;
$$;

CREATE OR REPLACE FUNCTION public.superadmin_audit_logs()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF public.current_user_role() <> 'superadmin' THEN RAISE EXCEPTION 'Forbidden: Superadmin required.'; END IF;
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', l.id,
      'actor_id', l.actor_id,
      'actor_username', COALESCE(au.username, 'unknown'),
      'actor_role', l.actor_role,
      'action', l.action,
      'target_user_id', l.target_user_id,
      'target_username', tu.username,
      'target_admin_user_id', ad.admin_user_id,
      'reason', l.reason,
      'mfa_verified', l.mfa_verified,
      'created_at', l.created_at
    ) ORDER BY l.created_at DESC), '[]'::jsonb)
    FROM public.audit_logs l
    LEFT JOIN public.users au ON au.id = l.actor_id
    LEFT JOIN public.users tu ON tu.id = l.target_user_id
    LEFT JOIN public.admin_ids ad ON ad.user_id = l.target_user_id
    LIMIT 200
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. INITIAL RESERVED SHORT NAMES
-- ----------------------------------------------------------------------------
INSERT INTO public.reserved_names (username, note) VALUES
  ('heyo', 'Official brand handle'),
  ('hi', 'Reserved short handle'),
  ('hello', 'Reserved short handle'),
  ('admin', 'Reserved platform handle'),
  ('team', 'Reserved team handle')
ON CONFLICT (username) DO NOTHING;
