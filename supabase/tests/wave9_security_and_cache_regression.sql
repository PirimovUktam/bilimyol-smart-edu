-- Wave 9 security & cache regression suite.
-- Run only on a disposable/local database after all migrations. Every fixture rolls back.
BEGIN;

CREATE FUNCTION pg_temp.assert_true(value BOOLEAN, label TEXT)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF value IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'ASSERT: %', label;
  END IF;
END;
$$;

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-000000000951', 'wave9-rl@example.invalid', '{"first_name":"RateLimit"}'),
  ('00000000-0000-0000-0000-000000000952', 'wave9-fb@example.invalid', '{"first_name":"Feedback"}');

-- ------------------------------------------------------------------------------
-- 1. issue_question_variant rate limit raises SQLSTATE 54000 ('rate_limited') on 31st call
-- ------------------------------------------------------------------------------
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000951', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  v_i INT;
  v_res JSONB;
  v_rate_limited BOOLEAN := false;
BEGIN
  FOR v_i IN 1..30 LOOP
    v_res := public.issue_question_variant(
      'lesson_math_starter',
      'q_pilot_lesson_math_starter_1',
      'wave9_rl_' || v_i::TEXT
    );
    PERFORM pg_temp.assert_true(
      v_res->>'status' = 'not_needed',
      'issue_question_variant call ' || v_i::TEXT || ' succeeds below 30/min threshold'
    );
  END LOOP;

  BEGIN
    PERFORM public.issue_question_variant(
      'lesson_math_starter',
      'q_pilot_lesson_math_starter_1',
      'wave9_rl_31'
    );
  EXCEPTION WHEN SQLSTATE '54000' THEN
    IF SQLERRM = 'rate_limited' THEN
      v_rate_limited := true;
    END IF;
  END;

  PERFORM pg_temp.assert_true(
    v_rate_limited,
    '31st issue_question_variant call within 1 minute raises SQLSTATE 54000 rate_limited'
  );
END;
$$;

RESET ROLE;

-- ------------------------------------------------------------------------------
-- 2. learner_generated_lessons exposes language column with security_barrier = true
-- ------------------------------------------------------------------------------
SELECT pg_temp.assert_true(
  EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'learner_generated_lessons'
      AND column_name = 'language'
  ),
  'public.learner_generated_lessons exposes language column'
);

SELECT pg_temp.assert_true(
  EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'learner_generated_lessons'
      AND 'security_barrier=true' = ANY(COALESCE(c.reloptions, ARRAY[]::text[]))
  ),
  'public.learner_generated_lessons retains security_barrier=true'
);

SELECT pg_temp.assert_true(
  NOT has_table_privilege('anon', 'public.learner_generated_lessons', 'SELECT')
  AND has_table_privilege('authenticated', 'public.learner_generated_lessons', 'SELECT'),
  'public.learner_generated_lessons grants SELECT to authenticated and revokes anon'
);

INSERT INTO public.generated_lessons (
  id, course_id, skill_id, topic, level, difficulty, language,
  title, summary, objective, steps, questions, generation_model
) VALUES (
  'gen_wave9_lang_view_test',
  'course_eng_01',
  'skill_eng_vocab',
  'Wave 9 Topic',
  'intermediate',
  'medium',
  'en',
  'Wave 9 English Lesson',
  'Summary',
  'Objective',
  '[{"id":"s1","interactiveQuestion":{"id":"q1","correctIndex":0,"explanation":"secret"}}]'::jsonb,
  '[{"id":"q1","options":["a","b"],"correct_index":0,"explanation":"secret"}]'::jsonb,
  'gemini-3.6-flash'
);

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000952', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SET LOCAL ROLE authenticated;

SELECT pg_temp.assert_true(
  (
    SELECT language = 'en'
      AND steps::text !~ 'correctIndex|secret'
      AND questions::text !~ 'correct_index|secret'
    FROM public.learner_generated_lessons
    WHERE id = 'gen_wave9_lang_view_test'
  ),
  'authenticated learner reads language column from learner_generated_lessons with answer keys stripped'
);

-- ------------------------------------------------------------------------------
-- 3. get_mistake_feedback returns feedback for active learner and NULL when suspended
-- ------------------------------------------------------------------------------
SELECT public.submit_answer_attempt(
  auth.uid(),
  'course_math_01',
  'skill_math_addition',
  'lesson_math_starter',
  'q_pilot_lesson_math_starter_1',
  1,
  'untrusted text',
  'wave9-mistake-fixture'
);

SELECT pg_temp.assert_true(
  public.get_mistake_feedback('course_math_01', 'skill_math_addition', 'q_pilot_lesson_math_starter_1')->>'correctOption' = '7',
  'active learner receives authoritative feedback from get_mistake_feedback'
);

RESET ROLE;

UPDATE public.profiles
SET account_status = 'suspended'
WHERE id = '00000000-0000-0000-0000-000000000952';

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000952', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SET LOCAL ROLE authenticated;

SELECT pg_temp.assert_true(
  public.get_mistake_feedback('course_math_01', 'skill_math_addition', 'q_pilot_lesson_math_starter_1') IS NULL,
  'suspended learner receives NULL from get_mistake_feedback'
);

RESET ROLE;
ROLLBACK;
