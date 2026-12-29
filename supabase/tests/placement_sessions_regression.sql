-- Run only on a disposable database. All fixtures roll back.
BEGIN;
CREATE FUNCTION pg_temp.assert_condition(value BOOLEAN, label TEXT) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF value IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERT: %', label; END IF;
END;
$$;

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-000000000501', 'placement-one@example.invalid', '{}'),
  ('00000000-0000-0000-0000-000000000502', 'placement-two@example.invalid', '{}');
SELECT pg_temp.assert_condition(NOT has_function_privilege('anon', 'public.advance_placement(text,uuid,text,integer,boolean)', 'execute'),
  'anonymous access denied');
SELECT pg_temp.assert_condition(NOT has_function_privilege('authenticated', 'public.evaluate_placement_answer(text,text,integer)', 'execute')
  AND NOT has_function_privilege('authenticated', 'public.save_placement_attempt(text,jsonb,text)', 'execute'),
  'arbitrary evaluation and incomplete finalization denied');
SELECT pg_temp.assert_condition(NOT has_schema_privilege('authenticated', 'bilimyol_private', 'USAGE'),
  'private question and answer state is inaccessible');
-- The three-difficulty ladder is the live bank for English, Logic, Math, Physics, and Turkish.
-- Computer literacy asks two questions per skill and does not publish a hard item for every skill,
-- so it is checked separately.
SELECT pg_temp.assert_condition((
  SELECT count(*) = 4 FROM (
    SELECT skill_id FROM bilimyol_private.placement_question_bank
    WHERE course_id = 'course_eng_01'
    GROUP BY skill_id HAVING count(DISTINCT difficulty) = 3
  ) english
) AND (
  SELECT count(*) = 2 FROM (
    SELECT skill_id FROM bilimyol_private.placement_question_bank
    WHERE course_id = 'course_logic'
    GROUP BY skill_id HAVING count(DISTINCT difficulty) = 3
  ) logic
) AND (
  SELECT count(*) = 16 FROM (
    SELECT skill_id FROM bilimyol_private.placement_question_bank
    WHERE course_id = 'course_math_01'
    GROUP BY skill_id HAVING count(DISTINCT difficulty) = 3
  ) math
) AND (
  SELECT count(*) = 8 FROM (
    SELECT skill_id FROM bilimyol_private.placement_question_bank
    WHERE course_id = 'course_physics_01'
    GROUP BY skill_id HAVING count(DISTINCT difficulty) = 3
  ) physics
) AND (
  SELECT count(*) = 6 FROM (
    SELECT skill_id FROM bilimyol_private.placement_question_bank
    WHERE course_id = 'course_turkish_01'
    GROUP BY skill_id HAVING count(DISTINCT difficulty) = 3
  ) turkish
) AND (
  SELECT count(*) = 36 FROM (
    SELECT course_id, skill_id FROM bilimyol_private.placement_question_bank
    WHERE course_id IN ('course_eng_01', 'course_logic', 'course_math_01', 'course_physics_01', 'course_turkish_01')
    GROUP BY course_id, skill_id HAVING count(DISTINCT difficulty) = 3
  ) covered
), 'English 4, Logic 2, Math 16, Physics 8, and Turkish 6 placement skills each have easy, medium, and hard questions');
SELECT pg_temp.assert_condition(NOT EXISTS (
  SELECT 1
  FROM public.skills s
  JOIN public.courses c ON c.id = s.course_id AND c.is_active
  WHERE s.course_id IN ('course_eng_01', 'course_logic', 'course_math_01', 'course_physics_01', 'course_turkish_01')
    AND NOT EXISTS (
      SELECT 1 FROM bilimyol_private.placement_question_bank b
      WHERE b.course_id = s.course_id AND b.skill_id = s.id
        AND b.difficulty IN ('easy', 'medium', 'hard')
      GROUP BY b.skill_id
      HAVING count(DISTINCT b.difficulty) = 3
    )
), 'every active English, Logic, Math, Physics, and Turkish skill is in the three-difficulty placement bank');
SELECT pg_temp.assert_condition(
  (SELECT count(*) = 50 AND count(DISTINCT skill_id) = 16
   FROM bilimyol_private.placement_question_bank WHERE course_id = 'course_math_01')
  AND (SELECT count(*) = 22 AND count(DISTINCT skill_id) = 11
   FROM bilimyol_private.placement_question_bank WHERE course_id = 'course_computer_literacy_01')
  AND NOT EXISTS (
    SELECT 1 FROM bilimyol_private.placement_question_bank
    WHERE course_id = 'course_computer_literacy_01'
    GROUP BY skill_id HAVING count(*) <> 2
  ),
  'math placement covers all 16 skills across all 12 modules (50 items), and computer literacy keeps two questions for each of its eleven skills');
