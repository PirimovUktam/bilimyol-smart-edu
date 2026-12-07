# BilimYo‘l Smart Edu — Wave 5 · Batch `W5-B4` Detailed Engineering Report

- **Repository:** `PirimovUktam/bilimyol-smart-edu`
- **Branch & Worktree:** `fix/wave-5-b4-backend-database-integrity` @ `C:\Users\user\.gemini\antigravity\worktrees\Bilimyol\fix_wave_5_b4_backend_database_integrity`
- **Starting Commit (`W5-B3` HEAD):** `beb71edc1bbe12ffab2ae6758c22f4daa569dbcd`
- **Implementation Commits:** `b00bb94` (`b00bb94178e9c25257091c661aa9f32c71f3da2e`; `24` files changed, `+4,289 / -113`) + Round 1 hardening `c3422a1` (`c3422a155fb24afe0949e4982980d5bde1664426`; `16` files changed, `+577 / -88`) + **Round 2 external-review remediation `f7df2e3` (`f7df2e388a7714635e57b8700647d3c006b77be4`; `32` files changed, `+3,658 / -375`) + Round 2 skeptical hardening `77d624e` (`77d624e872b26627bc5cbe1f8e337daa0ab3eb6e`; `5` files changed, `+226 / -13`; `35` cumulative code, migration & test files across `beb71ed..77d624e`; separate documentation & ledger commit follows immediately)**
- **Audit Baseline (`READ-ONLY`, untouched):** `5c22343b2246dedcee7866cd11931c48346cf65c` (`49.28 / 100`, `121` total findings)
- **Database Migrations & Lockfiles:** `43` migrations (`+1` forward-only idempotent migration `supabase/migrations/20261210000100_w5_b4_backend_database_and_query_perf.sql` + SQL regression suite `supabase/tests/w5_b4_backend_database_and_query_perf_regression.sql`; `42` historical migrations untouched); `package-lock.json` and `mobile/pubspec.lock` untouched (`0` new npm or pub packages)
- **Batch Scope (`5 / 5 FIXED_LOCAL`, `0` Blocked in Batch):** `FIX-P1-47`, `FIX-P1-50`, `FIX-P1-51`, `FIX-P2-26`, `FIX-P2-30`
- **Wave 5 Status:** **`22 / 22 FIXED_LOCAL`** (`W5-B1` `4/4` + `W5-B2` `7/7` + `W5-B3` `6/6` + `W5-B4` `5/5` — Wave 5 Local Remediation Complete; stops cleanly before Wave 6)

---

## 1. Canonical Scope Extraction (`8 / 8` Authoritative Audit Sources Verified)

