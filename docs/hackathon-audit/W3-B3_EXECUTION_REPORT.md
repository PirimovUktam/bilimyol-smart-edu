# BilimYo‘l Smart Edu — Wave 3 · Batch `W3-B3` Execution Report

- **Repository:** `PirimovUktam/bilimyol-smart-edu`
- **Branch:** `fix/wave-3-b3-ai-reliability-governance` (based on `W3-B2` `HEAD` `2cd197f4bbe4dfafd885d8605369d6810d490b89`, code commit `1e90a0c` / `1e90a0c0351d7b3e85a7525672cb2fbed434c275`; docs & tracker commit follows immediately)
- **Audit Baseline (`READ-ONLY`, untouched):** `5c22343b2246dedcee7866cd11931c48346cf65c` (`49.28 / 100`, `121` total findings)
- **Migration `#40`:** `supabase/migrations/20261207000100_w3_b3_ai_reliability_governance.sql`

---

## 1. Remediated Findings (`4 / 4 FIXED_LOCAL` in `W3-B3`)

- `FIX-P1-26` — Parameterized `uz`/`ru`/`en` across `supabase/functions/yolchi-tutor/fallbacks.ts`, added `resolveRequestLanguage` + `tutorMessage(lang, key)` across all Edge `400`–`503` error paths, localized `handleGenerateQuestion`/`handleGenerateReinforcement`/`handleGenerateLesson` RU prompts & defaults, forwarded header-resolved `activeLang` as `p_language` in `diagnose_mistake` (`index.ts:900`), isolated `generate_lesson` `cache_scope` by `:${resolvedLang}` (`index.ts:1497-1516, 1766`), projected `*_ru` course/skill/math-pilot fields and `[скрыто]` redaction in `askTutor` while preserving prompt-injection language override defenses, localized Web `GeminiAITutorService.explainMistake` & `DashboardView` (`getLocalizedSkillName`), and localized Mobile `SupabaseAITutorService.explainMistake`/`generateLesson` defaults & errors (`FIXED_LOCAL`; staging/production & paid live AI `UNVERIFIED`).
- `FIX-P1-27` — Replaced the additive `69,000 ms` Edge cascade with a shared `MAX_CASCADE_DEADLINE_MS = 18000` (`<= 20s`), `MAX_DISTINCT_HOSTS = 2`, removal of the duplicate same-host `opencode` hop, `req.signal` + deadline `AbortController` propagation, and same-host `401`/`403`/`429`/`400` fast-fail in `yolchi-tutor/index.ts`; added `DEFAULT_TUTOR_TIMEOUT_MS = 25000` + `AbortController` across all 5 `GeminiAITutorService` methods (preserving `15000 ms` on `/pitch`), `AILessonGeneratingCard` (`25000 ms`), `useLessonStore`, `InteractiveLessonView`, `DashboardView`, `YolchiAIChatView`, and `YolchiAIPanel`; and added `25s` `.timeout()`, localized `FunctionException.status`/`TimeoutException` differentiation, and `lessonError` SnackBar/sheet surfacing in Mobile `SupabaseAITutorService`, `providers.dart`, `YolchiAiSheet`, and `AITutorScreen` (`FIXED_LOCAL`; staging/production & physical devices `UNVERIFIED`).
- `FIX-P1-29` — Added Migration `#40` (`20261207000100_w3_b3_ai_reliability_governance.sql`) creating `bilimyol_private.{tutor_quota_config, tutor_daily_limits, tutor_global_daily_usage, tutor_active_leases}` (`service_role`-only, RLS enabled), token columns on `bilimyol_private.ai_tutor_logs`, atomic 4-arg `consume_tutor_quota` (lock DAG: advisory lock -> global row -> user row, `Asia/Tashkent` daily bounds: `10` lesson / `100` general / `250k` user tokens, `10k` req / `20M` global tokens, `max 3` concurrent `30s` leases), `release_tutor_quota_slot`, and 15-arg `log_ai_tutor_event` (preserving backward-compatible 2-arg & 12-arg signatures); moved Edge quota charging strictly post-validation/authz/cache-hit with `finally` lease release, `429` + `Retry-After`, token accounting, and `APP_ENV=production` / `ENVIRONMENT=production` opt-in guard on `opencode` `*-free` (`FIXED_LOCAL`; staging/production `UNVERIFIED`).
- `FIX-P2-14` — Added `[functions.yolchi-tutor]` (`verify_jwt = true`) in `supabase/config.toml`, added safe placeholder `supabase/functions/.env.example` (explicitly unignored in `.gitignore:31-33` while `.env`/`.env.local` remain ignored), enforced per-request `getAllowedOrigins()` with localhost dev gating and pre-auth/pre-quota/pre-LLM `403` rejection on disallowed or `null` `Origin` (permitting absent `Origin` for Mobile) in `yolchi-tutor/index.ts`, and dropped `"User can CRUD own AI recommendations"` (`FOR ALL`) on `public.ai_recommendations` in Migration `#40` (`FIXED_LOCAL`; staging/production `UNVERIFIED`).

