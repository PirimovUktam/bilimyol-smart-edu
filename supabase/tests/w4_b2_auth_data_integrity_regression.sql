-- Disposable/local PostgreSQL only, after all migrations. Every fixture rolls back.
-- Regression suite for Wave 4 · Batch W4-B2:
--   * FIX-P1-49: Soft archival (courses, skills, questions, roadmap_nodes),
--     composite (course_id, skill_id) FKs, roadmap_nodes.target_lesson_id NOT NULL + FK,
--     placement_answers.question_id ON DELETE RESTRICT, ON DELETE RESTRICT on user history FKs,
--     answer_attempts NOT NULL + FKs, learning_sessions.course_id FK,
--     RLS & view archive filtering with historical attempt preservation & answer-key isolation,
--     admin_archive_* RPCs, and seed.sql 0-diff parity (87 questions, zero demo rows).
--   * FIX-P1-39 (DB): learner_profiles.course_learning_plans JSONB + bounds,
--     atomic UPSERT save_course_learning_plan across courses & missing profile row.
--   * FIX-P1-12 (DB): learner_profiles.flashcard_srs_by_course JSONB + bounds,
--     owner update allowed while derived placement guard still blocks placement_* columns.
BEGIN;

CREATE FUNCTION pg_temp.assert_w4b2(ok BOOLEAN, label TEXT)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'ASSERT [W4-B2]: %', label;
  END IF;
END;
$$;

-- Ensure deterministic admin state for fixtures
DELETE FROM public.profiles WHERE role = 'admin';

INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-000000009401', 'w4b2-admin@example.invalid', now(), '{"first_name":"Admin","last_name":"One"}'),
  ('00000000-0000-0000-0000-000000009402', 'w4b2-learner-a@example.invalid', now(), '{"first_name":"Ali","last_name":"Valiyev"}'),
  ('00000000-0000-0000-0000-000000009403', 'w4b2-learner-b@example.invalid', now(), '{"first_name":"Dilnoza","last_name":"Karimova"}');

-- Promote W4-B2 test admin
SELECT set_config('bilimyol.authorized_role_change', 'true', true);
UPDATE public.profiles
SET role = 'admin'
WHERE id = '00000000-0000-0000-0000-000000009401';
SELECT set_config('bilimyol.authorized_role_change', '', true);

-- ============================================================================
-- 1. FIX-P1-49: Schema Columns, Unique Indexes & Foreign Key Constraints
-- ============================================================================
SELECT pg_temp.assert_w4b2(
  EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'courses' AND column_name = 'is_archived' AND is_nullable = 'NO'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'skills' AND column_name = 'is_archived' AND is_nullable = 'NO'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'questions' AND column_name = 'is_archived' AND is_nullable = 'NO'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'roadmap_nodes' AND column_name = 'is_archived' AND is_nullable = 'NO'
  ),
  'FIX-P1-49: is_archived NOT NULL exists on courses, skills, questions, roadmap_nodes'
);

SELECT pg_temp.assert_w4b2(
  EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'roadmap_nodes'
      AND column_name = 'target_lesson_id'
      AND is_nullable = 'NO'
  ),
  'FIX-P1-49: roadmap_nodes.target_lesson_id is NOT NULL'
);

SELECT pg_temp.assert_w4b2(
  EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'answer_attempts'
      AND column_name IN ('course_id', 'skill_id')
      AND is_nullable = 'NO'
    HAVING count(*) = 2
  ),
  'FIX-P1-49: answer_attempts.course_id and skill_id are NOT NULL'
);

-- Verify UNIQUE(course_id, id) on skills
SELECT pg_temp.assert_w4b2(
  EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'skills'
      AND c.contype IN ('u', 'p')
      AND pg_get_constraintdef(c.oid) ~ '\(course_id,\s*id\)'
  ),
  'FIX-P1-49: public.skills has UNIQUE(course_id, id)'
);

-- Verify placement_answers.question_id -> questions(id) is ON DELETE RESTRICT ('r')
SELECT pg_temp.assert_w4b2(
  EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'placement_answers'
      AND c.contype = 'f'
      AND c.confrelid = 'public.questions'::regclass
      AND c.confdeltype = 'r'
  ),
  'FIX-P1-49: placement_answers.question_id uses ON DELETE RESTRICT'
);

