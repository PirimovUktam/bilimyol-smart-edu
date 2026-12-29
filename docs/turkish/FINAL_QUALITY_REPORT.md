# BilimYo‘l Turkish (`course_turkish_01`) — Final Quality Hardening Report

**Date:** 2026-12-19 *(Updated 2026-12-29 after CEFR expansion & native Flutter STT integration)*  
**Branch:** `feat/turkish-quality-hardening` (based on `origin/main` `ffe63a9`, hardening Turkish v1 `e325f58`; subsequently expanded on `main` to 27 modules / 189 lessons and native Flutter STT)  
**Scope:** Hardening, auditing, and correcting the shipped Turkish education system across Web (React/TypeScript), Flutter Mobile (Dart), Supabase (Staging + Production), content pipelines, and documentation — without rewriting working features or touching non-Turkish courses.

> **Current Shipped Snapshot (as of 2026-12-29):** The v1 quality hardening baseline documented below (43 lessons, no native Flutter STT) has since been expanded in production to **27 modules, 189 lessons** (180 teaching lessons + 9 CEFR level/TYS assessments), **1,296 flashcards**, and **36 placement items** (`content/turkish/published.json`), and Flutter Mobile now integrates **native on-device-preferred STT** via `speech_to_text: ^7.5.0` (`mobile/lib/core/speech/turkish_speech_engine.dart`). Independent human native-linguist review remains `pending`.

---

## 1. TYS Assessment Correction (YEE 2026-11-23 Specification)

### Official Rule Corrections
- Implemented shared, exact YEE 2026-11-23 scoring engines on both Web (`src/domain/assessment/tysScoring.ts`) and Flutter (`mobile/lib/domain/assessment/tys_scoring.dart`), verified with **21/21 unit tests on Web** (`src/__tests__/TysScoring.test.ts`) and **21/21 unit tests on Flutter** (`mobile/test/domain/tys_scoring_test.dart`).
- Enforced all four mandatory section minimums (each section scored out of 25, total out of 100):
  - **Okuma (Reading):** ≥ 8 / 25
  - **Dinleme (Listening):** ≥ 6 / 25
  - **Yazma (Writing):** ≥ 16 / 25
  - **Konuşma (Speaking):** ≥ 16 / 25
- Enforced certification band gating:
  - **B2:** total 46–69 **AND** all four section minimums satisfied.
  - **C1:** total 70–100 **AND** all four section minimums satisfied.
  - **Below Minimum (`below_minimum`):** if **any** section falls below its minimum, no B2/C1 band is awarded regardless of total score (e.g., total 82 with Listening 5 → `below_minimum`).
- Removed erroneous TYS band awards from CEFR A1–C2 level exit checkpoints (`lesson_tr_a1_99`..`lesson_tr_c2_99`), replacing them with honest `TurkishLevelExitSummary` cards on Web & Flutter.

### Full 180-Minute TYS Mock Exam (`lesson_tr_tys_99`)
- Authored `content/turkish/tys_mock_full.json` and compiled it into an **86-step / 180-minute / 80-task** mock exam (+ 1 reinforcement MCQ) across `content/turkish/published.json` and Supabase:
  - **Okuma:** 40 deterministic MCQs across 8 original B2–C1 passages (1,769 words, 60 min).
  - **Dinleme:** 30 deterministic MCQs across 10 multi-speaker neural Turkish MP3 clips (`audio_tr_tys_l01.mp3`..`audio_tr_tys_l10.mp3`, 1,193 words, 646.13s / 10.77 min, 45 min).
  - **Yazma:** 2 tasks (Task 1 official `dilekçe`, ≥ 125 words, 10 internal pts; Task 2 argumentative essay, ≥ 200 words, 15 internal pts; 60 min) with live word counters and client + server (`submit_answer_attempt` + `complete_lesson`) `minWords` enforcement.
  - **Konuşma:** 1 independent prompt (10 internal pts) + 7 progressive interactive prompts (15/7 pts each, 15 min).
