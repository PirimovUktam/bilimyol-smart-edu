-- Disposable/local PostgreSQL only, after all migrations. Every fixture rolls back.
-- Regression suite for Wave 3 · Batch W3-B2: FIX-P0-17 SQL context parity & W3-B1 boundary preservation.
BEGIN;

CREATE FUNCTION pg_temp.assert_w3b2(ok BOOLEAN, label TEXT)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'ASSERT [W3-B2]: %', label;
  END IF;
END;
$$;

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-000000009951', 'w3b2-owner@example.invalid', '{}'),
  ('00000000-0000-0000-0000-000000009952', 'w3b2-other@example.invalid', '{}');

-- Fixture 1: Curated speaking_prompt lesson item WITHOUT sampleResponse
INSERT INTO public.lessons (
  id, course_id, skill_id, title, title_ru, summary, summary_ru,
  steps, requires_mastery, is_published, is_archived
) VALUES (
  'lesson_w3b2_speaking_nosample',
  'course_eng_01',
  'skill_eng_vocab',
  'W3-B2 Speaking Practice',
  'W3-B2 Практика речи',
  'Speak clearly',
  'Говорите чётко',
  jsonb_build_array(
    jsonb_build_object(
      'id', 'step_sp_1',
      'stepNumber', 1,
      'type', 'interactive_question',
      'title', 'Speaking',
      'content', 'Answer aloud',
      'interactiveQuestion', jsonb_build_object(
        'id', 'q_w3b2_sp_nosample',
        'questionType', 'speaking_prompt',
        'evaluationMode', 'self_assessed',
        'text', 'Introduce yourself in two sentences.',
        'textRu', 'Представьтесь в двух предложениях.',
        'explanation', 'Mention your name and daily routine.',
        'explanationRu', 'Назовите своё имя и распорядок дня.'
      )
    )
  ),
  false,
  true,
  false
);

-- Keep user_preferences defaulted to Uzbek ('uz') to verify explicit p_language='ru' override
INSERT INTO public.user_preferences (user_id, language)
VALUES ('00000000-0000-0000-0000-000000009951', 'uz')
ON CONFLICT (user_id) DO UPDATE SET language = 'uz';

-- Seed formative ai_practice_items owned by user 9951
SET LOCAL ROLE service_role;
INSERT INTO public.ai_practice_items (
  id, lesson_id, user_id, course_id, skill_id, item_mode, question_body, correct_index, explanation
) VALUES (
  'ai_q_w3b2_11111111-1111-4111-8111-111111111111',
  'lesson_ai_w3b2',
  '00000000-0000-0000-0000-000000009951',
  'course_eng_01',
  'skill_eng_vocab',
  'lesson',
  '{"text":"Choose greeting","textRu":"Выберите приветствие","options":["Good morning","Goodbye","Sleep","Run"],"optionsRu":["Доброе утро","До свидания","Спать","Бежать"]}'::jsonb,
  0,
  'Good morning is a greeting.'
);
RESET ROLE;

-- ============================================================================
-- 1. speaking_prompt without sampleResponse wrong attempt (via answer_attempts)
--    must NOT return NULL (which triggers Edge 403)
-- ============================================================================
INSERT INTO public.answer_attempts (
  user_id, course_id, skill_id, lesson_id, question_id, selected_index, selected_answer, is_correct
) VALUES (
  '00000000-0000-0000-0000-000000009951',
  'course_eng_01',
  'skill_eng_vocab',
  'lesson_w3b2_speaking_nosample',
  'q_w3b2_sp_nosample',
  0,
  '{"response":"My name is Ali."}',
  false
);

DO $$
DECLARE
  v_sp_ctx JSONB;
BEGIN
  EXECUTE 'SET LOCAL ROLE service_role';
  v_sp_ctx := public.tutor_mistake_context(
    '00000000-0000-0000-0000-000000009951'::UUID,
    'course_eng_01',
    'skill_eng_vocab',
    'q_w3b2_sp_nosample'
  );
  EXECUTE 'RESET ROLE';

  PERFORM pg_temp.assert_w3b2(
    v_sp_ctx IS NOT NULL
      AND v_sp_ctx->>'questionText' = 'Introduce yourself in two sentences.'
      AND v_sp_ctx->>'selectedOption' = 'My name is Ali.',
    'FIX-P0-17: speaking_prompt without sampleResponse must return non-NULL tutor_mistake_context'
  );
