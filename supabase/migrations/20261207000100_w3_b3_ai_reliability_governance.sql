-- ============================================================================
-- BILIMYO'L SMART EDU - WAVE 3 · BATCH W3-B3
-- Migration #40: 20261207000100_w3_b3_ai_reliability_governance.sql
-- Scope:
--   * FIX-P1-29: Atomic server-side AI cost governance & rate limiting:
--       - bilimyol_private.tutor_quota_config (single-row config id=1)
--       - bilimyol_private.tutor_daily_limits (Asia/Tashkent daily user caps)
--       - bilimyol_private.tutor_global_daily_usage (global daily circuit breaker)
--       - bilimyol_private.tutor_active_leases (per-user concurrency guard)
--       - bilimyol_private.ai_tutor_logs token columns (prompt/completion/total)
--       - Preserve 2-arg public.consume_tutor_quota(UUID, BOOLEAN) -> BOOLEAN
--       - Add 4-arg public.consume_tutor_quota(UUID, BOOLEAN, TEXT, TEXT) -> JSONB
--       - Add public.release_tutor_quota_slot(UUID, TEXT, INT, INT, INT) -> JSONB
--       - Preserve 12-arg & add 15-arg public.log_ai_tutor_event(...)
--   * FIX-P2-14: Drop dangling FOR ALL client write policy on
--     public.ai_recommendations while keeping REVOKE ALL from client roles.
-- Forward-only, 2x idempotent, safe on Cloud-Default and Legacy-Grant DBs.
-- ============================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS bilimyol_private;
REVOKE ALL ON SCHEMA bilimyol_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA bilimyol_private TO service_role;

