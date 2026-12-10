# BilimYo‘l Smart Edu — Supabase Forward-Only Migration & Pre-Cutover Schema Verification Runbook (`FIX-P1-13` & `FIX-P2-24`)

## 1. Purpose & Scope

This runbook prevents production/staging schema drift between the deployed Web (`Vercel`) and Mobile (`Android` / `iOS`) clients and the hosted Supabase PostgreSQL database (`FIX-P1-13`), and enforces atomic, forward-only, `2x`-idempotent SQL deployments (`FIX-P2-24`).

- **Current Expected Client Schema Contract Version:** `20261210210100` (`Migration #54`, `W6 + main integration reconcile`; `min_client_schema_version = 20261210180100`).
- **Historical Audit Baseline Observation (`AUDIT.md`):** Prior to Wave 0–6 remediation, `AUDIT.md` recorded the hosted Supabase DB at `20261018000001` (`Migration #19`). Deploying client builds expecting `20261106+` / `20261210210100` RPCs (`get_math_progression`, `advance_placement`, `get_app_client_config`, `get_schema_contract_status`, `submit_ai_practice_attempt`) without first applying pending forward migrations will cause PostgREST `PGRST202` (`404`) or signature errors.
- **Staging & Production Read-Only Hosted Audit (`2026-12-10`, `integration/w6-staging-migration-reconcile`):**
  - **Organization (`PirimovUktam`, ref `daujvyuwpmdtlribjyxb`):** Currently **`plan: "free"` (`tier_free`)** — Supabase managed physical backups and PITR restore points are **not** available on either project.
  - **Staging (`bilimyol-staging`, ref `ncidqtwzykziwcgbeyaw`, `ap-southeast-2`, PG `17.11.0.003`):** `ACTIVE_HEALTHY` with **`28` applied migrations** (`#1..#26` `20260816000001..20261116000100` — 100% LF-MD5 identical to Production — plus `20261123174535_logic_curriculum` and `20261123174721_logic_curriculum_answer_boundary`). The 3-way LF-normalized MD5 proves Staging `20261123174721` === Production `20261123175527_logic_curriculum` === `origin/main:supabase/migrations/20261123175527_logic_curriculum.sql` (`86773b541271f8e139709ff21d3f8d45`), with identical `course_logic` catalog rows. `pg_cron 1.6.4` and `pg_net 0.20.4` are available (`installed_version: null`). `yolchi-tutor` is at **`v8`** (`verify_jwt: true`).
  - **Production (`bilimyol-smart-edu`, ref `jlqbenwojcgbloamfyis`, `ap-southeast-2`, PG `17.11.0.003`):** `ACTIVE_HEALTHY` (strictly read-only, zero writes) with **`33` applied migrations** (`#1..#33`, `20260816000001_initial_schema` .. `20261210000100_retire_programming_course`). **`0 / 21` Wave 0–6 reconciled forward migrations (`#34..#54`, `20261210010100..20261210210100`) are applied on hosted Production**, `yolchi-tutor` is on **`v22`** (`verify_jwt: true`), and `learning-notifications` is on **`v1`** (`verify_jwt: false`).
  - **Completed Local Timestamp Reconciliation (`#1..#54`):** All `33` historical `origin/main` / Production migrations (`#1..#33`) are preserved verbatim. All `20` unapplied Wave 0–6 forward migrations (which previously collided on `20261201000100`, `20261208000100`, and `20261210000100`) are re-timestamped to strictly monotonic same-day timestamps `20261210010100..20261210200100` (`#34..#53`), followed by forward-only reconciliation migration `#54` (`20261210210100_w6_main_integration_reconcile.sql`). Before running `supabase db push` on **Staging**, map Staging's verified-equivalent `logic_curriculum` history rows (`20261123174535` and `20261123174721` -> `reverted`, `20261123175527` -> `applied`) backed by MD5 `86773b541271f8e139709ff21d3f8d45`, only **after** creating/verifying an authorized backup or PITR restore point.
- **Verification Posture:** Until an authorized operator authenticates Supabase CLI, establishes a valid recovery point, completes the reconciled staging -> production cutover, and runs `--live` below, hosted Supabase Cloud parity remains strictly recorded as **`UNVERIFIED`** (Staging deploy currently **`BLOCKED`** — no backup/PITR on Free tier & CLI `401`).

---

## 2. Strictly Read-Only Pre-Cutover Drift Check (Zero Writes, Public Anon Key Only)

Before promoting any Web preview build or publishing Mobile binaries, verify the target Supabase project using **only** its public `anon` / publishable key (**never** pass `service_role` or `sb_secret_*`; the script refuses privileged keys fail-closed before making any network call):

```bash
npm run verify:schema-contract -- \
  --live \
  --url "https://<project-ref>.supabase.co" \
  --anon-key "<public-anon-or-publishable-key>"
```

