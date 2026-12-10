# BilimYo‘l Smart Edu — Wave 3 · Batch `W3-B1` Execution Report

- **Repository:** `PirimovUktam/bilimyol-smart-edu`
- **Branch:** `fix/wave-3-b1-yolchi-ai-reliability` (based on `e69afca1d1a22555bfd04778cfd60998ca1eb57c`, code commit `84b0384`)
- **Audit Baseline (`READ-ONLY`, untouched):** `5c22343b2246dedcee7866cd11931c48346cf65c` (`49.28 / 100`, `121` total findings)
- **Migration `#38`:** `supabase/migrations/20261205000100_w3_b1_yolchi_ai_reliability_and_boundary.sql`

---

## 1. Remediated Findings (`5 / 5 FIXED_LOCAL` in `W3-B1`)

- `FIX-P0-16` — Prevented transient `503`/timeout `deterministic-fallback` responses from poisoning `public.generated_lessons` or Web `liveRuntimeLessons`, enforced isolated cache keys (`provider`, `generation_model`, `generation_mode`, `created_by`, `course_id`, `skill_id`, `topic`, `level`, `difficulty`, `is_fallback = false`, `Date.parse` TTL `expires_at`), isolated `GEMINI_API_KEY` (`x-goog-api-key` -> `generativelanguage.googleapis.com`) from `AI_API_KEY` / `OPENCODE_API_KEY` (`Authorization: Bearer`) with `normalizeHttpsBaseUrl` SSRF blocking across `22` unsafe URL classes and `0` secrets in logs/errors, and cleared `tutorHistory` on session reset (`FIXED_LOCAL`; staging/production & paid live API `UNVERIFIED`).
- `FIX-P0-18` — Separated AI-generated content from curator-approved assessments via Migration `#38` (`public.ai_practice_items` `service_role`-only, formative `public.submit_ai_practice_attempt` returning `official_xp_awarded: 0` & `official_mastery_changed: false` with `42501` foreign-owner check, `public.questions.is_curated` + regex AI-prefix exclusion, and `generated_lessons` / non-curated removal from `submit_answer_attempt`, `complete_lesson`, `complete_reinforcement`, `resolve_reinforcement_target`, `is_choice_question`, `resolve_mistake_context`, `learner_questions`, and `admin_questions`) aligned end-to-end across Edge Function, Web, and Flutter while preserving Math Pilot, curated English, placement tests, and W0–W2 answer-key isolation (`FIXED_LOCAL`; staging/production `UNVERIFIED`).
- `FIX-P1-02` — Prioritized `GEMINI_API_KEY` ahead of `AI_BASE_URL` and `OPENCODE_API_KEY` in `buildProviderChain`, removed fake `setTimeout(..., 700)` Gemini simulation and stale `Gemini 2.5 Flash` claims from `PitchShowcaseView.tsx` and `DemoShowcaseView.tsx`, wired `/pitch` `#ai-chatbot` to real `GeminiAITutorService.askTutor` (`ASK_TIMEOUT_MS = 15000`, `AbortController`, cancel guard, `401`/`503`/timeout retry UI, honest `Demo / Oflayn rejim` badge, `0` frontend bundle secrets), and verified Hallmark static + Playwright E2E gates (`FIXED_LOCAL`; live `/browser` DevTools & staging/production `UNVERIFIED`).
- `FIX-P1-25` — Propagated real `{ provider, model, isFallback, isDeterministicFallback, status, latencyMs, errorCategory }` metadata across all `5` Edge actions and persisted non-PII records into `bilimyol_private.ai_tutor_logs` via `public.log_ai_tutor_event(...)` (`service_role`-only, `0` prompt text/PII/tokens/keys); stopped `DemoAITutorService`, `GeminiAITutorService`, and `SupabaseAITutorService` (Web & Flutter) from fabricating `'gemini-3.6-flash'`; and rendered honest provider/model/latency badges in Web and Mobile UI (`FIXED_LOCAL`; staging/production `UNVERIFIED`).
- `FIX-P1-45` — Replaced `q_ai_${Date.now()}_${i+1}` with collision-safe `crypto.randomUUID()` IDs (`lesson_ai_<uuid>`, `ai_q_<uuid>`, `ai_q_fb_<uuid>`) inserted atomically into `public.ai_practice_items` with `user_id` scope (`0` cross-user/cross-course overwrites), and routed all AI step, quiz, and flashcard media through `readApprovedLessonMedia` / `LessonMedia` validation across Edge, Web, and Flutter, stripping external/private-IP/beacon URLs while preserving `/lesson-media/...` assets (`FIXED_LOCAL`; staging/production `UNVERIFIED`).

