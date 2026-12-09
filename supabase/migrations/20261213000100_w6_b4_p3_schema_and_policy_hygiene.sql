-- =============================================================================
-- Migration #46 (W6-B4): P3 Schema, Skill-ID Split, Index & RLS Policy Hygiene
--
-- Remediates:
--   1. FIX-P3-03 (ROAD-10): Split `skill_math_expressions` from
--      `skill_math_algebra` so all 7 Math Mastery Pilot roadmap nodes map to
--      distinct `skill_id` values (`node_math_expressions` and
--      `lesson_math_expressions_intro` -> `skill_math_expressions`;
--      `node_math_alg` remains `skill_math_algebra`). Historical attempts keep
--      their original recorded context.
--   2. FIX-P3-05 (ENG-16): Drop unreferenced legacy tables
--      `public.lesson_attempts` and `public.daily_activity` (0 FKs, 0 views,
--      0 SQL callers, 0 client callers). Dropping `public.lesson_attempts` also
--      removes its superseded `FOR ALL` `TO public` RLS policy.
--   3. FIX-P3-07 (SEC9-15):
--      - Drop redundant B-tree indexes `public.idx_daily_stats_user_date`
--        (already dropped in W5-B4 FIX-P2-30; guarded with IF EXISTS),
--        `public.idx_sessions_user` (superseded by
--        `public.idx_sessions_user_heartbeat`), and `public.idx_profiles_role`.
--      - Drop dead `FOR ALL` RLS policies on grant-revoked tables
--        `public.generated_lessons` and `public.learning_sessions`, and narrow
--        `public.roadmap_nodes` admin policy from dead `FOR ALL` (authenticated
--        holds SELECT only) to explicit `FOR SELECT TO authenticated`.
--        (`public.ai_recommendations` dead `FOR ALL` was already removed in
--        W3-B3 FIX-P2-14; `public.lesson_attempts` is dropped above.)
--      - Scope remaining `{public}` RLS policies (`public.learner_profiles` and
--        `public.user_preferences`) strictly to `TO authenticated` while
--        preserving initPlan `(SELECT auth.uid())` wrappers.
--      - Align `public.provision_missing_profiles()` (`SECURITY DEFINER`,
--        `search_path = ''`, restricted to `service_role`) to backfill
--        `gamification_profiles` with `streak_days = 0, last_activity_date = NULL`
--        and HTTPS-validated `avatar_url` matching `public.handle_new_user()`.
--   4. Schema Contract Parity (FIX-P1-13): Bump `schema_version` in
--      `public.get_schema_contract_status()` to `'20261213000100'`.
--
-- Forward-only, transactional (`BEGIN; ... COMMIT;`), and 2x-idempotent across
-- both `cloud_default` and `legacy_grants` postures.
-- =============================================================================
BEGIN;

-- ---------------------------------------------------------------------------
-- 1. FIX-P3-03 (ROAD-10): Split `skill_math_expressions` from `skill_math_algebra`
-- ---------------------------------------------------------------------------
INSERT INTO public.skills (
  id,
  course_id,
  name,
  name_ru,
  code,
  description,
  description_ru,
  order_index,
  icon_name
)
VALUES (
  'skill_math_expressions',
  'course_math_01',
  'Harfli ifodalar',
  'Алгебраические выражения',
  'MATH_EXPR',
  'Harf o‘rniga son qo‘yish, harfli ifodalarni tuzish va qavslarni taqsimot qonuni bilan ochish.',
  'Подстановка чисел вместо букв, составление буквенных выражений и раскрытие скобок по распределительному закону.',
  0,
  'calculator'
)
ON CONFLICT (id) DO UPDATE
SET
  course_id = EXCLUDED.course_id,
  name = EXCLUDED.name,
  name_ru = EXCLUDED.name_ru,
  code = EXCLUDED.code,
  description = EXCLUDED.description,
  description_ru = EXCLUDED.description_ru,
  order_index = EXCLUDED.order_index,
  icon_name = EXCLUDED.icon_name;

UPDATE public.lessons
SET
  skill_id = 'skill_math_expressions',
  reinforcement_exercise = CASE
    WHEN reinforcement_exercise IS NOT NULL
      THEN pg_catalog.jsonb_set(
        reinforcement_exercise,
        '{skillId}',
        '"skill_math_expressions"'::pg_catalog.jsonb,
        true
      )
    ELSE NULL
  END
WHERE id = 'lesson_math_expressions_intro'
  AND course_id = 'course_math_01';

UPDATE public.roadmap_nodes
SET skill_id = 'skill_math_expressions'
WHERE id = 'node_math_expressions'
  AND course_id = 'course_math_01';

UPDATE public.questions
SET skill_id = 'skill_math_expressions'
WHERE course_id = 'course_math_01'
  AND (
    id LIKE 'q_pilot_lesson_math_expressions_intro_%'
    OR id = 'q_lesson_math_expressions_intro_practice'
  );

