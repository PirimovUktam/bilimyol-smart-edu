# BilimYo‘l Smart Edu — Wave 4 · Batch `W4-B3` Detailed Engineering Report

- **Repository:** `PirimovUktam/bilimyol-smart-edu`
- **Branch & Worktree:** `fix/wave-4-b3-product-quality-retention` @ `C:\Users\user\.gemini\antigravity\worktrees\Bilimyol\fix_wave_4_b3_product_quality_retention`
- **Starting Commit (`W4-B2` HEAD):** `0f2d4826aa80a6d2a7e02633735de07b7069b6e7`
- **Implementation Commit:** `4d7405c` (`4d7405c538411c2109fd091b39312f7c2c956667`; separate documentation & tracker commit follows immediately)
- **Audit Baseline (`READ-ONLY`, untouched):** `5c22343b2246dedcee7866cd11931c48346cf65c` (`49.28 / 100`, `121` total findings)
- **Database Migrations:** `41` (unchanged; zero SQL schema changes required in `W4-B3`)
- **Batch Scope (`6 / 6 FIXED_LOCAL`):** `FIX-P1-03`, `FIX-P1-33`, `FIX-P1-41`, `FIX-P2-03`, `FIX-P2-12`, `FIX-P2-20`
- **Wave 4 Status:** **`16 / 16 FIXED_LOCAL`** (`W4-B1` 4/4 + `W4-B2` 6/6 + `W4-B3` 6/6 complete; stops cleanly before Wave 5)

---

## 1. Remediated Findings (`6 / 6 FIXED_LOCAL`, Commit `4d7405c`)

1. **`FIX-P1-03` (`PROD-05`, `P1`) — Daily Study Goal (`todayActiveMinutes / dailyMinutes`), Default `streak_days: 0` & Mobile `30s` Heartbeat (`FIXED_LOCAL`)**
   - **Web:** Rebound Dashboard Card 1 (`src/features/dashboard/DashboardView.tsx:177-184, 947-985`) from lifetime course completion % to `todayActiveMinutes / dailyTargetMinutes` (`profile?.dailyMinutes` guarded `> 0 ? ... : 15`, capped at `100%`), matching `learningDate(0)` (`Asia/Tashkent` UTC+5) without falling back to yesterday's row, adding `profile?.xp` / `profile?.lastActiveDate` refresh deps and loading/error/retry states; updated `InMemoryLearnerRepository.ts` (`recordDailyActivity` UTC+5 + `dailyActiveSeconds`) and `messages*.ts` (`dashboard.todayGoalMinutes`).
   - **Mobile:** Changed missing `streak_days` default from `1` to `0` in `mobile/lib/data/repositories/supabase_learner_repository.dart` and `in_memory_learner_repository.dart` (`_tashkentToday()` UTC+5 + `_heartbeatSecondsByDate`); added `recordSessionHeartbeat` / `getLearningReminders` / `setLearningReminders` on `ILearnerRepository` (`i_learner_repository.dart`); bound `dashboard_screen.dart` `"Bugungi maqsad"` to `dailyActivityProvider(7)` UTC+5 minutes (`{todayActiveMinutes} / {dailyGoalMinutes} daq`/`мин`); and wired `WidgetsBindingObserver` + UUIDv4 + `30s` periodic `recordSessionHeartbeat` + pause/inactive/hidden/detached/`dispose()` flush (`lessonId: lesson.isFormativePractice ? null : lesson.id`) into `interactive_lesson_screen.dart:45-226, 307-330`.
   - **Test Evidence:** Web `w4_b3_retention_and_analytics.test.tsx` (`5/5` passed), Mobile `w4_b3_mobile_stage1_test.dart` (`16/16`) & `w4_b3_mobile_stage2_test.dart` (`5/5`), plus `challenger_2` `PROBE-1` (`0 / 30 daq`, `dailyMinutes <= 0 -> 15`).