END;
$$;

-- ============================================================================
-- 2. word_match submitted with { pairId: rightId } must resolve localized right/rightRu
-- ============================================================================
DO $$
DECLARE
  v_q JSONB;
  v_q_id TEXT;
  v_p0 JSONB;
  v_p1 JSONB;
  v_p1_id TEXT;
  v_wm_ctx JSONB;
BEGIN
  SELECT step->'interactiveQuestion'
  INTO v_q
  FROM public.lessons l,
       pg_catalog.jsonb_array_elements(l.steps) AS step
  WHERE l.id = 'lesson_eng_a1_m1_greetings'
    AND step->'interactiveQuestion'->>'questionType' = 'word_match'
  LIMIT 1;

  PERFORM pg_temp.assert_w3b2(v_q IS NOT NULL, 'word_match fixture exists in lesson_eng_a1_m1_greetings');
  v_q_id := v_q->>'id';
  v_p0 := v_q->'matchPairs'->0;
  v_p1 := v_q->'matchPairs'->1;
  v_p1_id := v_p1->>'id';
  PERFORM pg_temp.assert_w3b2(NULLIF(v_p1_id, '') IS NOT NULL, 'matchPair has non-empty id');

  INSERT INTO public.answer_attempts (
    user_id, course_id, skill_id, lesson_id, question_id, selected_index, selected_answer, is_correct
  ) VALUES (
    '00000000-0000-0000-0000-000000009951',
    'course_eng_01',
    'skill_eng_vocab',
    'lesson_eng_a1_m1_greetings',
    v_q_id,
    0,
    pg_catalog.jsonb_build_object(v_p0->>'id', v_p1_id)::TEXT,
    false
  );

  UPDATE public.user_preferences SET language = 'ru' WHERE user_id = '00000000-0000-0000-0000-000000009951';
  EXECUTE 'SET LOCAL ROLE service_role';
  v_wm_ctx := public.tutor_mistake_context(
    '00000000-0000-0000-0000-000000009951'::UUID,
    'course_eng_01',
    'skill_eng_vocab',
    v_q_id
  );
  EXECUTE 'RESET ROLE';

  PERFORM pg_temp.assert_w3b2(
    COALESCE(v_wm_ctx->>'selectedOption', '') LIKE ('%' || (v_p1->>'rightRu') || '%')
      AND COALESCE(v_wm_ctx->>'selectedOption', '') NOT LIKE ('%' || v_p1_id || '%'),
    'FIX-P0-17: word_match {pairId: rightId} must resolve localized rightRu without leaking raw pair id'
  );

  -- Self-ID cheat payload {"pair_gm":"pair_gm", ...} must NEVER resolve to own right/rightRu
  -- (which would match v_correct_option and make get_mistake_feedback / tutor_mistake_context return NULL).
  INSERT INTO public.answer_attempts (
    user_id, course_id, skill_id, lesson_id, question_id, selected_index, selected_answer, is_correct, created_at
  ) VALUES (
    '00000000-0000-0000-0000-000000009951',
    'course_eng_01',
    'skill_eng_vocab',
    'lesson_eng_a1_m1_greetings',
    v_q_id,
    0,
    '{"pair_ge":"pair_ge","pair_gm":"pair_gm","pair_hay":"pair_hay","pair_ift":"pair_ift"}',
    false,
    pg_catalog.now() + interval '1 second'
  );

  EXECUTE 'SET LOCAL ROLE service_role';
  v_wm_ctx := public.tutor_mistake_context(
    '00000000-0000-0000-0000-000000009951'::UUID,
    'course_eng_01',
    'skill_eng_vocab',
    v_q_id,
    'ru'
  );
  EXECUTE 'RESET ROLE';

  PERFORM pg_temp.assert_w3b2(
    v_wm_ctx IS NOT NULL
      AND COALESCE(v_wm_ctx->>'selectedOption', '') LIKE '%pair_gm%'
      AND COALESCE(v_wm_ctx->>'selectedOption', '') LIKE 'Good morning -> pair_gm%',
    'FIX-P0-17 regression: word_match self-ID cheat {"pair_gm":"pair_gm"} retains raw pair_gm and returns non-NULL tutor_mistake_context'
  );

  PERFORM pg_catalog.set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000009951', true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  v_wm_ctx := public.get_mistake_feedback('course_eng_01', 'skill_eng_vocab', v_q_id);
  EXECUTE 'RESET ROLE';

  PERFORM pg_temp.assert_w3b2(
    v_wm_ctx IS NOT NULL
      AND (v_wm_ctx->>'correctOption') IS NULL
      AND COALESCE(v_wm_ctx->>'selectedOption', '') LIKE 'Good morning -> pair_gm%',
    'FIX-P1-40 regression: get_mistake_feedback formats word_match self-ID cheat cleanly and withholds spoiler'
  );

  UPDATE public.user_preferences SET language = 'uz' WHERE user_id = '00000000-0000-0000-0000-000000009951';
