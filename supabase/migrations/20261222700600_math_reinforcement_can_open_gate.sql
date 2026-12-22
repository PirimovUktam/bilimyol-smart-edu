-- ==============================================================================
-- BILIMYO'L SMART EDU — Math Reinforcement Gate Compatibility
-- Migration: 20261222700600_math_reinforcement_can_open_gate.sql
--
-- Forward-only, additive & idempotent.
-- Extends public.can_open_math_lesson(TEXT) so learners who have unlocked a
-- course_math_01 objective can also submit reinforcement answers and request
-- dynamic reinforcement variants under reinf_<node_id> or
-- reinf_course_math_01_<skill_id>, while keeping locked objectives blocked.
-- ==============================================================================

BEGIN;
SET LOCAL lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.can_open_math_lesson(p_lesson_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM bilimyol_private.math_progression(auth.uid()) n
    WHERE n.status <> 'locked'
      AND (
        n.target_lesson_id = p_lesson_id
        OR p_lesson_id = 'reinf_' || n.id
        OR p_lesson_id = 'reinf_course_math_01_' || n.skill_id
      )
  );
$$;

REVOKE ALL ON FUNCTION public.can_open_math_lesson(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_open_math_lesson(TEXT) TO authenticated, service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';
