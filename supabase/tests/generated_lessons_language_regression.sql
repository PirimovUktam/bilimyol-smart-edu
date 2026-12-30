-- Run only on the disposable database. Fixture rows roll back.
BEGIN;
CREATE FUNCTION pg_temp.assert_condition(value boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF value IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERT: %', label; END IF;
END;
$$;

SELECT pg_temp.assert_condition(
  EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'generated_lessons'
      AND column_name = 'language'
      AND is_nullable = 'NO'
  ),
  'generated_lessons.language NOT NULL column exists'
);

SET LOCAL ROLE service_role;

INSERT INTO public.generated_lessons (
  id, course_id, skill_id, topic, level, difficulty,
  title, summary, objective, steps, questions
) VALUES (
  'lesson_ai_lang_default_test',
  'course_math_01',
  'skill_math_functions',
  'Funksiyalar',
  'intermediate',
  'medium',
  'Funksiyalar asoslari',
  'Qisqa mazmun',
  'Asosiy maqsad',
  '[]'::jsonb,
  '[]'::jsonb
);

SELECT pg_temp.assert_condition(
  (SELECT language FROM public.generated_lessons WHERE id = 'lesson_ai_lang_default_test') = 'uz',
  'generated_lessons.language defaults to uz'
);

INSERT INTO public.generated_lessons (
  id, course_id, skill_id, topic, level, difficulty, language,
  title, summary, objective, steps, questions
) VALUES (
  'lesson_ai_lang_en_test',
  'course_math_01',
  'skill_math_functions',
  'Funksiyalar',
  'intermediate',
  'medium',
  'en',
  'Functions basics',
  'Short summary',
  'Core objective',
  '[]'::jsonb,
  '[]'::jsonb
);

SELECT pg_temp.assert_condition(
  (
    SELECT id
    FROM public.generated_lessons
    WHERE course_id = 'course_math_01'
      AND skill_id = 'skill_math_functions'
      AND topic = 'Funksiyalar'
      AND level = 'intermediate'
      AND difficulty = 'medium'
      AND language = 'en'
    ORDER BY created_at DESC
    LIMIT 1
  ) = 'lesson_ai_lang_en_test',
  'language-scoped lookup returns the EN cached lesson instead of UZ'
);

DO $$
BEGIN
  BEGIN
    INSERT INTO public.generated_lessons (
      id, course_id, skill_id, topic, level, difficulty, language,
      title, summary, objective, steps, questions
    ) VALUES (
      'lesson_ai_lang_invalid_test',
      'course_math_01',
      'skill_math_functions',
      'Funksiyalar',
      'intermediate',
      'medium',
      'xx',
      'Invalid language row',
      'Summary',
      'Objective',
      '[]'::jsonb,
      '[]'::jsonb
    );
    RAISE EXCEPTION 'ASSERT: invalid language xx was accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END;
$$;

RESET ROLE;
ROLLBACK;
