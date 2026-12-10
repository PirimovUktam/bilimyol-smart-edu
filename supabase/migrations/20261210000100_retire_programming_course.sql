BEGIN;

-- Preserve historical progress while removing this unavailable course from learners.
UPDATE public.courses SET is_active = false WHERE id = 'course_it';
UPDATE public.lessons SET is_published = false, is_archived = true WHERE course_id = 'course_it';
UPDATE public.roadmap_nodes SET is_active = false WHERE course_id = 'course_it';
UPDATE public.questions SET is_placement = false WHERE course_id = 'course_it';

NOTIFY pgrst, 'reload schema';
COMMIT;
