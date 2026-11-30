-- ============================================================================
-- Migration #41: W4-B2 Data Integrity, Soft Archival, Multi-Course Plan UPSERT
--                & Flashcard SRS Persistence
-- Findings: FIX-P1-49, FIX-P1-39 (DB), FIX-P1-12 (DB)
-- Forward-only & idempotent across Cloud-Default and Legacy-Grant postures.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. FIX-P1-49: Soft-archival columns on courses, skills, questions, roadmap_nodes
-- ----------------------------------------------------------------------------
ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.skills
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.roadmap_nodes
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_courses_active_archived
  ON public.courses (is_active, is_archived);
CREATE INDEX IF NOT EXISTS idx_skills_course_archived
  ON public.skills (course_id, is_archived, order_index);
CREATE INDEX IF NOT EXISTS idx_questions_course_archived
  ON public.questions (course_id, skill_id, is_archived);
CREATE INDEX IF NOT EXISTS idx_roadmap_nodes_course_archived
  ON public.roadmap_nodes (course_id, is_active, is_archived, order_index);

-- ----------------------------------------------------------------------------
-- 2. FIX-P1-49: Composite key UNIQUE(course_id, id) on public.skills
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint c
    JOIN pg_catalog.pg_class t ON t.oid = c.conrelid
    JOIN pg_catalog.pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'skills'
      AND c.contype IN ('u', 'p')
      AND pg_catalog.pg_get_constraintdef(c.oid) ~ '\(course_id,\s*id\)'
  ) THEN
    ALTER TABLE public.skills
      ADD CONSTRAINT skills_course_id_id_key UNIQUE (course_id, id);
  END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. FIX-P1-49: Defensive pre-constraint normalization & orphan backfill
-- ----------------------------------------------------------------------------
-- 3a. Backfill/normalize roadmap_nodes.target_lesson_id & (course_id, skill_id)
UPDATE public.roadmap_nodes rn
SET course_id = s.course_id
FROM public.skills s
WHERE rn.skill_id = s.id
  AND rn.course_id IS DISTINCT FROM s.course_id;

UPDATE public.roadmap_nodes rn
SET target_lesson_id = (
  SELECT l.id
  FROM public.lessons l
  WHERE l.course_id = rn.course_id
    AND l.skill_id = rn.skill_id
  ORDER BY l.is_published DESC, l.is_archived ASC, l.created_at DESC NULLS LAST, l.id ASC
  LIMIT 1
)
WHERE rn.target_lesson_id IS NULL
   OR NOT EXISTS (SELECT 1 FROM public.lessons l WHERE l.id = rn.target_lesson_id);

DELETE FROM public.roadmap_nodes rn
WHERE rn.target_lesson_id IS NULL
   OR NOT EXISTS (SELECT 1 FROM public.lessons l WHERE l.id = rn.target_lesson_id)
   OR NOT EXISTS (SELECT 1 FROM public.skills s WHERE s.course_id = rn.course_id AND s.id = rn.skill_id);

-- 3b. Align questions, lessons, generated_lessons (course_id, skill_id) with skills
UPDATE public.questions q
SET course_id = s.course_id
FROM public.skills s
WHERE q.skill_id = s.id
  AND q.course_id IS DISTINCT FROM s.course_id;

DELETE FROM public.questions q
WHERE NOT EXISTS (
  SELECT 1 FROM public.skills s WHERE s.course_id = q.course_id AND s.id = q.skill_id
);

UPDATE public.lessons l
SET course_id = s.course_id
FROM public.skills s
WHERE l.skill_id = s.id
  AND l.course_id IS DISTINCT FROM s.course_id;

DELETE FROM public.lessons l
WHERE NOT EXISTS (
  SELECT 1 FROM public.skills s WHERE s.course_id = l.course_id AND s.id = l.skill_id
);

UPDATE public.generated_lessons gl
SET course_id = s.course_id
FROM public.skills s
WHERE gl.skill_id = s.id
  AND gl.course_id IS DISTINCT FROM s.course_id;

DELETE FROM public.generated_lessons gl
WHERE NOT EXISTS (
  SELECT 1 FROM public.skills s WHERE s.course_id = gl.course_id AND s.id = gl.skill_id
);

