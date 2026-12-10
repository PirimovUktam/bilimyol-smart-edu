# BilimYo‘l Smart Edu — Wave 3 · Batch `W3-B1` Detailed Engineering Report

- **Repository:** `PirimovUktam/bilimyol-smart-edu`
- **Branch & Worktree:** `fix/wave-3-b1-yolchi-ai-reliability` @ `C:\Users\user\.gemini\antigravity\worktrees\Bilimyol\fix_wave_3_b1_yolchi_ai_reliability` (based on `e69afca1d1a22555bfd04778cfd60998ca1eb57c`)
- **Code Commit:** `84b0384` (`84b03843942770e9610afc41ef234e9845402574`)
- **Audit Baseline (`READ-ONLY`, untouched):** `5c22343b2246dedcee7866cd11931c48346cf65c` (`49.28 / 100`, `121` total findings)
- **Batch Scope (`5 / 5 FIXED_LOCAL`):** `FIX-P0-16`, `FIX-P0-18`, `FIX-P1-02`, `FIX-P1-25`, `FIX-P1-45`

---

## 1. Remediated Findings (`5 / 5 FIXED_LOCAL`)

1. **`FIX-P0-16` — Global Fallback Cache Poisoning & API Key Isolation (`FIXED_LOCAL`)**
   - **Cache Integrity & Recovery:** Extended `public.generated_lessons` with `provider`, `generation_mode`, `cache_scope`, `expires_at`, and `is_fallback`, added isolated indexes (`idx_gen_lessons_isolated_cache_lookup`, `idx_gen_lessons_cache_scope`), and tightened `public.learner_generated_lessons` to filter `gl.course_id <> 'course_math_01' AND gl.is_fallback = false AND gl.generation_model <> 'deterministic-fallback'`. In `supabase/functions/yolchi-tutor/index.ts`, transient `503`/timeout outages (`getDeterministicLessonForClient`) never write `deterministic-fallback` into `public.generated_lessons` or `public.questions`, and cache reads filter `is_fallback = false`, `generation_model <> 'deterministic-fallback'`, `expires_at > now` (with `Date.parse` offset validation), and exact `(course_id, skill_id, topic, level, difficulty, generation_mode, created_by, provider, generation_model)` isolation. On Web (`src/app/store/useLessonStore.ts`, `src/core/runtime/tutorHistory.ts`), deterministic fallback lessons are excluded from `liveRuntimeLessons` cache and `clearTutorHistory` is registered with `registerSessionResetHandler`.
   - **API Key & SSRF Isolation:** Refactored `buildProviderChain` (`supabase/functions/yolchi-tutor/index.ts`) so `GEMINI_API_KEY` targets solely `generativelanguage.googleapis.com` (`x-goog-api-key`), while custom `AI_BASE_URL` + `AI_API_KEY` and `OPENCODE_API_KEY` + `OPENCODE_BASE_URL` use `Authorization: Bearer` with strict `normalizeHttpsBaseUrl` SSRF validation (requiring `https:`, blocking userinfo, query/fragment, `localhost`/`.local`/`.internal`/`.localdomain`/`.arpa`/`metadata`, single-label hosts, and IPv4/IPv6 private/loopback/link-local/CGNAT/TEST-NET/multicast/IPv4-mapped addresses). Zero secrets appear in logs, telemetry, or client error payloads.

