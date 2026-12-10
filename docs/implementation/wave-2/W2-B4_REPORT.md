# BilimYo‘l Smart Edu — Wave 2 · Batch `W2-B4` Detailed Engineering Report

- **Repository:** `PirimovUktam/bilimyol-smart-edu`
- **Branch & Worktree:** `fix/wave-2-b4-ru-localization-cc-by` @ `C:\Users\user\.gemini\antigravity\worktrees\Bilimyol\fix_wave_2_b4_ru_localization_cc_by` (based on `2f629cdd421dbe98feb2b44bdbf252167bf42b72`)
- **Code Commit:** `ae360d1` (`ae360d120450b391bbc693553837a8b9d81a2ebc`)
- **Audit Baseline (`READ-ONLY`, untouched):** `5c22343b2246dedcee7866cd11931c48346cf65c` (`49.28 / 100`, `121` total findings)
- **Batch Scope (`9 / 9 FIXED_LOCAL`):** `FIX-P1-05`, `FIX-P1-06`, `FIX-P1-23`, `FIX-P1-24`, `FIX-P2-01`, `FIX-P2-02`, `FIX-P2-04`, `FIX-P2-05`, `FIX-P2-13`

---

## 1. Remediated Findings (`9 / 9 FIXED_LOCAL`)

1. **`FIX-P1-05` — Retired Parent/Teacher Personas Pitched as Live (`FIXED_LOCAL`)**
   - Updated `/pitch` copy (`src/features/pitch/PitchShowcaseView.tsx`) so Student B2C features stay marked `Live MVP`, while Teacher XAI and B2B school/class analytics items carry explicit `Phase 2 Roadmap` badges matching `20261018000001_remove_parent_teacher_connections.sql`.
2. **`FIX-P1-06` — Russian (`ru`) Localization Across Platform (`FIXED_LOCAL`)**
   - Localized all `30` remaining English exercises (`optionsRu`, `matchPairs[].rightRu`, `dialogueContextRu`) plus `33` `highlightNotesRu` entries and STEM Math/IT/Logic canonical curricula (`content/{english,math,it,logic}/*.json`).
   - Added SQL migration `#36` (`supabase/migrations/20261203000100_w2_b4_ru_localization_cc_by_and_content.sql`) adding `courses.{title_ru,description_ru}`, `skills.{name_ru,description_ru}`, and `questions.{context_snippet_ru,options_ru}`, updating `learner_questions`, `admin_questions`, column-scoped `SELECT` grants, `public.get_math_progression()`, all `52` FNV-1a-permuted SQL lessons + `7` Math Pilot lessons, and routing `bilimyol_private.{submit_answer_attempt,resolve_mistake_context}` via `public.user_preferences.language`.
   - Eliminated Uzbek fallbacks in Russian mode across Web & Mobile `AdaptiveCycleEngine`, `LessonMediaPlayer`/`LessonMediaWidget`, `InteractiveLessonView`/`interactive_lesson_screen.dart` (fixing `Material` ancestor wrapping around `ExpansionTile`), `PlacementTestView`/`placement_test_screen.dart` (`selectedRu`/`correctRu`), `KnowledgeMapView`/`knowledge_map_screen.dart`, `ReinforcementModal`/`reinforcement_sheet.dart`, and `DemoAITutorService` (`src` & `mobile`, preserving `'шаг за шагом'` & auto-scrolling in `AITutorScreen`).
3. **`FIX-P1-23` — TTS Audio, SVG `09:30` Clock, `Image → Word` Decks, `.vtt` Captions & Mobile Video (`FIXED_LOCAL`)**
   - Regenerated English audio (`scripts/prepare-english-media.mjs`) & refreshed manifests (`public/lesson-media/english/**/*.wav`, `mobile/assets/lesson_media/english/**/*.wav`, `content/english/*-media.json`).
   - Corrected `content/english/svg/b1/b1-m1-travel-boarding.svg` & rendered `.png` clock hands to cancelled `09:30`.
   - Suppressed `Image → Word` on multi-card flashcard decks with shared/missing `imageSrc` (`src/features/lesson/FlashcardDeck.tsx` and `mobile/lib/features/lesson/flashcard_deck_widget.dart`), preserving single-card fallback/anti-spoiler unit tests (`pool.length == 1`).
   - Added WebVTT captions (`public/videos/bilimyol-pitch-demo.vtt`) + `<track kind="captions">` on `/demo` (`src/features/pitch/DemoShowcaseView.tsx`) and added `LessonMediaKind.video` (`'Видео'`/`'Video'`) support in Mobile `mobile/lib/features/lesson/lesson_media_widget.dart`.
