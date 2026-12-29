-- ==============================================================================
-- BILIMYO'L SMART EDU — Wave 3: Flashcard SRS Persistence & View Hardening
-- Migration: 20261229000300_flashcard_srs_and_view_hardening.sql
--
-- Strictly non-destructive & idempotent:
--   1. Creates public.learner_flashcard_srs with ON DELETE CASCADE from auth.users,
--      explicit Data API grants, and initplan-optimized own-row RLS policies with
--      active-account enforcement.
--   2. Hardens the four owner-executed content/CMS projection views
--      (learner_lessons, learner_generated_lessons, admin_questions, admin_lessons)
--      with security_barrier = true so caller predicates cannot execute before
--      sanitization or public.is_admin() checks. These four views intentionally
--      remain owner-executed because base table SELECT privileges on raw answer-key
--      columns/JSONB are revoked from the authenticated role.
-- ==============================================================================

BEGIN;
SET LOCAL lock_timeout = '10s';

-- ------------------------------------------------------------------------------
-- 1. public.learner_flashcard_srs
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.learner_flashcard_srs (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id text NOT NULL CHECK (char_length(btrim(course_id)) BETWEEN 1 AND 100),
  card_id text NOT NULL CHECK (char_length(btrim(card_id)) BETWEEN 1 AND 128),
  state jsonb NOT NULL CHECK (
    jsonb_typeof(state) = 'object'
    AND octet_length(state::text) <= 4096
  ),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, course_id, card_id)
);

CREATE INDEX IF NOT EXISTS idx_learner_flashcard_srs_user_course
  ON public.learner_flashcard_srs (user_id, course_id);

ALTER TABLE public.learner_flashcard_srs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.learner_flashcard_srs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.learner_flashcard_srs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.learner_flashcard_srs TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'learner_flashcard_srs'
      AND policyname = 'Learners can read own flashcard srs'
  ) THEN
    CREATE POLICY "Learners can read own flashcard srs"
      ON public.learner_flashcard_srs
      FOR SELECT
      TO authenticated
      USING (
        (select auth.uid()) = user_id
        AND EXISTS (
          SELECT 1
          FROM public.profiles me
          WHERE me.id = (select auth.uid())
            AND me.account_status = 'active'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'learner_flashcard_srs'
      AND policyname = 'Learners can insert own flashcard srs'
  ) THEN
    CREATE POLICY "Learners can insert own flashcard srs"
      ON public.learner_flashcard_srs
      FOR INSERT
      TO authenticated
      WITH CHECK (
        (select auth.uid()) = user_id
        AND EXISTS (
          SELECT 1
          FROM public.profiles me
          WHERE me.id = (select auth.uid())
            AND me.account_status = 'active'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'learner_flashcard_srs'
      AND policyname = 'Learners can update own flashcard srs'
  ) THEN
    CREATE POLICY "Learners can update own flashcard srs"
      ON public.learner_flashcard_srs
      FOR UPDATE
      TO authenticated
      USING (
        (select auth.uid()) = user_id
        AND EXISTS (
          SELECT 1
          FROM public.profiles me
          WHERE me.id = (select auth.uid())
            AND me.account_status = 'active'
        )
      )
      WITH CHECK (
        (select auth.uid()) = user_id
        AND EXISTS (
          SELECT 1
          FROM public.profiles me
          WHERE me.id = (select auth.uid())
            AND me.account_status = 'active'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'learner_flashcard_srs'
      AND policyname = 'Learners can delete own flashcard srs'
  ) THEN
    CREATE POLICY "Learners can delete own flashcard srs"
      ON public.learner_flashcard_srs
      FOR DELETE
      TO authenticated
      USING (
        (select auth.uid()) = user_id
        AND EXISTS (
          SELECT 1
          FROM public.profiles me
          WHERE me.id = (select auth.uid())
            AND me.account_status = 'active'
        )
      );
  END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. Harden owner-executed content & admin projection views with security_barrier
-- ------------------------------------------------------------------------------

ALTER VIEW public.learner_lessons SET (security_barrier = true);
ALTER VIEW public.learner_generated_lessons SET (security_barrier = true);
ALTER VIEW public.admin_questions SET (security_barrier = true);
ALTER VIEW public.admin_lessons SET (security_barrier = true);

COMMIT;

NOTIFY pgrst, 'reload schema';
