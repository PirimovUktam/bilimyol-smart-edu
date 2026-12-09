-- Wave 6 · Batch W6-B3 (`FIX-P1-13` / `FIX-001` & `FIX-P2-24` / `SEC9-11`)
-- Forward-only, transactional, 2x-idempotent migration:
--   1. `FIX-P2-24`: Hardens `public.handle_new_user()` to provision all 4 mandatory
--      learner rows (`public.profiles`, `public.learner_profiles`,
--      `public.gamification_profiles`, `public.user_preferences`) atomically inside
--      the `auth.users` signup transaction — removing `EXCEPTION WHEN OTHERS`
--      error swallowing so fatal profile-write failures abort signup rather than
--      committing headless orphan `auth.users` rows. Pins `search_path = ''`,
--      `lock_timeout = '3s'`, and `statement_timeout = '8s'`.
--   2. `FIX-P1-13`: Adds zero-PII read-only capability & version introspection RPC
--      `public.get_schema_contract_status()` (`STABLE`, `SECURITY DEFINER`,
--      `search_path = ''`, `lock_timeout = '3s'`, `statement_timeout = '5s'`) so CI
--      and pre-cutover deployment gates can verify live RPC/view parity without
--      privileged credentials or data writes.

BEGIN;

-- ============================================================================
-- 1. Fail-fast atomic signup trigger (`public.handle_new_user()`)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET lock_timeout = '3s'
SET statement_timeout = '8s'
AS $$
DECLARE
  v_first_name TEXT;
  v_last_name TEXT;
  v_display_name TEXT;
  v_avatar_url TEXT;
  v_email TEXT;
BEGIN
  v_first_name := COALESCE(
    NULLIF(pg_catalog.left(pg_catalog.btrim(COALESCE(NEW.raw_user_meta_data->>'first_name', '')), 120), ''),
    'Foydalanuvchi'
  );
  v_last_name := pg_catalog.left(pg_catalog.btrim(COALESCE(NEW.raw_user_meta_data->>'last_name', '')), 120);
  v_display_name := pg_catalog.left(
    CASE
      WHEN v_last_name <> '' THEN v_first_name || ' ' || v_last_name
      ELSE v_first_name
    END,
    250
  );
  v_email := pg_catalog.left(pg_catalog.btrim(COALESCE(NEW.email, '')), 320);
  v_avatar_url := NULLIF(pg_catalog.btrim(COALESCE(NEW.raw_user_meta_data->>'avatar_url', '')), '');
  IF v_avatar_url IS NOT NULL AND (
    pg_catalog.char_length(v_avatar_url) > 2048
    OR v_avatar_url !~ '^https://[^\s<>"]+$'
  ) THEN
    v_avatar_url := NULL;
  END IF;

  INSERT INTO public.profiles (
    id, first_name, last_name, email, avatar_url, display_name, role, created_at, updated_at
  )
  VALUES (
    NEW.id,
    v_first_name,
    v_last_name,
    v_email,
    v_avatar_url,
    v_display_name,
    'student',
    pg_catalog.now(),
    pg_catalog.now()
  )
  ON CONFLICT (id) DO UPDATE SET
    first_name = CASE
      WHEN public.profiles.first_name = 'Foydalanuvchi'
        AND EXCLUDED.first_name <> 'Foydalanuvchi'
      THEN EXCLUDED.first_name
      ELSE public.profiles.first_name
    END,
    last_name = CASE
      WHEN public.profiles.last_name = '' AND EXCLUDED.last_name <> ''
      THEN EXCLUDED.last_name
      ELSE public.profiles.last_name
    END,
    display_name = CASE
      WHEN public.profiles.display_name = 'Foydalanuvchi'
        AND EXCLUDED.display_name <> 'Foydalanuvchi'
      THEN EXCLUDED.display_name
      ELSE public.profiles.display_name
    END,
    email = EXCLUDED.email,
    avatar_url = COALESCE(public.profiles.avatar_url, EXCLUDED.avatar_url),
    updated_at = pg_catalog.now();

  -- Provision learner_profiles with selected_course_id = NULL so brand-new
  -- signups still enter explicit subject Onboarding while eliminating missing-row races.
  INSERT INTO public.learner_profiles (
    user_id, selected_course_id, goal, daily_minutes, initial_level, created_at, updated_at
  )
  VALUES (
    NEW.id, NULL, 'mastery', 15, 'intermediate', pg_catalog.now(), pg_catalog.now()
  )
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.gamification_profiles (
    user_id, xp, streak_days, last_activity_date, updated_at
  )
  VALUES (
    NEW.id, 0, 0, NULL, pg_catalog.now()
  )
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_preferences (
    user_id, dark_mode, notifications_enabled, language, updated_at
  )
  VALUES (
    NEW.id, false, true, 'uz', pg_catalog.now()
  )
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 2. Read-only schema & RPC contract status (`public.get_schema_contract_status()`)
-- ============================================================================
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
    'schema_version', '20261212000100',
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
