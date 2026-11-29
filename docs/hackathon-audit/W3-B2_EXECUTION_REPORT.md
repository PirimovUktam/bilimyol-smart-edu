# BilimYo‘l Smart Edu — Wave 3 · Batch `W3-B2` Execution Report

- **Repository:** `PirimovUktam/bilimyol-smart-edu`
- **Branch:** `fix/wave-3-b2-ai-context-rate-limits` (based on `W3-B1` `HEAD` `f9c79ea01114c4972866b8a137271dd9b02a2c4b`, code commit `2cadf92` / `2cadf929a3e6fd2271acfbb17657aae85bd18cbb`; follow-up docs & tracker commit follows immediately; remote push `UNVERIFIED` until push completes)
- **Audit Baseline (`READ-ONLY`, untouched):** `5c22343b2246dedcee7866cd11931c48346cf65c` (`49.28 / 100`, `121` total findings)
- **Migration `#39`:** `supabase/migrations/20261206000100_w3_b2_ai_context_and_mistake_parity.sql`

---

## 1. Remediated Findings (`5 / 5 FIXED_LOCAL` in `W3-B2`)

- `FIX-P0-08` — Populated skill-specific `>= 3`-step lessons and questions across `course_it` (`skill_it_web`, `skill_it_python`), `course_logic` (`skill_logic_puzzles`, `skill_logic_patterns`), and `course_math_01` in Mobile `DemoAITutorService.generateLesson` (with formative `usesTextEvaluation` `0`-XP grading in `mobile/lib/app/providers.dart`), updated Edge `handleGenerateLesson` (`yolchi-tutor/index.ts` & `fallbacks.ts`) to use subject- & skill-specific prompts without `f(x)=kx+b`/`function_graph` outside Math, and added `skill_it_web` HTML/CSS + `text_input`/`code_exact` parity in Web `DemoAITutorService.ts` (`FIXED_LOCAL`; staging/production & paid live API `UNVERIFIED`).
- `FIX-P0-17` — Applied forward-only Migration `#39` (`20261206000100_w3_b2_ai_context_and_mistake_parity.sql`) extending `public.ai_practice_items` (`last_selected_index`, `last_attempted_at`) and `submit_ai_practice_attempt` (`0` official XP/mastery/writes), updating `bilimyol_private.resolve_mistake_context` for owned `ai_q_*` items, `speaking_prompt`/`writing_prompt` without `sampleResponse`, non-self-ID `word_match` `{ pairId: rightId }` resolution (`elem->>'id' <> mp.pair->>'id'`), and `p_language` via 5-arg `service_role`-only `public.tutor_mistake_context`; forwarded validated learner/mistake context through Edge router, added `authorizeAndLoadLesson` (`learner_lessons`, owned `generated_lessons`, `lesson_fallback_*` with `403`/`404`/`400` guards) + active-question anti-spoiler scrubbing + null-safe `correctOption` in `yolchi-tutor/index.ts`, and removed `!isDemoMode` context stripping and raw skill IDs across Web and Flutter (`FIXED_LOCAL`; staging/production `UNVERIFIED`).
- `FIX-P1-28` — Added Gemini `responseSchema`/`thinkingConfig`/`maxOutputTokens: 4096` and OpenAI `response_format: { type: "json_object" }`, prioritized multi-fence balanced JSON extraction (`scanBalancedObjects`), expanded `LATEX_ESCAPE_COLLISION_RE` (`\frac`, `\tfrac`, `\times`, `\not`, `\node`, etc.), raised `MAX_OUTPUT_LENGTH` to `12000`, enforced `validateLessonStep`, removed the raw non-JSON chat leak in `extractTutorAnswer`, and updated Web `useLessonStore.ts` + `InteractiveLessonView.tsx` + `LearningText.tsx` for `"q1"` -> `questions[0]` remapping, `questions[1]` `reinforcementExercise` binding, and malformed step/formula guards (`FIXED_LOCAL`; staging/production & paid live API `UNVERIFIED`).
- `FIX-P1-30` — Added `review_due?: boolean` and ascending `order_index` priority (open non-optional -> `review_due: true` -> open `is_optional` `node_math_alg` -> `matching[0]`) in `math-pilot.ts`, aligned Web `RouteEngine.ts` and Flutter `route_engine.dart` (`orderedMasteryNodes` sorted before filtering), triggered refresher `teachingMethod` on `review_due: true`, isolated `handleAskTutor` course level resolution to `course_levels[courseId]`/`placement_cefr_by_course[courseId]`, wired Web `YolchiAIChatView` quick-practice `generate_question` -> `submit_ai_practice_attempt`, and persisted Mobile `AITutorScreen` chat history in a `(userId, courseId)`-scoped Riverpod provider cleared on logout (`FIXED_LOCAL`; staging/production `UNVERIFIED`).
- `FIX-P2-15` — Enforced deterministic FNV-1a/Mulberry32 option permutation (`<= 40%` Option-A share) across Edge fallbacks & AI-generated MCQs prior to `ai_practice_items` insertion, Web Demo (`0%–33.3%` Option-A), and Mobile Demo (`_finalizeQuestions` tracking `hasSeenMcq`); added cross-course Web Demo `askTutor` scrubbing including `q_demo_it_web_1`/`q_demo_it_2` `text_input` secrets and 1-char redaction (`>= 1` char); and made Mobile `demo_ai_tutor_service.dart` option-aware on `q_math_func_01_step` (`'8'` vs `'14'`/`'9'`) with subject-neutral `'qoidani'` generic feedback (`FIXED_LOCAL`; staging/production `UNVERIFIED`).

