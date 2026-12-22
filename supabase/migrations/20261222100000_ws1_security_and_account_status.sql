-- ==============================================================================
-- BILIMYO'L SMART EDU — WS1 Security & Account Status Hardening
-- Migration: 20261222100000_ws1_security_and_account_status.sql
--
-- Covers Audit Findings:
--   #1  Harden public.promote_user_to_admin (service_role only, super_admin
--       permission + super_admin protection + audit logging)
--   #2  Revoke auth.sessions & auth_session_activity on suspension +
--       enforce active account via BEFORE INSERT triggers on answer_attempts
--       and lesson_progress
--   #14 Orphan organization_members cleanup on student/teacher group removal +
--       ensure group_assignments student SELECT RLS policy
--   #17 Rate limit check_username_available & teacher_find_student (20/min)
--       via bilimyol_private.rpc_rate_limits
--
-- Additive & idempotent. Never modifies existing migrations or deletes user data.
-- ==============================================================================

BEGIN;
SET LOCAL lock_timeout = '10s';

-- ============================================================================
-- 1. #1 HARDEN public.promote_user_to_admin(TEXT)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.promote_user_to_admin(p_email TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_target_id UUID;
  v_target_role TEXT;
  v_clean_email TEXT := lower(btrim(coalesce(p_email, '')));
