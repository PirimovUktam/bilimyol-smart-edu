# BilimYo‘l Smart Edu — Wave 6 Batch W6-B4 Remediation Report

- **Repository:** `PirimovUktam/bilimyol-smart-edu`
- **Branch:** `fix/wave-6-b4-final-quality-hardening`
- **Isolated Worktree:** `C:\Users\user\.gemini\antigravity\worktrees\Bilimyol\fix_wave_6_b4_remaining_findings`
- **Base Branch & SHA (`W6-B3`):** `fix/wave-6-b3-final-quality-hardening` @ `23696c1b9d111897786f4097366496ffcc43b461` (verified exact match; unchanged)
- **Reviewed Code HEAD SHA:** `2af6c8870dfdda332898e42003925b4fe09c35b7` *(this report and the tracker update follow in a separate documentation-only commit per delivery rules; CI executes again on that final HEAD)*
- **Immutable Audit Baseline (`READ-ONLY`):** `5c22343b2246dedcee7866cd11931c48346cf65c`
- **Original Audit Composite Score (Preserved):** **`49.28 / 100 — NO-GO`** *(not inflated by local fixes)*
- **Draft Pull Request (Open, Unmerged):** [PR #23 — Wave 6 Batch W6-B4: Final P3 Remediation and Quality Hardening](https://github.com/PirimovUktam/bilimyol-smart-edu/pull/23)
- **Live CI on Reviewed Code Commit (`2af6c88`):** [Run #48307442693 (Attempt 2)](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48307442693) — **`7 / 7 SUCCESS`** *(note: `mobile-release` credential gate passed with production signing steps skipped; `FIX-P0-26` remains `BLOCKED`)*
- **Date:** `2026-12-09`

---

## 1. Executive Summary

Wave 6 Batch **`W6-B4`** is the final local remediation batch for the immutable Global AI Hackathon audit inventory (`121` canonical findings). All **six** assigned `P3` findings — `FIX-P3-01`, `FIX-P3-02`, `FIX-P3-03`, `FIX-P3-04`, `FIX-P3-05`, and `FIX-P3-07` — were verified directly against the read-only baseline at `5c22343b2246dedcee7866cd11931c48346cf65c`, remediated with minimal production fixes and forward-only transactional Migration `#46` (`20261213000100_w6_b4_p3_schema_and_policy_hygiene.sql`), verified across Web, Flutter (`3.47.9 stable`), Deno Edge Functions (`--frozen`), Playwright E2E, and disposable PostgreSQL `17.11` (dual-posture `cloud_default` + `legacy_grants`, `2x` forward idempotency, and a pre-`#46` to `#46` upgrade backfill probe), audited across **three rounds** by three independent read-only reviewers ending in unanimous **`3 / 3 APPROVE`** (`0` Critical, `0` Major), and validated in live GitHub Actions CI (**`7 / 7 SUCCESS`** on `2af6c8870dfdda332898e42003925b4fe09c35b7`, Run `#48307442693` Attempt 2).

Before implementing `W6-B4`, a read-only pre-flight audit reconciled the `W6-B3` schema-contract reporting wording (`client_rpcs=25` vs `27` required SQL/schema RPC signatures) in dedicated documentation-only commit `4ae8654d5dfa0d90b2ac73f215b3a8c96feb0a8c` without modifying RPC behavior or weakening the verifier.

With `W6-B4` complete locally, cumulative ledger totals recalculated programmatically from `docs/implementation/REMEDIATION_PROGRESS.md` are:

- **`120 / 121` `FIXED_LOCAL`** (`27` `P0`, `55` `P1`, `30` `P2`, `8` `P3`)
- **`0 / 121` `OPEN`**
- **`1 / 121` `BLOCKED`** — `FIX-P0-26` (`BLOCKED — RELEASE SIGNING CREDENTIALS MISSING`)
- **`0 / 121` `VERIFIED_STAGING`**
- **`0 / 121` `VERIFIED_PRODUCTION`**
- **Wave 6 Progress:** `16 / 16` `FIXED_LOCAL` (`W6-B1` `3/3`, `W6-B2` `1/1`, `W6-B3` `6/6`, `W6-B4` `6/6`)

No staging or production database was modified, no deployment was performed, `main` was untouched during `W6-B4` (an external merge `PR #22` landed before `W6-B4` started; see Section 11), no lockfile was changed, no fake signing credential was introduced, and Draft PRs `#18`, `#19`, `#21`, and `#23` all remain open and unmerged.

---

## 2. Exact Canonical Scope & Source References

### 2.1 W6-B4 Canonical Scope (`5c22343b2246dedcee7866cd11931c48346cf65c`)

All six items were extracted from `docs/hackathon-audit/FINAL_FINDINGS_MATRIX.md` and `docs/hackathon-audit/PRIORITIZED_FIXES.md` inside the read-only audit worktree:

| Finding ID | Severity | Stage / Origin ID | Evidence IDs | Audit Source Lines | Primary Canonical Scope | Status |
|---|---|---|---|---|---|---|
| `FIX-P3-01` | `P3` | `PROD-13` / `PED-P3` | `EV-014, EV-044` | `FINAL_FINDINGS_MATRIX.md:71`, `PRIORITIZED_FIXES.md:138` | Expand Goal/Daily Time out of `<details>` on Web `OnboardingView`; support multi-word offline bilingual UZ/RU flashcard lookup in Web `DictionaryLookup`; remove dead `"Premium Ta’lim"` / `"Tez orada!"` CTA from `DashboardView` and `Navbar`. | `FIXED_LOCAL` |
| `FIX-P3-02` | `P3` | `FIX-005` | `EV-003` | `FINAL_FINDINGS_MATRIX.md:224`, `PRIORITIZED_FIXES.md:139` | Replace nonexistent `ui-ux-pro-max` reference at `.agents/skills/bilimyol-english-curriculum/SKILL.md:71` with `.agents/skills/edtech-redesign/SKILL.md` and `.agents/rules/edtech-ui.md`. | `FIXED_LOCAL` |
| `FIX-P3-03` | `P3` | `FIX-006` / `ROAD-10` | `EV-003, EV-019, EV-036` | `FINAL_FINDINGS_MATRIX.md:120`, `PRIORITIZED_FIXES.md:140` | Add explicit root `LICENSE` linked from `README.md`; keep Uzbek curriculum/Edge free of typos (`Teqlar`, `Chumchu`, `qandai`, `tuxtach*`); split `skill_math_expressions` from `skill_math_algebra` so all 7 Math Mastery Pilot nodes carry distinct `skill_id` values; move `content/math-pilot/addition-media.json` out of `"draft"`. | `FIXED_LOCAL` |
| `FIX-P3-04` | `P3` | `UX-13` | `EV-044, EV-049, EV-050` | `FINAL_FINDINGS_MATRIX.md:72`, `PRIORITIZED_FIXES.md:141` | Replace unlabeled `6 870 545 · +9,3%` stat on `WelcomeView` with factual 4-subject scope; align minimum password length (`8` chars matching `supabase/config.toml`) across Web and Mobile signup/reset; support `/courses`, `/roadmap/`, `/dashboard/` path aliases; make `<YolchiAIMascot />` SVG `<defs>` IDs collision-safe via `useId()`; replace Flutter generic explore logo icon with vector book emblem (`BilimYolLogo`); add visible label chip next to `swap_horiz` on Mobile `DashboardScreen`. | `FIXED_LOCAL` |
| `FIX-P3-05` | `P3` | `ENG-16` | `EV-053, EV-055..058` | `FINAL_FINDINGS_MATRIX.md:150`, `PRIORITIZED_FIXES.md:142` | Replace silent exception swallowing on key unexpected Web/Flutter runtime catch blocks with structured `AppLogger` (surfacing `AbortError` in `ReinforcementModal` and localized `AuthException` mapping in Mobile `ResetPasswordScreen`); remove hardcoded Windows font paths from Mobile tests; untrack and gitignore 7 generated desktop Flutter plugin registrant files; update stale `69/69` test count in `mobile/README.md`; drop unused legacy SQL tables `public.daily_activity` and `public.lesson_attempts`. | `FIXED_LOCAL` |
| `FIX-P3-07` | `P3` | `SEC9-15` | `EV-061` | `FINAL_FINDINGS_MATRIX.md:180`, `PRIORITIZED_FIXES.md:144` | Drop redundant B-tree indexes (`idx_daily_stats_user_date`, `idx_sessions_user`, `idx_profiles_role`); drop dead `FOR ALL` RLS policies (`generated_lessons`, `learning_sessions`, `roadmap_nodes` narrowed to `FOR SELECT TO authenticated`; `ai_recommendations` already dropped in `W3-B3`, `lesson_attempts` dropped above); narrow remaining `{public}` policies (`learner_profiles`, `user_preferences`) strictly to `TO authenticated` matching active grants; align `public.provision_missing_profiles()` with `public.handle_new_user()` (`streak_days = 0`, `last_activity_date = NULL`, text clamping, HTTPS avatar check, `selected_course_id = NULL`, `role = 'student'`); list all SQL suites including `beginner_learning_start_regression.sql` in `supabase/tests/README.md`. | `FIXED_LOCAL` |

No finding was missing from the canonical audit baseline (`0` `BLOCKED — SOURCE FINDING NOT FOUND`).

### 2.2 W6-B3 Pre-Flight Schema-Contract Consistency Check (`4ae8654`)

Read-only inspection of `scripts/verify-supabase-schema-contract.mjs`, `src/core/config/schemaContract.ts`, `supabase/migrations/20261212000100_w6_b3_handle_new_user_and_schema_contract.sql`, and all literal `.rpc()` call sites across Web (`src/`), Flutter (`mobile/lib/`), and Edge (`supabase/functions/`) confirmed there was **no** verifier bug or missing RPC:

- **`27` `REQUIRED_PUBLIC_RPCS`** (identical across `verify-supabase-schema-contract.mjs`, `schemaContract.ts`, migration `#45`, and migration `#46`) decompose cleanly into:
  - **`24`** active application / admin / Edge Function literal `.rpc()` call sites (excluding the retired fail-closed stub `award_xp`), plus
  - **`1`** self-probe call to `get_schema_contract_status` (`src/core/config/schemaContract.ts:114`) — together printed by the static scanner as **`client_rpcs=25`**, plus
  - **`2`** intentionally required non-client SQL/operator contract RPCs with zero static client `.rpc()` callers: `admin_update_user_role(uuid,text)` and `can_open_math_lesson(text)`.
- Corrected documentation wording only in commit `4ae8654d5dfa0d90b2ac73f215b3a8c96feb0a8c` (`docs/implementation/wave-6/W6-B3_REPORT.md`, `docs/implementation/REMEDIATION_PROGRESS.md`, `docs/operations/SUPABASE_FORWARD_MIGRATION_RUNBOOK.md`; `3` files, `+5 / -5`).

*(Line-reference shift note: `4ae8654` cited `src/data/repositories/SupabaseLearnerRepository.ts:1498` for the retired `award_xp` reference; `fc87411` shifted that line to `:1501` due to adding the `AppLogger` import.)*

---

## 3. Six Findings — Before / After, Root Cause & Implementation

### `FIX-P3-01` (`PROD-13` / `PED-P3`) — Onboarding Visibility, Bilingual Multi-Word Dictionary & Dead Premium CTA
- **Before:** Web `OnboardingView` hid Goal (`#start-goal`) and Daily Time (`#start-minutes`) selects inside a collapsed `<details>` element; `DictionaryLookup` rejected multi-word input containing spaces and served English-only online definitions; `Navbar` and `DashboardView` rendered a dead `"Premium Ta’lim"` card opening a `"Tez orada!"` stub.
- **Root Cause:** Progressive-disclosure accordion concealed core personalization inputs; dictionary lookup lacked a local flashcard glossary adapter and restricted queries to single tokens; placeholder monetization UI remained wired in navigation and dashboard chrome.
- **Implementation:**
  - Expanded `#start-goal` and `#start-minutes` directly into the `OnboardingView` form flow with explicit `min-h-11` (`>= 44px`) touch targets and removed the `<details>` wrapper (`src/features/onboarding/OnboardingView.tsx`), updating matching legacy `<details>` assertions in `src/__tests__/w5_b2_accessibility_fonts_and_ux.test.tsx` and `tests/e2e/w5-b2-a11y-mobile-ux.mjs`.
  - Extracted lazy-loaded offline bilingual UZ/RU glossary helper `src/app/curriculum/englishGlossary.ts` (preserving the Clean Architecture boundary forbidding `features -> data` imports) with `MAX_RAW_DICTIONARY_INPUT_LENGTH = 160`, an `O(n)` index-loop `EDGE_TRIM_CHARS` stripper handling alternating edge whitespace and punctuation (e.g., `"? What’s your name ?"` -> `"what's your name"`), exact normalized matching, and partial phrase matching strictly gated on `normalizedQuery.includes(' ')` so standalone words (e.g., `"left"`) are never hijacked by multi-word flashcards (e.g., `"turn left"`).
  - Updated `src/features/dictionary/DictionaryLookup.tsx` to check the lazy local bilingual glossary first, fall back to `api.dictionaryapi.dev` with encoded multi-word phrases, enforce the pre-normalization `160`-char raw cap, and emit `lang={language === 'ru' ? 'uz' : 'ru'}` on `secondaryDefinition`.
  - Removed the dead `"Premium Ta’lim"` / `premiumSoonOpen` UI state and cards from `src/presentation/components/Navbar.tsx` and `src/features/dashboard/DashboardView.tsx`.
- **After:** Goal and Daily Time selectors are immediately visible and touch-accessible; multi-word phrases like `"Good morning"` resolve offline with localized UZ/RU definitions and examples; standalone and multi-word unknown terms reach `api.dictionaryapi.dev`; no dead Premium door appears.
- **Scope Boundary:** Canonical `FIX-P3-01` (`FINAL_FINDINGS_MATRIX.md:71`) targets Web; Mobile `mobile/lib/features/lesson/dictionary_sheet.dart:48-65` remains single-word online-only and is tracked as a future parity enhancement in Section 12.

### `FIX-P3-02` (`FIX-005`) — Broken Agent Sub-Skill Reference
- **Before:** `.agents/skills/bilimyol-english-curriculum/SKILL.md` line `71` referenced nonexistent sub-skill `ui-ux-pro-max`.
- **Root Cause:** Stale external skill name was left in the workspace skill specification instead of linking repository-local design references.
- **Implementation:** Replaced `ui-ux-pro-max` in `.agents/skills/bilimyol-english-curriculum/SKILL.md` with `.agents/skills/edtech-redesign/SKILL.md` and `.agents/rules/edtech-ui.md`, backed by a repository-wide existence test scanning all `.agents/skills/*/SKILL.md` files for `.agents/(skills|rules)/*.md` links and banning `ui-ux-pro-max`.
- **After:** Every `.agents/` markdown reference resolves to an existing repository file.

### `FIX-P3-03` (`FIX-006` / `ROAD-10`) — License, Orthography, `skill_math_expressions` Split & Pilot Media Storyboard
- **Before:** No root `LICENSE` file existed while `DemoShowcaseView.tsx:988` displayed `(Open Source)`; audit flagged legacy Uzbek typos (`Teqlar`, `Chumchu`, `qandai`, `tuxtach*`); `node_math_expressions` (`lesson_math_expressions_intro`) shared `skill_math_algebra` with `node_math_alg`; `content/math-pilot/addition-media.json` had `"reviewStatus": "draft"`.
- **Root Cause:** Missing license file, pilot skill reuse under `skill_math_algebra`, and unfinalized storyboard status.
- **Pre-Existing Prior-Wave Coverage (not double-counted):** Legacy Uzbek typos (`Teqlar`, `Chumchu`, `qandai`, `tuxtach*`) were already corrected in Wave 2; Web `KnowledgeMapView`, Mobile `KnowledgeMapScreen` multi-node aggregation (`knowledge_map_screen.dart:1210-1217`), and Mobile `GetKnowledgeMapUseCase.strongestSkill` (`:13,47-55,62`) were already implemented in prior waves. Regression checks were retained/added to guard against reintroduction.
- **Implementation:**
  - Added conservative `All rights reserved` root `LICENSE` (explicitly noting `CC BY 4.0` third-party attributions in `content/math-pilot/sources.json`, third-party OSS dependencies, and `.agents/skills/*/LICENSE` carve-outs because repository metadata shows `licenseInfo: null` and private manifests), linked `LICENSE` from `README.md`, and removed the contradictory `(Open Source)` suffix at `src/features/pitch/DemoShowcaseView.tsx:988`.
  - Split `skill_math_expressions` (`Harfli ifodalar` / `Алгебраические выражения`, code `MATH_EXPR`) from `skill_math_algebra` in `content/math/curriculum.json` and Migration `#46` (`supabase/migrations/20261213000100_w6_b4_p3_schema_and_policy_hygiene.sql`):
    - Upserted `public.skills` row `skill_math_expressions`.
    - Updated `public.lessons` (`lesson_math_expressions_intro`, guarding `pg_catalog.jsonb_set` with `pg_catalog.jsonb_typeof(reinforcement_exercise) = 'object'`), `public.roadmap_nodes` (`node_math_expressions`), and defensively `public.questions` (`pg_catalog.starts_with(id, 'q_pilot_lesson_math_expressions_intro_') OR id = 'q_live_math_expressions_intro_practice'`).
    - Added an idempotent `DO $$` backfill block migrating post-`#26` `public.answer_attempts` (`lesson_id IN ('lesson_math_expressions_intro', 'reinf_node_math_expressions')`, `q_pilot_lesson_math_expressions_intro_*`, or `q_live_math_expressions_intro_practice`) and `public.reinforcement_attempts` (`reinforcement_node_id IN ('reinf_node_math_expressions', 'node_math_expressions')` or containing `lesson_math_expressions_intro` for Priority-2 targets) from `skill_math_algebra` to `skill_math_expressions`, deleting stale `skill_math_algebra` rows in `public.learner_skill_scores` for affected users (sorted `ORDER BY user_id`), and invoking `bilimyol_private.recalculate_course_skill_scores_for_user(v_uid, 'course_math_01')`.
    - Updated aligned SQL regression fixtures (`math_mastery_pilot_regression.sql`, `w1_b4_roadmap_unlock_and_spaced_review_regression.sql`, `w2_b3_it_logic_rendering_and_content_regression.sql`).
  - Marked `content/math-pilot/addition-media.json` `"reviewStatus": "approved"` with honest `"mediaRecordingStatus": "storyboard_and_captions_approved_pending_video"` across sequential 40s scenes and verified `node scripts/prepare-lesson-media.mjs` builds `.vtt`/`.txt` artifacts cleanly without fabricating a video binary.
- **After:** All 7 Math Mastery Pilot roadmap nodes carry distinct `skill_id` values (`node_math_expressions` -> `skill_math_expressions`, `node_math_alg` -> `skill_math_algebra`); upgrading a mastered pre-`#46` learner preserves `answered=5/5`, `mastery_state='mastered'`, unlocked `node_math_eq`/`node_math_alg`, independent `skill_math_algebra` scoring, and idempotent `complete_reinforcement` replay (`already_processed: true`, zero SQLSTATE `42501`).

### `FIX-P3-04` (`UX-13`) — Landing Stat, Uniform 8-Char Password Policy, Path Aliases, SVG `<defs>` IDs & Mobile Branding
- **Before:** `WelcomeView` showed an unlabeled `6 870 545 · +9,3%` statistic; password minimum length drifted (`8` on Mobile reset vs `6` on Web signup/reset and Mobile signup); `/courses`, `/roadmap/`, and `/dashboard/` path variants fell back unexpectedly; `<YolchiAIMascot />` used hardcoded static SVG `<defs>` gradient IDs; Mobile `BilimYolLogo` rendered generic `Icons.explore_rounded`; Mobile `DashboardScreen` subject switcher displayed only an unlabeled `swap_horiz_rounded` icon.
- **Root Cause:** Leftover pitch stat copy, inconsistent client validator constants versus `supabase/config.toml` (`minimum_password_length = 8`), query-only route handling, static SVG ID strings, and placeholder Material icon usage.
- **Implementation:**
  - Replaced `6 870 545 · +9,3%` on `src/features/auth/WelcomeView.tsx` with the real 4-subject curriculum scope and updated localized labels in `src/core/locales/messages.ts` and `src/core/locales/messages.ru.ts`.
  - Standardized the 8-character trimmed password minimum across Web (`RegisterView.tsx`, `ResetPasswordView.tsx`, `AuthContext.tsx`) and Mobile (`register_screen.dart`, `reset_password_screen.dart`, and repository-layer `_assertMinimumPasswordLength` in `supabase_auth_repository.dart` throwing `AuthException(code: 'weak_password')`), plus added UZ/RU localization for `'same_password'` in `mobile/lib/core/auth/auth_error_message.dart`.
  - Extracted `readRouteFromParts` to `src/app/router/routeParsing.ts` (avoiding `react(only-export-components)` warnings in `AppRouter.tsx`) using a prototype-safe `Map<string, AppView>([['courses', 'course-selection']])` and trailing-slash normalization (`/courses`, `/courses/`, `/roadmap/`, `/dashboard/`).
  - Scoped all 5 `<YolchiAIMascot />` SVG `<defs>` IDs per mounted instance with React `useId()` (`10` unique IDs across 2 simultaneous mounts).
  - Replaced generic `Icons.explore_rounded` in `mobile/lib/core/widgets/bilim_yol_logo.dart` with a `RepaintBoundary`-wrapped `_BilimYolBookEmblemPainter` vector emblem matching Web `BilimYolLogo.tsx`.
  - Added a visible localized subject switcher chip (`AppStrings.subjectChipLabel` `'Fan'`/`'Предмет'`, stacking to `subjectChipCompactLabel` `'Fan'`/`'Предм.'` above `1.35x` text scale with `>= 48x48dp` target) in `mobile/lib/features/dashboard/dashboard_screen.dart`, updating `mobile/test/features/auth_accessibility_and_ui_test.dart` as needed and adding a `320x568 @ 2.0x` Russian zero-overflow test.
- **After:** Landing copy reflects live platform scope; signup and reset enforce 8 characters uniformly on Web and Mobile (matching `supabase/config.toml`); `/courses` and trailing-slash aliases resolve cleanly while `/constructor` and `/__proto__` return `'welcome'`; concurrent mascot SVGs have zero colliding IDs; Mobile branding and subject switcher chip match Web visually without small-screen overflow.

### `FIX-P3-05` (`ENG-16`) — Error Visibility & Redacting Logging, Portable Test Fonts, Desktop Registrants & Dead SQL Tables
- **Before:** `ReinforcementModal` silently swallowed `AbortError` submissions (and later needed stale `useRoadmapStore.error` clearing and raw `err.message` removal); Mobile `ResetPasswordScreen` swallowed `AuthException` (and directly imported `package:supabase_flutter`); key Web/Mobile runtime catches dropped diagnostic context; `m2_core_trio_test.dart` and `m3_routes_redesign_test.dart` hardcoded `C:\Users\...` workstation font paths; 7 generated desktop Flutter plugin registrant files were git-tracked and mutated by `flutter test`; `mobile/README.md` reported stale `69/69` tests; dead unreferenced tables `public.lesson_attempts` and `public.daily_activity` remained in Postgres.
- **Root Cause:** Missing shared structured logger helpers, missing `AbortError`/error-reset UI wiring, workstation-specific test font loading, absent desktop registrant `.gitignore` rules, stale README prose, and unpruned initial-schema tables.
- **Implementation:**
  - Added `src/core/runtime/appLogger.ts` (`redactSensitiveText` + `AppLogger.warn`/`error`) and `mobile/lib/core/errors/app_logger.dart` (`AppLogger.redact` + `AppLogger.warn`), stripping `Bearer` tokens, JWTs (`eyJ...`), `sb_secret_*`, `AIza*`, URL userinfo (`scheme://...@`), and sensitive key-value/JSON pairs (including optional closing quote `["']?`) **before** clipping to `240` characters; Flutter release builds (`!kDebugMode`) emit only `runtimeType` and optional structured `AuthException.code`/`PostgrestException.code` with zero raw message or stack trace.
  - Wired `AppLogger.warn` across targeted unexpected runtime/auth/repository/provider catches: `ReinforcementModal.tsx`, `SupabaseLearnerRepository.ts` (`resolveLessonCourseId`), `AuthContext.tsx`, `LoginView.tsx`, `ForgotPasswordView.tsx`, `ConfirmationResend.tsx`, `AdminContentService.ts`, `reset_password_screen.dart`, `supabase_auth_repository.dart`, `providers.dart`, `course_providers.dart`, and `lesson_session_providers.dart`.
  - Updated `src/features/reinforcement/ReinforcementModal.tsx` to display a visible `role="alert"` on `AbortError` (`assessment.reinforcementCancelled`), display a static sanitized localized message on unexpected non-abort throws (`${t('assessment.notSaved').replace(/:+\s*$/, '')}${t('assessment.retrySuffix')}` — no raw `err.message`, no `":."` join), prioritize `localSubmitError` ahead of `submissionError`, and reset feedback + stale `useRoadmapStore.error` via `clearFeedbackOnEdit()` on modal open and across all answer/rubric checkbox edit handlers.
  - Updated `mobile/lib/features/auth/reset_password_screen.dart` to remove the direct `package:supabase_flutter` import (delegating to `isAuthException()` / `authErrorCode()` / `authErrorMessage()` in `mobile/lib/core/auth/auth_error_message.dart`, and banning `package:supabase_flutter/` under `mobile/lib/features/` in `src/__tests__/w4_b1_reliability_navigation_architecture.test.tsx:723`), return inline with static `s.authServiceOfflineShort` when offline (removing raw `StateError.message` UI echo), and preserve `setState(() { _busy = true; _error = null; })` in `_leave()` against double-tap cancellation.
  - Added `mobile/test/helpers/test_fonts.dart` loading bundled repo fonts (`assets/fonts/...` with `mobile/assets/fonts/...` root-CWD fallback) and the active Flutter SDK's `MaterialIcons-Regular.otf` via `FLUTTER_ROOT` / executable ancestry; migrated `m2_core_trio_test.dart` and `m3_routes_redesign_test.dart`.
  - Removed from git tracking (`git rm --cached`) and ignored in `mobile/.gitignore` all 7 desktop generated Flutter plugin registrant files (`linux/flutter/generated_plugin_registrant.{cc,h}`, `linux/flutter/generated_plugins.cmake`, `macos/Flutter/GeneratedPluginRegistrant.swift`, `windows/flutter/generated_plugin_registrant.{cc,h}`, `windows/flutter/generated_plugins.cmake`).
  - Updated `mobile/README.md` to remove the stale `69/69` test count.
  - Dropped `public.lesson_attempts` and `public.daily_activity` without `CASCADE` in Migration `#46` (zero FKs, zero views, zero callers; also drops `lesson_attempts`'s legacy `{public}` `FOR ALL` policy).
- **After:** Errors in targeted flows are surfaced cleanly to users and logged safely with secret scrubbing; zero hardcoded Windows workstation paths remain under `mobile/test/`; `git status` stays clean after `flutter test`; legacy `lesson_attempts` and `daily_activity` tables no longer exist.

### `FIX-P3-07` (`SEC9-15`) — Redundant Indexes, Dead/Public RLS Policies, `provision_missing_profiles()` Parity & SQL Test Docs
- **Before:** Audit flagged 3 redundant/unused B-tree indexes (`idx_daily_stats_user_date` already dropped in `W5-B4` `FIX-P2-30`, plus `idx_sessions_user` and `idx_profiles_role`), dead `FOR ALL` RLS policies (`ai_recommendations` already dropped in `W3-B3` `FIX-P2-14`, `lesson_attempts` dropped under `FIX-P3-05`, plus `generated_lessons`, `learning_sessions`, and admin `roadmap_nodes`), remaining `{public}` RLS policies (`learner_profiles`, `user_preferences`), `public.provision_missing_profiles()` drifting from `public.handle_new_user()` (`streak_days = 1`, missing text bounds, permissive avatar regex, hardcoded `selected_course_id`), and `supabase/tests/README.md` omitting `beginner_learning_start_regression.sql` and newer regression suites.
- **Root Cause:** Superseded DDL objects accumulated across earlier migrations without pruning; backfill RPC was not updated alongside `handle_new_user()` in `W6-B3`.
- **Implementation (Migration `#46`, `20261213000100_w6_b4_p3_schema_and_policy_hygiene.sql`):**
  - Dropped `public.idx_daily_stats_user_date` (`IF EXISTS`), `public.idx_sessions_user` (superseded by `idx_sessions_user_heartbeat`), and `public.idx_profiles_role`.
  - Dropped dead `FOR ALL` policies `"Admins can manage generated lessons"` on `public.generated_lessons` and `"Sessions self management"` on `public.learning_sessions`.
  - Narrowed `public.roadmap_nodes` admin policy from `FOR ALL` to `FOR SELECT TO authenticated USING ((SELECT public.is_admin()))`.
  - Replaced `{public}` `FOR ALL` policies matching active grants while retaining `(SELECT auth.uid()) = user_id` initPlan wrappers: `public.learner_profiles` split into explicit `FOR SELECT`, `FOR INSERT`, and `FOR UPDATE` `TO authenticated` (matching `20261015000001:1193`); `public.user_preferences` narrowed to `FOR SELECT TO authenticated` (matching `20261106143239:13`).
  - Rewrote `public.provision_missing_profiles()` (`SECURITY DEFINER`, `SET search_path = ''`, `SET lock_timeout = '3s'`, `SET statement_timeout = '15s'`, `EXECUTE` granted solely to `service_role`) to mirror `public.handle_new_user()`: text bounds clamped via `pg_catalog.left` (`first_name` `120` defaulting to `'Foydalanuvchi'`, `last_name` `120`, `display_name` `250`, `btrim(email)` `320`), explicit `role = 'student'`, case-sensitive HTTPS `avatar_url` validation (`char_length <= 2048` and `~ '^https://[^[:space:]<>"/?#@[:cntrl:]]+([/?#][^[:space:]<>"[:cntrl:]]*)?$'`), `learner_profiles.selected_course_id = NULL`, and `gamification_profiles` `xp = 0, streak_days = 0, last_activity_date = NULL`.
  - Updated `public.get_schema_contract_status()` `schema_version` to `'20261213000100'` (preserving all `27` required RPCs, `5` views, `4` `security_barrier=true` checks, tables, and columns) and mirrored `EXPECTED_SCHEMA_VERSION = '20261213000100'` in `src/core/config/schemaContract.ts` (plus updated `w6_b3_migration_and_signup_atomicity_regression.sql`, `W6B3FinalQualityHardening.test.tsx`, `mobile/test/w6_b3_android_cleartext_and_schema_contract_test.dart` to dynamically pick the latest contract migration, and `docs/operations/SUPABASE_FORWARD_MIGRATION_RUNBOOK.md:8`).
  - Documented all `27` SQL regression files (including `beginner_learning_start_regression.sql` and `w6_b4_p3_schema_and_policy_hygiene_regression.sql`) in `supabase/tests/README.md`.
- **After:** Zero duplicate target indexes, zero dead `FOR ALL` policies on the 5 listed tables, zero `{public}`-role RLS policies in schema `public`, full 4-table parity for `provision_missing_profiles()` across edge-case `auth.users` rows without SQLSTATE `23514`, and schema contract `20261213000100` verified static + live.

---

## 4. Files Changed, Grouped by Subsystem

Across `23696c1b9d111897786f4097366496ffcc43b461..2af6c8870dfdda332898e42003925b4fe09c35b7`: **`70` files changed, `+2,550 / -511` lines**. Historical migrations `#1..#45` and all dependency lockfiles (`package-lock.json`, `mobile/pubspec.lock`, `supabase/functions/yolchi-tutor/deno.lock`) are untouched.

### Web Application (`23` files)
- `A` `src/app/curriculum/englishGlossary.ts`
- `A` `src/app/router/routeParsing.ts`
- `A` `src/core/runtime/appLogger.ts`
- `M` `src/app/router/AppRouter.tsx`
- `M` `src/core/config/schemaContract.ts`
- `M` `src/core/context/AuthContext.tsx`
- `M` `src/core/locales/messages.ts`
- `M` `src/core/locales/messages.ru.ts`
- `M` `src/data/repositories/SupabaseLearnerRepository.ts`
- `M` `src/data/services/AdminContentService.ts`
- `M` `src/features/auth/ConfirmationResend.tsx`
- `M` `src/features/auth/ForgotPasswordView.tsx`
- `M` `src/features/auth/LoginView.tsx`
- `M` `src/features/auth/RegisterView.tsx`
- `M` `src/features/auth/ResetPasswordView.tsx`
- `M` `src/features/auth/WelcomeView.tsx`
- `M` `src/features/dashboard/DashboardView.tsx`
- `M` `src/features/dictionary/DictionaryLookup.tsx`
- `M` `src/features/onboarding/OnboardingView.tsx`
- `M` `src/features/pitch/DemoShowcaseView.tsx`
- `M` `src/features/reinforcement/ReinforcementModal.tsx`
- `M` `src/presentation/components/Navbar.tsx`
- `M` `src/presentation/components/YolchiAIMascot.tsx`

### Web & E2E Tests (`5` files)
- `A` `src/__tests__/W6B4FinalP3Remediation.test.tsx`
- `M` `src/__tests__/W6B3FinalQualityHardening.test.tsx`
- `M` `src/__tests__/w4_b1_reliability_navigation_architecture.test.tsx`
- `M` `src/__tests__/w5_b2_accessibility_fonts_and_ux.test.tsx`
- `M` `tests/e2e/w5-b2-a11y-mobile-ux.mjs`

### Flutter Mobile Application (`11` files)
- `A` `mobile/lib/core/errors/app_logger.dart`
- `M` `mobile/lib/app/providers.dart`
- `M` `mobile/lib/app/providers/course_providers.dart`
- `M` `mobile/lib/app/providers/lesson_session_providers.dart`
- `M` `mobile/lib/core/auth/auth_error_message.dart`
- `M` `mobile/lib/core/l10n/app_strings.dart`
- `M` `mobile/lib/core/widgets/bilim_yol_logo.dart`
- `M` `mobile/lib/data/repositories/supabase_auth_repository.dart`
- `M` `mobile/lib/features/auth/register_screen.dart`
- `M` `mobile/lib/features/auth/reset_password_screen.dart`
- `M` `mobile/lib/features/dashboard/dashboard_screen.dart`

### Flutter Tests & Generated Desktop Hygiene (`15` files)
- `A` `mobile/test/helpers/test_fonts.dart`
- `A` `mobile/test/w6_b4_final_p3_remediation_test.dart`
- `M` `mobile/test/features/auth_accessibility_and_ui_test.dart`
- `M` `mobile/test/features/m2_core_trio_test.dart`
- `M` `mobile/test/features/m3_routes_redesign_test.dart`
- `M` `mobile/test/w6_b3_android_cleartext_and_schema_contract_test.dart`
- `M` `mobile/.gitignore`
- `M` `mobile/README.md`
- `D` `mobile/linux/flutter/generated_plugin_registrant.cc` *(untracked & gitignored)*
- `D` `mobile/linux/flutter/generated_plugin_registrant.h` *(untracked & gitignored)*
- `D` `mobile/linux/flutter/generated_plugins.cmake` *(untracked & gitignored)*
- `D` `mobile/macos/Flutter/GeneratedPluginRegistrant.swift` *(untracked & gitignored)*
- `D` `mobile/windows/flutter/generated_plugin_registrant.cc` *(untracked & gitignored)*
- `D` `mobile/windows/flutter/generated_plugin_registrant.h` *(untracked & gitignored)*
- `D` `mobile/windows/flutter/generated_plugins.cmake` *(untracked & gitignored)*

### Supabase Migration & SQL Regression Suites (`7` files)
- `A` `supabase/migrations/20261213000100_w6_b4_p3_schema_and_policy_hygiene.sql` *(Migration `#46`; `#1..#45` untouched)*
- `A` `supabase/tests/w6_b4_p3_schema_and_policy_hygiene_regression.sql`
- `M` `supabase/tests/README.md`
- `M` `supabase/tests/math_mastery_pilot_regression.sql`
- `M` `supabase/tests/w1_b4_roadmap_unlock_and_spaced_review_regression.sql`
- `M` `supabase/tests/w2_b3_it_logic_rendering_and_content_regression.sql`
- `M` `supabase/tests/w6_b3_migration_and_signup_atomicity_regression.sql`

### Content, Scripts, Tooling, Licensing & Pre-Flight Docs (`9` files)
- `A` `LICENSE`
- `M` `README.md`
- `M` `.agents/skills/bilimyol-english-curriculum/SKILL.md`
- `M` `content/math-pilot/addition-media.json`
- `M` `content/math/curriculum.json`
- `M` `scripts/prepare-lesson-media.mjs`
- `M` `docs/implementation/wave-6/W6-B3_REPORT.md` *(pre-flight doc commit `4ae8654`)*
- `M` `docs/implementation/REMEDIATION_PROGRESS.md` *(pre-flight doc commit `4ae8654`; updated again in final W6-B4 docs commit)*
- `M` `docs/operations/SUPABASE_FORWARD_MIGRATION_RUNBOOK.md` *(pre-flight `4ae8654` + `#20..#46` baseline update in `5842b94`)*

### Final Documentation Commit (following `2af6c88`)
- `A` `docs/implementation/wave-6/W6-B4_REPORT.md`
- `M` `docs/implementation/REMEDIATION_PROGRESS.md`

---

## 5. Regression Tests & Exact Results (RED -> GREEN)

| Suite | Initial Baseline (RED) | Transparent RED Note | Final State (GREEN) | Coverage Highlights |
|---|---|---|---|---|
| `src/__tests__/W6B4FinalP3Remediation.test.tsx` | `17 failed \| 1 passed (18)` | Initial run omitted `// @vitest-environment jsdom`, so 8 DOM cases failed on `document is not defined` while 9 node/file/unit cases failed on missing fixes and 1 Uzbek typo test was already passing from Wave 2. Added `jsdom` directive on line 1 and expanded to `21` tests in Round 1/2 hardening. | **`21 / 21 PASS`** | Expanded `OnboardingView` selects; offline UZ/RU multi-word `DictionaryLookup` + `lang="ru"`; `O(n)` alternating edge-punctuation trim, `160`-char raw cap, and no single-word hijack (`"left"` -> `dictionaryapi.dev`); multi-word API fallback; dead Premium CTA removed; `.agents/skills/*/SKILL.md` path check & no `ui-ux-pro-max`; `LICENSE` & `README.md`; Uzbek typo scan; 7 unique Math pilot `skillId`s; `addition-media.json` approved 40s storyboard; `WelcomeView` 4-subject scope; 8-char `RegisterView` & `ResetPasswordView` vs `supabase/config.toml`; `/courses`, trailing slashes, `/constructor`, `/__proto__`; 10 unique `<YolchiAIMascot />` SVG `<defs>` IDs; `ReinforcementModal` `AbortError` priority over stale store error, edit-clear, sanitized static fallback without `:.`; `AppLogger` / `redactSensitiveText`; `resolveLessonCourseId` warning log; zero `C:\Users\` in `mobile/test/`; untracked desktop registrants; `mobile/README.md` & `supabase/tests/README.md`. |
| `mobile/test/w6_b4_final_p3_remediation_test.dart` | `+1 -4` | Initial run hit 1 constructor-arg mismatch (`super(storage: LocalStorageService())`) in `_WeakPasswordAuthRepository`; fixed and expanded to `10` tests (initial `5842b94` run hit missing `supportedLocales`/`localizationsDelegates` on the new RU test wrapper with zero overflow; added those 2 lines in `5842b94`). | **`10 / 10 PASS`** | `RegisterScreen` & `ResetPasswordScreen` 8-char rejection; `BilimYolLogo` open-book emblem & `onDark: true` `RepaintBoundary`; `DashboardScreen` subject switcher chip & `320x568 @ 2.0x` RU compact `'Предм.'` zero overflow; `ResetPasswordScreen` localized `weak_password`, no raw `StateError.message` leak, `_leave()` double-tap lock & prior-error clearing; `SupabaseAuthRepository` trimmed 8-char guard (`signUp` & `completePasswordRecoveryAndSignOut`); `'same_password'` UZ/RU mapping; `AppLogger.redact`. |
| `supabase/tests/w6_b4_p3_schema_and_policy_hygiene_regression.sql` | Exit `3` (`skill_math_expressions` missing) | Executed directly on disposable PG `17.11` before Migration `#46`. Expanded in Round 1/2 hardening to cover `lessons.steps` / `reinforcement_exercise`, stranded `reinf_node_math_expressions` guards, narrowed RLS command arrays, and 6 edge-case `auth.users` rows with all 4 profile tables deleted. | **`PASS` × 2 postures** (`cloud_default` & `legacy_grants`) | Bilingual `skill_math_expressions`; 7 unique Math Pilot `skill_id`s; zero `skill_math_algebra` in `lesson_math_expressions_intro` `steps`/`reinforcement_exercise` or `questions`; zero stranded `answer_attempts`/`reinforcement_attempts` (including `reinf_node_math_expressions`); `daily_activity` & `lesson_attempts` dropped; redundant indexes dropped & replacements kept; zero dead `FOR ALL` policies; admin `SELECT` on `roadmap_nodes`; `learner_profiles` `['INSERT','SELECT','UPDATE']` & `user_preferences` `['SELECT']` `TO authenticated`; zero `{public}` policies; `service_role`-only `provision_missing_profiles()` clamping `120/120/250`, trimming `email`, setting `role='student'`, `selected_course_id=NULL`, `streak_days=0`, `last_activity_date=NULL`, rejecting `javascript:`, `HTTPS://`, `"`, `user:pass@`, and `>2048`-char avatars while preserving valid `https://`; healthy `20261213000100` schema contract as `anon`. |
| Pre-`#46` -> `#46` Ephemeral Upgrade Backfill Probe (`PG 17.11`) | Pre-`#46` seeded `u1` with `5/5` `lesson_math_expressions_intro` answers + canonical `reinf_node_math_expressions` `reinforcement_attempts` & `answer_attempts` under `skill_math_algebra` (`u1_skill_scores={"skill_math_algebra":93,"skill_math_addition":55,"skill_math_multiplication":92}`); `u2` also had a non-expressions `skill_math_algebra` answer (`93`). | Caught `R2-Maj-1` via independent reviews A & C, patched Migration `#46` in `2af6c88`, and added post-`#46` authenticated `complete_reinforcement` replay check. | **`UPGRADE_BACKFILL_PROBE=PASS`** (`exit 0`, `1x == 2x`) | After `#46` (1x & 2x identical): `u1_expr_attempts_by_skill={"skill_math_expressions":5}`, `u1_reinf_skills=["skill_math_expressions"]`, `u1_reinf_answer_skills=["skill_math_expressions"]`, `u1_skill_scores={"skill_math_addition":55,"skill_math_expressions":93,"skill_math_multiplication":92}` (zero phantom `skill_math_algebra` row), `u2_skill_scores={"skill_math_algebra":75,"skill_math_addition":55,"skill_math_expressions":92,"skill_math_multiplication":92}`, `expr_steps_mentions_algebra=false`, `expr_reinf_mentions_algebra=false`, `expr_alt_mentions_algebra=false`; `get_math_progression()` kept `node_math_expressions` `('completed', 5, 5, 'mastered')`, `node_math_eq` & `node_math_alg` `'available'`; authenticated replay `complete_reinforcement('reinf_node_math_expressions', 'course_math_01', 'skill_math_expressions', 'q_live_math_expressions_intro_practice', 30)` returned `{"new_score": 80, "old_score": 60, "xp_awarded": 0, "already_processed": true}` (zero SQLSTATE `42501`). |

---

## 6. Full Test-Gate Results

### 6.1 Local Verification Gates (Windows + Disposable PG `17.11` + Flutter `3.47.9 stable` + Deno `--frozen`)

| Gate | Command | Commit Scope | Exact Result |
|---|---|---|---|
| Web app typecheck | `npm run typecheck` (`tsc -b --pretty false`) | `2af6c88` | **PASS** (`exit 0`) |
| Web test typecheck | `npm run typecheck:tests` (`tsc -p tsconfig.test.json --noEmit`) | `2af6c88` | **PASS** (`exit 0`) |
| Web linter | `npx oxlint --deny-warnings` | `2af6c88` | **PASS** (`0` warnings, `0` errors on `314` files, `104` rules) |
| Schema contract static verifier | `npm run verify:schema-contract` | `2af6c88` | **PASS** (`migrations=46 latest=20261213000100 client_rpcs=25`) |
| Curriculum validators | `npm run validate:curricula` (and `validate:english`, `verify:english-media`, `prepare-lesson-media.mjs` on `fc87411` + CI on `2af6c88`) | `5842b94` / `2af6c88` CI | **PASS** (`4 subjects \| 58 client lessons \| <=40% Option-A share \| 0 spoilers \| >=2 lessons/skill \| 1:1 Web/Mobile/SQL parity`) |
| Full Web Vitest + coverage floor | `npx vitest run --maxWorkers=2 --coverage` + `node scripts/check-lcov-floor.mjs coverage/web/lcov.info 80` | `5842b94` (plus full CI re-run on `2af6c88`) | **PASS** (`91/91` files, `660/660` tests; Lines `82.35%` `8,596/10,439` >= `80%`, `178` files; Functions `75.00%` `1,806/2,408` >= `72%`; Branches `70.96%` `9,893/13,942` >= `69%`) |
| Affected `ReinforcementModal` Vitest suites | `npx vitest run --maxWorkers=2` (`11` files referencing `ReinforcementModal`) | `2af6c88` | **PASS** (`11/11` files, `143/143` tests) |
| Production Vite build | `npm run build` | `2af6c88` | **PASS** (`2,484` modules transformed, `3.58s`) |
| Playwright E2E — core + callback + auth + demo + English starter | `run.mjs` (`E2E_PORT=5203`), `w4-b2-auth-callback-switch.mjs` (`W4B2_E2E_PORT=5204`), `test:e2e:auth-forms`, `test:e2e:demo-isolation`, `test:e2e:english-starter` | `5842b94` (re-run in CI on `2af6c88`) | **PASS** (`run=0`, `callback=0`, `authforms=0`, `demoiso=0`, `engstarter=0` — `69` assertions) |
| Playwright E2E — English curriculum suite | `node tests/e2e/english-suite/run.mjs --screenshots-dir=artifacts/e2e/screenshots/english-suite` | `5842b94` (re-run in CI on `2af6c88`) | **PASS** (**`84/84`**: T1 `35/35`, T2 `35/35`, T3 `8/8`, T4 `6/6`) |
| Flutter `3.47.9` pub lockfile & static analysis | `flutter pub get --enforce-lockfile` + `flutter analyze --no-pub --fatal-infos` | `5842b94` (`mobile/` unchanged in `2af6c88`) | **PASS** (`No issues found!`) |
| Flutter `3.47.9` full test suite & LCOV floor | `flutter test --no-pub -j 4 --coverage --reporter=compact` + `node ../scripts/check-lcov-floor.mjs coverage/lcov.info 87` | `5842b94` (`+763 ~2 -1` before adding `supportedLocales`/`localizationsDelegates` to new test helper, then `w6_b4_final_p3_remediation_test.dart` `10/10` PASS; full CI Linux re-run `PASS` on `2af6c88`) | **PASS** (`88.05%`, `18,866/21,427` lines locally; `88.05%`, `18,867/21,427` lines in CI; floor `87%`; `120` files) |
| Disposable PG `17.11` dual-posture + `2x` forward idempotency | `bash scripts/verify-ci-pg-dual-posture.sh <loopback-url>` | `2af6c88` | **PASS** (`cloud_default` & `legacy_grants`: `46/46` migrations, `20` forward migrations `#27..#46` `2x`-idempotent, `27/27` SQL suites × 2 = **`54/54` PASS**) |
| Disposable PG `17.11` upgrade backfill probe | Ephemeral `#1..#45` -> `#46` (`2x`) + `complete_reinforcement` replay | `2af6c88` | **PASS** (`UPGRADE_BACKFILL_PROBE=PASS`, `already_processed: true`, `1x == 2x`) |
| Edge Functions (Deno `--frozen`) | `npm run check:edge` + `npm run test:edge` | `5842b94` (`supabase/functions/` unchanged in `2af6c88`; CI re-run `PASS`) | **PASS** (`52 passed \| 0 failed`) |
| Workflow lint, diff hygiene, lockfile & secret check | `actionlint v1.7.12 .github/workflows/ci.yml`, `git diff --check`, lockfile diff, regex secret scan | `5842b94` / `2af6c88` (`ShellCheck v0.11.0` passed in CI) | **PASS** (`0` issues, `0` lockfile edits, `0` secret hits, `0` tracked desktop registrants) |

*(Note: standalone `shellcheck` is not pre-installed locally on Windows; standalone `ShellCheck v0.11.0` executed and passed inside GitHub Actions job `148329320954` on `2af6c88`.)*

---

## 7. Three Independent Reviewer Reports & Final Verdicts

All three reviewers ran independently in read-only mode against actual git diffs and files:

| Reviewer | Role & Session ID | Round 1 (`23696c1..fc87411`) | Round 2 (`fc87411..5842b94`) | Round 3 (`5842b94..2af6c88`) |
|---|---|---|---|---|
| **Reviewer A** | Architecture & Code Quality (`code-reviewer`, `53a9501c-eb02-4d45-a929-d296b2593fb7`) | `REQUEST_CHANGES` (`0C / 4M / 7m`) | `REQUEST_CHANGES` (`0C / 1M / 2m`) | **`APPROVE` (`0C / 0M / 0m`)** |
| **Reviewer B** | Security & Data Integrity (`spec-reviewer`, `a1c51adb-0562-48b8-848c-ad2d33d2f601`) | `REQUEST_CHANGES` (`0C / 4M / 7m`) | **`APPROVE` (`0C / 0M / 1m`)** | **`APPROVE` (`0C / 0M / 1m` carry-forward)** |
| **Reviewer C** | Adversarial QA (`final-reviewer`, `de576180-e278-465b-bc4f-9981294354db`) | `REQUEST_CHANGES` (`0C / 3M / 10m`) | `REQUEST_CHANGES` (`0C / 1M / 6m`) | **`APPROVE` (`0C / 0M / 4m` carry-forward)** |

**Final Outcome:** **`3 / 3 APPROVE` — `0` Critical, `0` Major**.

### Summary of Substantive Review Defects Caught & Resolved
- **Round 1 -> `5842b94`:**
  1. `ResetPasswordScreen._leave()` lost `setState(() { _busy = true; _error = null; })` during an earlier edit (A1, B-Min3, C1) — restored and regression-tested against double-tap while pending.
  2. Migration `#46` lacked post-`#26` backfill for `answer_attempts`, `reinforcement_attempts`, and `learner_skill_scores` when splitting `skill_math_expressions` (A2, B1) — added idempotent `DO $$` backfill + `recalculate_course_skill_scores_for_user`.
  3. `public.provision_missing_profiles()` omitted `120/120/250/320` clamps, `btrim(email)`, explicit `role = 'student'`, strict case-sensitive HTTPS `avatar_url <= 2048` checks, and `selected_course_id = NULL` (A3, B2) — aligned identically with `handle_new_user()` and tested across 6 edge-case `auth.users` rows with all 4 tables cleared.
  4. `mobile/lib/features/auth/reset_password_screen.dart` directly imported `package:supabase_flutter` and echoed arbitrary `StateError.message` to UI (A4, B4) — removed import, banned `package:supabase_flutter/` under `mobile/lib/features/` in architecture test, returned inline offline text, mapped all non-`AuthException` throws to static `s.resetSaveFailedError`.
  5. `src/core/runtime/appLogger.ts` and `mobile/lib/core/errors/app_logger.dart` lacked secret redaction before 240-char truncation and Flutter logged full strings in release builds (B3, A-Min2) — added pre-clip redaction and restricted `!kDebugMode` Flutter output to `runtimeType` + error code.
  6. `ReinforcementModal.tsx` allowed stale `useRoadmapStore.error` to mask `AbortError`, echoed raw `err.message` on non-abort fallback, and did not clear alert state on answer edit (C2, B-Min4) — fixed priority, added `clearFeedbackOnEdit()`, removed raw `err.message`.
  7. `englishGlossary.ts` trimmed whitespace before stripping punctuation (breaking `"? What’s your name ?"`) and allowed single-word queries to match multi-word phrase partials (C3, B-Min5) — switched to `O(n)` alternating edge-trim loop, added `160`-char raw cap, and gated partial matching on `normalizedQuery.includes(' ')`.
  8. Addressed Round 1 Minors: fixed `q_live_math_expressions_intro_practice` + `pg_catalog.starts_with` + `jsonb_typeof` guard; split `learner_profiles` (`SELECT`/`INSERT`/`UPDATE`) and narrowed `user_preferences` (`SELECT`) RLS policies; switched `routeAliases` to `Map`; added `AppLogger.warn` to 5 additional auth/admin catches; wrapped `BilimYolLogo` emblem in `RepaintBoundary`; moved subject chip labels to `AppStrings`; added Mobile repo 8-char password guard & `'same_password'` localization; added `lang` attribute on `secondaryDefinition`; removed `(Open Source)` from `DemoShowcaseView.tsx:988`; added root-CWD fallback to `test_fonts.dart`; switched `w6_b3_android_cleartext_and_schema_contract_test.dart` to resolve the latest contract migration dynamically; refreshed `SUPABASE_FORWARD_MIGRATION_RUNBOOK.md:8`.
- **Round 2 -> `2af6c88`:**
  1. **`R2-Maj-1` (caught independently by Reviewers A & C):** `moved_reinforcements` filtered on nonexistent prefix `reinforce_math_expressions` instead of canonical `'reinf_node_math_expressions'` emitted by `bilimyol_private.resolve_reinforcement_target` (`20261205000100:420-423`), which would leave reinforced rows stranded under `skill_math_algebra` and raise SQLSTATE `42501` on idempotent replay — fixed `moved_reinforcements` (`IN ('reinf_node_math_expressions', 'node_math_expressions')` + `lesson_math_expressions_intro` substring) and `moved_answers` (`lesson_id IN ('lesson_math_expressions_intro', 'reinf_node_math_expressions')`), added matching SQL regression assertions, and verified post-`#46` `complete_reinforcement` replay returned `{"new_score": 80, "old_score": 60, "xp_awarded": 0, "already_processed": true}`.
  2. Trimmed trailing `:` on `t('assessment.notSaved')` before `retrySuffix` (preventing `":."` punctuation join) and called `clearFeedbackOnEdit()` in the self-assessed rubric checkbox `onChange` handler in `ReinforcementModal.tsx`.

*(Independent reviewer boundary note: Reviewers A, B, and C verified PostgreSQL Migration `#46` statically because no resident server listened on `127.0.0.1:5432` during their read-only invocations; live PG `17.11` dual-posture + upgrade probe results were executed separately by the controller and re-verified on Linux Ubuntu in GitHub Actions `supabase-journey` job `148329310999`.)*

---

## 8. Commit History (`fix/wave-6-b4-final-quality-hardening`)

| Order | Short SHA | Full SHA | Timestamp | Summary |
|---|---|---|---|---|
| Base | `23696c1` | `23696c1b9d111897786f4097366496ffcc43b461` | *(W6-B3 HEAD)* | Immutable base branch `fix/wave-6-b3-final-quality-hardening` |
| 1 | `4ae8654` | `4ae8654d5dfa0d90b2ac73f215b3a8c96feb0a8c` | `2026-12-09T15:44:45+05:00` | `docs(w6-b3): clarify 25 client_rpcs vs 27 required schema-contract RPCs` |
| 2 | `fc87411` | `fc8741107407cdef38f54a784a41e6e9baef724c` | `2026-12-09T16:28:00+05:00` | `fix(w6-b4): remediate final six P3 findings (FIX-P3-01..05, FIX-P3-07)` |
| 3 | `5842b94` | `5842b94724505ffc2af63041190a6197e3f4eb6c` | `2026-12-09T17:43:32+05:00` | `fix(w6-b4): address independent Round 1 review findings` |
| 4 | `2af6c88` | `2af6c8870dfdda332898e42003925b4fe09c35b7` | `2026-12-09T17:55:19+05:00` | `fix(w6-b4): match canonical reinf_node_math_expressions in migration #46 backfill` |
| 5 | *(next)* | *(separate docs-only commit)* | `2026-12-09` | `docs(w6-b4): add W6-B4 report and update canonical 121-finding ledger (120/121 FIXED_LOCAL)` |

---

## 9. GitHub Draft PR & Live CI Run Links

- **Draft PR #23:** https://github.com/PirimovUktam/bilimyol-smart-edu/pull/23 (`OPEN`, `isDraft: true`, **unmerged**; `fix/wave-6-b4-final-quality-hardening` -> `fix/wave-6-b3-final-quality-hardening`).
- **Live GitHub Actions Run on Reviewed Code Commit `2af6c8870dfdda332898e42003925b4fe09c35b7`:** https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48307442693
  - *Attempt 1 note:* All `6 / 6` Ubuntu jobs passed on the first run (`workflow-lint` `148315472692`, `mobile-test` `148315473105`, `web` `148315473117`, `supabase-journey` `148315473290`, `edge-functions` `148315473381`, `mobile-release` `148319346523`); `mobile-ios-build` (`148319346537`) was cancelled with `steps: []` after 15 minutes queued waiting for `macos-latest` runner capacity.
  - *Attempt 2 (`gh run rerun 48307442693 --failed`):* **`7 / 7 SUCCESS`**:

| Job | Runner | Job ID | Conclusion | Notes & Link |
|---|---|---|---|---|
| `CI — actionlint & shellcheck workflow validation` | `ubuntu-latest` | `148329320954` | **`success`** (`6s`) | `actionlint v1.7.12` + `ShellCheck v0.11.0` — [View job](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48307442693/job/148329320954) |
| `Edge Functions — deno check, deno test` | `ubuntu-latest` | `148329248477` | **`success`** (`12s`) | Frozen-lockfile Deno check & tests — [View job](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48307442693/job/148329248477) |
| `Web — typecheck, lint, validators, coverage, build, e2e` | `ubuntu-latest` | `148329250784` | **`success`** (`11m49s`) | `tsc`, `oxlint` `0/0`, curricula & static schema contract (`migrations=46 latest=20261213000100 client_rpcs=25`), Vitest `91/91` + floor, Vite build (`708ms`), all Playwright E2E suites incl. English starter (`69`) & English suite (`84/84`) — [View job](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48307442693/job/148329250784) |
| `Supabase — Auth, persisted learning and database regressions` | `ubuntu-latest` | `148329310999` | **`success`** (`4m59s`) | Dual-posture PG (`46/46` migrations, `20` forward `2x`-idempotent, `54/54` SQL suites), live PostgREST schema contract (`remote_version=20261213000100 openapi_paths=4`), browser preview + Flutter SDK journey — [View job](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48307442693/job/148329310999) |
| `Mobile — lockfile pub get, strict analyze, tests` | `ubuntu-latest` | `148329321921` | **`success`** (`6m9s`) | Enforced lockfile, `analyze --fatal-infos` (`No issues found!`), full test suite + LCOV `88.05%` (`18,867/21,427` lines, `120` files; floor `87%`) — [View job](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48307442693/job/148329321921) |
| `Mobile — unsigned iOS release build & privacy manifest check` | `macos-latest` (`arm64`) | `148329247154` | **`success`** (`4m44s`) | Flutter `3.47.9-arm64`, `plutil -lint`, `flutter build ios --release --no-codesign`, `PrivacyInfo.xcprivacy` / bundle ID / export compliance check inside `Runner.app` (unsigned; no Apple signing cert) — [View job](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48307442693/job/148329247154) |
| `Mobile — signed production APK & AAB release` | `ubuntu-latest` | `148329315894` | **`success`** (`6s`, **credential-gated**) | `Check required release secrets` passed; Flutter setup, lockfile install, secret materialization, signed APK/AAB builds, non-debug signature check, and artifact uploads were **all `skipped`** because production release credentials are not configured. **Does not prove signed APK/AAB output (`FIX-P0-26` remains `BLOCKED`).** — [View job](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48307442693/job/148329315894) |

*(A fresh GitHub Actions run will execute on the separate documentation-only commit immediately after push; its Run ID and `7 / 7` status are confirmed in the final delivery report without creating a circular self-referencing commit loop.)*

---

## 10. Final Branch, Base, PR & Worktree Integrity

- **Head branch:** `fix/wave-6-b4-final-quality-hardening` (reviewed code commit `2af6c8870dfdda332898e42003925b4fe09c35b7` + following docs-only commit).
- **Base branch (`W6-B3`):** `fix/wave-6-b3-final-quality-hardening` = `23696c1b9d111897786f4097366496ffcc43b461` (unchanged).
- **Existing Draft PRs preserved (all `OPEN`, `isDraft: true`, unmerged):**
  - PR `#18` (`W6-B1`, `fix/wave-6-b1-product-integrity` @ `df75b8a1f450b1ee71bf0d3269a99070c9dbef2f`)
  - PR `#19` (`W6-B2`, `fix/wave-6-b2-apple-platform-readiness` @ `78263cfa025d81f018209fea331fe8a9c01c8ce6`)
  - PR `#21` (`W6-B3`, `fix/wave-6-b3-final-quality-hardening` @ `23696c1b9d111897786f4097366496ffcc43b461`)
  - PR `#23` (`W6-B4`, `fix/wave-6-b4-final-quality-hardening`)
- **Prior worktrees untouched:** `global_ai_hackathon_jury` (`HEAD=5c22343`, only pre-existing untracked `docs/` audit output), `fix_wave_6_b1_product_integrity` (`df75b8a`, clean), `fix_wave_6_b2_apple_platform_readiness` (`78263cf`, clean), `fix_wave_6_b3_remaining_findings` (`23696c1`, clean).

---

## 11. `origin/main` Unchanged Verification

- **SHA cited in W6-B4 prompt:** `d14bb6a70776ff13e037e6dbdd2fd3302b9a2083`
- **Actual `origin/main` SHA *before* W6-B4 began:** `1c2bb59085cef3cfb0a8181ede5428472a209584`
  - **Cause (external, pre-start):** `PR #22` (*"Add complete computer literacy course"*, `codex/computer-literacy-release` -> `main`) was merged externally at `2026-12-09T10:06:55Z`, 32 minutes prior to the W6-B4 request (`2026-12-09T15:38:51+05:00` / `10:38:51Z`).
- **Actual `origin/main` SHA during & after W6-B4:** `1c2bb59085cef3cfb0a8181ede5428472a209584` — **zero commits, merges, resets, or pushes touched `main` during `W6-B4`.**

---

## 12. Remaining Risks, Non-Blocking Minors & External Blockers

1. **External Blocker — `FIX-P0-26` (`BLOCKED — RELEASE SIGNING CREDENTIALS MISSING`):** Real Android release keystore (`ANDROID_KEYSTORE_*`), Apple Developer `DEVELOPMENT_TEAM` / signing certificate / provisioning profile, and hosted `SUPABASE_*` production secrets remain unprovisioned. Signed APK/AAB steps in `mobile-release` are skipped; `mobile-ios-build` validates unsigned `--no-codesign` bundling only.
2. **External Staging / Production Verification (`0 VERIFIED_STAGING`, `0 VERIFIED_PRODUCTION`):** Forward migrations (`#27..#46`), Edge Function `yolchi-tutor`, Web deployment, and mobile binaries have not yet been applied to or validated against hosted staging/production Supabase projects. Note also that merging Wave 6 onto `main` will require reconciling with the external `PR #22` computer literacy course merge on `main`.
3. **External Owner Sign-Off — Root `LICENSE` (`FIX-P3-03`):** Because GitHub metadata reported `licenseInfo: null` and manifests are private, root `LICENSE` uses conservative `All rights reserved` terms with carve-outs for `content/math-pilot/sources.json`, OSS dependencies, and `.agents/skills/*/LICENSE`. Repository owner (`PirimovUktam`) should confirm the chosen license text before merge. Also note `content/math-pilot/sources.json:8` carries unversioned `"CC BY (as stated on source)"` while line `:27` specifies `"CC BY 4.0"`.
4. **External Media Production — `addition-media.json` Video Binary (`FIX-P3-03`):** Storyboard and 40s bilingual captions are `"approved"` (`"mediaRecordingStatus": "storyboard_and_captions_approved_pending_video"`) and generate `.vtt`/`.txt` outputs via `scripts/prepare-lesson-media.mjs`; the voiced `.mp4` recording remains pending studio/media production.
5. **Non-Blocking Carry-Forward Minors & Scope Notes from Independent Reviews:**
   - *Mobile dictionary parity (`FIX-P3-01` scope is Web):* `mobile/lib/features/lesson/dictionary_sheet.dart:48-65` remains single-word online-only.
   - *Residual bare `catch` blocks (`FIX-P3-05`):* Repository-wide regex count stands at `105` Web `catch {` blocks under `src/` (excluding `__tests__`) and `98` Flutter `catch (_)` blocks under `mobile/lib/` across the expanded W0–W6 codebase; the majority are intentional `localStorage`/`sessionStorage`, JSON-parse, `ProviderScope`-absence, or safe fallback/rethrow guards, while remaining low-priority non-storage catches (e.g., `AuthContext.tsx:724,849,875,892,922`, `DashboardView.tsx:272,332`, `AdminDashboardView.tsx:803`, `roadmap_screen.dart:315`, `interactive_lesson_screen.dart:263`, `app_version_gate_service.dart:69`, `placement_providers.dart:233`) may be instrumented iteratively in maintenance.
   - *Logger regex nuances (`appLogger.ts:16`, `app_logger.dart:31`):* Multi-cookie raw `Cookie`/`Set-Cookie` dumps stop matching at `;`, JSON-escaped quotes (`\"`) terminate quoted values early, and `\bcode\b` conservatively scrubs benign `code=...` substrings in debug exception messages (Flutter preserves structured `AuthException.code`/`PostgrestException.code` via `[code]`, and release builds omit raw messages completely).
   - *Password complexity rule:* Both Web and Mobile enforce the 8-character minimum uniformly; `password_requirements = "letters_digits"` (`supabase/config.toml:207`) remains server-enforced by GoTrue (`weak_password` mapped to localized copy).
   - *Unknown pathname with `?view=` (`src/app/router/routeParsing.ts:23-30`):* Unrecognized paths carrying `?view=courses` still honor `?view=` rather than returning `'welcome'`.
   - *Legacy Mobile getter names (`mobile/lib/core/l10n/app_strings.dart:194, 241-244`):* `passwordMin6Hint` and dead `shortPassword6Error` identifiers remain unused/legacy alongside `shortPassword8Error`.
   - *Offline base Math skill seed & label drift:* `src/data/datasources/skills.ts` and `mobile/lib/data/datasources/skills_data.dart` intentionally hold the 4 legacy base Math skills (omitting pilot-only `skill_math_addition`, `skill_math_multiplication`, and `skill_math_expressions`); `mobile/README.md:58` still mentions 4 Math skills / 10 lessons; `mobile/lib/features/knowledge_map/knowledge_map_screen.dart:494` renders `sk.name` without RU fallback.
   - *Minor housekeeping:* `.agents/skills/bilimyol-english-content-qa/SKILL.md:25,31` retains legacy `WAV` wording (English audio migrated to `.m4a` in `W5-B3`); `src/presentation/components/YolchiAIMascot.tsx:38,79` declares unused `accentGradId`; `docs/implementation/wave-6/W6-B3_REPORT.md:75` cites `SupabaseLearnerRepository.ts:1498` for retired `award_xp` (shifted to `:1501` in `fc87411`); GitHub Actions logs note the platform Node.js 20 -> Node.js 24 runner transition annotation on third-party actions.

---

## 13. Final 121-Finding Statistics

Programmatically verified from `docs/implementation/REMEDIATION_PROGRESS.md` (`121` unique IDs `FIX-P0-01`..`FIX-P3-08`, `0` duplicates, `0` gaps):

| Severity | Total | `FIXED_LOCAL` | `VERIFIED_STAGING` | `VERIFIED_PRODUCTION` | `OPEN` | `BLOCKED` |
|---|---:|---:|---:|---:|---:|---:|
| `P0` | 28 | 27 | 0 | 0 | 0 | 1 |
| `P1` | 55 | 55 | 0 | 0 | 0 | 0 |
| `P2` | 30 | 30 | 0 | 0 | 0 | 0 |
| `P3` | 8 | 8 | 0 | 0 | 0 | 0 |
| **Total** | **121** | **120** | **0** | **0** | **0** | **1** |

- **Wave 6 (`W6-B1`–`W6-B4`):** `16 / 16` `FIXED_LOCAL`, `0` `OPEN`, `0` `BLOCKED`.
- **Single Blocked Finding:** `FIX-P0-26` — `BLOCKED — RELEASE SIGNING CREDENTIALS MISSING`.

---

## 14. Clear Distinction: `FIXED_LOCAL` vs `VERIFIED_STAGING` vs `VERIFIED_PRODUCTION`

- **`FIXED_LOCAL` (`120 / 121`):** Remediated in repository source/migrations, covered by automated regression tests, verified locally (and via ephemeral disposable runners/databases in GitHub Actions CI), and approved by independent read-only review. **`FIXED_LOCAL` does NOT imply staging or production verification.**
- **`VERIFIED_STAGING` (`0 / 121`):** Requires deploying the merged release branch, applying forward migrations `#27..#46` to a hosted staging Supabase project, running `verify-supabase-schema-contract.mjs --live`, deploying `yolchi-tutor`, and completing authenticated Web/Mobile smoke tests against staging.
- **`VERIFIED_PRODUCTION` (`0 / 121`):** Requires provisioning real Android/Apple signing credentials (unblocking `FIX-P0-26`), owner confirmation of `LICENSE`, production deployment & migration cutover, signed APK/AAB/iOS store artifact verification, and post-deploy smoke checks.
- **Preserved Hackathon Baseline Score:** **`49.28 / 100 — NO-GO`** remains unchanged until full staging/production verification and an independent re-audit occur.