Full engineering details: [docs/implementation/wave-3/W3-B2_REPORT.md](file:///C:/Users/user/.gemini/antigravity/worktrees/Bilimyol/fix_wave_3_b2_ai_context_rate_limits/docs/implementation/wave-3/W3-B2_REPORT.md).

---

## 2. Database Migration

- **Migration `#39`:** `supabase/migrations/20261206000100_w3_b2_ai_context_and_mistake_parity.sql` (forward-only, `2x` idempotent, `cloud_default` & `legacy_grant` verified; historical `#1`–`#38` untouched). Extends `public.ai_practice_items` (`last_selected_index`, `last_attempted_at`) and `public.submit_ai_practice_attempt` (`0` official XP/mastery/writes), updates `bilimyol_private.resolve_mistake_context` (owned `ai_q_*`, open prompts without `sampleResponse`, non-self-ID `word_match` `{ pairId: rightId }`, `p_language`), and adds 5-arg `service_role`-only `public.tutor_mistake_context`.

---

## 3. Verification Results

- **PostgreSQL `17.11` (Disposable Local Cluster):** `39/39` migrations + `2x` idempotency (`20261206000100`) + `seed.sql` across `cloud_default` & `legacy_grant`; **`20/20` SQL suites × `2` postures = `40/40` runs passed** (`0` leftover `postgres.exe`).
- **Deno Edge Function:** `deno check --no-lock supabase/functions/yolchi-tutor/index.ts` (`EXIT=0`), `deno test --no-lock --allow-env --allow-read supabase/functions/yolchi-tutor/` (**`32 passed | 0 failed`**).
- **Web, E2E & Curricula (re-executed after final `RouteEngine.ts` edit):** `npx vitest run src/__tests__/W3B2Remediation.test.ts src/__tests__/MathMasteryRoadmap.test.ts` (**`15/15`**), `npm test` (**`71/71` files, `451/451` tests**), `npm run typecheck` (`0`), `npm run typecheck:tests` (`0`), `npm run lint` (`0` errors, `9` pre-existing warnings), `npm run build` (`2392` modules, `0` errors; post-build `W0B2BundleAnswerKeyIsolation.test.ts` **`6/6`**), `npm run test:e2e` (**`4/4` E2E suites passed** incl. `pitch-chatbot.mjs` `1440x900` & `390x844`), `validate-english-curriculum.mjs` (`0`), `verify-english-media.py` (`0`), `validate-all-curricula.mjs` (`0`).
- **Hallmark & Playwright Browser:** Playwright headless Chromium at `1440x900` & `390x844` (`17/17` checks, `0` console/page errors, `0` horizontal overflow); Hallmark `theme.mjs validate` (`50/50 ok`; `src/index.css` pre-existing exit `1`), `refcheck.mjs --errors` (`1` pre-existing `SKILL.md:1` error, `0` new), `sloplint --tier floor` (`PitchShowcaseView.tsx` `0 FAIL / 0 WARN`; pre-existing failures only on untouched lines of `InteractiveLessonView.tsx`, `YolchiAIChatView.tsx`, `PreferencesBar.tsx`).
- **Flutter Mobile:** `flutter analyze --no-pub --fatal-infos` (`No issues found!`), `flutter test --no-pub test/w3_b2_remediation_test.dart` (`12/12`), `flutter test --no-pub -j 4` (**`589` passed, `2` env-gated skips in `local_supabase_test.dart`, `0` failed**).
- **Independent Review & Integrity:** `challenger_w3_b2_recheck` (`REJECT` on Round 1 `RouteEngine.ts:40-49` unsorted `baseNodes` — fixed & re-verified in Round 2; `math-pilot.ts:44` `matching[0]` on all-completed non-due noted as minor caveat); `auditor_w3_b2_final` (`CLEAN`).

---

## 4. Remaining Caveats, Blocked & Open Scope

- **Unverified / Blocked:** Staging/production Supabase, physical mobile devices, live `/browser` DevTools, and paid live Gemini/OpenAI/OpenCode calls remain `UNVERIFIED`. `FIX-P0-26` remains **`BLOCKED`** (`RELEASE SIGNING CREDENTIALS MISSING`).
- **Cumulative Repository Totals:** **`62 / 121 FIXED_LOCAL`** (`23 P0`, `29 P1`, `10 P2`, `0 P3`), **`1 / 121 BLOCKED`** (`FIX-P0-26`), **`58 / 121 OPEN`** (`4 P0`, `26 P1`, `20 P2`, `8 P3`), `0 VERIFIED_STAGING`, `0 VERIFIED_PRODUCTION`. Baseline `49.28 / 100 (NO-GO)` and total `121` findings preserved; next assigned batch: **`W3-B3`** (`FIX-P1-26`, `FIX-P1-27`, `FIX-P1-29`, `FIX-P2-14` — untouched).
