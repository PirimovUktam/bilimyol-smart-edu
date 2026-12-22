-- ==============================================================================
-- BILIMYO'L SMART EDU — Reinforcement Variant Support, Tiered Pool & Choice Shuffle
-- Migration: 20261222700400_question_variant_reinforcement_and_pool_shuffle.sql
--
-- Forward-only, additive & idempotent. Never modifies historical migrations.
-- 1. Allows variant_provenance = 'pool_shuffled' and scopes global content_hash
--    uniqueness so permuted pool variants dedup cleanly by deterministic ID.
-- 2. Adds deterministic pool choice option shuffling (Park-Miller Fisher-Yates
--    with positional-reference guard and avoid_index rotation) matching TS/Dart.
-- 3. Extends Tier 2 pool selection with tiered Ranks 5-9 fallback (adjacent
--    difficulty, empty-CEFR bank tolerance, and cross-mode curated fallback) so
--    all 6 published courses avoid unnecessary dead-end exhaustion.
-- 4. Extends resolve_variant_base, issue_question_variant, and
--    get_lesson_variant_state to support reinforcement node IDs (reinf_*) using
--    the exact ownership contract enforced by public.complete_reinforcement.
-- ==============================================================================

BEGIN;
SET LOCAL lock_timeout = '10s';

-- ============================================================================
-- 1. PROVENANCE CONSTRAINT & POOL-SHUFFLED DEDUP INDEX
-- ============================================================================

ALTER TABLE public.questions
  DROP CONSTRAINT IF EXISTS questions_variant_provenance_check;

ALTER TABLE public.questions
  ADD CONSTRAINT questions_variant_provenance_check
  CHECK (
    variant_provenance IS NULL
    OR variant_provenance IN ('parametric', 'pool_shuffled', 'ai_cross_checked')
  );

DROP INDEX IF EXISTS public.idx_questions_variant_content_skill;

CREATE UNIQUE INDEX IF NOT EXISTS idx_questions_variant_content_skill
  ON public.questions (content_hash, skill_id)
  WHERE is_variant AND COALESCE(variant_provenance, '') <> 'pool_shuffled';

-- ============================================================================
-- 2. DETERMINISTIC POOL SHUFFLE & DIFFICULTY HELPERS (1:1 PARITY WITH TS/DART)
-- ============================================================================

CREATE OR REPLACE FUNCTION bilimyol_private.difficulty_rank(p_diff TEXT)
RETURNS INT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE lower(COALESCE(p_diff, 'medium'))
    WHEN 'easy' THEN 0
    WHEN 'hard' THEN 2
    ELSE 1
  END;
$$;

