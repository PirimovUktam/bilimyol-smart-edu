-- Disposable/local PostgreSQL only, after all migrations. Every fixture rolls back.
-- Regression suite for Wave 3 · Batch W3-B3:
--   * FIX-P1-29: Daily per-user request/token caps, global daily circuit breaker,
--     per-user concurrency leases + release/expiry, Asia/Tashkent day boundary,
--     cross-user isolation, backward-compatible 2-arg consume_tutor_quota &
--     12-arg/15-arg log_ai_tutor_event, and service_role-only lockdown.
--   * FIX-P2-14: Zero client write/ALL RLS policies on public.ai_recommendations.
BEGIN;

CREATE FUNCTION pg_temp.assert_w3b3(ok BOOLEAN, label TEXT)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'ASSERT [W3-B3]: %', label;
  END IF;
END;
$$;

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-000000009961', 'w3b3-user-a@example.invalid', '{}'),
  ('00000000-0000-0000-0000-000000009962', 'w3b3-user-b@example.invalid', '{}'),
  ('00000000-0000-0000-0000-000000009963', 'w3b3-user-c@example.invalid', '{}'),
  ('00000000-0000-0000-0000-000000009964', 'w3b3-user-d@example.invalid', '{}'),
  ('00000000-0000-0000-0000-000000009965', 'w3b3-user-e@example.invalid', '{}');

-- ============================================================================
-- 1. Schema, Config Seed, Token Columns & Privilege Lockdown
-- ============================================================================
SELECT pg_temp.assert_w3b3(
  to_regclass('bilimyol_private.tutor_quota_config') IS NOT NULL
    AND to_regclass('bilimyol_private.tutor_daily_limits') IS NOT NULL
    AND to_regclass('bilimyol_private.tutor_global_daily_usage') IS NOT NULL
    AND to_regclass('bilimyol_private.tutor_active_leases') IS NOT NULL,
  'FIX-P1-29: bilimyol_private quota governance tables exist'
);

SELECT pg_temp.assert_w3b3(
  EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'bilimyol_private'
      AND table_name = 'ai_tutor_logs'
      AND column_name IN ('prompt_tokens', 'completion_tokens', 'total_tokens')
    HAVING count(*) = 3
  ),
  'FIX-P1-29: bilimyol_private.ai_tutor_logs has prompt_tokens, completion_tokens, total_tokens'
);

SELECT pg_temp.assert_w3b3(
  EXISTS (
    SELECT 1
    FROM bilimyol_private.tutor_quota_config
    WHERE id = 1
      AND minute_lesson_limit = 5
      AND minute_general_limit = 30
      AND daily_lesson_limit = 10
      AND daily_general_limit = 100
      AND daily_user_token_limit = 250000
      AND daily_global_request_limit = 10000
      AND daily_global_token_limit = 20000000
      AND max_concurrent_per_user = 3
      AND lease_ttl_seconds = 30
  ),
  'FIX-P1-29: tutor_quota_config id=1 seeded with expected defaults'
);

SELECT pg_temp.assert_w3b3(
  NOT has_table_privilege('anon', 'bilimyol_private.tutor_quota_config', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'bilimyol_private.tutor_quota_config', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'bilimyol_private.tutor_quota_config', 'UPDATE')
    AND NOT has_table_privilege('anon', 'bilimyol_private.tutor_daily_limits', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'bilimyol_private.tutor_daily_limits', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'bilimyol_private.tutor_daily_limits', 'INSERT')
    AND NOT has_table_privilege('anon', 'bilimyol_private.tutor_global_daily_usage', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'bilimyol_private.tutor_global_daily_usage', 'SELECT')
    AND NOT has_table_privilege('anon', 'bilimyol_private.tutor_active_leases', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'bilimyol_private.tutor_active_leases', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'bilimyol_private.tutor_active_leases', 'DELETE'),
  'FIX-P1-29 security: bilimyol_private governance tables inaccessible to anon & authenticated'
);

