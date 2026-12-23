-- ==============================================================================
-- BILIMYÖL SMART EDU — Support Center Hardening & Atomic Notification Sync
-- Migration: 20261223010000_support_center_hardening.sql
--
-- Forward-only, additive & idempotent.
-- Hardens all Support Center RPCs and RLS, enforces app_context size & ID
-- formats, blocks suspended accounts from read/unread mutation, escapes
-- wildcard searches, serializes concurrent admin actions with SELECT FOR UPDATE
-- while preserving assigned_admin_id, and atomically delivers support reply
-- notifications through existing public.user_notifications without polluting
-- admin_broadcasts history.
-- ==============================================================================

SET lock_timeout = '10s';

-- ---------------------------------------------------------------------------
-- 1. Table-level ID format guards on public.support_tickets
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.support_tickets'::regclass
      AND conname = 'support_tickets_course_id_format_check'
  ) THEN
    ALTER TABLE public.support_tickets
      ADD CONSTRAINT support_tickets_course_id_format_check
      CHECK (course_id IS NULL OR course_id ~ '^[A-Za-z0-9_.-]{1,100}$');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.support_tickets'::regclass
      AND conname = 'support_tickets_lesson_id_format_check'
  ) THEN
    ALTER TABLE public.support_tickets
      ADD CONSTRAINT support_tickets_lesson_id_format_check
      CHECK (lesson_id IS NULL OR lesson_id ~ '^[A-Za-z0-9_.-]{1,100}$');
  END IF;
END;
$$;

-- Tighten SELECT RLS so suspended accounts cannot bypass RPCs via PostgREST
DROP POLICY IF EXISTS "Users and staff can view support tickets" ON public.support_tickets;
CREATE POLICY "Users and staff can view support tickets"
  ON public.support_tickets
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles me
      WHERE me.id = (SELECT auth.uid())
        AND me.account_status = 'active'
    )
    AND (user_id = (SELECT auth.uid()) OR public.is_staff())
  );

DROP POLICY IF EXISTS "Users and staff can view support messages" ON public.support_messages;
CREATE POLICY "Users and staff can view support messages"
  ON public.support_messages
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles me
      WHERE me.id = (SELECT auth.uid())
        AND me.account_status = 'active'
    )
    AND EXISTS (
      SELECT 1
      FROM public.support_tickets t
      WHERE t.id = support_messages.ticket_id
        AND (t.user_id = (SELECT auth.uid()) OR public.is_staff())
    )
  );

-- ---------------------------------------------------------------------------
-- 2. Extend public.user_notifications additively for support reply alerts
-- ---------------------------------------------------------------------------
ALTER TABLE public.user_notifications
  ALTER COLUMN broadcast_id DROP NOT NULL;

