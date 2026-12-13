-- Streak grace: one missed day no longer resets the learner's streak.
-- The streak survives (unchanged) after a single-day gap, and only resets
-- after more than one missed day. Server-side mirror of the demo runtime.

CREATE OR REPLACE FUNCTION public.record_learning_activity(
  p_activity_date DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_today DATE := (now() AT TIME ZONE 'Asia/Tashkent')::date;
  v_streak INT := 1;
  v_last DATE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501';
  END IF;

  IF p_activity_date IS NOT NULL AND p_activity_date <> v_today THEN
    RAISE EXCEPTION 'Faollik sanasi serverning joriy kuniga mos emas.' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('learning:' || v_uid::TEXT, 0));

  SELECT streak_days, last_activity_date
  INTO v_streak, v_last
  FROM public.gamification_profiles
  WHERE user_id = v_uid
  FOR UPDATE;

  v_streak := COALESCE(v_streak, 0);
  IF NOT EXISTS (
    SELECT 1 FROM public.daily_learning_stats
    WHERE user_id = v_uid AND activity_date = v_today
      AND (questions_answered > 0 OR xp_earned > 0 OR active_seconds >= 60)
  ) AND NOT EXISTS (
    SELECT 1 FROM public.placement_attempts WHERE user_id = v_uid
      AND completed_at >= (v_today::timestamp AT TIME ZONE 'Asia/Tashkent')
  ) THEN
    RETURN jsonb_build_object('streak_days', v_streak, 'activity_date', v_last);
  END IF;
  IF v_last = v_today THEN
    v_streak := GREATEST(v_streak, 1);
  ELSIF v_last = v_today - 1 THEN
    v_streak := v_streak + 1;
  ELSIF v_last = v_today - 2 THEN
    -- Grace day: one missed day is forgiven, streak survives but does not grow
    v_streak := GREATEST(v_streak, 1);
  ELSE
    v_streak := 1;
  END IF;

  INSERT INTO public.gamification_profiles (user_id, streak_days, last_activity_date, updated_at)
  VALUES (v_uid, v_streak, v_today, now())
  ON CONFLICT (user_id) DO UPDATE SET
    streak_days = EXCLUDED.streak_days,
    last_activity_date = EXCLUDED.last_activity_date,
    updated_at = now();

  RETURN jsonb_build_object('streak_days', v_streak, 'activity_date', v_today);
END;
$$;