END;
$$;

-- ============================================================================
-- 3. Formative ai_practice_items wrong attempt via submit_ai_practice_attempt
--    resolves via tutor_mistake_context (with 0 official XP/mastery) and
--    supports 5-arg explicit p_language = 'ru'
-- ============================================================================
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000009951', true);
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  v_attempt JSONB;
BEGIN
  v_attempt := public.submit_ai_practice_attempt('ai_q_w3b2_11111111-1111-4111-8111-111111111111', 2);
  PERFORM pg_temp.assert_w3b2(
    (v_attempt->>'is_correct')::BOOLEAN = false
      AND (v_attempt->>'formative_only')::BOOLEAN = true
      AND (v_attempt->>'official_xp_awarded')::INT = 0
      AND (v_attempt->>'official_mastery_changed')::BOOLEAN = false,
    'W3-B1 boundary preserved: formative wrong attempt returns 0 official XP/mastery'
  );
END;
$$;

RESET ROLE;

DO $$
DECLARE
  v_ai_ctx JSONB;
  v_ai_ctx_ru JSONB;
  v_foreign_ctx JSONB;
BEGIN
  EXECUTE 'SET LOCAL ROLE service_role';
  -- 4-arg call
  v_ai_ctx := public.tutor_mistake_context(
    '00000000-0000-0000-0000-000000009951'::UUID,
    'course_eng_01',
    'skill_eng_vocab',
    'ai_q_w3b2_11111111-1111-4111-8111-111111111111'
  );
  -- 5-arg explicit language='ru' call while user_preferences.language='uz'
  v_ai_ctx_ru := public.tutor_mistake_context(
    '00000000-0000-0000-0000-000000009951'::UUID,
    'course_eng_01',
    'skill_eng_vocab',
    'ai_q_w3b2_11111111-1111-4111-8111-111111111111',
    'ru'
  );
  -- Foreign user must NOT resolve owner's formative item
  v_foreign_ctx := public.tutor_mistake_context(
    '00000000-0000-0000-0000-000000009952'::UUID,
    'course_eng_01',
    'skill_eng_vocab',
    'ai_q_w3b2_11111111-1111-4111-8111-111111111111',
    'uz'
  );
  EXECUTE 'RESET ROLE';

  PERFORM pg_temp.assert_w3b2(
    v_ai_ctx IS NOT NULL
      AND v_ai_ctx->>'selectedOption' = 'Sleep'
      AND v_ai_ctx->>'correctOption' = 'Good morning',
    'FIX-P0-17: formative ai_practice_items wrong attempt resolves in tutor_mistake_context'
  );
  PERFORM pg_temp.assert_w3b2(
    v_ai_ctx_ru IS NOT NULL
      AND v_ai_ctx_ru->>'questionText' = 'Выберите приветствие'
      AND v_ai_ctx_ru->>'selectedOption' = 'Спать',
    'FIX-P0-17: 5-arg tutor_mistake_context(..., ''ru'') respects explicit p_language override'
  );
  PERFORM pg_temp.assert_w3b2(
    v_foreign_ctx IS NULL,
    'FIX-P0-17 security: foreign user cannot diagnose another learner ai_practice_items row'
  );
END;
$$;