2. **`FIX-P0-18` — AI Non-Authoritative Assessment Boundary (`FIXED_LOCAL`)**
   - **PostgreSQL Authority Boundary:** Migration `#38` (`supabase/migrations/20261205000100_w3_b1_yolchi_ai_reliability_and_boundary.sql`) creates `public.ai_practice_items` (`REVOKE ALL` from `PUBLIC, anon, authenticated`; `service_role` only) and formative RPC `public.submit_ai_practice_attempt(TEXT, INTEGER)` (`SECURITY DEFINER`), enforcing `auth.uid()` ownership (`42501` on foreign owner) and returning `{ item_id, is_correct, formative_only: true, official_xp_awarded: 0, official_mastery_changed: false, explanation }` with zero mutation of `answer_attempts`, `learner_skill_scores`, `lesson_progress`, `reinforcement_attempts`, `gamification_profiles`, or `daily_learning_stats`.
   - **Canonical Isolation:** Added `public.questions.is_curated` (`DEFAULT true`, backfilling AI-prefixed rows to `false`), filtered `learner_questions` and `admin_questions` (`is_curated = true AND id !~ '^(q_ai_|q_gen_|q_reinf_|q_fallback_|ai_q_)'`), and hardened `submit_answer_attempt`, `complete_lesson`, `complete_reinforcement`, `resolve_reinforcement_target`, `is_choice_question`, and `resolve_mistake_context` to reject `generated_lessons` and non-curated AI IDs while preserving Math Pilot, curated English, placement tests, and W0–W2 answer-key isolation.
   - **Web & Flutter Alignment:** `useLessonStore.ts`, `SubmitLessonAnswerUseCase.ts`, `SupabaseLearnerRepository.ts`, `InMemoryLearnerRepository.ts`, `InteractiveLessonView.tsx`, `LessonCompletionModal.tsx` (Web) and `providers.dart`, `submit_lesson_answer_use_case.dart`, `supabase_learner_repository.dart`, `in_memory_learner_repository.dart`, `interactive_lesson_screen.dart` (Flutter) route formative AI/fallback lessons to `submit_ai_practice_attempt` or local `0`-XP formative evaluation, never call `complete_lesson` / `markLessonCompleted`, and suppress official reinforcement modals.

3. **`FIX-P1-02` — `/pitch` Fake AI Chatbot, Gemini Priority & Hallmark UI Gate (`FIXED_LOCAL`)**
   - **Provider Priority:** `buildProviderChain` (`supabase/functions/yolchi-tutor/index.ts`) prioritizes `GEMINI_API_KEY` ahead of `AI_BASE_URL` and `OPENCODE_API_KEY`.
   - **`/pitch` Real Chatbot & Honesty:** Removed `setTimeout(..., 700)` fake Gemini simulation and stale `Gemini 2.5 Flash` strings from `src/features/pitch/PitchShowcaseView.tsx` and `src/features/pitch/DemoShowcaseView.tsx`. Wired `#ai-chatbot` directly to `GeminiAITutorService.askTutor` with `ASK_TIMEOUT_MS = 15000`, `AbortController`, cancel guard (`cancelledControllersRef`), loading indicator, `401` (`tutor.unauthorized` + login CTA), `503`/timeout retry UI (`role="alert"`), honest `Demo / Oflayn rejim` status badge, and zero API keys in the frontend bundle.
   - **Hallmark UI Gate:** Remediated Floor/Reflex rules on `PitchShowcaseView.tsx` (`--color-pitch-*` tokens in `src/index.css`) while preserving W2-B4 `B2C — Live MVP` and `Phase 2 Roadmap` badges (`sloplint --tier floor`: `0 FAIL, 0 REFLEX, 0 WARN`).

4. **`FIX-P1-25` — Honest Provider Identity & Non-PII AI Observability (`FIXED_LOCAL`)**
   - **Server Telemetry & `ai_tutor_logs`:** `callGeminiAPI` / `yolchi-tutor/index.ts` records and returns `{ provider, model, isFallback, isDeterministicFallback, status, latencyMs, errorCategory }` across all `5` actions (`generate_lesson`, `generate_question`, `generate_reinforcement`, `diagnose_mistake`, `askTutor`) and error responses, persisting non-PII records into `bilimyol_private.ai_tutor_logs` via `public.log_ai_tutor_event(...)` (`service_role` only; zero prompt text, PII, access tokens, or API keys).
   - **Client Identity Honesty:** Web and Flutter `IAITutorService`, `DemoAITutorService`, `GeminiAITutorService`, and `SupabaseAITutorService` report `'deterministic-fallback'` on fallback and `'unknown'` (never fabricating `'gemini-3.6-flash'`) when metadata is absent; `YolchiAIChatView`, `YolchiAIPanel`, `PitchShowcaseView`, `AITutorScreen`, and `YolchiAiSheet` render accurate provider/model/latency badges.

