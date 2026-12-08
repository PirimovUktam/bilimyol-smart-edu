-- Disposable PostgreSQL 17.11 regression suite for Wave 6 · Batch W6-B2:
--   * FIX-P1-54 (REL10-01): public.app_client_config min_supported_build force-update gate,
--     FORCE ROW LEVEL SECURITY, InitPlan-wrapped (SELECT public.is_admin()) admin-only writes,
--     strict HTTPS store_url host allowlist, and bounded SECURITY DEFINER get_app_client_config RPC.
BEGIN;

CREATE FUNCTION pg_temp.assert_w6_b2(condition BOOLEAN, label TEXT)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF condition IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'W6-B2 ASSERT FAILED: %', label;
  END IF;
  RAISE NOTICE '[PASS] %', label;
END;
$$;

-- ============================================================================
-- 1. Table, FORCE RLS, seed defaults & CHECK constraints
-- ============================================================================
DO $$
DECLARE
  v_rls BOOLEAN;
  v_force_rls BOOLEAN;
  v_row_count INT;
  v_android RECORD;
  v_ios RECORD;
BEGIN
  SELECT c.relrowsecurity, c.relforcerowsecurity
  INTO v_rls, v_force_rls
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relname = 'app_client_config';

  PERFORM pg_temp.assert_w6_b2(v_rls IS TRUE AND v_force_rls IS TRUE, 'public.app_client_config enables and forces RLS');

  SELECT count(*) INTO v_row_count FROM public.app_client_config;
  PERFORM pg_temp.assert_w6_b2(v_row_count = 2, 'app_client_config seeds exactly android and ios rows');

  SELECT * INTO v_android FROM public.app_client_config WHERE platform = 'android';
  SELECT * INTO v_ios FROM public.app_client_config WHERE platform = 'ios';
  PERFORM pg_temp.assert_w6_b2(
    v_android.min_supported_build >= 1 AND v_android.recommended_build >= v_android.min_supported_build,
    'android default build bounds are valid'
  );
  PERFORM pg_temp.assert_w6_b2(
    v_ios.min_supported_build >= 1 AND v_ios.recommended_build >= v_ios.min_supported_build,
    'ios default build bounds are valid'
  );
END;
$$;

-- Reject invalid platform, zero build, inverted recommended_build, and unsafe store_url
DO $$
DECLARE
  v_failed BOOLEAN;
BEGIN
  v_failed := false;
  BEGIN
    INSERT INTO public.app_client_config (platform, min_supported_build, recommended_build, min_supported_version)
    VALUES ('windows', 1, 1, '1.0.0');
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  PERFORM pg_temp.assert_w6_b2(v_failed, 'CHECK rejects unsupported platform values');

  v_failed := false;
  BEGIN
    UPDATE public.app_client_config SET min_supported_build = 0 WHERE platform = 'android';
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  PERFORM pg_temp.assert_w6_b2(v_failed, 'CHECK rejects min_supported_build < 1');

  v_failed := false;
  BEGIN
    UPDATE public.app_client_config SET min_supported_build = 5, recommended_build = 4 WHERE platform = 'android';
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  PERFORM pg_temp.assert_w6_b2(v_failed, 'CHECK rejects recommended_build < min_supported_build');

  v_failed := false;
  BEGIN
    UPDATE public.app_client_config SET store_url = 'http://play.google.com/store' WHERE platform = 'android';
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  PERFORM pg_temp.assert_w6_b2(v_failed, 'CHECK rejects non-HTTPS store_url');

  v_failed := false;
  BEGIN
    UPDATE public.app_client_config SET store_url = 'https://play.google.com.evil.example/store' WHERE platform = 'android';
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  PERFORM pg_temp.assert_w6_b2(v_failed, 'CHECK rejects lookalike phishing host in store_url');

  v_failed := false;
  BEGIN
    UPDATE public.app_client_config SET store_url = 'javascript:alert(1)' WHERE platform = 'ios';
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  PERFORM pg_temp.assert_w6_b2(v_failed, 'CHECK rejects javascript: URI in store_url');

  v_failed := false;
  BEGIN
    UPDATE public.app_client_config SET store_url = 'https://user:pass@apps.apple.com/app/id1' WHERE platform = 'ios';
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  PERFORM pg_temp.assert_w6_b2(v_failed, 'CHECK rejects userinfo credentials in store_url');

  v_failed := false;
  BEGIN
    UPDATE public.app_client_config SET store_url = 'https://apps.apple.com:8443/app/id1' WHERE platform = 'ios';
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  PERFORM pg_temp.assert_w6_b2(v_failed, 'CHECK rejects explicit port in store_url');

  -- Additional parity probes matching Dart AppVersionConfig.parseAllowedStoreUri
  DECLARE
    v_bad_url TEXT;
    v_bad_urls TEXT[] := ARRAY[
      'https://play.google.com/store' || E'\n',
      'https://play.google.com/store' || E'\r\n',
      ' https://play.google.com/store',
      'https://play.google.com/store ',
      'https://play.google.com\@evil.example',
      'https:\\play.google.com/store',
      'https://@play.google.com/store',
      'https://play.google.com:443/store',
      'https://play.google.com:/store',
      'HTTPS://PLAY.GOOGLE.COM/store',
      'https://play.google.com?id=1',
      'https://play.google.com#top',
      'https://play.google.com/store' || E'\t' || 'x',
      'https://play.google.com/' || repeat('a', 500)
    ];
  BEGIN
    FOREACH v_bad_url IN ARRAY v_bad_urls LOOP
      v_failed := false;
      BEGIN
        UPDATE public.app_client_config SET store_url = v_bad_url WHERE platform = 'ios';
      EXCEPTION WHEN check_violation THEN
        v_failed := true;
      END;
      PERFORM pg_temp.assert_w6_b2(v_failed, 'CHECK rejects malformed store_url: ' || left(replace(replace(v_bad_url, E'\n', '<LF>'), E'\r', '<CR>'), 48));
    END LOOP;
  END;

  v_failed := false;
  BEGIN
    UPDATE public.app_client_config SET min_supported_version = '1.0.0' || E'\n' WHERE platform = 'ios';
  EXCEPTION WHEN check_violation THEN
    v_failed := true;
  END;
  PERFORM pg_temp.assert_w6_b2(v_failed, 'CHECK rejects trailing LF in min_supported_version');
