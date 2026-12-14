BEGIN;

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-000000000581', 'profile-new-one@example.invalid', '{"first_name":"Ali","last_name":"Karimov"}'),
  ('00000000-0000-0000-0000-000000000582', 'profile-new-two@example.invalid', '{"first_name":"Malika"}');

DO $$
BEGIN
  IF has_column_privilege('anon', 'public.profiles', 'username', 'select') OR
     has_column_privilege('authenticated', 'public.profiles', 'role', 'update') THEN
    RAISE EXCEPTION 'Unexpected access to username or role';
  END IF;
END;
$$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000581', true);
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND username ~ '^[a-z0-9_]{3,24}$'
  ) THEN
    RAISE EXCEPTION 'Signup should generate a valid mandatory username';
  END IF;
  UPDATE public.profiles SET username = 'test_handle', first_name = 'Alisher' WHERE id = auth.uid();
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid()
    AND username = 'test_handle' AND first_name = 'Alisher' AND last_name = 'Karimov'
  ) THEN
    RAISE EXCEPTION 'Profile save failed or surname was lost';
  END IF;
  UPDATE public.profiles SET username = 'foreign_edit'
    WHERE id = '00000000-0000-0000-0000-000000000582';
  IF FOUND THEN RAISE EXCEPTION 'Another profile was editable'; END IF;
  BEGIN
    UPDATE public.profiles SET username = 'Bad Handle' WHERE id = auth.uid();
    RAISE EXCEPTION 'Invalid handle accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END;
$$;

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000582', true);
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = '00000000-0000-0000-0000-000000000581') THEN
    RAISE EXCEPTION 'Another profile was readable';
  END IF;
  BEGIN
    UPDATE public.profiles SET username = 'test_handle' WHERE id = auth.uid();
    RAISE EXCEPTION 'Duplicate username accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  UPDATE public.profiles SET username = 'second_handle' WHERE id = auth.uid();
  UPDATE public.profiles SET username = NULL WHERE id = auth.uid();
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND username = 'second_handle') THEN
    RAISE EXCEPTION 'Clearing username should keep the mandatory handle';
  END IF;
END;
$$;
RESET ROLE;

ROLLBACK;
