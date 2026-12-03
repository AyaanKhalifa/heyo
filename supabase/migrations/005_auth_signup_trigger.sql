-- HEYO (heyo.) — Migration 005:
-- Automatic Profile + Sharing Permissions Creation on Supabase Auth Sign Up
-- Ensures sign-up works cleanly even when Email Confirmation is enabled (session is initially null).

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_username TEXT;
  v_display_name TEXT;
BEGIN
  v_username := lower(trim(coalesce(NEW.raw_user_meta_data->>'username', '')));
  v_display_name := left(trim(coalesce(NEW.raw_user_meta_data->>'display_name', v_username)), 60);

  IF v_username <> '' THEN
    INSERT INTO public.profiles (id, username, display_name, private_mode, pop_enabled)
    VALUES (NEW.id, v_username, v_display_name, TRUE, FALSE)
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.sharing_permissions (user_id)
    VALUES (NEW.id)
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_heyo ON auth.users;
CREATE TRIGGER on_auth_user_created_heyo
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();
