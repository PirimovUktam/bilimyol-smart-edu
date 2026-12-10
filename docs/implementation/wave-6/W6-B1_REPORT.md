# BilimYo‘l Smart Edu — Wave 6 · Batch `W6-B1` Detailed Engineering Report

- **Repository:** `PirimovUktam/bilimyol-smart-edu`
- **Branch & Isolated Worktree:** `fix/wave-6-b1-product-integrity` @ `C:\Users\user\.gemini\antigravity\worktrees\Bilimyol\fix_wave_6_b1_product_integrity`
- **Base Commit (`W5-B4` HEAD):** `7333bfcb67f5e76fac70ab3b69fb3e7abf63bf5c`
- **Final Code/Test Commit (`HEAD` prior to docs commit):** `ff43f734f3207d848dfe8d470162e20505417486` (`14` logical commits across `7333bfc..ff43f73`; `93` cumulative files changed, `+6,711 / -1,056`)
- **Audit Baseline (`READ-ONLY`, untouched):** `5c22343b2246dedcee7866cd11931c48346cf65c` (`49.28 / 100 — NO-GO`, `121` canonical findings)
- **Starting `origin/main` SHA:** `d14bb6a70776ff13e037e6dbdd2fd3302b9a2083` (untouched; never checked out, committed, merged, or pushed)
- **Database Migrations & Lockfiles:** `43` migrations (**`0` new migrations, `43/43` historical migrations untouched**); `mobile/pubspec.yaml` and `mobile/pubspec.lock` untouched; `package.json` / `package-lock.json` updated ONLY to add exact `@vitest/coverage-v8@4.1.12` (+ 15 transitive dev dependencies from `registry.npmjs.org`, SHA-512 verified, 0 install scripts) required for canonical `FIX-P2-21` Web coverage enforcement and to pin `vitest` to exact `"4.1.12"` matching its peer dependency.
- **Batch Scope (`3 / 3 FIXED_LOCAL`, `0` Blocked in Batch):** `FIX-P1-43` (`P1`), `FIX-P2-06` (`P2`), `FIX-P2-21` (`P2`)
- **Explicit Out-of-Scope Boundaries Respected:** `W6-B2` (`FIX-P1-54`), `W6-B3` (`FIX-P1-13`, `FIX-P2-07`, `FIX-P2-24`, `FIX-P2-25`, `FIX-P3-06`, `FIX-P3-08`), `W6-B4` (`FIX-P3-01`–`FIX-P3-05`, `FIX-P3-07`), and `FIX-P0-26` (remains `BLOCKED — RELEASE SIGNING CREDENTIALS MISSING`).

---

## 1. Canonical Scope Extraction (`5` Authoritative Read-Only Audit Sources Verified)

