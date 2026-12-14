-- BilimYo‘l Admin Platform
-- * Role-based access (super_admin, admin, moderator, teacher, student)
-- * Mandatory, server-generated, case-insensitive unique usernames
-- * B2B: organizations, learning groups/classes, teacher assignments, permissions
-- * Group assignments (topshiriqlar)
-- * Broadcast notifications with per-user delivery/read state
-- * Admin audit log
-- * Real analytics RPCs (Asia/Tashkent calendar days)
--
-- Additive and re-runnable: no existing table, column or row is dropped.
-- Learner data and lesson content are never deleted by this migration.

BEGIN;
SET LOCAL lock_timeout = '10s';

CREATE SCHEMA IF NOT EXISTS bilimyol_private;
REVOKE ALL ON SCHEMA bilimyol_private FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 1. ROLES AND ACCOUNT STATUS
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS account_status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS status_reason text,
  ADD COLUMN IF NOT EXISTS status_changed_at timestamptz;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_account_status_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_account_status_check
  CHECK (account_status IN ('active', 'suspended'));
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_status_reason_length;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_status_reason_length
  CHECK (status_reason IS NULL OR char_length(status_reason) <= 300);

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('student', 'teacher', 'moderator', 'admin', 'super_admin'));

-- Active role of the caller. Suspended accounts have no elevated role.
CREATE OR REPLACE FUNCTION public.current_app_role()
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT p.role FROM public.profiles p
  WHERE p.id = auth.uid() AND p.account_status = 'active';
$$;

-- Existing content policies keep working; super admins are admins too.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('admin', 'super_admin') AND account_status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT coalesce(public.current_app_role() IN ('super_admin', 'admin', 'moderator'), false);
$$;

-- Single source of truth for the permission matrix.
CREATE OR REPLACE FUNCTION public.admin_has_permission(p_permission text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT coalesce(CASE public.current_app_role()
    WHEN 'super_admin' THEN true
    WHEN 'admin' THEN p_permission <> 'roles.assign_admin'
    WHEN 'moderator' THEN p_permission IN (
      'dashboard.view', 'analytics.view', 'users.view', 'groups.view',
      'notifications.view', 'ai.view'
    )
    ELSE false
  END, false);
$$;

CREATE OR REPLACE FUNCTION bilimyol_private.require_permission(p_permission text)
RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.admin_has_permission(p_permission) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- ============================================================================
-- 2. AUDIT LOG
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.admin_audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_role text,
  action text NOT NULL CHECK (char_length(action) BETWEEN 3 AND 80),
  target_type text,
  target_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON public.admin_audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_target ON public.admin_audit_log (target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_admin_audit_actor ON public.admin_audit_log (actor_id);

CREATE OR REPLACE FUNCTION bilimyol_private.log_admin(
  p_action text, p_target_type text, p_target_id text, p_details jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = ''
AS $$
  INSERT INTO public.admin_audit_log (actor_id, actor_role, action, target_type, target_id, details)
  VALUES (auth.uid(), public.current_app_role(), p_action, p_target_type, p_target_id,
          coalesce(p_details, '{}'::jsonb));
$$;

-- CMS writes go straight to the content tables under RLS; record them too.
CREATE OR REPLACE FUNCTION bilimyol_private.log_content_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_target text;
  v_details jsonb := '{}'::jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_staff() THEN
    RETURN NULL;
  END IF;
  IF TG_OP = 'DELETE' THEN
    v_target := to_jsonb(OLD) ->> 'id';
  ELSE
    v_target := to_jsonb(NEW) ->> 'id';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    SELECT jsonb_build_object('changed', coalesce(jsonb_agg(n.key ORDER BY n.key), '[]'::jsonb))
      INTO v_details
      FROM jsonb_each(to_jsonb(NEW)) n
      WHERE n.value IS DISTINCT FROM (to_jsonb(OLD) -> n.key);
  END IF;
  PERFORM bilimyol_private.log_admin('content.' || lower(TG_OP), TG_TABLE_NAME, v_target, v_details);
  RETURN NULL;
END;
$$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['courses', 'skills', 'lessons', 'questions'] LOOP
    EXECUTE format(
      'CREATE OR REPLACE TRIGGER trg_audit_content_change AFTER INSERT OR UPDATE OR DELETE ON public.%I '
      'FOR EACH ROW EXECUTE FUNCTION bilimyol_private.log_content_change()', t);
  END LOOP;
END;
$$;

-- ============================================================================
-- 3. MANDATORY USERNAMES
-- ============================================================================

CREATE OR REPLACE FUNCTION bilimyol_private.is_reserved_username(p_username text)
RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT lower(p_username) IN (
      'admin', 'administrator', 'root', 'system', 'support', 'help', 'moderator',
      'superadmin', 'super_admin', 'owner', 'staff', 'security', 'official', 'api',
      'null', 'undefined', 'yolchi', 'yolchi_ai', 'user', 'users', 'teacher', 'ustoz'
    )
    OR lower(p_username) LIKE 'bilimyol%'
    OR lower(p_username) LIKE 'admin%';
$$;

-- Readable ASCII base from the learner's name (Uzbek Latin/Cyrillic aware).
CREATE OR REPLACE FUNCTION bilimyol_private.username_base(p_first text, p_last text, p_email text)
RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path = ''
AS $$
DECLARE
  v text;
BEGIN
  v := lower(btrim(coalesce(p_first, '') || ' ' || coalesce(p_last, '')));
  IF v = '' OR v IN ('foydalanuvchi', 'foydalanuvçi') THEN
    v := lower(split_part(coalesce(p_email, ''), '@', 1));
  END IF;
  v := regexp_replace(v, '[‘’''ʻʼ`´]', '', 'g');
  v := replace(replace(replace(replace(v, 'ö', 'o'), 'ğ', 'g'), 'ş', 'sh'), 'ç', 'ch');
  v := replace(replace(replace(replace(v, 'ж', 'j'), 'ч', 'ch'), 'ш', 'sh'), 'щ', 'sh');
  v := replace(replace(replace(replace(v, 'ю', 'yu'), 'я', 'ya'), 'ё', 'yo'), 'ц', 'ts');
  v := replace(replace(v, 'ъ', ''), 'ь', '');
  v := translate(v, 'абвгдезийклмнопрстуфхыэўқғҳ', 'abvgdeziyklmnoprstufxieoqgh');
  v := regexp_replace(v, '[^a-z0-9]+', '_', 'g');
  v := btrim(v, '_');
  v := btrim(left(v, 16), '_');
  IF char_length(v) < 3 THEN
    v := 'user';
  END IF;
  RETURN v;
END;
$$;

-- Returns a free username. Advisory locks serialise concurrent signups that
-- race for the same candidate; the unique index remains the final guard.
CREATE OR REPLACE FUNCTION bilimyol_private.next_free_username(p_base text, p_user uuid)
RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_base text := coalesce(nullif(btrim(p_base), ''), 'user');
  v_candidate text;
  v_try int := 0;
BEGIN
  IF bilimyol_private.is_reserved_username(v_base) AND v_base <> 'user' THEN
    v_base := 'user';
  END IF;
  LOOP
    IF v_try = 0 AND v_base <> 'user' THEN
      v_candidate := v_base;
    ELSIF v_try < 8 THEN
      v_candidate := left(v_base, 16) || '_' || lpad((floor(random() * 10000))::int::text, 4, '0');
    ELSIF v_try < 20 THEN
      v_candidate := left(v_base, 16) || '_' || lpad((floor(random() * 1000000))::int::text, 6, '0');
    ELSE
      v_candidate := 'user_' || left(replace(gen_random_uuid()::text, '-', ''), 12);
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('username:' || v_candidate, 0));
    IF NOT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE lower(p.username) = v_candidate AND p.id IS DISTINCT FROM p_user
    ) THEN
      RETURN v_candidate;
    END IF;
    v_try := v_try + 1;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.profiles_username_guard()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_clean text := lower(btrim(coalesce(NEW.username, '')));
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Signup must never fail because of a username: repair or generate it.
    IF v_clean !~ '^[a-z0-9_]{3,24}$'
      OR bilimyol_private.is_reserved_username(v_clean)
      OR EXISTS (SELECT 1 FROM public.profiles p WHERE lower(p.username) = v_clean AND p.id <> NEW.id)
    THEN
      NEW.username := bilimyol_private.next_free_username(
        bilimyol_private.username_base(NEW.first_name, NEW.last_name, NEW.email), NEW.id);
    ELSE
      PERFORM pg_advisory_xact_lock(hashtextextended('username:' || v_clean, 0));
      IF EXISTS (SELECT 1 FROM public.profiles p WHERE lower(p.username) = v_clean AND p.id <> NEW.id) THEN
        NEW.username := bilimyol_private.next_free_username(v_clean, NEW.id);
      ELSE
        NEW.username := v_clean;
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  -- Older clients clear the optional field by sending NULL: keep the handle.
  IF v_clean = '' THEN
    NEW.username := coalesce(OLD.username, bilimyol_private.next_free_username(
      bilimyol_private.username_base(NEW.first_name, NEW.last_name, NEW.email), NEW.id));
    RETURN NEW;
  END IF;
  IF v_clean IS NOT DISTINCT FROM OLD.username THEN
    NEW.username := v_clean;
    RETURN NEW;
  END IF;
  IF v_clean !~ '^[a-z0-9_]{3,24}$' THEN
    RAISE EXCEPTION 'username_invalid' USING ERRCODE = '23514';
  END IF;
  IF bilimyol_private.is_reserved_username(v_clean)
    AND coalesce(current_setting('bilimyol.admin_username_change', true), '') <> 'true'
  THEN
    RAISE EXCEPTION 'username_reserved' USING ERRCODE = '23514';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('username:' || v_clean, 0));
  IF EXISTS (SELECT 1 FROM public.profiles p WHERE lower(p.username) = v_clean AND p.id <> NEW.id) THEN
    RAISE EXCEPTION 'username_taken' USING ERRCODE = '23505';
  END IF;
  NEW.username := v_clean;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.profiles_username_guard() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE TRIGGER trg_profiles_username_guard
  BEFORE INSERT OR UPDATE OF username ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.profiles_username_guard();

-- Backfill existing accounts one by one (each gets a unique handle).
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT id, first_name, last_name, email FROM public.profiles
           WHERE username IS NULL ORDER BY created_at, id
  LOOP
    UPDATE public.profiles
      SET username = bilimyol_private.next_free_username(
        bilimyol_private.username_base(r.first_name, r.last_name, r.email), r.id)
      WHERE id = r.id;
  END LOOP;
END;
$$;

ALTER TABLE public.profiles ALTER COLUMN username SET NOT NULL;
-- The format CHECK already forces lowercase; this index states the
-- case-insensitive contract explicitly and serves lower() lookups.
CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_unique ON public.profiles (lower(username));

CREATE OR REPLACE FUNCTION public.check_username_available(p_username text)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_clean text := lower(btrim(regexp_replace(coalesce(p_username, ''), '^@', '')));
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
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

-- ============================================================================
-- 4. B2B: ORGANIZATIONS, GROUPS, TEACHERS, ASSIGNMENTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 120),
  kind text NOT NULL DEFAULT 'school'
    CHECK (kind IN ('school', 'learning_center', 'university', 'company', 'other')),
  region text CHECK (region IS NULL OR char_length(region) <= 80),
  address text CHECK (address IS NULL OR char_length(address) <= 200),
  contact_name text CHECK (contact_name IS NULL OR char_length(contact_name) <= 120),
  contact_phone text CHECK (contact_phone IS NULL OR char_length(contact_phone) <= 30),
  contact_email text CHECK (contact_email IS NULL OR char_length(contact_email) <= 160),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS organizations_name_unique ON public.organizations (lower(btrim(name)));

