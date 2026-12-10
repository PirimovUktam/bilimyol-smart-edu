-- ============================================================================
-- BILIMYO'L SMART EDU - WAVE 2 · BATCH W2-B2
-- Migration: 20261201000100_w2_b2_math_graph_spoilers_pilot_and_placement_parity.sql
-- Scope:
--   * FIX-P0-04: Attach dynamic function_graph visualModelData (y = 2x - 4 on
--                lesson_math_functions_03 and spoiler-free f(x) = 2x + 3 on
--                lesson_math_functions_01) in SQL public.lessons.
--   * FIX-P0-05: Strip all formula_latex / formulaLatex worked substitutions,
--                implication arrows, and answer-form giveaways across
--                public.questions and public.lessons; decouple
--                lesson_math_algebra_01 Step 2 worked example from checkpoint #2.
--   * FIX-P0-14: Repair Live SQL Math Pilot:
--                - Restore y = -2x + 6 formula in lesson_math_functions_03
--                  reinforcement_exercise (q_live_math_functions_03_practice);
--                - Restore formulaData & function_graph on lesson_math_functions_01
--                  and replace ON CONFLICT DO NOTHING-corrupted q_math_func_01
--                  reinforcement with non-placement q_live_math_functions_01_practice;
--                - Populate missing reinforcement_exercise on
--                  lesson_math_expressions_intro;
--                - Align reinforcement_exercise skillId on lesson_math_starter
--                  and lesson_math_foundation_02 with skill_math_addition /
--                  skill_math_multiplication.
--   * FIX-P1-10: Extend bilimyol_private.grade_question_attempt with numeric
--                and code_exact evaluationMode support, and sync constructive
--                text_input active-recall exercises in lesson_it_python_01 and
--                lesson_logic_patterns_01.
--   * FIX-P1-15: Restore Grade 7-9 Math placement items alongside foundation
--                items in bilimyol_private.placement_question_bank and ensure
--                every skill across all 4 courses (14 skills) has easy, medium,
--                and hard coverage.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Repair Live SQL Math Pilot lessons (FIX-P0-14, FIX-P0-04, FIX-P0-05)
-- ----------------------------------------------------------------------------

-- 1a. lesson_math_functions_03: attach y = 2x - 4 function_graph to Step 2 and
--     restore y = -2x + 6 context in reinforcement_exercise
UPDATE public.lessons l
SET
  steps = (
    SELECT pg_catalog.jsonb_agg(
      CASE
        WHEN s->>'id' IN ('lesson_math_functions_03_example', 'math3_step_2')
        THEN s || pg_catalog.jsonb_build_object(
          'title', 'Ishlangan misol',
          'subtitle', 'y = 2x - 4 to‘g‘ri chizig‘i',
          'content', 'x = 0 bo‘lsa, y = −4 (Oy o‘qidagi nuqta: (0, −4)). y = 0 bo‘lsa, 2x − 4 = 0 dan x = 2 (Ox o‘qidagi nuqta: (2, 0)).',
          'visualModelData', pg_catalog.jsonb_build_object(
            'type', 'function_graph',
            'functionExpr', 'y = 2x - 4',
            'points', '[
              {"x": 0, "y": -4, "label": "(0, -4)"},
              {"x": 2, "y": 0, "label": "(2, 0)"},
              {"x": 3, "y": 2, "label": "(3, 2)"}
            ]'::pg_catalog.jsonb
          )
        )
        ELSE s
      END
      ORDER BY ord
    )
    FROM pg_catalog.jsonb_array_elements(l.steps) WITH ORDINALITY AS t(s, ord)
  ),
  reinforcement_exercise = '{
    "id": "q_live_math_functions_03_practice",
    "courseId": "course_math_01",
    "skillId": "skill_math_graphs",
    "text": "y = −2x + 6 funksiyasi grafigi x o‘qini qaysi nuqtada kesadi?",
    "formulaLatex": "y = -2x + 6",
    "options": ["(0, 6)", "(−3, 0)", "(3, 0)", "(6, 0)"],
    "correctIndex": 2,
    "explanation": "x o‘qida y = 0 bo‘ladi: −2x + 6 = 0 dan 2x = 6 va x = 3. Nuqta: (3, 0).",
    "difficulty": "medium"
  }'::pg_catalog.jsonb,
  updated_at = pg_catalog.now()
WHERE l.id = 'lesson_math_functions_03'
  AND l.course_id = 'course_math_01';

