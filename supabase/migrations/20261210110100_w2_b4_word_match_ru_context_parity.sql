-- ============================================================================
-- BILIMYO'L SMART EDU - WAVE 2 · BATCH W2-B4 FOLLOW-UP
-- Migration: 20261204000100_w2_b4_word_match_ru_context_parity.sql
-- Scope: FIX-P1-06
--   * Localizes word_match selected_option inside
--     bilimyol_private.resolve_mistake_context(...) using rightRu/right_ru
--     when user_preferences.language = 'ru', matching correct_option localization.
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION bilimyol_private.resolve_mistake_context(
  p_user_id UUID,
  p_course_id TEXT,
  p_skill_id TEXT,
  p_question_id TEXT,
  p_expose_non_choice_answer BOOLEAN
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

  SELECT CASE
    WHEN EXISTS (
      SELECT 1 FROM public.user_preferences up
      WHERE up.user_id = p_user_id AND pg_catalog.lower(COALESCE(up.language, 'uz')) = 'ru'
    ) THEN 'ru'
    ELSE 'uz'
  END INTO v_lang;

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
    UNION ALL
    SELECT cand.elem AS body
    FROM public.generated_lessons gl
    CROSS JOIN LATERAL (
      SELECT elem
      FROM pg_catalog.jsonb_array_elements(
        CASE WHEN pg_catalog.jsonb_typeof(gl.questions) = 'array' THEN gl.questions ELSE '[]'::pg_catalog.jsonb END
      ) AS elem
      UNION ALL
      SELECT COALESCE(step_elem->'interactiveQuestion', step_elem->'interactive_question') AS elem
      FROM pg_catalog.jsonb_array_elements(
        CASE WHEN pg_catalog.jsonb_typeof(gl.steps) = 'array' THEN gl.steps ELSE '[]'::pg_catalog.jsonb END
      ) AS step_elem
    ) cand
    WHERE (
        gl.id = v_lesson_id
        OR (
          pg_catalog.starts_with(v_lesson_id, 'reinf_lesson_')
          AND gl.id = pg_catalog.substr(v_lesson_id, 14)
          AND gl.course_id <> 'course_math_01'
        )
      )
      AND gl.course_id = p_course_id
      AND (
        gl.skill_id = p_skill_id
        OR COALESCE(cand.elem->>'skillId', cand.elem->>'skill_id') = p_skill_id
      )
      AND pg_catalog.jsonb_typeof(cand.elem) = 'object'
      AND cand.elem->>'id' = p_question_id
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
            WHERE pg_catalog.btrim(COALESCE(elem->>'right', '')) = pg_catalog.btrim(COALESCE(v_parsed->>(mp.pair->>'id'), ''))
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
    v_correct_option := COALESCE(v_q_body->>'sampleResponse', v_q_body->>'sample_response');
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
     OR v_correct_option IS NULL
     OR v_selected_option = v_correct_option THEN
    RETURN NULL;
  END IF;

  IF p_course_id = 'course_math_01' AND EXISTS (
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

REVOKE ALL ON FUNCTION bilimyol_private.resolve_mistake_context(UUID, TEXT, TEXT, TEXT, BOOLEAN)
  FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