Extracted verbatim from `C:\Users\user\.gemini\antigravity\worktrees\Bilimyol\global_ai_hackathon_jury\docs\hackathon-audit\` (`FINAL_FINDINGS_MATRIX.md`, `PRIORITIZED_FIXES.md`, `FINAL_RISK_REGISTER.md`, `EVIDENCE_INDEX.md`, `ENGINEERING_FINDINGS.md`). Zero findings were missing or ambiguous (`0` `BLOCKED — SOURCE FINDING NOT FOUND`).

| Finding ID | Stage ID & Severity | Canonical Title | Evidence IDs & Source `file:line` | Prior-Wave Overlap at `7333bfc` |
|---|---|---|---|---|
| **`FIX-P1-43`** | `ENG-12` (`P1`, Stage 8 QA & CI) | Systemic Test & CI Blind Spots (`environment: 'node'` Zero-DOM Vitest, `38` Hidden TS Errors in Excluded Tests, `21.1%` Static/Tautological Cases, `92` Orphaned E2E Cases, Skipped Admin E2E & `2/2` Skipped Flutter DB Tests) | `EV-054`, `EV-058`, `EV-068` (`vite.config.ts:30-35`, `tsconfig.app.json:33`, `.github/workflows/ci.yml:9-104`, `tests/e2e/run.mjs:15-34`, `tests/e2e/supabase.mjs`, `tests/e2e/english-suite/run.mjs`, `mobile/test/integration/local_supabase_test.dart`, `src/__tests__/ProductionAuthEnvRegression.test.ts`, `src/__tests__/ProductionGeminiEdgeFunctionAudit.test.ts`, `src/__tests__/SubjectLessonAlignmentAndAILoadingRegression.test.ts`) | `W0-B4` added partial `tsconfig.test.json` (subset globs only) + `jsdom`/`@testing-library/react`; `W5-B1`/`W5-B2` added `meetsGuideline` (7 matches) & `Size(320, 568)` (2 matches). **Still open:** legacy test exclusion, tautological tests, orphaned Playwright E2E scripts, `vite dev` instead of `vite preview` in `supabase-journey`, skipped Admin CMS E2E, skipped `local_supabase_test.dart`, and `0` mock-HTTP `Supabase*Repository` tests in `mobile/test/data/`. |
| **`FIX-P2-06`** | `FIX-002` (`P2`, Stage 0 CI Coverage) | Stage 0 CI Coverage Gap — GitHub Actions never runs `deno check` or `deno test` on `supabase/functions/yolchi-tutor/` | `EV-006`, `EV-058` (`.github/workflows/ci.yml:9-74`, `supabase/functions/yolchi-tutor/index.ts:1-40`) | None — Edge Function CI job was completely absent. |
| **`FIX-P2-21`** | `ENG-15` (`P2`, Stage 8 CI Supply-Chain & Mobile Performance) | GitHub Actions CI Supply-Chain & Quality Hygiene + `60Hz` Full-Screen `AITutorScreen` Streaming Churn | `EV-056`, `EV-058` (`.github/workflows/ci.yml:1-104`, `.oxlintrc.json:1-9`, `package.json:6-15`, `mobile/lib/features/ai_tutor/ai_tutor_screen.dart:104-122`, `mobile/lib/features/ai_tutor/yolchi_bubble.dart:6-19`) | `W0-B4` already added top-level `permissions: contents: read`, `concurrency`, `timeout-minutes`, `flutter pub get --enforce-lockfile`, and SHA-pinned `supabase/setup-cli`. **Still open:** mutable tags on remaining actions, missing content validators, `9` `oxlint` warnings without `--deny-warnings` or `react/exhaustive-deps`, missing Web/Flutter coverage floors, missing `if: failure()` E2E artifacts, missing `actionlint` CI check, and `16ms` (`60Hz`) full-screen `setState` streaming in `AITutorScreen`. |

---

## 2. Commit Chain (`7333bfc..ff43f73` — `14` Logical Code/Test Commits, No History Rewrite)

| # | Short SHA | Full 40-char SHA | Summary |
|---:|---|---|---|
| 1 | `56e5efa` | `56e5efa5f89837643f235e6fb7c6db0b52942306` | `ci(w6-b1): FIX-P2-06 add SHA-pinned edge-functions job running deno check + deno test` |
| 2 | `3df9ee1` | `3df9ee1866e29fb2e4720759f4605fa687034dd5` | `fix(w6-b1): FIX-P2-21 harden CI supply chain, deny lint warnings, add coverage floors, leaf-scoped AI tutor reveal` |
| 3 | `5bc839e` | `5bc839e21b9247720625d1b431269550e87f5e2a` | `fix(w6-b1): FIX-P1-43 close Web/Mobile/CI test blind spots, wire orphaned E2E suites, harden supabase-journey` |
| 4 | `7212324` | `7212324f2106f97ea0ca5da162f29f8ae7b0b600` | `fix(w6-b1): FIX-P2-21 fail-closed lcov floor and UTF-16/element-stable AI tutor reveal` |
| 5 | `6c5eaeb` | `6c5eaeba1701e37b27cd42c5cd3204decf863887` | `fix(w6-b1): FIX-P1-43 fix psql stdin interpolation, E2E races, loopback DCE/Vercel guard, and mock-HTTP/CI guards` |
| 6 | `6bb067c` | `6bb067c566eac87a275479ed60b1fe686f2b2971` | `fix(w6-b1): restore requiresMastery 80% lesson completion via attemptedQuestionIds and swallow Vitest preload rejections` |
| 7 | `e8acbb3` | `e8acbb3099192dd3600979fa071c0b5560aa00d0` | `fix(w6-b1): harden Supabase env validation, SSR/client loopback DCE, and RTL auth state tests` |
| 8 | `f8ef154` | `f8ef1542a749a24ad1334b78ccb6b7815557b553` | `fix(w6-b1): strict LCOV parser, actionlint workflow-lint job, supabase.mjs anti-spoiler & CMS selectors, and test hygiene` |
| 9 | `28c5f14` | `28c5f14c1d7858af1bc3cf00da4dfdc1a269d533` | `fix(w6-b1): fix Flutter local_supabase profile & loopback guards, base64url JWT decoding, getProfile mock test, and scope-keyed AI tutor streaming` |
| 10 | `4589514` | `45895144ac00d6b4a743f92e369e5de55d10daee` | `fix(w6-b1): close remaining LCOV bypasses, libpq DB_URL guard, and supabase.mjs key/redaction gaps` |
| 11 | `b584d8f` | `b584d8f3e712a56c41586863724877e4d979f4f4` | `fix(w6-b1): enforce raw dotenv prod precedence, fix service_role match, and stabilize AppRouter auth test` |
| 12 | `2b844a0` | `2b844a0bf0182c742bf0a829d591fffc183ae4cc` | `fix(w6-b1): guard mobile AI tutor scope/pending scroll and verify SupabaseConfig.resetForTesting cycle` |
| 13 | `c3987be` | `c3987be8125549064d9409375b28de4573f38418` | `fix(w6-b1): scope math mastery attempt gate, harden vite env, lcov floor, and supabase e2e` |
| 14 | `ff43f73` | `ff43f734f3207d848dfe8d470162e20505417486` | `fix(w6-b1): seal shadowed VITE_* and APP_ENV prod flags, LCOV root escapes, out-of-band submission merges, and CMS request settling` |

---

## 3. Finding-by-Finding Technical Summary (`3 / 3 FIXED_LOCAL`)

### 3.1 `FIX-P2-06` (`FIX-002`, `P2`) — Deno Edge Function CI Gate (`FIXED_LOCAL`)
- **Before:** `.github/workflows/ci.yml` never executed `deno check` or `deno test` on `supabase/functions/yolchi-tutor/`.
- **After:** Added SHA-pinned `edge-functions` CI job (`denoland/setup-deno@22d081ff2d3a40755e97629de92e3bcbfa7cf2ed # v2.0.5`, Deno `2.8.1`, `timeout-minutes: 10`, `persist-credentials: false`) and npm scripts `check:edge` (typechecks all 4 non-test modules: `fallbacks.ts`, `index.ts`, `learner-content.ts`, `math-pilot.ts`) and `test:edge` (`deno test --no-lock --allow-env --allow-read supabase/functions/yolchi-tutor/`).
- **Primary Commits:** `56e5efa`, `3df9ee1`, `5bc839e`.
- **Verification:** `npm run check:edge` (`exit 0`, 4/4 modules) and `npm run test:edge` (`exit 0`, **`49 passed | 0 failed`** across 8 `*_test.ts` suites).
- **Remaining Verification:** First live GitHub Actions execution of `edge-functions` on `ubuntu-latest` (`UNVERIFIED`). Note: `--no-lock` is intentionally retained here; cryptographic `deno.lock` enforcement is tracked under `W6-B3` (`FIX-P2-25`).

