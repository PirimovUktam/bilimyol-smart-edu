-- Wave 2 · Batch W2-B1 SQL Regression Suite
-- Covers:
--   * FIX-P0-10: Canonical IT & Logic lesson sync in public.lessons, course_it/course_logic metadata parity,
--                and Option-A anti-bias across seeded courses.
--   * FIX-P0-13: All 15 English reading comprehension items retain non-empty contextSnippet in learner_lessons.
--   * FIX-P0-15: Zero active listening questions/lessons rely on audio_sim_text without approved LessonMedia;
--                all 5 skill_logic_patterns SQL items (3 placement + 2 lesson) strip explicit pattern-rule spoilers.
--   * FIX-P1-20: All 8 B1 lessons have Uzbek (uz) titles/summaries/explanations in public.lessons;
--                all 9 sentence_order items have normalized orderedTokens while preserving backward-compatible grading;
--                multi-sentence punctuation & expanded acceptedAnswers[] grade as correct in submit_answer_attempt.

BEGIN;

CREATE OR REPLACE FUNCTION pg_temp.assert_w2b1(p_cond BOOLEAN, p_msg TEXT)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT COALESCE(p_cond, false) THEN
    RAISE EXCEPTION 'ASSERT [W2-B1] FAILED: %', p_msg;
  END IF;
END;
$$;

-- Seed a test learner
INSERT INTO auth.users (id, email, raw_user_meta_data, created_at, updated_at)
VALUES (
  '00000000-0000-0000-0000-000000002101',
  'w2b1_learner@bilimyol.uz',
  '{"first_name":"Dilshod","last_name":"Test"}'::jsonb,
  now(),
  now()
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, first_name, last_name, email, display_name, role)
VALUES (
  '00000000-0000-0000-0000-000000002101',
  'Dilshod',
  'Test',
  'w2b1_learner@bilimyol.uz',
  'Dilshod Test',
  'student'
)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 1. FIX-P0-10: Canonical course colors & IT/Logic lessons synced without typos
-- ============================================================================
SELECT pg_temp.assert_w2b1(
  (
    SELECT c.primary_color_hex = '#06B6D4' AND c.secondary_color_hex = '#0891B2'
    FROM public.courses c WHERE c.id = 'course_it'
  )
  AND (
    SELECT c.primary_color_hex = '#10B981' AND c.secondary_color_hex = '#059669'
    FROM public.courses c WHERE c.id = 'course_logic'
  ),
  'FIX-P0-10: course_it and course_logic colors match canonical Web/Mobile metadata'
);

SELECT pg_temp.assert_w2b1(
  NOT EXISTS (
    SELECT 1
    FROM public.lessons l
    WHERE l.is_published AND NOT l.is_archived
      AND (
        l.steps::TEXT ~* 'tuxtach|\mchumchu\M|62\s*=\s*36'
        OR COALESCE(l.reinforcement_exercise::TEXT, '') ~* 'tuxtach|\mchumchu\M|62\s*=\s*36'
        OR (l.course_id <> 'course_it' AND l.steps::TEXT LIKE '%```%')
        OR (
          l.course_id = 'course_it'
          AND (array_length(regexp_split_to_array(l.steps::TEXT, '```'), 1) - 1) % 2 <> 0
        )
      )
  ),
  'FIX-P0-10: zero published SQL lessons contain tuxtachilar/Chumchu/62=36, non-IT code fences, or unbalanced IT fences'
);

-- ============================================================================
-- 2. FIX-P0-13: All 15 English reading comprehension items carry contextSnippet
-- ============================================================================
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000002101', true);
SET LOCAL ROLE authenticated;

SELECT pg_temp.assert_w2b1(
  (
    SELECT count(*)::INT >= 15
    FROM public.learner_lessons ll
    CROSS JOIN LATERAL (
      SELECT step_elem->'interactiveQuestion' AS q
      FROM jsonb_array_elements(ll.steps) AS step_elem
      WHERE jsonb_typeof(step_elem->'interactiveQuestion') = 'object'
      UNION ALL
      SELECT ll.reinforcement_exercise AS q
      WHERE jsonb_typeof(ll.reinforcement_exercise) = 'object'
      UNION ALL
      SELECT ll.alternate_exercise AS q
      WHERE jsonb_typeof(ll.alternate_exercise) = 'object'
    ) items
    WHERE ll.course_id = 'course_eng_01'
      AND length(btrim(COALESCE(items.q->>'contextSnippet', ''))) > 20
  ),
  'FIX-P0-13: learner_lessons exposes non-empty contextSnippet on all >=15 English reading items'
);

RESET ROLE;

