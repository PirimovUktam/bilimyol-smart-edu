DO $$
DECLARE
  v_uid uuid := '00000000-0000-0000-0000-000000000001';
  v_lesson text := 'lesson_computer_00_01';
  v_course text := 'course_computer_literacy_01';
  v_safe jsonb;
  v_result jsonb;
BEGIN
  IF (SELECT count(*) FROM public.lessons WHERE course_id = v_course) <> 62 THEN
    RAISE EXCEPTION 'Expected 50 teaching lessons and 12 assessment entries';
  END IF;
  IF (SELECT count(*) FROM public.roadmap_nodes WHERE course_id = v_course) <> 62 THEN
    RAISE EXCEPTION 'Expected 62 roadmap nodes';
  END IF;
  IF (SELECT count(*) FROM public.skills WHERE course_id = v_course) <> 11 THEN
    RAISE EXCEPTION 'Expected 11 module skills';
  END IF;
  SELECT public.sanitize_learner_content(steps) INTO v_safe FROM public.lessons WHERE id = v_lesson;
  IF v_safe::text ~ '"(correctIndex|correct_index|explanations|explanation)"' THEN
    RAISE EXCEPTION 'Answer material leaked through learner sanitizer';
  END IF;
  IF EXISTS (SELECT 1 FROM public.learner_lessons WHERE course_id = v_course
    AND steps::text ~ '"(correctIndex|correct_index|explanations|explanation)"') THEN
    RAISE EXCEPTION 'Answer material leaked through learner view';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', v_uid::text, false);
  BEGIN
    PERFORM public.complete_lesson(v_lesson, v_course);
    RAISE EXCEPTION 'Empty attempt should fail';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  INSERT INTO public.answer_attempts (user_id, lesson_id, question_id, selected_index, selected_answer, is_correct, course_id, skill_id)
  SELECT v_uid, v_lesson, step->'interactiveQuestion'->>'id', 0, 'test', true, v_course, 'skill_computer_00'
  FROM public.lessons, jsonb_array_elements(steps) step
  WHERE id = v_lesson AND step ? 'interactiveQuestion' LIMIT 3;
  BEGIN
    PERFORM public.complete_lesson(v_lesson, v_course);
    RAISE EXCEPTION '3 of 5 should fail';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  INSERT INTO public.answer_attempts (user_id, lesson_id, question_id, selected_index, selected_answer, is_correct, course_id, skill_id)
  SELECT v_uid, v_lesson, step->'interactiveQuestion'->>'id', 0, 'test', true, v_course, 'skill_computer_00'
  FROM public.lessons, jsonb_array_elements(steps) step
  WHERE id = v_lesson AND step ? 'interactiveQuestion' OFFSET 3 LIMIT 1;
  v_result := public.complete_lesson(v_lesson, v_course);
  IF NOT (v_result->>'completed')::boolean THEN RAISE EXCEPTION '4 of 5 must pass'; END IF;
  BEGIN
    PERFORM public.complete_lesson('lesson_computer_01_01', v_course);
    RAISE EXCEPTION 'Next module without checkpoint should fail';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
  BEGIN
    PERFORM public.complete_lesson(v_lesson, v_course);
    RAISE EXCEPTION 'Other learner must not inherit successful answers';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub', '', false);
  BEGIN
    PERFORM public.complete_lesson(v_lesson, v_course);
    RAISE EXCEPTION 'Anonymous caller must fail';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;