2. **`FIX-P1-33` (`UX-07`, `P1`) — Mobile Non-Auto-Advance, Explanation Reveal, Completion Modal, Mid-Lesson Reinforcement Pop & Unassessed Neutrality (`FIXED_LOCAL`)**
   - **Mobile Lesson & Reinforcement UX (`interactive_lesson_screen.dart`, `app_strings.dart`):** Stopped auto-advancing non-final correct quiz answers; rendered green (`c.successSoft`/`c.success`) `'Tushuntirish'`/`'Пояснение'` container in `_buildInlineAnswerReveal` until `'Keyingi qadam'`; replaced completion `SnackBar` + instant `context.go('/roadmap')` with a `barrierDismissible: false` completion `AlertDialog` showing XP & final explanation; and passed `completionActionLabel: s.backToLesson` (`'Darsga qaytish'`/`'Вернуться к уроку'`) + `onGoToDashboard: () => Navigator.of(ctx).pop()` to mid-lesson `ReinforcementSheet`.
   - **Unassessed Skill Neutrality (`knowledge_map_screen.dart`, `progress_screen.dart`):** Guarded unassessed skills (`scoreObj == null` / empty `scoresByCourse`) to render neutral `'Hali baholanmagan'` / `'—'` with `AppBadgeVariant.slate` instead of red `0%` / `c.error` indicators (preserving `LinearProgressIndicator` WCAG contrast).
   - **Test Evidence:** Mobile `w4_b3_mobile_stage1_test.dart` (`16/16`), `w4_b3_mobile_stage2_test.dart` (`5/5`), aligned E2E/curriculum/WCAG suites (`662` passed, `2` env-gated skips, `0` failed).

3. **`FIX-P1-41` (`ENG-10`, `P1`) — Yo‘lchi AI & Study-Time Contract Parity (`FIXED_LOCAL`)**
   - **Web:** Updated `SupabaseLessonRepository.getLessonByCourseAndSkill` (`src/data/repositories/SupabaseLessonRepository.ts:435-474`) to query `learner_generated_lessons` (non-Math, non-expired, without `is_locked`) and `liveRuntimeLessons` (excluding deterministic fallbacks); updated `ActiveLearningTracker.ts:10-126` to serialize `inFlightHeartbeat` and flush `<25s` exits on `stop()`/`visibilitychange`/`pagehide`/`beforeunload`; and updated `AppRouter.tsx:341-352` to pass `null` to `activeLearningTracker.setLesson` for `isDeterministicFallback` / `lesson_fallback_*` IDs (avoiding SQLSTATE `22023` while preserving course tracking).
   - **Mobile:** Removed stale manual `Bearer` header override and accepted HTTP `200` `isDeterministicFallback: true` in `supabase_ai_tutor_service.dart:183-190, 442-468`; replaced `getAnswerAttempts(12)` query in `ai_tutor_screen.dart:210-222` with in-memory `scoresByCourse`; aligned `in_memory_learner_persistence_test.dart` & `supabase_learner_repository.dart` to UTC+5; and rendered 0-min bar charts (`activityList.isNotEmpty`), Exercise Accuracy card, and 7-day streak badge threshold in `progress_screen.dart`.
   - **Test Evidence:** Web `w4_b3_retention_and_analytics.test.tsx` (`5/5`), `w4_b3_lesson_routing_and_profile.test.tsx` (`9/9`), `challenger_2` `PROBE-APPR-FALLBACK`, Mobile `w4_b3_mobile_stage1_test.dart` (`16/16`), and `challenger_1` `MOBILE-PROBE-2`.

4. **`FIX-P2-03` (`PROD-09`, `P2`) — Admin CMS Schema Validation & Structured Step/Reinforcement Editor (`FIXED_LOCAL`)**
   - **Service & Repository (`AdminContentService.ts`, `SupabaseLessonRepository.ts`):** Removed dummy step (`'Darsning nazariy qismi...'`) and reinforcement (`'Mavzuni to‘liq o‘zlashtirdingizmi?'`) fallbacks; added `validateAdminLessonPayload` & `validateLessonQuestion` rejecting dummy text/apostrophe variants, invalid step types, unknown `questionType` values outside `VALID_QUESTION_TYPES`, out-of-bounds `correctIndex`, blank options, and incomplete `text_input` answers; preserved `W0-B3` `requireAdminSession()` (`getUser()`) **before** payload validation in `saveLesson` (`lines 647-653`); enforced `validateAdminLessonPayload` inside `toggleLessonPublish(..., true)` across Demo & live `admin_lessons` (`lines 695-742`); and expanded `SupabaseLessonRepository.sanitizeSteps` (`lines 196-225`) to preserve `'concept'`, `'flashcard'`, and all `LessonStepType` values alongside legacy step types.
   - **UI (`AdminDashboardView.tsx`):** Added structured Lesson Steps & Reinforcement Exercise editors without dummy prefills, surfaced `formError` (`role="alert"`), cleared `interactiveQuestion` when switching away from `'interactive_question'` (`lines 321-336, 1347-1365`), and guarded missing `options` arrays on non-MCQ questions (`lines 1425-1474, 1527-1590`).
   - **Test Evidence:** `w4_b3_admin_cms_and_contracts.test.tsx` (`11/11`), `AdminCMSContentManagement.test.ts` (`5/5`), `AdminContentQueries.test.ts` (`4/4`), `W0B3AuthSessionAndRecoveryIsolation.test.tsx` (`5/5`), `w4_b2_admin_and_views.test.tsx` (`7/7`), plus `challenger_2` `PROBE-3`, `PROBE-4`, `PROBE-5`, `PROBE-9`, `PROBE-AUTH-ORDER`.

