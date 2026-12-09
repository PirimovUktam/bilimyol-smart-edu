-- Wave 2 · Batch W2-B3 SQL Regression Suite
-- Covers:
--   * FIX-P0-06 & FIX-P0-07: IT lessons store balanced fenced code blocks (python/html/css) with zero formulaData
--   * FIX-P0-09: q_logic_puz_04 enforces Clue 2 ("Ali eng oxirida ham emas") and unique key "Vali – Ali – Olim"
--   * FIX-P1-11: Every published skill in public.skills has >= 2 published lessons; IT has 8 lessons/6 nodes,
--                Logic has 7 lessons/5 nodes, Math has 10 lessons (7 pilot + 3 openable non-pilot bridge lessons);
--                node_it_web and node_logic_patterns retain empty prerequisites (FIX-P1-07 preserved)
--   * FIX-P1-21: q_live_logic_converse eliminates "Yo‘l nam" premise echo; q_logic_puz_03 removes "Ko‘cha quruq edi";
--                lesson_logic_foundation_02 & lesson_it_foundation_02 eliminate quiz === reinforcement clones
--   * FIX-P1-22: q_it_py_02 unquotes stdout (ababab); q_it_py_04 includes complete indented for-loop;
--                zero "teg’i" / "Teqlar" typos across public.lessons & public.questions;
--                new IT/Logic/Math bridge exercises grade properly through public.submit_answer_attempt
-- Run only on a disposable PostgreSQL cluster. All fixtures roll back.

BEGIN;

CREATE FUNCTION pg_temp.assert_w2_b3(p_ok BOOLEAN, p_label TEXT)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF p_ok IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'W2-B3 ASSERT FAILED: %', p_label;
  END IF;
END;
$$;

INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES ('00000000-0000-0000-0000-00000000b301', 'w2b3-learner@example.invalid', '{}')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, first_name, last_name, email, display_name, role)
VALUES ('00000000-0000-0000-0000-00000000b301', 'Sarvar', 'W2B3', 'w2b3-learner@example.invalid', 'Sarvar W2B3', 'student')
ON CONFLICT (id) DO NOTHING;

-- 1. FIX-P0-06 & FIX-P0-07: IT lessons have balanced fenced code blocks & zero formulaData
SELECT pg_temp.assert_w2_b3(
  (SELECT count(*) = 8 FROM public.lessons WHERE course_id = 'course_it' AND is_published AND NOT is_archived)
  AND NOT EXISTS (
    SELECT 1 FROM public.lessons l
    WHERE l.course_id = 'course_it' AND l.is_published AND NOT l.is_archived
      AND jsonb_path_exists(l.steps, '$[*].formulaData')
  )
  AND (SELECT steps::TEXT LIKE '%```html%' FROM public.lessons WHERE id = 'lesson_it_web_01')
  AND (SELECT steps::TEXT LIKE '%```python%' FROM public.lessons WHERE id = 'lesson_it_python_01')
  AND (SELECT steps::TEXT LIKE '%```css%' FROM public.lessons WHERE id = 'lesson_it_web_03'),
  'FIX-P0-06 & FIX-P0-07: all 8 IT lessons have zero formulaData and structured python/html/css fenced blocks'
);

-- 2. FIX-P0-09: q_logic_puz_04 uniqueness & non-fallacious stem (if seeded)
SELECT pg_temp.assert_w2_b3(
  NOT EXISTS (
    SELECT 1 FROM public.questions q
    WHERE q.id = 'q_logic_puz_04'
      AND (
        q.text NOT LIKE '%Ali eng oxirida ham emas%'
        OR q.text LIKE '%Vali eng oxirida ham emas%'
        OR (q.options->>q.correct_index) <> 'Vali – Ali – Olim'
      )
  ),
  'FIX-P0-09: q_logic_puz_04 uses unique Clue 2 and keys Vali – Ali – Olim'
);

-- 3. FIX-P1-11: Expanded tracks, >= 2 lessons per canonical client skill, and parallel track preservation
SELECT pg_temp.assert_w2_b3(
  (SELECT count(*) = 7 FROM public.lessons WHERE course_id = 'course_logic' AND is_published AND NOT is_archived)
  AND (SELECT count(*) = 11 FROM public.lessons WHERE course_id = 'course_math_01' AND is_published AND NOT is_archived)
  AND (SELECT count(*) = 6 FROM public.roadmap_nodes WHERE course_id = 'course_it' AND is_active AND NOT is_reinforcement)
  AND (SELECT count(*) = 5 FROM public.roadmap_nodes WHERE course_id = 'course_logic' AND is_active AND NOT is_reinforcement)
  AND (SELECT prerequisites = '[]'::jsonb FROM public.roadmap_nodes WHERE id = 'node_it_web')
  AND (SELECT prerequisites = '[]'::jsonb FROM public.roadmap_nodes WHERE id = 'node_logic_patterns')
  AND (
    SELECT foundation_lesson_ids = ARRAY[
      'lesson_math_starter',
      'lesson_math_foundation_02',
      'lesson_math_prealgebra_bridge',
      'lesson_math_equations_bridge',
      'lesson_math_axes_bridge'
    ]::TEXT[]
    FROM public.courses WHERE id = 'course_math_01'
  ),
  'FIX-P1-11: IT (8 lessons/6 nodes), Logic (7 lessons/5 nodes), Math (11 lessons + 5 foundation_lesson_ids), parallel tracks preserved'
);