Full engineering details: [docs/implementation/wave-3/W3-B3_REPORT.md](file:///C:/Users/user/.gemini/antigravity/worktrees/Bilimyol/fix_wave_3_b3_ai_reliability_governance/docs/implementation/wave-3/W3-B3_REPORT.md).

---

## 2. Database Migration

- **Migration `#40`:** `supabase/migrations/20261207000100_w3_b3_ai_reliability_governance.sql` (forward-only, `2x` idempotent, `cloud_default` & `legacy_grant` verified; historical `#1`–`#39` untouched). Creates `bilimyol_private` quota/lease tables (`service_role`-only), adds `prompt_tokens`/`completion_tokens`/`total_tokens` to `ai_tutor_logs`, enforces atomic `consume_tutor_quota`, `release_tutor_quota_slot`, and `log_ai_tutor_event`, and replaces the dangling `FOR ALL` policy on `public.ai_recommendations` with read-only `SELECT` while keeping `REVOKE ALL` from `PUBLIC, anon, authenticated`.

---

## 3. Verification Results

- **PostgreSQL `17.11` (Disposable Local Cluster):** `40/40` migrations + `2x` idempotency (`#40`) + `seed.sql` across `cloud_default` & `legacy_grant`; **`21/21` SQL suites × `2` postures = `42/42` PASS (`0` FAIL)**; 10-session concurrent `psql` race (`allowed=3 denied_concurrency=7`); `0` leftover `postgres.exe`.
- **Deno Edge Function:** `deno check --no-lock supabase/functions/yolchi-tutor/index.ts` (`EXIT=0`), `deno test --no-lock --allow-env --allow-read supabase/functions/yolchi-tutor/` (**`46 passed | 0 failed`** across 6 test files), plus `7/7` standalone adversarial probes (`18s` real deadline, `<= 2` hosts, `79ms` abort, `403` pre-auth CORS, `429` `Retry-After`, `uz`/`ru`/`en` cache isolation, `diagnose_mistake` `p_language`).
- **Web, E2E & Curricula:** `npm test` (**`72/72` files, `465/465` tests**), `npm run typecheck` (`0`), `npm run typecheck:tests` (`0`), `npm run lint` (`0` errors, `9` pre-existing warnings), `npm run build` (`2392` modules, `0` errors; post-build `W0B2BundleAnswerKeyIsolation.test.ts` **`6/6`**), `npm run test:e2e` (**`4/4` E2E suites passed**), `validate-english-curriculum.mjs` (`0`), `verify-english-media.py` (`0`), `validate-all-curricula.mjs` (`0`).
- **Hallmark & Playwright Browser:** Playwright headless Chromium at `1440x900` & `390x844` on `/demo`, `/pitch`, `/login` (`6/6` pairs `ok: true`, `overflowPx: 0`, `0` console/page errors); Hallmark `theme.mjs validate` (`50/50 ok`), `sloplint --tier floor` (`0` new violations vs pre-edit baseline).
- **Flutter Mobile:** `flutter analyze --no-pub --fatal-infos` (`No issues found!`), `flutter test --no-pub -j 4` (**`603` passed, `2` env-gated skips in `local_supabase_test.dart`, `0` failed**), plus `14/14` `w3_b3_ai_tutor_timeout_and_localization_test.dart` & `2/2` standalone `AITutorScreen` probes.
- **Independent Review & Integrity:** `reviewer_w3_b3_wave1` (`REQUEST_CHANGES` on `.gitignore:31`, `generate_lesson` language cache key, & `ai_tutor_screen.dart` `lessonError` — all fixed in Iteration 2), `challenger_w3_b3_r2` (`PASS`), `auditor_w3_b3_final` (`CLEAN`), `reviewer_w3_b3_final` (`APPROVE`).

---

## 4. Remaining Caveats, Blocked & Open Scope

- **Unverified / Blocked:** Staging/production Supabase, live `supabase start` Docker stack, physical mobile devices, live `/browser` DevTools, and paid live Gemini/OpenAI/OpenCode calls remain `UNVERIFIED`. `FIX-P0-26` remains **`BLOCKED`** (`RELEASE SIGNING CREDENTIALS MISSING`).
- **Cumulative Repository Totals:** **`66 / 121 FIXED_LOCAL`** (`23 P0`, `32 P1`, `11 P2`, `0 P3`), **`1 / 121 BLOCKED`** (`FIX-P0-26`), **`54 / 121 OPEN`** (`4 P0`, `23 P1`, `19 P2`, `8 P3`), `0 VERIFIED_STAGING`, `0 VERIFIED_PRODUCTION`. Baseline `49.28 / 100 (NO-GO)` and total `121` findings preserved. **Wave 3 (`W3-B1` 5/5, `W3-B2` 5/5, `W3-B3` 4/4) is `14 / 14 FIXED_LOCAL` (Complete)**; execution stops cleanly before **Wave 4 (`W4-B1`)**.