5. **`FIX-P2-12` (`ROAD-10`, `P2`) — Knowledge Map Multi-Node Skill Binding & Mobile `strongestSkill` (`FIXED_LOCAL`)**
   - **Web (`KnowledgeMapView.tsx:62-84, 233-282`, `messages*.ts`):** Aggregated all non-reinforcement nodes per skill (`done/total mavzu`/`тем`), computed `isCompleted`/`isLocked`/`isCurrent` across all matching nodes, and filtered out self-skill prerequisites.
   - **Mobile (`get_knowledge_map_use_case.dart`, `knowledge_map_screen.dart`):** Added optional `strongestSkill` to `KnowledgeMapData`, rendered `strongestSkillSummary` in `_KnowledgeOverviewHero`, and aggregated multi-node skill progress (`lessonsRatio`).
   - **Test Evidence:** Web `w4_b3_knowledge_map.test.tsx` (`1/1`), `MathKnowledgeMapRegression.test.tsx` (`6/6`), Mobile `w4_b3_mobile_stage1_test.dart` (`16/16`), `challenger_1` `PROBE-6` & `MOBILE-PROBE-3`.

6. **`FIX-P2-20` (`ENG-14`, `P2`) — Lesson Double-Fetch, Deep-Link `returnTo`, `vercel.json` Media Cache, Mobile `.svg` & Profile Parity (`FIXED_LOCAL`)**
   - **Web & Vercel (`useLessonStore.ts`, `AppRouter.tsx`, `InteractiveLessonView.tsx`, `ProfileView.tsx`, `vercel.json`):** Deduplicated concurrent `loadLesson` calls via `inFlightLesson` with session invalidation; saved/restored validated relative `bilimyol_return_to` across login/callback (cleared on `registerSessionResetHandler` & admin login); awaited `loadRoadmap` unconditionally on Math `F5` reload (`settledRoadmapKey !== sessionKey`) for `'visual_example'` restoration with `.finally` fallback; added `<LazyProfileView key={profile?.id ?? 'anon'}>`, `ProfileView` `useEffect` sync, and Demo Reset controls; and configured `vercel.json` caching (`max-age=86400, stale-while-revalidate=604800`) + exclusions from `max-age=0` & `/index.html` SPA rewrite for `/lesson-media/` and `/videos/`.
   - **Mobile (`lesson_media.dart`, `lesson_media_widget.dart`, `flashcard_deck_widget.dart`, `i_auth_repository.dart`, `supabase_auth_repository.dart`, `core_providers.dart`, `learner_providers.dart`, `profile_screen.dart`):** Supported `.svg` mapped to `.png` via `LessonMedia.resolveImageAssetPath`, sanitized flashcard image/audio sources, added `learningRemindersProvider` & `saveStudyPreferences`, and added Study Plan editor, Learning Reminders toggle, Password Reset CTA, and `signOutGlobal()` confirmation UI.
   - **Test Evidence:** Web `w4_b3_lesson_routing_and_profile.test.tsx` (`9/9`), `LighthouseAndAgenticCompliance.test.ts` (`5/5`), Mobile `w4_b3_mobile_stage1_test.dart` (`16/16`), `challenger_2` `PROBE-7`, `PROBE-RETURN-TO`, `PROBE-8`, `PROBE-10`, `PROBE-11`, `MOBILE-PROBE-4`.

---

## 2. Iteration 1 → Iteration 2 Review & Challenge Resolutions

