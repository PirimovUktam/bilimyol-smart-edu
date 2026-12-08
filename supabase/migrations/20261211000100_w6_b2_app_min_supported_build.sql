-- Wave 6 · Batch W6-B2 (`FIX-P1-54` / `REL10-01`)
-- Forward-only, idempotent migration introducing server-side minimum supported
-- mobile client build configuration (`min_supported_build`) for force-update gating.
--
-- Design invariants:
--   * Strictly forward-only & safe to re-run (`IF NOT EXISTS`, `ON CONFLICT DO NOTHING`
--     so re-running never lowers admin-raised production build floors).
--   * Zero PII: public read-only version metadata (`anon` + `authenticated`) so outdated
--     mobile binaries can check before login even if auth/RPC contracts change.
--   * `FORCE ROW LEVEL SECURITY` with InitPlan-wrapped `(SELECT public.is_admin())`
--     write policies scoped strictly to `authenticated` (`anon` has no execute on `is_admin()`).
--   * Strict HTTPS allowlist on `store_url` (`play.google.com`, `apps.apple.com`,
--     `bilimyol.uz`, `www.bilimyol.uz`, no credentials, no custom port).
--   * `SECURITY DEFINER` RPC `public.get_app_client_config(p_platform TEXT)` pins
--     `search_path = ''`, `lock_timeout = '3s'`, and `statement_timeout = '5s'`.

BEGIN;

CREATE TABLE IF NOT EXISTS public.app_client_config (
  platform TEXT PRIMARY KEY,
  min_supported_build INT NOT NULL DEFAULT 1,
  recommended_build INT NOT NULL DEFAULT 1,
  min_supported_version TEXT NOT NULL DEFAULT '1.0.0',
  store_url TEXT NOT NULL DEFAULT '',
  message_uz TEXT NOT NULL DEFAULT '',
  message_ru TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT app_client_config_platform_check
    CHECK (platform IN ('android', 'ios')),
  CONSTRAINT app_client_config_min_build_check
    CHECK (min_supported_build >= 1),
  CONSTRAINT app_client_config_recommended_build_check
    CHECK (recommended_build >= min_supported_build),
  CONSTRAINT app_client_config_version_check
    CHECK (
      pg_catalog.char_length(min_supported_version) BETWEEN 1 AND 32
      AND min_supported_version ~ '\A[0-9]+(\.[0-9]+){1,2}(-[A-Za-z0-9.-]+)?\Z'
    ),
  CONSTRAINT app_client_config_store_url_check
    CHECK (
      store_url = ''
      OR (
        pg_catalog.char_length(store_url) <= 512
        AND store_url ~ '\Ahttps://(play\.google\.com|apps\.apple\.com|(www\.)?bilimyol\.uz)(/[A-Za-z0-9._~:/?#@!$&''()*+,;=%-]*)?\Z'
      )
    ),
  CONSTRAINT app_client_config_message_uz_len_check
    CHECK (pg_catalog.char_length(message_uz) <= 500),
  CONSTRAINT app_client_config_message_ru_len_check
    CHECK (pg_catalog.char_length(message_ru) <= 500)
);

CREATE OR REPLACE FUNCTION public.touch_app_client_config_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := GREATEST(pg_catalog.clock_timestamp(), OLD.updated_at + interval '1 microsecond');
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.touch_app_client_config_updated_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_app_client_config_updated_at ON public.app_client_config;
CREATE TRIGGER trg_app_client_config_updated_at
  BEFORE UPDATE ON public.app_client_config
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_app_client_config_updated_at();

INSERT INTO public.app_client_config (
  platform,
  min_supported_build,
  recommended_build,
  min_supported_version,
  store_url,
  message_uz,
  message_ru
)
VALUES
  ('android', 1, 1, '1.0.0', '', '', ''),
  ('ios', 1, 1, '1.0.0', '', '', '')
ON CONFLICT (platform) DO NOTHING;

ALTER TABLE public.app_client_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_client_config FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.app_client_config FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.app_client_config TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.app_client_config TO authenticated;
GRANT ALL ON TABLE public.app_client_config TO service_role;

DROP POLICY IF EXISTS "Public can read app client config" ON public.app_client_config;
CREATE POLICY "Public can read app client config"
  ON public.app_client_config
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins can insert app client config" ON public.app_client_config;
CREATE POLICY "Admins can insert app client config"
  ON public.app_client_config
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can update app client config" ON public.app_client_config;
CREATE POLICY "Admins can update app client config"
  ON public.app_client_config
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can delete app client config" ON public.app_client_config;
CREATE POLICY "Admins can delete app client config"
  ON public.app_client_config
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_admin()));

CREATE OR REPLACE FUNCTION public.get_app_client_config(p_platform TEXT)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
SET lock_timeout = '3s'
SET statement_timeout = '5s'
AS $$
  SELECT pg_catalog.jsonb_build_object(
    'platform', c.platform,
    'min_supported_build', c.min_supported_build,
    'recommended_build', c.recommended_build,
    'min_supported_version', c.min_supported_version,
    'store_url', c.store_url,
    'message_uz', c.message_uz,
    'message_ru', c.message_ru,
    'updated_at', c.updated_at
  )
  FROM public.app_client_config c
  WHERE p_platform IS NOT NULL
    AND pg_catalog.char_length(p_platform) <= 32
    AND c.platform = pg_catalog.lower(pg_catalog.btrim(p_platform))
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_app_client_config(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_app_client_config(TEXT) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';

COMMIT;