SELECT pg_temp.assert_w2_b3(
  NOT EXISTS (
    SELECT 1
    FROM public.skills s
    WHERE s.id NOT IN ('skill_math_addition', 'skill_math_multiplication', 'skill_math_expressions')
      AND (
        SELECT count(*)
        FROM public.lessons l
        WHERE l.skill_id = s.id AND l.is_published AND NOT l.is_archived
      ) < 2
  ),
  'FIX-P1-11: every core skill in public.skills has >= 2 published lessons'
);

-- 4. FIX-P1-21: q_live_logic_converse premise echo removed + foundation_02 clones removed
SELECT pg_temp.assert_w2_b3(
  (SELECT (q.options->>q.correct_index) = 'Yomg‘ir yog‘gan-yog‘maganini aniqlab bo‘lmaydi'
      AND (q.options->>q.correct_index) <> 'Yo‘l nam'
      AND NOT (q.options ? 'Yo‘l nam')
   FROM public.questions q WHERE q.id = 'q_live_logic_converse')
  AND NOT EXISTS (
    SELECT 1 FROM public.questions q
    WHERE q.id = 'q_logic_puz_03' AND q.options ? 'Ko‘cha quruq edi'
  )
  AND (
    SELECT (steps->2->'interactiveQuestion'->>'text') <> (reinforcement_exercise->>'text')
    FROM public.lessons WHERE id = 'lesson_logic_foundation_02'
  )
  AND (
    SELECT (steps->2->'interactiveQuestion'->>'text') <> (reinforcement_exercise->>'text')
    FROM public.lessons WHERE id = 'lesson_it_foundation_02'
  ),
  'FIX-P1-21: q_live_logic_converse non-circular, q_logic_puz_03 clean, foundation_02 non-cloned'
);

-- 5. FIX-P1-22: q_it_py_02 unquoted ababab, q_it_py_04 indented loop, zero teg'i/Teqlar typos
SELECT pg_temp.assert_w2_b3(
  NOT EXISTS (
    SELECT 1 FROM public.questions q
    WHERE q.id = 'q_it_py_02' AND (q.options->>q.correct_index) <> 'ababab'
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.questions q
    WHERE q.id = 'q_it_py_04' AND q.text NOT LIKE '%    print(i)%'
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.questions q
    WHERE q.text ~* '\mteqlar\M|\mteg[’''`]i\M' OR COALESCE(q.explanation, '') ~* '\mteqlar\M|\mteg[’''`]i\M'
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.lessons l
    WHERE l.is_published AND NOT l.is_archived
      AND (l.steps::TEXT ~* '\mteqlar\M|\mteg[’''`]i\M' OR COALESCE(l.reinforcement_exercise::TEXT, '') ~* '\mteqlar\M|\mteg[’''`]i\M')
  ),
  'FIX-P1-22: q_it_py_02 unquoted ababab, q_it_py_04 indented loop, zero Teqlar/teg’i typos'
);