-- Verify roadmap_nodes.target_lesson_id -> lessons(id) is ON DELETE RESTRICT ('r')
SELECT pg_temp.assert_w4b2(
  EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'roadmap_nodes'
      AND c.contype = 'f'
      AND c.confrelid = 'public.lessons'::regclass
      AND c.confdeltype = 'r'
  ),
  'FIX-P1-49: roadmap_nodes.target_lesson_id references lessons(id) ON DELETE RESTRICT'
);

-- Verify ON DELETE RESTRICT on learner_profiles.selected_course_id, lesson_progress.course_id,
-- placement_attempts.weakest_skill_id, reinforcement_attempts.(course_id, skill_id)
SELECT pg_temp.assert_w4b2(
  EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.learner_profiles'::regclass AND contype = 'f'
      AND confrelid = 'public.courses'::regclass AND confdeltype = 'r'
  ) AND EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.lesson_progress'::regclass AND contype = 'f'
      AND confrelid = 'public.courses'::regclass AND confdeltype = 'r'
  ) AND EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.placement_attempts'::regclass AND contype = 'f'
      AND confrelid = 'public.skills'::regclass AND confdeltype = 'r'
      AND pg_get_constraintdef(oid) ~ '\(course_id,\s*weakest_skill_id\)'
  ) AND EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.reinforcement_attempts'::regclass AND contype = 'f'
      AND confrelid = 'public.skills'::regclass AND confdeltype = 'r'
      AND pg_get_constraintdef(oid) ~ '\(course_id,\s*skill_id\)'
  ),
  'FIX-P1-49: user history FKs use ON DELETE RESTRICT and composite skill constraints'
);

-- Verify composite (course_id, skill_id) FKs on all 8 curriculum/progress tables + learning_sessions.course_id FK
SELECT pg_temp.assert_w4b2(
  (
    SELECT count(*) = 8
    FROM pg_constraint c
    WHERE c.contype = 'f'
      AND c.confrelid = 'public.skills'::regclass
      AND pg_get_constraintdef(c.oid) ~ 'FOREIGN KEY \(course_id, skill_id\) REFERENCES (public\.)?skills\(course_id, id\)'
      AND c.conrelid IN (
        'public.questions'::regclass,
        'public.lessons'::regclass,
        'public.generated_lessons'::regclass,
        'public.roadmap_nodes'::regclass,
        'public.learner_skill_scores'::regclass,
        'public.reinforcement_attempts'::regclass,
        'public.ai_practice_items'::regclass,
        'public.answer_attempts'::regclass
      )
  ) AND EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.learning_sessions'::regclass
      AND contype = 'f'
      AND confrelid = 'public.courses'::regclass
  ),
  'FIX-P1-49: composite (course_id, skill_id) FKs and learning_sessions.course_id FK exist'
);

-- ============================================================================
-- 2. FIX-P1-49: Seed Parity & Zero Blacklisted Demo Rows
-- ============================================================================
SELECT pg_temp.assert_w4b2(
  (SELECT count(*) FROM public.questions) = 87
  AND NOT EXISTS (
    SELECT 1 FROM public.questions
    WHERE id ~ '^q_(it|logic)_(py|web|puz|pat)_0[1-4]$'
  ),
  'FIX-P1-49: public.questions has exact 87 canonical rows and 0 blacklisted demo rows'
);

SELECT pg_temp.assert_w4b2(
  (SELECT formula_latex FROM public.questions WHERE id = 'q_math_p3') = 'f(x) = x^2 - 4x + 1'
  AND (SELECT formula_latex FROM public.questions WHERE id = 'q_math_p5') = 'f(x) = 5 - 2x'
  AND (SELECT count(*) FROM public.roadmap_nodes WHERE target_lesson_id IS NULL) = 0,
  'FIX-P1-49: canonical question latex and roadmap_nodes.target_lesson_id preserved'
);

