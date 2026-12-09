-- Disposable PostgreSQL 17.11 regression suite for Wave 6 · Batch W6-B3:
--   * FIX-P2-24 (SEC9-11): public.handle_new_user() fail-fast atomic provisioning
--     (zero swallowed fatal errors, zero headless orphan auth.users rows) +
--     hardened search_path / timeout GUCs / revoked execute grants.
--   * FIX-P1-13 (FIX-001): public.get_schema_contract_status() read-only schema &
--     RPC contract drift introspection across anon, authenticated, and service_role.
BEGIN;

CREATE FUNCTION pg_temp.assert_w6_b3(condition BOOLEAN, label TEXT)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF condition IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'W6-B3 ASSERT FAILED: %', label;
  END IF;
  RAISE NOTICE '[PASS] %', label;
END;
$$;

-- ============================================================================
-- 1. public.handle_new_user() metadata, grants, and normal 4-table provisioning
-- ============================================================================
DO $$
DECLARE
  v_proconfig TEXT[];
  v_uid UUID := '00000000-0000-0000-0000-00000006b301';
BEGIN
  SELECT p.proconfig
  INTO v_proconfig
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'handle_new_user';

  PERFORM pg_temp.assert_w6_b3(
    v_proconfig IS NOT NULL
    AND 'search_path=""' = ANY (v_proconfig)
    AND 'lock_timeout=3s' = ANY (v_proconfig)
    AND 'statement_timeout=8s' = ANY (v_proconfig),
    'handle_new_user pins search_path="", lock_timeout=3s, statement_timeout=8s'
  );

  PERFORM pg_temp.assert_w6_b3(
    NOT has_function_privilege('anon', 'public.handle_new_user()', 'EXECUTE')
    AND NOT has_function_privilege('authenticated', 'public.handle_new_user()', 'EXECUTE')
    AND NOT has_function_privilege('service_role', 'public.handle_new_user()', 'EXECUTE'),
    'handle_new_user has EXECUTE revoked from anon, authenticated, and service_role'
  );

  INSERT INTO auth.users (id, email, raw_user_meta_data)
  VALUES (
    v_uid,
    'w6b3-atomic@example.invalid',
    '{"first_name":"Dilshod","last_name":"Karimov","role":"admin","avatar_url":"javascript:alert(1)"}'::jsonb
  );

  PERFORM pg_temp.assert_w6_b3(
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = v_uid
        AND role = 'student'
        AND first_name = 'Dilshod'
        AND last_name = 'Karimov'
        AND avatar_url IS NULL
    ),
    'handle_new_user provisions student profile, blocks role=admin spoofing, and strips unsafe avatar_url'
  );

  PERFORM pg_temp.assert_w6_b3(
    (SELECT count(*) FROM public.learner_profiles WHERE user_id = v_uid AND selected_course_id IS NULL) = 1
    AND (SELECT count(*) FROM public.gamification_profiles WHERE user_id = v_uid AND xp = 0 AND streak_days = 0) = 1
    AND (SELECT count(*) FROM public.user_preferences WHERE user_id = v_uid AND language = 'uz') = 1,
    'handle_new_user atomically provisions learner_profiles (selected_course_id NULL for onboarding), gamification_profiles (0 XP, 0 streak), and user_preferences'
  );
END;
$$;

-- ============================================================================
-- 2. Fail-fast atomicity: fatal errors on profiles or learner_profiles MUST
--    abort auth.users INSERT instead of committing a headless orphan account
-- ============================================================================
CREATE FUNCTION pg_temp.fail_profile_insert_for_test()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.email = 'w6b3-fail-profiles@example.invalid' THEN
    RAISE EXCEPTION 'simulated fatal public.profiles write failure' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_temp_w6b3_fail_profiles
  BEFORE INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION pg_temp.fail_profile_insert_for_test();

SAVEPOINT sp_fail_profiles;
DO $$
DECLARE
  v_swallowed BOOLEAN := true;
BEGIN
  BEGIN
    INSERT INTO auth.users (id, email, raw_user_meta_data)
    VALUES (
      '00000000-0000-0000-0000-00000006b302',
      'w6b3-fail-profiles@example.invalid',
      '{"first_name":"Orphan","last_name":"Test"}'::jsonb
    );
  EXCEPTION WHEN check_violation THEN
    v_swallowed := false;
  END;

  PERFORM pg_temp.assert_w6_b3(
    v_swallowed = false,
    'fatal public.profiles INSERT error propagates and aborts auth.users signup (never swallowed)'
  );
  PERFORM pg_temp.assert_w6_b3(
    NOT EXISTS (SELECT 1 FROM auth.users WHERE id = '00000000-0000-0000-0000-00000006b302'),
    'aborted public.profiles signup leaves 0 headless orphan auth.users rows'
  );
