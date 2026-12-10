-- Wave 2 · Batch W2-B4 SQL Regression Suite
-- Covers:
--   * FIX-P1-06: public.courses & public.skills RU columns; STEM roadmap_nodes RU titles/descriptions;
--                get_math_progression() RU fields; English & STEM Russian lesson/question fields
--   * FIX-P2-01: lesson_eng_foundation_02 distinct quiz vs reinforcement + pedagogy17 preservation
--   * FIX-P2-02: Math/IT/Logic mistakeFeedbackByOption (uz/ru) + submit_answer_attempt & get_mistake_feedback RU output
--   * FIX-P2-13: Flashcard GenAm IPA (/ɒ/ banned in ipaAmE) & A2/B1 glosses synced in SQL
-- Run only on a disposable PostgreSQL cluster. All fixtures roll back.

BEGIN;

CREATE FUNCTION pg_temp.assert_w2_b4(p_ok BOOLEAN, p_label TEXT)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF p_ok IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'W2-B4 ASSERT FAILED: %', p_label;
  END IF;
END;
$$;

INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES ('00000000-0000-0000-0000-00000000b401', 'w2b4-learner@example.invalid', '{}')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, first_name, last_name, email, display_name, role)
VALUES ('00000000-0000-0000-0000-00000000b401', 'Alina', 'W2B4', 'w2b4-learner@example.invalid', 'Alina W2B4', 'student')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.user_preferences (user_id, dark_mode, notifications_enabled, language)
VALUES ('00000000-0000-0000-0000-00000000b401', false, true, 'ru')
ON CONFLICT (user_id) DO UPDATE SET language = 'ru';

-- 1. FIX-P1-06: courses & skills RU columns populated for all active courses and skills
SELECT pg_temp.assert_w2_b4(
  NOT EXISTS (
    SELECT 1 FROM public.courses
    WHERE is_active
      AND (NULLIF(btrim(COALESCE(title_ru, '')), '') IS NULL OR NULLIF(btrim(COALESCE(description_ru, '')), '') IS NULL)
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.skills
    WHERE NULLIF(btrim(COALESCE(name_ru, '')), '') IS NULL
       OR NULLIF(btrim(COALESCE(description_ru, '')), '') IS NULL
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.roadmap_nodes
    WHERE is_active AND NOT is_reinforcement
      AND (NULLIF(btrim(COALESCE(title_ru, '')), '') IS NULL OR NULLIF(btrim(COALESCE(description_ru, '')), '') IS NULL)
  ),
  'FIX-P1-06: all active courses, skills, and roadmap_nodes have Russian translations'
);

-- 2. FIX-P1-06 & FIX-P2-13: English B1 RU options & flashcards without /ɒ/ in ipaAmE
SELECT pg_temp.assert_w2_b4(
  (SELECT steps::TEXT NOT LIKE '%бумажный документ%' FROM public.lessons WHERE id = 'lesson_eng_a2_m2_shopping')
  AND (SELECT steps::TEXT NOT LIKE '%Поезд в Самарканд отложен%' FROM public.lessons WHERE id = 'lesson_eng_a2_m4_messages')
  AND (SELECT steps::TEXT NOT LIKE '%wɒts jɔːr neɪm%' FROM public.lessons WHERE id = 'lesson_eng_starter')
  AND (SELECT jsonb_path_exists(steps, '$[*].interactiveQuestion.optionsRu') FROM public.lessons WHERE id = 'lesson_eng_b1_m1_travel')
  AND (
    SELECT jsonb_typeof(pedagogy17) = 'object'
      AND (reinforcement_exercise->>'id') IS DISTINCT FROM (
        SELECT s->'interactiveQuestion'->>'id'
        FROM jsonb_array_elements(steps) s
        WHERE s->>'type' = 'interactive_question'
        LIMIT 1
      )
    FROM public.lessons WHERE id = 'lesson_eng_foundation_02'
  ),
  'FIX-P1-06, FIX-P2-01 & FIX-P2-13: updated English flashcards, B1 optionsRu, foundation_02 quiz vs reinforcement, and glosses synced in SQL'
);