CREATE TABLE IF NOT EXISTS public.organization_members (
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  member_role text NOT NULL DEFAULT 'student' CHECK (member_role IN ('manager', 'teacher', 'student')),
  added_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_org_members_user ON public.organization_members (user_id);

CREATE TABLE IF NOT EXISTS public.learning_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  kind text NOT NULL DEFAULT 'group' CHECK (kind IN ('class', 'group')),
  grade text CHECK (grade IS NULL OR char_length(grade) <= 20),
  course_id text REFERENCES public.courses(id) ON DELETE SET NULL,
  description text CHECK (description IS NULL OR char_length(description) <= 500),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_learning_groups_org ON public.learning_groups (organization_id);
CREATE INDEX IF NOT EXISTS idx_learning_groups_created ON public.learning_groups (created_at DESC);

CREATE TABLE IF NOT EXISTS public.group_members (
  group_id uuid NOT NULL REFERENCES public.learning_groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  added_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_group_members_user ON public.group_members (user_id);

CREATE TABLE IF NOT EXISTS public.teacher_assignments (
  group_id uuid NOT NULL REFERENCES public.learning_groups(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, teacher_id)
);
CREATE INDEX IF NOT EXISTS idx_teacher_assignments_teacher ON public.teacher_assignments (teacher_id);

CREATE TABLE IF NOT EXISTS public.teacher_permissions (
  teacher_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  can_create_groups boolean NOT NULL DEFAULT false,
  can_add_students boolean NOT NULL DEFAULT true,
  can_manage_assignments boolean NOT NULL DEFAULT true,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.group_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.learning_groups(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
  description text CHECK (description IS NULL OR char_length(description) <= 2000),
  course_id text REFERENCES public.courses(id) ON DELETE SET NULL,
  lesson_id text,
  due_at timestamptz,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_group_assignments_group ON public.group_assignments (group_id, created_at DESC);

-- RLS helpers (definer, so policies never recurse through RLS).
CREATE OR REPLACE FUNCTION public.is_group_teacher(p_group uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT public.current_app_role() = 'teacher' AND EXISTS (
    SELECT 1 FROM public.teacher_assignments ta
    WHERE ta.group_id = p_group AND ta.teacher_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.is_group_student(p_group uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.group_members gm
                 WHERE gm.group_id = p_group AND gm.user_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.is_org_member(p_org uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.organization_members om
                 WHERE om.organization_id = p_org AND om.user_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION bilimyol_private.can_manage_group(p_group uuid, p_need text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT CASE
    WHEN public.admin_has_permission('groups.manage') THEN true
    WHEN public.is_group_teacher(p_group) THEN coalesce((
      SELECT CASE p_need
        WHEN 'students' THEN tp.can_add_students
        WHEN 'assignments' THEN tp.can_manage_assignments
        WHEN 'edit' THEN tp.can_create_groups
        WHEN 'view' THEN true
        ELSE false END
      FROM public.teacher_permissions tp WHERE tp.teacher_id = auth.uid()
    ), p_need = 'view')
    ELSE false
  END;
$$;

CREATE OR REPLACE FUNCTION bilimyol_private.can_view_group(p_group uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT public.admin_has_permission('groups.view') OR public.is_group_teacher(p_group);
$$;

-- ============================================================================
-- 5. NOTIFICATIONS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.admin_broadcasts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 120),
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000),
  kind text NOT NULL CHECK (kind IN ('news', 'announcement', 'course_update', 'system', 'warning')),
  audience_type text NOT NULL CHECK (audience_type IN ('all', 'students', 'teachers', 'organization', 'group')),
  audience_id uuid,
  recipient_count int NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((audience_type IN ('organization', 'group')) = (audience_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_admin_broadcasts_created ON public.admin_broadcasts (created_at DESC);

CREATE TABLE IF NOT EXISTS public.user_notifications (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  broadcast_id uuid NOT NULL REFERENCES public.admin_broadcasts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  UNIQUE (broadcast_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_user_notifications_user ON public.user_notifications (user_id, created_at DESC);

-- ============================================================================
-- 6. AI TUTOR USAGE HISTORY (rate-limit rows reset every minute)
-- ============================================================================

CREATE TABLE IF NOT EXISTS bilimyol_private.tutor_usage_daily (
  usage_date date NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lesson boolean NOT NULL,
  requests int NOT NULL DEFAULT 0,
  PRIMARY KEY (usage_date, user_id, lesson)
);
ALTER TABLE bilimyol_private.tutor_usage_daily ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.consume_tutor_quota(p_user_id UUID, p_lesson BOOLEAN)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := clock_timestamp();
  v_expired_at TIMESTAMPTZ := v_now - interval '1 minute';
  v_limit INT := CASE WHEN p_lesson THEN 5 ELSE 30 END;
  v_allowed BOOLEAN;
BEGIN
  INSERT INTO bilimyol_private.tutor_rate_limits AS quota (user_id, lesson, window_started_at, used)
  VALUES (p_user_id, p_lesson, v_now, 1)
  ON CONFLICT (user_id, lesson) DO UPDATE SET
    used = CASE WHEN quota.window_started_at <= v_expired_at THEN 1 ELSE quota.used + 1 END,
    window_started_at = CASE WHEN quota.window_started_at <= v_expired_at THEN v_now ELSE quota.window_started_at END
  WHERE quota.window_started_at <= v_expired_at OR quota.used < v_limit
  RETURNING true INTO v_allowed;

  IF coalesce(v_allowed, false) THEN
    INSERT INTO bilimyol_private.tutor_usage_daily AS u (usage_date, user_id, lesson, requests)
    VALUES ((v_now AT TIME ZONE 'Asia/Tashkent')::date, p_user_id, p_lesson, 1)
    ON CONFLICT (usage_date, user_id, lesson) DO UPDATE SET requests = u.requests + 1;
  END IF;
  RETURN coalesce(v_allowed, false);
END;
$$;
REVOKE ALL ON FUNCTION public.consume_tutor_quota(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_tutor_quota(UUID, BOOLEAN) TO service_role;

-- ============================================================================
-- 7. ANALYTICS INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_dls_activity_date ON public.daily_learning_stats (activity_date);
CREATE INDEX IF NOT EXISTS idx_sessions_started_at ON public.learning_sessions (started_at);
CREATE INDEX IF NOT EXISTS idx_sessions_user_heartbeat ON public.learning_sessions (user_id, last_heartbeat_at DESC);
CREATE INDEX IF NOT EXISTS idx_lesson_progress_completed_at ON public.lesson_progress (completed_at)
  WHERE status = 'completed';
CREATE INDEX IF NOT EXISTS idx_profiles_created_at ON public.profiles (created_at);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles (role);

-- ============================================================================
-- 8. ROW LEVEL SECURITY (reads only; every write goes through checked RPCs)
-- ============================================================================

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'admin_audit_log', 'organizations', 'organization_members', 'learning_groups',
    'group_members', 'teacher_assignments', 'teacher_permissions', 'group_assignments',
    'admin_broadcasts', 'user_notifications'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON TABLE public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', t);
  END LOOP;
END;
$$;

-- Create each read policy, or bring an existing one up to date in place.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('admin_audit_log', 'Audit log staff read',
     $q$public.admin_has_permission('audit.view')$q$),
    ('organizations', 'Organizations read',
     $q$public.is_staff() OR public.is_org_member(id)$q$),
    ('organization_members', 'Organization members read',
     $q$public.is_staff() OR user_id = (SELECT auth.uid())$q$),
    ('learning_groups', 'Learning groups read',
     $q$public.is_staff() OR public.is_group_teacher(id) OR public.is_group_student(id)$q$),
    ('group_members', 'Group members read',
     $q$public.is_staff() OR public.is_group_teacher(group_id) OR user_id = (SELECT auth.uid())$q$),
    ('teacher_assignments', 'Teacher assignments read',
     $q$public.is_staff() OR teacher_id = (SELECT auth.uid()) OR public.is_group_student(group_id)$q$),
    ('teacher_permissions', 'Teacher permissions read',
     $q$public.is_staff() OR teacher_id = (SELECT auth.uid())$q$),
    ('group_assignments', 'Group assignments read',
     $q$public.is_staff() OR public.is_group_teacher(group_id)
         OR (status = 'active' AND public.is_group_student(group_id))$q$),
    ('admin_broadcasts', 'Broadcasts staff read',
     $q$public.admin_has_permission('notifications.view')$q$),
    ('user_notifications', 'Own notifications read',
     $q$user_id = (SELECT auth.uid())$q$)
  ) AS v(tbl, pol, expr)
  LOOP
    IF EXISTS (SELECT 1 FROM pg_catalog.pg_policies
               WHERE schemaname = 'public' AND tablename = r.tbl AND policyname = r.pol) THEN
      EXECUTE format('ALTER POLICY %I ON public.%I TO authenticated USING (%s)', r.pol, r.tbl, r.expr);
    ELSE
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (%s)', r.pol, r.tbl, r.expr);
    END IF;
  END LOOP;
END;
$$;

-- ============================================================================
-- 9. SESSION CONTEXT (drives navigation; the server still checks every call)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.admin_session_context()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_role text := public.current_app_role();
  v_perms text[] := ARRAY[
    'dashboard.view', 'analytics.view', 'users.view', 'users.view_email', 'users.manage',
    'roles.assign', 'roles.assign_admin', 'orgs.manage', 'groups.view', 'groups.manage',
    'notifications.view', 'notifications.send', 'audit.view', 'ai.view', 'content.manage',
    'settings.manage'
  ];
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN jsonb_build_object(
    'user_id', auth.uid(),
    'role', v_role,
    'is_staff', public.is_staff(),
    'permissions', coalesce((SELECT jsonb_agg(p ORDER BY p) FROM unnest(v_perms) p
                             WHERE public.admin_has_permission(p)), '[]'::jsonb),
    'teacher', CASE WHEN v_role = 'teacher' THEN (
      SELECT jsonb_build_object(
        'can_create_groups', coalesce(tp.can_create_groups, false),
        'can_add_students', coalesce(tp.can_add_students, false),
        'can_manage_assignments', coalesce(tp.can_manage_assignments, false),
        'organization_id', tp.organization_id)
      FROM (SELECT 1) one
      LEFT JOIN public.teacher_permissions tp ON tp.teacher_id = auth.uid()
    ) END
  );
END;
$$;

-- ============================================================================
-- 10. DASHBOARD ANALYTICS
-- Learners = profiles.role 'student'. Activity = a daily_learning_stats row
-- with real work (heartbeat-credited active seconds, answers or lessons).
-- Heartbeats only credit time while the tab is active (gap <= 5 min), so
-- idle logged-in time is never counted as study time.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.admin_dashboard_overview(p_days int DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_tz constant text := 'Asia/Tashkent';
  v_today date := (now() AT TIME ZONE 'Asia/Tashkent')::date;
  v_days int := least(greatest(coalesce(p_days, 30), 1), 365);
  v_from date;
  v_prev_from date;
  v_prev_to date;
  v_result jsonb;
BEGIN
  PERFORM bilimyol_private.require_permission('dashboard.view');
  v_from := v_today - (v_days - 1);
  v_prev_to := v_from - 1;
  v_prev_from := v_from - v_days;

  WITH learners AS (
    SELECT id, created_at FROM public.profiles WHERE role = 'student'
  ), act AS (
    SELECT s.user_id, s.activity_date, s.active_seconds
    FROM public.daily_learning_stats s
    JOIN learners l ON l.id = s.user_id
    WHERE s.active_seconds > 0 OR s.questions_answered > 0 OR s.lessons_completed > 0
  ), sess AS (
    SELECT ls.active_seconds, (ls.started_at AT TIME ZONE v_tz)::date AS d
    FROM public.learning_sessions ls
    JOIN learners l ON l.id = ls.user_id
    WHERE ls.active_seconds > 0
      AND ls.started_at >= (least(v_prev_from, v_today - 1)::timestamp AT TIME ZONE v_tz)
  ), days AS (
    SELECT g::date AS d FROM generate_series(v_today - 13, v_today, interval '1 day') g
  )
  SELECT jsonb_build_object(
    'generated_at', now(),
    'timezone', v_tz,
    'today', v_today,
    'period', jsonb_build_object('days', v_days, 'from', v_from, 'to', v_today,
                                 'prev_from', v_prev_from, 'prev_to', v_prev_to),
    'students', jsonb_build_object(
      'total', (SELECT count(*) FROM learners),
      'new_period', (SELECT count(*) FROM learners WHERE (created_at AT TIME ZONE v_tz)::date BETWEEN v_from AND v_today),
      'new_prev', (SELECT count(*) FROM learners WHERE (created_at AT TIME ZONE v_tz)::date BETWEEN v_prev_from AND v_prev_to)),
    'dau', jsonb_build_object(
      'today', (SELECT count(DISTINCT user_id) FROM act WHERE activity_date = v_today),
      'yesterday', (SELECT count(DISTINCT user_id) FROM act WHERE activity_date = v_today - 1)),
    'mau', jsonb_build_object(
      'current', (SELECT count(DISTINCT user_id) FROM act WHERE activity_date BETWEEN v_today - 29 AND v_today),
      'previous', (SELECT count(DISTINCT user_id) FROM act WHERE activity_date BETWEEN v_today - 59 AND v_today - 30)),
    'usage', jsonb_build_object(
      'today_seconds', (SELECT coalesce(sum(active_seconds), 0) FROM act WHERE activity_date = v_today),
      'yesterday_seconds', (SELECT coalesce(sum(active_seconds), 0) FROM act WHERE activity_date = v_today - 1),
      'total_seconds', (SELECT coalesce(sum(active_seconds), 0) FROM act),
      'period_seconds', (SELECT coalesce(sum(active_seconds), 0) FROM act WHERE activity_date BETWEEN v_from AND v_today),
      'prev_period_seconds', (SELECT coalesce(sum(active_seconds), 0) FROM act WHERE activity_date BETWEEN v_prev_from AND v_prev_to)),
    'sessions', jsonb_build_object(
      'avg_seconds', (SELECT coalesce(round(avg(active_seconds)), 0) FROM sess WHERE d BETWEEN v_from AND v_today),
      'prev_avg_seconds', (SELECT coalesce(round(avg(active_seconds)), 0) FROM sess WHERE d BETWEEN v_prev_from AND v_prev_to),
      'count', (SELECT count(*) FROM sess WHERE d BETWEEN v_from AND v_today),
      'prev_count', (SELECT count(*) FROM sess WHERE d BETWEEN v_prev_from AND v_prev_to)),
    'content', jsonb_build_object(
      'courses_active', (SELECT count(*) FROM public.courses WHERE is_active),
      'courses_total', (SELECT count(*) FROM public.courses),
      'lessons_published', (SELECT count(*) FROM public.lessons WHERE is_published AND NOT is_archived),
      'lessons_total', (SELECT count(*) FROM public.lessons),
      'lessons_new_period', (SELECT count(*) FROM public.lessons WHERE (created_at AT TIME ZONE v_tz)::date BETWEEN v_from AND v_today),
      'lessons_new_prev', (SELECT count(*) FROM public.lessons WHERE (created_at AT TIME ZONE v_tz)::date BETWEEN v_prev_from AND v_prev_to)),
    'b2b', jsonb_build_object(
      'groups_active', (SELECT count(*) FROM public.learning_groups WHERE status = 'active'),
      'classes_active', (SELECT count(*) FROM public.learning_groups WHERE status = 'active' AND kind = 'class'),
      'groups_new_period', (SELECT count(*) FROM public.learning_groups WHERE (created_at AT TIME ZONE v_tz)::date BETWEEN v_from AND v_today),
      'groups_new_prev', (SELECT count(*) FROM public.learning_groups WHERE (created_at AT TIME ZONE v_tz)::date BETWEEN v_prev_from AND v_prev_to),
      'organizations', (SELECT count(*) FROM public.organizations WHERE status = 'active'),
      'teachers', (SELECT count(*) FROM public.profiles WHERE role = 'teacher')),
    'spark', (
      SELECT jsonb_agg(jsonb_build_object(
        'date', days.d,
        'dau', (SELECT count(DISTINCT user_id) FROM act WHERE activity_date = days.d),
        'seconds', (SELECT coalesce(sum(active_seconds), 0) FROM act WHERE activity_date = days.d),
        'signups', (SELECT count(*) FROM learners WHERE (created_at AT TIME ZONE v_tz)::date = days.d)
      ) ORDER BY days.d)
      FROM days)
  ) INTO v_result;
  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_activity_series(p_from date, p_to date, p_bucket text DEFAULT 'day')
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_tz constant text := 'Asia/Tashkent';
  v_bucket text := CASE WHEN p_bucket IN ('day', 'week', 'month') THEN p_bucket ELSE 'day' END;
  v_span int;
  v_prev_from date;
  v_prev_to date;
  v_result jsonb;
BEGIN
  PERFORM bilimyol_private.require_permission('analytics.view');
  IF p_from IS NULL OR p_to IS NULL OR p_from > p_to THEN
    RAISE EXCEPTION 'invalid_input:range' USING ERRCODE = '22023';
  END IF;
  v_span := p_to - p_from + 1;
  IF v_span > 732 THEN
    RAISE EXCEPTION 'invalid_input:range_too_long' USING ERRCODE = '22023';
  END IF;
  v_prev_to := p_from - 1;
  v_prev_from := p_from - v_span;

  WITH learners AS (
    SELECT id, created_at FROM public.profiles WHERE role = 'student'
  ), act AS (
    SELECT s.user_id, s.activity_date, s.active_seconds
    FROM public.daily_learning_stats s JOIN learners l ON l.id = s.user_id
    WHERE s.activity_date BETWEEN v_prev_from AND p_to
      AND (s.active_seconds > 0 OR s.questions_answered > 0 OR s.lessons_completed > 0)
  ), done AS (
    SELECT (lp.completed_at AT TIME ZONE v_tz)::date AS d
    FROM public.lesson_progress lp JOIN learners l ON l.id = lp.user_id
    WHERE lp.status = 'completed'
      AND lp.completed_at >= (v_prev_from::timestamp AT TIME ZONE v_tz)
      AND lp.completed_at < ((p_to + 1)::timestamp AT TIME ZONE v_tz)
  ), buckets AS (
    SELECT DISTINCT date_trunc(v_bucket, g)::date AS b
    FROM generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') g
  )
  SELECT jsonb_build_object(
    'bucket', v_bucket, 'from', p_from, 'to', p_to, 'timezone', v_tz,
    'points', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'start', b.b,
        'active_users', (SELECT count(DISTINCT a.user_id) FROM act a
                          WHERE a.activity_date BETWEEN p_from AND p_to
                            AND date_trunc(v_bucket, a.activity_date::timestamp)::date = b.b),
        'active_seconds', (SELECT coalesce(sum(a.active_seconds), 0) FROM act a
                          WHERE a.activity_date BETWEEN p_from AND p_to
                            AND date_trunc(v_bucket, a.activity_date::timestamp)::date = b.b),
        'lessons_completed', (SELECT count(*) FROM done
                          WHERE done.d BETWEEN p_from AND p_to
                            AND date_trunc(v_bucket, done.d::timestamp)::date = b.b),
        'new_users', (SELECT count(*) FROM learners l
                          WHERE (l.created_at AT TIME ZONE v_tz)::date BETWEEN p_from AND p_to
                            AND date_trunc(v_bucket, ((l.created_at AT TIME ZONE v_tz)::date)::timestamp)::date = b.b)
      ) ORDER BY b.b) FROM buckets b), '[]'::jsonb),
    'totals', jsonb_build_object(
      'active_users', (SELECT count(DISTINCT user_id) FROM act WHERE activity_date BETWEEN p_from AND p_to),
      'prev_active_users', (SELECT count(DISTINCT user_id) FROM act WHERE activity_date BETWEEN v_prev_from AND v_prev_to),
      'active_seconds', (SELECT coalesce(sum(active_seconds), 0) FROM act WHERE activity_date BETWEEN p_from AND p_to),
      'prev_active_seconds', (SELECT coalesce(sum(active_seconds), 0) FROM act WHERE activity_date BETWEEN v_prev_from AND v_prev_to),
      'lessons_completed', (SELECT count(*) FROM done WHERE d BETWEEN p_from AND p_to),
      'prev_lessons_completed', (SELECT count(*) FROM done WHERE d BETWEEN v_prev_from AND v_prev_to),
      'new_users', (SELECT count(*) FROM learners WHERE (created_at AT TIME ZONE v_tz)::date BETWEEN p_from AND p_to),
      'prev_new_users', (SELECT count(*) FROM learners WHERE (created_at AT TIME ZONE v_tz)::date BETWEEN v_prev_from AND v_prev_to))
  ) INTO v_result;
  RETURN v_result;
END;
$$;

-- Popularity is reported on separate axes (learners, time, lessons) instead
-- of a single blended score.
CREATE OR REPLACE FUNCTION public.admin_subject_popularity(p_from date, p_to date)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_tz constant text := 'Asia/Tashkent';
  v_span int;
  v_prev_from date;
  v_prev_to date;
  v_result jsonb;
BEGIN
  PERFORM bilimyol_private.require_permission('analytics.view');
  IF p_from IS NULL OR p_to IS NULL OR p_from > p_to OR p_to - p_from > 731 THEN
    RAISE EXCEPTION 'invalid_input:range' USING ERRCODE = '22023';
  END IF;
  v_span := p_to - p_from + 1;
  v_prev_to := p_from - 1;
  v_prev_from := p_from - v_span;

  WITH learners AS (
    SELECT id FROM public.profiles WHERE role = 'student'
  ), sess AS (
    SELECT ls.course_id, ls.user_id, ls.active_seconds, (ls.started_at AT TIME ZONE v_tz)::date AS d
    FROM public.learning_sessions ls JOIN learners l ON l.id = ls.user_id
    WHERE ls.active_seconds > 0
      AND ls.started_at >= (v_prev_from::timestamp AT TIME ZONE v_tz)
      AND ls.started_at < ((p_to + 1)::timestamp AT TIME ZONE v_tz)
  ), cur AS (
    SELECT course_id, count(DISTINCT user_id) AS learners, sum(active_seconds) AS secs
    FROM sess WHERE d BETWEEN p_from AND p_to GROUP BY course_id
  ), prev AS (
    SELECT course_id, count(DISTINCT user_id) AS learners, sum(active_seconds) AS secs
    FROM sess WHERE d BETWEEN v_prev_from AND v_prev_to GROUP BY course_id
  ), done AS (
    SELECT lp.course_id,
      count(*) FILTER (WHERE (lp.completed_at AT TIME ZONE v_tz)::date BETWEEN p_from AND p_to) AS cur_n,
      count(*) FILTER (WHERE (lp.completed_at AT TIME ZONE v_tz)::date BETWEEN v_prev_from AND v_prev_to) AS prev_n
    FROM public.lesson_progress lp JOIN learners l ON l.id = lp.user_id
    WHERE lp.status = 'completed'
      AND lp.completed_at >= (v_prev_from::timestamp AT TIME ZONE v_tz)
      AND lp.completed_at < ((p_to + 1)::timestamp AT TIME ZONE v_tz)
    GROUP BY lp.course_id
  ), enrolled AS (
    SELECT x.course_id, count(DISTINCT x.user_id) AS n
    FROM (
      SELECT lpf.selected_course_id AS course_id, lpf.user_id FROM public.learner_profiles lpf
      WHERE lpf.selected_course_id IS NOT NULL
      UNION
      SELECT lp.course_id, lp.user_id FROM public.lesson_progress lp
    ) x JOIN learners l ON l.id = x.user_id
    GROUP BY x.course_id
  )
  SELECT jsonb_build_object('from', p_from, 'to', p_to, 'prev_from', v_prev_from, 'prev_to', v_prev_to,
    'subjects', coalesce(jsonb_agg(jsonb_build_object(
      'course_id', c.id, 'title', c.title, 'subject', c.subject, 'is_active', c.is_active,
      'learners', coalesce(cur.learners, 0),
      'active_seconds', coalesce(cur.secs, 0),
      'lessons_completed', coalesce(done.cur_n, 0),
      'enrolled', coalesce(enrolled.n, 0),
      'prev_learners', coalesce(prev.learners, 0),
      'prev_active_seconds', coalesce(prev.secs, 0),
      'prev_lessons_completed', coalesce(done.prev_n, 0)
    ) ORDER BY coalesce(cur.secs, 0) DESC, coalesce(cur.learners, 0) DESC, c.title), '[]'::jsonb))
  INTO v_result
  FROM public.courses c
  LEFT JOIN cur ON cur.course_id = c.id
  LEFT JOIN prev ON prev.course_id = c.id
  LEFT JOIN done ON done.course_id = c.id
  LEFT JOIN enrolled ON enrolled.course_id = c.id;
  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_today_activity()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_tz constant text := 'Asia/Tashkent';
  v_today date := (now() AT TIME ZONE 'Asia/Tashkent')::date;
  v_start timestamptz := (v_today::timestamp AT TIME ZONE 'Asia/Tashkent');
  v_result jsonb;
BEGIN
  PERFORM bilimyol_private.require_permission('dashboard.view');
  WITH started AS (
    SELECT DISTINCT ON (ls.user_id, ls.lesson_id) ls.user_id, ls.lesson_id, ls.course_id, ls.started_at
    FROM public.learning_sessions ls
    JOIN public.profiles p ON p.id = ls.user_id AND p.role = 'student'
    WHERE ls.lesson_id IS NOT NULL AND ls.started_at >= v_start
    ORDER BY ls.user_id, ls.lesson_id, ls.started_at
  ), completed AS (
    SELECT lp.user_id, lp.lesson_id, lp.course_id, lp.completed_at
    FROM public.lesson_progress lp
    JOIN public.profiles p ON p.id = lp.user_id AND p.role = 'student'
    WHERE lp.status = 'completed' AND lp.completed_at >= v_start
  ), events AS (
    SELECT 'signup'::text AS type, p.created_at AS at, p.id AS user_id, NULL::text AS ref_title
    FROM public.profiles p WHERE p.role = 'student' AND p.created_at >= v_start
    UNION ALL
    SELECT 'lesson_started', s.started_at, s.user_id,
      coalesce((SELECT l.title FROM public.lessons l WHERE l.id = s.lesson_id),
               (SELECT g.title FROM public.generated_lessons g WHERE g.id = s.lesson_id), s.lesson_id)
    FROM started s
    UNION ALL
    SELECT 'lesson_completed', c.completed_at, c.user_id,
      coalesce((SELECT l.title FROM public.lessons l WHERE l.id = c.lesson_id),
               (SELECT g.title FROM public.generated_lessons g WHERE g.id = c.lesson_id), c.lesson_id)
    FROM completed c
    UNION ALL
    SELECT 'group_created', g.created_at, g.created_by, g.name
    FROM public.learning_groups g WHERE g.created_at >= v_start
    UNION ALL
    SELECT 'assignment_created', a.created_at, a.created_by, a.title
    FROM public.group_assignments a WHERE a.created_at >= v_start
    UNION ALL
    SELECT 'broadcast_sent', b.created_at, b.created_by, b.title
    FROM public.admin_broadcasts b WHERE b.created_at >= v_start
  )
  SELECT jsonb_build_object(
    'date', v_today,
    'timezone', v_tz,
    'generated_at', now(),
    'counts', jsonb_build_object(
      'signups', (SELECT count(*) FROM public.profiles WHERE role = 'student' AND created_at >= v_start),
      'lessons_started', (SELECT count(*) FROM started),
      'lessons_completed', (SELECT count(*) FROM completed),
      'groups_created', (SELECT count(*) FROM public.learning_groups WHERE created_at >= v_start),
      'assignments_created', (SELECT count(*) FROM public.group_assignments WHERE created_at >= v_start),
      'broadcasts_sent', (SELECT count(*) FROM public.admin_broadcasts WHERE created_at >= v_start),
      'subscriptions', NULL),
    'subscriptions_available', false,
    'events', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'type', e.type, 'at', e.at, 'title', e.ref_title,
        'user', CASE WHEN p.id IS NULL THEN NULL ELSE jsonb_build_object(
          'id', p.id, 'username', p.username, 'name', coalesce(nullif(p.display_name, ''), p.first_name),
          'avatar_url', p.avatar_url) END
      ) ORDER BY e.at DESC)
      FROM (SELECT * FROM events ORDER BY at DESC LIMIT 25) e
      LEFT JOIN public.profiles p ON p.id = e.user_id), '[]'::jsonb)
  ) INTO v_result;
  RETURN v_result;
END;
$$;

-- ============================================================================
-- 11. USER MANAGEMENT
-- ============================================================================

CREATE OR REPLACE FUNCTION public.admin_list_users(
  p_search text DEFAULT NULL,
  p_role text DEFAULT NULL,
  p_status text DEFAULT NULL,
  p_course text DEFAULT NULL,
  p_activity text DEFAULT NULL,
  p_joined_from date DEFAULT NULL,
  p_joined_to date DEFAULT NULL,
  p_sort text DEFAULT 'created_at',
  p_desc boolean DEFAULT true,
  p_limit int DEFAULT 25,
  p_offset int DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_tz constant text := 'Asia/Tashkent';
  v_today date := (now() AT TIME ZONE 'Asia/Tashkent')::date;
  v_limit int := least(greatest(coalesce(p_limit, 25), 1), 100);
  v_offset int := greatest(coalesce(p_offset, 0), 0);
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_pattern text;
  v_username_only boolean := false;
  v_show_email boolean := public.admin_has_permission('users.view_email');
  v_sort text := CASE WHEN p_sort IN ('created_at', 'last_active', 'name', 'username', 'progress') THEN p_sort ELSE 'created_at' END;
  v_desc boolean := coalesce(p_desc, true);
  v_result jsonb;
BEGIN
  PERFORM bilimyol_private.require_permission('users.view');
  IF v_search IS NOT NULL THEN
    IF left(v_search, 1) = '@' THEN
      v_username_only := true;
      v_search := substr(v_search, 2);
    END IF;
    v_pattern := '%' || replace(replace(replace(lower(v_search), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  END IF;

  WITH enriched AS (
    SELECT p.id, p.first_name, p.last_name, p.display_name, p.username, p.email, p.avatar_url,
      p.role, p.account_status, p.created_at,
      greatest(hb.last_hb, u.last_sign_in_at) AS last_active_at,
      coalesce(lp.done, 0) AS lessons_completed,
      coalesce(lp.avg_progress, 0) AS avg_progress,
      coalesce(d.secs30, 0) AS active_seconds_30d,
      (SELECT coalesce(array_agg(DISTINCT x), '{}') FROM unnest(coalesce(lp.courses, '{}') || lpf.selected_course_id) x
         WHERE x IS NOT NULL) AS course_ids
    FROM public.profiles p
    LEFT JOIN auth.users u ON u.id = p.id
    LEFT JOIN public.learner_profiles lpf ON lpf.user_id = p.id
    LEFT JOIN LATERAL (
      SELECT max(ls.last_heartbeat_at) AS last_hb FROM public.learning_sessions ls WHERE ls.user_id = p.id
    ) hb ON true
    LEFT JOIN LATERAL (
      SELECT count(*) FILTER (WHERE x.status = 'completed') AS done,
             round(avg(x.progress_percent))::int AS avg_progress,
             array_agg(DISTINCT x.course_id) AS courses
      FROM public.lesson_progress x WHERE x.user_id = p.id
    ) lp ON true
    LEFT JOIN LATERAL (
      SELECT sum(s.active_seconds) AS secs30 FROM public.daily_learning_stats s
      WHERE s.user_id = p.id AND s.activity_date >= v_today - 29
    ) d ON true
    WHERE (p_role IS NULL OR p.role = p_role)
      AND (p_status IS NULL OR p.account_status = p_status)
      AND (p_joined_from IS NULL OR (p.created_at AT TIME ZONE v_tz)::date >= p_joined_from)
      AND (p_joined_to IS NULL OR (p.created_at AT TIME ZONE v_tz)::date <= p_joined_to)
      AND (v_pattern IS NULL OR lower(p.username) LIKE v_pattern
        OR (NOT v_username_only AND (
          lower(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')) LIKE v_pattern
          OR lower(coalesce(p.display_name, '')) LIKE v_pattern
          OR (v_show_email AND lower(coalesce(p.email, '')) LIKE v_pattern))))
  ), filtered AS (
    SELECT * FROM enriched e
    WHERE (p_course IS NULL OR p_course = ANY (e.course_ids))
      AND (p_activity IS NULL
        OR (p_activity = 'active_today' AND (e.last_active_at AT TIME ZONE v_tz)::date = v_today)
        OR (p_activity = 'active_7d' AND e.last_active_at >= now() - interval '7 days')
        OR (p_activity = 'inactive_30d' AND (e.last_active_at IS NULL OR e.last_active_at < now() - interval '30 days'))
        OR (p_activity = 'never' AND e.lessons_completed = 0 AND e.active_seconds_30d = 0
            AND NOT EXISTS (SELECT 1 FROM public.learning_sessions ls WHERE ls.user_id = e.id)))
  ), ranked AS (
    SELECT filtered.*, row_number() OVER (ORDER BY
      CASE WHEN v_sort = 'created_at' AND v_desc THEN created_at END DESC NULLS LAST,
      CASE WHEN v_sort = 'created_at' AND NOT v_desc THEN created_at END ASC NULLS LAST,
      CASE WHEN v_sort = 'last_active' AND v_desc THEN last_active_at END DESC NULLS LAST,
      CASE WHEN v_sort = 'last_active' AND NOT v_desc THEN last_active_at END ASC NULLS LAST,
      CASE WHEN v_sort = 'name' AND v_desc THEN lower(coalesce(display_name, first_name)) END DESC,
      CASE WHEN v_sort = 'name' AND NOT v_desc THEN lower(coalesce(display_name, first_name)) END ASC,
      CASE WHEN v_sort = 'username' AND v_desc THEN username END DESC,
      CASE WHEN v_sort = 'username' AND NOT v_desc THEN username END ASC,
      CASE WHEN v_sort = 'progress' AND v_desc THEN lessons_completed END DESC,
      CASE WHEN v_sort = 'progress' AND NOT v_desc THEN lessons_completed END ASC,
      id) AS ord
    FROM filtered
  ), page AS (
    SELECT * FROM ranked WHERE ord > v_offset AND ord <= v_offset + v_limit
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM filtered),
    'limit', v_limit,
    'offset', v_offset,
    'rows', coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id', pg.id, 'first_name', pg.first_name, 'last_name', pg.last_name,
      'display_name', pg.display_name, 'username', pg.username,
      'email', CASE WHEN v_show_email THEN pg.email END,
      'avatar_url', pg.avatar_url, 'role', pg.role, 'account_status', pg.account_status,
      'created_at', pg.created_at, 'last_active_at', pg.last_active_at,
      'lessons_completed', pg.lessons_completed, 'avg_progress', pg.avg_progress,
      'active_seconds_30d', pg.active_seconds_30d,
      'courses', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'subject', c.subject)
                                            ORDER BY c.title), '[]'::jsonb)
                  FROM public.courses c WHERE c.id = ANY (pg.course_ids))
    ) ORDER BY pg.ord) FROM page pg), '[]'::jsonb)
  ) INTO v_result;
  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_user_detail(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_tz constant text := 'Asia/Tashkent';
  v_today date := (now() AT TIME ZONE 'Asia/Tashkent')::date;
  v_show_email boolean := public.admin_has_permission('users.view_email');
  v_profile public.profiles;
  v_result jsonb;
BEGIN
  PERFORM bilimyol_private.require_permission('users.view');
  SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;

  SELECT jsonb_build_object(
    'profile', jsonb_build_object(
      'id', v_profile.id, 'first_name', v_profile.first_name, 'last_name', v_profile.last_name,
      'display_name', v_profile.display_name, 'username', v_profile.username,
      'email', CASE WHEN v_show_email THEN v_profile.email END,
      'avatar_url', v_profile.avatar_url, 'role', v_profile.role,
      'account_status', v_profile.account_status, 'status_reason', v_profile.status_reason,
      'status_changed_at', v_profile.status_changed_at, 'created_at', v_profile.created_at,
      'last_sign_in_at', (SELECT u.last_sign_in_at FROM auth.users u WHERE u.id = p_user_id),
      'last_heartbeat_at', (SELECT max(ls.last_heartbeat_at) FROM public.learning_sessions ls WHERE ls.user_id = p_user_id)),
    'learner', (SELECT jsonb_build_object('selected_course_id', l.selected_course_id, 'goal', l.goal,
                  'daily_minutes', l.daily_minutes, 'initial_level', l.initial_level)
                FROM public.learner_profiles l WHERE l.user_id = p_user_id),
    'gamification', (SELECT jsonb_build_object('xp', g.xp, 'streak_days', g.streak_days,
                       'last_activity_date', g.last_activity_date)
                     FROM public.gamification_profiles g WHERE g.user_id = p_user_id),
    'courses', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'course_id', c.id, 'title', c.title, 'subject', c.subject,
        'lessons_completed', (SELECT count(*) FROM public.lesson_progress lp
                              WHERE lp.user_id = p_user_id AND lp.course_id = c.id AND lp.status = 'completed'),
        'lessons_started', (SELECT count(*) FROM public.lesson_progress lp
                            WHERE lp.user_id = p_user_id AND lp.course_id = c.id),
        'lessons_published', (SELECT count(*) FROM public.lessons ls
                              WHERE ls.course_id = c.id AND ls.is_published AND NOT ls.is_archived),
        'active_seconds', (SELECT coalesce(sum(s.active_seconds), 0) FROM public.learning_sessions s
                           WHERE s.user_id = p_user_id AND s.course_id = c.id),
        'last_activity_at', (SELECT max(s.last_heartbeat_at) FROM public.learning_sessions s
                             WHERE s.user_id = p_user_id AND s.course_id = c.id)
      ) ORDER BY c.title)
      FROM public.courses c
      WHERE EXISTS (SELECT 1 FROM public.lesson_progress lp WHERE lp.user_id = p_user_id AND lp.course_id = c.id)
         OR EXISTS (SELECT 1 FROM public.learning_sessions s WHERE s.user_id = p_user_id AND s.course_id = c.id)
         OR EXISTS (SELECT 1 FROM public.learner_profiles l WHERE l.user_id = p_user_id AND l.selected_course_id = c.id)
    ), '[]'::jsonb),
    'activity_14d', (
      SELECT jsonb_agg(jsonb_build_object(
        'date', g::date,
        'active_seconds', coalesce(s.active_seconds, 0),
        'questions_answered', coalesce(s.questions_answered, 0),
        'lessons_completed', coalesce(s.lessons_completed, 0)) ORDER BY g)
      FROM generate_series(v_today - 13, v_today, interval '1 day') g
      LEFT JOIN public.daily_learning_stats s ON s.user_id = p_user_id AND s.activity_date = g::date),
    'totals', jsonb_build_object(
      'active_seconds', (SELECT coalesce(sum(s.active_seconds), 0) FROM public.daily_learning_stats s WHERE s.user_id = p_user_id),
      'active_days', (SELECT count(*) FROM public.daily_learning_stats s WHERE s.user_id = p_user_id AND s.active_seconds > 0),
      'questions_answered', (SELECT coalesce(sum(s.questions_answered), 0) FROM public.daily_learning_stats s WHERE s.user_id = p_user_id),
      'correct_answers', (SELECT coalesce(sum(s.correct_answers), 0) FROM public.daily_learning_stats s WHERE s.user_id = p_user_id),
      'sessions', (SELECT count(*) FROM public.learning_sessions s WHERE s.user_id = p_user_id AND s.active_seconds > 0)),
    'groups', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'kind', g.kind,
               'organization', o.name, 'joined_at', gm.created_at) ORDER BY g.name)
      FROM public.group_members gm JOIN public.learning_groups g ON g.id = gm.group_id
      LEFT JOIN public.organizations o ON o.id = g.organization_id
      WHERE gm.user_id = p_user_id), '[]'::jsonb),
    'recent_sessions', coalesce((
      SELECT jsonb_agg(x ORDER BY x->>'started_at' DESC) FROM (
        SELECT jsonb_build_object('id', s.id, 'course_id', s.course_id, 'lesson_id', s.lesson_id,
                 'started_at', s.started_at, 'last_heartbeat_at', s.last_heartbeat_at,
                 'active_seconds', s.active_seconds, 'platform', s.platform) AS x
        FROM public.learning_sessions s WHERE s.user_id = p_user_id
        ORDER BY s.started_at DESC LIMIT 10) q), '[]'::jsonb),
    'audit', CASE WHEN public.admin_has_permission('audit.view') THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object('action', a.action, 'at', a.created_at, 'details', a.details,
               'actor', (SELECT ap.username FROM public.profiles ap WHERE ap.id = a.actor_id)) ORDER BY a.created_at DESC)
      FROM (SELECT * FROM public.admin_audit_log WHERE target_type = 'user' AND target_id = p_user_id::text
            ORDER BY created_at DESC LIMIT 20) a), '[]'::jsonb) END
  ) INTO v_result;
  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_user_status(p_user_id uuid, p_status text, p_reason text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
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
  PERFORM bilimyol_private.log_admin('user.status', 'user', p_user_id::text,
    jsonb_build_object('status', p_status, 'reason', v_reason));
  RETURN jsonb_build_object('success', true, 'user_id', p_user_id, 'account_status', p_status);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_username(p_user_id uuid, p_username text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_old text;
  v_new text;
BEGIN
  PERFORM bilimyol_private.require_permission('users.manage');
  SELECT username INTO v_old FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;
  IF nullif(btrim(coalesce(p_username, '')), '') IS NULL THEN
    RAISE EXCEPTION 'username_invalid' USING ERRCODE = '23514';
  END IF;
  PERFORM set_config('bilimyol.admin_username_change', 'true', true);
  UPDATE public.profiles SET username = p_username, updated_at = now()
    WHERE id = p_user_id RETURNING username INTO v_new;
  PERFORM set_config('bilimyol.admin_username_change', 'false', true);
  IF v_new IS DISTINCT FROM v_old THEN
    PERFORM bilimyol_private.log_admin('user.username', 'user', p_user_id::text,
      jsonb_build_object('from', v_old, 'to', v_new));
  END IF;
  RETURN jsonb_build_object('success', true, 'user_id', p_user_id, 'username', v_new);
END;
$$;

-- Same signature/return shape as before; accepts the expanded role set and
-- enforces the super-admin boundary and last-super-admin protection.
CREATE OR REPLACE FUNCTION public.admin_update_user_role(p_user_id uuid, p_new_role text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text := lower(btrim(coalesce(p_new_role, '')));
  v_target_role text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.admin_has_permission('roles.assign') THEN
    RETURN jsonb_build_object('success', false, 'code', 'forbidden',
      'message', 'Ruxsat etilmagan: rolni faqat administrator özgartira oladi.');
  END IF;
  IF v_role NOT IN ('student', 'teacher', 'moderator', 'admin', 'super_admin') THEN
    RETURN jsonb_build_object('success', false, 'code', 'invalid_role', 'message', 'Noto‘g‘ri rol.');
  END IF;
  IF p_user_id = auth.uid() THEN
    RETURN jsonb_build_object('success', false, 'code', 'self_change',
      'message', 'Öz rolingizni özgartira olmaysiz.');
  END IF;
  SELECT role INTO v_target_role FROM public.profiles WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'code', 'not_found', 'message', 'Foydalanuvchi topilmadi.');
  END IF;
  IF (v_role IN ('admin', 'super_admin') OR v_target_role IN ('admin', 'super_admin'))
     AND NOT public.admin_has_permission('roles.assign_admin') THEN
    RETURN jsonb_build_object('success', false, 'code', 'super_admin_only',
      'message', 'Administrator rollarini faqat Super Admin boshqaradi.');
  END IF;
  IF v_target_role = 'super_admin' AND v_role <> 'super_admin'
     AND (SELECT count(*) FROM public.profiles WHERE role = 'super_admin' AND account_status = 'active') <= 1 THEN
    RETURN jsonb_build_object('success', false, 'code', 'last_super_admin',
      'message', 'Oxirgi Super Admin rolini olib bölmaydi.');
  END IF;

  PERFORM set_config('bilimyol.authorized_role_change', 'true', true);
  UPDATE public.profiles SET role = v_role, updated_at = now() WHERE id = p_user_id;
  PERFORM set_config('bilimyol.authorized_role_change', 'false', true);

  IF v_role = 'teacher' THEN
    INSERT INTO public.teacher_permissions (teacher_id, granted_by)
    VALUES (p_user_id, auth.uid()) ON CONFLICT (teacher_id) DO NOTHING;
  END IF;

  PERFORM bilimyol_private.log_admin('user.role', 'user', p_user_id::text,
    jsonb_build_object('from', v_target_role, 'to', v_role));
  RETURN jsonb_build_object('success', true, 'user_id', p_user_id, 'role', v_role,
    'message', 'Foydalanuvchi roli yangilandi.');
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_list_audit_log(p_limit int DEFAULT 50, p_offset int DEFAULT 0, p_action text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_limit int := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_offset int := greatest(coalesce(p_offset, 0), 0);
  v_action text := nullif(btrim(coalesce(p_action, '')), '');
BEGIN
  PERFORM bilimyol_private.require_permission('audit.view');
  RETURN jsonb_build_object(
    'total', (SELECT count(*) FROM public.admin_audit_log a WHERE v_action IS NULL OR a.action LIKE v_action || '%'),
    'rows', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', a.id, 'action', a.action, 'target_type', a.target_type, 'target_id', a.target_id,
        'details', a.details, 'created_at', a.created_at, 'actor_role', a.actor_role,
        'actor', CASE WHEN p.id IS NULL THEN NULL ELSE jsonb_build_object('id', p.id, 'username', p.username,
                   'name', coalesce(nullif(p.display_name, ''), p.first_name)) END
      ) ORDER BY a.created_at DESC, a.id DESC)
      FROM (SELECT * FROM public.admin_audit_log x WHERE v_action IS NULL OR x.action LIKE v_action || '%'
            ORDER BY x.created_at DESC, x.id DESC LIMIT v_limit OFFSET v_offset) a
      LEFT JOIN public.profiles p ON p.id = a.actor_id), '[]'::jsonb));
