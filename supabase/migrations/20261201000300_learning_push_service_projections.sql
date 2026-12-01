-- The sender needs only the two purpose-built projections. Do not widen its
-- direct read access to learner tables. Both functions are service-role only
-- and already have an empty search_path and schema-qualified references.
ALTER FUNCTION public.learning_push_target(uuid) SECURITY DEFINER;
ALTER FUNCTION public.claim_learning_push_reminders(boolean, boolean, timestamptz) SECURITY DEFINER;