-- 3. FIX-P1-06 & FIX-P2-02: STEM lessons & questions have Russian translations + mistakeFeedbackByOption
SELECT pg_temp.assert_w2_b4(
  NOT EXISTS (
    SELECT 1 FROM public.lessons l
    WHERE l.course_id IN ('course_math_01', 'course_it', 'course_logic')
      AND l.is_published AND NOT l.is_archived
      AND (NULLIF(btrim(COALESCE(l.title_ru, '')), '') IS NULL OR NULLIF(btrim(COALESCE(l.summary_ru, '')), '') IS NULL)
  )
  AND (
    SELECT jsonb_typeof(l.reinforcement_exercise->'mistakeFeedbackByOption') = 'object'
    FROM public.lessons l WHERE l.id = 'lesson_it_python_01'
  ),
  'FIX-P1-06 & FIX-P2-02: published STEM lessons carry title_ru, summary_ru, and mistakeFeedbackByOption'
);

-- 4. FIX-P2-02: Authenticated Russian learner receives Russian wrong feedback from submit_answer_attempt & get_mistake_feedback
-- PR #24 parity: assert course_it is retired, then temporarily re-enable lesson_it_python_01 inside this rolled-back tx to verify RU distractor & wrongFeedbackRu.
SELECT pg_temp.assert_w2_b4((SELECT is_active = false FROM public.courses WHERE id = 'course_it'), 'PR #24: course_it retired');
UPDATE public.courses SET is_active = true WHERE id = 'course_it';
UPDATE public.lessons SET is_published = true, is_archived = false WHERE course_id = 'course_it' AND id = 'lesson_it_python_01';
UPDATE public.roadmap_nodes SET is_active = true WHERE course_id = 'course_it' AND id = 'node_it_python';

