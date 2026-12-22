-- ==============================================================================
-- BILIMYÖL SMART EDU — Admin & Super Admin Unrestricted Lesson Access
-- Migration: 20261222800000_admin_unlock_all_lessons.sql
--
-- Forward-only, additive & idempotent.
-- Allows active `admin` and `super_admin` accounts (verified strictly against
-- public.profiles, never user_metadata) to open, test, submit answers, request
-- dynamic variants, and complete any topic/lesson across all courses without
-- completing prerequisite lessons first.
--
-- Regular `student`, `teacher`, `moderator`, guest, and suspended accounts
-- retain 100% of existing prerequisite and mastery locking unchanged.
-- ==============================================================================

SET lock_timeout = '10s';

CREATE OR REPLACE FUNCTION bilimyol_private.is_admin_or_super_admin(p_uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p_uid IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = p_uid
      AND role IN ('admin', 'super_admin')
      AND account_status = 'active'
  );
$$;

REVOKE ALL ON FUNCTION bilimyol_private.is_admin_or_super_admin(UUID) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION bilimyol_private.math_progression(p_uid UUID)
RETURNS TABLE(
  id TEXT,
  course_id TEXT,
  skill_id TEXT,
  title TEXT,
  description TEXT,
  prerequisites JSONB,
  target_lesson_id TEXT,
  estimated_minutes INTEGER,
  order_index NUMERIC,
  status TEXT,
  mastery_state TEXT,
  answered INTEGER,
  correct INTEGER,
  required_items INTEGER,
  required_score INTEGER,
  passed_checkpoints INTEGER,
  required_checkpoints INTEGER,
  review_due BOOLEAN,
  is_optional BOOLEAN
)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  WITH RECURSIVE objectives AS MATERIALIZED (
    SELECT * FROM bilimyol_private.math_pilot_objectives
  ), dependencies AS (
    SELECT n.id AS target_id, parent.id AS ancestor_id
    FROM objectives n
    CROSS JOIN LATERAL jsonb_array_elements_text(n.prerequisites) AS parent(id)
    UNION
    SELECT d.target_id, parent.id
    FROM dependencies d JOIN objectives n ON n.id = d.ancestor_id
    CROSS JOIN LATERAL jsonb_array_elements_text(n.prerequisites) AS parent(id)
  ), evidence AS (
    SELECT item.lesson_id,
      count(a.id)::INT AS answered,
      count(a.id) FILTER (WHERE a.is_correct)::INT AS correct,
      count(DISTINCT item.checkpoint) FILTER (WHERE a.is_correct)::INT AS checkpoints,
      min(a.created_at) FILTER (WHERE item.checkpoint = 'retrieval') AS last_retrieval
    FROM bilimyol_private.math_pilot_items item
    LEFT JOIN LATERAL (
      SELECT attempt.id, attempt.is_correct, attempt.created_at
      FROM public.answer_attempts attempt
      WHERE attempt.user_id = p_uid AND attempt.course_id = 'course_math_01'
        AND attempt.skill_id = item.skill_id AND attempt.lesson_id = item.lesson_id
        AND attempt.question_id = item.question_id
      ORDER BY attempt.created_at DESC, attempt.id DESC LIMIT 1
    ) a ON true
    GROUP BY item.lesson_id
  ), evaluated AS MATERIALIZED (
    SELECT n.*, COALESCE(e.answered, 0) AS answered, COALESCE(e.correct, 0) AS correct,
      COALESCE(e.checkpoints, 0) AS checkpoints, e.last_retrieval,
      p.min_items, p.min_accuracy, p.min_checkpoints, p.review_interval,
      COALESCE(e.answered >= p.min_items AND 100 * e.correct >= p.min_accuracy * e.answered
        AND e.checkpoints >= p.min_checkpoints, false) AS mastered,
      EXISTS (
        SELECT 1 FROM public.lesson_progress lp
        WHERE lp.user_id = p_uid AND lp.course_id = n.course_id AND lp.lesson_id = n.target_lesson_id
          AND lp.status = 'completed'
      ) AS previously_completed
    FROM objectives n CROSS JOIN bilimyol_private.math_pilot_policy p
    LEFT JOIN evidence e ON e.lesson_id = n.target_lesson_id
  ), resolved AS (
    SELECT n.*,
      (
        bilimyol_private.is_admin_or_super_admin(p_uid)
        OR NOT EXISTS (
          SELECT 1
          FROM dependencies d LEFT JOIN evaluated parent ON parent.id = d.ancestor_id
          WHERE d.target_id = n.id AND (parent.mastered IS DISTINCT FROM true OR parent.order_index >= n.order_index)
        )
      ) AS eligible,
      NOT n.mastered AND (n.answered - n.correct >= 2 OR n.previously_completed) AS needs_review
    FROM evaluated n
  )
  SELECT n.id, n.course_id, n.skill_id, n.title, n.description, n.prerequisites,
    n.target_lesson_id, n.estimated_minutes, n.order_index,
    CASE WHEN NOT n.eligible THEN 'locked' WHEN n.mastered THEN 'completed'
      WHEN n.needs_review THEN 'reinforcement' WHEN n.answered > 0 THEN 'in_progress' ELSE 'available' END,
    CASE WHEN n.mastered THEN 'mastered' WHEN n.needs_review THEN 'needs_review'
      WHEN n.answered > 0 THEN 'practicing' ELSE 'not_started' END,
    n.answered, n.correct, n.min_items, n.min_accuracy, n.checkpoints, n.min_checkpoints,
    COALESCE(n.eligible AND n.mastered AND n.last_retrieval <= now() - n.review_interval, false), n.is_optional
  FROM resolved n ORDER BY n.order_index;
$$;

REVOKE ALL ON FUNCTION bilimyol_private.math_progression(UUID) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.complete_lesson(p_lesson_id TEXT, p_course_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_is_admin_unlock BOOLEAN := false;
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
  v_is_admin_unlock := bilimyol_private.is_admin_or_super_admin(v_uid);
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
    IF NOT v_is_admin_unlock AND NOT (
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

RESET lock_timeout;

NOTIFY pgrst, 'reload schema';