-- 1b. lesson_math_functions_01: restore formulaData on Step 2, spoiler-free
--     function_graph on Step 3 (without (4, 11)), and replace placement-colliding
--     q_math_func_01 reinforcement with non-placement q_live_math_functions_01_practice
UPDATE public.lessons l
SET
  steps = (
    SELECT pg_catalog.jsonb_agg(
      CASE
        WHEN s->>'id' = 'math_step_2'
        THEN s || pg_catalog.jsonb_build_object(
          'formulaData', pg_catalog.jsonb_build_object(
            'latex', 'f(x) = ax + b',
            'description', 'Chiziqli funksiyada avval x argumenti a ga ko‘paytiriladi, so‘ng b qo‘shiladi.',
            'variables', '[
              {"symbol": "x", "meaning": "Argument (kiruvchi qiymat)"},
              {"symbol": "a", "meaning": "Burchak koeffitsiyenti"},
              {"symbol": "b", "meaning": "Ozod had"}
            ]'::pg_catalog.jsonb
          )
        )
        WHEN s->>'id' IN ('math_step_3', 'lesson_math_functions_01_example')
        THEN s || pg_catalog.jsonb_build_object(
          'content', 'f(x) = 2x + 3 funksiyasida x = 0 bo‘lsa f(0) = 3, x = 1 bo‘lsa f(1) = 5, x = 2 bo‘lsa f(2) = 7 bo‘ladi.',
          'visualModelData', pg_catalog.jsonb_build_object(
            'type', 'function_graph',
            'functionExpr', 'f(x) = 2x + 3',
            'points', '[
              {"x": 0, "y": 3, "label": "(0, 3)"},
              {"x": 1, "y": 5, "label": "(1, 5)"},
              {"x": 2, "y": 7, "label": "(2, 7)"}
            ]'::pg_catalog.jsonb
          )
        )
        ELSE s
      END
      ORDER BY ord
    )
    FROM pg_catalog.jsonb_array_elements(l.steps) WITH ORDINALITY AS t(s, ord)
  ),
  reinforcement_exercise = '{
    "id": "q_live_math_functions_01_practice",
    "courseId": "course_math_01",
    "skillId": "skill_math_functions",
    "text": "g(x) = 2x + 6 funksiyasi uchun g(−1) ni toping.",
    "formulaLatex": "g(x) = 2x + 6",
    "options": ["−8", "4", "8", "5"],
    "correctIndex": 1,
    "explanation": "2 · (−1) + 6 = −2 + 6 = 4.",
    "difficulty": "medium"
  }'::pg_catalog.jsonb,
  updated_at = pg_catalog.now()
WHERE l.id = 'lesson_math_functions_01'
  AND l.course_id = 'course_math_01';

-- 1c. lesson_math_expressions_intro: populate missing reinforcement_exercise
UPDATE public.lessons l
SET
  reinforcement_exercise = '{
    "id": "q_live_math_expressions_intro_practice",
    "courseId": "course_math_01",
    "skillId": "skill_math_algebra",
    "text": "3(x + 4) ifodani qavssiz yozing.",
    "formulaLatex": "3(x + 4)",
    "options": ["3x + 4", "x + 12", "3x + 12", "3x − 12"],
    "correctIndex": 2,
    "explanation": "3 ni qavs ichidagi har bir hadga ko‘paytiramiz: 3 · x + 3 · 4 = 3x + 12.",
    "difficulty": "easy"
  }'::pg_catalog.jsonb,
  updated_at = pg_catalog.now()
WHERE l.id = 'lesson_math_expressions_intro'
  AND l.course_id = 'course_math_01';

-- 1d. lesson_math_starter & lesson_math_foundation_02: align reinforcement_exercise
--     skillId with lesson.skill_id so submit_answer_attempt & complete_reinforcement match
UPDATE public.lessons l
SET
  reinforcement_exercise = COALESCE(l.reinforcement_exercise, '{}'::pg_catalog.jsonb)
    || pg_catalog.jsonb_build_object('courseId', 'course_math_01', 'skillId', l.skill_id),
  updated_at = pg_catalog.now()
WHERE l.id IN ('lesson_math_starter', 'lesson_math_foundation_02')
  AND l.course_id = 'course_math_01'
  AND pg_catalog.jsonb_typeof(l.reinforcement_exercise) = 'object';

-- 1e. lesson_math_algebra_01: decouple Step 2 worked example from checkpoint #2 ((x - 3)^2)
UPDATE public.lessons l
SET
  steps = (
    SELECT pg_catalog.jsonb_agg(
      CASE
        WHEN s->>'id' = 'lesson_math_algebra_01_example'
        THEN s || pg_catalog.jsonb_build_object(
          'content', 'Masalan, (x+3)² = x² + 6x + 9. Manfiy ishorali holatda (x−4)² = x² − 8x + 16.'
        )
        ELSE s
      END
      ORDER BY ord
    )
    FROM pg_catalog.jsonb_array_elements(l.steps) WITH ORDINALITY AS t(s, ord)
  ),
  updated_at = pg_catalog.now()
WHERE l.id = 'lesson_math_algebra_01'
  AND l.course_id = 'course_math_01';