END;
$$;

-- ============================================================================
-- 2. RPC metadata (SECURITY DEFINER, search_path='', lock/statement timeouts)
-- ============================================================================
DO $$
DECLARE
  v_prosecdef BOOLEAN;
  v_proconfig TEXT[];
  v_cfg_text TEXT;
BEGIN
  SELECT p.prosecdef, p.proconfig
  INTO v_prosecdef, v_proconfig
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'get_app_client_config'
    AND pg_get_function_identity_arguments(p.oid) = 'p_platform text';

  v_cfg_text := COALESCE(array_to_string(v_proconfig, ','), '');
  PERFORM pg_temp.assert_w6_b2(v_prosecdef IS TRUE, 'get_app_client_config is SECURITY DEFINER');
  PERFORM pg_temp.assert_w6_b2(v_cfg_text LIKE '%search_path=%', 'get_app_client_config pins search_path');
  PERFORM pg_temp.assert_w6_b2(v_cfg_text LIKE '%lock_timeout=%', 'get_app_client_config sets lock_timeout');
  PERFORM pg_temp.assert_w6_b2(v_cfg_text LIKE '%statement_timeout=%', 'get_app_client_config sets statement_timeout');
END;
$$;

-- ============================================================================
-- 3. Least-privilege grants & InitPlan-wrapped admin write isolation
-- ============================================================================
DO $$
DECLARE
  v_bad_policies INT;
BEGIN
  PERFORM pg_temp.assert_w6_b2(
    has_table_privilege('anon', 'public.app_client_config', 'SELECT')
    AND NOT has_table_privilege('anon', 'public.app_client_config', 'INSERT')
    AND NOT has_table_privilege('anon', 'public.app_client_config', 'UPDATE')
    AND NOT has_table_privilege('anon', 'public.app_client_config', 'DELETE'),
    'anon has strictly read-only SELECT privilege on app_client_config'
  );
  PERFORM pg_temp.assert_w6_b2(
    has_function_privilege('anon', 'public.get_app_client_config(text)', 'EXECUTE')
    AND has_function_privilege('authenticated', 'public.get_app_client_config(text)', 'EXECUTE')
    AND NOT has_function_privilege('public', 'public.get_app_client_config(text)', 'EXECUTE'),
    'get_app_client_config EXECUTE granted to anon/authenticated, revoked from PUBLIC'
  );

  -- Every policy referencing is_admin() must wrap it in InitPlan (SELECT public.is_admin())
  SELECT count(*) INTO v_bad_policies
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'app_client_config'
    AND (
      (COALESCE(qual, '') LIKE '%is_admin%' AND COALESCE(qual, '') NOT LIKE '%SELECT%is_admin%')
      OR (COALESCE(with_check, '') LIKE '%is_admin%' AND COALESCE(with_check, '') NOT LIKE '%SELECT%is_admin%')
    );
  PERFORM pg_temp.assert_w6_b2(v_bad_policies = 0, 'admin policies use InitPlan-wrapped (SELECT public.is_admin())');
END;
$$;