### 3.2 `FIX-P2-21` (`ENG-15`, `P2`) — CI Supply-Chain, Lint/Validator/Coverage Gates & Flutter Streaming Reveal (`FIXED_LOCAL`)
- **Before:** Mutable tags on GitHub Actions, no `actionlint` job, no curriculum/media validator steps in CI, `oxlint` emitting `9` Fast-Refresh warnings without `--deny-warnings` or `react/exhaustive-deps`, no Web/Flutter coverage enforcement, no `if: failure()` E2E failure artifact upload, and `AITutorScreen` running a `16ms` (`60Hz`) full-screen `setState` + `150ms` overlapping `animateTo` timer.
- **After:**
  1. **Supply-Chain & Workflow Lint (`.github/workflows/ci.yml`):** All `17` `uses:` references across `7` unique actions pinned to verified 40-char commit SHAs (with `# vX.Y.Z` comments), `persist-credentials: false` on all `6` `actions/checkout` steps, top-level `permissions: { contents: read }`, `concurrency`, per-job `timeout-minutes`, `SC2155` split `export`, and a new `workflow-lint` job downloading official `actionlint v1.7.12` verified against SHA-256 `8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8`. `mobile-release` (`FIX-P0-26`) security gates untouched.
  2. **Content Validators (`package.json` + `ci.yml`):** Added `validate:english`, `validate:curricula`, and `verify:english-media` (guarded `ffmpeg` install on CI runner) and wired all 3 into the `web` CI job.
  3. **Strict Zero-Warning Linting (`.oxlintrc.json` + `package.json`):** Enabled `react/exhaustive-deps` and switched `npm run lint` to `oxlint --deny-warnings`. Structurally resolved all `9` Fast-Refresh `react/only-export-components` warnings with zero `oxlint-disable` hacks by extracting `authContextValue.ts`, `authRecoveryState.ts`, `useAuth.ts`, `recoveryExit.ts`, `flashcardDeckQueue.ts`, and `lessonMediaUtils.ts`.
  4. **Coverage Floors & Strict LCOV Validator (`vite.config.ts`, `scripts/check-lcov-floor.mjs`, `ci.yml`):** Installed exact `@vitest/coverage-v8@4.1.12` + pinned `vitest@4.1.12`; enforced Web thresholds (`Lines 80% / Statements 77% / Functions 72% / Branches 69%`) + Web coverage report upload; added `flutter test --coverage` + fail-closed `scripts/check-lcov-floor.mjs` (`87%` floor; `BigInt` exact decimal comparison, stateful `SF:..end_of_record`, `DA:` vs `LF:`/`LH:` reconciliation, 1-based `DA >= 1`, CRLF/LF/CR splitting, Windows drive-case & POSIX/Windows root-escape `..` rejection, ASCII control-char rejection). Preserved `0` `upload-artifact` steps in `mobile-test` per untouched `W0B4ReleasePipelineAndSecurity.test.ts:62`. Added `if: failure()` upload of `artifacts/e2e` logs/screenshots on `web` and `supabase-journey`.
  5. **Flutter Leaf-Scoped AI Tutor Streaming Reveal (`mobile/lib/features/ai_tutor/ai_tutor_screen.dart`):** Replaced `16ms` full-screen `setState` + `150ms` `animateTo` with `_StreamingYolchiBubble` driven by `ValueNotifier<_StreamingTarget?>` (record-keyed `(scope, messageId)` so cross-course `'msg_2'` never collides) and `ValueNotifier<int>` at `32ms` tick, constant widget-tree depth preserving `YolchiBubble` `Element` / `TweenAnimationBuilder`, `_clampUtf16Boundary` (no lone surrogate crashes on emoji replies), mid-stream reduced-motion check, `_followRevealToBottom` coalesced `jumpTo` (`force: false` on reveal end), and `_shouldFollowReplyScroll` so users scrolled up `> 120px` while `askTutor` is pending are never hijacked.
- **Regression Tests:** `src/__tests__/w6_b1_ci_and_test_integrity.test.ts` (`22` tests, incl. 50+ adversarial LCOV bypass fixtures & `ci.yml` SHA/security invariants), `mobile/test/features/w6_b1_ai_tutor_streaming_reveal_test.dart` (verifies `Scaffold` build count `<= 3` across `1,934`-char reveal, `identical(streamingElement, finalElement)`, emoji surrogate safety, rapid second prompt / course switch, and scrolled-up `> 120px` preservation).
- **Primary Commits:** `3df9ee1`, `7212324`, `f8ef154`, `28c5f14`, `4589514`, `2b844a0`, `c3987be`, `ff43f73`.
- **Remaining Verification:** Live GitHub Actions `workflow-lint` + `web` + `mobile-test` execution on `ubuntu-latest` (`UNVERIFIED`).

#### Verified GitHub Action SHA Pins (`.github/workflows/ci.yml` — All `17` `uses:` References)
| Action | Tag Comment | Verified 40-char Commit SHA |
|---|---|---|
| `actions/checkout` | `# v4.4.0` | `11d5960a326750d5838078e36cf38b85af677262` |
| `actions/setup-node` | `# v4.4.0` | `49933ea5288caeca8642d1e84afbd3f7d6820020` |
| `actions/setup-python` | `# v5.6.0` | `a26af69be951a213d495a4c3e4e4022e16d87065` |
| `actions/upload-artifact` | `# v4.6.2` | `ea165f8d65b6e75b540449e92b4886f43607fa02` |
| `denoland/setup-deno` | `# v2.0.5` | `22d081ff2d3a40755e97629de92e3bcbfa7cf2ed` |
| `subosito/flutter-action` | `# v2.23.0` | `1a449444c387b1966244ae4d4f8c696479add0b2` |
| `supabase/setup-cli` | `# v1.6.0` | `b60b5899c73b63a2d2d651b1e90db8d4c9392f51` |

