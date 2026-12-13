BEGIN;

INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES
  ('00000000-0000-0000-0000-000000000901', 'phys-one@example.invalid', '{}'),
  ('00000000-0000-0000-0000-000000000902', 'phys-two@example.invalid', '{}')
ON CONFLICT (id) DO NOTHING;

DO $$
DECLARE
  v_course text := 'course_physics_01';
  v_lesson text := 'lesson_phys_01_01';
  v_safe_steps jsonb;
  v_safe_content jsonb;
  v_mock_steps jsonb;
  v_phys_history jsonb := '[
    {"question_id":"q_live_phys_01_medium","is_correct":true},
    {"question_id":"q_live_phys_02_medium","is_correct":true},
    {"question_id":"q_live_phys_03_medium","is_correct":true},
    {"question_id":"q_live_phys_04_medium","is_correct":true},
    {"question_id":"q_live_phys_05_medium","is_correct":true},
    {"question_id":"q_live_phys_06_medium","is_correct":true},
    {"question_id":"q_live_phys_07_medium","is_correct":true},
    {"question_id":"q_live_phys_08_medium","is_correct":true}
  ]';
BEGIN
  IF (SELECT count(*) FROM public.lessons WHERE course_id = v_course AND is_published AND NOT is_archived) <> 51 THEN
    RAISE EXCEPTION 'Expected 42 teaching lessons + 8 module checkpoints + 1 A+ mock exam = 51 published physics lessons';
  END IF;
  IF (SELECT count(*) FROM public.roadmap_nodes WHERE course_id = v_course AND is_active) <> 51 THEN
    RAISE EXCEPTION 'Expected 51 active physics roadmap nodes';
  END IF;
  IF (SELECT count(*) FROM public.roadmap_nodes WHERE course_id = v_course AND is_active AND is_checkpoint) <> 9 THEN
    RAISE EXCEPTION 'Expected 8 module checkpoints + 1 final level_assessment = 9 active checkpoint nodes';
  END IF;
  -- Verify safe non-destructive archival of legacy sample physics rows + preservation of existing learner_progress
  IF EXISTS (
    SELECT 1 FROM public.lessons
    WHERE id = 'lesson_phys_legacy_sample_01' AND (is_published OR NOT is_archived)
  ) THEN
    RAISE EXCEPTION 'Expected legacy sample physics lesson to be archived and unpublished';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.roadmap_nodes
    WHERE id = 'node_phys_legacy_sample_01' AND is_active
  ) THEN
    RAISE EXCEPTION 'Expected legacy sample physics roadmap node to be deactivated';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.questions
    WHERE id = 'q_phys_legacy_sample_01' AND is_placement
  ) THEN
    RAISE EXCEPTION 'Expected legacy sample physics placement question to have is_placement = false';
  END IF;
  IF EXISTS (
    SELECT 1 FROM auth.users WHERE id = '00000000-0000-0000-0000-000000000909'
  ) AND (
    SELECT count(*) FROM public.lesson_progress
    WHERE user_id = '00000000-0000-0000-0000-000000000909'
      AND lesson_id IN ('lesson_phys_01_01', 'lesson_phys_legacy_sample_01')
      AND status = 'completed'
  ) <> 2 THEN
    RAISE EXCEPTION 'Pre-existing learner lesson_progress must be preserved across physics migration re-runs';
  END IF;
  IF (SELECT count(*) FROM public.skills WHERE course_id = v_course) <> 8 THEN
    RAISE EXCEPTION 'Expected 8 physics skills';
  END IF;
  IF (SELECT foundation_lesson_ids FROM public.courses WHERE id = v_course)
     IS DISTINCT FROM ARRAY['lesson_phys_01_01', 'lesson_phys_01_02', 'lesson_phys_01_03']::text[] THEN
    RAISE EXCEPTION 'Expected 3 zero-level physics foundation lessons including math_trig_toolkit (01_03)';
  END IF;
  IF (SELECT jsonb_array_length(steps) FROM public.lessons WHERE id = v_lesson) <> 17 THEN
    RAISE EXCEPTION 'Expected 17 steps per teaching lesson (including visible Step 10 Mustahkamlash mashqlari)';
  END IF;
  IF (SELECT steps->9->>'title' FROM public.lessons WHERE id = v_lesson) NOT LIKE '10. Mustahkamlash mashqlari%' THEN
    RAISE EXCEPTION 'Expected Step 10 to be visible Mustahkamlash mashqlari step';
  END IF;
  IF (SELECT count(*) FROM public.questions WHERE course_id = v_course AND is_placement) <> 24 THEN
    RAISE EXCEPTION 'Expected 24 adaptive physics placement questions';
  END IF;
  IF (SELECT count(*) FROM (
        SELECT skill_id FROM public.questions WHERE course_id = v_course AND is_placement
        GROUP BY skill_id HAVING count(DISTINCT difficulty) = 3
      ) covered) <> 8 THEN
    RAISE EXCEPTION 'Expected all 8 physics skills to have easy, medium, and hard placement items';
  END IF;

  IF bilimyol_private.next_placement_question(v_course, v_phys_history) <> 'q_live_phys_01_hard'
     OR bilimyol_private.next_placement_question(v_course, jsonb_set(v_phys_history, '{0,is_correct}', 'false'::jsonb)) <> 'q_live_phys_01_easy' THEN
    RAISE EXCEPTION 'Adaptive physics placement selector did not adjust difficulty up/down on skill_phys_01';
  END IF;

  SELECT public.sanitize_learner_content(steps), public.sanitize_learner_content(physics_content)
    INTO v_safe_steps, v_safe_content
  FROM public.lessons WHERE id = v_lesson;

  IF v_safe_steps::text ~ '"(correctIndex|correct_index|explanations|explanation|mistakeFeedbackByOption|provenance)"' THEN
    RAISE EXCEPTION 'Answer key or provenance leaked through sanitize_learner_content(steps)';
  END IF;
  IF v_safe_content::text ~ '"(correctIndex|correct_index|explanations|explanation|provenance)"' THEN
    RAISE EXCEPTION 'Answer key or provenance leaked through sanitize_learner_content(physics_content)';
  END IF;
  IF COALESCE(v_safe_content->'workedExamples'->0->>'resultText', '') = '' THEN
    RAISE EXCEPTION 'Worked example resultText was unexpectedly stripped from physics_content';
  END IF;

  -- Verify 24-question Final Mock Exam preserves skillDomain across all 8 domains in learner_lessons
  SELECT steps INTO v_mock_steps FROM public.learner_lessons WHERE id = 'lesson_phys_09_01';
  IF jsonb_array_length(v_mock_steps) <> 26 THEN
    RAISE EXCEPTION 'Expected 26 steps on lesson_phys_09_01 (intro + 24 questions + error analysis)';
  END IF;
  IF (
    SELECT count(DISTINCT step->'interactiveQuestion'->>'skillDomain')
    FROM jsonb_array_elements(v_mock_steps) AS item(step)
    WHERE step ? 'interactiveQuestion'
  ) <> 8 THEN
    RAISE EXCEPTION 'Expected all 8 physics skillDomains preserved in sanitized Final Mock Exam';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.learner_lessons
    WHERE course_id = v_course
      AND (steps::text ~ '"(correctIndex|correct_index|explanations|explanation|mistakeFeedbackByOption|provenance)"'
        OR physics_content::text ~ '"(correctIndex|correct_index|explanations|explanation|provenance)"')
  ) THEN
    RAISE EXCEPTION 'Answer key or provenance leaked through public.learner_lessons view';
  END IF;