END;
$$;
ROLLBACK TO SAVEPOINT sp_fail_profiles;
DROP TRIGGER trg_temp_w6b3_fail_profiles ON public.profiles;

CREATE FUNCTION pg_temp.fail_learner_profile_insert_for_test()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.user_id = '00000000-0000-0000-0000-00000006b303'::uuid THEN
    RAISE EXCEPTION 'simulated fatal public.learner_profiles write failure' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_temp_w6b3_fail_learner_profiles
  BEFORE INSERT ON public.learner_profiles
  FOR EACH ROW
  EXECUTE FUNCTION pg_temp.fail_learner_profile_insert_for_test();

SAVEPOINT sp_fail_learner_profiles;
DO $$
DECLARE
  v_swallowed BOOLEAN := true;
BEGIN
  BEGIN
    INSERT INTO auth.users (id, email, raw_user_meta_data)
    VALUES (
      '00000000-0000-0000-0000-00000006b303',
      'w6b3-fail-learner@example.invalid',
      '{"first_name":"Orphan","last_name":"Learner"}'::jsonb
    );
  EXCEPTION WHEN check_violation THEN
    v_swallowed := false;
  END;

  PERFORM pg_temp.assert_w6_b3(
    v_swallowed = false,
    'fatal public.learner_profiles INSERT error propagates and aborts auth.users signup'
  );
  PERFORM pg_temp.assert_w6_b3(
    NOT EXISTS (SELECT 1 FROM auth.users WHERE id = '00000000-0000-0000-0000-00000006b303')
    AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = '00000000-0000-0000-0000-00000006b303'),
    'aborted learner_profiles signup rolls back both auth.users and public.profiles atomically'
  );
END;
$$;
ROLLBACK TO SAVEPOINT sp_fail_learner_profiles;
DROP TRIGGER trg_temp_w6b3_fail_learner_profiles ON public.learner_profiles;

-- ============================================================================
-- 3. FIX-P1-13: public.get_schema_contract_status() read-only verification
-- ============================================================================
DO $$
DECLARE
  v_proconfig TEXT[];
  v_anon_status JSONB;
  v_auth_status JSONB;
BEGIN
  SELECT p.proconfig
  INTO v_proconfig
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'get_schema_contract_status';

  PERFORM pg_temp.assert_w6_b3(
    v_proconfig IS NOT NULL
    AND 'search_path=""' = ANY (v_proconfig)
    AND 'lock_timeout=3s' = ANY (v_proconfig)
    AND 'statement_timeout=5s' = ANY (v_proconfig),
    'get_schema_contract_status pins search_path="", lock_timeout=3s, statement_timeout=5s'
  );

  PERFORM pg_temp.assert_w6_b3(
    has_function_privilege('anon', 'public.get_schema_contract_status()', 'EXECUTE')
    AND has_function_privilege('authenticated', 'public.get_schema_contract_status()', 'EXECUTE')
    AND has_function_privilege('service_role', 'public.get_schema_contract_status()', 'EXECUTE'),
    'get_schema_contract_status is executable by anon, authenticated, and service_role for read-only pre-cutover verification'
  );
END;
$$;

SET LOCAL ROLE anon;
DO $$
DECLARE
  v_status JSONB;
BEGIN
  v_status := public.get_schema_contract_status();
  PERFORM pg_temp.assert_w6_b3(
    v_status->>'schema_version' >= '20261212000100'
    AND (v_status->>'required_rpcs_present')::boolean = true
    AND (v_status->>'required_views_present')::boolean = true
    AND (v_status->>'required_tables_present')::boolean = true
    AND jsonb_array_length(v_status->'missing_contracts') = 0,
    'anon get_schema_contract_status reports healthy >= 20261212000100 contract across all 27 RPCs, 5 views, and Wave 1-6 tables/columns'
  );
END;
$$;
RESET ROLE;

-- Simulate view security_barrier drift and RPC signature drift inside savepoints and verify detection
SAVEPOINT sp_drift_probe;
ALTER VIEW public.learner_lessons RESET (security_barrier);
DROP FUNCTION public.set_learning_reminders(boolean);
SET LOCAL ROLE authenticated;
DO $$
DECLARE
  v_status JSONB;
BEGIN
  v_status := public.get_schema_contract_status();
  PERFORM pg_temp.assert_w6_b3(
    (v_status->>'required_views_present')::boolean = false
    AND (v_status->>'required_rpcs_present')::boolean = false
    AND v_status->'missing_contracts' @> '["view_security_barrier:public.learner_lessons"]'::jsonb
    AND v_status->'missing_contracts' @> '["rpc:public.set_learning_reminders(boolean)"]'::jsonb,
    'get_schema_contract_status detects missing security_barrier and missing RPC signature fail-closed'
  );
END;
$$;
RESET ROLE;
ROLLBACK TO SAVEPOINT sp_drift_probe;

ROLLBACK;
