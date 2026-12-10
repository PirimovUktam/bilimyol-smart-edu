# BilimYo‘l Smart Edu — Staging Integration & Migration Reconciliation Report

**Date:** 2026-12-10
**Repository:** `PirimovUktam/bilimyol-smart-edu`
**Integration Branch:** `integration/w6-staging-migration-reconcile`
**Isolated Worktree:** `C:\Users\user\.gemini\antigravity\worktrees\Bilimyol\integration_w6_staging_migration_reconcile`
**Merge Commit SHA:** `9343858ab983f6c23d19c8ba46acc7747e8fd9ec`
**Parent 1 (`origin/main`, PR #24):** `2d1c31e699828e3f17c20f5020c8cacae720c4ba` (`Start computer literacy lessons and remove unavailable coding course (#24)`)
**Parent 2 (`origin/fix/wave-6-b4-final-quality-hardening`, Draft PR #23):** `bf6495d6ecfdd431ed3a8a6daa23ecd992894f19`
**Immutable Audit Baseline (read-only, untouched):** `5c22343b2246dedcee7866cd11931c48346cf65c` (`49.28 / 100 — NO-GO`)
**Status Summary:**
- Git merge, conflict resolution (`153/153`), migration reconciliation (`#1..#54`), schema contract sync (`20261210210100`, `29` RPCs), and all local verification gates (Web, Playwright E2E, Flutter `3.47.9`, Edge Functions Deno, disposable PostgreSQL `17.11` dual-posture + `stg_sim`, `actionlint`): **COMPLETE (`FIXED_LOCAL`)**.
- **Phase 4 — Hosted Staging Deployment (`ncidqtwzykziwcgbeyaw`):** **`BLOCKED`** — hard STOP gate enforced; **zero writes performed**.
- **Phase 5 — 10 Live Staging Smoke Tests (`ncidqtwzykziwcgbeyaw`):** **`BLOCKED / UNVERIFIED`** (`0/10` executed because Phase 4 deployment did not run).
- **Hosted Production (`jlqbenwojcgbloamfyis`):** **STRICTLY READ-ONLY — ZERO WRITES, ZERO DEPLOYS, ZERO SECRET CHANGES**.
- **Canonical Finding Ledger:** Baseline remains `120/121 FIXED_LOCAL`, `0 OPEN`, `1 BLOCKED` (`FIX-P0-26 — RELEASE SIGNING CREDENTIALS MISSING`), `0 VERIFIED_STAGING`, `0 VERIFIED_PRODUCTION`. Original audit score `49.28 / 100 — NO-GO` is unchanged.
- **Existing Draft PRs (`#18`, `#19`, `#21`, `#23`):** Untouched (not edited, closed, or merged).

---

## 1. Live Remote Supabase State (Strictly Read-Only Inspection)

| Target | Project Ref | Region | Status | PostgreSQL | Org / Plan | Applied Migrations | Edge Functions | Writes Performed |
|---|---|---|---|---|---|---:|---|---|
| Staging (`bilimyol-staging`) | `ncidqtwzykziwcgbeyaw` | `ap-southeast-2` | `ACTIVE_HEALTHY` | `17.11.0.003` | `daujvyuwpmdtlribjyxb` (`PirimovUktam`) / **`free` (`tier_free`)** | `28` (`20260816000001`..`20261123174721`) | `yolchi-tutor` **v8** (`ACTIVE`, `verify_jwt: true`, `ezbr_sha256: ad454103edba060cb7ec8dc0332e70526384f8dd297dd5906d8c531be972b729`) | **0 (BLOCKED)** |
| Production (`bilimyol-smart-edu`) | `jlqbenwojcgbloamfyis` | `ap-southeast-2` | `ACTIVE_HEALTHY` | `17.11.0.003` | `daujvyuwpmdtlribjyxb` (`PirimovUktam`) / **`free` (`tier_free`)** | `33` (`20260816000001`..`20261210000100`) | `yolchi-tutor` **v22** (`ACTIVE`, `verify_jwt: true`, `ezbr_sha256: fd35c453f8c8c8b29827549f0f329409fbdb82ce72508cf7d9441c8bc1aea168`), `learning-notifications` **v1** (`ACTIVE`, `verify_jwt: false`, `ezbr_sha256: 62ba9a0883d7dc4165f2912e6d0d2dab253039ae5b93800e669608f6994a1ee0`) | **0 (PROHIBITED)** |

Additional read-only observations:
- `origin/main` advanced one migration past the prompt's 32-migration count (`20261208000100_computer_literacy_course`) to **33 migrations**, ending with `20261210000100_retire_programming_course.sql` (PR `#24`, retiring `course_it`).
- Staging aggregate row counts (no PII queried): `auth_users=2`, `profiles=2`, `courses=4`, `skills=14`, `lessons=29`, `questions=74`, `roadmap_nodes=25`, `lesson_progress=2`, `answer_attempts=30`. Total schema objects: `511` (Staging) vs `543` (Production).
- Extensions on Staging: `pg_stat_statements 1.11`, `pgcrypto 1.3`, `plpgsql 1.0`, `supabase_vault 0.3.1`, `uuid-ossp 1.1` installed; `pg_cron 1.6.4` and `pg_net 0.20.4` are **available** (`installed_version: null`). Production has both `pg_cron 1.6.4` and `pg_net 0.20.4` installed.
- **Operational warning (untouched local folder):** Outside this worktree, `D:\projects\Bilimyol\supabase\.temp\project-ref` currently references **Production (`jlqbenwojcgbloamfyis`)**. Do not run linked `supabase` CLI commands inside `D:\projects\Bilimyol`.

---

## 2. Staging vs Production SQL & Schema Divergence Proof

1. **Migrations `#1..#26` (`20260816000001`..`20261116000100`):** Every LF-normalized MD5 hash stored in `supabase_migrations.schema_migrations` matches **100% identically** between Staging and Production (raw byte-length differences were solely CRLF vs LF line endings).
2. **Three-way bit-exact `logic_curriculum` proof (not blind `migration repair`):**
   - Staging's `20261123174721_logic_curriculum_answer_boundary` (`45,385` chars) is a strict superset of `20261123174535_logic_curriculum` (`44,455` chars; `0` lines deleted — adds only `CREATE OR REPLACE FUNCTION public.sanitize_learner_content(p_value JSONB)` at lines 7–31).
   - The LF-normalized MD5 hash is identical across all three authoritative copies:
     - Staging `supabase_migrations.schema_migrations` version `20261123174721_logic_curriculum_answer_boundary`: **`86773b541271f8e139709ff21d3f8d45`**
     - Production `supabase_migrations.schema_migrations` version `20261123175527_logic_curriculum`: **`86773b541271f8e139709ff21d3f8d45`**
     - Git `origin/main:supabase/migrations/20261123175527_logic_curriculum.sql` (`54,607` UTF-8 bytes / `45,385` chars): **`86773b541271f8e139709ff21d3f8d45`**
   - Active `course_logic` catalog rows match identically between Staging and Production (excluding PR `#22` additive columns and timestamps):
     - `course`: `1c0cfbc61a52b66b4a27a6bb59ecb819`
     - `skills`: `5a698259772855ccd02740cae0b38bb2`
     - `lessons`: `7b62ef4932900ef17a49e8068926c747`
     - `questions`: `a420b87a899db555a1abaf859a0c98e4`
     - `roadmap`: `f7cc3329990e9c833606cf0f226d57fd`
3. **Remaining object differences (`511` vs `543` objects):** Accounted for exclusively by the **6 unapplied Production migrations (`#28..#33`)**: `learning_push`, `learning_push_active_lesson`, `learning_push_service_projections`, `optional_profile_username`, `computer_literacy_course`, and `retire_programming_course`.
4. **`course_math_01` question count (`45` Staging vs `46` Production):** Both contain the exact same `42` curated catalog rows; the delta consists solely of runtime rows (`3` `q_fallback_*` on Staging vs `2` `q_gen_*` + `2` `q_reinf_*` on Production).
5. **Conclusion:** Staging is technically 100% cleanly reconcilable to schema version `20261210210100` once an authorized operator establishes a recovery point and authenticates Supabase CLI.

---

## 3. Migration Reconciliation (`#1..#54`)

- **Historical Production Migrations `#1..#33` (`20260816000001_initial_schema.sql` .. `20261210000100_retire_programming_course.sql`):** **0 modifications** (LF-normalized diff vs `origin/main`: `[]`).
- **Resolved Timestamp Collisions:** Three unapplied Wave 0–6 timestamps previously collided with `origin/main` / Production migrations (`20261201000100`, `20261208000100`, `20261210000100`). All 20 unapplied Wave 0–6 forward migrations were re-sequenced strictly monotonically above the Production watermark `20261210000100`:

| # | Previous W6-B4 Filename | Reconciled Filename (`#34..#53`) | Collision Resolved |
|---:|---|---|---|
| 34 | `20261124000100_w0_b1_rpc_authz_reinforcement_and_xp_hardening.sql` | `20261210010100_w0_b1_rpc_authz_reinforcement_and_xp_hardening.sql` | Post-watermark ordering |
| 35 | `20261125000100_w0_b3_admin_role_and_session_hardening.sql` | `20261210020100_w0_b3_admin_role_and_session_hardening.sql` | Post-watermark ordering |
| 36 | `20261126000100_w1_b1_idempotency_constraints_and_daily_stats.sql` | `20261210030100_w1_b1_idempotency_constraints_and_daily_stats.sql` | Post-watermark ordering |
| 37 | `20261127000100_w1_b2_cefr_sql_seeding_and_9mode_grading.sql` | `20261210040100_w1_b2_cefr_sql_seeding_and_9mode_grading.sql` | Post-watermark ordering |
| 38 | `20261128000100_w1_b3_placement_cefr_priors_and_prereqs.sql` | `20261210050100_w1_b3_placement_cefr_priors_and_prereqs.sql` | Post-watermark ordering |
| 39 | `20261129000100_w1_b4_roadmap_unlock_and_spaced_review.sql` | `20261210060100_w1_b4_roadmap_unlock_and_spaced_review.sql` | Post-watermark ordering |
| 40 | `20261130000100_w2_b1_curriculum_sync_and_english_integrity.sql` | `20261210070100_w2_b1_curriculum_sync_and_english_integrity.sql` | Post-watermark ordering |
| 41 | `20261201000100_w2_b2_math_graph_spoilers_pilot_and_placement_parity.sql` | `20261210080100_w2_b2_math_graph_spoilers_pilot_and_placement_parity.sql` | `20261201000100_learning_push.sql` |
| 42 | `20261202000100_w2_b3_it_logic_rendering_and_content.sql` | `20261210090100_w2_b3_it_logic_rendering_and_content.sql` | Post-watermark ordering |
| 43 | `20261203000100_w2_b4_ru_localization_cc_by_and_content.sql` | `20261210100100_w2_b4_ru_localization_cc_by_and_content.sql` | Post-watermark ordering |
| 44 | `20261204000100_w2_b4_word_match_ru_context_parity.sql` | `20261210110100_w2_b4_word_match_ru_context_parity.sql` | Post-watermark ordering |
| 45 | `20261205000100_w3_b1_yolchi_ai_reliability_and_boundary.sql` | `20261210120100_w3_b1_yolchi_ai_reliability_and_boundary.sql` | Post-watermark ordering |
| 46 | `20261206000100_w3_b2_ai_context_and_mistake_parity.sql` | `20261210130100_w3_b2_ai_context_and_mistake_parity.sql` | Post-watermark ordering |
| 47 | `20261207000100_w3_b3_ai_reliability_governance.sql` | `20261210140100_w3_b3_ai_reliability_governance.sql` | Post-watermark ordering |
| 48 | `20261208000100_w4_b2_auth_data_integrity.sql` | `20261210150100_w4_b2_auth_data_integrity.sql` | `20261208000100_computer_literacy_course.sql` |
| 49 | `20261209000100_w5_b3_english_audio_m4a_paths.sql` | `20261210160100_w5_b3_english_audio_m4a_paths.sql` | Post-watermark ordering |
| 50 | `20261210000100_w5_b4_backend_database_and_query_perf.sql` | `20261210170100_w5_b4_backend_database_and_query_perf.sql` | `20261210000100_retire_programming_course.sql` |
| 51 | `20261211000100_w6_b2_app_min_supported_build.sql` | `20261210180100_w6_b2_app_min_supported_build.sql` | Post-watermark ordering |
| 52 | `20261212000100_w6_b3_handle_new_user_and_schema_contract.sql` | `20261210190100_w6_b3_handle_new_user_and_schema_contract.sql` | Post-watermark ordering |
| 53 | `20261213000100_w6_b4_p3_schema_and_policy_hygiene.sql` | `20261210200100_w6_b4_p3_schema_and_policy_hygiene.sql` | Post-watermark ordering |

- **Minimal Proven SQL Edit in Unapplied `#50` (`20261210170100_w5_b4_backend_database_and_query_perf.sql`, lines 742–774):** Changed `CREATE OR REPLACE VIEW public.admin_lessons` to `DROP VIEW IF EXISTS public.admin_lessons; CREATE VIEW public.admin_lessons ... l.requires_mastery, l.computer_content` with explicit `REVOKE ALL` / `GRANT SELECT TO authenticated, service_role` to prevent PostgreSQL `ERROR: cannot drop columns from view` (caused because `#37` captured `l.computer_content` from `#32` via `SELECT l.*`).
- **New Forward-Only Reconciliation Migration `#54` (`supabase/migrations/20261210210100_w6_main_integration_reconcile.sql`):** Transactional (`BEGIN; ... COMMIT;`) and verified `2x`-idempotent on both security postures:
  1. Unifies `public.sanitize_learner_content(jsonb)` (W1-B2 hardened pure-`pg_catalog` + deterministic token/matchPair permutation + `#32` stripping of `explanations`, `explanations_ru`, `explanationsRu`).
  2. Adds `public.lessons.sanitized_computer_content JSONB` (revoked from `PUBLIC, anon, authenticated`), updates `bilimyol_private.sync_lessons_sanitized_content()` trigger + `trg_lessons_sync_sanitized_content`, and executes an idempotent `IS DISTINCT FROM` backfill.
  3. Updates `public.learner_lessons` (`security_barrier=true, security_invoker=false`) keeping W5-B4 non-lateral `unlocked_math_lesson_ids_arr()` + pre-sanitized `computer_content`.
  4. Unifies `public.get_mistake_feedback(text,text,text)` (`SET lock_timeout='3s' SET statement_timeout='8s'`) keeping `resolve_mistake_context` + `#32` option-specific `explanations[selected_index]` overlay.
  5. Unifies `public.complete_lesson(text,text)` keeping W5-B4 single-pass CTE + timeouts + `#32` `course_computer_literacy_01` prerequisite gate and `ceil(v_required_count * 0.8)::INT` 80% threshold.
  6. Re-enforces PR `#24` retirement state for `course_it`.
  7. Restores PR `#9` (`20261123175527_logic_curriculum.sql`) 12-lesson 6-stage `course_logic` curriculum while preserving W2-B3 placement fixes (archiving obsolete duplicate lessons `lesson_logic_puzzles_02`, `lesson_logic_patterns_02`, `lesson_logic_patterns_03` and deactivating `node_logic_tables`, `node_logic_shapes`, `node_logic_mixed_patterns`).
  8. Backfills Russian translations (`title_ru`, `name_ru`, `description_ru`) for `course_computer_literacy_01` (1 course + 11 skills + 62 roadmap nodes).
  9. Updates `public.get_schema_contract_status()` to `schema_version = '20261210210100'`, `min_client_schema_version = '20261210180100'`, **29** required RPCs (prior 27 + `public.claim_learning_push_reminders(boolean,boolean,timestamp with time zone)` + `public.learning_push_target(uuid)`), `5` required views, plus assertions for `public.learning_push_devices`, `public.lessons.computer_content`, and `public.profiles.username`.
- **Synchronized Contract Artifacts:** `src/core/config/schemaContract.ts`, `scripts/verify-supabase-schema-contract.mjs` (`FORWARD_BASELINE_PREFIX = '20261210010100'`, `29` RPCs), `scripts/verify-ci-pg-dual-posture.sh` (disposable temp-DB `cron`/`net`/`vault` shim gated by `current_setting('cron.database_name', true) = current_database()` so `#28` runs unmodified on disk while `supabase start` still exercises real `pg_cron`/`pg_net` inside `postgres`), `mobile/lib/core/config/app_version_config.dart`, `docs/operations/SUPABASE_FORWARD_MIGRATION_RUNBOOK.md`, `supabase/tests/README.md`, and affected SQL/Web/Mobile tests.

---

## 4. Real Merge Regressions Caught & Resolved

All `153/153` merge conflicts between `origin/main` (PRs `#8`, `#9`, `#11–#17`, `#22`, `#24`) and Wave 0–6 (`W6-B4`) were resolved with `0` conflict markers. During local QA, the following real integration defects were identified and fixed without weakening security, accessibility, or coverage assertions:

- **Web (`src/`, `vite.config.ts`):**
  - Removed retired `content/it/curriculum.json` from `virtual:bilimyol-lesson-shards` and pointed Logic shards to `content/logic/published.json` (`vite.config.ts`); guarded `lesson_it_*` and `course_it` in `src/data/repositories/InMemoryLessonRepository.ts`.
  - Fixed Dark Mode WCAG AA contrast regression (`2.42:1` → `6.29:1`) on selected goal pill chips in `src/features/onboarding/OnboardingView.tsx` (`peer-checked:bg-[var(--cta-primary)]` `#4f46e5` instead of `peer-checked:bg-brand` `#A69AFF` under `text-white`), and added `id="start-goal"` / `id="start-minutes"` to the expanded fieldsets.
  - Added Russian `titleRu` / `descriptionRu` / `nameRu` and dropped `totalStudentsEstimate: 0` in `src/data/datasources/computerLiteracyCatalog.ts`, and forwarded `titleRu` / `descriptionRu` into `SEED_COURSES` in `src/data/datasources/courses.ts`.
  - Switched `src/features/profile/ProfileView.tsx` to dynamic `import('@/core/services/webPush')` (eliminating Rollup `INEFFECTIVE_DYNAMIC_IMPORT`) and removed unprefixed Tailwind `!` modifiers (adding `size?: 'sm' | 'lg'` on `src/presentation/components/Avatar.tsx`).
  - Added `src/app/services/lessonClient.ts` so `src/features/onboarding/useStudyPlan.ts` no longer imports directly from `src/data/`.
  - Synced PR `#8` Uzbek orthography across `src/data/datasources/english/{flashcardCatalog,flashcardCatalogA2B1,roadmapNodes}.ts` directly from canonical `content/english/*.json` (`1,662` exact pairs, `0` conflicts).
  - Added `src/__tests__/ComputerLiteracyCoverage.test.tsx` (behavioral RTL tests for the remaining interactive `ComputerLiteracyActivity` modes and all 7 `ComputerLiteracyVisual` variants) so Web coverage stays above all global floors without lowering thresholds.
- **Flutter (`mobile/lib/`, `mobile/test/`):**
  - Removed 2 Dart beta `?` null-aware collection elements (`mobile/lib/core/notifications/native_notifications.dart:359`, `mobile/lib/features/profile/profile_screen.dart:644`) for `FIX-P1-54` compatibility.
  - Restored Clean Architecture boundaries inside `mobile/lib/features/` by re-exporting `computerLiteracyCourse`, `computerLiteracyCourseId`, and `computerLiteracyMotionJson` through `mobile/lib/app/curriculum_catalog.dart`, creating `mobile/lib/app/services/account_reminders_client.dart`, and adding `isUniqueViolationError(Object)` in `mobile/lib/core/auth/auth_error_message.dart`.
  - Removed re-introduced legacy `shortPassword6Error` getter (`mobile/lib/core/l10n/app_strings.dart`, `FIX-P3-04`).
  - Restored disabled icon `ColorFiltered` tint in `mobile/lib/core/widgets/app_button.dart` (`FIX-P0-21`).
  - Removed 3 duplicated 3-way-merge widget renders in `welcome_screen.dart`, `dashboard_screen.dart`, and `placement_test_screen.dart`.
  - Restored 7-day streak badge threshold `streakDays >= 7` in `mobile/lib/features/progress/progress_badges.dart` (`FIX-P1-41`).
  - Wrapped `ListTile` / `SwitchListTile.adaptive` inside `AppCard` in `Material(type: MaterialType.transparency)` (`notification_settings.dart`, `onboarding_screen.dart`) and aligned default `iosBundleId` to `'uz.bilimyol.mobile'` (`native_notifications.dart`).
  - Synced PR `#8` Uzbek orthography across `mobile/lib/data/datasources/english/{a1,a2,b1}_lessons_data.dart`, `a1_roadmap_data.dart`, and `placement_questions_data.dart` (1:1 exact match against `content/english/*.json`), plus remaining labels in `roadmap_screen.dart` and `interactive_lesson_screen.dart`.
  - Untracked the 3 gitignored desktop plugin registrants (`mobile/macos/Flutter/GeneratedPluginRegistrant.swift`, `mobile/windows/flutter/generated_plugin_registrant.cc`, `mobile/windows/flutter/generated_plugins.cmake`).
  - Added `mobile/test/features/computer_literacy_coverage_test.dart` (27 widget tests, `+483` net newly covered lines, raising `computer_literacy_practice_widget.dart` from `63.5%` to `99.19%`) to hold Flutter line coverage above the `87%` floor.
- **Edge Function (`supabase/functions/yolchi-tutor/index.ts`):**
  - Tightened the `part.thought` filter predicate type guard so Deno `--frozen` strict typecheck passes with PR `#17` Gemini-3 thinking-part handling preserved.
- **E2E Harness (`tests/e2e/`):**
  - Updated lazy `Suspense` chunk waits for `LazyComputerLiteracyActivity` and `LazyComputerLiteracyVisual` in `tests/e2e/computer-literacy.mjs`.
  - Scoped English roadmap locators to `[data-node-id]` / `[data-node-kind="unit_checkpoint"]` (avoiding PR `#11–#14` `StudyPlanPreview` `<li>` elements) and queried `getByRole('heading', { level: 3 })` in `tests/e2e/english-suite/flows.mjs` (matching `<div role="heading" aria-level={3}>`).
  - Updated PR `#8` / PR `#11–#14` selectors and switched retired `course_it` mock fixture in `tests/e2e/w4-b2-auth-callback-switch.mjs` to `course_logic`.

---

## 5. Local Verification Evidence (`FIXED_LOCAL` — Not Hosted Cloud)

| Subsystem | Check / Command | Exit Code | Exact Result |
|---|---|---:|---|
| Tooling | `supabase --version` | `0` | `2.114.0` (`--help` verified for `db`, `db push`, `migration`, `functions deploy`, `secrets list`, `backups`) |
| Workflow Lint | `actionlint.exe .github/workflows/ci.yml` | `0` | `0` errors |
| Shell Syntax | `bash -n scripts/verify-ci-pg-dual-posture.sh` | `0` | Valid Bash syntax (`shellcheck` runs in GitHub Actions `workflow-lint`) |
| Web Install | `npm ci --no-audit --no-fund` | `0` | `added 180 packages in 33s` |
| Web Typecheck | `npx tsc -b --pretty false` | `0` | `0` errors |
| Web Test Typecheck | `npx tsc -p tsconfig.test.json --noEmit --pretty false` | `0` | `0` errors |
| Web Lint | `npx oxlint --deny-warnings` | `0` | `0` errors, `0` warnings |
| Schema Contract (static) | `node scripts/verify-supabase-schema-contract.mjs` | `0` | `migrations=54 latest=20261210210100 client_rpcs=27` (`29` SQL RPCs in contract) |
| Curriculum Validators | `npm run validate:english` / `validate:curricula` / `verify-english-media.py` | `0` / `0` / `0` | `6` CEFR levels, `4` active subjects (`55` JSON + `62` Computer Literacy lessons), all audio/image assets verified |
| Web Unit/Integration + Coverage | `npx vitest run --coverage` (plus 3-file OnboardingView re-run after 1-class WCAG dark-mode fix: `3/3` files, `39/39` tests) | `0` | **`100/100` files, `705/705` tests PASS**; `Statements 78.69%` (≥77%), `Branches 70.6%` (≥69%), `Functions 74.38%` (≥72%), `Lines 81.79%` (≥80%) |
| Web Production Build | `npm run build` (`vite v8.3.5`) | `0` | Built in `1.97s`, `0` `INEFFECTIVE_DYNAMIC_IMPORT` warnings, `0` chunks >500 kB (`computerLiteracy` lazy chunk `120.74 kB` gzip) |
| Playwright E2E — Core Journey | `node tests/e2e/run.mjs` (`7/7` scripts) | `0` | `product-tour` (`42` groups), `journey` (`89` layout assertions), `computer-literacy`, `pitch-chatbot`, `w5-b1` (`24` Light/Dark states, `0` WCAG AA failures), `w5-b2`, `pilot-knowledge-map` ALL PASS |
| Playwright E2E — Auth / Switch | `node tests/e2e/w4-b2-auth-callback-switch.mjs` | `0` | Scenarios A, B & C PASS |
| Playwright E2E — Auth Forms | `node tests/e2e/run-auth-form-regression.mjs` | `0` | PASS |
| Playwright E2E — Demo Isolation | `node tests/e2e/w5-b3-demo-production-isolation.mjs` | `0` | All 4 compiled Production & Preview variants PASS |
| Playwright E2E — English Starter | `node tests/e2e/english-starter.mjs` | `0` | PASS |
| Playwright E2E — English Suite | `node tests/e2e/english-suite/run.mjs` | `0` | **`84/84` PASS** (`Tier 1: 35/35`, `Tier 2: 35/35`, `Tier 3: 8/8`, `Tier 4: 6/6`) |
| Edge (`yolchi-tutor`) | `npm run check:edge` & `npm run test:edge` (`--frozen`) | `0` / `0` | **`52 passed | 0 failed`** (`4s`) |
| Edge (`learning-notifications`) | `deno test --no-config --node-modules-dir=none --allow-env --allow-read supabase/functions/learning-notifications/providers_test.ts` | `0` | **`2 passed | 0 failed`** (`32ms`) |
| PostgreSQL `17.11` (disposable) | `cloud_default` & `legacy_grants` + `stg_sim` (`#1..#26`, `#27`×2, `#28..#54`) | `0` | `54/54` applied, `21` forward migrations `2x`-idempotent, `30/30` SQL regression suites PASS on both postures; `stg_sim` `anon` `get_schema_contract_status()` = `20261210210100`, `missing_contracts=[]`; `computer-literacy-assertions.sql` PASS; `seed.sql` 0-drift (`87` questions) PASS |
| Flutter `3.47.9` Dependencies | `flutter pub get --enforce-lockfile` | `0` | Enforced lockfile valid |
| Flutter `3.47.9` Analyze | `flutter analyze --no-pub --fatal-infos` | `0` | `No issues found!` |
| Flutter `3.47.9` Tests & LCOV | `flutter test --no-pub -j 4 --coverage` + `node scripts/check-lcov-floor.mjs mobile/coverage/lcov.info 87` | `1` / `0` (re-run `0`) | `835 passed, 2 env-gated skips, 1 transient load timeout` (`m3_routes_redesign_test.dart`, which passed `20/20` exit `0` immediately on isolated re-run; total `836/836` passed); **`Line coverage: 87.95% (21040/23922 lines, 131 files)` ≥ `87%` floor** |
| Pre-Commit Audit | `pre_commit_audit.py` | `0` | `#1..#33` unmodified (`[]`), `54` unique monotonic migrations, `0` conflict markers, `0` untracked desktop registrants, `0` committed secrets (only tracked `supabase/functions/.env.example`) |

---

## 6. Phase 4 — Staging Deployment STOP Gate (`BLOCKED`)

Per release safety rules ("Staging uchun mavjud backup/PITR tiklash imkoniyatini tekshir. Muvaffaqiyatli qayta tiklash nuqtasi bo‘lmasa, yozuvlarni boshlama"), **all writes to Staging (`ncidqtwzykziwcgbeyaw`) were intentionally halted** due to two concrete environment blockers:

1. **No Managed Backup or PITR Restore Point (`tier_free`):** Supabase organization `PirimovUktam` (`daujvyuwpmdtlribjyxb`) is on `plan: "free"` (`tier_free`). Neither managed physical backups nor Point-in-Time Recovery (PITR) exist for `ncidqtwzykziwcgbeyaw`.
2. **Unauthenticated Local Supabase CLI (`401`):** `supabase backups list --project-ref ncidqtwzykziwcgbeyaw` and `supabase secrets list --project-ref ncidqtwzykziwcgbeyaw` both returned `401: {"message":"Invalid access token"}`. While `supabase_mcp` is authenticated via OAuth for read-only inspection, it exposes neither backup/PITR listing nor secret-name listing tools, and bypassing the backup STOP gate via `apply_migration` or `deploy_edge_function` is strictly prohibited.

- **Staging DB status:** Unchanged at `28` applied migrations (`20260816000001`..`20261123174721`).
- **Staging `yolchi-tutor` status:** Unchanged at **v8** (`ACTIVE`).
- **Staging secret names check:** **`BLOCKED`** (`CLI 401`; zero secret values queried, copied, or logged). Production secrets were **never** copied.

### Authorized Operator Unblocking Runbook (Staging Only)

Run **only** inside `C:\Users\user\.gemini\antigravity\worktrees\Bilimyol\integration_w6_staging_migration_reconcile` (never in `D:\projects\Bilimyol`, which links to Production):

```bash
# 1. Authenticate Supabase CLI with an authorized personal access token
supabase login

# 2. Link explicitly to STAGING and verify the ref matches ncidqtwzykziwcgbeyaw
supabase link --project-ref ncidqtwzykziwcgbeyaw
cat supabase/.temp/project-ref  # MUST print: ncidqtwzykziwcgbeyaw

# 3. Verify backup/PITR (upgrade org to Pro+PITR) OR, with explicit owner approval
#    for a non-production staging environment, capture and verify a local logical dump:
supabase backups list --project-ref ncidqtwzykziwcgbeyaw
# Optional logical dump (do NOT commit dump files):
# supabase db dump --linked --schema public,auth,storage,supabase_migrations -f staging-pre-w6.sql

# 4. Inspect secret NAMES only (never echo values; never auto-copy production secrets)
supabase secrets list --project-ref ncidqtwzykziwcgbeyaw

# 5. Re-check remote migration list on Staging
supabase migration list --linked

# 6. Align Staging's logic_curriculum history rows ONLY because 3-way LF-MD5 is proven
#    bit-exact (86773b541271f8e139709ff21d3f8d45):
supabase migration repair --status reverted 20261123174535 20261123174721 --linked
supabase migration repair --status applied 20261123175527 --linked

# 7. Dry-run first, then push migrations #28..#54 strictly to Staging
supabase db push --linked --dry-run
supabase db push --linked

# 8. Deploy latest yolchi-tutor Edge Function strictly to Staging
supabase functions deploy yolchi-tutor --project-ref ncidqtwzykziwcgbeyaw

# 9. Run read-only PostgREST OpenAPI + RPC schema contract verification (anon key only)
npm run verify:schema-contract -- \
  --live \
  --url "https://ncidqtwzykziwcgbeyaw.supabase.co" \
  --anon-key "<STAGING_PUBLIC_ANON_KEY>"
```

---

## 7. Phase 5 — Hosted Staging Smoke Tests (`0/10` — `BLOCKED / UNVERIFIED`)

| # | Smoke Test Scenario | Status | Notes |
|---:|---|---|---|
| 1 | Signup and profile creation | `BLOCKED / UNVERIFIED` | Blocked by Phase 4 STOP gate (no Staging writes without backup/PITR + CLI auth). |
| 2 | Email callback and Auth session | `BLOCKED / UNVERIFIED` | Same blocker; covered locally via mocked Playwright + CI disposable `supabase start`. |
| 3 | Course / subject selection | `BLOCKED / UNVERIFIED` | Same blocker; covered locally (`course_math_01`, `course_eng_01`, `course_computer_literacy_01`, `course_logic`). |
| 4 | Placement test | `BLOCKED / UNVERIFIED` | Same blocker. |
| 5 | Lesson open and answer submission | `BLOCKED / UNVERIFIED` | Same blocker. |
| 6 | Progress and XP persistence | `BLOCKED / UNVERIFIED` | Same blocker. |
| 7 | Yo‘lchi AI response | `BLOCKED / UNVERIFIED` | Same blocker (`yolchi-tutor` on Staging remains v8; secret names unverified due to CLI 401). |
| 8 | RLS and RPC access | `BLOCKED / UNVERIFIED` | Same blocker; `30/30` SQL suites passed locally on disposable PG `17.11` (`cloud_default` & `legacy_grants`). |
| 9 | English and Computer Literacy content | `BLOCKED / UNVERIFIED` | Same blocker; `computer-literacy-assertions.sql` and `english-suite` (`84/84`) passed locally. |
| 10 | Mobile and Web API compatibility | `BLOCKED / UNVERIFIED` | Same blocker; `stg_sim` contract matches `20261210210100` (`29` RPCs) locally. |

---

## 8. Remaining Non-Blocking Observations & External Blockers

1. **External Blocker — Staging Backup/PITR (`tier_free`) & CLI `401`:** Blocks Phase 4 Staging deploy and Phase 5 live smoke tests (see Section 6).
2. **External Blocker — `FIX-P0-26`:** Remains `BLOCKED — RELEASE SIGNING CREDENTIALS MISSING` (no production Android keystore or Apple Developer signing credentials).
3. **Production Deployment:** Explicitly prohibited in this task; Production (`jlqbenwojcgbloamfyis`) remains untouched at 33 migrations (`20261210000100`), `yolchi-tutor` v22, `learning-notifications` v1 (`verify_jwt: false`, absent on Staging).
4. **Pre-existing Upstream Observations (out of merge scope, tracked transparently):**
   - `mobile/lib/features/lesson/computer_literacy_practice_widget.dart:968`: `task.contains('o‘chir')` matches as a substring inside `'ko‘chiring'`.
   - `content/logic/published.json` (PR `#9`): uses `multiple_choice` lesson questions only (`0` `text_input`) and bilingual lesson explanations without per-distractor `mistakeFeedbackByOption`.
   - `src/features/onboarding/OnboardingView.tsx:161`: variant-prefixed `disabled:...!` Tailwind utilities remain from PR `#11–#14` (unflagged by `w5_b1`).
   - `.github/workflows/ci.yml` executes `yolchi-tutor` Deno checks; `supabase/functions/learning-notifications/providers_test.ts` passed standalone (`2/2`, `32ms`).
   - Follow-up Draft PR URL and GitHub Actions CI run results for this branch are reported in the delivery summary alongside the final pushed HEAD SHA.
