-- W5-B3 (FIX-P1-04): Align seeded English audio canonical paths from uncompressed PCM .wav to 64 kbps AAC-LC .m4a
-- Idempotent forward migration; safe to re-run multiple times.

BEGIN;

UPDATE public.lessons
SET
  steps = regexp_replace(
    steps::text,
    '(/lesson-media/english/[a-z0-9_/-]+)\.wav"',
    '\1.m4a"',
    'g'
  )::jsonb,
  reinforcement_exercise = CASE
    WHEN reinforcement_exercise IS NOT NULL THEN regexp_replace(
      reinforcement_exercise::text,
      '(/lesson-media/english/[a-z0-9_/-]+)\.wav"',
      '\1.m4a"',
      'g'
    )::jsonb
    ELSE NULL
  END,
  alternate_exercise = CASE
    WHEN alternate_exercise IS NOT NULL THEN regexp_replace(
      alternate_exercise::text,
      '(/lesson-media/english/[a-z0-9_/-]+)\.wav"',
      '\1.m4a"',
      'g'
    )::jsonb
    ELSE NULL
  END
WHERE course_id = 'course_eng_01'
  AND (
    steps::text LIKE '%/lesson-media/english/%.wav"%'
    OR coalesce(reinforcement_exercise::text, '') LIKE '%/lesson-media/english/%.wav"%'
    OR coalesce(alternate_exercise::text, '') LIKE '%/lesson-media/english/%.wav"%'
  );

UPDATE public.questions
SET media = regexp_replace(
  media::text,
  '(/lesson-media/english/[a-z0-9_/-]+)\.wav"',
  '\1.m4a"',
  'g'
)::jsonb
WHERE course_id = 'course_eng_01'
  AND media IS NOT NULL
  AND media::text LIKE '%/lesson-media/english/%.wav"%';

COMMIT;