-- 3c. Backfill/normalize answer_attempts.(course_id, skill_id) from questions/lessons/skills
UPDATE public.answer_attempts aa
SET course_id = q.course_id,
    skill_id = q.skill_id
FROM public.questions q
WHERE aa.question_id = q.id
  AND (
    aa.course_id IS NULL
    OR aa.skill_id IS NULL
    OR NOT EXISTS (
      SELECT 1 FROM public.skills s
      WHERE s.course_id = aa.course_id AND s.id = aa.skill_id
    )
  );

UPDATE public.answer_attempts aa
SET course_id = l.course_id,
    skill_id = l.skill_id
FROM public.lessons l
WHERE (
    aa.lesson_id = l.id
    OR (
      pg_catalog.starts_with(COALESCE(aa.lesson_id, ''), 'reinf_lesson_')
      AND l.id = pg_catalog.substr(aa.lesson_id, 14)
    )
  )
  AND (
    aa.course_id IS NULL
    OR aa.skill_id IS NULL
    OR NOT EXISTS (
      SELECT 1 FROM public.skills s
      WHERE s.course_id = aa.course_id AND s.id = aa.skill_id
    )
  );

UPDATE public.answer_attempts aa
SET course_id = s.course_id
FROM public.skills s
WHERE aa.skill_id = s.id
  AND (
    aa.course_id IS NULL
    OR NOT EXISTS (
      SELECT 1 FROM public.skills s2
      WHERE s2.course_id = aa.course_id AND s2.id = aa.skill_id
    )
  );

DELETE FROM public.answer_attempts aa
WHERE aa.course_id IS NULL
   OR aa.skill_id IS NULL
   OR NOT EXISTS (
     SELECT 1 FROM public.skills s
     WHERE s.course_id = aa.course_id AND s.id = aa.skill_id
   );

-- 3d. Normalize user-history tables before enforcing FKs / ON DELETE RESTRICT
UPDATE public.learner_profiles lp
SET selected_course_id = NULL
WHERE lp.selected_course_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM public.courses c WHERE c.id = lp.selected_course_id);

UPDATE public.placement_attempts pa
SET weakest_skill_id = NULL
WHERE pa.weakest_skill_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.skills s
    WHERE s.course_id = pa.course_id AND s.id = pa.weakest_skill_id
  );

DELETE FROM public.lesson_progress lp
WHERE lp.course_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM public.courses c WHERE c.id = lp.course_id);

DELETE FROM public.learner_skill_scores lss
WHERE NOT EXISTS (
  SELECT 1 FROM public.skills s
  WHERE s.course_id = lss.course_id AND s.id = lss.skill_id
);

DELETE FROM public.reinforcement_attempts ra
WHERE NOT EXISTS (
  SELECT 1 FROM public.skills s
  WHERE s.course_id = ra.course_id AND s.id = ra.skill_id
);

DELETE FROM public.ai_practice_items api
WHERE NOT EXISTS (
  SELECT 1 FROM public.skills s
  WHERE s.course_id = api.course_id AND s.id = api.skill_id
);

UPDATE public.learning_sessions ls
SET course_id = 'course_math_01'
WHERE NOT EXISTS (SELECT 1 FROM public.courses c WHERE c.id = ls.course_id)
  AND EXISTS (SELECT 1 FROM public.courses c WHERE c.id = 'course_math_01');

DELETE FROM public.learning_sessions ls
WHERE NOT EXISTS (SELECT 1 FROM public.courses c WHERE c.id = ls.course_id);

-- ----------------------------------------------------------------------------
-- 4. FIX-P1-49: Enforce NOT NULL, composite (course_id, skill_id) FKs,
--               and ON DELETE RESTRICT on historical / referenced tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.roadmap_nodes
  ALTER COLUMN target_lesson_id SET NOT NULL;

ALTER TABLE public.answer_attempts
  ALTER COLUMN course_id SET NOT NULL,
  ALTER COLUMN skill_id SET NOT NULL;

-- roadmap_nodes.target_lesson_id -> public.lessons(id) ON DELETE RESTRICT
ALTER TABLE public.roadmap_nodes
  DROP CONSTRAINT IF EXISTS roadmap_nodes_target_lesson_id_fkey;