### 3.3 `FIX-P1-43` (`ENG-12`, `P1`) — Systemic Test & CI Blind Spots (`FIXED_LOCAL`)
- **Before:** `tsconfig.test.json` checked only a subset of Wave globs (leaving legacy test files un-typechecked); 3 Stage 8 audit files used tautological local-variable / bait-and-switch checks; `english-starter.mjs`, `auth-form-regression.mjs`, `english-suite/*` (`84` cases), and `w5-b3-demo-production-isolation.mjs` were orphaned from CI; `supabase-journey` served `vite dev`, skipped Admin CMS, omitted rich English `text_input` & `CEFR daraja` assertions, and never ran `local_supabase_test.dart`; `mobile/test/data/` had `0` `Supabase*Repository` mock-HTTP tests.
- **After:**
  1. **Full Test Typechecking (`tsconfig.test.json`):** Expanded to cover `100%` of `src/__tests__/**`, `src/**/*.test.{ts,tsx}`, and `src/**/*.spec.{ts,tsx}` (`86/86` test files, `exclude: []`, plus `supabase/functions/yolchi-tutor/learner-content.ts`) with **`0` TS errors** (`0` `@ts-nocheck`/`@ts-ignore`/`as any` suppressions; fixed stale test mocks across 29 files without weakening assertions; `src/test/fixtures.ts` added).
  2. **Rewritten Audit Test Suites (Real Module & Edge Invocations):** Rewrote `src/__tests__/ProductionAuthEnvRegression.test.ts` (mounted RTL `AuthProvider` state + `<AuthContext.Provider>` `AppRouter` routing + env/loopback/service_role checks), `src/__tests__/ProductionGeminiEdgeFunctionAudit.test.ts` + new Deno suite `supabase/functions/yolchi-tutor/w6_b1_audit_real_invocations_test.ts` (16 forbidden answer-key fields incl. `"answer"`), and `src/__tests__/SubjectLessonAlignmentAndAILoadingRegression.test.ts` (real `useLessonStore.loadLesson` invocations + `afterEach(() => vi.restoreAllMocks())`). *(Honest nuance: global Vitest default stays `environment: 'node'` with `26/86` files opting into `// @vitest-environment jsdom`, and `29/86` files still use `readFileSync` for CI/config/SQL-parity assertions.)*
  3. **Orphaned Playwright E2E Wired into `package.json` & CI (`20/21` files; `w5-b3-perf-benchmark.mjs` kept manual):** Wired `test:e2e:auth-forms` (via cleanup-safe `tests/e2e/run-auth-form-regression.mjs`), `test:e2e:demo-isolation`, `test:e2e:english-starter`, and `test:e2e:english-suite` (`84/84` passing in a single run after fixing stale selectors and the `T2-F5-05` race against static `"mos"` heading / `Tozalash`).
  4. **Hardened `supabase-journey` & `tests/e2e/supabase.mjs`:** Built & served via `./node_modules/.bin/vite preview --mode e2e-supabase` (with strict compile-time client/SSR DCE, `VITEST === 'true'`, detached-key `loadEnv`, shadowed `VITE_VERCEL_ENV`/`VITE_APP_ENV` define sealing, `__BILIMYOL_APP_ENV__` fail-closed in `demoRuntime.ts`, `rawSupabaseKey.trim()`, `/service_role/i`, and port `1..65535`); validated loopback HTTP & `DB_URL` (`1..65535`, rejecting `libpq` `host=`/`hostaddr=`/`service=` and percent-encoded param names); seeded disposable admin via `::add-mask::`, `curl --data-binary @-`, and `psql` stdin `<<<` `:'admin_email'` interpolation (fixing Round 0 `psql -c :'var'` crash); scoped `E2E_ADMIN_*` inline to `test:e2e:supabase`; fixed 3 latent live-CI bugs caught during independent review (`FIX-P0-28` 1st-wrong-attempt anti-spoiler hint assertion, real Admin CMS tab labels `'Darslar'`/`'Test Savollari'` + `admin_lessons`/`admin_questions`/`skills` response settling, and `POST`-only `isTutorResponse` / `diagnose_mistake` `200` / `askTutor` `503`); added rich English `lesson_eng_starter` `text_input` & `CEFR daraja` checks + `unexpectedFailedRequests` gate + credential/query/fragment/Bearer redaction.
  5. **Real Web Production Regression Caught & Fixed (`src/app/store/useLessonStore.ts`, `lessonSubmissionRunner.ts`, `InteractiveLessonView.tsx`, `lessonRecoveryStorage.ts`):** Independent review caught that Wave 5 (`4e6c1ae`) blocked `4/5 (80%)` completion on online `course_math_01` `requiresMastery: true` lessons. Added `usesOnlineMathMasteryAttemptGate(lesson)` (`courseId === 'course_math_01' && Boolean(lesson.requiresMastery) && !isDemoRuntimeActive()`), `attemptedQuestionIds` tracking, monotonic union merge in both `writePersistedAnsweredQuestionIds` and `writePersistedAttemptedQuestionIds`, `isSameSession` out-of-band `!isCurrent()` syncing, foundation Math reload position preservation (`satisfiedQuestionIdList`), and `.catch(() => {})` on `InteractiveLessonView.tsx` preload (eliminating concurrent Vitest `EnvironmentTeardownError`). Verified strictly `course_eng_01` `requiresMastery: true` exit exams (`lesson_eng_{a1,a2,b1}_exit`) and Demo `course_math_01` still require correct answers (`src/__tests__/w6_b1_lesson_mastery_completion.test.tsx`, `9/9`).
  6. **Flutter Integration Guard & Mock-HTTP Repository Tests:** Wired `mobile/test/integration/local_supabase_test.dart` into `supabase-journey` with `BILIMYOL_REQUIRE_LOCAL_INTEGRATION=true` (fails closed instead of skipping; fixed stale `'Flutter'` → `'Flutter Sinov'` `W4-B2` profile assertion, strict `_isLoopbackOrigin` without raw URL echo, case-insensitive `demo-anon-key`, null-safe Mailpit parsing, `base64.decode` JWT fix + `@visibleForTesting SupabaseConfig.resetForTesting()`, keeping default offline skip count at exact `~2`); added `mobile/test/data/supabase_repositories_mock_http_test.dart` (`14` mock-HTTP tests covering `SupabaseCourseRepository`, `SupabaseLessonRepository`, and `SupabaseLearnerRepository` incl. `getProfile()`).
