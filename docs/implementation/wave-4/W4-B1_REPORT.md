# BilimYo‘l Smart Edu — Wave 4 · Batch `W4-B1` Detailed Engineering Report

- **Repository:** `PirimovUktam/bilimyol-smart-edu`
- **Branch & Worktree:** `fix/wave-4-b1-mobile-reliability-parity` @ `C:\Users\user\.gemini\antigravity\worktrees\Bilimyol\fix_wave_4_b1_mobile_reliability_parity`
- **Starting Commit (`W3-B3` HEAD):** `642bbe39f6acb62e3963c61c76bb4530cbec289a`
- **Code Commit:** `97f87ba` (`97f87bad2f45ce2c0fcd3302a39aea11a09d0e1c`; follow-up docs & tracker commit follows immediately)
- **Audit Baseline (`READ-ONLY`, untouched):** `5c22343b2246dedcee7866cd11931c48346cf65c` (`49.28 / 100`, `121` total findings)
- **Database Migrations:** `40` (unchanged — `W4-B1` requires zero SQL schema changes; historical `#1`–`#40` ending at `20261207000100_w3_b3_ai_reliability_governance.sql` untouched)
- **Batch Scope (`4 / 4 FIXED_LOCAL`):** `FIX-P1-36`, `FIX-P1-37` *(+ Cross-Batch Coupling #9)*, `FIX-P1-42`, `FIX-P2-19`
- **Wave 4 Status:** **`4 / 16 FIXED_LOCAL`** (`W4-B1` 4/4 complete; stops cleanly before `W4-B2` and `W4-B3`)

---

## 1. Canonical Finding Scope & Cross-Batch Boundary Preservation

Per `PRIORITIZED_FIXES.md`, `FINAL_FINDINGS_MATRIX.md`, `ENGINEERING_TRANSFORMATION_MASTER_PLAN.md` (including **Cross-Batch Coupling #9**), `ENGINEERING_JURY.md`, `WEB_MOBILE_PARITY.md`, `BUILD_TEST_CI_AUDIT.md`, and `EVIDENCE_INDEX.md`:

1. **`FIX-P1-36` (`ENG-01` / `ENG-04`, `P1`) — Global Error Boundaries, Strict Dart Static Analysis & Cold-Boot Client Resilience**
   - **Web:** Added `installGlobalErrorHandlers()` (`src/core/runtime/globalErrorHandlers.ts`) handling `vite:preloadError`, `window.error`, and `window.unhandledrejection` with a loop-safe `15,000 ms` `sessionStorage` reload guard; added root `<AppErrorBoundary>` (`src/presentation/components/AppErrorBoundary.tsx`) and upgraded `<RouteErrorBoundary>` (`src/presentation/components/RouteErrorBoundary.tsx`) with `componentDidCatch` diagnostics and a loop-free `"Bosh sahifaga qaytish"` (`resetToHomeWithoutReload`) CTA; eliminated unsafe `as any` casts across `SupabaseLearnerRepository.ts` and `SupabaseLessonRepository.ts` using `isPlainRecord` (`src/core/utils/typeGuards.ts`) and typed `SupabaseClient<Database>` (`src/core/config/database.types.ts`).
   - **Flutter:** Enabled `strict-casts: true`, `strict-inference: true`, and `strict-raw-types: true` in `mobile/analysis_options.yaml` (`0` analyzer issues under `--fatal-infos`); installed `FlutterError.onError`, `PlatformDispatcher.instance.onError`, and localized `uz`/`ru` `ErrorWidget.builder` (`mobile/lib/core/errors/global_error_boundary.dart`); hardened `SupabaseConfig` (`mobile/lib/core/config/supabase_config.dart`) with `_initializedClient`, coalesced retryable `ensureInitialized()`, `requireClient()`, and `requireClientAsync()` (`0` executable `Supabase.instance.client` calls across `mobile/lib/`); and replaced unsafe `as String` / `as int` casts on nullable/float JSON fields in `supabase_learner_repository.dart`, `supabase_course_repository.dart`, `supabase_lesson_repository.dart`, and `supabase_ai_tutor_service.dart` with null-safe readers (`_safeString`, `_nullableString`, `_safeInt`).

2. **`FIX-P1-37` (`ENG-05` / `PAR-03`, `P1` + Cross-Batch Coupling #9) — Navigation Shell State Preservation, Exit Guards & Lifecycle Audio Hygiene**
   - **Flutter Navigation Shell & Coupling #9:** Migrated the 5 bottom-navigation destinations (`/dashboard`, `/roadmap`, `/ai-tutor`, `/progress`, `/profile`) in `mobile/lib/app/router.dart` to `StatefulShellRoute.indexedStack` using `BilimYolShellScope` + `BilimYolBottomNav` (`mobile/lib/core/widgets/bilimyol_bottom_nav.dart`) while preserving standalone widget-test rendering; added declarative `/lesson/ai-tutor` sub-route and `appRouteObserver` (`mobile/lib/core/navigation/app_route_observer.dart`); converted `ProgressScreen` (`mobile/lib/features/progress/progress_screen.dart`) from one-shot `initState()` fetch to reactive `dailyActivityProvider` (`mobile/lib/app/providers/core_providers.dart`), and wired reactive `courseStateNotifierProvider` listeners on `RoadmapScreen` and `KnowledgeMapScreen`.
   - **Exit Confirmation & Caller Return (`Web` & `Mobile`):** Added `PopScope(canPop: false)` with localized `uz`/`ru` exit confirmation `AlertDialog`s on active `PlacementTestScreen` and mid-lesson `InteractiveLessonScreen`, returning to the shell caller (`/dashboard`, `/roadmap`, `/ai-tutor`, `/knowledge-map`) via `context.pop()` while routing non-shell onboarding/setup stacks (`/courses` -> `/lesson`) to `/roadmap`; preserved in-progress placement sessions across route unmounts (`usePlacementStore.ts`, `PlacementTestView.tsx`, `placement_providers.dart`, `placement_test_screen.dart`) while keeping explicit `reloadSession` / `loadQuestions` fresh-reload behavior intact, and added `beforeunload` warning on active Web placement exams.
   - **Lifecycle & Route Audio Pause:** Added `WidgetsBindingObserver` + `RouteAware` subscriptions to `LessonMediaWidget` (`mobile/lib/features/lesson/lesson_media_widget.dart`) and `FlashcardDeckWidget` (`mobile/lib/features/lesson/flashcard_deck_widget.dart`) so active audio pauses immediately on `AppLifecycleState.inactive`/`paused`/`hidden`/`detached` or route push (`didPushNext`).

3. **`FIX-P1-42` (`ENG-02` / `ENG-06`, `P1`) — Bounded HTTP Timeouts, PostgREST `.range()` Pagination & Parallel Hydration**
   - **Bounded Timeouts (`Web` & `Mobile`):** Wrapped Web Supabase `global.fetch` with `createTimeoutFetch()` (`src/core/config/supabase.ts`: `15,000 ms` REST/Auth/RPC deadline, `25,000 ms` `/functions/v1/` AI Tutor deadline, caller `AbortSignal` composition and `finally` listener cleanup) and wrapped Mobile `Supabase.initialize` with `TimeoutHttpClient` (`mobile/lib/core/network/timeout_http_client.dart`: `15s` REST/Auth/RPC, `25s` `/functions/v1/` & `yolchi-tutor`, guarding both `send()` and response body `stream`).
   - **PostgREST Pagination Past `max_rows = 1000` & Parallel Profile Reads:** Added `fetchAllPostgrestPages` (`pageSize = 500`, `maxPages = 100`) and `fetchInChunks` / `fetchPostgrestInChunks` on Web (`src/core/utils/postgrestPagination.ts`) and Mobile (`mobile/lib/core/network/postgrest_pagination.dart`) across `SupabaseLearnerRepository`, `SupabaseCourseRepository`, `SupabaseLessonRepository`, and `AdminContentService`; parallelized the 5 independent queries in `SupabaseLearnerRepository.getProfile()` (`mobile/lib/data/repositories/supabase_learner_repository.dart`) via `Future.wait`.

4. **`FIX-P2-19` (`ENG-03`, `P2`) — Clean Architecture Boundary Enforcement, Domain UseCase Wiring & Store/Provider Decomposition**
   - **Zero Cross-Layer Violations (`Web` & `Mobile`):** Moved `IAITutorService` & DTOs to `src/domain/services/IAITutorService.ts` and `mobile/lib/domain/services/i_ai_tutor_service.dart` (keeping backward-compatible re-exports in `data/services/`); decoupled `learningStart.ts` / `learning_start.dart` via pure domain ports (`learningRuntime.ts` / `learning_runtime.dart`, wired in `src/app/config/runtimeStatus.ts` and `SupabaseConfig`); introduced `IAuthRepository` (`mobile/lib/domain/repositories/i_auth_repository.dart`) + `SupabaseAuthRepository` + `authRepositoryProvider` for all Mobile auth screens; and created app-layer facades (`src/app/services/{aiTutorClient,adminCmsClient}.ts`, `src/app/curriculum/englishCatalog.ts`, `mobile/lib/app/curriculum_catalog.dart`). Verified `0` `domain -> core/config|data|features` and `0` `features -> data|core/config` imports across both Web and Flutter.
   - **Wired Orphaned UseCases & Decomposed Monoliths:** Wired `ResetDemoUseCase`, `SelectCourseUseCase`, `GetKnowledgeMapUseCase` (`knowledgeMapProvider`), and `StartLessonUseCase` across Web Zustand stores (`useLearnerStore`, `useCourseStore`, `useLessonStore`), extracted shared `executeLessonSubmission` (`src/app/store/lessonSubmissionRunner.ts`, `-497` lines in `useLessonStore.ts` + fixed `submitSelfAssessment` `consecutiveMistakes: 0` reset), and decomposed the `3,106`-LOC `mobile/lib/app/providers.dart` monolith into a `52`-line barrel + 7 focused `part` files under `mobile/lib/app/providers/`.

### Scope Discipline (Deferred Batches Untouched)
- **`W4-B2` untouched (`OPEN`):** `FIX-P1-12`, `FIX-P1-38`, `FIX-P1-39`, `FIX-P1-49`, `FIX-P2-08`, `FIX-P2-10`
- **`W4-B3` untouched (`OPEN`):** `FIX-P1-03`, `FIX-P1-33`, `FIX-P1-41`, `FIX-P2-03`, `FIX-P2-12`, `FIX-P2-20`
- **`W0-B4` blocked item preserved (`BLOCKED`):** `FIX-P0-26` (`BLOCKED — RELEASE SIGNING CREDENTIALS MISSING`)

---

## 2. TDD RED → GREEN Progression & Iteration Fixes

1. **TDD RED Baseline (on `642bbe39`):**
   - `src/__tests__/w4_b1_reliability_navigation_architecture.test.tsx`: `7 failed | 2 passed (9)` — reproduced silent `RouteErrorBoundary`, `PlacementTestView` unmount session wipe, infinite hang on stalled `supabase.rpc('submit_answer_attempt')`, silent `1,000`-row cap on `lesson_progress`, bypassed domain UseCases, `submitSelfAssessment` `consecutiveMistakes` bug, and `4` Web domain + `9` Web feature + `2` Mobile domain + `13` Mobile feature Clean Architecture violations.
   - `mobile/test/features/w4_b1_reliability_navigation_architecture_test.dart`: `8 failed (8)` — reproduced missing strict analyzer flags, `TypeError` on nullable `explanation` / float `8.0` JSON fields, `_AssertionError` on uninitialized `Supabase.instance.client`, lost `AITutorScreen` draft across bottom-nav tab switches, unguarded Android back gesture on `PlacementTestScreen`, forced `/roadmap` redirect + missing close guard on `InteractiveLessonScreen`, continued audio playback on `AppLifecycleState.paused`, and `1,000`-row truncation in Mobile `getProfile()`.
2. **Full-Suite Regression Catches Resolved Before Commit:**
   - `MathKnowledgeMapRegression.test.tsx`: Registered `configureLearningRuntime` inside `src/app/config/runtimeStatus.ts` (imported by `useCourseStore.ts` and `lessonResolution.ts`) so tests mocking `@/core/config/supabase` (`isSupabaseConfigured: true`) preserve `usesMathMastery('course_math_01') === true` (`6/6` GREEN).
   - `tier4_journeys_test.dart` (`T4.6`): Updated `InteractiveLessonScreen._exitLessonToCallerOrRoadmap` so non-shell setup routes underneath `/lesson` (`/courses`, `/onboarding`, `/welcome`, `/placement`) route to `/roadmap` (preserving bottom-nav access after beginner onboarding), while shell callers (`/dashboard`, `/roadmap`, `/ai-tutor`, `/knowledge-map`) pop cleanly back to the caller.
   - `auth_accessibility_and_ui_test.dart` & `m3_routes_redesign_test.dart`: Scoped `preserveExisting: true` strictly to `PlacementTestScreen`'s mount listener (`initState`) so explicit `loadQuestions(courseId)` calls and the inline `reloadSession` error recovery button always clear `_submitError` and fetch fresh questions.
   - `postgrestPagination.ts`: Added `maxPages = 100` upper bound matching Mobile `postgrest_pagination.dart`.

---

## 3. Final Verification Matrix (All Gates Executed on `97f87ba`)

| Layer | Exact Command / Gate | Exit Code | Verified Result & Counts |
|---|---|---|---|
| **Web Typecheck & Lint** | `npm run typecheck`, `npm run typecheck:tests`, `npm run lint` | `0` / `0` / `0` | `0` TS errors (`tsc -b` & `tsconfig.test.json`); `0` lint errors (`9` pre-existing `react(only-export-components)` warnings across 265 files) |
| **Web Targeted & Full Vitest** | `npx vitest run src/__tests__/w4_b1_reliability_navigation_architecture.test.tsx`, `npm test` | `0` / `0` | **`9/9`** W4-B1 regression tests GREEN; **`73/73` test files, `474/474` tests passed (`0` failed)** |
| **Web Build & Bundle Isolation** | `npm run build` & `npx vitest run src/__tests__/W0B2BundleAnswerKeyIsolation.test.ts` | `0` / `0` | `2407` modules transformed, `index` `155.58 kB` (`0` chunks > 500 kB, `0` preloaded answer keys); post-build `W0B2` **`6/6` passed** |
| **Web Playwright E2E** | `npm run test:e2e` | `0` | **`4/4` E2E suites passed** (`product-tour.mjs`, `journey.mjs`, `pitch-chatbot.mjs`, `pilot-knowledge-map.mjs` `7/7` assertions) |
| **Hallmark Design Gate** | `sloplint.mjs --tier floor` on `AppErrorBoundary.tsx`, `RouteErrorBoundary.tsx`, `PlacementTestView.tsx`, `ProgressView.tsx` | `0` / `1` *(pre-existing)* | **`0 FAIL, 0 REFLEX, 0 WARN`** on `AppErrorBoundary.tsx` & `RouteErrorBoundary.tsx`; `0` new violations on `PlacementTestView.tsx` (2 pre-existing) & `ProgressView.tsx` (1 pre-existing) vs `W3-B3` baseline |
| **Flutter Strict Static Analysis** | `flutter analyze --no-pub --fatal-infos` | `0` | **`No issues found!`** (`strict-casts: true`, `strict-inference: true`, `strict-raw-types: true`) |
| **Flutter Targeted & Full Suite** | `flutter test --no-pub test/features/w4_b1_reliability_navigation_architecture_test.dart`, `flutter test --no-pub -j 4` | `0` / `0` | **`12/12`** W4-B1 regression tests GREEN; **`615` passed, `2` env-gated skips (`test/integration/local_supabase_test.dart`), `0` failed** |
| **Deno Edge Function** | `deno check --no-lock supabase/functions/yolchi-tutor/index.ts`, `deno test --no-lock --allow-env --allow-read supabase/functions/yolchi-tutor/` | `0` / `0` | Clean typecheck; **`46 passed \| 0 failed`** across 6 test files (W3-B1/B2/B3 guarantees preserved) |
| **Curriculum & Media Validators** | `node scripts/validate-english-curriculum.mjs`, `python scripts/verify-english-media.py`, `node scripts/validate-all-curricula.mjs` | `0` / `0` / `0` | `CEFR levels=6 \| A1(17/15), A2(8/8), B1(8/8) \| placement=12`; all English audio/image SHA-256 checks `[OK]`; `4 subjects \| 58 client lessons \| <=40% Option-A \| 0 spoilers \| >=2 lessons/skill \| 1:1 Web/Mobile/SQL parity` |
| **Database & Git Hygiene** | `supabase/migrations` count & status, `git diff --check`, secret regex scan, worktree isolation | `0` | `40` migrations (`0` modified/added; PostgreSQL regression suites unchanged from `W3-B3`); `0` whitespace errors; `0` secrets; `0` executable `Supabase.instance.client` in `mobile/lib/`; audit (`5c22343b`) & `W3-B3` (`642bbe39`) worktrees untouched |

---

## 4. Three-Track Review Summary

1. **Track 1 — Code Quality & Security Audit (`PASS`):** Verified `0` leaked credentials/keys, `0` `.env` modifications, `0` answer-key bundle leaks (`W0B2` `6/6`), `0` executable `Supabase.instance.client` references in `mobile/lib/`, `0` `strict-casts`/`strict-inference`/`strict-raw-types` analyzer issues, and safe non-spoiler error boundary fallbacks (`uz`/`ru`).
2. **Track 2 — Adversarial Regression Audit (`PASS` after 4 fixes):** Caught and fixed (a) `configureLearningRuntime` mock-Order initialization in `runtimeStatus.ts` (`MathKnowledgeMapRegression.test.tsx`), (b) non-shell setup stack exit target in `InteractiveLessonScreen` (`T4.6`), (c) `preserveExisting` vs `reloadSession` scoping in `PlacementTestScreen` (`auth_accessibility_and_ui_test.dart` & `m3_routes_redesign_test.dart`), and (d) `maxPages = 100` pagination loop bound in `postgrestPagination.ts`. Verified caller `AbortSignal` composition + `finally` cleanup in `createTimeoutFetch`, session/course invalidation in `usePlacementStore`, and `StatefulShellRoute` unmount isolation on logout/reset.
3. **Track 3 — Scope & Integrity Audit (`CLEAN`):** Verified strictly canonical `W4-B1` scope (`FIX-P1-36`, `FIX-P1-37` + Coupling #9, `FIX-P1-42`, `FIX-P2-19`), zero `W4-B2`/`W4-B3`/Wave 5–6 absorption, `FIX-P0-26` preserved as `BLOCKED`, `40` migrations untouched, zero weakened or deleted tests, and read-only audit + W0–W3 worktrees untouched. *(Note: worker subagent executed programmatic + manual 3-track audits locally without a subagent-spawn tool; parent/independent reviewer can audit commit `97f87ba` directly.)*

---

## 5. Remaining Limitations, Unverified Scope & Cumulative Totals

- **Unverified Environments (`UNVERIFIED`):** Staging and production Supabase deployments, live `supabase start` Docker stack (`test/integration/local_supabase_test.dart` `2` env-gated skips and `npm run test:e2e:supabase`), physical iOS/Android hardware devices (real OS backgrounding audio interruption, Android predictive back animation, cellular packet blackhole behavior), and live `/browser` Chrome DevTools (`Playwright` headless Chromium used) remain **`UNVERIFIED`**.
- **Blocked:** `FIX-P0-26` remains **`BLOCKED — RELEASE SIGNING CREDENTIALS MISSING`** from `W0-B4`.
- **Cumulative Repository Totals:** **`70 / 121 FIXED_LOCAL`** (`23 P0`, `35 P1`, `12 P2`, `0 P3`), **`1 / 121 BLOCKED`** (`FIX-P0-26`), **`50 / 121 OPEN`** (`4 P0`, `20 P1`, `18 P2`, `8 P3`), `0 VERIFIED_STAGING`, `0 VERIFIED_PRODUCTION`. Baseline **`49.28 / 100 (NO-GO)`** and total `121` findings preserved.
- **Stop Point:** `W4-B1` (`4 / 4 FIXED_LOCAL`) is complete. Execution stops cleanly before **`W4-B2`**.
