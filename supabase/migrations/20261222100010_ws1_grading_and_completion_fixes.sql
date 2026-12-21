-- ==============================================================================
-- BILIMYO'L SMART EDU — WS1 Grading, Normalization & Completion Gate Fixes
-- Migration: 20261222100010_ws1_grading_and_completion_fixes.sql
--
-- Covers Audit Findings:
--   #11 SQL NFD normalization (normalize NFC + I\u0307 -> i before Turkish lower)
--   #15 Reject word_match {id: id} identity bypass in submit_answer_attempt
--   #16 complete_lesson reads roadmap_nodes.required_score (COALESCE(..., 80))
--       preserving all Turkish tysExam, minWords, and C2 placement bypass logic
--   #19 submit_answer_attempt returns NULL explanation on wrong answers
--       (keeping mistakeFeedback if present) to eliminate answer spoilers
--   #2  Defense-in-depth active-account check in submit_answer_attempt & complete_lesson
--
-- Additive & idempotent. Never modifies frozen migrations.
-- ==============================================================================

BEGIN;
SET LOCAL lock_timeout = '10s';

-- ============================================================================
-- 1. #11 TURKISH-AWARE NFD NORMALIZATION
-- ============================================================================

CREATE OR REPLACE FUNCTION bilimyol_private.normalize_answer_text(p_text text, p_course_id text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v text := COALESCE(p_text, '');
BEGIN
  v := normalize(v, NFC);
  v := btrim(v);
  v := replace(v, ',', ' ');
  v := translate(v, E'\u2019\u2018\u0060\u00B4\u02BB\u02BC', repeat('''', 6));
  IF p_course_id = 'course_turkish_01' THEN
    v := replace(v, E'I\u0307', 'i');
    v := replace(replace(v, 'İ', 'i'), 'I', 'ı');
  END IF;
  v := lower(v);
  v := replace(v, E'\u0307', '');
  v := regexp_replace(v, '\s+', ' ', 'g');
  v := regexp_replace(v, '[\s.,!?;]+$', '', 'g');
  RETURN btrim(v);
END;
$$;

REVOKE ALL ON FUNCTION bilimyol_private.normalize_answer_text(text, text) FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 2. #15 + #19 + #2 HARDENED bilimyol_private.submit_answer_attempt
-- ============================================================================

CREATE OR REPLACE FUNCTION bilimyol_private.submit_answer_attempt(
  p_user_id uuid,
  p_course_id text,
  p_skill_id text,
  p_lesson_id text,
  p_question_id text,
  p_selected_index integer,
  p_selected_text text,
  p_idempotency_key text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_caller_uid UUID;
  v_existing_id UUID;
  v_existing_is_correct BOOLEAN;
  v_question_course TEXT;
  v_question_skill TEXT;
  v_correct_index INT;
  v_explanation TEXT;
  v_mistake_feedback TEXT := NULL;
  v_options JSONB;
  v_question_json JSONB;
  v_qtype TEXT;
  v_eval_mode TEXT;
  v_norm_input TEXT;
  v_parsed_json JSONB;
  v_is_correct BOOLEAN := false;
  v_unique_total INT;
  v_unique_correct INT;
  v_new_skill_score INT;
  v_overall_score INT := 0;
  v_mastery_level TEXT;
  v_xp_delta INT := 0;
  v_total_xp INT := 0;
  v_award JSONB;
  v_eff_idempotency TEXT;
  v_today DATE;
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

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_caller_uid AND account_status = 'active'
  ) THEN
    RAISE EXCEPTION 'Hisobingiz vaqtinça töxtatilgan. Ma’muriyat bilan boğlaning.'
      USING ERRCODE = '42501';
  END IF;

  v_today := (now() AT TIME ZONE 'Asia/Tashkent')::date;
  IF NULLIF(btrim(p_course_id), '') IS NULL OR NULLIF(btrim(p_skill_id), '') IS NULL
     OR NULLIF(btrim(p_lesson_id), '') IS NULL OR NULLIF(btrim(p_question_id), '') IS NULL
     OR p_selected_index IS NULL OR p_selected_index < 0 THEN
    RAISE EXCEPTION 'Javob konteksti yoki indeksi noto‘g‘ri.' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('learning:' || p_user_id::TEXT, 0));
  v_eff_idempotency := COALESCE(p_idempotency_key, p_lesson_id || ':' || p_question_id || ':' || p_selected_index::text);
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::TEXT || ':' || v_eff_idempotency, 0));

  SELECT id, is_correct
  INTO v_existing_id, v_existing_is_correct
  FROM public.answer_attempts
  WHERE user_id = p_user_id AND idempotency_key = v_eff_idempotency
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.answer_attempts WHERE id = v_existing_id
        AND (course_id IS DISTINCT FROM p_course_id OR skill_id IS DISTINCT FROM p_skill_id
          OR lesson_id IS DISTINCT FROM p_lesson_id OR question_id IS DISTINCT FROM p_question_id
          OR selected_index IS DISTINCT FROM p_selected_index)
    ) THEN
      RAISE EXCEPTION 'Idempotency kaliti boshqa javob uchun ishlatilgan.' USING ERRCODE = '22023';
    END IF;
    SELECT COALESCE(score, 50) INTO v_new_skill_score
    FROM public.learner_skill_scores
    WHERE user_id = p_user_id AND course_id = p_course_id AND skill_id = p_skill_id;

    SELECT COALESCE(ROUND(AVG(score)), 50) INTO v_overall_score
    FROM public.learner_skill_scores
    WHERE user_id = p_user_id AND course_id = p_course_id;

    SELECT COALESCE(xp, 0) INTO v_total_xp
    FROM public.gamification_profiles
    WHERE user_id = p_user_id;

    IF v_existing_is_correct THEN
      SELECT explanation INTO v_explanation
      FROM public.questions WHERE id = p_question_id;
    END IF;

    RETURN jsonb_build_object(
      'is_correct', v_existing_is_correct,
      'explanation', CASE WHEN v_existing_is_correct THEN COALESCE(v_explanation, 'Javob avval qayd etilgan.') ELSE NULL END,
      'mistakeFeedback', NULL,
      'new_skill_score', COALESCE(v_new_skill_score, 50),
      'overall_score', COALESCE(v_overall_score, 50),
      'xp_awarded', 0,
      'total_xp', v_total_xp,
      'already_processed', true
    );
  END IF;

  -- Authoritative lookup
  SELECT course_id, skill_id, correct_index, explanation, options
  INTO v_question_course, v_question_skill, v_correct_index, v_explanation, v_options
  FROM public.questions
  WHERE id = p_question_id;

  IF v_question_course IS NULL THEN
    SELECT gl.course_id, gl.skill_id,
           COALESCE(elem->>'correct_index', elem->>'correctIndex')::INT,
           elem->>'explanation',
           elem->'options',
           elem
    INTO v_question_course, v_question_skill, v_correct_index, v_explanation, v_options, v_question_json
    FROM public.generated_lessons gl,
         jsonb_array_elements(
           CASE WHEN jsonb_typeof(gl.questions) = 'array' THEN gl.questions ELSE '[]'::jsonb END
         ) AS elem
    WHERE elem->>'id' = p_question_id
    LIMIT 1;
  END IF;

  IF v_question_course IS NULL THEN
    SELECT l.course_id, l.skill_id,
           COALESCE(nested.question_elem->>'correct_index', nested.question_elem->>'correctIndex')::INT,
           nested.question_elem->>'explanation',
           nested.question_elem->'options',
           nested.question_elem
    INTO v_question_course, v_question_skill, v_correct_index, v_explanation, v_options, v_question_json
    FROM public.lessons l,
         jsonb_array_elements(
           CASE WHEN jsonb_typeof(l.steps) = 'array' THEN l.steps ELSE '[]'::jsonb END
         ) AS step_elem,
         LATERAL (
           SELECT COALESCE(step_elem->'interactiveQuestion', step_elem->'interactive_question') AS question_elem
         ) nested
    WHERE jsonb_typeof(nested.question_elem) = 'object'
      AND nested.question_elem->>'id' = p_question_id
    LIMIT 1;
  END IF;

  IF v_question_course IS NULL THEN
    SELECT l.course_id, l.skill_id,
           COALESCE(l.reinforcement_exercise->>'correct_index', l.reinforcement_exercise->>'correctIndex')::INT,
           l.reinforcement_exercise->>'explanation',
           l.reinforcement_exercise->'options',
           l.reinforcement_exercise
    INTO v_question_course, v_question_skill, v_correct_index, v_explanation, v_options, v_question_json
    FROM public.lessons l
    WHERE jsonb_typeof(l.reinforcement_exercise) = 'object'
      AND l.reinforcement_exercise->>'id' = p_question_id
    LIMIT 1;
  END IF;

  v_qtype := COALESCE(v_question_json->>'questionType', v_question_json->>'question_type', 'multiple_choice');
  v_eval_mode := COALESCE(v_question_json->>'evaluationMode', v_question_json->>'evaluation_mode', 'deterministic');

  IF v_question_course IS NULL THEN
    v_is_correct := false;
    v_explanation := 'Savol server bazasida topilmadi. Xavfsizlik yuzasidan noto‘g‘ri deb belgilandi.';
  ELSIF v_question_course <> p_course_id OR v_question_skill <> p_skill_id THEN
    RAISE EXCEPTION 'Savol kurs yoki ko‘nikma kontekstiga mos emas.' USING ERRCODE = '22023';
  ELSIF v_correct_index IS NOT NULL THEN
    IF v_options IS NULL
       OR p_selected_index IS NULL
       OR p_selected_index < 0
       OR p_selected_index >= jsonb_array_length(v_options) THEN
      RAISE EXCEPTION 'Tanlangan javob indeksi noto‘g‘ri.' USING ERRCODE = '22023';
    END IF;
    v_is_correct := (p_selected_index = v_correct_index);
  ELSIF v_qtype IN ('fill_blank', 'text_input') AND jsonb_typeof(COALESCE(v_question_json->'acceptedAnswers', v_question_json->'accepted_answers')) = 'array' THEN
    v_norm_input := bilimyol_private.normalize_answer_text(p_selected_text, p_course_id);
    v_is_correct := v_norm_input <> '' AND EXISTS (
      SELECT 1
      FROM jsonb_array_elements_text(COALESCE(v_question_json->'acceptedAnswers', v_question_json->'accepted_answers')) AS cand(val)
      WHERE bilimyol_private.normalize_answer_text(cand.val, p_course_id) = v_norm_input
    );
  ELSIF v_qtype = 'word_match' AND jsonb_typeof(COALESCE(v_question_json->'matchPairs', v_question_json->'match_pairs')) = 'array' THEN
    BEGIN
      v_parsed_json := p_selected_text::jsonb;
    EXCEPTION WHEN others THEN
      v_parsed_json := '{}'::jsonb;
    END;
    -- Strictly compare submitted right text against canonical stored pair.right.
    -- Never accept {pair.id: pair.id} identity pairs unless canonical right actually equals pair.id.
    v_is_correct := jsonb_typeof(v_parsed_json) = 'object'
      AND jsonb_array_length(COALESCE(v_question_json->'matchPairs', v_question_json->'match_pairs')) > 0
      AND NOT EXISTS (
        SELECT 1
        FROM jsonb_array_elements(COALESCE(v_question_json->'matchPairs', v_question_json->'match_pairs')) AS pair(elem)
        WHERE jsonb_typeof(v_parsed_json->(pair.elem->>'id')) IS DISTINCT FROM 'string'
           OR NULLIF(btrim(v_parsed_json->>(pair.elem->>'id')), '') IS NULL
           OR bilimyol_private.normalize_answer_text(v_parsed_json->>(pair.elem->>'id'), p_course_id)
              IS DISTINCT FROM bilimyol_private.normalize_answer_text(pair.elem->>'right', p_course_id)
      );
  ELSIF v_qtype = 'sentence_order' AND jsonb_typeof(COALESCE(v_question_json->'orderedTokens', v_question_json->'ordered_tokens')) = 'array' THEN
    BEGIN
      v_parsed_json := p_selected_text::jsonb;
    EXCEPTION WHEN others THEN
      v_parsed_json := '[]'::jsonb;
    END;
    IF jsonb_typeof(v_parsed_json) = 'array' THEN
      SELECT bilimyol_private.normalize_answer_text(string_agg(val, ' ' ORDER BY ord), p_course_id)
      INTO v_norm_input
      FROM jsonb_array_elements_text(v_parsed_json) WITH ORDINALITY AS t(val, ord);
    ELSE
      v_norm_input := bilimyol_private.normalize_answer_text(p_selected_text, p_course_id);
    END IF;
    v_is_correct := v_norm_input <> '' AND (
      v_norm_input = (
        SELECT bilimyol_private.normalize_answer_text(string_agg(val, ' ' ORDER BY ord), p_course_id)
        FROM jsonb_array_elements_text(COALESCE(v_question_json->'orderedTokens', v_question_json->'ordered_tokens')) WITH ORDINALITY AS t(val, ord)
      )
      OR (
        jsonb_typeof(COALESCE(v_question_json->'acceptedAnswers', v_question_json->'accepted_answers')) = 'array'
        AND EXISTS (
          SELECT 1
          FROM jsonb_array_elements_text(COALESCE(v_question_json->'acceptedAnswers', v_question_json->'accepted_answers')) AS cand(val)
          WHERE bilimyol_private.normalize_answer_text(cand.val, p_course_id) = v_norm_input
        )
      )
    );
  ELSIF v_eval_mode = 'self_assessed' OR v_qtype IN ('speaking_prompt', 'writing_prompt') THEN
    DECLARE
      v_resp_text TEXT;
      v_min_words INT := COALESCE((v_question_json->>'minWords')::INT, (v_question_json->>'min_words')::INT, 0);
      v_word_count INT := 0;
    BEGIN
      BEGIN
        v_parsed_json := p_selected_text::jsonb;
        v_resp_text := COALESCE(v_parsed_json->>'response', p_selected_text, '');
      EXCEPTION WHEN others THEN
        v_resp_text := COALESCE(p_selected_text, '');
      END;
      IF v_min_words > 0 THEN
        SELECT COUNT(*) INTO v_word_count
        FROM regexp_split_to_table(btrim(v_resp_text), '\s+') AS tok
        WHERE tok ~ '[[:alnum:]]';
        v_is_correct := (v_word_count >= v_min_words);
      ELSE
        v_is_correct := length(btrim(v_resp_text)) >= 3;
      END IF;
    END;
  ELSE
    v_is_correct := false;
    v_explanation := 'Savol server bazasida noto‘g‘ri sozlangan.';
  END IF;

  -- Extract non-spoiler mistakeFeedback for wrong answers when explicitly authored.
  IF NOT v_is_correct AND v_question_json IS NOT NULL THEN
    DECLARE
      v_selected_opt TEXT := NULL;
      v_opt_feedback JSONB := NULL;
    BEGIN
      IF jsonb_typeof(v_options) = 'array'
         AND p_selected_index IS NOT NULL
         AND p_selected_index >= 0
         AND p_selected_index < jsonb_array_length(v_options) THEN
        v_selected_opt := v_options->>p_selected_index;
      END IF;

      IF v_selected_opt IS NOT NULL THEN
        v_opt_feedback := COALESCE(
          v_question_json->'mistakeFeedbackByOption'->v_selected_opt,
          v_question_json->'mistake_feedback_by_option'->v_selected_opt
        );
        IF jsonb_typeof(v_opt_feedback) = 'object' THEN
          v_mistake_feedback := NULLIF(btrim(COALESCE(v_opt_feedback->>'uz', v_opt_feedback->>'ru', '')), '');
        ELSIF jsonb_typeof(v_opt_feedback) = 'string' THEN
          v_mistake_feedback := NULLIF(btrim(v_opt_feedback #>> '{}'), '');
        END IF;
      END IF;

      IF v_mistake_feedback IS NULL THEN
        v_mistake_feedback := NULLIF(btrim(COALESCE(
          v_question_json->>'wrongFeedback',
          v_question_json->>'wrong_feedback',
          ''
        )), '');
      END IF;
    END;
  END IF;

  INSERT INTO public.answer_attempts (
    user_id, course_id, skill_id, lesson_id, question_id,
    selected_index, selected_answer, is_correct, idempotency_key, created_at
  )
  VALUES (
    p_user_id, p_course_id, p_skill_id, p_lesson_id, p_question_id,
    p_selected_index, p_selected_text, v_is_correct, v_eff_idempotency, now()
  );

  SELECT COUNT(*), COUNT(*) FILTER (WHERE is_correct = true)
  INTO v_unique_total, v_unique_correct
  FROM (
    SELECT DISTINCT ON (question_id) question_id, is_correct
    FROM public.answer_attempts
    WHERE user_id = p_user_id AND course_id = p_course_id AND skill_id = p_skill_id
    ORDER BY question_id, created_at DESC, id DESC
  ) latest;

  IF v_unique_total > 0 THEN
    v_new_skill_score := ROUND((v_unique_correct::NUMERIC / v_unique_total::NUMERIC) * 100);
  ELSE
    v_new_skill_score := CASE WHEN v_is_correct THEN 100 ELSE 0 END;
  END IF;

  v_new_skill_score := GREATEST(0, LEAST(100, v_new_skill_score));

  SELECT GREATEST(v_new_skill_score, COALESCE(MAX(after_score), 0))
  INTO v_new_skill_score FROM public.reinforcement_attempts
  WHERE user_id = p_user_id AND course_id = p_course_id AND skill_id = p_skill_id AND is_correct;

  IF v_new_skill_score < 40 THEN
    v_mastery_level := 'needs_remediation';
  ELSIF v_new_skill_score < 60 THEN
    v_mastery_level := 'developing';
  ELSIF v_new_skill_score < 80 THEN
    v_mastery_level := 'proficient';
  ELSE
    v_mastery_level := 'mastered';
  END IF;

  INSERT INTO public.learner_skill_scores (
    user_id, course_id, skill_id, score, mastery_level, attempt_count, last_updated
  )
  VALUES (
    p_user_id, p_course_id, p_skill_id, v_new_skill_score, v_mastery_level, v_unique_total, now()
  )
  ON CONFLICT (user_id, course_id, skill_id) DO UPDATE SET
    score = EXCLUDED.score,
    mastery_level = EXCLUDED.mastery_level,
    attempt_count = EXCLUDED.attempt_count,
    last_updated = now();

  SELECT COALESCE(ROUND(AVG(score)), v_new_skill_score)
  INTO v_overall_score
  FROM public.learner_skill_scores
  WHERE user_id = p_user_id AND course_id = p_course_id;

  IF v_is_correct THEN
    v_award := public.award_xp(2, 'answer_correct_' || p_question_id);
    v_xp_delta := CASE WHEN (v_award->>'awarded')::BOOLEAN THEN 2 ELSE 0 END;
  ELSE
    v_xp_delta := 0;
  END IF;

  INSERT INTO public.gamification_profiles (user_id, xp, streak_days, last_activity_date, updated_at)
  VALUES (p_user_id, 0, 1, v_today, now())
  ON CONFLICT (user_id) DO UPDATE SET
    streak_days = CASE
      WHEN gamification_profiles.last_activity_date = v_today
        THEN GREATEST(gamification_profiles.streak_days, 1)
      WHEN gamification_profiles.last_activity_date = (v_today - INTERVAL '1 day')
        THEN gamification_profiles.streak_days + 1
      ELSE 1
    END,
    last_activity_date = v_today,
    updated_at = now();

  SELECT xp INTO v_total_xp
  FROM public.gamification_profiles
  WHERE user_id = p_user_id;

  INSERT INTO public.daily_learning_stats (
    user_id, activity_date, questions_answered, correct_answers,
    accuracy_percent, xp_earned, overall_score, updated_at
  )
  VALUES (
    p_user_id, v_today, 1,
    (CASE WHEN v_is_correct THEN 1 ELSE 0 END),
    (CASE WHEN v_is_correct THEN 100 ELSE 0 END),
    v_xp_delta, v_overall_score, now()
  )
  ON CONFLICT (user_id, activity_date) DO UPDATE SET
    questions_answered = daily_learning_stats.questions_answered + 1,
    correct_answers = daily_learning_stats.correct_answers + (CASE WHEN v_is_correct THEN 1 ELSE 0 END),
    accuracy_percent = ROUND(((daily_learning_stats.correct_answers + (CASE WHEN v_is_correct THEN 1 ELSE 0 END))::NUMERIC / (daily_learning_stats.questions_answered + 1)::NUMERIC) * 100),
    xp_earned = daily_learning_stats.xp_earned + v_xp_delta,
    overall_score = v_overall_score,
    updated_at = now();

  RETURN jsonb_build_object(
    'is_correct', v_is_correct,
    'explanation', CASE WHEN v_is_correct THEN COALESCE(v_explanation, 'To‘g‘ri yechim.') ELSE NULL END,
    'mistakeFeedback', CASE WHEN NOT v_is_correct THEN v_mistake_feedback ELSE NULL END,
    'new_skill_score', v_new_skill_score,
    'overall_score', v_overall_score,
    'xp_awarded', v_xp_delta,
    'total_xp', v_total_xp,
    'total_attempts', v_unique_total,
    'correct_attempts', v_unique_correct,
    'already_processed', false
  );
END;
$$;

REVOKE ALL ON FUNCTION bilimyol_private.submit_answer_attempt(uuid, text, text, text, text, integer, text, text) FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 3. #16 + #2 public.complete_lesson WITH DYNAMIC roadmap_nodes.required_score
-- ============================================================================

CREATE OR REPLACE FUNCTION public.complete_lesson(p_lesson_id TEXT, p_course_id TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_course TEXT;
  v_skill TEXT;
  v_questions TEXT[];
  v_is_tys_mock BOOLEAN := false;
  v_question TEXT;
  v_total INT;
  v_correct INT;
  v_node_required_score INT;
  v_required_score INT := 80;
  v_award JSONB;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_uid AND account_status = 'active'
  ) THEN
    RAISE EXCEPTION 'Hisobingiz vaqtinça töxtatilgan. Ma’muriyat bilan boğlaning.' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('learning:' || v_uid::TEXT, 0));
  IF p_course_id = 'course_math_01' THEN
    SELECT n.course_id INTO v_course FROM bilimyol_private.math_progression(v_uid) n
    WHERE n.target_lesson_id = p_lesson_id AND n.status = 'completed';
    IF v_course IS NULL THEN
      IF public.can_open_math_lesson(p_lesson_id) THEN
        RAISE EXCEPTION 'Darsni yakunlash uchun ikkala tekshiruvdagi mashqlarni bajaring va ishlangan misolni qayta ko‘ring.' USING ERRCODE = '42501';
      END IF;
      RAISE EXCEPTION 'Avval tayanch mavzularni o‘zlashtiring.' USING ERRCODE = '42501';
    END IF;
  ELSIF p_course_id IN ('course_computer_literacy_01', 'course_physics_01', 'course_turkish_01') THEN
    SELECT lesson.course_id, lesson.skill_id, ARRAY(
      SELECT COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id'
      FROM jsonb_array_elements(lesson.steps) AS item(step)
      WHERE NULLIF(COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id', '') IS NOT NULL
    ), COALESCE((lesson.turkish_content ? 'tysExam'), false)
    INTO v_course, v_skill, v_questions, v_is_tys_mock
    FROM public.lessons lesson WHERE lesson.id = p_lesson_id
      AND lesson.course_id = p_course_id AND lesson.is_published AND NOT lesson.is_archived;
    IF v_course IS DISTINCT FROM p_course_id OR COALESCE(cardinality(v_questions), 0) = 0 THEN
      RAISE EXCEPTION 'Dars kursda topilmadi yoki savollari yo‘q.' USING ERRCODE = '22023';
    END IF;
    IF NOT (
      p_course_id = 'course_turkish_01'
      AND p_lesson_id IN ('lesson_tr_a2_01', 'lesson_tr_b1_01', 'lesson_tr_b2_01', 'lesson_tr_c1_01', 'lesson_tr_c2_01')
      AND EXISTS (
        SELECT 1 FROM public.placement_attempts pa
        WHERE pa.user_id = v_uid AND pa.course_id = 'course_turkish_01'
      )
    ) AND NOT EXISTS (
      SELECT 1 FROM public.roadmap_nodes node
      WHERE node.course_id = v_course AND node.target_lesson_id = p_lesson_id AND node.is_active
        AND NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements_text(COALESCE(node.prerequisites, '[]'::jsonb)) AS required(node_id)
          WHERE NOT EXISTS (
            SELECT 1 FROM public.roadmap_nodes prerequisite
            JOIN public.lesson_progress progress ON progress.lesson_id = prerequisite.target_lesson_id
              AND progress.user_id = v_uid AND progress.course_id = v_course AND progress.status = 'completed'
            WHERE prerequisite.id = required.node_id AND prerequisite.course_id = v_course
          )
        )
    ) THEN RAISE EXCEPTION 'Avval oldingi darslarni yakunlang.' USING ERRCODE = '42501'; END IF;
    IF v_is_tys_mock THEN
      -- Full 180-min TYS Mock completes once every interactive question has been attempted
      -- (even if objective MCQs were missed so learners see their full 4-section TYS breakdown)
      -- AND every writing/speaking task with minWords has a passing latest attempt.
      IF EXISTS (
        SELECT 1
        FROM unnest(v_questions) AS required(question_id)
        WHERE NOT EXISTS (
          SELECT 1 FROM public.answer_attempts attempt
          WHERE attempt.user_id = v_uid AND attempt.course_id = v_course AND attempt.skill_id = v_skill
            AND attempt.lesson_id = p_lesson_id AND attempt.question_id = required.question_id
        )
      ) THEN
        RAISE EXCEPTION 'TYS mock imtihonini yakunlash uchun barcha savollarga javob bering.' USING ERRCODE = '42501';
      END IF;
      IF EXISTS (
        SELECT 1
        FROM public.lessons lesson,
             jsonb_array_elements(lesson.steps) AS item(step),
             LATERAL (SELECT COALESCE(step->'interactiveQuestion', step->'interactive_question') AS q) nested
        WHERE lesson.id = p_lesson_id
          AND COALESCE((nested.q->>'minWords')::INT, (nested.q->>'min_words')::INT, 0) > 0
          AND NOT COALESCE((
            SELECT attempt.is_correct FROM public.answer_attempts attempt
            WHERE attempt.user_id = v_uid AND attempt.course_id = v_course AND attempt.skill_id = v_skill
              AND attempt.lesson_id = p_lesson_id AND attempt.question_id = nested.q->>'id'
            ORDER BY attempt.created_at DESC, attempt.id DESC LIMIT 1
          ), false)
      ) THEN
        RAISE EXCEPTION 'Yozma topshiriqlarda minimal so‘z talabi (125 / 200 so‘z) bajarilmagan.' USING ERRCODE = '42501';
      END IF;
    ELSE
      SELECT node.required_score
      INTO v_node_required_score
      FROM public.roadmap_nodes node
      WHERE node.course_id = v_course
        AND node.target_lesson_id = p_lesson_id
        AND node.is_active
      ORDER BY node.order_index ASC
      LIMIT 1;

      v_required_score := GREATEST(1, LEAST(100, COALESCE(v_node_required_score, 80)));

      SELECT cardinality(v_questions), COUNT(*) FILTER (WHERE latest.is_correct)
        INTO v_total, v_correct
      FROM unnest(v_questions) AS required(question_id)
      LEFT JOIN LATERAL (
        SELECT attempt.is_correct FROM public.answer_attempts attempt
        WHERE attempt.user_id = v_uid AND attempt.course_id = v_course AND attempt.skill_id = v_skill
          AND attempt.lesson_id = p_lesson_id AND attempt.question_id = required.question_id
        ORDER BY attempt.created_at DESC, attempt.id DESC LIMIT 1
      ) latest ON true;
      IF v_total IS NULL OR v_total = 0 OR v_correct < CEIL((v_total * v_required_score)::NUMERIC / 100)::INT THEN
        RAISE EXCEPTION 'Darsni yakunlash uchun kamida % foiz savolga to‘g‘ri javob bering.', v_required_score USING ERRCODE = '42501';
      END IF;
    END IF;
  ELSE
    SELECT l.course_id, l.skill_id, ARRAY(
      SELECT COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id'
      FROM jsonb_array_elements(l.steps) AS item(step)
      WHERE NULLIF(COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id', '') IS NOT NULL
    ) INTO v_course, v_skill, v_questions
    FROM public.lessons l WHERE l.id = p_lesson_id AND l.is_published AND NOT l.is_archived;
    IF v_course IS NOT NULL AND COALESCE(cardinality(v_questions), 0) = 0 THEN
      SELECT ARRAY[l.reinforcement_exercise->>'id'] INTO v_questions FROM public.lessons l
      WHERE l.id = p_lesson_id AND NULLIF(l.reinforcement_exercise->>'id', '') IS NOT NULL;
    END IF;
    IF v_course IS NULL THEN
      SELECT course_id, skill_id, ARRAY[questions->0->>'id'] INTO v_course, v_skill, v_questions
      FROM public.generated_lessons WHERE id = p_lesson_id;
    END IF;
    IF v_course IS NULL OR v_course IS DISTINCT FROM p_course_id THEN RAISE EXCEPTION 'Dars kursda topilmadi.' USING ERRCODE = '22023'; END IF;
    IF COALESCE(cardinality(v_questions), 0) = 0 THEN RAISE EXCEPTION 'Darsning baholanadigan savollari topilmadi.' USING ERRCODE = '22023'; END IF;
    FOREACH v_question IN ARRAY v_questions LOOP
      IF v_question IS NULL OR NOT COALESCE((SELECT is_correct FROM public.answer_attempts
        WHERE user_id = v_uid AND course_id = v_course AND skill_id = v_skill
          AND lesson_id = p_lesson_id AND question_id = v_question
        ORDER BY created_at DESC, id DESC LIMIT 1), false) THEN
        RAISE EXCEPTION 'Dars javoblari serverda tasdiqlanmagan.' USING ERRCODE = '42501';
      END IF;
    END LOOP;
  END IF;
  INSERT INTO public.lesson_progress (user_id, lesson_id, course_id, status, progress_percent, completed_at, updated_at)
  VALUES (v_uid, p_lesson_id, v_course, 'completed', 100, now(), now())
  ON CONFLICT (user_id, lesson_id) DO UPDATE SET status = 'completed', progress_percent = 100,
    completed_at = COALESCE(public.lesson_progress.completed_at, now()), updated_at = now();
  v_award := public.award_xp(20, 'lesson_completed_' || p_lesson_id);
  PERFORM public.record_learning_activity();
  RETURN jsonb_build_object('completed', true,
    'xp_awarded', CASE WHEN (v_award->>'awarded')::BOOLEAN THEN 20 ELSE 0 END);
END;
$$;

REVOKE ALL ON FUNCTION public.complete_lesson(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_lesson(TEXT, TEXT) TO authenticated, service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';