SELECT pg_temp.assert_condition(NOT EXISTS (
  SELECT id FROM bilimyol_private.placement_question_bank GROUP BY id HAVING count(*) > 1
) AND NOT EXISTS (
  SELECT 1
  FROM bilimyol_private.placement_question_bank b
  LEFT JOIN public.skills s ON s.id = b.skill_id AND s.course_id = b.course_id
  WHERE s.id IS NULL
), 'placement questions are unique and each one belongs to a skill of the same course');
SELECT pg_temp.assert_condition(NOT EXISTS (
  SELECT 1 FROM bilimyol_private.placement_question_bank
  WHERE id IN ('q_eng_p1', 'q_it_py_01', 'q_logic_pat_01', 'q_math_alg_01')
), 'bundled seeds are excluded even if loaded after migrations');
SELECT pg_temp.assert_condition(
  (SELECT is_active = false FROM public.courses WHERE id = 'course_it')
    AND NOT EXISTS (SELECT 1 FROM public.lessons WHERE course_id = 'course_it' AND is_published)
    AND NOT EXISTS (SELECT 1 FROM public.roadmap_nodes WHERE course_id = 'course_it' AND is_active)
    AND NOT EXISTS (SELECT 1 FROM public.questions WHERE course_id = 'course_it' AND is_placement),
  'unavailable coding course and placement content stay retired'
);
SELECT pg_temp.assert_condition(NOT EXISTS (
  SELECT 1 FROM public.questions
  WHERE course_id = 'course_eng_01' AND is_placement AND id NOT LIKE 'q_eng_place_%'
), 'retired English placement questions stay out of the live bank');
DO $$
DECLARE
  history JSONB := '[{"question_id":"q_eng_place_vocab_a2","is_correct":true},
    {"question_id":"q_eng_place_grammar_a2","is_correct":true},
    {"question_id":"q_eng_place_listening_a2","is_correct":true},
    {"question_id":"q_eng_place_reading_a2","is_correct":true}]';
BEGIN
  PERFORM pg_temp.assert_condition(
    bilimyol_private.next_placement_question('course_eng_01', history) = 'q_eng_place_vocab_b2'
      AND bilimyol_private.next_placement_question('course_eng_01',
        jsonb_set(history, '{0,is_correct}', 'false'::jsonb)) = 'q_eng_place_vocab_a1',
    'English placement still raises the next vocab item after a correct A2 answer and lowers it after a wrong one');
END;
$$;

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  current_state JSONB;
  first_state JSONB;
  retry_state JSONB;
  session_id UUID;
  answer_count INT;
  last_question TEXT;
  lesson_question TEXT;
  course_id TEXT := 'course_eng_01';
  original_user UUID := '00000000-0000-0000-0000-000000000501';
  other_user UUID := '00000000-0000-0000-0000-000000000502';
