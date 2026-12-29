-- Wave 3 regression: Flashcard SRS persistence + RLS + Account deletion cascades + View hardening
-- Run against a disposable/local database after all migrations:
-- psql <local-connection> -v ON_ERROR_STOP=1 -f supabase/tests/wave3_data_security_regression.sql
-- Plain PostgreSQL assertions (no pgTAP dependency). Every fixture rolls back.

BEGIN;

CREATE FUNCTION pg_temp.assert_true(value BOOLEAN, message TEXT)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF value IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'ASSERT: %', message;
  END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- 1. Catalog-wide FK cascade audit for auth.users and public.profiles
-- ------------------------------------------------------------------------------
-- Every FK referencing auth.users or public.profiles must use ON DELETE CASCADE ('c')
-- or ON DELETE SET NULL ('n') so auth.admin.deleteUser(userId) never fails with a
-- foreign-key violation and never leaves orphaned user PII.
DO $$
DECLARE
  v_blocking TEXT;
BEGIN
  SELECT string_agg(
    n.nspname::text || '.' || c.relname::text || ' (' || con.conname::text || ' -> ' || con.confdeltype::text || ')',
    ', '
  )
  INTO v_blocking
  FROM pg_constraint con
  JOIN pg_class c ON c.oid = con.conrelid
  JOIN pg_namespace n ON n.nspname IS NOT NULL AND n.oid = c.relnamespace
  WHERE con.contype = 'f'
    AND con.confrelid IN ('auth.users'::regclass, 'public.profiles'::regclass)
    AND n.nspname IN ('public', 'bilimyol_private')
    AND con.confdeltype::text NOT IN ('c', 'n');

  IF v_blocking IS NOT NULL THEN
    RAISE EXCEPTION 'ASSERT: blocking FK(s) without CASCADE/SET NULL on auth.users/profiles: %', v_blocking;
  END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. Fixtures: User A (learner), User B (other learner), Admin user
-- ------------------------------------------------------------------------------
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-000000000901', 'wave3-user-a@example.invalid', '{"first_name":"Ali"}'),
  ('00000000-0000-0000-0000-000000000902', 'wave3-user-b@example.invalid', '{"first_name":"Vali"}'),
  ('00000000-0000-0000-0000-000000000903', 'wave3-admin@example.invalid', '{"first_name":"Admin"}');

SELECT set_config('bilimyol.authorized_role_change', 'true', true);
UPDATE public.profiles
SET role = 'admin'
WHERE id = '00000000-0000-0000-0000-000000000903';
SELECT set_config('bilimyol.authorized_role_change', 'false', true);

-- Ensure anon has zero privileges on learner_flashcard_srs
SET LOCAL ROLE anon;
SELECT pg_temp.assert_true(
  NOT has_table_privilege('public.learner_flashcard_srs', 'SELECT')
  AND NOT has_table_privilege('public.learner_flashcard_srs', 'INSERT')
  AND NOT has_table_privilege('public.learner_flashcard_srs', 'UPDATE')
  AND NOT has_table_privilege('public.learner_flashcard_srs', 'DELETE'),
  'anon has no privileges on public.learner_flashcard_srs'
);
RESET ROLE;

-- ------------------------------------------------------------------------------
-- 3. Flashcard SRS CRUD + Cross-user RLS Isolation + Validation + Active Guard
-- ------------------------------------------------------------------------------
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000901', true);
SET LOCAL ROLE authenticated;

-- User A INSERT own row
INSERT INTO public.learner_flashcard_srs (user_id, course_id, card_id, state)
VALUES (
  '00000000-0000-0000-0000-000000000901',
  'course_eng_01',
  'fc_wave3_01',
  '{"cardId":"fc_wave3_01","status":"remembered","bucket":"learning","reviewCount":1,"intervalDays":1,"lastReviewedAt":"2026-12-29T10:00:00Z","nextReviewAt":"2026-12-30T10:00:00Z"}'::jsonb
);

-- User A SELECT own row
SELECT pg_temp.assert_true(
  (SELECT state->>'status' = 'remembered' AND (state->>'reviewCount')::int = 1
   FROM public.learner_flashcard_srs
   WHERE user_id = '00000000-0000-0000-0000-000000000901'
     AND course_id = 'course_eng_01'
     AND card_id = 'fc_wave3_01'),
  'user A can insert and read own flashcard SRS row'
);