SELECT pg_temp.assert_w3b3(
  NOT has_function_privilege('anon', 'public.consume_tutor_quota(uuid,boolean)', 'execute')
    AND NOT has_function_privilege('authenticated', 'public.consume_tutor_quota(uuid,boolean)', 'execute')
    AND has_function_privilege('service_role', 'public.consume_tutor_quota(uuid,boolean)', 'execute')
    AND NOT has_function_privilege('anon', 'public.consume_tutor_quota(uuid,boolean,text,text)', 'execute')
    AND NOT has_function_privilege('authenticated', 'public.consume_tutor_quota(uuid,boolean,text,text)', 'execute')
    AND has_function_privilege('service_role', 'public.consume_tutor_quota(uuid,boolean,text,text)', 'execute')
    AND NOT has_function_privilege('anon', 'public.release_tutor_quota_slot(uuid,text,integer,integer,integer)', 'execute')
    AND NOT has_function_privilege('authenticated', 'public.release_tutor_quota_slot(uuid,text,integer,integer,integer)', 'execute')
    AND has_function_privilege('service_role', 'public.release_tutor_quota_slot(uuid,text,integer,integer,integer)', 'execute')
    AND NOT has_function_privilege('anon', 'public.log_ai_tutor_event(text,uuid,text,text,text,text,text,boolean,integer,integer,text,integer)', 'execute')
    AND NOT has_function_privilege('authenticated', 'public.log_ai_tutor_event(text,uuid,text,text,text,text,text,boolean,integer,integer,text,integer)', 'execute')
    AND has_function_privilege('service_role', 'public.log_ai_tutor_event(text,uuid,text,text,text,text,text,boolean,integer,integer,text,integer)', 'execute')
    AND NOT has_function_privilege('anon', 'public.log_ai_tutor_event(text,uuid,text,text,text,text,text,boolean,integer,integer,text,integer,integer,integer,integer)', 'execute')
    AND NOT has_function_privilege('authenticated', 'public.log_ai_tutor_event(text,uuid,text,text,text,text,text,boolean,integer,integer,text,integer,integer,integer,integer)', 'execute')
    AND has_function_privilege('service_role', 'public.log_ai_tutor_event(text,uuid,text,text,text,text,text,boolean,integer,integer,text,integer,integer,integer,integer)', 'execute'),
  'FIX-P1-29 security: all quota & logging RPC overloads are service_role-only'
);

-- Runtime 42501 verification for authenticated and anon callers
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000009961', true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  BEGIN
    PERFORM public.consume_tutor_quota('00000000-0000-0000-0000-000000009961', false, 'askTutor', 'unauth-1');
    RAISE EXCEPTION 'ASSERT [W3-B3]: authenticated executed 4-arg consume_tutor_quota';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    PERFORM public.release_tutor_quota_slot('00000000-0000-0000-0000-000000009961', 'unauth-1', 10, 10, 20);
    RAISE EXCEPTION 'ASSERT [W3-B3]: authenticated executed release_tutor_quota_slot';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;
RESET ROLE;

SET LOCAL ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM public.consume_tutor_quota('00000000-0000-0000-0000-000000009961', false, 'askTutor', 'anon-1');
    RAISE EXCEPTION 'ASSERT [W3-B3]: anon executed 4-arg consume_tutor_quota';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;
RESET ROLE;

-- ============================================================================
-- 2. FIX-P2-14: Zero write/ALL RLS policies on public.ai_recommendations
-- ============================================================================
SELECT pg_temp.assert_w3b3(
  NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'ai_recommendations'
      AND cmd IN ('INSERT', 'UPDATE', 'DELETE', 'ALL')
  )
    AND NOT EXISTS (
      SELECT 1
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = 'ai_recommendations'
        AND policyname = 'User can CRUD own AI recommendations'
    )
    AND NOT has_table_privilege('anon', 'public.ai_recommendations', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.ai_recommendations', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.ai_recommendations', 'INSERT')
    AND NOT has_table_privilege('authenticated', 'public.ai_recommendations', 'UPDATE')
    AND NOT has_table_privilege('authenticated', 'public.ai_recommendations', 'DELETE'),
  'FIX-P2-14: public.ai_recommendations has 0 write/ALL RLS policies and remains revoked from client roles'
);

