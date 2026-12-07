-- Disposable PostgreSQL 17.11 regression suite for Wave 5 · Batch W5-B4:
--   * FIX-P1-47 (SEC9-06): learner_lessons targetlist-prunable unlock evaluation, 0 unindexed FKs,
--     and math_progression single-item retrieval review_due clearing (max vs sticky min)
--   * FIX-P1-50 (PERF10-01): get_completed_roadmap_node_ids() server-side join eliminating .in(...) HTTP 414
--   * FIX-P1-51 (PERF10-02): write-time sanitize_learner_content triggers + column ACLs, hot-path composite
--     indexes (submit_answer_attempt / advance_placement Seq Scan elimination), and RPC timeout proconfig
--   * FIX-P2-26 (SEC9-13): security_barrier=true on owner-executed views, (SELECT auth.uid()) / (SELECT is_admin())
--     InitPlan wrapping across all public RLS policies, and multi-day stale streak decay in record_learning_activity
--   * FIX-P2-30 (PERF10-08): indexed award_xp checks, single-pass complete_lesson, unified 'learning:' advisory
--     lock in record_session_heartbeat, and duplicate idx_daily_stats_user_date removal
BEGIN;

CREATE FUNCTION pg_temp.assert_w5_b4(condition BOOLEAN, label TEXT)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF condition IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'W5-B4 ASSERT FAILED: %', label;
  END IF;
  RAISE NOTICE '[PASS] %', label;
END;
$$;

-- ============================================================================
-- 1. FIX-P1-47 & FIX-P1-51: Zero unindexed foreign keys across public & bilimyol_private
--    and duplicate idx_daily_stats_user_date removed (FIX-P2-30)
-- ============================================================================
DO $$
DECLARE
  v_unindexed_count INT;
  v_unindexed_list TEXT;
BEGIN
  WITH fks AS (
    SELECT
      n.nspname AS schema_name,
      c.conrelid,
      cl.relname AS table_name,
      c.conname,
      c.conkey
    FROM pg_constraint c
    JOIN pg_class cl ON cl.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = cl.relnamespace
    WHERE c.contype = 'f'
      AND n.nspname IN ('public', 'bilimyol_private')
  ),
  missing AS (
    SELECT f.schema_name || '.' || f.table_name || '(' || f.conname || ')' AS fk_ref
    FROM fks f
    WHERE NOT EXISTS (
      SELECT 1
      FROM pg_index i
      WHERE i.indrelid = f.conrelid
        AND i.indisvalid
        AND i.indpred IS NULL
        AND (string_to_array(i.indkey::text, ' ')::smallint[])[1:array_length(f.conkey, 1)] = f.conkey
    )
  )
  SELECT count(*), COALESCE(string_agg(fk_ref, ', ' ORDER BY fk_ref), '')
  INTO v_unindexed_count, v_unindexed_list
  FROM missing;

  PERFORM pg_temp.assert_w5_b4(
    v_unindexed_count = 0,
    'FIX-P1-47 / FIX-P1-51: 0 unindexed foreign keys remain across public and bilimyol_private (found: ' || v_unindexed_count || ' [' || v_unindexed_list || '])'
  );

  PERFORM pg_temp.assert_w5_b4(
    to_regclass('public.idx_daily_stats_user_date') IS NULL
    AND to_regclass('public.daily_learning_stats_user_id_activity_date_key') IS NOT NULL,
    'FIX-P2-30: duplicate idx_daily_stats_user_date removed while unique (user_id, activity_date) index remains'
  );
END;
$$;

-- ============================================================================
-- 2. FIX-P2-26: All 4 owner-executed views enforce security_barrier = true
--    and all public RLS policies wrap auth.uid() / is_admin() in (SELECT ...)
-- ============================================================================
DO $$
DECLARE
  v_non_barrier_views TEXT;
  v_unwrapped_policies TEXT;
