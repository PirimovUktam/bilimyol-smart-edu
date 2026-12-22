-- ==============================================================================
-- BILIMYO'L SMART EDU — Grant SELECT(is_variant) for security_invoker view
-- Migration: 20261222700200_question_variant_learner_grant.sql
--
-- public.learner_questions uses WITH (security_invoker = true) and filters
-- WHERE NOT is_variant. Because authenticated has column-level SELECT grants
-- on public.questions, it requires SELECT on the non-sensitive boolean
-- is_variant column (never granting correct_index, explanation, seed, or hash).
-- ==============================================================================

BEGIN;
SET LOCAL lock_timeout = '10s';

GRANT SELECT (is_variant) ON public.questions TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