What `--live` verifies (read-only HTTP `GET`/`POST` only, zero table mutations):
1. `GET /rest/v1/` (`Accept: application/openapi+json`) under `anon` (`openapi-mode = "follow-privileges"`) exposes `anon`-callable bootstrap RPCs (`/rpc/get_app_client_config`, `/rpc/get_schema_contract_status`) while keeping restricted surfaces (`/admin_lessons`, `/admin_questions`, `/ai_practice_items`, `/rpc/admin_save_lesson`, `/rpc/handle_new_user`, `/rpc/promote_user_to_admin`) hidden from `anon`.
2. `POST /rest/v1/rpc/get_schema_contract_status` (`SECURITY DEFINER`, `search_path = ''`) inspects `pg_catalog` directly and returns HTTP `200` confirming all **`29` exact RPC signatures** (`26` active app/admin/edge static literal `.rpc()` calls — original `24` plus `claim_learning_push_reminders` and `learning_push_target` from PR `#15` `learning-notifications` — plus `1` self-probe `get_schema_contract_status` [`client_rpcs=27` reported by the offline static scanner, which excludes retired fail-closed guard `award_xp`], plus `2` SQL/operator contract RPCs without direct client literal `.rpc()` callers: `admin_update_user_role` and `can_open_math_lesson`), all **`5` required views** (`4` owner-executed `security_barrier=true` views [`learner_lessons`, `learner_generated_lessons`, `admin_lessons`, `admin_questions`] + `1` `security_invoker=true` view `learner_questions`), and critical Wave 1–6 / `main` tables & columns (`app_client_config`, `ai_practice_items`, `learning_push_devices`, `bilimyol_private.ai_tutor_logs`, `lessons.computer_content`, `profiles.username`, `learner_profiles.{course_levels,course_learning_plans,flashcard_srs_by_course,placement_cefr_by_course,placement_score_by_course}`) with:
   - `schema_version >= "20261210210100"`
   - `min_client_schema_version = "20261210180100"`
   - `required_rpcs_present === true`
   - `required_views_present === true` (including `security_barrier=true` on all `4` owner-executed views + `1` `security_invoker=true` view `learner_questions`)
   - `required_tables_present === true`
   - `missing_contracts === []`

If the command exits non-zero, **STOP CUTOVER** and complete Section 3 first.

---

## 3. Forward-Only Migration Apply Procedure (`Staging -> Production`)

### Invariants (`FIX-P2-24`)
1. **Never edit or rewrite historical production migrations (`#1..#33`).** All schema changes after `#33` (`20261210000100_retire_programming_course.sql`) are strictly forward-only with monotonic 14-digit timestamps.
2. Every post-baseline forward migration (`#34` `20261210010100` through `#54` `20261210210100`) is wrapped in `BEGIN; ... COMMIT;` and verified `2x`-idempotent across both `cloud_default` and `legacy_grants` postures by `scripts/verify-ci-pg-dual-posture.sh` in CI.
3. `public.handle_new_user()` executes without `EXCEPTION WHEN OTHERS` swallowing so a failed `public.profiles` / `learner_profiles` / `gamification_profiles` / `user_preferences` write aborts signup atomically rather than committing a headless `auth.users` account.

### Step-by-Step Cutover Sequence
1. **Pre-Migration Backup / PITR Checkpoint:**
   - Confirm Point-in-Time Recovery (PITR) or take an explicit logical/physical backup snapshot in the Supabase Dashboard before applying migrations to production.
2. **Validate Local Static & Dual-Posture Gates:**
   ```bash
   npm run verify:schema-contract
   ```
   Confirm GitHub Actions `supabase-journey` is `SUCCESS` on the exact release commit SHA.
3. **Apply Forward Migrations to Staging First:**
   ```bash
   supabase db push --linked
   ```
   *(Using a project-scoped access token / database credentials authorized for Staging).*
4. **Verify Staging Contract (Read-Only):**
   Run the Section 2 `--live` command against Staging `SUPABASE_URL` + `SUPABASE_ANON_KEY` and execute smoke journeys (Signup -> Email callback -> Placement -> Lesson submit -> Yo‘lchi AI).
5. **Apply Forward Migrations to Production During Maintenance Window:**
   - Apply pending forward migrations (`supabase db push`) against Production.
   - Immediately re-run Section 2 `--live` against Production `SUPABASE_URL` + `SUPABASE_ANON_KEY` and confirm `OK` (`schema_version = 20261210210100`, `missing_contracts = []`).
6. **Promote Client Traffic & Raise Mobile Floor (Only When Required):**
   - Deploy/promote the matching Vercel production build (whose compile-time `<meta http-equiv="Content-Security-Policy">` pins `connect-src` to the exact `VITE_SUPABASE_URL` project origin).
   - If a future migration introduces a breaking mobile contract change, update `public.app_client_config.min_supported_build` (`FIX-P1-54`) **after** the new store build is live so older binaries show the bilingual `ForceUpdateScreen` rather than failing mid-lesson.

---

## 4. Rollback & Safe Forward-Recovery Strategy

PostgreSQL DDL migrations in `supabase/migrations/` are **forward-only** (destructive `DOWN` scripts are intentionally not executed on live student data):

1. **Mid-Migration Failure (`BEGIN ... COMMIT` Atomicity):**
   - Because every post-baseline migration (`#34..#54`) runs inside an explicit `BEGIN; ... COMMIT;` transaction with bounded `lock_timeout` / `statement_timeout` on `SECURITY DEFINER` RPCs, any statement error rolls back that migration file atomically with zero half-applied DDL.
2. **Post-Commit Functional Regression:**
   - **Preferred (Non-Data-Loss Forward Fix):** Author a new forward migration (`timestamp > latest`) restoring the prior function/view/policy definition (`CREATE OR REPLACE FUNCTION` / `CREATE OR REPLACE VIEW` / `DROP POLICY IF EXISTS ... CREATE POLICY`), verify locally on disposable PG `17.11`, and push forward.
   - **Web Client Instant Rollback:** Alias Vercel back to the last green deployment while keeping additive backward-compatible SQL columns/RPCs (`get_schema_contract_status`, `app_client_config`) intact.
   - **Catastrophic Data Corruption:** Pause traffic and restore from the Step 1 Supabase PITR / pre-cutover snapshot.
