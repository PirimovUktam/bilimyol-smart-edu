BEGIN;

-- Allow English ('en') notification locale alongside 'uz' and 'ru'.
ALTER TABLE public.learning_push_devices
  DROP CONSTRAINT IF EXISTS learning_push_devices_locale_check;

ALTER TABLE public.learning_push_devices
  ADD CONSTRAINT learning_push_devices_locale_check
  CHECK (locale IN ('uz', 'ru', 'en'));

-- Skip suspended or inactive accounts when claiming scheduled push reminders.
CREATE OR REPLACE FUNCTION public.claim_learning_push_reminders(
  p_web boolean,
  p_fcm boolean,
  p_now timestamptz DEFAULT now()
)
RETURNS SETOF public.learning_push_devices
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH local_clock AS (SELECT p_now AT TIME ZONE 'Asia/Tashkent' AS at),
  due AS (
    SELECT device.id, clock.at::date AS reminder_date
    FROM public.learning_push_devices device
    JOIN public.profiles account_profile
      ON account_profile.id = device.user_id
     AND account_profile.account_status = 'active'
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

REVOKE ALL ON FUNCTION public.claim_learning_push_reminders(boolean, boolean, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_learning_push_reminders(boolean, boolean, timestamptz) TO service_role;

COMMIT;
