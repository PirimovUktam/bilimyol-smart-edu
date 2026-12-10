-- Disposable/local PostgreSQL only, after all migrations. Every fixture rolls back.
-- Regression suite for Wave 3 · Batch W3-B1: FIX-P0-16, FIX-P0-18, FIX-P1-25, FIX-P1-45.
BEGIN;

CREATE FUNCTION pg_temp.assert_w3b1(ok BOOLEAN, label TEXT)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'ASSERT [W3-B1]: %', label;
  END IF;
END;
$$;

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-000000000901', 'w3b1-owner@example.invalid', '{}'),
  ('00000000-0000-0000-0000-000000000902', 'w3b1-other@example.invalid', '{}'),
  ('00000000-0000-0000-0000-000000000903', 'w3b1-admin@example.invalid', '{}');

SELECT set_config('bilimyol.authorized_role_change', 'true', true);
UPDATE public.profiles SET role = 'admin' WHERE id = '00000000-0000-0000-0000-000000000903';
SELECT set_config('bilimyol.authorized_role_change', 'false', true);

-- Seed AI generated_lessons (valid + fallback) and spoofed non-curated questions in public.questions
INSERT INTO public.generated_lessons (
  id, course_id, skill_id, topic, level, difficulty, title, summary, objective, steps, questions,
  generation_model, provider, generation_mode, cache_scope, expires_at, is_fallback, created_by
) VALUES
  (
    'gl_w3b1_eng',
    'course_eng_01',
    'skill_eng_vocab',
    'Travel',
    'intermediate',
    'medium',
    'AI Generated Lesson',
    'Summary',
    'Objective',
    '[{"id":"step_1","stepNumber":1,"type":"concept","title":"Intro","content":"Text"}]'::jsonb,
    '[{"id":"q_gl_w3b1_1","text":"AI Q?","options":["A","B","C","D"],"correctIndex":1,"explanation":"B is right"}]'::jsonb,
    'gemini-3.6-flash',
    'gemini',
    'lesson',
    'gemini:gemini-3.6-flash:lesson:00000000-0000-0000-0000-000000000901:course_eng_01:skill_eng_vocab:Travel:intermediate:medium',
    now() + interval '1 day',
    false,
    '00000000-0000-0000-0000-000000000901'
  ),
  (
    'gl_w3b1_fallback_poison',
    'course_eng_01',
    'skill_eng_vocab',
    'Travel',
    'intermediate',
    'medium',
    'Fallback Poison Lesson',
    'Summary',
    'Objective',
    '[]'::jsonb,
    '[{"id":"q_gl_w3b1_fb","text":"FB?","options":["A","B","C","D"],"correctIndex":0,"explanation":"A"}]'::jsonb,
    'deterministic-fallback',
    'deterministic-fallback',
    'lesson',
    NULL,
    now() + interval '1 day',
    true,
    '00000000-0000-0000-0000-000000000901'
  );

INSERT INTO public.questions (
  id, course_id, skill_id, text, options, correct_index, difficulty, explanation, is_placement
) VALUES
  ('q_ai_w3b1_spoof', 'course_eng_01', 'skill_eng_vocab', 'Spoof AI?', '["A","B","C","D"]', 0, 'easy', 'Spoof', false),
  ('q_gen_w3b1_spoof', 'course_it', 'skill_it_python', 'Spoof Gen?', '["A","B","C","D"]', 1, 'easy', 'Spoof', false),
  ('q_reinf_w3b1_spoof', 'course_logic', 'skill_logic_patterns', 'Spoof Reinf?', '["A","B","C","D"]', 2, 'easy', 'Spoof', false),
  ('q_fallback_w3b1_spoof', 'course_eng_01', 'skill_eng_vocab', 'Spoof FB?', '["A","B","C","D"]', 0, 'easy', 'Spoof', false);

-- ============================================================================
-- 1. FIX-P1-25: bilimyol_private.ai_tutor_logs & log_ai_tutor_event permissions
-- ============================================================================
SELECT pg_temp.assert_w3b1(
  to_regclass('bilimyol_private.ai_tutor_logs') IS NOT NULL,
  'FIX-P1-25: bilimyol_private.ai_tutor_logs table exists'
);
SELECT pg_temp.assert_w3b1(
  NOT has_table_privilege('anon', 'bilimyol_private.ai_tutor_logs', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'bilimyol_private.ai_tutor_logs', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'bilimyol_private.ai_tutor_logs', 'INSERT'),
  'FIX-P1-25: ai_tutor_logs is inaccessible to anon and authenticated'
);
SELECT pg_temp.assert_w3b1(
  NOT has_function_privilege('anon', 'public.log_ai_tutor_event(text,uuid,text,text,text,text,text,boolean,integer,integer,text,integer)', 'execute')
    AND NOT has_function_privilege('authenticated', 'public.log_ai_tutor_event(text,uuid,text,text,text,text,text,boolean,integer,integer,text,integer)', 'execute')
    AND has_function_privilege('service_role', 'public.log_ai_tutor_event(text,uuid,text,text,text,text,text,boolean,integer,integer,text,integer)', 'execute'),
  'FIX-P1-25: public.log_ai_tutor_event is executable only by service_role'
);