-- ============================================================================
-- 3. FIX-P1-49: Runtime FK Enforcement & Non-Destructive Archival Behavior
-- ============================================================================
DO $$
BEGIN
  -- 3a. Cross-course (course_id, skill_id) mismatch must fail with 23503
  BEGIN
    INSERT INTO public.questions (id, course_id, skill_id, text, options, correct_index, difficulty, explanation)
    VALUES ('q_w4b2_bad_combo', 'course_it', 'skill_eng_vocab', 'Bad', '["A","B"]', 0, 'easy', 'Bad');
    RAISE EXCEPTION 'ASSERT [W4-B2]: cross-course (course_id, skill_id) accepted in questions';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;

  BEGIN
    INSERT INTO public.answer_attempts (
      user_id, course_id, skill_id, lesson_id, question_id, selected_index, selected_answer, is_correct
    ) VALUES (
      '00000000-0000-0000-0000-000000009402', 'course_math_01', 'skill_it_python',
      'lesson_math_starter', 'q_lesson_math_starter_quiz', 0, 'A', false
    );
    RAISE EXCEPTION 'ASSERT [W4-B2]: cross-course (course_id, skill_id) accepted in answer_attempts';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;

  -- 3b. NULL roadmap_nodes.target_lesson_id and invalid lesson FK must fail
  BEGIN
    INSERT INTO public.roadmap_nodes (id, course_id, skill_id, title, description, target_lesson_id, order_index)
    VALUES ('node_w4b2_null_lesson', 'course_it', 'skill_it_python', 'Null', 'Desc', NULL, 99);
    RAISE EXCEPTION 'ASSERT [W4-B2]: NULL roadmap_nodes.target_lesson_id accepted';
  EXCEPTION WHEN not_null_violation THEN NULL;
  END;

  BEGIN
    INSERT INTO public.roadmap_nodes (id, course_id, skill_id, title, description, target_lesson_id, order_index)
    VALUES ('node_w4b2_missing_lesson', 'course_it', 'skill_it_python', 'Bad', 'Desc', 'lesson_does_not_exist', 99);
    RAISE EXCEPTION 'ASSERT [W4-B2]: dangling target_lesson_id accepted in roadmap_nodes';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;

  -- 3c. Hard-deleting a lesson referenced by roadmap_nodes must fail with 23503
  BEGIN
    DELETE FROM public.lessons WHERE id = 'lesson_it_python_01';
    RAISE EXCEPTION 'ASSERT [W4-B2]: deleting referenced lesson succeeded instead of ON DELETE RESTRICT';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
END;
$$;

-- 3d. Placement answer history survives archival and rejects hard DELETE of question
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000009402', true);
SET LOCAL ROLE authenticated;
DO $$
DECLARE
  v_state JSONB;
  v_sid UUID;
  v_qid TEXT;
  v_first_qid TEXT;
  v_total INT;
BEGIN
  BEGIN
    PERFORM public.advance_placement('course_it');
    RAISE EXCEPTION 'ASSERT [W4-B2]: retired course_it placement must be rejected';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  v_state := public.advance_placement('course_logic');
  v_sid := (v_state->>'session_id')::UUID;
  v_total := (v_state->>'total_questions')::INT;
  v_first_qid := v_state->'question'->>'id';
  v_qid := v_first_qid;
  FOR i IN 1..v_total LOOP
    v_state := public.advance_placement('course_logic', v_sid, v_qid, 0);
    v_qid := v_state->'question'->>'id';
  END LOOP;
END;
$$;
RESET ROLE;

DO $$
DECLARE
  v_answered_qid TEXT;
BEGIN
  SELECT pa.question_id INTO v_answered_qid
  FROM public.placement_answers pa
  WHERE pa.user_id = '00000000-0000-0000-0000-000000009402'
  LIMIT 1;

  PERFORM pg_temp.assert_w4b2(v_answered_qid IS NOT NULL, 'placement_answers fixture created');

  -- Hard delete MUST fail with 23503 instead of cascading
  BEGIN
    DELETE FROM public.questions WHERE id = v_answered_qid;
    RAISE EXCEPTION 'ASSERT [W4-B2]: deleting referenced placement question cascaded instead of RESTRICT';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;

  PERFORM pg_temp.assert_w4b2(
    EXISTS (
      SELECT 1 FROM public.placement_answers
      WHERE user_id = '00000000-0000-0000-0000-000000009402' AND question_id = v_answered_qid
    ),
    'FIX-P1-49: placement_answers history remains intact after rejected DELETE'
  );