-- User A UPDATE own row (upsert path)
INSERT INTO public.learner_flashcard_srs (user_id, course_id, card_id, state, updated_at)
VALUES (
  '00000000-0000-0000-0000-000000000901',
  'course_eng_01',
  'fc_wave3_01',
  '{"cardId":"fc_wave3_01","status":"remembered","bucket":"review","reviewCount":2,"intervalDays":3,"lastReviewedAt":"2026-12-29T11:00:00Z","nextReviewAt":"2027-01-01T11:00:00Z"}'::jsonb,
  now()
)
ON CONFLICT (user_id, course_id, card_id)
DO UPDATE SET state = EXCLUDED.state, updated_at = EXCLUDED.updated_at;

SELECT pg_temp.assert_true(
  (SELECT state->>'bucket' = 'review' AND (state->>'reviewCount')::int = 2
   FROM public.learner_flashcard_srs
   WHERE user_id = '00000000-0000-0000-0000-000000000901'
     AND course_id = 'course_eng_01'
     AND card_id = 'fc_wave3_01'),
  'user A can upsert/update own flashcard SRS row'
);

-- User A can insert and delete a second row
INSERT INTO public.learner_flashcard_srs (user_id, course_id, card_id, state)
VALUES (
  '00000000-0000-0000-0000-000000000901',
  'course_eng_01',
  'fc_wave3_temp',
  '{"status":"need_practice","reviewCount":1}'::jsonb
);
DELETE FROM public.learner_flashcard_srs
WHERE user_id = '00000000-0000-0000-0000-000000000901'
  AND course_id = 'course_eng_01'
  AND card_id = 'fc_wave3_temp';

SELECT pg_temp.assert_true(
  NOT EXISTS (
    SELECT 1 FROM public.learner_flashcard_srs
    WHERE card_id = 'fc_wave3_temp'
  ),
  'user A can delete own flashcard SRS row'
);

-- Invalid non-object JSONB state must be rejected by CHECK constraint
DO $$
BEGIN
  BEGIN
    INSERT INTO public.learner_flashcard_srs (user_id, course_id, card_id, state)
    VALUES ('00000000-0000-0000-0000-000000000901', 'course_eng_01', 'fc_bad', '[]'::jsonb);
    RAISE EXCEPTION 'ASSERT: array JSONB accepted in learner_flashcard_srs.state';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
END;
$$;

-- Switch to User B: cross-user read, insert, update, delete must all be blocked
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000902', true);

SELECT pg_temp.assert_true(
  (SELECT count(*) = 0 FROM public.learner_flashcard_srs),
  'user B cannot read user A flashcard SRS rows'
);

DO $$
DECLARE
  v_updated INT;
  v_deleted INT;
BEGIN
  BEGIN
    INSERT INTO public.learner_flashcard_srs (user_id, course_id, card_id, state)
    VALUES ('00000000-0000-0000-0000-000000000901', 'course_eng_01', 'fc_forged', '{"status":"remembered"}'::jsonb);
    RAISE EXCEPTION 'ASSERT: user B inserted flashcard SRS row for user A';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  UPDATE public.learner_flashcard_srs
  SET state = '{"status":"hacked"}'::jsonb
  WHERE user_id = '00000000-0000-0000-0000-000000000901';
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  PERFORM pg_temp.assert_true(v_updated = 0, 'user B cannot update user A flashcard SRS rows');

  DELETE FROM public.learner_flashcard_srs
  WHERE user_id = '00000000-0000-0000-0000-000000000901';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  PERFORM pg_temp.assert_true(v_deleted = 0, 'user B cannot delete user A flashcard SRS rows');
END;
$$;

-- User B writes own row (will confirm it survives User A account deletion)
INSERT INTO public.learner_flashcard_srs (user_id, course_id, card_id, state)
VALUES (
  '00000000-0000-0000-0000-000000000902',
  'course_eng_01',
  'fc_user_b_keep',
  '{"status":"remembered","reviewCount":1}'::jsonb
);

RESET ROLE;

-- Suspended User A must be blocked from reading/writing learner_flashcard_srs
UPDATE public.profiles
SET account_status = 'suspended'
WHERE id = '00000000-0000-0000-0000-000000000901';

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000901', true);
SET LOCAL ROLE authenticated;