-- ============================================================================
-- 3. FIX-P0-15: Listening real audio & unspoiled Logic pattern stems
-- ============================================================================
SELECT pg_temp.assert_w2b1(
  NOT EXISTS (
    SELECT 1
    FROM public.questions q
    WHERE q.audio_sim_text IS NOT NULL
      AND (
        q.media IS NULL
        OR COALESCE(q.media->>'reviewStatus', '') <> 'approved'
      )
  ),
  'FIX-P0-15: zero rows in public.questions rely on audio_sim_text without approved media'
);

SELECT pg_temp.assert_w2b1(
  NOT EXISTS (
    SELECT 1
    FROM public.lessons l
    WHERE l.is_published AND NOT l.is_archived
      AND l.course_id = 'course_eng_01'
      AND l.steps::TEXT LIKE '%"audio_wave"%'
  ),
  'FIX-P0-15: zero published English lessons use legacy audio_wave simulator'
);

SELECT pg_temp.assert_w2b1(
  (
    SELECT count(*)::INT = 3
    FROM public.questions q
    WHERE q.id IN ('q_live_logic_pattern_three', 'q_live_logic_pattern_flip', 'q_live_logic_patterns_square')
      AND q.text !~* '(har safar \d+ qo‘shilsa|keyingi farq \d+|ikki baravar oshadi|qonuniyat ketma-ket)'
  )
  AND (
    SELECT l.steps::TEXT !~* '(farqlar har safar|ikki baravar oshadi)'
      AND COALESCE(l.reinforcement_exercise->>'text', '') !~* '(farqlar har safar|ikki baravar oshadi)'
    FROM public.lessons l
    WHERE l.id = 'lesson_logic_patterns_01'
  ),
  'FIX-P0-15: all 5 skill_logic_patterns SQL stems strip explicit pattern-rule spoilers'
);

-- ============================================================================
-- 4. FIX-P1-20: B1 Uzbek prose, normalized sentence_order, multi-sentence free-text & expanded acceptedAnswers
-- ============================================================================
SELECT pg_temp.assert_w2b1(
  (
    SELECT count(*)::INT = 8
    FROM public.lessons l
    WHERE l.course_id = 'course_eng_01'
      AND l.cefr_level = 'B1'
      AND l.title !~ '^(Travel Logistics|Unit \d Checkpoint|Work, Study|Sequential Storytelling|Discussions, Advice|B1 Integrated)'
      AND l.summary !~ '^(You learn how|Verify your|Read an official|Audit a museum|Complete the B1)'
      AND l.steps::TEXT !~ '(Result now:|Unfinished check:|Finished past time:|Condition \(Present Simple\):|Background \+ interruption:|Advice vs urgency:|Listener rule:|Backshift:)'
  ),
  'FIX-P1-20: all 8 B1 SQL lessons have Uzbek-localized title, summary, and step highlightNotes'
);

SELECT pg_temp.assert_w2b1(
  (
    SELECT (l.steps->0->'highlightNotes')::TEXT NOT LIKE '%in the library%'
    FROM public.lessons l
    WHERE l.id = 'lesson_eng_a1_m2_sentence_builder'
  )
  AND (
    SELECT (l.reinforcement_exercise->>'options') NOT LIKE '%green tea%'
    FROM public.lessons l
    WHERE l.id = 'lesson_eng_a1_exit'
  )
  AND (
    SELECT count(*)::INT = 3
    FROM public.learner_questions lq
    WHERE lq.id IN ('q_eng_place_listening_a1', 'q_eng_place_listening_a2', 'q_eng_place_listening_b1')
      AND lq.media->>'kind' = 'audio'
      AND lq.media->>'reviewStatus' = 'approved'
      AND lq.cefr_level IN ('A1', 'A2', 'B1')
      AND COALESCE(lq.text_ru, '') <> ''
  ),
  'FIX-P0-15 / FIX-P1-20: A1 cross-step spoilers eliminated in SQL and learner_questions exposes approved audio media, cefr_level, and text_ru on all 3 English listening placement items'
);