5. **`FIX-P1-45` — Collision-Safe AI Question IDs & Approved Media Security (`FIXED_LOCAL`)**
   - **UUID Identity & Non-Upsert Storage:** Replaced `q_ai_${Date.now()}_${i+1}` with collision-safe `crypto.randomUUID()` IDs (`lesson_ai_<uuid>`, `ai_q_<uuid>`, `ai_q_fb_<uuid>`) inserted atomically into `public.ai_practice_items` with `user_id` scope before `generated_lessons` persistence (never blind `.upsert()` into `public.questions`, preventing cross-user or cross-course overwrites even on same-ms parallel runs).
   - **Approved Media Enforcement:** Routed all AI lesson step, question, and flashcard media through unified `readApprovedLessonMedia` / `sanitizeFlashcards` / `sanitizeStepMedia` / `sanitizeQuestionMedia` (`supabase/functions/yolchi-tutor/learner-content.ts`), Web (`src/domain/entities/LessonMedia.ts`, `useLessonStore.ts`, `InteractiveLessonView.tsx`, `FlashcardDeck.tsx`), and Flutter (`mobile/lib/domain/entities/lesson_media.dart`, `SupabaseLessonRepository`), stripping arbitrary external URLs, private/internal IPs, and IP-beacons while preserving `/lesson-media/...` assets.

---

## 2. Database Migration

- **Migration `#38`:** `supabase/migrations/20261205000100_w3_b1_yolchi_ai_reliability_and_boundary.sql` (forward-only, `2x` idempotent, safe on `Cloud-Default` & `Legacy-Grant`; historical migrations `#1`–`#37` untouched).
  - Extends `public.generated_lessons` (`provider`, `generation_mode`, `cache_scope`, `expires_at`, `is_fallback`) + isolated lookup indexes; hardens `public.learner_generated_lessons` (`is_fallback = false`, `generation_model <> 'deterministic-fallback'`).
  - Creates `public.ai_practice_items` (`service_role` only) and `public.submit_ai_practice_attempt(TEXT, INTEGER)`.
  - Creates `bilimyol_private.ai_tutor_logs` (`service_role` only) and `public.log_ai_tutor_event(...)`.
  - Adds `public.questions.is_curated` and isolates AI lessons/IDs from `learner_questions`, `admin_questions`, `submit_answer_attempt`, `complete_lesson`, `complete_reinforcement`, `resolve_reinforcement_target`, `is_choice_question`, and `resolve_mistake_context`.
- **SQL Regression Suite:** `supabase/tests/w3_b1_ai_boundary_and_logs_regression.sql` (plus `supabase/tests/w0_b1_security_and_reinforcement_regression.sql` parity update).

---

## 3. Verification Results

