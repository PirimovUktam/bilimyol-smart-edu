-- W2-B2 Regression Suite:
--   FIX-P0-14: Live SQL Math Pilot orphaned/corrupted reinforcement & teaching steps
--   FIX-P0-05: Zero formula_latex / worked-example spoilers across public.questions & public.lessons
--   FIX-P1-10: Server-side numeric & code_exact grading + constructive text_input in Math/IT/Logic
--   FIX-P1-15: Multi-skill Math & hard-tier IT placement bank parity (all 14 SQL skills have easy/medium/hard)
-- Run only on a disposable PostgreSQL cluster. All fixtures roll back.
BEGIN;

CREATE FUNCTION pg_temp.assert_w2_b2(p_ok BOOLEAN, p_label TEXT)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF p_ok IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'W2-B2 ASSERT FAILED: %', p_label;
  END IF;
END;
$$;

CREATE FUNCTION pg_temp.pilot_lessons_fixture()
RETURNS TABLE (
  lesson_id TEXT,
  skill_id TEXT,
  node_id TEXT,
  steps JSONB,
  reinforcement_exercise JSONB
)
LANGUAGE sql
SECURITY DEFINER
AS $$
  SELECT l.id, l.skill_id, n.id, l.steps, l.reinforcement_exercise
  FROM public.roadmap_nodes n
  JOIN public.lessons l ON l.id = n.target_lesson_id
  WHERE n.course_id = 'course_math_01'
    AND n.is_active
    AND NOT n.is_reinforcement
  ORDER BY n.order_index ASC;
$$;

CREATE FUNCTION pg_temp.placement_correct_idx(p_qid TEXT)
RETURNS INT
LANGUAGE sql
SECURITY DEFINER
AS $$
  SELECT q.correct_index FROM public.questions q WHERE q.id = p_qid;
$$;

INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES
  ('00000000-0000-0000-0000-00000000b201', 'w2b2-pilot@example.invalid', '{}'),
  ('00000000-0000-0000-0000-00000000b202', 'w2b2-place@example.invalid', '{}'),
  ('00000000-0000-0000-0000-00000000b203', 'w2b2-modes@example.invalid', '{}');

-- ============================================================================
-- 1. FIX-P0-14: All 7 Math Pilot lessons have non-null, self-contained,
--    non-placement reinforcement_exercise items with matching skillId, and
--    lesson_math_functions_01 & lesson_math_functions_03 have rich step data.
-- ============================================================================
SELECT pg_temp.assert_w2_b2(
  (SELECT count(*) >= 7
      AND count(*) = (
        SELECT count(*) FROM public.lessons m
        WHERE m.course_id = 'course_math_01' AND m.is_published AND NOT m.is_archived
      )
   FROM public.lessons l
   WHERE l.course_id = 'course_math_01'
     AND l.is_published
     AND NOT l.is_archived
     AND jsonb_typeof(l.reinforcement_exercise) = 'object'
     AND COALESCE(l.reinforcement_exercise->>'id', '') <> ''
     AND COALESCE(l.reinforcement_exercise->>'skillId', l.skill_id) = l.skill_id
     AND (l.reinforcement_exercise->>'text') !~* '\mshu\s+(grafik|funksiya|tenglama)\M'
     AND NOT EXISTS (
       SELECT 1 FROM public.questions q
       WHERE q.id = l.reinforcement_exercise->>'id' AND q.is_placement
     )),
  'FIX-P0-14: all published Math lessons (>= 7 pilot + W2-B3 bridges) have valid, self-contained, non-placement reinforcement items'
);

