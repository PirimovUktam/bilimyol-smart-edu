-- ============================================================================
-- BILIMYO'L SMART EDU - WAVE 3 · BATCH W3-B1
-- Migration #38: 20261205000100_w3_b1_yolchi_ai_reliability_and_boundary.sql
-- Scope:
--   * FIX-P0-16: Extend public.generated_lessons with provider, generation_mode,
--     cache_scope, expires_at, is_fallback + isolated indexes; harden
--     public.learner_generated_lessons against fallback cache poisoning.
--   * FIX-P0-18 & FIX-P1-45: Create public.ai_practice_items (service_role only)
--     and formative public.submit_ai_practice_attempt(TEXT, INTEGER); isolate
--     public.questions (is_curated) & remove generated_lessons from official
--     assessment RPCs (submit_answer_attempt, complete_lesson,
--     complete_reinforcement, resolve_reinforcement_target, is_choice_question,
--     resolve_mistake_context) and CMS/learner views.
--   * FIX-P1-25: Create bilimyol_private.ai_tutor_logs and service_role-only
--     public.log_ai_tutor_event(...) for non-PII AI observability.
-- Forward-only, 2x idempotent, safe on Cloud-Default and Legacy-Grant DBs.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. FIX-P0-16: Extend public.generated_lessons & harden learner_generated_lessons
-- ----------------------------------------------------------------------------
ALTER TABLE public.generated_lessons
  ADD COLUMN IF NOT EXISTS provider TEXT,
  ADD COLUMN IF NOT EXISTS generation_mode TEXT NOT NULL DEFAULT 'lesson',
  ADD COLUMN IF NOT EXISTS cache_scope TEXT,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS is_fallback BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_gen_lessons_isolated_cache_lookup
  ON public.generated_lessons (
    course_id, skill_id, topic, level, difficulty, generation_mode, provider, generation_model, created_by, expires_at DESC
  )
  WHERE is_fallback = false AND generation_model <> 'deterministic-fallback';

CREATE INDEX IF NOT EXISTS idx_gen_lessons_cache_scope
  ON public.generated_lessons (cache_scope, expires_at DESC)
  WHERE cache_scope IS NOT NULL AND is_fallback = false;

REVOKE ALL ON TABLE public.generated_lessons FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.generated_lessons TO service_role;

DROP VIEW IF EXISTS public.learner_generated_lessons;
CREATE VIEW public.learner_generated_lessons AS
SELECT
  gl.id,
  gl.course_id,
  gl.skill_id,
  gl.topic,
  gl.level,
  gl.difficulty,
  gl.title,
  gl.summary,
  gl.objective,
  gl.estimated_minutes,
  public.sanitize_learner_content(gl.steps) AS steps,
  public.sanitize_learner_content(gl.questions) AS questions,
  gl.generation_model,
  gl.created_at,
  gl.provider,
  gl.generation_mode,
  gl.is_fallback,
  gl.expires_at
FROM public.generated_lessons gl
WHERE gl.course_id <> 'course_math_01'
  AND gl.is_fallback = false
  AND gl.generation_model <> 'deterministic-fallback';