| Layer | Command | Result |
|---|---|---|
| Curriculum & Media | `node scripts/validate-english-curriculum.mjs` | `EXIT=0` (`[OK schema+curriculum]`) |
| Curriculum & Media | `python scripts/verify-english-media.py` | `EXIT=0` (`ALL ENGLISH MEDIA & CURRICULUM VERIFICATION CHECKS PASSED.`) |
| Curriculum & Media | `node scripts/validate-all-curricula.mjs` | `EXIT=0` (`4 subjects \| 58 client lessons \| <=40% Option-A share \| 0 spoilers \| >=2 lessons/skill \| 1:1 Web/Mobile/SQL parity`) |
| PostgreSQL `17.11` | Disposable `Cloud-Default` & `Legacy-Grant` | `38/38` migrations + `2x` idempotency (`20261205000100`); **`19/19` SQL suites x 2 = `38/38` runs passed** (`0` leftover `postgres.exe`) |
| Deno Edge Functions | `deno check --no-lock supabase/functions/yolchi-tutor/index.ts` & `deno test --no-lock --allow-env --allow-read supabase/functions/yolchi-tutor/` | `EXIT=0` (`ok \| 15 passed \| 0 failed`) |
| Web Static & Unit Tests | `npm run typecheck`, `npm run typecheck:tests`, `npm run lint`, `npm test` | `0` TS errors (`typecheck` & `typecheck:tests`), `0` lint errors (`9` pre-existing warnings), **`70/70` Vitest files, `438/438` tests** (`11/11` `w3_b1_client_ai_boundary_and_media.test.tsx`, `2/2` `w3_b1_ai_tutor_ui_telemetry.test.tsx`, `11/11` `w3_b1_pitch_chatbot.test.tsx`) |
| Web Build & Bundle | `npm run build`, `npx vitest run src/__tests__/W0B2BundleAnswerKeyIsolation.test.ts` | `2392` modules built (`0` errors); post-build `W0-B2` **`6/6` passed** |
| Web E2E & Browser (Playwright) | `npm run test:e2e` (Playwright headless Chromium `1440x900` & `390x844`) | `EXIT=0`: all `4` E2E suites passed (`product-tour.mjs` `42` groups / `0` page errors, `journey.mjs` `88` assertions, `pitch-chatbot.mjs` `/pitch & /demo` `0` console/page errors & `0` horizontal overflow at `1440x900` & `390x844`, pilot knowledge map `7 PASS`) |
| Hallmark Design Gate | `sloplint.mjs`, `refcheck.mjs --errors`, `theme.mjs validate` | `sloplint.mjs src/features/pitch/PitchShowcaseView.tsx --tier floor` (`0 FAIL, 0 REFLEX, 0 WARN`); default `sloplint.mjs` (`0 FAIL, 0 REFLEX, 32 WARN`); `sloplint --render` (`2 FAIL` out-of-scope `PreferencesBar.tsx select.preference-control` & `FAIL 58` 193-word presentation deck; `0` `PitchShowcaseView` contrast/wrapping/sticky/overflow FAILs in M3 temporary `puppeteer-core` probe; absent on final lockfile-clean tree); `refcheck.mjs --errors` (`Exit 1`: `1` pre-existing `SKILL.md:1` error, `0` new); `theme.mjs validate` (`Exit 1` on `src/index.css`/`PitchShowcaseView.tsx` due to missing Hallmark header block); live `/browser` DevTools unavailable (Playwright headless used) |
| Flutter Mobile | `flutter analyze --no-pub --fatal-infos`, `flutter test --no-pub -j 4` | `No issues found!`; **`577` passed, `2` env-gated skips (`mobile/test/integration/local_supabase_test.dart`), `0` failed** |
| Repo Hygiene | `git diff --check`, secret scan, lockfiles & historical migrations | Clean (`0` whitespace issues, `0` secrets); `package.json`, `package-lock.json`, `pubspec.yaml`, `pubspec.lock`, `deno.lock`, migrations `#1`–`#37`, and `global_ai_hackathon_jury` untouched |

---

## 4. Remaining Caveats, Blocked & Open Scope

- **Environment / Unverified:** Staging and production Supabase environments are `UNVERIFIED` (not modified). Paid live Gemini / OpenCode API calls were not made per R1 (`mock/stub` + local tests only). Physical mobile device / live emulator UI visuals and live `/browser` DevTools remain `UNVERIFIED` (Playwright headless Chromium used).
- **Blocked:** `FIX-P0-26` (release keystore & CI production secrets) remains **`BLOCKED`** from `W0-B4`.
- **Cumulative Repository Totals:** **`57 / 121 FIXED_LOCAL`** (`21 P0`, `27 P1`, `9 P2`, `0 P3`), **`1 / 121 BLOCKED`** (`FIX-P0-26`), **`63 / 121 OPEN`** (`6 P0`, `28 P1`, `21 P2`, `8 P3`), `0 VERIFIED_STAGING`, `0 VERIFIED_PRODUCTION`. Baseline `49.28 / 100 (NO-GO)` preserved.
- **Stop Point:** Batch `W3-B1` is `5 / 5 FIXED_LOCAL`. Stopping cleanly prior to `W3-B2`.