END;
$$;

-- ============================================================================
-- 12. B2B RPCs
-- ============================================================================

CREATE OR REPLACE FUNCTION public.admin_list_organizations(p_search text DEFAULT NULL, p_status text DEFAULT 'active')
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_search text := nullif(lower(btrim(coalesce(p_search, ''))), '');
BEGIN
  PERFORM bilimyol_private.require_permission('groups.view');
  RETURN coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'id', o.id, 'name', o.name, 'kind', o.kind, 'region', o.region, 'address', o.address,
      'contact_name', o.contact_name, 'contact_phone', o.contact_phone, 'contact_email', o.contact_email,
      'status', o.status, 'created_at', o.created_at,
      'groups', (SELECT count(*) FROM public.learning_groups g WHERE g.organization_id = o.id AND g.status = 'active'),
      'students', (SELECT count(DISTINCT x.user_id) FROM (
          SELECT gm.user_id FROM public.group_members gm JOIN public.learning_groups g ON g.id = gm.group_id
          WHERE g.organization_id = o.id
          UNION SELECT om.user_id FROM public.organization_members om
          WHERE om.organization_id = o.id AND om.member_role = 'student') x),
      'teachers', (SELECT count(DISTINCT x.teacher_id) FROM (
          SELECT ta.teacher_id FROM public.teacher_assignments ta JOIN public.learning_groups g ON g.id = ta.group_id
          WHERE g.organization_id = o.id
          UNION SELECT om.user_id FROM public.organization_members om
          WHERE om.organization_id = o.id AND om.member_role = 'teacher') x)
    ) ORDER BY o.name)
    FROM public.organizations o
    WHERE (p_status IS NULL OR o.status = p_status)
      AND (v_search IS NULL OR lower(o.name) LIKE '%' || v_search || '%'
           OR lower(coalesce(o.region, '')) LIKE '%' || v_search || '%')
  ), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_save_organization(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_id uuid := nullif(p_payload->>'id', '')::uuid;
  v_name text := btrim(coalesce(p_payload->>'name', ''));
  v_kind text := coalesce(nullif(p_payload->>'kind', ''), 'school');
  v_status text := coalesce(nullif(p_payload->>'status', ''), 'active');
  v_email text := nullif(btrim(coalesce(p_payload->>'contact_email', '')), '');
BEGIN
  PERFORM bilimyol_private.require_permission('orgs.manage');
  IF char_length(v_name) NOT BETWEEN 2 AND 120 THEN
    RAISE EXCEPTION 'invalid_input:name' USING ERRCODE = '22023';
  END IF;
  IF v_kind NOT IN ('school', 'learning_center', 'university', 'company', 'other') THEN
    RAISE EXCEPTION 'invalid_input:kind' USING ERRCODE = '22023';
  END IF;
  IF v_status NOT IN ('active', 'archived') THEN
    RAISE EXCEPTION 'invalid_input:status' USING ERRCODE = '22023';
  END IF;
  IF v_email IS NOT NULL AND v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'invalid_input:contact_email' USING ERRCODE = '22023';
  END IF;
  BEGIN
    IF v_id IS NULL THEN
      INSERT INTO public.organizations (name, kind, region, address, contact_name, contact_phone, contact_email, status, created_by)
      VALUES (v_name, v_kind, nullif(btrim(p_payload->>'region'), ''), nullif(btrim(p_payload->>'address'), ''),
              nullif(btrim(p_payload->>'contact_name'), ''), nullif(btrim(p_payload->>'contact_phone'), ''),
              v_email, v_status, auth.uid())
      RETURNING id INTO v_id;
      PERFORM bilimyol_private.log_admin('org.create', 'organization', v_id::text, jsonb_build_object('name', v_name));
    ELSE
      UPDATE public.organizations SET
        name = v_name, kind = v_kind,
        region = nullif(btrim(p_payload->>'region'), ''), address = nullif(btrim(p_payload->>'address'), ''),
        contact_name = nullif(btrim(p_payload->>'contact_name'), ''),
        contact_phone = nullif(btrim(p_payload->>'contact_phone'), ''),
        contact_email = v_email, status = v_status, updated_at = now()
      WHERE id = v_id;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
      END IF;
      PERFORM bilimyol_private.log_admin('org.update', 'organization', v_id::text, jsonb_build_object('name', v_name, 'status', v_status));
    END IF;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'duplicate_name' USING ERRCODE = '23505';
  WHEN check_violation THEN
    RAISE EXCEPTION 'invalid_input:organization' USING ERRCODE = '22023';
  END;
  RETURN jsonb_build_object('success', true, 'id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_list_groups(p_org uuid DEFAULT NULL, p_search text DEFAULT NULL, p_status text DEFAULT 'active')
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_all boolean := public.admin_has_permission('groups.view');
  v_search text := nullif(lower(btrim(coalesce(p_search, ''))), '');
BEGIN
  IF auth.uid() IS NULL OR (NOT v_all AND coalesce(public.current_app_role(), '') <> 'teacher') THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'id', g.id, 'name', g.name, 'kind', g.kind, 'grade', g.grade, 'description', g.description,
      'status', g.status, 'created_at', g.created_at,
      'organization', CASE WHEN o.id IS NULL THEN NULL ELSE jsonb_build_object('id', o.id, 'name', o.name) END,
      'course', CASE WHEN c.id IS NULL THEN NULL ELSE jsonb_build_object('id', c.id, 'title', c.title) END,
      'students', (SELECT count(*) FROM public.group_members gm WHERE gm.group_id = g.id),
      'active_students_7d', (SELECT count(DISTINCT s.user_id) FROM public.group_members gm
          JOIN public.daily_learning_stats s ON s.user_id = gm.user_id
          WHERE gm.group_id = g.id AND s.activity_date >= (now() AT TIME ZONE 'Asia/Tashkent')::date - 6
            AND (s.active_seconds > 0 OR s.questions_answered > 0 OR s.lessons_completed > 0)),
      'assignments', (SELECT count(*) FROM public.group_assignments a WHERE a.group_id = g.id AND a.status = 'active'),
      'teachers', coalesce((SELECT jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username,
            'name', coalesce(nullif(p.display_name, ''), p.first_name), 'avatar_url', p.avatar_url) ORDER BY p.first_name)
          FROM public.teacher_assignments ta JOIN public.profiles p ON p.id = ta.teacher_id
          WHERE ta.group_id = g.id), '[]'::jsonb)
    ) ORDER BY g.created_at DESC)
    FROM public.learning_groups g
    LEFT JOIN public.organizations o ON o.id = g.organization_id
    LEFT JOIN public.courses c ON c.id = g.course_id
    WHERE (v_all OR EXISTS (SELECT 1 FROM public.teacher_assignments ta WHERE ta.group_id = g.id AND ta.teacher_id = auth.uid()))
      AND (p_org IS NULL OR g.organization_id = p_org)
      AND (p_status IS NULL OR g.status = p_status)
      AND (v_search IS NULL OR lower(g.name) LIKE '%' || v_search || '%')
  ), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_save_group(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_id uuid := nullif(p_payload->>'id', '')::uuid;
  v_name text := btrim(coalesce(p_payload->>'name', ''));
  v_kind text := coalesce(nullif(p_payload->>'kind', ''), 'group');
  v_grade text := nullif(btrim(coalesce(p_payload->>'grade', '')), '');
  v_course text := nullif(p_payload->>'course_id', '');
  v_org uuid := nullif(p_payload->>'organization_id', '')::uuid;
  v_desc text := nullif(btrim(coalesce(p_payload->>'description', '')), '');
  v_status text := coalesce(nullif(p_payload->>'status', ''), 'active');
  v_manager boolean := public.admin_has_permission('groups.manage');
  v_teacher_org uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF char_length(v_name) NOT BETWEEN 2 AND 80 THEN
    RAISE EXCEPTION 'invalid_input:name' USING ERRCODE = '22023';
  END IF;
  IF v_kind NOT IN ('class', 'group') THEN
    RAISE EXCEPTION 'invalid_input:kind' USING ERRCODE = '22023';
  END IF;
  IF v_status NOT IN ('active', 'archived') THEN
    RAISE EXCEPTION 'invalid_input:status' USING ERRCODE = '22023';
  END IF;
  IF v_grade IS NOT NULL AND char_length(v_grade) > 20 THEN
    RAISE EXCEPTION 'invalid_input:grade' USING ERRCODE = '22023';
  END IF;
  IF v_desc IS NOT NULL AND char_length(v_desc) > 500 THEN
    RAISE EXCEPTION 'invalid_input:description' USING ERRCODE = '22023';
  END IF;
  IF v_course IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.courses WHERE id = v_course) THEN
    RAISE EXCEPTION 'invalid_input:course_id' USING ERRCODE = '22023';
  END IF;

  IF v_id IS NULL THEN
    IF NOT v_manager THEN
      IF coalesce(public.current_app_role(), '') <> 'teacher' OR NOT EXISTS (
        SELECT 1 FROM public.teacher_permissions WHERE teacher_id = auth.uid() AND can_create_groups) THEN
        RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
      END IF;
      SELECT organization_id INTO v_teacher_org FROM public.teacher_permissions WHERE teacher_id = auth.uid();
      v_org := v_teacher_org;
    END IF;
    IF v_org IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = v_org AND status = 'active') THEN
      RAISE EXCEPTION 'invalid_input:organization_id' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.learning_groups (organization_id, name, kind, grade, course_id, description, status, created_by)
    VALUES (v_org, v_name, v_kind, v_grade, v_course, v_desc, v_status, auth.uid())
    RETURNING id INTO v_id;
    IF NOT v_manager THEN
      INSERT INTO public.teacher_assignments (group_id, teacher_id, assigned_by) VALUES (v_id, auth.uid(), auth.uid());
    END IF;
    PERFORM bilimyol_private.log_admin('group.create', 'group', v_id::text,
      jsonb_build_object('name', v_name, 'organization_id', v_org));
  ELSE
    IF NOT bilimyol_private.can_manage_group(v_id, 'edit') THEN
      RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
    END IF;
    IF NOT v_manager THEN
      SELECT organization_id INTO v_org FROM public.learning_groups WHERE id = v_id;
    ELSIF v_org IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = v_org) THEN
      RAISE EXCEPTION 'invalid_input:organization_id' USING ERRCODE = '22023';
    END IF;
    UPDATE public.learning_groups SET
      organization_id = v_org, name = v_name, kind = v_kind, grade = v_grade, course_id = v_course,
      description = v_desc, status = v_status, updated_at = now()
    WHERE id = v_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
    END IF;
    PERFORM bilimyol_private.log_admin('group.update', 'group', v_id::text,
      jsonb_build_object('name', v_name, 'status', v_status));
  END IF;
  RETURN jsonb_build_object('success', true, 'id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_assign_teacher(p_group uuid, p_teacher uuid, p_assign boolean DEFAULT true)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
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
    PERFORM bilimyol_private.log_admin('group.teacher_assign', 'group', p_group::text, jsonb_build_object('teacher_id', p_teacher));
  ELSE
    DELETE FROM public.teacher_assignments WHERE group_id = p_group AND teacher_id = p_teacher;
    PERFORM bilimyol_private.log_admin('group.teacher_unassign', 'group', p_group::text, jsonb_build_object('teacher_id', p_teacher));
  END IF;
  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.teacher_find_student(p_username text)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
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

CREATE OR REPLACE FUNCTION public.admin_add_group_students(p_group uuid, p_user_ids uuid[])
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_org uuid;
  v_status text;
  v_added int;
  v_requested int := coalesce(cardinality(p_user_ids), 0);
BEGIN
  IF auth.uid() IS NULL OR NOT bilimyol_private.can_manage_group(p_group, 'students') THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF v_requested = 0 OR v_requested > 500 THEN
    RAISE EXCEPTION 'invalid_input:user_ids' USING ERRCODE = '22023';
  END IF;
  SELECT organization_id, status INTO v_org, v_status FROM public.learning_groups WHERE id = p_group;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_status <> 'active' THEN
    RAISE EXCEPTION 'group_archived' USING ERRCODE = '22023';
  END IF;
  WITH ins AS (
    INSERT INTO public.group_members (group_id, user_id, added_by)
    SELECT p_group, p.id, auth.uid() FROM public.profiles p
    WHERE p.id = ANY (p_user_ids) AND p.role = 'student' AND p.account_status = 'active'
    ON CONFLICT DO NOTHING
    RETURNING user_id
  )
  SELECT count(*) INTO v_added FROM ins;
  IF v_org IS NOT NULL THEN
    INSERT INTO public.organization_members (organization_id, user_id, member_role, added_by)
    SELECT v_org, gm.user_id, 'student', auth.uid() FROM public.group_members gm
    WHERE gm.group_id = p_group AND gm.user_id = ANY (p_user_ids)
    ON CONFLICT DO NOTHING;
  END IF;
  PERFORM bilimyol_private.log_admin('group.students_add', 'group', p_group::text,
    jsonb_build_object('requested', v_requested, 'added', v_added));
  RETURN jsonb_build_object('success', true, 'added', v_added, 'skipped', v_requested - v_added);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_remove_group_student(p_group uuid, p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT bilimyol_private.can_manage_group(p_group, 'students') THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.group_members WHERE group_id = p_group AND user_id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;
  PERFORM bilimyol_private.log_admin('group.student_remove', 'group', p_group::text, jsonb_build_object('user_id', p_user_id));
  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_group_detail(p_group uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_tz constant text := 'Asia/Tashkent';
  v_today date := (now() AT TIME ZONE 'Asia/Tashkent')::date;
  v_result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT bilimyol_private.can_view_group(p_group) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  SELECT jsonb_build_object(
    'group', jsonb_build_object('id', g.id, 'name', g.name, 'kind', g.kind, 'grade', g.grade,
      'description', g.description, 'status', g.status, 'created_at', g.created_at,
      'organization', CASE WHEN o.id IS NULL THEN NULL ELSE jsonb_build_object('id', o.id, 'name', o.name) END,
      'course', CASE WHEN c.id IS NULL THEN NULL ELSE jsonb_build_object('id', c.id, 'title', c.title) END),
    'permissions', jsonb_build_object(
      'edit', bilimyol_private.can_manage_group(g.id, 'edit'),
      'students', bilimyol_private.can_manage_group(g.id, 'students'),
      'assignments', bilimyol_private.can_manage_group(g.id, 'assignments'),
      'teachers', public.admin_has_permission('groups.manage')),
    'teachers', coalesce((SELECT jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username,
          'name', coalesce(nullif(p.display_name, ''), p.first_name), 'avatar_url', p.avatar_url) ORDER BY p.first_name)
        FROM public.teacher_assignments ta JOIN public.profiles p ON p.id = ta.teacher_id WHERE ta.group_id = g.id), '[]'::jsonb),
    'members', coalesce((SELECT jsonb_agg(jsonb_build_object(
          'id', p.id, 'username', p.username, 'name', coalesce(nullif(p.display_name, ''), p.first_name),
          'avatar_url', p.avatar_url, 'account_status', p.account_status, 'joined_at', gm.created_at,
          'last_active_at', (SELECT max(ls.last_heartbeat_at) FROM public.learning_sessions ls WHERE ls.user_id = p.id),
          'lessons_completed', (SELECT count(*) FROM public.lesson_progress lp WHERE lp.user_id = p.id AND lp.status = 'completed'
                                 AND (g.course_id IS NULL OR lp.course_id = g.course_id)),
          'active_seconds_7d', (SELECT coalesce(sum(s.active_seconds), 0) FROM public.daily_learning_stats s
                                 WHERE s.user_id = p.id AND s.activity_date >= v_today - 6),
          'active_seconds_30d', (SELECT coalesce(sum(s.active_seconds), 0) FROM public.daily_learning_stats s
                                 WHERE s.user_id = p.id AND s.activity_date >= v_today - 29),
          'accuracy', (SELECT CASE WHEN sum(s.questions_answered) > 0
                         THEN round(100.0 * sum(s.correct_answers) / sum(s.questions_answered)) END
                       FROM public.daily_learning_stats s WHERE s.user_id = p.id AND s.activity_date >= v_today - 29)
        ) ORDER BY p.first_name, p.username)
        FROM public.group_members gm JOIN public.profiles p ON p.id = gm.user_id WHERE gm.group_id = g.id), '[]'::jsonb),
    'assignments', coalesce((SELECT jsonb_agg(jsonb_build_object(
          'id', a.id, 'title', a.title, 'description', a.description, 'due_at', a.due_at, 'status', a.status,
          'created_at', a.created_at, 'lesson_id', a.lesson_id, 'course_id', a.course_id,
          'lesson_title', (SELECT l.title FROM public.lessons l WHERE l.id = a.lesson_id),
          'completed', CASE WHEN a.lesson_id IS NULL THEN NULL ELSE (
            SELECT count(*) FROM public.group_members gm JOIN public.lesson_progress lp
              ON lp.user_id = gm.user_id AND lp.lesson_id = a.lesson_id AND lp.status = 'completed'
            WHERE gm.group_id = g.id) END
        ) ORDER BY a.created_at DESC)
        FROM public.group_assignments a WHERE a.group_id = g.id), '[]'::jsonb),
    'activity_14d', (SELECT jsonb_agg(jsonb_build_object(
          'date', d::date,
          'active_users', (SELECT count(DISTINCT s.user_id) FROM public.group_members gm
              JOIN public.daily_learning_stats s ON s.user_id = gm.user_id
              WHERE gm.group_id = g.id AND s.activity_date = d::date
                AND (s.active_seconds > 0 OR s.questions_answered > 0 OR s.lessons_completed > 0)),
          'active_seconds', (SELECT coalesce(sum(s.active_seconds), 0) FROM public.group_members gm
              JOIN public.daily_learning_stats s ON s.user_id = gm.user_id
              WHERE gm.group_id = g.id AND s.activity_date = d::date)) ORDER BY d)
        FROM generate_series(v_today - 13, v_today, interval '1 day') d)
  ) INTO v_result
  FROM public.learning_groups g
  LEFT JOIN public.organizations o ON o.id = g.organization_id
  LEFT JOIN public.courses c ON c.id = g.course_id
  WHERE g.id = p_group;
  IF v_result IS NULL THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;
  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_list_teachers(p_search text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_search text := nullif(lower(btrim(coalesce(p_search, ''))), '');
  v_show_email boolean := public.admin_has_permission('users.view_email');
BEGIN
  PERFORM bilimyol_private.require_permission('groups.view');
  RETURN coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'id', p.id, 'username', p.username, 'name', coalesce(nullif(p.display_name, ''), p.first_name),
      'first_name', p.first_name, 'last_name', p.last_name,
      'email', CASE WHEN v_show_email THEN p.email END, 'avatar_url', p.avatar_url,
      'account_status', p.account_status, 'created_at', p.created_at,
      'permissions', jsonb_build_object(
        'can_create_groups', coalesce(tp.can_create_groups, false),
        'can_add_students', coalesce(tp.can_add_students, false),
        'can_manage_assignments', coalesce(tp.can_manage_assignments, false),
        'organization_id', tp.organization_id,
        'organization', (SELECT o.name FROM public.organizations o WHERE o.id = tp.organization_id)),
      'groups', (SELECT count(*) FROM public.teacher_assignments ta WHERE ta.teacher_id = p.id),
      'students', (SELECT count(DISTINCT gm.user_id) FROM public.teacher_assignments ta
                   JOIN public.group_members gm ON gm.group_id = ta.group_id WHERE ta.teacher_id = p.id),
      'last_active_at', (SELECT greatest(max(ls.last_heartbeat_at), (SELECT u.last_sign_in_at FROM auth.users u WHERE u.id = p.id))
                         FROM public.learning_sessions ls WHERE ls.user_id = p.id)
    ) ORDER BY p.first_name, p.username)
    FROM public.profiles p
    LEFT JOIN public.teacher_permissions tp ON tp.teacher_id = p.id
    WHERE p.role = 'teacher'
      AND (v_search IS NULL OR lower(p.username) LIKE '%' || v_search || '%'
           OR lower(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')) LIKE '%' || v_search || '%')
  ), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_teacher_permissions(p_teacher uuid, p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_org uuid := nullif(p_payload->>'organization_id', '')::uuid;
BEGIN
  PERFORM bilimyol_private.require_permission('groups.manage');
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_teacher AND role = 'teacher') THEN
    RAISE EXCEPTION 'invalid_input:teacher' USING ERRCODE = '22023';
  END IF;
  IF v_org IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = v_org) THEN
    RAISE EXCEPTION 'invalid_input:organization_id' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.teacher_permissions AS tp
    (teacher_id, can_create_groups, can_add_students, can_manage_assignments, organization_id, granted_by, updated_at)
  VALUES (p_teacher,
    coalesce((p_payload->>'can_create_groups')::boolean, false),
    coalesce((p_payload->>'can_add_students')::boolean, true),
    coalesce((p_payload->>'can_manage_assignments')::boolean, true),
    v_org, auth.uid(), now())
  ON CONFLICT (teacher_id) DO UPDATE SET
    can_create_groups = EXCLUDED.can_create_groups,
    can_add_students = EXCLUDED.can_add_students,
    can_manage_assignments = EXCLUDED.can_manage_assignments,
    organization_id = EXCLUDED.organization_id,
    granted_by = EXCLUDED.granted_by,
    updated_at = now();
  IF v_org IS NOT NULL THEN
    INSERT INTO public.organization_members (organization_id, user_id, member_role, added_by)
    VALUES (v_org, p_teacher, 'teacher', auth.uid()) ON CONFLICT DO NOTHING;
  END IF;
  PERFORM bilimyol_private.log_admin('teacher.permissions', 'user', p_teacher::text, p_payload);
  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_save_assignment(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_id uuid := nullif(p_payload->>'id', '')::uuid;
  v_group uuid := nullif(p_payload->>'group_id', '')::uuid;
  v_title text := btrim(coalesce(p_payload->>'title', ''));
  v_desc text := nullif(btrim(coalesce(p_payload->>'description', '')), '');
  v_lesson text := nullif(p_payload->>'lesson_id', '');
  v_course text := nullif(p_payload->>'course_id', '');
  v_due timestamptz := nullif(p_payload->>'due_at', '')::timestamptz;
  v_status text := coalesce(nullif(p_payload->>'status', ''), 'active');
BEGIN
  IF v_id IS NOT NULL THEN
    SELECT group_id INTO v_group FROM public.group_assignments WHERE id = v_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
    END IF;
  END IF;
  IF v_group IS NULL OR auth.uid() IS NULL OR NOT bilimyol_private.can_manage_group(v_group, 'assignments') THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF char_length(v_title) NOT BETWEEN 2 AND 160 THEN
    RAISE EXCEPTION 'invalid_input:title' USING ERRCODE = '22023';
  END IF;
  IF v_desc IS NOT NULL AND char_length(v_desc) > 2000 THEN
    RAISE EXCEPTION 'invalid_input:description' USING ERRCODE = '22023';
  END IF;
  IF v_status NOT IN ('active', 'archived') THEN
    RAISE EXCEPTION 'invalid_input:status' USING ERRCODE = '22023';
  END IF;
  IF v_lesson IS NOT NULL THEN
    SELECT course_id INTO v_course FROM public.lessons
      WHERE id = v_lesson AND is_published AND NOT is_archived;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'invalid_input:lesson_id' USING ERRCODE = '22023';
    END IF;
  ELSIF v_course IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.courses WHERE id = v_course) THEN
    RAISE EXCEPTION 'invalid_input:course_id' USING ERRCODE = '22023';
  END IF;
  IF v_id IS NULL THEN
    INSERT INTO public.group_assignments (group_id, title, description, course_id, lesson_id, due_at, status, created_by)
    VALUES (v_group, v_title, v_desc, v_course, v_lesson, v_due, v_status, auth.uid())
    RETURNING id INTO v_id;
    PERFORM bilimyol_private.log_admin('assignment.create', 'assignment', v_id::text,
      jsonb_build_object('group_id', v_group, 'title', v_title));
  ELSE
    UPDATE public.group_assignments SET title = v_title, description = v_desc, course_id = v_course,
      lesson_id = v_lesson, due_at = v_due, status = v_status, updated_at = now()
    WHERE id = v_id;
    PERFORM bilimyol_private.log_admin('assignment.update', 'assignment', v_id::text,
      jsonb_build_object('title', v_title, 'status', v_status));
  END IF;
  RETURN jsonb_build_object('success', true, 'id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_list_assignments(p_group uuid DEFAULT NULL, p_status text DEFAULT 'active')
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_all boolean := public.admin_has_permission('groups.view');
BEGIN
  IF auth.uid() IS NULL OR (NOT v_all AND coalesce(public.current_app_role(), '') <> 'teacher') THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'id', a.id, 'title', a.title, 'description', a.description, 'due_at', a.due_at,
      'status', a.status, 'created_at', a.created_at, 'lesson_id', a.lesson_id,
      'group', jsonb_build_object('id', g.id, 'name', g.name),
      'course', CASE WHEN c.id IS NULL THEN NULL ELSE jsonb_build_object('id', c.id, 'title', c.title) END,
      'lesson_title', (SELECT l.title FROM public.lessons l WHERE l.id = a.lesson_id),
      'students', (SELECT count(*) FROM public.group_members gm WHERE gm.group_id = g.id),
      'completed', CASE WHEN a.lesson_id IS NULL THEN NULL ELSE (
        SELECT count(*) FROM public.group_members gm JOIN public.lesson_progress lp
          ON lp.user_id = gm.user_id AND lp.lesson_id = a.lesson_id AND lp.status = 'completed'
        WHERE gm.group_id = g.id) END,
      'created_by', (SELECT p.username FROM public.profiles p WHERE p.id = a.created_by)
    ) ORDER BY a.created_at DESC)
    FROM public.group_assignments a
    JOIN public.learning_groups g ON g.id = a.group_id
    LEFT JOIN public.courses c ON c.id = a.course_id
    WHERE (p_group IS NULL OR a.group_id = p_group)
      AND (p_status IS NULL OR a.status = p_status)
      AND (v_all OR EXISTS (SELECT 1 FROM public.teacher_assignments ta WHERE ta.group_id = g.id AND ta.teacher_id = auth.uid()))
  ), '[]'::jsonb);