BEGIN
  IF v_caller_id IS NOT NULL THEN
    IF NOT public.admin_has_permission('roles.assign_admin') THEN
      RETURN jsonb_build_object(
        'success', false,
        'code', 'super_admin_only',
        'message', 'Ruxsat etilmagan: faqat Super Admin foydalanuvchini admin qila oladi.'
      );
    END IF;
  ELSE
    IF SESSION_USER NOT IN ('postgres', 'service_role')
       AND current_user NOT IN ('postgres', 'service_role')
       AND coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' THEN
      RETURN jsonb_build_object(
        'success', false,
        'code', 'forbidden',
        'message', 'Ruxsat etilmagan seans.'
      );
    END IF;
  END IF;

  IF v_clean_email = '' THEN
    RETURN jsonb_build_object(
      'success', false,
      'code', 'invalid_email',
      'message', 'Email manzili kiritilishi shart.'
    );
  END IF;

  SELECT id INTO v_target_id
  FROM auth.users
  WHERE lower(email) = v_clean_email;

  IF v_target_id IS NULL THEN
    SELECT id INTO v_target_id
    FROM public.profiles
    WHERE lower(email) = v_clean_email;
  END IF;

  IF v_target_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'code', 'not_found',
      'message', 'Ko‘rsatilgan email (' || v_clean_email || ') bilan foydalanuvchi topilmadi. Avval ro‘yxatdan o‘ting.'
    );
  END IF;

  SELECT role INTO v_target_role
  FROM public.profiles
  WHERE id = v_target_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'code', 'not_found',
      'message', 'Foydalanuvchi profili topilmadi.'
    );
  END IF;

  -- Never demote or mutate any super_admin (including the last super_admin).
  IF v_target_role = 'super_admin' THEN
    RETURN jsonb_build_object(
      'success', false,
      'code', 'super_admin_protected',
      'message', 'Super Admin rolidagi hisobni promote_user_to_admin orqali o‘zgartirish taqiqlangan.'
    );
  END IF;

  PERFORM set_config('bilimyol.authorized_role_change', 'true', true);

  UPDATE public.profiles
  SET role = 'admin',
      updated_at = now()
  WHERE id = v_target_id;

  PERFORM set_config('bilimyol.authorized_role_change', 'false', true);

  PERFORM bilimyol_private.log_admin(
    'user.promote_admin',
    'user',
    v_target_id::text,
    jsonb_build_object('email', v_clean_email, 'from', v_target_role, 'to', 'admin')
  );

  RETURN jsonb_build_object(
    'success', true,
    'user_id', v_target_id,
    'email', v_clean_email,
    'role', 'admin',
    'message', 'Foydalanuvchi (' || v_clean_email || ') muvaffaqiyatli Admin roliga o‘tkazildi.'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.promote_user_to_admin(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.promote_user_to_admin(TEXT) TO service_role;

COMMENT ON FUNCTION public.promote_user_to_admin(TEXT) IS
  'Restricted bootstrap/admin promotion RPC. Executable only by service_role; requires roles.assign_admin when caller has auth.uid(), protects super_admin accounts, and logs to admin_audit_log.';

-- ============================================================================
-- 2. #2 SUSPENDED ACCOUNT SESSION REVOCATION & ACTIVE-ACCOUNT TRIGGERS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.admin_set_user_status(
  p_user_id uuid,
  p_status text,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_target_role text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
BEGIN
  PERFORM bilimyol_private.require_permission('users.manage');
  IF p_status NOT IN ('active', 'suspended') THEN
    RAISE EXCEPTION 'invalid_input:status' USING ERRCODE = '22023';
  END IF;
  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'self_change' USING ERRCODE = '42501';
  END IF;
  IF v_reason IS NOT NULL AND char_length(v_reason) > 300 THEN
    RAISE EXCEPTION 'invalid_input:reason' USING ERRCODE = '22023';
  END IF;
  SELECT role INTO v_target_role FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_target_role IN ('admin', 'super_admin') AND NOT public.admin_has_permission('roles.assign_admin') THEN
    RAISE EXCEPTION 'super_admin_only' USING ERRCODE = '42501';
  END IF;

  UPDATE public.profiles
    SET account_status = p_status,
        status_reason = CASE WHEN p_status = 'suspended' THEN v_reason END,
        status_changed_at = now(),
        updated_at = now()
    WHERE id = p_user_id;

  IF p_status = 'suspended' THEN
    DELETE FROM auth.sessions WHERE user_id = p_user_id;
    DELETE FROM public.auth_session_activity WHERE user_id = p_user_id;
  END IF;

  PERFORM bilimyol_private.log_admin(
    'user.status',
    'user',
    p_user_id::text,
    jsonb_build_object('status', p_status, 'reason', v_reason)
  );
  RETURN jsonb_build_object('success', true, 'user_id', p_user_id, 'account_status', p_status);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_user_status(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_status(uuid, text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.assert_account_active()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_status text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT p.account_status INTO v_status
  FROM public.profiles p
  WHERE p.id = v_uid;

  IF v_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Hisobingiz vaqtinça töxtatilgan. Ma’muriyat bilan boğlaning.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.assert_account_active() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assert_account_active() TO service_role;

DROP TRIGGER IF EXISTS trg_answer_attempts_assert_account_active ON public.answer_attempts;
CREATE TRIGGER trg_answer_attempts_assert_account_active
  BEFORE INSERT ON public.answer_attempts
  FOR EACH ROW
  EXECUTE FUNCTION public.assert_account_active();

DROP TRIGGER IF EXISTS trg_lesson_progress_assert_account_active ON public.lesson_progress;
CREATE TRIGGER trg_lesson_progress_assert_account_active
  BEFORE INSERT OR UPDATE ON public.lesson_progress
  FOR EACH ROW
  EXECUTE FUNCTION public.assert_account_active();

-- ============================================================================
-- 3. #17 RPC RATE LIMITING (check_username_available & teacher_find_student)
-- ============================================================================

CREATE TABLE IF NOT EXISTS bilimyol_private.rpc_rate_limits (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rpc_name text NOT NULL,
  window_started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  used int NOT NULL DEFAULT 1 CHECK (used >= 0),
  PRIMARY KEY (user_id, rpc_name)
);

ALTER TABLE bilimyol_private.rpc_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE bilimyol_private.rpc_rate_limits FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION bilimyol_private.consume_rpc_rate_limit(
  p_rpc_name text,
  p_limit int DEFAULT 20,
  p_window interval DEFAULT interval '1 minute'
)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_expired_at timestamptz := v_now - p_window;
  v_allowed boolean;
BEGIN
  IF v_uid IS NULL
     OR current_user = 'service_role'
     OR coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role' THEN
    RETURN true;
  END IF;

  INSERT INTO bilimyol_private.rpc_rate_limits AS rl (user_id, rpc_name, window_started_at, used)
  VALUES (v_uid, p_rpc_name, v_now, 1)
  ON CONFLICT (user_id, rpc_name) DO UPDATE SET
    used = CASE WHEN rl.window_started_at <= v_expired_at THEN 1 ELSE rl.used + 1 END,
    window_started_at = CASE WHEN rl.window_started_at <= v_expired_at THEN v_now ELSE rl.window_started_at END
  WHERE rl.window_started_at <= v_expired_at OR rl.used < p_limit
  RETURNING true INTO v_allowed;

  RETURN coalesce(v_allowed, false);
END;
$$;

REVOKE ALL ON FUNCTION bilimyol_private.consume_rpc_rate_limit(text, int, interval) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.check_username_available(p_username text)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clean text := lower(btrim(regexp_replace(coalesce(p_username, ''), '^@', '')));
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF NOT bilimyol_private.consume_rpc_rate_limit('check_username_available', 20, interval '1 minute') THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = '54000';
  END IF;
  IF v_clean !~ '^[a-z0-9_]{3,24}$' THEN
    RETURN jsonb_build_object('available', false, 'normalized', v_clean, 'reason', 'invalid');
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND username = v_clean) THEN
    RETURN jsonb_build_object('available', true, 'normalized', v_clean, 'reason', 'current');
  END IF;
  IF bilimyol_private.is_reserved_username(v_clean) THEN
    RETURN jsonb_build_object('available', false, 'normalized', v_clean, 'reason', 'reserved');
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE lower(username) = v_clean) THEN
    RETURN jsonb_build_object('available', false, 'normalized', v_clean, 'reason', 'taken');
  END IF;
  RETURN jsonb_build_object('available', true, 'normalized', v_clean, 'reason', null);
END;
$$;

REVOKE ALL ON FUNCTION public.check_username_available(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_username_available(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.teacher_find_student(p_username text)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_clean text := lower(btrim(regexp_replace(coalesce(p_username, ''), '^@', '')));
BEGIN
  IF auth.uid() IS NULL OR NOT (
    public.admin_has_permission('users.view')
    OR (public.current_app_role() = 'teacher' AND EXISTS (
      SELECT 1 FROM public.teacher_permissions WHERE teacher_id = auth.uid() AND can_add_students)))
  THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF NOT bilimyol_private.consume_rpc_rate_limit('teacher_find_student', 20, interval '1 minute') THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = '54000';
  END IF;
  IF v_clean !~ '^[a-z0-9_]{3,24}$' THEN
    RETURN NULL;
  END IF;
  -- Exact handle match only: teachers cannot enumerate the learner base.
  RETURN (SELECT jsonb_build_object('id', p.id, 'username', p.username,
            'name', coalesce(nullif(p.display_name, ''), p.first_name), 'avatar_url', p.avatar_url)
          FROM public.profiles p
          WHERE p.username = v_clean AND p.role = 'student' AND p.account_status = 'active');
END;
$$;

REVOKE ALL ON FUNCTION public.teacher_find_student(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.teacher_find_student(text) TO authenticated, service_role;

-- ============================================================================
-- 4. #14 B2B ORPHAN organization_members CLEANUP & group_assignments RLS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.admin_remove_group_student(p_group uuid, p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_org uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT bilimyol_private.can_manage_group(p_group, 'students') THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  SELECT organization_id INTO v_org FROM public.learning_groups WHERE id = p_group;
  DELETE FROM public.group_members WHERE group_id = p_group AND user_id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;

  IF v_org IS NOT NULL THEN
    DELETE FROM public.organization_members om
    WHERE om.organization_id = v_org
      AND om.user_id = p_user_id
      AND om.member_role <> 'manager'
      AND NOT EXISTS (
        SELECT 1
        FROM public.group_members gm
        JOIN public.learning_groups g ON g.id = gm.group_id
        WHERE gm.user_id = p_user_id
          AND g.organization_id = v_org
      )
      AND NOT EXISTS (
        SELECT 1
        FROM public.teacher_assignments ta
        JOIN public.learning_groups g ON g.id = ta.group_id
        WHERE ta.teacher_id = p_user_id
          AND g.organization_id = v_org
      );
  END IF;

  PERFORM bilimyol_private.log_admin(
    'group.student_remove',
    'group',
    p_group::text,
    jsonb_build_object('user_id', p_user_id)
  );
  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_remove_group_student(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_remove_group_student(uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_assign_teacher(
  p_group uuid,
  p_teacher uuid,
  p_assign boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_org uuid;
BEGIN
  PERFORM bilimyol_private.require_permission('groups.manage');
  SELECT organization_id INTO v_org FROM public.learning_groups WHERE id = p_group;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;
  IF p_assign THEN
    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_teacher AND role = 'teacher' AND account_status = 'active') THEN
      RAISE EXCEPTION 'invalid_input:teacher' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.teacher_assignments (group_id, teacher_id, assigned_by)
    VALUES (p_group, p_teacher, auth.uid()) ON CONFLICT DO NOTHING;
    INSERT INTO public.teacher_permissions (teacher_id, granted_by)
    VALUES (p_teacher, auth.uid()) ON CONFLICT (teacher_id) DO NOTHING;
    IF v_org IS NOT NULL THEN
      INSERT INTO public.organization_members (organization_id, user_id, member_role, added_by)
      VALUES (v_org, p_teacher, 'teacher', auth.uid()) ON CONFLICT DO NOTHING;
    END IF;
    PERFORM bilimyol_private.log_admin(
      'group.teacher_assign',
      'group',
      p_group::text,
      jsonb_build_object('teacher_id', p_teacher)
    );
  ELSE
    DELETE FROM public.teacher_assignments WHERE group_id = p_group AND teacher_id = p_teacher;

    IF v_org IS NOT NULL THEN
      DELETE FROM public.organization_members om
      WHERE om.organization_id = v_org
        AND om.user_id = p_teacher
        AND om.member_role <> 'manager'
        AND NOT EXISTS (
          SELECT 1
          FROM public.group_members gm
          JOIN public.learning_groups g ON g.id = gm.group_id
          WHERE gm.user_id = p_teacher
            AND g.organization_id = v_org
        )
        AND NOT EXISTS (
          SELECT 1
          FROM public.teacher_assignments ta
          JOIN public.learning_groups g ON g.id = ta.group_id
          WHERE ta.teacher_id = p_teacher
            AND g.organization_id = v_org
        );
    END IF;

    PERFORM bilimyol_private.log_admin(
      'group.teacher_unassign',
      'group',
      p_group::text,
      jsonb_build_object('teacher_id', p_teacher)
    );
  END IF;
  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_assign_teacher(uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_assign_teacher(uuid, uuid, boolean) TO authenticated, service_role;

-- Ensure students can SELECT active assignments for groups they belong to
-- without introducing duplicate permissive policies.
DROP POLICY IF EXISTS "Group assignments read" ON public.group_assignments;
CREATE POLICY "Group assignments read"
  ON public.group_assignments
  FOR SELECT
  TO authenticated
  USING (
    public.is_staff()
    OR public.is_group_teacher(group_id)
    OR (status = 'active' AND public.is_group_student(group_id))
  );

COMMIT;

NOTIFY pgrst, 'reload schema';