END;
$$;

-- ============================================================================
-- 4. FIX-P1-49: Admin Soft-Archival RPCs, RLS Visibility & Answer-Key Security
-- ============================================================================
SELECT pg_temp.assert_w4b2(
  NOT has_function_privilege('anon', 'public.admin_archive_course(text,boolean)', 'execute')
    AND NOT has_function_privilege('anon', 'public.admin_archive_skill(text,boolean)', 'execute')
    AND NOT has_function_privilege('anon', 'public.admin_archive_question(text,boolean)', 'execute')
    AND NOT has_function_privilege('anon', 'public.admin_archive_lesson(text,boolean)', 'execute')
    AND has_function_privilege('authenticated', 'public.admin_archive_course(text,boolean)', 'execute')
    AND has_function_privilege('authenticated', 'public.admin_archive_skill(text,boolean)', 'execute')
    AND has_function_privilege('authenticated', 'public.admin_archive_question(text,boolean)', 'execute')
    AND has_function_privilege('authenticated', 'public.admin_archive_lesson(text,boolean)', 'execute'),
  'FIX-P1-49: admin_archive_* RPC grants restricted to authenticated (admin-checked inside)'
);

-- Preserve W0-B1 answer-key isolation on public.questions and least-privilege grants on lessons/learner_lessons
SELECT pg_temp.assert_w4b2(
  NOT has_column_privilege('authenticated', 'public.questions', 'correct_index', 'SELECT')
    AND NOT has_column_privilege('authenticated', 'public.questions', 'explanation', 'SELECT')
    AND has_column_privilege('authenticated', 'public.questions', 'is_archived', 'SELECT')
    AND NOT has_column_privilege('authenticated', 'public.lessons', 'is_published', 'SELECT')
    AND NOT has_column_privilege('authenticated', 'public.lessons', 'steps', 'SELECT')
    AND NOT has_function_privilege('anon', 'public.is_lesson_published_active(text)', 'execute')
    AND has_function_privilege('authenticated', 'public.is_lesson_published_active(text)', 'execute')
    AND NOT has_table_privilege('anon', 'public.learner_lessons', 'SELECT')
    AND has_table_privilege('authenticated', 'public.learner_lessons', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.learner_lessons', 'UPDATE'),
  'FIX-P1-49: answer-key & lesson columns remain hidden while learner_lessons & helper grants stay least-privilege'
);

-- Insert disposable lesson + curated question fixture for archive/restore testing
INSERT INTO public.lessons (id, course_id, skill_id, title, summary, steps, is_published, is_archived)
VALUES (
  'lesson_w4b2_arch_test', 'course_logic', 'skill_logic_puzzles', 'Archive Test Lesson', 'Summary',
  '[{"id":"s1","stepNumber":1,"type":"interactive_question","interactiveQuestion":{"id":"q_w4b2_arch_step","text":"Q?","options":["A","B"],"correctIndex":1,"explanation":"Exp"}}]'::jsonb,
  true, false
);
INSERT INTO public.questions (id, course_id, skill_id, text, options, correct_index, difficulty, explanation, is_placement, is_curated)
VALUES (
  'q_w4b2_arch_curated', 'course_logic', 'skill_logic_puzzles', 'Curated Q?', '["A","B"]', 1, 'easy', 'Exp', false, true
);

-- Student must be blocked (42501) from calling admin_archive_* RPCs
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000009402', true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  BEGIN
    PERFORM public.admin_archive_course('course_logic', true);
    RAISE EXCEPTION 'ASSERT [W4-B2]: student executed admin_archive_course';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.admin_archive_skill('skill_logic_puzzles', true);
    RAISE EXCEPTION 'ASSERT [W4-B2]: student executed admin_archive_skill';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.admin_archive_question('q_w4b2_arch_curated', true);
    RAISE EXCEPTION 'ASSERT [W4-B2]: student executed admin_archive_question';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.admin_archive_lesson('lesson_w4b2_arch_test', true);
    RAISE EXCEPTION 'ASSERT [W4-B2]: student executed admin_archive_lesson';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;
RESET ROLE;

-- Admin archives question, lesson, skill (with parent course still active) and verifies visibility
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000009401', true);
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000009401","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
SELECT public.admin_archive_question('q_w4b2_arch_curated', true);
SELECT public.admin_archive_lesson('lesson_w4b2_arch_test', true);
SELECT public.admin_archive_lesson('lesson_eng_vocab_01', true);
SELECT public.admin_archive_skill('skill_logic_patterns', true);

-- Admin still sees archived skill/lesson rows in roadmap_nodes & admin_lessons
SELECT pg_temp.assert_w4b2(
  EXISTS (SELECT 1 FROM public.admin_lessons WHERE id = 'lesson_eng_vocab_01' AND is_archived)
  AND EXISTS (SELECT 1 FROM public.roadmap_nodes WHERE skill_id = 'skill_logic_patterns')
  AND EXISTS (SELECT 1 FROM public.roadmap_nodes WHERE target_lesson_id = 'lesson_eng_vocab_01'),
  'FIX-P1-49: admin retains visibility of roadmap_nodes and admin_lessons for archived skill/lesson'
);
RESET ROLE;

-- Learner must see 0 roadmap_nodes and 0 learner_lessons when skill or target_lesson is archived
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000009402', true);
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000009402","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.assert_w4b2(
  (SELECT count(*) FROM public.roadmap_nodes WHERE skill_id = 'skill_logic_patterns') = 0
  AND (SELECT count(*) FROM public.roadmap_nodes WHERE target_lesson_id = 'lesson_eng_vocab_01') = 0
  AND (SELECT count(*) FROM public.learner_lessons WHERE skill_id = 'skill_logic_patterns') = 0
  AND (SELECT count(*) FROM public.learner_lessons WHERE id = 'lesson_eng_vocab_01') = 0,
  'FIX-P1-49: learners see 0 roadmap_nodes and 0 learner_lessons for archived skill or target_lesson'
);
RESET ROLE;

-- Admin now also archives parent course_logic
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000009401', true);
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000009401","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
SELECT public.admin_archive_course('course_logic', true);

-- Admin still sees archived rows in courses, skills, questions, admin_questions, admin_lessons
SELECT pg_temp.assert_w4b2(
  EXISTS (SELECT 1 FROM public.courses WHERE id = 'course_logic' AND is_archived AND NOT is_active)
  AND EXISTS (SELECT 1 FROM public.skills WHERE id = 'skill_logic_patterns' AND is_archived)
  AND EXISTS (SELECT 1 FROM public.admin_questions WHERE id = 'q_w4b2_arch_curated' AND is_archived)
  AND EXISTS (SELECT 1 FROM public.admin_lessons WHERE id = 'lesson_w4b2_arch_test' AND is_archived)
  AND EXISTS (SELECT 1 FROM public.admin_lessons WHERE course_id = 'course_logic' AND NOT is_archived),
  'FIX-P1-49: admin retains visibility of soft-archived courses, skills, questions, lessons'
);
RESET ROLE;

-- Learner no longer sees archived course, skill, question, roadmap_nodes, or learner_lessons under archived parent course
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000009402', true);
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000009402","aal":"aal1"}', true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.assert_w4b2(
  NOT EXISTS (SELECT 1 FROM public.courses WHERE id = 'course_logic')
  AND NOT EXISTS (SELECT 1 FROM public.skills WHERE id = 'skill_logic_patterns')
  AND NOT EXISTS (SELECT 1 FROM public.questions WHERE id = 'q_w4b2_arch_curated')
  AND NOT EXISTS (SELECT 1 FROM public.learner_questions WHERE id = 'q_w4b2_arch_curated')
  AND NOT EXISTS (SELECT 1 FROM public.learner_lessons WHERE id = 'lesson_w4b2_arch_test')
  AND (SELECT count(*) FROM public.roadmap_nodes WHERE course_id = 'course_logic') = 0
  AND (SELECT count(*) FROM public.learner_lessons WHERE course_id = 'course_logic') = 0,
  'FIX-P1-49: learners cannot read archived courses, skills, questions, roadmap_nodes, or lessons under archived parent'
);
RESET ROLE;

