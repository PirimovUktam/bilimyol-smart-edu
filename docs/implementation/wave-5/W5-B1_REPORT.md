# BilimYo‘l Smart Edu — Wave 5 · Batch `W5-B1` Detailed Engineering Report

- **Repository:** `PirimovUktam/bilimyol-smart-edu`
- **Branch & Worktree:** `fix/wave-5-b1-accessibility-formula-ux` @ `C:\Users\user\.gemini\antigravity\worktrees\Bilimyol\fix_wave_5_b1_accessibility_formula_ux`
- **Starting Commit (`W4-B3` HEAD):** `27ae05fe9616a382ff16cca55ab6ba4d81d2daea`
- **Implementation Commit:** `4e6c1ae` (`4e6c1ae7d43d0760ec7f8c2593c4117f76f02fce`; separate documentation & tracker commit follows immediately)
- **Audit Baseline (`READ-ONLY`, untouched):** `5c22343b2246dedcee7866cd11931c48346cf65c` (`49.28 / 100`, `121` total findings)
- **Database Migrations:** `41` (unchanged; zero SQL schema or migration edits in `W5-B1`)
- **Batch Scope (`4 / 4 FIXED_LOCAL`):** `FIX-P0-19`, `FIX-P0-20`, `FIX-P1-32`, `FIX-P2-16`
- **Wave 5 Status:** **`4 / 22 FIXED_LOCAL`** (`W5-B1` `4/4` complete; stops cleanly before `W5-B2`)

---

## 1. Remediated Findings (`4 / 4 FIXED_LOCAL`, Commit `4e6c1ae`)

1. **`FIX-P0-19` (`UX-01`, `P0`) — Systemic Web Light & Dark Mode WCAG AA Contrast Collapse (`FIXED_LOCAL`)**
   - **Root Cause:** `src/index.css` and `src/theme.css` had conflicting `:root` / `html[data-theme="dark"]` color tokens (`--color-slatefine`, `--color-faint`, `--color-brand`, `--color-accent`, `--color-amber`, unlayered `theme.css` overrides) and hardcoded low-contrast Tailwind utilities (`text-emerald-*`, `text-amber-*`, `bg-indigo-*`, `text-gray-*`, light-only showcase panels) producing `1.19:1–2.43:1` contrast failures across Light and Dark modes.
   - **Web Token & Component Remediation:**
     - Unified all Light and Dark design tokens in `src/index.css` & `src/theme.css` with WCAG AA (`>= 4.5:1` normal text, `>= 3:1` UI/large text) semantic tokens (`--color-canvas`, `--color-paper`, `--color-sand`, `--color-muted`, `--color-hairline`, `--color-ink`, `--color-graphite`, `--color-slatefine`, `--color-faint`, `--color-brand` `#4338CA` / `#818CF8`, `--color-amber` `#a14908`, `--cta-primary` `#4338CA` / `#4F46E5`, `--status-emerald-*`, `--status-amber-*`, `--status-rose-*`, `--status-blue-*`, `--status-indigo-*`, `--status-violet-*`).
     - Re-themed shared primitives (`Badge.tsx`, `Button.tsx`, `BilimYolLogo.tsx`, `Navbar.tsx`, `PreferencesBar.tsx`) and views across `AdaptiveCyclePanel.tsx`, `AdminDashboardView.tsx`, `YolchiAIChatView.tsx`, `YolchiMessageBubble.tsx`, `ForgotPasswordView.tsx`, `LoginView.tsx`, `RegisterView.tsx`, `ResetPasswordView.tsx`, `SubjectSelector.tsx`, `DashboardView.tsx`, `DictionaryLookup.tsx`, `KnowledgeMapView.tsx`, `AILessonGeneratingCard.tsx`, `FlashcardDeck.tsx`, `InteractiveLessonView.tsx`, `OnboardingView.tsx`, `DemoShowcaseView.tsx`, `PitchShowcaseView.tsx`, `PlacementTestView.tsx`, `ProfileView.tsx`, `ProgressView.tsx`, `ReinforcementModal.tsx`, `RoadmapView.tsx`, and `ProductTourView.tsx` to eliminate low-contrast raw colors and dark-on-dark surfaces.
   - **Flutter Contrast Parity:** Tightened Light English icon color in `mobile/lib/core/widgets/subject_icon.dart` (`c.errorText` -> `5.86:1`), completed step badge in `adaptive_cycle_card.dart` (`>= 5.48:1`), `AppButton` disabled & outline border contrast in `app_button.dart`, and Today's Goal 100% progress bar (`c.successText`) in `dashboard_screen.dart`.
   - **Test Evidence:** `src/__tests__/w5_b1_accessibility_ux_and_design.test.tsx` (`11/11` passed, incl. Light & Dark token contrast assertions), Playwright Chromium `tests/e2e/w5-b1-a11y-contrast-chrome.mjs` (**`24 / 24` route×theme states** across 12 routes + English CEFR Roadmap Light & Dark: **`0` WCAG AA contrast failures**).

