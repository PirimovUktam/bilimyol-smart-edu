-- ==============================================================================
-- BILIMYO'L SMART EDU — Universal Question Variant Engine SQL Regression Suite
-- Covers: Change 3 Math Unlock, T1 (Math), T2 (Physics), T3 (English Pool),
--         T6 (3x Consecutive), T7 (Idempotency/Reuse), T8 (Lesson State),
--         T9 (Exhausted/needs_generation), T10 (Security/No Key Leak),
--         Credit Transfer + complete_lesson (Physics + English ELSE branch),
--         and Dual-Posture SECURITY DEFINER test.
--
-- Runs inside BEGIN ... ROLLBACK so Staging remains 100% clean.
-- ==============================================================================

BEGIN;

DO $$
DECLARE
  v_uid UUID := gen_random_uuid();
  v_email TEXT := 'variant-reg-' || replace(v_uid::TEXT, '-', '') || '@example.invalid';
  v_res JSONB;
  v_res2 JSONB;
  v_res3 JSONB;
  v_state JSONB;
  v_qid TEXT;
  v_issue_id UUID;
  v_ci INT;
  v_wrong_idx INT;
  v_gen JSONB;
  v_tpl TEXT;
  v_seed BIGINT;
  v_prev_pos INT;
  v_pos1 INT; v_pos2 INT; v_pos3 INT;
  v_vid1 TEXT; v_vid2 TEXT; v_vid3 TEXT;
  v_h1 TEXT; v_h2 TEXT; v_h3 TEXT;
  v_skill TEXT;
  v_step_rec RECORD;
  v_blocked BOOLEAN;
  v_payload_text TEXT;
  v_credit_cnt INT;
  v_lq_cnt INT;
  v_lq_var_cnt INT;
  v_cl_k INT;
  v_cl_prev_pos INT;
  v_cl_cur_pos INT;
  v_cl_ids TEXT[] := ARRAY[]::TEXT[];
  v_reinf_node TEXT := 'reinf_course_math_01_skill_math_addition';
  v_reinf_qid TEXT;
  v_reinf_ci INT;