REVOKE ALL ON TABLE public.learner_generated_lessons FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.learner_generated_lessons TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. FIX-P0-18 & FIX-P1-45: Isolated formative public.ai_practice_items + RPC
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_practice_items (
  id TEXT PRIMARY KEY,
  lesson_id TEXT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  skill_id TEXT NOT NULL REFERENCES public.skills(id) ON DELETE CASCADE,
  item_mode TEXT NOT NULL CHECK (item_mode IN ('lesson', 'practice', 'reinforcement')),
  question_body JSONB NOT NULL,
  correct_index INTEGER NOT NULL CHECK (correct_index BETWEEN 0 AND 3),
  explanation TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_ai_practice_items_user_course
  ON public.ai_practice_items (user_id, course_id, created_at DESC);

ALTER TABLE public.ai_practice_items ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.ai_practice_items FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.ai_practice_items TO service_role;

CREATE OR REPLACE FUNCTION public.submit_ai_practice_attempt(
  p_item_id TEXT,
  p_selected_index INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, bilimyol_private
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_item RECORD;
  v_is_correct BOOLEAN := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501';
  END IF;

  IF NULLIF(pg_catalog.btrim(p_item_id), '') IS NULL
     OR p_selected_index IS NULL
     OR p_selected_index < 0
     OR p_selected_index > 3 THEN
    RAISE EXCEPTION 'Amaliy mashq javobi noto‘g‘ri.' USING ERRCODE = '22023';
  END IF;

  SELECT id, user_id, correct_index, explanation
  INTO v_item
  FROM public.ai_practice_items
  WHERE id = p_item_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Amaliy mashq savoli topilmadi.' USING ERRCODE = '22023';
  END IF;

  IF v_item.user_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Ushbu amaliy mashqqa ruxsat yo‘q.' USING ERRCODE = '42501';
  END IF;

  v_is_correct := (p_selected_index = v_item.correct_index);

  RETURN pg_catalog.jsonb_build_object(
    'item_id', v_item.id,
    'is_correct', v_is_correct,
    'formative_only', true,
    'official_xp_awarded', 0,
    'official_mastery_changed', false,
    'explanation', COALESCE(NULLIF(pg_catalog.btrim(v_item.explanation), ''), 'Amaliy mashq tekshirildi.')
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_ai_practice_attempt(TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_ai_practice_attempt(TEXT, INTEGER) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 3. FIX-P1-25: bilimyol_private.ai_tutor_logs & service_role log RPC
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bilimyol_private.ai_tutor_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id TEXT NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  course_id TEXT,
  skill_id TEXT,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  is_fallback BOOLEAN NOT NULL DEFAULT false,
  status_code INTEGER NOT NULL,
  latency_ms INTEGER NOT NULL CHECK (latency_ms >= 0),
  error_category TEXT,
  attempts INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX IF NOT EXISTS idx_ai_tutor_logs_created_at
  ON bilimyol_private.ai_tutor_logs (created_at DESC);

ALTER TABLE bilimyol_private.ai_tutor_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE bilimyol_private.ai_tutor_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE bilimyol_private.ai_tutor_logs TO service_role;

CREATE OR REPLACE FUNCTION public.log_ai_tutor_event(
  p_request_id TEXT,
  p_user_id UUID,
  p_action TEXT,
  p_course_id TEXT,
  p_skill_id TEXT,
  p_provider TEXT,
  p_model TEXT,
  p_is_fallback BOOLEAN,
  p_status_code INTEGER,
  p_latency_ms INTEGER,
  p_error_category TEXT,
  p_attempts INTEGER DEFAULT 1
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO bilimyol_private.ai_tutor_logs (
    request_id,
    user_id,
    action,
    course_id,
    skill_id,
    provider,
    model,
    is_fallback,
    status_code,
    latency_ms,
    error_category,
    attempts
  )
  VALUES (
    pg_catalog.left(COALESCE(NULLIF(pg_catalog.btrim(p_request_id), ''), 'unknown'), 128),
    p_user_id,
    pg_catalog.left(COALESCE(NULLIF(pg_catalog.btrim(p_action), ''), 'unknown'), 64),
    NULLIF(pg_catalog.left(COALESCE(pg_catalog.btrim(p_course_id), ''), 64), ''),
    NULLIF(pg_catalog.left(COALESCE(pg_catalog.btrim(p_skill_id), ''), 64), ''),
    pg_catalog.left(COALESCE(NULLIF(pg_catalog.btrim(p_provider), ''), 'none'), 64),
    pg_catalog.left(COALESCE(NULLIF(pg_catalog.btrim(p_model), ''), 'none'), 128),
    COALESCE(p_is_fallback, false),
    COALESCE(p_status_code, 500),
    GREATEST(0, COALESCE(p_latency_ms, 0)),
    NULLIF(pg_catalog.left(COALESCE(pg_catalog.btrim(p_error_category), ''), 64), ''),
    GREATEST(0, COALESCE(p_attempts, 1))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.log_ai_tutor_event(
  TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER, TEXT, INTEGER
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_ai_tutor_event(
  TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER, TEXT, INTEGER
) TO service_role;

-- ----------------------------------------------------------------------------
-- 4. FIX-P0-18: Curated-only isolation on public.questions & views
-- ----------------------------------------------------------------------------
ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS is_curated BOOLEAN NOT NULL DEFAULT true;

UPDATE public.questions
SET is_curated = false
WHERE id ~ '^(q_ai_|q_gen_|q_reinf_|q_fallback_|ai_q_)'
  AND is_curated = true;

DROP VIEW IF EXISTS public.learner_questions;
CREATE VIEW public.learner_questions
  WITH (security_invoker = true)
AS
SELECT
  id,
  course_id,
  skill_id,
  skill_domain,
  cefr_level,
  topic,
  question_type,
  text,
  text_ru,
  context_snippet,
  context_snippet_ru,
  options,
  options_ru,
  media,
  difficulty,
  formula_latex,
  audio_sim_text,
  audio_sim_speaker,
  is_placement,
  created_at
FROM public.questions
WHERE is_curated = true
  AND id !~ '^(q_ai_|q_gen_|q_reinf_|q_fallback_|ai_q_)';

DROP VIEW IF EXISTS public.admin_questions;
CREATE VIEW public.admin_questions AS
SELECT
  q.id,
  q.course_id,
  q.skill_id,
  q.skill_domain,
  q.cefr_level,
  q.topic,
  q.question_type,
  q.text,
  q.text_ru,
  q.context_snippet,
  q.context_snippet_ru,
  q.options,
  q.options_ru,
  q.media,
  q.correct_index,
  q.difficulty,
  q.explanation,
  q.explanation_ru,
  q.wrong_feedback,
  q.wrong_feedback_ru,
  q.mistake_feedback_by_option,
  q.formula_latex,
  q.audio_sim_text,
  q.audio_sim_speaker,
  q.is_placement,
  q.created_at
FROM public.questions q
WHERE public.is_admin()
  AND q.is_curated = true
  AND q.id !~ '^(q_ai_|q_gen_|q_reinf_|q_fallback_|ai_q_)';

REVOKE ALL ON TABLE public.questions FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id,
  course_id,
  skill_id,
  skill_domain,
  cefr_level,
  topic,
  question_type,
  text,
  text_ru,
  context_snippet,
  context_snippet_ru,
  options,
  options_ru,
  media,
  difficulty,
  formula_latex,
  audio_sim_text,
  audio_sim_speaker,
  is_placement,
  is_curated,
  created_at
) ON public.questions TO authenticated;
GRANT DELETE ON TABLE public.questions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.questions TO service_role;

REVOKE ALL ON TABLE public.learner_questions, public.admin_questions
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.learner_questions, public.admin_questions
  TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. FIX-P0-18: Remove generated_lessons & non-curated AI rows from official
--    assessment & reinforcement helpers while preserving W0/W1/W2 invariants.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION bilimyol_private.resolve_reinforcement_target(
  p_course_id TEXT,
  p_skill_id TEXT,
  p_reinf_id TEXT
)
RETURNS TABLE (
  canonical_reinf_id TEXT,
  target_lesson_id TEXT,
  required_score INT
)
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_rn RECORD;
  v_lesson RECORD;
  v_lesson_id TEXT;
BEGIN
  IF p_reinf_id IS NULL
     OR NULLIF(pg_catalog.btrim(p_reinf_id), '') IS NULL
     OR NOT pg_catalog.starts_with(p_reinf_id, 'reinf_') THEN
    RETURN;
  END IF;

  -- Priority 1: Active roadmap node matching reinf_<node_id> or explicit reinforcement node id
  SELECT rn.id, rn.skill_id, rn.is_reinforcement, rn.target_lesson_id, rn.required_score
  INTO v_rn
  FROM public.roadmap_nodes rn
  WHERE rn.course_id = p_course_id
    AND rn.is_active
    AND (
      p_reinf_id = 'reinf_' || rn.id
      OR (rn.is_reinforcement AND p_reinf_id = rn.id)
    )
  ORDER BY (rn.skill_id = p_skill_id) DESC, rn.order_index ASC, rn.id ASC
  LIMIT 1;

  IF FOUND THEN
    v_lesson_id := NULLIF(pg_catalog.btrim(v_rn.target_lesson_id), '');
    IF v_lesson_id IS NULL THEN
      SELECT l.id
      INTO v_lesson_id
      FROM public.lessons l
      WHERE l.course_id = p_course_id
        AND l.skill_id = v_rn.skill_id
        AND l.is_published
        AND NOT l.is_archived
      ORDER BY l.created_at ASC, l.id ASC
      LIMIT 1;
    END IF;

    IF v_lesson_id IS NOT NULL AND (
      v_rn.skill_id = p_skill_id
      OR EXISTS (
        SELECT 1
        FROM public.lessons l
        WHERE l.id = v_lesson_id
          AND l.course_id = p_course_id
          AND l.is_published
          AND NOT l.is_archived
          AND (
            l.skill_id = p_skill_id
            OR COALESCE(l.reinforcement_exercise->>'skillId', l.reinforcement_exercise->>'skill_id') = p_skill_id
            OR COALESCE(
              pg_catalog.to_jsonb(l)->'alternate_exercise'->>'skillId',
              pg_catalog.to_jsonb(l)->'alternate_exercise'->>'skill_id',
              pg_catalog.to_jsonb(l)->'alternateExercise'->>'skillId',
              pg_catalog.to_jsonb(l)->'alternateExercise'->>'skill_id'
            ) = p_skill_id
          )
      )
    ) THEN
      canonical_reinf_id := CASE
        WHEN v_rn.is_reinforcement THEN v_rn.id
        ELSE 'reinf_' || v_rn.id
      END;
      target_lesson_id := v_lesson_id;
      required_score := GREATEST(COALESCE(v_rn.required_score, 70), 70);
      RETURN NEXT;
    END IF;
    RETURN;
  END IF;

  -- Priority 2: Lesson-scoped fallback reinf_lesson_<lesson_id> (published curated lessons ONLY)
  IF pg_catalog.starts_with(p_reinf_id, 'reinf_lesson_') THEN
    v_lesson_id := pg_catalog.substr(p_reinf_id, 14);
    IF NULLIF(pg_catalog.btrim(v_lesson_id), '') IS NULL THEN
      RETURN;
    END IF;

    SELECT l.id, l.course_id, l.skill_id
    INTO v_lesson
    FROM public.lessons l
    WHERE l.id = v_lesson_id
      AND l.course_id = p_course_id
      AND l.is_published
      AND NOT l.is_archived
      AND (
        l.skill_id = p_skill_id
        OR COALESCE(l.reinforcement_exercise->>'skillId', l.reinforcement_exercise->>'skill_id') = p_skill_id
        OR COALESCE(
          pg_catalog.to_jsonb(l)->'alternate_exercise'->>'skillId',
          pg_catalog.to_jsonb(l)->'alternate_exercise'->>'skill_id',
          pg_catalog.to_jsonb(l)->'alternateExercise'->>'skillId',
          pg_catalog.to_jsonb(l)->'alternateExercise'->>'skill_id'
        ) = p_skill_id
      )
    LIMIT 1;

    IF FOUND THEN
      SELECT rn.id, rn.is_reinforcement, rn.required_score
      INTO v_rn
      FROM public.roadmap_nodes rn
      WHERE rn.course_id = p_course_id
        AND rn.target_lesson_id = v_lesson.id
        AND rn.is_active
      ORDER BY (rn.skill_id = p_skill_id) DESC, rn.order_index ASC, rn.id ASC
      LIMIT 1;

      canonical_reinf_id := CASE
        WHEN v_rn.id IS NOT NULL THEN
          CASE WHEN v_rn.is_reinforcement THEN v_rn.id ELSE 'reinf_' || v_rn.id END
        ELSE 'reinf_lesson_' || v_lesson.id
      END;
      target_lesson_id := v_lesson.id;
      required_score := GREATEST(COALESCE(v_rn.required_score, 70), 70);
      RETURN NEXT;
      RETURN;
    END IF;
  END IF;

  RETURN;
END;
$$;

REVOKE ALL ON FUNCTION bilimyol_private.resolve_reinforcement_target(TEXT, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION bilimyol_private.is_choice_question(
  p_course_id TEXT,
  p_question_id TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_qtype TEXT;
BEGIN
  SELECT COALESCE(NULLIF(q.question_type, ''), 'multiple_choice')
  INTO v_qtype
  FROM public.questions q
  WHERE q.id = p_question_id
    AND q.course_id = p_course_id
    AND q.is_curated = true
    AND q.id !~ '^(q_ai_|q_gen_|q_reinf_|q_fallback_|ai_q_)'
  LIMIT 1;

  IF v_qtype IS NULL THEN
    SELECT COALESCE(
      NULLIF(COALESCE(cand.elem->>'questionType', cand.elem->>'question_type', cand.elem->>'mode', ''), ''),
      'multiple_choice'
    )
    INTO v_qtype
    FROM public.lessons l
    CROSS JOIN LATERAL (
      SELECT COALESCE(step_elem->'interactiveQuestion', step_elem->'interactive_question') AS elem
      FROM pg_catalog.jsonb_array_elements(
        CASE WHEN pg_catalog.jsonb_typeof(l.steps) = 'array' THEN l.steps ELSE '[]'::pg_catalog.jsonb END
      ) AS step_elem
      UNION ALL
      SELECT l.reinforcement_exercise AS elem
      WHERE pg_catalog.jsonb_typeof(l.reinforcement_exercise) = 'object'
      UNION ALL
      SELECT l.alternate_exercise AS elem
      WHERE pg_catalog.jsonb_typeof(l.alternate_exercise) = 'object'
    ) cand
    WHERE l.course_id = p_course_id
      AND pg_catalog.jsonb_typeof(cand.elem) = 'object'
      AND cand.elem->>'id' = p_question_id
    LIMIT 1;
  END IF;

  RETURN COALESCE(v_qtype, 'multiple_choice') IN (
    'multiple_choice',
    'error_correction',
    'conversation_completion'
  );
END;
$$;

REVOKE ALL ON FUNCTION bilimyol_private.is_choice_question(TEXT, TEXT)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION bilimyol_private.resolve_mistake_context(
  p_user_id UUID,
  p_course_id TEXT,
  p_skill_id TEXT,
  p_question_id TEXT,
  p_expose_non_choice_answer BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_lang TEXT := 'uz';
  v_lesson_id TEXT;
  v_selected_index INT;
  v_selected_answer TEXT;
  v_q_body JSONB;
  v_q_type TEXT;
  v_question_text TEXT;
  v_selected_option TEXT;
  v_feedback_key TEXT;
  v_fb_entry JSONB;
  v_fb_text TEXT;
  v_correct_index INT;
  v_correct_option TEXT;
  v_explanation TEXT;
  v_parsed JSONB;
  v_wrong_count INT := 0;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT CASE
    WHEN EXISTS (
      SELECT 1 FROM public.user_preferences up
      WHERE up.user_id = p_user_id AND pg_catalog.lower(COALESCE(up.language, 'uz')) = 'ru'
    ) THEN 'ru'
    ELSE 'uz'
  END INTO v_lang;

  SELECT aa.lesson_id, aa.selected_index, aa.selected_answer
  INTO v_lesson_id, v_selected_index, v_selected_answer
  FROM public.answer_attempts aa
  WHERE aa.user_id = p_user_id
    AND aa.course_id = p_course_id
    AND aa.skill_id = p_skill_id
    AND aa.question_id = p_question_id
    AND NOT aa.is_correct
  ORDER BY aa.created_at DESC, aa.id DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT q_cand.body
  INTO v_q_body
  FROM (
    SELECT pg_catalog.to_jsonb(q) AS body
    FROM public.questions q
    WHERE q.id = p_question_id
      AND q.course_id = p_course_id
      AND q.skill_id = p_skill_id
      AND NOT q.is_placement
      AND q.is_curated = true
      AND q.id !~ '^(q_ai_|q_gen_|q_reinf_|q_fallback_|ai_q_)'
    UNION ALL
    SELECT items.item AS body
    FROM public.lessons l
    CROSS JOIN LATERAL (
      SELECT COALESCE(step->'interactiveQuestion', step->'interactive_question') AS item
      FROM pg_catalog.jsonb_array_elements(
        CASE WHEN pg_catalog.jsonb_typeof(l.steps) = 'array' THEN l.steps ELSE '[]'::pg_catalog.jsonb END
      ) AS step
      UNION ALL
      SELECT l.reinforcement_exercise AS item
      WHERE pg_catalog.jsonb_typeof(l.reinforcement_exercise) = 'object'
      UNION ALL
      SELECT l.alternate_exercise AS item
      WHERE pg_catalog.jsonb_typeof(l.alternate_exercise) = 'object'
    ) AS items
    WHERE (
        l.id = v_lesson_id
        OR (
          pg_catalog.starts_with(v_lesson_id, 'reinf_')
          AND l.id = (
            SELECT rt.target_lesson_id
            FROM bilimyol_private.resolve_reinforcement_target(p_course_id, p_skill_id, v_lesson_id) rt
            LIMIT 1
          )
        )
      )
      AND l.course_id = p_course_id
      AND (
        l.skill_id = p_skill_id
        OR COALESCE(items.item->>'skillId', items.item->>'skill_id') = p_skill_id
      )
      AND l.is_published
      AND NOT l.is_archived
      AND pg_catalog.jsonb_typeof(items.item) = 'object'
      AND items.item->>'id' = p_question_id
  ) q_cand
  LIMIT 1;

  IF v_q_body IS NULL THEN
    RETURN NULL;
  END IF;

  v_question_text := COALESCE(
    CASE
      WHEN v_lang = 'ru' THEN NULLIF(pg_catalog.btrim(COALESCE(v_q_body->>'textRu', v_q_body->>'text_ru', '')), '')
    END,
    v_q_body->>'text'
  );
  v_q_type := COALESCE(
    NULLIF(pg_catalog.btrim(COALESCE(v_q_body->>'questionType', v_q_body->>'question_type', v_q_body->>'mode', '')), ''),
    'multiple_choice'
  );

  IF v_q_type IN ('text_input', 'fill_blank') THEN
    v_selected_option := COALESCE(NULLIF(pg_catalog.btrim(COALESCE(v_selected_answer, '')), ''), '—');
    v_feedback_key := v_selected_option;
    v_correct_option := COALESCE(v_q_body->'acceptedAnswers'->>0, v_q_body->'accepted_answers'->>0);
  ELSIF v_q_type = 'sentence_order' THEN
    v_selected_option := COALESCE(NULLIF(pg_catalog.btrim(COALESCE(v_selected_answer, '')), ''), '—');
    IF pg_catalog.starts_with(v_selected_option, '[') THEN
      BEGIN
        v_parsed := v_selected_option::pg_catalog.jsonb;
        IF pg_catalog.jsonb_typeof(v_parsed) = 'array' THEN
          SELECT COALESCE(NULLIF(pg_catalog.string_agg(tok, ' ' ORDER BY ord), ''), '—')
          INTO v_selected_option
          FROM pg_catalog.jsonb_array_elements_text(v_parsed) WITH ORDINALITY AS t(tok, ord);
        END IF;
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
    END IF;
    v_feedback_key := v_selected_option;
    SELECT pg_catalog.string_agg(tok, ' ' ORDER BY ord)
    INTO v_correct_option
    FROM pg_catalog.jsonb_array_elements_text(
      COALESCE(v_q_body->'orderedTokens', v_q_body->'ordered_tokens', '[]'::pg_catalog.jsonb)
    ) WITH ORDINALITY AS t(tok, ord);
    v_correct_option := COALESCE(NULLIF(v_correct_option, ''), v_q_body->'acceptedAnswers'->>0, v_q_body->'accepted_answers'->>0);
  ELSIF v_q_type = 'word_match' THEN
    v_selected_option := COALESCE(NULLIF(pg_catalog.btrim(COALESCE(v_selected_answer, '')), ''), '—');
    IF pg_catalog.starts_with(v_selected_option, '{') THEN
      BEGIN
        v_parsed := v_selected_option::pg_catalog.jsonb;
        IF pg_catalog.jsonb_typeof(v_parsed) = 'object' THEN
          SELECT COALESCE(
            NULLIF(pg_catalog.string_agg(
              (mp.pair->>'left') || ' -> ' || COALESCE(
                CASE
                  WHEN v_lang = 'ru' THEN NULLIF(pg_catalog.btrim(COALESCE(matched.rmp->>'rightRu', matched.rmp->>'right_ru', '')), '')
                END,
                NULLIF(pg_catalog.btrim(COALESCE(matched.rmp->>'right', '')), ''),
                NULLIF(pg_catalog.btrim(COALESCE(v_parsed->>(mp.pair->>'id'), '')), ''),
                '—'
              ),
              ', ' ORDER BY mp.ord
            ), ''),
            v_selected_option
          )
          INTO v_selected_option
          FROM pg_catalog.jsonb_array_elements(
            COALESCE(v_q_body->'matchPairs', v_q_body->'match_pairs', '[]'::pg_catalog.jsonb)
          ) WITH ORDINALITY AS mp(pair, ord)
          LEFT JOIN LATERAL (
            SELECT elem AS rmp
            FROM pg_catalog.jsonb_array_elements(
              COALESCE(v_q_body->'matchPairs', v_q_body->'match_pairs', '[]'::pg_catalog.jsonb)
            ) AS elem
            WHERE pg_catalog.btrim(COALESCE(elem->>'right', '')) = pg_catalog.btrim(COALESCE(v_parsed->>(mp.pair->>'id'), ''))
            LIMIT 1
          ) AS matched ON true;
        END IF;
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
    END IF;
    v_feedback_key := v_selected_option;
    SELECT pg_catalog.string_agg(
      (pair->>'left') || ' -> ' || COALESCE(
        CASE WHEN v_lang = 'ru' THEN NULLIF(pg_catalog.btrim(COALESCE(pair->>'rightRu', pair->>'right_ru', '')), '') END,
        pair->>'right'
      ),
      ', ' ORDER BY ord
    )
    INTO v_correct_option
    FROM pg_catalog.jsonb_array_elements(
      COALESCE(v_q_body->'matchPairs', v_q_body->'match_pairs', '[]'::pg_catalog.jsonb)
    ) WITH ORDINALITY AS mp(pair, ord);
  ELSIF v_q_type IN ('speaking_prompt', 'writing_prompt') THEN
    v_selected_option := COALESCE(NULLIF(pg_catalog.btrim(COALESCE(v_selected_answer, '')), ''), '—');
    IF pg_catalog.starts_with(v_selected_option, '{') THEN
      BEGIN
        v_parsed := v_selected_option::pg_catalog.jsonb;
        IF pg_catalog.jsonb_typeof(v_parsed) = 'object' AND v_parsed ? 'response' THEN
          v_selected_option := COALESCE(NULLIF(pg_catalog.btrim(COALESCE(v_parsed->>'response', '')), ''), '—');
        END IF;
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
    END IF;
    v_feedback_key := v_selected_option;
    v_correct_option := COALESCE(v_q_body->>'sampleResponse', v_q_body->>'sample_response');
  ELSE
    v_feedback_key := v_q_body->'options'->>v_selected_index;
    v_selected_option := COALESCE(
      CASE
        WHEN v_lang = 'ru' THEN COALESCE(
          NULLIF(v_q_body->'optionsRu'->>v_selected_index, ''),
          NULLIF(v_q_body->'options_ru'->>v_selected_index, '')
        )
      END,
      v_feedback_key
    );
    v_correct_index := CASE
      WHEN COALESCE(v_q_body->>'correct_index', v_q_body->>'correctIndex') ~ '^[0-9]{1,3}$'
      THEN COALESCE(v_q_body->>'correct_index', v_q_body->>'correctIndex')::INT
    END;
    v_correct_option := CASE
      WHEN v_correct_index IS NOT NULL THEN COALESCE(
        CASE
          WHEN v_lang = 'ru' THEN COALESCE(
            NULLIF(v_q_body->'optionsRu'->>v_correct_index, ''),
            NULLIF(v_q_body->'options_ru'->>v_correct_index, '')
          )
        END,
        v_q_body->'options'->>v_correct_index
      )
    END;
  END IF;

  IF v_feedback_key IS NOT NULL THEN
    v_fb_entry := COALESCE(
      COALESCE(v_q_body->'mistakeFeedbackByOption', v_q_body->'mistake_feedback_by_option')->v_feedback_key,
      COALESCE(v_q_body->'mistakeFeedbackByOption', v_q_body->'mistake_feedback_by_option')->v_selected_option
    );
    IF pg_catalog.jsonb_typeof(v_fb_entry) = 'object' THEN
      v_fb_text := COALESCE(
        NULLIF(pg_catalog.btrim(COALESCE(v_fb_entry->>v_lang, '')), ''),
        NULLIF(pg_catalog.btrim(COALESCE(v_fb_entry->>'uz', '')), '')
      );
    ELSIF pg_catalog.jsonb_typeof(v_fb_entry) = 'string' THEN
      v_fb_text := NULLIF(pg_catalog.btrim(v_fb_entry #>> '{}'), '');
    END IF;
  END IF;

  v_explanation := COALESCE(
    v_fb_text,
    CASE
      WHEN v_lang = 'ru' THEN NULLIF(pg_catalog.btrim(COALESCE(v_q_body->>'wrongFeedbackRu', v_q_body->>'wrong_feedback_ru', '')), '')
    END,
    NULLIF(pg_catalog.btrim(COALESCE(v_q_body->>'wrongFeedback', v_q_body->>'wrong_feedback', '')), ''),
    CASE
      WHEN v_lang = 'ru' THEN NULLIF(pg_catalog.btrim(COALESCE(v_q_body->>'explanationRu', v_q_body->>'explanation_ru', '')), '')
    END,
    NULLIF(pg_catalog.btrim(COALESCE(v_q_body->>'explanation', '')), '')
  );

  IF v_question_text IS NULL
     OR v_selected_option IS NULL
     OR v_correct_option IS NULL
     OR v_selected_option = v_correct_option THEN
    RETURN NULL;
  END IF;

  IF p_course_id = 'course_math_01' AND EXISTS (
    SELECT 1 FROM bilimyol_private.math_pilot_items mpi
    WHERE mpi.lesson_id = v_lesson_id AND mpi.question_id = p_question_id
  ) THEN
    SELECT pg_catalog.count(*)::INT
    INTO v_wrong_count
    FROM public.answer_attempts aa
    WHERE aa.user_id = p_user_id
      AND aa.course_id = p_course_id
      AND aa.skill_id = p_skill_id
      AND aa.lesson_id = v_lesson_id
      AND aa.question_id = p_question_id
      AND aa.is_correct = false;

    IF v_wrong_count < 2 AND NOT EXISTS (
      SELECT 1 FROM bilimyol_private.math_progression(p_user_id) mp
      WHERE mp.target_lesson_id = v_lesson_id
        AND mp.mastery_state IN ('needs_review', 'mastered')
    ) THEN
      RETURN pg_catalog.jsonb_build_object(
        'questionText', v_question_text,
        'selectedOption', v_selected_option,
        'correctOption', NULL,
        'explanation', CASE
          WHEN v_lang = 'ru' THEN 'Изучите разобранный пример и попробуйте ещё раз.'
          ELSE 'Ishlangan misolni ko‘rib chiqing va qayta urinib ko‘ring.'
        END
      );
    END IF;
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'questionText', v_question_text,
    'selectedOption', v_selected_option,
    'correctOption', CASE
      WHEN p_expose_non_choice_answer
           OR v_q_type IN ('multiple_choice', 'error_correction', 'conversation_completion')
      THEN v_correct_option
      ELSE NULL
    END,
    'explanation', v_explanation
  );
END;
$$;

REVOKE ALL ON FUNCTION bilimyol_private.resolve_mistake_context(UUID, TEXT, TEXT, TEXT, BOOLEAN)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION bilimyol_private.submit_answer_attempt(
  p_user_id UUID,
  p_course_id TEXT,
  p_skill_id TEXT,
  p_lesson_id TEXT,
  p_question_id TEXT,
  p_selected_index INT,
  p_selected_text TEXT,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_uid UUID;
  v_lang TEXT := 'uz';
  v_existing_id UUID;
  v_existing_is_correct BOOLEAN;
  v_question_course TEXT;
  v_question_skill TEXT;
  v_q_body JSONB;
  v_explanation TEXT;
  v_fb_key TEXT;
  v_fb_entry JSONB;
  v_fb_text TEXT;
  v_is_correct BOOLEAN := false;
  v_recalc JSONB;
  v_unique_total INT := 0;
  v_unique_correct INT := 0;
  v_new_skill_score INT := 0;
  v_overall_score INT := 0;
  v_xp_delta INT := 0;
  v_pending_answer_xp INT := 0;
  v_total_xp INT := 0;
  v_award JSONB;
  v_eff_idempotency TEXT;
  v_clean_text TEXT;
  v_today DATE;
  v_daily_total INT := 0;
  v_daily_correct INT := 0;
  v_daily_accuracy INT := 0;
  v_reinf_target RECORD;
  v_wrong_count INT := 0;
  v_hide_mistake_spoiler BOOLEAN := false;
  v_q_row RECORD;
BEGIN
  v_caller_uid := auth.uid();
  IF v_caller_uid IS NULL THEN
    RAISE EXCEPTION 'Xavfsizlik qoidasi: javob topshirish uchun autentifikatsiya talab qilinadi.'
      USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS DISTINCT FROM v_caller_uid THEN
    RAISE EXCEPTION 'Xavfsizlik qoidasi: boshqa foydalanuvchi nomidan javob topshirish taqiqlanadi.'
      USING ERRCODE = '42501';
  END IF;

  SELECT CASE
    WHEN EXISTS (
      SELECT 1 FROM public.user_preferences up
      WHERE up.user_id = p_user_id AND pg_catalog.lower(COALESCE(up.language, 'uz')) = 'ru'
    ) THEN 'ru'
    ELSE 'uz'
  END INTO v_lang;

  v_today := (pg_catalog.now() AT TIME ZONE 'Asia/Tashkent')::date;
  IF NULLIF(pg_catalog.btrim(p_course_id), '') IS NULL
     OR NULLIF(pg_catalog.btrim(p_skill_id), '') IS NULL
     OR NULLIF(pg_catalog.btrim(p_lesson_id), '') IS NULL
     OR NULLIF(pg_catalog.btrim(p_question_id), '') IS NULL
     OR p_selected_index IS NULL
     OR p_selected_index < 0
     OR p_selected_index > 100 THEN
    RAISE EXCEPTION 'Javob konteksti yoki indeksi noto‘g‘ri.' USING ERRCODE = '22023';
  END IF;

  IF p_question_id ~ '^(q_ai_|q_gen_|q_reinf_|q_fallback_|ai_q_)' THEN
    RAISE EXCEPTION 'AI amaliy mashq savollari rasmiy reytingga kiritilmaydi.' USING ERRCODE = '22023';
  END IF;

  IF pg_catalog.char_length(p_course_id) > 64
     OR pg_catalog.char_length(p_skill_id) > 64
     OR pg_catalog.char_length(p_lesson_id) > 160
     OR pg_catalog.char_length(p_question_id) > 160 THEN
    RAISE EXCEPTION 'Javob identifikatorlari ruxsat etilgan hajmdan oshib ketdi.' USING ERRCODE = '23514';
  END IF;

  v_clean_text := COALESCE(p_selected_text, '');
  IF pg_catalog.char_length(v_clean_text) > 4000 THEN
    RAISE EXCEPTION 'Javob matni 4000 belgidan oshmasligi shart.' USING ERRCODE = '23514';
  END IF;

  IF p_idempotency_key IS NOT NULL THEN
    IF pg_catalog.btrim(p_idempotency_key) = '' THEN
      RAISE EXCEPTION 'Idempotency kaliti bo‘sh satr bo‘lishi mumkin emas.' USING ERRCODE = '22023';
    END IF;
    IF pg_catalog.char_length(p_idempotency_key) > 128 THEN
      RAISE EXCEPTION 'Idempotency kaliti uzunligi 128 belgidan oshmasligi shart.' USING ERRCODE = '23514';
    END IF;
    v_eff_idempotency := p_idempotency_key;
  ELSE
    v_eff_idempotency := NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.skills s
    WHERE s.id = p_skill_id AND s.course_id = p_course_id
  ) THEN
    RAISE EXCEPTION 'Ko‘nikma kurs bilan mos emas.' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('learning:' || p_user_id::TEXT, 0)
  );

  IF v_eff_idempotency IS NOT NULL THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(p_user_id::TEXT || ':' || v_eff_idempotency, 0)
    );

    SELECT aa.id, aa.is_correct
    INTO v_existing_id, v_existing_is_correct
    FROM public.answer_attempts aa
    WHERE aa.user_id = p_user_id AND aa.idempotency_key = v_eff_idempotency
    LIMIT 1;

    IF v_existing_id IS NOT NULL THEN
      IF EXISTS (
        SELECT 1 FROM public.answer_attempts aa
        WHERE aa.id = v_existing_id
          AND (
            aa.course_id IS DISTINCT FROM p_course_id
            OR aa.skill_id IS DISTINCT FROM p_skill_id
            OR aa.lesson_id IS DISTINCT FROM p_lesson_id
            OR aa.question_id IS DISTINCT FROM p_question_id
            OR aa.selected_index IS DISTINCT FROM p_selected_index
            OR aa.selected_answer IS DISTINCT FROM v_clean_text
          )
      ) THEN
        RAISE EXCEPTION 'Idempotency kaliti boshqa javob uchun ishlatilgan.' USING ERRCODE = '22023';
      END IF;

      SELECT COALESCE(lss.score, 50)
      INTO v_new_skill_score
      FROM public.learner_skill_scores lss
      WHERE lss.user_id = p_user_id AND lss.course_id = p_course_id AND lss.skill_id = p_skill_id;

      SELECT COALESCE(pg_catalog.round(pg_catalog.avg(lss.score))::INT, 50)
      INTO v_overall_score
      FROM public.learner_skill_scores lss
      WHERE lss.user_id = p_user_id AND lss.course_id = p_course_id;

      SELECT COALESCE(gp.xp, 0)
      INTO v_total_xp
      FROM public.gamification_profiles gp
      WHERE gp.user_id = p_user_id;

      IF v_existing_is_correct = true THEN
        SELECT exp_cand.explanation
        INTO v_explanation
        FROM (
          SELECT COALESCE(
            CASE WHEN v_lang = 'ru' THEN NULLIF(pg_catalog.btrim(COALESCE(q.explanation_ru, '')), '') END,
            q.explanation
          ) AS explanation
          FROM public.questions q
          WHERE q.id = p_question_id
            AND NOT q.is_placement
            AND q.is_curated = true
            AND q.id !~ '^(q_ai_|q_gen_|q_reinf_|q_fallback_|ai_q_)'
          UNION ALL
          SELECT COALESCE(
            CASE WHEN v_lang = 'ru' THEN NULLIF(pg_catalog.btrim(COALESCE(items.elem->>'explanationRu', items.elem->>'explanation_ru', '')), '') END,
            items.elem->>'explanation'
          ) AS explanation
          FROM public.lessons l
          CROSS JOIN LATERAL (
            SELECT COALESCE(step_elem->'interactiveQuestion', step_elem->'interactive_question') AS elem
            FROM pg_catalog.jsonb_array_elements(
              CASE WHEN pg_catalog.jsonb_typeof(l.steps) = 'array' THEN l.steps ELSE '[]'::pg_catalog.jsonb END
            ) AS step_elem
            UNION ALL
            SELECT l.reinforcement_exercise AS elem
            WHERE pg_catalog.jsonb_typeof(l.reinforcement_exercise) = 'object'
            UNION ALL
            SELECT l.alternate_exercise AS elem
            WHERE pg_catalog.jsonb_typeof(l.alternate_exercise) = 'object'
          ) items
          WHERE l.course_id = p_course_id
            AND l.is_published
            AND NOT l.is_archived
            AND pg_catalog.jsonb_typeof(items.elem) = 'object'
            AND items.elem->>'id' = p_question_id
        ) exp_cand
        WHERE NULLIF(pg_catalog.btrim(COALESCE(exp_cand.explanation, '')), '') IS NOT NULL
        LIMIT 1;
      ELSE
        v_explanation := CASE
          WHEN v_lang = 'ru' THEN 'Ответ уже был зафиксирован.'
          ELSE 'Javob avval qayd etilgan.'
        END;
      END IF;

      RETURN pg_catalog.jsonb_build_object(
        'is_correct', v_existing_is_correct,
        'explanation', COALESCE(
          v_explanation,
          CASE WHEN v_lang = 'ru' THEN 'Ответ уже был зафиксирован.' ELSE 'Javob avval qayd etilgan.' END
        ),
        'new_skill_score', COALESCE(v_new_skill_score, 50),
        'overall_score', COALESCE(v_overall_score, 50),
        'xp_awarded', 0,
        'total_xp', COALESCE(v_total_xp, 0),
        'already_processed', true
      );
    END IF;
  END IF;

  IF pg_catalog.starts_with(p_lesson_id, 'reinf_') THEN
    SELECT rt.canonical_reinf_id, rt.target_lesson_id, rt.required_score
    INTO v_reinf_target
    FROM bilimyol_private.resolve_reinforcement_target(p_course_id, p_skill_id, p_lesson_id) rt
    LIMIT 1;

    IF v_reinf_target.target_lesson_id IS NULL THEN
      RAISE EXCEPTION 'Mustahkamlash tuguni kurs va ko‘nikmaga mos emas.' USING ERRCODE = '22023';
    END IF;

    SELECT l.course_id,
           COALESCE(NULLIF(COALESCE(cand.elem->>'skillId', cand.elem->>'skill_id'), ''), l.skill_id) AS resolved_skill,
           cand.elem AS resolved_body,
           COALESCE(
             CASE WHEN v_lang = 'ru' THEN NULLIF(pg_catalog.btrim(COALESCE(cand.elem->>'explanationRu', cand.elem->>'explanation_ru', '')), '') END,
             cand.elem->>'explanation'
           ) AS resolved_exp
    INTO v_question_course, v_question_skill, v_q_body, v_explanation
    FROM public.lessons l
    CROSS JOIN LATERAL (
      SELECT l.reinforcement_exercise AS elem
      WHERE pg_catalog.jsonb_typeof(l.reinforcement_exercise) = 'object'
      UNION ALL
      SELECT l.alternate_exercise AS elem
      WHERE pg_catalog.jsonb_typeof(l.alternate_exercise) = 'object'
    ) cand
    WHERE l.id = v_reinf_target.target_lesson_id
      AND l.course_id = p_course_id
      AND l.is_published
      AND NOT l.is_archived
      AND cand.elem->>'id' = p_question_id
    LIMIT 1;

    IF v_question_course IS NULL THEN
      RAISE EXCEPTION 'Savol ushbu mustahkamlash mashqiga tegishli emas.' USING ERRCODE = '22023';
    END IF;
  ELSE
    SELECT l.course_id,
           COALESCE(NULLIF(COALESCE(cand.elem->>'skillId', cand.elem->>'skill_id'), ''), l.skill_id) AS resolved_skill,
           cand.elem AS resolved_body,
           COALESCE(
             CASE WHEN v_lang = 'ru' THEN NULLIF(pg_catalog.btrim(COALESCE(cand.elem->>'explanationRu', cand.elem->>'explanation_ru', '')), '') END,
             cand.elem->>'explanation'
           ) AS resolved_exp
    INTO v_question_course, v_question_skill, v_q_body, v_explanation
    FROM public.lessons l
    CROSS JOIN LATERAL (
      SELECT COALESCE(step_elem->'interactiveQuestion', step_elem->'interactive_question') AS elem
      FROM pg_catalog.jsonb_array_elements(
        CASE WHEN pg_catalog.jsonb_typeof(l.steps) = 'array' THEN l.steps ELSE '[]'::pg_catalog.jsonb END
      ) AS step_elem
      UNION ALL
      SELECT l.alternate_exercise AS elem
      WHERE pg_catalog.jsonb_typeof(l.alternate_exercise) = 'object'
      UNION ALL
      SELECT l.reinforcement_exercise AS elem
      WHERE pg_catalog.jsonb_typeof(l.reinforcement_exercise) = 'object'
        AND NOT EXISTS (
          SELECT 1
          FROM pg_catalog.jsonb_array_elements(
            CASE WHEN pg_catalog.jsonb_typeof(l.steps) = 'array' THEN l.steps ELSE '[]'::pg_catalog.jsonb END
          ) AS s_chk
          WHERE NULLIF(COALESCE(s_chk->'interactiveQuestion', s_chk->'interactive_question')->>'id', '') IS NOT NULL
        )
    ) cand
    WHERE l.id = p_lesson_id
      AND l.is_published
      AND NOT l.is_archived
      AND pg_catalog.jsonb_typeof(cand.elem) = 'object'
      AND cand.elem->>'id' = p_question_id
    LIMIT 1;
  END IF;

  IF v_question_course IS NULL THEN
    RAISE EXCEPTION 'Savol dars tarkibida yoki chop etilgan bazada topilmadi.' USING ERRCODE = '22023';
  END IF;
  IF v_question_course <> p_course_id OR v_question_skill <> p_skill_id THEN
    RAISE EXCEPTION 'Savol kurs yoki ko‘nikma kontekstiga mos emas.' USING ERRCODE = '22023';
  END IF;

  IF COALESCE(v_q_body->>'correct_index', v_q_body->>'correctIndex') IS NULL
     AND COALESCE(NULLIF(COALESCE(v_q_body->>'questionType', v_q_body->>'question_type', v_q_body->>'mode', ''), ''), 'multiple_choice')
         IN ('multiple_choice', 'error_correction', 'conversation_completion') THEN
    SELECT q.correct_index,
           COALESCE(
             CASE WHEN v_lang = 'ru' THEN NULLIF(pg_catalog.btrim(COALESCE(q.explanation_ru, '')), '') END,
             q.explanation
           ) AS explanation,
           q.options,
           q.options_ru,
           q.wrong_feedback,
           q.wrong_feedback_ru,
           q.mistake_feedback_by_option
    INTO v_q_row
    FROM public.questions q
    WHERE q.id = p_question_id
      AND NOT q.is_placement
      AND q.is_curated = true
      AND q.id !~ '^(q_ai_|q_gen_|q_reinf_|q_fallback_|ai_q_)'
      AND q.course_id = v_question_course
      AND q.skill_id = v_question_skill;

    IF FOUND THEN
      v_q_body := COALESCE(v_q_body, '{}'::pg_catalog.jsonb)
        || pg_catalog.jsonb_build_object(
             'correct_index', v_q_row.correct_index,
             'options', COALESCE(v_q_body->'options', v_q_row.options),
             'optionsRu', COALESCE(v_q_body->'optionsRu', v_q_row.options_ru),
             'wrongFeedback', COALESCE(v_q_body->>'wrongFeedback', v_q_row.wrong_feedback),
             'wrongFeedbackRu', COALESCE(v_q_body->>'wrongFeedbackRu', v_q_row.wrong_feedback_ru),
             'mistakeFeedbackByOption', COALESCE(v_q_body->'mistakeFeedbackByOption', v_q_row.mistake_feedback_by_option)
           );
      v_explanation := COALESCE(NULLIF(v_explanation, ''), v_q_row.explanation);
    END IF;
  END IF;

  v_is_correct := bilimyol_private.grade_question_attempt(v_q_body, p_selected_index, v_clean_text);
  IF NOT v_is_correct THEN
    v_fb_key := COALESCE(
      NULLIF(pg_catalog.btrim(COALESCE(v_q_body->'options'->>p_selected_index, '')), ''),
      NULLIF(pg_catalog.btrim(v_clean_text), '')
    );
    IF v_fb_key IS NOT NULL THEN
      v_fb_entry := COALESCE(
        COALESCE(v_q_body->'mistakeFeedbackByOption', v_q_body->'mistake_feedback_by_option')->v_fb_key,
        CASE
          WHEN NULLIF(pg_catalog.btrim(v_clean_text), '') IS NOT NULL
          THEN COALESCE(v_q_body->'mistakeFeedbackByOption', v_q_body->'mistake_feedback_by_option')->pg_catalog.btrim(v_clean_text)
        END
      );
      IF pg_catalog.jsonb_typeof(v_fb_entry) = 'object' THEN
        v_fb_text := COALESCE(
          NULLIF(pg_catalog.btrim(COALESCE(v_fb_entry->>v_lang, '')), ''),
          NULLIF(pg_catalog.btrim(COALESCE(v_fb_entry->>'uz', '')), '')
        );
      ELSIF pg_catalog.jsonb_typeof(v_fb_entry) = 'string' THEN
        v_fb_text := NULLIF(pg_catalog.btrim(v_fb_entry #>> '{}'), '');
      END IF;
    END IF;

    v_explanation := COALESCE(
      v_fb_text,
      CASE
        WHEN v_lang = 'ru' THEN NULLIF(pg_catalog.btrim(COALESCE(v_q_body->>'wrongFeedbackRu', v_q_body->>'wrong_feedback_ru', '')), '')
      END,
      NULLIF(pg_catalog.btrim(COALESCE(v_q_body->>'wrongFeedback', v_q_body->>'wrong_feedback', '')), ''),
      NULLIF(pg_catalog.btrim(COALESCE(v_explanation, '')), '')
    );
  END IF;

  INSERT INTO public.answer_attempts (
    user_id, course_id, skill_id, lesson_id, question_id,
    selected_index, selected_answer, is_correct, idempotency_key, created_at
  )
  VALUES (
    p_user_id, p_course_id, p_skill_id, p_lesson_id, p_question_id,
    p_selected_index, v_clean_text, v_is_correct, v_eff_idempotency,
    GREATEST(
      pg_catalog.clock_timestamp(),
      COALESCE(
        (SELECT pg_catalog.max(aa_prev.created_at) + interval '1 microsecond'
         FROM public.answer_attempts aa_prev
         WHERE aa_prev.user_id = p_user_id),
        pg_catalog.clock_timestamp()
      ),
      COALESCE(
        (SELECT pg_catalog.max(ra_prev.created_at) + interval '1 microsecond'
         FROM public.reinforcement_attempts ra_prev
         WHERE ra_prev.user_id = p_user_id),
        pg_catalog.clock_timestamp()
      ),
      COALESCE(
        (SELECT pg_catalog.max(pa_prev.completed_at) + interval '1 microsecond'
         FROM public.placement_attempts pa_prev
         WHERE pa_prev.user_id = p_user_id),
        pg_catalog.clock_timestamp()
      )
    )
  )
  ON CONFLICT (user_id, idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING;

  IF NOT FOUND AND v_eff_idempotency IS NOT NULL THEN
    RETURN bilimyol_private.submit_answer_attempt(
      p_user_id, p_course_id, p_skill_id, p_lesson_id, p_question_id,
      p_selected_index, p_selected_text, p_idempotency_key
    );
  END IF;

  v_recalc := bilimyol_private.recalculate_course_skill_scores_for_user(p_user_id, p_course_id);
  v_new_skill_score := COALESCE(
    (v_recalc->p_skill_id->>'score')::INT,
    CASE WHEN v_is_correct THEN 55 ELSE 0 END
  );
  v_unique_total := COALESCE((v_recalc->p_skill_id->>'unique_total')::INT, 1);
  v_unique_correct := COALESCE((v_recalc->p_skill_id->>'unique_correct')::INT, CASE WHEN v_is_correct THEN 1 ELSE 0 END);

  SELECT COALESCE(pg_catalog.round(pg_catalog.avg(lss.score))::INT, v_new_skill_score)
  INTO v_overall_score
  FROM public.learner_skill_scores lss
  WHERE lss.user_id = p_user_id AND lss.course_id = p_course_id;

  IF v_is_correct AND NOT EXISTS (
    SELECT 1 FROM public.gamification_events ge
    WHERE ge.user_id = p_user_id AND ge.action_key = 'answer_correct_' || p_question_id
  ) THEN
    v_pending_answer_xp := 2;
  END IF;

  INSERT INTO bilimyol_private.daily_question_outcomes (
    user_id, activity_date, question_id, is_correct, updated_at
  )
  VALUES (
    p_user_id, v_today, p_question_id, v_is_correct, pg_catalog.now()
  )
  ON CONFLICT (user_id, activity_date, question_id) DO UPDATE SET
    is_correct = EXCLUDED.is_correct,
    updated_at = EXCLUDED.updated_at;

  SELECT pg_catalog.count(*)::INT,
         pg_catalog.count(*) FILTER (WHERE dqo.is_correct)::INT
  INTO v_daily_total, v_daily_correct
  FROM bilimyol_private.daily_question_outcomes dqo
  WHERE dqo.user_id = p_user_id AND dqo.activity_date = v_today;

  v_daily_accuracy := CASE
    WHEN v_daily_total > 0
    THEN pg_catalog.round((v_daily_correct::NUMERIC * 100) / v_daily_total::NUMERIC)::INT
    ELSE 0
  END;

  INSERT INTO public.daily_learning_stats (
    user_id, activity_date, questions_answered, correct_answers,
    accuracy_percent, xp_earned, overall_score, updated_at
  )
  VALUES (
    p_user_id, v_today, v_daily_total, v_daily_correct,
    v_daily_accuracy, v_pending_answer_xp, v_overall_score, pg_catalog.now()
  )
  ON CONFLICT (user_id, activity_date) DO UPDATE SET
    questions_answered = EXCLUDED.questions_answered,
    correct_answers = EXCLUDED.correct_answers,
    accuracy_percent = EXCLUDED.accuracy_percent,
    xp_earned = public.daily_learning_stats.xp_earned + EXCLUDED.xp_earned,
    overall_score = v_overall_score,
    updated_at = pg_catalog.now();

  IF v_is_correct THEN
    v_award := bilimyol_private.award_xp(p_user_id, 2, 'answer_correct_' || p_question_id);
    v_xp_delta := CASE WHEN (v_award->>'awarded')::BOOLEAN THEN 2 ELSE 0 END;
  ELSE
    v_xp_delta := 0;
  END IF;

  PERFORM public.record_learning_activity(v_today);

  SELECT COALESCE(gp.xp, 0)
  INTO v_total_xp
  FROM public.gamification_profiles gp
  WHERE gp.user_id = p_user_id;

  IF NOT v_is_correct AND p_course_id = 'course_math_01' AND EXISTS (
    SELECT 1 FROM bilimyol_private.math_pilot_items mpi
    WHERE mpi.lesson_id = p_lesson_id AND mpi.question_id = p_question_id
  ) THEN
    SELECT pg_catalog.count(*)::INT
    INTO v_wrong_count
    FROM public.answer_attempts aa
    WHERE aa.user_id = p_user_id
      AND aa.course_id = p_course_id
      AND aa.skill_id = p_skill_id
      AND aa.lesson_id = p_lesson_id
      AND aa.question_id = p_question_id
      AND aa.is_correct = false;

    IF v_wrong_count < 2 AND NOT EXISTS (
      SELECT 1 FROM bilimyol_private.math_progression(p_user_id) mp
      WHERE mp.target_lesson_id = p_lesson_id
        AND mp.mastery_state IN ('needs_review', 'mastered')
    ) THEN
      v_hide_mistake_spoiler := true;
    END IF;
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'is_correct', v_is_correct,
    'explanation', CASE
      WHEN v_hide_mistake_spoiler THEN CASE
        WHEN v_lang = 'ru' THEN 'Изучите разобранный пример и попробуйте ещё раз.'
        ELSE 'Ishlangan misolni ko‘rib chiqing va qayta urinib ko‘ring.'
      END
      ELSE COALESCE(
        v_explanation,
        CASE WHEN v_lang = 'ru' THEN 'Верное решение.' ELSE 'To‘g‘ri yechim.' END
      )
    END,
    'new_skill_score', v_new_skill_score,
    'overall_score', v_overall_score,
    'xp_awarded', v_xp_delta,
    'total_xp', COALESCE(v_total_xp, 0),
    'total_attempts', v_unique_total,
    'correct_attempts', v_unique_correct,
    'already_processed', false
  );
END;
$$;

REVOKE ALL ON FUNCTION bilimyol_private.submit_answer_attempt(
  UUID, TEXT, TEXT, TEXT, TEXT, INT, TEXT, TEXT
) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.complete_lesson(p_lesson_id TEXT, p_course_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_course TEXT;
  v_required_items JSONB := '[]'::pg_catalog.jsonb;
  v_alt_qid TEXT;
  v_alt_skill TEXT;
  v_required_count INT := 0;
  v_passed_count INT := 0;
  v_alt_passed BOOLEAN := false;
  v_award JSONB;
  v_is_math_pilot_lesson BOOLEAN := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('learning:' || v_uid::TEXT, 0)
  );

  IF p_course_id = 'course_math_01' THEN
    v_is_math_pilot_lesson := EXISTS (
      SELECT 1
      FROM bilimyol_private.math_pilot_objectives o
      WHERE o.target_lesson_id = p_lesson_id
    ) OR EXISTS (
      SELECT 1
      FROM public.lessons l
      WHERE l.id = p_lesson_id
        AND l.course_id = 'course_math_01'
        AND l.requires_mastery
    );
  END IF;

  IF v_is_math_pilot_lesson THEN
    SELECT n.course_id
    INTO v_course
    FROM bilimyol_private.math_progression(v_uid) n
    WHERE n.target_lesson_id = p_lesson_id AND n.status = 'completed';

    IF v_course IS NULL THEN
      IF public.can_open_math_lesson(p_lesson_id) THEN
        RAISE EXCEPTION 'Darsni yakunlash uchun ikkala tekshiruvdagi mashqlarni bajaring va ishlangan misolni qayta ko‘ring.' USING ERRCODE = '42501';
      END IF;
      RAISE EXCEPTION 'Avval tayanch mavzularni o‘zlashtiring.' USING ERRCODE = '42501';
    END IF;
  ELSE
    SELECT l.course_id,
           COALESCE((
             SELECT pg_catalog.jsonb_agg(
               pg_catalog.jsonb_build_object(
                 'qid', COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id',
                 'skill_id', COALESCE(
                   NULLIF(COALESCE(
                     COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'skillId',
                     COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'skill_id'
                   ), ''),
                   l.skill_id
                 )
               )
               ORDER BY ord
             )
             FROM pg_catalog.jsonb_array_elements(
               CASE WHEN pg_catalog.jsonb_typeof(l.steps) = 'array' THEN l.steps ELSE '[]'::pg_catalog.jsonb END
             ) WITH ORDINALITY AS s(step, ord)
             WHERE NULLIF(COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id', '') IS NOT NULL
           ), '[]'::pg_catalog.jsonb),
           NULLIF(l.alternate_exercise->>'id', ''),
           COALESCE(NULLIF(COALESCE(l.alternate_exercise->>'skillId', l.alternate_exercise->>'skill_id'), ''), l.skill_id)
    INTO v_course, v_required_items, v_alt_qid, v_alt_skill
    FROM public.lessons l
    WHERE l.id = p_lesson_id AND l.is_published AND NOT l.is_archived;

    IF v_course IS NOT NULL AND pg_catalog.jsonb_array_length(v_required_items) = 0 THEN
      SELECT COALESCE(
        CASE
          WHEN NULLIF(l.reinforcement_exercise->>'id', '') IS NOT NULL THEN
            pg_catalog.jsonb_build_array(
              pg_catalog.jsonb_build_object(
                'qid', l.reinforcement_exercise->>'id',
                'skill_id', COALESCE(
                  NULLIF(COALESCE(l.reinforcement_exercise->>'skillId', l.reinforcement_exercise->>'skill_id'), ''),
                  l.skill_id
                )
              )
            )
        END,
        '[]'::pg_catalog.jsonb
      )
      INTO v_required_items
      FROM public.lessons l
      WHERE l.id = p_lesson_id;
    END IF;

    IF v_course IS NULL OR v_course IS DISTINCT FROM p_course_id THEN
      RAISE EXCEPTION 'Dars kursda topilmadi.' USING ERRCODE = '22023';
    END IF;

    v_required_count := pg_catalog.jsonb_array_length(v_required_items);
    IF v_required_count = 0 THEN
      RAISE EXCEPTION 'Darsning baholanadigan savollari topilmadi.' USING ERRCODE = '22023';
    END IF;

    SELECT pg_catalog.count(*)::INT
    INTO v_passed_count
    FROM pg_catalog.jsonb_array_elements(v_required_items) AS req
    WHERE COALESCE((
      SELECT aa.is_correct
      FROM public.answer_attempts aa
      WHERE aa.user_id = v_uid
        AND aa.course_id = v_course
        AND aa.skill_id = req->>'skill_id'
        AND aa.lesson_id = p_lesson_id
        AND aa.question_id = req->>'qid'
      ORDER BY aa.created_at DESC, aa.id DESC
      LIMIT 1
    ), false) = true;

    IF v_passed_count < v_required_count THEN
      IF v_passed_count = v_required_count - 1 AND v_alt_qid IS NOT NULL THEN
        SELECT COALESCE((
          SELECT aa.is_correct
          FROM public.answer_attempts aa
          WHERE aa.user_id = v_uid
            AND aa.course_id = v_course
            AND aa.skill_id = v_alt_skill
            AND aa.lesson_id = p_lesson_id
            AND aa.question_id = v_alt_qid
          ORDER BY aa.created_at DESC, aa.id DESC
          LIMIT 1
        ), false)
        INTO v_alt_passed;
      END IF;

      IF NOT v_alt_passed THEN
        RAISE EXCEPTION 'Dars javoblari serverda tasdiqlanmagan.' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  INSERT INTO public.lesson_progress (
    user_id, lesson_id, course_id, status, progress_percent, completed_at, updated_at
  )
  VALUES (v_uid, p_lesson_id, v_course, 'completed', 100, pg_catalog.now(), pg_catalog.now())
  ON CONFLICT (user_id, lesson_id) DO UPDATE SET
    status = 'completed',
    progress_percent = 100,
    completed_at = COALESCE(public.lesson_progress.completed_at, pg_catalog.now()),
    updated_at = pg_catalog.now();

  v_award := bilimyol_private.award_xp(v_uid, 20, 'lesson_completed_' || p_lesson_id);
  PERFORM public.record_learning_activity();

  RETURN pg_catalog.jsonb_build_object(
    'completed', true,
    'xp_awarded', CASE WHEN (v_award->>'awarded')::BOOLEAN THEN 20 ELSE 0 END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.complete_lesson(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_lesson(TEXT, TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.complete_reinforcement(
  p_reinforcement_node_id TEXT,
  p_course_id TEXT,
  p_skill_id TEXT,
  p_question_id TEXT,
  p_xp_awarded INT DEFAULT 30
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_target RECORD;
  v_existing RECORD;
  v_origin_alias TEXT;
  v_latest_plc_at TIMESTAMPTZ := NULL;
  v_plc_skill_score INT := NULL;
  v_parent_plc_score INT := NULL;
  v_unique_total INT := 0;
  v_unique_correct INT := 0;
  v_before INT := 0;
  v_parent_skill_id TEXT;
  v_parent_total INT := 0;
  v_parent_correct INT := 0;
  v_parent_lss_score INT;
  v_parent_before INT := 0;
  v_parent_needs_remediation BOOLEAN := false;
  v_current_raw INT := 0;
  v_after INT := 50;
  v_server_xp_awarded CONSTANT INT := 30;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501';
  END IF;

  IF NULLIF(pg_catalog.btrim(p_reinforcement_node_id), '') IS NULL
     OR NULLIF(pg_catalog.btrim(p_course_id), '') IS NULL
     OR NULLIF(pg_catalog.btrim(p_skill_id), '') IS NULL
     OR NULLIF(pg_catalog.btrim(p_question_id), '') IS NULL THEN
    RAISE EXCEPTION 'Mustahkamlash ma’lumotlari noto‘g‘ri.' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('learning:' || v_uid::TEXT, 0)
  );

  SELECT rt.canonical_reinf_id, rt.target_lesson_id, rt.required_score
  INTO v_target
  FROM bilimyol_private.resolve_reinforcement_target(p_course_id, p_skill_id, p_reinforcement_node_id) rt
  LIMIT 1;

  IF v_target.target_lesson_id IS NULL THEN
    RAISE EXCEPTION 'Mustahkamlash mashqi kurs va ko‘nikmaga mos emas.' USING ERRCODE = '22023';
  END IF;

  IF p_course_id = 'course_math_01' AND NOT public.can_open_math_lesson(v_target.target_lesson_id) THEN
    RAISE EXCEPTION 'Avval tayanch mavzularni o‘zlashtiring.' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.lessons l
    CROSS JOIN LATERAL (
      SELECT l.reinforcement_exercise AS elem
      WHERE pg_catalog.jsonb_typeof(l.reinforcement_exercise) = 'object'
      UNION ALL
      SELECT l.alternate_exercise AS elem
      WHERE pg_catalog.jsonb_typeof(l.alternate_exercise) = 'object'
    ) cand
    WHERE l.id = v_target.target_lesson_id
      AND l.course_id = p_course_id
      AND l.is_published
      AND NOT l.is_archived
      AND cand.elem->>'id' = p_question_id
      AND COALESCE(NULLIF(COALESCE(cand.elem->>'skillId', cand.elem->>'skill_id'), ''), l.skill_id) = p_skill_id
  ) THEN
    RAISE EXCEPTION 'Mustahkamlash savoli darsning ruxsat etilgan mashqiga mos emas.' USING ERRCODE = '22023';
  END IF;

  SELECT *
  INTO v_existing
  FROM public.reinforcement_attempts ra
  WHERE ra.user_id = v_uid
    AND ra.course_id = p_course_id
    AND (
      ra.reinforcement_node_id = v_target.canonical_reinf_id
      OR (
        ra.skill_id = p_skill_id
        AND (
          ra.reinforcement_node_id = p_reinforcement_node_id
          OR ra.reinforcement_node_id = 'reinf_lesson_' || v_target.target_lesson_id
          OR ra.reinforcement_node_id = 'reinf_' || p_course_id || '_' || p_skill_id
          OR EXISTS (
            SELECT 1
            FROM bilimyol_private.resolve_reinforcement_target(
              p_course_id, p_skill_id, ra.reinforcement_node_id
            ) existing_t
            WHERE existing_t.target_lesson_id = v_target.target_lesson_id
          )
        )
      )
    )
  ORDER BY ra.created_at ASC, ra.id ASC
  LIMIT 1;

  IF FOUND THEN
    SELECT aa.lesson_id
    INTO v_origin_alias
    FROM public.answer_attempts aa
    WHERE aa.user_id = v_uid
      AND aa.course_id = p_course_id
      AND aa.skill_id = v_existing.skill_id
      AND aa.is_correct = true
      AND aa.created_at <= v_existing.created_at
      AND aa.lesson_id IN (
        v_existing.reinforcement_node_id,
        v_target.canonical_reinf_id,
        'reinf_lesson_' || v_target.target_lesson_id,
        'reinf_' || p_course_id || '_' || v_existing.skill_id
      )
    ORDER BY aa.created_at DESC, aa.id DESC
    LIMIT 1;

    IF v_existing.skill_id = p_skill_id
       AND COALESCE(v_origin_alias, v_existing.reinforcement_node_id) = p_reinforcement_node_id THEN
      RETURN pg_catalog.jsonb_build_object(
        'already_processed', true,
        'old_score', v_existing.before_score,
        'new_score', v_existing.after_score,
        'xp_awarded', 0
      );
    END IF;

    RAISE EXCEPTION 'Ushbu dars bo‘yicha mustahkamlash mashqi allaqachon yakunlangan.' USING ERRCODE = '42501';
  END IF;

  IF NOT COALESCE((
    SELECT aa.is_correct
    FROM public.answer_attempts aa
    WHERE aa.user_id = v_uid
      AND aa.course_id = p_course_id
      AND aa.skill_id = p_skill_id
      AND aa.lesson_id = p_reinforcement_node_id
      AND aa.question_id = p_question_id
    ORDER BY aa.created_at DESC, aa.id DESC
    LIMIT 1
  ), false) THEN
    RAISE EXCEPTION 'Mustahkamlash javobi serverda to‘g‘ri deb tasdiqlanmagan.'
      USING ERRCODE = '42501';
  END IF;

  SELECT pa.completed_at
  INTO v_latest_plc_at
  FROM public.placement_attempts pa
  WHERE pa.user_id = v_uid AND pa.course_id = p_course_id
  ORDER BY pa.completed_at DESC, pa.id DESC
  LIMIT 1;

  SELECT (lp.placement_skill_scores_by_course->p_course_id->p_skill_id->>'score')::INT
  INTO v_plc_skill_score
  FROM public.learner_profiles lp
  WHERE lp.user_id = v_uid
    AND pg_catalog.jsonb_typeof(lp.placement_skill_scores_by_course->p_course_id->p_skill_id->'score') = 'number';

  SELECT pg_catalog.count(*)::INT,
         pg_catalog.count(*) FILTER (WHERE latest.is_correct)::INT
  INTO v_unique_total, v_unique_correct
  FROM (
    SELECT DISTINCT ON (aa.question_id) aa.is_correct
    FROM public.answer_attempts aa
    WHERE aa.user_id = v_uid
      AND aa.course_id = p_course_id
      AND aa.skill_id = p_skill_id
      AND aa.lesson_id <> 'placement_test'
      AND (v_latest_plc_at IS NULL OR aa.created_at > v_latest_plc_at)
      AND aa.lesson_id NOT IN (
        p_reinforcement_node_id,
        v_target.canonical_reinf_id,
        'reinf_lesson_' || v_target.target_lesson_id
      )
    ORDER BY aa.question_id, aa.created_at DESC, aa.id DESC
  ) latest;

  v_before := CASE
    WHEN v_unique_total > 0 AND NOT EXISTS (
      SELECT 1
      FROM public.answer_attempts aa_ns
      WHERE aa_ns.user_id = v_uid
        AND aa_ns.course_id = p_course_id
        AND aa_ns.skill_id = p_skill_id
        AND aa_ns.lesson_id <> 'placement_test'
        AND (v_latest_plc_at IS NULL OR aa_ns.created_at > v_latest_plc_at)
        AND aa_ns.lesson_id NOT IN (
          p_reinforcement_node_id,
          v_target.canonical_reinf_id,
          'reinf_lesson_' || v_target.target_lesson_id,
          'lesson_math_starter',
          'lesson_eng_starter',
          'lesson_it_starter',
          'lesson_logic_starter'
        )
    ) THEN
      bilimyol_private.compute_calibrated_skill_score(
        (v_unique_correct::NUMERIC * 0.5),
        (v_unique_total::NUMERIC * 0.5),
        v_plc_skill_score,
        (v_plc_skill_score IS NULL),
        false
      )
    WHEN v_unique_total > 0 THEN
      pg_catalog.round((v_unique_correct::NUMERIC / v_unique_total::NUMERIC) * 100)::INT
    ELSE
      COALESCE(v_plc_skill_score, 0)
  END;

  IF v_plc_skill_score IS NOT NULL AND v_plc_skill_score < v_target.required_score THEN
    v_before := LEAST(v_before, v_plc_skill_score);
  END IF;

  SELECT GREATEST(v_before, COALESCE(pg_catalog.max(ra.after_score), 0))
  INTO v_before
  FROM public.reinforcement_attempts ra
  WHERE ra.user_id = v_uid
    AND ra.course_id = p_course_id
    AND ra.skill_id = p_skill_id
    AND ra.is_correct = true
    AND (v_latest_plc_at IS NULL OR p_course_id = 'course_eng_01' OR ra.created_at > v_latest_plc_at)
    AND NOT EXISTS (
      SELECT 1 FROM public.answer_attempts newer_wrong
      WHERE newer_wrong.user_id = v_uid
        AND newer_wrong.course_id = p_course_id
        AND newer_wrong.skill_id = p_skill_id
        AND newer_wrong.lesson_id <> 'placement_test'
        AND newer_wrong.is_correct = false
        AND newer_wrong.created_at > ra.created_at
    );

  SELECT COALESCE(
    (SELECT rn.skill_id
     FROM public.roadmap_nodes rn
     WHERE rn.course_id = p_course_id
       AND rn.is_active
       AND (
         v_target.canonical_reinf_id = 'reinf_' || rn.id
         OR (rn.is_reinforcement AND v_target.canonical_reinf_id = rn.id)
       )
     ORDER BY rn.order_index ASC, rn.id ASC
     LIMIT 1),
    (SELECT l.skill_id FROM public.lessons l WHERE l.id = v_target.target_lesson_id LIMIT 1),
    p_skill_id
  )
  INTO v_parent_skill_id;

  IF v_parent_skill_id IS DISTINCT FROM p_skill_id THEN
    SELECT (lp.placement_skill_scores_by_course->p_course_id->v_parent_skill_id->>'score')::INT
    INTO v_parent_plc_score
    FROM public.learner_profiles lp
    WHERE lp.user_id = v_uid
      AND pg_catalog.jsonb_typeof(lp.placement_skill_scores_by_course->p_course_id->v_parent_skill_id->'score') = 'number';

    SELECT pg_catalog.count(*)::INT,
           pg_catalog.count(*) FILTER (WHERE latest.is_correct)::INT
    INTO v_parent_total, v_parent_correct
    FROM (
      SELECT DISTINCT ON (aa.question_id) aa.is_correct
      FROM public.answer_attempts aa
      WHERE aa.user_id = v_uid
        AND aa.course_id = p_course_id
        AND aa.skill_id = v_parent_skill_id
        AND aa.lesson_id <> 'placement_test'
        AND (v_latest_plc_at IS NULL OR aa.created_at > v_latest_plc_at)
        AND aa.lesson_id NOT IN (
          p_reinforcement_node_id,
          v_target.canonical_reinf_id,
          'reinf_lesson_' || v_target.target_lesson_id
        )
      ORDER BY aa.question_id, aa.created_at DESC, aa.id DESC
    ) latest;

    SELECT lss.score
    INTO v_parent_lss_score
    FROM public.learner_skill_scores lss
    WHERE lss.user_id = v_uid
      AND lss.course_id = p_course_id
      AND lss.skill_id = v_parent_skill_id;

    IF v_parent_total > 0 OR v_parent_lss_score IS NOT NULL OR v_parent_plc_score IS NOT NULL THEN
      v_parent_before := CASE
        WHEN v_parent_total > 0 THEN
          pg_catalog.round((v_parent_correct::NUMERIC / v_parent_total::NUMERIC) * 100)::INT
        ELSE
          COALESCE(v_parent_lss_score, v_parent_plc_score, 0)
      END;

      IF v_parent_plc_score IS NOT NULL AND v_parent_plc_score < v_target.required_score THEN
        v_parent_before := LEAST(v_parent_before, v_parent_plc_score);
      END IF;

      SELECT GREATEST(v_parent_before, COALESCE(pg_catalog.max(ra.after_score), 0))
      INTO v_parent_before
      FROM public.reinforcement_attempts ra
      WHERE ra.user_id = v_uid
        AND ra.course_id = p_course_id
        AND ra.skill_id = v_parent_skill_id
        AND ra.is_correct = true
        AND (v_latest_plc_at IS NULL OR p_course_id = 'course_eng_01' OR ra.created_at > v_latest_plc_at)
        AND NOT EXISTS (
          SELECT 1 FROM public.answer_attempts newer_wrong
          WHERE newer_wrong.user_id = v_uid
            AND newer_wrong.course_id = p_course_id
            AND newer_wrong.skill_id = v_parent_skill_id
            AND newer_wrong.lesson_id <> 'placement_test'
            AND newer_wrong.is_correct = false
            AND newer_wrong.created_at > ra.created_at
        );

      v_parent_needs_remediation := (v_parent_before < v_target.required_score);
    ELSE
      v_parent_needs_remediation := false;
    END IF;
  END IF;

  IF v_before >= v_target.required_score AND NOT v_parent_needs_remediation THEN
    RAISE EXCEPTION 'Ushbu ko‘nikma allaqachon yetarli darajada o‘zlashtirilgan.' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(lss.score, 0)
  INTO v_current_raw
  FROM public.learner_skill_scores lss
  WHERE lss.user_id = v_uid AND lss.course_id = p_course_id AND lss.skill_id = p_skill_id;

  v_after := LEAST(100, GREATEST(50, COALESCE(v_current_raw, 0), v_before + 22));

  INSERT INTO public.reinforcement_attempts (
    user_id, course_id, skill_id, reinforcement_node_id,
    before_score, after_score, is_correct, xp_awarded, created_at
  )
  VALUES (
    v_uid, p_course_id, p_skill_id, v_target.canonical_reinf_id,
    v_before, v_after, true, v_server_xp_awarded,
    GREATEST(
      pg_catalog.clock_timestamp(),
      COALESCE(
        (SELECT pg_catalog.max(aa_prev.created_at) + interval '1 microsecond'
         FROM public.answer_attempts aa_prev
         WHERE aa_prev.user_id = v_uid),
        pg_catalog.clock_timestamp()
      ),
      COALESCE(
        (SELECT pg_catalog.max(ra_prev.created_at) + interval '1 microsecond'
         FROM public.reinforcement_attempts ra_prev
         WHERE ra_prev.user_id = v_uid),
        pg_catalog.clock_timestamp()
      ),
      COALESCE(
        (SELECT pg_catalog.max(pa_prev.completed_at) + interval '1 microsecond'
         FROM public.placement_attempts pa_prev
         WHERE pa_prev.user_id = v_uid),
        pg_catalog.clock_timestamp()
      )
    )
  );

  PERFORM bilimyol_private.recalculate_course_skill_scores_for_user(v_uid, p_course_id);

  PERFORM bilimyol_private.award_xp(
    v_uid,
    v_server_xp_awarded,
    'reinforcement_completed_' || v_target.canonical_reinf_id
  );
  PERFORM public.record_learning_activity();

  RETURN pg_catalog.jsonb_build_object(
    'already_processed', false,
    'old_score', v_before,
    'new_score', v_after,
    'xp_awarded', v_server_xp_awarded
  );
END;
$$;

REVOKE ALL ON FUNCTION public.complete_reinforcement(TEXT, TEXT, TEXT, TEXT, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_reinforcement(TEXT, TEXT, TEXT, TEXT, INT)
  TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