- **Primary Commits:** `5bc839e`, `6c5eaeb`, `6bb067c`, `e8acbb3`, `f8ef154`, `28c5f14`, `4589514`, `b584d8f`, `c3987be`, `ff43f73`.
- **Remaining Verification:** Live Docker `supabase start` execution of `tests/e2e/supabase.mjs` (incl. `E2E_REQUIRE_ADMIN=true` Admin CMS at `390×844`) and live `local_supabase_test.dart` in GitHub Actions `supabase-journey` (`UNVERIFIED` locally — Docker is not installed on host; `BILIMYOL_RUN_LOCAL_AI_INTEGRATION` stays opt-in when no live AI API key is present).

---

## 4. Complete Changed Files Summary (`93` Code/Test/Config Files Across `7333bfc..ff43f73`)

- **CI, Config, Scripts & Lockfile (`8`):** `.github/workflows/ci.yml`, `.gitignore`, `.oxlintrc.json`, `package.json`, `package-lock.json`, `scripts/check-lcov-floor.mjs` *(new)*, `tsconfig.test.json`, `vite.config.ts`.
- **Edge Function Tests (`1`):** `supabase/functions/yolchi-tutor/w6_b1_audit_real_invocations_test.ts` *(new; `0` changes to Edge prod modules)*.
- **Web Production Source (`28`):** `src/app/router/AppRouter.tsx`, `src/app/store/lessonSubmissionRunner.ts`, `src/app/store/useLessonStore.ts`, `src/core/config/supabase.ts`, `src/core/context/AuthContext.tsx`, `src/core/context/authContextValue.ts` *(new)*, `src/core/context/authRecoveryState.ts` *(new)*, `src/core/context/useAuth.ts` *(new)*, `src/core/runtime/demoRuntime.ts`, `src/features/ai-tutor/YolchiAIChatView.tsx`, `src/features/auth/{AuthCallbackView,ConfirmationResend,ForgotPasswordView,LoginView,RegisterView,ResetPasswordView,WelcomeView}.tsx`, `src/features/auth/recoveryExit.ts` *(new)*, `src/features/dashboard/DashboardView.tsx`, `src/features/lesson/{FlashcardDeck,InteractiveLessonView,LessonMediaPlayer}.tsx`, `src/features/lesson/{flashcardDeckQueue,lessonMediaUtils}.ts` *(new)*, `src/features/lesson/lessonRecoveryStorage.ts`, `src/features/placement/PlacementTestView.tsx`, `src/features/profile/ProfileView.tsx`, `src/presentation/components/Navbar.tsx`.
- **Web Unit/Integration Tests & Fixtures (`40`):** `src/test/fixtures.ts` *(new)*, `src/__tests__/w6_b1_ci_and_test_integrity.test.ts` *(new)*, `src/__tests__/w6_b1_lesson_mastery_completion.test.tsx` *(new)*, rewritten `ProductionAuthEnvRegression.test.ts`, `ProductionGeminiEdgeFunctionAudit.test.ts`, `SubjectLessonAlignmentAndAILoadingRegression.test.ts`, plus `34` existing test files updated for `useAuth`/helper import paths or strict `tsconfig.test.json` mock types (`0` weakened assertions).
- **Playwright E2E (`10`):** `tests/e2e/run-auth-form-regression.mjs` *(new)*, `tests/e2e/auth-form-regression.mjs`, `tests/e2e/english-starter.mjs`, `tests/e2e/supabase.mjs`, `tests/e2e/english-suite/{flows,helpers,tier1-features,tier2-boundaries,tier3-combinations,tier4-scenarios}.mjs`.
- **Flutter Mobile (`6`):** `mobile/lib/core/config/supabase_config.dart`, `mobile/lib/features/ai_tutor/ai_tutor_screen.dart`, `mobile/test/core/supabase_config_test.dart`, `mobile/test/data/supabase_repositories_mock_http_test.dart` *(new)*, `mobile/test/features/w6_b1_ai_tutor_streaming_reveal_test.dart` *(new)*, `mobile/test/integration/local_supabase_test.dart`.
- **Protected Paths Confirmed `0` Changes:** `supabase/migrations/**`, `mobile/pubspec.yaml`, `mobile/pubspec.lock`, `mobile/{linux,macos,windows,android,ios}/**`, `vercel.json`, `scripts/bootstrap-admin.sql`.