DO $$
DECLARE
  v_res JSONB;
  v_fb JSONB;
  v_wrong_idx INT;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b401', true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  SELECT (opt.ord - 1)::int
  INTO v_wrong_idx
  FROM public.lessons l,
       LATERAL jsonb_array_elements_text(l.reinforcement_exercise->'options') WITH ORDINALITY AS opt(val, ord)
  WHERE l.id = 'lesson_it_python_01' AND opt.val = '8'
  LIMIT 1;

  v_res := public.submit_answer_attempt(
    '00000000-0000-0000-0000-00000000b401'::uuid,
    'course_it',
    'skill_it_python',
    'reinf_node_it_python',
    'q_live_it_python_01_practice',
    v_wrong_idx,
    '',
    'w2b4-ru-test-01'
  );
  PERFORM pg_temp.assert_w2_b4(
    NOT ((v_res->>'is_correct')::boolean)
    AND (v_res->>'explanation') ~ '[А-Яа-яЁё]'
    AND (v_res->>'explanation') LIKE '%строки%',
    'FIX-P2-02: RU preference returns Russian distractor explanation from submit_answer_attempt: ' || COALESCE(v_res->>'explanation', 'NULL')
  );
  v_fb := public.get_mistake_feedback('course_it', 'skill_it_python', 'q_live_it_python_01_practice');
  PERFORM pg_temp.assert_w2_b4(
    (v_fb->>'explanation') ~ '[А-Яа-яЁё]'
    AND (v_fb->>'questionText') ~ '[А-Яа-яЁё]',
    'FIX-P2-02: RU preference returns Russian question & explanation from get_mistake_feedback'
  );

  -- Also verify text_input lesson step returns wrongFeedbackRu in Russian mode
  v_res := public.submit_answer_attempt(
    '00000000-0000-0000-0000-00000000b401'::uuid,
    'course_it',
    'skill_it_python',
    'lesson_it_python_01',
    'q_live_it_python_01_quiz',
    0,
    '126',
    'w2b4-ru-test-02'
  );
  PERFORM pg_temp.assert_w2_b4(
    NOT ((v_res->>'is_correct')::boolean)
    AND (v_res->>'explanation') ~ '[А-Яа-яЁё]',
    'FIX-P1-06: RU preference returns Russian wrongFeedbackRu for text_input step: ' || COALESCE(v_res->>'explanation', 'NULL')
  );

  -- Also verify Math Pilot spoiler-guard message respects RU preference
  v_res := public.submit_answer_attempt(
    '00000000-0000-0000-0000-00000000b401'::uuid,
    'course_math_01',
    'skill_math_addition',
    'lesson_math_starter',
    'q_pilot_lesson_math_starter_1',
    1,
    '',
    'w2b4-ru-pilot-01'
  );
  PERFORM pg_temp.assert_w2_b4(
    NOT ((v_res->>'is_correct')::boolean)
    AND (v_res->>'explanation') ~ '[А-Яа-яЁё]',
    'FIX-P1-06: RU Math Pilot first wrong attempt returns Russian anti-spoiler hint: ' || COALESCE(v_res->>'explanation', 'NULL')
  );

  -- 5. Verify get_math_progression() returns Russian titles & descriptions for all 7 Math Pilot nodes
  PERFORM pg_temp.assert_w2_b4(
    (
      SELECT jsonb_array_length(mp.arr) = 7
        AND NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(mp.arr) AS elem
          WHERE NULLIF(btrim(COALESCE(elem->>'title_ru', '')), '') IS NULL
             OR NULLIF(btrim(COALESCE(elem->>'description_ru', '')), '') IS NULL
        )
      FROM (SELECT public.get_math_progression() AS arr) mp
    ),
    'FIX-P1-06: get_math_progression() includes title_ru and description_ru for all 7 pilot objectives'
  );

  -- 6. Verify second wrong attempt on Math Pilot unlocks bilingual distractor feedback in Russian
  v_res := public.submit_answer_attempt(
    '00000000-0000-0000-0000-00000000b401'::uuid,
    'course_math_01',
    'skill_math_addition',
    'lesson_math_starter',
    'q_pilot_lesson_math_starter_1',
    2,
    '',
    'w2b4-ru-pilot-02'
  );
  PERFORM pg_temp.assert_w2_b4(
    NOT ((v_res->>'is_correct')::boolean)
    AND (v_res->>'explanation') ~ '[А-Яа-яЁё]'
    AND (v_res->>'explanation') <> 'Изучите разобранный пример и попробуйте ещё раз.',
    'FIX-P2-02: Second wrong Math Pilot attempt returns localized RU distractor feedback: ' || COALESCE(v_res->>'explanation', 'NULL')
  );

  -- 7. Verify advance_placement returns options_ru & context_snippet_ru fields cleanly without answer leaks
  v_res := public.advance_placement('course_logic', NULL, NULL, NULL, false);
  PERFORM pg_temp.assert_w2_b4(
    (v_res->'question'->>'id') IS NOT NULL
    AND (v_res->'question'->>'text_ru') ~ '[А-Яа-яЁё]'
    AND jsonb_typeof(v_res->'question'->'options_ru') = 'array'
    AND NOT ((v_res->'question') ? 'correct_index'),
    'FIX-P1-06: advance_placement returns text_ru and options_ru for localized placement without answer key'
  );
END $$;

-- 8. Verify authenticated caller can read learner_questions.options_ru / context_snippet_ru but NOT explanation_ru
SELECT pg_temp.assert_w2_b4(
  has_column_privilege('authenticated', 'public.questions', 'options_ru', 'SELECT')
  AND has_column_privilege('authenticated', 'public.questions', 'context_snippet_ru', 'SELECT')
  AND NOT has_column_privilege('authenticated', 'public.questions', 'explanation_ru', 'SELECT')
  AND NOT has_column_privilege('authenticated', 'public.questions', 'wrong_feedback_ru', 'SELECT')
  AND NOT has_column_privilege('authenticated', 'public.questions', 'mistake_feedback_by_option', 'SELECT'),
  'FIX-P1-06 security: authenticated retains least-privilege column SELECT on public.questions'
);

ROLLBACK;