SELECT pg_temp.assert_w2_b2(
  (SELECT (reinforcement_exercise->>'id') = 'q_live_math_functions_03_practice'
      AND (reinforcement_exercise->>'text') ~ 'y\s*=\s*[-−]2x\s*\+\s*6'
      AND (reinforcement_exercise->>'formulaLatex') = 'y = -2x + 6'
      AND jsonb_path_exists(steps, '$[*].visualModelData ? (@.type == "function_graph" && @.functionExpr == "y = 2x - 4")')
   FROM public.lessons WHERE id = 'lesson_math_functions_03'),
  'FIX-P0-14 & FIX-P0-04: lesson_math_functions_03 restores y = -2x + 6 reinforcement stem and y = 2x - 4 function_graph'
);

SELECT pg_temp.assert_w2_b2(
  (SELECT (reinforcement_exercise->>'id') = 'q_live_math_functions_01_practice'
      AND (reinforcement_exercise->>'correctIndex')::INT = 1
      AND jsonb_path_exists(steps, '$[*].formulaData ? (@.latex == "f(x) = ax + b")')
      AND jsonb_path_exists(steps, '$[*].visualModelData ? (@.type == "function_graph" && @.functionExpr == "f(x) = 2x + 3")')
   FROM public.lessons WHERE id = 'lesson_math_functions_01'),
  'FIX-P0-14: lesson_math_functions_01 restores formulaData, function_graph, and non-placement reinforcement'
);

SELECT pg_temp.assert_w2_b2(
  (SELECT (reinforcement_exercise->>'id') = 'q_live_math_expressions_intro_practice'
      AND (reinforcement_exercise->>'correctIndex') IS NOT NULL
   FROM public.lessons WHERE id = 'lesson_math_expressions_intro'),
  'FIX-P0-14: lesson_math_expressions_intro has non-null reinforcement_exercise'
);

-- ============================================================================
-- 2. FIX-P0-05: Zero formula_latex / worked-example spoilers in SQL
-- ============================================================================
SELECT pg_temp.assert_w2_b2(
  NOT EXISTS (
    SELECT 1
    FROM public.questions q
    WHERE q.formula_latex IS NOT NULL
      AND (
        q.formula_latex ~ '\\implies|\\Rightarrow|=>|->|→|=\s*\?|\mD\s*=\s*b\^2|x_0\s*=\s*-\\frac\{b\}\{2a\}|\m[fg]\(\s*-?\d+\s*\)\s*=|\m[fg]\(x\)\s*=\s*[^=]+=\s*-?\d+|^\s*0\s*=\s*[-+]?\d*x|^\s*2x\s*\+\s*1\s*=\s*-x|a\^2\s*\+\s*b\^2\s*=\s*\(a\s*\+\s*b\)\^2'
        OR (q.id = 'q_math_graph_03' AND q.formula_latex = 'y = kx')
        OR (q.id IN ('q_math_pilot_place_add_hard', 'q_math_pilot_place_mul_hard') AND q.formula_latex IS NOT NULL)
      )
  ),
  'FIX-P0-05: public.questions contains zero formula_latex or word-problem setup spoilers'
);

SELECT pg_temp.assert_w2_b2(
  (SELECT count(*) FILTER (WHERE correct_index = 0) <= 8
      AND count(*) = 21
      AND bool_and(CASE WHEN id = 'q_math_eq_02' THEN difficulty = 'easy' WHEN id = 'q_math_eq_04' THEN difficulty = 'medium' ELSE true END)
   FROM public.questions
   WHERE id LIKE 'q_math_alg_%' OR id LIKE 'q_math_eq_%' OR id LIKE 'q_math_func_%' OR id LIKE 'q_math_graph_%'),
  'FIX-P1-15 & FIX-P0-14: 21 canonical q_math_* rows in public.questions are FNV-1a permuted (<=40% index 0) and difficulty-calibrated'
);

