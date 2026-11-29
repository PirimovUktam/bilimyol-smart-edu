-- Disposable/local PostgreSQL only, after all migrations. Every fixture rolls back.
-- Regression suite for Wave 2 · Batch W2-B4 follow-up (FIX-P1-06):
--   * Missing user_preferences row safely defaults to 'uz' on submit_answer_attempt & tutor_mistake_context.
--   * Wrong word_match attempt in Russian mode (user_preferences.language = 'ru') localizes selectedOption
--     using rightRu/right_ru in tutor_mistake_context rather than leaking canonical Uzbek pair.right.
BEGIN;

CREATE FUNCTION pg_temp.assert_w2_b4_wm(ok BOOLEAN, label TEXT)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'ASSERT [W2-B4-WM]: %', label;
  END IF;
END;
$$;

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-000000009911', 'w2b4-wm-ru@example.invalid', '{}');

DELETE FROM public.user_preferences
WHERE user_id = '00000000-0000-0000-0000-000000009911';

DO $$
DECLARE
  v_q JSONB;
  v_q_id TEXT;
  v_p0 JSONB;
  v_p1 JSONB;
  v_wrong_payload TEXT;
  v_uz_submit JSONB;
  v_uz_ctx JSONB;
  v_ru_submit JSONB;
  v_ru_ctx JSONB;
BEGIN
  SELECT step->'interactiveQuestion'
  INTO v_q
  FROM public.lessons l,
       pg_catalog.jsonb_array_elements(l.steps) AS step
  WHERE l.id = 'lesson_eng_a1_m1_greetings'
    AND step->'interactiveQuestion'->>'questionType' = 'word_match'
  LIMIT 1;

  PERFORM pg_temp.assert_w2_b4_wm(v_q IS NOT NULL, 'lesson_eng_a1_m1_greetings word_match exists');
  v_q_id := v_q->>'id';
  v_p0 := v_q->'matchPairs'->0;
  v_p1 := v_q->'matchPairs'->1;
  v_wrong_payload := pg_catalog.jsonb_build_object(v_p0->>'id', v_p1->>'right')::TEXT;

  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000009911', true);
  EXECUTE 'SET LOCAL ROLE authenticated';

  -- 1. Missing user_preferences row defaults to Uzbek
  v_uz_submit := public.submit_answer_attempt(
    '00000000-0000-0000-0000-000000009911'::UUID,
    'course_eng_01',
    'skill_eng_vocab',
    'lesson_eng_a1_m1_greetings',
    v_q_id,
    0,
    v_wrong_payload,
    'w2b4-wm-nopref-1'
  );
  PERFORM pg_temp.assert_w2_b4_wm(
    COALESCE((v_uz_submit->>'is_correct')::BOOLEAN, true) = false,
    'Missing user_preferences wrong word_match returns is_correct=false'
  );
  v_uz_ctx := public.get_mistake_feedback(
    'course_eng_01',
    'skill_eng_vocab',
    v_q_id
  );
  PERFORM pg_temp.assert_w2_b4_wm(
    COALESCE(v_uz_ctx->>'selectedOption', '') LIKE ('%' || (v_p1->>'right') || '%')
    AND (v_uz_ctx->>'correctOption') IS NULL,
    'Default/missing preference get_mistake_feedback uses Uzbek right string without spoiler'
  );

  EXECUTE 'RESET ROLE';

  -- 2. Russian preference localizes word_match selectedOption via rightRu
  INSERT INTO public.user_preferences (user_id, language)
  VALUES ('00000000-0000-0000-0000-000000009911', 'ru')
  ON CONFLICT (user_id) DO UPDATE SET language = 'ru';

  EXECUTE 'SET LOCAL ROLE authenticated';
  v_ru_submit := public.submit_answer_attempt(
    '00000000-0000-0000-0000-000000009911'::UUID,
    'course_eng_01',
    'skill_eng_vocab',
    'lesson_eng_a1_m1_greetings',
    v_q_id,
    0,
    v_wrong_payload,
    'w2b4-wm-ru-2'
  );
  PERFORM pg_temp.assert_w2_b4_wm(
    COALESCE(v_ru_submit->>'explanation', '') ~ '[А-Яа-яЁё]',
    'Russian mode word_match wrong attempt explanation is Cyrillic Russian'
  );
  v_ru_ctx := public.get_mistake_feedback(
    'course_eng_01',
    'skill_eng_vocab',
    v_q_id
  );
  PERFORM pg_temp.assert_w2_b4_wm(
    COALESCE(v_ru_ctx->>'selectedOption', '') LIKE ('%' || (v_p1->>'rightRu') || '%')
    AND COALESCE(v_ru_ctx->>'selectedOption', '') NOT LIKE ('%' || (v_p1->>'right') || '%')
    AND (v_ru_ctx->>'correctOption') IS NULL,
    'Russian mode get_mistake_feedback word_match selectedOption resolves rightRu and avoids Uzbek leak'
  );
  EXECUTE 'RESET ROLE';

  -- 3. service_role tutor_mistake_context also resolves localized rightRu for AI tutor
  EXECUTE 'SET LOCAL ROLE service_role';
  v_ru_ctx := public.tutor_mistake_context(
    '00000000-0000-0000-0000-000000009911'::UUID,
    'course_eng_01',
    'skill_eng_vocab',
    v_q_id
  );
  PERFORM pg_temp.assert_w2_b4_wm(
    COALESCE(v_ru_ctx->>'selectedOption', '') LIKE ('%' || (v_p1->>'rightRu') || '%')
    AND COALESCE(v_ru_ctx->>'selectedOption', '') NOT LIKE ('%' || (v_p1->>'right') || '%'),
    'Russian mode service_role tutor_mistake_context resolves rightRu and avoids Uzbek leak'
  );
  EXECUTE 'RESET ROLE';
END;
$$;

ROLLBACK;
