BEGIN;
SET LOCAL lock_timeout = '5s';

-- ============================================================================
-- W6 + Main Integration Reconciliation Migration (#54)
-- Watermark: strictly monotonic after Production #33 (20261210000100) and
-- re-timestamped W0-W6 forward migrations #34..#53 (20261210010100..20261210200100).
--
-- Reconciles:
--   1. public.sanitize_learner_content(jsonb): combines W1-B2 hardened pure-pg_catalog
--      stripping + deterministic token/matchPair permutation with #32 computer literacy
--      stripping of `explanations`, `explanationsRu`, `explanations_ru`.
--   2. public.lessons.sanitized_computer_content + write-time sync trigger so
--      public.learner_lessons stays free of read-time recursive sanitization (FIX-P1-51)
--      and keeps W5-B4 single-evaluation math unlock semantics (FIX-P1-47).
--   3. public.get_mistake_feedback(text, text, text): keeps W1-B2/W3-B2
--      bilimyol_private.resolve_mistake_context(...) and overlays option-specific
--      `explanations[selected_index]` when present for the learner's latest wrong attempt.
--   4. public.complete_lesson(text, text): keeps W5-B4 timeout bounds and single-pass
--      mastery logic while preserving #32's `course_computer_literacy_01` prerequisite gate
--      and 80% latest-attempt mastery threshold.
--   5. public.get_schema_contract_status(): bumps schema_version to '20261210210100'
--      (min_client_schema_version '20261210180100', renamed w6_b2_app_min_supported_build)
--      and additionally asserts `public.learning_push_devices`, `public.lessons.computer_content`,
--      and `public.profiles.username`.
--   6. Preserves #33 (20261210000100_retire_programming_course.sql) retirement state for
--      `course_it` if earlier W2 content migrations updated those rows while keeping
--      historical learner progress untouched.
-- ============================================================================

-- 1. Unified public.sanitize_learner_content(JSONB)
CREATE OR REPLACE FUNCTION public.sanitize_learner_content(p_value JSONB)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_result JSONB := '{}'::pg_catalog.jsonb;
  v_key TEXT;
  v_val JSONB;
  v_sanitized_val JSONB;
  v_len INT;
  v_qid TEXT;
  v_candidate JSONB;
  v_seed INT;
BEGIN
  IF p_value IS NULL THEN
    RETURN NULL;
  END IF;

  IF pg_catalog.jsonb_typeof(p_value) = 'object' THEN
    v_qid := COALESCE(p_value->>'id', '');

    FOR v_key, v_val IN SELECT * FROM pg_catalog.jsonb_each(p_value) LOOP
      IF v_key IN (
        'correct_index', 'correctIndex', 'correct_option', 'correctOption',
        'correct_option_id', 'correctOptionId', 'correct_answer', 'correctAnswer',
        'answer_index', 'answerIndex', 'answer',
        'accepted_answers', 'acceptedAnswers',
        'explanation', 'explanation_ru', 'explanationRu',
        'explanations', 'explanations_ru', 'explanationsRu',
        'mistake_feedback_by_option', 'mistakeFeedbackByOption'
      ) THEN
        CONTINUE;
      END IF;

      IF v_key IN ('orderedTokens', 'ordered_tokens')
         AND pg_catalog.jsonb_typeof(v_val) = 'array'
         AND pg_catalog.jsonb_array_length(v_val) >= 2 THEN
        v_len := pg_catalog.jsonb_array_length(v_val);
        v_sanitized_val := v_val;

        FOR v_seed IN 1..12 LOOP
          SELECT pg_catalog.jsonb_agg(
            public.sanitize_learner_content(elem)
            ORDER BY pg_catalog.md5(v_seed::TEXT || ':' || v_qid || ':' || ord::TEXT || ':' || elem::TEXT), ord DESC
          )
          INTO v_candidate
          FROM pg_catalog.jsonb_array_elements(v_val) WITH ORDINALITY AS t(elem, ord);

          IF v_candidate IS DISTINCT FROM v_val THEN
            v_sanitized_val := v_candidate;
            EXIT;
          END IF;
        END LOOP;

        IF v_sanitized_val = v_val THEN
          FOR v_seed IN 1..(v_len - 1) LOOP
            SELECT pg_catalog.jsonb_agg(
              public.sanitize_learner_content(v_val->(((idx - 1 + v_seed) % v_len)::INT))
              ORDER BY idx
            )
            INTO v_candidate
            FROM pg_catalog.generate_series(1, v_len) AS idx;

            IF v_candidate IS DISTINCT FROM v_val THEN
              v_sanitized_val := v_candidate;
              EXIT;
            END IF;
          END LOOP;
        END IF;

        v_result := v_result || pg_catalog.jsonb_build_object(v_key, COALESCE(v_sanitized_val, '[]'::pg_catalog.jsonb));

      ELSIF v_key IN ('matchPairs', 'match_pairs')
            AND pg_catalog.jsonb_typeof(v_val) = 'array'
            AND pg_catalog.jsonb_array_length(v_val) >= 2 THEN
        v_len := pg_catalog.jsonb_array_length(v_val);
        SELECT pg_catalog.jsonb_agg(
          (
            (public.sanitize_learner_content(v_val->idx) - 'right' - 'rightRu' - 'right_ru')
            || pg_catalog.jsonb_build_object('right', (v_val->((idx + 1) % v_len))->'right')
            || CASE
                 WHEN (v_val->((idx + 1) % v_len)) ? 'rightRu'
                 THEN pg_catalog.jsonb_build_object('rightRu', (v_val->((idx + 1) % v_len))->'rightRu')
                 ELSE '{}'::pg_catalog.jsonb
               END
            || CASE
                 WHEN (v_val->((idx + 1) % v_len)) ? 'right_ru'
                 THEN pg_catalog.jsonb_build_object('right_ru', (v_val->((idx + 1) % v_len))->'right_ru')
                 ELSE '{}'::pg_catalog.jsonb
               END
          )
          ORDER BY idx
        )
        INTO v_sanitized_val
        FROM pg_catalog.generate_series(0, v_len - 1) AS idx;

        v_result := v_result || pg_catalog.jsonb_build_object(v_key, COALESCE(v_sanitized_val, '[]'::pg_catalog.jsonb));

      ELSE
        v_result := v_result || pg_catalog.jsonb_build_object(v_key, public.sanitize_learner_content(v_val));
      END IF;
    END LOOP;

    RETURN v_result;
  ELSIF pg_catalog.jsonb_typeof(p_value) = 'array' THEN
    RETURN COALESCE((
      SELECT pg_catalog.jsonb_agg(public.sanitize_learner_content(value) ORDER BY ordinal)
      FROM pg_catalog.jsonb_array_elements(p_value) WITH ORDINALITY AS item(value, ordinal)
    ), '[]'::pg_catalog.jsonb);
  END IF;

  RETURN p_value;
END;
$$;

REVOKE ALL ON FUNCTION public.sanitize_learner_content(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sanitize_learner_content(JSONB) TO authenticated, service_role;

-- 2. Write-time sanitized_computer_content cache + trigger refresh
ALTER TABLE public.lessons
  ADD COLUMN IF NOT EXISTS sanitized_computer_content JSONB;

REVOKE ALL (sanitized_computer_content)
  ON public.lessons FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION bilimyol_private.sync_lessons_sanitized_content()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  NEW.sanitized_steps := COALESCE(
    public.sanitize_learner_content(COALESCE(NEW.steps, '[]'::pg_catalog.jsonb)),
    '[]'::pg_catalog.jsonb
  );
  NEW.sanitized_reinforcement_exercise := CASE
    WHEN NEW.reinforcement_exercise IS NULL THEN NULL
    ELSE public.sanitize_learner_content(NEW.reinforcement_exercise)
  END;
  NEW.sanitized_alternate_exercise := CASE
    WHEN NEW.alternate_exercise IS NULL THEN NULL
    ELSE public.sanitize_learner_content(NEW.alternate_exercise)
  END;
  NEW.sanitized_computer_content := COALESCE(
    public.sanitize_learner_content(COALESCE(NEW.computer_content, '{}'::pg_catalog.jsonb)),
    '{}'::pg_catalog.jsonb
  );
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION bilimyol_private.sync_lessons_sanitized_content() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_lessons_sync_sanitized_content ON public.lessons;
CREATE TRIGGER trg_lessons_sync_sanitized_content
  BEFORE INSERT OR UPDATE OF steps, reinforcement_exercise, alternate_exercise, computer_content,
    sanitized_steps, sanitized_reinforcement_exercise, sanitized_alternate_exercise, sanitized_computer_content
  ON public.lessons
  FOR EACH ROW
  EXECUTE FUNCTION bilimyol_private.sync_lessons_sanitized_content();

-- Re-compute pre-sanitized columns idempotently after expanding strip-list with explanations*
UPDATE public.lessons l
SET sanitized_steps = computed.s_steps,
    sanitized_reinforcement_exercise = computed.s_reinf,
    sanitized_alternate_exercise = computed.s_alt,
    sanitized_computer_content = computed.s_comp
FROM (
  SELECT
    id,
    COALESCE(public.sanitize_learner_content(COALESCE(steps, '[]'::pg_catalog.jsonb)), '[]'::pg_catalog.jsonb) AS s_steps,
    CASE WHEN reinforcement_exercise IS NULL THEN NULL ELSE public.sanitize_learner_content(reinforcement_exercise) END AS s_reinf,
    CASE WHEN alternate_exercise IS NULL THEN NULL ELSE public.sanitize_learner_content(alternate_exercise) END AS s_alt,
    COALESCE(public.sanitize_learner_content(COALESCE(computer_content, '{}'::pg_catalog.jsonb)), '{}'::pg_catalog.jsonb) AS s_comp
  FROM public.lessons
) computed
WHERE l.id = computed.id
  AND (
    l.sanitized_steps IS DISTINCT FROM computed.s_steps
    OR l.sanitized_reinforcement_exercise IS DISTINCT FROM computed.s_reinf
    OR l.sanitized_alternate_exercise IS DISTINCT FROM computed.s_alt
    OR l.sanitized_computer_content IS DISTINCT FROM computed.s_comp
  );

-- 3. Expose pre-sanitized computer_content via public.learner_lessons (preserving FIX-P1-47 & security_barrier)
CREATE OR REPLACE VIEW public.learner_lessons
WITH (security_barrier = true, security_invoker = false)
AS
SELECT
  l.id,
  l.course_id,
  l.skill_id,
  l.skill_domain,
  l.communicative_focus,
  l.cefr_level,
  l.module_id,
  l.unit_id,
  l.can_do_objective,
  l.can_do_objective_ru,
  l.prerequisites,
  l.title,
  l.title_ru,
  l.summary,
  l.summary_ru,
  l.official_cefr_disclaimer_uz,
  l.official_cefr_disclaimer_ru,
  l.pedagogy17,
  l.estimated_minutes,
  l.requires_mastery,
  CASE
    WHEN l.course_id = 'course_math_01'::text THEN
      CASE
        WHEN COALESCE(l.id = ANY (mu.unlocked_ids), false) THEN COALESCE(l.sanitized_steps, '[]'::pg_catalog.jsonb)
        ELSE '[]'::pg_catalog.jsonb
      END
    ELSE COALESCE(l.sanitized_steps, '[]'::pg_catalog.jsonb)
  END AS steps,
  CASE
    WHEN l.course_id = 'course_math_01'::text THEN
      CASE
        WHEN COALESCE(l.id = ANY (mu.unlocked_ids), false) THEN l.sanitized_reinforcement_exercise
        ELSE NULL::pg_catalog.jsonb
      END
    ELSE l.sanitized_reinforcement_exercise
  END AS reinforcement_exercise,
  CASE
    WHEN l.course_id = 'course_math_01'::text THEN
      CASE
        WHEN COALESCE(l.id = ANY (mu.unlocked_ids), false) THEN l.sanitized_alternate_exercise
        ELSE NULL::pg_catalog.jsonb
      END
    ELSE l.sanitized_alternate_exercise
  END AS alternate_exercise,
  l.is_published,
  l.is_archived,
  l.created_at,
  l.updated_at,
  CASE
    WHEN l.course_id = 'course_math_01'::text THEN NOT COALESCE(l.id = ANY (mu.unlocked_ids), false)
    ELSE false
  END AS is_locked,
  CASE
    WHEN l.course_id = 'course_math_01'::text THEN
      CASE
        WHEN COALESCE(l.id = ANY (mu.unlocked_ids), false) THEN COALESCE(l.sanitized_computer_content, '{}'::pg_catalog.jsonb)
        ELSE NULL::pg_catalog.jsonb
      END
    ELSE COALESCE(l.sanitized_computer_content, '{}'::pg_catalog.jsonb)
  END AS computer_content
FROM public.lessons l
LEFT JOIN LATERAL (
  SELECT (SELECT public.unlocked_math_lesson_ids_arr()) AS unlocked_ids
  WHERE l.course_id = 'course_math_01'::text
  LIMIT 1
) mu ON true
WHERE l.is_published
  AND NOT l.is_archived
  AND EXISTS (
    SELECT 1
    FROM public.courses c
    WHERE c.id = l.course_id AND c.is_active AND NOT c.is_archived
  )
  AND EXISTS (
    SELECT 1
    FROM public.skills s
    WHERE s.course_id = l.course_id AND s.id = l.skill_id AND NOT s.is_archived
  );

REVOKE ALL ON public.learner_lessons FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.learner_lessons TO authenticated, service_role;

-- 4. Unified public.get_mistake_feedback with option-specific `explanations[selected_index]` overlay
CREATE OR REPLACE FUNCTION public.get_mistake_feedback(
  p_course_id TEXT, p_skill_id TEXT, p_question_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
SET lock_timeout = '3s'
SET statement_timeout = '8s'
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_base JSONB;
  v_option_explanation TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NULL;
  END IF;

  v_base := bilimyol_private.resolve_mistake_context(v_uid, p_course_id, p_skill_id, p_question_id, false);
  IF v_base IS NULL OR pg_catalog.jsonb_typeof(v_base) IS DISTINCT FROM 'object' THEN
    RETURN v_base;
  END IF;

  SELECT COALESCE(step->'interactiveQuestion', step->'interactive_question')->'explanations'->>attempt.selected_index
  INTO v_option_explanation
  FROM public.answer_attempts attempt
  JOIN public.lessons lesson ON lesson.id = attempt.lesson_id
  CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(
    CASE WHEN pg_catalog.jsonb_typeof(lesson.steps) = 'array' THEN lesson.steps ELSE '[]'::pg_catalog.jsonb END
  ) AS item(step)
  WHERE attempt.user_id = v_uid
    AND attempt.course_id = p_course_id
    AND attempt.skill_id = p_skill_id
    AND attempt.question_id = p_question_id
    AND NOT attempt.is_correct
    AND attempt.selected_index IS NOT NULL
    AND attempt.selected_index >= 0
    AND lesson.is_published
    AND NOT lesson.is_archived
    AND COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id' = p_question_id
    AND pg_catalog.jsonb_typeof(COALESCE(step->'interactiveQuestion', step->'interactive_question')->'explanations') = 'array'
  ORDER BY attempt.created_at DESC, attempt.id DESC
  LIMIT 1;

  IF v_option_explanation IS NOT NULL THEN
    RETURN pg_catalog.jsonb_set(v_base, '{explanation}', pg_catalog.to_jsonb(v_option_explanation), true);
  END IF;

  RETURN v_base;
END;
$$;

REVOKE ALL ON FUNCTION public.get_mistake_feedback(TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_mistake_feedback(TEXT, TEXT, TEXT) TO authenticated, service_role;

-- 5. Unified public.complete_lesson preserving W5-B4 perf + #32 course_computer_literacy_01 80% / prerequisite gate
CREATE OR REPLACE FUNCTION public.complete_lesson(p_lesson_id text, p_course_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET lock_timeout TO '3s'
SET statement_timeout TO '8s'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
  v_course TEXT;
  v_skill TEXT;
  v_math_status TEXT;
  v_required_items JSONB := '[]'::pg_catalog.jsonb;
  v_alt_qid TEXT;
  v_alt_skill TEXT;
  v_required_count INT := 0;
  v_passed_count INT := 0;
  v_alt_passed BOOLEAN := false;
  v_award JSONB;
  v_is_math_pilot_lesson BOOLEAN := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('learning:' || v_uid::TEXT, 0)
  );

  IF p_course_id = 'course_math_01' THEN
    v_is_math_pilot_lesson := EXISTS (
      SELECT 1
      FROM bilimyol_private.math_pilot_objectives o
      WHERE o.target_lesson_id = p_lesson_id
    ) OR EXISTS (
      SELECT 1
      FROM public.lessons l
      WHERE l.id = p_lesson_id
        AND l.course_id = 'course_math_01'
        AND l.requires_mastery
    );
  END IF;

  IF v_is_math_pilot_lesson THEN
    SELECT n.course_id, n.status
    INTO v_course, v_math_status
    FROM bilimyol_private.math_progression(v_uid) n
    WHERE n.target_lesson_id = p_lesson_id;

    IF v_course IS NULL OR v_math_status IS DISTINCT FROM 'completed' THEN
      IF (v_course IS NOT NULL AND v_math_status IS DISTINCT FROM 'locked')
         OR EXISTS (
           SELECT 1
           FROM public.lessons l
           WHERE l.id = p_lesson_id
             AND l.course_id = 'course_math_01'
             AND l.is_published
             AND NOT l.is_archived
             AND NOT l.requires_mastery
             AND NOT EXISTS (
               SELECT 1
               FROM bilimyol_private.math_pilot_objectives o
               WHERE o.target_lesson_id = l.id
             )
         )
      THEN
        RAISE EXCEPTION 'Darsni yakunlash uchun ikkala tekshiruvdagi mashqlarni bajaring va ishlangan misolni qayta ko‘ring.' USING ERRCODE = '42501';
      END IF;
      RAISE EXCEPTION 'Avval tayanch mavzularni o‘zlashtiring.' USING ERRCODE = '42501';
    END IF;
  ELSIF p_course_id = 'course_computer_literacy_01' THEN
    SELECT l.course_id,
           l.skill_id,
           COALESCE((
             SELECT pg_catalog.jsonb_agg(
               pg_catalog.jsonb_build_object(
                 'qid', COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id',
                 'skill_id', l.skill_id
               )
               ORDER BY ord
             )
             FROM pg_catalog.jsonb_array_elements(
               CASE WHEN pg_catalog.jsonb_typeof(l.steps) = 'array' THEN l.steps ELSE '[]'::pg_catalog.jsonb END
             ) WITH ORDINALITY AS item(step, ord)
             WHERE NULLIF(COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id', '') IS NOT NULL
           ), '[]'::pg_catalog.jsonb)
    INTO v_course, v_skill, v_required_items
    FROM public.lessons l
    WHERE l.id = p_lesson_id
      AND l.course_id = 'course_computer_literacy_01'
      AND l.is_published
      AND NOT l.is_archived;

    v_required_count := pg_catalog.jsonb_array_length(v_required_items);
    IF v_course IS DISTINCT FROM p_course_id OR v_required_count = 0 THEN
      RAISE EXCEPTION 'Dars kursda topilmadi yoki savollari yo‘q.' USING ERRCODE = '22023';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM public.roadmap_nodes node
      WHERE node.course_id = v_course
        AND node.target_lesson_id = p_lesson_id
        AND node.is_active
        AND NOT EXISTS (
          SELECT 1
          FROM pg_catalog.jsonb_array_elements_text(COALESCE(node.prerequisites, '[]'::pg_catalog.jsonb)) AS required(node_id)
          WHERE NOT EXISTS (
            SELECT 1
            FROM public.roadmap_nodes prerequisite
            JOIN public.lesson_progress progress
              ON progress.lesson_id = prerequisite.target_lesson_id
             AND progress.user_id = v_uid
             AND progress.course_id = v_course
             AND progress.status = 'completed'
            WHERE prerequisite.id = required.node_id
              AND prerequisite.course_id = v_course
          )
        )
    ) THEN
      RAISE EXCEPTION 'Avval oldingi darslarni yakunlang.' USING ERRCODE = '42501';
    END IF;

    WITH latest_lesson_attempts AS (
      SELECT DISTINCT ON (aa.skill_id, aa.question_id)
        aa.skill_id,
        aa.question_id,
        aa.is_correct
      FROM public.answer_attempts aa
      WHERE aa.user_id = v_uid
        AND aa.course_id = v_course
        AND aa.skill_id = v_skill
        AND aa.lesson_id = p_lesson_id
      ORDER BY aa.skill_id, aa.question_id, aa.created_at DESC, aa.id DESC
    )
    SELECT pg_catalog.count(*) FILTER (WHERE COALESCE(la.is_correct, false) = true)::INT
    INTO v_passed_count
    FROM pg_catalog.jsonb_array_elements(v_required_items) AS req
    LEFT JOIN latest_lesson_attempts la
      ON la.skill_id = req->>'skill_id'
     AND la.question_id = req->>'qid';

    IF v_passed_count < pg_catalog.ceil(v_required_count * 0.8)::INT THEN
      RAISE EXCEPTION 'Darsni yakunlash uchun kamida 80 foiz savolga to‘g‘ri javob bering.' USING ERRCODE = '42501';
    END IF;
  ELSE
    SELECT l.course_id,
           COALESCE((
             SELECT pg_catalog.jsonb_agg(
               pg_catalog.jsonb_build_object(
                 'qid', COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id',
                 'skill_id', COALESCE(
                   NULLIF(COALESCE(
                     COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'skillId',
                     COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'skill_id'
                   ), ''),
                   l.skill_id
                 )
               )
               ORDER BY ord
             )
             FROM pg_catalog.jsonb_array_elements(
               CASE WHEN pg_catalog.jsonb_typeof(l.steps) = 'array' THEN l.steps ELSE '[]'::pg_catalog.jsonb END
             ) WITH ORDINALITY AS s(step, ord)
             WHERE NULLIF(COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id', '') IS NOT NULL
           ), '[]'::pg_catalog.jsonb),
           NULLIF(l.alternate_exercise->>'id', ''),
           COALESCE(NULLIF(COALESCE(l.alternate_exercise->>'skillId', l.alternate_exercise->>'skill_id'), ''), l.skill_id)
    INTO v_course, v_required_items, v_alt_qid, v_alt_skill
    FROM public.lessons l
    WHERE l.id = p_lesson_id AND l.is_published AND NOT l.is_archived;

    IF v_course IS NOT NULL AND pg_catalog.jsonb_array_length(v_required_items) = 0 THEN
      SELECT COALESCE(
        CASE
          WHEN NULLIF(l.reinforcement_exercise->>'id', '') IS NOT NULL THEN
            pg_catalog.jsonb_build_array(
              pg_catalog.jsonb_build_object(
                'qid', l.reinforcement_exercise->>'id',
                'skill_id', COALESCE(
                  NULLIF(COALESCE(l.reinforcement_exercise->>'skillId', l.reinforcement_exercise->>'skill_id'), ''),
                  l.skill_id
                )
              )
            )
        END,
        '[]'::pg_catalog.jsonb
      )
      INTO v_required_items
      FROM public.lessons l
      WHERE l.id = p_lesson_id;
    END IF;

    IF v_course IS NULL OR v_course IS DISTINCT FROM p_course_id THEN
      RAISE EXCEPTION 'Dars kursda topilmadi.' USING ERRCODE = '22023';
    END IF;

    v_required_count := pg_catalog.jsonb_array_length(v_required_items);
    IF v_required_count = 0 THEN
      RAISE EXCEPTION 'Darsning baholanadigan savollari topilmadi.' USING ERRCODE = '22023';
    END IF;

    WITH latest_lesson_attempts AS (
      SELECT DISTINCT ON (aa.skill_id, aa.question_id)
        aa.skill_id,
        aa.question_id,
        aa.is_correct
      FROM public.answer_attempts aa
      WHERE aa.user_id = v_uid
        AND aa.course_id = v_course
        AND aa.lesson_id = p_lesson_id
      ORDER BY aa.skill_id, aa.question_id, aa.created_at DESC, aa.id DESC
    )
    SELECT
      pg_catalog.count(*) FILTER (WHERE COALESCE(la.is_correct, false) = true)::INT,
      COALESCE((
        SELECT la_alt.is_correct
        FROM latest_lesson_attempts la_alt
        WHERE v_alt_qid IS NOT NULL
          AND la_alt.skill_id = v_alt_skill
          AND la_alt.question_id = v_alt_qid
      ), false)
    INTO v_passed_count, v_alt_passed
    FROM pg_catalog.jsonb_array_elements(v_required_items) AS req
    LEFT JOIN latest_lesson_attempts la
      ON la.skill_id = req->>'skill_id'
     AND la.question_id = req->>'qid';

    IF v_passed_count < v_required_count THEN
      IF NOT (v_passed_count = v_required_count - 1 AND v_alt_qid IS NOT NULL AND v_alt_passed) THEN
        RAISE EXCEPTION 'Dars javoblari serverda tasdiqlanmagan.' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  INSERT INTO public.lesson_progress (
    user_id, lesson_id, course_id, status, progress_percent, completed_at, updated_at
  )
  VALUES (v_uid, p_lesson_id, v_course, 'completed', 100, pg_catalog.now(), pg_catalog.now())
  ON CONFLICT (user_id, lesson_id) DO UPDATE SET
    status = 'completed',
    progress_percent = 100,
    completed_at = COALESCE(public.lesson_progress.completed_at, pg_catalog.now()),
    updated_at = pg_catalog.now();

  v_award := bilimyol_private.award_xp(v_uid, 20, 'lesson_completed_' || p_lesson_id);
  PERFORM public.record_learning_activity();

  RETURN pg_catalog.jsonb_build_object(
    'completed', true,
    'xp_awarded', CASE WHEN (v_award->>'awarded')::BOOLEAN THEN 20 ELSE 0 END
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.complete_lesson(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_lesson(text, text) TO authenticated, service_role;

-- 6. Preserve #33 (20261210000100_retire_programming_course.sql) retirement state for course_it
UPDATE public.courses SET is_active = false WHERE id = 'course_it' AND is_active IS DISTINCT FROM false;
UPDATE public.lessons SET is_published = false, is_archived = true WHERE course_id = 'course_it' AND (is_published IS DISTINCT FROM false OR is_archived IS DISTINCT FROM true);
UPDATE public.roadmap_nodes SET is_active = false WHERE course_id = 'course_it' AND is_active IS DISTINCT FROM false;
UPDATE public.questions SET is_placement = false WHERE course_id = 'course_it' AND is_placement IS DISTINCT FROM false;


-- 6b. Restore PR #9 (20261123175527_logic_curriculum.sql) 12-lesson 6-stage Logic curriculum
--     matching live Staging and Production databases (without reverting W2-B3 placement question fixes).
INSERT INTO public.lessons (id, course_id, skill_id, title, title_ru, summary, summary_ru, estimated_minutes, steps, reinforcement_exercise)
VALUES
  ('lesson_logic_starter', 'course_logic', 'skill_logic_puzzles', 'Rost va yolğon gaplar', 'Истина и ложь', 'Kutubxona e’lonida «Bugun oçiq» va «Soat neça?» yozilgan. Qaysi birini tekşira olasiz?', 'На объявлении «Сегодня открыто» и «Который час?». Что можно проверить?', 7, '[{"id":"lesson_logic_starter_v2_step_1","stepNumber":1,"type":"concept","title":"Vaziyat","titleRu":"Ситуация","content":"Kutubxona e’lonida «Bugun oçiq» va «Soat neça?» yozilgan. Qaysi birini tekşira olasiz?","contentRu":"На объявлении «Сегодня открыто» и «Который час?». Что можно проверить?"},{"id":"lesson_logic_starter_v2_step_2","stepNumber":2,"type":"visual_example","title":"Işlangan misol","titleRu":"Разбор примера","content":"E’lonni jadval bilan tekşiring. «Bugun oçiq» rost yoki yolğon böladi. Savol esa ma’lumot söraydi.","contentRu":"Сверьте объявление с расписанием. «Сегодня открыто» истинно или ложно. Вопрос запрашивает сведения.","media":{"id":"logic_truth","kind":"image","reviewStatus":"approved","language":"uz","title":"Mulohaza","titleRu":"Высказывания","source":"/lesson-media/logic/truth.png","alt":"E’lonni jadval bilan tekşiring. «Bugun oçiq» rost yoki yolğon böladi. Savol esa ma’lumot söraydi.","altRu":"Сверьте объявление с расписанием. «Сегодня открыто» истинно или ложно. Вопрос запрашивает сведения."}},{"id":"lesson_logic_starter_v2_step_3","stepNumber":3,"type":"interactive_question","title":"Birinçi uriniş","titleRu":"Первая попытка","content":"Variantni tanlang.","contentRu":"Выберите вариант.","interactiveQuestion":{"id":"q_lesson_logic_starter_v2_1","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"Qaysi gapni rost yoki yolğon deyiş mumkin? A) Soat neça? B) Avtobus soat 9 da ketadi. C) Eşikni yoping.","textRu":"Что может быть истинным или ложным? A) Который час? B) Автобус уходит в 9. C) Закройте дверь.","options":["A","B","C"],"correctIndex":1,"difficulty":"easy","explanation":"B jadval bilan tekşiriladi. A savol, C buyruq.","explanationRu":"B проверяется по расписанию. A — вопрос, C — приказ."}},{"id":"lesson_logic_starter_v2_step_4","stepNumber":4,"type":"interactive_question","title":"Yangi vaziyat","titleRu":"Новая ситуация","content":"Qoidani yangi misolga qöllang.","contentRu":"Примените правило в новом примере.","interactiveQuestion":{"id":"q_lesson_logic_starter_v2_2","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"Soat 9 da belgilangan avtobus 9:15 da ketdi. «U 9 da ketdi» qanday? A) Rost B) Savol C) Yolğon","textRu":"Автобус отправился в 9:15. «Он отправился в 9» — это A) истина B) вопрос C) ложь.","options":["A","B","C"],"correctIndex":2,"difficulty":"easy","explanation":"Gap tekşiriladi, lekin haqiqiy vaqtga mos kelmaydi.","explanationRu":"Высказывание можно проверить, но оно не соответствует времени."}}]'::jsonb, '{"id":"q_lesson_logic_starter_v2_3","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"«Derazani oçing» qaysi turga kiradi? A) Buyruq B) Mulohaza C) Savol","textRu":"«Откройте окно» — это A) указание B) высказывание C) вопрос.","options":["A","B","C"],"correctIndex":0,"difficulty":"easy","explanation":"Buyruq harakatni söraydi, fakt bildirmaydi.","explanationRu":"Указание просит выполнить действие и ничего не утверждает."}'::jsonb),
  ('lesson_logic_foundation_02', 'course_logic', 'skill_logic_puzzles', 'Mulohazani inkor qiliş', 'Отрицание высказывания', 'Guruhdagi hamma odam keldi degan gapni bitta dalil bilan qanday rad etasiz?', 'Как одним наблюдением опровергнуть фразу «Все пришли»?', 7, '[{"id":"lesson_logic_foundation_02_v2_step_1","stepNumber":1,"type":"concept","title":"Vaziyat","titleRu":"Ситуация","content":"Guruhdagi hamma odam keldi degan gapni bitta dalil bilan qanday rad etasiz?","contentRu":"Как одним наблюдением опровергнуть фразу «Все пришли»?"},{"id":"lesson_logic_foundation_02_v2_step_2","stepNumber":2,"type":"visual_example","title":"Işlangan misol","titleRu":"Разбор примера","content":"«Hamma keldi» gapining inkori «Kamida bir kişi kelmadi». Bitta kelmagan kişi kifoya.","contentRu":"Отрицание «Все пришли» — «Хотя бы один не пришёл». Достаточно одного отсутствующего."},{"id":"lesson_logic_foundation_02_v2_step_3","stepNumber":3,"type":"interactive_question","title":"Birinçi uriniş","titleRu":"Первая попытка","content":"Variantni tanlang.","contentRu":"Выберите вариант.","interactiveQuestion":{"id":"q_lesson_logic_foundation_02_v2_1","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"«Barça daftarlar kök» gapining inkori qaysi? A) Heç biri kök emas B) Kamida bittasi kök emas C) Bittasi kök","textRu":"Отрицание «Все тетради синие»: A) ни одна не синяя B) хотя бы одна не синяя C) одна синяя.","options":["A","B","C"],"correctIndex":1,"difficulty":"easy","explanation":"Bitta kök bölmagan daftar umumiy da’voni rad etadi.","explanationRu":"Достаточно одной несиней тетради."}},{"id":"lesson_logic_foundation_02_v2_step_4","stepNumber":4,"type":"interactive_question","title":"Yangi vaziyat","titleRu":"Новая ситуация","content":"Qoidani yangi misolga qöllang.","contentRu":"Примените правило в новом примере.","interactiveQuestion":{"id":"q_lesson_logic_foundation_02_v2_2","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"«Heç kim keçikmadi» gapini rad eting. A) Kamida bir kişi keçikdi B) Hamma keçikdi C) Hamma vaqtida keldi","textRu":"Опровергните «Никто не опоздал». A) хотя бы один опоздал B) все опоздали C) все пришли вовремя.","options":["A","B","C"],"correctIndex":0,"difficulty":"easy","explanation":"Hamma keçikişi şart emas. Bitta holat yetarli.","explanationRu":"Все опаздывать не обязаны. Достаточно одного случая."}}]'::jsonb, '{"id":"q_lesson_logic_foundation_02_v2_3","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"«Kamida bitta fayl tayyor» inkori qaysi? A) Hamma fayl tayyor B) Ayrimlari tayyor C) Heç biri tayyor emas","textRu":"Отрицание «Хотя бы один файл готов»: A) все готовы B) некоторые готовы C) ни один не готов.","options":["A","B","C"],"correctIndex":2,"difficulty":"easy","explanation":"Bitta ham tayyor bölmasa, dastlabki gap yolğon.","explanationRu":"Если ни один не готов, исходное утверждение ложно."}'::jsonb),
  ('lesson_logic_connectives', 'course_logic', 'skill_logic_puzzles', '«Va» hamda «yoki»', '«И» и «или»', 'Sayohatga daftar va ruçka kerak. Faqat bittasini olganingizda şart bajariladimi?', 'Для поездки нужны тетрадь и ручка. Достаточно взять одно?', 7, '[{"id":"lesson_logic_connectives_v2_step_1","stepNumber":1,"type":"concept","title":"Vaziyat","titleRu":"Ситуация","content":"Sayohatga daftar va ruçka kerak. Faqat bittasini olganingizda şart bajariladimi?","contentRu":"Для поездки нужны тетрадь и ручка. Достаточно взять одно?"},{"id":"lesson_logic_connectives_v2_step_2","stepNumber":2,"type":"visual_example","title":"Işlangan misol","titleRu":"Разбор примера","content":"«A va B» uçun ikkalasi ham kerak. Darsdagi «A yoki B» kamida bittasini anglatadi. Ikki javob rost bölişi ham mumkin.","contentRu":"Для «A и B» нужны оба условия. Здесь «A или B» означает хотя бы одно и допускает оба.","media":{"id":"logic_gates","kind":"image","reviewStatus":"approved","language":"uz","title":"Mantiqiy boğlovçilar","titleRu":"Связки","source":"/lesson-media/logic/gates.png","alt":"«A va B» uçun ikkalasi ham kerak. Darsdagi «A yoki B» kamida bittasini anglatadi. Ikki javob rost bölişi ham mumkin.","altRu":"Для «A и B» нужны оба условия. Здесь «A или B» означает хотя бы одно и допускает оба."}},{"id":"lesson_logic_connectives_v2_step_3","stepNumber":3,"type":"interactive_question","title":"Birinçi uriniş","titleRu":"Первая попытка","content":"Variantni tanlang.","contentRu":"Выберите вариант.","interactiveQuestion":{"id":"q_lesson_logic_connectives_v2_1","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"Ruçka bor, daftar yöq. «Daftar va ruçka bor» qaysi? A) Rost B) Yolğon C) Bilib bölmaydi","textRu":"Ручка есть, тетради нет. «Есть и тетрадь, и ручка» — A) истинно B) ложно C) неизвестно.","options":["A","B","C"],"correctIndex":1,"difficulty":"easy","explanation":"«Va»da bitta yolğon şart butun gapni yolğon qiladi.","explanationRu":"Для «и» ложность одного условия делает ложным всё высказывание."}},{"id":"lesson_logic_connectives_v2_step_4","stepNumber":4,"type":"interactive_question","title":"Yangi vaziyat","titleRu":"Новая ситуация","content":"Qoidani yangi misolga qöllang.","contentRu":"Примените правило в новом примере.","interactiveQuestion":{"id":"q_lesson_logic_connectives_v2_2","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"Ham kitob, ham jurnal bor. «Kamida bittasi bor» qaysi? A) Yolğon B) Noma’lum C) Rost","textRu":"Есть и книга, и журнал. «Есть хотя бы одно» — A) ложно B) неизвестно C) истинно.","options":["A","B","C"],"correctIndex":2,"difficulty":"easy","explanation":"Ikkita mavjud narsa ham kamida bitta degani.","explanationRu":"Два предмета удовлетворяют условию «хотя бы один»."}}]'::jsonb, '{"id":"q_lesson_logic_connectives_v2_3","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"Faylni USB yoki email orqali yuboriş mumkin, ikkalasi ham ruxsat. Email yetadimi? A) Ha B) Yöq, ikkalasi şart C) Faqat USB","textRu":"Разрешены USB и email, достаточно любого. Хватит ли email? A) да B) нет, нужны оба C) только USB.","options":["A","B","C"],"correctIndex":0,"difficulty":"easy","explanation":"Email berilgan ikki imkoniyatdan biri.","explanationRu":"Email — один из двух разрешённых способов."}'::jsonb),
  ('lesson_logic_puzzles_01', 'course_logic', 'skill_logic_puzzles', 'Şartdan töğri xulosa', 'Вывод из условия', '«Agar iş topşirilsa, tasdiq keladi». İş topşirilgan. Endi nimani kutasiz?', '«Если работа отправлена, приходит подтверждение». Работа отправлена. Чего ждать?', 7, '[{"id":"lesson_logic_puzzles_01_v2_step_1","stepNumber":1,"type":"concept","title":"Vaziyat","titleRu":"Ситуация","content":"«Agar iş topşirilsa, tasdiq keladi». İş topşirilgan. Endi nimani kutasiz?","contentRu":"«Если работа отправлена, приходит подтверждение». Работа отправлена. Чего ждать?"},{"id":"lesson_logic_puzzles_01_v2_step_2","stepNumber":2,"type":"visual_example","title":"Işlangan misol","titleRu":"Разбор примера","content":"«Agar A bölsa, B» qoidasi va A ma’lum bölsa, B kelib çiqadi. B ning özi A ni isbotlamaydi.","contentRu":"Из «если A, то B» и известного A следует B. Само B не доказывает A."},{"id":"lesson_logic_puzzles_01_v2_step_3","stepNumber":3,"type":"interactive_question","title":"Birinçi uriniş","titleRu":"Первая попытка","content":"Variantni tanlang.","contentRu":"Выберите вариант.","interactiveQuestion":{"id":"q_lesson_logic_puzzles_01_v2_1","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"Qoidaga köra elektr uzilsa, ogohlantiriş yonadi. Elektr uzildi. A) Ogohlantiriş yonadi B) Yonmaydi C) Noma’lum","textRu":"При отключении электричества загорается сигнал. Электричество отключилось. A) сигнал загорится B) не загорится C) неизвестно.","options":["A","B","C"],"correctIndex":0,"difficulty":"easy","explanation":"Qoidada yetarli şart bajarildi.","explanationRu":"Достаточное условие выполнено."}},{"id":"lesson_logic_puzzles_01_v2_step_4","stepNumber":4,"type":"interactive_question","title":"Yangi vaziyat","titleRu":"Новая ситуация","content":"Qoidani yangi misolga qöllang.","contentRu":"Примените правило в новом примере.","interactiveQuestion":{"id":"q_lesson_logic_puzzles_01_v2_2","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"Agar yağingarçilik bölsa, musobaqa zalda. Musobaqa zalda. Nima aniq? A) Yağingarçilik böldi B) U bölmadi C) Sabab noma’lum","textRu":"Если осадки, соревнование в зале. Соревнование в зале. Что известно? A) были осадки B) осадков не было C) причина неизвестна.","options":["A","B","C"],"correctIndex":2,"difficulty":"easy","explanation":"Zal tanlanişining boşqa sababi ham bölişi mumkin.","explanationRu":"Зал могли выбрать по другой причине."}}]'::jsonb, '{"id":"q_lesson_logic_puzzles_01_v2_3","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"Agar ruxsat berilsa, karta faollaşadi. Ruxsat berildi. A) Karta faol emas B) Karta faol C) Sabab noma’lum","textRu":"При выдаче разрешения карта активируется. Разрешение выдано. A) карта неактивна B) карта активна C) неизвестно.","options":["A","B","C"],"correctIndex":1,"difficulty":"easy","explanation":"A bajarilgani B ni kafolatlaydi.","explanationRu":"Выполнение A гарантирует B."}'::jsonb),
  ('lesson_logic_reverse', 'course_logic', 'skill_logic_puzzles', 'Teskari xulosani tekşiriş', 'Проверка обратного вывода', 'Agar avtobus yölga çiqsa, çiroği yonadi. Çiroq yonmagan. Avtobus yölga çiqqanmi?', 'Если автобус выехал, горит его фонарь. Фонарь не горит. Автобус выехал?', 7, '[{"id":"lesson_logic_reverse_v2_step_1","stepNumber":1,"type":"concept","title":"Vaziyat","titleRu":"Ситуация","content":"Agar avtobus yölga çiqsa, çiroği yonadi. Çiroq yonmagan. Avtobus yölga çiqqanmi?","contentRu":"Если автобус выехал, горит его фонарь. Фонарь не горит. Автобус выехал?"},{"id":"lesson_logic_reverse_v2_step_2","stepNumber":2,"type":"visual_example","title":"Işlangan misol","titleRu":"Разбор примера","content":"Agar A ⇒ B va B yolğon bölsa, A ham yolğon. A yolğon bölsa, B haqida umumiy xulosa yöq.","contentRu":"Из A ⇒ B и отсутствия B следует отсутствие A. Из отсутствия A вывод о B не следует.","media":{"id":"logic_counterexample","kind":"image","reviewStatus":"approved","language":"uz","title":"Xulosa va qarşi misol","titleRu":"Вывод и контрпример","source":"/lesson-media/logic/counterexample.png","alt":"Agar A ⇒ B va B yolğon bölsa, A ham yolğon. A yolğon bölsa, B haqida umumiy xulosa yöq.","altRu":"Из A ⇒ B и отсутствия B следует отсутствие A. Из отсутствия A вывод о B не следует."}},{"id":"lesson_logic_reverse_v2_step_3","stepNumber":3,"type":"interactive_question","title":"Birinçi uriniş","titleRu":"Первая попытка","content":"Variantni tanlang.","contentRu":"Выберите вариант.","interactiveQuestion":{"id":"q_lesson_logic_reverse_v2_1","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"Karta işlasa, panel yaşil yonadi. Panel yaşil emas. A) Karta işlaydi B) İşlamaydi C) Noma’lum","textRu":"Рабочая карта включает зелёный индикатор. Индикатор не зелёный. A) карта работает B) не работает C) неизвестно.","options":["A","B","C"],"correctIndex":1,"difficulty":"medium","explanation":"Karta işlaganida panel yaşil bölar edi.","explanationRu":"При рабочей карте индикатор был бы зелёным."}},{"id":"lesson_logic_reverse_v2_step_4","stepNumber":4,"type":"interactive_question","title":"Yangi vaziyat","titleRu":"Новая ситуация","content":"Qoidani yangi misolga qöllang.","contentRu":"Примените правило в новом примере.","interactiveQuestion":{"id":"q_lesson_logic_reverse_v2_2","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"«Agar kutubxona oçiq bölsa, çiroği yonadi». U yopiq. Çiroq qanday? A) Öçgan B) Yonib turibdi C) Noma’lum","textRu":"Если библиотека открыта, горит свет. Она закрыта. Что со светом? A) погашен B) горит C) неизвестно.","options":["A","B","C"],"correctIndex":2,"difficulty":"medium","explanation":"Yopiq binoda ham navbatçi çiroqni yoqib qöyişi mumkin.","explanationRu":"Свет мог оставить дежурный."}}]'::jsonb, '{"id":"q_lesson_logic_reverse_v2_3","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"Agar fayl yuklansa, röyxatda körinadi. Röyxatda yöq. A) Yuklanmagan B) Yuklangan C) Xulosa yöq","textRu":"Загруженный файл есть в списке. Его нет в списке. A) не загружен B) загружен C) вывода нет.","options":["A","B","C"],"correctIndex":0,"difficulty":"medium","explanation":"Qoidaga zid holatni A ni inkor qilib yeçasiz.","explanationRu":"По правилу отсутствие результата исключает исходное условие."}'::jsonb),
  ('lesson_logic_counterexample', 'course_logic', 'skill_logic_puzzles', 'Qarşi misol', 'Контрпример', '«Barça juft sonlar 4 ga bölinadi» degan gapni tekşiring.', 'Проверьте утверждение «Все чётные числа делятся на 4».', 7, '[{"id":"lesson_logic_counterexample_v2_step_1","stepNumber":1,"type":"concept","title":"Vaziyat","titleRu":"Ситуация","content":"«Barça juft sonlar 4 ga bölinadi» degan gapni tekşiring.","contentRu":"Проверьте утверждение «Все чётные числа делятся на 4»."},{"id":"lesson_logic_counterexample_v2_step_2","stepNumber":2,"type":"visual_example","title":"Işlangan misol","titleRu":"Разбор примера","content":"6 juft, lekin 4 ga bölinmaydi. U da’voning doirasiga kiradi va aytilgan xususiyatga ega emas.","contentRu":"6 — чётное, но на 4 не делится. Оно входит в область утверждения и нарушает свойство."},{"id":"lesson_logic_counterexample_v2_step_3","stepNumber":3,"type":"interactive_question","title":"Birinçi uriniş","titleRu":"Первая попытка","content":"Variantni tanlang.","contentRu":"Выберите вариант.","interactiveQuestion":{"id":"q_lesson_logic_counterexample_v2_1","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"«Barça törtburçaklar kvadrat» gapiga qarşi misol. A) Uçburçak B) Kvadrat C) Tomonlari 2 va 5 töğri törtburçak","textRu":"Контрпример к «Все четырёхугольники — квадраты»: A) треугольник B) квадрат C) прямоугольник 2 на 5.","options":["A","B","C"],"correctIndex":2,"difficulty":"medium","explanation":"C törtburçak, tomonlari teng emas.","explanationRu":"C — четырёхугольник с неравными сторонами."}},{"id":"lesson_logic_counterexample_v2_step_4","stepNumber":4,"type":"interactive_question","title":"Yangi vaziyat","titleRu":"Новая ситуация","content":"Qoidani yangi misolga qöllang.","contentRu":"Примените правило в новом примере.","interactiveQuestion":{"id":"q_lesson_logic_counterexample_v2_2","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"«Barça juft sonlar 10 dan katta» gapiga qarşi misol. A) 6 B) 11 C) 12","textRu":"Контрпример к «Все чётные числа больше 10»: A) 6 B) 11 C) 12.","options":["A","B","C"],"correctIndex":0,"difficulty":"medium","explanation":"6 juft va 10 dan kiçik.","explanationRu":"6 — чётное и меньше 10."}}]'::jsonb, '{"id":"q_lesson_logic_counterexample_v2_3","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"«Barça A lar B» ga qarşi misol nimaga ega? A) Faqat B B) A, lekin B emas C) A va B","textRu":"Каким должен быть контрпример к «Все A — B»? A) только B B) A, но не B C) A и B.","options":["A","B","C"],"correctIndex":1,"difficulty":"medium","explanation":"Misol da’voning A doirasida bölişi kerak.","explanationRu":"Пример должен относиться к области A."}'::jsonb),
  ('lesson_logic_argument_map', 'course_logic', 'skill_logic_puzzles', 'Dalil xaritasi', 'Карта аргумента', 'Xabarda xulosani toping va uni qaysi ikki gap birga asoslaşini köring.', 'Найдите вывод в сообщении и два суждения, которые вместе его поддерживают.', 7, '[{"id":"lesson_logic_argument_map_v2_step_1","stepNumber":1,"type":"concept","title":"Vaziyat","titleRu":"Ситуация","content":"Xabarda xulosani toping va uni qaysi ikki gap birga asoslaşini köring.","contentRu":"Найдите вывод в сообщении и два суждения, которые вместе его поддерживают."},{"id":"lesson_logic_argument_map_v2_step_2","stepNumber":2,"type":"visual_example","title":"Işlangan misol","titleRu":"Разбор примера","content":"Barça olma meva. Bu olma. Ikkala dalil birga «bu meva» xulosasini beradi.","contentRu":"Все яблоки — фрукты. Это яблоко. Вместе эти посылки дают вывод «Это фрукт».","media":{"id":"logic_argument","kind":"image","reviewStatus":"approved","language":"uz","title":"Dalil va da’vo","titleRu":"Аргумент и данные","source":"/lesson-media/logic/argument.png","alt":"Barça olma meva. Bu olma. Ikkala dalil birga «bu meva» xulosasini beradi.","altRu":"Все яблоки — фрукты. Это яблоко. Вместе эти посылки дают вывод «Это фрукт»."}},{"id":"lesson_logic_argument_map_v2_step_3","stepNumber":3,"type":"interactive_question","title":"Birinçi uriniş","titleRu":"Первая попытка","content":"Variantni tanlang.","contentRu":"Выберите вариант.","interactiveQuestion":{"id":"q_lesson_logic_argument_map_v2_1","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"Barça musobaqa iştirokçilari röyxatda. Zebo musobaqada qatnaşadi. Xulosa? A) Zebo röyxatda B) Zebo ğolib C) Hamma Zebo bilan bir guruhda","textRu":"Все участники в списке. Зебо участвует. Вывод: A) Зебо в списке B) Зебо победит C) все в одной группе с Зебо.","options":["A","B","C"],"correctIndex":0,"difficulty":"medium","explanation":"Ikki dalil röyxatga oid, ğolibga oid dalil yöq.","explanationRu":"Общие сведения и частный случай дают вывод о списке."}},{"id":"lesson_logic_argument_map_v2_step_4","stepNumber":4,"type":"interactive_question","title":"Yangi vaziyat","titleRu":"Новая ситуация","content":"Qoidani yangi misolga qöllang.","contentRu":"Примените правило в новом примере.","interactiveQuestion":{"id":"q_lesson_logic_argument_map_v2_2","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"«Sumkada uç kitob, men bittasini oldim, demak ikkita qoldi.» Xulosa qaysi? A) Uç kitob bor edi B) Bittasini oldim C) Ikkita qoldi","textRu":"«В сумке было три книги, я взял одну, значит осталось две». Вывод: A) было три B) взял одну C) осталось две.","options":["A","B","C"],"correctIndex":2,"difficulty":"medium","explanation":"C avvalgi ikkita gap asosida kelib çiqadi.","explanationRu":"C следует из первых двух суждений."}}]'::jsonb, '{"id":"q_lesson_logic_argument_map_v2_3","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"«Bu A. Barça A lar B» ni nima yakunlaydi? A) Bu A emas B) Bu B C) Hamma B lar A","textRu":"«Это A. Все A — B». Вывод: A) это не A B) это B C) все B — A.","options":["A","B","C"],"correctIndex":1,"difficulty":"medium","explanation":"A ga tegişli obyektga umumiy qoida tatbiq etiladi.","explanationRu":"Общее правило применяется к объекту A."}'::jsonb),
  ('lesson_logic_evidence', 'course_logic', 'skill_logic_puzzles', 'Dalilning çegarasi', 'Граница доказательства', '«Tekşirilgan ikki sinfda usul foyda berdi» degan xabarni öqing. Butun maktab haqida nima deyiş mumkin?', '«В двух проверенных классах метод помог». Что можно сказать обо всей школе?', 7, '[{"id":"lesson_logic_evidence_v2_step_1","stepNumber":1,"type":"concept","title":"Vaziyat","titleRu":"Ситуация","content":"«Tekşirilgan ikki sinfda usul foyda berdi» degan xabarni öqing. Butun maktab haqida nima deyiş mumkin?","contentRu":"«В двух проверенных классах метод помог». Что можно сказать обо всей школе?"},{"id":"lesson_logic_evidence_v2_step_2","stepNumber":2,"type":"visual_example","title":"Işlangan misol","titleRu":"Разбор примера","content":"Ma’lumot ikki sinfni qamrab oladi. Boşqa sinflarga xulosa yoyişdan oldin ularni ham tekşiramiz.","contentRu":"Данные относятся к двум классам. Для вывода о других классах нужны их данные."},{"id":"lesson_logic_evidence_v2_step_3","stepNumber":3,"type":"interactive_question","title":"Birinçi uriniş","titleRu":"Первая попытка","content":"Variantni tanlang.","contentRu":"Выберите вариант.","interactiveQuestion":{"id":"q_lesson_logic_evidence_v2_1","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"Uç avtobusdan biri keçikdi. Nima aniq? A) Hamma avtobus keçikadi B) Uçta kuzatuvda bitta keçikiş bor C) Ertaga ham bittasi keçikadi","textRu":"Один из трёх наблюдаемых автобусов опоздал. Что установлено? A) все опаздывают B) в трёх наблюдениях одно опоздание C) завтра один опоздает.","options":["A","B","C"],"correctIndex":1,"difficulty":"medium","explanation":"B da’vo kuzatuvlar doirasida qoladi.","explanationRu":"B остаётся в пределах наблюдений."}},{"id":"lesson_logic_evidence_v2_step_4","stepNumber":4,"type":"interactive_question","title":"Yangi vaziyat","titleRu":"Новая ситуация","content":"Qoidani yangi misolga qöllang.","contentRu":"Примените правило в новом примере.","interactiveQuestion":{"id":"q_lesson_logic_evidence_v2_2","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"Xabar «barça içimliklar sovuq» deydi. Eng mos tekşiruv? A) Xabarning layklarini sanaş B) Bitta rasmni köriş C) Har bir içimlik haroratini ölçaş","textRu":"«Все напитки холодные». Как это проверить? A) подсчитать лайки B) посмотреть одно фото C) измерить температуру каждого.","options":["A","B","C"],"correctIndex":2,"difficulty":"medium","explanation":"Ölçov aynan da’vodagi haroratni va töliq doirani tekşiradi.","explanationRu":"Измерение проверяет требуемое свойство у всех объектов."}}]'::jsonb, '{"id":"q_lesson_logic_evidence_v2_3","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"Bitta maktabdan olingan natija haqida qaysi gap ehtiyotkor? A) Şu maktabda kuzatildi B) Butun şaharda rost C) Keyingi yilda ham aynan şunday","textRu":"Как осторожно описать данные одной школы? A) наблюдали в этой школе B) так во всём городе C) так же будет в следующем году.","options":["A","B","C"],"correctIndex":0,"difficulty":"medium","explanation":"Dalilning joy va vaqt doirasini saqlang.","explanationRu":"Сохраняйте границы данных по месту и времени."}'::jsonb),
  ('lesson_logic_patterns_01', 'course_logic', 'skill_logic_patterns', 'Ketma-ketlikdagi özgariş', 'Изменения в последовательности', 'Bir daftar 3 ming, ikkitasi 6 ming, uçtasi 9 ming. Narxdagi har bir qadamni yozing.', 'Одна тетрадь стоит 3 тысячи, две — 6, три — 9. Как меняется стоимость?', 7, '[{"id":"lesson_logic_patterns_01_v2_step_1","stepNumber":1,"type":"concept","title":"Vaziyat","titleRu":"Ситуация","content":"Bir daftar 3 ming, ikkitasi 6 ming, uçtasi 9 ming. Narxdagi har bir qadamni yozing.","contentRu":"Одна тетрадь стоит 3 тысячи, две — 6, три — 9. Как меняется стоимость?"},{"id":"lesson_logic_patterns_01_v2_step_2","stepNumber":2,"type":"visual_example","title":"Işlangan misol","titleRu":"Разбор примера","content":"3 → 6 → 9. Har safar +3. Keyingi qiymat 12. Qoidani ayting, söng yangi hadni hisoblang.","contentRu":"3 → 6 → 9. Каждый раз +3. Далее 12. Сначала назовите правило, затем считайте.","media":{"id":"logic_patterns","kind":"image","reviewStatus":"approved","language":"uz","title":"Qonuniyatlar","titleRu":"Закономерности","source":"/lesson-media/logic/patterns.png","alt":"3 → 6 → 9. Har safar +3. Keyingi qiymat 12. Qoidani ayting, söng yangi hadni hisoblang.","altRu":"3 → 6 → 9. Каждый раз +3. Далее 12. Сначала назовите правило, затем считайте."}},{"id":"lesson_logic_patterns_01_v2_step_3","stepNumber":3,"type":"interactive_question","title":"Birinçi uriniş","titleRu":"Первая попытка","content":"Variantni tanlang.","contentRu":"Выберите вариант.","interactiveQuestion":{"id":"q_lesson_logic_patterns_01_v2_1","courseId":"course_logic","skillId":"skill_logic_patterns","text":"Qoida har qadamda +4. 2, 6, 10, … Keyingi? A) 12 B) 14 C) 16","textRu":"Правило +4. 2, 6, 10, … Что дальше? A) 12 B) 14 C) 16.","options":["A","B","C"],"correctIndex":1,"difficulty":"medium","explanation":"10 + 4 = 14.","explanationRu":"10 + 4 = 14."}},{"id":"lesson_logic_patterns_01_v2_step_4","stepNumber":4,"type":"interactive_question","title":"Yangi vaziyat","titleRu":"Новая ситуация","content":"Qoidani yangi misolga qöllang.","contentRu":"Примените правило в новом примере.","interactiveQuestion":{"id":"q_lesson_logic_patterns_01_v2_2","courseId":"course_logic","skillId":"skill_logic_patterns","text":"Qoida har qadamda ×2. 3, 6, 12, … Keyingi? A) 15 B) 18 C) 24","textRu":"Правило ×2. 3, 6, 12, … Что дальше? A) 15 B) 18 C) 24.","options":["A","B","C"],"correctIndex":2,"difficulty":"medium","explanation":"12 ni ikki baravar qilsak, 24 böladi.","explanationRu":"Удвоение 12 даёт 24."}}]'::jsonb, '{"id":"q_lesson_logic_patterns_01_v2_3","courseId":"course_logic","skillId":"skill_logic_patterns","text":"10, 7, 4. Har gal bir xil farq. Qaysi qoida? A) −3 B) +3 C) ÷3","textRu":"10, 7, 4. Разность постоянна. Какое правило? A) −3 B) +3 C) ÷3.","options":["A","B","C"],"correctIndex":0,"difficulty":"medium","explanation":"Har ikki oraliqda ham uç kamaygan.","explanationRu":"На обоих переходах число уменьшилось на три."}'::jsonb),
  ('lesson_logic_rules', 'course_logic', 'skill_logic_patterns', 'Bir neçta qoida', 'Несколько возможных правил', 'Qisqa ketma-ketlikka ikki xil qoida ham mos kelişi mumkin. Ularni qaysi yangi had ajratadi?', 'К короткой последовательности могут подходить два правила. Какой новый член их различит?', 7, '[{"id":"lesson_logic_rules_v2_step_1","stepNumber":1,"type":"concept","title":"Vaziyat","titleRu":"Ситуация","content":"Qisqa ketma-ketlikka ikki xil qoida ham mos kelişi mumkin. Ularni qaysi yangi had ajratadi?","contentRu":"К короткой последовательности могут подходить два правила. Какой новый член их различит?"},{"id":"lesson_logic_rules_v2_step_2","stepNumber":2,"type":"visual_example","title":"Işlangan misol","titleRu":"Разбор примера","content":"2, 4, 6 dan söng «har doim +2» 8 ni beradi, «2,4,6 takrorlanadi» 2 ni beradi. Törtinçi had qoidalarni ajratadi.","contentRu":"После 2, 4, 6 правило «всегда +2» даёт 8, а повтор «2, 4, 6» даёт 2. Четвёртый член различает правила."},{"id":"lesson_logic_rules_v2_step_3","stepNumber":3,"type":"interactive_question","title":"Birinçi uriniş","titleRu":"Первая попытка","content":"Variantni tanlang.","contentRu":"Выберите вариант.","interactiveQuestion":{"id":"q_lesson_logic_rules_v2_1","courseId":"course_logic","skillId":"skill_logic_patterns","text":"2,4,6,2 berildi. Mos qoida? A) +2 B) 2,4,6 takrori C) ×2","textRu":"Дано 2, 4, 6, 2. Какое правило подходит? A) +2 B) повтор 2, 4, 6 C) ×2.","options":["A","B","C"],"correctIndex":1,"difficulty":"medium","explanation":"+2 törtinçi joyda 8 beradi.","explanationRu":"Правило +2 дало бы четвёртым числом 8."}},{"id":"lesson_logic_rules_v2_step_4","stepNumber":4,"type":"interactive_question","title":"Yangi vaziyat","titleRu":"Новая ситуация","content":"Qoidani yangi misolga qöllang.","contentRu":"Примените правило в новом примере.","interactiveQuestion":{"id":"q_lesson_logic_rules_v2_2","courseId":"course_logic","skillId":"skill_logic_patterns","text":"1,2,4. «×2» va «+1,+2,+1,+2…» farazlari. Keyingi had 8 bölsa, qaysi biri mos? A) ×2 B) Ikkinçi C) Ikkalasi","textRu":"1, 2, 4. Гипотезы: «×2» и «+1, +2, +1, +2…». Следующий член 8. Что подходит? A) ×2 B) второе C) оба.","options":["A","B","C"],"correctIndex":0,"difficulty":"medium","explanation":"Ikkinçi qoida 4 dan söng 5 ni beradi.","explanationRu":"Второе правило дало бы 5."}}]'::jsonb, '{"id":"q_lesson_logic_rules_v2_3","courseId":"course_logic","skillId":"skill_logic_patterns","text":"Ikki faraz bir xil navbatdagi natijani beradi. Eng yaxşi qadam? A) Ilk farazni tanlaş B) Ikkalasi ham isbotlangan deyiş C) Başorat farq qiladigan navbatni tekşiriş","textRu":"Две гипотезы дают одинаковый ближайший результат. Как их различить? A) выбрать первую B) принять обе как доказанные C) проверить шаг, где прогнозы расходятся.","options":["A","B","C"],"correctIndex":2,"difficulty":"medium","explanation":"Farqlovçi ma’lumot taxminlarni sinaş imkonini beradi.","explanationRu":"Различающее наблюдение позволяет проверить гипотезы."}'::jsonb),
  ('lesson_logic_constraints', 'course_logic', 'skill_logic_patterns', 'Çeklovli jadval', 'Расписание с ограничениями', 'Uçta tadbir bir vaqtda bölmasligi kerak. Qaysi örinlardan boşlaş qulay?', 'Три события не могут иметь одно время. С чего начать расстановку?', 7, '[{"id":"lesson_logic_constraints_v2_step_1","stepNumber":1,"type":"concept","title":"Vaziyat","titleRu":"Ситуация","content":"Uçta tadbir bir vaqtda bölmasligi kerak. Qaysi örinlardan boşlaş qulay?","contentRu":"Три события не могут иметь одно время. С чего начать расстановку?"},{"id":"lesson_logic_constraints_v2_step_2","stepNumber":2,"type":"visual_example","title":"Işlangan misol","titleRu":"Разбор примера","content":"A B dan oldin, C oxirida. Avval C ni joylang. Qolgan örinlarda A, B böladi.","contentRu":"A раньше B, C последний. Сначала поставьте C. Оставшиеся места займут A и B.","media":{"id":"logic_schedule","kind":"image","reviewStatus":"approved","language":"uz","title":"Tatbiq","titleRu":"Применение","source":"/lesson-media/logic/schedule.png","alt":"A B dan oldin, C oxirida. Avval C ni joylang. Qolgan örinlarda A, B böladi.","altRu":"A раньше B, C последний. Сначала поставьте C. Оставшиеся места займут A и B."}},{"id":"lesson_logic_constraints_v2_step_3","stepNumber":3,"type":"interactive_question","title":"Birinçi uriniş","titleRu":"Первая попытка","content":"Variantni tanlang.","contentRu":"Выберите вариант.","interactiveQuestion":{"id":"q_lesson_logic_constraints_v2_1","courseId":"course_logic","skillId":"skill_logic_patterns","text":"A B dan oldin, C oxirida. Mos jadval? A) B,A,C B) A,B,C C) C,A,B","textRu":"A раньше B, C последний. Подходящий порядок: A) B, A, C B) A, B, C C) C, A, B.","options":["A","B","C"],"correctIndex":1,"difficulty":"medium","explanation":"Har ikki şart birga bajarilişi kerak.","explanationRu":"Оба ограничения должны выполняться одновременно."}},{"id":"lesson_logic_constraints_v2_step_4","stepNumber":4,"type":"interactive_question","title":"Yangi vaziyat","titleRu":"Новая ситуация","content":"Qoidani yangi misolga qöllang.","contentRu":"Примените правило в новом примере.","interactiveQuestion":{"id":"q_lesson_logic_constraints_v2_2","courseId":"course_logic","skillId":"skill_logic_patterns","text":"D birinçi emas va F oxirida. Boşqa şart yöq. Mos jadval? A) E,D,F B) D,E,F C) E,F,D","textRu":"D не первый, F последний. Подходящий порядок: A) E, D, F B) D, E, F C) E, F, D.","options":["A","B","C"],"correctIndex":0,"difficulty":"medium","explanation":"D ikkinçi, F uçinçi. Ikkala şart bajarildi.","explanationRu":"D второй, F третий. Оба условия выполнены."}}]'::jsonb, '{"id":"q_lesson_logic_constraints_v2_3","courseId":"course_logic","skillId":"skill_logic_patterns","text":"A dan keyin darhol B va C A dan oldin. Mos jadval? A) A,C,B B) A,B,C C) C,A,B","textRu":"B сразу после A, C раньше A. Порядок: A) A, C, B B) A, B, C C) C, A, B.","options":["A","B","C"],"correctIndex":2,"difficulty":"medium","explanation":"A va B yonma-yon, C esa oldinda.","explanationRu":"A и B соседние, C идёт раньше."}'::jsonb),
  ('lesson_logic_capstone', 'course_logic', 'skill_logic_patterns', 'Yakuniy mantiq vaziyati', 'Итоговая логическая задача', 'Maktab xabarida «Ruxsatli jamoalar zalga kiradi, binobarin zaldagi hamma ruxsatli» deyildi. Qaysi qadam dalilsiz?', '«Группы с разрешением входят в зал, значит у всех в зале есть разрешение». Где необоснованный шаг?', 7, '[{"id":"lesson_logic_capstone_v2_step_1","stepNumber":1,"type":"concept","title":"Vaziyat","titleRu":"Ситуация","content":"Maktab xabarida «Ruxsatli jamoalar zalga kiradi, binobarin zaldagi hamma ruxsatli» deyildi. Qaysi qadam dalilsiz?","contentRu":"«Группы с разрешением входят в зал, значит у всех в зале есть разрешение». Где необоснованный шаг?"},{"id":"lesson_logic_capstone_v2_step_2","stepNumber":2,"type":"visual_example","title":"Işlangan misol","titleRu":"Разбор примера","content":"Ruxsat zalga kiriş uçun yetarli. Ammo ruxsatsiz tomoşabin ham zalda bölsa, «zaldagi hamma ruxsatli» xulosasi yolğon.","contentRu":"Разрешения достаточно для входа. Зритель без разрешения в зале опровергает вывод «У всех в зале есть разрешение»."},{"id":"lesson_logic_capstone_v2_step_3","stepNumber":3,"type":"interactive_question","title":"Birinçi uriniş","titleRu":"Первая попытка","content":"Variantni tanlang.","contentRu":"Выберите вариант.","interactiveQuestion":{"id":"q_lesson_logic_capstone_v2_1","courseId":"course_logic","skillId":"skill_logic_patterns","text":"Qoidada «Agar maşq bitgan bölsa, belgi çiqadi». Belgi yöq. Xulosa? A) Maşq bitmagan B) Maşq bitgan C) Noma’lum","textRu":"«Если упражнение закончено, появляется отметка». Отметки нет. A) упражнение не закончено B) закончено C) неизвестно.","options":["A","B","C"],"correctIndex":0,"difficulty":"medium","explanation":"A bajarilganda B çiqardi, şuning uçun A bajarilmagan.","explanationRu":"При выполнении A появился бы B, поэтому A не выполнено."}},{"id":"lesson_logic_capstone_v2_step_4","stepNumber":4,"type":"interactive_question","title":"Yangi vaziyat","titleRu":"Новая ситуация","content":"Qoidani yangi misolga qöllang.","contentRu":"Примените правило в новом примере.","interactiveQuestion":{"id":"q_lesson_logic_capstone_v2_2","courseId":"course_logic","skillId":"skill_logic_patterns","text":"«Barça uçraşuv ertalab» xabarini nima rad etadi? A) Bir ertalabgi uçraşuv B) Uçta ertalabgi uçraşuv C) Bir keçki uçraşuv","textRu":"Что опровергает «Все встречи утром»? A) одна утренняя встреча B) три утренних встречи C) одна вечерняя встреча.","options":["A","B","C"],"correctIndex":2,"difficulty":"medium","explanation":"Bitta keçki uçraşuv ham umumiy da’voni rad etadi.","explanationRu":"Одной вечерней встречи достаточно для опровержения."}}]'::jsonb, '{"id":"q_lesson_logic_capstone_v2_3","courseId":"course_logic","skillId":"skill_logic_patterns","text":"Ikki jamoadan söraldi, ikkalasi yangi jadvalni yoqtirdi. Isbotlangan xulosa? A) Hamma yoqtirdi B) Söralgan ikki jamoa yoqtirdi C) Heç kim qarşi emas","textRu":"Опросили две команды, обе одобрили график. Установлено: A) всем нравится B) двум опрошенным нравится C) никто не против.","options":["A","B","C"],"correctIndex":1,"difficulty":"medium","explanation":"Dalil faqat ikki jamoani qamragan.","explanationRu":"Данные охватывают только две команды."}'::jsonb)
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, title_ru = EXCLUDED.title_ru, summary = EXCLUDED.summary,
  summary_ru = EXCLUDED.summary_ru, estimated_minutes = EXCLUDED.estimated_minutes, steps = EXCLUDED.steps,
  reinforcement_exercise = EXCLUDED.reinforcement_exercise, updated_at = now()
WHERE public.lessons.course_id = 'course_logic';

UPDATE public.lessons SET is_published = true, is_archived = false
WHERE course_id = 'course_logic' AND id IN ('lesson_logic_starter', 'lesson_logic_foundation_02', 'lesson_logic_connectives', 'lesson_logic_puzzles_01', 'lesson_logic_reverse', 'lesson_logic_counterexample', 'lesson_logic_argument_map', 'lesson_logic_evidence', 'lesson_logic_patterns_01', 'lesson_logic_rules', 'lesson_logic_constraints', 'lesson_logic_capstone');

INSERT INTO public.roadmap_nodes (id, course_id, skill_id, title, title_ru, description, description_ru, order_index, required_score, estimated_minutes, target_lesson_id, prerequisites)
VALUES
  ('node_logic_starter', 'course_logic', 'skill_logic_puzzles', '1. Mulohaza · Rost va yolğon gaplar', '1. Высказывания · Истина и ложь', 'Kutubxona e’lonida «Bugun oçiq» va «Soat neça?» yozilgan. Qaysi birini tekşira olasiz?', 'На объявлении «Сегодня открыто» и «Который час?». Что можно проверить?', 1, 50, 7, 'lesson_logic_starter', '[]'::jsonb),
  ('node_logic_foundation_02', 'course_logic', 'skill_logic_puzzles', '1. Mulohaza · Mulohazani inkor qiliş', '1. Высказывания · Отрицание высказывания', 'Guruhdagi hamma odam keldi degan gapni bitta dalil bilan qanday rad etasiz?', 'Как одним наблюдением опровергнуть фразу «Все пришли»?', 2, 50, 7, 'lesson_logic_foundation_02', '["node_logic_starter"]'::jsonb),
  ('node_logic_connectives', 'course_logic', 'skill_logic_puzzles', '2. Mantiqiy boğlovçilar · «Va» hamda «yoki»', '2. Связки · «И» и «или»', 'Sayohatga daftar va ruçka kerak. Faqat bittasini olganingizda şart bajariladimi?', 'Для поездки нужны тетрадь и ручка. Достаточно взять одно?', 3, 50, 7, 'lesson_logic_connectives', '["node_logic_foundation_02"]'::jsonb),
  ('node_logic_puzzles', 'course_logic', 'skill_logic_puzzles', '2. Mantiqiy boğlovçilar · Şartdan töğri xulosa', '2. Связки · Вывод из условия', '«Agar iş topşirilsa, tasdiq keladi». İş topşirilgan. Endi nimani kutasiz?', '«Если работа отправлена, приходит подтверждение». Работа отправлена. Чего ждать?', 4, 50, 7, 'lesson_logic_puzzles_01', '["node_logic_connectives"]'::jsonb),
  ('node_logic_reverse', 'course_logic', 'skill_logic_puzzles', '3. Xulosa va qarşi misol · Teskari xulosani tekşiriş', '3. Вывод и контрпример · Проверка обратного вывода', 'Agar avtobus yölga çiqsa, çiroği yonadi. Çiroq yonmagan. Avtobus yölga çiqqanmi?', 'Если автобус выехал, горит его фонарь. Фонарь не горит. Автобус выехал?', 5, 50, 7, 'lesson_logic_reverse', '["node_logic_puzzles"]'::jsonb),
  ('node_logic_counterexample', 'course_logic', 'skill_logic_puzzles', '3. Xulosa va qarşi misol · Qarşi misol', '3. Вывод и контрпример · Контрпример', '«Barça juft sonlar 4 ga bölinadi» degan gapni tekşiring.', 'Проверьте утверждение «Все чётные числа делятся на 4».', 6, 50, 7, 'lesson_logic_counterexample', '["node_logic_reverse"]'::jsonb),
  ('node_logic_argument_map', 'course_logic', 'skill_logic_puzzles', '4. Dalil va da’vo · Dalil xaritasi', '4. Аргумент и данные · Карта аргумента', 'Xabarda xulosani toping va uni qaysi ikki gap birga asoslaşini köring.', 'Найдите вывод в сообщении и два суждения, которые вместе его поддерживают.', 7, 50, 7, 'lesson_logic_argument_map', '["node_logic_counterexample"]'::jsonb),
  ('node_logic_evidence', 'course_logic', 'skill_logic_puzzles', '4. Dalil va da’vo · Dalilning çegarasi', '4. Аргумент и данные · Граница доказательства', '«Tekşirilgan ikki sinfda usul foyda berdi» degan xabarni öqing. Butun maktab haqida nima deyiş mumkin?', '«В двух проверенных классах метод помог». Что можно сказать обо всей школе?', 8, 50, 7, 'lesson_logic_evidence', '["node_logic_argument_map"]'::jsonb),
  ('node_logic_patterns', 'course_logic', 'skill_logic_patterns', '5. Qonuniyatlar · Ketma-ketlikdagi özgariş', '5. Закономерности · Изменения в последовательности', 'Bir daftar 3 ming, ikkitasi 6 ming, uçtasi 9 ming. Narxdagi har bir qadamni yozing.', 'Одна тетрадь стоит 3 тысячи, две — 6, три — 9. Как меняется стоимость?', 9, 50, 7, 'lesson_logic_patterns_01', '["node_logic_evidence"]'::jsonb),
  ('node_logic_rules', 'course_logic', 'skill_logic_patterns', '5. Qonuniyatlar · Bir neçta qoida', '5. Закономерности · Несколько возможных правил', 'Qisqa ketma-ketlikka ikki xil qoida ham mos kelişi mumkin. Ularni qaysi yangi had ajratadi?', 'К короткой последовательности могут подходить два правила. Какой новый член их различит?', 10, 50, 7, 'lesson_logic_rules', '["node_logic_patterns"]'::jsonb),
  ('node_logic_constraints', 'course_logic', 'skill_logic_patterns', '6. Tatbiq · Çeklovli jadval', '6. Применение · Расписание с ограничениями', 'Uçta tadbir bir vaqtda bölmasligi kerak. Qaysi örinlardan boşlaş qulay?', 'Три события не могут иметь одно время. С чего начать расстановку?', 11, 50, 7, 'lesson_logic_constraints', '["node_logic_rules"]'::jsonb),
  ('node_logic_capstone', 'course_logic', 'skill_logic_patterns', '6. Tatbiq · Yakuniy mantiq vaziyati', '6. Применение · Итоговая логическая задача', 'Maktab xabarida «Ruxsatli jamoalar zalga kiradi, binobarin zaldagi hamma ruxsatli» deyildi. Qaysi qadam dalilsiz?', '«Группы с разрешением входят в зал, значит у всех в зале есть разрешение». Где необоснованный шаг?', 12, 50, 7, 'lesson_logic_capstone', '["node_logic_constraints"]'::jsonb)
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, title_ru = EXCLUDED.title_ru, description = EXCLUDED.description,
  description_ru = EXCLUDED.description_ru, order_index = EXCLUDED.order_index, required_score = EXCLUDED.required_score,
  estimated_minutes = EXCLUDED.estimated_minutes, target_lesson_id = EXCLUDED.target_lesson_id, prerequisites = EXCLUDED.prerequisites,
  is_active = true WHERE public.roadmap_nodes.course_id = 'course_logic';

UPDATE public.courses SET description = 'Mulohaza, dalil va qonuniyatlarni 6 bosqiçda amaliy vaziyatlar bilan örganing.' WHERE id = 'course_logic';

UPDATE public.lessons
SET is_published = false, is_archived = true
WHERE course_id = 'course_logic'
  AND id IN ('lesson_logic_puzzles_02', 'lesson_logic_patterns_02', 'lesson_logic_patterns_03')
  AND (is_published IS DISTINCT FROM false OR is_archived IS DISTINCT FROM true);

UPDATE public.roadmap_nodes
SET is_active = false
WHERE course_id = 'course_logic'
  AND id IN ('node_logic_tables', 'node_logic_shapes', 'node_logic_mixed_patterns')
  AND is_active IS DISTINCT FROM false;

-- 6c. Backfill Russian metadata (FIX-P1-06) for PR #22 course_computer_literacy_01 (idempotent)
UPDATE public.courses
SET title_ru = 'Компьютерная грамотность',
    description_ru = 'Изучите с нуля Windows, файлы, интернет, офисные программы и цифровую безопасность на практике.'
WHERE id = 'course_computer_literacy_01'
  AND (
    title_ru IS DISTINCT FROM 'Компьютерная грамотность'
    OR description_ru IS DISTINCT FROM 'Изучите с нуля Windows, файлы, интернет, офисные программы и цифровую безопасность на практике.'
  );

UPDATE public.skills s
SET name_ru = v.name_ru,
    description_ru = v.description_ru
FROM (VALUES
  ('skill_computer_00', 'Первый шаг к компьютерной грамотности', 'Преодолейте неуверенность, выберите повседневную задачу для компьютера и начните безопасно работать.'),
  ('skill_computer_01', 'Устройства компьютера и их функции', 'Изучите внешние и внутренние компоненты компьютера на примере повседневных задач.'),
  ('skill_computer_02', 'Работа с мышью и клавиатурой', 'Освойте управление мышью и клавиатурой, ввод и редактирование текста на практических заданиях.'),
  ('skill_computer_03', 'Операционная система Windows 11', 'Научитесь управлять рабочим столом Windows, находить параметры и настраивать устройство под себя.'),
  ('skill_computer_04', 'Работа с файлами и папками', 'Научитесь создавать, искать, упорядочивать, восстанавливать и копировать файлы в File Explorer.'),
  ('skill_computer_05', 'Работа с программами и приложениями', 'Научитесь выбирать, безопасно устанавливать, обновлять и удалять приложения, а также пользоваться стандартными инструментами.'),
  ('skill_computer_06', 'Интернет и работа в браузере', 'Подключение к интернету, открытие страниц в браузере, поиск информации и безопасное управление загрузками.'),
  ('skill_computer_07', 'Электронная почта и онлайн-общение', 'Написание писем, вложение файлов и правильная настройка прав доступа к облачным документам.'),
  ('skill_computer_08', 'Работа с офисными программами', 'Создание текстовых документов, электронных таблиц с простыми формулами и презентаций.'),
  ('skill_computer_09', 'Компьютерная безопасность и цифровая грамотность', 'Защита учётных записей, личных данных и устройства от повседневных цифровых угроз.'),
  ('skill_computer_10', 'Решение проблем и итоговый проект', 'Безопасная диагностика простых неполадок и применение полученных навыков в итоговом проекте.')
) AS v(id, name_ru, description_ru)
WHERE s.id = v.id
  AND s.course_id = 'course_computer_literacy_01'
  AND (s.name_ru IS DISTINCT FROM v.name_ru OR s.description_ru IS DISTINCT FROM v.description_ru);

UPDATE public.roadmap_nodes r
SET title_ru = v.title_ru,
    description_ru = v.description_ru
FROM (VALUES
  ('node_computer_00_01', 'Что такое компьютерная грамотность и зачем она нужна?', 'Начнём получать пользу от компьютера с простой жизненной задачи.'),
  ('node_computer_00_02', 'Работа за компьютером: с чего начать?', 'Подготовьте удобное рабочее место, включите устройство и правильно завершите работу.'),
  ('node_computer_00_checkpoint', 'Итоговая проверка 1-го модуля: Первый шаг к компьютерной грамотности', 'Примените навыки модуля в практических ситуациях. Наберите не менее 80% правильных ответов для завершения модуля.'),
  ('node_computer_01_01', 'Настольный компьютер и ноутбук: отличия', 'Сравнивайте конструкцию, мобильность и ваши задачи при выборе устройства.'),
  ('node_computer_01_02', 'Монитор, клавиатура, мышь и другие устройства', 'Различайте устройства ввода и вывода в повседневных задачах.'),
  ('node_computer_01_03', 'Hardware и Software: аппаратная и программная части', 'Различайте устройство, операционную систему и приложение на примере одной задачи.'),
  ('node_computer_01_04', 'Что внутри компьютера: CPU, RAM, SSD, HDD и материнская плата', 'Просто и наглядно сравните внутренние компоненты по их назначению.'),
  ('node_computer_01_checkpoint', 'Итоговая проверка 2-го модуля: Устройства компьютера и их функции', 'Примените навыки модуля в практических ситуациях. Наберите не менее 80% правильных ответов для завершения модуля.'),
  ('node_computer_02_01', 'Работа с мышью: click, double-click, right-click', 'Потренируйтесь управлять курсором, выделять, открывать и перетаскивать объекты.'),
  ('node_computer_02_02', 'Устройство клавиатуры и назначение клавиш', 'Найдите буквенные, цифровые, управляющие и навигационные клавиши.'),
  ('node_computer_02_03', 'Важные клавиши и сочетания клавиш (keyboard shortcuts)', 'Выполняйте безопасные и полезные действия с Ctrl, Shift, Alt и клавишей Windows.'),
  ('node_computer_02_04', 'Набор текста и практические упражнения', 'Вводите текст, исправляйте ошибки, выделяйте и безопасно копируйте фрагменты.'),
  ('node_computer_02_checkpoint', 'Итоговая проверка 3-го модуля: Работа с мышью и клавиатурой', 'Примените навыки модуля в практических ситуациях. Наберите не менее 80% правильных ответов для завершения модуля.'),
  ('node_computer_03_01', 'Что такое Windows и как работает операционная система?', 'Узнайте роль Windows в работе компьютера и основные этапы взаимодействия с системой.'),
  ('node_computer_03_02', 'Desktop, Start Menu и Taskbar', 'Находите приложения и открытые окна на рабочем столе Windows.'),
  ('node_computer_03_03', 'Открытие, закрытие и управление окнами', 'Переключайтесь между окнами, разворачивайте и удобно располагайте их на экране.'),
  ('node_computer_03_04', 'Windows Settings: основные параметры', 'Откройте Settings, используйте поиск и внимательно проверяйте изменения.'),
  ('node_computer_03_05', 'Язык, клавиатура, дисплей, звук и Accessibility', 'Найдите настройки языка и экрана, выберите подходящие средства специальных возможностей.'),
  ('node_computer_03_checkpoint', 'Итоговая проверка 4-го модуля: Операционная система Windows 11', 'Примените навыки модуля в практических ситуациях. Наберите не менее 80% правильных ответов для завершения модуля.'),
  ('node_computer_04_01', 'Что такое файл и папка?', 'Делайте сохранённые работы легко находимыми с помощью понятных имён и структуры папок.'),
  ('node_computer_04_02', 'Знакомство с File Explorer', 'Освойте адресную строку, поиск, режимы просмотра и навигацию по папкам.'),
  ('node_computer_04_03', 'Создание, переименование, перемещение и копирование файлов', 'Храните файлы в порядке, переносите их в нужные папки и создавайте копии.'),
  ('node_computer_04_04', 'Удаление и восстановление файлов', 'Проверяйте ненужные файлы перед удалением и тренируйтесь восстанавливать их из Recycle Bin.'),
  ('node_computer_04_05', 'Расширения файлов, ZIP, USB-флешка и резервные копии', 'Определяйте тип файла, создавайте архивы, безопасно извлекайте флешку и делайте резервные копии.'),
  ('node_computer_04_checkpoint', 'Итоговая проверка 5-го модуля: Работа с файлами и папками', 'Примените навыки модуля в практических ситуациях. Наберите не менее 80% правильных ответов для завершения модуля.'),
  ('node_computer_05_01', 'Что такое программа и приложение?', 'Соотнесите Windows, установленные приложения и веб-сервисы с повседневными задачами.'),
  ('node_computer_05_02', 'Установка программ из надёжных источников', 'Пользуйтесь Store и официальными сайтами, проверяйте издателя и запрашиваемые разрешения.'),
  ('node_computer_05_03', 'Обновление и удаление программ', 'Находите обновления приложений и удаляйте ненужные программы через Settings.'),
  ('node_computer_05_04', 'Скриншот, Clipboard, стандартные программы и печать', 'Снимайте нужную область экрана, работайте с буфером обмена и правильно печатайте документы.'),
  ('node_computer_05_checkpoint', 'Итоговая проверка 6-го модуля: Работа с программами и приложениями', 'Примените навыки модуля в практических ситуациях. Наберите не менее 80% правильных ответов для завершения модуля.'),
  ('node_computer_06_01', 'Что такое интернет? Wi-Fi, роутер и подключение', 'Узнайте, как домашняя или школьная сеть выходит в интернет и что проверять при сбое.'),
  ('node_computer_06_02', 'Что такое браузер? Знакомство с Chrome, Edge и Firefox', 'Различайте браузер, сайт, вкладки и адресную строку для удобной работы с несколькими страницами.'),
  ('node_computer_06_03', 'Адрес сайта, URL и поисковые системы', 'Разбирайте основные части URL и проверяйте настоящий домен в результатах поиска.'),
  ('node_computer_06_04', 'Эффективный поиск информации в Google', 'Формулируйте точные запросы, находите официальные источники и проверяйте факты, дату и автора.'),
  ('node_computer_06_05', 'Скачивание и загрузка файлов в интернете', 'Скачивайте из надёжных источников, проверяйте файл и безопасно загружайте нужный документ.'),
  ('node_computer_06_checkpoint', 'Итоговая проверка 7-го модуля: Интернет и работа в браузере', 'Примените навыки модуля в практических ситуациях. Наберите не менее 80% правильных ответов для завершения модуля.'),
  ('node_computer_07_01', 'Что такое электронная почта и как она работает?', 'Изучите адрес email, почтовый ящик и проверяйте отправителя и тему письма.'),
  ('node_computer_07_02', 'Написание, отправка и получение email', 'Составьте понятное и вежливое письмо с точной темой и проверьте получателя перед отправкой.'),
  ('node_computer_07_03', 'Вложение файлов и управление сообщениями', 'Прикрепите документ к письму и безопасно обращайтесь с крупными файлами и адресатами.'),
  ('node_computer_07_04', 'Google Drive, облачное хранилище и совместная работа', 'Поймите принцип облачных файлов и резервных копий, корректно выдавайте права просмотра и редактирования.'),
  ('node_computer_07_checkpoint', 'Итоговая проверка 8-го модуля: Электронная почта и онлайн-общение', 'Примените навыки модуля в практических ситуациях. Наберите не менее 80% правильных ответов для завершения модуля.'),
  ('node_computer_08_01', 'Создание документа в Word или альтернативном редакторе', 'Напишите школьное задание в новом документе, дайте понятное имя и проверьте лицензию программы.'),
  ('node_computer_08_02', 'Форматирование текста, таблицы и добавление изображений', 'Сделайте документ удобным для чтения с помощью стилей заголовков и аккуратных таблиц.'),
  ('node_computer_08_03', 'Параметры страницы, печать и создание PDF', 'Проверьте размер страницы, поля и предпросмотр перед печатью или экспортом в PDF.'),
  ('node_computer_08_04', 'Excel: ячейки, столбцы, строки и таблицы', 'Запишите ежемесячные расходы в строки и столбцы, оформив понятные заголовки и значения.'),
  ('node_computer_08_05', 'Формулы Excel: SUM, AVERAGE и простые расчёты', 'Вычислите сумму и среднее значение в таблице расходов с помощью формул и проверьте результат.'),
  ('node_computer_08_06', 'Форматирование таблицы, сортировка, фильтрация и диаграммы', 'Оформите список расходов, отсортируйте с сохранением целостности строк и постройте диаграмму.'),
  ('node_computer_08_07', 'PowerPoint: создание и показ презентации', 'Представьте школьную тему с чёткими заголовками, кратким текстом и подходящими иллюстрациями.'),
  ('node_computer_08_checkpoint', 'Итоговая проверка 9-го модуля: Работа с офисными программами', 'Примените навыки модуля в практических ситуациях. Наберите не менее 80% правильных ответов для завершения модуля.'),
  ('node_computer_09_01', 'Создание надёжного пароля и MFA', 'Используйте уникальный пароль для каждого аккаунта, включайте двухфакторную защиту и храните коды в тайне.'),
  ('node_computer_09_02', 'Распознавание фишинга, мошенничества и подозрительных сообщений', 'Замечайте спешку, поддельные ссылки и неожиданные файлы, безопасно проверяйте и сообщайте о них.'),
  ('node_computer_09_03', 'Личные данные и конфиденциальность', 'Цените персональные данные и ограничивайте лишние разрешения и публикацию информации.'),
  ('node_computer_09_04', 'Антивирус, обновления и резервные копии', 'Усиливайте защиту с Windows Security и обновлениями, планируйте восстанавливаемые резервные копии.'),
  ('node_computer_09_05', 'Сетевой этикет, цифровой след и ответственное использование ИИ', 'Общайтесь уважительно, обдумывайте публикации и проверяйте важную информацию от ИИ.'),
  ('node_computer_09_checkpoint', 'Итоговая проверка 10-го модуля: Компьютерная безопасность и цифровая грамотность', 'Примените навыки модуля в практических ситуациях. Наберите не менее 80% правильных ответов для завершения модуля.'),
  ('node_computer_10_01', 'Что делать, если компьютер работает медленно?', 'Спокойно проверьте текущую нагрузку, память и открытые программы.'),
  ('node_computer_10_02', 'Что делать, если программа не отвечает?', 'Определите зависшее окно и аккуратно решите: подождать, сохранить данные или закрыть программу.'),
  ('node_computer_10_03', 'Что делать, если не работают интернет, звук или устройства?', 'Проверьте подключение и вывод звука простыми шагами, не повреждая оборудование.'),
  ('node_computer_10_04', 'Типичные проблемы с памятью, обновлениями и принтером', 'Безопасно освободите место на диске, не прерывайте обновления и проверьте очередь печати.'),
  ('node_computer_10_05', 'Итоговый практический проект: цифровой пакет для мероприятия', 'Объедините папку, документ, таблицу, презентацию, PDF и безопасный доступ, затем проверьте результат.'),
  ('node_computer_10_checkpoint', 'Итоговая проверка 11-го модуля: Решение проблем и итоговый проект', 'Примените навыки модуля в практических ситуациях. Наберите не менее 80% правильных ответов для завершения модуля.'),
  ('node_computer_final_assessment', 'Итоговая аттестация по компьютерной грамотности', 'Проверьте навыки работы с компьютером, Windows, файлами, интернетом, офисом и безопасностью. Для завершения нужно не менее 80%.')
) AS v(id, title_ru, description_ru)
WHERE r.id = v.id
  AND r.course_id = 'course_computer_literacy_01'
  AND (r.title_ru IS DISTINCT FROM v.title_ru OR r.description_ru IS DISTINCT FROM v.description_ru);

-- 7. Bump public.get_schema_contract_status() schema_version -> 20261210210100
CREATE OR REPLACE FUNCTION public.get_schema_contract_status()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
SET lock_timeout = '3s'
SET statement_timeout = '5s'
AS $$
DECLARE
  v_missing TEXT[] := ARRAY[]::TEXT[];
  v_rpcs_ok BOOLEAN := true;
  v_views_ok BOOLEAN := true;
  v_tables_ok BOOLEAN := true;
  v_sig TEXT;
  v_view TEXT;
  v_col TEXT;
  v_relkind "char";
  v_reloptions TEXT[];
  v_required_rpcs CONSTANT TEXT[] := ARRAY[
    'public.admin_archive_course(text,boolean)',
    'public.admin_archive_lesson(text,boolean)',
    'public.admin_archive_question(text,boolean)',
    'public.admin_archive_skill(text,boolean)',
    'public.admin_save_lesson(jsonb)',
    'public.admin_save_question(jsonb)',
    'public.admin_update_user_role(uuid,text)',
    'public.advance_placement(text,uuid,text,integer,boolean)',
    'public.can_open_math_lesson(text)',
    'public.claim_learning_push_reminders(boolean,boolean,timestamp with time zone)',
    'public.complete_lesson(text,text)',
    'public.complete_reinforcement(text,text,text,text,integer)',
    'public.consume_tutor_quota(uuid,boolean,text,text)',
    'public.get_app_client_config(text)',
    'public.get_completed_roadmap_node_ids()',
    'public.get_math_progression()',
    'public.get_mistake_feedback(text,text,text)',
    'public.get_schema_contract_status()',
    'public.learning_push_target(uuid)',
    'public.log_ai_tutor_event(text,uuid,text,text,text,text,text,boolean,integer,integer,text,integer,integer,integer,integer)',
    'public.recalculate_skill_scores(text)',
    'public.record_learning_activity(date)',
    'public.record_session_heartbeat(uuid,text,text,text)',
    'public.release_tutor_quota_slot(uuid,text,integer,integer,integer)',
    'public.save_course_learning_plan(text,text,integer,text)',
    'public.set_learning_reminders(boolean)',
    'public.submit_ai_practice_attempt(text,integer)',
    'public.submit_answer_attempt(uuid,text,text,text,text,integer,text,text)',
    'public.tutor_mistake_context(uuid,text,text,text,text)'
  ];
  v_required_views CONSTANT TEXT[] := ARRAY[
    'learner_lessons',
    'learner_questions',
    'learner_generated_lessons',
    'admin_lessons',
    'admin_questions'
  ];
  v_barrier_views CONSTANT TEXT[] := ARRAY[
    'learner_lessons',
    'learner_generated_lessons',
    'admin_lessons',
    'admin_questions'
  ];
  v_required_learner_cols CONSTANT TEXT[] := ARRAY[
    'course_levels',
    'course_learning_plans',
    'flashcard_srs_by_course',
    'placement_cefr_by_course',
    'placement_score_by_course'
  ];
BEGIN
  FOREACH v_sig IN ARRAY v_required_rpcs LOOP
    IF pg_catalog.to_regprocedure(v_sig) IS NULL THEN
      v_rpcs_ok := false;
      v_missing := pg_catalog.array_append(v_missing, 'rpc:' || v_sig);
    END IF;
  END LOOP;

  FOREACH v_view IN ARRAY v_required_views LOOP
    v_relkind := NULL;
    v_reloptions := NULL;
    SELECT c.relkind, c.reloptions
    INTO v_relkind, v_reloptions
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = v_view;

    IF NOT FOUND OR v_relkind IS DISTINCT FROM 'v' THEN
      v_views_ok := false;
      v_missing := pg_catalog.array_append(v_missing, 'view:public.' || v_view);
    ELSIF v_view = ANY (v_barrier_views)
      AND (v_reloptions IS NULL OR NOT ('security_barrier=true' = ANY (v_reloptions))) THEN
      v_views_ok := false;
      v_missing := pg_catalog.array_append(v_missing, 'view_security_barrier:public.' || v_view);
    END IF;
  END LOOP;

  IF pg_catalog.to_regclass('public.app_client_config') IS NULL THEN
    v_tables_ok := false;
    v_missing := pg_catalog.array_append(v_missing, 'table:public.app_client_config');
  END IF;
  IF pg_catalog.to_regclass('public.ai_practice_items') IS NULL THEN
    v_tables_ok := false;
    v_missing := pg_catalog.array_append(v_missing, 'table:public.ai_practice_items');
  END IF;
  IF pg_catalog.to_regclass('public.learning_push_devices') IS NULL THEN
    v_tables_ok := false;
    v_missing := pg_catalog.array_append(v_missing, 'table:public.learning_push_devices');
  END IF;
  IF pg_catalog.to_regclass('bilimyol_private.ai_tutor_logs') IS NULL THEN
    v_tables_ok := false;
    v_missing := pg_catalog.array_append(v_missing, 'table:bilimyol_private.ai_tutor_logs');
  END IF;

  FOREACH v_col IN ARRAY v_required_learner_cols LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_catalog.pg_attribute a
      JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = 'learner_profiles'
        AND a.attname = v_col
        AND a.attnum > 0
        AND NOT a.attisdropped
    ) THEN
      v_tables_ok := false;
      v_missing := pg_catalog.array_append(v_missing, 'column:public.learner_profiles.' || v_col);
    END IF;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute a
    JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'lessons' AND a.attname = 'computer_content'
      AND a.attnum > 0 AND NOT a.attisdropped
  ) THEN
    v_tables_ok := false;
    v_missing := pg_catalog.array_append(v_missing, 'column:public.lessons.computer_content');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute a
    JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'profiles' AND a.attname = 'username'
      AND a.attnum > 0 AND NOT a.attisdropped
  ) THEN
    v_tables_ok := false;
    v_missing := pg_catalog.array_append(v_missing, 'column:public.profiles.username');
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'schema_version', '20261210210100',
    'min_client_schema_version', '20261210180100',
    'required_rpcs_present', v_rpcs_ok,
    'required_views_present', v_views_ok,
    'required_tables_present', v_tables_ok,
    'missing_contracts', pg_catalog.to_jsonb(v_missing)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_schema_contract_status() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_schema_contract_status() TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