SELECT pg_temp.assert_w2_b2(
  NOT EXISTS (
    SELECT 1
    FROM public.lessons l
    CROSS JOIN LATERAL (
      SELECT COALESCE(s->'interactiveQuestion', s->'interactive_question')->>'formulaLatex' AS latex
      FROM jsonb_array_elements(l.steps) s
      UNION ALL
      SELECT l.reinforcement_exercise->>'formulaLatex'
      WHERE jsonb_typeof(l.reinforcement_exercise) = 'object'
      UNION ALL
      SELECT l.alternate_exercise->>'formulaLatex'
      WHERE jsonb_typeof(l.alternate_exercise) = 'object'
    ) f
    WHERE f.latex IS NOT NULL
      AND f.latex ~ '\\implies|\\Rightarrow|=>|->|→|=\s*\?|\mD\s*=\s*b\^2|x_0\s*=\s*-\\frac\{b\}\{2a\}|\m[fg]\(\s*-?\d+\s*\)\s*=|\m[fg]\(x\)\s*=\s*[^=]+=\s*-?\d+|^\s*0\s*=\s*[-+]?\d*x|^\s*2x\s*\+\s*1\s*=\s*-x|a\^2\s*\+\s*b\^2\s*=\s*\(a\s*\+\s*b\)\^2'
  ),
  'FIX-P0-05: public.lessons contains zero formulaLatex spoilers'
);

SELECT pg_temp.assert_w2_b2(
  NOT EXISTS (
    SELECT 1
    FROM public.lessons l,
         jsonb_array_elements(l.steps) s
    WHERE l.id = 'lesson_math_algebra_01'
      AND s->>'type' <> 'interactive_question'
      AND (s->>'content') ~ '\(x\s*[-−]\s*3\)\s*²'
  ),
  'FIX-P0-05: lesson_math_algebra_01 worked example no longer leaks (x-3)^2 ahead of checkpoint #2'
);

-- ============================================================================
-- 3. FIX-P0-14 Runtime: Unlock all 7 Math Pilot nodes as authenticated learner
--    and verify submit_answer_attempt succeeds on EVERY Math reinforcement item
--    without 42501 or 22023!
-- ============================================================================
SET LOCAL ROLE authenticated;
DO $$
DECLARE
  v_uid UUID := '00000000-0000-0000-0000-00000000b201';
  v_lesson RECORD;
  v_step JSONB;
  v_q JSONB;
  v_reinf JSONB;
  v_res JSONB;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_uid::TEXT, true);

  FOR v_lesson IN
    SELECT * FROM pg_temp.pilot_lessons_fixture()
  LOOP
    -- Master all 5 pilot checkpoints so the next node unlocks cleanly
    FOR v_step IN SELECT * FROM jsonb_array_elements(v_lesson.steps)
    LOOP
      IF v_step ? 'interactiveQuestion' THEN
        v_q := v_step->'interactiveQuestion';
        PERFORM public.submit_answer_attempt(
          v_uid,
          'course_math_01',
          v_lesson.skill_id,
          v_lesson.lesson_id,
          v_q->>'id',
          (v_q->>'correctIndex')::INT,
          '',
          'w2b2-step-' || (v_q->>'id')
        );
      END IF;
    END LOOP;

    -- Now submit the lesson's reinforcement exercise via reinf_<node_id>
    v_reinf := v_lesson.reinforcement_exercise;
    v_res := public.submit_answer_attempt(
      v_uid,
      'course_math_01',
      v_lesson.skill_id,
      'reinf_' || v_lesson.node_id,
      v_reinf->>'id',
      COALESCE((v_reinf->>'correctIndex')::INT, 0),
      COALESCE(v_reinf->'acceptedAnswers'->>0, ''),
      'w2b2-reinf-' || v_lesson.node_id
    );
    PERFORM pg_temp.assert_w2_b2(
      (v_res->>'is_correct')::BOOLEAN = true,
      'FIX-P0-14 runtime: reinforcement succeeded for ' || v_lesson.lesson_id || ' (' || (v_reinf->>'id') || ')'
    );
  END LOOP;
END;
$$;
RESET ROLE;

