#!/usr/bin/env bash
# BilimYo‘l Smart Edu — Disposable Dual-Posture (`cloud_default` & `legacy_grants`)
# + 2x Forward-Migration Re-Run Idempotency Verifier (`FIX-P1-13` & `FIX-P2-24`).
#
# Runs strictly against a loopback PostgreSQL server (`127.0.0.1` / `localhost`).
# Creates two isolated temporary databases (`bilimyol_ci_cloud_default` and
# `bilimyol_ci_legacy_grants`), applies all migrations `1..N`, re-applies all
# post-baseline forward migrations (`20261210010100`..`latest`) a second time
# (`2x` idempotency), executes all SQL regression suites on both postures, and
# drops both temporary databases unconditionally on exit.

set -euo pipefail

admin_db_url="${1:-${DB_URL:-}}"
if [ -z "$admin_db_url" ]; then
  echo "::error::Usage: bash scripts/verify-ci-pg-dual-posture.sh <loopback-postgres-url>"
  exit 1
fi

lower_db="$(printf '%s' "$admin_db_url" | tr '[:upper:]' '[:lower:]')"
loopback_db_re='^postgres(ql)?://([^/@?#]+@)?(127\.0\.0\.1|localhost)(:([0-9]{1,5}))?(/[^?#]*)?(\?[^#]*)?$'
db_host_override_re='[?&]((host|hostaddr|service)=|[^=&]*%[^=&]*=)'

if [[ ! "$lower_db" =~ $loopback_db_re ]]; then
  echo "::error::Refusing to run dual-posture migration verifier against non-loopback DB_URL."
  exit 1