4. **`FIX-P1-24` — Honest Open-Curriculum Attribution Rendering (`FIXED_LOCAL`)**
   - Authored bilingual attribution registries in `content/math-pilot/sources.json` and `mobile/lib/data/datasources/math_pilot_sources_data.dart`:
     - `im-k5-equal-groups-2021` (`Grade 3 Unit 1, Lesson 9: Multiplication as Equal Groups`, `lesson_math_foundation_02`): preserves `"CC BY (as stated on source)"` with localized `"CC BY (manbada ko‘rsatilganidek)"` (`uz`) and `"CC BY (указано в первоисточнике)"` (`ru`), avoiding unverified `CC BY 4.0` labeling.
     - `im-68-expressions-2019` (`6.6 Expressions and Equations`, `lesson_math_expressions_intro`, `lesson_math_equations_01`): `CC BY 4.0` + modification notice + clickable original/license URLs.
   - Rendered visible attribution panels (`[data-testid="lesson-source-attribution"]` on Web and `_buildMathPilotAttributions` on Mobile) plus optional media attribution lines (`LessonMediaPlayer.tsx`, `lesson_media_widget.dart`).
5. **`FIX-P2-01` — Distinct Foundation Reinforcement & `pedagogy17` Rendering (`FIXED_LOCAL`)**
   - Authored distinct `lesson_eng_foundation_02` reinforcement items (`step` quiz != `reinforcementExercise`), normalized `sentence_order` tokens, expanded `acceptedAnswers[]`, and rendered collapsible `pedagogy17` (learning objective, grammar rule/structure/simple explanation `uz`/`ru`, pronunciation focus) across Web `InteractiveLessonView.tsx`, Mobile `interactive_lesson_screen.dart`, and SQL `20261203000100`.
6. **`FIX-P2-02` — Math/IT/Logic Distractor Feedback & Item Precision (`FIXED_LOCAL`)**
   - Authored `mistakeFeedbackByOption` (`uz`/`ru`) and `DEMO_AI_RESPONSES` skill coaching across Math, IT, and Logic across Web, Mobile, and SQL `20261203000100` (`get_mistake_feedback` & `submit_answer_attempt`), tightened `q_live_logic_patterns_square` & `q_it_web_04`, and verified `AssessmentAnswerKeyIntegrity.test.ts` against authored option feedback.
7. **`FIX-P2-04` — `/demo` Onboarding Claim Drift (`FIXED_LOCAL`)**
   - Aligned `src/features/pitch/DemoShowcaseView.tsx` onboarding copy from grade selection to actual Level + Goal + `15 / 30 / 60 daqiqa` daily study commitment.
8. **`FIX-P2-05` — Vanity Stats, `16:9`/`127s` Video Copy & Discovery Manifests (`FIXED_LOCAL`)**
   - Replaced unverified `totalStudentsEstimate` and `"152 Web"` vanity metrics across `courses.ts`, `courses_data.dart`, `AdminDashboardView.tsx`, `DemoShowcaseView.tsx`, and `PitchShowcaseView.tsx` with actual lesson/skill counts, synced `16:9` / `127s` video copy, and added all `4` subjects (`Matematika`, `Ingliz tili`, `IT & Kodlash`, `Mantiq`) to `public/llms.txt` and `public/.well-known/{agent-card,ard}.json`.
9. **`FIX-P2-13` — GenAm `ipaAmE`, Glosses, Web `getCourseById`, Mobile Demo Guard & AI Key Alignment (`FIXED_LOCAL`)**
   - Standardized BrE primary IPA (`/wɒts jɔː neɪm/`) and RP-free GenAm `ipaAmE` (`/ˌwʌts jɔːr ˈneɪm/`, banning `/ɒ/` in `ipaAmE`), refined A2/B1 UZ/RU glosses, populated `lessons` in Web `SupabaseCourseRepository.getCourseById`, preserved `demoSessionActive` in Mobile `InMemoryLessonRepository`/`SupabaseLessonRepository`, and routed `q_eng_lesson_interactive` inside `DemoAITutorService.ts` while keeping `DEMO_AI_RESPONSES` free of dead keys.

---

## 2. Database Migration

- **Migrations `#36`–`#37`:** `supabase/migrations/20261203000100_w2_b4_ru_localization_cc_by_and_content.sql` and follow-up `supabase/migrations/20261204000100_w2_b4_word_match_ru_context_parity.sql` (forward-only, idempotent; historical migrations `#1`–`#35` untouched; localizes `word_match` `selectedOption` via `rightRu`/`right_ru` in `resolve_mistake_context`).
- **Seed & SQL Tests:** `supabase/seed/seed.sql` updated with RU columns at tail of `questions` insert list; `supabase/tests/w2_b4_ru_localization_and_feedback_regression.sql` (8 cross-table RU, Math Pilot, grading, feedback, and least-privilege assertions) and `supabase/tests/w2_b4_word_match_ru_context_regression.sql` (missing `user_preferences` default + RU `word_match` `get_mistake_feedback` & `tutor_mistake_context` parity).

