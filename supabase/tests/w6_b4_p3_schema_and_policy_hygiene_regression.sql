-- =============================================================================
-- W6-B4 P3 Schema, Skill-ID Split, Index & RLS Policy Hygiene Regression Suite
-- Covers FIX-P3-03 (ROAD-10 skill_math_expressions split), FIX-P3-05 (dead
-- legacy daily_activity / lesson_attempts table drop), and FIX-P3-07 (SEC9-15
-- redundant indexes, dead FOR ALL policies, zero {public} RLS policies, and
-- provision_missing_profiles() streak_days = 0 / last_activity_date = NULL).
-- Runs inside a rolled-back transaction on a disposable local PostgreSQL DB.
-- =============================================================================
BEGIN;

CREATE OR REPLACE FUNCTION pg_temp.assert_w6_b4(p_ok BOOLEAN, p_msg TEXT)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT COALESCE(p_ok, false) THEN
    RAISE EXCEPTION 'W6-B4 ASSERTION FAILED: %', p_msg;
  END IF;
END;
$$;

-- 1. FIX-P3-03 (ROAD-10): skill_math_expressions exists (with bilingual labels) and
--    all 7 Math Mastery Pilot roadmap nodes have distinct skill_id values.
SELECT pg_temp.assert_w6_b4(
  EXISTS (
    SELECT 1
    FROM public.skills
    WHERE id = 'skill_math_expressions'
      AND course_id = 'course_math_01'
      AND NULLIF(btrim(COALESCE(name, '')), '') IS NOT NULL
      AND NULLIF(btrim(COALESCE(name_ru, '')), '') IS NOT NULL
      AND NOT is_archived
  ),
  'FIX-P3-03: public.skills defines active bilingual skill_math_expressions'
);

SELECT pg_temp.assert_w6_b4(
  (SELECT skill_id FROM public.lessons WHERE id = 'lesson_math_expressions_intro') = 'skill_math_expressions'
  AND (SELECT reinforcement_exercise->>'skillId' FROM public.lessons WHERE id = 'lesson_math_expressions_intro') = 'skill_math_expressions'
  AND (SELECT skill_id FROM public.roadmap_nodes WHERE id = 'node_math_expressions') = 'skill_math_expressions'
  AND (SELECT skill_id FROM public.roadmap_nodes WHERE id = 'node_math_alg') = 'skill_math_algebra',
  'FIX-P3-03: lesson_math_expressions_intro and node_math_expressions map to skill_math_expressions while node_math_alg remains skill_math_algebra'
);

SELECT pg_temp.assert_w6_b4(
  (
    SELECT count(*) = 7 AND count(DISTINCT skill_id) = 7
    FROM public.roadmap_nodes
    WHERE course_id = 'course_math_01'
      AND id IN (
        'node_math_addition',
        'node_math_multiplication',
        'node_math_expressions',
        'node_math_eq',
        'node_math_func',
        'node_math_graphs',
        'node_math_alg'
      )
  ),
  'FIX-P3-03: all 7 Math Mastery Pilot roadmap nodes have unique skill_id values'
);

-- 2. FIX-P3-05 (ENG-16): dead legacy tables daily_activity and lesson_attempts removed.
SELECT pg_temp.assert_w6_b4(
  to_regclass('public.daily_activity') IS NULL
  AND to_regclass('public.lesson_attempts') IS NULL,
  'FIX-P3-05: dead legacy tables public.daily_activity and public.lesson_attempts are dropped'
);

-- 3. FIX-P3-07 (SEC9-15): redundant B-tree indexes removed while covering/unique indexes remain.
SELECT pg_temp.assert_w6_b4(
  to_regclass('public.idx_daily_stats_user_date') IS NULL
  AND to_regclass('public.idx_sessions_user') IS NULL
  AND to_regclass('public.idx_profiles_role') IS NULL
  AND to_regclass('public.daily_learning_stats_user_id_activity_date_key') IS NOT NULL
  AND to_regclass('public.idx_sessions_user_heartbeat') IS NOT NULL
  AND to_regclass('public.profiles_pkey') IS NOT NULL,
  'FIX-P3-07: redundant indexes dropped while replacement unique/covering indexes remain'
);