-- ============================================================================
-- 4. FIX-P1-10 Runtime: Server-side grading for numeric and code_exact modes
--    on IT & Logic constructive text_input exercises + direct unit checks
-- ============================================================================
SELECT pg_temp.assert_w2_b2(
  bilimyol_private.grade_question_attempt(
    '{"questionType":"text_input","evaluationMode":"numeric","acceptedAnswers":["-4"]}'::jsonb,
    0,
    '−4'
  ) = true
  AND bilimyol_private.grade_question_attempt(
    '{"questionType":"text_input","evaluationMode":"numeric","acceptedAnswers":["-4"]}'::jsonb,
    0,
    'x = −4.0'
  ) = true
  AND bilimyol_private.grade_question_attempt(
    '{"questionType":"text_input","evaluationMode":"numeric","acceptedAnswers":["-4"]}'::jsonb,
    0,
    '4'
  ) = false
  AND bilimyol_private.grade_question_attempt(
    '{"questionType":"text_input","evaluationMode":"code_exact","acceptedAnswers":["True"]}'::jsonb,
    0,
    'True'
  ) = true
  AND bilimyol_private.grade_question_attempt(
    '{"questionType":"text_input","evaluationMode":"code_exact","acceptedAnswers":["True"]}'::jsonb,
    0,
    'true'
  ) = false
  AND bilimyol_private.grade_question_attempt(
    '{"questionType":"text_input","evaluationMode":"code_exact","acceptedAnswers":["0, 1, 2"]}'::jsonb,
    0,
    '0, 1, 2'
  ) = true
  AND bilimyol_private.grade_question_attempt(
    '{"questionType":"text_input","evaluationMode":"numeric","acceptedAnswers":["0"]}'::jsonb,
    0,
    '-0.00'
  ) = true
  AND bilimyol_private.grade_question_attempt(
    '{"questionType":"text_input","evaluationMode":"numeric","acceptedAnswers":["0"]}'::jsonb,
    0,
    '0/5'
  ) = true
  AND bilimyol_private.grade_question_attempt(
    '{"questionType":"text_input","evaluationMode":"numeric","acceptedAnswers":["4"]}'::jsonb,
    0,
    'x = +4.0'
  ) = true
  AND bilimyol_private.grade_question_attempt(
    '{"questionType":"text_input","evaluationMode":"numeric","acceptedAnswers":["0","1"]}'::jsonb,
    0,
    '1/0'
  ) = false
  AND bilimyol_private.grade_question_attempt(
    '{"questionType":"text_input","evaluationMode":"code_exact","acceptedAnswers":["0, 1, 2"]}'::jsonb,
    0,
    '0 1 2'
  ) = false,
  'FIX-P1-10: bilimyol_private.grade_question_attempt enforces numeric and code_exact semantics including edge inputs'
);

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  v_uid UUID := '00000000-0000-0000-0000-00000000b203';
  v_res JSONB;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_uid::TEXT, true);

  -- PR #24 parity: retired course_it lesson rejects direct answer attempts
  BEGIN
    PERFORM public.submit_answer_attempt(
      v_uid, 'course_it', 'skill_it_python', 'lesson_it_python_01',
      'q_live_it_python_01_quiz', 0, '18', 'w2b2-it-code-retired'
    );
    RAISE EXCEPTION 'ASSERT [W2-B2]: retired course_it lesson must reject submit_answer_attempt';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  -- PR #9 parity: live Logic Patterns starter choice grades via server index
  v_res := public.submit_answer_attempt(
    v_uid, 'course_logic', 'skill_logic_patterns', 'lesson_logic_patterns_01',
    'q_lesson_logic_patterns_01_v2_1', 1, 'B', 'w2b2-logic-v2-1'
  );
  PERFORM pg_temp.assert_w2_b2(
    (v_res->>'is_correct') IS NOT NULL,
    'FIX-P1-10 + PR #9: lesson_logic_patterns_01 evaluates authored v2 question server-side'
  );

  -- Live SQL Math equations constructive numeric reinforcement check (verified on unlocked b201 user)
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b201', true);
  v_res := public.submit_answer_attempt(
    '00000000-0000-0000-0000-00000000b201'::UUID,
    'course_math_01',
    'skill_math_equations',
    'reinf_node_math_eq',
    'q_live_math_equations_01_practice',
    0,
    'x = −4.0',
    'w2b2-math-num-eq-1'
  );
  PERFORM pg_temp.assert_w2_b2(
    (v_res->>'is_correct')::BOOLEAN = true,
    'FIX-P1-10: Live SQL lesson_math_equations_01 grades constructive numeric answer x = -4.0 as correct'
  );
  v_res := public.submit_answer_attempt(
    '00000000-0000-0000-0000-00000000b201'::UUID,
    'course_math_01',
    'skill_math_equations',
    'reinf_node_math_eq',
    'q_live_math_equations_01_practice',
    0,
    '4',
    'w2b2-math-num-eq-wrong'
  );
  PERFORM pg_temp.assert_w2_b2(
    (v_res->>'is_correct')::BOOLEAN = false,
    'FIX-P1-10: Live SQL lesson_math_equations_01 rejects opposite-sign 4 on numeric reinforcement'
  );
