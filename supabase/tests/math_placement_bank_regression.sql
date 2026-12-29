-- Disposable PostgreSQL/Supabase only. All fixtures roll back.
-- Wave 5 regression: proves course_math_01 placement bank covers all 12 published math modules
-- and all 16 active skills across easy/medium/hard tiers, with safe authenticated advance_placement.
BEGIN;

CREATE FUNCTION pg_temp.assert_math_placement(value BOOLEAN, label TEXT)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF value IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'ASSERT FAILED: %', label;
  END IF;
  RAISE NOTICE 'OK: %', label;
END;
$$;

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-000000000591', 'math-placement-perfect@example.invalid', '{}'),
  ('00000000-0000-0000-0000-000000000592', 'math-placement-adaptive@example.invalid', '{}');

-- 1. Bank coverage: 50 live questions covering all 16 skills & all 12 published math modules
SELECT pg_temp.assert_math_placement(
  (SELECT count(*) = 50 AND count(DISTINCT skill_id) = 16
   FROM bilimyol_private.placement_question_bank
   WHERE course_id = 'course_math_01'),
  'course_math_01 placement bank contains 50 live questions across all 16 active skills'
);

SELECT pg_temp.assert_math_placement(
  NOT EXISTS (
    SELECT 1
    FROM public.skills s
    WHERE s.course_id = 'course_math_01'
      AND NOT EXISTS (
        SELECT 1
        FROM bilimyol_private.placement_question_bank b
        WHERE b.course_id = 'course_math_01'
          AND b.skill_id = s.id
          AND b.difficulty IN ('easy', 'medium', 'hard')
        GROUP BY b.skill_id
        HAVING count(DISTINCT b.difficulty) = 3
      )
  ),
  'every active course_math_01 skill has easy, medium, and hard placement items'
);

-- Verify every single skill referenced across all 79 published math lessons (Modules 1-12 + Pilot)
-- has live placement coverage in placement_question_bank.
SELECT pg_temp.assert_math_placement(
  (SELECT count(*) = 79 FROM bilimyol_private.math_pilot_objectives)
  AND NOT EXISTS (
    SELECT 1
    FROM bilimyol_private.math_pilot_objectives obj
    WHERE NOT EXISTS (
      SELECT 1
      FROM bilimyol_private.placement_question_bank b
      WHERE b.course_id = 'course_math_01' AND b.skill_id = obj.skill_id
    )
  ),
  'every skill across all 79 published math lessons (12 modules + pilot) is represented in placement_question_bank'
);