---

## 5. Verification Matrix (`PASS` / `FAIL` / `UNVERIFIED`)

| Gate / Command | Status | Exact Result / Evidence |
|---|---|---|
| `npm run typecheck` (`tsc -b --pretty false`) | **PASS** | Exit `0` (verified on `ff43f73`) |
| `npm run typecheck:tests` (`tsc -p tsconfig.test.json --noEmit`) | **PASS** | Exit `0`, `86/86` test files covered (`exclude: []`), `0` errors (verified on `ff43f73`) |
| `npm run lint` (`oxlint --deny-warnings`) | **PASS** | Exit `0`, **`0 warnings and 0 errors`**, `302` files, `104` rules (verified on `ff43f73`) |
| `npx vitest run --maxWorkers=4 --coverage` | **PASS** | Exit `0`, **`86/86` files, `610/610` tests passed**, **`0` `EnvironmentTeardownError`**; Statements **`78.54%`** (`>=77%`), Branches **`70.32%`** (`>=69%`), Functions **`74.07%`** (`>=72%`), Lines **`81.22%`** (`>=80%`) |
| `node scripts/check-lcov-floor.mjs coverage/web/lcov.info 80` | **PASS** | Exit `0`, **`81.22%`** (`8161/10048 lines, 172 files`) |
| `npm run build` + Client/SSR DCE probes (`VITEST=false`) | **PASS** | Exit `0` (`148` JS chunks); `0` first-party loopback markers in client & unminified SSR; `e2e-supabase` refused under `production`/`prod` across all 4 env vars |
| `npx vitest run src/__tests__/W0B2BundleAnswerKeyIsolation.test.ts` (post-build) | **PASS** | Exit `0`, **`6/6` passed** |
| `npm run test:e2e` (`run.mjs` + `w4-b2-auth-callback-switch.mjs`) | **PASS** | Exit `0` (verified on `ff43f73`) |
| `npm run test:e2e:demo-isolation` | **PASS** | Exit `0`, **`4/4`** variants (`production-default`, `production-vercel`, `production-vercel-conflict`, `preview`) |
| `npm run test:e2e:auth-forms` | **PASS** | Exit `0`, **`3/3`** scenarios (re-verified directly by parent on `ff43f73`) |
| `npm run test:e2e:english-starter` | **PASS** | Exit `0`, `69` assertions (re-verified directly by parent on `ff43f73`) |
| `npm run test:e2e:english-suite` (single full invocation) | **PASS** | Exit `0`, **`84/84` passed** (T1 `35/35`, T2 `35/35`, T3 `8/8`, T4 `6/6`; verified on `ff43f73`) |
| `npm run validate:english` | **PASS** | Exit `0` (Draft 2020-12, 6 CEFR levels, A1 17/15, A2 8/8, B1 8/8, placement 12; re-verified on `ff43f73`) |
| `npm run validate:curricula` | **PASS** | Exit `0` (4 subjects, 58 lessons, `<=40%` Option-A, 0 spoilers, 1:1 Web/Mobile/SQL parity; re-verified on `ff43f73`) |
| `npm run verify:english-media` | **PASS** | Exit `0` (33 lessons, 31 nodes, 98 questions, 49 flashcards, 12 placement, 3 placement audio + all SHA-256 media; re-verified on `ff43f73`) |
| `npm run check:edge` & `npm run test:edge` (`deno 2.8.1`) | **PASS** | Exit `0` / `0`, 4/4 modules typechecked, **`49 passed \| 0 failed`** (re-verified on `ff43f73`) |
| `actionlint v1.7.12` + `shellcheck v0.10.0` (34 bash `run:` blocks) | **PASS** | Exit `0` / `0` (`0` issues; `.github/workflows/ci.yml` unchanged since `2b844a0`) |
| Disposable PG `17.11` `psql` stdin `<<<` `:'admin_email'` & `promote_user_to_admin` probe | **PASS** | Exit `0` (`UPDATED_ROWS=1`, `success: true`; no SQL migrations modified in `W6-B1`) |
| `mobile`: `flutter analyze --no-pub --fatal-infos` | **PASS** | Exit `0`, **`No issues found!`** (`0` Flutter files modified since `2b844a0`) |
| `mobile`: `flutter test --no-pub --coverage -j 4` | **PASS** | Exit `0`, **`730 passed, 2 skipped, 0 failed`** (`~2` opt-in skips in `local_supabase_test.dart`) |
| `node scripts/check-lcov-floor.mjs mobile/coverage/lcov.info 87` | **PASS** | Exit `0`, **`87.80%`** (`18401/20959 lines, 116 files`; re-verified with strict `DA >= 1` parser on `ff43f73`) |
| `mobile`: `local_supabase_test.dart --dart-define=BILIMYOL_REQUIRE_LOCAL_INTEGRATION=true` (negative fail-closed probe) | **PASS (expected fail)** | Exit `1` (`+1 ~1 -2`, fails closed when local env missing) |
| Live Docker `supabase start` + `npm run test:e2e:supabase` | **UNVERIFIED** | Docker is not installed on this Windows host (`node --check` exit `0`, SQL/UI selectors & `503`/`200` contracts statically cross-checked) |
| Live Docker `flutter test test/integration/local_supabase_test.dart` (`BILIMYOL_RUN_LOCAL_INTEGRATION=true`) | **UNVERIFIED** | Docker is not installed on this host (`BILIMYOL_RUN_LOCAL_AI_INTEGRATION` also requires live AI provider key) |
| Live GitHub Actions `ubuntu-latest` workflow execution (`workflow-lint`, `web`, `edge-functions`, `supabase-journey`, `mobile-test`) | **UNVERIFIED** | Workflow triggers on `push` to `main` and `pull_request`; branch push alone does not trigger `ci.yml` |

