# Wave 2 · Batch `W2-B2` — Implementation Plan

- **Batch ID:** `W2-B2` — *Math Function Graph, Anti-Spoiler Pedagogy, Live SQL Math Pilot & Cross-Platform Placement Parity*
- **Base Commit:** `d6abd7dc50782c99aa8ad3e32b4769dcf970a090` (`fix/wave-2-b1-curriculum-sync-permutation`)
- **Feature Branch:** `fix/wave-2-b2-math-graph-content-pedagogy`
- **Isolated Worktree:** `C:\Users\user\.gemini\antigravity\worktrees\Bilimyol\fix_wave_2_b2_math_graph_content_pedagogy`
- **Canonical Scope (`5` Findings — `3 P0`, `2 P1`):**
  1. **`FIX-P0-04`** *(PED-01 / ERR-MATH-02)*
  2. **`FIX-P0-05`** *(PED-02 / ERR-MATH-05)*
  3. **`FIX-P0-14`** *(ERR-MATH-03 / ERR-MATH-04)*
  4. **`FIX-P1-10`** *(PED-14 / ERR-MATH-08 / ERR-MATH-10 / ERR-IT-10)*
  5. **`FIX-P1-15`** *(ADAPT-04)*

---

## 1. Root Cause & Target Architecture per Finding

### 1.1 `FIX-P0-04` — Dynamic 4-Quadrant `MathFunctionGraph` & `MathFunctionGraphWidget`
- **Problem & Root Cause:**
  - `src/features/lesson/MathFunctionGraph.tsx` and `mobile/lib/features/lesson/math_function_graph_widget.dart` hardcoded `f(x) = 2x + 3`, `calcY = (x) => 2 * x + 3`, and a positive-only `[0..5]` / `[0..15]` Quadrant-I viewport, while `InteractiveLessonView.tsx` and `interactive_lesson_screen.dart` invoked them with zero props and `AppStrings.interactiveGraphTitle` hardcoded `'Interaktiv Grafik: f(x) = 2x + 3'`.
  - In `lesson_math_functions_03` Step 2 (`y = 2x - 4` with intercepts `(0, -4)` and `(2, 0)`), learners saw the wrong `f(x) = 2x + 3` line, and in `lesson_math_functions_01` Step 3 (`f(x) = 2x + 3`), pre-plotted `(4, 11)` and default `sliderX = 4` spoiled Step 4's `f(4)` quiz.
- **Solution:**
  - Parse linear expressions dynamically (`functionExpr`, optional `k`/`b`, and `points`) across both Web `MathFunctionGraph.tsx` and Mobile `MathFunctionGraphWidget`, rendering a 4-quadrant coordinate plane (`[-3..5]` X domain, negative & positive tick labels, intercept chips, and neutral slider default `1` while keeping `const MathFunctionGraphWidget()` backward-compatible).
  - Pass `currentStep.visualModelData` (`functionExpr`, `points`, `k`, `b`) from `InteractiveLessonView.tsx` and `interactive_lesson_screen.dart`, remove hardcoded `: f(x) = 2x + 3` from `AppStrings.interactiveGraphTitle`, and strip `(4, 11)` from `lesson_math_functions_01` Step 3 across JSON, Mobile Dart, and SQL.

### 1.2 `FIX-P0-05` — Pedagogical Anti-Spoiler Enforcement (`34+` Math Spoilers + AI Tutor)
- **Problem & Root Cause:**
  - Across Math placement items, lesson steps, reinforcement exercises, `DemoAITutorService.ts`, and `supabase/functions/yolchi-tutor/index.ts`, learner-visible `formulaLatex` and worked examples leaked algebraic substitutions (`f(4) = 2(4) + 3`, `2x + 1 = -x + 4`, `0 = 2x - 4`, `D = b^2 - 4ac`, `x_0 = -\frac{b}{2a}`, `\implies`, `= ?`) or duplicated exact quiz numbers (`lesson_math_algebra_01` `(x−3)²` before `(x−3)(x+3)`, `lesson_math_functions_03` `y = 2x - 4` before `q_math_graph_01_lesson`).
- **Solution:**
  - Clean all `34+` spoiler `formulaLatex` strings and worked examples across `content/math/curriculum.json`, `src/data/datasources/questions.ts`, `mobile/lib/data/datasources/lessons_data.dart`, `mobile/lib/data/datasources/questions_data.dart`, `supabase/seed/seed.sql`, forward migration `20261201000100`, `src/data/services/DemoAITutorService.ts`, and `supabase/functions/yolchi-tutor/index.ts`.
  - Decouple worked examples from quiz numbers (`(x−4)²` in `lesson_math_algebra_01` Step 2; `y = 3x - 6` in `lesson_math_functions_03` Step 3; `y = 4x - 7` in client `q_math_graph_01_lesson`).
  - Add automated anti-spoiler gates in `scripts/validate-all-curricula.mjs`, Vitest, Flutter tests, and SQL regression while preserving `W0-B2` answer-key isolation and `W2-B1` anti-spoilers.

### 1.3 `FIX-P0-14` — Live SQL Math Pilot Context, Non-Placement Practice & `skillId` Integrity
- **Problem & Root Cause:**
  - In Live SQL (`public.lessons`), `lesson_math_functions_03` `reinforcement_exercise` (`q_math_graph_01`) asked for the x-axis intercept of a function whose equation (`y = −2x + 6`) was missing; `lesson_math_functions_01` embedded placement row `q_math_func_01` (`is_placement = true`, stale `correctIndex = 0` after `ON CONFLICT (id) DO NOTHING`), causing `public.submit_answer_attempt` to reject lesson answers with `42501`; `lesson_math_expressions_intro` embedded placement ID `q_live_math_algebra_simplify`; and `lesson_math_starter` / `lesson_math_foundation_02` retained stale `"skillId": "skill_math_algebra"` inside `reinforcement_exercise`.