ALTER TABLE public.roadmap_nodes
  ADD CONSTRAINT roadmap_nodes_target_lesson_id_fkey
  FOREIGN KEY (target_lesson_id) REFERENCES public.lessons(id) ON DELETE RESTRICT;

-- placement_answers.question_id -> public.questions(id) ON DELETE RESTRICT (was CASCADE!)
ALTER TABLE public.placement_answers
  DROP CONSTRAINT IF EXISTS placement_answers_question_id_fkey;
ALTER TABLE public.placement_answers
  ADD CONSTRAINT placement_answers_question_id_fkey
  FOREIGN KEY (question_id) REFERENCES public.questions(id) ON DELETE RESTRICT;

-- learner_profiles.selected_course_id -> public.courses(id) ON DELETE RESTRICT (was NO ACTION)
ALTER TABLE public.learner_profiles
  DROP CONSTRAINT IF EXISTS learner_profiles_selected_course_id_fkey;
ALTER TABLE public.learner_profiles
  ADD CONSTRAINT learner_profiles_selected_course_id_fkey
  FOREIGN KEY (selected_course_id) REFERENCES public.courses(id) ON DELETE RESTRICT;

-- lesson_progress.course_id -> public.courses(id) ON DELETE RESTRICT (was NO ACTION)
ALTER TABLE public.lesson_progress
  DROP CONSTRAINT IF EXISTS lesson_progress_course_id_fkey;
ALTER TABLE public.lesson_progress
  ADD CONSTRAINT lesson_progress_course_id_fkey
  FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE RESTRICT;

-- placement_attempts.weakest_skill_id -> ON DELETE RESTRICT + composite (course_id, weakest_skill_id)
ALTER TABLE public.placement_attempts
  DROP CONSTRAINT IF EXISTS placement_attempts_weakest_skill_id_fkey,
  DROP CONSTRAINT IF EXISTS placement_attempts_course_weakest_skill_fkey;
ALTER TABLE public.placement_attempts
  ADD CONSTRAINT placement_attempts_weakest_skill_id_fkey
    FOREIGN KEY (weakest_skill_id) REFERENCES public.skills(id) ON DELETE RESTRICT,
  ADD CONSTRAINT placement_attempts_course_weakest_skill_fkey
    FOREIGN KEY (course_id, weakest_skill_id) REFERENCES public.skills(course_id, id) ON DELETE RESTRICT;

-- reinforcement_attempts.(course_id, skill_id) -> ON DELETE RESTRICT + composite FK
ALTER TABLE public.reinforcement_attempts
  DROP CONSTRAINT IF EXISTS reinforcement_attempts_course_id_fkey,
  DROP CONSTRAINT IF EXISTS reinforcement_attempts_skill_id_fkey,
  DROP CONSTRAINT IF EXISTS reinforcement_attempts_course_skill_fkey;
ALTER TABLE public.reinforcement_attempts
  ADD CONSTRAINT reinforcement_attempts_course_id_fkey
    FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE RESTRICT,
  ADD CONSTRAINT reinforcement_attempts_skill_id_fkey
    FOREIGN KEY (skill_id) REFERENCES public.skills(id) ON DELETE RESTRICT,
  ADD CONSTRAINT reinforcement_attempts_course_skill_fkey
    FOREIGN KEY (course_id, skill_id) REFERENCES public.skills(course_id, id) ON DELETE RESTRICT;

-- learner_skill_scores.(course_id, skill_id) -> ON DELETE RESTRICT + composite FK
ALTER TABLE public.learner_skill_scores
  DROP CONSTRAINT IF EXISTS learner_skill_scores_course_id_fkey,
  DROP CONSTRAINT IF EXISTS learner_skill_scores_skill_id_fkey,
  DROP CONSTRAINT IF EXISTS learner_skill_scores_course_skill_fkey;
ALTER TABLE public.learner_skill_scores
  ADD CONSTRAINT learner_skill_scores_course_id_fkey
    FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE RESTRICT,
  ADD CONSTRAINT learner_skill_scores_skill_id_fkey
    FOREIGN KEY (skill_id) REFERENCES public.skills(id) ON DELETE RESTRICT,
  ADD CONSTRAINT learner_skill_scores_course_skill_fkey
    FOREIGN KEY (course_id, skill_id) REFERENCES public.skills(course_id, id) ON DELETE RESTRICT;