END;
$$;

-- ============================================================================
-- 13. NOTIFICATIONS RPCs (set-based fan-out inside the database)
-- ============================================================================

CREATE OR REPLACE FUNCTION bilimyol_private.audience_user_ids(p_type text, p_id uuid)
RETURNS TABLE (user_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT p.id FROM public.profiles p
  WHERE p.account_status = 'active' AND p_type = 'all'
  UNION
  SELECT p.id FROM public.profiles p
  WHERE p.account_status = 'active' AND p_type = 'students' AND p.role = 'student'
  UNION
  SELECT p.id FROM public.profiles p
  WHERE p.account_status = 'active' AND p_type = 'teachers' AND p.role = 'teacher'
  UNION
  SELECT om.user_id FROM public.organization_members om JOIN public.profiles p ON p.id = om.user_id
  WHERE p.account_status = 'active' AND p_type = 'organization' AND om.organization_id = p_id
  UNION
  SELECT gm.user_id FROM public.group_members gm JOIN public.profiles p ON p.id = gm.user_id
  WHERE p.account_status = 'active' AND p_type = 'organization'
    AND gm.group_id IN (SELECT g.id FROM public.learning_groups g WHERE g.organization_id = p_id)
  UNION
  SELECT gm.user_id FROM public.group_members gm JOIN public.profiles p ON p.id = gm.user_id
  WHERE p.account_status = 'active' AND p_type = 'group' AND gm.group_id = p_id
  UNION
  SELECT ta.teacher_id FROM public.teacher_assignments ta JOIN public.profiles p ON p.id = ta.teacher_id
  WHERE p.account_status = 'active' AND p_type = 'group' AND ta.group_id = p_id;
$$;

CREATE OR REPLACE FUNCTION public.admin_audience_size(p_audience_type text, p_audience_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM bilimyol_private.require_permission('notifications.view');
  IF p_audience_type NOT IN ('all', 'students', 'teachers', 'organization', 'group')
     OR ((p_audience_type IN ('organization', 'group')) <> (p_audience_id IS NOT NULL)) THEN
    RAISE EXCEPTION 'invalid_input:audience' USING ERRCODE = '22023';
  END IF;
  RETURN jsonb_build_object('recipients',
    (SELECT count(*) FROM bilimyol_private.audience_user_ids(p_audience_type, p_audience_id)));
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_send_broadcast(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_title text := btrim(coalesce(p_payload->>'title', ''));
  v_body text := btrim(coalesce(p_payload->>'body', ''));
  v_kind text := coalesce(p_payload->>'kind', '');
  v_type text := coalesce(p_payload->>'audience_type', '');
  v_aud uuid := nullif(p_payload->>'audience_id', '')::uuid;
  v_id uuid;
  v_count int;
BEGIN
  PERFORM bilimyol_private.require_permission('notifications.send');
  IF char_length(v_title) NOT BETWEEN 3 AND 120 THEN
    RAISE EXCEPTION 'invalid_input:title' USING ERRCODE = '22023';
  END IF;
  IF char_length(v_body) NOT BETWEEN 1 AND 2000 THEN
    RAISE EXCEPTION 'invalid_input:body' USING ERRCODE = '22023';
  END IF;
  IF v_kind NOT IN ('news', 'announcement', 'course_update', 'system', 'warning') THEN
    RAISE EXCEPTION 'invalid_input:kind' USING ERRCODE = '22023';
  END IF;
  IF v_type NOT IN ('all', 'students', 'teachers', 'organization', 'group')
     OR ((v_type IN ('organization', 'group')) <> (v_aud IS NOT NULL)) THEN
    RAISE EXCEPTION 'invalid_input:audience' USING ERRCODE = '22023';
  END IF;
  IF v_type = 'organization' AND NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = v_aud) THEN
    RAISE EXCEPTION 'invalid_input:audience' USING ERRCODE = '22023';
  END IF;
  IF v_type = 'group' AND NOT EXISTS (SELECT 1 FROM public.learning_groups WHERE id = v_aud) THEN
    RAISE EXCEPTION 'invalid_input:audience' USING ERRCODE = '22023';
  END IF;
  IF (SELECT count(*) FROM public.admin_broadcasts
      WHERE created_by = auth.uid() AND created_at > now() - interval '1 hour') >= 20 THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = '54000';
  END IF;

  INSERT INTO public.admin_broadcasts (title, body, kind, audience_type, audience_id, created_by)
  VALUES (v_title, v_body, v_kind, v_type, v_aud, auth.uid())
  RETURNING id INTO v_id;

  INSERT INTO public.user_notifications (broadcast_id, user_id)
  SELECT v_id, a.user_id FROM bilimyol_private.audience_user_ids(v_type, v_aud) a;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count = 0 THEN
    RAISE EXCEPTION 'empty_audience' USING ERRCODE = '22023';
  END IF;
  UPDATE public.admin_broadcasts SET recipient_count = v_count WHERE id = v_id;

  PERFORM bilimyol_private.log_admin('notification.send', 'broadcast', v_id::text,
    jsonb_build_object('audience_type', v_type, 'audience_id', v_aud, 'recipients', v_count, 'kind', v_kind));
  RETURN jsonb_build_object('success', true, 'id', v_id, 'recipients', v_count);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_list_broadcasts(p_limit int DEFAULT 20, p_offset int DEFAULT 0)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_limit int := least(greatest(coalesce(p_limit, 20), 1), 100);
  v_offset int := greatest(coalesce(p_offset, 0), 0);
BEGIN
  PERFORM bilimyol_private.require_permission('notifications.view');
  RETURN jsonb_build_object(
    'total', (SELECT count(*) FROM public.admin_broadcasts),
    'rows', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', b.id, 'title', b.title, 'body', b.body, 'kind', b.kind,
        'audience_type', b.audience_type, 'audience_id', b.audience_id,
        'audience_name', CASE b.audience_type
          WHEN 'organization' THEN (SELECT o.name FROM public.organizations o WHERE o.id = b.audience_id)
          WHEN 'group' THEN (SELECT g.name FROM public.learning_groups g WHERE g.id = b.audience_id) END,
        'recipients', b.recipient_count,
        'read', (SELECT count(*) FROM public.user_notifications n WHERE n.broadcast_id = b.id AND n.read_at IS NOT NULL),
        'created_at', b.created_at,
        'sender', (SELECT jsonb_build_object('username', p.username, 'name', coalesce(nullif(p.display_name, ''), p.first_name))
                   FROM public.profiles p WHERE p.id = b.created_by)
      ) ORDER BY b.created_at DESC)
      FROM (SELECT * FROM public.admin_broadcasts ORDER BY created_at DESC LIMIT v_limit OFFSET v_offset) b), '[]'::jsonb));