-- ============================================================================
-- 3. Backward-Compatible 2-arg consume_tutor_quota & 12-arg / 15-arg log RPCs
-- ============================================================================
SET LOCAL ROLE service_role;
DO $$
BEGIN
  FOR i IN 1..5 LOOP
    PERFORM pg_temp.assert_w3b3(
      public.consume_tutor_quota('00000000-0000-0000-0000-000000009961', true),
      'Compat: 2-arg consume_tutor_quota allows first 5 lesson requests'
    );
  END LOOP;
  PERFORM pg_temp.assert_w3b3(
    NOT public.consume_tutor_quota('00000000-0000-0000-0000-000000009961', true),
    'Compat: 2-arg consume_tutor_quota blocks 6th lesson request in same minute'
  );
  PERFORM pg_temp.assert_w3b3(
    public.consume_tutor_quota('00000000-0000-0000-0000-000000009961', false),
    'Compat: 2-arg consume_tutor_quota keeps general quota separate'
  );

  PERFORM public.log_ai_tutor_event(
    'req-w3b3-12arg', '00000000-0000-0000-0000-000000009961',
    'askTutor', 'course_eng_01', 'skill_eng_vocab',
    'gemini', 'gemini-3.6-flash', false, 200, 110, 'none', 1
  );
  PERFORM public.log_ai_tutor_event(
    'req-w3b3-15arg', '00000000-0000-0000-0000-000000009961',
    'askTutor', 'course_eng_01', 'skill_eng_vocab',
    'gemini', 'gemini-3.6-flash', false, 200, 150, 'none', 1,
    120, 80, 200
  );
END;
$$;
RESET ROLE;

SELECT pg_temp.assert_w3b3(
  EXISTS (
    SELECT 1 FROM bilimyol_private.ai_tutor_logs
    WHERE request_id = 'req-w3b3-12arg'
      AND prompt_tokens = 0 AND completion_tokens = 0 AND total_tokens = 0
  )
    AND EXISTS (
      SELECT 1 FROM bilimyol_private.ai_tutor_logs
      WHERE request_id = 'req-w3b3-15arg'
        AND prompt_tokens = 120 AND completion_tokens = 80 AND total_tokens = 200
    ),
  'FIX-P1-29: 12-arg & 15-arg log_ai_tutor_event both persist cleanly with token accounting'
);

-- ============================================================================
-- 4. Concurrency Limit (max 3), Release Slot + Token Recording & Lease Expiry
-- ============================================================================
SET LOCAL ROLE service_role;
DO $$
DECLARE
  v_res JSONB;
  v_rel JSONB;
  v_today DATE := (pg_catalog.clock_timestamp() AT TIME ZONE 'Asia/Tashkent')::date;
  v_daily_before INT;