-- ai_practice_items.(course_id, skill_id) -> ON DELETE RESTRICT + composite FK
ALTER TABLE public.ai_practice_items
  DROP CONSTRAINT IF EXISTS ai_practice_items_course_id_fkey,
  DROP CONSTRAINT IF EXISTS ai_practice_items_skill_id_fkey,
  DROP CONSTRAINT IF EXISTS ai_practice_items_course_skill_fkey;
ALTER TABLE public.ai_practice_items
  ADD CONSTRAINT ai_practice_items_course_id_fkey
    FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE RESTRICT,
  ADD CONSTRAINT ai_practice_items_skill_id_fkey
    FOREIGN KEY (skill_id) REFERENCES public.skills(id) ON DELETE RESTRICT,
  ADD CONSTRAINT ai_practice_items_course_skill_fkey
    FOREIGN KEY (course_id, skill_id) REFERENCES public.skills(course_id, id) ON DELETE RESTRICT;

-- answer_attempts.(course_id, skill_id) -> ON DELETE RESTRICT + composite FK
ALTER TABLE public.answer_attempts
  DROP CONSTRAINT IF EXISTS answer_attempts_course_id_fkey,
  DROP CONSTRAINT IF EXISTS answer_attempts_skill_id_fkey,
  DROP CONSTRAINT IF EXISTS answer_attempts_course_skill_fkey;
ALTER TABLE public.answer_attempts
  ADD CONSTRAINT answer_attempts_course_id_fkey
    FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE RESTRICT,
  ADD CONSTRAINT answer_attempts_skill_id_fkey
    FOREIGN KEY (skill_id) REFERENCES public.skills(id) ON DELETE RESTRICT,
  ADD CONSTRAINT answer_attempts_course_skill_fkey
    FOREIGN KEY (course_id, skill_id) REFERENCES public.skills(course_id, id) ON DELETE RESTRICT;

-- learning_sessions.course_id -> public.courses(id) ON DELETE RESTRICT
ALTER TABLE public.learning_sessions
  DROP CONSTRAINT IF EXISTS learning_sessions_course_id_fkey;
ALTER TABLE public.learning_sessions
  ADD CONSTRAINT learning_sessions_course_id_fkey
    FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE RESTRICT;

-- Composite (course_id, skill_id) FKs on curriculum tables
ALTER TABLE public.questions
  DROP CONSTRAINT IF EXISTS questions_course_skill_fkey;
ALTER TABLE public.questions
  ADD CONSTRAINT questions_course_skill_fkey
    FOREIGN KEY (course_id, skill_id) REFERENCES public.skills(course_id, id) ON DELETE CASCADE;

ALTER TABLE public.lessons
  DROP CONSTRAINT IF EXISTS lessons_course_skill_fkey;
ALTER TABLE public.lessons
  ADD CONSTRAINT lessons_course_skill_fkey
    FOREIGN KEY (course_id, skill_id) REFERENCES public.skills(course_id, id) ON DELETE CASCADE;

ALTER TABLE public.generated_lessons
  DROP CONSTRAINT IF EXISTS generated_lessons_course_skill_fkey;
ALTER TABLE public.generated_lessons
  ADD CONSTRAINT generated_lessons_course_skill_fkey
    FOREIGN KEY (course_id, skill_id) REFERENCES public.skills(course_id, id) ON DELETE CASCADE;

ALTER TABLE public.roadmap_nodes
  DROP CONSTRAINT IF EXISTS roadmap_nodes_course_skill_fkey;
ALTER TABLE public.roadmap_nodes
  ADD CONSTRAINT roadmap_nodes_course_skill_fkey
    FOREIGN KEY (course_id, skill_id) REFERENCES public.skills(course_id, id) ON DELETE CASCADE;

-- ----------------------------------------------------------------------------
-- 5. FIX-P1-49: RLS policies, views & least-privilege grants for is_archived
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Allow public read on courses" ON public.courses;
CREATE POLICY "Allow public read on courses"
  ON public.courses
  FOR SELECT
  TO authenticated
  USING (is_active = true AND NOT is_archived);