END;
$$;

CREATE OR REPLACE FUNCTION public.my_notifications(p_limit int DEFAULT 20)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_limit int := least(greatest(coalesce(p_limit, 20), 1), 50);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN jsonb_build_object(
    'unread', (SELECT count(*) FROM public.user_notifications WHERE user_id = auth.uid() AND read_at IS NULL),
    'rows', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', n.id, 'title', b.title, 'body', b.body, 'kind', b.kind,
               'created_at', n.created_at, 'read_at', n.read_at) ORDER BY n.created_at DESC, n.id DESC)
      FROM (SELECT * FROM public.user_notifications WHERE user_id = auth.uid()
            ORDER BY created_at DESC, id DESC LIMIT v_limit) n
      JOIN public.admin_broadcasts b ON b.id = n.broadcast_id), '[]'::jsonb));
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_notifications_read(p_ids bigint[] DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_count int;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  UPDATE public.user_notifications SET read_at = now()
  WHERE user_id = auth.uid() AND read_at IS NULL AND (p_ids IS NULL OR id = ANY (p_ids));
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN jsonb_build_object('updated', v_count);
END;
$$;

-- ============================================================================
-- 14. AI TUTOR ANALYTICS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.admin_ai_usage(p_from date, p_to date)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_tz constant text := 'Asia/Tashkent';
BEGIN
  PERFORM bilimyol_private.require_permission('ai.view');
  IF p_from IS NULL OR p_to IS NULL OR p_from > p_to OR p_to - p_from > 366 THEN
    RAISE EXCEPTION 'invalid_input:range' USING ERRCODE = '22023';
  END IF;
  RETURN jsonb_build_object(
    'from', p_from, 'to', p_to,
    'tracking_since', (SELECT min(usage_date) FROM bilimyol_private.tutor_usage_daily),
    'totals', jsonb_build_object(
      'requests', (SELECT coalesce(sum(requests), 0) FROM bilimyol_private.tutor_usage_daily WHERE usage_date BETWEEN p_from AND p_to),
      'chat_requests', (SELECT coalesce(sum(requests), 0) FROM bilimyol_private.tutor_usage_daily WHERE usage_date BETWEEN p_from AND p_to AND NOT lesson),
      'lesson_requests', (SELECT coalesce(sum(requests), 0) FROM bilimyol_private.tutor_usage_daily WHERE usage_date BETWEEN p_from AND p_to AND lesson),
      'learners', (SELECT count(DISTINCT user_id) FROM bilimyol_private.tutor_usage_daily WHERE usage_date BETWEEN p_from AND p_to),
      'generated_lessons', (SELECT count(*) FROM public.generated_lessons
                            WHERE (created_at AT TIME ZONE v_tz)::date BETWEEN p_from AND p_to),
      'generated_lessons_total', (SELECT count(*) FROM public.generated_lessons)),
    'series', (SELECT jsonb_agg(jsonb_build_object(
        'date', d::date,
        'requests', (SELECT coalesce(sum(t.requests), 0) FROM bilimyol_private.tutor_usage_daily t WHERE t.usage_date = d::date),
        'learners', (SELECT count(DISTINCT t.user_id) FROM bilimyol_private.tutor_usage_daily t WHERE t.usage_date = d::date),
        'generated_lessons', (SELECT count(*) FROM public.generated_lessons gl WHERE (gl.created_at AT TIME ZONE v_tz)::date = d::date)
      ) ORDER BY d) FROM generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d),
    'by_model', coalesce((SELECT jsonb_agg(jsonb_build_object('model', m.generation_model, 'count', m.n) ORDER BY m.n DESC)
      FROM (SELECT generation_model, count(*) AS n FROM public.generated_lessons
            WHERE (created_at AT TIME ZONE v_tz)::date BETWEEN p_from AND p_to GROUP BY generation_model) m), '[]'::jsonb),
    'top_learners', coalesce((SELECT jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username,
          'name', coalesce(nullif(p.display_name, ''), p.first_name), 'requests', t.n) ORDER BY t.n DESC)
      FROM (SELECT user_id, sum(requests) AS n FROM bilimyol_private.tutor_usage_daily
            WHERE usage_date BETWEEN p_from AND p_to GROUP BY user_id ORDER BY n DESC LIMIT 5) t
      JOIN public.profiles p ON p.id = t.user_id), '[]'::jsonb)
  );