SELECT pg_temp.assert_true(
  (SELECT count(*) = 0 FROM public.learner_flashcard_srs),
  'suspended user cannot read flashcard SRS rows'
);

DO $$
BEGIN
  BEGIN
    INSERT INTO public.learner_flashcard_srs (user_id, course_id, card_id, state)
    VALUES ('00000000-0000-0000-0000-000000000901', 'course_eng_01', 'fc_suspended', '{"status":"remembered"}'::jsonb);
    RAISE EXCEPTION 'ASSERT: suspended user inserted flashcard SRS row';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

RESET ROLE;
UPDATE public.profiles
SET account_status = 'active'
WHERE id = '00000000-0000-0000-0000-000000000901';

-- ------------------------------------------------------------------------------
-- 4. Security-barrier view checks (4 advisor-flagged owner-executed views)
-- ------------------------------------------------------------------------------
SELECT pg_temp.assert_true(
  (
    SELECT count(*) = 4
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname IN ('learner_lessons', 'learner_generated_lessons', 'admin_questions', 'admin_lessons')
      AND 'security_barrier=true' = ANY(COALESCE(c.reloptions, ARRAY[]::text[]))
  ),
  'all 4 owner-executed projection views have security_barrier=true'
);

-- Insert fixture question, curated lesson, and generated lesson with answer keys
INSERT INTO public.questions (
  id, course_id, skill_id, text, options, correct_index, difficulty, explanation, is_placement
) VALUES (
  'q_wave3_secret', 'course_eng_01', 'skill_eng_vocab', 'Wave3 Q?', '["wrong","right"]', 1, 'easy', 'wave3_secret_expl', false
);

INSERT INTO public.lessons (id, course_id, skill_id, title, steps, reinforcement_exercise) VALUES (
  'lesson_wave3_secret', 'course_eng_01', 'skill_eng_vocab', 'Wave3 Lesson',
  '[{"id":"s1","type":"interactive_question","interactive_question":{"id":"q_wave3_secret","text":"Q?","options":["a","b"],"correctIndex":1,"explanation":"wave3_secret_expl"}}]',
  '{"id":"q_wave3_reinf","text":"R?","options":["a","b"],"correct_index":1,"explanation":"wave3_secret_expl"}'
);

INSERT INTO public.generated_lessons (
  id, course_id, skill_id, topic, level, difficulty, title, summary, objective, steps, questions
) VALUES (
  'gen_wave3_secret', 'course_eng_01', 'skill_eng_vocab', 'Wave3', 'beginner', 'easy', 'Wave3 Gen', '', '',
  '[{"interactive_question":{"correct_index":1,"explanation":"wave3_secret_expl"}}]',
  '[{"id":"q_gen_wave3","options":["a","b"],"correct_index":1,"explanation":"wave3_secret_expl"}]'
);

-- Student can read sanitized learner views, sees 0 rows in admin views, cannot read raw answer keys
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000901', true);
SET LOCAL ROLE authenticated;

SELECT pg_temp.assert_true(
  (SELECT count(*) = 1 AND bool_and(steps::text !~ 'correctIndex|wave3_secret_expl')
   FROM public.learner_lessons WHERE id = 'lesson_wave3_secret'),
  'learner_lessons returns published lesson with answer keys stripped'
);
SELECT pg_temp.assert_true(
  (SELECT count(*) = 1 AND bool_and(steps::text !~ 'correct_index|wave3_secret_expl' AND questions::text !~ 'correct_index|wave3_secret_expl')
   FROM public.learner_generated_lessons WHERE id = 'gen_wave3_secret'),
  'learner_generated_lessons returns generated lesson with answer keys stripped'
);
SELECT pg_temp.assert_true(
  (SELECT count(*) = 0 FROM public.admin_questions),
  'non-admin sees zero rows in admin_questions'
);
SELECT pg_temp.assert_true(
  (SELECT count(*) = 0 FROM public.admin_lessons),
  'non-admin sees zero rows in admin_lessons'
);
SELECT pg_temp.assert_true(
  NOT has_column_privilege('public.questions', 'correct_index', 'SELECT')
  AND NOT has_column_privilege('public.questions', 'explanation', 'SELECT')
  AND NOT has_column_privilege('public.lessons', 'steps', 'SELECT')
  AND NOT has_table_privilege('public.generated_lessons', 'SELECT'),
  'authenticated role cannot bypass views via direct raw table SELECT'
);
RESET ROLE;

