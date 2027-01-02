-- Wave 10 P1 security regression:
--   1. Catalog-wide audit of every public.admin_* and public.teacher_* SECURITY DEFINER RPC
--      (no anon EXECUTE grants; every function contains an explicit permission/role guard).
--   2. Live invocation of all 34 public.admin_* / public.teacher_* RPCs by an ordinary active
--      student, proving SQLSTATE 42501 (insufficient_privilege) on every privileged RPC.
--   3. Anti-cheat view & direct table isolation invariants for learner_lessons,
--      learner_generated_lessons, admin_lessons, and admin_questions.
-- Run against a disposable/local database after all migrations. Rolls back all fixtures.

BEGIN;

CREATE FUNCTION pg_temp.assert_true(value BOOLEAN, message TEXT)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF value IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'ASSERT FAILED: %', message;
  END IF;
END;
$$;

CREATE FUNCTION pg_temp.assert_forbidden(stmt TEXT, label TEXT)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE stmt;
  RAISE EXCEPTION 'ASSERT FAILED: expected SQLSTATE 42501 for %, but call succeeded', label;
EXCEPTION
  WHEN insufficient_privilege THEN
    RETURN;
  WHEN OTHERS THEN
    RAISE EXCEPTION 'ASSERT FAILED: expected SQLSTATE 42501 for %, got % (%)', label, SQLSTATE, SQLERRM;
END;
$$;

-- ------------------------------------------------------------------------------
-- 1. Catalog-wide audit of public.admin_* and public.teacher_* SECURITY DEFINER RPCs
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_anon_exposed TEXT;
  v_unguarded TEXT;
  v_total INT;
