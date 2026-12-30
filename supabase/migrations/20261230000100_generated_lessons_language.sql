-- ==============================================================================
-- BILIMYO'L SMART EDU - Language-scoped AI generated lesson cache
-- Migration: 20261230000100_generated_lessons_language.sql
--
-- Strictly additive & idempotent (zero DROP statements):
--   Adds language ('uz' | 'ru' | 'en', default 'uz') to public.generated_lessons
--   and a matching cache lookup index so EN/RU learners never receive Uzbek
--   cached generated lessons.
-- ==============================================================================

ALTER TABLE public.generated_lessons
  ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'uz'
  CHECK (language IN ('uz', 'ru', 'en'));

CREATE INDEX IF NOT EXISTS idx_gen_lessons_cache_lookup_lang
  ON public.generated_lessons (course_id, skill_id, topic, level, difficulty, language, created_at DESC);