- **Iteration 1 Findings (`reviewer_1: REQUEST_CHANGES`, `challenger_1: CHALLENGES_FOUND`):**
  1. **Critical (`reviewer_1` #1):** `AdminContentService.saveLesson` ran `validateAdminLessonPayload` before `requireAdminSession()` (`getUser()`), breaking `W0B3AuthSessionAndRecoveryIsolation.test.tsx:784`. **Fixed:** Moved `requireAdminSession()` before validation in `AdminContentService.ts:647-653`.
  2. **High (`challenger_1` #1 / `PROBE-3`):** `SupabaseLessonRepository.sanitizeSteps` coerced `'concept'` and `'flashcard'` to `'theory'`. **Fixed:** Added `VALID_LESSON_STEP_TYPES` preserving all `LessonStepType` + legacy values (`SupabaseLessonRepository.ts:196-225`).
  3. **Medium (`reviewer_1` #3 & `challenger_1` #2 / `PROBE-1` + Caveat #4):** `DashboardView.tsx:177-180` fell back to `activity[activity.length - 1]` and didn't guard `dailyMinutes <= 0`. **Fixed:** Removed last-item fallback and guarded `rawDailyMinutes > 0 ? rawDailyMinutes : 15`.
  4. **Medium (`challenger_1` #3 / `PROBE-4`):** `AdminContentService.validateLessonQuestion` accepted `'bogus'` `questionType`. **Fixed:** Enforced `VALID_QUESTION_TYPES` (`AdminContentService.ts:113-123, 178-181`).
  5. **Medium (`challenger_1` #4 / `PROBE-5` & `reviewer_1` #2):** `AdminDashboardView.tsx` left orphaned `interactiveQuestion` on step-type toggle and lacked `Array.isArray(options)` guards for non-MCQ edits. **Fixed:** Cleared `interactiveQuestion` on toggle/`handleSaveLesson` and guarded `options` arrays (`AdminDashboardView.tsx:321-336, 1347-1365, 1425-1474, 1527-1590`).
  6. **Low-Medium (`challenger_1` #5 / `PROBE-9`):** `AdminContentService.toggleLessonPublish(..., true)` bypassed payload validation on empty drafts. **Fixed:** Added `validateAdminLessonPayload` validation across Demo and live `admin_lessons` (`AdminContentService.ts:695-742`).
  7. **Low (`challenger_1` #6 / `PROBE-7`):** `InteractiveLessonView.tsx:334` skipped `loadRoadmap` await when a stale `roadmapError` existed. **Fixed:** Removed `&& !roadmapError` (`InteractiveLessonView.tsx:321-336`).
  8. **Edge Case (`challenger_1` Caveat #1):** `AppRouter.tsx:342-351` passed `lesson_fallback_*` IDs to `activeLearningTracker.setLesson`. **Fixed:** Passed `null` when `isDeterministicFallback === true || id.startsWith('lesson_fallback_')`.

All 8 items were verified resolved and `GREEN` in Iteration 2 across `reviewer_2`, `challenger_2`, and `auditor_2`.

---

## 3. Final Verification Matrix (Iteration 2 — Independently Executed)

| Layer | Exact Command / Gate | Exit Code | Verified Result & Counts |
|---|---|---|---|
| **Web Typecheck & Lint** | `npm run typecheck`, `npm run typecheck:tests`, `npm run lint` | `0` / `0` / `0` | `0` TS errors (`tsc -b` & `tsconfig.test.json`); `0` lint errors (`9` pre-existing `react(only-export-components)` warnings across `274` files) |
| **Web Targeted & Full Vitest** | Targeted W4-B3 + W0-B3 (`5` files) & `npm test` | `0` / `0` | **`31/31`** targeted (`5/5` retention, `1/1` knowledge map, `11/11` admin CMS, `9/9` lesson/routing/profile, `5/5` W0-B3); **`79/79` test files, `528/528` tests passed (`0` failed)** |
| **Web Build & Bundle Isolation** | `npm run build` & `npx vitest run src/__tests__/W0B2BundleAnswerKeyIsolation.test.ts` | `0` / `0` | `2409` modules transformed (`2.59s`), `0` errors; post-build `W0B2` **`6/6` passed** |
| **Web Playwright E2E** | `npm run test:e2e` | `0` | **`5/5` E2E suites passed** (`product-tour.mjs` `42` groups, `journey.mjs` `88` assertions, `pitch-chatbot.mjs`, `pilot-knowledge-map.mjs` `7/7`, `w4-b2-auth-callback-switch.mjs` Scenarios A, B & C; `0` errors) |
| **Flutter Static Analysis** | `flutter analyze --no-pub --fatal-infos` | `0` | **`No issues found!`** (`strict-casts`, `strict-inference`, `strict-raw-types`) |
| **Flutter Full Suite** | `flutter test --no-pub -j 4` | `0` | **`662` passed, `2` pre-existing env-gated skips (`local_supabase_test.dart`), `0` failed** (incl. `16/16` `w4_b3_mobile_stage1_test.dart` & `5/5` `w4_b3_mobile_stage2_test.dart`) |
| **Deno Edge Function** | `deno check --no-lock supabase/functions/yolchi-tutor/index.ts`, `deno test --no-lock --allow-env --allow-read supabase/functions/yolchi-tutor/` | `0` / `0` | Clean typecheck; **`46 passed \| 0 failed`** |
| **Curriculum & Media Validators** | `validate-english-curriculum.mjs`, `verify-english-media.py`, `validate-all-curricula.mjs` | `0` / `0` / `0` | `[OK schema+curriculum]`; `ALL ENGLISH MEDIA & CURRICULUM VERIFICATION CHECKS PASSED`; `[OK all-curricula] 4 subjects \| 58 client lessons \| <=40% Option-A \| 0 spoilers \| >=2 lessons/skill \| 1:1 Web/Mobile/SQL parity` |
| **Adversarial Probes & Hygiene** | `challenger_2` isolated probes (`2` files, `10/10` passed) + `auditor_2` diff/secret/worktree audit | `0` | `10/10` Web probes + `4/4` Mobile probes passed; `0` secrets/`.env`/`eslint-disable`/`@ts-ignore`/`.agents/teamwork/` in worktree; `41` migrations & `FIX-P0-26` untouched; prior worktrees (`5c22343b`, `0f2d4826`) untouched |

---

## 4. Independent Review Verdicts (Iteration 2)

1. **`reviewer_2` (Primary Full-Suite Verifier):** **`APPROVE`** (all 8 Iteration 2 fixes inspected in source; `typecheck`, `typecheck:tests`, `lint`, `npm test` `79/79` / `528/528`, `npm run build` + `W0B2` `6/6`, `npm run test:e2e` `5/5`, `flutter analyze`, `flutter test -j 4` `662/662` + `2` skips, `deno check` + `deno test` `46/46`, and `3/3` curriculum/media validators all passed with clean worktree hygiene).
2. **`challenger_2` (Adversarial Verifier):** **`CONFIRMED`** (`LOW` risk; all 6 previously failing Web probes `PROBE-1/3/4/5/7/9`, all 4 new Iteration 2 checks incl. `saveLesson` auth ordering and `AppRouter` fallback `setLesson(null)`, `5/5` targeted Vitest files `31/31`, and `mobile/` untouched since Iteration 1 `MOBILE-PROBE-1..4`).
3. **`auditor_2` (Forensic Integrity & Scope Audit):** **`CLEAN`** (all `53` worktree entries audited vs `0f2d4826`; `0` bypasses, `0` secrets, `0` SQL/doc leaks, `FIX-P0-26` untouched, prior worktrees `5c22343b` & `0f2d4826` untouched, and `8/8` targeted Vitest suites `47/47` independently passed).

---

## 5. Remaining Limitations, `UNVERIFIED / BLOCKED` Scope & Cumulative Totals

- **Blocked (`BLOCKED`):** `FIX-P0-26` remains **`BLOCKED — RELEASE SIGNING CREDENTIALS MISSING`** (never modified in `W4-B3`).
- **Unverified Environments (`UNVERIFIED`):** Staging and production Supabase deployments (`record_session_heartbeat`, `set_learning_reminders`, `learner_generated_lessons` RLS, `admin_lessons` publish flow), live Docker `supabase start` (`local_supabase_test.dart` `2` env-gated skips and `npm run test:e2e:supabase`), live Vercel edge CDN headers/rewrites (`vercel.json` verified locally via structural RegExp tests), live `/browser` Chrome DevTools (`DevToolsActivePort` `ENOENT`; Playwright headless Chromium used), physical iOS/Android hardware devices (`AppLifecycleState` backgrounding & native audio), and paid live AI API calls remain **`UNVERIFIED`**.
- **Cumulative Repository Totals:** **`82 / 121 FIXED_LOCAL`** (`23 P0`, `42 P1`, `17 P2`, `0 P3`), **`1 / 121 BLOCKED`** (`FIX-P0-26`), **`38 / 121 OPEN`** (`4 P0`, `13 P1`, `13 P2`, `8 P3`), `0 VERIFIED_STAGING`, `0 VERIFIED_PRODUCTION`. Baseline **`49.28 / 100 (NO-GO)`** and total `121` findings preserved.
- **Stop Point:** `W4-B3` (`6 / 6 FIXED_LOCAL`) and **Wave 4 (`16 / 16 FIXED_LOCAL`)** are complete. Execution stops cleanly before **Wave 5**.