-- Active admin can read admin_questions and admin_lessons including answer keys
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000903', true);
SET LOCAL ROLE authenticated;

SELECT pg_temp.assert_true(
  (SELECT correct_index = 1 AND explanation = 'wave3_secret_expl'
   FROM public.admin_questions WHERE id = 'q_wave3_secret'),
  'active admin can read answer key via admin_questions'
);
SELECT pg_temp.assert_true(
  (SELECT steps::text ~ 'wave3_secret_expl'
   FROM public.admin_lessons WHERE id = 'lesson_wave3_secret'),
  'active admin can read raw lesson JSON via admin_lessons'
);
RESET ROLE;

-- Suspended admin gets 0 rows from admin views
UPDATE public.profiles
SET account_status = 'suspended'
WHERE id = '00000000-0000-0000-0000-000000000903';

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000903', true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.assert_true(
  (SELECT count(*) = 0 FROM public.admin_questions)
  AND (SELECT count(*) = 0 FROM public.admin_lessons),
  'suspended admin sees zero rows in admin_questions and admin_lessons'
);
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', true);

-- ------------------------------------------------------------------------------
-- 5. Full End-to-End Account Deletion Cascade Proof (Zero errors, zero orphans)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_user_a UUID := '00000000-0000-0000-0000-000000000901';
  v_org_id UUID;
  v_group_id UUID;
  v_ticket_id UUID;
  v_broadcast_id UUID;
