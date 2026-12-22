-- ==============================================================================
-- BILIMYÖL SMART EDU — Professional Support Center (Tickets, Threads & Admin Inbox)
-- Migration: 20261223000000_support_center_tickets.sql
--
-- Forward-only, additive & idempotent.
-- Creates public.support_tickets and public.support_messages with strict RLS,
-- rate-limited learner RPCs, and audited staff inbox RPCs.
-- ==============================================================================

SET lock_timeout = '10s';

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (
    category IN ('technical', 'lesson_content', 'account_access', 'billing', 'suggestion', 'other')
  ),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (
    priority IN ('low', 'normal', 'high', 'urgent')
  ),
  status TEXT NOT NULL DEFAULT 'open' CHECK (
    status IN ('open', 'in_progress', 'answered', 'resolved', 'closed')
  ),
  subject TEXT NOT NULL CHECK (char_length(btrim(subject)) BETWEEN 3 AND 160),
  course_id TEXT NULL,
  lesson_id TEXT NULL,
  platform TEXT NOT NULL DEFAULT 'web' CHECK (
    platform IN ('web', 'android', 'ios', 'desktop', 'other')
  ),
  app_context JSONB NOT NULL DEFAULT '{}'::jsonb,
  user_has_unread BOOLEAN NOT NULL DEFAULT false,
  admin_has_unread BOOLEAN NOT NULL DEFAULT true,
  assigned_admin_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.support_messages (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ticket_id UUID NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('user', 'staff')),
  body TEXT NOT NULL CHECK (char_length(btrim(body)) BETWEEN 2 AND 4000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_user_last_msg
  ON public.support_tickets (user_id, last_message_at DESC);

CREATE INDEX IF NOT EXISTS idx_support_tickets_status_last_msg
  ON public.support_tickets (status, last_message_at DESC);

CREATE INDEX IF NOT EXISTS idx_support_tickets_assigned
  ON public.support_tickets (assigned_admin_id)
  WHERE assigned_admin_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_support_messages_ticket_created
  ON public.support_messages (ticket_id, created_at ASC, id ASC);

CREATE INDEX IF NOT EXISTS idx_support_messages_sender
  ON public.support_messages (sender_id);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.support_tickets FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.support_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.support_tickets TO authenticated;
GRANT SELECT ON TABLE public.support_messages TO authenticated;

DROP POLICY IF EXISTS "Users and staff can view support tickets" ON public.support_tickets;
CREATE POLICY "Users and staff can view support tickets"
  ON public.support_tickets
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_staff());

DROP POLICY IF EXISTS "Users and staff can view support messages" ON public.support_messages;
CREATE POLICY "Users and staff can view support messages"
  ON public.support_messages
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.support_tickets t
      WHERE t.id = support_messages.ticket_id
        AND (t.user_id = (SELECT auth.uid()) OR public.is_staff())
    )
  );

-- ---------------------------------------------------------------------------
-- Learner RPC: Create Support Ticket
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
  v_ctx JSONB := CASE WHEN jsonb_typeof(p_app_context) = 'object' THEN p_app_context ELSE '{}'::jsonb END;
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
        NULLIF(btrim(coalesce(p_course_id, '')), ''),
        NULLIF(btrim(coalesce(p_lesson_id, '')), ''),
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
-- Learner RPC: List Own Support Tickets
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
-- Shared RPC: Get Ticket Thread (Owner or Staff; marks own side read)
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

  SELECT * INTO v_ticket
  FROM public.support_tickets
  WHERE id = p_ticket_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;

  IF v_ticket.user_id <> v_uid AND NOT v_is_staff THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF v_ticket.user_id = v_uid AND v_ticket.user_has_unread THEN
    UPDATE public.support_tickets
    SET user_has_unread = false, updated_at = now()
    WHERE id = p_ticket_id;
    v_ticket.user_has_unread := false;
  ELSIF v_is_staff AND v_ticket.admin_has_unread THEN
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
-- Learner RPC: Reply to Own Support Ticket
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
  WHERE id = p_ticket_id;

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
      last_message_at = now(),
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
-- Staff RPC: List All Support Tickets (Admin Panel Support Inbox)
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
  v_status TEXT := NULLIF(lower(btrim(coalesce(p_status, ''))), '');
  v_category TEXT := NULLIF(lower(btrim(coalesce(p_category, ''))), '');
  v_search TEXT := NULLIF(btrim(coalesce(p_search, '')), '');
  v_limit INT := least(greatest(coalesce(p_limit, 25), 1), 100);
  v_offset INT := greatest(coalesce(p_offset, 0), 0);
  v_can_email BOOLEAN := public.admin_has_permission('users.view_email');
  v_total INT;
  v_counts JSONB;
  v_rows JSONB;
BEGIN
  IF NOT public.is_staff() THEN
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
        v_search IS NULL
        OR t.ticket_code ILIKE '%' || v_search || '%'
        OR t.subject ILIKE '%' || v_search || '%'
        OR coalesce(p.username, '') ILIKE '%' || v_search || '%'
        OR coalesce(p.first_name, '') ILIKE '%' || v_search || '%'
        OR coalesce(p.last_name, '') ILIKE '%' || v_search || '%'
        OR (v_can_email AND coalesce(p.email, '') ILIKE '%' || v_search || '%')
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
-- Staff RPC: Reply to Support Ticket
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
BEGIN
  IF NOT public.is_staff() THEN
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
  WHERE id = p_ticket_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.support_messages (ticket_id, sender_id, sender_role, body)
  VALUES (p_ticket_id, v_uid, 'staff', v_body)
  RETURNING id INTO v_msg_id;

  UPDATE public.support_tickets
  SET status = v_status,
      assigned_admin_id = v_uid,
      user_has_unread = true,
      admin_has_unread = false,
      resolved_at = CASE WHEN v_status IN ('resolved', 'closed') THEN coalesce(resolved_at, now()) ELSE NULL END,
      last_message_at = now(),
      updated_at = now()
  WHERE id = p_ticket_id;

  PERFORM bilimyol_private.log_admin(
    'support.reply',
    'support_ticket',
    p_ticket_id::TEXT,
    jsonb_build_object('ticket_code', v_ticket.ticket_code, 'status', v_status)
  );

  RETURN jsonb_build_object(
    'success', true,
    'message_id', v_msg_id,
    'status', v_status,
    'created_at', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_reply_support_ticket(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reply_support_ticket(UUID, TEXT, TEXT) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Staff RPC: Update Support Ticket Status / Priority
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
BEGIN
  IF NOT public.is_staff() THEN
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
  WHERE id = p_ticket_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.support_tickets
  SET status = v_status,
      priority = coalesce(v_priority, priority),
      assigned_admin_id = coalesce(assigned_admin_id, v_uid),
      admin_has_unread = false,
      resolved_at = CASE WHEN v_status IN ('resolved', 'closed') THEN coalesce(resolved_at, now()) ELSE NULL END,
      updated_at = now()
  WHERE id = p_ticket_id;

  PERFORM bilimyol_private.log_admin(
    'support.status_update',
    'support_ticket',
    p_ticket_id::TEXT,
    jsonb_build_object('ticket_code', v_ticket.ticket_code, 'status', v_status, 'priority', coalesce(v_priority, v_ticket.priority))
  );

  RETURN jsonb_build_object(
    'success', true,
    'status', v_status,
    'priority', coalesce(v_priority, v_ticket.priority)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_support_ticket_status(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_support_ticket_status(UUID, TEXT, TEXT) TO authenticated, service_role;

RESET lock_timeout;

NOTIFY pgrst, 'reload schema';