-- 4. FIX-P3-07 (SEC9-15): dead FOR ALL policies dropped on generated_lessons, learning_sessions,
--    roadmap_nodes, lesson_attempts (table dropped), and ai_recommendations; admin SELECT on
--    roadmap_nodes preserved; zero public-role RLS policies remain in schema public.
SELECT pg_temp.assert_w6_b4(
  NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND cmd = 'ALL'
      AND tablename IN (
        'generated_lessons',
        'learning_sessions',
        'roadmap_nodes',
        'lesson_attempts',
        'ai_recommendations'
      )
  ),
  'FIX-P3-07: zero dead FOR ALL policies remain on generated_lessons, learning_sessions, roadmap_nodes, lesson_attempts, or ai_recommendations'
);

SELECT pg_temp.assert_w6_b4(
  EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'roadmap_nodes'
      AND cmd = 'SELECT'
      AND policyname = 'Admins can read all roadmap nodes'
      AND roles = ARRAY['authenticated']::name[]
  ),
  'FIX-P3-07: admin SELECT policy on public.roadmap_nodes is preserved for authenticated admins'
);

DO $$
DECLARE
  v_public_policies TEXT;
BEGIN
  SELECT COALESCE(string_agg(tablename || '.' || policyname, ', ' ORDER BY tablename, policyname), '')
  INTO v_public_policies
  FROM pg_policies
  WHERE schemaname = 'public'
    AND 'public' = ANY(roles);

  PERFORM pg_temp.assert_w6_b4(
    v_public_policies = '',
    'FIX-P3-07: zero {public} RLS policies remain in schema public (found: [' || v_public_policies || '])'
  );
END;
$$;

-- 5. FIX-P3-07 (SEC9-15): provision_missing_profiles() remains restricted to service_role and
--    seeds streak_days = 0, last_activity_date = NULL for backfilled auth.users rows.
SELECT pg_temp.assert_w6_b4(
  NOT has_function_privilege('public', 'public.provision_missing_profiles()', 'execute')
  AND NOT has_function_privilege('anon', 'public.provision_missing_profiles()', 'execute')
  AND NOT has_function_privilege('authenticated', 'public.provision_missing_profiles()', 'execute')
  AND has_function_privilege('service_role', 'public.provision_missing_profiles()', 'execute'),
  'FIX-P3-07: provision_missing_profiles() execute privilege restricted to service_role'
);

DO $$
DECLARE
  v_uid UUID := '00000000-0000-0000-0000-00000000b641';
  v_streak INT;
  v_last_date DATE;
BEGIN
  INSERT INTO auth.users (id, email, raw_user_meta_data)
  VALUES (v_uid, 'w6b4-backfill@example.invalid', '{"first_name":"Backfill","last_name":"User"}'::jsonb)
  ON CONFLICT (id) DO NOTHING;

  -- Remove trigger-created gamification row to simulate legacy unprovisioned user.
  DELETE FROM public.gamification_profiles WHERE user_id = v_uid;

  PERFORM public.provision_missing_profiles();

  SELECT streak_days, last_activity_date
  INTO v_streak, v_last_date
  FROM public.gamification_profiles
  WHERE user_id = v_uid;

  PERFORM pg_temp.assert_w6_b4(
    v_streak = 0 AND v_last_date IS NULL,
    'FIX-P3-07: provision_missing_profiles() seeds streak_days = 0 and last_activity_date = NULL (got streak=' || COALESCE(v_streak::text, 'NULL') || ', last_date=' || COALESCE(v_last_date::text, 'NULL') || ')'
  );
END;
$$;

-- 6. Schema contract version matches migration #46 (20261213000100) with zero drift.
SET LOCAL ROLE anon;
SELECT pg_temp.assert_w6_b4(
  (public.get_schema_contract_status()->>'schema_version') = '20261213000100'
  AND (public.get_schema_contract_status()->>'required_rpcs_present')::boolean = true
  AND (public.get_schema_contract_status()->>'required_views_present')::boolean = true
  AND (public.get_schema_contract_status()->>'required_tables_present')::boolean = true
  AND jsonb_array_length(public.get_schema_contract_status()->'missing_contracts') = 0,
  'get_schema_contract_status() reports healthy 20261213000100 contract with zero missing_contracts'
);
RESET ROLE;

ROLLBACK;