END;
$$;

-- ============================================================================
-- 15. FUNCTION PRIVILEGES
-- Postgres grants EXECUTE to PUBLIC by default: revoke, then grant only to
-- signed-in users. Every function above re-checks the caller itself.
-- ============================================================================

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.current_app_role()', 'public.is_staff()', 'public.admin_has_permission(text)',
    'public.check_username_available(text)', 'public.is_group_teacher(uuid)', 'public.is_group_student(uuid)',
    'public.is_org_member(uuid)', 'public.admin_session_context()', 'public.admin_dashboard_overview(integer)',
    'public.admin_activity_series(date, date, text)', 'public.admin_subject_popularity(date, date)',
    'public.admin_today_activity()',
    'public.admin_list_users(text, text, text, text, text, date, date, text, boolean, integer, integer)',
    'public.admin_user_detail(uuid)', 'public.admin_set_user_status(uuid, text, text)',
    'public.admin_set_username(uuid, text)', 'public.admin_update_user_role(uuid, text)',
    'public.admin_list_audit_log(integer, integer, text)', 'public.admin_list_organizations(text, text)',
    'public.admin_save_organization(jsonb)', 'public.admin_list_groups(uuid, text, text)',
    'public.admin_save_group(jsonb)', 'public.admin_assign_teacher(uuid, uuid, boolean)',
    'public.teacher_find_student(text)', 'public.admin_add_group_students(uuid, uuid[])',
    'public.admin_remove_group_student(uuid, uuid)', 'public.admin_group_detail(uuid)',
    'public.admin_list_teachers(text)', 'public.admin_set_teacher_permissions(uuid, jsonb)',
    'public.admin_save_assignment(jsonb)', 'public.admin_list_assignments(uuid, text)',
    'public.admin_audience_size(text, uuid)', 'public.admin_send_broadcast(jsonb)',
    'public.admin_list_broadcasts(integer, integer)', 'public.my_notifications(integer)',
    'public.mark_notifications_read(bigint[])', 'public.admin_ai_usage(date, date)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', f);
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

-- Internal helpers stay unreachable from the Data API.
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'bilimyol_private.require_permission(text)',
    'bilimyol_private.log_admin(text, text, text, jsonb)',
    'bilimyol_private.log_content_change()',
    'bilimyol_private.is_reserved_username(text)',
    'bilimyol_private.username_base(text, text, text)',
    'bilimyol_private.next_free_username(text, uuid)',
    'bilimyol_private.can_manage_group(uuid, text)',
    'bilimyol_private.can_view_group(uuid)',
    'bilimyol_private.audience_user_ids(text, uuid)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
END;
$$;

-- Profiles: expose the status columns for reads (already covered by the
-- table-level SELECT grant); they are never client-writable.
REVOKE UPDATE (account_status, status_reason, status_changed_at, role) ON public.profiles FROM authenticated, anon;

COMMIT;
