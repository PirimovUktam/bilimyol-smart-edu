-- Device sessions tracking and self-service session management
-- Lets every signed-in user (student, teacher, admin, super_admin) inspect
-- all active devices/sessions for their own account and sign out other devices.

CREATE TABLE IF NOT EXISTS public.auth_session_activity (
  session_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  client text CHECK (client IN ('web', 'android', 'ios')),
  device_label text CHECK (char_length(device_label) <= 120),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_auth_session_activity_user_id
  ON public.auth_session_activity (user_id);

ALTER TABLE public.auth_session_activity ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.auth_session_activity FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.touch_device_session(
  p_client text DEFAULT NULL,
  p_device_label text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_sid uuid;
  v_client text;
  v_label text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  BEGIN
    v_sid := nullif(auth.jwt()->>'session_id', '')::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RETURN;
  END;

  IF v_sid IS NULL THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM auth.sessions s
    WHERE s.id = v_sid AND s.user_id = v_uid
  ) THEN
    RETURN;
  END IF;

  v_client := CASE WHEN p_client IN ('web', 'android', 'ios') THEN p_client ELSE NULL END;
  v_label := nullif(left(btrim(p_device_label), 120), '');

  INSERT INTO public.auth_session_activity AS t (
    session_id,
    user_id,
    last_seen_at,
    client,
    device_label
  )
  VALUES (v_sid, v_uid, now(), v_client, v_label)
  ON CONFLICT (session_id) DO UPDATE
    SET last_seen_at = now(),
        client = COALESCE(EXCLUDED.client, t.client),
        device_label = COALESCE(EXCLUDED.device_label, t.device_label)
    WHERE t.last_seen_at < now() - interval '60 seconds'
       OR (EXCLUDED.client IS NOT NULL AND t.client IS DISTINCT FROM EXCLUDED.client)
       OR (EXCLUDED.device_label IS NOT NULL AND t.device_label IS DISTINCT FROM EXCLUDED.device_label);

  DELETE FROM public.auth_session_activity a
  WHERE a.user_id = v_uid
    AND NOT EXISTS (
      SELECT 1 FROM auth.sessions s WHERE s.id = a.session_id
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.list_my_device_sessions()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_sid uuid;
  v_result jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RETURN '[]'::jsonb;
  END IF;

  BEGIN
    v_sid := nullif(auth.jwt()->>'session_id', '')::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    v_sid := NULL;
  END;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', r.id,
        'created_at', r.created_at,
        'last_active_at', r.last_active_at,
        'user_agent', r.user_agent,
        'ip', r.ip,
        'client', r.client,
        'device_label', r.device_label,
        'is_current', r.is_current
      )
      ORDER BY r.is_current DESC, r.last_active_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM (
    SELECT
      s.id,
      s.created_at,
      GREATEST(
        a.last_seen_at,
        CASE WHEN s.refreshed_at IS NOT NULL THEN s.refreshed_at AT TIME ZONE 'UTC' ELSE NULL END,
        s.updated_at,
        s.created_at
      ) AS last_active_at,
      s.user_agent,
      host(s.ip) AS ip,
      a.client,
      a.device_label,
      (v_sid IS NOT NULL AND s.id = v_sid) AS is_current
    FROM auth.sessions s
    LEFT JOIN public.auth_session_activity a ON a.session_id = s.id
    WHERE s.user_id = v_uid
      AND (s.not_after IS NULL OR s.not_after > now())
  ) r;

  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_my_device_session(p_session_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_sid uuid;
  v_deleted boolean := false;
BEGIN
  IF v_uid IS NULL OR p_session_id IS NULL THEN
    RETURN false;
  END IF;

  BEGIN
    v_sid := nullif(auth.jwt()->>'session_id', '')::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    v_sid := NULL;
  END;

  IF v_sid IS NOT NULL AND p_session_id = v_sid THEN
    RETURN false;
  END IF;

  DELETE FROM auth.sessions
  WHERE id = p_session_id
    AND user_id = v_uid;

  v_deleted := FOUND;

  IF v_deleted THEN
    DELETE FROM public.auth_session_activity
    WHERE session_id = p_session_id
      AND user_id = v_uid;
  END IF;

  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.touch_device_session(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.touch_device_session(text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.list_my_device_sessions() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_my_device_sessions() TO authenticated;

REVOKE ALL ON FUNCTION public.revoke_my_device_session(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_my_device_session(uuid) TO authenticated;