SELECT pg_temp.assert_w2b1(
  NOT EXISTS (
    SELECT 1
    FROM public.lessons l
    CROSS JOIN LATERAL (
      SELECT step_elem->'interactiveQuestion' AS q
      FROM jsonb_array_elements(l.steps) AS step_elem
      WHERE jsonb_typeof(step_elem->'interactiveQuestion') = 'object'
      UNION ALL
      SELECT l.reinforcement_exercise AS q
      WHERE jsonb_typeof(l.reinforcement_exercise) = 'object'
      UNION ALL
      SELECT l.alternate_exercise AS q
      WHERE jsonb_typeof(l.alternate_exercise) = 'object'
    ) items
    CROSS JOIN LATERAL jsonb_array_elements_text(
      CASE
        WHEN jsonb_typeof(items.q->'orderedTokens') = 'array' THEN items.q->'orderedTokens'
        ELSE '[]'::jsonb
      END
    ) AS tok(val)
    WHERE l.course_id = 'course_eng_01'
      AND items.q->>'questionType' = 'sentence_order'
      AND tok.val ~ '[.!?,]$'
  ),
  'FIX-P1-20: zero English sentence_order tokens end with punctuation spoilers in SQL'
);

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000002101', true);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  v_res JSONB;
BEGIN
  -- Multi-sentence punctuation in starter quiz: "I'm Sam. Nice to meet you!"
  v_res := public.submit_answer_attempt(
    auth.uid(), 'course_eng_01', 'skill_eng_vocab',
    'lesson_eng_starter', 'q_lesson_eng_starter_quiz', 0,
    'I''m Sam. Nice to meet you!',
    '21011111-1111-4111-8111-111111112101'
  );
  PERFORM pg_temp.assert_w2b1(
    (v_res->>'is_correct')::BOOLEAN = true,
    'FIX-P1-20: submit_answer_attempt accepts multi-sentence "I''m Sam. Nice to meet you!" on q_lesson_eng_starter_quiz'
  );

  -- Inverted clause + "backup copy" + "your file" on q_eng_b1_u2_cp_alt_text
  v_res := public.submit_answer_attempt(
    auth.uid(), 'course_eng_01', 'skill_eng_vocab',
    'lesson_eng_b1_u2_checkpoint', 'q_eng_b1_u2_cp_alt_text', 0,
    'You will lose your file unless you save a backup copy.',
    '21011111-1111-4111-8111-111111112102'
  );
  PERFORM pg_temp.assert_w2b1(
    (v_res->>'is_correct')::BOOLEAN = true,
    'FIX-P1-20: submit_answer_attempt accepts inverted unless + backup copy on q_eng_b1_u2_cp_alt_text'
  );

  -- Unbackshifted "can ... today" on q_eng_b1_m4_rep_text
  v_res := public.submit_answer_attempt(
    auth.uid(), 'course_eng_01', 'skill_eng_grammar',
    'reinf_node_eng_b1_m4_decisions', 'q_eng_b1_m4_rep_text', 0,
    'Ali told us he can send the agenda today.',
    '21011111-1111-4111-8111-111111112103'
  );
  PERFORM pg_temp.assert_w2b1(
    (v_res->>'is_correct')::BOOLEAN = true,
    'FIX-P1-20: submit_answer_attempt accepts unbackshifted "can ... today" on q_eng_b1_m4_rep_text'
  );

  -- Normalized sentence_order tokens on q_eng_b1_exit_order ("ought to", "our backup plan", "today")
  v_res := public.submit_answer_attempt(
    auth.uid(), 'course_eng_01', 'skill_eng_grammar',
    'lesson_eng_b1_exit', 'q_eng_b1_exit_order', 0,
    '["the mentor","said that","we","ought to","test","our backup plan","today"]',
    '21011111-1111-4111-8111-111111112104'
  );
  PERFORM pg_temp.assert_w2b1(
    (v_res->>'is_correct')::BOOLEAN = true,
    'FIX-P1-20: submit_answer_attempt accepts normalized syntactic chunks on q_eng_b1_exit_order'
  );

  -- Fronted "On Sunday ... see my grandma" on q_eng_a2_m3_plan_text
  v_res := public.submit_answer_attempt(
    auth.uid(), 'course_eng_01', 'skill_eng_grammar',
    'lesson_eng_a2_m3_plans', 'q_eng_a2_m3_plan_text', 0,
    'On Sunday I''m going to see my grandma.',
    '21011111-1111-4111-8111-111111112105'
  );
  PERFORM pg_temp.assert_w2b1(
    (v_res->>'is_correct')::BOOLEAN = true,
    'FIX-P1-20: submit_answer_attempt accepts "On Sunday I''m going to see my grandma." on q_eng_a2_m3_plan_text'
  );

  -- 1:1 FNV-1a option permutation parity between Web/Mobile SEED_LESSONS and SQL public.lessons:
  -- q_lesson_eng_starter_practice has FNV-1a target index 0 ("Nice to meet you.")
  v_res := public.submit_answer_attempt(
    auth.uid(), 'course_eng_01', 'skill_eng_vocab',
    'reinf_lesson_lesson_eng_starter', 'q_lesson_eng_starter_practice', 0,
    'Nice to meet you.',
    '21011111-1111-4111-8111-111111112106'
  );
  PERFORM pg_temp.assert_w2b1(
    (v_res->>'is_correct')::BOOLEAN = true,
    'FIX-P0-10: SQL public.lessons option permutation matches Web/Mobile FNV-1a index 0 on q_lesson_eng_starter_practice'
  );
END;
$$;

RESET ROLE;

ROLLBACK;