BEGIN
  SELECT count(*) INTO v_total
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.prosecdef = true
    AND (p.proname LIKE 'admin_%' OR p.proname LIKE 'teacher_%');

  IF v_total < 30 THEN
    RAISE EXCEPTION 'ASSERT FAILED: expected at least 30 admin/teacher SECURITY DEFINER RPCs, found %', v_total;
  END IF;

  SELECT string_agg(p.proname, ', ' ORDER BY p.proname)
  INTO v_anon_exposed
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.prosecdef = true
    AND (p.proname LIKE 'admin_%' OR p.proname LIKE 'teacher_%')
    AND has_function_privilege('anon', p.oid, 'EXECUTE');

  IF v_anon_exposed IS NOT NULL THEN
    RAISE EXCEPTION 'ASSERT FAILED: anon can EXECUTE privileged SECURITY DEFINER RPC(s): %', v_anon_exposed;
  END IF;

  SELECT string_agg(p.proname, ', ' ORDER BY p.proname)
  INTO v_unguarded
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.prosecdef = true
    AND (p.proname LIKE 'admin_%' OR p.proname LIKE 'teacher_%')
    AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
    AND NOT (
      pg_get_functiondef(p.oid) ~* '(require_permission|can_manage_group|can_view_group|is_admin\(|is_staff\(|admin_has_permission|current_app_role)'
    );

  IF v_unguarded IS NOT NULL THEN
    RAISE EXCEPTION 'ASSERT FAILED: admin/teacher SECURITY DEFINER RPC(s) missing explicit guard: %', v_unguarded;
  END IF;
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. Anti-cheat views & answer-bearing base-table privilege invariants
-- ------------------------------------------------------------------------------
SELECT pg_temp.assert_true(
  NOT has_table_privilege('anon', 'public.lessons', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.lessons', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.questions', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.questions', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.generated_lessons', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.generated_lessons', 'SELECT'),
  'anon and authenticated must have zero direct SELECT privilege on answer-bearing tables'
);

SELECT pg_temp.assert_true(
  (
    SELECT count(*) = 4
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname IN ('learner_lessons', 'learner_generated_lessons', 'admin_lessons', 'admin_questions')
      AND 'security_barrier=true' = ANY(COALESCE(c.reloptions, ARRAY[]::TEXT[]))
      AND NOT has_table_privilege('anon', c.oid, 'SELECT')
  ),
  'all 4 anti-cheat views must keep security_barrier=true and block anon SELECT'
);

-- ------------------------------------------------------------------------------
-- 3. Fixture: ordinary active student + target user
-- ------------------------------------------------------------------------------
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-000000000971', 'wave10-student@example.invalid', '{"first_name":"Talaba"}'),
  ('00000000-0000-0000-0000-000000000972', 'wave10-target@example.invalid', '{"first_name":"Maqsad"}');

SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000971', true);
SET LOCAL ROLE authenticated;

-- Non-throwing capability introspection RPCs must report zero privileges for a student
SELECT pg_temp.assert_true(
  public.admin_has_permission('dashboard.view') = false
  AND public.admin_has_permission('users.manage') = false
  AND public.admin_has_permission('roles.assign_admin') = false,
  'admin_has_permission returns false for an ordinary student'
);

SELECT pg_temp.assert_true(
  (public.admin_session_context()->>'role') = 'student'
  AND (public.admin_session_context()->>'is_staff')::boolean = false
  AND (public.admin_session_context()->'permissions') = '[]'::jsonb,
  'admin_session_context exposes student role with is_staff=false and empty permissions'
);

-- Admin views return 0 rows to an ordinary student
SELECT pg_temp.assert_true(
  (SELECT count(*) FROM public.admin_lessons) = 0
  AND (SELECT count(*) FROM public.admin_questions) = 0,
  'admin_lessons and admin_questions return zero rows to an ordinary student'
);

-- Every privileged admin_* and teacher_* RPC must reject an ordinary student with 42501
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_activity_series('2026-12-01'::date, '2026-12-31'::date, 'day')$$,
  'admin_activity_series'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_add_group_students('00000000-0000-0000-0000-000000000999'::uuid, ARRAY['00000000-0000-0000-0000-000000000972'::uuid])$$,
  'admin_add_group_students'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_ai_usage('2026-12-01'::date, '2026-12-31'::date)$$,
  'admin_ai_usage'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_assign_teacher('00000000-0000-0000-0000-000000000999'::uuid, '00000000-0000-0000-0000-000000000972'::uuid, true)$$,
  'admin_assign_teacher'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_audience_size('all', NULL)$$,
  'admin_audience_size'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_dashboard_overview(30)$$,
  'admin_dashboard_overview'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_group_detail('00000000-0000-0000-0000-000000000999'::uuid)$$,
  'admin_group_detail'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_list_assignments(NULL, 'active')$$,
  'admin_list_assignments'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_list_audit_log(10, 0, NULL)$$,
  'admin_list_audit_log'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_list_broadcasts(10, 0)$$,
  'admin_list_broadcasts'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_list_groups(NULL, NULL, 'active')$$,
  'admin_list_groups'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_list_organizations(NULL, 'active')$$,
  'admin_list_organizations'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_list_support_tickets(NULL, NULL, NULL, 10, 0)$$,
  'admin_list_support_tickets'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_list_teachers(NULL)$$,
  'admin_list_teachers'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_list_users(NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'created_at', true, 10, 0)$$,
  'admin_list_users'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_remove_group_student('00000000-0000-0000-0000-000000000999'::uuid, '00000000-0000-0000-0000-000000000972'::uuid)$$,
  'admin_remove_group_student'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_reply_support_ticket('00000000-0000-0000-0000-000000000999'::uuid, 'Probe', 'answered')$$,
  'admin_reply_support_ticket'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_save_assignment('{}'::jsonb)$$,
  'admin_save_assignment'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_save_group('{"name":"Probe Group"}'::jsonb)$$,
  'admin_save_group'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_save_lesson('{}'::jsonb)$$,
  'admin_save_lesson'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_save_organization('{"name":"Probe Org"}'::jsonb)$$,
  'admin_save_organization'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_save_question('{}'::jsonb)$$,
  'admin_save_question'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_send_broadcast('{"title":"Probe","body":"Probe","kind":"news","audience_type":"all"}'::jsonb)$$,
  'admin_send_broadcast'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_set_teacher_permissions('00000000-0000-0000-0000-000000000972'::uuid, '{}'::jsonb)$$,
  'admin_set_teacher_permissions'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_set_user_status('00000000-0000-0000-0000-000000000972'::uuid, 'suspended', 'probe')$$,
  'admin_set_user_status'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_set_username('00000000-0000-0000-0000-000000000972'::uuid, 'hijacked_handle')$$,
  'admin_set_username'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_subject_popularity('2026-12-01'::date, '2026-12-31'::date)$$,
  'admin_subject_popularity'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_today_activity()$$,
  'admin_today_activity'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_update_support_ticket_status('00000000-0000-0000-0000-000000000999'::uuid, 'closed', 'low')$$,
  'admin_update_support_ticket_status'
);
-- admin_update_user_role returns structured forbidden JSON instead of raising 42501;
-- assert both the forbidden payload and that target role remains unchanged.
SELECT pg_temp.assert_true(
  (
    SELECT (res->>'success')::boolean = false AND (res->>'code') = 'forbidden'
    FROM (
      SELECT public.admin_update_user_role('00000000-0000-0000-0000-000000000972'::uuid, 'admin') AS res
    ) q
  ),
  'admin_update_user_role returns success=false code=forbidden for an ordinary student'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.admin_user_detail('00000000-0000-0000-0000-000000000972'::uuid)$$,
  'admin_user_detail'
);
SELECT pg_temp.assert_forbidden(
  $$SELECT public.teacher_find_student('wave10')$$,
  'teacher_find_student'
);

RESET ROLE;

SELECT pg_temp.assert_true(
  (SELECT role = 'student' FROM public.profiles WHERE id = '00000000-0000-0000-0000-000000000972'),
  'target user role remains student after unauthorized admin_update_user_role attempt'
);
ROLLBACK;
