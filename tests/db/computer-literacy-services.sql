ALTER TABLE public.courses ADD COLUMN starter_lesson_id text, ADD COLUMN foundation_lesson_ids text[] NOT NULL DEFAULT '{}';
CREATE TABLE public.lessons (
  id text PRIMARY KEY, course_id text REFERENCES public.courses(id), skill_id text REFERENCES public.skills(id),
  title text NOT NULL, summary text NOT NULL DEFAULT '', estimated_minutes integer NOT NULL DEFAULT 15,
  steps jsonb NOT NULL DEFAULT '[]', reinforcement_exercise jsonb, is_published boolean DEFAULT true,
  is_archived boolean DEFAULT false, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(),
  title_ru text, summary_ru text
);
ALTER TABLE public.answer_attempts ADD COLUMN course_id text, ADD COLUMN skill_id text;
CREATE TABLE public.generated_lessons (id text, course_id text, skill_id text, questions jsonb);
CREATE FUNCTION public.can_open_math_lesson(text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION bilimyol_private.math_progression(uuid)
RETURNS TABLE (course_id text, target_lesson_id text, status text) LANGUAGE sql AS
$$ SELECT NULL::text, NULL::text, NULL::text WHERE false $$;
-- These service stubs isolate the new completion rule from unrelated XP/tutor infrastructure.
CREATE FUNCTION public.award_xp(integer, text) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{"awarded":false}'::jsonb $$;
CREATE FUNCTION public.record_learning_activity() RETURNS void LANGUAGE sql AS $$ SELECT $$;
CREATE FUNCTION public.tutor_mistake_context(uuid, text, text, text) RETURNS jsonb LANGUAGE sql AS
$$ SELECT '{"explanation":"base"}'::jsonb $$;
