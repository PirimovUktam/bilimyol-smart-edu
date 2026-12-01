BEGIN;

-- Only the Edge Function may read delivery addresses and credentials.
CREATE TABLE public.learning_push_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  transport text NOT NULL CHECK (transport IN ('web', 'fcm')),
  address text NOT NULL CHECK (length(address) BETWEEN 16 AND 4096),
  subscription jsonb,
  locale text NOT NULL DEFAULT 'uz' CHECK (locale IN ('uz', 'ru')),
  refreshed_at timestamptz NOT NULL DEFAULT now(),
  last_test_at timestamptz,
  last_reminder_on date,
  retry_after timestamptz,
  UNIQUE (transport, address),
  CHECK ((transport = 'web' AND subscription IS NOT NULL) OR (transport = 'fcm' AND subscription IS NULL))
);
ALTER TABLE public.learning_push_devices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.learning_push_devices FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.learning_push_devices TO service_role;
CREATE INDEX learning_push_devices_user_idx ON public.learning_push_devices (user_id);

CREATE FUNCTION public.learning_push_target(p_user_id uuid)
RETURNS TABLE (course_id text, lesson_id text)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT course.id, lesson.id
  FROM public.learner_profiles profile
  LEFT JOIN public.courses course ON course.id = profile.selected_course_id AND course.is_active
  LEFT JOIN LATERAL (
    SELECT l.id
    FROM public.lesson_progress progress
    JOIN public.lessons l ON l.id = progress.lesson_id AND l.course_id = course.id
    WHERE progress.user_id = profile.user_id AND progress.course_id = course.id
      AND progress.status = 'in_progress' AND l.is_published AND NOT l.is_archived
      -- Math entry must re-check its live mastery gates on the roadmap.
      AND course.subject <> 'mathematics'
    ORDER BY progress.updated_at DESC, l.id
    LIMIT 1
  ) lesson ON true
  WHERE profile.user_id = p_user_id;
$$;

CREATE FUNCTION public.claim_learning_push_reminders(p_web boolean, p_fcm boolean, p_now timestamptz DEFAULT now())
RETURNS SETOF public.learning_push_devices
LANGUAGE sql VOLATILE SET search_path = ''
AS $$
  WITH local_clock AS (SELECT p_now AT TIME ZONE 'Asia/Tashkent' AS at),
  due AS (
    SELECT device.id, clock.at::date AS reminder_date
    FROM public.learning_push_devices device
    JOIN public.learner_profiles profile ON profile.user_id = device.user_id
    LEFT JOIN public.user_preferences preference ON preference.user_id = device.user_id
    CROSS JOIN local_clock clock
    LEFT JOIN public.daily_learning_stats stats ON stats.user_id = device.user_id
      AND stats.activity_date = clock.at::date
    WHERE (clock.at::time >= time '19:00' AND clock.at::time < time '21:00')
      AND coalesce(preference.notifications_enabled, true)
      AND coalesce(stats.active_seconds, 0) < profile.daily_minutes * 60
      AND (p_web AND device.transport = 'web' OR p_fcm AND device.transport = 'fcm')
      AND device.refreshed_at > p_now - interval '90 days'
      AND device.last_reminder_on IS DISTINCT FROM clock.at::date
      AND (device.retry_after IS NULL OR device.retry_after <= p_now)
    ORDER BY device.last_reminder_on NULLS FIRST, device.id
    LIMIT 50
    FOR UPDATE OF device SKIP LOCKED
  )
  UPDATE public.learning_push_devices device
  SET last_reminder_on = due.reminder_date, retry_after = NULL
  FROM due WHERE device.id = due.id
  RETURNING device.*;
$$;

REVOKE ALL ON FUNCTION public.learning_push_target(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_learning_push_reminders(boolean, boolean, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.learning_push_target(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_learning_push_reminders(boolean, boolean, timestamptz) TO service_role;

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- No network call on fresh/local installs until both operator secrets exist.
SELECT cron.schedule('bilimyol-learning-reminders', '*/5 * * * *', $job$
  SELECT net.http_post(
    url := endpoint.decrypted_secret,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-dispatch-secret', secret.decrypted_secret),
    body := '{"action":"dispatch"}'::jsonb,
    timeout_milliseconds := 55000
  )
  FROM vault.decrypted_secrets endpoint, vault.decrypted_secrets secret
  WHERE endpoint.name = 'learning_push_dispatch_url'
    AND secret.name = 'learning_push_dispatch_secret';
$job$);

COMMIT;
