# heyo. — Say hello, naturally.

A modern, responsive, privacy-first social introduction platform built to make starting real-life conversations calm, consensual, and human.

> **heyo.** is not a dating app or traditional social media platform. No public feeds, no follower counts, no continuous GPS tracking.

## Features Implemented

1. **HEYO QR (Temporary, Revocable Intro Codes)**
   - Generate cryptographically random, unguessable 192-bit URL tokens (zero PII inside the QR itself).
   - Configurable expiry windows: **10, 30, 60, and 120 seconds**.
   - Instant revocation (`revoked_at`) and server-side validation (`resolve_qr_token`).
   - Minimal-logging scan activity history with timestamps and outcome statuses.

2. **HEYO POP (Opt-In Nearby Discovery Prototype)**
   - Approximate ~10m proximity concept for opted-in users only.
   - Subtle floating notification pill when opted-in people or incoming requests are present.
   - Strict **mutual consent handshake** before revealing POP-approved profile fields.
   - Zero continuous GPS tracking; documents browser BLE limitations and native iOS/Android Bluetooth architecture.

3. **Private-by-Default Profiles & Granular Permissions**
   - Normal users require **minimum 7-character** usernames (`^[a-z0-9_]{7,30}$`); **1–6 character** usernames are reserved for `superadmin` assignment—validated in both frontend and PostgreSQL triggers/RPCs.
   - Independent per-field sharing toggles for **HEYO QR**, **HEYO POP**, and **Public Card** (`/u/:username`).
   - Strict `https://` validation for external links and avatar URLs.
   - **Client-Side E2EE Private Vault Note** using Web Crypto API (`PBKDF2-SHA256` + `AES-256-GCM`) so neither administrators nor the database can decrypt it.

4. **Trust, Safety & RBAC Admin Console**
   - Block and report flows; permanent account deletion and JSON data export.
   - Role-based Admin Console (`/admin`) with privacy-scoped moderation metadata, abuse report triage, maintenance mode controls, and `superadmin`-only reserved username assignment.

## Tech Stack

- **Frontend:** React 18, Vite, JavaScript, Tailwind CSS, Framer Motion (`reducedMotion="user"`), Lucide React, `qrcode.react`
- **Backend Architecture (`supabase/`):** Supabase Authentication, PostgreSQL, Row Level Security (RLS), PL/pgSQL Triggers & RPCs, and Deno Edge Function (`resolve-qr`)

## Environment Variables

Copy `.env.example` to `.env`:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
VITE_APP_URL=https://your-domain.com
```

> **Security note:** Never place `SUPABASE_SERVICE_ROLE_KEY` in `VITE_*` variables or frontend code.

When `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are omitted, the app runs in **Local Preview Mode** backed by `localStorage` and Web Crypto API so every page, validation rule, and flow can be tested immediately.

## Supabase Backend Setup

1. Create a Supabase project and run the SQL files in order in the SQL Editor (or via Supabase CLI):
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_rls_policies.sql`
   - `supabase/migrations/003_functions_and_rpcs.sql`
   - `supabase/migrations/004_photos_hidden_ids_audit.sql` (private photo bucket, hidden 8-digit admin IDs, append-only audit logs)
   - `supabase/seed.sql` (optional initial reserved handles)
2. Deploy the rate-limited QR Edge Function if using edge routing:
   ```bash
   supabase functions deploy resolve-qr
   ```
3. Configure HTTPS-only custom domain and strict CORS/redirect URLs in Supabase Auth settings.

## Local Development & Verification

```bash
npm install
npm run dev      # Start Vite dev server
npm test         # Run Vitest security & flow test suite
npm run build    # Production bundle check
```