-- 1f. lesson_math_equations_01: upgrade reinforcement_exercise to constructive
--     numeric text_input so Live SQL Math also enforces non-MCQ active recall (FIX-P1-10)
UPDATE public.lessons l
SET
  reinforcement_exercise = '{
    "id": "q_live_math_equations_01_practice",
    "courseId": "course_math_01",
    "skillId": "skill_math_equations",
    "questionType": "text_input",
    "evaluationMode": "numeric",
    "text": "3x + 8 = −4 tenglamasida x ni toping.",
    "formulaLatex": "3x + 8 = -4",
    "options": [],
    "acceptedAnswers": ["-4"],
    "explanation": "Ikkala tomondan 8 ni ayirsak, 3x = −12 bo‘ladi. −12 ni 3 ga bo‘lsak, x = −4.",
    "wrongFeedback": "Avval ikkala tomondan 8 ni ayirib 3x = −12 ni toping, so‘ng natijani 3 ga bo‘ling.",
    "difficulty": "medium"
  }'::pg_catalog.jsonb,
  updated_at = pg_catalog.now()
WHERE l.id = 'lesson_math_equations_01'
  AND l.course_id = 'course_math_01';

-- ----------------------------------------------------------------------------
-- 2. Extend bilimyol_private grading helpers with numeric & code_exact modes
--    and sync constructive text_input lessons in IT & Logic (FIX-P1-10)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION bilimyol_private.normalize_code_exact_text(p_text TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT pg_catalog.btrim(
    pg_catalog.regexp_replace(
      pg_catalog.regexp_replace(
        pg_catalog.regexp_replace(
          pg_catalog.regexp_replace(
            pg_catalog.btrim(COALESCE(p_text, '')),
            '[’‘`´ʻʼ]',
            '''',
            'g'
          ),
          '[“”]',
          '"',
          'g'
        ),
        '\s*,\s*',
        ', ',
        'g'
      ),
      '\s+',
      ' ',
      'g'
    )
  );
$$;

REVOKE ALL ON FUNCTION bilimyol_private.normalize_code_exact_text(TEXT)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION bilimyol_private.normalize_numeric_text(p_text TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_clean TEXT;
  v_num NUMERIC;
  v_parts TEXT[];
BEGIN
  v_clean := pg_catalog.btrim(COALESCE(p_text, ''));
  IF v_clean = '' THEN
    RETURN '';
  END IF;

  v_clean := pg_catalog.regexp_replace(v_clean, '[−–—]', '-', 'g');
  v_clean := pg_catalog.regexp_replace(v_clean, '^[a-zA-Z]\s*=\s*', '');
  v_clean := pg_catalog.regexp_replace(v_clean, '\s+', '', 'g');
  v_clean := pg_catalog.regexp_replace(v_clean, '^([+-]?\d+),(\d+)$', '\1.\2');

  IF v_clean ~ '^[+-]?\d+(?:\.\d+)?$' THEN
    v_num := v_clean::NUMERIC;
    IF v_num = 0 THEN
      RETURN '0';
    END IF;
    RETURN pg_catalog.regexp_replace(
      pg_catalog.regexp_replace(v_num::TEXT, '(\.\d*?[1-9])0+$', '\1'),
      '\.0+$',
      ''
    );
  END IF;

  IF v_clean ~ '^[+-]?\d+/[+-]?[1-9]\d*$' THEN
    v_parts := pg_catalog.string_to_array(v_clean, '/');
    v_num := pg_catalog.round((v_parts[1]::NUMERIC / v_parts[2]::NUMERIC), 9);
    IF v_num = 0 THEN
      RETURN '0';
    END IF;
    RETURN pg_catalog.regexp_replace(
      pg_catalog.regexp_replace(v_num::TEXT, '(\.\d*?[1-9])0+$', '\1'),
      '\.0+$',
      ''
    );
  END IF;

  RETURN pg_catalog.lower(v_clean);
END;
$$;

REVOKE ALL ON FUNCTION bilimyol_private.normalize_numeric_text(TEXT)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION bilimyol_private.grade_question_attempt(
  p_q_body JSONB,
  p_selected_index INT,
  p_selected_text TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_q_type TEXT;
  v_eval_mode TEXT;
  v_correct_index INT;
  v_options JSONB;
  v_accepted JSONB;
  v_pairs JSONB;
  v_tokens JSONB;
  v_parsed JSONB;
  v_norm_sub TEXT;
  v_joined TEXT;
  v_resp TEXT;
  v_expected_sentence TEXT;
BEGIN
  IF p_q_body IS NULL OR pg_catalog.jsonb_typeof(p_q_body) <> 'object' THEN
    RAISE EXCEPTION 'Savol server bazasida to‘liq sozlanmagan.' USING ERRCODE = '22023';
  END IF;

  v_q_type := COALESCE(
    NULLIF(pg_catalog.btrim(COALESCE(p_q_body->>'questionType', p_q_body->>'question_type', p_q_body->>'mode', '')), ''),
    'multiple_choice'
  );
  v_eval_mode := COALESCE(
    NULLIF(pg_catalog.btrim(COALESCE(p_q_body->>'evaluationMode', p_q_body->>'evaluation_mode', '')), ''),
    CASE WHEN v_q_type IN ('speaking_prompt', 'writing_prompt') THEN 'self_assessed' ELSE 'deterministic' END
  );

  -- Mode 8 & 9: self_assessed speaking_prompt / writing_prompt
  IF v_eval_mode = 'self_assessed' OR v_q_type IN ('speaking_prompt', 'writing_prompt') THEN
    IF p_selected_index IS DISTINCT FROM 0 THEN
      RAISE EXCEPTION 'Tanlangan javob indeksi noto‘g‘ri.' USING ERRCODE = '22023';
    END IF;
    v_resp := COALESCE(p_selected_text, '');
    IF pg_catalog.starts_with(pg_catalog.btrim(v_resp), '{') THEN
      BEGIN
        v_parsed := v_resp::pg_catalog.jsonb;
        IF pg_catalog.jsonb_typeof(v_parsed) = 'object' AND v_parsed ? 'response' THEN
          v_resp := COALESCE(v_parsed->>'response', '');
        END IF;
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
    END IF;
    RETURN pg_catalog.btrim(v_resp) <> '';
  END IF;

  -- Mode 1 & 2: text_input / fill_blank (supports deterministic, numeric, code_exact)
  IF v_q_type IN ('text_input', 'fill_blank') THEN
    v_accepted := COALESCE(p_q_body->'acceptedAnswers', p_q_body->'accepted_answers');
    IF v_accepted IS NULL
       OR pg_catalog.jsonb_typeof(v_accepted) <> 'array'
       OR pg_catalog.jsonb_array_length(v_accepted) = 0 THEN
      RAISE EXCEPTION 'Savol server bazasida to‘liq sozlanmagan.' USING ERRCODE = '22023';
    END IF;

    IF v_eval_mode = 'code_exact' THEN
      v_norm_sub := bilimyol_private.normalize_code_exact_text(p_selected_text);
      IF v_norm_sub = '' THEN
        RETURN false;
      END IF;
      RETURN EXISTS (
        SELECT 1
        FROM pg_catalog.jsonb_array_elements_text(v_accepted) AS cand
        WHERE bilimyol_private.normalize_code_exact_text(cand) = v_norm_sub
      );
    ELSIF v_eval_mode = 'numeric' THEN
      v_norm_sub := bilimyol_private.normalize_numeric_text(p_selected_text);
      IF v_norm_sub = '' THEN
        RETURN false;
      END IF;
      RETURN EXISTS (
        SELECT 1
        FROM pg_catalog.jsonb_array_elements_text(v_accepted) AS cand
        WHERE bilimyol_private.normalize_numeric_text(cand) = v_norm_sub
      );
    ELSE
      v_norm_sub := bilimyol_private.normalize_free_text(p_selected_text);
      IF v_norm_sub = '' THEN
        RETURN false;
      END IF;
      RETURN EXISTS (
        SELECT 1
        FROM pg_catalog.jsonb_array_elements_text(v_accepted) AS cand
        WHERE bilimyol_private.normalize_free_text(cand) = v_norm_sub
      );
    END IF;
  END IF;

  -- Mode 3: word_match
  IF v_q_type = 'word_match' THEN
    v_pairs := COALESCE(p_q_body->'matchPairs', p_q_body->'match_pairs');
    IF v_pairs IS NULL
       OR pg_catalog.jsonb_typeof(v_pairs) <> 'array'
       OR pg_catalog.jsonb_array_length(v_pairs) < 2 THEN
      RAISE EXCEPTION 'Savol server bazasida to‘liq sozlanmagan.' USING ERRCODE = '22023';
    END IF;
    BEGIN
      v_parsed := COALESCE(p_selected_text, '')::pg_catalog.jsonb;
    EXCEPTION WHEN OTHERS THEN
      RETURN false;
    END;
    IF v_parsed IS NULL OR pg_catalog.jsonb_typeof(v_parsed) <> 'object' THEN
      RETURN false;
    END IF;
    IF (SELECT pg_catalog.count(*)::INT FROM pg_catalog.jsonb_object_keys(v_parsed))
       <> pg_catalog.jsonb_array_length(v_pairs) THEN
      RETURN false;
    END IF;
    RETURN NOT EXISTS (
      SELECT 1
      FROM pg_catalog.jsonb_array_elements(v_pairs) AS pair
      WHERE NOT (v_parsed ? (pair->>'id'))
         OR bilimyol_private.normalize_free_text(v_parsed->>(pair->>'id')) = ''
         OR bilimyol_private.normalize_free_text(v_parsed->>(pair->>'id'))
            IS DISTINCT FROM bilimyol_private.normalize_free_text(pair->>'right')
    );
  END IF;

  -- Mode 4: sentence_order
  IF v_q_type = 'sentence_order' THEN
    v_tokens := COALESCE(p_q_body->'orderedTokens', p_q_body->'ordered_tokens');
    IF v_tokens IS NULL
       OR pg_catalog.jsonb_typeof(v_tokens) <> 'array'
       OR pg_catalog.jsonb_array_length(v_tokens) < 2 THEN
      RAISE EXCEPTION 'Savol server bazasida to‘liq sozlanmagan.' USING ERRCODE = '22023';
    END IF;
    v_joined := COALESCE(p_selected_text, '');
    IF pg_catalog.starts_with(pg_catalog.btrim(v_joined), '[') THEN
      BEGIN
        v_parsed := v_joined::pg_catalog.jsonb;
        IF pg_catalog.jsonb_typeof(v_parsed) = 'array' THEN
          IF v_parsed = v_tokens THEN
            RETURN true;
          END IF;
          SELECT COALESCE(pg_catalog.string_agg(tok, ' ' ORDER BY ord), '')
          INTO v_joined
          FROM pg_catalog.jsonb_array_elements_text(v_parsed) WITH ORDINALITY AS t(tok, ord);
        END IF;
      EXCEPTION WHEN OTHERS THEN
        RETURN false;
      END;
    END IF;

    v_norm_sub := bilimyol_private.normalize_free_text(v_joined);
    IF v_norm_sub = '' THEN
      RETURN false;
    END IF;

    SELECT COALESCE(pg_catalog.string_agg(tok, ' ' ORDER BY ord), '')
    INTO v_expected_sentence
    FROM pg_catalog.jsonb_array_elements_text(v_tokens) WITH ORDINALITY AS t(tok, ord);

    IF v_norm_sub = bilimyol_private.normalize_free_text(v_expected_sentence) THEN
      RETURN true;
    END IF;

    v_accepted := COALESCE(p_q_body->'acceptedAnswers', p_q_body->'accepted_answers');
    IF v_accepted IS NOT NULL AND pg_catalog.jsonb_typeof(v_accepted) = 'array' THEN
      RETURN EXISTS (
        SELECT 1
        FROM pg_catalog.jsonb_array_elements_text(v_accepted) AS cand
        WHERE bilimyol_private.normalize_free_text(cand) = v_norm_sub
      );
    END IF;
    RETURN false;
  END IF;

  -- Mode 5, 6 & 7: multiple_choice, error_correction, conversation_completion
  v_correct_index := CASE
    WHEN COALESCE(p_q_body->>'correct_index', p_q_body->>'correctIndex') ~ '^[0-9]{1,3}$'
    THEN COALESCE(p_q_body->>'correct_index', p_q_body->>'correctIndex')::INT
  END;
  v_options := p_q_body->'options';

  IF v_correct_index IS NULL THEN
    RAISE EXCEPTION 'Savol server bazasida to‘liq sozlanmagan.' USING ERRCODE = '22023';
  END IF;
  IF v_options IS NULL
     OR pg_catalog.jsonb_typeof(v_options) <> 'array'
     OR p_selected_index IS NULL
     OR p_selected_index < 0
     OR p_selected_index >= pg_catalog.jsonb_array_length(v_options) THEN
    RAISE EXCEPTION 'Tanlangan javob indeksi noto‘g‘ri.' USING ERRCODE = '22023';
  END IF;

  RETURN (p_selected_index = v_correct_index);
END;
$$;

REVOKE ALL ON FUNCTION bilimyol_private.grade_question_attempt(JSONB, INT, TEXT)
  FROM PUBLIC, anon, authenticated, service_role;

-- Sync updated IT & Logic canonical active-recall lessons
INSERT INTO public.lessons (
  id, course_id, skill_id, skill_domain, communicative_focus, cefr_level,
  module_id, unit_id, can_do_objective, can_do_objective_ru, prerequisites,
  title, title_ru, estimated_minutes, summary, summary_ru,
  official_cefr_disclaimer_uz, official_cefr_disclaimer_ru, pedagogy17,
  steps, reinforcement_exercise, alternate_exercise, requires_mastery,
  is_published, is_archived
)
VALUES
  ('lesson_it_python_01', 'course_it', 'skill_it_python', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]'::jsonb, 'Python’da tur va qiymat', NULL, 9, 'O‘zgaruvchi — qiymatga berilgan nom. Matn qo‘shtirnoq bilan, butun son qo‘shtirnoqsiz yoziladi; int() sonli matnni butun songa aylantiradi.', NULL, NULL, NULL, NULL, '[{"id":"lesson_it_python_01_concept","stepNumber":1,"type":"concept","title":"1. O‘zgaruvchi, son va matn","subtitle":"Ma’lumot turlari va int() funksiyasi","content":"Python’da o‘zgaruvchi qiymatni saqlaydigan nomdir. Qo‘shtirnoqsiz yozilgan raqamlar butun son (int), qo‘shtirnoq ichidagilar esa matn (str) hisoblanadi. int() funksiyasi sonli matnni butun songa aylantiradi.","highlightNotes":["x = 10 — butun son (int)","matn = \"6\" — satr (str); \"6\" + \"2\" natijasi \"62\"","int(\"7\") matnni 7 butun soniga aylantiradi"]},{"id":"lesson_it_python_01_example","stepNumber":2,"type":"visual_example","title":"2. Ishlangan misol","subtitle":"Sonlarni qo‘shish va satrlarni birlashtirish","content":"quantity = \"7\" bo‘lsa, print(int(quantity) + 2) buyrug‘i avval \"7\" ni 7 soniga aylantiradi va ekranga 9 chiqaradi. Agar int() ishlatilmasa, \"6\" + \"2\" satrlarni ketma-ket ulab \"62\" hosil qiladi."},{"id":"lesson_it_python_01_test","stepNumber":3,"type":"interactive_question","title":"3. Bilimingizni tekshiring","subtitle":"Tur almashtirish va hisoblash","content":"Kod natijasini hisoblab, javob maydoniga yozing.","interactiveQuestion":{"id":"q_live_it_python_01_quiz","courseId":"course_it","skillId":"skill_it_python","questionType":"text_input","evaluationMode":"code_exact","text":"Python’da print(int(\"12\") + 6) buyrug‘i ekranga qanday natija chiqaradi?","options":[],"acceptedAnswers":["18"],"difficulty":"medium","explanation":"int(\"12\") matnni 12 butun soniga aylantiradi va 12 + 6 = 18 ekranga chiqadi.","wrongFeedback":"int(\"12\") satrni 12 butun soniga aylantiradi; unga 6 sonini qo‘shib natijani yozing."}}]'::jsonb, '{"id":"q_live_it_python_01_practice","courseId":"course_it","skillId":"skill_it_python","text":"Python’da \"6\" + \"2\" ifodasi qanday qiymat qaytaradi?","options":["8","12","\"62\"","\"8\""],"correctIndex":2,"difficulty":"medium","explanation":"Ikkala operand matn bo‘lgani uchun + amali ularni ketma-ket birlashtirib \"62\" qaytaradi."}'::jsonb, NULL, false, true, false),
  ('lesson_logic_patterns_01', 'course_logic', 'skill_logic_patterns', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]'::jsonb, 'Ketma-ketlikda o‘zgarishni kuzatish', NULL, 8, 'Qo‘shni hadlar orasidagi farq va nisbatni tahlil qilib, ketma-ketlikning keyingi hadini mustaqil topish.', NULL, NULL, NULL, NULL, '[{"id":"lesson_logic_patterns_01_concept","stepNumber":1,"type":"concept","title":"1. Qonuniyatni qanday topamiz?","subtitle":"Ayirma va ko‘paytma qadamlari","content":"Sonli ketma-ketlikda avval qo‘shni hadlar orasidagi ayirmani yozib chiqing. Agar ayirmalar bir xil bo‘lmasa, ayirmalarning o‘zi qanday o‘sayotganini yoki hadlar necha marta ko‘payayotganini tekshiring.","highlightNotes":["O‘zgarmas qadam: 2, 5, 8, 11 → har gal +3","O‘suvchi qadam: 1, 3, 6, 10 → farqlar +2, +3, +4","Ko‘paytma qadam: 2, 6, 18, 54 → har gal ×3"]},{"id":"lesson_logic_patterns_01_example","stepNumber":2,"type":"visual_example","title":"2. Ishlangan misol","subtitle":"Ortib boruvchi farqlar tahlili","content":"2, 5, 9, 14, 20 ketma-ketligida qo‘shni hadlar ayirmasi 3, 4, 5, 6 ga teng. Ayirma har qadamda 1 ga ortayotgani uchun keyingi qadam +7 bo‘ladi: 20 + 7 = 27."},{"id":"lesson_logic_patterns_01_test","stepNumber":3,"type":"interactive_question","title":"3. Bilimingizni tekshiring","subtitle":"Keyingi hadni toping","content":"Qonuniyatni mustaqil aniqlang va keyingi sonni yozing.","interactiveQuestion":{"id":"q_live_logic_patterns_01_quiz","courseId":"course_logic","skillId":"skill_logic_patterns","questionType":"text_input","evaluationMode":"numeric","text":"Ketma-ketlikdagi keyingi hadni yozing: 4, 7, 11, 16, 22, ...","options":[],"acceptedAnswers":["29"],"difficulty":"medium","explanation":"Qo‘shni hadlar ayirmasi: +3, +4, +5, +6. Navbatdagi ayirma +7 bo‘lgani uchun 22 + 7 = 29.","wrongFeedback":"Qo‘shni hadlar orasidagi ayirmalarni (+3, +4, +5, +6) yozib chiqing va navbatdagi qadamni 22 ga qo‘shing."}}]'::jsonb, '{"id":"q_live_logic_patterns_01_practice","courseId":"course_logic","skillId":"skill_logic_patterns","text":"Ketma-ketlikdagi keyingi hadni toping: 3, 6, 12, 24, 48, ...","options":["72","84","96","60"],"correctIndex":2,"difficulty":"medium","explanation":"Har bir keyingi had oldingisidan 2 marta katta: 48 × 2 = 96."}'::jsonb, NULL, false, true, false)
ON CONFLICT (id) DO UPDATE SET
  steps = EXCLUDED.steps,
  reinforcement_exercise = EXCLUDED.reinforcement_exercise,
  updated_at = pg_catalog.now();

-- ----------------------------------------------------------------------------
-- 3. Strip formula_latex spoilers in public.questions, sync FNV-1a-permuted
--    Math bank metadata/indices, and restore full 6-skill course_math_01
--    placement bank with easy/medium/hard coverage (FIX-P0-05 & FIX-P1-15)
-- ----------------------------------------------------------------------------
UPDATE public.questions AS q
SET formula_latex = clean.latex
FROM (VALUES
  ('q_math_p3', 'f(x) = x^2 - 4x + 1'),
  ('q_math_p5', 'f(x) = 5 - 2x'),
  ('q_math_func_02', 'f(x) = 3x - 5'),
  ('q_math_func_03', 'f(x) = x^2 - 4x + 1'),
  ('q_math_func_04', 'f(x) = 5 - 2x'),
  ('q_math_func_05', 'f(x) = 2x + 1, \quad g(x) = x^2'),
  ('q_math_graph_03', NULL),
  ('q_live_math_alg_distribute', '4(2x - 3)'),
  ('q_live_math_alg_square', '(2x + 3)^2'),
  ('q_live_math_alg_difference', '(2a + b)^2 - (2a - b)^2'),
  ('q_live_math_eq_balance', '5x - 4 = 21'),
  ('q_live_math_eq_fraction', '\frac{x + 2}{3} = 4'),
  ('q_live_math_eq_roots', 'x^2 - 7x + 10 = 0'),
  ('q_live_math_func_value', 'g(x) = 3x - 2'),
  ('q_live_math_func_compose', 'f(x) = 2x + 1'),
  ('q_live_math_func_change', 'f(x) = x^2 + 2x'),
  ('q_live_math_graph_intercept', 'y = 2x - 1'),
  ('q_live_math_graph_slope', NULL),
  ('q_live_math_graph_cross', '\begin{cases} y = 3x - 2 \\ y = -x + 6 \end{cases}')
) AS clean(id, latex)
WHERE q.id = clean.id;

-- Sync FNV-1a-permuted options, correct_index, and calibrated difficulty across
-- the 21 canonical q_math_* rows in public.questions (eliminating 21/21 index-0 bias)
UPDATE public.questions AS q
SET
  difficulty = synced.difficulty,
  correct_index = synced.correct_index,
  options = synced.options::pg_catalog.jsonb
FROM (VALUES
  ('q_math_alg_01', 'easy', 0, '["a² + 6a + 9","a² + 9","a² + 3a + 9","2a + 6"]'),
  ('q_math_alg_02', 'easy', 1, '["(x - 5)²","(x - 5)(x + 5)","(x + 5)²","x(x - 25)"]'),
  ('q_math_alg_03', 'medium', 2, '["2x² - 12","2x² + 8x - 12","2x² + 5x - 12","2x² - 5x - 12"]'),
  ('q_math_alg_04', 'medium', 3, '["9a² - 4b²","9a² + 12ab + 4b²","6a² - 12ab + 4b²","9a² - 12ab + 4b²"]'),
  ('q_math_alg_05', 'hard', 0, '["40","28","32","20"]'),
  ('q_math_eq_01', 'easy', 0, '["x = 7","x = 5","x = 8","x = 6"]'),
  ('q_math_eq_02', 'easy', 1, '["x = 5","x = 7","x = 4","x = -1"]'),
  ('q_math_eq_03', 'medium', 2, '["x₁ = -3, x₂ = -4","x₁ = 2, x₂ = 6","x₁ = 3, x₂ = 4","x₁ = 1, x₂ = 12"]'),
  ('q_math_eq_04', 'medium', 3, '["x = 2","x = 4","x = ±4","x = ±2"]'),
  ('q_math_eq_05', 'hard', 0, '["D = 1","D = 49","D = -1","D = 25"]'),
  ('q_math_func_01', 'easy', 0, '["11","8","14","9"]'),
  ('q_math_func_02', 'medium', 1, '["x = 5","x = 6","x = 4","x = 7"]'),
  ('q_math_func_03', 'medium', 2, '["4","1","-2","-1"]'),
  ('q_math_func_04', 'easy', 3, '["-1","1","-11","11"]'),
  ('q_math_func_05', 'hard', 0, '["9","16","25","10"]'),
  ('q_math_func_06', 'hard', 1, '["k = 2","k = 3","k = 4","k = 5"]'),
  ('q_math_graph_01', 'easy', 2, '["(2, 0)","(0, 4)","(0, -4)","(-4, 0)"]'),
  ('q_math_graph_02', 'medium', 3, '["(0, -6)","(-2, 0)","(6, 0)","(2, 0)"]'),
  ('q_math_graph_03', 'easy', 0, '["y = 5x","y = 5x + 2","y = 2x - 1","y = x² + 1"]'),
  ('q_math_graph_04', 'medium', 1, '["k > 0 bo‘lgani uchun funksiya o‘suvchi","k < 0 bo‘lgani uchun funksiya kamayuvchi","Grafigi (0, 0) nuqtadan o‘tadi","Ox o‘qini (5, 0) da kesadi"]'),
  ('q_math_graph_05', 'hard', 2, '["(2, 0)","(-2, 0)","(0, -4)","(0, 4)"]')
) AS synced(id, difficulty, correct_index, options)
WHERE q.id = synced.id;

-- Add medium and hard items to foundation Math skills so all 6 Math skills
-- (and all 14 skills across all 4 courses) have easy, medium, and hard coverage
-- without word-problem formula_latex setup spoilers or index-0 clustering
INSERT INTO public.questions (
  id, course_id, skill_id, text, options, correct_index, difficulty, explanation, formula_latex, is_placement
)
VALUES
  (
    'q_math_pilot_place_add_med',
    'course_math_01',
    'skill_math_addition',
    '15 ta daftar bor edi, shundan 7 tasi o‘quvchilarga tarqatildi. Nechta daftar qoldi?',
    '["7", "8", "9", "22"]'::pg_catalog.jsonb,
    1,
    'medium',
    '15 dan 7 ni ayiramiz: 15 − 7 = 8.',
    NULL,
    true
  ),
  (
    'q_math_pilot_place_add_hard',
    'course_math_01',
    'skill_math_addition',
    '24 ga 18 ni qo‘shib, hosil bo‘lgan yig‘indidan 15 ni ayiring. Natija nechaga teng?',
    '["29", "33", "27", "17"]'::pg_catalog.jsonb,
    2,
    'hard',
    'Avval 24 + 18 = 42, so‘ng 42 − 15 = 27.',
    NULL,
    true
  ),
  (
    'q_math_pilot_place_mul_med',
    'course_math_01',
    'skill_math_multiplication',
    'Har birida 6 tadan bo‘r bo‘lgan 4 ta qutida jami nechta bo‘r bor?',
    '["10", "20", "24", "28"]'::pg_catalog.jsonb,
    2,
    'medium',
    '4 ta guruhda 6 tadan bo‘r: 4 × 6 = 24.',
    NULL,
    true
  ),
  (
    'q_math_pilot_place_mul_hard',
    'course_math_01',
    'skill_math_multiplication',
    'Har birida 5 tadan kitob bo‘lgan 6 ta javondan 8 ta kitob olindi. Nechta kitob qoldi?',
    '["30", "28", "18", "22"]'::pg_catalog.jsonb,
    3,
    'hard',
    'Avval jami kitoblar soni: 6 × 5 = 30. Undan 8 tani ayirsak: 30 − 8 = 22.',
    NULL,
    true
  )
ON CONFLICT (id) DO UPDATE SET
  course_id = EXCLUDED.course_id,
  skill_id = EXCLUDED.skill_id,
  text = EXCLUDED.text,
  options = EXCLUDED.options,
  correct_index = EXCLUDED.correct_index,
  difficulty = EXCLUDED.difficulty,
  explanation = EXCLUDED.explanation,
  formula_latex = EXCLUDED.formula_latex,
  is_placement = EXCLUDED.is_placement;

-- Remove the 4-item-only restriction on course_math_01 in placement_question_bank
-- while keeping legacy bundled demo question IDs excluded
CREATE OR REPLACE VIEW bilimyol_private.placement_question_bank AS
SELECT q.*
FROM public.questions q
WHERE q.is_placement
  AND NOT EXISTS (
    SELECT 1
    FROM bilimyol_private.demo_placement_question_ids demo
    WHERE demo.question_id = q.id
  );

REVOKE ALL ON bilimyol_private.placement_question_bank FROM PUBLIC, anon, authenticated;

COMMIT;