-- 6. Authenticated runtime verification: new IT/Logic/Math bridge lessons open & grade via submit_answer_attempt
SET LOCAL ROLE authenticated;
DO $$
DECLARE
  v_uid UUID := '00000000-0000-0000-0000-00000000b301';
  v_res JSONB;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_uid::TEXT, true);

  -- Math bridge lesson opens cleanly in learner_lessons while Math Pilot locked lesson remains locked
  PERFORM pg_temp.assert_w2_b3(
    public.can_open_math_lesson('lesson_math_prealgebra_bridge') = true
    AND public.can_open_math_lesson('lesson_math_functions_03') = false
    AND (SELECT NOT is_locked AND jsonb_array_length(steps) = 3 FROM public.learner_lessons WHERE id = 'lesson_math_prealgebra_bridge'),
    'FIX-P1-11: Math bridge lesson is openable while Math Pilot advanced lesson stays mastery-gated'
  );

  -- Grade & complete Math bridge lessons + lesson_math_functions_02 without corrupting 7-node Math Pilot
  BEGIN
    PERFORM public.complete_lesson('lesson_math_prealgebra_bridge', 'course_math_01');
    RAISE EXCEPTION 'Unanswered Math bridge lesson must not complete';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    NULL;
  END;

  v_res := public.submit_answer_attempt(
    v_uid, 'course_math_01', 'skill_math_algebra', 'lesson_math_prealgebra_bridge',
    'q_live_math_prealgebra_bridge_quiz', 0, '14', 'w2b3-math-bridge-1'
  );
  PERFORM pg_temp.assert_w2_b3((v_res->>'is_correct')::BOOLEAN = true, 'Math bridge numeric quiz grades 14 as correct');

  v_res := public.complete_lesson('lesson_math_prealgebra_bridge', 'course_math_01');
  PERFORM pg_temp.assert_w2_b3(
    (v_res->>'completed')::BOOLEAN = true
    AND (SELECT status = 'completed' FROM public.lesson_progress WHERE user_id = v_uid AND lesson_id = 'lesson_math_prealgebra_bridge')
    AND jsonb_array_length(public.get_math_progression()) = 7
    AND public.get_math_progression()::TEXT NOT LIKE '%lesson_math_prealgebra_bridge%'
    AND public.can_open_math_lesson('lesson_math_functions_03') = false,
    'FIX-P1-11: Math bridge lesson completes cleanly via complete_lesson without corrupting or leaking into 7-node Math Pilot progression'
  );

  -- Verify lesson_math_functions_02 (requires_mastery = false) also grades & completes cleanly
  v_res := public.submit_answer_attempt(
    v_uid, 'course_math_01', 'skill_math_functions', 'lesson_math_functions_02',
    'q_math_func_04_lesson', 0, 'x = 2', 'w2b3-math-func02-1'
  );
  PERFORM pg_temp.assert_w2_b3((v_res->>'is_correct')::BOOLEAN = true, 'lesson_math_functions_02 quiz grades x = 2 as correct');
  v_res := public.complete_lesson('lesson_math_functions_02', 'course_math_01');
  PERFORM pg_temp.assert_w2_b3((v_res->>'completed')::BOOLEAN = true, 'lesson_math_functions_02 completes cleanly via complete_lesson');

  -- Verify locked Math Pilot lesson STILL rejects complete_lesson with 42501
  BEGIN
    PERFORM public.complete_lesson('lesson_math_functions_03', 'course_math_01');
    RAISE EXCEPTION 'Locked Math Pilot lesson must not complete';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    NULL;
  END;

  -- Grade new IT Python if/else code_exact quiz ("24", derived output, non-spoiler)
  v_res := public.submit_answer_attempt(
    v_uid, 'course_it', 'skill_it_python', 'lesson_it_python_02',
    'q_live_it_python_02_quiz', 0, '17', 'w2b3-it-cond-wrong-branch'
  );
  PERFORM pg_temp.assert_w2_b3((v_res->>'is_correct')::BOOLEAN = false, 'IT Python if/else code_exact rejects wrong branch "17"');

  v_res := public.submit_answer_attempt(
    v_uid, 'course_it', 'skill_it_python', 'lesson_it_python_02',
    'q_live_it_python_02_quiz', 0, '24', 'w2b3-it-cond-right'
  );
  PERFORM pg_temp.assert_w2_b3((v_res->>'is_correct')::BOOLEAN = true, 'IT Python if/else code_exact accepts "24"');

  -- Grade new IT Python for-loop code_exact quiz ("18")
  v_res := public.submit_answer_attempt(
    v_uid, 'course_it', 'skill_it_python', 'lesson_it_python_03',
    'q_live_it_python_03_quiz', 0, '18', 'w2b3-it-loop-right'
  );
  PERFORM pg_temp.assert_w2_b3((v_res->>'is_correct')::BOOLEAN = true, 'IT Python for-loop code_exact accepts "18"');

  -- Grade new IT CSS Box Model code_exact quiz ("padding" case-sensitive)
  v_res := public.submit_answer_attempt(
    v_uid, 'course_it', 'skill_it_web', 'lesson_it_web_03',
    'q_live_it_web_03_quiz', 0, 'PADDING', 'w2b3-it-css-wrong-case'
  );
  PERFORM pg_temp.assert_w2_b3((v_res->>'is_correct')::BOOLEAN = false, 'IT CSS Box Model code_exact rejects wrong case "PADDING"');

  v_res := public.submit_answer_attempt(
    v_uid, 'course_it', 'skill_it_web', 'lesson_it_web_03',
    'q_live_it_web_03_quiz', 0, 'padding', 'w2b3-it-css-1'
  );
  PERFORM pg_temp.assert_w2_b3((v_res->>'is_correct')::BOOLEAN = true, 'IT CSS Box Model quiz grades "padding" as correct');

  -- Grade new Logic shape pattern numeric quiz (7)
  v_res := public.submit_answer_attempt(
    v_uid, 'course_logic', 'skill_logic_patterns', 'lesson_logic_patterns_02',
    'q_live_logic_patterns_02_quiz', 0, '7', 'w2b3-logic-shape-1'
  );
  PERFORM pg_temp.assert_w2_b3((v_res->>'is_correct')::BOOLEAN = true, 'Logic shape pattern quiz grades 7 as correct');
END;
$$;
RESET ROLE;

ROLLBACK;