BEGIN
  v_res := public.consume_tutor_quota('00000000-0000-0000-0000-000000009962', false, 'askTutor', 'req-b-1');
  PERFORM pg_temp.assert_w3b3((v_res->>'allowed')::BOOLEAN = true AND (v_res->>'active_concurrent')::INT = 1, 'Lease 1 acquired');

  v_res := public.consume_tutor_quota('00000000-0000-0000-0000-000000009962', false, 'askTutor', 'req-b-2');
  PERFORM pg_temp.assert_w3b3((v_res->>'allowed')::BOOLEAN = true AND (v_res->>'active_concurrent')::INT = 2, 'Lease 2 acquired');

  v_res := public.consume_tutor_quota('00000000-0000-0000-0000-000000009962', false, 'askTutor', 'req-b-3');
  PERFORM pg_temp.assert_w3b3((v_res->>'allowed')::BOOLEAN = true AND (v_res->>'active_concurrent')::INT = 3, 'Lease 3 acquired');

  SELECT general_requests INTO v_daily_before
  FROM bilimyol_private.tutor_daily_limits
  WHERE user_id = '00000000-0000-0000-0000-000000009962' AND usage_date = v_today;

  -- 4th concurrent call must be rejected without burning daily quota
  v_res := public.consume_tutor_quota('00000000-0000-0000-0000-000000009962', false, 'askTutor', 'req-b-4');
  PERFORM pg_temp.assert_w3b3(
    (v_res->>'allowed')::BOOLEAN = false
      AND v_res->>'reason' = 'concurrency_limit'
      AND (v_res->>'active_concurrent')::INT = 3
      AND (v_res->>'retry_after_seconds')::INT >= 1,
    'FIX-P1-29: 4th concurrent request blocked by concurrency_limit'
  );
  PERFORM pg_temp.assert_w3b3(
    (SELECT general_requests FROM bilimyol_private.tutor_daily_limits
     WHERE user_id = '00000000-0000-0000-0000-000000009962' AND usage_date = v_today) = v_daily_before,
    'FIX-P1-29: rejected concurrent request does not increment daily quota'
  );

  -- Release lease 1 + record token usage -> 4th request now succeeds
  v_rel := public.release_tutor_quota_slot('00000000-0000-0000-0000-000000009962', 'req-b-1', 120, 80, 200);
  PERFORM pg_temp.assert_w3b3(
    (v_rel->>'released')::BOOLEAN = true AND (v_rel->>'tokens_recorded')::INT = 200,
    'FIX-P1-29: release_tutor_quota_slot frees lease and records tokens'
  );

  v_res := public.consume_tutor_quota('00000000-0000-0000-0000-000000009962', false, 'askTutor', 'req-b-4');
  PERFORM pg_temp.assert_w3b3(
    (v_res->>'allowed')::BOOLEAN = true AND (v_res->>'active_concurrent')::INT = 3,
    'FIX-P1-29: 4th request succeeds after lease release'
  );
END;
$$;
RESET ROLE;

-- Simulate expired lease on req-b-2 -> auto-reclaimed on next consume_tutor_quota
UPDATE bilimyol_private.tutor_active_leases
SET expires_at = pg_catalog.clock_timestamp() - interval '5 seconds'
WHERE user_id = '00000000-0000-0000-0000-000000009962' AND request_id = 'req-b-2';

SET LOCAL ROLE service_role;
DO $$
DECLARE
  v_res JSONB;
BEGIN
  v_res := public.consume_tutor_quota('00000000-0000-0000-0000-000000009962', false, 'askTutor', 'req-b-5');
  PERFORM pg_temp.assert_w3b3(
    (v_res->>'allowed')::BOOLEAN = true AND (v_res->>'active_concurrent')::INT = 3,
    'FIX-P1-29: expired lease is automatically reclaimed'
  );
END;
$$;
RESET ROLE;

-- ============================================================================
-- 5. Daily User Request Exhaustion (10 Lesson, 100 General) & Cross-User Isolation
-- ============================================================================
DO $$
DECLARE
  v_res JSONB;