END;
$$;

SET LOCAL ROLE authenticated;

DO $$
DECLARE
  v_uid1 uuid := '00000000-0000-0000-0000-000000000901';
  v_uid2 uuid := '00000000-0000-0000-0000-000000000902';
  v_course text := 'course_physics_01';
  v_lesson text := 'lesson_phys_01_01';
  v_attempt jsonb;
  v_feedback jsonb;
  v_place jsonb;
  v_done jsonb;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_uid1::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid1::text, 'role', 'authenticated')::text, true);

  IF (SELECT count(*) FROM public.learner_lessons WHERE course_id = v_course) <> 51 THEN
    RAISE EXCEPTION 'Authenticated learner must read all 51 sanitized physics learner_lessons';
  END IF;

  -- Start adaptive physics placement session via authenticated RPC
  v_place := public.advance_placement(v_course);
  IF COALESCE(v_place->'question'->>'id', '') = ''
     OR (v_place->'question') ?| ARRAY['correct_index', 'explanation', 'difficulty'] THEN
    RAISE EXCEPTION 'advance_placement(course_physics_01) failed or leaked answer key: %', v_place;
  END IF;

  -- 0 of 6 must reject completion
  BEGIN
    PERFORM public.complete_lesson(v_lesson, v_course);
    RAISE EXCEPTION '0 of 6 attempt should fail';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- Submit wrong option (index 0, where correctIndex = 1) on q_phys_01_01_05 and verify option-specific get_mistake_feedback
  v_attempt := public.submit_answer_attempt(v_uid1, v_course, 'skill_phys_01', v_lesson, 'q_phys_01_01_05', 0, 'wrong');
  IF (v_attempt->>'is_correct')::boolean THEN
    RAISE EXCEPTION 'Expected option 0 on q_phys_01_01_05 to be graded incorrect';
  END IF;
  v_feedback := public.get_mistake_feedback(v_course, 'skill_phys_01', 'q_phys_01_01_05');
  IF COALESCE(v_feedback->>'explanation', '') = '' THEN
    RAISE EXCEPTION 'get_mistake_feedback returned empty explanation for wrong physics attempt';
  END IF;

  -- Submit true options for Step 10 reinforcement + first 3 quiz questions (4/6 = 66.7% < 80% threshold)
  IF NOT (public.submit_answer_attempt(v_uid1, v_course, 'skill_phys_01', v_lesson, 'q_phys_01_01_reinf', 2, '1,1125 kg')->>'is_correct')::boolean
     OR NOT (public.submit_answer_attempt(v_uid1, v_course, 'skill_phys_01', v_lesson, 'q_phys_01_01_01', 1, 'metr (m), kilogramm (kg), sekund (s), amper (A), kelvin (K)')->>'is_correct')::boolean
     OR NOT (public.submit_answer_attempt(v_uid1, v_course, 'skill_phys_01', v_lesson, 'q_phys_01_01_02', 0, '1800 m')->>'is_correct')::boolean
     OR NOT (public.submit_answer_attempt(v_uid1, v_course, 'skill_phys_01', v_lesson, 'q_phys_01_01_03', 3, '1-B, 2-C, 3-A')->>'is_correct')::boolean THEN
    RAISE EXCEPTION 'Expected authoritative correct options on q_phys_01_01_reinf and 01..03 to be graded correct';
  END IF;

  BEGIN
    PERFORM public.complete_lesson(v_lesson, v_course);
    RAISE EXCEPTION '4 of 6 (66.7%%) should fail 80%% mastery threshold';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- Answer 5th question right (5/6 = 83.3% >= 80%) -> complete_lesson must succeed!
  IF NOT (public.submit_answer_attempt(v_uid1, v_course, 'skill_phys_01', v_lesson, 'q_phys_01_01_04', 2, '20 kg')->>'is_correct')::boolean THEN
    RAISE EXCEPTION 'Expected option 2 on q_phys_01_01_04 to be graded correct';
  END IF;

  v_done := public.complete_lesson(v_lesson, v_course);
  IF NOT (v_done->>'completed')::boolean THEN
    RAISE EXCEPTION '5 of 6 (83.3%%) must pass complete_lesson';
  END IF;

  -- Verify multi-domain Mock Exam question grades cleanly under lesson_phys_09_01 / skill_phys_08
  IF NOT (public.submit_answer_attempt(v_uid1, v_course, 'skill_phys_08', 'lesson_phys_09_01', 'q_assessment_phys_final_01', 3, 'm³ · kg⁻¹ · s⁻²')->>'is_correct')::boolean THEN
    RAISE EXCEPTION 'Expected Mock Exam question q_assessment_phys_final_01 to grade true';
  END IF;

  -- Jumping ahead to Module 2 without prerequisites must fail
  BEGIN
    PERFORM public.complete_lesson('lesson_phys_02_01', v_course);
    RAISE EXCEPTION 'Jumping to Module 2 without completing Module 1 and checkpoint must fail';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- User 2 isolation
  PERFORM set_config('request.jwt.claim.sub', v_uid2::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid2::text, 'role', 'authenticated')::text, true);
  BEGIN
    PERFORM public.complete_lesson(v_lesson, v_course);
    RAISE EXCEPTION 'Second learner must not inherit first learner progress';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

RESET ROLE;
ROLLBACK;