2. **`FIX-P0-20` (`UX-02`, `P0`) — Mobile Lesson Quiz `question.formulaLatex` Rendering & Web Step-Pills Final-Step Dead-End (`FIXED_LOCAL`)**
   - **Mobile Formula Rendering (`mobile/lib/features/lesson/interactive_lesson_screen.dart`, `mobile/lib/core/widgets/math_formula_widget.dart`, `mobile/lib/features/reinforcement/reinforcement_sheet.dart`):**
     - Rendered `question.formulaLatex` inside quiz question cards via `MathFormulaWidget(latex: question.formulaLatex!)` (guarded against empty/whitespace strings) so LaTeX quiz formulas render cleanly on Mobile, and ensured `ReinforcementSheet` parity.
     - Added screen-reader `Semantics(label: _readableFormulaLabel(...), excludeSemantics: true)` inside `MathFormulaWidget` so assistive technologies announce readable math expressions instead of fragmented `Math.tex` glyphs.
   - **Web Step-Pills Accuracy & Final-Step Recovery (`src/features/lesson/InteractiveLessonView.tsx`, `src/core/locales/messages.ts`, `src/core/locales/messages.ru.ts`):**
     - Stopped marking skipped or unanswered interactive quiz steps as passed (`check` icon / green pill) strictly based on `idx < currentStepIndex`; interactive quiz pills now show passed strictly when `answeredQuestionIds.includes(step.interactiveQuestion.id)` (with `text-white` check contrast on the active passed pill) and unanswered/skipped quiz pills display an unanswered indicator.
     - Resolved the final-step dead-end: when the learner reaches the last step with remaining unanswered interactive quiz steps, the view renders a clear localized recovery CTA (`"Javobsiz savolga o‘tish"` / `"Перейти к неотвеченному вопросу"`) that jumps directly to the first unanswered quiz step, plus removed duplicate `role="alert"` on the top mirror banner (`aria-hidden="true"`).
   - **Test Evidence:** Web `w5_b1_accessibility_ux_and_design.test.tsx` (`FIX-P0-20` skipped-quiz pill & final-step jump recovery tests), Mobile `mobile/test/features/w5_b1_formula_deeplink_and_ui_test.dart` (`MathFormulaWidget` quiz formula rendering + `Semantics` readable label tests).