DROP POLICY IF EXISTS "Allow public read on skills" ON public.skills;
CREATE POLICY "Allow public read on skills"
  ON public.skills
  FOR SELECT
  TO authenticated
  USING (
    NOT is_archived
    AND EXISTS (
      SELECT 1 FROM public.courses c
      WHERE c.id = skills.course_id
        AND c.is_active
        AND NOT c.is_archived
    )
  );

CREATE OR REPLACE FUNCTION public.is_lesson_published_active(p_lesson_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.lessons l
    WHERE l.id = p_lesson_id
      AND l.is_published
      AND NOT l.is_archived
  );
$$;

REVOKE ALL ON FUNCTION public.is_lesson_published_active(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_lesson_published_active(TEXT) TO authenticated, service_role;

DROP POLICY IF EXISTS "Allow public read on roadmap_nodes" ON public.roadmap_nodes;
CREATE POLICY "Allow public read on roadmap_nodes"
  ON public.roadmap_nodes
  FOR SELECT
  TO authenticated
  USING (
    is_active = true
    AND NOT is_archived
    AND EXISTS (
      SELECT 1 FROM public.courses c
      WHERE c.id = roadmap_nodes.course_id
        AND c.is_active
        AND NOT c.is_archived
    )
    AND EXISTS (
      SELECT 1 FROM public.skills s
      WHERE s.course_id = roadmap_nodes.course_id
        AND s.id = roadmap_nodes.skill_id
        AND NOT s.is_archived
    )
    AND public.is_lesson_published_active(roadmap_nodes.target_lesson_id)
  );

DROP POLICY IF EXISTS "Authenticated learners can read questions" ON public.questions;
CREATE POLICY "Authenticated learners can read questions"
  ON public.questions
  FOR SELECT
  TO authenticated
  USING (
    NOT is_placement
    AND NOT is_archived
    AND EXISTS (
      SELECT 1 FROM public.courses c
      WHERE c.id = questions.course_id
        AND c.is_active
        AND NOT c.is_archived
    )
    AND EXISTS (
      SELECT 1 FROM public.skills s
      WHERE s.id = questions.skill_id
        AND s.course_id = questions.course_id
        AND NOT s.is_archived
    )
  );

-- Maintain least-privilege column grants on public.questions (W0-B1/W3-B1 answer keys hidden)
REVOKE ALL ON TABLE public.questions FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id,
  course_id,
  skill_id,
  skill_domain,
  cefr_level,
  topic,
  question_type,
  text,
  text_ru,
  context_snippet,
  context_snippet_ru,
  options,
  options_ru,
  media,
  difficulty,
  formula_latex,
  audio_sim_text,
  audio_sim_speaker,
  is_placement,
  is_curated,
  is_archived,
  created_at
) ON public.questions TO authenticated;
GRANT DELETE ON TABLE public.questions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.questions TO service_role;

-- Maintain least-privilege grants on courses, skills, roadmap_nodes
REVOKE ALL ON TABLE public.courses, public.skills, public.roadmap_nodes FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.courses, public.skills, public.roadmap_nodes TO authenticated, service_role;
GRANT INSERT, UPDATE, DELETE ON TABLE public.courses, public.skills TO authenticated;

-- Update learner_questions & admin_questions views
DROP VIEW IF EXISTS public.learner_questions;
CREATE VIEW public.learner_questions
  WITH (security_invoker = true)
AS
SELECT
  id,
  course_id,
  skill_id,
  skill_domain,
  cefr_level,
  topic,
  question_type,
  text,
  text_ru,
  context_snippet,
  context_snippet_ru,
  options,
  options_ru,
  media,
  difficulty,
  formula_latex,
  audio_sim_text,
  audio_sim_speaker,
  is_placement,
  created_at
FROM public.questions
WHERE is_curated = true
  AND NOT is_archived
  AND id !~ '^(q_ai_|q_gen_|q_reinf_|q_fallback_|ai_q_)';

DROP VIEW IF EXISTS public.admin_questions;
CREATE VIEW public.admin_questions AS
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
WHERE public.is_admin()
  AND q.is_curated = true
  AND q.id !~ '^(q_ai_|q_gen_|q_reinf_|q_fallback_|ai_q_)';

REVOKE ALL ON TABLE public.learner_questions, public.admin_questions
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.learner_questions, public.admin_questions
  TO authenticated;