-- ============================================================================
-- 4. writing_prompt without sampleResponse & Migration #39 privilege invariants
-- ============================================================================
INSERT INTO public.lessons (
  id, course_id, skill_id, title, title_ru, summary, summary_ru,
  steps, requires_mastery, is_published, is_archived
) VALUES (
  'lesson_w3b2_writing_nosample',
  'course_eng_01',
  'skill_eng_vocab',
  'W3-B2 Writing Practice',
  'W3-B2 Письмо',
  'Write clearly',
  'Пишите чётко',
  jsonb_build_array(
    jsonb_build_object(
      'id', 'step_wr_1',
      'stepNumber', 1,
      'type', 'interactive_question',
      'title', 'Writing',
      'content', 'Write two lines',
      'interactiveQuestion', jsonb_build_object(
        'id', 'q_w3b2_wr_nosample',
        'questionType', 'writing_prompt',
        'evaluationMode', 'self_assessed',
        'text', 'Describe your favorite subject.',
        'textRu', 'Опишите свой любимый предмет.',
        'explanation', 'Give one reason why you enjoy it.'
      )
    )
  ),
  false,
  true,
  false
);

INSERT INTO public.answer_attempts (
  user_id, course_id, skill_id, lesson_id, question_id, selected_index, selected_answer, is_correct
) VALUES (
  '00000000-0000-0000-0000-000000009951',
  'course_eng_01',
  'skill_eng_vocab',
  'lesson_w3b2_writing_nosample',
  'q_w3b2_wr_nosample',
  0,
  'I enjoy IT and programming.',
  false
);

DO $$
DECLARE
  v_wr_ctx JSONB;
  v_last_idx INT;
  v_last_at TIMESTAMPTZ;
BEGIN
  EXECUTE 'SET LOCAL ROLE service_role';
  v_wr_ctx := public.tutor_mistake_context(
    '00000000-0000-0000-0000-000000009951'::UUID,
    'course_eng_01',
    'skill_eng_vocab',
    'q_w3b2_wr_nosample',
    'ru'
  );
  SELECT api.last_selected_index, api.last_attempted_at
  INTO v_last_idx, v_last_at
  FROM public.ai_practice_items api
  WHERE api.id = 'ai_q_w3b2_11111111-1111-4111-8111-111111111111';
  EXECUTE 'RESET ROLE';

  PERFORM pg_temp.assert_w3b2(
    v_wr_ctx IS NOT NULL
      AND v_wr_ctx->>'questionText' = 'Опишите свой любимый предмет.'
      AND v_wr_ctx->>'selectedOption' = 'I enjoy IT and programming.'
      AND v_wr_ctx->>'correctOption' IS NULL,
    'FIX-P0-17: writing_prompt without sampleResponse resolves with explicit p_language and NULL correctOption'
  );
  PERFORM pg_temp.assert_w3b2(
    v_last_idx = 2 AND v_last_at IS NOT NULL,
    'FIX-P0-17: submit_ai_practice_attempt records last_selected_index & last_attempted_at on ai_practice_items'
  );
END;
$$;

SELECT pg_temp.assert_w3b2(
  NOT has_function_privilege('anon', 'public.tutor_mistake_context(uuid,text,text,text)', 'execute')
    AND NOT has_function_privilege('authenticated', 'public.tutor_mistake_context(uuid,text,text,text)', 'execute')
    AND has_function_privilege('service_role', 'public.tutor_mistake_context(uuid,text,text,text)', 'execute')
    AND NOT has_function_privilege('anon', 'public.tutor_mistake_context(uuid,text,text,text,text)', 'execute')
    AND NOT has_function_privilege('authenticated', 'public.tutor_mistake_context(uuid,text,text,text,text)', 'execute')
    AND has_function_privilege('service_role', 'public.tutor_mistake_context(uuid,text,text,text,text)', 'execute')
    AND NOT has_function_privilege('authenticated', 'bilimyol_private.resolve_mistake_context(uuid,text,text,text,boolean,text)', 'execute')
    AND NOT has_table_privilege('authenticated', 'public.ai_practice_items', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.ai_practice_items', 'UPDATE'),
  'Security: 4-arg & 5-arg tutor_mistake_context remain service_role-only and ai_practice_items remains private'
);

RESET ROLE;
ROLLBACK;