3. **`FIX-P1-32` (`UX-06`, `P1`) — Mobile Web Triple-Bar Chrome (`<= 132px`), Dashboard `"Bilim xaritasi"` Tile, Segmented Toggle, Cross-Course 1-Tap Switch & Mobile `/lesson?lessonId=<id>` Deep Link (`FIXED_LOCAL`)**
   - **Mobile Web Single-Bar Chrome (`src/App.tsx`, `src/presentation/components/Navbar.tsx`, `src/presentation/components/PreferencesBar.tsx`, `src/features/course-selection/SubjectSelector.tsx`):**
     - Eliminated stacked triple-bar chrome inside authenticated/demo workspaces by hiding the floating `.preferences-bar` once inside the workspace shell and folding theme/language controls into the `Navbar` mobile drawer (matching `matchMedia` safely with `addEventListener` guard), keeping sticky top chrome strictly `<= 132px` with `0` horizontal overflow on `320x568`, `375x812`, and `768x1024`.
   - **Dashboard Tile, Segmented Toggle & Cross-Course 1-Tap Switch (`src/features/dashboard/DashboardView.tsx`, `src/features/roadmap/RoadmapView.tsx`, `src/features/knowledge-map/KnowledgeMapView.tsx`, `src/features/lesson/InteractiveLessonView.tsx`, `src/app/router/AppRouter.tsx`, `src/app/store/useLessonStore.ts`):**
     - Rewired Dashboard `"Bilim xaritasi"` quick tile from `/roadmap` to `/knowledge-map`.
     - Added a synchronized Roadmap / Knowledge-Map segmented navigation toggle (`"Yo‘l xaritasi"` / `"Bilim xaritasi"` & RU equivalents) across both views.
     - Added 1-tap cross-course switching (`"Fanga o‘tish va darsni ochish"` / `"Перейти на предмет и открыть урок"`) when opening a lesson belonging to another subject, guarded with `activeLessonIdRef` + `isLoading || (switchingCourse && !currentLesson)` against unmount/race leaks.
   - **Mobile `/lesson?lessonId=<id>` Deep Link & Cross-Course Switch (`mobile/lib/app/router.dart`, `mobile/lib/features/lesson/interactive_lesson_screen.dart`, `mobile/lib/core/l10n/app_strings.dart`):**
     - Wired `/lesson` route query parameter `lessonId` (`state.uri.queryParameters['lessonId']`) into `InteractiveLessonScreen` alongside existing `extra` map navigation.
     - Handled cold/warm deep links with `_pendingInitialLoad`, `didUpdateWidget` superseding, `(_switchingCourse && lesson == null)` loading guard, disabled back button while switching, `SafeArea` cross-course mismatch recovery with 1-tap subject switch + load, dark-mode `ExpansionTile` divider fix, and `48x48` dismiss target.
   - **Test Evidence:** Web `w5_b1_accessibility_ux_and_design.test.tsx`, Playwright `w5-b1-a11y-contrast-chrome.mjs` (mobile sticky chrome `<= 132px` at `375x812`/`320x568`/`768x1024`, `"Bilim xaritasi"` tile, segmented toggle, cross-course 1-tap switch), Mobile `w5_b1_formula_deeplink_and_ui_test.dart` (`/lesson?lessonId=` deep link + cross-course 1-tap switch).