SET LOCAL ROLE service_role;
SELECT public.log_ai_tutor_event(
  'req-w3b1-test-1',
  '00000000-0000-0000-0000-000000000901',
  'generate_lesson',
  'course_eng_01',
  'skill_eng_vocab',
  'gemini',
  'gemini-3.6-flash',
  false,
  200,
  142,
  'none',
  1
);
RESET ROLE;

SELECT pg_temp.assert_w3b1(
  EXISTS (
    SELECT 1 FROM bilimyol_private.ai_tutor_logs
    WHERE request_id = 'req-w3b1-test-1'
      AND provider = 'gemini'
      AND model = 'gemini-3.6-flash'
      AND status_code = 200
      AND latency_ms = 142
  ),
  'FIX-P1-25: service_role log_ai_tutor_event persists telemetry into bilimyol_private.ai_tutor_logs'
);

-- ============================================================================
-- 2. FIX-P0-16: learner_generated_lessons excludes fallback & poisoned rows
-- ============================================================================
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000901', true);
SET LOCAL ROLE authenticated;

SELECT pg_temp.assert_w3b1(
  EXISTS (SELECT 1 FROM public.learner_generated_lessons WHERE id = 'gl_w3b1_eng')
    AND NOT EXISTS (SELECT 1 FROM public.learner_generated_lessons WHERE id = 'gl_w3b1_fallback_poison'),
  'FIX-P0-16: learner_generated_lessons excludes deterministic-fallback / is_fallback rows'
);

-- ============================================================================
-- 3. FIX-P0-18 & FIX-P1-45: ai_practice_items & submit_ai_practice_attempt
-- ============================================================================
RESET ROLE;
SELECT pg_temp.assert_w3b1(
  to_regclass('public.ai_practice_items') IS NOT NULL
    AND NOT has_table_privilege('anon', 'public.ai_practice_items', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.ai_practice_items', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.ai_practice_items', 'INSERT')
    AND NOT has_function_privilege('anon', 'public.submit_ai_practice_attempt(text,integer)', 'execute')
    AND has_function_privilege('authenticated', 'public.submit_ai_practice_attempt(text,integer)', 'execute'),
  'FIX-P0-18: ai_practice_items is service_role-only and submit_ai_practice_attempt is authenticated-only'
);

SET LOCAL ROLE service_role;
INSERT INTO public.ai_practice_items (
  id, lesson_id, user_id, course_id, skill_id, item_mode, question_body, correct_index, explanation
) VALUES (
  'ai_q_11111111-1111-4111-8111-111111111111',
  'gl_w3b1_eng',
  '00000000-0000-0000-0000-000000000901',
  'course_eng_01',
  'skill_eng_vocab',
  'lesson',
  '{"text":"Choose greeting","options":["Hello","Bye","Run","Jump"]}'::jsonb,
  0,
  'Hello is a greeting.'
);
RESET ROLE;

-- Owner submits formative practice answer (correct + wrong) -> zero official mastery/XP/streak/completion
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000901', true);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  v_ok JSONB;
  v_wrong JSONB;
BEGIN
  v_ok := public.submit_ai_practice_attempt('ai_q_11111111-1111-4111-8111-111111111111', 0);
  PERFORM pg_temp.assert_w3b1(
    (v_ok->>'is_correct')::BOOLEAN = true
      AND (v_ok->>'formative_only')::BOOLEAN = true
      AND (v_ok->>'official_xp_awarded')::INT = 0
      AND (v_ok->>'official_mastery_changed')::BOOLEAN = false
      AND v_ok->>'explanation' = 'Hello is a greeting.',
    'FIX-P0-18: submit_ai_practice_attempt grades correct answer formatively with 0 official XP/mastery'
  );

  v_wrong := public.submit_ai_practice_attempt('ai_q_11111111-1111-4111-8111-111111111111', 2);
  PERFORM pg_temp.assert_w3b1(
    (v_wrong->>'is_correct')::BOOLEAN = false
      AND (v_wrong->>'formative_only')::BOOLEAN = true
      AND (v_wrong->>'official_xp_awarded')::INT = 0,
    'FIX-P0-18: submit_ai_practice_attempt grades wrong answer formatively'
  );
END;
$$;

SELECT pg_temp.assert_w3b1(
  NOT EXISTS (SELECT 1 FROM public.answer_attempts WHERE user_id = auth.uid())
    AND NOT EXISTS (SELECT 1 FROM public.learner_skill_scores WHERE user_id = auth.uid())
    AND NOT EXISTS (SELECT 1 FROM public.lesson_progress WHERE user_id = auth.uid())
    AND NOT EXISTS (SELECT 1 FROM public.reinforcement_attempts WHERE user_id = auth.uid())
    AND NOT EXISTS (SELECT 1 FROM public.daily_learning_stats WHERE user_id = auth.uid())
    AND COALESCE((SELECT xp FROM public.gamification_profiles WHERE user_id = auth.uid()), 0) = 0
    AND COALESCE((SELECT streak_days FROM public.gamification_profiles WHERE user_id = auth.uid()), 0) = 0,
  'FIX-P0-18: formative AI practice creates zero official attempts, scores, progress, XP, or streaks'
);

