-- ============================================================================
-- APPROVAL-READY PROPOSAL — DO NOT APPLY TO PRODUCTION WITHOUT EXPLICIT APPROVAL
-- BilimYo‘l Smart Edu: Phone OTP & Google OAuth Profile + SMS Gateway Schema
--
-- Why this is a proposal file (not yet inside supabase/migrations/):
-- - Current web code works against the existing production schema WITHOUT requiring
--   this migration (phone is read from auth.users via Supabase session, and Google
--   name/avatar are hydrated safely via existing self-UPDATE RLS).
-- - Applying this migration adds:
--   1. Optional `public.profiles.phone` synced from `auth.users.phone` (read-only for authenticated)
--   2. Enhanced `public.handle_new_user()` that extracts Google `given_name`/`full_name`/`picture`
--      and `NEW.phone` while ALWAYS hardcoding `role = 'student'` (immune to role escalation)
--   3. `bilimyol_private.sms_provider_tokens` and `bilimyol_private.sms_dispatch_log`
--      (SHA-256 hashed phone, 60s cooldown, 5/24h cap, service_role only)
-- ============================================================================

BEGIN;
SET LOCAL lock_timeout = '10s';

-- 1. Optional phone column on public.profiles (strict E.164 Uzbekistan format)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone TEXT;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_phone_uz_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_phone_uz_check
  CHECK (phone IS NULL OR phone ~ '^\+998[0-9]{9}$');

CREATE UNIQUE INDEX IF NOT EXISTS profiles_phone_unique
  ON public.profiles (phone)
  WHERE phone IS NOT NULL;

-- Authenticated users may read their own phone, never directly UPDATE it
-- (phone changes must be verified through Supabase Auth).
GRANT SELECT (phone) ON public.profiles TO authenticated;
REVOKE UPDATE (phone) ON public.profiles FROM authenticated, anon;

-- 2. Enhance handle_new_user() for Phone OTP and Google OAuth signups
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_first_name TEXT;
  v_last_name TEXT;
  v_full_name TEXT;
  v_display_name TEXT;
  v_avatar_url TEXT;
  v_phone_digits TEXT;
  v_phone_e164 TEXT;
  v_valid_course_id TEXT;