4. **`FIX-P2-16` (`UX-10`, `P2`) — `.agents/rules/edtech-ui.md` Compliance, Single-Layer CSS (Zero `!` Hacks), Pre-Paint `theme-color` Sync, Flutter `Ink` Ripples & Staggered `EdTechReveal` (`FIXED_LOCAL`)**
   - **Web Design System & `.agents/rules/edtech-ui.md` (`src/index.css`, `src/theme.css`, `src/features/dashboard/DashboardView.tsx`, `src/features/roadmap/RoadmapView.tsx`, `src/features/knowledge-map/KnowledgeMapView.tsx`, `src/features/progress/ProgressView.tsx`, `src/features/profile/ProfileView.tsx`, `src/features/ai-tutor/YolchiAIChatView.tsx`, `src/features/onboarding/OnboardingView.tsx`, `src/features/tour/ProductTourView.tsx`):**
     - Consolidated component styles cleanly under `@layer components` in `src/theme.css` and eliminated all Tailwind `!` override hacks across the entire `src/**/*.tsx` tree (`0` `!` utilities enforced by Vitest source scan).
     - Applied `.agents/rules/edtech-ui.md` Rule 2 (`.highlight` pill badge + split accent heading), Rule 3 (3-tier Dashboard course cards with colored icon + badge header, title + 2-line description + progress bar body, lesson/XP metadata + `.commonBtn` CTA footer), and Rule 4 (`.edtech-card-hover` `-6px` hover lift + `100ms` stagger; `.rise-in, .fade-up` `animation-fill-mode: backwards` so entrance animation never locks `transform` after finishing).
     - Added pre-paint `<meta name="theme-color">` synchronization in `index.html` & `public/preferences-init.js` and updated the CSP `script-src` SHA-256 hash in `vercel.json` (`sha256-NMOvvzIWlaKdJUDhB/aSRzi78z1q62f6kxRDYqRDnRM=`).
   - **Flutter `Ink` Ripples, Staggered `EdTechReveal` & Accessibility (`mobile/lib/core/widgets/app_card.dart`, `app_button.dart`, `edtech_reveal.dart`, `mobile/lib/features/dashboard/dashboard_screen.dart`):**
     - Migrated `AppCard` and `AppButton` onto `Material` -> `Ink` -> `InkWell` so press ripples paint visibly over filled backgrounds (while keeping `AppCard` border on outer `AnimatedContainer.foregroundDecoration` + `EdgeInsets.all(borderWidth)` padding compensation so edge hit-testing stays full-bleed), respecting `MediaQuery.disableAnimationsOf(context)` (`NoSplash.splashFactory`), `48x48` minimum tap targets, and `Semantics(button/selected/enabled)`.
     - Fixed `EdTechReveal` to implement true start-delay staggering (`delay = 100ms * index`, `duration <= Duration.zero` guard, `alwaysIncludeSemantics: true`) instead of stretching animation duration.
     - Updated `DashboardScreen` (`AppBar` `toolbarHeight` scaling at `2.0x`, `48x48` swap button, filter tabs on `Material->Ink->InkWell` with `minHeight: 48`, `semanticSelected`, `LinearProgressIndicator` `cPct == 0 ? 0.0` + `semanticsValue`, lifted `maxLines` at `textScale > 1.35`, `Flexible` CTA pill text to prevent `360px @ 2.0x` overflow, removed duplicate Search `Semantics`).
   - **Test Evidence:** Web `w5_b1_accessibility_ux_and_design.test.tsx` (`0` `!` hacks across `src/**/*.tsx`, pre-paint `theme-color` VM test, `.highlight`/split heading/3-tier card tests), `LighthouseAndAgenticCompliance.test.ts` (CSP SHA-256 sync), Playwright `w5-b1-a11y-contrast-chrome.mjs` (live Chromium `.edtech-card-hover:hover` `matrix(1, 0, 0, 1, 0, -6)` check without `reducedMotion`), Mobile `w5_b1_formula_deeplink_and_ui_test.dart` (`Ink` ripple, staggered `EdTechReveal` delay, and `meetsGuideline` tap-target/label accessibility tests).

---

## 2. Independent 3-Track Review & Finding Resolutions

After initial implementation, three independent read-only subagent reviews ran against base `27ae05fe`:
- **`spec-reviewer` (`d44d3abd-328d-4a50-b864-2a3494d9cef4`)**
- **`code-reviewer` (`c0599774-ff4d-4425-aa22-0a69fbc14ef3`)**
- **`flutter_a11y_agent` (`ce1b952d-af47-4f64-9560-fa66a987be52`)**