-- Runtime role tests: anon read works, learner write denied, admin write succeeds & bumps updated_at
DO $$
DECLARE
  v_student_id UUID := '00000000-0000-4000-8000-000000006201';
  v_admin_id UUID := '00000000-0000-4000-8000-000000006202';
  v_payload JSONB;
  v_before_ts TIMESTAMPTZ;
  v_after_ts TIMESTAMPTZ;
  v_denied BOOLEAN;
  v_updated_count INT;
BEGIN
  INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data)
  VALUES
    (v_student_id, 'w6b2-student@example.invalid', now(), '{"first_name":"Stu","last_name":"Dent"}'),
    (v_admin_id, 'w6b2-admin@example.invalid', now(), '{"first_name":"Ad","last_name":"Min"}')
  ON CONFLICT (id) DO NOTHING;

  PERFORM public.promote_user_to_admin('w6b2-admin@example.invalid');

  -- anon can read via RPC and table; unknown platform returns NULL; anon cannot write
  PERFORM set_config('request.jwt.claims', '{}', true);
  EXECUTE 'SET LOCAL ROLE anon';
  v_payload := public.get_app_client_config('ANDROID');
  PERFORM pg_temp.assert_w6_b2(v_payload->>'platform' = 'android', 'anon can fetch android config via case-insensitive RPC');
  PERFORM pg_temp.assert_w6_b2(public.get_app_client_config('desktop') IS NULL, 'unknown platform returns NULL');
  PERFORM pg_temp.assert_w6_b2(public.get_app_client_config(NULL) IS NULL, 'NULL platform returns NULL');
  PERFORM pg_temp.assert_w6_b2(public.get_app_client_config(repeat('a', 10000)) IS NULL, 'oversized p_platform short-circuits to NULL');

  v_denied := false;
  BEGIN
    UPDATE public.app_client_config SET min_supported_build = 99 WHERE platform = 'android';
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  PERFORM pg_temp.assert_w6_b2(v_denied, 'anon UPDATE on app_client_config rejected with 42501');
  EXECUTE 'RESET ROLE';

  -- authenticated non-admin learner cannot INSERT/UPDATE/DELETE
  PERFORM set_config('request.jwt.claim.sub', v_student_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_student_id::text, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';

  UPDATE public.app_client_config SET min_supported_build = 77 WHERE platform = 'android';
  GET DIAGNOSTICS v_updated_count = ROW_COUNT;
  PERFORM pg_temp.assert_w6_b2(v_updated_count = 0, 'non-admin authenticated UPDATE affects 0 rows under RLS');

  DELETE FROM public.app_client_config WHERE platform = 'ios';
  GET DIAGNOSTICS v_updated_count = ROW_COUNT;
  PERFORM pg_temp.assert_w6_b2(v_updated_count = 0, 'non-admin authenticated DELETE affects 0 rows under RLS');

  v_denied := false;
  BEGIN
    INSERT INTO public.app_client_config (platform, min_supported_build, recommended_build, min_supported_version)
    VALUES ('ios', 2, 2, '1.1.0');
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  PERFORM pg_temp.assert_w6_b2(v_denied, 'non-admin authenticated INSERT rejected by RLS WITH CHECK');
  EXECUTE 'RESET ROLE';

  -- authenticated admin can update min_supported_build & valid https store_url
  SELECT updated_at INTO v_before_ts FROM public.app_client_config WHERE platform = 'ios';
  PERFORM set_config('request.jwt.claim.sub', v_admin_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_id::text, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';

  UPDATE public.app_client_config
  SET
    min_supported_build = 4,
    recommended_build = 6,
    min_supported_version = '1.3.0',
    store_url = 'https://apps.apple.com/uz/app/bilimyol/id123456789',
    message_uz = 'Ilovani yangilang.',
    message_ru = 'Обновите приложение.'
  WHERE platform = 'ios';
  GET DIAGNOSTICS v_updated_count = ROW_COUNT;
  PERFORM pg_temp.assert_w6_b2(v_updated_count = 1, 'admin UPDATE updates ios client config');

  v_payload := public.get_app_client_config('ios');
  PERFORM pg_temp.assert_w6_b2(
    (v_payload->>'min_supported_build')::int = 4
    AND (v_payload->>'recommended_build')::int = 6
    AND v_payload->>'min_supported_version' = '1.3.0'
    AND v_payload->>'store_url' = 'https://apps.apple.com/uz/app/bilimyol/id123456789',
    'get_app_client_config reflects admin update immediately'
  );
  EXECUTE 'RESET ROLE';

  SELECT updated_at INTO v_after_ts FROM public.app_client_config WHERE platform = 'ios';
  PERFORM pg_temp.assert_w6_b2(v_after_ts > v_before_ts, 'updated_at trigger advances timestamp on UPDATE');
END;
$$;

ROLLBACK;
