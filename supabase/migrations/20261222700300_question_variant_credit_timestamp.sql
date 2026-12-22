-- ==============================================================================
-- BILIMYO'L SMART EDU — Deterministic Credit-Row Timestamp on Variant Trigger
-- Migration: 20261222700300_question_variant_credit_timestamp.sql
--
-- Ensures derived credit rows inserted by bilimyol_private.credit_variant_attempt()
-- always have a strictly newer created_at than both the earlier wrong base
-- attempt and the triggering variant attempt, preventing tie-breaks on random
-- UUID id inside single transactions or sub-millisecond bursts.
-- ==============================================================================

BEGIN;
SET LOCAL lock_timeout = '10s';

CREATE OR REPLACE FUNCTION bilimyol_private.credit_variant_attempt()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_issue RECORD;
  v_credit_key TEXT;
BEGIN
  IF COALESCE(NEW.idempotency_key, '') LIKE 'variant-credit:%' THEN
    RETURN NEW;
  END IF;

  SELECT i.id, i.source_question_id, i.course_id, i.skill_id, i.lesson_id
  INTO v_issue
  FROM bilimyol_private.question_variant_issues i
  WHERE i.user_id = NEW.user_id
    AND i.lesson_id = NEW.lesson_id
    AND i.variant_question_id = NEW.question_id
    AND i.status = 'active'
  LIMIT 1;

  IF v_issue.id IS NULL THEN
    RETURN NEW;
  END IF;

  UPDATE bilimyol_private.question_variant_issues
  SET status = CASE WHEN NEW.is_correct THEN 'answered_correct' ELSE 'answered_wrong' END,
      answered_at = now()
  WHERE id = v_issue.id;

  IF NEW.is_correct THEN
    v_credit_key := 'variant-credit:' || v_issue.id::TEXT;
    IF NOT EXISTS (
      SELECT 1 FROM public.answer_attempts a
      WHERE a.user_id = NEW.user_id AND a.idempotency_key = v_credit_key
    ) THEN
      BEGIN
        INSERT INTO public.answer_attempts (
          user_id, course_id, skill_id, lesson_id, question_id,
          selected_index, selected_answer, is_correct, idempotency_key, created_at
        ) VALUES (
          NEW.user_id,
          v_issue.course_id,
          v_issue.skill_id,
          v_issue.lesson_id,
          v_issue.source_question_id,
          NEW.selected_index,
          'variant:' || NEW.question_id,
          true,
          v_credit_key,
          GREATEST(clock_timestamp(), NEW.created_at + interval '1 millisecond')
        );
      EXCEPTION WHEN unique_violation THEN
        NULL;
      END;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION bilimyol_private.credit_variant_attempt() FROM PUBLIC, anon, authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