---

## 6. Section 6 Independent 3-Track Review Audit Trail (Unanimous `3 / 3 APPROVE` on `ff43f73`)

All three reviewers ran read-only across 3 full verification rounds (never self-approved by implementer):

| Reviewer Track | Subagent ID | Round 1 (`6c5eaeb`) | Round 2 (`2b844a0`) | Round 3 Final (`ff43f73`) |
|---|---|---|---|---|
| **Reviewer A — Code & Architecture** | `0c174ea9-3f6a-4f5c-aa3f-42d93a6796f1` | `REQUEST_CHANGES` (`0` Crit, `1` Maj, `8` Min) | `APPROVE` (`0` Crit, `0` Maj, `5` Min) | **`APPROVE`** (`0` Crit, `0` Maj; all `5` R2 Minors `RESOLVED`) |
| **Reviewer B — Security & Data Integrity** | `98c7023d-6507-4a12-bedd-ca9e5fcc9a7a` | `APPROVE` (`0` Crit, `0` Maj, `6` Min) | `APPROVE` (`0` Crit, `0` Maj, `3` Min) | **`APPROVE`** (`0` Crit, `0` Maj; all `3` R2 Minors `RESOLVED`) |
| **Reviewer C — Adversarial QA** | `38d2f7f4-269a-45e3-b1c6-e5e7caa713a2` | `REQUEST_CHANGES` (`4` Crit, `1` Maj, `10` Min) | `REQUEST_CHANGES` (`0` Crit, `1` Maj `NEW-MAJOR-1`, `5` Min) | **`APPROVE`** (`0` Crit, `0` Maj; `NEW-MAJOR-1` + all Minors `ADDRESSED`) |

Key defects caught & fixed through independent review before merge/push:
- **Round 1 → Round 2:** `local_supabase_test.dart:356` stale `'Flutter'` vs `'Flutter Sinov'` (`CRITICAL-1`), `supabase.mjs:181` stale `To‘g‘ri javob: 7` vs `FIX-P0-28` anti-spoiler contract (`CRITICAL-2`), real Web production regression blocking `4/5 (80%)` `requiresMastery` Math Mastery completion (`CRITICAL-3`), stale Admin CMS tab selectors `'Darsliklar ('`/`'Test Banki ('` → `'Darslar'`/`'Test Savollari'` (`CRITICAL-4`), `13` `check-lcov-floor.mjs` bypasses (`MAJOR-1`), `supabase.ts` whitespace key & `service_role` match, `ci.yml` `SC2155`/loopback `libpq` `host=` guard/`::add-mask::`/`actionlint` job, `isTutorResponse` `POST` filter, `AITutorScreen` cross-scope `(scope, msgId)` & pending scroll guard, and `InteractiveLessonView` preload `.catch(() => {})`.
- **Round 2 → Round 3:** Scoped `requiresMastery` attempt gate strictly to online `course_math_01` via `usesOnlineMathMasteryAttemptGate` so `13` English CEFR `requiresMastery: true` lessons (`lesson_eng_{a1,a2,b1}_exit`) cannot pass at `25%` in Demo mode (`NEW-MAJOR-1`), foundation Math reload position preservation, `writePersistedAnsweredQuestionIds` + `writePersistedAttemptedQuestionIds` merge & `isSameSession` sync, strict `VITEST === 'true'`, detached-key `loadEnv`, shadowed `VITE_*` define sealing + `demoRuntime.ts` `__BILIMYOL_APP_ENV__`, Windows/POSIX `..` root-escape LCOV checks, and `supabase.mjs` `503` + Admin REST response waits.

---

## 7. Residual Non-Blocking Risks, Blocked & Updated Ledger Totals

- **Non-blocking Minor follow-ups (documented transparently):**
  1. ~~`tests/e2e/supabase.mjs:571`: tighten `[^/\s"']+@` to `[^/\s"'?#]+@`.~~ **RESOLVED in `43b8bbc`** (live CI remediation commit below, covered by `w6_b1_ci_and_test_integrity.test.ts`).
  2. `deno --no-lock` in `package.json` (`MIN-03`): intentionally deferred to `W6-B3` (`FIX-P2-25`).
  3. Windows-only lowercase `process.env.vite_vercel_env` / `vite_app_env` define asymmetry (`vite.config.ts:178-187`; Linux CI/Vercel are case-sensitive).
  4. `useLessonStore.ts` `isSameSession` strict reference check vs `switchToAlternateExercise()` shallow clone (storage still retains out-of-band attempts) and `lessonSubmissionRunner.ts:366,371,405` late `!isCurrent()` exits.
  5. `scripts/check-lcov-floor.mjs`: UNC/extended `\\?\` paths and C1 controls (`0x80..0x9f`) not normalized (CI generates standard Linux/Flutter `lcov.info`).
- **Blocked (`1 / 121`, unchanged from `W0-B4`):** `FIX-P0-26` remains **`BLOCKED — RELEASE SIGNING CREDENTIALS MISSING`**. Zero `W6-B1` findings are blocked.
- **Updated Canonical 121-Row Ledger (Mathematically Recounted):**
  - **`107 / 121 FIXED_LOCAL`** (`27 P0`, `53 P1`, `27 P2`, `0 P3`)
  - **`1 / 121 BLOCKED`** (`FIX-P0-26`)
  - **`13 / 121 OPEN`** (`0 P0`, `2 P1`, `3 P2`, `8 P3` — `W6-B2` `1`, `W6-B3` `6`, `W6-B4` `6`)
  - **`0 / 121 VERIFIED_STAGING`**, **`0 / 121 VERIFIED_PRODUCTION`**
  - Baseline composite audit score **`49.28 / 100` (`NO-GO`)** preserved unchanged.
- **Next Batch:** **`W6-B2`** (`FIX-P1-54`) — branched cleanly from the verified `W6-B1` remote HEAD (`fix/wave-6-b2-apple-platform-readiness`).

---

## 8. Live Ubuntu GitHub Actions CI Verification (`Draft PR #18 — Unmerged`)

