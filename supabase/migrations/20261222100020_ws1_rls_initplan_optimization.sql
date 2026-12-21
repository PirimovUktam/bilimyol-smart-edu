-- ==============================================================================
-- BILIMYO'L SMART EDU — WS1 RLS auth_rls_initplan Performance Optimization
-- Migration: 20261222100020_ws1_rls_initplan_optimization.sql
--
-- Covers Audit Finding #17 (Supabase Performance Advisor 0003_auth_rls_initplan):
-- Rewrites all 18 flagged RLS policies so Postgres evaluates (select auth.uid())
-- once per query (InitPlan) instead of once per scanned row.
--
-- ZERO permission changes: every policy keeps its exact table, name, command,
-- role scope, and equality predicate.
-- ==============================================================================

BEGIN;
SET LOCAL lock_timeout = '10s';

-- 1. public.learner_profiles
DROP POLICY IF EXISTS "User can CRUD own learner profile" ON public.learner_profiles;
CREATE POLICY "User can CRUD own learner profile"
  ON public.learner_profiles
  FOR ALL
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- 2. public.lesson_attempts
DROP POLICY IF EXISTS "User can CRUD own lesson attempts" ON public.lesson_attempts;
CREATE POLICY "User can CRUD own lesson attempts"
  ON public.lesson_attempts
  FOR ALL
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- 3. public.ai_recommendations
DROP POLICY IF EXISTS "User can CRUD own AI recommendations" ON public.ai_recommendations;
CREATE POLICY "User can CRUD own AI recommendations"
  ON public.ai_recommendations
  FOR ALL
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- 4. public.user_preferences
DROP POLICY IF EXISTS "User can CRUD own preferences" ON public.user_preferences;
CREATE POLICY "User can CRUD own preferences"
  ON public.user_preferences
  FOR ALL
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- 5. public.profiles (self read)
DROP POLICY IF EXISTS "Profiles self read" ON public.profiles;
CREATE POLICY "Profiles self read"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = (select auth.uid()));

-- 6. public.profiles (self update)
DROP POLICY IF EXISTS "Profiles self update" ON public.profiles;
CREATE POLICY "Profiles self update"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = (select auth.uid()))
  WITH CHECK (id = (select auth.uid()));

-- 7. public.profiles (self insert)
DROP POLICY IF EXISTS "Profiles self insert" ON public.profiles;
CREATE POLICY "Profiles self insert"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (id = (select auth.uid()));

-- 8. public.learning_sessions
DROP POLICY IF EXISTS "Sessions self management" ON public.learning_sessions;
CREATE POLICY "Sessions self management"
  ON public.learning_sessions
  FOR ALL
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

-- 9. public.answer_attempts
DROP POLICY IF EXISTS "Learners can read own answer attempts" ON public.answer_attempts;
CREATE POLICY "Learners can read own answer attempts"
  ON public.answer_attempts
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

-- 10. public.learner_skill_scores
DROP POLICY IF EXISTS "Learners can read own skill scores" ON public.learner_skill_scores;
CREATE POLICY "Learners can read own skill scores"
  ON public.learner_skill_scores
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

-- 11. public.placement_attempts
DROP POLICY IF EXISTS "Learners can read own placement attempts" ON public.placement_attempts;
CREATE POLICY "Learners can read own placement attempts"
  ON public.placement_attempts
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

-- 12. public.placement_answers
DROP POLICY IF EXISTS "Learners can read own placement answers" ON public.placement_answers;
CREATE POLICY "Learners can read own placement answers"
  ON public.placement_answers
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

-- 13. public.gamification_profiles
DROP POLICY IF EXISTS "Learners can read own gamification profile" ON public.gamification_profiles;
CREATE POLICY "Learners can read own gamification profile"
  ON public.gamification_profiles
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

-- 14. public.daily_activity
DROP POLICY IF EXISTS "Learners can read own daily activity" ON public.daily_activity;
CREATE POLICY "Learners can read own daily activity"
  ON public.daily_activity
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

-- 15. public.daily_learning_stats
DROP POLICY IF EXISTS "Learners can read own daily learning stats" ON public.daily_learning_stats;
CREATE POLICY "Learners can read own daily learning stats"
  ON public.daily_learning_stats
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

-- 16. public.reinforcement_attempts
DROP POLICY IF EXISTS "Learners can read own reinforcement attempts" ON public.reinforcement_attempts;
CREATE POLICY "Learners can read own reinforcement attempts"
  ON public.reinforcement_attempts
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

-- 17. public.gamification_events
DROP POLICY IF EXISTS "Learners can read own gamification events" ON public.gamification_events;
CREATE POLICY "Learners can read own gamification events"
  ON public.gamification_events
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

-- 18. public.lesson_progress
DROP POLICY IF EXISTS "Learners can read own lesson progress" ON public.lesson_progress;
CREATE POLICY "Learners can read own lesson progress"
  ON public.lesson_progress
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

COMMIT;

NOTIFY pgrst, 'reload schema';