BEGIN
  v_first_name := NULLIF(TRIM(COALESCE(
    NEW.raw_user_meta_data->>'first_name',
    NEW.raw_user_meta_data->>'given_name',
    ''
  )), '');
  v_last_name := COALESCE(NULLIF(TRIM(COALESCE(
    NEW.raw_user_meta_data->>'last_name',
    NEW.raw_user_meta_data->>'family_name',
    ''
  )), ''), '');

  IF v_first_name IS NULL THEN
    v_full_name := NULLIF(TRIM(COALESCE(
      NEW.raw_user_meta_data->>'full_name',
      NEW.raw_user_meta_data->>'name',
      ''
    )), '');
    IF v_full_name IS NOT NULL THEN
      v_first_name := split_part(v_full_name, ' ', 1);
      IF v_last_name = '' AND position(' ' IN v_full_name) > 0 THEN
        v_last_name := TRIM(substring(v_full_name FROM position(' ' IN v_full_name) + 1));
      END IF;
    END IF;
  END IF;

  v_first_name := COALESCE(v_first_name, 'Foydalanuvchi');
  v_display_name := CASE
    WHEN v_last_name <> '' THEN v_first_name || ' ' || v_last_name
    ELSE v_first_name
  END;

  v_avatar_url := NULLIF(TRIM(COALESCE(
    NEW.raw_user_meta_data->>'avatar_url',
    NEW.raw_user_meta_data->>'picture',
    ''
  )), '');
  IF v_avatar_url IS NOT NULL AND v_avatar_url !~ '^https://[^@\s]+$' THEN
    v_avatar_url := NULL;
  END IF;

  v_phone_digits := regexp_replace(COALESCE(NEW.phone, ''), '[^0-9]', '', 'g');
  IF v_phone_digits ~ '^998[0-9]{9}$' THEN
    v_phone_e164 := '+' || v_phone_digits;
  ELSE
    v_phone_e164 := NULL;
  END IF;

  INSERT INTO public.profiles (
    id, first_name, last_name, email, phone, avatar_url, display_name, role, created_at, updated_at
  )
  VALUES (
    NEW.id,
    v_first_name,
    v_last_name,
    COALESCE(NEW.email, ''),
    v_phone_e164,
    v_avatar_url,
    v_display_name,
    'student',
    now(),
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    first_name = CASE
      WHEN public.profiles.first_name IN ('Foydalanuvchi', 'Foydalanuvçi')
        AND EXCLUDED.first_name NOT IN ('Foydalanuvchi', 'Foydalanuvçi')
      THEN EXCLUDED.first_name
      ELSE public.profiles.first_name
    END,
    last_name = CASE
      WHEN public.profiles.last_name = '' AND EXCLUDED.last_name <> ''
      THEN EXCLUDED.last_name
      ELSE public.profiles.last_name
    END,
    display_name = CASE
      WHEN public.profiles.display_name IN ('Foydalanuvchi', 'Foydalanuvçi')
        AND EXCLUDED.display_name NOT IN ('Foydalanuvchi', 'Foydalanuvçi')
      THEN EXCLUDED.display_name
      ELSE public.profiles.display_name
    END,
    email = COALESCE(NULLIF(EXCLUDED.email, ''), public.profiles.email),
    phone = COALESCE(EXCLUDED.phone, public.profiles.phone),
    avatar_url = COALESCE(NULLIF(public.profiles.avatar_url, ''), EXCLUDED.avatar_url),
    updated_at = now();

  BEGIN
    SELECT id INTO v_valid_course_id
    FROM public.courses
    WHERE id = 'course_math_01'
    LIMIT 1;

    INSERT INTO public.learner_profiles (
      user_id, selected_course_id, goal, daily_minutes, initial_level, created_at, updated_at
    )
    VALUES (
      NEW.id, v_valid_course_id, 'mastery', 15, 'intermediate', now(), now()
    )
    ON CONFLICT (user_id) DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'handle_new_user: learner_profiles insert warning: %', SQLERRM;
  END;

  BEGIN
    INSERT INTO public.gamification_profiles (
      user_id, xp, streak_days, last_activity_date, updated_at
    )
    VALUES (NEW.id, 0, 0, NULL, now())
    ON CONFLICT (user_id) DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'handle_new_user: gamification_profiles insert warning: %', SQLERRM;
  END;

  BEGIN
    INSERT INTO public.user_preferences (
      user_id, dark_mode, notifications_enabled, language, updated_at
    )
    VALUES (NEW.id, false, true, 'uz', now())
    ON CONFLICT (user_id) DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'handle_new_user: user_preferences insert warning: %', SQLERRM;
  END;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'handle_new_user FATAL: %', SQLERRM;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- 3. Keep profiles.phone synchronized when auth.users.phone updates
CREATE OR REPLACE FUNCTION public.sync_user_phone_to_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_digits TEXT;
  v_e164 TEXT;
BEGIN
  v_digits := regexp_replace(COALESCE(NEW.phone, ''), '[^0-9]', '', 'g');
  v_e164 := CASE WHEN v_digits ~ '^998[0-9]{9}$' THEN '+' || v_digits ELSE NULL END;

  UPDATE public.profiles
  SET phone = v_e164, updated_at = now()
  WHERE id = NEW.id AND phone IS DISTINCT FROM v_e164;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_user_phone_to_profile() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_phone_updated ON auth.users;
CREATE TRIGGER on_auth_user_phone_updated
  AFTER UPDATE OF phone ON auth.users
  FOR EACH ROW
  WHEN (OLD.phone IS DISTINCT FROM NEW.phone)
  EXECUTE FUNCTION public.sync_user_phone_to_profile();

-- 4. Private SMS Gateway token cache & hashed dispatch log (service_role only)
CREATE SCHEMA IF NOT EXISTS bilimyol_private;
REVOKE ALL ON SCHEMA bilimyol_private FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS bilimyol_private.sms_provider_tokens (
  provider TEXT PRIMARY KEY,
  access_token TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bilimyol_private.sms_dispatch_log (
  id BIGSERIAL PRIMARY KEY,
  phone_hash TEXT NOT NULL,
  provider TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('sent', 'rate_limited', 'rejected', 'failed')),
  provider_ref TEXT,
  error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sms_dispatch_log_phone_created
  ON bilimyol_private.sms_dispatch_log (phone_hash, created_at DESC);

REVOKE ALL ON TABLE bilimyol_private.sms_provider_tokens FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE bilimyol_private.sms_dispatch_log FROM PUBLIC, anon, authenticated;

COMMIT;