- **Draft Pull Request (CI verification only — NOT merged):** `https://github.com/PirimovUktam/bilimyol-smart-edu/pull/18` (`fix/wave-6-b1-product-integrity` → `fix/wave-5-b4-backend-database-integrity`, base `7333bfcb67f5e76fac70ab3b69fb3e7abf63bf5c`).

### 8.1 Initial Run #1 — `48011201186` (commit `a5b3e444db187563257ea26f512a75700fc51c2d`) — `FAILURE`

Run URL: `https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48011201186`

| Job | Conclusion | Duration | Job URL | Notes |
|---|---|---|---|---|
| `workflow-lint` | **`SUCCESS`** | `6s` | `.../runs/48011201186/job/147289308381` | SHA-256 verified `actionlint v1.7.12` passed. |
| `mobile-test` | **`SUCCESS`** | `4m57s` | `.../runs/48011201186/job/147289307957` | `--enforce-lockfile`, `flutter analyze --fatal-infos`, `flutter test --coverage`, LCOV floor `87%` passed. |
| `mobile-release` | **`SUCCESS`** *(gated)* | `6s` | `.../runs/48011201186/job/147291693685` | Cleanly skipped signed APK build (`BLOCKED` on missing `FIX-P0-26` release signing secrets; no debug signing). |
| `edge-functions` | **`FAILURE`** | `11s` | `.../runs/48011201186/job/147289308365` | Deno 2.8.1 auto-discovered root `package.json`/`tsconfig.json` and failed looking up `node_modules/@types/node` (absent in secret-free runner). |
| `web` | **`FAILURE`** | `3m57s` | `.../runs/48011201186/job/147289308415` | Real production bug: `main.tsx` non-blocking `setLanguage('ru', false)` wrote `'ru'` over `'ru'` after `loadRussian()` resolved (`Object.is` no-op in Zustand), leaving `useTranslation()` stuck in Uzbek fallback after reload (`journey.mjs:265`). |
| `supabase-journey` | **`FAILURE`** | `4m0s` | `.../runs/48011201186/job/147289308370` | `supabase.mjs:353` asserted legacy unweighted `correct * 100 / 8` instead of `compute_placement_skill_scores` difficulty-weighted per-skill average (`easy=0.75`, `medium=1.00`, `hard=1.25`). |

### 8.2 Root-Cause Fix Commit — `43b8bbcbcbd35ae44a4c83c17d53d1f0b6a643f4`

- `src/core/locales/messages.ts`, `src/core/preferences/preferences.ts`, `src/core/locales/useTranslation.ts`: exposed `isRussianLoaded()` + `russianLoaded` store flag so non-blocking `loadRussian()` notifies every `useTranslation()` subscriber without blocking initial LCP (`W5-B3` `FIX-P1-52` preserved). Added RTL regression suite `src/__tests__/RussianReloadRehydration.test.tsx` (`2` tests).
- `package.json`: isolated `check:edge` and `test:edge` with `--no-config --no-npm --no-lock` so Edge Function type-checking/tests never pull root Web `node_modules/@types/node` or `vite/client`.
- `tests/e2e/supabase.mjs`: verified exact integer `roundHalfUp` average over `placement_skill_scores_by_course.course_eng_01` for learners (preserving anti-spoiler `NOT is_placement` RLS) **and** independently verified exact difficulty-weighted per-skill & overall scores against `admin_questions` (`easy=3/4`, `medium=4/4`, `hard=5/4`) in the mandatory `E2E_REQUIRE_ADMIN=true` admin block; tightened URL authority redaction regex to `[^/\s"'?#]+@` and appended safe scalar-only `AssertionError` actual/expected details.
- `src/__tests__/w6_b1_ci_and_test_integrity.test.ts`: added regression guards for `--no-config`/`--no-npm`, tightened redaction regex, and weighted placement assertion.

### 8.3 Final Verification Run #2 — `48014772746` (commit `43b8bbcbcbd35ae44a4c83c17d53d1f0b6a643f4`) — **`6 / 6 SUCCESS`**

Run URL: `https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48014772746`

| Job | Conclusion | Duration | Job URL |
|---|---|---|---|
| `workflow-lint` (`CI — actionlint workflow validation`) | **`SUCCESS`** | `5s` | `https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48014772746/job/147301047948` |
| `edge-functions` (`Edge Functions — deno check, deno test`) | **`SUCCESS`** | `13s` | `https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48014772746/job/147301047549` |
| `supabase-journey` (`Supabase — Auth, persisted learning and database regressions`) | **`SUCCESS`** | `4m11s` | `https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48014772746/job/147301047798` |
| `mobile-test` (`Mobile — lockfile pub get, strict analyze, tests`) | **`SUCCESS`** | `5m16s` | `https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48014772746/job/147301047885` |
| `web` (`Web — typecheck, lint, validators, coverage, build, e2e`) | **`SUCCESS`** | `11m59s` | `https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48014772746/job/147301047978` |
| `mobile-release` (`Mobile — signed production APK release`) | **`SUCCESS`** *(gated — `FIX-P0-26` release signing secrets missing → honestly `BLOCKED`)* | `8s` | `https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48014772746/job/147303551088` |
