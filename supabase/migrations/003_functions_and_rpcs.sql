-- HEYO (heyo.) — Backend Validation Triggers & Secure RPC Functions
-- All username checks, QR token generation/validation, rate limiting, and RBAC live here.

-- 1. Enforce username length & safe social_links URL validation on server
CREATE OR REPLACE FUNCTION public.validate_profile_before_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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

  -- Normal users must have >= 7 chars unless explicitly assigned in reserved_usernames
  IF char_length(NEW.username) < 7 THEN
    SELECT EXISTS (
      SELECT 1 FROM public.reserved_usernames r
      WHERE r.username = NEW.username AND r.assigned_to_user_id = NEW.id
    ) INTO is_reserved;

    IF NOT is_reserved THEN
      RAISE EXCEPTION 'Usernames between 1 and 6 characters are reserved for superadmin assignment. Minimum 7 characters required.';
    END IF;
  END IF;

  -- Validate social_links array count (max 5) and ensure every link uses https://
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

DROP TRIGGER IF EXISTS trg_validate_profile ON public.profiles;
CREATE TRIGGER trg_validate_profile
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.validate_profile_before_write();

-- 2. Rate limiting helper
CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_bucket TEXT,
  p_max_requests INTEGER,
  p_window_seconds INTEGER
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_row public.rate_limits%ROWTYPE;
BEGIN
  SELECT * INTO v_row FROM public.rate_limits WHERE bucket_key = p_bucket FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.rate_limits (bucket_key, window_start, request_count)
    VALUES (p_bucket, v_now, 1);
    RETURN TRUE;
  END IF;

  IF v_now - v_row.window_start > make_interval(secs => p_window_seconds) THEN
    UPDATE public.rate_limits
    SET window_start = v_now, request_count = 1
    WHERE bucket_key = p_bucket;
    RETURN TRUE;
  END IF;

  IF v_row.request_count >= p_max_requests THEN
    RETURN FALSE;
  END IF;

  UPDATE public.rate_limits
  SET request_count = request_count + 1
  WHERE bucket_key = p_bucket;
  RETURN TRUE;
END;
$$;

-- 3. Generate cryptographically random QR token (no PII in token)
CREATE OR REPLACE FUNCTION public.create_qr_token(
  p_duration_seconds INTEGER,
  p_label TEXT DEFAULT ''
)
RETURNS public.qr_tokens
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_token TEXT;
  v_row public.qr_tokens;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_duration_seconds NOT IN (10, 30, 60, 120) THEN
    RAISE EXCEPTION 'QR expiry must be 10, 30, 60, or 120 seconds.';
  END IF;

  IF NOT public.check_rate_limit('qr_create:' || v_uid::text, 20, 60) THEN
    RAISE EXCEPTION 'Rate limit exceeded. Please wait a moment before generating another QR.';
  END IF;

  -- 24 random bytes encoded as URL-safe base64 (192 bits of entropy)
  v_token := replace(replace(encode(gen_random_bytes(24), 'base64'), '+', '-'), '/', '_');
  v_token := rtrim(v_token, '=');

  INSERT INTO public.qr_tokens (owner_id, token, duration_seconds, label, expires_at)
  VALUES (v_uid, v_token, p_duration_seconds, left(coalesce(p_label, ''), 60), NOW() + make_interval(secs => p_duration_seconds))
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

