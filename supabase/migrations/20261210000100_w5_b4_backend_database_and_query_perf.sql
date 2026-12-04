-- Wave 5 · Batch W5-B4: Backend, Database & Query Performance Remediation
-- Scope:
--   * FIX-P1-47 (SEC9-06): Targetlist-prunable & single-evaluation learner_lessons Math unlock check,
--     complete foreign-key B-tree index coverage across public & bilimyol_private, and single-item
--     retrieval review_due clearing (max vs sticky min) + fast historical_mastery in math_progression.
--   * FIX-P1-50 (PERF10-01): Server-side get_completed_roadmap_node_ids() eliminating client .in(...)
--     HTTP 414 URI overflow and sequential round-trip on learner profile hydration.
--   * FIX-P1-51 (PERF10-02): Write-time sanitize_learner_content pre-computation triggers & strict
--     column-level privilege isolation on public.lessons / public.generated_lessons, hot-path composite
--     indexes for submit_answer_attempt & advance_placement, and RPC/role lock & statement timeouts.
--   * FIX-P2-26 (SEC9-13): security_barrier = true on all 4 owner-executed views, (SELECT auth.uid())
--     & (SELECT public.is_admin()) InitPlan wrapping across all public RLS policies, and multi-day
--     stale streak decay in record_learning_activity.
--   * FIX-P2-30 (PERF10-08): Partial-indexed award_xp lookups, single-pass complete_lesson (Math
--     progression & non-Math set-based DISTINCT ON), unified 'learning:<uid>' advisory lock + 60s
--     streak activation in record_session_heartbeat, and duplicate idx_daily_stats_user_date removal.

BEGIN;

-- ============================================================================
-- 1. Foreign-Key Coverage, Hot-Path Query Indexes & Duplicate Index Cleanup
--    (FIX-P1-47, FIX-P1-51, FIX-P2-30)
-- ============================================================================

-- Remove duplicate index on daily_learning_stats (covered by UNIQUE (user_id, activity_date))
DROP INDEX IF EXISTS public.idx_daily_stats_user_date;