All 5 findings were extracted verbatim from `C:\Users\user\.gemini\antigravity\worktrees\Bilimyol\global_ai_hackathon_jury\docs\hackathon-audit\` (`FINAL_FINDINGS_MATRIX.md`, `PRIORITIZED_FIXES.md`, `FINAL_RISK_REGISTER.md`, `DATABASE_ARCHITECTURE_AUDIT.md`, `DATABASE_RUNTIME_TESTS.md`, `PERFORMANCE_JURY.md`, `PERFORMANCE_RECOMMENDATIONS.md`, `EVIDENCE_INDEX.md`) before touching code. Zero findings were missing or ambiguous (`0` `BLOCKED — SOURCE FINDING NOT FOUND`), and `FIX-P2-26` / `FIX-P2-30` were explicitly confirmed from their canonical Stage 9 (`SEC9-13`) and Stage 10 (`PERF10-08`) entries rather than guessed from generic summaries.

| Finding ID | Canonical Stage ID & Severity | Canonical Title (`FINAL_FINDINGS_MATRIX.md` / `PRIORITIZED_FIXES.md`) | Canonical Evidence IDs & Source `file:line` (`PRIORITIZED_FIXES.md` / `FINAL_FINDINGS_MATRIX.md`) | Ownership & Non-Overlap Boundary |
|---|---|---|---|---|
| **`FIX-P1-47`** | `SEC9-06` (`P1`, Stage 9 DB Security & Integrity) | `learner_lessons` `OFFSET 0` planner fence forces `245` inner query executions per catalogue `SELECT`; `25+` unindexed FKs (`17` `ON DELETE CASCADE` to `auth.users`); `math_progression:252` `min(created_at)` makes `review_due` un-clearable | `EV-061`, `EV-063`, `EV-067` (`supabase/migrations/20261116000100_math_mastery_pilot.sql:252,321-330`, `supabase/migrations/20260816000001_initial_schema.sql:30-203`, `supabase/migrations/20260817000012_server_side_scoring_and_anticheat.sql:18-23`) | Owns `public.learner_lessons` unlock evaluation pruning, `public.can_open_math_lesson` starter/non-mastery short-circuit, `bilimyol_private.math_progression` `review_due` & `O(A)` `math_lesson_ever_mastered` (`4/5 = 80%` fifth-item-wrong safe), and **unified single-migration FK index coverage** (`36 -> 0` unindexed FKs) shared cleanly with `FIX-P1-51`. |
| **`FIX-P1-50`** | `PERF10-01` (`P1`, Stage 10 Performance) | Client & Edge network waterfalls: `9–12` Web / `15–17` Flutter sequential RTTs per quiz answer; `6–8` `getProfile()` calls per local flashcard swipe; `.in('target_lesson_id', completedLessonIds)` HTTP `414` URI cliff; repeated `createClient()` in `yolchi-tutor/index.ts` & `N+1` `questions.upsert` | `EV-069` (`src/data/repositories/SupabaseLearnerRepository.ts:137,214-218,731`, `src/app/store/useLessonStore.ts:517,531` [`lessonSubmissionRunner.ts` post-`W4-B1`], `src/domain/usecases/GetRoadmapUseCase.ts:17`, `src/domain/usecases/SubmitReinforcementUseCase.ts:51,112`, `mobile/lib/app/providers.dart:295,515,563-578,1638-1655` [`providers/*.dart` post-`W4-B1`], `mobile/lib/data/repositories/supabase_learner_repository.dart:227-231,413`, `mobile/lib/domain/usecases/get_roadmap_use_case.dart:23`, `supabase/functions/yolchi-tutor/index.ts:177,212,295,508,529-543,701,810,1252,1661`) | Owns Web & Flutter quiz-step, reinforcement, roadmap, cold-init, lesson-exit, & flashcard SRS RTT elimination, session/mutation-epoch post-await cache isolation, `public.get_completed_roadmap_node_ids()`, and Edge `createClient()` reuse. Preserves `W3-B1` (`FIX-P1-45`) batched `ai_practice_items.insert` (`0` `questions.upsert`) under explicit regression lock without double-counting `FIX-P1-45`. |
| **`FIX-P1-51`** | `PERF10-02` (`P1`, Stage 10 Performance) | PostgreSQL hot-path `Seq Scan`s in `submit_answer_attempt` & `advance_placement`; missing composite/partial query indexes; recursive `sanitize_learner_content` JSONB rebuild on every `learner_lessons` / `learner_generated_lessons` `SELECT`; missing RPC timeouts & local pooler config | `EV-067` (`supabase/migrations/20261014000001_zero_error_security_and_scoring_overhaul.sql:341-353`, `supabase/migrations/20261107114341_secure_placement_sessions.sql:86-107,155-164`, `supabase/migrations/20261015000001_followup_security_persistence_hardening.sql:24-48`, `supabase/migrations/20261116000100_math_mastery_pilot.sql:323-338`, `supabase/config.toml:45`) | Owns placement (`advance_placement`, `next_placement_question`, `compute_placement_skill_scores`, `evaluate_english_placement_cefr`) & skill-recalc (`recalculate_course_skill_scores_for_user` + 3-arg lesson-scoped `is_choice_question`) `Seq Scan` / `O(N^2)` elimination, write-time `sanitized_*` columns + triggers + column-level `REVOKE`s on `lessons` & `generated_lessons`, `SECURITY DEFINER` + role `statement_timeout`/`lock_timeout`, and `[db.pooler]` in `supabase/config.toml` (Cloud Supavisor marked `UNVERIFIED`). |
| **`FIX-P2-26`** | `SEC9-13` (`P2`, Stage 9 DB Security & Integrity) | Missing `security_barrier = true` on owner-executed views (`admin_lessons`, `admin_questions`, `learner_lessons`, `learner_generated_lessons`); unwrapped `auth.uid()` / `public.is_admin()` per-row RLS policy calls without `(SELECT ...)` `InitPlan`; `record_learning_activity` fails to decay multi-day stale `streak_days` (`v_last < v_today - 1`) and lacks `SET search_path TO ''` | `EV-061` (`supabase/migrations/20261015000001_followup_security_persistence_hardening.sql:82-156,240-288`, `supabase/migrations/20261116000100_math_mastery_pilot.sql:321-338`, `supabase/migrations/20261106150620_publish_curated_lesson_paths.sql:297-354`) | Owns `security_barrier = true` across all 4 owner-executed views (`learner_questions` remains `security_invoker = true`), `(SELECT ...)` `InitPlan` wrapping across all `24` remaining unwrapped RLS policies (`0` unwrapped remain), and `streak_days` multi-day/NULL gap decay (`v_last IS NULL OR v_last < v_today - 1 -> 0` before new-day `+1`, plus read-time stale streak decay `lastActivityDate < learningDate(1)` in Web & Mobile `getProfile()`). |
| **`FIX-P2-30`** | `PERF10-08` (`P2`, Stage 10 Performance) | Unindexed `award_xp` `EXISTS` checks on `answer_attempts`; `complete_lesson` invoking `math_progression` twice on failed Math completion and looping `N` per-skill `DISTINCT ON` queries on non-Math completion; `record_session_heartbeat` disconnected from `record_learning_activity` (`>= 60s` daily study threshold) & using mismatched advisory lock namespace vs `record_learning_activity`; duplicate `idx_daily_stats_user_date` index | `EV-067`, `EV-069` (`supabase/migrations/20261015000001_followup_security_persistence_hardening.sql:336-337,354-358`, `supabase/migrations/20261116000100_math_mastery_pilot.sql:378-420`, `supabase/migrations/20261106143239_harden_tutor_and_learning_activity.sql:163,190-193`) | Owns partial `award_xp` indexes, single-pass `public.complete_lesson`, unified `'learning:' || v_uid` advisory lock + `>= 60s` `record_learning_activity(v_today)` trigger inside `public.record_session_heartbeat`, and `DROP INDEX IF EXISTS public.idx_daily_stats_user_date`. Does not touch `W4-B3` (`FIX-P1-03`) client heartbeat timer wiring. |

---

## 2. Detailed Engineering Remediations (`5 / 5 FIXED_LOCAL`, Commits `b00bb94` + `c3422a1` + `f7df2e3` + `77d624e`)

### 2.1 `FIX-P1-47` (`SEC9-06`) — `public.learner_lessons` Join-Pruning & `0`-Loop Non-Math `InitPlan`, `can_open_math_lesson` Short-Circuit, `36 -> 0` Unindexed FKs & `math_progression` `review_due` / `O(A)` `4/5`-Safe Historical Mastery Fix

1. **Join-Prunable, Non-Math `0`-Loop & Single-Evaluation `public.learner_lessons` + `can_open_math_lesson` Short-Circuit (`supabase/migrations/20261210000100_w5_b4_backend_database_and_query_perf.sql`):**
   - Historical `20261116000100_math_mastery_pilot.sql:321-330` used `CROSS JOIN LATERAL (... OFFSET 0)`, executing `math_progression` once per row (`245` inner query executions). `W1-B2` replaced that with a `WITH unlocked_math AS MATERIALIZED (...)` CTE, avoiding per-row loops (`loops = 1`) **but still unconditionally evaluating `unlocked_math_lesson_ids()` even when callers did not project `is_locked` or queried non-Math courses** (`SELECT id, course_id FROM public.learner_lessons` costing **`15,486.458 ms` and `498,383` buffer hits** on a heavy user).
   - Added `public.unlocked_math_lesson_ids_arr()` (`TEXT[]`, filtering `WHERE u.target_lesson_id IS NOT NULL`, `STABLE SECURITY DEFINER`, `SET search_path TO ''`, `SET lock_timeout TO '3s'`, `SET statement_timeout TO '8s'`, granted to `authenticated, service_role` only) and rewrote `public.learner_lessons` to join `LEFT JOIN LATERAL (SELECT (SELECT public.unlocked_math_lesson_ids_arr()) AS unlocked_ids WHERE l.course_id = 'course_math_01'::text LIMIT 1) mu ON true` with `COALESCE(l.id = ANY (mu.unlocked_ids), false)` / `NOT COALESCE(l.id = ANY (mu.unlocked_ids), false)` null-safe `CASE WHEN l.course_id = 'course_math_01'::text THEN ... ELSE ... END` branches on `steps`, `reinforcement_exercise`, `alternate_exercise`, and `is_locked`.
   - Short-circuited `public.can_open_math_lesson(p_lesson_id)` so `'lesson_math_starter'` and published non-`requires_mastery` Math lessons return `true` immediately via `lessons_pkey` without invoking `bilimyol_private.math_progression(auth.uid())`.
   - **Measured Result:**
     - When `steps` / `is_locked` are omitted (`Q1a` `SELECT id, course_id FROM public.learner_lessons`), `LIMIT 1` proves uniqueness so PostgreSQL's `remove_useless_joins` prunes `mu` completely (**`0` `InitPlan`s, `0` function scans; `15,486.458 ms -> 0.749 ms`, `498,383 -> 41` buffer hits, `-99.992%` buffer reads**).
     - On non-Math courses even with `steps` and `is_locked` projected (`Q1c` `WHERE course_id = 'course_eng_01'`), `One-Time Filter: l.course_id = 'course_math_01'` short-circuits `InitPlan 1` to **`0` executed loops (`14,204.841 ms -> 0.640 ms`, `498,759 -> 32` buffer hits, `-99.994%` buffer reads)**.
     - On Math (`Q1b`) and full cross-course `SELECT *` (`Q2`), all 4 lock-gated columns share a **single** uncorrelated `InitPlan 1` (`subPlans = 1`, `loops = 1`), cutting `Q1b` from **`16,231.776 ms` (`498,330` hits) to `44.379 ms` (`3,319` hits, `-99.33%` buffer hits)** and `Q2` from **`13,082.430 ms` (`499,153` hits) to `42.310 ms` (`3,353` hits, `-99.33%` buffer hits)**.
   - Updated `SupabaseCourseRepository.ts` and `SupabaseLessonRepository.ts` `requireAuthenticatedUser()` to reuse cached local `client.auth.getSession()` before falling back to `client.auth.getUser()`, avoiding redundant `/auth/v1/user` RTTs on read-only catalog/lesson fetches while PostgREST enforces JWT validity server-side.

2. **Single-Item Retrieval `review_due` Clearing & `O(A)` `4/5`-Safe `math_lesson_ever_mastered` (`bilimyol_private.math_progression`):**
   - **Root Cause (`EV-061` / `EV-067`, `20261116000100:252`):** `math_progression` previously computed `min(item.latest_at) FILTER (WHERE item.checkpoint = 'retrieval')` alongside an all-item `bool_and`, so answering a single retrieval check item correctly after `review_due` became `true` left `min(latest_at)` pinned to an older retrieval item (>7 days ago) and never cleared `review_due`. Furthermore, `historical_mastery` ran correlated prefix lateral subqueries over every historical attempt (`O(A^2)` per unmastered lesson).
   - **Fix:** Replaced `min(a.created_at)` / `min(item.latest_at)` in `evidence` with `pg_catalog.max(a.created_at) FILTER (WHERE item.checkpoint = 'retrieval' AND a.is_correct) AS last_retrieval` (preserving `7d -> 14d -> 30d` `effective_review_interval` SRS progression and ensuring wrong single-item slips on `5/5 -> 4/5` nodes do not falsely clear `review_due`), and added `bilimyol_private.math_lesson_ever_mastered(...)` (`O(A_lesson)` chronological single-pass stream checking `v_answered >= p_min_items AND 100 * v_correct >= p_min_accuracy * v_answered AND v_checkpoints >= p_min_checkpoints` on every state transition — including when items `1..4` are correct and item `5` is wrong [`4/5 = 80%`] so a subsequent Day-8 review slip `4/5 -> 3/5` keeps `ever_mastered = true` and downstream `node_math_multiplication` / `lesson_math_foundation_02` unlocked), cutting `public.get_math_progression()` (`Q4`) from **`15,540.008 ms` (`498,829` hits) to `43.268 ms` (`3,821` hits, `359.2×` faster, `-99.23%` buffer hits)**.

3. **Unified Foreign Key Index Coverage (`36 -> 0` Unindexed FKs Across `public` & `bilimyol_private`):**
   - Audited `pg_constraint` (`contype = 'f'`) against leading `indkey` prefixes across both `public` and `bilimyol_private`, identifying all `36` unindexed foreign keys (including `CASCADE` chains to `auth.users` and `W4-B2` composite `(course_id, skill_id)` FKs).
   - Added minimal leading-prefix B-tree indexes covering every remaining FK (`0` unindexed FKs remain, verified programmatically in `w5_b4_backend_database_and_query_perf_regression.sql`). On `DELETE FROM auth.users` (`Q11`), execution dropped from **`91.422 ms` to `34.071 ms` (`2.68×` faster)** and `DELETE FROM public.questions` (`Q12`) dropped from **`8.829 ms` to `2.445 ms` (`3.61×` faster)**.

---

### 2.2 `FIX-P1-50` (`PERF10-01`) — Client & Edge Network Waterfall Remediation & Session/Mutation-Epoch Isolation

1. **Cross-Account Session Isolation, Pre-Mutation Coalescing Guards & `writeRevision`-Safe Store Sync (`SupabaseLearnerRepository.ts`, `useLearnerStore.ts`, `lessonSubmissionRunner.ts`, `sessionReset.ts`, `supabase_learner_repository.dart`, `learner_providers.dart`):**
   - Added monotonic `sessionEpoch` + `mutationEpoch` + `activeSessionUserId` on Web `SupabaseLearnerRepository` (wired via `registerSessionResetHandler`, `registerLearnerIdentitySyncHandler`, and `registerSessionHeartbeatHandler` in `src/core/runtime/sessionReset.ts` so `ActiveLearningTracker.ts` stays decoupled from `SupabaseLearnerRepository.ts` with `0` Rollup `INEFFECTIVE_DYNAMIC_IMPORT` warnings) and `_sessionEpoch` + `_cacheEpoch` + `_activeUserId` + live `client.auth.currentUser?.id` validation on Mobile `SupabaseLearnerRepository`.
   - Every server mutation (`markLessonCompleted`, `advancePlacement`, `markReinforcementCompleted`, `saveSkillScores`, `addXp`, `recordDailyActivity`, `notifySessionHeartbeat` / `recordSessionHeartbeat`, `updateProfile`, `applyAnswerAttemptDelta`, `recordFlashcardSrs`) invalidates or guards `_inFlightProfile` / `_cachedProfile`, preventing `refreshProfile(true)` after `markLessonCompleted` from coalescing onto a pre-completion `inFlightProfile` and preventing slow pre-logout `fetchProfileFromServer()`, `updateProfile()`, or `recordFlashcardSrs()` calls from leaking `User A` state into `User B` (`localStorage`, `cachedProfile`, or `learner_profiles.upsert`).
   - Added `syncProfileSnapshot(profile)` on Web `useLearnerStore` (bumping `writeRevision` and refusing cross-user overwrites) and Mobile `LearnerStateNotifier` (bumping `_loadGeneration`), plus cross-user guard in `useLearnerStore.recordFlashcardSrs`, so older in-flight `loadProfile()` reads cannot clobber newer quiz or reinforcement deltas.

2. **Non-Final Online Quiz Submission (`8–12` Web / `17–24` Flutter Requests -> `1` RPC, Full Streak / `attemptCount` / `masteryLevel` / `isWeakestFocus` Parity):**
   - Extended `bilimyol_private.submit_answer_attempt` backward-compatibly to return authoritative `effective_attempt_count`, `streak_days`, and `last_activity_date`, and updated `applyAnswerAttemptDelta(...)` + `SubmitLessonAnswerUseCase` + `lessonSubmissionRunner.ts` + `SubmitReinforcementUseCase` (Web & Mobile) to patch cached `xp`, `streakDays`, `lastActiveDate` (`Asia/Tashkent` progression including brand-new Mobile learner `0 -> 1` streak when `getProfile()` defaulted `lastActiveDate` to today), `attemptCount` (`rpcEffectiveAttemptCount ?? Math.max(prevAttemptCount, totalAttempts)` so post-placement `attemptCount >= 2` never regresses `2 -> 1`), 2-argument `SkillScoringEngine.getMasteryLevel(score, nextAttemptCount)` across all Web & Mobile sites (`< 4` attempts stays `'proficient'`, never premature `'mastered'`), and course-wide `isWeakestFocus` (`minScore < 80 && skillId === weakestSkillId`).
   - Online non-final curated quiz steps execute **exactly `1` RPC (`submit_answer_attempt`)** on correct answers (`2` RPCs on wrong answers due to authoritative anti-spoiler `get_mistake_feedback`), with **`0` `getProfile()` bursts, `0` `loadRoadmap()` waterfalls, and `0` redundant `auth.getUser()` network calls**.
   - On Flutter `LessonSessionNotifier`, formative AI practice lessons (`lesson.isFormativePractice`) skip `loadProfile()` / `loadRoadmap()` (`0` `getProfile()` calls, matching Web parity), and exiting `/lesson` after `>= 1` server-graded attempt without completing the final step (including in-lesson wrong reinforcement attempts) triggers `syncRoadmapOnLessonExitIfNeeded()` (`interactive_lesson_screen.dart`, `roadmap_screen.dart`, `dashboard_screen.dart`) so cleared `reviewDue`, partial Math mastery progress, and `< 50%` `reinf_*` nodes appear immediately.

3. **Local Flashcard SRS Swipes (`6–9` Requests/Swipe -> `1` `learner_profiles.upsert` Write, `0` `GET`s):**
   - Updated Web `recordFlashcardSrs` and Mobile `recordFlashcardReview` on `SupabaseLearnerRepository` to reuse hydrated `cachedProfile` in-place while preserving serialized write chaining (`srsQueue` / `_srsWriteChain`), post-await session-epoch guards, and same-user mutation-epoch merge guards (so concurrent `applyAnswerAttemptDelta` updates are preserved rather than clobbered and `markLessonCompleted` cache invalidations remain `null`). Across `10` consecutive swipes on a hydrated session: **`0` remote `SELECT`/`GET` requests and `10` `learner_profiles` upserts**.

4. **HTTP `414` URI Cliff & Empty `[]` Fallback Elimination (`public.get_completed_roadmap_node_ids()`):**
   - Added `public.get_completed_roadmap_node_ids()` (`SQL STABLE SECURITY INVOKER`, `SET search_path TO ''`, granted to `authenticated` & `service_role`) joining `public.roadmap_nodes rn` and `public.lesson_progress lp` server-side (`lp.course_id = rn.course_id AND lp.user_id = (SELECT auth.uid()) AND lp.status = 'completed' AND NOT COALESCE(rn.is_archived, false)`).
   - Wired `rpc('get_completed_roadmap_node_ids')` inside the initial `Promise.all` (Web) and `Future.wait` (Mobile) of `getProfile()`, checking RPC success (`!completedNodesRpc.error && Array.isArray(completedNodesRpc.data)` on Web; error sentinel vs `List` when `< 1,000` completed lessons on Mobile) so learners with `0` completed roadmap nodes incur **`0` fallback `roadmap_nodes` table `GET`s** (while Web's legacy fallback also filters `.eq('is_archived', false)`), and learners with `520+` completed lessons incur **`0` `.in('target_lesson_id', ...)` URI query strings**.

5. **Concurrent `getProfile()` Coalescing, Warm-Cache `GetRoadmapUseCase`, Reinforcement Waterfall Removal & Cold-Init Parallelization:**
   - Coalesced concurrent `getProfile()` callers onto `1` in-flight round-trip (`3` concurrent callers -> `1` round-trip).
   - Updated Web & Mobile `GetRoadmapUseCase` to reuse a warm `cachedProfile` when available and otherwise run `getProfile()` concurrently with `getBaseRoadmapNodes(courseId)`.
   - Eliminated duplicate `loadProfile()` waterfalls in Web & Mobile reinforcement flows (`useRoadmapStore.ts`, `RoadmapView.tsx`, `InteractiveLessonView.tsx`, `SubmitReinforcementUseCase.ts`, `roadmap_providers.dart`, `lesson_session_providers.dart`, `submit_reinforcement_use_case.dart`): wrong reinforcement attempts execute **`1` RPC (`submit_answer_attempt`) + `0` `getProfile()` / `0` `roadmap_nodes` `GET`s** (reusing pre-loaded `baseNodes` and syncing `useLearnerStore` / `LearnerStateNotifier` via `syncProfileSnapshot` without clobbering `roadmap_providers` on wrong attempts), while correct reinforcement completions sync the refreshed profile directly (`0` second `loadProfile()` waterfall, while `RoadmapView`/`InteractiveLessonView` `onSuccess` calls `loadProfile({ preferCached: true })`).
   - Parallelized Mobile cold-init `CourseStateNotifier._runInit` (`Future.wait` over `getAllCourses()` + `getProfile()`).

6. **Edge `yolchi-tutor/index.ts` Client Reuse & Multi-JWT Isolation:**
   - Replaced `7` per-call `createClient(supabaseUrl, serviceKey, ...)` allocations in `supabase/functions/yolchi-tutor/index.ts` with a module-scoped stateless `getServiceSupabaseClient(supabaseUrl, serviceKey)` singleton (`persistSession: false, autoRefreshToken: false, detectSessionInUrl: false`) and converted `learner` client creation to a lazy per-request `getLearnerClient()` getter (`0` learner clients on `diagnose_mistake`; `1` per `generate_lesson` / `ask_tutor` request with `detectSessionInUrl: false`, verified across distinct user UUIDs `...05aa` vs `...05bb` and outbound `Authorization` header assertions in `supabase/functions/yolchi-tutor/w5_b4_client_reuse_test.ts`).

---

### 2.3 `FIX-P1-51` (`PERF10-02`) — PostgreSQL Hot-Path `Seq Scan` Elimination, Single-Pass Skill/Placement Plans, Pruned Indexes, Write-Time Content Sanitization & Timeout/Pooler Hardening

1. **`0` Hot-Path `Seq Scan`s Across `advance_placement` & `submit_answer_attempt`, Single-Pass Skill Recalc & Pruned Non-Redundant Indexes:**
   - **Root Cause (`EV-067`):** `next_placement_question`, `advance_placement`, `compute_placement_skill_scores` (which also ran two duplicate `FOR` loops), and `evaluate_english_placement_cefr` joined `public.questions` against `jsonb_array_elements(...)` (`100`-row default estimate -> `Hash Join -> Seq Scan on questions`, `13` `Seq Scan`s), while `placement_attempts` (`8` `Seq Scan`s) lacked `(user_id, course_id, completed_at DESC, id DESC)`. Inside `submit_answer_attempt`, `recalculate_course_skill_scores_for_user` ran correlated `O(N^2)` subqueries and invoked 2-arg `is_choice_question(course_id, question_id)` which executed a `Seq Scan on public.lessons` for every spoiled English choice retry (`2,501` `Seq Scan`s on `lessons`), while wrong Math attempts invoked `math_progression` twice (`32.4s`, `1.03M` buffer hits).
   - **Fix:**
     - Retained only proven, non-redundant hot-path & FK B-tree indexes (explicitly dropping all 6 superseded Round 1 draft indexes `idx_learning_sessions_user_heartbeat`, `idx_answer_attempts_user_course_skill_q_first`, `idx_answer_attempts_user_math_checkpoint`, `idx_questions_placement_lookup`, `idx_answer_attempts_user_course_q_latest`, and `idx_placement_attempts_user_completed_desc` via `DROP INDEX IF EXISTS` alongside historical duplicate `idx_daily_stats_user_date`): `idx_questions_active_placement`, `idx_placement_attempts_user_course_completed`, `idx_answer_attempts_user_course_skill_q_latest` (`(user_id, course_id, skill_id, question_id, created_at DESC, id DESC) INCLUDE (lesson_id, is_correct)`), and `idx_answer_attempts_user_course_lesson_sq_latest`.
     - Combined `placement_question_bank` `FOR SHARE` locking and revision hashing in `advance_placement` into a single `WITH locked_bank AS MATERIALIZED (... FOR SHARE)` scan, converted `jsonb_array_elements` joins in `next_placement_question`, `advance_placement`, `compute_placement_skill_scores` (collapsed from 2 loops to 1 window-aggregated pass), and `evaluate_english_placement_cefr` into `CROSS JOIN LATERAL (... WHERE q_in.id = ... LIMIT 1)` (`questions_pkey` `Index Scan`).
     - Replaced 2-arg `bilimyol_private.is_choice_question` with 3-arg `bilimyol_private.is_choice_question(p_course_id, p_question_id, p_lesson_id DEFAULT NULL)` probing `public.lessons WHERE id = v_target_lesson_id` via `lessons_pkey` before any course-wide fallback, rewrote `recalculate_course_skill_scores_for_user` to a single-pass `GROUP BY aa.question_id` aggregation over `idx_answer_attempts_user_course_skill_q_latest` (no `AS MATERIALIZED` dual-sort `Nested Loop`), scoped `submit_answer_attempt`'s `already_processed` explanation lookup by `l.id = v_replay_lesson_id` first, and replaced double `math_progression` on wrong Math `submit_answer_attempt` with a single-lesson `math_pilot_items` + `math_lesson_ever_mastered` check.
   - **Measured Result:** Across a full English placement exam + Math `submit_answer_attempt` + English retry `submit_answer_attempt`, `pg_stat_user_tables` `seq_scan` delta dropped from **`questions: 13, placement_attempts: 8, lessons: 2,501` (`2,522` `Seq Scan`s) to `0` across all 5 hot tables**, `answer_attempts.idx_scan` dropped from **`14,742` to `28` (`-99.81%`)**, Math `submit_answer_attempt` (`Q5`) dropped from **`32,433.430 ms` (`1,026,849` hits) to `81.024 ms` (`4,304` hits, `400.3×` faster, `-99.58%` hits)**, and English spoiled-choice retry `submit_answer_attempt` (`Q5b`) dropped from **`13,374.910 ms` (`575,679` hits) to `88.419 ms` (`4,116` hits, `151.3×` faster, `-99.29%` hits, `0` `Seq Scan`s on `public.lessons`)**.

2. **Write-Time `sanitized_*` JSONB Materialization (`0` Read-Time `sanitize_learner_content` Recursion & Tamper-Resistant Triggers):**
   - Added `sanitized_steps`, `sanitized_reinforcement_exercise`, and `sanitized_alternate_exercise` columns on `public.lessons` plus `sanitized_steps` and `sanitized_questions` on `public.generated_lessons`, maintained automatically by `BEFORE INSERT OR UPDATE` triggers (`trg_lessons_sync_sanitized_content`, `trg_generated_lessons_sync_sanitized_content` watching both raw and `sanitized_*` columns so direct `sanitized_*` updates cannot bypass sanitization) calling `public.sanitize_learner_content(...)` and backfilled for all existing rows.
   - Enforced strict column-level `REVOKE ALL (steps, reinforcement_exercise, alternate_exercise, sanitized_steps, sanitized_reinforcement_exercise, sanitized_alternate_exercise)` on `public.lessons` and `REVOKE ALL (sanitized_steps, sanitized_questions)` + table-level `REVOKE ALL` on `public.generated_lessons` from `PUBLIC`, `anon`, and `authenticated` so raw answer keys remain completely inaccessible to clients while owner-executed views `public.learner_lessons` and `public.learner_generated_lessons` project pre-sanitized columns directly (`0` read-time PL/pgSQL recursion).
   - **Measured Result:** `SELECT ... FROM public.learner_generated_lessons` (`Q3`, `400` rows) dropped from **`81.012 ms` (`267` hits) to `1.058 ms` (`65` hits, `76.6×` faster, `-75.7%` buffer hits)**.

3. **Timeouts & Pooler Configuration (Local Verified vs Cloud `UNVERIFIED`):**
   - Applied `ALTER FUNCTION ... SET lock_timeout = '3s' SET statement_timeout = '8s'` across all learner-facing `SECURITY DEFINER` functions in `public` and `bilimyol_private` (`'15s'` on admin bulk/save RPCs) and configured safe role-level defaults on `anon` (`'5s'` / `'3s'`), `authenticated` (`'8s'` / `'3s'`), and `service_role` (`'15s'` / `'5s'`).
   - Enabled `[db.pooler] enabled = true` (`port = 54329`, `pool_mode = "transaction"`, `default_pool_size = 20`, `max_client_conn = 100`) at `supabase/config.toml:45` for local Supabase parity. Hosted Supabase Cloud Supavisor Dashboard settings and managed `authenticator` role GUC overrides cannot be inspected without live Cloud credentials and remain explicitly recorded as **`UNVERIFIED`**.

---

### 2.4 `FIX-P2-26` (`SEC9-13`) — Owner-View `security_barrier`, `InitPlan` RLS Policies & Multi-Day / `NULL` Streak Decay

1. **`security_barrier = true` on All 4 Owner-Executed Views:**
   - Configured `public.admin_lessons`, `public.admin_questions`, `public.learner_lessons`, and `public.learner_generated_lessons` with `WITH (security_barrier = true, security_invoker = false)` (`reloptions` verified in `pg_class`), preventing user-supplied `WHERE` predicates/operators from being pushed down ahead of `(SELECT public.is_admin())`, `is_published = true`, or `is_fallback = false` filters (`public.learner_questions` intentionally remains `security_invoker = true`).

2. **`(SELECT auth.uid())` / `(SELECT public.is_admin())` `InitPlan` Wrapping Across All `24` Remaining Unwrapped RLS Policies:**
   - Wrapped bare `auth.uid()` and `public.is_admin()` calls across all `24` remaining unwrapped RLS policies in `public` in scalar subqueries `(SELECT auth.uid())` / `(SELECT public.is_admin())` (`0` unwrapped RLS policies remain in `pg_policies`).

3. **Multi-Day & `NULL` Stale `streak_days` Decay & `SET search_path TO ''` (`public.record_learning_activity` + Client Read-Time Decay):**
   - Hardened `public.record_learning_activity` with `SET search_path TO ''`, `SET lock_timeout TO '3s'`, `SET statement_timeout TO '8s'`, schema-qualified `public.*` references, and explicit gap decay: when `v_last IS NULL OR v_last < v_today - 1`, `v_streak` resets to `0` before incrementing to `1` for today's new activity (`v_last = v_today` keeps `v_streak`; `v_last = v_today - 1` increments `v_streak + 1`).
   - Added matching read-time stale-streak decay (`lastActivityDate < learningDate(1)` [`daysAgo = 1`, yesterday in `Asia/Tashkent`] `=> streakDays = 0`) in Web `SupabaseLearnerRepository.getProfile()` and Mobile `SupabaseLearnerRepository.getProfile()`.

---

### 2.5 `FIX-P2-30` (`PERF10-08`) — `award_xp` Partial Indexes, Single-Pass `complete_lesson`, Heartbeat `>= 60s` Streak Trigger & Duplicate Index Removal

1. **Partial Covering Indexes for `bilimyol_private.award_xp`:**
   - Added `idx_answer_attempts_user_question_correct` (`(user_id, question_id) WHERE is_correct = true`) and `idx_answer_attempts_user_course_lesson_correct` (`(user_id, course_id, lesson_id) WHERE is_correct = true`), converting `award_xp`'s first-time-correct `EXISTS` probe (`Q9`) into an `Index Only Scan` (**`1.530 ms` / `59` buffer hits -> `0.157 ms` / `2` buffer hits, `9.75×` faster, `-96.6%` buffer reads**).

2. **Single-Pass `public.complete_lesson`:**
   - Eliminated the second `bilimyol_private.math_progression(v_uid)` call on failed Math Mastery completion (`SELECT n.course_id, n.status INTO v_course, v_math_status` evaluated once) and replaced per-required-item correlated `answer_attempts` subqueries + separate alternate-exercise lookup on non-Math completion (`Q10`) with a single set-based `WITH latest_lesson_attempts AS (SELECT DISTINCT ON (aa.skill_id, aa.question_id) ...)` pass verification query (**`33.956 ms` / `1,259` hits -> `17.345 ms` / `1,220` hits, `1.96×` faster**).

3. **Unified `'learning:' || v_uid` Advisory Lock & `>= 60s` Daily Study Streak Trigger (`public.record_session_heartbeat`):**
   - Unified `public.record_session_heartbeat`'s transaction advisory lock key from `hashtextextended('heartbeat:' || v_uid::text, 0)` (`20261106143239:163`) to `hashtextextended('learning:' || v_uid::text, 0)` (matching `record_learning_activity` and `submit_answer_attempt` — verified under 8-worker / `80`-tx concurrent heartbeat + answer-attempt stress with `0` deadlocks and `0` errors).
   - Connected `public.record_session_heartbeat` to `public.record_learning_activity(v_today)` (`v_today := (v_now AT TIME ZONE 'Asia/Tashkent')::date`): when cumulative daily `active_seconds >= 60` and `NOT EXISTS (SELECT 1 FROM public.gamification_profiles gp WHERE gp.user_id = v_uid AND gp.last_activity_date = v_today AND gp.streak_days >= 1)`, `record_learning_activity(v_today)` fires idempotently once for the day, and Web `ActiveLearningTracker` / Mobile `SupabaseLearnerRepository.recordSessionHeartbeat` invalidate `cachedProfile` when streak state updates.

4. **Duplicate Index Removal:**
   - Dropped redundant `public.idx_daily_stats_user_date` while retaining the identical unique constraint index `daily_learning_stats_user_id_activity_date_key` on `(user_id, activity_date)`.

---

## 3. Before (`beb71ed`) vs After (`f7df2e3`) Empirical Performance & Query Plan Evidence

### 3.1 Complete 15-Query PostgreSQL `17.11` `EXPLAIN (ANALYZE, BUFFERS)` & Scan Delta Benchmark

Captured on disposable PostgreSQL `17.11` with an identical realistic synthetic dataset (`200` users, `40,010` `answer_attempts` incl. `2,501` on heavy user `0001` with `20` post-placement non-starter English spoiled-choice retries, `2,073` `questions`, `400` `generated_lessons`, `10,008` `placement_answers`, `4,983` `daily_learning_stats`, `4,000` `learning_sessions`). Raw machine outputs are preserved verbatim in [`docs/implementation/wave-5/w5-b4-db-perf-before.json`](./w5-b4-db-perf-before.json) (`42` migrations, `beb71ed`) and [`docs/implementation/wave-5/w5-b4-db-perf-after.json`](./w5-b4-db-perf-after.json) (`43` migrations, `f7df2e3`):

| Benchmark Metric / Query (`15 / 15` Benchmarked Queries Included) | Before (`beb71ed`, `42` migrations) | After (`f7df2e3`, `43` migrations) | Measured Improvement |
|---|---:|---:|---:|
| **Unindexed Foreign Keys (`public` + `bilimyol_private`)** | `36` | **`0`** | **`-36` (`100%` FK index coverage)** |
| **Placement Exam + Math & English Retry `submit_answer_attempt` `seq_scan` Delta (`questions` / `placement_attempts` / `lessons` / `answer_attempts` / `generated_lessons`)** | `13` / `8` / `2,501` / `0` / `0` (`2,522` `Seq Scan`s; `idx_scan`: `2,643` / `9` / `5,879` / `14,742` / `0`) | **`0` / `0` / `0` / `0` / `0` (`0` `Seq Scan`s; `idx_scan`: `220` / `16` / `33` / `28` / `0`)** | **`-100%` hot-path `Seq Scan`s; `-99.81%` `answer_attempts` & `-99.44%` `lessons` index scans** |
| **`Q1a` `SELECT id, course_id FROM public.learner_lessons`** | `15,486.458 ms` (`498,383` hits; `unlocked_math` forced) | **`0.749 ms` (`41` hits; `0` `InitPlan`s / function scans)** | **`20,676×` faster (`-99.992%` buffer hits)** |
| **`Q1b` `SELECT id, ..., is_locked FROM public.learner_lessons WHERE course_id = 'course_math_01'`** | `16,231.776 ms` (`498,330` hits) | **`44.379 ms` (`3,319` hits; `1` `InitPlan`, `loops=1`)** | **`365.8×` faster (`-99.33%` buffer hits)** |
| **`Q1c` `SELECT id, ..., steps, is_locked FROM public.learner_lessons WHERE course_id = 'course_eng_01'`** | `14,204.841 ms` (`498,759` hits; `unlocked_math` forced) | **`0.640 ms` (`32` hits; `1` `InitPlan`, `loops=0`)** | **`22,195×` faster (`-99.994%` buffer hits, `0` Math loops)** |
| **`Q2` `SELECT * FROM public.learner_lessons` (`59` published lessons)** | `13,082.430 ms` (`499,153` hits) | **`42.310 ms` (`3,353` hits; `1` `InitPlan`, `loops=1`)** | **`309.2×` faster (`-99.33%` buffer hits)** |
| **`Q3` `SELECT ... FROM public.learner_generated_lessons` (`400` rows)** | `81.012 ms` (`267` hits; recursive `sanitize_learner_content`) | **`1.058 ms` (`65` hits; pre-sanitized columns)** | **`76.6×` faster (`-75.7%` buffer hits)** |
| **`Q4` `SELECT public.get_math_progression()` (`2,501`-attempt user)** | `15,540.008 ms` (`498,829` hits) | **`43.268 ms` (`3,821` hits; `O(A)` `math_lesson_ever_mastered`)** | **`359.2×` faster (`-99.23%` buffer hits)** |
| **`Q5` `SELECT public.submit_answer_attempt(...)` (Math heavy user)** | `32,433.430 ms` (`1,026,849` hits; `2×` `math_progression`) | **`81.024 ms` (`4,304` hits; single-lesson check + single-pass recalc)** | **`400.3×` faster (`-99.58%` buffer hits)** |
| **`Q5b` `SELECT public.submit_answer_attempt(...)` (English `20` spoiled-choice retries)** | `13,374.910 ms` (`575,679` hits; `lessons` `Seq Scan`s + `O(N^2)` recalc) | **`88.419 ms` (`4,116` hits; `0` `lessons` `Seq Scan`s, `lessons_pkey`)** | **`151.3×` faster (`-99.29%` buffer hits)** |
| **`Q6` `SELECT public.advance_placement('course_eng_01', ..., true)`** | `63.889 ms` (`2,529` hits; `Seq Scan`s on `questions`) | **`35.975 ms` (`2,106` hits; single `locked_bank` + `0` `Seq Scan`s)** | **`1.78×` faster (`-16.7%` buffer hits, `0` `Seq Scan`s)** |
| **`Q7` `placement_question_bank` next-question lookup (`course_eng_01`)** | `7.045 ms` (`286` hits; `Seq Scan` on `questions`) | **`0.809 ms` (`22` hits; `idx_questions_active_placement`)** | **`8.71×` faster (`-92.3%` buffer hits)** |
| **`Q8` `answer_attempts` single-pass per-question skill recalc scan** | `3.618 ms` (`40` hits; `Bitmap Index Scan` + sort) | **`2.162 ms` (`41` hits; `Index Only Scan`, `0` heap fetches)** | **`1.67×` faster (`Index Only Scan`)** |
| **`Q9` `award_xp` first-time-correct `EXISTS` probe** | `1.530 ms` (`59` hits; `1,250+` user rows scanned) | **`0.157 ms` (`2` hits; `Index Only Scan`)** | **`9.75×` faster (`-96.6%` buffer hits)** |
| **`Q10` `SELECT public.complete_lesson('lesson_eng_starter', 'course_eng_01')`** | `33.956 ms` (`1,259` hits; per-skill `DISTINCT ON` loop) | **`17.345 ms` (`1,220` hits; single set-based `DISTINCT ON`)** | **`1.96×` faster (`-3.1%` buffer hits)** |
| **`Q11` `DELETE FROM auth.users` (`17` `ON DELETE CASCADE` FK triggers)** | `91.422 ms` (`58` hits; unindexed child FK scans) | **`34.071 ms` (`58` hits; `Index Scan` on all child FKs)** | **`2.68×` faster (`0` unindexed FK scans)** |
| **`Q12` `DELETE FROM public.questions` (`placement_answers` / `answer_attempts` FKs)** | `8.829 ms` (`8` hits; unindexed `question_id` FK scan) | **`2.445 ms` (`8` hits; `idx_placement_answers_question_id`)** | **`3.61×` faster (`0` unindexed FK scans)** |

### 3.2 Client & Edge Network RTT / Request Waterfall Measurements

Verified deterministically via instrumented Supabase/HTTP request spies in `src/__tests__/w5_b4_network_waterfall_and_contracts.test.ts` (`12/12`), `mobile/test/features/w5_b4_network_waterfall_and_parity_test.dart` (`7/7`), and `supabase/functions/yolchi-tutor/w5_b4_client_reuse_test.ts` (`1/1` primary-AI + multi-JWT header-verified flow):

| User / Edge Flow | Baseline (`W5-B3` `beb71ed`) | After (`W5-B4` `f7df2e3`) | Delta |
|---|---|---|---|
| **Web Online Non-Final Quiz Submit (Correct Answer)** | `8–12` requests (`submit_answer_attempt` + `auth.getUser` + `6–7` `getProfile` table `SELECT`s) | **`1` RPC (`submit_answer_attempt`; `0` `SELECT`s, `0` `auth.getUser`)** | **`-88%` to `-92%` network requests (`1` RTT)** |
| **Web Online Non-Final Quiz Submit (Wrong Answer)** | `9–13` requests (`submit_answer_attempt` + `get_mistake_feedback` + `getProfile` `SELECT`s) | **`2` RPCs (`submit_answer_attempt` + `get_mistake_feedback`; `0` `getProfile` `SELECT`s)** | **`0` profile reload waterfall** |
| **Flutter Online Non-Final Quiz Submit (Correct Answer)** | `17–24` HTTP requests (`submit_answer_attempt` + `loadProfile` + `loadRoadmap`) | **`1` HTTP POST (`submit_answer_attempt`; `0` `GET`s)** | **`-94%` to `-96%` HTTP requests (`1` RTT)** |
| **Web & Flutter Wrong Reinforcement Attempt (`completeReinforcement` / `submitReinforcement`)** | `7–14` HTTP requests (`submit_answer_attempt` + `1–2×` `getProfile` + `roadmap_nodes` `GET`) | **`1` RPC (`submit_answer_attempt`; `0` `getProfile` `GET`s, `0` `roadmap_nodes` `GET`s when `baseNodes` loaded, store synced via `syncProfileSnapshot`)** | **`-86%` to `-93%` requests (`1` RTT)** |
| **Web & Flutter Correct Reinforcement Completion** | `13–15` HTTP requests (`2×` `getProfile()` bursts after RPCs) | **`2` RPCs + `1×` `getProfile()` synced directly into store/notifier (`0` duplicate `loadProfile()` burst)** | **`-40%` to `-47%` post-RPC requests** |
| **Flutter Formative AI Practice Step & Completion (`isFormativePractice`)** | `1–2×` `loadProfile()` + `loadRoadmap()` waterfalls on `0`-XP formative practice | **`1` `submit_ai_practice_attempt` RPC (`0` `getProfile()` / `0` `loadRoadmap()` waterfalls)** | **`-100%` profile/roadmap reload waterfalls** |
| **Web & Flutter `10` Consecutive Flashcard SRS Swipes (Hydrated)** | `70–90` ops (`10` `getProfile()` bursts + pre-reads + `10` upserts) | **`0` `SELECT`/`GET`s + `10` `learner_profiles` upserts (`1` write/swipe)** | **`-100%` `getProfile()` waterfalls** |
| **Web & Flutter `getProfile()` with `0` Completed Nodes or `520` Completed Lessons** | `1` fallback `roadmap_nodes` `GET` on `[]`, or `3` `.in('target_lesson_id', ...)` URL chunks (HTTP `414` risk) | **`0` `.in(...)` queries & `0` fallback `roadmap_nodes` `GET`s (`1` parallel `get_completed_roadmap_node_ids` RPC)** | **`0` URI length growth & `0` empty-array fallback RTTs** |
| **Web & Flutter `3` Concurrent `getProfile()` Callers (Same Mutation Epoch)** | `3` duplicate multi-query bursts (`18–21` queries) | **`1` coalesced in-flight `getProfile()` round-trip (invalidated cleanly on any mutation/logout)** | **`-66.7%` concurrent burst traffic, `0` stale/cross-user leaks** |
| **Edge `yolchi-tutor` (`diagnose_mistake` + `generate_lesson` across distinct JWTs)** | `4` `service` `createClient()` + `2` `learner` `createClient()` calls | **`1` reused stateless `service` client + `1` lazy per-JWT `learner` client (`0` on `diagnose_mistake`) + `1` batched `ai_practice_items.insert`** | **`-75%` `service` client init, `-50%` `learner` client init, `0` `N+1` writes** |

---

## 4. Changed Files (`35` Cumulative Code, Migration & Test Files Across `beb71ed..77d624e`; `32` Updated in `f7df2e3`, `5` Hardened in `77d624e`)

- **Database, Config & Edge (`5` files):**
  - `supabase/migrations/20261210000100_w5_b4_backend_database_and_query_perf.sql` *(Migration `#43`, strictly monotonic successor to `20261209000100`; updated in `f7df2e3`)*
  - `supabase/tests/w5_b4_backend_database_and_query_perf_regression.sql` *(updated in `f7df2e3`)*
  - `supabase/config.toml` *(added in `b00bb94`)*
  - `supabase/functions/yolchi-tutor/index.ts` *(updated in `f7df2e3`)*
  - `supabase/functions/yolchi-tutor/w5_b4_client_reuse_test.ts` *(updated in `f7df2e3`)*
- **Web (`16` files):**
  - `src/core/config/database.types.ts` *(updated in `f7df2e3`)*
  - `src/core/runtime/sessionReset.ts` *(updated in `f7df2e3`)*
  - `src/core/services/ActiveLearningTracker.ts` *(updated in `f7df2e3`)*
  - `src/domain/repositories/ILearnerRepository.ts` *(updated in `f7df2e3`)*
  - `src/domain/usecases/GetRoadmapUseCase.ts` *(updated in `f7df2e3`)*
  - `src/domain/usecases/SubmitLessonAnswerUseCase.ts` *(updated in `f7df2e3`)*
  - `src/domain/usecases/SubmitReinforcementUseCase.ts` *(updated in `f7df2e3`)*
  - `src/data/repositories/SupabaseLearnerRepository.ts` *(updated in `f7df2e3`)*
  - `src/data/repositories/SupabaseCourseRepository.ts` *(updated in `b00bb94`)*
  - `src/data/repositories/SupabaseLessonRepository.ts` *(updated in `b00bb94`)*
  - `src/app/store/useLearnerStore.ts` *(updated in `f7df2e3`)*
  - `src/app/store/useRoadmapStore.ts` *(updated in `f7df2e3`)*
  - `src/app/store/lessonSubmissionRunner.ts` *(updated in `f7df2e3`)*
  - `src/features/roadmap/RoadmapView.tsx` *(updated in `f7df2e3`)*
  - `src/features/lesson/InteractiveLessonView.tsx` *(updated in `f7df2e3`)*
  - `src/__tests__/w5_b4_network_waterfall_and_contracts.test.ts` *(updated in `f7df2e3`)*
- **Flutter Mobile (`14` files):**
  - `mobile/lib/domain/repositories/i_learner_repository.dart` *(updated in `f7df2e3`)*
  - `mobile/lib/domain/personalization/route_engine.dart` *(updated in `f7df2e3`)*
  - `mobile/lib/domain/usecases/get_roadmap_use_case.dart` *(updated in `f7df2e3`)*
  - `mobile/lib/domain/usecases/submit_lesson_answer_use_case.dart` *(updated in `f7df2e3`)*
  - `mobile/lib/domain/usecases/submit_reinforcement_use_case.dart` *(updated in `f7df2e3`)*
  - `mobile/lib/data/repositories/supabase_learner_repository.dart` *(updated in `f7df2e3`)*
  - `mobile/lib/app/providers/course_providers.dart` *(updated in `f7df2e3`)*
  - `mobile/lib/app/providers/learner_providers.dart` *(updated in `f7df2e3`)*
  - `mobile/lib/app/providers/roadmap_providers.dart` *(updated in `f7df2e3`)*
  - `mobile/lib/app/providers/lesson_session_providers.dart` *(updated in `f7df2e3`)*
  - `mobile/lib/features/lesson/interactive_lesson_screen.dart` *(updated in `f7df2e3`)*
  - `mobile/lib/features/roadmap/roadmap_screen.dart` *(updated in `f7df2e3`)*
  - `mobile/lib/features/dashboard/dashboard_screen.dart` *(updated in `f7df2e3`)*
  - `mobile/test/features/w5_b4_network_waterfall_and_parity_test.dart` *(updated in `f7df2e3`)*

---

## 5. Full Post-Edit Verification Matrix (`77d624e`)

| Layer | Exact Command / Gate | Exit Code | Verified Result & Counts |
|---|---|---|---|
| **PostgreSQL `17.11` Fresh Install, Round 1->2 Upgrade, Idempotency, Rollback, `seed.sql` & Concurrency** | Disposable PG `17.11` (`cloud_default` + `legacy_grant`, `43` migrations + Round 1 `c3422a1` -> Round 2 `f7df2e3` `#43` upgrade + `2x` re-apply of `#43` + `24` `supabase/tests/*.sql` suites + transactional rollback + `seed.sql` + 8-worker/`80`-tx stress) | `0` | **`43/43` strictly monotonic migrations + Round 1->2 upgrade (`0` pruned indexes remaining) + `2x` idempotency + `24/24` SQL regression suites passed across BOTH postures (`48/48` runs) + rollback `PASS` + `seed.sql` `PASS` + 8-worker/`80`-tx concurrency (`deadlocks: 0`, `errors: 0`, `recordedAttempts: 40`, `recordedSessions: 4`) + `0` leftover `postgres` processes** |
| **Deno Edge Function** | `deno check --no-lock supabase/functions/yolchi-tutor/index.ts`, `deno test --no-lock --allow-env --allow-read supabase/functions/yolchi-tutor/` | `0` / `0` | `0` typecheck errors; **`47 passed | 0 failed`** across all `7` Edge test suites (incl. multi-JWT & `Authorization` header assertions in `w5_b4_client_reuse_test.ts`) |
| **Web Typecheck & Lint** | `npm run typecheck`, `npm run typecheck:tests`, `npm run lint` | `0` / `0` / `0` | `0` TS errors (`tsc -b` & `tsconfig.test.json`); `0` lint errors (`9` pre-existing Fast-Refresh warnings across `290` files) |
| **Web Full Vitest** | `npx vitest run --maxWorkers=4` | `0` | **`84/84` test files, `576/576` tests passed (`0` failed)**, incl. **`12/12`** `w5_b4_network_waterfall_and_contracts.test.ts`, **`7/7`** `EnglishTier5Hardening.test.tsx`, **`15/15`** `w4_b1`, & **`7/7`** `w4_b2` |
| **Web Production Build & Bundle Isolation** | `npm run build`, `npx vitest run src/__tests__/W0B2BundleAnswerKeyIsolation.test.ts` | `0` / `0` | `✓ built in 2.67s` (`0` errors, `0` `INEFFECTIVE_DYNAMIC_IMPORT` warnings); post-build `W0B2BundleAnswerKeyIsolation.test.ts` **`6/6` passed** |
| **Curricula & Media Validators** | `node scripts/validate-english-curriculum.mjs`, `python scripts/verify-english-media.py`, `node scripts/validate-all-curricula.mjs` | `0` / `0` / `0` | All English, Math, IT, Logic & media integrity gates passed |
| **Web Playwright E2E** | `npm run test:e2e` | `0` | **All Playwright E2E suites passed** (`product-tour`, `journey`, `pitch-chatbot`, `w5-b1`, `w5-b2`, `pilot-knowledge-map`, `w4-b2-auth-callback-switch` Scenarios A/B/C) |
| **Flutter Static Analysis** | `flutter analyze --no-pub --fatal-infos` | `0` | **`No issues found!`** |
| **Flutter Full Suite** | `flutter test --no-pub -j 4` | `0` | **`701` passed, `2` pre-existing env-gated skips (`test/integration/local_supabase_test.dart`), `0` failed**, incl. **`7/7`** `w5_b4_network_waterfall_and_parity_test.dart` |
| **Git, Secret & Lockfile Hygiene** | `git diff --check`, secret regex scan, `git status` across all worktrees | `0` | `0` whitespace errors, `0` leaked secrets, `0` historical migration or existing test edits, `package-lock.json` & `mobile/pubspec.lock` untouched |

---

## 6. Section 6 Independent Review Audit Trail (External Round 2 Re-Review Status: `PENDING_ROUND_2_RE_REVIEW`)

Per Section 6 of the `W5-B4` specification (*"Reviewer xulosasini implementer o‘zicha `APPROVE` deb belgilamasin"*):

1. **Round 1 External 3-Reviewer Audit (`c3422a1` / `2acb284`):**
   - **Reviewer #1 — Independent Code Reviewer (`ccd72b37-a8e2-4265-8a00-695dba682f98`):** `REQUEST_CHANGES` (`0` Critical, `5` Major, `3` Minor)
   - **Reviewer #2 — Independent Database/Performance Reviewer (`222b24db-7b7e-4f3a-ad58-03a7df58d8d2`):** `REQUEST_CHANGES` (`0` Critical, `4` Major, `4` Minor)
   - **Reviewer #3 — Independent Adversarial Challenger (`cd6a27b3-58e9-4665-a3ab-fbfbc4c5aa8f`):** `REQUEST_CHANGES` (`1` Critical, `4` Major, `2` Minor)
2. **Round 2 Remediation (`f7df2e3` + `77d624e`) — All Critical, Major & Minor Findings Resolved with `RED -> GREEN` Tests:**
   - **`ADV-CRIT-01` / `DB-MAJ-03` / `CODE-MIN-01` / `ADV-MIN-01`:** Added monotonic `sessionEpoch` + `mutationEpoch` / `_cacheEpoch` + post-await session/user verification across `fetchProfileFromServer`, `updateProfile`, `recordFlashcardSrs`, `recordAnswerAttempt`, and all server mutations + `notifySessionHeartbeat` (`sessionReset.ts`), plus `writeRevision`/`_loadGeneration`-bumping `syncProfileSnapshot` on Web & Mobile stores.
   - **`DB-MAJ-01` / `DB-MIN-04`:** Removed `v_rec.is_correct AND` in `bilimyol_private.math_lesson_ever_mastered` so `4/5 = 80%` with the 5th item wrong records `ever_mastered = true` and survives a Day-8 review slip (`4e` SQL regression test with chronological `created_at - interval '8 days'`).
   - **`DB-MAJ-02` / `ADV-MAJ-03` / `DB-MIN-01..03` / `ADV-MIN-02`:** Replaced 2-arg `is_choice_question` with 3-arg lesson-scoped `is_choice_question` (`0` `lessons` `Seq Scan`s on English retries, `Q5b`: `13,374.910 ms / 575,679 hits -> 88.419 ms / 4,116 hits`), rewrote `recalculate_course_skill_scores_for_user` to single-pass `GROUP BY question_id` over `idx_answer_attempts_user_course_skill_q_latest`, converted `compute_placement_skill_scores` (single-pass) & `evaluate_english_placement_cefr` to `CROSS JOIN LATERAL` PK probes, pruned all 6 redundant Round 1 draft indexes via `DROP INDEX IF EXISTS`, combined `advance_placement` `locked_bank` scan, short-circuited `can_open_math_lesson`, eliminated double `math_progression` on wrong Math `submit_answer_attempt` (`Q5`: `32,433.430 ms -> 81.024 ms`), and added null/course-scoped guards in `unlocked_math_lesson_ids_arr`, `learner_lessons`, `get_completed_roadmap_node_ids`, and `record_learning_activity`.
   - **`CODE-MAJ-03` / `ADV-MAJ-01`:** Returned `effective_attempt_count`, `streak_days`, and `last_activity_date` from `submit_answer_attempt` and synced `streakDays` (incl. Mobile brand-new user `0 -> 1`), `nextAttemptCount` (preserving post-placement `>= 2`), 2-arg `SkillScoringEngine.getMasteryLevel(score, nextAttemptCount)`, and `isWeakestFocus` across Web & Mobile delta paths.
   - **`CODE-MAJ-01` / `CODE-MAJ-02` / `CODE-MAJ-04` / `ADV-MAJ-02` / `CODE-MIN-02..03`:** Checked RPC success instead of `length > 0` on empty `[]` `get_completed_roadmap_node_ids()` (`0` fallback `roadmap_nodes` `GET`s) + Web `.eq('is_archived', false)`, eliminated duplicate reinforcement `loadProfile()` waterfalls (`baseNodes` reuse + `syncProfileSnapshot`), skipped `loadProfile`/`loadRoadmap` on Mobile `isFormativePractice`, added `syncRoadmapOnLessonExitIfNeeded()` on `/lesson` exit, parallelized Mobile `CourseStateNotifier._runInit`, added `unlocked_math_lesson_ids_arr` to `database.types.ts`, and added `detectSessionInUrl: false` + multi-JWT header tests on `yolchi-tutor`.
   - **`CODE-MAJ-05` / `DB-MAJ-04` / `ADV-MAJ-04`:** Replaced all non-canonical evidence IDs & filenames with canonical `EV-061`, `EV-063`, `EV-067`, `EV-069` and real migration `file:line` citations, included all `15/15` benchmarked queries (`Q1a`..`Q12` + `Q5b`) with complete `executionMs` and `sharedHitBlocks`, and aligned all prose descriptions 1:1 with shipped code.
3. **External 3-Reviewer Round 2 Verdict Status:** **`PENDING_ROUND_2_RE_REVIEW`** (awaiting external re-audit by Reviewer #1, Reviewer #2, and Reviewer #3; never self-approved).

---

## 7. Blocked, Unverified & Cumulative Ledger Summary

- **Blocked (`1 / 121`, unchanged from `W0-B4`):** `FIX-P0-26` remains **`BLOCKED — RELEASE SIGNING CREDENTIALS MISSING`**. Zero `W5-B4` findings were blocked.
- **Unverified (`UNVERIFIED`):**
  - Hosted Supabase Cloud Supavisor pooler Dashboard settings and managed `authenticator` / `postgrest` role GUC configuration (`[db.pooler]` in `supabase/config.toml:45` and `ALTER ROLE` / `ALTER FUNCTION` timeouts are verified locally on PostgreSQL `17.11` only).
  - Staging and production Supabase apply of migration `20261210000100_w5_b4_backend_database_and_query_perf.sql` and live Edge Function deployment of `supabase/functions/yolchi-tutor/index.ts`.
  - Live local Docker `supabase start` stack (`2` pre-existing env-gated skips in `mobile/test/integration/local_supabase_test.dart` and `npm run test:e2e:supabase`).
- **Recounted Canonical 121-Row Ledger:**
  - **`104 / 121 FIXED_LOCAL`** (`27 P0`, `52 P1`, `25 P2`, `0 P3`)
  - **`1 / 121 BLOCKED`** (`FIX-P0-26`)
  - **`16 / 121 OPEN`** (`0 P0`, `3 P1`, `5 P2`, `8 P3` — all assigned to Wave 6 `W6-B1`..`W6-B4`)
  - **`0 / 121 VERIFIED_STAGING`**, **`0 / 121 VERIFIED_PRODUCTION`**
  - Baseline composite score **`49.28 / 100` (`NO-GO`)** preserved unchanged.