-- 4. Resolve QR Token safely (validates expiry, revocation, private_mode, blocks, and logs scan)
CREATE OR REPLACE FUNCTION public.resolve_qr_token(
  p_token TEXT,
  p_client_hint TEXT DEFAULT 'Web Browser'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_qr public.qr_tokens%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_perms JSONB;
  v_scanner UUID := auth.uid();
  v_is_blocked BOOLEAN := FALSE;
  v_payload JSONB := '{}'::jsonb;
BEGIN
  IF NOT public.check_rate_limit('qr_scan:' || left(coalesce(p_token, ''), 32), 30, 60) THEN
    RETURN jsonb_build_object('ok', FALSE, 'status', 'rate_limited', 'message', 'Too many scan attempts. Please wait a moment.');
  END IF;

  SELECT * INTO v_qr FROM public.qr_tokens WHERE token = p_token;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'status', 'invalid', 'message', 'This QR code is invalid or no longer exists.');
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_qr.owner_id;
  IF NOT FOUND OR v_profile.is_suspended THEN
    RETURN jsonb_build_object('ok', FALSE, 'status', 'unavailable', 'message', 'This introduction is unavailable.');
  END IF;

  IF v_scanner IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = v_qr.owner_id AND b.blocked_id = v_scanner)
         OR (b.blocker_id = v_scanner AND b.blocked_id = v_qr.owner_id)
    ) INTO v_is_blocked;
  END IF;

  IF v_is_blocked THEN
    INSERT INTO public.qr_scans (qr_token_id, owner_id, scanner_user_id, status, client_hint)
    VALUES (v_qr.id, v_qr.owner_id, v_scanner, 'blocked', left(coalesce(p_client_hint, 'Web Browser'), 80));
    RETURN jsonb_build_object('ok', FALSE, 'status', 'unavailable', 'message', 'This introduction is unavailable.');
  END IF;

  IF v_qr.revoked_at IS NOT NULL THEN
    INSERT INTO public.qr_scans (qr_token_id, owner_id, scanner_user_id, status, client_hint)
    VALUES (v_qr.id, v_qr.owner_id, v_scanner, 'revoked', left(coalesce(p_client_hint, 'Web Browser'), 80));
    RETURN jsonb_build_object('ok', FALSE, 'status', 'revoked', 'message', 'The owner revoked this QR code.');
  END IF;

  IF NOW() > v_qr.expires_at THEN
    INSERT INTO public.qr_scans (qr_token_id, owner_id, scanner_user_id, status, client_hint)
    VALUES (v_qr.id, v_qr.owner_id, v_scanner, 'expired', left(coalesce(p_client_hint, 'Web Browser'), 80));
    RETURN jsonb_build_object('ok', FALSE, 'status', 'expired', 'message', 'This temporary QR code has expired.');
  END IF;

  SELECT permissions INTO v_perms FROM public.sharing_permissions WHERE user_id = v_profile.id;

  -- Filter strictly by 'qr' permissions
  v_payload := jsonb_build_object(
    'username', v_profile.username,
    'label', v_qr.label,
    'expires_at', v_qr.expires_at
  );

  IF COALESCE((v_perms->'display_name'->>'qr')::boolean, FALSE) THEN
    v_payload := v_payload || jsonb_build_object('display_name', v_profile.display_name);
  END IF;
  IF COALESCE((v_perms->'avatar_url'->>'qr')::boolean, FALSE) THEN
    v_payload := v_payload || jsonb_build_object('avatar_url', v_profile.avatar_url);
  END IF;
  IF COALESCE((v_perms->'short_intro'->>'qr')::boolean, FALSE) THEN
    v_payload := v_payload || jsonb_build_object('short_intro', v_profile.short_intro);
  END IF;
  IF COALESCE((v_perms->'interests'->>'qr')::boolean, FALSE) THEN
    v_payload := v_payload || jsonb_build_object('interests', v_profile.interests);
  END IF;
  IF COALESCE((v_perms->'hobbies'->>'qr')::boolean, FALSE) THEN
    v_payload := v_payload || jsonb_build_object('hobbies', v_profile.hobbies);
  END IF;
  IF COALESCE((v_perms->'skills'->>'qr')::boolean, FALSE) THEN
    v_payload := v_payload || jsonb_build_object('skills', v_profile.skills);
  END IF;
  IF COALESCE((v_perms->'social_links'->>'qr')::boolean, FALSE) THEN
    v_payload := v_payload || jsonb_build_object('social_links', v_profile.social_links);
  END IF;
  IF COALESCE((v_perms->'conversation_starters'->>'qr')::boolean, FALSE) THEN
    v_payload := v_payload || jsonb_build_object('conversation_starters', v_profile.conversation_starters);
  END IF;

  UPDATE public.qr_tokens SET scan_count = scan_count + 1 WHERE id = v_qr.id;
  INSERT INTO public.qr_scans (qr_token_id, owner_id, scanner_user_id, status, client_hint)
  VALUES (v_qr.id, v_qr.owner_id, v_scanner, 'success', left(coalesce(p_client_hint, 'Web Browser'), 80));

  RETURN jsonb_build_object('ok', TRUE, 'status', 'success', 'profile', v_payload);