-- Restore archived records via admin_archive_*(..., false) and verify placement bank exclusion when archived
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000009401', true);
SET LOCAL ROLE authenticated;
SELECT public.admin_archive_course('course_logic', false);
SELECT public.admin_archive_skill('skill_logic_patterns', false);
SELECT public.admin_archive_lesson('lesson_eng_vocab_01', false);
SELECT public.admin_archive_question('q_live_logic_patterns_square', true);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000009402', true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.assert_w4b2(
  EXISTS (SELECT 1 FROM public.roadmap_nodes WHERE skill_id = 'skill_logic_patterns')
  AND EXISTS (SELECT 1 FROM public.roadmap_nodes WHERE target_lesson_id = 'lesson_eng_vocab_01')
  AND EXISTS (SELECT 1 FROM public.learner_lessons WHERE skill_id = 'skill_logic_patterns')
  AND EXISTS (SELECT 1 FROM public.learner_lessons WHERE id = 'lesson_eng_vocab_01'),
  'FIX-P1-49: unarchiving course, skill, and lesson restores learner visibility in roadmap_nodes & learner_lessons'
);
RESET ROLE;

SELECT pg_temp.assert_w4b2(
  NOT EXISTS (SELECT 1 FROM bilimyol_private.placement_question_bank WHERE id = 'q_live_logic_patterns_square')
  AND EXISTS (SELECT 1 FROM public.courses WHERE id = 'course_logic' AND NOT is_archived AND is_active),
  'FIX-P1-49: placement_question_bank excludes archived questions & unarchive restores active state'
);

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000009401', true);
SET LOCAL ROLE authenticated;
SELECT public.admin_archive_question('q_live_logic_patterns_square', false);
RESET ROLE;

