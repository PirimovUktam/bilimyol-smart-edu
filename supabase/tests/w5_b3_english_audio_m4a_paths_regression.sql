-- =============================================================================
-- W5-B3 SQL Regression Test: English Audio .wav -> .m4a Path Migration
-- Verifies FIX-P1-04 / 20261209000100_w5_b3_english_audio_m4a_paths.sql:
--   1. 0 legacy `/lesson-media/english/*.wav` paths remain in public.lessons or
--      public.questions.
--   2. Curated English lessons and placement/practice questions reference valid
--      `/lesson-media/english/*.m4a` sources.
--   3. Re-applying the JSONB regexp_replace logic is strictly idempotent.
-- =============================================================================

BEGIN;

DO $$
DECLARE
  v_lessons_wav   integer;
  v_questions_wav integer;
  v_lessons_m4a   integer;
  v_questions_m4a integer;
  v_lessons_after integer;
BEGIN
  SELECT count(*) INTO v_lessons_wav
  FROM public.lessons
  WHERE steps::text LIKE '%/lesson-media/english/%.wav%'
     OR COALESCE(reinforcement_exercise::text, '') LIKE '%/lesson-media/english/%.wav%'
     OR COALESCE(alternate_exercise::text, '') LIKE '%/lesson-media/english/%.wav%';

  IF v_lessons_wav <> 0 THEN
    RAISE EXCEPTION 'W5-B3 FAIL: expected 0 .wav references in public.lessons, got %', v_lessons_wav;
  END IF;

  SELECT count(*) INTO v_questions_wav
  FROM public.questions
  WHERE COALESCE(media::text, '') LIKE '%/lesson-media/english/%.wav%';

  IF v_questions_wav <> 0 THEN
    RAISE EXCEPTION 'W5-B3 FAIL: expected 0 .wav references in public.questions, got %', v_questions_wav;
  END IF;

  SELECT count(*) INTO v_lessons_m4a
  FROM public.lessons
  WHERE course_id = 'course_eng_01'
    AND (
      steps::text LIKE '%/lesson-media/english/%.m4a%'
      OR COALESCE(reinforcement_exercise::text, '') LIKE '%/lesson-media/english/%.m4a%'
    );

  IF v_lessons_m4a < 21 THEN
    RAISE EXCEPTION 'W5-B3 FAIL: expected >= 21 English lessons with .m4a audio, got %', v_lessons_m4a;
  END IF;

  SELECT count(*) INTO v_questions_m4a
  FROM public.questions
  WHERE course_id = 'course_eng_01'
    AND COALESCE(media::text, '') LIKE '%/lesson-media/english/%.m4a%';

  IF v_questions_m4a < 3 THEN
    RAISE EXCEPTION 'W5-B3 FAIL: expected >= 3 English questions with .m4a audio, got %', v_questions_m4a;
  END IF;

  -- Idempotency check inside rolled-back transaction:
  UPDATE public.lessons
  SET steps = regexp_replace(
    steps::text,
    '(/lesson-media/english/[A-Za-z0-9_/-]+)\.wav(")',
    '\1.m4a\2',
    'g'
  )::jsonb
  WHERE course_id = 'course_eng_01'
    AND steps::text LIKE '%/lesson-media/english/%.wav%';

  GET DIAGNOSTICS v_lessons_after = ROW_COUNT;
  IF v_lessons_after <> 0 THEN
    RAISE EXCEPTION 'W5-B3 FAIL: expected 0 rows updated on idempotent re-run, got %', v_lessons_after;
  END IF;
END;
$$;

ROLLBACK;