BEGIN
  EXECUTE 'SET LOCAL ROLE service_role';
  -- Exhaust 10 lessons for User C across 2 minute windows
  FOR i IN 1..5 LOOP
    v_res := public.consume_tutor_quota('00000000-0000-0000-0000-000000009963', true, 'generate_lesson', NULL);
    PERFORM pg_temp.assert_w3b3((v_res->>'allowed')::BOOLEAN = true, 'User C lesson burst 1 allowed');
  END LOOP;
  EXECUTE 'RESET ROLE';

  UPDATE bilimyol_private.tutor_rate_limits
  SET window_started_at = pg_catalog.clock_timestamp() - interval '2 minutes'
  WHERE user_id = '00000000-0000-0000-0000-000000009963' AND lesson = true;

  EXECUTE 'SET LOCAL ROLE service_role';
  FOR i IN 6..10 LOOP
    v_res := public.consume_tutor_quota('00000000-0000-0000-0000-000000009963', true, 'generate_lesson', NULL);
    PERFORM pg_temp.assert_w3b3((v_res->>'allowed')::BOOLEAN = true, 'User C lesson burst 2 allowed');
  END LOOP;
  EXECUTE 'RESET ROLE';

  UPDATE bilimyol_private.tutor_rate_limits
  SET window_started_at = pg_catalog.clock_timestamp() - interval '2 minutes'
  WHERE user_id = '00000000-0000-0000-0000-000000009963' AND lesson = true;

  EXECUTE 'SET LOCAL ROLE service_role';
  v_res := public.consume_tutor_quota('00000000-0000-0000-0000-000000009963', true, 'generate_lesson', NULL);
  PERFORM pg_temp.assert_w3b3(
    (v_res->>'allowed')::BOOLEAN = false
      AND v_res->>'reason' = 'daily_user_request_limit'
      AND (v_res->>'daily_remaining')::INT = 0
      AND (v_res->>'retry_after_seconds')::INT > 0
      AND NULLIF(v_res->>'reset_at', '') IS NOT NULL,
    'FIX-P1-29: 11th daily lesson request blocked by daily_user_request_limit even after minute reset'
  );

  -- Exhaust 100 general requests for User C across minute windows
  FOR batch IN 1..4 LOOP
    FOR i IN 1..25 LOOP
      v_res := public.consume_tutor_quota('00000000-0000-0000-0000-000000009963', false, 'askTutor', NULL);
      PERFORM pg_temp.assert_w3b3((v_res->>'allowed')::BOOLEAN = true, 'User C general request <= 100 allowed');
    END LOOP;
    EXECUTE 'RESET ROLE';
    UPDATE bilimyol_private.tutor_rate_limits
    SET window_started_at = pg_catalog.clock_timestamp() - interval '2 minutes'
    WHERE user_id = '00000000-0000-0000-0000-000000009963' AND lesson = false;
    EXECUTE 'SET LOCAL ROLE service_role';
  END LOOP;

  v_res := public.consume_tutor_quota('00000000-0000-0000-0000-000000009963', false, 'askTutor', NULL);
  PERFORM pg_temp.assert_w3b3(
    (v_res->>'allowed')::BOOLEAN = false
      AND v_res->>'reason' = 'daily_user_request_limit'
      AND (v_res->>'daily_remaining')::INT = 0,
    'FIX-P1-29: 101st daily general request blocked by daily_user_request_limit'
  );

  -- Cross-user isolation: User D is completely unaffected by User B concurrency or User C exhaustion
  v_res := public.consume_tutor_quota('00000000-0000-0000-0000-000000009964', true, 'generate_lesson', 'req-d-1');
  PERFORM pg_temp.assert_w3b3(
    (v_res->>'allowed')::BOOLEAN = true AND (v_res->>'daily_remaining')::INT = 9,
    'FIX-P1-29: cross-user isolation preserves User D lesson quota'
  );
  v_res := public.consume_tutor_quota('00000000-0000-0000-0000-000000009964', false, 'askTutor', 'req-d-2');
  PERFORM pg_temp.assert_w3b3(
    (v_res->>'allowed')::BOOLEAN = true AND (v_res->>'daily_remaining')::INT = 99,
    'FIX-P1-29: cross-user isolation preserves User D general quota'
  );
  EXECUTE 'RESET ROLE';
END;
$$;

-- ============================================================================
-- 6. Asia/Tashkent Day-Boundary Reset & Daily User Token Exhaustion
-- ============================================================================
INSERT INTO bilimyol_private.tutor_daily_limits (
  user_id, usage_date, lesson_requests, general_requests, total_tokens
) VALUES (
  '00000000-0000-0000-0000-000000009965',
  (pg_catalog.clock_timestamp() AT TIME ZONE 'Asia/Tashkent')::date - 1,
  10,
  100,
  250000
);

SET LOCAL ROLE service_role;
DO $$
DECLARE
  v_res JSONB;
  v_rel JSONB;
