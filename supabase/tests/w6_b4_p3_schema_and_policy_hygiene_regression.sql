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

SELECT pg_temp.assert_w6_b4(
  (
    SELECT steps::text NOT LIKE '%skill_math_algebra%'
      AND reinforcement_exercise->>'id' = 'q_live_math_expressions_intro_practice'
      AND reinforcement_exercise->>'skillId' = 'skill_math_expressions'
    FROM public.lessons
    WHERE id = 'lesson_math_expressions_intro'
  )
  AND NOT EXISTS (
    SELECT 1
    FROM public.questions
    WHERE course_id = 'course_math_01'
      AND (
        pg_catalog.starts_with(id, 'q_pilot_lesson_math_expressions_intro_')
        OR id = 'q_live_math_expressions_intro_practice'
      )
      AND skill_id <> 'skill_math_expressions'
  ),
  'FIX-P3-03: lesson_math_expressions_intro steps/reinforcement JSONB and any matching public.questions rows map to skill_math_expressions'
);

SELECT pg_temp.assert_w6_b4(
  NOT EXISTS (
    SELECT 1
    FROM public.answer_attempts
    WHERE course_id = 'course_math_01'
      AND skill_id = 'skill_math_algebra'
      AND (
        lesson_id IN ('lesson_math_expressions_intro', 'reinf_node_math_expressions')
        OR pg_catalog.starts_with(question_id, 'q_pilot_lesson_math_expressions_intro_')
        OR question_id = 'q_live_math_expressions_intro_practice'
      )
  )
  AND NOT EXISTS (
    SELECT 1
    FROM public.reinforcement_attempts
    WHERE course_id = 'course_math_01'
      AND skill_id = 'skill_math_algebra'
      AND (
        reinforcement_node_id IN ('reinf_node_math_expressions', 'node_math_expressions')
        OR pg_catalog.strpos(reinforcement_node_id, 'lesson_math_expressions_intro') > 0
      )
  ),
  'FIX-P3-03: zero lesson_math_expressions_intro or reinf_node_math_expressions attempts remain stranded under skill_math_algebra'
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

SELECT pg_temp.assert_w6_b4(
  (
    SELECT array_agg(cmd ORDER BY cmd)
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'learner_profiles'
      AND roles = ARRAY['authenticated']::name[]
  ) = ARRAY['INSERT', 'SELECT', 'UPDATE']::text[]
  AND (
    SELECT array_agg(cmd ORDER BY cmd)
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'user_preferences'
      AND roles = ARRAY['authenticated']::name[]
  ) = ARRAY['SELECT']::text[],
  'FIX-P3-07: learner_profiles (SELECT/INSERT/UPDATE) and user_preferences (SELECT) policies match active authenticated grants with no FOR ALL or DELETE policy'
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
  v_uid_edge UUID := '00000000-0000-0000-0000-00000000b641';
  v_uid_upper UUID := '00000000-0000-0000-0000-00000000b642';
  v_uid_quote UUID := '00000000-0000-0000-0000-00000000b643';
  v_uid_userinfo UUID := '00000000-0000-0000-0000-00000000b644';
  v_uid_long_avatar UUID := '00000000-0000-0000-0000-00000000b645';
  v_uid_valid UUID := '00000000-0000-0000-0000-00000000b646';
  v_first TEXT;
  v_last TEXT;
  v_display TEXT;
  v_email TEXT;
  v_role TEXT;
  v_avatar TEXT;
  v_course TEXT;
  v_streak INT;
  v_last_date DATE;
  v_pref_exists BOOLEAN;
BEGIN
  INSERT INTO auth.users (id, email, raw_user_meta_data)
  VALUES
    (
      v_uid_edge,
      '  w6b4-backfill@example.invalid  ',
      jsonb_build_object(
        'first_name', '  ' || repeat('F', 180) || '  ',
        'last_name', '  ' || repeat('L', 180) || '  ',
        'avatar_url', 'javascript:alert(1)'
      )
    ),
    (
      v_uid_upper,
      'w6b4-upper@example.invalid',
      '{"first_name":"Upper","avatar_url":"HTTPS://UPPER.example.test/a.png"}'::jsonb
    ),
    (
      v_uid_quote,
      'w6b4-quote@example.invalid',
      '{"first_name":"Quote","avatar_url":"https://evil.example.test/a\"b.png"}'::jsonb
    ),
    (
      v_uid_userinfo,
      'w6b4-userinfo@example.invalid',
      '{"first_name":"Info","avatar_url":"https://user:pass@evil.example.test/a.png"}'::jsonb
    ),
    (
      v_uid_long_avatar,
      'w6b4-long@example.invalid',
      jsonb_build_object(
        'first_name', 'Long',
        'avatar_url', 'https://cdn.example.test/' || repeat('x', 2040)
      )
    ),
    (
      v_uid_valid,
      'w6b4-valid@example.invalid',
      '{"first_name":"Valid","last_name":"User","avatar_url":"https://cdn.example.test/avatar.png?v=1"}'::jsonb
    )
  ON CONFLICT (id) DO NOTHING;

  -- Remove all four trigger-created rows to exercise the full provision_missing_profiles() INSERT path.
  DELETE FROM public.user_preferences
  WHERE user_id IN (v_uid_edge, v_uid_upper, v_uid_quote, v_uid_userinfo, v_uid_long_avatar, v_uid_valid);
  DELETE FROM public.gamification_profiles
  WHERE user_id IN (v_uid_edge, v_uid_upper, v_uid_quote, v_uid_userinfo, v_uid_long_avatar, v_uid_valid);
  DELETE FROM public.learner_profiles
  WHERE user_id IN (v_uid_edge, v_uid_upper, v_uid_quote, v_uid_userinfo, v_uid_long_avatar, v_uid_valid);
  DELETE FROM public.profiles
  WHERE id IN (v_uid_edge, v_uid_upper, v_uid_quote, v_uid_userinfo, v_uid_long_avatar, v_uid_valid);

  PERFORM public.provision_missing_profiles();

  SELECT first_name, last_name, display_name, email, role, avatar_url
  INTO v_first, v_last, v_display, v_email, v_role, v_avatar
  FROM public.profiles
  WHERE id = v_uid_edge;

  SELECT selected_course_id INTO v_course FROM public.learner_profiles WHERE user_id = v_uid_edge;
  SELECT streak_days, last_activity_date INTO v_streak, v_last_date FROM public.gamification_profiles WHERE user_id = v_uid_edge;
  SELECT EXISTS (SELECT 1 FROM public.user_preferences WHERE user_id = v_uid_edge) INTO v_pref_exists;

  PERFORM pg_temp.assert_w6_b4(
    char_length(v_first) = 120
    AND char_length(v_last) = 120
    AND char_length(v_display) <= 250
    AND v_email = 'w6b4-backfill@example.invalid'
    AND v_role = 'student'
    AND v_avatar IS NULL
    AND v_course IS NULL
    AND v_streak = 0
    AND v_last_date IS NULL
    AND v_pref_exists,
    'FIX-P3-07: provision_missing_profiles() clamps 120/120/250 text bounds, trims email, sets role=student, selected_course_id=NULL, streak_days=0, last_activity_date=NULL, and drops invalid avatar_url'
  );

  PERFORM pg_temp.assert_w6_b4(
    NOT EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE id IN (v_uid_upper, v_uid_quote, v_uid_userinfo, v_uid_long_avatar)
        AND avatar_url IS NOT NULL
    )
    AND (SELECT avatar_url FROM public.profiles WHERE id = v_uid_valid) = 'https://cdn.example.test/avatar.png?v=1',
    'FIX-P3-07: provision_missing_profiles() rejects uppercase HTTPS, quotes, userinfo, and >2048-char avatar URLs while preserving valid HTTPS avatar URLs'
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
