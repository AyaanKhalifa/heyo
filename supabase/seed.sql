-- HEYO (heyo.) — Development Seed Data & Reserved Short Usernames
-- Run after 001_initial_schema.sql, 002_rls_policies.sql, and 003_functions_and_rpcs.sql.

-- Pre-reserve iconic 1-6 char handles so only superadmin can assign them
INSERT INTO public.reserved_usernames (username, note) VALUES
  ('heyo', 'Official brand handle'),
  ('hi', 'Reserved short handle'),
  ('hello', 'Reserved short handle'),
  ('admin', 'Reserved platform handle'),
  ('team', 'Reserved team handle'),
  ('maya', 'Reserved VIP demo handle')
ON CONFLICT (username) DO NOTHING;
