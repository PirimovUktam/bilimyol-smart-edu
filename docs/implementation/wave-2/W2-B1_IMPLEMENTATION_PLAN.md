# Wave 2 · Batch `W2-B1` — Implementation Plan

- **Batch ID:** `W2-B1` — *Cross-Subject Curriculum 1:1 Sync, Option Permutation & English Core Content Integrity*
- **Base Commit:** `e1169251acb72c359c6bea43de0a970ed1bcc989` (`fix/wave-1-b4-roadmap-reinf-xai`)
- **Feature Branch:** `fix/wave-2-b1-curriculum-sync-permutation`
- **Isolated Worktree:** `C:\Users\user\.gemini\antigravity\worktrees\Bilimyol\fix_wave_2_b1_curriculum_sync_permutation`
- **Canonical Scope (`4` Findings — `3 P0`, `1 P1`):**
  1. **`FIX-P0-10`** *(PED-09 / ERR-ENG-10 / ERR-MATH-07 / ERR-IT-09 / ERR-LOG-08)*
  2. **`FIX-P0-13`** *(ERR-ENG-01)*
  3. **`FIX-P0-15`** *(ERR-MEDIA-01 / ERR-LOG-03 / ERR-LOG-04)*
  4. **`FIX-P1-20`** *(ERR-ENG-04 / ERR-ENG-05 / ERR-ENG-06 / ERR-ENG-07 / ERR-ENG-08 + `Uz→En` Flashcard Audio)*

---

## 1. Root Cause & Target Architecture per Finding

### 1.1 `FIX-P0-10` — Cross-Subject 1:1 Curriculum Sync & Mobile Option Permutation
- **Problem & Root Cause:**
  - `content/math/`, `content/it/`, and `content/logic/` lacked canonical JSON manifests, allowing Web (`src/data/datasources/lessons.ts`), Mobile (`mobile/lib/data/datasources/lessons_data.dart`), and SQL (`public.lessons` / `public.courses`) to diverge (`lesson_math_functions_01/02/03`, `lesson_it_python_01`, `lesson_it_web_01`, `lesson_logic_puzzles_01`, `lesson_logic_patterns_01`), with broken Uzbek/math strings (`"tuxtachilar"`, `"Chumchu"`, `"n2 qonuniyati: 62 = 36."`).
  - `mobile/lib/data/datasources/lessons_data.dart:337-343` applied `_permuteLessonQuestions` only to `a2LessonsData` and `b1LessonsData`, leaving `a1LessonsData`, Math, IT, Logic, and starter lessons unpermuted in `seedLessons` (`86.7%`–`100%` `correctIndex == 0` bias on Mobile).
- **Solution:**
  - Author canonical JSON manifests `content/math/curriculum.json`, `content/it/curriculum.json`, and `content/logic/curriculum.json` alongside `content/english/{a1,a2,b1}-curriculum.json`.
  - Sync all `48` client lessons (`33` English + `7` Math + `4` IT + `4` Logic) 1:1 between Canonical JSON, Web `SEED_LESSONS`, and Mobile `seedLessons`, and sync IT, Logic, and English lessons + `course_it`/`course_logic` metadata 1:1 into SQL `public.lessons` / `public.courses` (while preserving the 7-lesson / 35-checkpoint Math Mastery Pilot in SQL `public.lessons` for `W1-B4` & `W2-B2` compatibility).
  - Apply `_permuteLessonQuestions` (with `q_eng_a1_u1_cp_main` exempted identically to Web `UNPERMUTED_QUESTION_IDS`) across **all** `48` entries of Mobile `seedLessons` (and permute `supabase/seed/seed.sql`), keeping `correctIndex == 0` `<= 40%` per subject.
  - Enforce 1:1 parity and anti-bias invariants in `scripts/validate-all-curricula.mjs`.

### 1.2 `FIX-P0-13` — Reading Passages (`contextSnippet`) & Reinforcement Media (`LessonMedia`)
- **Problem & Root Cause:**
  - `InteractiveLessonView.tsx` omitted `interactiveQ.contextSnippet`, and both `ReinforcementModal.tsx` and `reinforcement_sheet.dart` omitted `question.contextSnippet` and `question.media`, leaving all `15` English reading comprehension items (`9` in-step + `6` reinforcement/alternate) without their passage on Web and `6` without their passage on Mobile.
- **Solution:**
  - Render `interactiveQ.contextSnippet` in `src/features/lesson/InteractiveLessonView.tsx`.
  - Render approved `question.media` (`<LessonMediaPlayer>` / `LessonMediaWidget`) and `question.contextSnippet` in both `src/features/reinforcement/ReinforcementModal.tsx` and `mobile/lib/features/reinforcement/reinforcement_sheet.dart`.