ALTER TABLE public.user_notifications
  ADD COLUMN IF NOT EXISTS title TEXT NULL,
  ADD COLUMN IF NOT EXISTS body TEXT NULL,
  ADD COLUMN IF NOT EXISTS kind TEXT NULL,
  ADD COLUMN IF NOT EXISTS support_ticket_id UUID NULL
    REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS support_message_id BIGINT NULL
    REFERENCES public.support_messages(id) ON DELETE CASCADE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.user_notifications'::regclass
      AND conname = 'user_notifications_kind_check'
  ) THEN
    ALTER TABLE public.user_notifications
      ADD CONSTRAINT user_notifications_kind_check
      CHECK (
        kind IS NULL OR kind IN (
          'news', 'announcement', 'course_update', 'system', 'warning', 'support_reply'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.user_notifications'::regclass
      AND conname = 'user_notifications_source_check'
  ) THEN
    ALTER TABLE public.user_notifications
      ADD CONSTRAINT user_notifications_source_check
      CHECK (
        (broadcast_id IS NOT NULL AND support_ticket_id IS NULL AND support_message_id IS NULL)
        OR (
          broadcast_id IS NULL
          AND support_ticket_id IS NOT NULL
          AND support_message_id IS NOT NULL
          AND title IS NOT NULL AND char_length(btrim(title)) BETWEEN 1 AND 160
          AND body IS NOT NULL AND char_length(btrim(body)) BETWEEN 1 AND 600
          AND kind = 'support_reply'
        )
      );
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_notifications_unique_support_msg
  ON public.user_notifications (user_id, support_message_id)
  WHERE support_message_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_notifications_one_unread_per_ticket
  ON public.user_notifications (user_id, support_ticket_id)
  WHERE support_ticket_id IS NOT NULL AND read_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_user_notifications_support_ticket
  ON public.user_notifications (support_ticket_id)
  WHERE support_ticket_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_user_notifications_support_message
  ON public.user_notifications (support_message_id)
  WHERE support_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_user_notifications_user_unread
  ON public.user_notifications (user_id, created_at DESC)
  WHERE read_at IS NULL;

-- ---------------------------------------------------------------------------
-- 3. Update my_notifications to return both broadcast & support_reply items
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.my_notifications(p_limit INT DEFAULT 20)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_limit INT := least(greatest(coalesce(p_limit, 20), 1), 50);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'unread', (
      SELECT count(*)::INT
      FROM public.user_notifications
      WHERE user_id = v_uid AND read_at IS NULL
    ),
    'rows', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', n.id,
          'title', coalesce(n.title, b.title),
          'body', coalesce(n.body, b.body),
          'kind', coalesce(n.kind, b.kind),
          'created_at', n.created_at,
          'read_at', n.read_at,
          'support_ticket_id', n.support_ticket_id
        )
        ORDER BY n.created_at DESC, n.id DESC
      )
      FROM (
        SELECT *
        FROM public.user_notifications
        WHERE user_id = v_uid
        ORDER BY created_at DESC, id DESC
        LIMIT v_limit
      ) n
      LEFT JOIN public.admin_broadcasts b ON b.id = n.broadcast_id
      WHERE n.broadcast_id IS NULL OR b.id IS NOT NULL
    ), '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.my_notifications(INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.my_notifications(INT) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Hardened Learner RPC: create_support_ticket
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_support_ticket(
  p_category TEXT,
  p_subject TEXT,
  p_body TEXT,
  p_priority TEXT DEFAULT 'normal',
  p_course_id TEXT DEFAULT NULL,
  p_lesson_id TEXT DEFAULT NULL,
  p_platform TEXT DEFAULT 'web',
  p_app_context JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_category TEXT := lower(btrim(coalesce(p_category, '')));
  v_priority TEXT := lower(btrim(coalesce(p_priority, 'normal')));
  v_platform TEXT := lower(btrim(coalesce(p_platform, 'web')));
  v_subject TEXT := btrim(coalesce(p_subject, ''));
  v_body TEXT := btrim(coalesce(p_body, ''));
  v_course_id TEXT := NULLIF(btrim(coalesce(p_course_id, '')), '');
  v_lesson_id TEXT := NULLIF(btrim(coalesce(p_lesson_id, '')), '');
  v_ctx JSONB;
  v_ticket_id UUID;
  v_code TEXT;
  v_try INT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_uid AND account_status = 'active'
  ) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF NOT bilimyol_private.consume_rpc_rate_limit('create_support_ticket', 8, interval '1 hour') THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = 'P0001';
  END IF;

  IF v_category NOT IN ('technical', 'lesson_content', 'account_access', 'billing', 'suggestion', 'other') THEN
    RAISE EXCEPTION 'invalid_input:category' USING ERRCODE = '22023';
  END IF;

  IF v_priority NOT IN ('low', 'normal', 'high', 'urgent') THEN
    v_priority := 'normal';
  END IF;

  IF v_platform NOT IN ('web', 'android', 'ios', 'desktop', 'other') THEN
    v_platform := 'other';
  END IF;

  IF char_length(v_subject) < 3 OR char_length(v_subject) > 160 THEN
    RAISE EXCEPTION 'invalid_input:subject' USING ERRCODE = '22023';
  END IF;

  IF char_length(v_body) < 5 OR char_length(v_body) > 4000 THEN
    RAISE EXCEPTION 'invalid_input:body' USING ERRCODE = '22023';
  END IF;

  IF v_course_id IS NOT NULL AND (char_length(v_course_id) > 100 OR v_course_id !~ '^[A-Za-z0-9_.-]{1,100}$') THEN
    RAISE EXCEPTION 'invalid_input:course_id' USING ERRCODE = '22023';
  END IF;

  IF v_lesson_id IS NOT NULL AND (char_length(v_lesson_id) > 100 OR v_lesson_id !~ '^[A-Za-z0-9_.-]{1,100}$') THEN
    RAISE EXCEPTION 'invalid_input:lesson_id' USING ERRCODE = '22023';
  END IF;

  IF p_app_context IS NULL THEN
    v_ctx := '{}'::jsonb;
  ELSIF jsonb_typeof(p_app_context) <> 'object' THEN
    RAISE EXCEPTION 'invalid_input:app_context' USING ERRCODE = '22023';
  ELSE
    v_ctx := p_app_context;
  END IF;

  IF octet_length(v_ctx::text) > 4096 THEN
    RAISE EXCEPTION 'invalid_input:app_context_too_large' USING ERRCODE = '22023';
  END IF;

  FOR v_try IN 1..5 LOOP
    v_code := 'SUP-' || upper(substr(replace(gen_random_uuid()::TEXT, '-', ''), 1, 6));
    BEGIN
      INSERT INTO public.support_tickets (
        ticket_code, user_id, category, priority, status, subject,
        course_id, lesson_id, platform, app_context,
        user_has_unread, admin_has_unread, last_message_at
      )
      VALUES (
        v_code, v_uid, v_category, v_priority, 'open', v_subject,
        v_course_id, v_lesson_id,
        v_platform, v_ctx,
        false, true, now()
      )
      RETURNING id INTO v_ticket_id;
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      IF v_try = 5 THEN
        RAISE;
      END IF;
    END;
  END LOOP;

  INSERT INTO public.support_messages (ticket_id, sender_id, sender_role, body)
  VALUES (v_ticket_id, v_uid, 'user', v_body);

  RETURN jsonb_build_object(
    'success', true,
    'id', v_ticket_id,
    'ticket_code', v_code,
    'status', 'open',
    'category', v_category,
    'priority', v_priority,
    'subject', v_subject,
    'created_at', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_support_ticket(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_support_ticket(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. Hardened Learner RPC: list_my_support_tickets (active account required)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.list_my_support_tickets(
  p_limit INT DEFAULT 25,
  p_offset INT DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_limit INT := least(greatest(coalesce(p_limit, 25), 1), 50);
  v_offset INT := greatest(coalesce(p_offset, 0), 0);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_uid AND account_status = 'active'
  ) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'total', (SELECT count(*)::INT FROM public.support_tickets WHERE user_id = v_uid),
    'unread', (SELECT count(*)::INT FROM public.support_tickets WHERE user_id = v_uid AND user_has_unread),
    'rows', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', t.id,
          'ticket_code', t.ticket_code,
          'category', t.category,
          'priority', t.priority,
          'status', t.status,
          'subject', t.subject,
          'course_id', t.course_id,
          'lesson_id', t.lesson_id,
          'platform', t.platform,
          'user_has_unread', t.user_has_unread,
          'last_message_at', t.last_message_at,
          'created_at', t.created_at,
          'resolved_at', t.resolved_at,
          'message_count', coalesce(stats.msg_count, 0),
          'last_message_preview', stats.last_body,
          'last_sender_role', stats.last_role
        )
        ORDER BY t.last_message_at DESC, t.created_at DESC
      )
      FROM (
        SELECT *
        FROM public.support_tickets
        WHERE user_id = v_uid
        ORDER BY last_message_at DESC, created_at DESC
        LIMIT v_limit OFFSET v_offset
      ) t
      LEFT JOIN LATERAL (
        SELECT
          count(*)::INT AS msg_count,
          (ARRAY_AGG(m.body ORDER BY m.created_at DESC, m.id DESC))[1] AS last_body,
          (ARRAY_AGG(m.sender_role ORDER BY m.created_at DESC, m.id DESC))[1] AS last_role
        FROM public.support_messages m
        WHERE m.ticket_id = t.id
      ) stats ON true
    ), '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.list_my_support_tickets(INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_my_support_tickets(INT, INT) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6. Hardened Shared RPC: get_support_ticket_thread (active check + sync read)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_support_ticket_thread(p_ticket_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_is_staff BOOLEAN := public.is_staff();
  v_can_email BOOLEAN := public.admin_has_permission('users.view_email');
  v_ticket public.support_tickets%ROWTYPE;
  v_user JSONB;
  v_messages JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_uid AND account_status = 'active'
  ) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_ticket
  FROM public.support_tickets
  WHERE id = p_ticket_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;

  IF v_ticket.user_id <> v_uid AND NOT v_is_staff THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF v_ticket.user_id = v_uid THEN
    IF v_ticket.user_has_unread THEN
      UPDATE public.support_tickets
      SET user_has_unread = false, updated_at = now()
      WHERE id = p_ticket_id;
      v_ticket.user_has_unread := false;
    END IF;

    UPDATE public.user_notifications
    SET read_at = now()
    WHERE user_id = v_uid
      AND support_ticket_id = p_ticket_id
      AND read_at IS NULL;
  END IF;

  IF v_is_staff AND v_ticket.admin_has_unread THEN
    UPDATE public.support_tickets
    SET admin_has_unread = false, updated_at = now()
    WHERE id = p_ticket_id;
    v_ticket.admin_has_unread := false;
  END IF;

  SELECT jsonb_build_object(
    'id', p.id,
    'name', coalesce(NULLIF(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.display_name, p.username, 'Foydalanuvçi'),
    'username', p.username,
    'email', CASE WHEN v_is_staff AND v_can_email THEN p.email ELSE NULL END,
    'role', p.role,
    'avatar_url', p.avatar_url
  )
  INTO v_user
  FROM public.profiles p
  WHERE p.id = v_ticket.user_id;

  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'id', m.id,
      'ticket_id', m.ticket_id,
      'sender_id', m.sender_id,
      'sender_role', m.sender_role,
      'sender_name', CASE
        WHEN m.sender_role = 'staff' AND NOT v_is_staff THEN 'BilimYöl Yordam'
        ELSE coalesce(NULLIF(btrim(concat_ws(' ', sp.first_name, sp.last_name)), ''), sp.display_name, sp.username, 'Foydalanuvçi')
      END,
      'body', m.body,
      'created_at', m.created_at
    )
    ORDER BY m.created_at ASC, m.id ASC
  ), '[]'::jsonb)
  INTO v_messages
  FROM public.support_messages m
  LEFT JOIN public.profiles sp ON sp.id = m.sender_id
  WHERE m.ticket_id = p_ticket_id;

  RETURN jsonb_build_object(
    'ticket', jsonb_build_object(
      'id', v_ticket.id,
      'ticket_code', v_ticket.ticket_code,
      'category', v_ticket.category,
      'priority', v_ticket.priority,
      'status', v_ticket.status,
      'subject', v_ticket.subject,
      'course_id', v_ticket.course_id,
      'lesson_id', v_ticket.lesson_id,
      'platform', v_ticket.platform,
      'app_context', CASE WHEN v_is_staff THEN v_ticket.app_context ELSE '{}'::jsonb END,
      'assigned_admin_id', CASE WHEN v_is_staff THEN v_ticket.assigned_admin_id ELSE NULL END,
      'user_has_unread', v_ticket.user_has_unread,
      'admin_has_unread', v_ticket.admin_has_unread,
      'last_message_at', v_ticket.last_message_at,
      'resolved_at', v_ticket.resolved_at,
      'created_at', v_ticket.created_at,
      'user', v_user
    ),
    'messages', v_messages
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_support_ticket_thread(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_support_ticket_thread(UUID) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 7. Hardened Learner RPC: reply_my_support_ticket (row lock)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reply_my_support_ticket(
  p_ticket_id UUID,
  p_body TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_body TEXT := btrim(coalesce(p_body, ''));
  v_ticket public.support_tickets%ROWTYPE;
  v_next_status TEXT;
  v_msg_id BIGINT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_uid AND account_status = 'active'
  ) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF NOT bilimyol_private.consume_rpc_rate_limit('reply_support_ticket', 20, interval '10 minutes') THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = 'P0001';
  END IF;

  IF char_length(v_body) < 2 OR char_length(v_body) > 4000 THEN
    RAISE EXCEPTION 'invalid_input:body' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_ticket
  FROM public.support_tickets
  WHERE id = p_ticket_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;

  IF v_ticket.user_id <> v_uid THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF v_ticket.status = 'closed' THEN
    RAISE EXCEPTION 'invalid_input:ticket_closed' USING ERRCODE = '22023';
  END IF;

  v_next_status := CASE
    WHEN v_ticket.status IN ('answered', 'resolved') THEN 'open'
    ELSE v_ticket.status
  END;

  INSERT INTO public.support_messages (ticket_id, sender_id, sender_role, body)
  VALUES (p_ticket_id, v_uid, 'user', v_body)
  RETURNING id INTO v_msg_id;

  UPDATE public.support_tickets
  SET status = v_next_status,
      admin_has_unread = true,
      user_has_unread = false,
      resolved_at = CASE WHEN v_next_status = 'open' THEN NULL ELSE resolved_at END,
      last_message_at = greatest(last_message_at, now()),
      updated_at = now()
  WHERE id = p_ticket_id;

  RETURN jsonb_build_object(
    'success', true,
    'message_id', v_msg_id,
    'status', v_next_status,
    'created_at', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reply_my_support_ticket(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reply_my_support_ticket(UUID, TEXT) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 8. Hardened Staff RPC: admin_list_support_tickets (wildcard escape + active)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_list_support_tickets(
  p_status TEXT DEFAULT NULL,
  p_category TEXT DEFAULT NULL,
  p_search TEXT DEFAULT NULL,
  p_limit INT DEFAULT 25,
  p_offset INT DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_status TEXT := NULLIF(lower(btrim(coalesce(p_status, ''))), '');
  v_category TEXT := NULLIF(lower(btrim(coalesce(p_category, ''))), '');
  v_search TEXT := NULLIF(btrim(coalesce(p_search, '')), '');
  v_search_esc TEXT := CASE
    WHEN v_search IS NULL THEN NULL
    ELSE replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_')
  END;
  v_limit INT := least(greatest(coalesce(p_limit, 25), 1), 100);
  v_offset INT := greatest(coalesce(p_offset, 0), 0);
  v_can_email BOOLEAN := public.admin_has_permission('users.view_email');
  v_total INT;
  v_counts JSONB;
  v_rows JSONB;
BEGIN
  IF v_uid IS NULL OR NOT public.is_staff() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_uid AND account_status = 'active'
  ) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'all', count(*)::INT,
    'open', count(*) FILTER (WHERE status = 'open')::INT,
    'in_progress', count(*) FILTER (WHERE status = 'in_progress')::INT,
    'answered', count(*) FILTER (WHERE status = 'answered')::INT,
    'resolved', count(*) FILTER (WHERE status = 'resolved')::INT,
    'closed', count(*) FILTER (WHERE status = 'closed')::INT,
    'unread', count(*) FILTER (WHERE admin_has_unread AND status <> 'closed')::INT
  )
  INTO v_counts
  FROM public.support_tickets;

  WITH filtered AS (
    SELECT t.*,
           p.first_name, p.last_name, p.display_name, p.username, p.email, p.role AS user_role, p.avatar_url
    FROM public.support_tickets t
    JOIN public.profiles p ON p.id = t.user_id
    WHERE (v_status IS NULL OR t.status = v_status)
      AND (v_category IS NULL OR t.category = v_category)
      AND (
        v_search_esc IS NULL
        OR t.ticket_code ILIKE '%' || v_search_esc || '%' ESCAPE '\'
        OR t.subject ILIKE '%' || v_search_esc || '%' ESCAPE '\'
        OR coalesce(p.username, '') ILIKE '%' || v_search_esc || '%' ESCAPE '\'
        OR coalesce(p.first_name, '') ILIKE '%' || v_search_esc || '%' ESCAPE '\'
        OR coalesce(p.last_name, '') ILIKE '%' || v_search_esc || '%' ESCAPE '\'
        OR (v_can_email AND coalesce(p.email, '') ILIKE '%' || v_search_esc || '%' ESCAPE '\')
      )
  )
  SELECT
    (SELECT count(*)::INT FROM filtered),
    coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', f.id,
          'ticket_code', f.ticket_code,
          'category', f.category,
          'priority', f.priority,
          'status', f.status,
          'subject', f.subject,
          'course_id', f.course_id,
          'lesson_id', f.lesson_id,
          'platform', f.platform,
          'assigned_admin_id', f.assigned_admin_id,
          'admin_has_unread', f.admin_has_unread,
          'user_has_unread', f.user_has_unread,
          'last_message_at', f.last_message_at,
          'created_at', f.created_at,
          'resolved_at', f.resolved_at,
          'message_count', coalesce(stats.msg_count, 0),
          'last_message_preview', stats.last_body,
          'last_sender_role', stats.last_role,
          'user', jsonb_build_object(
            'id', f.user_id,
            'name', coalesce(NULLIF(btrim(concat_ws(' ', f.first_name, f.last_name)), ''), f.display_name, f.username, 'Foydalanuvçi'),
            'username', f.username,
            'email', CASE WHEN v_can_email THEN f.email ELSE NULL END,
            'role', f.user_role,
            'avatar_url', f.avatar_url
          )
        )
        ORDER BY f.admin_has_unread DESC, f.last_message_at DESC, f.created_at DESC
      )
      FROM (
        SELECT * FROM filtered
        ORDER BY admin_has_unread DESC, last_message_at DESC, created_at DESC
        LIMIT v_limit OFFSET v_offset
      ) f
      LEFT JOIN LATERAL (
        SELECT
          count(*)::INT AS msg_count,
          (ARRAY_AGG(m.body ORDER BY m.created_at DESC, m.id DESC))[1] AS last_body,
          (ARRAY_AGG(m.sender_role ORDER BY m.created_at DESC, m.id DESC))[1] AS last_role
        FROM public.support_messages m
        WHERE m.ticket_id = f.id
      ) stats ON true
    ), '[]'::jsonb)
  INTO v_total, v_rows;

  RETURN jsonb_build_object(
    'total', coalesce(v_total, 0),
    'limit', v_limit,
    'offset', v_offset,
    'counts', v_counts,
    'rows', v_rows
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_support_tickets(TEXT, TEXT, TEXT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_support_tickets(TEXT, TEXT, TEXT, INT, INT) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 9. Hardened Staff RPC: admin_reply_support_ticket
--    (FOR UPDATE lock + preserve assigned_admin_id + atomic user_notification)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_reply_support_ticket(
  p_ticket_id UUID,
  p_body TEXT,
  p_status TEXT DEFAULT 'answered'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_body TEXT := btrim(coalesce(p_body, ''));
  v_status TEXT := lower(btrim(coalesce(p_status, 'answered')));
  v_ticket public.support_tickets%ROWTYPE;
  v_msg_id BIGINT;
  v_notification_id BIGINT;
  v_assigned_admin_id UUID;
  v_notif_title TEXT;
  v_notif_body TEXT;
BEGIN
  IF v_uid IS NULL OR NOT public.is_staff() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_uid AND account_status = 'active'
  ) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF char_length(v_body) < 2 OR char_length(v_body) > 4000 THEN
    RAISE EXCEPTION 'invalid_input:body' USING ERRCODE = '22023';
  END IF;

  IF v_status NOT IN ('in_progress', 'answered', 'resolved', 'closed') THEN
    RAISE EXCEPTION 'invalid_input:status' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_ticket
  FROM public.support_tickets
  WHERE id = p_ticket_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;

  v_assigned_admin_id := coalesce(v_ticket.assigned_admin_id, v_uid);

  INSERT INTO public.support_messages (ticket_id, sender_id, sender_role, body)
  VALUES (p_ticket_id, v_uid, 'staff', v_body)
  RETURNING id INTO v_msg_id;

  UPDATE public.support_tickets
  SET status = v_status,
      assigned_admin_id = v_assigned_admin_id,
      user_has_unread = true,
      admin_has_unread = false,
      resolved_at = CASE WHEN v_status IN ('resolved', 'closed') THEN coalesce(resolved_at, now()) ELSE NULL END,
      last_message_at = greatest(last_message_at, now()),
      updated_at = now()
  WHERE id = p_ticket_id;

  -- Atomic notification delivery via existing public.user_notifications.
  -- If an unread alert for the same ticket already exists, refresh it in place
  -- instead of creating duplicates; otherwise insert a new row. Any failure
  -- aborts the whole transaction (including support_messages & support_tickets).
  v_notif_title := left('Yordam javobi · ' || v_ticket.ticket_code, 160);
  v_notif_body := CASE
    WHEN char_length(v_body) > 220 THEN left(v_body, 217) || '...'
    ELSE v_body
  END;

  UPDATE public.user_notifications
  SET title = v_notif_title,
      body = v_notif_body,
      support_message_id = v_msg_id,
      created_at = now()
  WHERE user_id = v_ticket.user_id
    AND support_ticket_id = p_ticket_id
    AND read_at IS NULL
  RETURNING id INTO v_notification_id;

  IF v_notification_id IS NULL THEN
    INSERT INTO public.user_notifications (
      user_id, title, body, kind, support_ticket_id, support_message_id
    )
    VALUES (
      v_ticket.user_id,
      v_notif_title,
      v_notif_body,
      'support_reply',
      p_ticket_id,
      v_msg_id
    )
    RETURNING id INTO v_notification_id;
  END IF;

  PERFORM bilimyol_private.log_admin(
    'support.reply',
    'support_ticket',
    p_ticket_id::TEXT,
    jsonb_build_object(
      'ticket_code', v_ticket.ticket_code,
      'status', v_status,
      'assigned_admin_id', v_assigned_admin_id,
      'notification_id', v_notification_id
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'message_id', v_msg_id,
    'notification_id', v_notification_id,
    'assigned_admin_id', v_assigned_admin_id,
    'status', v_status,
    'created_at', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_reply_support_ticket(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reply_support_ticket(UUID, TEXT, TEXT) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 10. Hardened Staff RPC: admin_update_support_ticket_status (FOR UPDATE lock)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_support_ticket_status(
  p_ticket_id UUID,
  p_status TEXT,
  p_priority TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_status TEXT := lower(btrim(coalesce(p_status, '')));
  v_priority TEXT := NULLIF(lower(btrim(coalesce(p_priority, ''))), '');
  v_ticket public.support_tickets%ROWTYPE;
  v_assigned_admin_id UUID;
BEGIN
  IF v_uid IS NULL OR NOT public.is_staff() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_uid AND account_status = 'active'
  ) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF v_status NOT IN ('open', 'in_progress', 'answered', 'resolved', 'closed') THEN
    RAISE EXCEPTION 'invalid_input:status' USING ERRCODE = '22023';
  END IF;

  IF v_priority IS NOT NULL AND v_priority NOT IN ('low', 'normal', 'high', 'urgent') THEN
    RAISE EXCEPTION 'invalid_input:priority' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_ticket
  FROM public.support_tickets
  WHERE id = p_ticket_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;

  v_assigned_admin_id := coalesce(v_ticket.assigned_admin_id, v_uid);

  UPDATE public.support_tickets
  SET status = v_status,
      priority = coalesce(v_priority, priority),
      assigned_admin_id = v_assigned_admin_id,
      admin_has_unread = false,
      resolved_at = CASE WHEN v_status IN ('resolved', 'closed') THEN coalesce(resolved_at, now()) ELSE NULL END,
      updated_at = now()
  WHERE id = p_ticket_id;

  PERFORM bilimyol_private.log_admin(
    'support.status_update',
    'support_ticket',
    p_ticket_id::TEXT,
    jsonb_build_object(
      'ticket_code', v_ticket.ticket_code,
      'status', v_status,
      'priority', coalesce(v_priority, v_ticket.priority),
      'assigned_admin_id', v_assigned_admin_id
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'status', v_status,
    'priority', coalesce(v_priority, v_ticket.priority),
    'assigned_admin_id', v_assigned_admin_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_support_ticket_status(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_support_ticket_status(UUID, TEXT, TEXT) TO authenticated, service_role;

RESET lock_timeout;

NOTIFY pgrst, 'reload schema';