fi
db_port="${BASH_REMATCH[5]:-}"
if [[ "$lower_db" =~ $db_host_override_re ]] || { [[ -n "$db_port" ]] && (( 10#$db_port < 1 || 10#$db_port > 65535 )); }; then
  echo "::error::Refusing to run dual-posture migration verifier against non-loopback DB_URL."
  exit 1
fi

build_db_url() {
  local target_db="$1"
  node -e '
    const u = new URL(process.argv[1]);
    u.pathname = "/" + process.argv[2];
    process.stdout.write(u.toString());
  ' "$admin_db_url" "$target_db"
}

cleanup_temp_dbs() {
  psql "$admin_db_url" -v ON_ERROR_STOP=0 -X -q \
    -c "DROP DATABASE IF EXISTS bilimyol_ci_cloud_default WITH (FORCE);" \
    -c "DROP DATABASE IF EXISTS bilimyol_ci_legacy_grants WITH (FORCE);" >/dev/null 2>&1 || true
}
trap cleanup_temp_dbs EXIT

cleanup_temp_dbs

shopt -s nullglob
migrations=(supabase/migrations/*.sql)
regression_tests=(supabase/tests/*_regression.sql)
if [ -f supabase/tests/retired_relationship_absence.sql ]; then
  regression_tests+=(supabase/tests/retired_relationship_absence.sql)
fi

if [ "${#migrations[@]}" -eq 0 ] || [ "${#regression_tests[@]}" -eq 0 ]; then
  echo "::error::Missing migrations or SQL regression suites."
  exit 1
fi

for posture in cloud_default legacy_grants; do
  db_name="bilimyol_ci_${posture}"
  psql "$admin_db_url" -v ON_ERROR_STOP=1 -X -q -c "CREATE DATABASE ${db_name};"
  psql "$admin_db_url" -v ON_ERROR_STOP=1 -X -q -c "ALTER DATABASE ${db_name} SET search_path TO \"\$user\", public, extensions;"

  target_url="$(build_db_url "$db_name")"
  psql "$target_url" -v ON_ERROR_STOP=1 -X -q -f supabase/tests/support/bootstrap_supabase_shim.sql

  if [ "$posture" = "cloud_default" ]; then
    psql "$target_url" -v ON_ERROR_STOP=1 -X -q \
      -c "ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated, service_role;" \
      -c "ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role;" \
      -c "ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON ROUTINES FROM anon, authenticated, service_role;"
  elif [ "$posture" = "legacy_grants" ]; then
    psql "$target_url" -v ON_ERROR_STOP=1 -X -q \
      -c "ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO postgres, anon, authenticated, service_role;" \
      -c "ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres, anon, authenticated, service_role;" \
      -c "ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON ROUTINES TO postgres, anon, authenticated, service_role;"
  fi

  # pg_cron only allows CREATE EXTENSION inside cron.database_name (normally 'postgres'),
  # never inside disposable temp databases. `supabase start` exercises the real pg_cron/pg_net
  # extensions in 'postgres'; here we install minimal disposable stubs without editing #28.
  can_install_pg_cron="$(psql "$target_url" -v ON_ERROR_STOP=1 -X -q -tA -c "SELECT CASE WHEN EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') AND current_setting('cron.database_name', true) = current_database() THEN 1 ELSE 0 END;")"
  has_pg_net="$(psql "$target_url" -v ON_ERROR_STOP=1 -X -q -tA -c "SELECT count(*) FROM pg_available_extensions WHERE name = 'pg_net';")"
  if [ "$can_install_pg_cron" = "0" ] || [ "$has_pg_net" = "0" ]; then
    psql "$target_url" -v ON_ERROR_STOP=1 -X -q <<'SHIM_EOF'
CREATE SCHEMA IF NOT EXISTS cron;
CREATE SCHEMA IF NOT EXISTS net;
CREATE SCHEMA IF NOT EXISTS vault;
CREATE TABLE IF NOT EXISTS vault.decrypted_secrets (name text PRIMARY KEY, decrypted_secret text);
CREATE OR REPLACE FUNCTION cron.schedule(p_job text, p_sched text, p_cmd text)
RETURNS bigint LANGUAGE sql AS $$ SELECT 1::bigint $$;
CREATE OR REPLACE FUNCTION net.http_post(url text, headers jsonb DEFAULT '{}'::jsonb, body jsonb DEFAULT '{}'::jsonb, timeout_milliseconds int DEFAULT 5000)
RETURNS bigint LANGUAGE sql AS $$ SELECT 1::bigint $$;
SHIM_EOF
  fi

  forward_rerun_count=0
  for mig in "${migrations[@]}"; do
    base_name="$(basename "$mig")"
    if [ "$base_name" = "20261201000100_learning_push.sql" ] && { [ "$can_install_pg_cron" = "0" ] || [ "$has_pg_net" = "0" ]; }; then
      sed -E 's/^CREATE EXTENSION IF NOT EXISTS pg_(cron|net);/-- [disposable pg shim] &/' "$mig" | psql "$target_url" -v ON_ERROR_STOP=1 -X -q
    else
      psql "$target_url" -v ON_ERROR_STOP=1 -X -q -f "$mig"
    fi
    ts_prefix="${base_name:0:14}"
    if [[ "$ts_prefix" =~ ^[0-9]{14}$ ]] && (( 10#$ts_prefix >= 20261210010100 )); then
      if [ "$base_name" = "20261210180100_w6_b2_app_min_supported_build.sql" ]; then
        psql "$target_url" -v ON_ERROR_STOP=1 -X -q \
          -c "UPDATE public.app_client_config SET min_supported_build = 7, recommended_build = 9 WHERE platform = 'android';"
      fi
      # Immediate 2x re-run at this migration's exact point in the forward chain
      psql "$target_url" -v ON_ERROR_STOP=1 -X -q -f "$mig"
      forward_rerun_count=$((forward_rerun_count + 1))
      if [ "$base_name" = "20261210180100_w6_b2_app_min_supported_build.sql" ]; then
        preserved_floor="$(psql "$target_url" -v ON_ERROR_STOP=1 -X -q -tA \
          -c "SELECT min_supported_build || ':' || recommended_build FROM public.app_client_config WHERE platform = 'android';")"
        if [ "$preserved_floor" != "7:9" ]; then
          echo "::error::[${posture}] 2x migration re-run clobbered app_client_config floor (got '${preserved_floor}', expected '7:9')."
          exit 1
        fi
        psql "$target_url" -v ON_ERROR_STOP=1 -X -q \
          -c "UPDATE public.app_client_config SET min_supported_build = 1, recommended_build = 1 WHERE platform = 'android';"
      fi
    fi
  done
  echo "[${posture}] ${#migrations[@]}/${#migrations[@]} migrations applied + ${forward_rerun_count} forward migrations verified 2x-idempotent."

  for suite in "${regression_tests[@]}"; do
    psql "$target_url" -v ON_ERROR_STOP=1 -X -q -f "$suite" >/dev/null
  done
  echo "[${posture}] ${#regression_tests[@]}/${#regression_tests[@]} SQL regression suites PASS."
done

echo "[OK dual-posture-pg] cloud_default + legacy_grants + 2x forward idempotency verified."