-- Update public.learner_lessons to exclude lessons under inactive/archived courses or archived skills
CREATE OR REPLACE VIEW public.learner_lessons
  WITH (security_invoker = false)
AS
WITH math_unlocked AS (
  SELECT u.target_lesson_id
  FROM public.unlocked_math_lesson_ids() u
)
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
    WHEN (l.course_id = 'course_math_01' AND mu.target_lesson_id IS NULL)
    THEN '[]'::pg_catalog.jsonb
    ELSE public.sanitize_learner_content(l.steps)
  END AS steps,
  CASE
    WHEN NOT (l.course_id = 'course_math_01' AND mu.target_lesson_id IS NULL)
    THEN public.sanitize_learner_content(l.reinforcement_exercise)
  END AS reinforcement_exercise,
  CASE
    WHEN NOT (l.course_id = 'course_math_01' AND mu.target_lesson_id IS NULL)
    THEN public.sanitize_learner_content(l.alternate_exercise)
  END AS alternate_exercise,
  l.is_published,
  l.is_archived,
  l.created_at,
  l.updated_at,
  (l.course_id = 'course_math_01' AND mu.target_lesson_id IS NULL) AS is_locked
FROM public.lessons l
LEFT JOIN math_unlocked mu
  ON l.course_id = 'course_math_01'
 AND mu.target_lesson_id = l.id
WHERE l.is_published
  AND NOT l.is_archived
  AND EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.id = l.course_id
      AND c.is_active
      AND NOT c.is_archived
  )
  AND EXISTS (
    SELECT 1 FROM public.skills s
    WHERE s.course_id = l.course_id
      AND s.id = l.skill_id
      AND NOT s.is_archived
  );

REVOKE ALL ON public.learner_lessons FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.learner_lessons TO authenticated, service_role;

-- Update bilimyol_private.placement_question_bank to exclude archived items
CREATE OR REPLACE VIEW bilimyol_private.placement_question_bank AS
SELECT q.*
FROM public.questions q
JOIN public.courses c ON c.id = q.course_id
JOIN public.skills s ON s.course_id = q.course_id AND s.id = q.skill_id
WHERE q.is_placement
  AND NOT q.is_archived
  AND c.is_active
  AND NOT c.is_archived
  AND NOT s.is_archived
  AND NOT EXISTS (
    SELECT 1
    FROM bilimyol_private.demo_placement_question_ids demo
    WHERE demo.question_id = q.id
  );
REVOKE ALL ON bilimyol_private.placement_question_bank FROM PUBLIC, anon, authenticated;

-- Recreate bilimyol_private.math_pilot_objectives (includes n.is_archived & NOT n.is_archived)
DROP VIEW IF EXISTS bilimyol_private.math_pilot_items;
DROP VIEW IF EXISTS bilimyol_private.math_pilot_objectives;

CREATE VIEW bilimyol_private.math_pilot_objectives AS
SELECT n.*, n.id = 'node_math_alg' AS is_optional
FROM public.roadmap_nodes n
JOIN public.lessons l ON l.id = n.target_lesson_id AND l.course_id = n.course_id
JOIN public.courses c ON c.id = n.course_id
WHERE n.course_id = 'course_math_01'
  AND n.is_active
  AND NOT n.is_archived
  AND NOT n.is_reinforcement
  AND c.is_active
  AND NOT c.is_archived
  AND l.is_published
  AND NOT l.is_archived
  AND n.id IN (
    'node_math_addition',
    'node_math_multiplication',
    'node_math_expressions',
    'node_math_eq',
    'node_math_func',
    'node_math_graphs',
    'node_math_alg'
  );

CREATE VIEW bilimyol_private.math_pilot_items AS
SELECT l.id AS lesson_id,
       l.skill_id,
       step->>'masteryCheckpoint' AS checkpoint,
       step->'interactiveQuestion'->>'id' AS question_id
FROM bilimyol_private.math_pilot_objectives n
JOIN public.lessons l ON l.id = n.target_lesson_id
CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(l.steps) AS step
WHERE step->>'masteryCheckpoint' IN ('application', 'retrieval')
  AND pg_catalog.starts_with(step->'interactiveQuestion'->>'id', 'q_pilot_' || l.id || '_');