-- ---------------------------------------------------------------------------
-- 2. FIX-P3-05 (ENG-16): Drop unreferenced legacy tables (no CASCADE)
-- ---------------------------------------------------------------------------
DROP TABLE IF EXISTS public.lesson_attempts;
DROP TABLE IF EXISTS public.daily_activity;

-- ---------------------------------------------------------------------------
-- 3. FIX-P3-07 (SEC9-15): Redundant indexes, dead FOR ALL & {public} policies
-- ---------------------------------------------------------------------------
DROP INDEX IF EXISTS public.idx_daily_stats_user_date;
DROP INDEX IF EXISTS public.idx_sessions_user;
DROP INDEX IF EXISTS public.idx_profiles_role;

DROP POLICY IF EXISTS "Admins can manage generated lessons" ON public.generated_lessons;
DROP POLICY IF EXISTS "Sessions self management" ON public.learning_sessions;

DROP POLICY IF EXISTS "Admins can manage roadmap nodes" ON public.roadmap_nodes;
DROP POLICY IF EXISTS "Admins can read all roadmap nodes" ON public.roadmap_nodes;
CREATE POLICY "Admins can read all roadmap nodes"
  ON public.roadmap_nodes
  FOR SELECT
  TO authenticated
  USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "User can CRUD own learner profile" ON public.learner_profiles;
CREATE POLICY "User can CRUD own learner profile"
  ON public.learner_profiles
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "User can CRUD own preferences" ON public.user_preferences;
CREATE POLICY "User can CRUD own preferences"
  ON public.user_preferences
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.provision_missing_profiles()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET lock_timeout = '3s'
SET statement_timeout = '15s'
AS $$
BEGIN
  INSERT INTO public.profiles (
    id,
    first_name,
    last_name,
    email,
    avatar_url,
    display_name,
    created_at,
    updated_at
  )
  SELECT
    u.id,
    COALESCE(NULLIF(pg_catalog.btrim(u.raw_user_meta_data->>'first_name'), ''), 'Foydalanuvchi'),
    COALESCE(NULLIF(pg_catalog.btrim(u.raw_user_meta_data->>'last_name'), ''), ''),
    COALESCE(u.email, ''),
    CASE
      WHEN pg_catalog.btrim(COALESCE(u.raw_user_meta_data->>'avatar_url', '')) ~* '^https://[^[:space:]]+$'
        THEN pg_catalog.btrim(u.raw_user_meta_data->>'avatar_url')
      ELSE NULL
    END,
    COALESCE(
      NULLIF(pg_catalog.btrim(pg_catalog.concat(u.raw_user_meta_data->>'first_name', ' ', u.raw_user_meta_data->>'last_name')), ''),
      NULLIF(pg_catalog.btrim(u.raw_user_meta_data->>'first_name'), ''),
      'Foydalanuvchi'
    ),
    pg_catalog.now(),
    pg_catalog.now()
  FROM auth.users u
  LEFT JOIN public.profiles p ON u.id = p.id
  WHERE p.id IS NULL
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.learner_profiles (
    user_id,
    selected_course_id,
    goal,
    daily_minutes,
    initial_level,
    created_at,
    updated_at
  )
  SELECT u.id, 'course_math_01', 'mastery', 15, 'intermediate', pg_catalog.now(), pg_catalog.now()
  FROM auth.users u
  LEFT JOIN public.learner_profiles lp ON u.id = lp.user_id
  WHERE lp.user_id IS NULL
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.gamification_profiles (
    user_id,
    xp,
    streak_days,
    last_activity_date,
    updated_at
  )
  SELECT u.id, 0, 0, NULL, pg_catalog.now()
  FROM auth.users u
  LEFT JOIN public.gamification_profiles gp ON u.id = gp.user_id
  WHERE gp.user_id IS NULL
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_preferences (
    user_id,
    dark_mode,
    notifications_enabled,
    language,
    updated_at
  )
  SELECT u.id, false, true, 'uz', pg_catalog.now()
  FROM auth.users u
  LEFT JOIN public.user_preferences up ON u.id = up.user_id
  WHERE up.user_id IS NULL
  ON CONFLICT (user_id) DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION public.provision_missing_profiles() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.provision_missing_profiles() TO service_role;