- **Calibration & Certification Honesty:** UI and documentation explicitly state that Reading/Listening use an internal linear approximate scale (**NOT** official YEE Modern Test Theory / Rasch calibration), Writing and Speaking (50 of 100 points) are learner self-assessed via rubric checkboxes, and BilimYo‘l does **NOT** issue an official Yunus Emre Enstitüsü TYS certificate.

---

## 2. CEFR Curriculum Completeness Audit (A1–C2)

Full 10-dimension audit artifacts: [`docs/turkish/CEFR_COVERAGE_AUDIT.md`](CEFR_COVERAGE_AUDIT.md) and [`content/turkish/cefr-coverage.json`](../../content/turkish/cefr-coverage.json).

- **Honesty Verdict (v1 baseline → current expanded spine):** The initial v1 baseline audited on 2026-12-19 had **43 lessons** (36 teaching + 6 exit checkpoints + 1 full 180-min TYS Mock; 144 flashcards; ~19% weighted A1–C2 coverage). Subsequent CEFR expansion on `main` grew `content/turkish/published.json` to **27 modules, 189 lessons** (180 teaching + 9 level/TYS assessments), **1,296 flashcards**, and **36 placement items**, covering the P0–P2 expansion modules (`tr_a1_b/c`, `tr_a2_b/c`, `tr_b1_b/c/d`, `tr_b2_b/c/d`, `tr_c1_b/c/d/e`, `tr_c2_b/c/d/e`, `tr_tys_b/c`). It remains an Uzbek-contrastive structured curriculum spine rather than a 1,000+ guided-hour live-instructor programme, and independent human native-linguist sign-off is still `pending`.
- **Per-Level Honest Coverage Estimates & Major Missing Topics:**
  - **A1 (`tr_a1`, 7 lessons) — 28%:** Missing full 6-person nominal `ek-fiil` & `değil`, demonstratives (`bu/şu/o`), full WH-questions, imperative (`emir kipi`), basic possessives/`-a`/`-dan`/`ile`, `-mak istemek`, ordinal/distributive numbers (`on beşer`), months/weather/clothing/health vocabulary, and free A1 writing (0 free writing prompts).
  - **A2 (`tr_a2`, 7 lessons) — 26%:** Missing **`-(y)abil-` / `-(y)ama-` ability/possibility** (not systematically taught anywhere in A1–C2), nominal past copula (`idi/imiş`), temporal connectors (`-madan önce`, `-dıktan sonra`), `-ki`, `kendi`, `ünlü düşmesi` (`şehir→şehri`), health/invitations/`geçmiş olsun`, and free A2 writing (0 free writing prompts).
  - **B1 (`tr_b1`, 7 lessons) — 22%:** Missing `-r ... -maz` (tested in placement), `-(y)alı beri`, `-dıkça`, `kurallı birleşik fiiller` (`-ıver-`, `-akal-`, `-adur-`), epistemic modals (`-mış olabilir`), introductory passive/`-an`, 200–350w readings, and extended personal/opinion essays.
  - **B2 (`tr_b2`, 7 lessons) — 20%:** Missing concessive/formal conditional/purpose clauses (`-dığı hâlde`, `-dığı takdirde`, `-mak üzere`), reported WH-questions, passive+causative stacking, TDK orthography (`de/da`, `ki`, `â/î/û`), authentic 350–600w B2 readings, and 180–220w argumentative essays.
  - **C1 (`tr_c1`, 6 lessons) — 12%** *(~16% with `tr_tys`)*: Introductory academic & TYS bridge only; missing deep nominalization chains (`-ması nedeniyle`), `-maksızın`/`-casına`/`-maktan ziyade` (tested in placement), Turkish Academic Word List (500+ lemmas), 300+ idioms, 600–1,200w readings, and 5-min lecture listening.
  - **C2 (`tr_c2`, 5 lessons) — 6%:** Introductory stylistics sampler only; missing full pragmatic particle inventory, information structure, unadapted 1,000–2,500w literature/legal/scientific texts, UZ↔TR↔RU mediation, and placement C2 items (placement caps at C1).
  - **TYS Track (`tr_tys`, 4 lessons) — 75% format fidelity (1 playable mock) / 30% exam-bank readiness:** Missing 2nd & 3rd full mock forms, model writing essays, Task 1 chart variant in mock, and multi-voice/ambient acoustics.