END;
$$;
RESET ROLE;

-- ============================================================================
-- 5. FIX-P1-15: Multi-skill Math & all-4-course SQL placement bank coverage
--    (all 14 active skills across 4 courses have easy, medium, and hard items)
-- ============================================================================
SELECT pg_temp.assert_w2_b2(
  (SELECT count(*) = 12
   FROM (
     SELECT course_id, skill_id
     FROM bilimyol_private.placement_question_bank
     GROUP BY course_id, skill_id
     HAVING count(DISTINCT difficulty) = 3
   ) full_cov),
  'FIX-P1-15 + PR #24: all 12 active placement skills across Math (6), English (4), and Logic (2) have easy, medium, and hard placement items (course_it retired)'
);

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  v_uid UUID := '00000000-0000-0000-0000-00000000b202';
  v_state JSONB;
  v_qid TEXT;
  v_skill TEXT;
  v_correct_idx INT;
  v_seen_skills TEXT[] := ARRAY[]::TEXT[];
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_uid::TEXT, true);

  v_state := public.advance_placement('course_math_01');
  PERFORM pg_temp.assert_w2_b2(
    (v_state->>'total_questions')::INT = 12,
    'FIX-P1-15: Math placement diagnostic spans 12 adaptive items across all 6 Math skills'
  );

  -- Answer foundation arithmetic (addition & multiplication) right, and Grade 7-9 skills wrong
  FOR i IN 1..12 LOOP
    v_qid := v_state->'question'->>'id';
    v_skill := v_state->'question'->>'skill_id';
    v_seen_skills := array_append(v_seen_skills, v_skill);

    v_correct_idx := pg_temp.placement_correct_idx(v_qid);
    IF v_skill IN ('skill_math_addition', 'skill_math_multiplication') THEN
      v_state := public.advance_placement('course_math_01', (v_state->>'session_id')::UUID, v_qid, v_correct_idx);
    ELSE
      v_state := public.advance_placement('course_math_01', (v_state->>'session_id')::UUID, v_qid, (v_correct_idx + 1) % 4);
    END IF;
  END LOOP;

  PERFORM pg_temp.assert_w2_b2(
    (SELECT count(DISTINCT s) = 6 FROM unnest(v_seen_skills) s)
    AND public.get_math_progression()->0->>'status' = 'available'
    AND public.get_math_progression()->1->>'status' = 'available'
    AND public.get_math_progression()->2->>'status' = 'available'
    AND public.get_math_progression()->3->>'status' = 'locked',
    'FIX-P1-15 & FIX-P0-14: 6-skill Math diagnostic unlocks foundation up to expressions_intro when arithmetic=100% and algebra..graphs=0%'
  );
END;
$$;
RESET ROLE;

ROLLBACK;