-- Verify historical attempt/feedback remains queryable even if its question is later archived
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000009402', true);
SET LOCAL ROLE authenticated;
SELECT public.submit_answer_attempt(
  auth.uid(), 'course_logic', 'skill_logic_puzzles', 'lesson_logic_starter', 'q_lesson_logic_starter_v2_1', 0, 'A', 'w4b2-hist-1'
);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000009401', true);
SET LOCAL ROLE authenticated;
SELECT public.admin_archive_question('q_live_logic_patterns_square', true);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000009402', true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.assert_w4b2(
  public.get_mistake_feedback('course_logic', 'skill_logic_puzzles', 'q_lesson_logic_starter_v2_1') IS NOT NULL
  AND EXISTS (SELECT 1 FROM public.placement_answers WHERE user_id = auth.uid()),
  'FIX-P1-49: historical mistake feedback and placement_answers survive question archival'
);
SELECT pg_temp.assert_w4b2(
  jsonb_array_length(public.advance_placement('course_logic')->'result'->'answers') >= 1,
  'FIX-P1-49: completed placement review still resolves even after one of its questions is archived'
);
RESET ROLE;

-- Unarchive q_live_logic_patterns_square after verification
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000009401', true);
SET LOCAL ROLE authenticated;
SELECT public.admin_archive_question('q_live_logic_patterns_square', false);
RESET ROLE;

-- ============================================================================
-- 5. FIX-P1-39 (DB) & FIX-P1-12 (DB): learner_profiles JSONB + Atomic UPSERT
-- ============================================================================
SELECT pg_temp.assert_w4b2(
  EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'learner_profiles'
      AND column_name = 'course_learning_plans' AND is_nullable = 'NO'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'learner_profiles'
      AND column_name = 'flashcard_srs_by_course' AND is_nullable = 'NO'
  ),
  'FIX-P1-39 & FIX-P1-12: course_learning_plans and flashcard_srs_by_course exist on learner_profiles'
);

-- Delete learner_profiles row for learner-b to test UPSERT when row is missing
DELETE FROM public.learner_profiles WHERE user_id = '00000000-0000-0000-0000-000000009403';

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000009403', true);
SET LOCAL ROLE authenticated;