BEGIN
  SELECT COALESCE(string_agg(c.relname, ', ' ORDER BY c.relname), '')
  INTO v_non_barrier_views
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind = 'v'
    AND c.relname IN ('admin_questions', 'admin_lessons', 'learner_lessons', 'learner_generated_lessons')
    AND NOT EXISTS (
      SELECT 1
      FROM unnest(COALESCE(c.reloptions, ARRAY[]::text[])) AS opt
      WHERE lower(opt) = 'security_barrier=true'
    );

  PERFORM pg_temp.assert_w5_b4(
    v_non_barrier_views = '',
    'FIX-P2-26: all 4 owner-executed public views enable security_barrier=true (missing: [' || v_non_barrier_views || '])'
  );

  WITH pols AS (
    SELECT
      tablename || '.' || policyname AS id,
      lower(COALESCE(qual, '') || ' ' || COALESCE(with_check, '')) AS expr
    FROM pg_policies
    WHERE schemaname = 'public'
  ),
  stripped AS (
    SELECT
      id,
      regexp_replace(
        regexp_replace(
          expr,
          '\(\s*select\s+(?:auth\.)?uid\(\)\s*(?:as\s+[a-z0-9_]+\s*)?\)',
          '__initplan_uid__',
          'g'
        ),
        '\(\s*select\s+(?:public\.)?is_admin\(\)\s*(?:as\s+[a-z0-9_]+\s*)?\)',
        '__initplan_admin__',
        'g'
      ) AS clean_expr
    FROM pols
  )
  SELECT COALESCE(string_agg(id, ', ' ORDER BY id), '')
  INTO v_unwrapped_policies
  FROM stripped
  WHERE clean_expr ~ 'auth\.uid\(\)|is_admin\(\)';

  PERFORM pg_temp.assert_w5_b4(
    v_unwrapped_policies = '',
    'FIX-P2-26: 0 public RLS policies contain unwrapped per-row auth.uid() or is_admin() (unwrapped: [' || v_unwrapped_policies || '])'
  );
END;
$$;

-- ============================================================================
-- 3. FIX-P1-51: Write-time sanitize_learner_content pre-computation triggers,
--    strict column ACL isolation on public.lessons, and RPC timeout proconfig
-- ============================================================================
DO $$
DECLARE
  v_view_def_lessons TEXT;
  v_view_def_gen TEXT;
  v_missing_timeouts TEXT;