END;
$$;

-- 5. Resolve Public Profile (/u/:username) — honors private_mode and 'public' field permissions
CREATE OR REPLACE FUNCTION public.get_public_profile(p_username TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_perms JSONB;
  v_viewer UUID := auth.uid();
  v_payload JSONB := '{}'::jsonb;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE username = lower(trim(p_username));
  IF NOT FOUND OR v_profile.is_suspended THEN
    RETURN jsonb_build_object('ok', FALSE, 'status', 'not_found');
  END IF;

  IF v_viewer IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.blocks b
    WHERE (b.blocker_id = v_profile.id AND b.blocked_id = v_viewer)
       OR (b.blocker_id = v_viewer AND b.blocked_id = v_profile.id)
  ) THEN
    RETURN jsonb_build_object('ok', FALSE, 'status', 'not_found');
  END IF;

  IF v_profile.private_mode THEN
    RETURN jsonb_build_object(
      'ok', TRUE,
      'private_mode', TRUE,
      'profile', jsonb_build_object('username', v_profile.username)
    );
  END IF;

  SELECT permissions INTO v_perms FROM public.sharing_permissions WHERE user_id = v_profile.id;
  v_payload := jsonb_build_object('username', v_profile.username);

  IF COALESCE((v_perms->'display_name'->>'public')::boolean, FALSE) THEN
    v_payload := v_payload || jsonb_build_object('display_name', v_profile.display_name);
  END IF;
  IF COALESCE((v_perms->'avatar_url'->>'public')::boolean, FALSE) THEN
    v_payload := v_payload || jsonb_build_object('avatar_url', v_profile.avatar_url);
  END IF;
  IF COALESCE((v_perms->'short_intro'->>'public')::boolean, FALSE) THEN
    v_payload := v_payload || jsonb_build_object('short_intro', v_profile.short_intro);
  END IF;
  IF COALESCE((v_perms->'interests'->>'public')::boolean, FALSE) THEN
    v_payload := v_payload || jsonb_build_object('interests', v_profile.interests);
  END IF;
  IF COALESCE((v_perms->'hobbies'->>'public')::boolean, FALSE) THEN
    v_payload := v_payload || jsonb_build_object('hobbies', v_profile.hobbies);
  END IF;
  IF COALESCE((v_perms->'skills'->>'public')::boolean, FALSE) THEN
    v_payload := v_payload || jsonb_build_object('skills', v_profile.skills);
  END IF;
  IF COALESCE((v_perms->'social_links'->>'public')::boolean, FALSE) THEN
    v_payload := v_payload || jsonb_build_object('social_links', v_profile.social_links);
  END IF;
  IF COALESCE((v_perms->'conversation_starters'->>'public')::boolean, FALSE) THEN
    v_payload := v_payload || jsonb_build_object('conversation_starters', v_profile.conversation_starters);
  END IF;

  RETURN jsonb_build_object('ok', TRUE, 'private_mode', FALSE, 'profile', v_payload);
END;
$$;