-- Another user cannot submit or probe another learner's ai_practice_items
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000902', true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  BEGIN
    PERFORM public.submit_ai_practice_attempt('ai_q_11111111-1111-4111-8111-111111111111', 0);
    RAISE EXCEPTION 'ASSERT [W3-B1]: foreign user accessed another user ai_practice_item';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;
RESET ROLE;

-- ============================================================================
-- 4. FIX-P0-18: Official RPCs & Views reject generated_lessons and AI items
-- ============================================================================
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000901', true);
SET LOCAL ROLE authenticated;

DO $$
BEGIN
  -- 4a. submit_answer_attempt rejects generated_lessons lesson + question
  BEGIN
    PERFORM public.submit_answer_attempt(
      auth.uid(), 'course_eng_01', 'skill_eng_vocab',
      'gl_w3b1_eng', 'q_gl_w3b1_1', 1, 'B', 'w3b1-gl-attempt'
    );
    RAISE EXCEPTION 'ASSERT [W3-B1]: submit_answer_attempt accepted generated_lessons item';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  -- 4b. submit_answer_attempt rejects spoofed q_ai_* / q_gen_* / q_reinf_* / q_fallback_* in public.questions
  BEGIN
    PERFORM public.submit_answer_attempt(
      auth.uid(), 'course_eng_01', 'skill_eng_vocab',
      'lesson_eng_starter', 'q_ai_w3b1_spoof', 0, 'A', 'w3b1-qai-spoof'
    );
    RAISE EXCEPTION 'ASSERT [W3-B1]: submit_answer_attempt accepted q_ai_* item';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  BEGIN
    PERFORM public.submit_answer_attempt(
      auth.uid(), 'course_it', 'skill_it_python',
      'lesson_it_starter', 'q_gen_w3b1_spoof', 1, 'B', 'w3b1-qgen-spoof'
    );
    RAISE EXCEPTION 'ASSERT [W3-B1]: submit_answer_attempt accepted q_gen_* item';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  -- 4c. complete_lesson rejects generated_lessons
  BEGIN
    PERFORM public.complete_lesson('gl_w3b1_eng', 'course_eng_01');
    RAISE EXCEPTION 'ASSERT [W3-B1]: complete_lesson accepted generated_lessons';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  -- 4d. complete_reinforcement rejects reinf_lesson_<gl_id>
  BEGIN
    PERFORM public.complete_reinforcement(
      'reinf_lesson_gl_w3b1_eng', 'course_eng_01', 'skill_eng_vocab', 'q_gl_w3b1_1', 30
    );
    RAISE EXCEPTION 'ASSERT [W3-B1]: complete_reinforcement accepted generated_lessons';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
END;
$$;

SELECT pg_temp.assert_w3b1(
  NOT EXISTS (
    SELECT 1 FROM public.learner_questions
    WHERE id IN ('q_ai_w3b1_spoof', 'q_gen_w3b1_spoof', 'q_reinf_w3b1_spoof', 'q_fallback_w3b1_spoof')
  ),
  'FIX-P0-18: learner_questions excludes non-curated AI question rows'
);

-- Verify admin_questions also excludes non-curated AI question rows
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000903', true);
SET LOCAL ROLE authenticated;

SELECT pg_temp.assert_w3b1(
  NOT EXISTS (
    SELECT 1 FROM public.admin_questions
    WHERE id IN ('q_ai_w3b1_spoof', 'q_gen_w3b1_spoof', 'q_reinf_w3b1_spoof', 'q_fallback_w3b1_spoof')
  ),
  'FIX-P0-18: admin_questions excludes non-curated AI question rows'
);

-- Verify canonical curated lesson still works (no regression!)
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000902', true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE
  v_curated_res JSONB;
  v_curated_done JSONB;
BEGIN
  v_curated_res := public.submit_answer_attempt(
    auth.uid(), 'course_eng_01', 'skill_eng_vocab',
    'lesson_eng_starter', 'q_lesson_eng_starter_quiz', 0, 'I''m Sam', 'w3b1-curated-ok'
  );
  PERFORM pg_temp.assert_w3b1(
    (v_curated_res->>'is_correct')::BOOLEAN = true AND (v_curated_res->>'xp_awarded')::INT = 2,
    'FIX-P0-18: canonical curated lesson answer attempt still awards +2 XP'
  );
  v_curated_done := public.complete_lesson('lesson_eng_starter', 'course_eng_01');
  PERFORM pg_temp.assert_w3b1(
    (v_curated_done->>'completed')::BOOLEAN = true AND (v_curated_done->>'xp_awarded')::INT = 20,
    'FIX-P0-18: canonical curated complete_lesson still awards +20 XP'
  );
END;
$$;

RESET ROLE;
ROLLBACK;