### 1.3 `FIX-P0-15` — Real Listening Audio Only & Unspoiled Logic Pattern Stems
- **Problem & Root Cause:**
  - `placement_test_screen.dart:943` rendered `AudioSimWaveWidget` unconditionally whenever `audioSimText != null` even when approved `LessonMedia` was present; `InteractiveLessonView.tsx:735` and `interactive_lesson_screen.dart:586` did not block `AudioSimWave` on `interactiveQuestion` assessment steps.
  - All `5` SQL `skill_logic_patterns` items (`q_live_logic_pattern_three`, `q_live_logic_pattern_flip`, `q_live_logic_patterns_square`, `lesson_logic_patterns_01` quiz & practice) stated the arithmetic/geometric rule directly inside the stem; client `q_logic_pat_02` (`5, 9, 17, 33, ...`) spoiled `q_logic_pat_04` (`2, 3, 5, 9, 17, ... -> 33`), `q_logic_pat_03` leaked `'Kvadratlar ketma-ketligi:'`, and `lesson_logic_patterns_01` Step 2 leaked `'6²=36'`.
- **Solution:**
  - Guard `AudioSimWaveWidget` in `placement_test_screen.dart` behind `(currentQ.media == null || !currentQ.media!.isApproved)` and block `AudioSimWave` on `interactiveQuestion` steps in Web/Mobile lesson views; ensure `0` active SQL rows have `audio_sim_text` without approved media.
  - Rewrite all `5` SQL `skill_logic_patterns` stems as unspoiled 5–7 term uniquely determined sequences, replace `q_logic_pat_04` with the disjoint factorial sequence `1, 2, 6, 24, 120, ... -> 720`, strip `'Kvadratlar ketma-ketligi:'` from `q_logic_pat_03`, and eliminate the `6²=36` spoiler across Web, Mobile, and SQL.

### 1.4 `FIX-P1-20` — B1 Uzbek Prose, `sampleResponse` Gating, A1 Anti-Spoiler, `sentence_order` & `acceptedAnswers[]`, `Uz→En` Flashcard Audio
- **Problem & Root Cause:**
  - All `8` B1 lessons and `29` B1 explanations in `content/english/b1-curriculum.json` left Uzbek (`uz`) prose in English while `ru` had full Russian scaffolding.
  - `ReinforcementModal.tsx` and `reinforcement_sheet.dart` displayed `sampleResponse` before submission on `self_assessed` prompts.
  - `scripts/verify-english-media.py` bypassed Gate G5 spoiler checks for A1 (`if lvl != "a1":` at lines `649, 693, 743, 797`), masking cross-step and `wrongFeedback` spoilers.
  - All `9` `sentence_order` items leaked word positions via capitalization/punctuation (`If`, `late,`, `taxi.`) and awkward chunking (`we ought` / `to test`), and Mobile `reinforcement_sheet.dart` failed to track selected chip bank indices.
  - `9` `text_input`/`fill_blank` items rejected natural English variants and multi-sentence internal punctuation (`"I'm Sam. Nice to meet you"`).
  - Mobile `flashcard_deck_widget.dart:739` rendered the English pronunciation audio button on the unrevealed front side in `Uz/Ru → En` (`FlashcardStudyMode.nativeToEn`) mode.
- **Solution:**
  - Author natural Uzbek (`uz`) prose across all `8` B1 lessons (`title`, `summary`, `steps`, `pedagogy17.*.uz`, `29` `explanation` fields) in `content/english/b1-curriculum.json` and sync to Mobile Dart + SQL.
  - Gate `sampleResponse` behind post-submit state (`feedbackState !== 'answering'` / `_result != null`) in `ReinforcementModal.tsx` and `reinforcement_sheet.dart`.
  - Remove all `4` `if lvl != "a1":` bypasses in `scripts/verify-english-media.py` and fix all A1 cross-step and `wrongFeedback` spoilers in `content/english/a1-curriculum.json`.
  - Normalize `orderedTokens` across all `9` `sentence_order` items (including syntactic chunking on `q_eng_b1_exit_order`) and track selected bank indices in `reinforcement_sheet.dart`.
  - Expand `acceptedAnswers[]` across all `9` `text_input`/`fill_blank` items and normalize internal clause punctuation (`[.!?;]+(?=\s|$)`) across Web `Question.ts`, Mobile `question.dart`, and SQL `bilimyol_private.normalize_free_text`.
  - Hide front English audio before reveal in `FlashcardStudyMode.nativeToEn` (`!isNativePrompt || _isRevealed`) in `flashcard_deck_widget.dart` and add DOM/Widget regression tests.

---

## 2. Verification Gates

1. `node scripts/validate-english-curriculum.mjs` (`0` errors)
2. `python scripts/verify-english-media.py` (`0` errors, `0` `lvl != "a1"` bypasses)
3. `node scripts/validate-all-curricula.mjs` (`0` errors across all `4` subjects & `48` lessons)
4. Disposable PostgreSQL `17.11`: full 33-migration chain + `2x` idempotency on `20261130000100_w2_b1_curriculum_sync_and_english_integrity.sql` + `14/14` SQL regression suites across both `Cloud-Default` and `Legacy-Grant` postures (`28/28`)
5. Deno: `deno check` & `deno test` on `supabase/functions/yolchi-tutor/`
6. Web: `npm run typecheck`, `npm run typecheck:tests`, `npm run lint`, `npm test`, `npm run build` (`0` bundle answer-key leaks), `npm run test:e2e`
7. Flutter: `flutter analyze --no-pub --fatal-infos`, targeted `w2_b1` & `tier4` tests, full `flutter test --no-pub`
