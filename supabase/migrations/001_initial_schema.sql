-- HEYO (heyo.) — Initial PostgreSQL Schema
-- Privacy-first social introduction platform
-- Designed for Supabase PostgreSQL with Row Level Security (RLS)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Platform Settings (Singleton)
CREATE TABLE IF NOT EXISTS public.platform_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
  maintenance_message TEXT NOT NULL DEFAULT 'We are performing scheduled privacy & infrastructure maintenance. Back shortly.',
  pop_global_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.platform_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- 2. User Profiles (Private-by-default)
-- Username rules:
--   Normal users: 7 to 30 chars, lowercase alphanumeric + underscore: ^[a-z0-9_]{7,30}$
--   Reserved short usernames (1 to 6 chars): ^[a-z0-9_]{1,6}$ only assignable via superadmin RPC
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT DEFAULT '',
  short_intro TEXT NOT NULL DEFAULT '' CHECK (char_length(short_intro) <= 240),
  interests TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(interests) <= 12),
  hobbies TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(hobbies) <= 12),
  skills TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(skills) <= 12),
  social_links JSONB NOT NULL DEFAULT '[]'::jsonb,
  conversation_starters TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(conversation_starters) <= 5),
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin', 'superadmin')),
  is_suspended BOOLEAN NOT NULL DEFAULT FALSE,
  private_mode BOOLEAN NOT NULL DEFAULT TRUE,
  pop_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  -- Client-side encrypted private vault note (AES-GCM via Web Crypto API)
  -- Server & admins only see opaque ciphertext, iv, and salt.
  encrypted_vault_note JSONB DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT username_format_check CHECK (username ~ '^[a-z0-9_]{1,30}$'),
  CONSTRAINT avatar_url_https_check CHECK (
    avatar_url IS NULL OR avatar_url = '' OR avatar_url ~* '^https://.+'
  )
);

-- 3. Reserved Short Usernames (1-6 chars, superadmin controlled)
CREATE TABLE IF NOT EXISTS public.reserved_usernames (
  username TEXT PRIMARY KEY CHECK (username ~ '^[a-z0-9_]{1,6}$'),
  assigned_to_user_id UUID UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_by_superadmin_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  note TEXT DEFAULT '',
  assigned_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Explicit Per-Field Sharing Permissions (Private-by-default)
-- Channels: qr (temporary QR scan), pop (mutual-consent POP), public (public /u/:username)
CREATE TABLE IF NOT EXISTS public.sharing_permissions (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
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
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Temporary QR Tokens (Zero PII stored in token itself)
CREATE TABLE IF NOT EXISTS public.qr_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  duration_seconds INTEGER NOT NULL CHECK (duration_seconds IN (10, 30, 60, 120)),
  label TEXT NOT NULL DEFAULT '' CHECK (char_length(label) <= 60),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ DEFAULT NULL,
  scan_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qr_tokens_owner_created ON public.qr_tokens(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_qr_tokens_token ON public.qr_tokens(token);

-- 6. QR Scan Activity & Timestamps (Minimal data logging — no raw IPs)
CREATE TABLE IF NOT EXISTS public.qr_scans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  qr_token_id UUID NOT NULL REFERENCES public.qr_tokens(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  scanner_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'expired', 'revoked', 'blocked', 'rate_limited')),
  client_hint TEXT NOT NULL DEFAULT 'Web Browser' CHECK (char_length(client_hint) <= 80),
  scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qr_scans_owner_time ON public.qr_scans(owner_id, scanned_at DESC);

-- 7. HEYO POP Ephemeral Presence Sessions (Opt-in only, no continuous GPS)
CREATE TABLE IF NOT EXISTS public.pop_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  ephemeral_alias TEXT NOT NULL,
  proximity_zone TEXT NOT NULL DEFAULT 'nearby-10m',
  proximity_hash TEXT NOT NULL DEFAULT 'global-demo-space',
  device_type TEXT NOT NULL DEFAULT 'Web Browser',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused')),
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 minutes'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. HEYO POP Mutual-Consent Handshakes
CREATE TABLE IF NOT EXISTS public.pop_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  to_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'expired')),
  icebreaker TEXT NOT NULL DEFAULT '' CHECK (char_length(icebreaker) <= 140),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  responded_at TIMESTAMPTZ,
  CONSTRAINT no_self_pop_request CHECK (from_user_id <> to_user_id)
);

-- 9. User Blocks
CREATE TABLE IF NOT EXISTS public.blocks (
  blocker_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT no_self_block CHECK (blocker_id <> blocked_id)
);

-- 10. Abuse Reports
CREATE TABLE IF NOT EXISTS public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reported_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  context TEXT NOT NULL DEFAULT 'general' CHECK (context IN ('qr', 'pop', 'profile', 'general')),
  reason TEXT NOT NULL CHECK (char_length(reason) BETWEEN 3 AND 120),
  details TEXT NOT NULL DEFAULT '' CHECK (char_length(details) <= 800),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolution_note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Contact Messages
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  email TEXT NOT NULL CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  topic TEXT NOT NULL DEFAULT 'general',
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 10 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Server-Side Rate Limiting Buckets
CREATE TABLE IF NOT EXISTS public.rate_limits (
  bucket_key TEXT PRIMARY KEY,
  window_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  request_count INTEGER NOT NULL DEFAULT 1
);