-- ----------------------------------------------------------------------------
-- 1. FIX-P1-29: Governance Configuration & Tracking Tables in bilimyol_private
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bilimyol_private.tutor_quota_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  minute_lesson_limit INTEGER NOT NULL DEFAULT 5 CHECK (minute_lesson_limit > 0),
  minute_general_limit INTEGER NOT NULL DEFAULT 30 CHECK (minute_general_limit > 0),
  daily_lesson_limit INTEGER NOT NULL DEFAULT 10 CHECK (daily_lesson_limit > 0),
  daily_general_limit INTEGER NOT NULL DEFAULT 100 CHECK (daily_general_limit > 0),
  daily_user_token_limit BIGINT NOT NULL DEFAULT 250000 CHECK (daily_user_token_limit > 0),
  daily_global_request_limit INTEGER NOT NULL DEFAULT 10000 CHECK (daily_global_request_limit > 0),
  daily_global_token_limit BIGINT NOT NULL DEFAULT 20000000 CHECK (daily_global_token_limit > 0),
  max_concurrent_per_user INTEGER NOT NULL DEFAULT 3 CHECK (max_concurrent_per_user > 0),
  lease_ttl_seconds INTEGER NOT NULL DEFAULT 30 CHECK (lease_ttl_seconds > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

INSERT INTO bilimyol_private.tutor_quota_config (
  id,
  minute_lesson_limit,
  minute_general_limit,
  daily_lesson_limit,
  daily_general_limit,
  daily_user_token_limit,
  daily_global_request_limit,
  daily_global_token_limit,
  max_concurrent_per_user,
  lease_ttl_seconds
)
VALUES (1, 5, 30, 10, 100, 250000, 10000, 20000000, 3, 30)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE bilimyol_private.tutor_quota_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE bilimyol_private.tutor_quota_config FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE bilimyol_private.tutor_quota_config TO service_role;

CREATE TABLE IF NOT EXISTS bilimyol_private.tutor_daily_limits (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  usage_date DATE NOT NULL,
  lesson_requests INTEGER NOT NULL DEFAULT 0 CHECK (lesson_requests >= 0),
  general_requests INTEGER NOT NULL DEFAULT 0 CHECK (general_requests >= 0),
  total_tokens BIGINT NOT NULL DEFAULT 0 CHECK (total_tokens >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY (user_id, usage_date)
);

ALTER TABLE bilimyol_private.tutor_daily_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE bilimyol_private.tutor_daily_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE bilimyol_private.tutor_daily_limits TO service_role;

CREATE TABLE IF NOT EXISTS bilimyol_private.tutor_global_daily_usage (
  usage_date DATE PRIMARY KEY,
  total_requests INTEGER NOT NULL DEFAULT 0 CHECK (total_requests >= 0),
  total_tokens BIGINT NOT NULL DEFAULT 0 CHECK (total_tokens >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

ALTER TABLE bilimyol_private.tutor_global_daily_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE bilimyol_private.tutor_global_daily_usage FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE bilimyol_private.tutor_global_daily_usage TO service_role;

CREATE TABLE IF NOT EXISTS bilimyol_private.tutor_active_leases (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_id TEXT NOT NULL,
  action TEXT NOT NULL,
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  expires_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (user_id, request_id)
);

CREATE INDEX IF NOT EXISTS idx_tutor_active_leases_expires_at
  ON bilimyol_private.tutor_active_leases (expires_at);

ALTER TABLE bilimyol_private.tutor_active_leases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE bilimyol_private.tutor_active_leases FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE bilimyol_private.tutor_active_leases TO service_role;

ALTER TABLE bilimyol_private.ai_tutor_logs
  ADD COLUMN IF NOT EXISTS prompt_tokens INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS completion_tokens INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_tokens INTEGER NOT NULL DEFAULT 0;

REVOKE ALL ON TABLE bilimyol_private.ai_tutor_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE bilimyol_private.ai_tutor_logs TO service_role;

-- ----------------------------------------------------------------------------
-- 2. FIX-P1-29: Atomic 4-arg & Backward-Compatible 2-arg consume_tutor_quota
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.consume_tutor_quota(
  p_user_id UUID,
  p_lesson BOOLEAN,
  p_action TEXT,
  p_request_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_is_lesson BOOLEAN := COALESCE(p_lesson, false);
  v_now TIMESTAMPTZ := pg_catalog.clock_timestamp();
  v_today DATE := (v_now AT TIME ZONE 'Asia/Tashkent')::date;
  v_next_day_utc TIMESTAMPTZ := ((v_today + 1)::timestamp AT TIME ZONE 'Asia/Tashkent');
  v_minute_expired_at TIMESTAMPTZ := v_now - interval '1 minute';
  v_req_id TEXT := NULLIF(pg_catalog.btrim(p_request_id), '');
  v_action TEXT := COALESCE(
    NULLIF(pg_catalog.left(pg_catalog.btrim(p_action), 64), ''),
    CASE WHEN v_is_lesson THEN 'generate_lesson' ELSE 'askTutor' END
  );

  v_min_lesson_limit INT := 5;
  v_min_general_limit INT := 30;
  v_daily_lesson_limit INT := 10;
  v_daily_general_limit INT := 100;
  v_daily_user_token_limit BIGINT := 250000;
  v_daily_global_req_limit INT := 10000;
  v_daily_global_token_limit BIGINT := 20000000;
  v_max_concurrent INT := 3;
  v_lease_ttl_secs INT := 30;

  v_global_reqs INT := 0;
  v_global_tokens BIGINT := 0;
  v_user_lesson_reqs INT := 0;
  v_user_general_reqs INT := 0;
  v_user_tokens BIGINT := 0;
  v_minute_used INT := 0;
  v_minute_window_start TIMESTAMPTZ := v_now;
  v_minute_limit INT;
  v_daily_used INT;
  v_daily_limit INT;

  v_active_concurrent INT := 0;
  v_min_lease_expires TIMESTAMPTZ;
  v_has_existing_lease BOOLEAN := false;

  v_reset_ts TIMESTAMPTZ;
  v_retry_after INT := 0;
  v_reason TEXT := 'ok';
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Foydalanuvchi identifikatori kerak.' USING ERRCODE = '22023';
  END IF;

  SELECT
    c.minute_lesson_limit,
    c.minute_general_limit,
    c.daily_lesson_limit,
    c.daily_general_limit,
    c.daily_user_token_limit,
    c.daily_global_request_limit,
    c.daily_global_token_limit,
    c.max_concurrent_per_user,
    c.lease_ttl_seconds
  INTO
    v_min_lesson_limit,
    v_min_general_limit,
    v_daily_lesson_limit,
    v_daily_general_limit,
    v_daily_user_token_limit,
    v_daily_global_req_limit,
    v_daily_global_token_limit,
    v_max_concurrent,
    v_lease_ttl_secs
  FROM bilimyol_private.tutor_quota_config c
  WHERE c.id = 1;

  v_minute_limit := CASE WHEN v_is_lesson THEN v_min_lesson_limit ELSE v_min_general_limit END;
  v_daily_limit := CASE WHEN v_is_lesson THEN v_daily_lesson_limit ELSE v_daily_general_limit END;

  -- Strict lock DAG: per-user advisory lock -> global daily row -> user daily row
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('tutor_quota_user:' || p_user_id::TEXT, 0)
  );

  INSERT INTO bilimyol_private.tutor_global_daily_usage (usage_date, total_requests, total_tokens, updated_at)
  VALUES (v_today, 0, 0, v_now)
  ON CONFLICT (usage_date) DO NOTHING;

  SELECT g.total_requests, g.total_tokens
  INTO v_global_reqs, v_global_tokens
  FROM bilimyol_private.tutor_global_daily_usage g
  WHERE g.usage_date = v_today
  FOR UPDATE;

  INSERT INTO bilimyol_private.tutor_daily_limits (
    user_id, usage_date, lesson_requests, general_requests, total_tokens, updated_at
  )
  VALUES (p_user_id, v_today, 0, 0, 0, v_now)
  ON CONFLICT (user_id, usage_date) DO NOTHING;

  SELECT d.lesson_requests, d.general_requests, d.total_tokens
  INTO v_user_lesson_reqs, v_user_general_reqs, v_user_tokens
  FROM bilimyol_private.tutor_daily_limits d
  WHERE d.user_id = p_user_id AND d.usage_date = v_today
  FOR UPDATE;

  v_daily_used := CASE WHEN v_is_lesson THEN v_user_lesson_reqs ELSE v_user_general_reqs END;

  SELECT rl.used, rl.window_started_at
  INTO v_minute_used, v_minute_window_start
  FROM bilimyol_private.tutor_rate_limits rl
  WHERE rl.user_id = p_user_id AND rl.lesson = v_is_lesson
  FOR UPDATE;

  IF NOT FOUND OR v_minute_window_start <= v_minute_expired_at THEN
    v_minute_used := 0;
    v_minute_window_start := v_now;
  END IF;

  -- Purge expired concurrency leases for this user
  DELETE FROM bilimyol_private.tutor_active_leases
  WHERE user_id = p_user_id
    AND expires_at <= v_now;

  SELECT pg_catalog.count(*)::INT, pg_catalog.min(l.expires_at)
  INTO v_active_concurrent, v_min_lease_expires
  FROM bilimyol_private.tutor_active_leases l
  WHERE l.user_id = p_user_id;

  IF v_req_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1
      FROM bilimyol_private.tutor_active_leases l
      WHERE l.user_id = p_user_id AND l.request_id = v_req_id
    )
    INTO v_has_existing_lease;
  END IF;

  -- 1. Concurrency limit check (no quota burned when rejected)
  IF v_req_id IS NOT NULL AND NOT v_has_existing_lease AND v_active_concurrent >= v_max_concurrent THEN
    v_reason := 'concurrency_limit';
    v_reset_ts := COALESCE(v_min_lease_expires, v_now + pg_catalog.make_interval(secs => v_lease_ttl_secs));
    v_retry_after := GREATEST(1, LEAST(v_lease_ttl_secs, pg_catalog.ceil(EXTRACT(EPOCH FROM (v_reset_ts - v_now)))::INT));

    RETURN pg_catalog.jsonb_build_object(
      'allowed', false,
      'reason', v_reason,
      'retry_after_seconds', v_retry_after,
      'reset_at', pg_catalog.to_char(v_reset_ts AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'minute_remaining', GREATEST(0, v_minute_limit - v_minute_used),
      'daily_remaining', GREATEST(0, v_daily_limit - v_daily_used),
      'daily_token_remaining', GREATEST(0::BIGINT, v_daily_user_token_limit - v_user_tokens),
      'global_daily_remaining', GREATEST(0, v_daily_global_req_limit - v_global_reqs),
      'active_concurrent', v_active_concurrent
    );
  END IF;

  -- 2. Global daily request / token circuit breaker
  IF v_global_reqs >= v_daily_global_req_limit OR v_global_tokens >= v_daily_global_token_limit THEN
    v_reason := 'global_daily_budget_exceeded';
    v_reset_ts := v_next_day_utc;
    v_retry_after := GREATEST(1, pg_catalog.ceil(EXTRACT(EPOCH FROM (v_reset_ts - v_now)))::INT);

    RETURN pg_catalog.jsonb_build_object(
      'allowed', false,
      'reason', v_reason,
      'retry_after_seconds', v_retry_after,
      'reset_at', pg_catalog.to_char(v_reset_ts AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'minute_remaining', GREATEST(0, v_minute_limit - v_minute_used),
      'daily_remaining', GREATEST(0, v_daily_limit - v_daily_used),
      'daily_token_remaining', GREATEST(0::BIGINT, v_daily_user_token_limit - v_user_tokens),
      'global_daily_remaining', GREATEST(0, v_daily_global_req_limit - v_global_reqs),
      'active_concurrent', v_active_concurrent
    );
  END IF;

  -- 3. Daily per-user request cap (Asia/Tashkent day)
  IF v_daily_used >= v_daily_limit THEN
    v_reason := 'daily_user_request_limit';
    v_reset_ts := v_next_day_utc;
    v_retry_after := GREATEST(1, pg_catalog.ceil(EXTRACT(EPOCH FROM (v_reset_ts - v_now)))::INT);

    RETURN pg_catalog.jsonb_build_object(
      'allowed', false,
      'reason', v_reason,
      'retry_after_seconds', v_retry_after,
      'reset_at', pg_catalog.to_char(v_reset_ts AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'minute_remaining', GREATEST(0, v_minute_limit - v_minute_used),
      'daily_remaining', 0,
      'daily_token_remaining', GREATEST(0::BIGINT, v_daily_user_token_limit - v_user_tokens),
      'global_daily_remaining', GREATEST(0, v_daily_global_req_limit - v_global_reqs),
      'active_concurrent', v_active_concurrent
    );
  END IF;

  -- 4. Daily per-user token cap
  IF v_user_tokens >= v_daily_user_token_limit THEN
    v_reason := 'daily_user_token_limit';
    v_reset_ts := v_next_day_utc;
    v_retry_after := GREATEST(1, pg_catalog.ceil(EXTRACT(EPOCH FROM (v_reset_ts - v_now)))::INT);

    RETURN pg_catalog.jsonb_build_object(
      'allowed', false,
      'reason', v_reason,
      'retry_after_seconds', v_retry_after,
      'reset_at', pg_catalog.to_char(v_reset_ts AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'minute_remaining', GREATEST(0, v_minute_limit - v_minute_used),
      'daily_remaining', GREATEST(0, v_daily_limit - v_daily_used),
      'daily_token_remaining', 0,
      'global_daily_remaining', GREATEST(0, v_daily_global_req_limit - v_global_reqs),
      'active_concurrent', v_active_concurrent
    );
  END IF;

  -- 5. Per-user 1-minute burst limit
  IF v_minute_used >= v_minute_limit THEN
    v_reason := 'minute_rate_limit';
    v_reset_ts := v_minute_window_start + interval '1 minute';
    v_retry_after := GREATEST(1, pg_catalog.ceil(EXTRACT(EPOCH FROM (v_reset_ts - v_now)))::INT);

    RETURN pg_catalog.jsonb_build_object(
      'allowed', false,
      'reason', v_reason,
      'retry_after_seconds', v_retry_after,
      'reset_at', pg_catalog.to_char(v_reset_ts AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'minute_remaining', 0,
      'daily_remaining', GREATEST(0, v_daily_limit - v_daily_used),
      'daily_token_remaining', GREATEST(0::BIGINT, v_daily_user_token_limit - v_user_tokens),
      'global_daily_remaining', GREATEST(0, v_daily_global_req_limit - v_global_reqs),
      'active_concurrent', v_active_concurrent
    );
  END IF;

  -- All checks passed: commit increments and acquire optional lease
  INSERT INTO bilimyol_private.tutor_rate_limits AS quota (
    user_id, lesson, window_started_at, used
  )
  VALUES (p_user_id, v_is_lesson, v_now, 1)
  ON CONFLICT (user_id, lesson) DO UPDATE SET
    used = CASE
      WHEN quota.window_started_at <= v_minute_expired_at THEN 1
      ELSE quota.used + 1
    END,
    window_started_at = CASE
      WHEN quota.window_started_at <= v_minute_expired_at THEN v_now
      ELSE quota.window_started_at
    END;

  UPDATE bilimyol_private.tutor_daily_limits
  SET
    lesson_requests = lesson_requests + CASE WHEN v_is_lesson THEN 1 ELSE 0 END,
    general_requests = general_requests + CASE WHEN v_is_lesson THEN 0 ELSE 1 END,
    updated_at = v_now
  WHERE user_id = p_user_id AND usage_date = v_today;

  UPDATE bilimyol_private.tutor_global_daily_usage
  SET
    total_requests = total_requests + 1,
    updated_at = v_now
  WHERE usage_date = v_today;

  IF v_req_id IS NOT NULL THEN
    INSERT INTO bilimyol_private.tutor_active_leases (
      user_id, request_id, action, acquired_at, expires_at
    )
    VALUES (
      p_user_id,
      v_req_id,
      v_action,
      v_now,
      v_now + pg_catalog.make_interval(secs => v_lease_ttl_secs)
    )
    ON CONFLICT (user_id, request_id) DO UPDATE SET
      action = EXCLUDED.action,
      expires_at = EXCLUDED.expires_at;

    SELECT pg_catalog.count(*)::INT
    INTO v_active_concurrent
    FROM bilimyol_private.tutor_active_leases l
    WHERE l.user_id = p_user_id;
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'allowed', true,
    'reason', 'ok',
    'retry_after_seconds', 0,
    'reset_at', pg_catalog.to_char(v_next_day_utc AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'minute_remaining', GREATEST(0, v_minute_limit - (v_minute_used + 1)),
    'daily_remaining', GREATEST(0, v_daily_limit - (v_daily_used + 1)),
    'daily_token_remaining', GREATEST(0::BIGINT, v_daily_user_token_limit - v_user_tokens),
    'global_daily_remaining', GREATEST(0, v_daily_global_req_limit - (v_global_reqs + 1)),
    'active_concurrent', v_active_concurrent
  );
END;
$$;

REVOKE ALL ON FUNCTION public.consume_tutor_quota(UUID, BOOLEAN, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_tutor_quota(UUID, BOOLEAN, TEXT, TEXT) TO service_role;

-- Preserve 2-arg signature for backward compatibility (delegates to 4-arg engine)
CREATE OR REPLACE FUNCTION public.consume_tutor_quota(
  p_user_id UUID,
  p_lesson BOOLEAN
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_result JSONB;
BEGIN
  v_result := public.consume_tutor_quota(
    p_user_id,
    p_lesson,
    CASE WHEN COALESCE(p_lesson, false) THEN 'generate_lesson' ELSE 'askTutor' END,
    NULL
  );
  RETURN COALESCE((v_result ->> 'allowed')::BOOLEAN, false);
END;
$$;

REVOKE ALL ON FUNCTION public.consume_tutor_quota(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_tutor_quota(UUID, BOOLEAN) TO service_role;

-- ----------------------------------------------------------------------------
-- 3. FIX-P1-29: Release Concurrency Lease & Record Token Usage
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.release_tutor_quota_slot(
  p_user_id UUID,
  p_request_id TEXT,
  p_prompt_tokens INTEGER,
  p_completion_tokens INTEGER,
  p_total_tokens INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now TIMESTAMPTZ := pg_catalog.clock_timestamp();
  v_today DATE := (v_now AT TIME ZONE 'Asia/Tashkent')::date;
  v_req_id TEXT := NULLIF(pg_catalog.btrim(p_request_id), '');
  v_tokens BIGINT := GREATEST(
    COALESCE(p_total_tokens, 0)::BIGINT,
    COALESCE(p_prompt_tokens, 0)::BIGINT + COALESCE(p_completion_tokens, 0)::BIGINT,
    0::BIGINT
  );
  v_released_count INT := 0;
BEGIN
  IF p_user_id IS NOT NULL THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('tutor_quota_user:' || p_user_id::TEXT, 0)
    );

    IF v_req_id IS NOT NULL THEN
      DELETE FROM bilimyol_private.tutor_active_leases
      WHERE user_id = p_user_id
        AND request_id = v_req_id;
      GET DIAGNOSTICS v_released_count = ROW_COUNT;
    END IF;

    IF v_tokens > 0 THEN
      INSERT INTO bilimyol_private.tutor_daily_limits (
        user_id, usage_date, lesson_requests, general_requests, total_tokens, updated_at
      )
      VALUES (p_user_id, v_today, 0, 0, v_tokens, v_now)
      ON CONFLICT (user_id, usage_date) DO UPDATE SET
        total_tokens = bilimyol_private.tutor_daily_limits.total_tokens + EXCLUDED.total_tokens,
        updated_at = EXCLUDED.updated_at;
    END IF;
  END IF;

  IF v_tokens > 0 THEN
    INSERT INTO bilimyol_private.tutor_global_daily_usage (
      usage_date, total_requests, total_tokens, updated_at
    )
    VALUES (v_today, 0, v_tokens, v_now)
    ON CONFLICT (usage_date) DO UPDATE SET
      total_tokens = bilimyol_private.tutor_global_daily_usage.total_tokens + EXCLUDED.total_tokens,
      updated_at = EXCLUDED.updated_at;
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'released', v_released_count > 0,
    'tokens_recorded', v_tokens,
    'usage_date', v_today
  );
END;
$$;

REVOKE ALL ON FUNCTION public.release_tutor_quota_slot(UUID, TEXT, INTEGER, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_tutor_quota_slot(UUID, TEXT, INTEGER, INTEGER, INTEGER) TO service_role;

-- ----------------------------------------------------------------------------
-- 4. FIX-P1-29: 15-arg log_ai_tutor_event Overload (+ 12-arg Compatibility)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.log_ai_tutor_event(
  p_request_id TEXT,
  p_user_id UUID,
  p_action TEXT,
  p_course_id TEXT,
  p_skill_id TEXT,
  p_provider TEXT,
  p_model TEXT,
  p_is_fallback BOOLEAN,
  p_status_code INTEGER,
  p_latency_ms INTEGER,
  p_error_category TEXT,
  p_attempts INTEGER,
  p_prompt_tokens INTEGER,
  p_completion_tokens INTEGER,
  p_total_tokens INTEGER
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_prompt_tokens INT := GREATEST(0, COALESCE(p_prompt_tokens, 0));
  v_completion_tokens INT := GREATEST(0, COALESCE(p_completion_tokens, 0));
  v_total_tokens INT := GREATEST(
    COALESCE(p_total_tokens, 0),
    v_prompt_tokens + v_completion_tokens,
    0
  );
BEGIN
  INSERT INTO bilimyol_private.ai_tutor_logs (
    request_id,
    user_id,
    action,
    course_id,
    skill_id,
    provider,
    model,
    is_fallback,
    status_code,
    latency_ms,
    error_category,
    attempts,
    prompt_tokens,
    completion_tokens,
    total_tokens
  )
  VALUES (
    pg_catalog.left(COALESCE(NULLIF(pg_catalog.btrim(p_request_id), ''), 'unknown'), 128),
    p_user_id,
    pg_catalog.left(COALESCE(NULLIF(pg_catalog.btrim(p_action), ''), 'unknown'), 64),
    NULLIF(pg_catalog.left(COALESCE(pg_catalog.btrim(p_course_id), ''), 64), ''),
    NULLIF(pg_catalog.left(COALESCE(pg_catalog.btrim(p_skill_id), ''), 64), ''),
    pg_catalog.left(COALESCE(NULLIF(pg_catalog.btrim(p_provider), ''), 'none'), 64),
    pg_catalog.left(COALESCE(NULLIF(pg_catalog.btrim(p_model), ''), 'none'), 128),
    COALESCE(p_is_fallback, false),
    COALESCE(p_status_code, 500),
    GREATEST(0, COALESCE(p_latency_ms, 0)),
    NULLIF(pg_catalog.left(COALESCE(pg_catalog.btrim(p_error_category), ''), 64), ''),
    GREATEST(0, COALESCE(p_attempts, 1)),
    v_prompt_tokens,
    v_completion_tokens,
    v_total_tokens
  );
END;
$$;

REVOKE ALL ON FUNCTION public.log_ai_tutor_event(
  TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER, TEXT, INTEGER, INTEGER, INTEGER, INTEGER
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_ai_tutor_event(
  TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER, TEXT, INTEGER, INTEGER, INTEGER, INTEGER
) TO service_role;

CREATE OR REPLACE FUNCTION public.log_ai_tutor_event(
  p_request_id TEXT,
  p_user_id UUID,
  p_action TEXT,
  p_course_id TEXT,
  p_skill_id TEXT,
  p_provider TEXT,
  p_model TEXT,
  p_is_fallback BOOLEAN,
  p_status_code INTEGER,
  p_latency_ms INTEGER,
  p_error_category TEXT,
  p_attempts INTEGER DEFAULT 1
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.log_ai_tutor_event(
    p_request_id,
    p_user_id,
    p_action,
    p_course_id,
    p_skill_id,
    p_provider,
    p_model,
    p_is_fallback,
    p_status_code,
    p_latency_ms,
    p_error_category,
    p_attempts,
    0,
    0,
    0
  );
END;
$$;

REVOKE ALL ON FUNCTION public.log_ai_tutor_event(
  TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER, TEXT, INTEGER
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_ai_tutor_event(
  TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, INTEGER, INTEGER, TEXT, INTEGER
) TO service_role;

-- ----------------------------------------------------------------------------
-- 5. FIX-P2-14: Remove Dangling FOR ALL Write Policy on public.ai_recommendations
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "User can CRUD own AI recommendations" ON public.ai_recommendations;
DROP POLICY IF EXISTS "User can read own AI recommendations" ON public.ai_recommendations;
CREATE POLICY "User can read own AI recommendations"
  ON public.ai_recommendations
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

REVOKE ALL ON TABLE public.ai_recommendations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ai_recommendations TO service_role;

COMMIT;