CREATE OR REPLACE FUNCTION bilimyol_private.has_positional_option_ref(
  p_options JSONB,
  p_options_ru JSONB DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_re CONSTANT TEXT := '(\m[A-D]\s*(va|yoki|и|или|and|or)\s*[A-D]\M|yuqoridagilar|yuqoridagilardan|barchasi\s+t[oö‘'']|hammasi\s+t[oö‘'']|hech\s+(qaysi|biri)|все\s+выше|ни\s+один|all\s+of\s+the\s+above|none\s+of\s+the\s+above|both\s+[A-D])';
  v_opt TEXT;
BEGIN
  IF jsonb_typeof(p_options) = 'array' THEN
    FOR v_opt IN SELECT jsonb_array_elements_text(p_options) LOOP
      IF v_opt ~* v_re THEN
        RETURN true;
      END IF;
    END LOOP;
  END IF;

  IF jsonb_typeof(p_options_ru) = 'array' THEN
    FOR v_opt IN SELECT jsonb_array_elements_text(p_options_ru) LOOP
      IF v_opt ~* v_re THEN
        RETURN true;
      END IF;
    END LOOP;
  END IF;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION bilimyol_private.compute_pool_shuffle(
  p_n INT,
  p_correct_index INT,
  p_seed BIGINT,
  p_avoid_index INT DEFAULT -1
)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_perm INT[];
  v_state BIGINT;
  v_i INT;
  v_j INT;
  v_tmp INT;
  v_new_ci INT := p_correct_index;
  v_offset INT;
  v_swap_with INT;
  v_k INT;
BEGIN
  IF p_n IS NULL OR p_n < 2 THEN
    RETURN jsonb_build_object(
      'perm', COALESCE((SELECT jsonb_agg(g) FROM generate_series(0, GREATEST(COALESCE(p_n, 0) - 1, -1)) g), '[]'::jsonb),
      'newCorrectIndex', COALESCE(p_correct_index, 0)
    );
  END IF;

  -- Initialize 0-based permutation array (PG arrays are 1-indexed: v_perm[k+1] = k)
  SELECT ARRAY(SELECT g FROM generate_series(0, p_n - 1) AS g) INTO v_perm;

  v_state := (((p_seed % 2147483646::BIGINT) + 2147483646::BIGINT) % 2147483646::BIGINT) + 1;

  -- Fisher-Yates descending i from p_n - 1 down to 1
  FOR v_i IN REVERSE (p_n - 1)..1 LOOP
    v_state := bilimyol_private.variant_prng_next(v_state);
    v_j := (v_state % (v_i + 1))::INT;
    v_tmp := v_perm[v_i + 1];
    v_perm[v_i + 1] := v_perm[v_j + 1];
    v_perm[v_j + 1] := v_tmp;
  END LOOP;

  -- Find new position of original p_correct_index
  v_new_ci := -1;
  FOR v_k IN 0..(p_n - 1) LOOP
    IF v_perm[v_k + 1] = p_correct_index THEN
      v_new_ci := v_k;
      EXIT;
    END IF;
  END LOOP;

  IF v_new_ci >= 0 AND p_avoid_index >= 0 AND p_avoid_index < p_n AND v_new_ci = p_avoid_index THEN
    v_state := bilimyol_private.variant_prng_next(v_state);
    v_offset := 1 + (v_state % (p_n - 1))::INT;
    v_swap_with := (v_new_ci + v_offset) % p_n;
    v_tmp := v_perm[v_new_ci + 1];
    v_perm[v_new_ci + 1] := v_perm[v_swap_with + 1];
    v_perm[v_swap_with + 1] := v_tmp;
    v_new_ci := v_swap_with;
  END IF;

  RETURN jsonb_build_object(
    'perm', to_jsonb(v_perm),
    'newCorrectIndex', v_new_ci
  );
END;
$$;

-- ============================================================================
-- 3. RESOLVE VARIANT BASE (LESSONS + REINFORCEMENT NODES reinf_*)
-- ============================================================================

CREATE OR REPLACE FUNCTION bilimyol_private.resolve_variant_base(
  p_user_id UUID,
  p_lesson_id TEXT,
  p_question_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_root_id TEXT;
  v_lesson RECORD;
  v_is_reinforcement BOOLEAN := false;
  v_reinf_course_id TEXT := NULL;
  v_reinf_skill_id TEXT := NULL;
  v_reinf_target_lesson_id TEXT := NULL;
  v_qjson JSONB := NULL;
  v_graded_skill TEXT := NULL;
  v_q_row RECORD;
  v_step_ids JSONB := '[]'::jsonb;
  v_qtype TEXT;
  v_family TEXT;
  v_difficulty TEXT;
  v_cefr TEXT;
  v_topic TEXT;
  v_correct_idx INT;
BEGIN
  IF NULLIF(btrim(p_lesson_id), '') IS NULL OR NULLIF(btrim(p_question_id), '') IS NULL THEN
    RETURN NULL;
  END IF;

  -- Unwind if caller passed a previously issued variant ID
  SELECT i.source_question_id
  INTO v_root_id
  FROM bilimyol_private.question_variant_issues i
  WHERE i.user_id = p_user_id
    AND i.lesson_id = p_lesson_id
    AND i.variant_question_id = p_question_id
  ORDER BY i.created_at DESC
  LIMIT 1;

  IF v_root_id IS NULL THEN
    SELECT COALESCE(q.variant_source_question_id, p_question_id)
    INTO v_root_id
    FROM public.questions q
    WHERE q.id = p_question_id AND q.is_variant;
  END IF;

  v_root_id := COALESCE(v_root_id, p_question_id);

  -- A. Try direct published lesson match first
  SELECT l.id, l.course_id, l.skill_id, l.module_id, l.cefr_level,
         l.steps, l.reinforcement_exercise, l.alternate_exercise
  INTO v_lesson
  FROM public.lessons l
  WHERE l.id = p_lesson_id
    AND l.is_published
    AND NOT COALESCE(l.is_archived, false);

  -- B. If not a direct lesson, validate reinforcement_node_id (same contract as complete_reinforcement)
  IF v_lesson.id IS NULL THEN
    SELECT rn.course_id, rn.skill_id, rn.target_lesson_id
    INTO v_reinf_course_id, v_reinf_skill_id, v_reinf_target_lesson_id
    FROM public.roadmap_nodes rn
    WHERE rn.is_active
      AND (
        p_lesson_id = 'reinf_' || rn.id
        OR (rn.is_reinforcement AND p_lesson_id = rn.id)
      )
    LIMIT 1;

    IF v_reinf_course_id IS NULL THEN
      SELECT s.course_id, s.id
      INTO v_reinf_course_id, v_reinf_skill_id
      FROM public.skills s
      WHERE p_lesson_id = 'reinf_' || s.course_id || '_' || s.id
      LIMIT 1;
    END IF;

    IF v_reinf_course_id IS NULL THEN
      RETURN NULL;
    END IF;

    v_is_reinforcement := true;

    -- Resolve backing published lesson for reinforcement context (prefer lesson owning v_root_id)
    IF v_reinf_target_lesson_id IS NOT NULL THEN
      SELECT l.id, l.course_id, l.skill_id, l.module_id, l.cefr_level,
             l.steps, l.reinforcement_exercise, l.alternate_exercise
      INTO v_lesson
      FROM public.lessons l
      WHERE l.id = v_reinf_target_lesson_id
        AND l.is_published
        AND NOT COALESCE(l.is_archived, false);
    END IF;

    IF v_lesson.id IS NULL THEN
      SELECT l.id, l.course_id, l.skill_id, l.module_id, l.cefr_level,
             l.steps, l.reinforcement_exercise, l.alternate_exercise
      INTO v_lesson
      FROM public.lessons l
      WHERE l.course_id = v_reinf_course_id
        AND l.skill_id = v_reinf_skill_id
        AND l.is_published
        AND NOT COALESCE(l.is_archived, false)
        AND (
          (jsonb_typeof(l.reinforcement_exercise) = 'object' AND l.reinforcement_exercise->>'id' = v_root_id)
          OR (jsonb_typeof(l.alternate_exercise) = 'object' AND l.alternate_exercise->>'id' = v_root_id)
          OR EXISTS (
            SELECT 1 FROM jsonb_array_elements(
              CASE WHEN jsonb_typeof(l.steps) = 'array' THEN l.steps ELSE '[]'::jsonb END
            ) AS s(step)
            WHERE COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id' = v_root_id
          )
        )
      LIMIT 1;
    END IF;

    IF v_lesson.id IS NULL THEN
      SELECT l.id, l.course_id, l.skill_id, l.module_id, l.cefr_level,
             l.steps, l.reinforcement_exercise, l.alternate_exercise
      INTO v_lesson
      FROM public.lessons l
      WHERE l.course_id = v_reinf_course_id
        AND l.skill_id = v_reinf_skill_id
        AND l.is_published
        AND NOT COALESCE(l.is_archived, false)
      ORDER BY l.id ASC
      LIMIT 1;
    END IF;
  END IF;

  IF NOT v_is_reinforcement THEN
    SELECT COALESCE(jsonb_agg(qid), '[]'::jsonb)
    INTO v_step_ids
    FROM (
      SELECT COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id' AS qid
      FROM jsonb_array_elements(
        CASE WHEN jsonb_typeof(v_lesson.steps) = 'array' THEN v_lesson.steps ELSE '[]'::jsonb END
      ) AS s(step)
      WHERE NULLIF(COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id', '') IS NOT NULL
    ) x;
  END IF;

  -- 1. Check backing lesson steps / reinforcement_exercise / alternate_exercise
  IF v_lesson.id IS NOT NULL THEN
    SELECT COALESCE(step->'interactiveQuestion', step->'interactive_question')
    INTO v_qjson
    FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof(v_lesson.steps) = 'array' THEN v_lesson.steps ELSE '[]'::jsonb END
    ) AS s(step)
    WHERE COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id' = v_root_id
    LIMIT 1;

    IF v_qjson IS NOT NULL THEN
      v_graded_skill := COALESCE(v_reinf_skill_id, v_lesson.skill_id);
    END IF;

    IF v_qjson IS NULL
       AND jsonb_typeof(v_lesson.reinforcement_exercise) = 'object'
       AND v_lesson.reinforcement_exercise->>'id' = v_root_id THEN
      v_qjson := v_lesson.reinforcement_exercise;
      v_graded_skill := COALESCE(v_reinf_skill_id, v_lesson.skill_id);
    END IF;

    IF v_qjson IS NULL
       AND jsonb_typeof(v_lesson.alternate_exercise) = 'object'
       AND v_lesson.alternate_exercise->>'id' = v_root_id THEN
      v_qjson := v_lesson.alternate_exercise;
      v_graded_skill := COALESCE(v_reinf_skill_id, v_lesson.skill_id);
    END IF;
  END IF;

  -- 2. For reinforcement nodes, also check sibling published lessons of the same course & skill
  IF v_qjson IS NULL AND v_is_reinforcement THEN
    SELECT l.reinforcement_exercise
    INTO v_qjson
    FROM public.lessons l
    WHERE l.course_id = v_reinf_course_id
      AND l.is_published
      AND NOT COALESCE(l.is_archived, false)
      AND jsonb_typeof(l.reinforcement_exercise) = 'object'
      AND l.reinforcement_exercise->>'id' = v_root_id
    LIMIT 1;

    IF v_qjson IS NULL THEN
      SELECT l.alternate_exercise
      INTO v_qjson
      FROM public.lessons l
      WHERE l.course_id = v_reinf_course_id
        AND l.is_published
        AND NOT COALESCE(l.is_archived, false)
        AND jsonb_typeof(l.alternate_exercise) = 'object'
        AND l.alternate_exercise->>'id' = v_root_id
      LIMIT 1;
    END IF;

    IF v_qjson IS NOT NULL THEN
      v_graded_skill := v_reinf_skill_id;
    END IF;
  END IF;

  -- 3. Check public.questions
  IF v_qjson IS NULL THEN
    SELECT q.*
    INTO v_q_row
    FROM public.questions q
    WHERE q.id = v_root_id AND NOT q.is_placement AND NOT q.is_variant;

    IF v_q_row.id IS NOT NULL AND v_q_row.course_id = COALESCE(v_reinf_course_id, v_lesson.course_id) THEN
      v_graded_skill := COALESCE(v_reinf_skill_id, v_q_row.skill_id);
      v_qjson := jsonb_build_object(
        'id', v_q_row.id,
        'courseId', v_q_row.course_id,
        'skillId', v_q_row.skill_id,
        'text', v_q_row.text,
        'textRu', v_q_row.text_ru,
        'contextSnippet', v_q_row.context_snippet,
        'options', v_q_row.options,
        'optionsRu', v_q_row.options_ru,
        'correctIndex', v_q_row.correct_index,
        'difficulty', v_q_row.difficulty,
        'explanation', v_q_row.explanation,
        'explanationRu', v_q_row.explanation_ru,
        'cefrLevel', v_q_row.cefr_level,
        'questionType', 'multiple_choice'
      );
    END IF;
  END IF;

  IF v_qjson IS NULL THEN
    RETURN NULL;
  END IF;

  v_qtype := COALESCE(v_qjson->>'questionType', v_qjson->>'question_type', 'multiple_choice');
  v_family := bilimyol_private.variant_mode_family(v_qtype);
  v_difficulty := COALESCE(NULLIF(btrim(v_qjson->>'difficulty'), ''), 'easy');
  v_cefr := COALESCE(NULLIF(btrim(COALESCE(v_qjson->>'cefrLevel', v_qjson->>'cefr_level')), ''), '');
  v_topic := COALESCE(NULLIF(btrim(v_qjson->>'topic'), ''), '');
  v_correct_idx := COALESCE((v_qjson->>'correctIndex')::INT, (v_qjson->>'correct_index')::INT, -1);

  RETURN jsonb_build_object(
    'rootId', v_root_id,
    'courseId', COALESCE(v_reinf_course_id, v_lesson.course_id),
    'lessonId', p_lesson_id,
    'backingLessonId', COALESCE(v_lesson.id, ''),
    'isReinforcement', v_is_reinforcement,
    'gradedSkillId', v_graded_skill,
    'questionSkillId', COALESCE(NULLIF(btrim(COALESCE(v_qjson->>'skillId', v_qjson->>'skill_id')), ''), ''),
    'difficulty', v_difficulty,
    'questionType', v_qtype,
    'modeFamily', v_family,
    'cefrLevel', v_cefr,
    'moduleId', COALESCE(v_lesson.module_id, ''),
    'topic', v_topic,
    'baseCorrectIndex', v_correct_idx,
    'stepQuestionIds', v_step_ids,
    'questionJson', v_qjson
  );
END;
$$;

-- ============================================================================
-- 4. UPGRADED issue_question_variant (TIERED RANKS 1-9 + POOL CHOICE SHUFFLE + reinf_*)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.issue_question_variant(
  p_lesson_id TEXT,
  p_question_id TEXT,
  p_request_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_existing_issue_id UUID;
  v_base JSONB;
  v_root_id TEXT;
  v_course_id TEXT;
  v_backing_lesson_id TEXT;
  v_is_reinforcement BOOLEAN := false;
  v_graded_skill TEXT;
  v_q_skill TEXT;
  v_difficulty TEXT;
  v_diff_rank INT;
  v_family TEXT;
  v_cefr TEXT;
  v_module_id TEXT;
  v_topic TEXT;
  v_base_q JSONB;
  v_step_ids TEXT[];
  v_latest BOOLEAN;
  v_active_issue_id UUID;
  v_attempt_no INT;
  v_avoid_idx INT;
  v_seen_hashes TEXT[];
  v_seen_qids TEXT[];
  v_prior_texts TEXT[];
  v_tpl_kind TEXT;
  v_try INT;
  v_seed BIGINT;
  v_gen JSONB;
  v_gen_hash TEXT;
  v_var_qid TEXT;
  v_new_issue_id UUID;
  v_pool RECORD;
  v_opt_len INT;
  v_can_shuffle BOOLEAN;
  v_shuffle JSONB;
  v_perm INT[];
  v_perm_csv TEXT;
  v_new_ci INT;
  v_shuf_opts JSONB;
  v_shuf_opts_ru JSONB;
  v_opts_ru_src JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_uid AND account_status = 'active'
  ) THEN
    RAISE EXCEPTION 'Hisobingiz vaqtincha to‘xtatilgan.' USING ERRCODE = '42501';
  END IF;

  PERFORM bilimyol_private.consume_rpc_rate_limit('issue_question_variant', 30, interval '1 minute');

  IF p_request_key IS NULL OR p_request_key !~ '^[A-Za-z0-9_-]{1,80}$' THEN
    RAISE EXCEPTION 'So‘rov kaliti noto‘g‘ri.' USING ERRCODE = '22023';
  END IF;

  -- Replay check for exact idempotency key
  SELECT i.id INTO v_existing_issue_id
  FROM bilimyol_private.question_variant_issues i
  WHERE i.user_id = v_uid AND i.request_key = p_request_key;

  IF v_existing_issue_id IS NOT NULL THEN
    RETURN bilimyol_private.build_variant_issue_payload(v_existing_issue_id, true, false);
  END IF;

  -- Resolve root base question (supports both lesson IDs and reinforcement_node_ids)
  v_base := bilimyol_private.resolve_variant_base(v_uid, p_lesson_id, p_question_id);
  IF v_base IS NULL THEN
    RAISE EXCEPTION 'Dars yoki savol topilmadi.' USING ERRCODE = '22023';
  END IF;

  v_root_id := v_base->>'rootId';
  v_course_id := v_base->>'courseId';
  v_backing_lesson_id := COALESCE(NULLIF(v_base->>'backingLessonId', ''), p_lesson_id);
  v_is_reinforcement := COALESCE((v_base->>'isReinforcement')::BOOLEAN, false);
  v_graded_skill := v_base->>'gradedSkillId';
  v_q_skill := v_base->>'questionSkillId';
  v_difficulty := v_base->>'difficulty';
  v_diff_rank := bilimyol_private.difficulty_rank(v_difficulty);
  v_family := v_base->>'modeFamily';
  v_cefr := v_base->>'cefrLevel';
  v_module_id := v_base->>'moduleId';
  v_topic := v_base->>'topic';
  v_base_q := v_base->'questionJson';

  IF v_course_id = 'course_math_01'
     AND NOT v_is_reinforcement
     AND NOT public.can_open_math_lesson(v_backing_lesson_id) THEN
    RAISE EXCEPTION 'Avval tayanch mavzularni o‘zlashtiring.' USING ERRCODE = '42501';
  END IF;

  IF v_family = 'self_assessed' THEN
    RETURN jsonb_build_object('status', 'not_needed');
  END IF;

  -- Serialize concurrent retry requests for (user, lesson/reinf, base)
  PERFORM pg_advisory_xact_lock(
    hashtextextended('variant:' || v_uid::TEXT || ':' || p_lesson_id || ':' || v_root_id, 0)
  );

  -- Re-check replay after lock acquisition
  SELECT i.id INTO v_existing_issue_id
  FROM bilimyol_private.question_variant_issues i
  WHERE i.user_id = v_uid AND i.request_key = p_request_key;

  IF v_existing_issue_id IS NOT NULL THEN
    RETURN bilimyol_private.build_variant_issue_payload(v_existing_issue_id, true, false);
  END IF;

  -- Reuse active unanswered variant if one already exists
  SELECT i.id INTO v_active_issue_id
  FROM bilimyol_private.question_variant_issues i
  WHERE i.user_id = v_uid
    AND i.lesson_id = p_lesson_id
    AND i.source_question_id = v_root_id
    AND i.status = 'active'
  LIMIT 1;

  IF v_active_issue_id IS NOT NULL THEN
    RETURN bilimyol_private.build_variant_issue_payload(v_active_issue_id, false, true);
  END IF;

  -- Must have a wrong latest attempt before issuing a retry variant
  v_latest := bilimyol_private.variant_effective_latest(v_uid, p_lesson_id, v_root_id);
  IF v_latest IS NULL OR v_latest = true THEN
    RETURN jsonb_build_object('status', 'not_needed');
  END IF;

  SELECT COALESCE(MAX(i.attempt_no), 0) + 1
  INTO v_attempt_no
  FROM bilimyol_private.question_variant_issues i
  WHERE i.user_id = v_uid
    AND i.lesson_id = p_lesson_id
    AND i.source_question_id = v_root_id;

  SELECT i.correct_position
  INTO v_avoid_idx
  FROM bilimyol_private.question_variant_issues i
  WHERE i.user_id = v_uid
    AND i.lesson_id = p_lesson_id
    AND i.source_question_id = v_root_id
  ORDER BY i.attempt_no DESC, i.created_at DESC
  LIMIT 1;

  v_avoid_idx := COALESCE(v_avoid_idx, (v_base->>'baseCorrectIndex')::INT, -1);

  SELECT ARRAY(SELECT jsonb_array_elements_text(v_base->'stepQuestionIds'))
  INTO v_step_ids;

  -- Build seen hashes, seen question IDs, and prior texts
  SELECT ARRAY(
    SELECT DISTINCT h FROM (
      SELECT bilimyol_private.question_content_hash(
        v_base_q->>'text',
        COALESCE(v_base_q->>'contextSnippet', v_base_q->>'context_snippet', ''),
        v_base_q->'options'
      ) AS h
      UNION
      SELECT i.content_hash AS h
      FROM bilimyol_private.question_variant_issues i
      WHERE i.user_id = v_uid
        AND i.lesson_id = p_lesson_id
        AND i.source_question_id = v_root_id
      UNION
      SELECT bilimyol_private.question_content_hash(q.text, q.context_snippet, q.options) AS h
      FROM public.answer_attempts a
      JOIN public.questions q ON q.id = a.question_id
      WHERE a.user_id = v_uid AND a.lesson_id = p_lesson_id
    ) s WHERE h IS NOT NULL
  ) INTO v_seen_hashes;

  SELECT ARRAY(
    SELECT DISTINCT qid FROM (
      SELECT v_root_id AS qid
      UNION
      SELECT unnest(COALESCE(v_step_ids, ARRAY[]::TEXT[])) AS qid
      UNION
      SELECT a.question_id AS qid
      FROM public.answer_attempts a
      WHERE a.user_id = v_uid
      UNION
      SELECT i.variant_question_id AS qid
      FROM bilimyol_private.question_variant_issues i
      WHERE i.user_id = v_uid
        AND i.lesson_id = p_lesson_id
        AND i.source_question_id = v_root_id
    ) s WHERE qid IS NOT NULL
  ) INTO v_seen_qids;

  SELECT ARRAY(
    SELECT DISTINCT txt FROM (
      SELECT v_base_q->>'text' AS txt
      UNION
      SELECT q.text AS txt
      FROM bilimyol_private.question_variant_issues i
      JOIN public.questions q ON q.id = i.variant_question_id
      WHERE i.user_id = v_uid
        AND i.lesson_id = p_lesson_id
        AND i.source_question_id = v_root_id
      UNION
      SELECT l.reinforcement_exercise->>'text' AS txt
      FROM bilimyol_private.question_variant_issues i
      JOIN public.lessons l ON l.reinforcement_exercise->>'id' = i.variant_question_id
      WHERE i.user_id = v_uid
        AND i.lesson_id = p_lesson_id
        AND i.source_question_id = v_root_id
    ) s WHERE NULLIF(btrim(txt), '') IS NOT NULL
  ) INTO v_prior_texts;

  -- =========================================================================
  -- TIER 1: PARAMETRIC DETERMINISTIC GENERATOR (multiple_choice mapped bases)
  -- =========================================================================
  SELECT t.kind INTO v_tpl_kind
  FROM bilimyol_private.question_variant_templates t
  WHERE t.question_id = v_root_id AND t.course_id = v_course_id;

  IF v_tpl_kind IS NOT NULL AND (v_base->>'questionType') = 'multiple_choice' THEN
    FOR v_try IN 1..25 LOOP
      v_seed := ABS(hashtextextended(
        v_uid::TEXT || ':' || v_root_id || ':' || v_attempt_no::TEXT || ':' || v_try::TEXT,
        0
      )) % 2147483646::BIGINT;

      v_gen := bilimyol_private.generate_parametric_variant(v_tpl_kind, v_seed, v_avoid_idx);
      IF NOT bilimyol_private.validate_parametric_variant(v_tpl_kind, v_gen) THEN
        CONTINUE;
      END IF;

      v_gen_hash := v_gen->>'contentHash';
      IF v_gen_hash = ANY(COALESCE(v_seen_hashes, ARRAY[]::TEXT[])) THEN
        CONTINUE;
      END IF;

      v_var_qid := 'qv_' || left(
        encode(
          extensions.digest(convert_to(v_graded_skill || '|' || v_gen_hash, 'UTF8'), 'sha256'),
          'hex'
        ),
        24
      );
      IF v_var_qid = ANY(COALESCE(v_seen_qids, ARRAY[]::TEXT[])) THEN
        CONTINUE;
      END IF;

      INSERT INTO public.questions (
        id, course_id, skill_id, text, text_ru, options, options_ru,
        correct_index, difficulty, explanation, explanation_ru,
        cefr_level, is_placement, is_variant,
        variant_source_question_id, variant_template_id,
        generation_seed, content_hash, variant_provenance
      ) VALUES (
        v_var_qid,
        v_course_id,
        v_graded_skill,
        v_gen->>'textUz',
        v_gen->>'textRu',
        v_gen->'options',
        v_gen->'options',
        (v_gen->>'correctIndex')::INT,
        v_difficulty,
        v_gen->>'explanationUz',
        v_gen->>'explanationRu',
        NULLIF(v_cefr, ''),
        false,
        true,
        v_root_id,
        v_tpl_kind,
        v_seed,
        v_gen_hash,
        'parametric'
      )
      ON CONFLICT DO NOTHING;

      INSERT INTO bilimyol_private.question_variant_issues (
        user_id, course_id, lesson_id, skill_id, source_question_id,
        variant_question_id, variant_kind, template_id, generation_seed,
        content_hash, difficulty, correct_position, attempt_no, request_key, status
      ) VALUES (
        v_uid, v_course_id, p_lesson_id, v_graded_skill, v_root_id,
        v_var_qid, 'parametric', v_tpl_kind, v_seed,
        v_gen_hash, v_difficulty, (v_gen->>'correctIndex')::INT, v_attempt_no, p_request_key, 'active'
      )
      RETURNING id INTO v_new_issue_id;

      RETURN bilimyol_private.build_variant_issue_payload(v_new_issue_id, false, false);
    END LOOP;
  END IF;

  -- =========================================================================
  -- TIER 2: CURATED EQUIVALENT POOL (Ranks 1-9 + Choice Option Shuffling)
  -- =========================================================================
  WITH raw_pool AS (
    -- Published lesson reinforcement_exercise
    SELECT
      l.reinforcement_exercise->>'id' AS qid,
      l.course_id,
      l.skill_id AS graded_skill,
      COALESCE(NULLIF(btrim(COALESCE(l.reinforcement_exercise->>'skillId', l.reinforcement_exercise->>'skill_id')), ''), '') AS q_skill,
      COALESCE(NULLIF(btrim(l.reinforcement_exercise->>'difficulty'), ''), 'easy') AS diff,
      COALESCE(l.reinforcement_exercise->>'questionType', l.reinforcement_exercise->>'question_type', 'multiple_choice') AS q_qtype,
      bilimyol_private.variant_mode_family(COALESCE(l.reinforcement_exercise->>'questionType', l.reinforcement_exercise->>'question_type', 'multiple_choice')) AS fam,
      COALESCE(NULLIF(btrim(COALESCE(l.reinforcement_exercise->>'cefrLevel', l.reinforcement_exercise->>'cefr_level')), ''), '') AS cefr,
      COALESCE(l.module_id, '') AS mod_id,
      COALESCE(NULLIF(btrim(l.reinforcement_exercise->>'topic'), ''), '') AS q_topic,
      l.id AS src_lesson_id,
      'lesson_reinforcement'::TEXT AS src_kind,
      l.reinforcement_exercise->>'text' AS q_text,
      l.reinforcement_exercise->>'textRu' AS q_text_ru,
      COALESCE(l.reinforcement_exercise->>'contextSnippet', l.reinforcement_exercise->>'context_snippet', '') AS q_ctx,
      l.reinforcement_exercise->'options' AS q_opts,
      l.reinforcement_exercise->'optionsRu' AS q_opts_ru,
      COALESCE((l.reinforcement_exercise->>'correctIndex')::INT, (l.reinforcement_exercise->>'correct_index')::INT) AS q_ci,
      COALESCE(l.reinforcement_exercise->>'explanation', 'Javob tekshirildi.') AS q_exp,
      l.reinforcement_exercise->>'explanationRu' AS q_exp_ru,
      l.reinforcement_exercise->>'formulaLatex' AS q_formula,
      l.reinforcement_exercise->>'audioSimText' AS q_audio_txt,
      l.reinforcement_exercise->>'audioSimSpeaker' AS q_audio_spk,
      l.reinforcement_exercise->'media' AS q_media,
      l.reinforcement_exercise AS q_json
    FROM public.lessons l
    WHERE l.course_id = v_course_id
      AND l.is_published
      AND NOT COALESCE(l.is_archived, false)
      AND jsonb_typeof(l.reinforcement_exercise) = 'object'
      AND NULLIF(l.reinforcement_exercise->>'id', '') IS NOT NULL

    UNION ALL

    -- Published lesson alternate_exercise (gradeable choice alternates)
    SELECT
      l.alternate_exercise->>'id' AS qid,
      l.course_id,
      l.skill_id AS graded_skill,
      COALESCE(NULLIF(btrim(COALESCE(l.alternate_exercise->>'skillId', l.alternate_exercise->>'skill_id')), ''), '') AS q_skill,
      COALESCE(NULLIF(btrim(l.alternate_exercise->>'difficulty'), ''), 'easy') AS diff,
      COALESCE(l.alternate_exercise->>'questionType', l.alternate_exercise->>'question_type', 'multiple_choice') AS q_qtype,
      bilimyol_private.variant_mode_family(COALESCE(l.alternate_exercise->>'questionType', l.alternate_exercise->>'question_type', 'multiple_choice')) AS fam,
      COALESCE(NULLIF(btrim(COALESCE(l.alternate_exercise->>'cefrLevel', l.alternate_exercise->>'cefr_level')), ''), '') AS cefr,
      COALESCE(l.module_id, '') AS mod_id,
      COALESCE(NULLIF(btrim(l.alternate_exercise->>'topic'), ''), '') AS q_topic,
      l.id AS src_lesson_id,
      'lesson_alternate'::TEXT AS src_kind,
      l.alternate_exercise->>'text' AS q_text,
      l.alternate_exercise->>'textRu' AS q_text_ru,
      COALESCE(l.alternate_exercise->>'contextSnippet', l.alternate_exercise->>'context_snippet', '') AS q_ctx,
      l.alternate_exercise->'options' AS q_opts,
      l.alternate_exercise->'optionsRu' AS q_opts_ru,
      COALESCE((l.alternate_exercise->>'correctIndex')::INT, (l.alternate_exercise->>'correct_index')::INT) AS q_ci,
      COALESCE(l.alternate_exercise->>'explanation', 'Javob tekshirildi.') AS q_exp,
      l.alternate_exercise->>'explanationRu' AS q_exp_ru,
      l.alternate_exercise->>'formulaLatex' AS q_formula,
      l.alternate_exercise->>'audioSimText' AS q_audio_txt,
      l.alternate_exercise->>'audioSimSpeaker' AS q_audio_spk,
      l.alternate_exercise->'media' AS q_media,
      l.alternate_exercise AS q_json
    FROM public.lessons l
    WHERE l.course_id = v_course_id
      AND l.is_published
      AND NOT COALESCE(l.is_archived, false)
      AND jsonb_typeof(l.alternate_exercise) = 'object'
      AND NULLIF(l.alternate_exercise->>'id', '') IS NOT NULL
      AND COALESCE((l.alternate_exercise->>'correctIndex')::INT, (l.alternate_exercise->>'correct_index')::INT) IS NOT NULL

    UNION ALL

    -- Non-placement, non-variant bank rows in public.questions
    SELECT
      q.id AS qid,
      q.course_id,
      q.skill_id AS graded_skill,
      q.skill_id AS q_skill,
      COALESCE(NULLIF(btrim(q.difficulty), ''), 'easy') AS diff,
      'multiple_choice'::TEXT AS q_qtype,
      'choice'::TEXT AS fam,
      COALESCE(NULLIF(btrim(q.cefr_level), ''), '') AS cefr,
      ''::TEXT AS mod_id,
      ''::TEXT AS q_topic,
      NULL::TEXT AS src_lesson_id,
      'question_bank'::TEXT AS src_kind,
      q.text AS q_text,
      q.text_ru AS q_text_ru,
      COALESCE(q.context_snippet, '') AS q_ctx,
      q.options AS q_opts,
      q.options_ru AS q_opts_ru,
      q.correct_index AS q_ci,
      COALESCE(q.explanation, 'Javob tekshirildi.') AS q_exp,
      q.explanation_ru AS q_exp_ru,
      q.formula_latex AS q_formula,
      q.audio_sim_text AS q_audio_txt,
      q.audio_sim_speaker AS q_audio_spk,
      q.media AS q_media,
      NULL::JSONB AS q_json
    FROM public.questions q
    WHERE q.course_id = v_course_id
      AND NOT q.is_placement
      AND NOT q.is_variant
  ),
  scored AS (
    SELECT
      rp.*,
      bilimyol_private.question_content_hash(rp.q_text, rp.q_ctx, rp.q_opts) AS c_hash,
      CASE
        WHEN rp.fam = v_family
             AND rp.diff = v_difficulty
             AND (v_cefr = '' OR rp.cefr = v_cefr) THEN
          CASE
            WHEN rp.src_lesson_id = v_backing_lesson_id AND rp.src_kind IN ('lesson_reinforcement', 'lesson_alternate') THEN 1
            WHEN v_module_id <> '' AND rp.mod_id = v_module_id THEN 2
            WHEN v_topic <> '' AND rp.q_topic = v_topic THEN 3
            ELSE 4
          END
        WHEN rp.fam = v_family AND ABS(bilimyol_private.difficulty_rank(rp.diff) - v_diff_rank) <= 1 THEN 5
        WHEN rp.fam = v_family THEN 6
        WHEN rp.src_lesson_id = v_backing_lesson_id AND rp.src_kind IN ('lesson_reinforcement', 'lesson_alternate') THEN 7
        WHEN rp.fam = 'choice' THEN 8
        ELSE 9
      END AS rank_score,
      md5(v_uid::TEXT || v_root_id || rp.qid) AS tie_break
    FROM raw_pool rp
    WHERE rp.graded_skill = v_graded_skill
      AND rp.fam <> 'self_assessed'
      AND (v_q_skill = '' OR rp.q_skill = '' OR rp.q_skill = v_q_skill)
      AND (v_cefr = '' OR rp.cefr = '' OR rp.cefr = v_cefr)
      AND NOT (rp.qid = ANY(COALESCE(v_seen_qids, ARRAY[]::TEXT[])))
  )
  SELECT *
  INTO v_pool
  FROM scored s
  WHERE NOT (s.c_hash = ANY(COALESCE(v_seen_hashes, ARRAY[]::TEXT[])))
    AND NOT EXISTS (
      SELECT 1
      FROM unnest(COALESCE(v_prior_texts, ARRAY[]::TEXT[])) AS pt(txt)
      WHERE bilimyol_private.text_jaccard(s.q_text, pt.txt) >= 0.85
    )
  ORDER BY s.rank_score ASC, s.tie_break ASC
  LIMIT 1;

  IF v_pool.qid IS NOT NULL THEN
    v_opt_len := CASE WHEN jsonb_typeof(v_pool.q_opts) = 'array' THEN jsonb_array_length(v_pool.q_opts) ELSE 0 END;
    v_can_shuffle :=
      v_pool.q_qtype = 'multiple_choice'
      AND v_opt_len >= 2
      AND v_pool.q_ci IS NOT NULL
      AND v_pool.q_ci >= 0
      AND v_pool.q_ci < v_opt_len
      AND NOT (
        v_pool.q_json IS NOT NULL
        AND (
          (jsonb_typeof(v_pool.q_json->'dialogueContext') = 'array' AND jsonb_array_length(v_pool.q_json->'dialogueContext') > 0)
          OR NULLIF(btrim(COALESCE(v_pool.q_json->>'sentenceWithError', '')), '') IS NOT NULL
        )
      )
      AND NOT bilimyol_private.has_positional_option_ref(v_pool.q_opts, v_pool.q_opts_ru);

    IF v_can_shuffle THEN
      v_seed := ABS(hashtextextended(
        v_uid::TEXT || ':' || v_root_id || ':' || v_attempt_no::TEXT || ':pool',
        0
      )) % 2147483646::BIGINT;

      v_shuffle := bilimyol_private.compute_pool_shuffle(v_opt_len, v_pool.q_ci, v_seed, v_avoid_idx);
      v_new_ci := (v_shuffle->>'newCorrectIndex')::INT;
      SELECT ARRAY(
        SELECT (t.val)::INT
        FROM jsonb_array_elements_text(v_shuffle->'perm') WITH ORDINALITY AS t(val, ord)
        ORDER BY t.ord
      )
      INTO v_perm;
      v_perm_csv := array_to_string(v_perm, ',');

      SELECT jsonb_agg(v_pool.q_opts -> idx ORDER BY ord)
      INTO v_shuf_opts
      FROM unnest(v_perm) WITH ORDINALITY AS t(idx, ord);

      v_opts_ru_src := CASE
        WHEN jsonb_typeof(v_pool.q_opts_ru) = 'array' AND jsonb_array_length(v_pool.q_opts_ru) = v_opt_len
          THEN v_pool.q_opts_ru
        ELSE v_pool.q_opts
      END;

      SELECT jsonb_agg(v_opts_ru_src -> idx ORDER BY ord)
      INTO v_shuf_opts_ru
      FROM unnest(v_perm) WITH ORDINALITY AS t(idx, ord);

      v_var_qid := 'qv_ps_' || left(
        encode(
          extensions.digest(convert_to(v_pool.qid || ':' || v_perm_csv, 'UTF8'), 'sha256'),
          'hex'
        ),
        20
      );

      INSERT INTO public.questions (
        id, course_id, skill_id, text, text_ru, context_snippet,
        options, options_ru, correct_index, difficulty,
        explanation, explanation_ru, formula_latex,
        audio_sim_text, audio_sim_speaker, media, cefr_level,
        is_placement, is_variant, variant_source_question_id,
        generation_seed, content_hash, variant_provenance
      ) VALUES (
        v_var_qid,
        v_course_id,
        v_graded_skill,
        v_pool.q_text,
        v_pool.q_text_ru,
        NULLIF(v_pool.q_ctx, ''),
        v_shuf_opts,
        v_shuf_opts_ru,
        v_new_ci,
        v_pool.diff,
        v_pool.q_exp,
        v_pool.q_exp_ru,
        v_pool.q_formula,
        v_pool.q_audio_txt,
        v_pool.q_audio_spk,
        v_pool.q_media,
        NULLIF(v_pool.cefr, ''),
        false,
        true,
        v_root_id,
        v_seed,
        v_pool.c_hash,
        'pool_shuffled'
      )
      ON CONFLICT (id) DO NOTHING;

      INSERT INTO bilimyol_private.question_variant_issues (
        user_id, course_id, lesson_id, skill_id, source_question_id,
        variant_question_id, variant_kind, template_id, generation_seed,
        content_hash, difficulty, correct_position, attempt_no, request_key, status
      ) VALUES (
        v_uid, v_course_id, p_lesson_id, v_graded_skill, v_root_id,
        v_var_qid, 'pool', NULL, v_seed,
        v_pool.c_hash, v_pool.diff, v_new_ci, v_attempt_no, p_request_key, 'active'
      )
      RETURNING id INTO v_new_issue_id;

      RETURN bilimyol_private.build_variant_issue_payload(v_new_issue_id, false, false);
    END IF;

    -- Non-shuffled pool path (rich modes or positional-reference options)
    IF v_pool.src_kind = 'lesson_alternate' THEN
      INSERT INTO public.questions (
        id, course_id, skill_id, text, text_ru, context_snippet,
        options, options_ru, correct_index, difficulty,
        explanation, explanation_ru, cefr_level,
        is_placement, is_variant, variant_source_question_id, content_hash
      ) VALUES (
        v_pool.qid,
        v_course_id,
        v_graded_skill,
        v_pool.q_text,
        v_pool.q_text_ru,
        NULLIF(v_pool.q_ctx, ''),
        v_pool.q_opts,
        COALESCE(v_pool.q_opts_ru, v_pool.q_opts),
        v_pool.q_ci,
        v_pool.diff,
        v_pool.q_exp,
        v_pool.q_exp_ru,
        NULLIF(v_pool.cefr, ''),
        false,
        true,
        v_root_id,
        v_pool.c_hash
      )
      ON CONFLICT DO NOTHING;
    END IF;

    INSERT INTO bilimyol_private.question_variant_issues (
      user_id, course_id, lesson_id, skill_id, source_question_id,
      variant_question_id, variant_kind, template_id, generation_seed,
      content_hash, difficulty, correct_position, attempt_no, request_key, status
    ) VALUES (
      v_uid, v_course_id, p_lesson_id, v_graded_skill, v_root_id,
      v_pool.qid, 'pool', NULL, NULL,
      v_pool.c_hash, v_pool.diff, v_pool.q_ci, v_attempt_no, p_request_key, 'active'
    )
    RETURNING id INTO v_new_issue_id;

    RETURN bilimyol_private.build_variant_issue_payload(v_new_issue_id, false, false);
  END IF;

  -- =========================================================================
  -- TIER 3 / TIER 4 HANDOFF
  -- =========================================================================
  IF v_family = 'choice' AND v_course_id <> 'course_math_01' THEN
    RETURN jsonb_build_object(
      'status', 'needs_generation',
      'baseQuestionId', v_root_id,
      'courseId', v_course_id,
      'skillId', v_graded_skill
    );
  END IF;

  RETURN jsonb_build_object(
    'status', 'exhausted',
    'baseQuestionId', v_root_id
  );
END;
$$;

-- ============================================================================
-- 5. UPGRADED get_lesson_variant_state (SUPPORTS LESSONS + reinf_*)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_lesson_variant_state(p_lesson_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_lesson RECORD;
  v_is_reinf BOOLEAN := false;
  v_base_ids TEXT[];
  v_qid TEXT;
  v_active_id UUID;
  v_latest BOOLEAN;
  v_items JSONB := '[]'::jsonb;
  v_payload JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501';
  END IF;

  SELECT l.id, l.course_id, l.steps, l.reinforcement_exercise
  INTO v_lesson
  FROM public.lessons l
  WHERE l.id = p_lesson_id
    AND l.is_published
    AND NOT COALESCE(l.is_archived, false);

  IF v_lesson.id IS NOT NULL THEN
    SELECT ARRAY(
      SELECT DISTINCT qid FROM (
        SELECT COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id' AS qid
        FROM jsonb_array_elements(
          CASE WHEN jsonb_typeof(v_lesson.steps) = 'array' THEN v_lesson.steps ELSE '[]'::jsonb END
        ) AS s(step)
        UNION
        SELECT v_lesson.reinforcement_exercise->>'id' AS qid
        WHERE jsonb_typeof(v_lesson.reinforcement_exercise) = 'object'
      ) x
      WHERE NULLIF(btrim(qid), '') IS NOT NULL
    ) INTO v_base_ids;
  ELSE
    -- Check valid reinforcement node ID
    v_is_reinf := EXISTS (
      SELECT 1 FROM public.roadmap_nodes rn
      WHERE rn.is_active
        AND (p_lesson_id = 'reinf_' || rn.id OR (rn.is_reinforcement AND p_lesson_id = rn.id))
    ) OR EXISTS (
      SELECT 1 FROM public.skills s
      WHERE p_lesson_id = 'reinf_' || s.course_id || '_' || s.id
    );

    IF NOT v_is_reinf THEN
      RETURN '[]'::jsonb;
    END IF;

    SELECT ARRAY(
      SELECT DISTINCT qid FROM (
        SELECT i.source_question_id AS qid
        FROM bilimyol_private.question_variant_issues i
        WHERE i.user_id = v_uid AND i.lesson_id = p_lesson_id
        UNION
        SELECT a.question_id AS qid
        FROM public.answer_attempts a
        WHERE a.user_id = v_uid
          AND a.lesson_id = p_lesson_id
          AND NOT EXISTS (
            SELECT 1 FROM bilimyol_private.question_variant_issues i2
            WHERE i2.user_id = v_uid
              AND i2.lesson_id = p_lesson_id
              AND i2.variant_question_id = a.question_id
          )
      ) x
      WHERE NULLIF(btrim(qid), '') IS NOT NULL
    ) INTO v_base_ids;
  END IF;

  FOREACH v_qid IN ARRAY COALESCE(v_base_ids, ARRAY[]::TEXT[]) LOOP
    SELECT i.id INTO v_active_id
    FROM bilimyol_private.question_variant_issues i
    WHERE i.user_id = v_uid
      AND i.lesson_id = p_lesson_id
      AND i.source_question_id = v_qid
      AND i.status = 'active'
    LIMIT 1;

    IF v_active_id IS NOT NULL THEN
      v_payload := bilimyol_private.build_variant_issue_payload(v_active_id, false, true);
      v_items := v_items || jsonb_build_array(jsonb_build_object(
        'baseQuestionId', v_qid,
        'state', 'active_variant',
        'activeVariant', v_payload
      ));
      CONTINUE;
    END IF;

    v_latest := bilimyol_private.variant_effective_latest(v_uid, p_lesson_id, v_qid);
    IF v_latest IS NOT NULL THEN
      v_items := v_items || jsonb_build_array(jsonb_build_object(
        'baseQuestionId', v_qid,
        'state', CASE WHEN v_latest THEN 'mastered' ELSE 'needs_variant' END
      ));
    END IF;
  END LOOP;

  RETURN v_items;
END;
$$;

-- ============================================================================
-- 6. STRICT LEAST-PRIVILEGE GRANTS
-- ============================================================================

REVOKE ALL ON FUNCTION
  bilimyol_private.difficulty_rank(TEXT),
  bilimyol_private.has_positional_option_ref(JSONB, JSONB),
  bilimyol_private.compute_pool_shuffle(INT, INT, BIGINT, INT),
  bilimyol_private.resolve_variant_base(UUID, TEXT, TEXT)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.issue_question_variant(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_question_variant(TEXT, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.get_lesson_variant_state(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_lesson_variant_state(TEXT) TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
