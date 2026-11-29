-- ============================================================================
-- BILIMYO'L SMART EDU - WAVE 3 · BATCH W3-B2
-- Migration #39: 20261206000100_w3_b2_ai_context_and_mistake_parity.sql
-- Scope (FIX-P0-17):
--   * Extend public.ai_practice_items with last_selected_index & last_attempted_at
--     and persist them inside public.submit_ai_practice_attempt(TEXT, INTEGER)
--     while preserving W3-B1 formative-only boundaries (0 official XP/mastery,
--     0 writes to official tables).
--   * Extend bilimyol_private.resolve_mistake_context to:
--     (a) allow speaking_prompt & writing_prompt without sampleResponse
--         (correctOption: NULL instead of returning NULL / Edge 403);
--     (b) resolve word_match { pairId: rightId } payloads via elem->>'id' OR
--         elem->>'right' to localized right/rightRu without leaking raw IDs;
--     (c) resolve owned wrong public.ai_practice_items rows (p_question_id ~ '^ai_q_');
--     (d) accept optional p_language TEXT DEFAULT NULL override.
--   * Add 5-arg public.tutor_mistake_context(UUID, TEXT, TEXT, TEXT, TEXT)
--     (service_role ONLY) while keeping 4-arg compatibility.
-- Forward-only, 2x idempotent, safe on Cloud-Default and Legacy-Grant DBs.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Extend public.ai_practice_items with formative last-attempt tracking
-- ----------------------------------------------------------------------------
ALTER TABLE public.ai_practice_items
  ADD COLUMN IF NOT EXISTS last_selected_index INTEGER NULL CHECK (last_selected_index BETWEEN 0 AND 3),
  ADD COLUMN IF NOT EXISTS last_attempted_at TIMESTAMPTZ NULL;

REVOKE ALL ON TABLE public.ai_practice_items FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.ai_practice_items TO service_role;