- **Placement Test Honesty:** The 18-item placement test (`content/turkish/placement.json`, `TurkishCefrPlacement.ts`) uses **expert-estimated heuristic thresholds**, **NOT** empirically calibrated IRT/Rasch norming, has zero C2 items, and caps placement at C1.

---

## 3. Human Editorial Quality & Linguistic Governance

- Audited all **43 lessons + 18 placement items** across 4 structured AI linguistic/pedagogical audit passes (`content/turkish/review/ai-audit-*.json`):
  - A1–A2: **135** findings fixed (5 critical)
  - B1–B2: **58** findings fixed (3 critical)
  - C1–C2–TYS: **45** findings fixed (8 critical)
  - Assessments & Placement: **50** findings fixed (2 critical)
  - Plus **55** additional Uzbek-gloss cleanups inside `carousel[].turkishText`/`naturalTurkish` (`m03_b1.json`..`m07_tys.json`) caught by the G11 Turkish orthography gate.
  - **Total:** **288 AI audit fixes + 55 carousel cleanups = 343 linguistic/pedagogical corrections** with **0 lesson/question/flashcard IDs changed**.
- Re-synthesized all modified dialogue/speaking clips + 10 new TYS mock listening clips (`271` total MP3s, `14` PNG scenes, `7` Reels MP4 videos + `7` VTT captions = **299 byte-identical Web/Flutter media assets**) with `textSha256` freshness verification.
- Separated AI QA status from independent human native-linguist sign-off via [`content/turkish/editorial-status.json`](../../content/turkish/editorial-status.json):
  - **All 43/43 lessons:** `aiQaStatus: "passed"`, `humanReviewStatus: "pending"`, `humanReviewer: null`.
  - No unreviewed lesson is marked human-reviewed anywhere in JSON, database, Web, or Flutter UI.
  - Rendered honest `TurkishEditorialBadge` on both Web and Flutter (`AI tekshiruvi ✓ · Ekspert tekshiruvi kutilmoqda`).
  - Generated expert handoff pack: [`docs/turkish/EXPERT_REVIEW_CHECKLIST.md`](EXPERT_REVIEW_CHECKLIST.md) (23 targeted review notes) and [`content/turkish/review/expert-review-sheet.csv`](../../content/turkish/review/expert-review-sheet.csv) (43 rows, all `pending`).

---

## 4. Speaking & Privacy Architecture Matrix

Full specification: [`docs/turkish/SPEAKING_PRIVACY.md`](SPEAKING_PRIVACY.md).

| Platform / Browser | On-Device STT (`tr-TR`) | Cloud / Remote STT | Consent Gate | Audio Recording / Server Storage | Evaluation Scope |
|---|---|---|---|---|---|
| **Web — Chromium 139+ (pack available/installable)** | Yes (`SpeechRecognition.available({ langs: ['tr-TR'], processLocally: true })` + `.install()`, forces `processLocally = true`) | Not used when on-device succeeds | Not needed for local-only path (`Qurilmada aniqlanadi` badge) | **None** — audio never leaves device; zero BilimYo‘l recording/storage | Transcript **keyword-overlap text check only** (NOT acoustic pronunciation/fluency scoring) |
| **Web — Chrome <139 / Edge / Safari (remote-only SpeechRecognition)** | Unavailable | Browser vendor STT (`tr-TR`) | **Mandatory inline consent panel** before first `start()`; stored in `sessionStorage` (`bilimyol_tr_remote_speech_consent = 'granted'`) only for active tab session | **None** on BilimYo‘l servers (discloses vendor cloud routing before calling `start()`) | Transcript **keyword-overlap text check only** (NOT acoustic pronunciation/fluency scoring) |
| **Web — Firefox / unsupported WebViews** | Unavailable | Unavailable | N/A | **None** | Shadowing audio (1.0× / 0.75×) + typed Turkish keyword-overlap check |
| **Flutter Mobile (Android / iOS)** | **Native STT integrated** via `speech_to_text: ^7.5.0` (`SpeechToTextTurkishEngine` in `mobile/lib/core/speech/turkish_speech_engine.dart`, prefers `onDevice: true` with `tr_TR` locale) | Platform fallback only when on-device pack is unavailable | Explicit user interaction + OS microphone permission; graceful fallback on unsupported devices/tests | **None** — audio is never recorded, uploaded, or stored on BilimYo‘l servers | Live transcript keyword-overlap check + shadowing audio (1.0× / 0.75×) + typed Turkish fallback |