BEGIN
  INSERT INTO public.learner_skill_scores (user_id, course_id, skill_id, score, mastery_level)
  VALUES (v_user_a, 'course_eng_01', 'skill_eng_vocab', 70, 'developing')
  ON CONFLICT (user_id, course_id, skill_id) DO NOTHING;

  INSERT INTO public.lesson_progress (user_id, lesson_id, course_id, status, progress_percent)
  VALUES (v_user_a, 'lesson_wave3_secret', 'course_eng_01', 'in_progress', 50)
  ON CONFLICT (user_id, lesson_id) DO NOTHING;

  INSERT INTO public.lesson_attempts (user_id, lesson_id, step_number, time_spent_seconds)
  VALUES (v_user_a, 'lesson_wave3_secret', 1, 45);

  INSERT INTO public.answer_attempts (
    user_id, course_id, skill_id, lesson_id, question_id, selected_index, selected_answer, is_correct
  ) VALUES (
    v_user_a, 'course_eng_01', 'skill_eng_vocab', 'lesson_wave3_secret', 'q_wave3_secret', 1, 'right', true
  );

  INSERT INTO public.gamification_events (user_id, action_key, xp_delta)
  VALUES (v_user_a, 'wave3_delete_test_event', 10);

  INSERT INTO public.daily_activity (user_id, activity_date, xp_earned, lessons_completed)
  VALUES (v_user_a, CURRENT_DATE, 10, 0)
  ON CONFLICT (user_id, activity_date) DO NOTHING;

  INSERT INTO public.daily_learning_stats (user_id, activity_date, active_seconds, questions_answered, correct_answers, xp_earned)
  VALUES (v_user_a, CURRENT_DATE, 120, 1, 1, 10)
  ON CONFLICT (user_id, activity_date) DO NOTHING;

  INSERT INTO public.learning_sessions (user_id, course_id, active_seconds)
  VALUES (v_user_a, 'course_eng_01', 120);

  INSERT INTO public.learning_push_devices (user_id, transport, address, subscription, locale)
  VALUES (v_user_a, 'fcm', 'wave3_test_fcm_token_0123456789abcdef', NULL, 'en');

  INSERT INTO public.auth_session_activity (session_id, user_id, client, device_label)
  VALUES (gen_random_uuid(), v_user_a, 'web', 'Wave3 Test Browser');

  INSERT INTO public.support_tickets (ticket_code, user_id, category, subject, platform)
  VALUES ('TKT-WAVE3-DEL', v_user_a, 'technical', 'Delete cascade test ticket', 'web')
  RETURNING id INTO v_ticket_id;

  INSERT INTO public.support_messages (ticket_id, sender_id, sender_role, body)
  VALUES (v_ticket_id, v_user_a, 'user', 'Please verify cascade deletion.');

  INSERT INTO public.organizations (name, created_by)
  VALUES ('Wave3 Test Org', v_user_a)
  RETURNING id INTO v_org_id;

  INSERT INTO public.organization_members (organization_id, user_id, member_role, added_by)
  VALUES (v_org_id, v_user_a, 'student', v_user_a);

  INSERT INTO public.learning_groups (organization_id, name, created_by)
  VALUES (v_org_id, 'Wave3 Test Group', v_user_a)
  RETURNING id INTO v_group_id;

  INSERT INTO public.group_members (group_id, user_id, added_by)
  VALUES (v_group_id, v_user_a, v_user_a);

  INSERT INTO public.admin_broadcasts (title, body, kind, audience_type, created_by)
  VALUES ('Wave3 Broadcast', 'Hello', 'news', 'all', v_user_a)
  RETURNING id INTO v_broadcast_id;

  INSERT INTO public.user_notifications (broadcast_id, user_id)
  VALUES (v_broadcast_id, v_user_a);

  INSERT INTO bilimyol_private.tutor_rate_limits (user_id, lesson, window_started_at, used)
  VALUES (v_user_a, false, now(), 1);

  INSERT INTO bilimyol_private.tutor_usage_daily (usage_date, user_id, lesson, requests)
  VALUES (CURRENT_DATE, v_user_a, false, 1);

  INSERT INTO bilimyol_private.rpc_rate_limits (user_id, rpc_name, used)
  VALUES (v_user_a, 'check_username_available', 1);

  -- Delete the user account (exact operation performed by auth.admin.deleteUser)
  DELETE FROM auth.users WHERE id = v_user_a;

  -- Assert zero orphaned rows across all user tables
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user_a), 'profiles cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.learner_profiles WHERE user_id = v_user_a), 'learner_profiles cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.learner_flashcard_srs WHERE user_id = v_user_a), 'learner_flashcard_srs cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.learner_skill_scores WHERE user_id = v_user_a), 'learner_skill_scores cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.lesson_progress WHERE user_id = v_user_a), 'lesson_progress cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.lesson_attempts WHERE user_id = v_user_a), 'lesson_attempts cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.answer_attempts WHERE user_id = v_user_a), 'answer_attempts cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.gamification_profiles WHERE user_id = v_user_a), 'gamification_profiles cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.gamification_events WHERE user_id = v_user_a), 'gamification_events cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.daily_activity WHERE user_id = v_user_a), 'daily_activity cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.daily_learning_stats WHERE user_id = v_user_a), 'daily_learning_stats cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.learning_sessions WHERE user_id = v_user_a), 'learning_sessions cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.user_preferences WHERE user_id = v_user_a), 'user_preferences cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.learning_push_devices WHERE user_id = v_user_a), 'learning_push_devices cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.auth_session_activity WHERE user_id = v_user_a), 'auth_session_activity cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.support_tickets WHERE user_id = v_user_a), 'support_tickets cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.support_messages WHERE sender_id = v_user_a), 'support_messages cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.organization_members WHERE user_id = v_user_a), 'organization_members cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.group_members WHERE user_id = v_user_a), 'group_members cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM public.user_notifications WHERE user_id = v_user_a), 'user_notifications cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM bilimyol_private.tutor_rate_limits WHERE user_id = v_user_a), 'tutor_rate_limits cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM bilimyol_private.tutor_usage_daily WHERE user_id = v_user_a), 'tutor_usage_daily cascaded');
  PERFORM pg_temp.assert_true(NOT EXISTS (SELECT 1 FROM bilimyol_private.rpc_rate_limits WHERE user_id = v_user_a), 'rpc_rate_limits cascaded');

  -- Shared metadata rows retain integrity with created_by set to NULL
  PERFORM pg_temp.assert_true(
    (SELECT created_by IS NULL FROM public.organizations WHERE id = v_org_id),
    'organizations.created_by set to NULL on user delete'
  );
  PERFORM pg_temp.assert_true(
    (SELECT created_by IS NULL FROM public.learning_groups WHERE id = v_group_id),
    'learning_groups.created_by set to NULL on user delete'
  );

  -- Other users' flashcard SRS rows must remain untouched
  PERFORM pg_temp.assert_true(
    EXISTS (
      SELECT 1 FROM public.learner_flashcard_srs
      WHERE user_id = '00000000-0000-0000-0000-000000000902'
        AND card_id = 'fc_user_b_keep'
    ),
    'user B flashcard SRS row survives user A account deletion'
  );
END;
$$;

ROLLBACK;
