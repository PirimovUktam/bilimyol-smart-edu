-- BilimYo‘l WS4 — Additive Schema & Placement RPC Enhancement
-- 1. Adds learner-safe multilingual & English CEFR/media columns on public.questions,
--    public.lessons, and public.roadmap_nodes (all IF NOT EXISTS, idempotent).
-- 2. Updates public.learner_questions and public.learner_lessons views (strictly appending
--    columns after existing column positions so CREATE OR REPLACE VIEW never breaks).
-- 3. Redefines public.advance_placement (based on latest 20261107114341 + 20261116000100)
--    so online placement payloads preserve media, cefr_level, difficulty, text_ru, options_ru
--    and review answers include skill_id, cefr_level, difficulty, explanation_ru.
-- Never deletes or mutates existing learner attempts or progress.

BEGIN;

ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS media JSONB,
  ADD COLUMN IF NOT EXISTS cefr_level TEXT,
  ADD COLUMN IF NOT EXISTS text_ru TEXT,
  ADD COLUMN IF NOT EXISTS options_ru JSONB,
  ADD COLUMN IF NOT EXISTS explanation_ru TEXT,
  ADD COLUMN IF NOT EXISTS mistake_feedback_by_option JSONB;

ALTER TABLE public.lessons
  ADD COLUMN IF NOT EXISTS translation_source TEXT,
  ADD COLUMN IF NOT EXISTS skill_domain TEXT,
  ADD COLUMN IF NOT EXISTS communicative_focus TEXT,
  ADD COLUMN IF NOT EXISTS cefr_level TEXT,
  ADD COLUMN IF NOT EXISTS module_id TEXT,
  ADD COLUMN IF NOT EXISTS unit_id TEXT,
  ADD COLUMN IF NOT EXISTS can_do_objective TEXT,
  ADD COLUMN IF NOT EXISTS can_do_objective_ru TEXT,
  ADD COLUMN IF NOT EXISTS prerequisites JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS alternate_exercise JSONB;

ALTER TABLE public.roadmap_nodes
  ADD COLUMN IF NOT EXISTS skill_domain TEXT,
  ADD COLUMN IF NOT EXISTS cefr_level TEXT,
  ADD COLUMN IF NOT EXISTS module_title_ru TEXT,
  ADD COLUMN IF NOT EXISTS unit_id TEXT,
  ADD COLUMN IF NOT EXISTS can_do_objective_ru TEXT,
  ADD COLUMN IF NOT EXISTS has_rich_exercise BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS task_kind TEXT;

ALTER TABLE public.skills
  ADD COLUMN IF NOT EXISTS name_ru TEXT,
  ADD COLUMN IF NOT EXISTS description_ru TEXT;

-- Grant only newly added learner-safe columns on public.questions (never answer keys/explanations)
GRANT SELECT (media, cefr_level, text_ru, options_ru)
ON public.questions TO authenticated;

-- Append safe columns to public.learner_questions (preserving columns 1..12 identically)
CREATE OR REPLACE VIEW public.learner_questions
  WITH (security_invoker = true)
AS
SELECT
  id, course_id, skill_id, text, context_snippet, options, difficulty,
  formula_latex, audio_sim_text, audio_sim_speaker, is_placement, created_at,
  media, cefr_level, text_ru, options_ru
FROM public.questions;

REVOKE ALL ON TABLE public.learner_questions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.learner_questions TO authenticated;

-- Append English/AI-translation columns to public.learner_lessons (preserving columns 1..18 identically)
CREATE OR REPLACE VIEW public.learner_lessons AS
SELECT l.id, l.course_id, l.skill_id, l.title, l.summary, l.estimated_minutes,
  CASE WHEN gate.is_locked THEN '[]'::jsonb ELSE public.sanitize_learner_content(l.steps) END AS steps,
  CASE WHEN NOT gate.is_locked THEN public.sanitize_learner_content(l.reinforcement_exercise) END AS reinforcement_exercise,
  l.is_published, l.is_archived, l.created_at, l.updated_at, gate.is_locked, l.title_ru, l.summary_ru,
  CASE WHEN NOT gate.is_locked THEN public.sanitize_learner_content(l.computer_content) END AS computer_content,
  CASE WHEN NOT gate.is_locked THEN public.sanitize_learner_content(l.physics_content) END AS physics_content,
  CASE WHEN NOT gate.is_locked THEN public.sanitize_learner_content(l.turkish_content) END AS turkish_content,
  l.translation_source,
  l.skill_domain,
  l.communicative_focus,
  l.cefr_level,
  l.module_id,
  l.unit_id,
  l.can_do_objective,
  l.can_do_objective_ru,
  l.prerequisites,
  CASE WHEN NOT gate.is_locked THEN public.sanitize_learner_content(l.alternate_exercise) END AS alternate_exercise