---

## 5. Verification & Test Evidence

### Automated QA Gates (`scripts/verify-turkish-curriculum.mjs`)
- **Result:** **PASSED ALL 14 QA GATES** (7 modules, 43 lessons [36 teaching + 7 assessments], 393 unique questions [53 rich interactive], 144 flashcards, 18 placement items, 299 byte-identical Web/Flutter media assets, TYS 40/30/2/8 & 180 min structure, editorial integrity, Turkish orthography, honest claims, `textSha256` audio freshness, v1 migration immutability).

### Web (TypeScript / React / Vite / Vitest)
- `npm run typecheck`: **0 errors**
- `npm run lint`: **0 errors**
- `npm test`: **80/80 test files passed, 562/562 tests passed** (includes 21/21 `TysScoring.test.ts`, `TurkishSpeechPrivacy.test.tsx`, `TurkishCurriculum.test.tsx`)
- `npm run build`: **Succeeded** (clean production bundle)

### Flutter Mobile (Dart / Widget & Domain Tests)
- Fixed a horizontal `RenderFlex` overflow introduced in the self-assessed word-counter header (`mobile/lib/features/lesson/interactive_lesson_screen.dart:1282`) by converting `Row` → `Wrap` so 360dp @ 2.0× text scaling and 390×844 layouts render with zero overflow.
- `flutter analyze --no-pub`: **No issues found!** (0 warnings, 0 errors)
- `flutter test --no-pub`: **`+588 ~2: All tests passed!`** (588 passed, 0 failed, 2 pre-existing skips; includes 21/21 `tys_scoring_test.dart` and `turkish_course_test.dart`)

### Browser E2E — Playwright 4-Viewport Light/Dark + Speech Privacy + TYS Mock Audit
- Tested `desktop_light` (1440×900), `desktop_dark` (1440×900), `mobile_light` (390×844), `mobile_dark` (390×844):
  - Editorial badge visible on `lesson_tr_a1_01` across all 4 viewports; **0 horizontal overflow** on both `lesson_tr_a1_01` and `lesson_tr_tys_99`.
  - Media HEAD HTTP 200 verified for `video_tr_a1.mp4`, `video_tr_a1.vtt`, `audio_tr_a1_01.mp3`, `audio_tr_tys_l01.mp3`.
  - Full TYS mock verified: `180` min intro, ≥85 step tabs, Reading `question-context-snippet` passage box, Listening `<audio>` element, Writing Task 1 `125`-word live counter badge + short-text submission block alert.
  - **0 console errors, 0 page errors, 0 Turkish media 404s.**
- Speech privacy browser tests:
  - Remote-only browser mock: consent panel rendered, `start()` count = `0` before consent, `start()` count = `1` and `sessionStorage['bilimyol_tr_remote_speech_consent'] === 'granted'` after consent.
  - Chrome 139+ on-device mock (`available() -> 'available'`): no consent panel shown, `processLocally === true`, badge announces `Qurilmada aniqlanadi — audio qurilmadan chiqmaydi`.

---

## 6. Database Deployments & Security Checks

