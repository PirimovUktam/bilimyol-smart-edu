-- BilimYo‘l Turkish Curriculum Expansion — Additive RPC Update
-- Generalizes TYS Mock completion gate to any lesson where turkish_content ? 'tysExam'
-- and adds lesson_tr_c2_01 to Turkish placement bypass.
-- Frozen migrations (2026121912*, 20261219140000*, 202612191401*) are never modified.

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
  v_award JSONB;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501'; END IF;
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
      SELECT cardinality(v_questions), COUNT(*) FILTER (WHERE latest.is_correct)
        INTO v_total, v_correct
      FROM unnest(v_questions) AS required(question_id)
      LEFT JOIN LATERAL (
        SELECT attempt.is_correct FROM public.answer_attempts attempt
        WHERE attempt.user_id = v_uid AND attempt.course_id = v_course AND attempt.skill_id = v_skill
          AND attempt.lesson_id = p_lesson_id AND attempt.question_id = required.question_id
        ORDER BY attempt.created_at DESC, attempt.id DESC LIMIT 1
      ) latest ON true;
      IF v_total IS NULL OR v_total = 0 OR v_correct < CEIL(v_total * 0.8)::INT THEN
        RAISE EXCEPTION 'Darsni yakunlash uchun kamida 80 foiz savolga to‘g‘ri javob bering.' USING ERRCODE = '42501';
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

NOTIFY pgrst, 'reload schema';