-- 6. Superadmin-only RPC to assign reserved 1-6 character usernames
CREATE OR REPLACE FUNCTION public.assign_reserved_username(
  p_target_user_id UUID,
  p_short_username TEXT,
  p_note TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor UUID := auth.uid();
  v_clean TEXT := lower(trim(p_short_username));
BEGIN
  IF public.current_user_role() <> 'superadmin' THEN
    RAISE EXCEPTION 'Forbidden: Only superadmins can assign reserved short usernames (1-6 characters).';
  END IF;

  IF v_clean !~ '^[a-z0-9_]{1,6}$' THEN
    RAISE EXCEPTION 'Reserved username must be 1 to 6 lowercase alphanumeric or underscore characters.';
  END IF;

  INSERT INTO public.reserved_usernames (username, assigned_to_user_id, assigned_by_superadmin_id, note, assigned_at)
  VALUES (v_clean, p_target_user_id, v_actor, left(coalesce(p_note, ''), 160), NOW())
  ON CONFLICT (username) DO UPDATE
  SET assigned_to_user_id = EXCLUDED.assigned_to_user_id,
      assigned_by_superadmin_id = EXCLUDED.assigned_by_superadmin_id,
      note = EXCLUDED.note,
      assigned_at = NOW();

  UPDATE public.profiles SET username = v_clean WHERE id = p_target_user_id;

  RETURN jsonb_build_object('ok', TRUE, 'username', v_clean, 'assigned_to', p_target_user_id);
END;
$$;

-- 7. Privacy-respecting Admin Summary RPC (No unrestricted private profile content)
CREATE OR REPLACE FUNCTION public.admin_get_overview()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.current_user_role() NOT IN ('admin', 'superadmin') THEN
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
        'id', id,
        'username', username,
        'role', role,
        'is_suspended', is_suspended,
        'private_mode', private_mode,
        'has_e2ee_vault', (encrypted_vault_note IS NOT NULL),
        'created_at', created_at
      ) ORDER BY created_at DESC), '[]'::jsonb)
      FROM public.profiles
    )
  );
END;
$$;