BEGIN
  PERFORM set_config('request.jwt.claim.sub', original_user::TEXT, true);
  PERFORM pg_temp.assert_condition(NOT EXISTS (SELECT 1 FROM public.learner_questions WHERE is_placement),
    'a student cannot enumerate the private question bank');

  first_state := public.advance_placement(course_id);
  session_id := (first_state->>'session_id')::UUID;
  answer_count := (first_state->>'total_questions')::INT;
  last_question := first_state->'question'->>'id';
  PERFORM pg_temp.assert_condition(answer_count = 12 AND last_question LIKE 'q_eng_place_%'
    AND first_state->'result' = 'null'::jsonb
    AND NOT (first_state->'question') ?| ARRAY['correct_index', 'explanation', 'correct_option'],
    'start returns one English question without the answer key');

  BEGIN
    PERFORM public.submit_answer_attempt(original_user, course_id, first_state->'question'->>'skill_id',
      'invented-lesson', last_question, 0, 'forged');
    RAISE EXCEPTION 'ASSERT: a diagnostic question was graded as a lesson';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.advance_placement(course_id, session_id, 'unasked-question', 0);
    RAISE EXCEPTION 'ASSERT: a user selected the next question';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('request.jwt.claim.sub', other_user::TEXT, true);
  BEGIN
    PERFORM public.advance_placement(course_id, session_id, last_question, 0);
    RAISE EXCEPTION 'ASSERT: a foreign learner advanced the session';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM set_config('request.jwt.claim.sub', original_user::TEXT, true);

  current_state := public.advance_placement(course_id, session_id, last_question, 0);
  PERFORM pg_temp.assert_condition((current_state->>'question_number')::INT = 2
    AND current_state->'result' = 'null'::jsonb, 'one answer advances without revealing its grade');
  retry_state := public.advance_placement(course_id, session_id, last_question, 0);
  PERFORM pg_temp.assert_condition(retry_state = current_state AND public.advance_placement(course_id) = current_state,
    'replayed requests and reloads do not advance twice');
  BEGIN
    PERFORM public.advance_placement(course_id, session_id, last_question, 1);
    RAISE EXCEPTION 'ASSERT: a committed choice was changed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM pg_temp.assert_condition(NOT EXISTS (SELECT 1 FROM public.placement_attempts WHERE user_id = original_user),
    'partial sessions have no published assessment');

  FOR i IN 2..answer_count LOOP
    last_question := current_state->'question'->>'id';
    current_state := public.advance_placement(course_id, session_id, last_question, 0);
  END LOOP;
  PERFORM pg_temp.assert_condition(current_state->'question' = 'null'::jsonb
    AND jsonb_array_length(current_state->'result'->'answers') = answer_count
    AND (current_state->'result'->'answers'->0) ? 'correct_option', 'review is delivered after the final answer');
  PERFORM pg_temp.assert_condition(NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(current_state->'result'->'answers') answer
    WHERE answer->>'question_id' NOT LIKE 'q_eng_place_%'
  ), 'English diagnostic scores only the live placement bank');
  retry_state := public.advance_placement(course_id, session_id, last_question, 0);
  PERFORM pg_temp.assert_condition(retry_state = current_state
    AND public.advance_placement(course_id, p_restart => true) = current_state,
    'finalization is idempotent and cannot be restarted the same day');
  PERFORM pg_temp.assert_condition((SELECT count(*) FROM public.placement_attempts WHERE user_id = original_user) = 1
    AND (SELECT count(*) FROM public.placement_answers WHERE user_id = original_user) = answer_count,
    'one authoritative assessment and its complete answer set are persisted');
  PERFORM pg_temp.assert_condition((SELECT count(*) FROM public.learner_skill_scores
      WHERE user_id = original_user AND learner_skill_scores.course_id = 'course_eng_01') = 4,
    'diagnostic result persists all four course skill scores for the roadmap');
END;
$$;
DO $$
DECLARE
  current_state JSONB;
  session_id UUID;
  last_question TEXT;
  answer_count INT;
  covered_skills TEXT[];
  learner UUID := '00000000-0000-0000-0000-000000000502';
BEGIN
  PERFORM set_config('request.jwt.claim.sub', learner::TEXT, true);
  current_state := public.advance_placement('course_turkish_01');
  session_id := (current_state->>'session_id')::UUID;
  answer_count := (current_state->>'total_questions')::INT;
  PERFORM pg_temp.assert_condition(answer_count = 12 AND current_state->'question'->>'id' LIKE 'q_tr_place_%'
    AND current_state->'result' = 'null'::jsonb
    AND NOT (current_state->'question') ?| ARRAY['correct_index', 'explanation', 'correct_option'],
    'Turkish placement starts with twelve questions, two for each of the six skills, and hides the answer key');

  FOR i IN 1..answer_count LOOP
    last_question := current_state->'question'->>'id';
    current_state := public.advance_placement('course_turkish_01', session_id, last_question, 0);
  END LOOP;

  SELECT array_agg(DISTINCT answer->>'skill_id' ORDER BY answer->>'skill_id')
    INTO covered_skills
  FROM jsonb_array_elements(current_state->'result'->'answers') answer;
  PERFORM pg_temp.assert_condition(current_state->'question' = 'null'::jsonb
    AND jsonb_array_length(current_state->'result'->'answers') = 12
    AND covered_skills = ARRAY[
      'skill_tr_grammar', 'skill_tr_listening', 'skill_tr_reading',
      'skill_tr_speaking', 'skill_tr_vocab', 'skill_tr_writing'
    ],
    'Turkish placement asks every Turkish skill and reviews all twelve answers');
  PERFORM pg_temp.assert_condition((SELECT count(*) FROM public.learner_skill_scores
      WHERE user_id = learner AND learner_skill_scores.course_id = 'course_turkish_01') = 6,
    'Turkish diagnostic result persists all six course skill scores');
END;
$$;
RESET ROLE;
ROLLBACK;
