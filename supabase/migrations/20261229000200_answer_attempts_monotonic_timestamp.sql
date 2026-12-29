-- ==============================================================================
-- BILIMYO'L SMART EDU — Deterministic Monotonic Timestamps for Answer Attempts
-- Migration: 20261229000200_answer_attempts_monotonic_timestamp.sql
--
-- Prevents same-transaction or sub-microsecond repeated attempts on the same
-- question from sharing an identical created_at and tying on random UUID id in
-- ORDER BY created_at DESC, id DESC queries (e.g. complete_lesson, skill score).
-- ==============================================================================

BEGIN;
SET LOCAL lock_timeout = '10s';

CREATE OR REPLACE FUNCTION bilimyol_private.ensure_monotonic_answer_attempt_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_prev_created_at TIMESTAMPTZ;
BEGIN
  SELECT MAX(a.created_at)
  INTO v_prev_created_at
  FROM public.answer_attempts a
  WHERE a.user_id = NEW.user_id
    AND a.question_id = NEW.question_id;

  IF v_prev_created_at IS NOT NULL
     AND COALESCE(NEW.created_at, now()) <= v_prev_created_at THEN
    NEW.created_at := GREATEST(clock_timestamp(), v_prev_created_at + interval '1 microsecond');
  ELSIF NEW.created_at IS NULL THEN
    NEW.created_at := clock_timestamp();
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION bilimyol_private.ensure_monotonic_answer_attempt_timestamp() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_answer_attempts_monotonic_created_at ON public.answer_attempts;
CREATE TRIGGER trg_answer_attempts_monotonic_created_at
  BEFORE INSERT ON public.answer_attempts
  FOR EACH ROW
  EXECUTE FUNCTION bilimyol_private.ensure_monotonic_answer_attempt_timestamp();

COMMIT;

NOTIFY pgrst, 'reload schema';