-- 8. HEYO POP State & Mutual-Consent Reveal RPCs
CREATE OR REPLACE FUNCTION public.get_pop_state()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_me public.profiles%ROWTYPE;
  v_my_session public.pop_sessions%ROWTYPE;
  v_global_pop BOOLEAN;
  v_my_active BOOLEAN;
  v_nearby JSONB := '[]'::jsonb;
  v_incoming JSONB := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_me FROM public.profiles WHERE id = v_uid;
  SELECT pop_global_enabled INTO v_global_pop FROM public.platform_settings WHERE id = 1;
  SELECT * INTO v_my_session FROM public.pop_sessions WHERE user_id = v_uid;
  v_my_active := COALESCE(v_me.pop_enabled, FALSE) AND COALESCE(v_my_session.status = 'active', FALSE);

  IF v_my_active AND COALESCE(v_global_pop, TRUE) THEN
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'session_id', s.id,
        'user_id', s.user_id,
        'ephemeral_alias', s.ephemeral_alias,
        'proximity_zone', s.proximity_zone,
        'device_type', s.device_type,
        'shared_topics', COALESCE(p.interests[1:2], '{}'),
        'handshake_status', CASE
          WHEN EXISTS (
            SELECT 1 FROM public.pop_requests r
            WHERE r.status = 'accepted'
              AND ((r.from_user_id = v_uid AND r.to_user_id = s.user_id)
                OR (r.from_user_id = s.user_id AND r.to_user_id = v_uid))
          ) THEN 'accepted'
          WHEN EXISTS (
            SELECT 1 FROM public.pop_requests r
            WHERE r.status = 'pending'
              AND ((r.from_user_id = v_uid AND r.to_user_id = s.user_id)
                OR (r.from_user_id = s.user_id AND r.to_user_id = v_uid))
          ) THEN 'pending'
          ELSE 'none'
        END,
        'revealed_profile', CASE
          WHEN EXISTS (
            SELECT 1 FROM public.pop_requests r
            WHERE r.status = 'accepted'
              AND ((r.from_user_id = v_uid AND r.to_user_id = s.user_id)
                OR (r.from_user_id = s.user_id AND r.to_user_id = v_uid))
          ) THEN (
            SELECT jsonb_build_object('username', p.username)
              || CASE WHEN COALESCE((sp.permissions->'display_name'->>'pop')::boolean, FALSE) THEN jsonb_build_object('display_name', p.display_name) ELSE '{}'::jsonb END
              || CASE WHEN COALESCE((sp.permissions->'avatar_url'->>'pop')::boolean, FALSE) THEN jsonb_build_object('avatar_url', p.avatar_url) ELSE '{}'::jsonb END
              || CASE WHEN COALESCE((sp.permissions->'short_intro'->>'pop')::boolean, FALSE) THEN jsonb_build_object('short_intro', p.short_intro) ELSE '{}'::jsonb END
              || CASE WHEN COALESCE((sp.permissions->'interests'->>'pop')::boolean, FALSE) THEN jsonb_build_object('interests', p.interests) ELSE '{}'::jsonb END
              || CASE WHEN COALESCE((sp.permissions->'hobbies'->>'pop')::boolean, FALSE) THEN jsonb_build_object('hobbies', p.hobbies) ELSE '{}'::jsonb END
              || CASE WHEN COALESCE((sp.permissions->'skills'->>'pop')::boolean, FALSE) THEN jsonb_build_object('skills', p.skills) ELSE '{}'::jsonb END
              || CASE WHEN COALESCE((sp.permissions->'social_links'->>'pop')::boolean, FALSE) THEN jsonb_build_object('social_links', p.social_links) ELSE '{}'::jsonb END
              || CASE WHEN COALESCE((sp.permissions->'conversation_starters'->>'pop')::boolean, FALSE) THEN jsonb_build_object('conversation_starters', p.conversation_starters) ELSE '{}'::jsonb END
            FROM public.sharing_permissions sp WHERE sp.user_id = p.id
          )
          ELSE NULL
        END
      )
    ), '[]'::jsonb) INTO v_nearby
    FROM public.pop_sessions s
    JOIN public.profiles p ON p.id = s.user_id
    WHERE s.user_id <> v_uid
      AND s.status = 'active'
      AND s.expires_at > NOW()
      AND p.pop_enabled = TRUE
      AND p.is_suspended = FALSE
      AND (
        v_my_session.proximity_hash = 'global-demo-space'
        OR s.proximity_hash = v_my_session.proximity_hash
      )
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
  FROM public.pop_requests r
  LEFT JOIN public.pop_sessions s ON s.user_id = r.from_user_id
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
    'my_session', to_jsonb(v_my_session),
    'nearby', v_nearby,
    'incoming_requests', v_incoming
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.upsert_pop_session(
  p_enabled BOOLEAN,
  p_zone TEXT DEFAULT 'Within ~8m',
  p_proximity_hash TEXT DEFAULT 'global-demo-space',
  p_device_type TEXT DEFAULT 'Web Browser'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_aliases TEXT[] := ARRAY['Cedar', 'Cloud', 'Pebble', 'Sage', 'Linen', 'Maple'];
  v_alias TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  v_alias := v_aliases[1 + (abs(hashtext(v_uid::text)) % array_length(v_aliases, 1))]
    || '-' || lpad((abs(hashtext(now()::text)) % 90 + 10)::text, 2, '0');

  IF p_enabled THEN
    INSERT INTO public.pop_sessions (user_id, ephemeral_alias, proximity_zone, proximity_hash, device_type, status, last_heartbeat_at, expires_at)
    VALUES (
      v_uid,
      v_alias,
      left(coalesce(p_zone, 'Within ~8m'), 50),
      left(coalesce(p_proximity_hash, 'global-demo-space'), 64),
      left(coalesce(p_device_type, 'Web Browser'), 32),
      'active',
      NOW(),
      NOW() + INTERVAL '30 minutes'
    )
    ON CONFLICT (user_id) DO UPDATE
    SET proximity_zone = EXCLUDED.proximity_zone,
        proximity_hash = EXCLUDED.proximity_hash,
        device_type = EXCLUDED.device_type,
        status = 'active',
        last_heartbeat_at = NOW(),
        expires_at = NOW() + INTERVAL '30 minutes';
  ELSE
    UPDATE public.pop_sessions SET status = 'paused' WHERE user_id = v_uid;
  END IF;

  RETURN public.get_pop_state();
END;
$$;