-- bilimyol_private FK & log indexes
CREATE INDEX IF NOT EXISTS idx_ai_tutor_logs_user_created
  ON bilimyol_private.ai_tutor_logs (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_placement_sessions_course_id
  ON bilimyol_private.placement_sessions (course_id);

-- public.ai_practice_items FK indexes
CREATE INDEX IF NOT EXISTS idx_ai_practice_items_course_skill
  ON public.ai_practice_items (course_id, skill_id);

CREATE INDEX IF NOT EXISTS idx_ai_practice_items_skill_id
  ON public.ai_practice_items (skill_id);

-- public.ai_recommendations FK indexes
CREATE INDEX IF NOT EXISTS idx_ai_recommendations_user_id
  ON public.ai_recommendations (user_id);

CREATE INDEX IF NOT EXISTS idx_ai_recommendations_course_id
  ON public.ai_recommendations (course_id);

CREATE INDEX IF NOT EXISTS idx_ai_recommendations_skill_id
  ON public.ai_recommendations (skill_id);

-- public.answer_attempts FK & hot-path composite/partial indexes
CREATE INDEX IF NOT EXISTS idx_answer_attempts_course_skill
  ON public.answer_attempts (course_id, skill_id);

CREATE INDEX IF NOT EXISTS idx_answer_attempts_skill_id
  ON public.answer_attempts (skill_id);

CREATE INDEX IF NOT EXISTS idx_answer_attempts_user_created_desc
  ON public.answer_attempts (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_answer_attempts_user_math_checkpoint
  ON public.answer_attempts (user_id, course_id, skill_id, lesson_id, question_id, created_at DESC, id DESC)
  INCLUDE (is_correct);

CREATE INDEX IF NOT EXISTS idx_answer_attempts_user_course_lesson_sq_latest
  ON public.answer_attempts (user_id, course_id, lesson_id, skill_id, question_id, created_at DESC, id DESC)
  INCLUDE (is_correct);

CREATE INDEX IF NOT EXISTS idx_answer_attempts_user_course_skill_q_latest
  ON public.answer_attempts (user_id, course_id, skill_id, question_id, created_at DESC, id DESC)
  INCLUDE (lesson_id, is_correct);

CREATE INDEX IF NOT EXISTS idx_answer_attempts_user_course_skill_q_first
  ON public.answer_attempts (user_id, course_id, skill_id, question_id, created_at ASC, id ASC)
  INCLUDE (lesson_id, is_correct);

CREATE INDEX IF NOT EXISTS idx_answer_attempts_user_course_q_latest
  ON public.answer_attempts (user_id, course_id, question_id, created_at DESC, id DESC)
  INCLUDE (is_correct);

CREATE INDEX IF NOT EXISTS idx_answer_attempts_user_question_correct
  ON public.answer_attempts (user_id, question_id)
  WHERE is_correct = true;

CREATE INDEX IF NOT EXISTS idx_answer_attempts_user_course_lesson_correct
  ON public.answer_attempts (user_id, course_id, lesson_id)
  WHERE is_correct = true;

-- public.courses, generated_lessons, learner_profiles, learner_skill_scores
CREATE INDEX IF NOT EXISTS idx_courses_starter_lesson_id
  ON public.courses (starter_lesson_id);

CREATE INDEX IF NOT EXISTS idx_generated_lessons_created_by
  ON public.generated_lessons (created_by);

CREATE INDEX IF NOT EXISTS idx_generated_lessons_skill_id
  ON public.generated_lessons (skill_id);

CREATE INDEX IF NOT EXISTS idx_learner_profiles_selected_course_id
  ON public.learner_profiles (selected_course_id);

CREATE INDEX IF NOT EXISTS idx_learner_skill_scores_course_skill
  ON public.learner_skill_scores (course_id, skill_id);

CREATE INDEX IF NOT EXISTS idx_learner_skill_scores_skill_id
  ON public.learner_skill_scores (skill_id);

-- public.learning_sessions, lesson_attempts, lesson_progress, lessons
CREATE INDEX IF NOT EXISTS idx_learning_sessions_course_id
  ON public.learning_sessions (course_id);

CREATE INDEX IF NOT EXISTS idx_learning_sessions_user_heartbeat
  ON public.learning_sessions (user_id, last_heartbeat_at DESC);

CREATE INDEX IF NOT EXISTS idx_lesson_attempts_user_id
  ON public.lesson_attempts (user_id);

CREATE INDEX IF NOT EXISTS idx_lesson_progress_course_id
  ON public.lesson_progress (course_id);

CREATE INDEX IF NOT EXISTS idx_lessons_skill_id
  ON public.lessons (skill_id);

-- public.placement_answers & public.placement_attempts
CREATE INDEX IF NOT EXISTS idx_placement_answers_attempt_id
  ON public.placement_answers (attempt_id, created_at ASC, id ASC);

CREATE INDEX IF NOT EXISTS idx_placement_answers_question_id
  ON public.placement_answers (question_id);

CREATE INDEX IF NOT EXISTS idx_placement_answers_user_id
  ON public.placement_answers (user_id);

CREATE INDEX IF NOT EXISTS idx_placement_attempts_user_course_completed
  ON public.placement_attempts (user_id, course_id, completed_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_placement_attempts_user_completed_desc
  ON public.placement_attempts (user_id, completed_at DESC);

CREATE INDEX IF NOT EXISTS idx_placement_attempts_course_weakest_skill
  ON public.placement_attempts (course_id, weakest_skill_id);

CREATE INDEX IF NOT EXISTS idx_placement_attempts_weakest_skill_id
  ON public.placement_attempts (weakest_skill_id);

-- public.questions FK & placement/catalogue hot-path indexes
CREATE INDEX IF NOT EXISTS idx_questions_skill_id
  ON public.questions (skill_id);

CREATE INDEX IF NOT EXISTS idx_questions_placement_lookup
  ON public.questions (course_id, is_placement, is_archived, skill_id, difficulty, id);

CREATE INDEX IF NOT EXISTS idx_questions_active_placement
  ON public.questions (course_id, skill_id, difficulty, id)
  WHERE is_placement = true AND is_archived = false;

CREATE INDEX IF NOT EXISTS idx_questions_course_curated_created
  ON public.questions (course_id, is_curated, is_archived, created_at DESC, id);

-- public.reinforcement_attempts & public.roadmap_nodes
CREATE INDEX IF NOT EXISTS idx_reinforcement_attempts_course_skill
  ON public.reinforcement_attempts (course_id, skill_id);

CREATE INDEX IF NOT EXISTS idx_reinforcement_attempts_skill_id
  ON public.reinforcement_attempts (skill_id);

CREATE INDEX IF NOT EXISTS idx_reinforcement_attempts_user_created_desc
  ON public.reinforcement_attempts (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_roadmap_nodes_course_skill
  ON public.roadmap_nodes (course_id, skill_id);

CREATE INDEX IF NOT EXISTS idx_roadmap_nodes_skill_id
  ON public.roadmap_nodes (skill_id);

CREATE INDEX IF NOT EXISTS idx_roadmap_nodes_target_lesson_id
  ON public.roadmap_nodes (target_lesson_id);

-- ============================================================================
-- 2. Write-Time Content Pre-Sanitization & Strict Column ACL Isolation
--    (FIX-P1-51)
-- ============================================================================

ALTER TABLE public.lessons
  ADD COLUMN IF NOT EXISTS sanitized_steps JSONB,
  ADD COLUMN IF NOT EXISTS sanitized_reinforcement_exercise JSONB,
  ADD COLUMN IF NOT EXISTS sanitized_alternate_exercise JSONB;

ALTER TABLE public.generated_lessons
  ADD COLUMN IF NOT EXISTS sanitized_steps JSONB,
  ADD COLUMN IF NOT EXISTS sanitized_questions JSONB;

REVOKE ALL (sanitized_steps, sanitized_reinforcement_exercise, sanitized_alternate_exercise)
  ON public.lessons FROM PUBLIC, anon, authenticated;

REVOKE ALL (sanitized_steps, sanitized_questions)
  ON public.generated_lessons FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION bilimyol_private.sync_lessons_sanitized_content()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  NEW.sanitized_steps := COALESCE(
    public.sanitize_learner_content(COALESCE(NEW.steps, '[]'::pg_catalog.jsonb)),
    '[]'::pg_catalog.jsonb
  );
  NEW.sanitized_reinforcement_exercise := CASE
    WHEN NEW.reinforcement_exercise IS NULL THEN NULL
    ELSE public.sanitize_learner_content(NEW.reinforcement_exercise)
  END;
  NEW.sanitized_alternate_exercise := CASE
    WHEN NEW.alternate_exercise IS NULL THEN NULL
    ELSE public.sanitize_learner_content(NEW.alternate_exercise)
  END;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION bilimyol_private.sync_lessons_sanitized_content() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_lessons_sync_sanitized_content ON public.lessons;
CREATE TRIGGER trg_lessons_sync_sanitized_content
  BEFORE INSERT OR UPDATE OF steps, reinforcement_exercise, alternate_exercise,
    sanitized_steps, sanitized_reinforcement_exercise, sanitized_alternate_exercise
  ON public.lessons
  FOR EACH ROW
  EXECUTE FUNCTION bilimyol_private.sync_lessons_sanitized_content();

CREATE OR REPLACE FUNCTION bilimyol_private.sync_generated_lessons_sanitized_content()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  NEW.sanitized_steps := COALESCE(
    public.sanitize_learner_content(COALESCE(NEW.steps, '[]'::pg_catalog.jsonb)),
    '[]'::pg_catalog.jsonb
  );
  NEW.sanitized_questions := COALESCE(
    public.sanitize_learner_content(COALESCE(NEW.questions, '[]'::pg_catalog.jsonb)),
    '[]'::pg_catalog.jsonb
  );
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION bilimyol_private.sync_generated_lessons_sanitized_content() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_generated_lessons_sync_sanitized_content ON public.generated_lessons;
CREATE TRIGGER trg_generated_lessons_sync_sanitized_content
  BEFORE INSERT OR UPDATE OF steps, questions, sanitized_steps, sanitized_questions
  ON public.generated_lessons
  FOR EACH ROW
  EXECUTE FUNCTION bilimyol_private.sync_generated_lessons_sanitized_content();

-- Backfill pre-sanitized columns idempotently
UPDATE public.lessons
SET sanitized_steps = COALESCE(
      public.sanitize_learner_content(COALESCE(steps, '[]'::pg_catalog.jsonb)),
      '[]'::pg_catalog.jsonb
    ),
    sanitized_reinforcement_exercise = CASE
      WHEN reinforcement_exercise IS NULL THEN NULL
      ELSE public.sanitize_learner_content(reinforcement_exercise)
    END,
    sanitized_alternate_exercise = CASE
      WHEN alternate_exercise IS NULL THEN NULL
      ELSE public.sanitize_learner_content(alternate_exercise)
    END
WHERE sanitized_steps IS NULL
   OR (reinforcement_exercise IS NOT NULL AND sanitized_reinforcement_exercise IS NULL)
   OR (alternate_exercise IS NOT NULL AND sanitized_alternate_exercise IS NULL);

UPDATE public.generated_lessons
SET sanitized_steps = COALESCE(
      public.sanitize_learner_content(COALESCE(steps, '[]'::pg_catalog.jsonb)),
      '[]'::pg_catalog.jsonb
    ),
    sanitized_questions = COALESCE(
      public.sanitize_learner_content(COALESCE(questions, '[]'::pg_catalog.jsonb)),
      '[]'::pg_catalog.jsonb
    )
WHERE sanitized_steps IS NULL
   OR sanitized_questions IS NULL;

-- ============================================================================
-- 3. Math Progression: Single-Retrieval review_due Fix & O(A) Historical Mastery
--    (FIX-P1-47)
-- ============================================================================

CREATE OR REPLACE FUNCTION bilimyol_private.math_lesson_ever_mastered(
  p_uid uuid,
  p_lesson_id text,
  p_min_items integer,
  p_min_accuracy integer,
  p_min_checkpoints integer
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SET search_path TO ''
AS $function$
DECLARE
  v_rec RECORD;
  v_seen JSONB := '{}'::pg_catalog.jsonb;
  v_cp_counts JSONB := '{}'::pg_catalog.jsonb;
  v_prev TEXT;
  v_prev_cp INT;
  v_answered INT := 0;
  v_correct INT := 0;
  v_checkpoints INT := 0;
BEGIN
  IF p_uid IS NULL OR p_lesson_id IS NULL THEN
    RETURN false;
  END IF;

  FOR v_rec IN
    SELECT a.question_id, item.checkpoint, COALESCE(a.is_correct, false) AS is_correct
    FROM bilimyol_private.math_pilot_items item
    JOIN public.answer_attempts a
      ON a.user_id = p_uid
     AND a.course_id = 'course_math_01'
     AND a.skill_id = item.skill_id
     AND a.lesson_id = item.lesson_id
     AND a.question_id = item.question_id
    WHERE item.lesson_id = p_lesson_id
    ORDER BY a.created_at ASC, a.id ASC
  LOOP
    v_prev := v_seen ->> v_rec.question_id;
    IF v_prev IS NULL THEN
      v_answered := v_answered + 1;
      IF v_rec.is_correct THEN
        v_correct := v_correct + 1;
        v_prev_cp := COALESCE((v_cp_counts ->> v_rec.checkpoint)::INT, 0);
        IF v_prev_cp = 0 THEN
          v_checkpoints := v_checkpoints + 1;
        END IF;
        v_cp_counts := pg_catalog.jsonb_set(
          v_cp_counts,
          ARRAY[v_rec.checkpoint],
          pg_catalog.to_jsonb(v_prev_cp + 1),
          true
        );
      END IF;
      v_seen := pg_catalog.jsonb_set(
        v_seen,
        ARRAY[v_rec.question_id],
        pg_catalog.to_jsonb(v_rec.is_correct),
        true
      );
    ELSIF (v_prev = 'true') IS DISTINCT FROM v_rec.is_correct THEN
      IF v_rec.is_correct THEN
        v_correct := v_correct + 1;
        v_prev_cp := COALESCE((v_cp_counts ->> v_rec.checkpoint)::INT, 0);
        IF v_prev_cp = 0 THEN
          v_checkpoints := v_checkpoints + 1;
        END IF;
        v_cp_counts := pg_catalog.jsonb_set(
          v_cp_counts,
          ARRAY[v_rec.checkpoint],
          pg_catalog.to_jsonb(v_prev_cp + 1),
          true
        );
      ELSE
        v_correct := v_correct - 1;
        v_prev_cp := COALESCE((v_cp_counts ->> v_rec.checkpoint)::INT, 0) - 1;
        IF v_prev_cp <= 0 THEN
          v_checkpoints := v_checkpoints - 1;
          v_prev_cp := 0;
        END IF;
        v_cp_counts := pg_catalog.jsonb_set(
          v_cp_counts,
          ARRAY[v_rec.checkpoint],
          pg_catalog.to_jsonb(v_prev_cp),
          true
        );
      END IF;
      v_seen := pg_catalog.jsonb_set(
        v_seen,
        ARRAY[v_rec.question_id],
        pg_catalog.to_jsonb(v_rec.is_correct),
        true
      );
    END IF;

    IF v_rec.is_correct
       AND v_answered >= p_min_items
       AND 100 * v_correct >= p_min_accuracy * v_answered
       AND v_checkpoints >= p_min_checkpoints
    THEN
      RETURN true;
    END IF;
  END LOOP;

  RETURN false;
END;
$function$;

REVOKE ALL ON FUNCTION bilimyol_private.math_lesson_ever_mastered(uuid, text, integer, integer, integer)
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.unlocked_math_lesson_ids_arr()
RETURNS text[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
SET lock_timeout TO '3s'
SET statement_timeout TO '8s'
AS $function$
  SELECT COALESCE(pg_catalog.array_agg(u.target_lesson_id), '{}'::text[])
  FROM public.unlocked_math_lesson_ids() AS u(target_lesson_id);
$function$;

REVOKE ALL ON FUNCTION public.unlocked_math_lesson_ids_arr()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unlocked_math_lesson_ids_arr()
  TO authenticated, service_role;

CREATE OR REPLACE FUNCTION bilimyol_private.math_progression(p_uid uuid)
RETURNS TABLE(
  id text,
  course_id text,
  skill_id text,
  title text,
  description text,
  prerequisites jsonb,
  target_lesson_id text,
  estimated_minutes integer,
  order_index numeric,
  status text,
  mastery_state text,
  answered integer,
  correct integer,
  required_items integer,
  required_score integer,
  passed_checkpoints integer,
  required_checkpoints integer,
  review_due boolean,
  is_optional boolean
)
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  WITH RECURSIVE objectives AS MATERIALIZED (
    SELECT * FROM bilimyol_private.math_pilot_objectives
  ),
  dependencies AS (
    SELECT n.id AS target_id, parent.id AS ancestor_id
    FROM objectives n
    CROSS JOIN LATERAL pg_catalog.jsonb_array_elements_text(n.prerequisites) AS parent(id)
    UNION
    SELECT d.target_id, parent.id
    FROM dependencies d
    JOIN objectives n ON n.id = d.ancestor_id
    CROSS JOIN LATERAL pg_catalog.jsonb_array_elements_text(n.prerequisites) AS parent(id)
  ),
  placement_context AS MATERIALIZED (
    SELECT
      CASE
        WHEN p_uid IS NULL THEN '{}'::pg_catalog.jsonb
        WHEN lp.placement_skill_scores_by_course IS NOT NULL
          AND lp.placement_skill_scores_by_course ? 'course_math_01'
          AND pg_catalog.jsonb_typeof(lp.placement_skill_scores_by_course->'course_math_01') = 'object'
          AND (lp.placement_skill_scores_by_course->'course_math_01') <> '{}'::pg_catalog.jsonb
        THEN lp.placement_skill_scores_by_course->'course_math_01'
        WHEN latest_plc.id IS NOT NULL THEN COALESCE(
          (bilimyol_private.compute_placement_skill_scores(
            'course_math_01',
            COALESCE(
              (
                SELECT pg_catalog.jsonb_agg(
                  pg_catalog.jsonb_build_object(
                    'question_id', ans.question_id,
                    'selected_index', ans.selected_index
                  )
                  ORDER BY ans.created_at ASC, ans.id ASC
                )
                FROM public.placement_answers ans
                WHERE ans.attempt_id = latest_plc.id
              ),
              '[]'::pg_catalog.jsonb
            )
          ))->'skill_scores',
          '{}'::pg_catalog.jsonb
        )
        ELSE '{}'::pg_catalog.jsonb
      END AS scores
    FROM (SELECT 1) seed
    LEFT JOIN public.learner_profiles lp ON lp.user_id = p_uid
    LEFT JOIN LATERAL (
      SELECT pa.id
      FROM public.placement_attempts pa
      WHERE p_uid IS NOT NULL
        AND pa.user_id = p_uid
        AND pa.course_id = 'course_math_01'
      ORDER BY pa.completed_at DESC, pa.id DESC
      LIMIT 1
    ) latest_plc ON true
  ),
  evidence AS MATERIALIZED (
    SELECT
      item.lesson_id,
      pg_catalog.count(a.id)::INT AS answered,
      pg_catalog.count(a.id) FILTER (WHERE a.is_correct)::INT AS correct,
      pg_catalog.count(DISTINCT item.checkpoint) FILTER (WHERE a.is_correct)::INT AS checkpoints,
      pg_catalog.max(a.created_at) FILTER (WHERE item.checkpoint = 'retrieval' AND a.is_correct) AS last_retrieval
    FROM bilimyol_private.math_pilot_items item
    LEFT JOIN LATERAL (
      SELECT attempt.id, attempt.is_correct, attempt.created_at
      FROM public.answer_attempts attempt
      WHERE p_uid IS NOT NULL
        AND attempt.user_id = p_uid
        AND attempt.course_id = 'course_math_01'
        AND attempt.skill_id = item.skill_id
        AND attempt.lesson_id = item.lesson_id
        AND attempt.question_id = item.question_id
      ORDER BY attempt.created_at DESC, attempt.id DESC
      LIMIT 1
    ) a ON true
    GROUP BY item.lesson_id
  ),
  historical_mastery AS MATERIALIZED (
    SELECT
      obj.target_lesson_id AS lesson_id,
      CASE
        WHEN p_uid IS NULL OR COALESCE(e.answered, 0) < pol.min_items THEN false
        WHEN e.answered >= pol.min_items
          AND 100 * e.correct >= pol.min_accuracy * e.answered
          AND e.checkpoints >= pol.min_checkpoints
        THEN true
        ELSE bilimyol_private.math_lesson_ever_mastered(
          p_uid,
          obj.target_lesson_id,
          pol.min_items,
          pol.min_accuracy,
          pol.min_checkpoints
        )
      END AS ever_mastered
    FROM objectives obj
    CROSS JOIN bilimyol_private.math_pilot_policy pol
    LEFT JOIN evidence e ON e.lesson_id = obj.target_lesson_id
  ),
  retrieval_srs AS MATERIALIZED (
    SELECT
      r_item.lesson_id,
      COALESCE(pg_catalog.min(r_item.item_streak), 0)::INT AS min_retrieval_streak
    FROM (
      SELECT
        item.lesson_id,
        item.question_id,
        (
          SELECT pg_catalog.count(DISTINCT pg_catalog.date_trunc('day', attempt.created_at AT TIME ZONE 'UTC'))::INT
          FROM public.answer_attempts attempt
          WHERE p_uid IS NOT NULL
            AND attempt.user_id = p_uid
            AND attempt.course_id = 'course_math_01'
            AND attempt.skill_id = item.skill_id
            AND attempt.lesson_id = item.lesson_id
            AND attempt.question_id = item.question_id
            AND attempt.is_correct = true
            AND (
              last_wrong.id IS NULL
              OR (attempt.created_at, attempt.id) > (last_wrong.created_at, last_wrong.id)
            )
        ) AS item_streak
      FROM bilimyol_private.math_pilot_items item
      LEFT JOIN LATERAL (
        SELECT attempt.id, attempt.created_at
        FROM public.answer_attempts attempt
        WHERE p_uid IS NOT NULL
          AND attempt.user_id = p_uid
          AND attempt.course_id = 'course_math_01'
          AND attempt.skill_id = item.skill_id
          AND attempt.lesson_id = item.lesson_id
          AND attempt.question_id = item.question_id
          AND attempt.is_correct IS DISTINCT FROM true
        ORDER BY attempt.created_at DESC, attempt.id DESC
        LIMIT 1
      ) last_wrong ON true
      WHERE item.checkpoint = 'retrieval'
    ) r_item
    GROUP BY r_item.lesson_id
  ),
  evaluated AS MATERIALIZED (
    SELECT
      n.*,
      COALESCE(e.answered, 0) AS answered,
      COALESCE(e.correct, 0) AS correct,
      COALESCE(e.checkpoints, 0) AS checkpoints,
      e.last_retrieval,
      p.min_items,
      p.min_accuracy,
      p.min_checkpoints,
      CASE
        WHEN COALESCE(rs.min_retrieval_streak, 0) >= 3 THEN INTERVAL '30 days'
        WHEN COALESCE(rs.min_retrieval_streak, 0) = 2 THEN INTERVAL '14 days'
        ELSE p.review_interval
      END AS effective_review_interval,
      COALESCE(
        e.answered >= p.min_items
          AND 100 * e.correct >= p.min_accuracy * e.answered
          AND e.checkpoints >= p.min_checkpoints,
        false
      ) AS mastered,
      EXISTS (
        SELECT 1
        FROM public.lesson_progress lp
        WHERE p_uid IS NOT NULL
          AND lp.user_id = p_uid
          AND lp.course_id = n.course_id
          AND lp.lesson_id = n.target_lesson_id
          AND lp.status = 'completed'
      ) AS previously_completed,
      COALESCE(hm.ever_mastered, false) AS ever_mastered,
      (
        n.id IN ('node_math_addition', 'node_math_multiplication')
        AND (COALESCE(e.answered, 0) - COALESCE(e.correct, 0) < 2)
        AND pg_catalog.jsonb_typeof(plc.scores->n.skill_id->'score') = 'number'
        AND ((plc.scores->n.skill_id->>'score')::NUMERIC >= n.required_score)
      ) AS placement_mastered
    FROM objectives n
    CROSS JOIN bilimyol_private.math_pilot_policy p
    CROSS JOIN placement_context plc
    LEFT JOIN evidence e ON e.lesson_id = n.target_lesson_id
    LEFT JOIN historical_mastery hm ON hm.lesson_id = n.target_lesson_id
    LEFT JOIN retrieval_srs rs ON rs.lesson_id = n.target_lesson_id
  ),
  resolved AS (
    SELECT
      n.*,
      (
        n.mastered
        OR n.previously_completed
        OR n.ever_mastered
        OR NOT EXISTS (
          SELECT 1
          FROM dependencies d
          LEFT JOIN evaluated parent ON parent.id = d.ancestor_id
          WHERE d.target_id = n.id
            AND (
              NOT COALESCE(
                parent.mastered
                  OR (parent.previously_completed AND parent.answered > 0)
                  OR parent.ever_mastered
                  OR parent.placement_mastered,
                false
              )
              OR parent.order_index >= n.order_index
            )
        )
      ) AS eligible,
      NOT n.mastered AND (
        n.answered - n.correct >= 2
        OR n.previously_completed
        OR n.ever_mastered
      ) AS needs_review
    FROM evaluated n
  )
  SELECT
    n.id,
    n.course_id,
    n.skill_id,
    n.title,
    n.description,
    n.prerequisites,
    n.target_lesson_id,
    n.estimated_minutes,
    n.order_index,
    CASE
      WHEN NOT n.eligible THEN 'locked'
      WHEN n.mastered THEN 'completed'
      WHEN n.needs_review THEN 'reinforcement'
      WHEN n.answered > 0 THEN 'in_progress'
      ELSE 'available'
    END,
    CASE
      WHEN n.mastered THEN 'mastered'
      WHEN n.needs_review THEN 'needs_review'
      WHEN n.answered > 0 THEN 'practicing'
      ELSE 'not_started'
    END,
    n.answered,
    n.correct,
    n.min_items,
    n.min_accuracy,
    n.checkpoints,
    n.min_checkpoints,
    COALESCE(
      n.eligible
        AND n.mastered
        AND n.last_retrieval <= pg_catalog.now() - n.effective_review_interval,
      false
    ),
    n.is_optional
  FROM resolved n
  ORDER BY n.order_index;
$function$;

-- ============================================================================
-- 4. Owner-Executed Security Barrier Views & Prunable Learner Views
--    (FIX-P1-47, FIX-P1-51, FIX-P2-26)
-- ============================================================================

CREATE OR REPLACE VIEW public.admin_lessons
WITH (security_barrier = true, security_invoker = false)
AS
SELECT
  l.id,
  l.course_id,
  l.skill_id,
  l.title,
  l.summary,
  l.estimated_minutes,
  l.steps,
  l.reinforcement_exercise,
  l.is_published,
  l.is_archived,
  l.created_at,
  l.updated_at,
  l.title_ru,
  l.summary_ru,
  l.skill_domain,
  l.communicative_focus,
  l.cefr_level,
  l.module_id,
  l.unit_id,
  l.can_do_objective,
  l.can_do_objective_ru,
  l.prerequisites,
  l.official_cefr_disclaimer_uz,
  l.official_cefr_disclaimer_ru,
  l.pedagogy17,
  l.alternate_exercise,
  l.requires_mastery
FROM public.lessons l
WHERE (SELECT public.is_admin());

CREATE OR REPLACE VIEW public.admin_questions
WITH (security_barrier = true, security_invoker = false)
AS
SELECT
  q.id,
  q.course_id,
  q.skill_id,
  q.skill_domain,
  q.cefr_level,
  q.topic,
  q.question_type,
  q.text,
  q.text_ru,
  q.context_snippet,
  q.context_snippet_ru,
  q.options,
  q.options_ru,
  q.media,
  q.correct_index,
  q.difficulty,
  q.explanation,
  q.explanation_ru,
  q.wrong_feedback,
  q.wrong_feedback_ru,
  q.mistake_feedback_by_option,
  q.formula_latex,
  q.audio_sim_text,
  q.audio_sim_speaker,
  q.is_placement,
  q.is_archived,
  q.created_at
FROM public.questions q
WHERE (SELECT public.is_admin())
  AND q.is_curated = true
  AND q.id !~ '^(q_ai_|q_gen_|q_reinf_|q_fallback_|ai_q_)'::text;

CREATE OR REPLACE VIEW public.learner_generated_lessons
WITH (security_barrier = true, security_invoker = false)
AS
SELECT
  gl.id,
  gl.course_id,
  gl.skill_id,
  gl.topic,
  gl.level,
  gl.difficulty,
  gl.title,
  gl.summary,
  gl.objective,
  gl.estimated_minutes,
  COALESCE(gl.sanitized_steps, '[]'::pg_catalog.jsonb) AS steps,
  COALESCE(gl.sanitized_questions, '[]'::pg_catalog.jsonb) AS questions,
  gl.generation_model,
  gl.created_at,
  gl.provider,
  gl.generation_mode,
  gl.is_fallback,
  gl.expires_at
FROM public.generated_lessons gl
WHERE gl.course_id <> 'course_math_01'::text
  AND gl.is_fallback = false
  AND gl.generation_model <> 'deterministic-fallback'::text;

CREATE OR REPLACE VIEW public.learner_lessons
WITH (security_barrier = true, security_invoker = false)
AS
SELECT
  l.id,
  l.course_id,
  l.skill_id,
  l.skill_domain,
  l.communicative_focus,
  l.cefr_level,
  l.module_id,
  l.unit_id,
  l.can_do_objective,
  l.can_do_objective_ru,
  l.prerequisites,
  l.title,
  l.title_ru,
  l.summary,
  l.summary_ru,
  l.official_cefr_disclaimer_uz,
  l.official_cefr_disclaimer_ru,
  l.pedagogy17,
  l.estimated_minutes,
  l.requires_mastery,
  CASE
    WHEN l.course_id = 'course_math_01'::text THEN
      CASE
        WHEN l.id = ANY (mu.unlocked_ids) THEN COALESCE(l.sanitized_steps, '[]'::pg_catalog.jsonb)
        ELSE '[]'::pg_catalog.jsonb
      END
    ELSE COALESCE(l.sanitized_steps, '[]'::pg_catalog.jsonb)
  END AS steps,
  CASE
    WHEN l.course_id = 'course_math_01'::text THEN
      CASE
        WHEN l.id = ANY (mu.unlocked_ids) THEN l.sanitized_reinforcement_exercise
        ELSE NULL::pg_catalog.jsonb
      END
    ELSE l.sanitized_reinforcement_exercise
  END AS reinforcement_exercise,
  CASE
    WHEN l.course_id = 'course_math_01'::text THEN
      CASE
        WHEN l.id = ANY (mu.unlocked_ids) THEN l.sanitized_alternate_exercise
        ELSE NULL::pg_catalog.jsonb
      END
    ELSE l.sanitized_alternate_exercise
  END AS alternate_exercise,
  l.is_published,
  l.is_archived,
  l.created_at,
  l.updated_at,
  CASE
    WHEN l.course_id = 'course_math_01'::text THEN NOT (l.id = ANY (mu.unlocked_ids))
    ELSE false
  END AS is_locked
FROM public.lessons l
LEFT JOIN LATERAL (
  SELECT (SELECT public.unlocked_math_lesson_ids_arr()) AS unlocked_ids
  WHERE l.course_id = 'course_math_01'::text
  LIMIT 1
) mu ON true
WHERE l.is_published
  AND NOT l.is_archived
  AND EXISTS (
    SELECT 1
    FROM public.courses c
    WHERE c.id = l.course_id AND c.is_active AND NOT c.is_archived
  )
  AND EXISTS (
    SELECT 1
    FROM public.skills s
    WHERE s.course_id = l.course_id AND s.id = l.skill_id AND NOT s.is_archived
  );

-- ============================================================================
-- 5. Server-Side Completed Roadmap Node Lookup RPC (FIX-P1-50)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_completed_roadmap_node_ids()
RETURNS SETOF text
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$
  SELECT DISTINCT rn.id
  FROM public.roadmap_nodes rn
  JOIN public.lesson_progress lp
    ON lp.lesson_id = rn.target_lesson_id
  WHERE lp.user_id = (SELECT auth.uid())
    AND lp.status = 'completed'
    AND rn.is_active = true
    AND COALESCE(rn.is_archived, false) = false;
$function$;

REVOKE ALL ON FUNCTION public.get_completed_roadmap_node_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_completed_roadmap_node_ids() TO authenticated, service_role;

-- ============================================================================
-- 6. RLS InitPlan Policy Wrapping (FIX-P2-26)
-- ============================================================================

DROP POLICY IF EXISTS "Learners can read own answer attempts" ON public.answer_attempts;
CREATE POLICY "Learners can read own answer attempts"
  ON public.answer_attempts FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Admins can manage courses" ON public.courses;
CREATE POLICY "Admins can manage courses"
  ON public.courses FOR ALL TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Learners can read own daily activity" ON public.daily_activity;
CREATE POLICY "Learners can read own daily activity"
  ON public.daily_activity FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Learners can read own daily learning stats" ON public.daily_learning_stats;
CREATE POLICY "Learners can read own daily learning stats"
  ON public.daily_learning_stats FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Learners can read own gamification events" ON public.gamification_events;
CREATE POLICY "Learners can read own gamification events"
  ON public.gamification_events FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Learners can read own gamification profile" ON public.gamification_profiles;
CREATE POLICY "Learners can read own gamification profile"
  ON public.gamification_profiles FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Admins can manage generated lessons" ON public.generated_lessons;
CREATE POLICY "Admins can manage generated lessons"
  ON public.generated_lessons FOR ALL TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "User can CRUD own learner profile" ON public.learner_profiles;
CREATE POLICY "User can CRUD own learner profile"
  ON public.learner_profiles FOR ALL TO public
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Learners can read own skill scores" ON public.learner_skill_scores;
CREATE POLICY "Learners can read own skill scores"
  ON public.learner_skill_scores FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Sessions self management" ON public.learning_sessions;
CREATE POLICY "Sessions self management"
  ON public.learning_sessions FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "User can CRUD own lesson attempts" ON public.lesson_attempts;
CREATE POLICY "User can CRUD own lesson attempts"
  ON public.lesson_attempts FOR ALL TO public
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Learners can read own lesson progress" ON public.lesson_progress;
CREATE POLICY "Learners can read own lesson progress"
  ON public.lesson_progress FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Admins can manage all lessons" ON public.lessons;
CREATE POLICY "Admins can manage all lessons"
  ON public.lessons FOR ALL TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Learners can read own placement answers" ON public.placement_answers;
CREATE POLICY "Learners can read own placement answers"
  ON public.placement_answers FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Learners can read own placement attempts" ON public.placement_attempts;
CREATE POLICY "Learners can read own placement attempts"
  ON public.placement_attempts FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Profiles admin read all" ON public.profiles;
CREATE POLICY "Profiles admin read all"
  ON public.profiles FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Profiles self insert" ON public.profiles;
CREATE POLICY "Profiles self insert"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Profiles self read" ON public.profiles;
CREATE POLICY "Profiles self read"
  ON public.profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Profiles self update" ON public.profiles;
CREATE POLICY "Profiles self update"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Admins can manage questions" ON public.questions;
CREATE POLICY "Admins can manage questions"
  ON public.questions FOR ALL TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Learners can read own reinforcement attempts" ON public.reinforcement_attempts;
CREATE POLICY "Learners can read own reinforcement attempts"
  ON public.reinforcement_attempts FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Admins can manage roadmap nodes" ON public.roadmap_nodes;
CREATE POLICY "Admins can manage roadmap nodes"
  ON public.roadmap_nodes FOR ALL TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can manage skills" ON public.skills;
CREATE POLICY "Admins can manage skills"
  ON public.skills FOR ALL TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "User can CRUD own preferences" ON public.user_preferences;
CREATE POLICY "User can CRUD own preferences"
  ON public.user_preferences FOR ALL TO public
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- ============================================================================
-- 7. Streak Decay, Unified Session Heartbeat Lock & Single-Pass Complete Lesson
--    (FIX-P2-26, FIX-P2-30)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.record_learning_activity(p_activity_date date DEFAULT NULL::date)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET lock_timeout TO '3s'
SET statement_timeout TO '8s'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
  v_today DATE := (pg_catalog.now() AT TIME ZONE 'Asia/Tashkent')::date;
  v_streak INT := 0;
  v_last DATE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501';
  END IF;

  IF p_activity_date IS NOT NULL AND p_activity_date <> v_today THEN
    RAISE EXCEPTION 'Faollik sanasi serverning joriy kuniga mos emas.' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('learning:' || v_uid::TEXT, 0)
  );

  SELECT gp.streak_days, gp.last_activity_date
  INTO v_streak, v_last
  FROM public.gamification_profiles gp
  WHERE gp.user_id = v_uid
  FOR UPDATE;

  v_streak := COALESCE(v_streak, 0);

  IF NOT EXISTS (
    SELECT 1 FROM public.daily_learning_stats dls
    WHERE dls.user_id = v_uid
      AND dls.activity_date = v_today
      AND (dls.questions_answered > 0 OR dls.xp_earned > 0 OR dls.active_seconds >= 60)
  ) AND NOT EXISTS (
    SELECT 1 FROM public.placement_attempts pa
    WHERE pa.user_id = v_uid
      AND pa.completed_at >= (v_today::timestamp AT TIME ZONE 'Asia/Tashkent')
  ) THEN
    IF v_last IS NOT NULL AND v_last < v_today - 1 THEN
      IF v_streak <> 0 THEN
        UPDATE public.gamification_profiles
        SET streak_days = 0,
            updated_at = pg_catalog.now()
        WHERE user_id = v_uid;
      END IF;
      v_streak := 0;
    END IF;
    RETURN pg_catalog.jsonb_build_object('streak_days', v_streak, 'activity_date', v_last);
  END IF;

  IF v_last = v_today THEN
    v_streak := GREATEST(v_streak, 1);
  ELSIF v_last = v_today - 1 THEN
    v_streak := v_streak + 1;
  ELSE
    v_streak := 1;
  END IF;

  INSERT INTO public.gamification_profiles (user_id, streak_days, last_activity_date, updated_at)
  VALUES (v_uid, v_streak, v_today, pg_catalog.now())
  ON CONFLICT (user_id) DO UPDATE SET
    streak_days = EXCLUDED.streak_days,
    last_activity_date = EXCLUDED.last_activity_date,
    updated_at = pg_catalog.now();

  RETURN pg_catalog.jsonb_build_object('streak_days', v_streak, 'activity_date', v_today);
END;
$function$;

CREATE OR REPLACE FUNCTION public.record_session_heartbeat(
  p_session_id uuid,
  p_course_id text DEFAULT 'course_math_01'::text,
  p_lesson_id text DEFAULT NULL::text,
  p_platform text DEFAULT 'web'::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET lock_timeout TO '3s'
SET statement_timeout TO '8s'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
  v_now TIMESTAMPTZ;
  v_today DATE;
  v_session public.learning_sessions;
  v_latest TIMESTAMPTZ;
  v_elapsed INT;
  v_added INT := 0;
  v_total INT := 0;
  v_daily_active INT := 0;
  v_recent_sessions INT := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501';
  END IF;
  IF p_session_id IS NULL
    OR p_course_id IS NULL
    OR pg_catalog.char_length(p_course_id) > 64
    OR (p_lesson_id IS NOT NULL AND pg_catalog.char_length(p_lesson_id) > 160)
    OR p_platform IS NULL
    OR p_platform NOT IN ('web', 'ios', 'android')
    OR NOT EXISTS (SELECT 1 FROM public.courses WHERE id = p_course_id AND is_active)
    OR (
      p_lesson_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.lessons
        WHERE id = p_lesson_id AND course_id = p_course_id AND is_published AND NOT is_archived
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.generated_lessons
        WHERE id = p_lesson_id AND course_id = p_course_id
      )
    )
  THEN
    RAISE EXCEPTION 'Mashg‘ulot konteksti noto‘g‘ri.' USING ERRCODE = '22023';
  END IF;

  -- Unified per-learner transaction advisory lock eliminates lock-order inversion
  -- with submit_answer_attempt / complete_lesson / award_xp on daily_learning_stats.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('learning:' || v_uid::TEXT, 0)
  );
  v_now := pg_catalog.clock_timestamp();
  v_today := (v_now AT TIME ZONE 'Asia/Tashkent')::date;

  SELECT * INTO v_session FROM public.learning_sessions WHERE id = p_session_id;
  IF NOT FOUND THEN
    SELECT pg_catalog.count(*)::INT
    INTO v_recent_sessions
    FROM public.learning_sessions ls
    WHERE ls.user_id = v_uid
      AND ls.created_at >= v_now - interval '1 hour';

    IF v_recent_sessions >= 60 THEN
      RAISE EXCEPTION 'Soatlik mashg‘ulot sessiyalari cheklovidan oshildi.' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.learning_sessions (
      id, user_id, course_id, lesson_id, started_at, last_heartbeat_at, platform, created_at
    ) VALUES (
      p_session_id, v_uid, p_course_id, p_lesson_id, v_now, v_now, p_platform, v_now
    );
  ELSE
    IF v_session.user_id <> v_uid THEN
      RAISE EXCEPTION 'Sessiyaga ruxsat yo‘q.' USING ERRCODE = '42501';
    END IF;
    SELECT ls.last_heartbeat_at
    INTO v_latest
    FROM public.learning_sessions ls
    WHERE ls.user_id = v_uid
    ORDER BY ls.last_heartbeat_at DESC
    LIMIT 1;

    v_elapsed := pg_catalog.floor(EXTRACT(EPOCH FROM v_now - v_latest));
    IF v_elapsed > 0 AND v_elapsed <= 300 AND v_now - v_session.last_heartbeat_at <= interval '5 minutes' THEN
      v_added := LEAST(60, v_elapsed);
    END IF;

    UPDATE public.learning_sessions
    SET last_heartbeat_at = v_now,
        active_seconds = active_seconds + v_added,
        course_id = p_course_id,
        lesson_id = p_lesson_id
    WHERE id = p_session_id
    RETURNING active_seconds INTO v_total;
  END IF;

  IF v_added > 0 THEN
    INSERT INTO public.daily_learning_stats AS stats (user_id, activity_date, active_seconds, updated_at)
    VALUES (v_uid, v_today, v_added, v_now)
    ON CONFLICT (user_id, activity_date) DO UPDATE SET
      active_seconds = LEAST(86400, stats.active_seconds + EXCLUDED.active_seconds),
      updated_at = EXCLUDED.updated_at
    RETURNING stats.active_seconds INTO v_daily_active;

    IF v_daily_active >= 60 AND NOT EXISTS (
      SELECT 1
      FROM public.gamification_profiles gp
      WHERE gp.user_id = v_uid
        AND gp.last_activity_date = v_today
        AND gp.streak_days >= 1
    ) THEN
      PERFORM public.record_learning_activity(v_today);
    END IF;
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'session_id', p_session_id,
    'added_active_seconds', v_added,
    'total_session_active_seconds', v_total
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.complete_lesson(p_lesson_id text, p_course_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET lock_timeout TO '3s'
SET statement_timeout TO '8s'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
  v_course TEXT;
  v_math_status TEXT;
  v_required_items JSONB := '[]'::pg_catalog.jsonb;
  v_alt_qid TEXT;
  v_alt_skill TEXT;
  v_required_count INT := 0;
  v_passed_count INT := 0;
  v_alt_passed BOOLEAN := false;
  v_award JSONB;
  v_is_math_pilot_lesson BOOLEAN := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('learning:' || v_uid::TEXT, 0)
  );

  IF p_course_id = 'course_math_01' THEN
    v_is_math_pilot_lesson := EXISTS (
      SELECT 1
      FROM bilimyol_private.math_pilot_objectives o
      WHERE o.target_lesson_id = p_lesson_id
    ) OR EXISTS (
      SELECT 1
      FROM public.lessons l
      WHERE l.id = p_lesson_id
        AND l.course_id = 'course_math_01'
        AND l.requires_mastery
    );
  END IF;

  IF v_is_math_pilot_lesson THEN
    SELECT n.course_id, n.status
    INTO v_course, v_math_status
    FROM bilimyol_private.math_progression(v_uid) n
    WHERE n.target_lesson_id = p_lesson_id;

    IF v_course IS NULL OR v_math_status IS DISTINCT FROM 'completed' THEN
      IF (v_course IS NOT NULL AND v_math_status IS DISTINCT FROM 'locked')
         OR EXISTS (
           SELECT 1
           FROM public.lessons l
           WHERE l.id = p_lesson_id
             AND l.course_id = 'course_math_01'
             AND l.is_published
             AND NOT l.is_archived
             AND NOT l.requires_mastery
             AND NOT EXISTS (
               SELECT 1
               FROM bilimyol_private.math_pilot_objectives o
               WHERE o.target_lesson_id = l.id
             )
         )
      THEN
        RAISE EXCEPTION 'Darsni yakunlash uchun ikkala tekshiruvdagi mashqlarni bajaring va ishlangan misolni qayta ko‘ring.' USING ERRCODE = '42501';
      END IF;
      RAISE EXCEPTION 'Avval tayanch mavzularni o‘zlashtiring.' USING ERRCODE = '42501';
    END IF;
  ELSE
    SELECT l.course_id,
           COALESCE((
             SELECT pg_catalog.jsonb_agg(
               pg_catalog.jsonb_build_object(
                 'qid', COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id',
                 'skill_id', COALESCE(
                   NULLIF(COALESCE(
                     COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'skillId',
                     COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'skill_id'
                   ), ''),
                   l.skill_id
                 )
               )
               ORDER BY ord
             )
             FROM pg_catalog.jsonb_array_elements(
               CASE WHEN pg_catalog.jsonb_typeof(l.steps) = 'array' THEN l.steps ELSE '[]'::pg_catalog.jsonb END
             ) WITH ORDINALITY AS s(step, ord)
             WHERE NULLIF(COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id', '') IS NOT NULL
           ), '[]'::pg_catalog.jsonb),
           NULLIF(l.alternate_exercise->>'id', ''),
           COALESCE(NULLIF(COALESCE(l.alternate_exercise->>'skillId', l.alternate_exercise->>'skill_id'), ''), l.skill_id)
    INTO v_course, v_required_items, v_alt_qid, v_alt_skill
    FROM public.lessons l
    WHERE l.id = p_lesson_id AND l.is_published AND NOT l.is_archived;

    IF v_course IS NOT NULL AND pg_catalog.jsonb_array_length(v_required_items) = 0 THEN
      SELECT COALESCE(
        CASE
          WHEN NULLIF(l.reinforcement_exercise->>'id', '') IS NOT NULL THEN
            pg_catalog.jsonb_build_array(
              pg_catalog.jsonb_build_object(
                'qid', l.reinforcement_exercise->>'id',
                'skill_id', COALESCE(
                  NULLIF(COALESCE(l.reinforcement_exercise->>'skillId', l.reinforcement_exercise->>'skill_id'), ''),
                  l.skill_id
                )
              )
            )
        END,
        '[]'::pg_catalog.jsonb
      )
      INTO v_required_items
      FROM public.lessons l
      WHERE l.id = p_lesson_id;
    END IF;

    IF v_course IS NULL OR v_course IS DISTINCT FROM p_course_id THEN
      RAISE EXCEPTION 'Dars kursda topilmadi.' USING ERRCODE = '22023';
    END IF;

    v_required_count := pg_catalog.jsonb_array_length(v_required_items);
    IF v_required_count = 0 THEN
      RAISE EXCEPTION 'Darsning baholanadigan savollari topilmadi.' USING ERRCODE = '22023';
    END IF;

    WITH latest_lesson_attempts AS (
      SELECT DISTINCT ON (aa.skill_id, aa.question_id)
        aa.skill_id,
        aa.question_id,
        aa.is_correct
      FROM public.answer_attempts aa
      WHERE aa.user_id = v_uid
        AND aa.course_id = v_course
        AND aa.lesson_id = p_lesson_id
      ORDER BY aa.skill_id, aa.question_id, aa.created_at DESC, aa.id DESC
    )
    SELECT
      pg_catalog.count(*) FILTER (WHERE COALESCE(la.is_correct, false) = true)::INT,
      COALESCE((
        SELECT la_alt.is_correct
        FROM latest_lesson_attempts la_alt
        WHERE v_alt_qid IS NOT NULL
          AND la_alt.skill_id = v_alt_skill
          AND la_alt.question_id = v_alt_qid
      ), false)
    INTO v_passed_count, v_alt_passed
    FROM pg_catalog.jsonb_array_elements(v_required_items) AS req
    LEFT JOIN latest_lesson_attempts la
      ON la.skill_id = req->>'skill_id'
     AND la.question_id = req->>'qid';

    IF v_passed_count < v_required_count THEN
      IF NOT (v_passed_count = v_required_count - 1 AND v_alt_qid IS NOT NULL AND v_alt_passed) THEN
        RAISE EXCEPTION 'Dars javoblari serverda tasdiqlanmagan.' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  INSERT INTO public.lesson_progress (
    user_id, lesson_id, course_id, status, progress_percent, completed_at, updated_at
  )
  VALUES (v_uid, p_lesson_id, v_course, 'completed', 100, pg_catalog.now(), pg_catalog.now())
  ON CONFLICT (user_id, lesson_id) DO UPDATE SET
    status = 'completed',
    progress_percent = 100,
    completed_at = COALESCE(public.lesson_progress.completed_at, pg_catalog.now()),
    updated_at = pg_catalog.now();

  v_award := bilimyol_private.award_xp(v_uid, 20, 'lesson_completed_' || p_lesson_id);
  PERFORM public.record_learning_activity();

  RETURN pg_catalog.jsonb_build_object(
    'completed', true,
    'xp_awarded', CASE WHEN (v_award->>'awarded')::BOOLEAN THEN 20 ELSE 0 END
  );
END;
$function$;

-- ============================================================================
-- 7b. Placement & Skill Recalculation Hot-Path Seq-Scan / O(N^2) Elimination
--     (FIX-P1-51)
-- ============================================================================

CREATE OR REPLACE FUNCTION bilimyol_private.next_placement_question(p_course_id text, p_answers jsonb)
RETURNS text
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  WITH history AS MATERIALIZED (
    SELECT answers.item, answers.position, q.skill_id, q.difficulty
    FROM pg_catalog.jsonb_array_elements(p_answers) WITH ORDINALITY AS answers(item, position)
    CROSS JOIN LATERAL (
      SELECT q_in.skill_id, q_in.difficulty
      FROM public.questions q_in
      WHERE q_in.id = answers.item->>'question_id'
      LIMIT 1
    ) AS q
  ), coverage AS (
    SELECT DISTINCT ON (skill_id)
      skill_id,
      pg_catalog.count(*) OVER (PARTITION BY skill_id) AS answered,
      CASE difficulty WHEN 'easy' THEN 1 WHEN 'hard' THEN 3 ELSE 2 END
      + CASE WHEN (item->>'is_correct')::BOOLEAN THEN 1 ELSE -1 END AS desired
    FROM history
    ORDER BY skill_id, position DESC
  )
  SELECT q.id
  FROM bilimyol_private.placement_question_bank q
  JOIN public.skills s ON s.id = q.skill_id AND s.course_id = p_course_id
  LEFT JOIN coverage c ON c.skill_id = s.id
  WHERE q.course_id = p_course_id
    AND COALESCE(c.answered, 0) < 2
    AND NOT EXISTS (SELECT 1 FROM history h WHERE h.item->>'question_id' = q.id)
  ORDER BY COALESCE(c.answered, 0), s.order_index, s.id,
    pg_catalog.abs((CASE q.difficulty WHEN 'easy' THEN 1 WHEN 'hard' THEN 3 ELSE 2 END)
      - LEAST(3, GREATEST(1, COALESCE(c.desired, 2)))),
    q.id
  LIMIT 1;
$function$;

CREATE OR REPLACE FUNCTION public.advance_placement(
  p_course_id text,
  p_session_id uuid DEFAULT NULL::uuid,
  p_question_id text DEFAULT NULL::text,
  p_selected_index integer DEFAULT NULL::integer,
  p_restart boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET lock_timeout TO '3s'
SET statement_timeout TO '8s'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
  v_now TIMESTAMPTZ;
  v_today DATE;
  v_session bilimyol_private.placement_sessions;
  v_question public.questions;
  v_revision TEXT;
  v_total INT;
  v_attempt JSONB;
  v_last JSONB;
  v_answers JSONB;
  v_next TEXT;
  v_reset BOOLEAN := false;
  v_new_session BOOLEAN;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.courses WHERE id = p_course_id AND is_active)
    OR (p_session_id IS NULL AND (p_question_id IS NOT NULL OR p_selected_index IS NOT NULL))
    OR (p_session_id IS NOT NULL AND (p_question_id IS NULL OR p_selected_index IS NULL OR p_restart)) THEN
    RAISE EXCEPTION 'Diagnostika so‘rovi noto‘g‘ri.' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('learning:' || v_uid::TEXT, 0));
  v_now := pg_catalog.clock_timestamp();
  v_today := (v_now AT TIME ZONE 'Asia/Tashkent')::date;
  SELECT * INTO v_session FROM bilimyol_private.placement_sessions
  WHERE user_id = v_uid AND course_id = p_course_id;

  IF p_session_id IS NOT NULL AND p_session_id IS DISTINCT FROM v_session.id THEN
    RAISE EXCEPTION 'Diagnostika sessiyasini qayta yuklang.' USING ERRCODE = '42501';
  END IF;
  v_new_session := p_restart AND v_session.completed_at IS NOT NULL
    AND (v_session.completed_at AT TIME ZONE 'Asia/Tashkent')::date < v_today;

  IF v_session.completed_at IS NULL OR v_new_session THEN
    PERFORM 1 FROM bilimyol_private.placement_question_bank WHERE course_id = p_course_id FOR SHARE;
    SELECT COALESCE(pg_catalog.sum(LEAST(question_count, 2)), 0), pg_catalog.md5(pg_catalog.string_agg(revision, '|' ORDER BY skill_id))
    INTO v_total, v_revision
    FROM (
      SELECT q.skill_id, pg_catalog.count(*) AS question_count, pg_catalog.md5(pg_catalog.string_agg(pg_catalog.md5(pg_catalog.to_jsonb(q)::TEXT), '|' ORDER BY q.id)) AS revision
      FROM bilimyol_private.placement_question_bank q
      JOIN public.skills s ON s.id = q.skill_id AND s.course_id = p_course_id
      WHERE q.course_id = p_course_id
      GROUP BY q.skill_id
    ) bank;
    IF v_total NOT BETWEEN 1 AND 100 THEN
      RAISE EXCEPTION 'Bu fan uchun diagnostika savollari tayyor emas.' USING ERRCODE = '22023';
    END IF;

    v_reset := v_session.id IS NOT NULL AND v_session.completed_at IS NULL
      AND (v_session.bank_revision IS DISTINCT FROM v_revision
        OR v_session.question_started_at < v_now - interval '48 hours');
    IF v_session.id IS NULL OR v_new_session OR v_reset THEN
      INSERT INTO bilimyol_private.placement_sessions AS session (
        user_id, course_id, bank_revision, total_questions, question_id, question_started_at
      ) VALUES (
        v_uid, p_course_id, v_revision, v_total,
        bilimyol_private.next_placement_question(p_course_id, '[]'::pg_catalog.jsonb), v_now
      )
      ON CONFLICT (user_id, course_id) DO UPDATE SET
        id = EXCLUDED.id, bank_revision = EXCLUDED.bank_revision, total_questions = EXCLUDED.total_questions,
        question_id = EXCLUDED.question_id, question_started_at = EXCLUDED.question_started_at,
        answers = '[]'::pg_catalog.jsonb, result = NULL, completed_at = NULL
      RETURNING session.* INTO v_session;
    ELSIF p_session_id IS NOT NULL THEN
      v_last := v_session.answers->-1;
      IF p_question_id = v_session.question_id THEN
        SELECT * INTO STRICT v_question FROM public.questions WHERE id = p_question_id;
        IF p_selected_index < 0 OR p_selected_index >= pg_catalog.jsonb_array_length(v_question.options) THEN
          RAISE EXCEPTION 'Tanlangan javob indeksi noto‘g‘ri.' USING ERRCODE = '22023';
        END IF;
        v_answers := v_session.answers || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
          'question_id', v_question.id, 'selected_index', p_selected_index,
          'is_correct', p_selected_index = v_question.correct_index,
          'time_spent_seconds', LEAST(600, GREATEST(1, pg_catalog.floor(EXTRACT(EPOCH FROM v_now - v_session.question_started_at))))
        ));

        IF pg_catalog.jsonb_array_length(v_answers) = v_session.total_questions THEN
          v_attempt := public.save_placement_attempt(p_course_id, v_answers, 'placement-session:' || v_session.id::TEXT);
          SELECT v_attempt || pg_catalog.jsonb_build_object('completed_at', v_now, 'answers', pg_catalog.jsonb_agg(
            a.item || pg_catalog.jsonb_build_object(
              'question_text', q.text,
              'question_text_ru', q.text_ru,
              'selected_option', q.options->>((a.item->>'selected_index')::INT),
              'selected_option_ru', COALESCE(NULLIF(q.options_ru->>((a.item->>'selected_index')::INT), ''), q.options->>((a.item->>'selected_index')::INT)),
              'correct_option', q.options->>q.correct_index,
              'correct_option_ru', COALESCE(NULLIF(q.options_ru->>q.correct_index, ''), q.options->>q.correct_index),
              'explanation', q.explanation,
              'explanation_ru', q.explanation_ru,
              'cefr_level', q.cefr_level
            ) ORDER BY a.position
          )) INTO v_attempt
          FROM pg_catalog.jsonb_array_elements(v_answers) WITH ORDINALITY AS a(item, position)
          CROSS JOIN LATERAL (
            SELECT q_in.*
            FROM public.questions q_in
            WHERE q_in.id = a.item->>'question_id'
            LIMIT 1
          ) AS q;
        ELSE
          v_next := bilimyol_private.next_placement_question(p_course_id, v_answers);
          IF v_next IS NULL THEN
            RAISE EXCEPTION 'Diagnostika savollarini qayta yuklang.' USING ERRCODE = '22023';
          END IF;
        END IF;

        UPDATE bilimyol_private.placement_sessions SET
          answers = v_answers, question_id = v_next, question_started_at = v_now,
          result = v_attempt, completed_at = CASE WHEN v_attempt IS NOT NULL THEN v_now END
        WHERE user_id = v_uid AND course_id = p_course_id
        RETURNING * INTO v_session;
      ELSIF p_question_id IS DISTINCT FROM v_last->>'question_id'
        OR p_selected_index IS DISTINCT FROM (v_last->>'selected_index')::INT THEN
        RAISE EXCEPTION 'Savol o‘zgardi. Diagnostikani qayta yuklang.' USING ERRCODE = '22023';
      END IF;
    END IF;
  END IF;

  SELECT * INTO v_question FROM public.questions WHERE id = v_session.question_id;
  RETURN pg_catalog.jsonb_build_object(
    'session_id', v_session.id,
    'total_questions', v_session.total_questions,
    'question_number', LEAST(pg_catalog.jsonb_array_length(v_session.answers) + 1, v_session.total_questions),
    'question', CASE WHEN v_question.id IS NOT NULL THEN pg_catalog.jsonb_build_object(
      'id', v_question.id,
      'course_id', v_question.course_id,
      'skill_id', v_question.skill_id,
      'text', v_question.text,
      'text_ru', v_question.text_ru,
      'options', v_question.options,
      'options_ru', v_question.options_ru,
      'media', v_question.media,
      'context_snippet', v_question.context_snippet,
      'context_snippet_ru', v_question.context_snippet_ru,
      'formula_latex', v_question.formula_latex,
      'audio_sim_text', v_question.audio_sim_text,
      'audio_sim_speaker', v_question.audio_sim_speaker
    ) END,
    'result', v_session.result,
    'reset', v_reset,
    'can_retake', COALESCE((v_session.completed_at AT TIME ZONE 'Asia/Tashkent')::date < v_today, false)
  );
END;
$function$;

CREATE OR REPLACE FUNCTION bilimyol_private.recalculate_course_skill_scores_for_user(
  p_user_id uuid,
  p_course_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET lock_timeout TO '3s'
SET statement_timeout TO '8s'
AS $function$
DECLARE
  v_latest_plc_id UUID := NULL;
  v_latest_plc_at TIMESTAMPTZ := NULL;
  v_plc_skills JSONB := '{}'::pg_catalog.jsonb;
  v_starter_lesson_id TEXT := NULL;
  v_skill RECORD;
  v_prior_score INT;
  v_unique_total INT;
  v_unique_correct INT;
  v_weighted_correct NUMERIC;
  v_weighted_total NUMERIC;
  v_unadjusted_earned NUMERIC;
  v_has_non_starter BOOLEAN;
  v_post_count INT;
  v_score INT;
  v_reinf_floor INT;
  v_effective_count INT;
  v_mastery_count INT;
  v_mastery TEXT;
  v_min_score INT := 101;
  v_weakest_skill_id TEXT := NULL;
  v_result JSONB := '{}'::pg_catalog.jsonb;
BEGIN
  IF p_user_id IS NULL OR NULLIF(pg_catalog.btrim(p_course_id), '') IS NULL THEN
    RETURN '{}'::pg_catalog.jsonb;
  END IF;

  SELECT c.starter_lesson_id
  INTO v_starter_lesson_id
  FROM public.courses c
  WHERE c.id = p_course_id;

  SELECT pa.id, pa.completed_at
  INTO v_latest_plc_id, v_latest_plc_at
  FROM public.placement_attempts pa
  WHERE pa.user_id = p_user_id
    AND pa.course_id = p_course_id
  ORDER BY pa.completed_at DESC, pa.id DESC
  LIMIT 1;

  SELECT COALESCE(lp.placement_skill_scores_by_course->p_course_id, '{}'::pg_catalog.jsonb)
  INTO v_plc_skills
  FROM public.learner_profiles lp
  WHERE lp.user_id = p_user_id;

  IF v_plc_skills IS NULL THEN
    v_plc_skills := '{}'::pg_catalog.jsonb;
  END IF;

  IF v_latest_plc_id IS NOT NULL AND v_plc_skills = '{}'::pg_catalog.jsonb THEN
    SELECT COALESCE(
      (bilimyol_private.compute_placement_skill_scores(
        p_course_id,
        COALESCE(
          (SELECT pg_catalog.jsonb_agg(
             pg_catalog.jsonb_build_object('question_id', ans.question_id, 'selected_index', ans.selected_index)
             ORDER BY ans.created_at ASC, ans.id ASC
           )
           FROM public.placement_answers ans
           WHERE ans.attempt_id = v_latest_plc_id),
          '[]'::pg_catalog.jsonb
        )
      ))->'skill_scores',
      '{}'::pg_catalog.jsonb
    )
    INTO v_plc_skills;
  END IF;

  IF p_course_id = 'course_eng_01' THEN
    DELETE FROM public.learner_skill_scores lss
    WHERE lss.user_id = p_user_id
      AND lss.course_id = 'course_eng_01'
      AND NOT EXISTS (
        SELECT 1
        FROM public.answer_attempts aa
        WHERE aa.user_id = p_user_id
          AND aa.course_id = 'course_eng_01'
          AND aa.skill_id = lss.skill_id
          AND aa.lesson_id <> 'placement_test'
          AND NOT (
            v_latest_plc_at IS NOT NULL
            AND aa.created_at <= v_latest_plc_at
            AND (
              aa.lesson_id IN ('lesson_math_starter', 'lesson_eng_starter', 'lesson_it_starter', 'lesson_logic_starter')
              OR (v_starter_lesson_id IS NOT NULL AND aa.lesson_id = v_starter_lesson_id)
            )
          )
      )
      AND NOT EXISTS (
        SELECT 1
        FROM public.reinforcement_attempts ra
        WHERE ra.user_id = p_user_id
          AND ra.course_id = 'course_eng_01'
          AND ra.skill_id = lss.skill_id
          AND ra.is_correct = true
      );
  END IF;

  FOR v_skill IN
    SELECT DISTINCT s_union.skill_id
    FROM (
      SELECT aa.skill_id
      FROM public.answer_attempts aa
      WHERE aa.user_id = p_user_id
        AND aa.course_id = p_course_id
        AND aa.lesson_id <> 'placement_test'
        AND NOT (
          p_course_id = 'course_eng_01'
          AND v_latest_plc_at IS NOT NULL
          AND aa.created_at <= v_latest_plc_at
          AND (
            aa.lesson_id IN ('lesson_math_starter', 'lesson_eng_starter', 'lesson_it_starter', 'lesson_logic_starter')
            OR (v_starter_lesson_id IS NOT NULL AND aa.lesson_id = v_starter_lesson_id)
          )
        )
      UNION
      SELECT ra.skill_id
      FROM public.reinforcement_attempts ra
      WHERE ra.user_id = p_user_id
        AND ra.course_id = p_course_id
        AND ra.is_correct = true
      UNION
      SELECT k.skill_id
      FROM pg_catalog.jsonb_object_keys(
        CASE
          WHEN p_course_id <> 'course_eng_01' THEN v_plc_skills
          ELSE '{}'::pg_catalog.jsonb
        END
      ) AS k(skill_id)
    ) s_union
    JOIN public.skills sk ON sk.id = s_union.skill_id AND sk.course_id = p_course_id
    ORDER BY s_union.skill_id ASC
  LOOP
    v_prior_score := NULL;
    IF v_plc_skills ? v_skill.skill_id AND pg_catalog.jsonb_typeof(v_plc_skills->v_skill.skill_id->'score') = 'number' THEN
      v_prior_score := (v_plc_skills->v_skill.skill_id->>'score')::INT;
    END IF;

    IF p_course_id = 'course_eng_01' THEN
      WITH post_attempts AS MATERIALIZED (
        SELECT
          aa.id,
          aa.question_id,
          aa.lesson_id,
          aa.is_correct,
          aa.created_at,
          (
            aa.lesson_id IN ('lesson_math_starter', 'lesson_eng_starter', 'lesson_it_starter', 'lesson_logic_starter')
            OR (v_starter_lesson_id IS NOT NULL AND aa.lesson_id = v_starter_lesson_id)
          ) AS is_starter
        FROM public.answer_attempts aa
        WHERE aa.user_id = p_user_id
          AND aa.course_id = p_course_id
          AND aa.skill_id = v_skill.skill_id
          AND aa.lesson_id <> 'placement_test'
          AND (v_latest_plc_at IS NULL OR aa.created_at > v_latest_plc_at)
      ),
      latest_per_q AS (
        SELECT DISTINCT ON (pa.question_id)
          pa.question_id,
          pa.is_correct AS latest_is_correct,
          pa.is_starter
        FROM post_attempts pa
        ORDER BY pa.question_id, pa.created_at DESC, pa.id DESC
      ),
      first_per_q AS (
        SELECT DISTINCT ON (pa.question_id)
          pa.question_id,
          pa.is_correct AS first_is_correct
        FROM post_attempts pa
        ORDER BY pa.question_id, pa.created_at ASC, pa.id ASC
      ),
      per_question AS (
        SELECT
          lq.question_id,
          lq.latest_is_correct,
          lq.is_starter,
          fq.first_is_correct,
          CASE
            WHEN lq.latest_is_correct AND NOT fq.first_is_correct AND NOT lq.is_starter
            THEN bilimyol_private.is_choice_question(p_course_id, lq.question_id)
            ELSE false
          END AS is_choice
        FROM latest_per_q lq
        JOIN first_per_q fq ON fq.question_id = lq.question_id
      )
      SELECT
        (SELECT pg_catalog.count(*)::INT FROM post_attempts),
        pg_catalog.count(*)::INT,
        pg_catalog.count(*) FILTER (WHERE pq.latest_is_correct)::INT,
        COALESCE(pg_catalog.bool_or(NOT pq.is_starter), false),
        COALESCE(pg_catalog.sum(CASE WHEN pq.is_starter THEN 0.5 ELSE 1.0 END), 0),
        COALESCE(pg_catalog.sum(
          CASE
            WHEN NOT pq.latest_is_correct THEN 0
            WHEN NOT pq.first_is_correct AND NOT pq.is_starter AND pq.is_choice THEN (CASE WHEN pq.is_starter THEN 0.5 ELSE 1.0 END) * 0.75
            ELSE (CASE WHEN pq.is_starter THEN 0.5 ELSE 1.0 END)
          END
        ), 0),
        COALESCE(pg_catalog.sum(
          CASE
            WHEN NOT pq.latest_is_correct THEN 0
            WHEN NOT pq.first_is_correct AND NOT pq.is_starter AND pq.is_choice THEN 0.75
            ELSE 1.0
          END
        ), 0)
      INTO
        v_post_count,
        v_unique_total,
        v_unique_correct,
        v_has_non_starter,
        v_weighted_total,
        v_weighted_correct,
        v_unadjusted_earned
      FROM per_question pq;

      IF v_has_non_starter THEN
        v_prior_score := NULL;
      END IF;

      IF v_post_count = 0 THEN
        WITH prior_curriculum AS MATERIALIZED (
          SELECT
            aa.id,
            aa.question_id,
            aa.is_correct,
            aa.created_at
          FROM public.answer_attempts aa
          WHERE aa.user_id = p_user_id
            AND aa.course_id = p_course_id
            AND aa.skill_id = v_skill.skill_id
            AND aa.lesson_id <> 'placement_test'
            AND NOT (
              aa.lesson_id IN ('lesson_math_starter', 'lesson_eng_starter', 'lesson_it_starter', 'lesson_logic_starter')
              OR (v_starter_lesson_id IS NOT NULL AND aa.lesson_id = v_starter_lesson_id)
            )
        ),
        prior_latest AS (
          SELECT DISTINCT ON (pc.question_id)
            pc.question_id,
            pc.is_correct AS latest_is_correct
          FROM prior_curriculum pc
          ORDER BY pc.question_id, pc.created_at DESC, pc.id DESC
        ),
        prior_first AS (
          SELECT DISTINCT ON (pc.question_id)
            pc.question_id,
            pc.is_correct AS first_is_correct
          FROM prior_curriculum pc
          ORDER BY pc.question_id, pc.created_at ASC, pc.id ASC
        ),
        prior_per_q AS (
          SELECT
            pl.question_id,
            pl.latest_is_correct,
            pf.first_is_correct,
            CASE
              WHEN pl.latest_is_correct AND NOT pf.first_is_correct
              THEN bilimyol_private.is_choice_question(p_course_id, pl.question_id)
              ELSE false
            END AS is_choice
          FROM prior_latest pl
          JOIN prior_first pf ON pf.question_id = pl.question_id
        )
        SELECT
          pg_catalog.count(*)::INT,
          pg_catalog.count(*) FILTER (WHERE ppq.latest_is_correct)::INT,
          COALESCE(pg_catalog.sum(
            CASE
              WHEN NOT ppq.latest_is_correct THEN 0
              WHEN NOT ppq.first_is_correct AND ppq.is_choice THEN 0.75
              ELSE 1.0
            END
          ), 0)
        INTO v_unique_total, v_unique_correct, v_unadjusted_earned
        FROM prior_per_q ppq;

        IF v_unique_total > 0 THEN
          v_prior_score := NULL;
          v_score := pg_catalog.round((v_unadjusted_earned / v_unique_total::NUMERIC) * 100.0)::INT;
        ELSE
          v_score := 0;
        END IF;
      ELSIF v_prior_score IS NULL AND v_has_non_starter THEN
        v_score := pg_catalog.round((v_unadjusted_earned / GREATEST(1, v_unique_total)::NUMERIC) * 100.0)::INT;
      ELSE
        v_score := bilimyol_private.compute_calibrated_skill_score(
          v_weighted_correct,
          v_weighted_total,
          v_prior_score,
          (v_prior_score IS NULL AND NOT v_has_non_starter),
          v_has_non_starter
        );
      END IF;
    ELSE
      WITH post_attempts AS (
        SELECT
          aa.id,
          aa.question_id,
          aa.lesson_id,
          aa.is_correct,
          aa.created_at,
          (
            aa.lesson_id IN ('lesson_math_starter', 'lesson_eng_starter', 'lesson_it_starter', 'lesson_logic_starter')
            OR (v_starter_lesson_id IS NOT NULL AND aa.lesson_id = v_starter_lesson_id)
          ) AS is_starter
        FROM public.answer_attempts aa
        WHERE aa.user_id = p_user_id
          AND aa.course_id = p_course_id
          AND aa.skill_id = v_skill.skill_id
          AND aa.lesson_id <> 'placement_test'
          AND (v_latest_plc_at IS NULL OR aa.created_at > v_latest_plc_at)
      ),
      per_question AS (
        SELECT DISTINCT ON (pa.question_id)
          pa.question_id,
          pa.is_correct AS latest_is_correct
        FROM post_attempts pa
        ORDER BY pa.question_id, pa.created_at DESC, pa.id DESC
      )
      SELECT
        pg_catalog.count(*)::INT,
        COALESCE((SELECT pg_catalog.count(*)::INT FROM per_question), 0),
        COALESCE((SELECT pg_catalog.count(*) FILTER (WHERE latest_is_correct)::INT FROM per_question), 0),
        COALESCE(pg_catalog.bool_or(NOT pa.is_starter), false),
        COALESCE(pg_catalog.sum(CASE WHEN pa.is_starter THEN 0.5 ELSE 1.0 END), 0),
        COALESCE(pg_catalog.sum(
          CASE
            WHEN pa.is_correct THEN (CASE WHEN pa.is_starter THEN 0.5 ELSE 1.0 END)
            ELSE 0
          END
        ), 0)
      INTO
        v_post_count,
        v_unique_total,
        v_unique_correct,
        v_has_non_starter,
        v_weighted_total,
        v_weighted_correct
      FROM post_attempts pa;

      IF v_post_count = 0 THEN
        v_score := COALESCE(v_prior_score, 0);
      ELSE
        v_score := bilimyol_private.compute_calibrated_skill_score(
          v_weighted_correct,
          v_weighted_total,
          v_prior_score,
          (v_prior_score IS NULL AND NOT v_has_non_starter),
          v_has_non_starter
        );
      END IF;
    END IF;

    v_score := GREATEST(0, LEAST(100, COALESCE(v_score, 0)));

    SELECT COALESCE(pg_catalog.max(ra.after_score), 0)
    INTO v_reinf_floor
    FROM public.reinforcement_attempts ra
    WHERE ra.user_id = p_user_id
      AND ra.course_id = p_course_id
      AND ra.skill_id = v_skill.skill_id
      AND ra.is_correct = true
      AND (v_latest_plc_at IS NULL OR p_course_id = 'course_eng_01' OR ra.created_at > v_latest_plc_at)
      AND NOT EXISTS (
        SELECT 1
        FROM public.answer_attempts newer_wrong
        WHERE newer_wrong.user_id = p_user_id
          AND newer_wrong.course_id = p_course_id
          AND newer_wrong.skill_id = v_skill.skill_id
          AND newer_wrong.lesson_id <> 'placement_test'
          AND newer_wrong.is_correct = false
          AND newer_wrong.created_at > ra.created_at
      );

    IF v_reinf_floor > v_score THEN
      v_score := v_reinf_floor;
    END IF;

    v_effective_count := GREATEST(
      COALESCE(v_unique_total, 0),
      CASE WHEN v_prior_score IS NOT NULL THEN 2 ELSE 0 END,
      CASE WHEN v_reinf_floor > 0 THEN 1 ELSE 0 END
    );
    v_mastery_count := CASE
      WHEN COALESCE(v_unique_total, 0) > 0 THEN v_unique_total
      WHEN v_prior_score IS NOT NULL THEN 4
      ELSE 1
    END;
    v_mastery := bilimyol_private.get_mastery_level(v_score, v_mastery_count);

    INSERT INTO public.learner_skill_scores (
      user_id, course_id, skill_id, score, mastery_level, is_weakest_focus, confidence, attempt_count, last_updated
    )
    VALUES (
      p_user_id,
      p_course_id,
      v_skill.skill_id,
      v_score,
      v_mastery,
      false,
      bilimyol_private.compute_confidence_numeric(v_effective_count),
      GREATEST(1, v_effective_count),
      pg_catalog.now()
    )
    ON CONFLICT (user_id, course_id, skill_id) DO UPDATE SET
      score = EXCLUDED.score,
      mastery_level = EXCLUDED.mastery_level,
      confidence = EXCLUDED.confidence,
      attempt_count = EXCLUDED.attempt_count,
      last_updated = pg_catalog.now();

    IF v_score < v_min_score THEN
      v_min_score := v_score;
      v_weakest_skill_id := v_skill.skill_id;
    END IF;

    v_result := v_result || pg_catalog.jsonb_build_object(
      v_skill.skill_id,
      pg_catalog.jsonb_build_object(
        'score', v_score,
        'attempt_count', GREATEST(1, v_effective_count),
        'unique_total', COALESCE(v_unique_total, 0),
        'unique_correct', COALESCE(v_unique_correct, 0),
        'mastery_level', v_mastery,
        'confidence', bilimyol_private.compute_confidence_label(v_effective_count)
      )
    );
  END LOOP;

  UPDATE public.learner_skill_scores lss
  SET is_weakest_focus = (v_min_score < 80 AND lss.skill_id = v_weakest_skill_id)
  WHERE lss.user_id = p_user_id
    AND lss.course_id = p_course_id
    AND lss.is_weakest_focus IS DISTINCT FROM (v_min_score < 80 AND lss.skill_id = v_weakest_skill_id);

  RETURN v_result;
END;
$function$;

-- ============================================================================
-- 8. RPC & Role Statement / Lock Timeout Guardrails (FIX-P1-51)
-- ============================================================================

DO $$
DECLARE
  v_fn RECORD;
BEGIN
  FOR v_fn IN
    SELECT
      pg_catalog.format(
        '%I.%I(%s)',
        n.nspname,
        p.proname,
        pg_catalog.pg_get_function_identity_arguments(p.oid)
      ) AS fn_sig,
      p.proname AS fn_name
    FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname IN ('public', 'bilimyol_private')
      AND p.prosecdef = true
      AND p.prokind = 'f'
  LOOP
    EXECUTE pg_catalog.format('ALTER FUNCTION %s SET lock_timeout = %L', v_fn.fn_sig, '3s');
    IF v_fn.fn_name IN ('admin_save_lesson', 'admin_save_question', 'provision_missing_profiles') THEN
      EXECUTE pg_catalog.format('ALTER FUNCTION %s SET statement_timeout = %L', v_fn.fn_sig, '15s');
    ELSE
      EXECUTE pg_catalog.format('ALTER FUNCTION %s SET statement_timeout = %L', v_fn.fn_sig, '8s');
    END IF;
  END LOOP;
END;
$$;

DO $$
BEGIN
  BEGIN
    ALTER ROLE anon SET statement_timeout = '5s';
    ALTER ROLE anon SET lock_timeout = '3s';
  EXCEPTION WHEN insufficient_privilege OR undefined_object THEN
    NULL;
  END;
  BEGIN
    ALTER ROLE authenticated SET statement_timeout = '8s';
    ALTER ROLE authenticated SET lock_timeout = '3s';
  EXCEPTION WHEN insufficient_privilege OR undefined_object THEN
    NULL;
  END;
  BEGIN
    ALTER ROLE service_role SET statement_timeout = '15s';
    ALTER ROLE service_role SET lock_timeout = '5s';
  EXCEPTION WHEN insufficient_privilege OR undefined_object THEN
    NULL;
  END;
END;
$$;

COMMIT;