-- Verify clean bilingual (uz + ru) copy, valid option arrays, valid answer bounds, and no legacy demo leaks.
SELECT pg_temp.assert_math_placement(
  NOT EXISTS (
    SELECT 1
    FROM bilimyol_private.placement_question_bank b
    WHERE b.course_id = 'course_math_01'
      AND (
        NULLIF(TRIM(b.text), '') IS NULL
        OR NULLIF(TRIM(b.text_ru), '') IS NULL
        OR NULLIF(TRIM(b.explanation), '') IS NULL
        OR NULLIF(TRIM(b.explanation_ru), '') IS NULL
        OR jsonb_typeof(b.options) <> 'array'
        OR jsonb_typeof(b.options_ru) <> 'array'
        OR jsonb_array_length(b.options) < 3
        OR jsonb_array_length(b.options_ru) <> jsonb_array_length(b.options)
        OR b.correct_index < 0
        OR b.correct_index >= jsonb_array_length(b.options)
        OR (
          b.formula_latex IS NOT NULL
          AND (
            position('\' IN b.formula_latex) > 0
            OR position('=>' IN b.formula_latex) > 0
            OR position('>' IN b.formula_latex) > 0
            OR position('f''(' IN b.formula_latex) > 0
            OR b.formula_latex LIKE '% = ' || (b.options->>b.correct_index)
            OR b.formula_latex LIKE '%=' || (b.options->>b.correct_index)
          )
        )
      )
  ) AND NOT EXISTS (
    SELECT 1
    FROM bilimyol_private.placement_question_bank b
    JOIN bilimyol_private.demo_placement_question_ids d ON d.question_id = b.id
    WHERE b.course_id = 'course_math_01'
  ),
  'all 50 course_math_01 placement items have valid uz+ru content, spoiler-free formula_latex, and exclude legacy demo seeds'
);

-- 2. Adaptive difficulty check: wrong medium answer drops to easy, correct medium answer rises to hard.
DO $$
DECLARE
  v_after_correct TEXT;
  v_after_wrong TEXT;
  v_full_first_pass JSONB;
BEGIN
  SELECT jsonb_agg(jsonb_build_object('question_id', id, 'is_correct', true))
  INTO v_full_first_pass
  FROM (VALUES
    ('q_live_math_num_decimal'), ('q_live_math_frac_add'), ('q_live_math_add_medium'),
    ('q_live_math_mul_medium'), ('q_live_math_pct_discount'), ('q_live_math_alg_square'),
    ('q_live_math_eq_fraction'), ('q_live_math_ratio_split'), ('q_live_math_func_compose'),
    ('q_live_math_pow_rules'), ('q_live_math_graph_slope'), ('q_live_math_root_simplify'),
    ('q_live_math_prob_stats'), ('q_live_math_geo_pythagoras'), ('q_live_math_trig_identity'),
    ('q_live_math_calc_extrema')
  ) AS pass1(id);

  v_after_correct := bilimyol_private.next_placement_question('course_math_01', v_full_first_pass);
  v_after_wrong := bilimyol_private.next_placement_question(
    'course_math_01',
    jsonb_set(v_full_first_pass, '{0,is_correct}', 'false'::jsonb)
  );

  PERFORM pg_temp.assert_math_placement(
    v_after_correct = 'q_live_math_num_compare' AND v_after_wrong = 'q_live_math_num_place',
    'math placement adapts from medium to hard after a correct answer and to easy after a wrong answer'
  );
END;
$$;

-- 3. Authenticated end-to-end advance_placement session (starts, steps through 32 questions, hides keys, grades, completes)
SET LOCAL ROLE authenticated;
DO $$
DECLARE
  v_learner UUID := '00000000-0000-0000-0000-000000000591';
  v_state JSONB;
  v_session_id UUID;
  v_total INT;
  v_qid TEXT;
  v_idx INT;
  v_covered_skills TEXT[];
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_learner::TEXT, true);

  PERFORM pg_temp.assert_math_placement(
    NOT EXISTS (SELECT 1 FROM public.learner_questions WHERE course_id = 'course_math_01' AND is_placement),
    'authenticated learner cannot enumerate math placement bank via learner_questions'
  );

  v_state := public.advance_placement('course_math_01');
  v_session_id := (v_state->>'session_id')::UUID;
  v_total := (v_state->>'total_questions')::INT;

  PERFORM pg_temp.assert_math_placement(
    v_total = 32
    AND v_state->'result' = 'null'::jsonb
    AND v_state->'question'->>'id' = 'q_live_math_num_decimal'
    AND NULLIF(TRIM(v_state->'question'->>'text_ru'), '') IS NOT NULL
    AND jsonb_array_length(v_state->'question'->'options_ru') = jsonb_array_length(v_state->'question'->'options')
    AND NOT (v_state->'question') ?| ARRAY['correct_index', 'explanation', 'explanation_ru', 'correct_option'],
    'advance_placement starts 32-question bilingual math session and hides answer keys'
  );

  -- Confirm placement question cannot be submitted through lesson grader
  BEGIN
    PERFORM public.submit_answer_attempt(
      v_learner, 'course_math_01', v_state->'question'->>'skill_id',
      'lesson_math_starter', v_state->'question'->>'id', 0, 'forged'
    );
    RAISE EXCEPTION 'ASSERT FAILED: math placement question was graded via submit_answer_attempt';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  FOR i IN 1..v_total LOOP
    v_qid := v_state->'question'->>'id';
    IF (v_state->'question') ?| ARRAY['correct_index', 'explanation', 'correct_option'] THEN
      RAISE EXCEPTION 'Answer key leaked on step % for question %', i, v_qid;
    END IF;
    IF position('\' IN COALESCE(v_state->'question'->>'formula_latex', '')) > 0
      OR position('=>' IN COALESCE(v_state->'question'->>'formula_latex', '')) > 0
      OR position('>' IN COALESCE(v_state->'question'->>'formula_latex', '')) > 0 THEN
      RAISE EXCEPTION 'Spoiler formula_latex leaked on step % for question %: %', i, v_qid, v_state->'question'->>'formula_latex';
    END IF;
    v_idx := CASE v_qid
      WHEN 'q_live_math_num_decimal' THEN 0
      WHEN 'q_live_math_frac_add' THEN 2
      WHEN 'q_live_math_add_medium' THEN 1
      WHEN 'q_live_math_mul_medium' THEN 1
      WHEN 'q_live_math_pct_discount' THEN 1
      WHEN 'q_live_math_alg_square' THEN 3
      WHEN 'q_live_math_eq_fraction' THEN 1
      WHEN 'q_live_math_ratio_split' THEN 2
      WHEN 'q_live_math_func_compose' THEN 2
      WHEN 'q_live_math_pow_rules' THEN 1
      WHEN 'q_live_math_graph_slope' THEN 0
      WHEN 'q_live_math_root_simplify' THEN 1
      WHEN 'q_live_math_prob_stats' THEN 0
      WHEN 'q_live_math_geo_pythagoras' THEN 0
      WHEN 'q_live_math_trig_identity' THEN 1
      WHEN 'q_live_math_calc_extrema' THEN 2
      WHEN 'q_live_math_num_compare' THEN 3
      WHEN 'q_live_math_frac_div' THEN 0
      WHEN 'q_live_math_add_hard' THEN 2
      WHEN 'q_live_math_mul_hard' THEN 3
      WHEN 'q_live_math_pct_reverse' THEN 0
      WHEN 'q_live_math_alg_difference' THEN 0
      WHEN 'q_live_math_eq_roots' THEN 3
      WHEN 'q_live_math_ratio_scale' THEN 1
      WHEN 'q_live_math_func_change' THEN 1
      WHEN 'q_live_math_pow_neg' THEN 0
      WHEN 'q_live_math_graph_cross' THEN 1
      WHEN 'q_live_math_root_prod' THEN 1
      WHEN 'q_live_math_prob_comb' THEN 1
      WHEN 'q_live_math_geo_circle' THEN 2
      WHEN 'q_live_math_trig_double' THEN 2
      WHEN 'q_live_math_calc_integral' THEN 2
    END;
    IF v_idx IS NULL THEN
      RAISE EXCEPTION 'Unexpected question ID % on step %', v_qid, i;
    END IF;
    v_state := public.advance_placement('course_math_01', v_session_id, v_qid, v_idx);
  END LOOP;

  SELECT array_agg(DISTINCT ans->>'skill_id' ORDER BY ans->>'skill_id')
  INTO v_covered_skills
  FROM jsonb_array_elements(v_state->'result'->'answers') AS ans;

  PERFORM pg_temp.assert_math_placement(
    v_state->'question' = 'null'::jsonb
    AND (v_state->'result'->>'score')::INT = 100
    AND jsonb_array_length(v_state->'result'->'answers') = 32
    AND cardinality(v_covered_skills) = 16
    AND (v_state->'result'->'answers'->0) ? 'correct_option'
    AND NULLIF(TRIM(v_state->'result'->'answers'->0->>'explanation_ru'), '') IS NOT NULL,
    'completed math placement grades 100%, covers all 16 skills, and delivers bilingual review'
  );

  PERFORM pg_temp.assert_math_placement(
    (SELECT count(*) FROM public.placement_attempts WHERE user_id = v_learner AND course_id = 'course_math_01') = 1
    AND (SELECT count(*) FROM public.placement_answers WHERE user_id = v_learner) = 32
    AND (SELECT count(*) FROM public.learner_skill_scores WHERE user_id = v_learner AND course_id = 'course_math_01' AND score = 100) = 16,
    'authoritative attempt, 32 placement_answers, and all 16 learner_skill_scores persist cleanly'
  );
END;
$$;
RESET ROLE;

ROLLBACK;
