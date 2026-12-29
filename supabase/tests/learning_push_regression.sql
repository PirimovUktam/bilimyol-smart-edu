BEGIN;

CREATE FUNCTION pg_temp.assert_condition(value boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF value IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERT: %', label; END IF;
END;
$$;

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-000000000551', 'push-one@example.invalid', '{}'),
  ('00000000-0000-0000-0000-000000000552', 'push-two@example.invalid', '{}'),
  ('00000000-0000-0000-0000-000000000553', 'push-three@example.invalid', '{}');

UPDATE public.learner_profiles
SET selected_course_id = 'course_logic', daily_minutes = 15
WHERE user_id IN ('00000000-0000-0000-0000-000000000551', '00000000-0000-0000-0000-000000000552', '00000000-0000-0000-0000-000000000553');
INSERT INTO public.lesson_progress (user_id, course_id, lesson_id)
VALUES ('00000000-0000-0000-0000-000000000551', 'course_logic', 'lesson_logic_starter');
INSERT INTO public.learning_sessions (user_id, course_id, lesson_id, started_at, last_heartbeat_at, platform)
VALUES ('00000000-0000-0000-0000-000000000553', 'course_logic', 'lesson_logic_starter', now(), now(), 'web');
UPDATE public.user_preferences SET notifications_enabled = false
WHERE user_id = '00000000-0000-0000-0000-000000000552';
INSERT INTO public.daily_learning_stats (user_id, activity_date, active_seconds)
VALUES ('00000000-0000-0000-0000-000000000553', '2026-12-01', 900);

INSERT INTO public.learning_push_devices (user_id, transport, address, subscription, refreshed_at) VALUES
 ('00000000-0000-0000-0000-000000000551', 'web', 'https://fcm.googleapis.com/fcm/send/demo', '{}', '2026-12-01T13:00:00Z'),
 ('00000000-0000-0000-0000-000000000551', 'fcm', 'native-fictional-one', NULL, '2026-12-01T13:00:00Z'),
 ('00000000-0000-0000-0000-000000000552', 'fcm', 'native-fictional-two', NULL, '2026-12-01T13:00:00Z'),
 ('00000000-0000-0000-0000-000000000553', 'fcm', 'native-fictional-three', NULL, '2026-12-01T13:00:00Z'),
 ('00000000-0000-0000-0000-000000000551', 'fcm', 'native-fictional-expired', NULL, '2026-08-01T13:00:00Z');

SELECT pg_temp.assert_condition(NOT has_table_privilege('authenticated', 'public.learning_push_devices', 'SELECT'),
 'clients cannot read or steal registered addresses');
SELECT pg_temp.assert_condition(NOT has_function_privilege('authenticated', 'public.learning_push_target(uuid)', 'EXECUTE'),
 'clients cannot query another learner notification target');
SELECT pg_temp.assert_condition(NOT has_function_privilege('anon', 'public.claim_learning_push_reminders(boolean,boolean,timestamptz)', 'EXECUTE'),
 'anonymous callers cannot claim scheduled reminders');

SET LOCAL ROLE service_role;
SELECT pg_temp.assert_condition(
 (SELECT lesson_id FROM public.learning_push_target('00000000-0000-0000-0000-000000000551')) = 'lesson_logic_starter',
 'in-progress published lesson routes to its exact lesson');
SELECT pg_temp.assert_condition(
 (SELECT lesson_id FROM public.learning_push_target('00000000-0000-0000-0000-000000000552')) IS NULL,
 'learners without an in-progress lesson route to their roadmap');
SELECT pg_temp.assert_condition(
 (SELECT lesson_id FROM public.learning_push_target('00000000-0000-0000-0000-000000000553')) = 'lesson_logic_starter',
 'last known lesson from a reading session can be resumed');
SELECT pg_temp.assert_condition(
 (SELECT count(*) FROM public.claim_learning_push_reminders(true, true, '2026-12-01T13:55:00Z')) = 0,
 'nothing sent before 19:00 Tashkent time');
SELECT pg_temp.assert_condition(
 (SELECT count(*) FROM public.claim_learning_push_reminders(true, false, '2026-12-01T14:00:00Z')) = 1,
 'claims only available transport');
SELECT pg_temp.assert_condition(
 (SELECT count(*) FROM public.claim_learning_push_reminders(true, true, '2026-12-01T14:05:00Z')) = 1,
 'skips delivered, disabled, expired and daily-goal-completed registrations');
SELECT pg_temp.assert_condition(
 (SELECT count(*) FROM public.claim_learning_push_reminders(true, true, '2026-12-01T14:10:00Z')) = 0,
 'same device not sent twice on the same day');
RESET ROLE;

-- Verify 'en' locale registration and suspended-account exclusion.
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-000000000554', 'push-en-active@example.invalid', '{}'),
  ('00000000-0000-0000-0000-000000000555', 'push-suspended@example.invalid', '{}');
UPDATE public.learner_profiles
SET selected_course_id = 'course_logic', daily_minutes = 15
WHERE user_id IN ('00000000-0000-0000-0000-000000000554', '00000000-0000-0000-0000-000000000555');
UPDATE public.profiles
SET account_status = 'suspended'
WHERE id = '00000000-0000-0000-0000-000000000555';
INSERT INTO public.learning_push_devices (user_id, transport, address, subscription, locale, refreshed_at) VALUES
  ('00000000-0000-0000-0000-000000000554', 'fcm', 'native-fictional-en-active', NULL, 'en', '2026-12-01T13:00:00Z'),
  ('00000000-0000-0000-0000-000000000555', 'fcm', 'native-fictional-suspended', NULL, 'en', '2026-12-01T13:00:00Z');

SET LOCAL ROLE service_role;
SELECT pg_temp.assert_condition(
 (SELECT count(*) FROM public.claim_learning_push_reminders(false, true, '2026-12-01T14:15:00Z') WHERE user_id = '00000000-0000-0000-0000-000000000554' AND locale = 'en') = 1,
 'active English-locale device is claimed cleanly');
SELECT pg_temp.assert_condition(
 (SELECT count(*) FROM public.claim_learning_push_reminders(false, true, '2026-12-01T14:20:00Z') WHERE user_id = '00000000-0000-0000-0000-000000000555') = 0,
 'suspended accounts are never claimed for scheduled reminders');
RESET ROLE;
ROLLBACK;