-- ----------------------------------------------------------------------------
-- 2. Update public.submit_ai_practice_attempt(TEXT, INTEGER) preserving W3-B1
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_ai_practice_attempt(
  p_item_id TEXT,
  p_selected_index INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, bilimyol_private
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_item RECORD;
  v_is_correct BOOLEAN := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501';
  END IF;

  IF NULLIF(pg_catalog.btrim(p_item_id), '') IS NULL
     OR p_selected_index IS NULL
     OR p_selected_index < 0
     OR p_selected_index > 3 THEN
    RAISE EXCEPTION 'Amaliy mashq javobi noto‘g‘ri.' USING ERRCODE = '22023';
  END IF;

  SELECT id, user_id, correct_index, explanation
  INTO v_item
  FROM public.ai_practice_items
  WHERE id = p_item_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Amaliy mashq savoli topilmadi.' USING ERRCODE = '22023';
  END IF;

  IF v_item.user_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Ushbu amaliy mashqqa ruxsat yo‘q.' USING ERRCODE = '42501';
  END IF;

  v_is_correct := (p_selected_index = v_item.correct_index);

  UPDATE public.ai_practice_items
  SET last_selected_index = p_selected_index,
      last_attempted_at = pg_catalog.now()
  WHERE id = v_item.id
    AND user_id = v_uid;

  RETURN pg_catalog.jsonb_build_object(
    'item_id', v_item.id,
    'is_correct', v_is_correct,
    'formative_only', true,
    'official_xp_awarded', 0,
    'official_mastery_changed', false,
    'explanation', COALESCE(NULLIF(pg_catalog.btrim(v_item.explanation), ''), 'Amaliy mashq tekshirildi.')
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_ai_practice_attempt(TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_ai_practice_attempt(TEXT, INTEGER) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 3. Upgrade bilimyol_private.resolve_mistake_context with 6th p_language arg,
--    formative ai_practice_items parity, word_match pairId lookup, & open prompts
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS bilimyol_private.resolve_mistake_context(UUID, TEXT, TEXT, TEXT, BOOLEAN);

CREATE OR REPLACE FUNCTION bilimyol_private.resolve_mistake_context(
  p_user_id UUID,
  p_course_id TEXT,
  p_skill_id TEXT,
  p_question_id TEXT,
  p_expose_non_choice_answer BOOLEAN,
  p_language TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_lang TEXT := 'uz';
  v_lesson_id TEXT;
  v_selected_index INT;
  v_selected_answer TEXT;
  v_q_body JSONB;
  v_q_type TEXT;
  v_question_text TEXT;
  v_selected_option TEXT;
  v_feedback_key TEXT;
  v_fb_entry JSONB;
  v_fb_text TEXT;
  v_correct_index INT;
  v_correct_option TEXT;
  v_explanation TEXT;
  v_parsed JSONB;
  v_wrong_count INT := 0;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  IF pg_catalog.lower(COALESCE(pg_catalog.btrim(p_language), '')) = 'ru' THEN
    v_lang := 'ru';
  ELSIF pg_catalog.lower(COALESCE(pg_catalog.btrim(p_language), '')) = 'uz' THEN
    v_lang := 'uz';
  ELSE
    SELECT CASE
      WHEN EXISTS (
        SELECT 1 FROM public.user_preferences up
        WHERE up.user_id = p_user_id AND pg_catalog.lower(COALESCE(up.language, 'uz')) = 'ru'
      ) THEN 'ru'
      ELSE 'uz'
    END INTO v_lang;
  END IF;

  IF p_question_id ~ '^ai_q_' THEN
    SELECT
      api.lesson_id,
      api.last_selected_index,
      NULL::TEXT,
      api.question_body || pg_catalog.jsonb_build_object(
        'correct_index', api.correct_index,
        'explanation', COALESCE(NULLIF(pg_catalog.btrim(api.explanation), ''), api.question_body->>'explanation', '')
      )
    INTO v_lesson_id, v_selected_index, v_selected_answer, v_q_body
    FROM public.ai_practice_items api
    WHERE api.id = p_question_id
      AND api.user_id = p_user_id
      AND api.course_id = p_course_id
      AND api.skill_id = p_skill_id
      AND api.last_selected_index IS NOT NULL
      AND api.last_selected_index IS DISTINCT FROM api.correct_index
    LIMIT 1;

    IF NOT FOUND OR v_q_body IS NULL THEN
      RETURN NULL;
    END IF;
  ELSE
    SELECT aa.lesson_id, aa.selected_index, aa.selected_answer
    INTO v_lesson_id, v_selected_index, v_selected_answer
    FROM public.answer_attempts aa
    WHERE aa.user_id = p_user_id
      AND aa.course_id = p_course_id
      AND aa.skill_id = p_skill_id
      AND aa.question_id = p_question_id
      AND NOT aa.is_correct
    ORDER BY aa.created_at DESC, aa.id DESC
    LIMIT 1;

    IF NOT FOUND THEN
      RETURN NULL;
    END IF;

    SELECT q_cand.body
    INTO v_q_body
    FROM (
      SELECT pg_catalog.to_jsonb(q) AS body
      FROM public.questions q
      WHERE q.id = p_question_id
        AND q.course_id = p_course_id
        AND q.skill_id = p_skill_id
        AND NOT q.is_placement
        AND q.is_curated = true
        AND q.id !~ '^(q_ai_|q_gen_|q_reinf_|q_fallback_|ai_q_)'
      UNION ALL
      SELECT items.item AS body
      FROM public.lessons l
      CROSS JOIN LATERAL (
        SELECT COALESCE(step->'interactiveQuestion', step->'interactive_question') AS item
        FROM pg_catalog.jsonb_array_elements(
          CASE WHEN pg_catalog.jsonb_typeof(l.steps) = 'array' THEN l.steps ELSE '[]'::pg_catalog.jsonb END
        ) AS step
        UNION ALL
        SELECT l.reinforcement_exercise AS item
        WHERE pg_catalog.jsonb_typeof(l.reinforcement_exercise) = 'object'
        UNION ALL
        SELECT l.alternate_exercise AS item
        WHERE pg_catalog.jsonb_typeof(l.alternate_exercise) = 'object'
      ) AS items
      WHERE (
          l.id = v_lesson_id
          OR (
            pg_catalog.starts_with(v_lesson_id, 'reinf_')
            AND l.id = (
              SELECT rt.target_lesson_id
              FROM bilimyol_private.resolve_reinforcement_target(p_course_id, p_skill_id, v_lesson_id) rt
              LIMIT 1
            )
          )
        )
        AND l.course_id = p_course_id
        AND (
          l.skill_id = p_skill_id
          OR COALESCE(items.item->>'skillId', items.item->>'skill_id') = p_skill_id
        )
        AND l.is_published
        AND NOT l.is_archived
        AND pg_catalog.jsonb_typeof(items.item) = 'object'
        AND items.item->>'id' = p_question_id
    ) q_cand
    LIMIT 1;

    IF v_q_body IS NULL THEN
      RETURN NULL;
    END IF;
  END IF;

  v_question_text := COALESCE(
    CASE
      WHEN v_lang = 'ru' THEN NULLIF(pg_catalog.btrim(COALESCE(v_q_body->>'textRu', v_q_body->>'text_ru', '')), '')
    END,
    v_q_body->>'text'
  );
  v_q_type := COALESCE(
    NULLIF(pg_catalog.btrim(COALESCE(v_q_body->>'questionType', v_q_body->>'question_type', v_q_body->>'mode', '')), ''),
    'multiple_choice'
  );

  IF v_q_type IN ('text_input', 'fill_blank') THEN
    v_selected_option := COALESCE(NULLIF(pg_catalog.btrim(COALESCE(v_selected_answer, '')), ''), '—');
    v_feedback_key := v_selected_option;
    v_correct_option := COALESCE(v_q_body->'acceptedAnswers'->>0, v_q_body->'accepted_answers'->>0);
  ELSIF v_q_type = 'sentence_order' THEN
    v_selected_option := COALESCE(NULLIF(pg_catalog.btrim(COALESCE(v_selected_answer, '')), ''), '—');
    IF pg_catalog.starts_with(v_selected_option, '[') THEN
      BEGIN
        v_parsed := v_selected_option::pg_catalog.jsonb;
        IF pg_catalog.jsonb_typeof(v_parsed) = 'array' THEN
          SELECT COALESCE(NULLIF(pg_catalog.string_agg(tok, ' ' ORDER BY ord), ''), '—')
          INTO v_selected_option
          FROM pg_catalog.jsonb_array_elements_text(v_parsed) WITH ORDINALITY AS t(tok, ord);
        END IF;
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
    END IF;
    v_feedback_key := v_selected_option;
    SELECT pg_catalog.string_agg(tok, ' ' ORDER BY ord)
    INTO v_correct_option
    FROM pg_catalog.jsonb_array_elements_text(
      COALESCE(v_q_body->'orderedTokens', v_q_body->'ordered_tokens', '[]'::pg_catalog.jsonb)
    ) WITH ORDINALITY AS t(tok, ord);
    v_correct_option := COALESCE(NULLIF(v_correct_option, ''), v_q_body->'acceptedAnswers'->>0, v_q_body->'accepted_answers'->>0);
  ELSIF v_q_type = 'word_match' THEN
    v_selected_option := COALESCE(NULLIF(pg_catalog.btrim(COALESCE(v_selected_answer, '')), ''), '—');
    IF pg_catalog.starts_with(v_selected_option, '{') THEN
      BEGIN
        v_parsed := v_selected_option::pg_catalog.jsonb;
        IF pg_catalog.jsonb_typeof(v_parsed) = 'object' THEN
          SELECT COALESCE(
            NULLIF(pg_catalog.string_agg(
              (mp.pair->>'left') || ' -> ' || COALESCE(
                CASE
                  WHEN v_lang = 'ru' THEN NULLIF(pg_catalog.btrim(COALESCE(matched.rmp->>'rightRu', matched.rmp->>'right_ru', '')), '')
                END,
                NULLIF(pg_catalog.btrim(COALESCE(matched.rmp->>'right', '')), ''),
                NULLIF(pg_catalog.btrim(COALESCE(v_parsed->>(mp.pair->>'id'), '')), ''),
                '—'
              ),
              ', ' ORDER BY mp.ord
            ), ''),
            v_selected_option
          )
          INTO v_selected_option
          FROM pg_catalog.jsonb_array_elements(
            COALESCE(v_q_body->'matchPairs', v_q_body->'match_pairs', '[]'::pg_catalog.jsonb)
          ) WITH ORDINALITY AS mp(pair, ord)
          LEFT JOIN LATERAL (
            SELECT elem AS rmp
            FROM pg_catalog.jsonb_array_elements(
              COALESCE(v_q_body->'matchPairs', v_q_body->'match_pairs', '[]'::pg_catalog.jsonb)
            ) AS elem
            WHERE NULLIF(pg_catalog.btrim(COALESCE(v_parsed->>(mp.pair->>'id'), '')), '') IS NOT NULL
              AND (
                (
                  NULLIF(pg_catalog.btrim(COALESCE(elem->>'id', '')), '') IS NOT NULL
                  AND pg_catalog.btrim(elem->>'id') <> pg_catalog.btrim(COALESCE(mp.pair->>'id', ''))
                  AND pg_catalog.btrim(elem->>'id') = pg_catalog.btrim(v_parsed->>(mp.pair->>'id'))
                )
                OR pg_catalog.btrim(COALESCE(elem->>'right', '')) = pg_catalog.btrim(v_parsed->>(mp.pair->>'id'))
              )
            LIMIT 1
          ) AS matched ON true;
        END IF;
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
    END IF;
    v_feedback_key := v_selected_option;
    SELECT pg_catalog.string_agg(
      (pair->>'left') || ' -> ' || COALESCE(
        CASE WHEN v_lang = 'ru' THEN NULLIF(pg_catalog.btrim(COALESCE(pair->>'rightRu', pair->>'right_ru', '')), '') END,
        pair->>'right'
      ),
      ', ' ORDER BY ord
    )
    INTO v_correct_option
    FROM pg_catalog.jsonb_array_elements(
      COALESCE(v_q_body->'matchPairs', v_q_body->'match_pairs', '[]'::pg_catalog.jsonb)
    ) WITH ORDINALITY AS mp(pair, ord);
  ELSIF v_q_type IN ('speaking_prompt', 'writing_prompt') THEN
    v_selected_option := COALESCE(NULLIF(pg_catalog.btrim(COALESCE(v_selected_answer, '')), ''), '—');
    IF pg_catalog.starts_with(v_selected_option, '{') THEN
      BEGIN
        v_parsed := v_selected_option::pg_catalog.jsonb;
        IF pg_catalog.jsonb_typeof(v_parsed) = 'object' AND v_parsed ? 'response' THEN
          v_selected_option := COALESCE(NULLIF(pg_catalog.btrim(COALESCE(v_parsed->>'response', '')), ''), '—');
        END IF;
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
    END IF;
    v_feedback_key := v_selected_option;
    v_correct_option := NULLIF(pg_catalog.btrim(COALESCE(v_q_body->>'sampleResponse', v_q_body->>'sample_response', '')), '');
  ELSE
    v_feedback_key := v_q_body->'options'->>v_selected_index;
    v_selected_option := COALESCE(
      CASE
        WHEN v_lang = 'ru' THEN COALESCE(
          NULLIF(v_q_body->'optionsRu'->>v_selected_index, ''),
          NULLIF(v_q_body->'options_ru'->>v_selected_index, '')
        )
      END,
      v_feedback_key
    );
    v_correct_index := CASE
      WHEN COALESCE(v_q_body->>'correct_index', v_q_body->>'correctIndex') ~ '^[0-9]{1,3}$'
      THEN COALESCE(v_q_body->>'correct_index', v_q_body->>'correctIndex')::INT
    END;
    v_correct_option := CASE
      WHEN v_correct_index IS NOT NULL THEN COALESCE(
        CASE
          WHEN v_lang = 'ru' THEN COALESCE(
            NULLIF(v_q_body->'optionsRu'->>v_correct_index, ''),
            NULLIF(v_q_body->'options_ru'->>v_correct_index, '')
          )
        END,
        v_q_body->'options'->>v_correct_index
      )
    END;
  END IF;

  IF v_feedback_key IS NOT NULL THEN
    v_fb_entry := COALESCE(
      COALESCE(v_q_body->'mistakeFeedbackByOption', v_q_body->'mistake_feedback_by_option')->v_feedback_key,
      COALESCE(v_q_body->'mistakeFeedbackByOption', v_q_body->'mistake_feedback_by_option')->v_selected_option
    );
    IF pg_catalog.jsonb_typeof(v_fb_entry) = 'object' THEN
      v_fb_text := COALESCE(
        NULLIF(pg_catalog.btrim(COALESCE(v_fb_entry->>v_lang, '')), ''),
        NULLIF(pg_catalog.btrim(COALESCE(v_fb_entry->>'uz', '')), '')
      );
    ELSIF pg_catalog.jsonb_typeof(v_fb_entry) = 'string' THEN
      v_fb_text := NULLIF(pg_catalog.btrim(v_fb_entry #>> '{}'), '');
    END IF;
  END IF;

  v_explanation := COALESCE(
    v_fb_text,
    CASE
      WHEN v_lang = 'ru' THEN NULLIF(pg_catalog.btrim(COALESCE(v_q_body->>'wrongFeedbackRu', v_q_body->>'wrong_feedback_ru', '')), '')
    END,
    NULLIF(pg_catalog.btrim(COALESCE(v_q_body->>'wrongFeedback', v_q_body->>'wrong_feedback', '')), ''),
    CASE
      WHEN v_lang = 'ru' THEN NULLIF(pg_catalog.btrim(COALESCE(v_q_body->>'explanationRu', v_q_body->>'explanation_ru', '')), '')
    END,
    NULLIF(pg_catalog.btrim(COALESCE(v_q_body->>'explanation', '')), '')
  );

  IF v_question_text IS NULL
     OR v_selected_option IS NULL
     OR (v_q_type NOT IN ('speaking_prompt', 'writing_prompt') AND v_correct_option IS NULL)
     OR (v_correct_option IS NOT NULL AND v_selected_option = v_correct_option) THEN
    RETURN NULL;
  END IF;

  IF p_course_id = 'course_math_01'
     AND p_question_id !~ '^ai_q_'
     AND EXISTS (
       SELECT 1 FROM bilimyol_private.math_pilot_items mpi
       WHERE mpi.lesson_id = v_lesson_id AND mpi.question_id = p_question_id
     ) THEN
    SELECT pg_catalog.count(*)::INT
    INTO v_wrong_count
    FROM public.answer_attempts aa
    WHERE aa.user_id = p_user_id
      AND aa.course_id = p_course_id
      AND aa.skill_id = p_skill_id
      AND aa.lesson_id = v_lesson_id
      AND aa.question_id = p_question_id
      AND aa.is_correct = false;

    IF v_wrong_count < 2 AND NOT EXISTS (
      SELECT 1 FROM bilimyol_private.math_progression(p_user_id) mp
      WHERE mp.target_lesson_id = v_lesson_id
        AND mp.mastery_state IN ('needs_review', 'mastered')
    ) THEN
      RETURN pg_catalog.jsonb_build_object(
        'questionText', v_question_text,
        'selectedOption', v_selected_option,
        'correctOption', NULL,
        'explanation', CASE
          WHEN v_lang = 'ru' THEN 'Изучите разобранный пример и попробуйте ещё раз.'
          ELSE 'Ishlangan misolni ko‘rib chiqing va qayta urinib ko‘ring.'
        END
      );
    END IF;
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'questionText', v_question_text,
    'selectedOption', v_selected_option,
    'correctOption', CASE
      WHEN p_expose_non_choice_answer
           OR v_q_type IN ('multiple_choice', 'error_correction', 'conversation_completion')
      THEN v_correct_option
      ELSE NULL
    END,
    'explanation', v_explanation
  );
END;
$$;

REVOKE ALL ON FUNCTION bilimyol_private.resolve_mistake_context(UUID, TEXT, TEXT, TEXT, BOOLEAN, TEXT)
  FROM PUBLIC, anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 4. Keep 4-arg public.tutor_mistake_context and add 5-arg explicit language
--    overload (both strictly service_role ONLY)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tutor_mistake_context(
  p_user_id UUID, p_course_id TEXT, p_skill_id TEXT, p_question_id TEXT
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT bilimyol_private.resolve_mistake_context(p_user_id, p_course_id, p_skill_id, p_question_id, true, NULL);
$$;

REVOKE ALL ON FUNCTION public.tutor_mistake_context(UUID, TEXT, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tutor_mistake_context(UUID, TEXT, TEXT, TEXT)
  TO service_role;

CREATE OR REPLACE FUNCTION public.tutor_mistake_context(
  p_user_id UUID, p_course_id TEXT, p_skill_id TEXT, p_question_id TEXT, p_language TEXT
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT bilimyol_private.resolve_mistake_context(p_user_id, p_course_id, p_skill_id, p_question_id, true, p_language);
$$;

REVOKE ALL ON FUNCTION public.tutor_mistake_context(UUID, TEXT, TEXT, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tutor_mistake_context(UUID, TEXT, TEXT, TEXT, TEXT)
  TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