REVOKE ALL ON bilimyol_private.math_pilot_objectives, bilimyol_private.math_pilot_items
  FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 6. FIX-P1-49: SECURITY DEFINER Admin Soft-Archive RPCs
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_archive_course(
  p_course_id TEXT,
  p_archived BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_archived BOOLEAN := COALESCE(p_archived, true);
  v_row RECORD;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Faqat administrator kursni arxivlashi mumkin.' USING ERRCODE = '42501';
  END IF;
  IF NULLIF(pg_catalog.btrim(p_course_id), '') IS NULL THEN
    RAISE EXCEPTION 'Kurs identifikatori noto‘g‘ri.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.courses
  SET is_archived = v_archived,
      is_active = NOT v_archived
  WHERE id = p_course_id
  RETURNING id, is_archived, is_active INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kurs topilmadi.' USING ERRCODE = '22023';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'id', v_row.id,
    'is_archived', v_row.is_archived,
    'is_active', v_row.is_active
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_archive_skill(
  p_skill_id TEXT,
  p_archived BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_archived BOOLEAN := COALESCE(p_archived, true);
  v_row RECORD;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Faqat administrator ko‘nikmani arxivlashi mumkin.' USING ERRCODE = '42501';
  END IF;
  IF NULLIF(pg_catalog.btrim(p_skill_id), '') IS NULL THEN
    RAISE EXCEPTION 'Ko‘nikma identifikatori noto‘g‘ri.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.skills
  SET is_archived = v_archived
  WHERE id = p_skill_id
  RETURNING id, course_id, is_archived INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ko‘nikma topilmadi.' USING ERRCODE = '22023';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'id', v_row.id,
    'course_id', v_row.course_id,
    'is_archived', v_row.is_archived
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_archive_question(
  p_question_id TEXT,
  p_archived BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_archived BOOLEAN := COALESCE(p_archived, true);
  v_row RECORD;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Faqat administrator savolni arxivlashi mumkin.' USING ERRCODE = '42501';
  END IF;
  IF NULLIF(pg_catalog.btrim(p_question_id), '') IS NULL THEN
    RAISE EXCEPTION 'Savol identifikatori noto‘g‘ri.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.questions
  SET is_archived = v_archived
  WHERE id = p_question_id
  RETURNING id, course_id, is_archived INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Savol topilmadi.' USING ERRCODE = '22023';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'id', v_row.id,
    'course_id', v_row.course_id,
    'is_archived', v_row.is_archived
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_archive_lesson(
  p_lesson_id TEXT,
  p_archived BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_archived BOOLEAN := COALESCE(p_archived, true);
  v_row RECORD;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Faqat administrator darsni arxivlashi mumkin.' USING ERRCODE = '42501';
  END IF;
  IF NULLIF(pg_catalog.btrim(p_lesson_id), '') IS NULL THEN
    RAISE EXCEPTION 'Dars identifikatori noto‘g‘ri.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.lessons
  SET is_archived = v_archived,
      updated_at = pg_catalog.now()
  WHERE id = p_lesson_id
  RETURNING id, course_id, is_archived INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Dars topilmadi.' USING ERRCODE = '22023';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'id', v_row.id,
    'course_id', v_row.course_id,
    'is_archived', v_row.is_archived
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_archive_course(TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_archive_skill(TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_archive_question(TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_archive_lesson(TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.admin_archive_course(TEXT, BOOLEAN) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_archive_skill(TEXT, BOOLEAN) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_archive_question(TEXT, BOOLEAN) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_archive_lesson(TEXT, BOOLEAN) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 7. FIX-P1-39 (DB) & FIX-P1-12 (DB): learner_profiles JSONB columns &
--    atomic cross-course UPSERT save_course_learning_plan
-- ----------------------------------------------------------------------------
ALTER TABLE public.learner_profiles
  ADD COLUMN IF NOT EXISTS course_learning_plans JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS flashcard_srs_by_course JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.learner_profiles
  DROP CONSTRAINT IF EXISTS learner_profiles_domain_bounds_check;
ALTER TABLE public.learner_profiles
  ADD CONSTRAINT learner_profiles_domain_bounds_check CHECK (
    goal IN ('mastery', 'exam_prep', 'skills_boost')
    AND daily_minutes IN (15, 30, 60)
    AND initial_level IN ('beginner', 'intermediate', 'advanced')
    AND pg_catalog.jsonb_typeof(course_levels) = 'object'
    AND pg_catalog.octet_length(course_levels::text) <= 4096
    AND NOT pg_catalog.jsonb_path_exists(
      course_levels,
      '$.* ? (@.type() != "string" || (@ != "beginner" && @ != "intermediate" && @ != "advanced"))'
    )
    AND pg_catalog.jsonb_typeof(placement_score_by_course) = 'object'
    AND pg_catalog.octet_length(placement_score_by_course::text) <= 4096
    AND NOT pg_catalog.jsonb_path_exists(
      placement_score_by_course,
      '$.* ? (@.type() != "number" || @ < 0 || @ > 100)'
    )
    AND pg_catalog.jsonb_typeof(placement_cefr_by_course) = 'object'
    AND pg_catalog.octet_length(placement_cefr_by_course::text) <= 4096
    AND NOT pg_catalog.jsonb_path_exists(
      placement_cefr_by_course,
      '$.* ? (@.type() != "string" || (@ != "Pre-A1" && @ != "A1" && @ != "A2" && @ != "B1" && @ != "B2" && @ != "C1" && @ != "C2"))'
    )
    AND pg_catalog.jsonb_typeof(placement_skill_scores_by_course) = 'object'
    AND pg_catalog.octet_length(placement_skill_scores_by_course::text) <= 32768
    AND pg_catalog.jsonb_typeof(course_learning_plans) = 'object'
    AND pg_catalog.pg_column_size(course_learning_plans) <= 65536
    AND pg_catalog.jsonb_typeof(flashcard_srs_by_course) = 'object'
    AND pg_catalog.pg_column_size(flashcard_srs_by_course) <= 262144
  );

CREATE OR REPLACE FUNCTION public.save_course_learning_plan(
  p_course_id TEXT,
  p_goal TEXT,
  p_daily_minutes INT,
  p_level TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_plan JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Avval hisobga kiring.' USING ERRCODE = '42501';
  END IF;
  IF p_level IS NULL OR p_level NOT IN ('beginner', 'intermediate', 'advanced')
    OR p_goal IS NULL OR p_goal NOT IN ('mastery', 'exam_prep', 'skills_boost')
    OR p_daily_minutes IS NULL OR p_daily_minutes NOT IN (15, 30, 60)
    OR NULLIF(pg_catalog.btrim(p_course_id), '') IS NULL
    OR NOT EXISTS (
      SELECT 1 FROM public.courses c
      WHERE c.id = p_course_id
        AND c.is_active
        AND NOT c.is_archived
    ) THEN
    RAISE EXCEPTION 'Fan yoki o‘rganish sozlamalari noto‘g‘ri.' USING ERRCODE = '22023';
  END IF;

  v_plan := pg_catalog.jsonb_build_object(
    'goal', p_goal,
    'daily_minutes', p_daily_minutes,
    'initial_level', p_level
  );

  INSERT INTO public.learner_profiles (
    user_id,
    selected_course_id,
    goal,
    daily_minutes,
    initial_level,
    course_levels,
    course_learning_plans,
    updated_at
  )
  VALUES (
    v_uid,
    p_course_id,
    p_goal,
    p_daily_minutes,
    p_level,
    pg_catalog.jsonb_build_object(p_course_id, p_level),
    pg_catalog.jsonb_build_object(p_course_id, v_plan),
    pg_catalog.now()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    selected_course_id = p_course_id,
    goal = p_goal,
    daily_minutes = p_daily_minutes,
    initial_level = p_level,
    course_levels = pg_catalog.jsonb_set(
      COALESCE(public.learner_profiles.course_levels, '{}'::pg_catalog.jsonb),
      ARRAY[p_course_id],
      pg_catalog.to_jsonb(p_level),
      true
    ),
    course_learning_plans = pg_catalog.jsonb_set(
      COALESCE(public.learner_profiles.course_learning_plans, '{}'::pg_catalog.jsonb),
      ARRAY[p_course_id],
      v_plan,
      true
    ),
    updated_at = pg_catalog.now();
END;
$$;

REVOKE ALL ON FUNCTION public.save_course_learning_plan(TEXT, TEXT, INT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_course_learning_plan(TEXT, TEXT, INT, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