- **Solution:**
  - Author forward-only migration `supabase/migrations/20261201000100_w2_b2_math_graph_spoilers_pilot_and_placement_parity.sql` (`#34`) restoring `y = −2x + 6` + `formulaLatex: "y = -2x + 6"` on `lesson_math_functions_03` reinforcement and `y = 2x - 4` `function_graph` on Step 2, adding `formulaData` + unspoiled `function_graph` + dedicated non-placement `q_live_math_functions_01_practice` (`f(x) = 3x - 2` at `x = 4 -> 10`) on `lesson_math_functions_01`, replacing `q_live_math_algebra_simplify` with `q_live_math_expressions_intro_practice` on `lesson_math_expressions_intro`, aligning `skillId` on `lesson_math_starter` (`skill_math_addition`) and `lesson_math_foundation_02` (`skill_math_multiplication`), and repairing `q_math_func_01` in `public.questions`.

### 1.4 `FIX-P1-10` — Mobile LaTeX (`flutter_math_fork`), `numeric` & `code_exact` Evaluators & Constructive Active Recall
- **Problem & Root Cause:**
  - Mobile rendered raw TeX strings (`\frac`, `^2`) in `Text` widgets instead of formatted math notation.
  - Web, Mobile, and SQL `text_input` grading relied solely on English prose `normalizeTextAnswer` (`toLowerCase()`, stripping commas/symbols), breaking case-sensitive Python code (`True` vs `true`, `'0, 1, 2'` vs `'0 1 2'`) and signed/decimal math answers (`−4`, `-4.0`, `x = -4`), while Web/Mobile `text_input` UI displayed English-only prompts (`"Javobni ingliz tilida yozing"`) on Math/IT/Logic courses and non-English courses had `0` constructive exercises.
- **Solution:**
  - Add `flutter_math_fork: ^0.7.4` and `MathFormulaWidget` (`Math.tex` with horizontal scroll safety and graceful fallback), wired across Mobile lesson steps, quizzes, placement, and reinforcement sheets.
  - Implement `evaluationMode: 'numeric' | 'code_exact'` across Web (`Question.ts`, `ILearnerRepository.ts`, `InMemoryLearnerRepository.ts`, `SupabaseLessonRepository.ts`, `SubmitLessonAnswerUseCase.ts`), Mobile (`question.dart`), and SQL (`bilimyol_private.normalize_numeric_answer`, `bilimyol_private.normalize_code_exact_answer`, `bilimyol_private.grade_question_attempt`).
  - Localize subject-neutral `text_input`/`self_assessed` prompts (`uz`/`ru`) when `courseId !== 'course_eng_01'` and author constructive `text_input` exercises in Math (`q_demo_math_equations_01_quiz`, `numeric`), IT (`q_live_it_python_01_quiz`, `code_exact`), and Logic (`q_live_logic_patterns_01_quiz`, `numeric`) across Canonical JSON, Web, Mobile, and SQL.

### 1.5 `FIX-P1-15` — Cross-Platform Placement Question Bank 1:1 Parity & Difficulty Coverage
- **Problem & Root Cause:**
  - Web `PLACEMENT_QUESTIONS` and Mobile `placementQuestionsData` drifted on `17 / 21` Math items, omitted `hard` IT items (`q_live_it_python_filter`, `q_live_it_web_label`) that existed in SQL, and SQL `course_math_01` placement dropped Grade 7–9 algebra/equations/functions/graphs items when foundation arithmetic was introduced.
- **Solution:**
  - Sync `src/data/datasources/questions.ts`, `src/data/datasources/placementMetadata.ts`, `mobile/lib/data/datasources/questions_data.dart`, and `supabase/seed/seed.sql` 1:1 across all `4` subjects (`21` Math, `12` English, `10` IT including `q_live_it_python_filter` & `q_live_it_web_label`, `8` Logic) with complete `easy`/`medium`/`hard` coverage on every client skill (`12` skills) and all `14` SQL skills (`27` active SQL Math placement items covering both foundation arithmetic and Grade 7–9 skills).

---

## 2. Verification Gates

1. `node scripts/validate-english-curriculum.mjs` (`0` errors)
2. `python scripts/verify-english-media.py` (`0` errors)
3. `node scripts/validate-all-curricula.mjs` (`0` errors — 48 lessons, `<= 40%` Option-A share, `0` spoilers, 1:1 Web/Mobile/SQL parity)
4. Disposable PostgreSQL `17.11`: pre-migration `RED` confirmed + full `34`-migration chain + `2x` idempotency (`20261201000100` & `seed.sql`) + `15/15` SQL regression suites across `Cloud-Default` and `Legacy-Grant` postures (`30/30` runs, `0` leftover `postgres.exe`)
5. Deno: `deno check` & `deno test --allow-env supabase/functions/yolchi-tutor/`
6. Web: `npm run typecheck`, `npm run typecheck:tests`, `npm run lint`, `npm test`, `npm run build` (`0` bundle answer-key leaks), `npm run test:e2e`
7. Flutter: `flutter analyze --no-pub --fatal-infos`, targeted `w2_b2` suite, full `flutter test --no-pub`