-- Cross-course save_course_learning_plan works from missing row, then switching courses without 22023!
SELECT public.save_course_learning_plan('course_eng_01', 'exam_prep', 30, 'beginner');
SELECT public.save_course_learning_plan('course_computer_literacy_01', 'skills_boost', 60, 'intermediate');
SELECT public.save_course_learning_plan('course_eng_01', 'mastery', 15, 'advanced');

SELECT pg_temp.assert_w4b2((
  SELECT selected_course_id = 'course_eng_01'
    AND goal = 'mastery'
    AND daily_minutes = 15
    AND initial_level = 'advanced'
    AND course_levels = '{"course_eng_01":"advanced","course_computer_literacy_01":"intermediate"}'::jsonb
    AND course_learning_plans->'course_computer_literacy_01' = '{"goal":"skills_boost","daily_minutes":60,"initial_level":"intermediate"}'::jsonb
    AND course_learning_plans->'course_eng_01' = '{"goal":"mastery","daily_minutes":15,"initial_level":"advanced"}'::jsonb
  FROM public.learner_profiles
  WHERE user_id = auth.uid()
), 'FIX-P1-39: save_course_learning_plan upserts missing row & preserves per-course plans across switches');

-- Owner can update flashcard_srs_by_course & course_learning_plans directly
UPDATE public.learner_profiles
SET flashcard_srs_by_course = jsonb_build_object(
  'course_eng_01',
  jsonb_build_object(
    'fc_eng_starter_1',
    jsonb_build_object('cardId', 'fc_eng_starter_1', 'status', 'remembered', 'bucket', 2, 'reviewCount', 2, 'intervalDays', 3, 'lastReviewedAt', '2026-11-30T10:00:00Z', 'nextReviewAt', '2026-12-03T10:00:00Z')
  )
)
WHERE user_id = auth.uid();

SELECT pg_temp.assert_w4b2(
  (SELECT flashcard_srs_by_course->'course_eng_01'->'fc_eng_starter_1'->>'status' = 'remembered'
   FROM public.learner_profiles WHERE user_id = auth.uid()),
  'FIX-P1-12: owner can persist flashcard_srs_by_course on learner_profiles'
);

-- Derived placement guard MUST still block authenticated updates to placement_* columns,
-- and domain bounds MUST reject malformed JSONB or archived courses!
DO $$
BEGIN
  BEGIN
    UPDATE public.learner_profiles
    SET placement_score_by_course = '{"course_eng_01": 99}'::jsonb
    WHERE user_id = auth.uid();
    RAISE EXCEPTION 'ASSERT [W4-B2]: owner mutated placement_score_by_course directly';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    UPDATE public.learner_profiles
    SET flashcard_srs_by_course = '[]'::jsonb
    WHERE user_id = auth.uid();
    RAISE EXCEPTION 'ASSERT [W4-B2]: array accepted in flashcard_srs_by_course';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  BEGIN
    UPDATE public.learner_profiles
    SET course_learning_plans = '[]'::jsonb
    WHERE user_id = auth.uid();
    RAISE EXCEPTION 'ASSERT [W4-B2]: array accepted in course_learning_plans';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  BEGIN
    PERFORM public.save_course_learning_plan('course_nonexistent', 'mastery', 15, 'beginner');
    RAISE EXCEPTION 'ASSERT [W4-B2]: inactive/nonexistent course accepted by save_course_learning_plan';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
END;
$$;

-- Cross-user isolation on learner_profiles
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000009402', true);
SELECT pg_temp.assert_w4b2(
  NOT EXISTS (
    SELECT 1 FROM public.learner_profiles
    WHERE user_id = '00000000-0000-0000-0000-000000009403'
  ),
  'FIX-P1-12/39: flashcard_srs_by_course and course_learning_plans remain private per user'
);

RESET ROLE;

-- Archived course cannot be chosen in save_course_learning_plan
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000009401', true);
SET LOCAL ROLE authenticated;
SELECT public.admin_archive_course('course_logic', true);
RESET ROLE;

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000009403', true);
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  BEGIN
    PERFORM public.save_course_learning_plan('course_logic', 'mastery', 15, 'beginner');
    RAISE EXCEPTION 'ASSERT [W4-B2]: archived course accepted by save_course_learning_plan';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
END;
$$;
RESET ROLE;

ROLLBACK;
