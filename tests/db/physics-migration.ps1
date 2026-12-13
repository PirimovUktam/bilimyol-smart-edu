$ErrorActionPreference = 'Stop'
$taskRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$taskScratch = Join-Path ([System.IO.Path]::GetTempPath()) ('bilimyol-physics-full-db-' + [guid]::NewGuid().ToString('N'))
$taskPgBin = Split-Path (Get-Command initdb.exe -ErrorAction Stop).Source
$taskPortProbe = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
$taskPortProbe.Start()
$taskPort = $taskPortProbe.LocalEndpoint.Port
$taskPortProbe.Stop()
New-Item -ItemType Directory -Path $taskScratch | Out-Null
$taskData = Join-Path $taskScratch 'data'
$taskLog = Join-Path $taskScratch 'postgres.log'
$taskPsql = Join-Path $taskPgBin 'psql.exe'
$taskPgCtl = Join-Path $taskPgBin 'pg_ctl.exe'
$taskStarted = $false

function Invoke-TestSql([string]$File) {
  & $taskPsql -X -h 127.0.0.1 -p $taskPort -U postgres -d postgres -v ON_ERROR_STOP=1 -q -f $File
  if ($LASTEXITCODE -ne 0) { throw "SQL failed: $File" }
}

try {
  & (Join-Path $taskPgBin 'initdb.exe') --auth=trust -U postgres --no-locale -E UTF8 -D $taskData *> (Join-Path $taskScratch 'initdb.log')
  if ($LASTEXITCODE -ne 0) { throw "initdb failed; see $taskScratch" }
  $taskServer = Start-Process -FilePath $taskPgCtl -ArgumentList @('-D', "`"$taskData`"", '-l', "`"$taskLog`"", '-o', "`"-h 127.0.0.1 -p $taskPort`"", '-w', 'start') -WindowStyle Hidden -PassThru
  if (-not $taskServer.WaitForExit(20000)) { throw "PostgreSQL startup timed out; see $taskLog" }
  if ($taskServer.ExitCode -ne 0) { throw "PostgreSQL failed to start; see $taskLog" }
  $taskStarted = $true

  # Supabase local disposable bootstrap (roles, auth.users/auth.uid, extensions/pgcrypto, and Windows stubs for Linux-only pg_cron/pg_net)
  $bootstrapSql = @'
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
ALTER DATABASE postgres SET search_path TO public, extensions;
SET search_path TO public, extensions;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_auth_admin') THEN CREATE ROLE supabase_auth_admin NOLOGIN; END IF;
END $$;
GRANT USAGE ON SCHEMA public, extensions TO anon, authenticated, service_role;

CREATE SCHEMA IF NOT EXISTS auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role, supabase_auth_admin;
CREATE TABLE IF NOT EXISTS auth.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb DEFAULT '{}'::jsonb,
  raw_app_meta_data jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON auth.users TO postgres, service_role, supabase_auth_admin;
GRANT SELECT ON auth.users TO authenticated;

CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claim.sub', true), ''),
    (NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid;
$$;
CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claim.role', true), ''),
    (NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'),
    current_user
  );
$$;
CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT COALESCE(NULLIF(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
$$;
GRANT EXECUTE ON FUNCTION auth.uid(), auth.role(), auth.jwt() TO PUBLIC, anon, authenticated, service_role;

CREATE SCHEMA IF NOT EXISTS cron;
CREATE TABLE IF NOT EXISTS cron.job (jobid bigserial PRIMARY KEY, jobname text UNIQUE, schedule text, command text);
CREATE OR REPLACE FUNCTION cron.schedule(p_name text, p_sched text, p_cmd text) RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE v_id bigint;
BEGIN
  INSERT INTO cron.job(jobname, schedule, command) VALUES (p_name, p_sched, p_cmd)
  ON CONFLICT (jobname) DO UPDATE SET schedule = EXCLUDED.schedule, command = EXCLUDED.command
  RETURNING jobid INTO v_id;
  RETURN v_id;
END; $$;
CREATE OR REPLACE FUNCTION cron.unschedule(p_id bigint) RETURNS boolean LANGUAGE sql AS $$ SELECT true; $$;
CREATE OR REPLACE FUNCTION cron.unschedule(p_name text) RETURNS boolean LANGUAGE sql AS $$ SELECT true; $$;

CREATE SCHEMA IF NOT EXISTS net;
CREATE OR REPLACE FUNCTION net.http_post(url text, body jsonb DEFAULT '{}'::jsonb, params jsonb DEFAULT '{}'::jsonb, headers jsonb DEFAULT '{}'::jsonb, timeout_milliseconds integer DEFAULT 5000) RETURNS bigint LANGUAGE sql AS $$ SELECT 1::bigint; $$;

CREATE SCHEMA IF NOT EXISTS vault;
CREATE TABLE IF NOT EXISTS vault.decrypted_secrets (name text PRIMARY KEY, decrypted_secret text);
'@
  $bootstrapPath = Join-Path $taskScratch 'bootstrap.sql'
  [System.IO.File]::WriteAllText($bootstrapPath, $bootstrapSql, [System.Text.UTF8Encoding]::new($false))
  Invoke-TestSql $bootstrapPath

  $migrations = Get-ChildItem (Join-Path $taskRoot 'supabase/migrations/*.sql') | Sort-Object Name
  foreach ($mig in $migrations) {
    $raw = Get-Content -LiteralPath $mig.FullName -Raw
    $patched = $raw -replace '(?im)^\s*CREATE\s+EXTENSION\s+IF\s+NOT\s+EXISTS\s+pg_(cron|net)[^;]*;', '-- stubbed local Windows extension'
    $tmpMig = Join-Path $taskScratch $mig.Name
    [System.IO.File]::WriteAllText($tmpMig, $patched, [System.Text.UTF8Encoding]::new($false))
    Invoke-TestSql $tmpMig
  }

  # Seed legacy sample physics rows + pre-existing learner progress to verify safe non-destructive upgrade path (Attack 3)
  $legacyUpgradeSeed = @'
INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES ('00000000-0000-0000-0000-000000000909', 'phys-upgrade@example.invalid', '{}')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.lessons (id, course_id, skill_id, title, summary, estimated_minutes, steps, is_published, is_archived)
VALUES ('lesson_phys_legacy_sample_01', 'course_physics_01', 'skill_phys_01', 'Eski namunaviy dars', 'Eski namuna', 10, '[]'::jsonb, true, false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.roadmap_nodes (id, course_id, skill_id, title, description, prerequisites, required_score, estimated_minutes, target_lesson_id, order_index, is_active)
VALUES ('node_phys_legacy_sample_01', 'course_physics_01', 'skill_phys_01', 'Eski namuna tuguni', 'Eski', '[]'::jsonb, 80, 10, 'lesson_phys_legacy_sample_01', 999, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.questions (id, course_id, skill_id, text, options, correct_index, difficulty, explanation, is_placement)
VALUES ('q_phys_legacy_sample_01', 'course_physics_01', 'skill_phys_01', 'Eski savol?', '["A","B","C","D"]'::jsonb, 0, 'easy', 'Izoh', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.lesson_progress (user_id, lesson_id, course_id, status, progress_percent, completed_at, updated_at)
VALUES
  ('00000000-0000-0000-0000-000000000909', 'lesson_phys_01_01', 'course_physics_01', 'completed', 100, now(), now()),
  ('00000000-0000-0000-0000-000000000909', 'lesson_phys_legacy_sample_01', 'course_physics_01', 'completed', 100, now(), now())
ON CONFLICT (user_id, lesson_id) DO NOTHING;
'@
  $legacySeedPath = Join-Path $taskScratch 'legacy-upgrade-seed.sql'
  [System.IO.File]::WriteAllText($legacySeedPath, $legacyUpgradeSeed, [System.Text.UTF8Encoding]::new($false))
  Invoke-TestSql $legacySeedPath

  # Re-apply physics migration a second time to prove idempotency, stale-row archival, and learner progress preservation
  Invoke-TestSql (Join-Path $taskScratch '20261212000100_physics_education_system.sql')

  # Run physics authenticated RLS/RPC assertions
  Invoke-TestSql (Join-Path $PSScriptRoot 'physics-assertions.sql')

  # Run all 10 repository SQL regression suites
  $sqlTests = Get-ChildItem (Join-Path $taskRoot 'supabase/tests/*.sql') | Sort-Object Name
  foreach ($testFile in $sqlTests) {
    Invoke-TestSql $testFile.FullName
  }

  # Run computer-literacy assertions inside an isolated rolled-back transaction with its expected fixture users
  $compWrap = @"
BEGIN;
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-000000000001', 'comp-one@example.invalid', '{}'),
  ('00000000-0000-0000-0000-000000000002', 'comp-two@example.invalid', '{}')
ON CONFLICT (id) DO NOTHING;
$(Get-Content -LiteralPath (Join-Path $PSScriptRoot 'computer-literacy-assertions.sql') -Raw)
ROLLBACK;
"@
  $compWrapPath = Join-Path $taskScratch 'computer-literacy-wrapped.sql'
  [System.IO.File]::WriteAllText($compWrapPath, $compWrap, [System.Text.UTF8Encoding]::new($false))
  Invoke-TestSql $compWrapPath

  Write-Output ("PASS local PostgreSQL 17: all $($migrations.Count) migrations + idempotent physics re-run + physics-assertions.sql + computer-literacy-assertions.sql + all $($sqlTests.Count) supabase/tests/*.sql suites passed!")
} finally {
  if ($taskStarted) { & $taskPgCtl -D $taskData -m fast -w stop | Out-Null }
  if (Test-Path $taskScratch) { Remove-Item -Recurse -Force $taskScratch -ErrorAction SilentlyContinue }
}