Full engineering details: [docs/implementation/wave-3/W3-B1_REPORT.md](file:///C:/Users/user/.gemini/antigravity/worktrees/Bilimyol/fix_wave_3_b1_yolchi_ai_reliability/docs/implementation/wave-3/W3-B1_REPORT.md).

---

## 2. Database Migration

- **Migration `#38`:** `supabase/migrations/20261205000100_w3_b1_yolchi_ai_reliability_and_boundary.sql` (forward-only, `2x` idempotent, `Cloud-Default` & `Legacy-Grant` verified; historical `#1`–`#37` untouched). Adds `generated_lessons` cache isolation columns & indexes, `public.ai_practice_items` + `public.submit_ai_practice_attempt`, `bilimyol_private.ai_tutor_logs` + `public.log_ai_tutor_event`, and `public.questions.is_curated` + non-authoritative assessment boundary across all official scoring RPCs and views.

---

## 3. Verification Results

- **PostgreSQL `17.11` (Disposable Local Cluster):** `38/38` migrations + `2x` idempotency (`20261205000100`) across `Cloud-Default` & `Legacy-Grant`; **`19/19` SQL suites × `2` postures = `38/38` runs passed** (`0` leftover `postgres.exe`).
- **Deno Edge Function:** `deno check --no-lock supabase/functions/yolchi-tutor/index.ts` (`EXIT=0`), `deno test --no-lock --allow-env --allow-read supabase/functions/yolchi-tutor/` (**`15 passed | 0 failed`**).
- **Web, E2E & Curricula:** `npm run typecheck` (`0`), `npm run typecheck:tests` (`0`), `npm run lint` (`0` errors, `9` pre-existing warnings), `npm test` (**`70/70` files, `438/438` tests**), `npm run build` (`2392` modules, `0` errors; post-build `W0B2BundleAnswerKeyIsolation.test.ts` **`6/6`**), `npm run test:e2e` (all `4` E2E suites passed incl. `pitch-chatbot.mjs` `/pitch & /demo` at `1440x900` & `390x844` with `0` console/page errors & `0` horizontal overflow), `validate-english-curriculum.mjs` (`0`), `verify-english-media.py` (`0`), `validate-all-curricula.mjs` (`0`).
- **Hallmark & Browser:** `sloplint.mjs src/features/pitch/PitchShowcaseView.tsx --tier floor` (`0 FAIL, 0 REFLEX, 0 WARN`), default `sloplint.mjs` (`0 FAIL, 0 REFLEX, 32 WARN`), `sloplint --render` (`2 FAIL` out-of-scope `PreferencesBar.tsx select.preference-control` & `FAIL 58` 193-word presentation deck; `0` `PitchShowcaseView` contrast/wrapping/sticky/overflow FAILs in M3 temporary `puppeteer-core` check; absent on final lockfile-clean tree where Playwright headless verified rendering), `refcheck.mjs --errors` (`Exit 1`: `1` pre-existing `SKILL.md:1` error, `0` new), `theme.mjs validate` (`Exit 1` on `src/index.css`/`PitchShowcaseView.tsx` due to missing Hallmark header block); live `/browser` DevTools unavailable (Playwright headless used).
- **Flutter Mobile:** `flutter analyze --no-pub --fatal-infos` (`No issues found!`), `flutter test --no-pub -j 4` (**`577` passed, `2` env-gated skips in `local_supabase_test.dart`, `0` failed**).

---

## 4. Remaining Caveats, Blocked & Open Scope

- **Unverified / Blocked per R1:** Staging/production Supabase, physical mobile device visuals, live `/browser` DevTools, and paid live Gemini/OpenCode calls remain `UNVERIFIED/BLOCKED`. `FIX-P0-26` remains **`BLOCKED`** (`RELEASE SIGNING CREDENTIALS MISSING`).
- **Cumulative Repository Totals:** **`57 / 121 FIXED_LOCAL`** (`21 P0`, `27 P1`, `9 P2`, `0 P3`), **`1 / 121 BLOCKED`** (`FIX-P0-26`), **`63 / 121 OPEN`** (`6 P0`, `28 P1`, `21 P2`, `8 P3`), `0 VERIFIED_STAGING`, `0 VERIFIED_PRODUCTION`. Baseline `49.28 / 100 (NO-GO)` and total `121` findings preserved; stopped cleanly prior to `W3-B2`.