---

## 3. Verification Results (Latest Runs)

| Layer | Command | Result |
|---|---|---|
| Curriculum & Media | `node scripts/validate-english-curriculum.mjs` | `EXIT=0` (`A1(17/15), A2(8/8), B1(8/8), placement=12`) |
| Curriculum & Media | `python scripts/verify-english-media.py` | `EXIT=0` (`33` lessons, `31` nodes, `98` Qs, `49` flashcards, `12` placement, `3` placement WAVs) |
| Curriculum & Media | `node scripts/validate-all-curricula.mjs` | `EXIT=0` (`4 subjects \| 58 client lessons \| <=40% Option-A \| 0 spoilers \| >=2 lessons/skill \| 1:1 Web/Mobile/SQL parity`) |
| PostgreSQL `17.11` | Disposable `Cloud-Default` & `Legacy-Grant` | `37/37` migrations + `2x` idempotency (`20261203000100`, `20261204000100` & `seed.sql`); **`18/18` SQL suites x 2 = `36/36` runs passed**; `0` leftover `postgres.exe` |
| Deno Edge Functions | `deno check supabase/functions/yolchi-tutor/index.ts` & `deno test --allow-env --allow-read supabase/functions/yolchi-tutor/` | `EXIT=0` (`ok \| 5 passed \| 0 failed`) |
| Web Static & Tests | `npm run typecheck`, `npm run typecheck:tests`, `npm run lint`, `npm test` | `0` TS errors, `0` lint errors (`9` pre-existing warnings), **`67/67` Vitest files, `414/414` tests** (`9/9` `W2B4LocalizationMediaLicensingAndCopy.test.tsx`) |
| Web Build & E2E | `npm run build`, `npx vitest run src/__tests__/W0B2BundleAnswerKeyIsolation.test.ts`, `npm run test:e2e` | `2391` modules built (`0` errors), post-build `W0-B2` **`6/6` passed**, E2E `EXIT=0` (Product Tour + Journey + Pilot Knowledge Map) |
| Browser Visual (Playwright) | Chromium `1440x900` & `390x844` (`/demo`, `/pitch`, RU `lesson_eng_starter`, RU `lesson_eng_a1_m1_greetings` `word_match`, RU `lesson_eng_listening_01`, `lesson_math_foundation_02`) | `EXIT=0`, `0` console errors, `0` page errors, `0` horizontal overflows |
| Flutter Mobile | `flutter analyze --no-pub --fatal-infos`, `flutter test --no-pub -j 4` | `0` analyzer issues; **`569` passed, `2` env-gated skips (`local_supabase_test.dart`), `0` failed** (`5/5` in `w2_b4_localization_media_licensing_and_copy_test.dart`) |
| Hallmark Design Gate | `theme.mjs validate`, `refcheck.mjs --errors`, `sloplint.mjs` | `50/50` themes OK; `refcheck` `1` pre-existing `SKILL.md:1` error across `101` refs; `sloplint` `render: "off"` (`puppeteer-core` absent; Playwright `1.64.0` used instead; `3 fails / 1 warn` in `dist/index.html` and `185 fails / 50 reflex / 73 warns` in pre-existing legacy TSX files outside W2-B4 blocks) |
| Repo Hygiene | `git diff --check`, secret scan | Clean (`0` formatting/whitespace issues, `0` secret matches); `global_ai_hackathon_jury` baseline untouched |

---

## 4. Remaining Caveats, Blocked & Open Scope

- **Environment / Unverified:** Staging and production Supabase environments are `UNVERIFIED` (not modified). Flutter UI execution on a physical Android/iOS device or live emulator is `UNVERIFIED` in this desktop session.
- **Blocked:** `FIX-P0-26` (release keystore & CI production secrets) remains **`BLOCKED`** from `W0-B4`.
- **Cumulative Repository Totals:** **`52 / 121 FIXED_LOCAL`** (`19 P0`, `24 P1`, `9 P2`, `0 P3`), **`1 / 121 BLOCKED`** (`FIX-P0-26`), **`68 / 121 OPEN`** (`W3`–`W6`). Baseline `49.28 / 100 (NO-GO)` preserved.
- **Stop Point:** Wave 2 (`W2-B1`..`W2-B4`) is `24 / 24 FIXED_LOCAL`. Stopping cleanly prior to `W3-B1`.