BEGIN
  -- 1. Create temporary fixture learner
  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data
  ) VALUES (
    v_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    v_email, extensions.crypt('TempPass!2026', extensions.gen_salt('bf')),
    now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb
  );

  INSERT INTO public.profiles (id, first_name, last_name, email, display_name, role, username, account_status)
  VALUES (v_uid, 'Variant', 'Tester', v_email, 'Variant Tester', 'student', 'varreg_' || left(replace(v_uid::TEXT, '-', ''), 12), 'active')
  ON CONFLICT (id) DO UPDATE SET account_status = 'active';

  -- 2. Change 3: Unlock mapped math lesson `lesson_math_add_sub_01` by seeding
  --    transitive prerequisites of `node_math_add_sub`.
  WITH RECURSIVE prereq_chain AS (
    SELECT dep AS node_id
    FROM public.roadmap_nodes rn,
         LATERAL jsonb_array_elements_text(COALESCE(rn.prerequisites, '[]'::jsonb)) AS dep
    WHERE rn.id = 'node_math_add_sub' AND rn.course_id = 'course_math_01'
    UNION
    SELECT dep AS node_id
    FROM prereq_chain pc
    JOIN public.roadmap_nodes rn ON rn.id = pc.node_id AND rn.course_id = 'course_math_01',
         LATERAL jsonb_array_elements_text(COALESCE(rn.prerequisites, '[]'::jsonb)) AS dep
  )
  INSERT INTO public.answer_attempts (
    user_id, course_id, skill_id, lesson_id, question_id,
    selected_index, selected_answer, is_correct, idempotency_key
  )
  SELECT
    v_uid, 'course_math_01', item.skill_id, item.lesson_id, item.question_id,
    0, 'fixture', true, 'fixture:' || item.question_id
  FROM prereq_chain pc
  JOIN public.roadmap_nodes rn ON rn.id = pc.node_id AND rn.course_id = 'course_math_01'
  JOIN bilimyol_private.math_pilot_items item ON item.lesson_id = rn.target_lesson_id
  ON CONFLICT DO NOTHING;

  -- Switch to fixture learner JWT
  PERFORM set_config('request.jwt.claim.sub', v_uid::TEXT, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;

  -- Assert Change 3 unlock succeeded
  IF NOT public.can_open_math_lesson('lesson_math_add_sub_01') THEN
    RAISE EXCEPTION 'FAIL Change 3: can_open_math_lesson(lesson_math_add_sub_01) is false';
  END IF;

  -- Get skill_id of lesson_math_add_sub_01 (via privileged check)
  RESET ROLE;
  SELECT l.skill_id, COALESCE((s->'interactiveQuestion'->>'correctIndex')::INT, 0)
  INTO v_skill, v_ci
  FROM public.lessons l, jsonb_array_elements(l.steps) s
  WHERE l.id = 'lesson_math_add_sub_01'
    AND s->'interactiveQuestion'->>'id' = 'q_pilot_lesson_math_add_sub_01_1'
  LIMIT 1;
  v_wrong_idx := CASE WHEN v_ci = 0 THEN 1 ELSE 0 END;

  SET LOCAL ROLE authenticated;

  -- =========================================================================
  -- T1: MATH PARAMETRIC + T7 (REPLAY/REUSE) + T8 (STATE) + T6 (3x WRONG)
  -- =========================================================================
  PERFORM public.submit_answer_attempt(
    v_uid, 'course_math_01', v_skill, 'lesson_math_add_sub_01',
    'q_pilot_lesson_math_add_sub_01_1', v_wrong_idx, 'wrong', 'reg_t1_wrong_base'
  );

  v_res := public.issue_question_variant('lesson_math_add_sub_01', 'q_pilot_lesson_math_add_sub_01_1', 'req_t1_1');
  IF v_res->>'status' IS DISTINCT FROM 'issued' THEN
    RAISE EXCEPTION 'FAIL T1: expected issued, got %', v_res;
  END IF;
  IF v_res->'variant'->>'kind' IS DISTINCT FROM 'parametric' THEN
    RAISE EXCEPTION 'FAIL T1: expected parametric, got %', v_res->'variant'->>'kind';
  END IF;
  IF v_res->'question'->>'id' = 'q_pilot_lesson_math_add_sub_01_1' THEN
    RAISE EXCEPTION 'FAIL T1: returned base question id';
  END IF;
  IF v_res->'question'->>'skillId' IS DISTINCT FROM v_skill THEN
    RAISE EXCEPTION 'FAIL T1: skillId mismatch % vs %', v_res->'question'->>'skillId', v_skill;
  END IF;
  IF v_res->'question'->>'difficulty' IS DISTINCT FROM 'easy' THEN
    RAISE EXCEPTION 'FAIL T1: difficulty changed to %', v_res->'question'->>'difficulty';
  END IF;

  -- T10: No answer keys in payload
  v_payload_text := v_res::TEXT;
  IF v_payload_text ~ '"(correctIndex|correct_index|acceptedAnswers|accepted_answers|explanation|explanationRu|mistakeFeedbackByOption)"' THEN
    RAISE EXCEPTION 'FAIL T10: answer key leaked in T1 payload: %', v_payload_text;
  END IF;

  -- T7: Idempotent replay with same request_key
  v_res2 := public.issue_question_variant('lesson_math_add_sub_01', 'q_pilot_lesson_math_add_sub_01_1', 'req_t1_1');
  IF (v_res2->>'replayed')::BOOLEAN IS DISTINCT FROM true
     OR v_res2->'variant'->>'issueId' IS DISTINCT FROM v_res->'variant'->>'issueId' THEN
    RAISE EXCEPTION 'FAIL T7 replay: %', v_res2;
  END IF;

  -- T7: Reuse active unanswered issue with different request_key
  v_res3 := public.issue_question_variant('lesson_math_add_sub_01', 'q_pilot_lesson_math_add_sub_01_1', 'req_t1_diff_key');
  IF (v_res3->>'reused')::BOOLEAN IS DISTINCT FROM true
     OR v_res3->'variant'->>'issueId' IS DISTINCT FROM v_res->'variant'->>'issueId' THEN
    RAISE EXCEPTION 'FAIL T7 active reuse: %', v_res3;
  END IF;

  -- T8: get_lesson_variant_state reports active_variant
  v_state := public.get_lesson_variant_state('lesson_math_add_sub_01');
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_state) elem
    WHERE elem->>'baseQuestionId' = 'q_pilot_lesson_math_add_sub_01_1'
      AND elem->>'state' = 'active_variant'
      AND elem->'activeVariant'->'variant'->>'variantQuestionId' = v_res->'question'->>'id'
  ) THEN
    RAISE EXCEPTION 'FAIL T8 active_variant state missing: %', v_state;
  END IF;

  -- Inspect variant 1 metadata & independently validate via validate_parametric_variant
  v_vid1 := v_res->'question'->>'id';
  v_issue_id := (v_res->'variant'->>'issueId')::UUID;
  RESET ROLE;
  SELECT i.correct_position, i.content_hash, i.template_id, i.generation_seed
  INTO v_pos1, v_h1, v_tpl, v_seed
  FROM bilimyol_private.question_variant_issues i WHERE i.id = v_issue_id;
  v_gen := bilimyol_private.generate_parametric_variant(v_tpl, v_seed, v_ci);
  IF NOT bilimyol_private.validate_parametric_variant(v_tpl, v_gen) THEN
    RAISE EXCEPTION 'FAIL T1: validate_parametric_variant failed for % seed %', v_tpl, v_seed;
  END IF;
  IF v_pos1 = v_ci THEN
    RAISE EXCEPTION 'FAIL T1: correct position did not shift away from base (% == %)', v_pos1, v_ci;
  END IF;

  -- T6: Answer variant 1 WRONG -> state becomes needs_variant -> issue variant 2 -> wrong -> issue variant 3
  v_wrong_idx := (v_pos1 + 1) % 4;
  SET LOCAL ROLE authenticated;
  PERFORM public.submit_answer_attempt(
    v_uid, 'course_math_01', v_skill, 'lesson_math_add_sub_01',
    v_vid1, v_wrong_idx, 'wrong1', 'reg_t6_wrong_v1'
  );

  v_state := public.get_lesson_variant_state('lesson_math_add_sub_01');
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_state) elem
    WHERE elem->>'baseQuestionId' = 'q_pilot_lesson_math_add_sub_01_1'
      AND elem->>'state' = 'needs_variant'
  ) THEN
    RAISE EXCEPTION 'FAIL T8 needs_variant state missing after wrong variant: %', v_state;
  END IF;

  v_res2 := public.issue_question_variant('lesson_math_add_sub_01', v_vid1, 'req_t6_2');
  v_vid2 := v_res2->'question'->>'id';
  RESET ROLE;
  SELECT i.correct_position, i.content_hash INTO v_pos2, v_h2
  FROM bilimyol_private.question_variant_issues i WHERE i.id = (v_res2->'variant'->>'issueId')::UUID;

  v_wrong_idx := (v_pos2 + 1) % 4;
  SET LOCAL ROLE authenticated;
  PERFORM public.submit_answer_attempt(
    v_uid, 'course_math_01', v_skill, 'lesson_math_add_sub_01',
    v_vid2, v_wrong_idx, 'wrong2', 'reg_t6_wrong_v2'
  );

  v_res3 := public.issue_question_variant('lesson_math_add_sub_01', v_vid2, 'req_t6_3');
  v_vid3 := v_res3->'question'->>'id';
  RESET ROLE;
  SELECT i.correct_position, i.content_hash INTO v_pos3, v_h3
  FROM bilimyol_private.question_variant_issues i WHERE i.id = (v_res3->'variant'->>'issueId')::UUID;

  IF v_vid1 = v_vid2 OR v_vid2 = v_vid3 OR v_vid1 = v_vid3 THEN
    RAISE EXCEPTION 'FAIL T6: duplicate variant IDs: %, %, %', v_vid1, v_vid2, v_vid3;
  END IF;
  IF v_h1 = v_h2 OR v_h2 = v_h3 OR v_h1 = v_h3 THEN
    RAISE EXCEPTION 'FAIL T6: duplicate content hashes: %, %, %', v_h1, v_h2, v_h3;
  END IF;
  IF v_pos2 = v_pos1 OR v_pos3 = v_pos2 THEN
    RAISE EXCEPTION 'FAIL T6: consecutive correct positions did not shift: %, %, %', v_pos1, v_pos2, v_pos3;
  END IF;

  -- =========================================================================
  -- T2: PHYSICS PARAMETRIC + CREDIT TRANSFER + complete_lesson (physics branch)
  -- =========================================================================
  SELECT l.skill_id INTO v_skill FROM public.lessons l WHERE l.id = 'lesson_phys_01_01';
  SELECT COALESCE((s->'interactiveQuestion'->>'correctIndex')::INT, 0)
  INTO v_ci
  FROM public.lessons l, jsonb_array_elements(l.steps) s
  WHERE l.id = 'lesson_phys_01_01' AND s->'interactiveQuestion'->>'id' = 'q_phys_01_01_02'
  LIMIT 1;
  v_wrong_idx := (v_ci + 1) % 4;

  SET LOCAL ROLE authenticated;
  PERFORM public.submit_answer_attempt(
    v_uid, 'course_physics_01', v_skill, 'lesson_phys_01_01',
    'q_phys_01_01_02', v_wrong_idx, 'wrong_phys', 'reg_t2_wrong'
  );

  v_res := public.issue_question_variant('lesson_phys_01_01', 'q_phys_01_01_02', 'req_t2_1');
  IF v_res->>'status' IS DISTINCT FROM 'issued' OR v_res->'variant'->>'kind' IS DISTINCT FROM 'parametric' THEN
    RAISE EXCEPTION 'FAIL T2: expected parametric physics variant, got %', v_res;
  END IF;
  v_qid := v_res->'question'->>'id';
  v_issue_id := (v_res->'variant'->>'issueId')::UUID;

  RESET ROLE;
  SELECT i.correct_position, i.template_id, i.generation_seed
  INTO v_prev_pos, v_tpl, v_seed
  FROM bilimyol_private.question_variant_issues i WHERE i.id = v_issue_id;
  v_gen := bilimyol_private.generate_parametric_variant(v_tpl, v_seed, v_ci);
  IF NOT bilimyol_private.validate_parametric_variant(v_tpl, v_gen) THEN
    RAISE EXCEPTION 'FAIL T2: validate_parametric_variant failed for physics %', v_tpl;
  END IF;

  -- Answer physics variant CORRECTLY -> credit transfer to q_phys_01_01_02
  SET LOCAL ROLE authenticated;
  PERFORM public.submit_answer_attempt(
    v_uid, 'course_physics_01', v_skill, 'lesson_phys_01_01',
    v_qid, v_prev_pos, 'correct_phys_var', 'reg_t2_correct_var'
  );

  RESET ROLE;
  SELECT count(*) INTO v_credit_cnt
  FROM public.answer_attempts a
  WHERE a.user_id = v_uid
    AND a.lesson_id = 'lesson_phys_01_01'
    AND a.question_id = 'q_phys_01_01_02'
    AND a.idempotency_key = 'variant-credit:' || v_issue_id::TEXT
    AND a.is_correct = true;
  IF v_credit_cnt <> 1 THEN
    RAISE EXCEPTION 'FAIL Credit Transfer (Physics): expected 1 credit row, got %', v_credit_cnt;
  END IF;

  -- Complete remaining questions of lesson_phys_01_01 and assert complete_lesson passes
  FOR v_step_rec IN
    SELECT s->'interactiveQuestion'->>'id' AS qid,
           COALESCE((s->'interactiveQuestion'->>'correctIndex')::INT, 0) AS ci
    FROM public.lessons l, jsonb_array_elements(l.steps) s
    WHERE l.id = 'lesson_phys_01_01'
      AND s->'interactiveQuestion'->>'id' IS NOT NULL
      AND s->'interactiveQuestion'->>'id' <> 'q_phys_01_01_02'
  LOOP
    SET LOCAL ROLE authenticated;
    PERFORM public.submit_answer_attempt(
      v_uid, 'course_physics_01', v_skill, 'lesson_phys_01_01',
      v_step_rec.qid, v_step_rec.ci, 'ok', 'reg_phys_rest_' || v_step_rec.qid
    );
    RESET ROLE;
  END LOOP;

  SET LOCAL ROLE authenticated;
  v_res := public.complete_lesson('lesson_phys_01_01', 'course_physics_01');
  IF (v_res->>'completed')::BOOLEAN IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'FAIL Physics complete_lesson after variant credit: %', v_res;
  END IF;

  -- =========================================================================
  -- T3: ENGLISH POOL + CREDIT TRANSFER + ELSE-BRANCH complete_lesson
  -- =========================================================================
  RESET ROLE;
  SELECT l.skill_id,
         COALESCE((s->'interactiveQuestion'->>'correctIndex')::INT, 0)
  INTO v_skill, v_ci
  FROM public.lessons l, jsonb_array_elements(l.steps) s
  WHERE l.id = 'lesson_eng_a1_u1_checkpoint'
    AND s->'interactiveQuestion'->>'id' = 'q_eng_a1_u1_cp_main'
  LIMIT 1;
  v_wrong_idx := (v_ci + 1) % 4;

  SET LOCAL ROLE authenticated;
  PERFORM public.submit_answer_attempt(
    v_uid, 'course_eng_01', v_skill, 'lesson_eng_a1_u1_checkpoint',
    'q_eng_a1_u1_cp_main', v_wrong_idx, 'wrong_eng', 'reg_t3_wrong'
  );

  v_res := public.issue_question_variant('lesson_eng_a1_u1_checkpoint', 'q_eng_a1_u1_cp_main', 'req_t3_1');
  IF v_res->>'status' IS DISTINCT FROM 'issued' OR v_res->'variant'->>'kind' IS DISTINCT FROM 'pool' THEN
    RAISE EXCEPTION 'FAIL T3: expected English pool variant, got %', v_res;
  END IF;
  v_qid := v_res->'question'->>'id';
  v_issue_id := (v_res->'variant'->>'issueId')::UUID;
  IF v_qid = 'q_eng_a1_u1_cp_main' THEN
    RAISE EXCEPTION 'FAIL T3: pool returned base id';
  END IF;
  IF v_res->'question'->>'cefrLevel' IS DISTINCT FROM 'A1' THEN
    RAISE EXCEPTION 'FAIL T3: CEFR mismatch %', v_res->'question'->>'cefrLevel';
  END IF;
  IF v_res::TEXT ~ '"(correctIndex|correct_index|acceptedAnswers|explanation)"' THEN
    RAISE EXCEPTION 'FAIL T10 (English pool): key leaked in %', v_res::TEXT;
  END IF;

  RESET ROLE;
  SELECT i.correct_position INTO v_prev_pos
  FROM bilimyol_private.question_variant_issues i WHERE i.id = v_issue_id;

  -- Answer pool variant CORRECTLY -> credit transfer -> ELSE-branch complete_lesson succeeds!
  SET LOCAL ROLE authenticated;
  PERFORM public.submit_answer_attempt(
    v_uid, 'course_eng_01', v_skill, 'lesson_eng_a1_u1_checkpoint',
    v_qid, v_prev_pos, 'correct_eng_pool', 'reg_t3_correct'
  );

  v_res := public.complete_lesson('lesson_eng_a1_u1_checkpoint', 'course_eng_01');
  IF (v_res->>'completed')::BOOLEAN IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'FAIL T3 ELSE-branch complete_lesson after pool variant credit: %', v_res;
  END IF;

  -- =========================================================================
  -- T9 + CURATED BANK + POOL CHOICE SHUFFLE: CL 4x shuffled bank -> 5th needs_generation
  -- =========================================================================
  RESET ROLE;
  SELECT l.skill_id, COALESCE((s->'interactiveQuestion'->>'correctIndex')::INT, 0)
  INTO v_skill, v_ci
  FROM public.lessons l, jsonb_array_elements(l.steps) s
  WHERE l.id = 'lesson_computer_00_01'
    AND s->'interactiveQuestion'->>'id' = 'lesson_computer_00_01_q1'
  LIMIT 1;

  -- Verify positional guard & deterministic pool shuffle helper
  IF NOT bilimyol_private.has_positional_option_ref('["A va B","10","20","30"]'::jsonb, NULL) THEN
    RAISE EXCEPTION 'FAIL Pool Guard: positional ref not detected';
  END IF;
  IF (bilimyol_private.compute_pool_shuffle(4, 0, 1, 0)->>'newCorrectIndex')::INT = 0 THEN
    RAISE EXCEPTION 'FAIL Pool Shuffle: avoidIndex=0 was not avoided';
  END IF;

  SET LOCAL ROLE authenticated;
  PERFORM public.submit_answer_attempt(
    v_uid, 'course_computer_literacy_01', v_skill, 'lesson_computer_00_01',
    'lesson_computer_00_01_q1', (v_ci + 1) % 4, 'wrong_cl_0', 'reg_t9_wrong_0'
  );
  v_cl_prev_pos := v_ci;

  FOR v_cl_k IN 1..4 LOOP
    v_res := public.issue_question_variant('lesson_computer_00_01', 'lesson_computer_00_01_q1', 'req_t9_bank_' || v_cl_k::TEXT);
    IF v_res->>'status' IS DISTINCT FROM 'issued' OR v_res->'variant'->>'kind' IS DISTINCT FROM 'pool' THEN
      RAISE EXCEPTION 'FAIL CL Bank %: expected pool issued, got %', v_cl_k, v_res;
    END IF;
    v_qid := v_res->'question'->>'id';
    IF v_qid NOT LIKE 'qv\_ps\_%' ESCAPE '\' THEN
      RAISE EXCEPTION 'FAIL CL Pool Shuffle %: expected qv_ps_ ID, got %', v_cl_k, v_qid;
    END IF;
    IF v_qid = ANY(v_cl_ids) THEN
      RAISE EXCEPTION 'FAIL CL Bank %: duplicate variant %', v_cl_k, v_qid;
    END IF;
    v_cl_ids := array_append(v_cl_ids, v_qid);

    v_issue_id := (v_res->'variant'->>'issueId')::UUID;
    RESET ROLE;
    SELECT i.correct_position INTO v_cl_cur_pos
    FROM bilimyol_private.question_variant_issues i WHERE i.id = v_issue_id;
    IF v_cl_cur_pos = v_cl_prev_pos THEN
      RAISE EXCEPTION 'FAIL CL Pool Shuffle %: correct_position did not rotate (% = %)', v_cl_k, v_cl_cur_pos, v_cl_prev_pos;
    END IF;
    v_cl_prev_pos := v_cl_cur_pos;

    SET LOCAL ROLE authenticated;
    PERFORM public.submit_answer_attempt(
      v_uid, 'course_computer_literacy_01', v_skill, 'lesson_computer_00_01',
      v_qid, (v_cl_cur_pos + 1) % 4, 'wrong_cl_' || v_cl_k::TEXT, 'reg_t9_wrong_' || v_cl_k::TEXT
    );
  END LOOP;

  -- After exhausting all 4 bank questions for skill_computer_00 -> hands off to Tier 3 AI (needs_generation)
  v_res := public.issue_question_variant('lesson_computer_00_01', 'lesson_computer_00_01_q1', 'req_t9_exhaust_5');
  IF v_res->>'status' IS DISTINCT FROM 'needs_generation' THEN
    RAISE EXCEPTION 'FAIL T9: expected needs_generation after exhausting CL bank, got %', v_res;
  END IF;

  -- =========================================================================
  -- REINFORCEMENT (reinf_*) DYNAMIC VARIANT + complete_reinforcement E2E
  -- =========================================================================
  RESET ROLE;
  SELECT id, correct_index INTO v_reinf_qid, v_reinf_ci
  FROM public.questions
  WHERE course_id = 'course_math_01' AND skill_id = 'skill_math_addition'
    AND NOT is_placement AND NOT is_variant
  ORDER BY id ASC
  LIMIT 1;

  SET LOCAL ROLE authenticated;
  PERFORM public.submit_answer_attempt(
    v_uid, 'course_math_01', 'skill_math_addition', v_reinf_node,
    v_reinf_qid, (v_reinf_ci + 1) % 4, 'wrong_reinf', 'reg_reinf_wrong'
  );

  v_res := public.issue_question_variant(v_reinf_node, v_reinf_qid, 'req_reinf_1');
  IF v_res->>'status' IS DISTINCT FROM 'issued' THEN
    RAISE EXCEPTION 'FAIL Reinforcement issue_question_variant: %', v_res;
  END IF;
  v_qid := v_res->'question'->>'id';
  v_issue_id := (v_res->'variant'->>'issueId')::UUID;
  IF v_qid = v_reinf_qid THEN
    RAISE EXCEPTION 'FAIL Reinforcement: re-served base question %', v_qid;
  END IF;

  v_state := public.get_lesson_variant_state(v_reinf_node);
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_state) elem
    WHERE elem->>'baseQuestionId' = v_reinf_qid AND elem->>'state' = 'active_variant'
  ) THEN
    RAISE EXCEPTION 'FAIL Reinforcement get_lesson_variant_state: %', v_state;
  END IF;

  RESET ROLE;
  SELECT i.correct_position INTO v_prev_pos
  FROM bilimyol_private.question_variant_issues i WHERE i.id = v_issue_id;

  SET LOCAL ROLE authenticated;
  PERFORM public.submit_answer_attempt(
    v_uid, 'course_math_01', 'skill_math_addition', v_reinf_node,
    v_qid, v_prev_pos, 'correct_reinf_var', 'reg_reinf_correct'
  );

  v_res := public.complete_reinforcement(v_reinf_node, 'course_math_01', 'skill_math_addition', v_qid, 30);
  IF (v_res->>'already_processed')::BOOLEAN IS DISTINCT FROM false OR (v_res->>'xp_awarded')::INT <> 30 THEN
    RAISE EXCEPTION 'FAIL Reinforcement complete_reinforcement after variant: %', v_res;
  END IF;

  -- =========================================================================
  -- FIX A VERIFICATION: public.learner_questions readable & hides variants
  -- =========================================================================
  SELECT count(*) INTO v_lq_cnt FROM public.learner_questions;
  IF v_lq_cnt IS NULL OR v_lq_cnt = 0 THEN
    RAISE EXCEPTION 'FAIL Fix A: public.learner_questions returned % rows for authenticated', v_lq_cnt;
  END IF;
  SELECT count(*) INTO v_lq_var_cnt FROM public.learner_questions WHERE id LIKE 'qv\_%' ESCAPE '\';
  IF v_lq_var_cnt <> 0 THEN
    RAISE EXCEPTION 'FAIL Fix A: public.learner_questions exposed % variant rows', v_lq_var_cnt;
  END IF;

  -- =========================================================================
  -- T10: PRIVILEGE BOUNDARIES (authenticated vs private/service_role, anon)
  -- =========================================================================
  v_blocked := false;
  BEGIN
    PERFORM count(*) FROM bilimyol_private.question_variant_issues;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'FAIL T10: authenticated could read question_variant_issues'; END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.question_variant_context(v_uid, 'lesson_computer_00_01', 'lesson_computer_00_01_q1');
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'FAIL T10: authenticated could call question_variant_context'; END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.record_ai_question_variant(v_uid, 'lesson_computer_00_01', 'lesson_computer_00_01_q1', 'req_bad', '{}'::jsonb);
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'FAIL T10: authenticated could call record_ai_question_variant'; END IF;

  RESET ROLE;
  SET LOCAL ROLE anon;
  v_blocked := false;
  BEGIN
    PERFORM public.issue_question_variant('lesson_phys_01_01', 'q_phys_01_01_04', 'req_anon');
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'FAIL T10: anon could call issue_question_variant'; END IF;

  -- =========================================================================
  -- DUAL-POSTURE TEST: REVOKE ALL ON public tables FROM authenticated
  -- Repeats T1-style math issue on fresh mapped question q_pilot_lesson_math_add_sub_01_2
  -- =========================================================================
  RESET ROLE;
  SELECT l.skill_id, COALESCE((s->'interactiveQuestion'->>'correctIndex')::INT, 0)
  INTO v_skill, v_ci
  FROM public.lessons l, jsonb_array_elements(l.steps) s
  WHERE l.id = 'lesson_math_add_sub_01' AND s->'interactiveQuestion'->>'id' = 'q_pilot_lesson_math_add_sub_01_2'
  LIMIT 1;

  REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;

  SET LOCAL ROLE authenticated;
  v_blocked := false;
  BEGIN
    PERFORM count(*) FROM public.questions;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'FAIL Dual-Posture: direct public.questions read unexpectedly allowed'; END IF;

  PERFORM public.submit_answer_attempt(
    v_uid, 'course_math_01', v_skill, 'lesson_math_add_sub_01',
    'q_pilot_lesson_math_add_sub_01_2', (v_ci + 1) % 3, 'wrong_dual', 'reg_dual_wrong'
  );
  v_res := public.issue_question_variant('lesson_math_add_sub_01', 'q_pilot_lesson_math_add_sub_01_2', 'req_dual_1');
  IF v_res->>'status' IS DISTINCT FROM 'issued' OR v_res->'variant'->>'kind' IS DISTINCT FROM 'parametric' THEN
    RAISE EXCEPTION 'FAIL Dual-Posture: SECURITY DEFINER issue_question_variant failed under revoked posture: %', v_res;
  END IF;

  RAISE NOTICE 'ALL_VARIANT_SQL_REGRESSION_TESTS_PASSED';
END;
$$;

ROLLBACK;