-- ---------------------------------------------------------------------------
-- 4. Update public.get_schema_contract_status() schema_version -> 20261213000100
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_schema_contract_status()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
SET lock_timeout = '3s'
SET statement_timeout = '5s'
AS $$
DECLARE
  v_missing TEXT[] := ARRAY[]::TEXT[];
  v_rpcs_ok BOOLEAN := true;
  v_views_ok BOOLEAN := true;
  v_tables_ok BOOLEAN := true;
  v_sig TEXT;
  v_view TEXT;
  v_col TEXT;
  v_relkind "char";
  v_reloptions TEXT[];
  v_required_rpcs CONSTANT TEXT[] := ARRAY[
    'public.admin_archive_course(text,boolean)',
    'public.admin_archive_lesson(text,boolean)',
    'public.admin_archive_question(text,boolean)',
    'public.admin_archive_skill(text,boolean)',
    'public.admin_save_lesson(jsonb)',
    'public.admin_save_question(jsonb)',
    'public.admin_update_user_role(uuid,text)',
    'public.advance_placement(text,uuid,text,integer,boolean)',
    'public.can_open_math_lesson(text)',
    'public.complete_lesson(text,text)',
    'public.complete_reinforcement(text,text,text,text,integer)',
    'public.consume_tutor_quota(uuid,boolean,text,text)',
    'public.get_app_client_config(text)',
    'public.get_completed_roadmap_node_ids()',
    'public.get_math_progression()',
    'public.get_mistake_feedback(text,text,text)',
    'public.get_schema_contract_status()',
    'public.log_ai_tutor_event(text,uuid,text,text,text,text,text,boolean,integer,integer,text,integer,integer,integer,integer)',
    'public.recalculate_skill_scores(text)',
    'public.record_learning_activity(date)',
    'public.record_session_heartbeat(uuid,text,text,text)',
    'public.release_tutor_quota_slot(uuid,text,integer,integer,integer)',
    'public.save_course_learning_plan(text,text,integer,text)',
    'public.set_learning_reminders(boolean)',
    'public.submit_ai_practice_attempt(text,integer)',
    'public.submit_answer_attempt(uuid,text,text,text,text,integer,text,text)',
    'public.tutor_mistake_context(uuid,text,text,text,text)'
  ];
  v_required_views CONSTANT TEXT[] := ARRAY[
    'learner_lessons',
    'learner_questions',
    'learner_generated_lessons',
    'admin_lessons',
    'admin_questions'
  ];
  v_barrier_views CONSTANT TEXT[] := ARRAY[
    'learner_lessons',
    'learner_generated_lessons',
    'admin_lessons',
    'admin_questions'
  ];
  v_required_learner_cols CONSTANT TEXT[] := ARRAY[
    'course_levels',
    'course_learning_plans',
    'flashcard_srs_by_course',
    'placement_cefr_by_course',
    'placement_score_by_course'
  ];
BEGIN
  FOREACH v_sig IN ARRAY v_required_rpcs LOOP
    IF pg_catalog.to_regprocedure(v_sig) IS NULL THEN
      v_rpcs_ok := false;
      v_missing := pg_catalog.array_append(v_missing, 'rpc:' || v_sig);
    END IF;
  END LOOP;

  FOREACH v_view IN ARRAY v_required_views LOOP
    v_relkind := NULL;
    v_reloptions := NULL;
    SELECT c.relkind, c.reloptions
    INTO v_relkind, v_reloptions
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = v_view;

    IF NOT FOUND OR v_relkind IS DISTINCT FROM 'v' THEN
      v_views_ok := false;
      v_missing := pg_catalog.array_append(v_missing, 'view:public.' || v_view);
    ELSIF v_view = ANY (v_barrier_views)
      AND (v_reloptions IS NULL OR NOT ('security_barrier=true' = ANY (v_reloptions))) THEN
      v_views_ok := false;
      v_missing := pg_catalog.array_append(v_missing, 'view_security_barrier:public.' || v_view);
    END IF;
  END LOOP;

  IF pg_catalog.to_regclass('public.app_client_config') IS NULL THEN
    v_tables_ok := false;
    v_missing := pg_catalog.array_append(v_missing, 'table:public.app_client_config');
  END IF;
  IF pg_catalog.to_regclass('public.ai_practice_items') IS NULL THEN
    v_tables_ok := false;
    v_missing := pg_catalog.array_append(v_missing, 'table:public.ai_practice_items');
  END IF;
  IF pg_catalog.to_regclass('bilimyol_private.ai_tutor_logs') IS NULL THEN
    v_tables_ok := false;
    v_missing := pg_catalog.array_append(v_missing, 'table:bilimyol_private.ai_tutor_logs');
  END IF;

  FOREACH v_col IN ARRAY v_required_learner_cols LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_catalog.pg_attribute a
      JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = 'learner_profiles'
        AND a.attname = v_col
        AND a.attnum > 0
        AND NOT a.attisdropped
    ) THEN
      v_tables_ok := false;
      v_missing := pg_catalog.array_append(v_missing, 'column:public.learner_profiles.' || v_col);
    END IF;
  END LOOP;

  RETURN pg_catalog.jsonb_build_object(
    'schema_version', '20261213000100',
    'min_client_schema_version', '20261211000100',
    'required_rpcs_present', v_rpcs_ok,
    'required_views_present', v_views_ok,
    'required_tables_present', v_tables_ok,
    'missing_contracts', pg_catalog.to_jsonb(v_missing)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_schema_contract_status() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_schema_contract_status() TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