BEGIN
  -- Yesterday's exhausted row does NOT block today in Asia/Tashkent
  v_res := public.consume_tutor_quota('00000000-0000-0000-0000-000000009965', true, 'generate_lesson', 'req-e-today');
  PERFORM pg_temp.assert_w3b3(
    (v_res->>'allowed')::BOOLEAN = true
      AND (v_res->>'daily_remaining')::INT = 9
      AND (v_res->>'daily_token_remaining')::BIGINT = 250000,
    'FIX-P1-29: Asia/Tashkent day boundary resets daily user request and token limits'
  );

  -- Exhaust User D's 250,000 daily user token budget via release_tutor_quota_slot
  v_rel := public.release_tutor_quota_slot('00000000-0000-0000-0000-000000009964', 'req-d-1', 100000, 150000, 240000);
  PERFORM pg_temp.assert_w3b3(
    (v_rel->>'tokens_recorded')::INT = 250000,
    'FIX-P1-29: release_tutor_quota_slot records GREATEST(total, prompt+completion)'
  );

  v_res := public.consume_tutor_quota('00000000-0000-0000-0000-000000009964', false, 'askTutor', 'req-d-tok-blocked');
  PERFORM pg_temp.assert_w3b3(
    (v_res->>'allowed')::BOOLEAN = false
      AND v_res->>'reason' = 'daily_user_token_limit'
      AND (v_res->>'daily_token_remaining')::BIGINT = 0,
    'FIX-P1-29: daily_user_token_limit blocks further requests once 250,000 tokens used'
  );
END;
$$;
RESET ROLE;

-- ============================================================================
-- 7. Global Daily Request & Token Circuit Breaker Exhaustion
-- ============================================================================
UPDATE bilimyol_private.tutor_global_daily_usage
SET total_requests = 10000
WHERE usage_date = (pg_catalog.clock_timestamp() AT TIME ZONE 'Asia/Tashkent')::date;

SET LOCAL ROLE service_role;
DO $$
DECLARE
  v_res JSONB;
  v_today DATE := (pg_catalog.clock_timestamp() AT TIME ZONE 'Asia/Tashkent')::date;
  v_e_lessons_before INT;
BEGIN
  SELECT lesson_requests INTO v_e_lessons_before
  FROM bilimyol_private.tutor_daily_limits
  WHERE user_id = '00000000-0000-0000-0000-000000009965' AND usage_date = v_today;

  v_res := public.consume_tutor_quota('00000000-0000-0000-0000-000000009965', true, 'generate_lesson', 'req-e-global-req');
  PERFORM pg_temp.assert_w3b3(
    (v_res->>'allowed')::BOOLEAN = false
      AND v_res->>'reason' = 'global_daily_budget_exceeded'
      AND (v_res->>'global_daily_remaining')::INT = 0,
    'FIX-P1-29: global daily request circuit breaker blocks requests at 10,000'
  );
  PERFORM pg_temp.assert_w3b3(
    (SELECT lesson_requests FROM bilimyol_private.tutor_daily_limits
     WHERE user_id = '00000000-0000-0000-0000-000000009965' AND usage_date = v_today) = v_e_lessons_before,
    'FIX-P1-29: global circuit breaker denial does not increment user daily counter'
  );
END;
$$;
RESET ROLE;

UPDATE bilimyol_private.tutor_global_daily_usage
SET total_requests = 1,
    total_tokens = 20000000
WHERE usage_date = (pg_catalog.clock_timestamp() AT TIME ZONE 'Asia/Tashkent')::date;

SET LOCAL ROLE service_role;
DO $$
DECLARE
  v_res JSONB;
BEGIN
  v_res := public.consume_tutor_quota('00000000-0000-0000-0000-000000009965', true, 'generate_lesson', 'req-e-global-tok');
  PERFORM pg_temp.assert_w3b3(
    (v_res->>'allowed')::BOOLEAN = false
      AND v_res->>'reason' = 'global_daily_budget_exceeded',
    'FIX-P1-29: global daily token circuit breaker blocks requests at 20,000,000 tokens'
  );
END;
$$;
RESET ROLE;

ROLLBACK;