BEGIN
  SELECT lower(pg_get_viewdef('public.learner_lessons'::regclass, true)),
         lower(pg_get_viewdef('public.learner_generated_lessons'::regclass, true))
  INTO v_view_def_lessons, v_view_def_gen;

  PERFORM pg_temp.assert_w5_b4(
    v_view_def_lessons NOT LIKE '%sanitize_learner_content(%'
    AND v_view_def_gen NOT LIKE '%sanitize_learner_content(%',
    'FIX-P1-51: learner_lessons and learner_generated_lessons read pre-sanitized columns with 0 per-SELECT sanitize_learner_content recursion'
  );

  PERFORM pg_temp.assert_w5_b4(
    NOT has_table_privilege('authenticated', 'public.lessons', 'SELECT')
    AND has_column_privilege('authenticated', 'public.lessons', 'id', 'SELECT')
    AND NOT has_column_privilege('authenticated', 'public.lessons', 'steps', 'SELECT')
    AND NOT has_column_privilege('authenticated', 'public.lessons', 'sanitized_steps', 'SELECT')
    AND NOT has_column_privilege('authenticated', 'public.lessons', 'sanitized_reinforcement_exercise', 'SELECT')
    AND NOT has_column_privilege('authenticated', 'public.lessons', 'sanitized_alternate_exercise', 'SELECT')
    AND NOT has_column_privilege('anon', 'public.lessons', 'sanitized_steps', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.generated_lessons', 'SELECT')
    AND NOT has_column_privilege('authenticated', 'public.generated_lessons', 'sanitized_steps', 'SELECT')
    AND NOT has_column_privilege('authenticated', 'public.generated_lessons', 'sanitized_questions', 'SELECT')
    AND NOT has_column_privilege('anon', 'public.generated_lessons', 'sanitized_steps', 'SELECT')
    AND to_regclass('public.idx_answer_attempts_user_course_skill_q_latest') IS NOT NULL
    AND to_regclass('public.idx_answer_attempts_user_course_lesson_sq_latest') IS NOT NULL
    AND to_regclass('public.idx_questions_active_placement') IS NOT NULL
    AND to_regclass('public.idx_sessions_user_heartbeat') IS NOT NULL
    AND to_regclass('public.idx_learning_sessions_user_heartbeat') IS NULL
    AND to_regclass('public.idx_answer_attempts_user_course_skill_q_first') IS NULL
    AND to_regclass('public.idx_answer_attempts_user_math_checkpoint') IS NULL
    AND to_regclass('public.idx_questions_placement_lookup') IS NULL
    AND to_regclass('public.idx_answer_attempts_user_course_q_latest') IS NULL
    AND to_regclass('public.idx_placement_attempts_user_completed_desc') IS NULL,
    'FIX-P1-51: column-level privileges keep sanitized_* inaccessible to anon/authenticated and redundant duplicate B-tree indexes are pruned'
  );

  -- Insert & update write-time sanitization trigger check (including direct sanitized_* tamper resistance)
  INSERT INTO public.lessons (
    id, course_id, skill_id, title, summary, estimated_minutes, steps, reinforcement_exercise, alternate_exercise
  ) VALUES (
    'lesson_w5b4_trigger_probe',
    'course_eng_01',
    'skill_eng_vocab',
    'Trigger Probe',
    'Summary',
    5,
    '[{"id":"s1","type":"interactive_question","interactiveQuestion":{"id":"q1","text":"Pick A","options":["A","B"],"correctIndex":0,"explanation":"Secret"}}]'::jsonb,
    '{"id":"r1","text":"Reinforce","options":["X","Y"],"correctIndex":1,"explanation":"Hidden"}'::jsonb,
    '{"id":"a1","text":"Alt","options":["M","N"],"correct_index":0,"explanation":"HiddenAlt"}'::jsonb
  );

  PERFORM pg_temp.assert_w5_b4(
    (SELECT NOT (sanitized_steps->0->'interactiveQuestion' ? 'correctIndex')
        AND NOT (sanitized_steps->0->'interactiveQuestion' ? 'explanation')
        AND NOT (sanitized_reinforcement_exercise ? 'correctIndex')
        AND NOT (sanitized_alternate_exercise ? 'correct_index')
       FROM public.lessons
      WHERE id = 'lesson_w5b4_trigger_probe'),
    'FIX-P1-51: BEFORE INSERT trigger pre-computes sanitized JSONB columns stripping answer keys and explanations'
  );

  UPDATE public.lessons
  SET steps = '[{"id":"s2","type":"interactive_question","interactiveQuestion":{"id":"q2","text":"Updated","options":["C","D"],"correctIndex":1,"explanation":"Secret2"}}]'::jsonb
  WHERE id = 'lesson_w5b4_trigger_probe';

  PERFORM pg_temp.assert_w5_b4(
    (SELECT (sanitized_steps->0->'interactiveQuestion'->>'text') = 'Updated'
        AND NOT (sanitized_steps->0->'interactiveQuestion' ? 'correctIndex')
       FROM public.lessons
      WHERE id = 'lesson_w5b4_trigger_probe'),
    'FIX-P1-51: BEFORE UPDATE trigger refreshes sanitized_steps when base steps change'
  );

  -- Direct sanitized_steps tamper probe must re-compute from authoritative steps instead of leaking secrets
  UPDATE public.lessons
  SET sanitized_steps = '[{"id":"s2","type":"interactive_question","interactiveQuestion":{"id":"q2","correctIndex":1,"explanation":"TamperedLeak"}}]'::jsonb
  WHERE id = 'lesson_w5b4_trigger_probe';

  PERFORM pg_temp.assert_w5_b4(
    (SELECT (sanitized_steps->0->'interactiveQuestion'->>'text') = 'Updated'
        AND NOT (sanitized_steps->0->'interactiveQuestion' ? 'correctIndex')
        AND NOT (sanitized_steps->0->'interactiveQuestion' ? 'explanation')
       FROM public.lessons
      WHERE id = 'lesson_w5b4_trigger_probe'),
    'FIX-P1-51: direct UPDATE of sanitized_steps cannot bypass trg_lessons_sync_sanitized_content'
  );

  -- Check SECURITY DEFINER RPCs have lock_timeout & statement_timeout configured
  SELECT COALESCE(string_agg(n.nspname || '.' || p.proname, ', ' ORDER BY n.nspname, p.proname), '')
  INTO v_missing_timeouts
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname IN ('public', 'bilimyol_private')
    AND p.prosecdef = true
    AND p.prokind = 'f'
    AND (
      NOT EXISTS (SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg WHERE cfg LIKE 'lock_timeout=%')
      OR NOT EXISTS (SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg WHERE cfg LIKE 'statement_timeout=%')
    );

  PERFORM pg_temp.assert_w5_b4(
    v_missing_timeouts = '',
    'FIX-P1-51: all SECURITY DEFINER functions in public & bilimyol_private configure lock_timeout and statement_timeout (missing: [' || v_missing_timeouts || '])'
  );
END;
$$;

-- ============================================================================
-- 4. FIX-P1-47: learner_lessons targetlist pruning & single-item retrieval review_due clearing
-- ============================================================================
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-00000000b541', 'w5b4-math-learner@example.invalid', '{}'),
  ('00000000-0000-0000-0000-00000000b542', 'w5b4-streak-learner@example.invalid', '{}'),
  ('00000000-0000-0000-0000-00000000b543', 'w5b4-roadmap-500@example.invalid', '{}'),
  ('00000000-0000-0000-0000-00000000b544', 'w5b4-math-4of5-mastery@example.invalid', '{}'),
  ('00000000-0000-0000-0000-00000000b545', 'w5b4-eng-retry-perf@example.invalid', '{}');

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  v_plan JSONB;
  v_plan_text TEXT;
  v_nodes JSONB;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b541', true);

  -- 4a. Catalogue projection without steps/is_locked prunes unlocked_math_lesson_ids completely
  EXECUTE 'EXPLAIN (ANALYZE, FORMAT JSON) SELECT id, course_id FROM public.learner_lessons'
  INTO v_plan;
  v_plan_text := v_plan::text;

  PERFORM pg_temp.assert_w5_b4(
    v_plan_text NOT LIKE '%unlocked_math_lesson_ids%'
    AND v_plan_text NOT LIKE '%math_progression%',
    'FIX-P1-47: SELECT id, course_id FROM public.learner_lessons prunes unlocked_math_lesson_ids_arr() completely (0 math_progression calls)'
  );

  -- 4a-bis. Non-Math course queries with steps + is_locked projected NEVER execute unlocked_math_lesson_ids_arr() (0 loops)
  EXECUTE $q$EXPLAIN (ANALYZE, FORMAT JSON) SELECT id, course_id, title, steps, is_locked FROM public.learner_lessons WHERE course_id = 'course_eng_01'$q$
  INTO v_plan;
  v_plan_text := v_plan::text;

  PERFORM pg_temp.assert_w5_b4(
    v_plan_text NOT LIKE '%"Function Name": "unlocked_math_lesson_ids"%'
    AND NOT jsonb_path_exists(
      v_plan,
      '$.** ? ((@."Parent Relationship" == "InitPlan" || @."Parent Relationship" == "SubPlan") && @."Actual Loops" > 0)'
    ),
    'FIX-P1-47: English learner_lessons query with steps/is_locked projected executes 0 loops of Math progression'
  );

  -- 4a-ter. Full SELECT * across all courses evaluates single InitPlan once (Actual Loops = 1, never per-row N+1)
  EXECUTE 'EXPLAIN (ANALYZE, FORMAT JSON) SELECT * FROM public.learner_lessons'
  INTO v_plan;
  v_plan_text := v_plan::text;

  PERFORM pg_temp.assert_w5_b4(
    v_plan_text NOT LIKE '%"Function Name": "unlocked_math_lesson_ids"%'
    AND NOT jsonb_path_exists(
      v_plan,
      '$.** ? ((@."Parent Relationship" == "InitPlan" || @."Parent Relationship" == "SubPlan") && @."Actual Loops" > 1)'
    )
    AND NOT jsonb_path_exists(
      v_plan,
      '$.** ? (@."Subplan Name" == "InitPlan 2")'
    ),
    'FIX-P1-47: full SELECT * FROM public.learner_lessons evaluates single unlocked_math_lesson_ids_arr() InitPlan once (never duplicated or per-row N+1)'
  );

  -- 4b. Full SELECT * preserves locked Math redaction & unlocked starter sanitization
  PERFORM pg_temp.assert_w5_b4(
    (SELECT is_locked = false AND jsonb_array_length(steps) > 2 FROM public.learner_lessons WHERE id = 'lesson_math_starter')
    AND (SELECT is_locked = true AND steps = '[]'::jsonb AND reinforcement_exercise IS NULL FROM public.learner_lessons WHERE id = 'lesson_math_functions_03'),
    'FIX-P1-47: learner_lessons preserves unlocked starter steps and locked downstream Math redaction'
  );

  -- 4c. Master lesson_math_starter (5/5 correct on Day 0)
  PERFORM public.submit_answer_attempt(auth.uid(), 'course_math_01', 'skill_math_addition', 'lesson_math_starter', 'q_pilot_lesson_math_starter_1', 0, '', 'w5b4-m1');
  PERFORM public.submit_answer_attempt(auth.uid(), 'course_math_01', 'skill_math_addition', 'lesson_math_starter', 'q_pilot_lesson_math_starter_2', 2, '', 'w5b4-m2');
  PERFORM public.submit_answer_attempt(auth.uid(), 'course_math_01', 'skill_math_addition', 'lesson_math_starter', 'q_pilot_lesson_math_starter_3', 1, '', 'w5b4-m3');
  PERFORM public.submit_answer_attempt(auth.uid(), 'course_math_01', 'skill_math_addition', 'lesson_math_starter', 'q_pilot_lesson_math_starter_4', 2, '', 'w5b4-m4');
  PERFORM public.submit_answer_attempt(auth.uid(), 'course_math_01', 'skill_math_addition', 'lesson_math_starter', 'q_pilot_lesson_math_starter_5', 0, '', 'w5b4-m5');
  PERFORM public.complete_lesson('lesson_math_starter', 'course_math_01');
END;
$$;
RESET ROLE;

-- Age all 5 attempts back by 8 days while preserving relative chronological ordering
UPDATE public.answer_attempts
SET created_at = created_at - interval '8 days'
WHERE user_id = '00000000-0000-0000-0000-00000000b541';

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  v_nodes JSONB;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b541', true);

  v_nodes := public.get_math_progression();
  PERFORM pg_temp.assert_w5_b4(
    v_nodes->0->>'review_due' = 'true',
    'FIX-P1-47: mastered Math objective becomes review_due after 8 days'
  );

  -- Wrong answer on 1 retrieval item (drops 5/5 -> 4/5, still mastered >=4/5, must NOT clear review_due!)
  PERFORM public.submit_answer_attempt(
    auth.uid(), 'course_math_01', 'skill_math_addition', 'lesson_math_starter',
    'q_pilot_lesson_math_starter_4', 0, '', 'w5b4-wrong-retrieval-4'
  );
  v_nodes := public.get_math_progression();
  PERFORM pg_temp.assert_w5_b4(
    v_nodes->0->>'review_due' = 'true',
    'FIX-P1-47: wrong single retrieval attempt on 5/5->4/5 mastered node does NOT falsely clear review_due'
  );

  -- Correct answer on ONLY ONE retrieval item (_4, without touching _5!) clears review_due immediately!
  PERFORM public.submit_answer_attempt(
    auth.uid(), 'course_math_01', 'skill_math_addition', 'lesson_math_starter',
    'q_pilot_lesson_math_starter_4', 2, '', 'w5b4-correct-single-retrieval-4'
  );
  v_nodes := public.get_math_progression();
  PERFORM pg_temp.assert_w5_b4(
    v_nodes->0->>'review_due' = 'false'
    AND v_nodes->0->>'status' = 'completed',
    'FIX-P1-47: single correct retrieval check immediately clears sticky review_due without requiring all retrieval items to be re-answered'
  );

  -- 4d. can_open_math_lesson('lesson_math_starter') short-circuits without evaluating math_progression
  PERFORM pg_temp.assert_w5_b4(
    public.can_open_math_lesson('lesson_math_starter') = true
    AND public.can_open_math_lesson('lesson_math_prealgebra_bridge') = true
    AND public.can_open_math_lesson('lesson_math_graphs_03') = false,
    'FIX-P1-47 / FIX-P1-51: can_open_math_lesson preserves starter/bridge openability and downstream pilot lock'
  );
END;
$$;
RESET ROLE;

-- 4e. FIX-P1-47 / W1-B4 (FIX-P1-17): 4/5 mastery with 5th item WRONG -> 8d elapsed -> Day-8 slip (4/5 -> 3/5) keeps ever_mastered = true & downstream unlocked
SET LOCAL ROLE authenticated;
DO $$
DECLARE
  v_nodes JSONB;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b544', true);

  -- Items 1..4 correct, item 5 WRONG -> 4/5 = 80% (>= 80%, 5 items, 2 checkpoints -> mastered!)
  PERFORM public.submit_answer_attempt(auth.uid(), 'course_math_01', 'skill_math_addition', 'lesson_math_starter', 'q_pilot_lesson_math_starter_1', 0, '', 'w5b4-4of5-1');
  PERFORM public.submit_answer_attempt(auth.uid(), 'course_math_01', 'skill_math_addition', 'lesson_math_starter', 'q_pilot_lesson_math_starter_2', 2, '', 'w5b4-4of5-2');
  PERFORM public.submit_answer_attempt(auth.uid(), 'course_math_01', 'skill_math_addition', 'lesson_math_starter', 'q_pilot_lesson_math_starter_3', 1, '', 'w5b4-4of5-3');
  PERFORM public.submit_answer_attempt(auth.uid(), 'course_math_01', 'skill_math_addition', 'lesson_math_starter', 'q_pilot_lesson_math_starter_4', 2, '', 'w5b4-4of5-4');
  PERFORM public.submit_answer_attempt(auth.uid(), 'course_math_01', 'skill_math_addition', 'lesson_math_starter', 'q_pilot_lesson_math_starter_5', 1, '', 'w5b4-4of5-5-wrong');
  PERFORM public.complete_lesson('lesson_math_starter', 'course_math_01');

  v_nodes := public.get_math_progression();
  PERFORM pg_temp.assert_w5_b4(
    v_nodes->0->>'status' = 'completed'
    AND v_nodes->1->>'status' <> 'locked',
    'FIX-P1-47: 4/5 with 5th item wrong achieves initial Math mastery and unlocks node_math_multiplication'
  );
END;
$$;
RESET ROLE;

UPDATE public.answer_attempts
SET created_at = created_at - interval '8 days'
WHERE user_id = '00000000-0000-0000-0000-00000000b544';

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  v_nodes JSONB;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b544', true);

  -- Day-8 review slip on item 4 drops score 4/5 -> 3/5 (60% < 80%): ever_mastered MUST remain true so node_math_multiplication stays unlocked!
  PERFORM public.submit_answer_attempt(
    auth.uid(), 'course_math_01', 'skill_math_addition', 'lesson_math_starter',
    'q_pilot_lesson_math_starter_4', 0, '', 'w5b4-4of5-day8-slip'
  );
  v_nodes := public.get_math_progression();
  PERFORM pg_temp.assert_w5_b4(
    v_nodes->0->>'status' = 'reinforcement'
    AND v_nodes->1->>'id' = 'node_math_multiplication'
    AND v_nodes->1->>'status' <> 'locked'
    AND public.can_open_math_lesson('lesson_math_foundation_02') = true,
    'FIX-P1-47: 4/5 (5th item wrong) historical mastery survives Day-8 review slip (4/5 -> 3/5) without re-locking downstream Math nodes'
  );
END;
$$;
RESET ROLE;

-- 4f. FIX-P1-51 & FIX-P1-50: English spoiled-choice retry executes 0 Seq Scans on public.lessons
--     and submit_answer_attempt returns authoritative streak_days, last_activity_date, and effective_attempt_count
DO $$
DECLARE
  v_eng_lesson_id TEXT;
  v_eng_skill_id TEXT;
  v_eng_qid TEXT;
  v_eng_correct INT;
  v_eng_wrong INT;
  v_seq_before BIGINT;
  v_seq_after BIGINT;
  v_res_wrong JSONB;
  v_res_right JSONB;
  v_res_replay JSONB;
  v_today DATE := (now() AT TIME ZONE 'Asia/Tashkent')::date;
BEGIN
  SELECT l.id,
         COALESCE(NULLIF(COALESCE(q.elem->>'skillId', q.elem->>'skill_id'), ''), l.skill_id),
         q.elem->>'id',
         COALESCE((q.elem->>'correctIndex')::int, (q.elem->>'correct_index')::int, 0)
  INTO v_eng_lesson_id, v_eng_skill_id, v_eng_qid, v_eng_correct
  FROM public.lessons l
  CROSS JOIN LATERAL (
    SELECT COALESCE(s->'interactiveQuestion', s->'interactive_question') AS elem
    FROM jsonb_array_elements(l.steps) s
  ) q
  WHERE l.course_id = 'course_eng_01'
    AND l.is_published
    AND NOT l.is_archived
    AND jsonb_typeof(q.elem) = 'object'
    AND COALESCE(NULLIF(COALESCE(q.elem->>'questionType', q.elem->>'question_type', q.elem->>'mode', ''), ''), 'multiple_choice') = 'multiple_choice'
    AND jsonb_typeof(q.elem->'options') = 'array'
    AND jsonb_array_length(q.elem->'options') >= 2
  ORDER BY l.id
  LIMIT 1;

  v_eng_wrong := CASE WHEN v_eng_correct = 0 THEN 1 ELSE 0 END;

  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b545', true);

  SELECT COALESCE(seq_scan, 0) INTO v_seq_before FROM pg_stat_user_tables WHERE schemaname = 'public' AND relname = 'lessons';

  v_res_wrong := public.submit_answer_attempt(
    auth.uid(), 'course_eng_01', v_eng_skill_id, v_eng_lesson_id, v_eng_qid, v_eng_wrong, '', 'w5b4-eng-retry-w'
  );
  v_res_right := public.submit_answer_attempt(
    auth.uid(), 'course_eng_01', v_eng_skill_id, v_eng_lesson_id, v_eng_qid, v_eng_correct, '', 'w5b4-eng-retry-r'
  );
  v_res_replay := public.submit_answer_attempt(
    auth.uid(), 'course_eng_01', v_eng_skill_id, v_eng_lesson_id, v_eng_qid, v_eng_correct, '', 'w5b4-eng-retry-r'
  );

  SELECT COALESCE(seq_scan, 0) INTO v_seq_after FROM pg_stat_user_tables WHERE schemaname = 'public' AND relname = 'lessons';
  EXECUTE 'RESET ROLE';

  PERFORM pg_temp.assert_w5_b4(
    (v_res_right->>'is_correct')::boolean = true
    AND (v_res_right->>'streak_days')::int = 1
    AND (v_res_right->>'last_activity_date')::date = v_today
    AND (v_res_right->>'effective_attempt_count')::int >= 1
    AND (v_res_replay->>'already_processed')::boolean = true
    AND (v_res_replay->>'streak_days')::int = 1
    AND (v_res_replay->>'effective_attempt_count')::int >= 1,
    'FIX-P1-50 / FIX-P2-26: submit_answer_attempt returns authoritative streak_days, last_activity_date, and effective_attempt_count on fresh and replay calls'
  );

  PERFORM pg_temp.assert_w5_b4(
    v_seq_after = v_seq_before,
    'FIX-P1-51: English spoiled-choice retry + idempotent replay executes 0 Seq Scans on public.lessons (delta: ' || (v_seq_after - v_seq_before) || ')'
  );
END;
$$;

-- ============================================================================
-- 5. FIX-P1-50: get_completed_roadmap_node_ids() server-side join (no .in(...) HTTP 414)
-- ============================================================================
DO $$
BEGIN
  -- Seed 520 synthetic published completed lessons + 5 active roadmap nodes for learner b543
  INSERT INTO public.lessons (id, course_id, skill_id, title, summary, estimated_minutes, steps, is_published, is_archived)
  SELECT
    'lesson_w5b4_bulk_' || g,
    'course_eng_01',
    'skill_eng_vocab',
    'Bulk Lesson ' || g,
    'Summary',
    5,
    '[]'::jsonb,
    true,
    false
  FROM generate_series(1, 520) AS g;

  INSERT INTO public.roadmap_nodes (id, course_id, skill_id, title, description, order_index, target_lesson_id, is_active)
  SELECT
    'node_w5b4_bulk_' || g,
    'course_eng_01',
    'skill_eng_vocab',
    'Node ' || g,
    'Desc',
    900 + g,
    'lesson_w5b4_bulk_' || (g * 80),
    (g <= 5)
  FROM generate_series(1, 6) AS g;

  INSERT INTO public.lesson_progress (user_id, course_id, lesson_id, status, completed_at)
  SELECT
    '00000000-0000-0000-0000-00000000b543'::uuid,
    'course_eng_01',
    'lesson_w5b4_bulk_' || g,
    'completed',
    now()
  FROM generate_series(1, 520) AS g;

  -- Also insert another user's completed starter lesson to verify strict caller isolation
  INSERT INTO public.lesson_progress (user_id, course_id, lesson_id, status, completed_at)
  VALUES ('00000000-0000-0000-0000-00000000b542'::uuid, 'course_it', 'lesson_it_starter', 'completed', now());
END;
$$;

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  v_node_ids TEXT[];
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b543', true);

  SELECT array_agg(node_id ORDER BY node_id)
  INTO v_node_ids
  FROM public.get_completed_roadmap_node_ids() AS node_id;

  PERFORM pg_temp.assert_w5_b4(
    v_node_ids = ARRAY[
      'node_w5b4_bulk_1',
      'node_w5b4_bulk_2',
      'node_w5b4_bulk_3',
      'node_w5b4_bulk_4',
      'node_w5b4_bulk_5'
    ]
    AND NOT has_function_privilege('anon', 'public.get_completed_roadmap_node_ids()', 'EXECUTE'),
    'FIX-P1-50: get_completed_roadmap_node_ids() returns exact active completed roadmap nodes across 520+ completed lessons with strict RLS isolation'
  );
END;
$$;
RESET ROLE;

-- ============================================================================
-- 6. FIX-P2-26 & FIX-P2-30: Stale multi-day streak decay in record_learning_activity,
--    60-second heartbeat streak activation, and unified 'learning:' advisory lock
-- ============================================================================
UPDATE public.gamification_profiles
SET streak_days = 9,
    last_activity_date = (now() AT TIME ZONE 'Asia/Tashkent')::date - 5,
    updated_at = now() - interval '5 days'
WHERE user_id = '00000000-0000-0000-0000-00000000b542';

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  v_res JSONB;
  v_hb JSONB;
  v_session_id UUID := gen_random_uuid();
  v_fn_src TEXT;
  v_tashkent_today DATE := (now() AT TIME ZONE 'Asia/Tashkent')::date;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b542', true);

  -- Calling record_learning_activity with 0 meaningful activity today after a 5-day gap must decay streak to 0!
  v_res := public.record_learning_activity(v_tashkent_today);
  PERFORM pg_temp.assert_w5_b4(
    (v_res->>'streak_days')::int = 0
    AND (SELECT streak_days FROM public.gamification_profiles WHERE user_id = auth.uid()) = 0,
    'FIX-P2-26: record_learning_activity decays stale multi-day streak_days to 0 when no activity exists today'
  );

  -- Also verify v_last IS NULL with non-zero streak_days decays to 0 when no activity exists today
  RESET ROLE;
  UPDATE public.gamification_profiles
  SET streak_days = 4,
      last_activity_date = NULL
  WHERE user_id = '00000000-0000-0000-0000-00000000b542';
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b542', true);
  v_res := public.record_learning_activity(v_tashkent_today);
  PERFORM pg_temp.assert_w5_b4(
    (v_res->>'streak_days')::int = 0
    AND (SELECT streak_days FROM public.gamification_profiles WHERE user_id = auth.uid()) = 0,
    'FIX-P2-26: record_learning_activity decays streak_days to 0 when last_activity_date IS NULL and no activity exists today'
  );

  -- Verify record_session_heartbeat uses unified 'learning:' advisory lock (not disjoint 'heartbeat:')
  SELECT lower(pg_get_functiondef('public.record_session_heartbeat(uuid, text, text, text)'::regprocedure))
  INTO v_fn_src;

  PERFORM pg_temp.assert_w5_b4(
    v_fn_src LIKE '%''learning:''%'
    AND v_fn_src NOT LIKE '%''heartbeat:''%',
    'FIX-P2-30: record_session_heartbeat serializes on unified learning:<uid> advisory lock eliminating daily_learning_stats lock inversion'
  );

  -- Initial heartbeat + two 35s-spaced heartbeats accumulate >= 60s active time today -> triggers record_learning_activity and sets streak_days = 1!
  PERFORM public.record_session_heartbeat(v_session_id, 'course_eng_01', 'lesson_eng_starter', 'web');
  RESET ROLE;
  UPDATE public.learning_sessions
  SET last_heartbeat_at = now() - interval '35 seconds'
  WHERE user_id = '00000000-0000-0000-0000-00000000b542';
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b542', true);
  v_hb := public.record_session_heartbeat(v_session_id, 'course_eng_01', 'lesson_eng_starter', 'web');
  RESET ROLE;
  UPDATE public.learning_sessions
  SET last_heartbeat_at = now() - interval '35 seconds'
  WHERE user_id = '00000000-0000-0000-0000-00000000b542';
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b542', true);
  v_hb := public.record_session_heartbeat(v_session_id, 'course_eng_01', 'lesson_eng_starter', 'web');

  PERFORM pg_temp.assert_w5_b4(
    (v_hb->>'total_session_active_seconds')::int >= 60
    AND (SELECT streak_days FROM public.gamification_profiles WHERE user_id = auth.uid()) = 1
    AND (SELECT last_activity_date FROM public.gamification_profiles WHERE user_id = auth.uid()) = v_tashkent_today,
    'FIX-P2-26 / FIX-P2-30: reaching 60s of verified session heartbeat activity advances daily streak cleanly to 1'
  );
END;
$$;
RESET ROLE;

ROLLBACK;
