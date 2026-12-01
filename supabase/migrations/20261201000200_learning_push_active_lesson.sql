CREATE OR REPLACE FUNCTION public.learning_push_target(p_user_id uuid)
RETURNS TABLE (course_id text, lesson_id text)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT course.id, lesson.id
  FROM public.learner_profiles profile
  LEFT JOIN public.courses course ON course.id = profile.selected_course_id AND course.is_active
  LEFT JOIN LATERAL (
    SELECT l.id
    FROM (
      SELECT p.lesson_id, p.updated_at AS activity
      FROM public.lesson_progress p
      WHERE p.user_id = profile.user_id AND p.course_id = course.id AND p.status = 'in_progress'
      UNION ALL
      SELECT s.lesson_id, s.last_heartbeat_at
      FROM public.learning_sessions s
      WHERE s.user_id = profile.user_id AND s.course_id = course.id AND s.lesson_id IS NOT NULL
    ) activity
    JOIN public.lessons l ON l.id = activity.lesson_id AND l.course_id = course.id
    WHERE l.is_published AND NOT l.is_archived
      -- Math entry must re-check its live mastery gates on the roadmap.
      AND course.subject <> 'mathematics'
      AND NOT EXISTS (
        SELECT 1 FROM public.lesson_progress completed
        WHERE completed.user_id = profile.user_id AND completed.lesson_id = l.id
          AND completed.status = 'completed'
      )
    ORDER BY activity.activity DESC, l.id
    LIMIT 1
  ) lesson ON true
  WHERE profile.user_id = p_user_id;
$$;