Every Critical, Blocker, and Important finding raised across all three reviews was fixed and re-verified before final commit `4e6c1ae`:
1. **Undefined Tailwind v4 tokens (`code-reviewer` / `spec-reviewer`):** Replaced `29` undefined `border-line`/`bg-subtle`/`bg-line` utilities in `DemoShowcaseView.tsx` & `AdaptiveCyclePanel.tsx` with declared `border-hairline`/`bg-sand`/`bg-muted`.
2. **`.fade-up` locking hover transform (`code-reviewer`):** Changed `animation-fill-mode: both` -> `backwards` in `src/index.css` so `.edtech-card-hover:hover` truly lifts `-6px` in live Chromium (now asserted directly by `w5-b1-a11y-contrast-chrome.mjs`).
3. **Residual Tailwind `!` overrides (`spec-reviewer`):** Removed the last `7` `!` overrides (`YolchiAIChatView.tsx`, `OnboardingView.tsx`, `ProductTourView.tsx`) and widened the Vitest guard to scan all `src/**/*.tsx`.
4. **Residual Web contrast & a11y fixes (`code-reviewer` / `spec-reviewer`):** Fixed `ProfileView.tsx` (`--status-emerald-*`), `AILessonGeneratingCard.tsx` (semantic tokens), `--color-amber: #a14908`, `ReinforcementModal.tsx` (`text-slatefine`), `PitchShowcaseView.tsx` & `DemoShowcaseView.tsx` text `selection:*`, active passed step-pill `<CheckCircle2>` `text-white`, removed duplicate `role="alert"` on top lesson mirror banner (`aria-hidden="true"`), and guarded `mq.addEventListener` in `Navbar.tsx`.
5. **Cross-course switch races & `tsconfig.test.json` (`code-reviewer`):** Added `activeLessonIdRef` + `isLoading || (switchingCourse && !currentLesson)` on Web; added `_pendingInitialLoad`, `didUpdateWidget` superseding, `(_switchingCourse && lesson == null)` guard, disabled back button while switching, `SafeArea` mismatch layout, dark-mode `ExpansionTile` divider fix, and `48x48` dismiss `IconButton` on Flutter; added `src/__tests__/w5_b1_*.ts*` to `tsconfig.test.json` and resolved all strict test typings.
6. **Flutter accessibility & hit-testing (`flutter_a11y_agent`):** Added readable `MathFormulaWidget` `Semantics`, `EdTechReveal` `duration <= Duration.zero` guard + `alwaysIncludeSemantics`, `AppCard` `foregroundDecoration` border + `EdgeInsets.all(borderWidth)` full-bleed hit-testing + `Semantics`/`NoSplash`, `AppButton` disabled/outline contrast + `48x48` min target + `NoSplash`, `subject_icon.dart` Light English `5.86:1`, `adaptive_cycle_card.dart` `>= 5.48:1`, `dashboard_screen.dart` `2.0x` `toolbarHeight` / `48x48` controls / `semanticsValue` / lifted `maxLines`, and added `meetsGuideline` checks to `w5_b1_formula_deeplink_and_ui_test.dart`.
7. **Expanded E2E contrast coverage (`spec-reviewer`):** Expanded `tests/e2e/w5-b1-a11y-contrast-chrome.mjs` to `12` routes × `2` themes = `24` states + English CEFR Roadmap Light/Dark + live `.edtech-card-hover` `-6px` lift check.

---

## 3. Final Post-Review Verification Matrix