FROM public.lessons l
CROSS JOIN LATERAL (SELECT l.course_id = 'course_math_01' AND NOT public.can_open_math_lesson(l.id) AS is_locked OFFSET 0) gate
WHERE l.is_published AND NOT l.is_archived;

REVOKE ALL ON TABLE public.learner_lessons FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.learner_lessons TO authenticated;

-- Refresh bilimyol_private.placement_question_bank (exact latest filter from 20261116000100_math_mastery_pilot.sql)
CREATE OR REPLACE VIEW bilimyol_private.placement_question_bank AS
SELECT q.* FROM public.questions q
WHERE q.is_placement AND NOT EXISTS (
  SELECT 1 FROM bilimyol_private.demo_placement_question_ids demo WHERE demo.question_id = q.id
) AND (q.course_id <> 'course_math_01' OR q.id IN (
  'q_math_pilot_place_add_01', 'q_math_pilot_place_add_02',
  'q_math_pilot_place_mul_01', 'q_math_pilot_place_mul_02'
));
REVOKE ALL ON bilimyol_private.placement_question_bank FROM PUBLIC, anon, authenticated;

-- Redefine advance_placement so online placement payload keeps media, cefr_level,
-- difficulty, text_ru, options_ru and review answers carry skill_id, cefr_level, difficulty, explanation_ru.
CREATE OR REPLACE FUNCTION public.advance_placement(
  p_course_id TEXT, p_session_id UUID DEFAULT NULL, p_question_id TEXT DEFAULT NULL,
  p_selected_index INT DEFAULT NULL, p_restart BOOLEAN DEFAULT false
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_now TIMESTAMPTZ;
  v_today DATE;
  v_session bilimyol_private.placement_sessions;
  v_question public.questions;
  v_revision TEXT;
  v_total INT;
  v_attempt JSONB;
  v_last JSONB;
  v_answers JSONB;
  v_next TEXT;
  v_reset BOOLEAN := false;
  v_new_session BOOLEAN;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.courses WHERE id = p_course_id AND is_active)
    OR (p_session_id IS NULL AND (p_question_id IS NOT NULL OR p_selected_index IS NOT NULL))
    OR (p_session_id IS NOT NULL AND (p_question_id IS NULL OR p_selected_index IS NULL OR p_restart)) THEN
    RAISE EXCEPTION 'Diagnostika so‘rovi noto‘g‘ri.' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('learning:' || v_uid::TEXT, 0));
  v_now := clock_timestamp();
  v_today := (v_now AT TIME ZONE 'Asia/Tashkent')::date;
  SELECT * INTO v_session FROM bilimyol_private.placement_sessions
  WHERE user_id = v_uid AND course_id = p_course_id;

  IF p_session_id IS NOT NULL AND p_session_id IS DISTINCT FROM v_session.id THEN
    RAISE EXCEPTION 'Diagnostika sessiyasini qayta yuklang.' USING ERRCODE = '42501';
  END IF;
  v_new_session := p_restart AND v_session.completed_at IS NOT NULL
    AND (v_session.completed_at AT TIME ZONE 'Asia/Tashkent')::date < v_today;

  IF v_session.completed_at IS NULL OR v_new_session THEN
    PERFORM 1 FROM bilimyol_private.placement_question_bank WHERE course_id = p_course_id FOR SHARE;
    SELECT COALESCE(sum(LEAST(question_count, 2)), 0), md5(string_agg(revision, '|' ORDER BY skill_id))
    INTO v_total, v_revision
    FROM (
      SELECT q.skill_id, count(*) AS question_count, md5(string_agg(md5(to_jsonb(q)::TEXT), '|' ORDER BY q.id)) AS revision
      FROM bilimyol_private.placement_question_bank q
      JOIN public.skills s ON s.id = q.skill_id AND s.course_id = p_course_id
      WHERE q.course_id = p_course_id
      GROUP BY q.skill_id
    ) bank;
    IF v_total NOT BETWEEN 1 AND 100 THEN
      RAISE EXCEPTION 'Bu fan uchun diagnostika savollari tayyor emas.' USING ERRCODE = '22023';
    END IF;

    v_reset := v_session.id IS NOT NULL AND v_session.completed_at IS NULL
      AND (v_session.bank_revision IS DISTINCT FROM v_revision
        OR v_session.question_started_at < v_now - interval '48 hours');
    IF v_session.id IS NULL OR v_new_session OR v_reset THEN
      INSERT INTO bilimyol_private.placement_sessions AS session (
        user_id, course_id, bank_revision, total_questions, question_id, question_started_at
      ) VALUES (
        v_uid, p_course_id, v_revision, v_total,
        bilimyol_private.next_placement_question(p_course_id, '[]'::jsonb), v_now
      )
      ON CONFLICT (user_id, course_id) DO UPDATE SET
        id = EXCLUDED.id, bank_revision = EXCLUDED.bank_revision, total_questions = EXCLUDED.total_questions,
        question_id = EXCLUDED.question_id, question_started_at = EXCLUDED.question_started_at,
        answers = '[]'::jsonb, result = NULL, completed_at = NULL
      RETURNING session.* INTO v_session;
    ELSIF p_session_id IS NOT NULL THEN
      v_last := v_session.answers->-1;
      IF p_question_id = v_session.question_id THEN
        SELECT * INTO STRICT v_question FROM public.questions WHERE id = p_question_id;
        IF p_selected_index < 0 OR p_selected_index >= jsonb_array_length(v_question.options) THEN
          RAISE EXCEPTION 'Tanlangan javob indeksi noto‘g‘ri.' USING ERRCODE = '22023';
        END IF;
        v_answers := v_session.answers || jsonb_build_array(jsonb_build_object(
          'question_id', v_question.id, 'selected_index', p_selected_index,
          'is_correct', p_selected_index = v_question.correct_index,
          'time_spent_seconds', LEAST(600, GREATEST(1, floor(EXTRACT(EPOCH FROM v_now - v_session.question_started_at))))
        ));

        IF jsonb_array_length(v_answers) = v_session.total_questions THEN
          v_attempt := public.save_placement_attempt(p_course_id, v_answers, 'placement-session:' || v_session.id::TEXT);
          SELECT v_attempt || jsonb_build_object('completed_at', v_now, 'answers', jsonb_agg(
            a.item || jsonb_build_object(
              'skill_id', q.skill_id,
              'cefr_level', q.cefr_level,
              'difficulty', q.difficulty,
              'question_text', q.text,
              'question_text_ru', q.text_ru,
              'selected_option', q.options->>((a.item->>'selected_index')::INT),
              'correct_option', q.options->>q.correct_index,
              'explanation', q.explanation,
              'explanation_ru', q.explanation_ru
            ) ORDER BY a.position
          )) INTO v_attempt
          FROM jsonb_array_elements(v_answers) WITH ORDINALITY AS a(item, position)
          JOIN public.questions q ON q.id = a.item->>'question_id';
        ELSE
          v_next := bilimyol_private.next_placement_question(p_course_id, v_answers);
          IF v_next IS NULL THEN
            RAISE EXCEPTION 'Diagnostika savollarini qayta yuklang.' USING ERRCODE = '22023';
          END IF;
        END IF;

        UPDATE bilimyol_private.placement_sessions SET
          answers = v_answers, question_id = v_next, question_started_at = v_now,
          result = v_attempt, completed_at = CASE WHEN v_attempt IS NOT NULL THEN v_now END
        WHERE user_id = v_uid AND course_id = p_course_id
        RETURNING * INTO v_session;
      ELSIF p_question_id IS DISTINCT FROM v_last->>'question_id'
        OR p_selected_index IS DISTINCT FROM (v_last->>'selected_index')::INT THEN
        RAISE EXCEPTION 'Savol o‘zgardi. Diagnostikani qayta yuklang.' USING ERRCODE = '22023';
      END IF;
    END IF;
  END IF;

  SELECT * INTO v_question FROM public.questions WHERE id = v_session.question_id;
  RETURN jsonb_build_object(
    'session_id', v_session.id, 'total_questions', v_session.total_questions,
    'question_number', LEAST(jsonb_array_length(v_session.answers) + 1, v_session.total_questions),
    'question', CASE WHEN v_question.id IS NOT NULL THEN jsonb_build_object(
      'id', v_question.id,
      'course_id', v_question.course_id,
      'skill_id', v_question.skill_id,
      'text', v_question.text,
      'text_ru', v_question.text_ru,
      'options', v_question.options,
      'options_ru', v_question.options_ru,
      'context_snippet', v_question.context_snippet,
      'formula_latex', v_question.formula_latex,
      'audio_sim_text', v_question.audio_sim_text,
      'audio_sim_speaker', v_question.audio_sim_speaker,
      'difficulty', v_question.difficulty,
      'cefr_level', v_question.cefr_level,
      'media', CASE
        WHEN v_question.media IS NOT NULL THEN public.sanitize_learner_content(v_question.media)
        ELSE NULL
      END
    ) END,
    'result', v_session.result, 'reset', v_reset,
    'can_retake', COALESCE((v_session.completed_at AT TIME ZONE 'Asia/Tashkent')::date < v_today, false)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.advance_placement(TEXT, UUID, TEXT, INT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.advance_placement(TEXT, UUID, TEXT, INT, BOOLEAN) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