Six new additive migrations were authored (existing `20261219120000`..`120300` migrations remain 100% untouched):
- `supabase/migrations/20261219140000_turkish_quality_rpcs.sql`
- `supabase/migrations/20261219140100_turkish_content_v2_part1.sql` .. `20261219140104_turkish_content_v2_part5.sql`

### Staging (`ncidqtwzykziwcgbeyaw`)
- Applied all 6 migrations cleanly and recorded in `supabase_migrations.schema_migrations`.
- Verified 43 Turkish lessons, 43/43 `humanReviewStatus = 'pending'`, 0 `correctIndex` leaks in `learner_lessons`, `lesson_tr_tys_99` = 180m / 86 steps / 80 questions (40R / 30L / 2W / 8S; `minWords` 125 & 200), non-Turkish counts unchanged.
- **Rolled-back RPC smoke test passed 100%** (all writes rolled back; `answer_attempts` 30 → 30, `lesson_progress` unchanged):
  - `q_tr_tys_99_w2` (`minWords: 200`): 100 words → `is_correct = false`; 210 words → `is_correct = true`.
  - `q_tr_tys_99_w1` (`minWords: 125`): 130 words → `is_correct = true`.
  - `complete_lesson('lesson_tr_tys_99', 'course_turkish_01')`: succeeded when all 80 questions attempted (even with missed MCQs) and writing word minimums met.
  - Regular Turkish lesson (`lesson_tr_a1_01`) with <80% correct: rejected with `SQLSTATE 42501`.
- Security advisors (`get_advisors(security)`): **before 4, after 4, added 0 (0 new ERRORs)**.

### Production (`jlqbenwojcgbloamfyis`)
- Applied all 6 migrations cleanly and recorded in `supabase_migrations.schema_migrations`.
- Verified counts before vs after:
  - Non-Turkish lessons untouched: `course_computer_literacy_01: 62`, `course_eng_01: 6`, `course_it: 4`, `course_logic: 12`, `course_math_01: 79`, `course_physics_01: 51`.
  - Turkish lessons: `course_turkish_01: 43` (43/43 `humanReviewStatus = 'pending'`, 0 `correctIndex` leaks in `learner_lessons`, `lesson_tr_tys_99` = 180m / 86 steps / 80Q [40R/30L/2W/8S], `w1_min_words = 125`, `w2_min_words = 200`).
  - Questions unchanged: `course_eng_01: 17`, `course_it: 6`, `course_logic: 6`, `course_math_01: 46`, `course_physics_01: 24`, `course_turkish_01: 18`.
  - Learner data untouched: `lesson_progress: 18`, `answer_attempts: 100`, `profiles: 15`.
- Security advisors (`get_advisors(security)`): **before 5, after 5, added 0 (0 new ERRORs)**.

---

## 7. Remaining Work & Next Phases

1. **Human Native-Expert Review (Required for `humanReviewStatus: "approved"`):** All **189/189 lessons** remain `pending` until a native Turkish C1/C2 educator completes [`docs/turkish/EXPERT_REVIEW_CHECKLIST.md`](EXPERT_REVIEW_CHECKLIST.md) and signs off [`content/turkish/review/expert-review-sheet.csv`](../../content/turkish/review/expert-review-sheet.csv).
2. **Phase 0 Polish:** Continue auditing `writing_prompt` `minWords` enforcement, model sample essays, and flashcard deduplication across the expanded 189-lesson bank.
3. **Completed Since v1 Audit:** Additional TYS Mock Forms (`tr_tys_b`, `tr_tys_c`), the +20 module / +146 lesson CEFR expansion (43 → **189 lessons**, 144 → **1,296 flashcards**), and native Flutter STT (`speech_to_text: ^7.5.0`) have been implemented on `main`.
4. **Empirical Placement & Scoring Calibration:** Run learner norming pilots for IRT/Rasch calibration on the expanded 36-item placement bank and explore AI/human rubric grading for Writing/Speaking.