| Layer | Exact Command / Gate | Exit Code | Verified Result & Counts |
|---|---|---|---|
| **Web Typecheck & Lint** | `npm run typecheck`, `npm run typecheck:tests`, `npm run lint` | `0` / `0` / `0` | `0` TS errors (`tsc -b` & `tsconfig.test.json`, incl. `w5_b1_accessibility_ux_and_design.test.tsx`); `0` lint errors (`9` pre-existing `react(only-export-components)` warnings across `276` files) |
| **Web Full Vitest** | `npm test` | `0` | **`80/80` test files, `539/539` tests passed (`0` failed)**, incl. **`11/11`** `w5_b1_accessibility_ux_and_design.test.tsx` |
| **Web Build & Bundle Isolation** | `npm run build` & `npx vitest run src/__tests__/W0B2BundleAnswerKeyIsolation.test.ts` | `0` / `0` | `2409` modules transformed (`0` errors); post-build `W0B2BundleAnswerKeyIsolation.test.ts` **`6/6` passed** |
| **Web Playwright E2E** | `npm run test:e2e` | `0` | **`6/6` E2E suites passed**: `product-tour.mjs` (`42` groups, `0` page errors), `journey.mjs` (`88` assertions, `360px`–`1920px` + `20` RU dark layouts), `pitch-chatbot.mjs` (`1440x900` & `390x844`), **`w5-b1-a11y-contrast-chrome.mjs` (`24/24` WCAG AA states `0` failures, `.edtech-card-hover` `-6px` lift, mobile chrome `<= 132px` on `320px`/`375px`/`768px`, `"Bilim xaritasi"` tile, segmented toggle, cross-course 1-tap switch, English Roadmap Light/Dark `0` failures)**, `pilot-knowledge-map.mjs` (`7/7`), `w4-b2-auth-callback-switch.mjs` (Scenarios A, B & C) |
| **Flutter Static Analysis** | `flutter analyze --no-pub --fatal-infos` | `0` | **`No issues found!`** (`strict-casts`, `strict-inference`, `strict-raw-types`) |
| **Flutter Full Suite** | `flutter test --no-pub -j 4` | `0` | **`669` passed, `2` pre-existing env-gated skips (`local_supabase_test.dart`), `0` failed** (incl. **`7/7`** `w5_b1_formula_deeplink_and_ui_test.dart` w/ `meetsGuideline` & `MathFormulaWidget` semantics checks) |
| **Deno Edge Function** | `deno check --no-lock supabase/functions/yolchi-tutor/index.ts`, `deno test --no-lock --allow-env --allow-read supabase/functions/yolchi-tutor/` | `0` / `0` | Clean typecheck; **`46 passed \| 0 failed`** |
| **Curriculum & Media Validators** | `validate-english-curriculum.mjs`, `verify-english-media.py`, `validate-all-curricula.mjs` | `0` / `0` / `0` | All 3 curriculum & media integrity checks passed with `0` regressions |
| **Hygiene & Boundaries** | `git diff --check`, secret/ignore/Clean Architecture scan, protected worktree check | `0` | `0` whitespace errors, `0` secrets/`.env`/`@ts-ignore`/`eslint-disable`, `0` Web/Flutter Clean Architecture domain import violations, `41` migrations & lockfiles & `FIX-P0-26` untouched, prior worktrees (`5c22343`, `27ae05f`) untouched |

---

## 4. Remaining Limitations, `UNVERIFIED / BLOCKED` Scope & Cumulative Totals

- **Blocked (`BLOCKED`):** `FIX-P0-26` remains **`BLOCKED — RELEASE SIGNING CREDENTIALS MISSING`** (untouched in `W5-B1`).
- **Unverified Environments (`UNVERIFIED`):** Physical iOS/Android hardware devices & screen readers (TalkBack/VoiceOver real-device audio/haptics/touch verification), staging and production Supabase deployments & live Vercel edge CSP/header delivery (`vercel.json` CSP hash verified locally), live Docker `supabase start` (`local_supabase_test.dart` `2` env-gated skips and `npm run test:e2e:supabase`), live interactive `/browser` Chrome DevTools walk-through (automated Playwright headless Chromium used for all 24 contrast/layout/hover states), and paid live AI API calls remain **`UNVERIFIED`**.
- **Cumulative Repository Totals:** **`86 / 121 FIXED_LOCAL`** (`25 P0`, `43 P1`, `18 P2`, `0 P3`), **`1 / 121 BLOCKED`** (`FIX-P0-26`), **`34 / 121 OPEN`** (`2 P0`, `12 P1`, `12 P2`, `8 P3`), `0 VERIFIED_STAGING`, `0 VERIFIED_PRODUCTION`. Baseline **`49.28 / 100 (NO-GO)`** and total `121` findings preserved.
- **Stop Point:** `W5-B1` (`4 / 4 FIXED_LOCAL`) is complete. Execution stops cleanly before `W5-B2`.
