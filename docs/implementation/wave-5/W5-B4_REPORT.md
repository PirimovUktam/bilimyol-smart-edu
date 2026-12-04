# BilimYo‘l Smart Edu — Wave 5 · Batch `W5-B4` Detailed Engineering Report

- **Repository:** `PirimovUktam/bilimyol-smart-edu`
- **Branch & Worktree:** `fix/wave-5-b4-backend-database-integrity` @ `C:\Users\user\.gemini\antigravity\worktrees\Bilimyol\fix_wave_5_b4_backend_database_integrity`
- **Starting Commit (`W5-B3` HEAD):** `beb71edc1bbe12ffab2ae6758c22f4daa569dbcd`
- **Implementation Commits:** `b00bb94` (`b00bb94178e9c25257091c661aa9f32c71f3da2e`; `24` files changed, `+4,289 / -113`) + independent skeptical review hardening `c3422a1` (`c3422a155fb24afe0949e4982980d5bde1664426`; `16` files changed, `+577 / -88`; separate documentation, benchmark JSON & ledger commit follows immediately)
- **Audit Baseline (`READ-ONLY`, untouched):** `5c22343b2246dedcee7866cd11931c48346cf65c` (`49.28 / 100`, `121` total findings)
- **Database Migrations & Lockfiles:** `43` migrations (`+1` forward-only idempotent migration `supabase/migrations/20261210000100_w5_b4_backend_database_and_query_perf.sql` + SQL regression suite `supabase/tests/w5_b4_backend_database_and_query_perf_regression.sql`; `42` historical migrations untouched); `package-lock.json` and `mobile/pubspec.lock` untouched (`0` new npm or pub packages)
- **Batch Scope (`5 / 5 FIXED_LOCAL`, `0` Blocked in Batch):** `FIX-P1-47`, `FIX-P1-50`, `FIX-P1-51`, `FIX-P2-26`, `FIX-P2-30`
- **Wave 5 Status:** **`22 / 22 FIXED_LOCAL`** (`W5-B1` `4/4` + `W5-B2` `7/7` + `W5-B3` `6/6` + `W5-B4` `5/5` — Wave 5 Local Remediation Complete; stops cleanly before Wave 6)

---

## 1. Canonical Scope Extraction (`8 / 8` Authoritative Audit Sources Verified)

All 5 findings were extracted verbatim from `C:\Users\user\.gemini\antigravity\worktrees\Bilimyol\global_ai_hackathon_jury\docs\hackathon-audit\` (`FINAL_FINDINGS_MATRIX.md`, `PRIORITIZED_FIXES.md`, `FINAL_RISK_REGISTER.md`, `DATABASE_ARCHITECTURE_AUDIT.md`, `DATABASE_RUNTIME_TESTS.md`, `PERFORMANCE_JURY.md`, `PERFORMANCE_RECOMMENDATIONS.md`, `EVIDENCE_INDEX.md`) before touching code. Zero findings were missing or ambiguous (`0` `BLOCKED — SOURCE FINDING NOT FOUND`), and `FIX-P2-26` / `FIX-P2-30` were explicitly confirmed from their canonical Stage 9 (`SEC9-13`) and Stage 10 (`PERF10-08`) entries rather than guessed from generic summaries.

| Finding ID | Canonical Stage ID & Severity | Canonical Title (`FINAL_FINDINGS_MATRIX.md` / `PRIORITIZED_FIXES.md`) | Evidence IDs & Canonical `file:line` | Ownership & Non-Overlap Boundary |
|---|---|---|---|---|
| **`FIX-P1-47`** | `SEC9-06` (`P1`, Stage 9 DB Security & Integrity) | `learner_lessons` `OFFSET 0` planner fence forces `245` inner query executions per catalogue `SELECT`; `25+` unindexed FKs (`17` `ON DELETE CASCADE` to `auth.users`); `math_progression:252` `min(created_at)` makes `review_due` un-clearable | `EV-DB-008`, `EV-DB-009`, `EV-DB-015`, `EV-DB-017` (`20260405000000_math_mastery_pilot.sql:252`, `20260407000000_production_remediation_rls_and_tutor.sql:464-480`) | Owns `public.learner_lessons` unlock evaluation pruning, `bilimyol_private.math_progression` `review_due` / `historical_mastery` fix, and **unified single-migration FK index coverage** (`36 -> 0` unindexed FKs) shared cleanly with `FIX-P1-51`. |
| **`FIX-P1-50`** | `PERF10-01` (`P1`, Stage 10 Performance) | Client & Edge network waterfalls: `9–12` Web / `15–17` Flutter sequential RTTs per quiz answer; `6–8` `getProfile()` calls per local flashcard swipe; `.in('target_lesson_id', completedLessonIds)` HTTP `414` URI cliff; repeated `createClient()` in `yolchi-tutor/index.ts` & `N+1` `questions.upsert` | `EV-PERF-001`, `EV-PERF-009` (`useLessonStore.ts` / `lessonSubmissionRunner.ts`, `SupabaseLearnerRepository.ts`, `providers.dart`, `supabase_learner_repository.dart`, `yolchi-tutor/index.ts`) | Owns Web & Flutter quiz-step, reinforcement, roadmap, & flashcard SRS RTT elimination, `public.get_completed_roadmap_node_ids()`, and Edge `createClient()` reuse. Preserves `W3-B1` (`FIX-P1-45`) batched `ai_practice_items.insert` (`0` `questions.upsert`) under explicit regression lock without double-counting `FIX-P1-45`. |
| **`FIX-P1-51`** | `PERF10-02` (`P1`, Stage 10 Performance) | PostgreSQL hot-path `Seq Scan`s in `submit_answer_attempt` & `advance_placement`; missing composite/partial query indexes; recursive `sanitize_learner_content` JSONB rebuild on every `learner_lessons` / `learner_generated_lessons` `SELECT`; missing RPC timeouts & local pooler config | `EV-PERF-002`, `EV-DB-008`, `EV-DB-009`, `EV-DB-016` (`20260402000000_server_side_grading_and_validation.sql`, `20260407000000_production_remediation_rls_and_tutor.sql`, `supabase/config.toml:34`) | Owns placement & skill-recalc `Seq Scan` / `O(N^2)` elimination, write-time `sanitized_*` columns + triggers + column-level `REVOKE`s on `lessons` & `generated_lessons`, `SECURITY DEFINER` + role `statement_timeout`/`lock_timeout`, and `[db.pooler]` in `supabase/config.toml` (Cloud Supavisor marked `UNVERIFIED`). |
| **`FIX-P2-26`** | `SEC9-13` (`P2`, Stage 9 DB Security & Integrity) | Missing `security_barrier = true` on owner-executed views (`admin_lessons`, `admin_questions`, `learner_lessons`, `learner_generated_lessons`); unwrapped `auth.uid()` / `public.is_admin()` per-row RLS policy calls without `(SELECT ...)` `InitPlan`; `record_learning_activity` fails to decay multi-day stale `streak_days` (`v_last < v_today - 1`) and lacks `SET search_path TO ''` | `EV-DB-005`, `EV-DB-010`, `EV-DB-015` (`20260402000000:57-97`, `20260322000000_gamification_and_analytics.sql:65-95`, RLS policy definitions across `public`) | Owns `security_barrier = true` across all 4 owner-executed views (`learner_questions` remains `security_invoker = true`), `(SELECT ...)` `InitPlan` wrapping across all `24` remaining unwrapped RLS policies (`0` unwrapped remain), and `streak_days` multi-day gap decay (`v_last < v_today - 1 -> 0` before new-day `+1`, plus read-time stale streak decay in Web & Mobile `getProfile()`). |
| **`FIX-P2-30`** | `PERF10-08` (`P2`, Stage 10 Performance) | Unindexed `award_xp` `EXISTS` checks on `answer_attempts`; `complete_lesson` invoking `math_progression` twice on failed Math completion and looping `N` per-skill `DISTINCT ON` queries on non-Math completion; `record_session_heartbeat` disconnected from `record_learning_activity` (`>= 60s` daily study threshold) & using mismatched advisory lock namespace vs `record_learning_activity`; duplicate `idx_daily_stats_user_date` index | `EV-PERF-002`, `EV-DB-009`, `EV-DB-015` (`20260402000000_server_side_grading_and_validation.sql`, `20260326000000_learning_time_analytics.sql:33, 60-150`) | Owns partial `award_xp` indexes, single-pass `public.complete_lesson`, unified `'learning:' || v_uid` advisory lock + `>= 60s` `record_learning_activity` trigger inside `public.record_session_heartbeat`, and `DROP INDEX IF EXISTS public.idx_daily_stats_user_date`. Does not touch `W4-B3` (`FIX-P1-03`) client heartbeat timer wiring. |

---

## 2. Detailed Engineering Remediations (`5 / 5 FIXED_LOCAL`, Commits `b00bb94` + `c3422a1`)

### 2.1 `FIX-P1-47` (`SEC9-06`) — `public.learner_lessons` Join-Pruning & `0`-Loop Non-Math `InitPlan`, `36 -> 0` Unindexed FKs & `math_progression` `review_due` / `O(A)` Historical Mastery Fix

1. **Join-Prunable, Non-Math `0`-Loop & Single-Evaluation `public.learner_lessons` (`supabase/migrations/20261210000100_w5_b4_backend_database_and_query_perf.sql`):**
   - Historical `W0` used `CROSS JOIN LATERAL (... OFFSET 0)`, executing `math_progression` once per row (`245` inner query executions). `W1-B2` replaced that with a `WITH unlocked_math AS MATERIALIZED (...)` CTE, which avoided per-row loops (`loops = 1`) **but still unconditionally evaluated `unlocked_math_lesson_ids()` even when callers did not project `is_locked` or queried non-Math courses** (e.g., `SupabaseCourseRepository.getAllCourses()` selecting `SELECT id, course_id FROM public.learner_lessons`, costing **`22,827.558 ms` and `1,571,905` buffer hits** on a heavy user!).
   - Added `public.unlocked_math_lesson_ids_arr()` (`TEXT[]`, `STABLE SECURITY DEFINER`, `SET search_path TO ''`, `SET lock_timeout TO '3s'`, `SET statement_timeout TO '8s'`, granted to `authenticated, service_role` only) and rewrote `public.learner_lessons` to join `LEFT JOIN LATERAL (SELECT (SELECT public.unlocked_math_lesson_ids_arr()) AS unlocked_ids WHERE l.course_id = 'course_math_01'::text LIMIT 1) mu ON true` with outer `CASE WHEN l.course_id = 'course_math_01'::text THEN ... ELSE ... END` branches on `steps`, `reinforcement_exercise`, `alternate_exercise`, and `is_locked`.
   - **Result:**
     - When `steps` / `is_locked` are omitted (`Q1a` `SELECT id, course_id FROM public.learner_lessons`), `LIMIT 1` proves uniqueness so PostgreSQL's `remove_useless_joins` prunes `mu` completely (**`0` `InitPlan`s, `0` function scans; `22,827.558 ms -> 0.903 ms`, `1,571,905 -> 48` buffer hits, `-99.997%` buffer reads**).
     - On non-Math courses even with `steps` and `is_locked` projected (`Q1c` `WHERE course_id = 'course_eng_01'`), `One-Time Filter: l.course_id = 'course_math_01'` short-circuits `InitPlan 1` to **`0` executed loops (`0.675 ms`, `31` buffer hits)**.
     - On Math (`Q1b`) and full cross-course `SELECT *` (`Q2`), all 4 lock-gated columns share a **single** uncorrelated `InitPlan 1` (`subPlans = 1`, `loops = 1`), cutting `Q1b` from **`26,204.366 ms` (`1,571,852` hits) to `92.057 ms` (`3,135` hits, `-99.8%` buffer hits)** and `Q2` from **`28,266.877 ms` (`1,572,823` hits) to `135.746 ms` (`3,175` hits, `-99.8%` buffer hits)**.
   - Updated `SupabaseCourseRepository.ts` and `SupabaseLessonRepository.ts` `requireAuthenticatedUser()` to reuse cached local `client.auth.getSession()` before falling back to `client.auth.getUser()`, avoiding redundant `/auth/v1/user` RTTs on read-only catalog/lesson fetches while PostgREST enforces JWT validity server-side.

2. **Single-Item Retrieval `review_due` Clearing & `O(A)` Single-Pass `historical_mastery` (`bilimyol_private.math_progression`):**
   - **Root Cause (`EV-DB-017`):** Line 252 previously computed `min(item.latest_at) FILTER (WHERE item.checkpoint = 'retrieval')` alongside an all-item `bool_and`, so answering a single retrieval check item correctly after `review_due` became `true` left `min(latest_at)` pinned to an older retrieval item (>7 days ago) and never cleared `review_due`. Furthermore, `historical_mastery` ran correlated prefix lateral subqueries over every historical attempt (`O(A^2)` per unmastered lesson, causing `26.1s` execution and `1.57M` buffer hits on `2,500` attempts).
   - **Fix:** Replaced `min(item.latest_at)` in `evidence` with `max(item.latest_at) FILTER (WHERE item.checkpoint = 'retrieval' AND item.latest_correct) AS last_retrieval` (while preserving `7d -> 14d -> 30d` `effective_review_interval` SRS progression and ensuring wrong single-item slips on `5/5 -> 4/5` nodes do not falsely clear `review_due`), and added `bilimyol_private.math_lesson_ever_mastered(...)` (`O(A_lesson)` chronological single-pass stream with early exit once `min_items`, `min_accuracy`, and `min_checkpoints` are simultaneously met), cutting `public.get_math_progression()` (`Q4`) from **`26,119.085 ms` (`1,572,364` hits) to `132.043 ms` (`3,635` hits, `-99.77%` buffer hits)**.

3. **Unified Foreign Key Index Coverage (`36 -> 0` Unindexed FKs Across `public` & `bilimyol_private`):**
   - Audited `pg_constraint` (`contype = 'f'`) against leading `indkey` prefixes across both `public` and `bilimyol_private`, identifying all `36` unindexed foreign keys (including `CASCADE` chains to `auth.users` and `W4-B2` composite `(course_id, skill_id)` FKs).
   - Added minimal leading-prefix B-tree indexes covering every remaining FK (`0` unindexed FKs remain, verified programmatically in `w5_b4_backend_database_and_query_perf_regression.sql`). On `DELETE FROM auth.users` (`Q11`), `placement_answers_attempt_id_fkey` (`7` cascade calls across `10,000` rows) dropped from **`6.062 ms` to `0.988 ms` (`6.1×` faster)** and `0` `Seq Scan`s occurred.

---

### 2.2 `FIX-P1-50` (`PERF10-01`) — Client & Edge Network Waterfall Remediation

1. **Non-Final Online Quiz Submission (`8–12` Web / `17–24` Flutter Requests -> `1` RPC, Single-Delta Idempotent Sync):**
   - Added idempotency-keyed `applyAnswerAttemptDelta(...)` on `ILearnerRepository` (Web `src/domain/repositories/ILearnerRepository.ts` & `SupabaseLearnerRepository.ts`) and `mixin LearnerProfileCacheCapable` (Mobile `mobile/lib/domain/repositories/i_learner_repository.dart` & `supabase_learner_repository.dart`) to patch cached `xp`, `level`, `streakDays`, `lastActivityDate` (`Asia/Tashkent`), and `skillScores[skillId]` (honoring `total_attempts`, `already_processed`, and `lastDeltaIdempotencyKey` so `attemptCount` increments once and never double-applies across repository + store/notifier layers, while completion/placement/recalc mutations invalidate `cachedProfile`).
   - Updated `SubmitLessonAnswerUseCase` (Web & Mobile), Web `src/app/store/lessonSubmissionRunner.ts`, and Mobile `mobile/lib/app/providers/lesson_session_providers.dart` + `learner_providers.dart` (`applyAnswerAttemptDelta`) so online non-final quiz steps execute **exactly `1` RPC (`submit_answer_attempt`)** on correct answers (`2` RPCs on wrong answers due to authoritative anti-spoiler `get_mistake_feedback`), with **`0` `getProfile()` bursts, `0` `loadRoadmap()` waterfalls, and `0` redundant `auth.getUser()` network calls** (`cachedUserId` from `getSession()` used for non-privileged profile reads while RPCs enforce server-side `auth.uid()`). Final-step `complete_lesson` and Math `requiresMastery` progression refreshes remain intact.

2. **Local Flashcard SRS Swipes (`6–9` Requests/Swipe -> `1` `learner_profiles.upsert` Write, `0` `GET`s):**
   - Updated Web `SupabaseLearnerRepository.recordFlashcardSrs` and Mobile `SupabaseLearnerRepository.recordFlashcardSrs` to read from `_cachedProfile` when hydrated (eliminating pre-write `SELECT flashcard_srs_by_course` and post-write `getProfile()` reload waterfalls) and update `_cachedProfile` in-place while preserving serialized write chaining (`srsWriteChain` / `_srsWriteChain`). Across `10` consecutive swipes on a hydrated session: **`0` remote `SELECT`/`GET` requests and `10` `learner_profiles` upserts**.

3. **HTTP `414` URI Cliff Elimination (`public.get_completed_roadmap_node_ids()`):**
   - Added `public.get_completed_roadmap_node_ids()` (`SQL STABLE SECURITY INVOKER`, `SET search_path TO ''`, granted to `authenticated` & `service_role`) joining `public.roadmap_nodes rn` and `public.lesson_progress lp` server-side (`lp.user_id = (SELECT auth.uid()) AND lp.status = 'completed' AND NOT COALESCE(rn.is_archived, false)`).
   - Wired `rpc('get_completed_roadmap_node_ids')` inside the initial `Promise.all` (Web `SupabaseLearnerRepository.ts`) and `Future.wait` (Mobile `supabase_learner_repository.dart`) of `getProfile()`, eliminating all `.in('target_lesson_id', ...)` / `.inFilter('target_lesson_id', ...)` URL query strings (even for learners with `520+` completed lessons) and removing an entire sequential round-trip from `getProfile()`.

4. **Concurrent `getProfile()` Coalescing, Parallel `GetRoadmapUseCase`, & Reinforcement / Lesson Init Deduplication:**
   - Added in-flight promise/future coalescing (`_inFlightProfile`) in Web & Mobile `SupabaseLearnerRepository.getProfile()` so concurrent callers share `1` network round-trip (`3` concurrent `getProfile()` calls -> `1` round-trip).
   - Parallelized `GetRoadmapUseCase` (`Promise.all` / `Future.wait` across `getProfile`, `getRoadmapByCourseId`, and `getSkillsByCourseId`), reused `cachedProfile` in `SubmitReinforcementUseCase` (eliminating pre-RPC `getProfile()` and patching `skillScores[weakSkillId]` locally on wrong attempts without a post-RPC `getProfile()` waterfall), reused `cachedProfile` in Mobile `CourseStateNotifier.init()`, and gated `roadmapStateNotifierProvider` refresh in Mobile `LessonSessionNotifier.startLesson` behind `lesson.requiresMastery`.

5. **Edge `yolchi-tutor/index.ts` Client Reuse & Batched `ai_practice_items` Lock:**
   - Replaced `7` per-call `createClient(supabaseUrl, serviceKey, ...)` allocations in `supabase/functions/yolchi-tutor/index.ts` with a module-scoped stateless `getServiceSupabaseClient(supabaseUrl, serviceKey)` singleton (configured with `auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }` and dynamic `global.fetch` delegation for Deno testability) and converted `learner` client creation to a lazy per-request `getLearnerClient()` getter (`0` learner clients created on `diagnose_mistake`; `1` per `generate_lesson` / `ask_tutor` request, strictly preserving per-JWT RLS isolation across concurrent users).
   - Locked `W3-B1`'s single batched `ai_practice_items.insert(rows)` (`0` `N+1` `questions.upsert` calls) with explicit assertions in `supabase/functions/yolchi-tutor/w5_b4_client_reuse_test.ts`.

---

### 2.3 `FIX-P1-51` (`PERF10-02`) — PostgreSQL Hot-Path `Seq Scan` Elimination, Write-Time Content Sanitization & Timeout/Pooler Hardening

1. **`0` Hot-Path `Seq Scan`s in `advance_placement` & `submit_answer_attempt` + `O(N)` Skill Recalculation:**
   - **Root Cause:** `next_placement_question` and `advance_placement` joined `public.questions q` against `jsonb_array_elements(...)`, whose default `100`-row planner estimate caused PostgreSQL to pick `Hash Join -> Seq Scan on questions` (`9` `Seq Scan`s per placement exam on `2,087` questions), while `placement_attempts` (`5` `Seq Scan`s) and `lessons` (`4` `Seq Scan`s) lacked targeted lookup indexes. Inside `submit_answer_attempt`, `recalculate_course_skill_scores_for_user` ran correlated `EXISTS` / scalar subqueries inside its `attempts` CTE (`O(N^2)` per skill) and invoked `is_choice_question` repeatedly per row.
   - **Fix:** Added partial covering indexes `idx_questions_active_placement`, `idx_questions_placement_lookup`, `idx_placement_attempts_user_course_completed`, `idx_answer_attempts_user_course_skill_q_latest`, and `idx_answer_attempts_user_course_skill_q_first`; rewrote `jsonb_array_elements` joins in `next_placement_question` and `advance_placement` to `CROSS JOIN LATERAL (SELECT ... FROM public.questions q WHERE q.id = ... LIMIT 1)` (`Index Scan` on `questions_pkey`); and rewrote `recalculate_course_skill_scores_for_user` to join `latest_per_q` (`DISTINCT ON (question_id) ... ORDER BY created_at DESC`) with `first_per_q` (`DISTINCT ON (question_id) ... ORDER BY created_at ASC`) + a single join to `public.questions`.
   - **Measured Result:** Across a full placement exam + `submit_answer_attempt`, `pg_stat_user_tables` `seq_scan` delta dropped from **`questions: 9, placement_attempts: 5, lessons: 4` (`18` total `Seq Scan`s) to `0` across all 5 hot tables**, `questions.idx_scan` dropped from `1,392` to `174` (`-87.5%`), and `submit_answer_attempt` (`Q5`, heavy user w/ `2,500` attempts) dropped from **`8,806` shared buffer hits to `5,323` buffer hits (`-39.6%` buffer reads)**.

2. **Write-Time `sanitized_*` JSONB Materialization (`0` Read-Time `sanitize_learner_content` Recursion & Tamper-Resistant Triggers):**
   - Added `sanitized_steps`, `sanitized_reinforcement_exercise`, and `sanitized_alternate_exercise` columns on `public.lessons` plus `sanitized_steps` and `sanitized_questions` on `public.generated_lessons`, maintained automatically by `BEFORE INSERT OR UPDATE` triggers (`trg_lessons_sync_sanitized_content`, `trg_generated_lessons_sync_sanitized_content` watching both raw and `sanitized_*` columns so direct `sanitized_*` updates cannot bypass sanitization) calling `public.sanitize_learner_content(...)` and backfilled for all existing rows.
   - Enforced strict column-level `REVOKE ALL (steps, reinforcement_exercise, alternate_exercise, sanitized_steps, sanitized_reinforcement_exercise, sanitized_alternate_exercise)` on `public.lessons` and `REVOKE ALL (sanitized_steps, sanitized_questions)` + table-level `REVOKE ALL` on `public.generated_lessons` from `PUBLIC`, `anon`, and `authenticated` so raw answer keys remain completely inaccessible to clients while owner-executed views `public.learner_lessons` and `public.learner_generated_lessons` project the pre-sanitized columns directly (`0` read-time PL/pgSQL recursion).
   - **Measured Result:** `SELECT ... FROM public.learner_generated_lessons` (`Q3`, `400` rows) dropped from **`81.963 ms` (`241` hits) to `3.471 ms` (`58` hits, `23.6×` faster, `-75.9%` buffer hits)**.

3. **Timeouts & Pooler Configuration (Local Verified vs Cloud `UNVERIFIED`):**
   - Applied `ALTER FUNCTION ... SET lock_timeout = '3s' SET statement_timeout = '8s'` across all learner-facing `SECURITY DEFINER` functions in `public` and `bilimyol_private` (`'15s'` on admin bulk/save RPCs) so `SECURITY DEFINER` calls cannot outlive caller timeouts or hang indefinitely on lock contention.
   - Configured safe role-level defaults on `anon` (`statement_timeout = '5s'`, `lock_timeout = '3s'`), `authenticated` (`'8s'` / `'3s'`), and `service_role` (`'15s'` / `'5s'`).
   - Enabled `[db.pooler] enabled = true` (`port = 54329`, `pool_mode = "transaction"`, `default_pool_size = 20`, `max_client_conn = 100`) in `supabase/config.toml` for local Supabase parity. Hosted Supabase Cloud Supavisor Dashboard settings and managed `authenticator` role GUC overrides cannot be inspected or mutated without live Cloud credentials and are explicitly recorded as **`UNVERIFIED`**.

---

### 2.4 `FIX-P2-26` (`SEC9-13`) — Owner-View `security_barrier`, `InitPlan` RLS Policies & Multi-Day Streak Decay

1. **`security_barrier = true` on All 4 Owner-Executed Views:**
   - Recreated/configured `public.admin_lessons`, `public.admin_questions`, `public.learner_lessons`, and `public.learner_generated_lessons` with `WITH (security_barrier = true, security_invoker = false)` (`reloptions` verified in `pg_class`), preventing leaky user-supplied `WHERE` predicates/operators from being pushed down ahead of `(SELECT public.is_admin())`, `is_published = true`, or `is_fallback = false` filters. (`public.learner_questions` intentionally remains `security_invoker = true`.)

2. **`(SELECT auth.uid())` / `(SELECT public.is_admin())` `InitPlan` Wrapping Across All `24` Remaining Unwrapped RLS Policies:**
   - Replaced bare `auth.uid()` and `public.is_admin()` invocations across all `24` remaining unwrapped RLS policies in `public` (`ai_recommendations`, `answer_attempts`, `courses`, `daily_activity`, `daily_learning_stats`, `gamification_events`, `gamification_profiles`, `learner_profiles`, `learner_skill_scores`, `learning_sessions`, `lesson_attempts`, `lesson_progress`, `lessons`, `placement_answers`, `placement_attempts`, `profiles`, `questions`, `reinforcement_attempts`, `roadmap_nodes`, `skills`, `user_preferences`) with scalar subqueries `(SELECT auth.uid())` / `(SELECT public.is_admin())` so PostgreSQL evaluates them once per query as an `InitPlan` instead of per scanned tuple (`0` unwrapped RLS policies remain in `pg_policies`).

3. **Multi-Day Stale `streak_days` Decay & `SET search_path TO ''` (`public.record_learning_activity` + Client Read-Time Decay):**
   - Hardened `public.record_learning_activity` with `SET search_path TO ''`, `SET lock_timeout TO '3s'`, `SET statement_timeout TO '8s'`, schema-qualified `public.*` references, and explicit gap decay: when `v_last < v_today - 1`, `v_streak` resets to `0` before incrementing to `1` for today's new activity (`v_last = v_today` keeps `v_streak`; `v_last = v_today - 1` increments `v_streak + 1`).
   - Added matching read-time stale-streak decay (`lastActivityDate < learningDate(-1) => streakDays = 0`) in Web `SupabaseLearnerRepository.getProfile()` and Mobile `SupabaseLearnerRepository.getProfile()` so users opening the app after a `>= 2`-day hiatus immediately see `0` instead of a stale multi-day streak before their next activity write.

---

### 2.5 `FIX-P2-30` (`PERF10-08`) — `award_xp` Partial Indexes, Single-Pass `complete_lesson`, Heartbeat `>= 60s` Streak Trigger & Duplicate Index Removal

1. **Partial Covering Indexes for `bilimyol_private.award_xp`:**
   - Added `idx_answer_attempts_user_question_correct` (`(user_id, question_id) WHERE is_correct = true AND question_id IS NOT NULL`) and `idx_answer_attempts_user_course_lesson_correct` (`(user_id, course_id, lesson_id) WHERE is_correct = true`), converting `award_xp`'s prior-correct `EXISTS` probe (`Q9`) into an `Index Only Scan` (**`1.345 ms` / `59` buffer hits -> `0.495 ms` / `3` buffer hits, `-94.9%` buffer reads**).

2. **Single-Pass `public.complete_lesson`:**
   - Eliminated the second `bilimyol_private.math_progression(v_uid)` call on failed Math Mastery completion (`SELECT * INTO v_math_row ... LIMIT 1` evaluated once and reused for both unlock/mastery checks and failure diagnostics) and replaced the `FOR v_skill_id IN SELECT DISTINCT ... LOOP` (`N` separate `DISTINCT ON` queries) on non-Math completion with a single set-based `DISTINCT ON (a.skill_id, a.question_id)` aggregation.

3. **Unified `'learning:' || v_uid` Advisory Lock & `>= 60s` Daily Study Streak Trigger (`public.record_session_heartbeat`):**
   - Unified `public.record_session_heartbeat`'s transaction advisory lock key from `hashtextextended(v_uid::text, 0)` to `hashtextextended('learning:' || v_uid::text, 0)` (matching `record_learning_activity` and `submit_answer_attempt` to prevent cross-RPC lock-order inversions under concurrent heartbeats + quiz submissions — verified under 8-worker / `80`-tx stress with `0` deadlocks).
   - Connected `public.record_session_heartbeat` to `public.record_learning_activity(CURRENT_DATE)`: when cumulative daily `active_seconds >= 60` (`1` active minute) and `gamification_profiles.last_activity_date IS DISTINCT FROM v_today` (after `v_prev_active < 60` threshold crossing or missing daily streak stamp), `record_learning_activity(CURRENT_DATE)` fires idempotently once for the day so active study/reading sessions maintain daily streaks without inflating XP.

4. **Duplicate Index Removal:**
   - Dropped redundant `public.idx_daily_stats_user_date` while retaining the identical unique constraint index `daily_learning_stats_user_id_activity_date_key` on `(user_id, activity_date)`, halving index maintenance amplification on every `30s` session heartbeat upsert.

---

## 3. Before (`beb71ed`) vs After (`b00bb94` + `c3422a1`) Empirical Performance & Query Plan Evidence

### 3.1 PostgreSQL `17.11` `EXPLAIN (ANALYZE, BUFFERS)` & Scan Delta Benchmark

Captured on disposable PostgreSQL `17.11` with an identical realistic synthetic dataset (`200` users, `40,010` `answer_attempts` incl. `2,501` on heavy user `0001`, `2,073` `questions`, `400` `generated_lessons`, `10,008` `placement_answers`, `4,983` `daily_learning_stats`, `4,000` `learning_sessions`). Raw machine outputs are preserved verbatim in [`docs/implementation/wave-5/w5-b4-db-perf-before.json`](./w5-b4-db-perf-before.json) (`42` migrations, `beb71ed`) and [`docs/implementation/wave-5/w5-b4-db-perf-after.json`](./w5-b4-db-perf-after.json) (`43` migrations, `c3422a1`):

| Benchmark Metric / Query | Before (`beb71ed`, `42` migrations) | After (`c3422a1`, `43` migrations) | Measured Improvement |
|---|---:|---:|---:|
| **Unindexed Foreign Keys (`public` + `bilimyol_private`)** | `36` | **`0`** | **`-36` (`100%` FK index coverage)** |
| **Full Placement Exam + `submit_answer_attempt` `seq_scan` Delta (`questions` / `placement_attempts` / `lessons`)** | `9` / `5` / `4` (`18` `Seq Scan`s; `questions.idx_scan = 1,392`) | **`0` / `0` / `0` (`0` `Seq Scan`s; `questions.idx_scan = 174`)** | **`-100%` hot-path `Seq Scan`s, `-87.5%` `questions` index scans** |
| **`Q1a` `SELECT id, course_id FROM public.learner_lessons`** | `22,827.558 ms` (`1,571,905` hits; `unlocked_math` forced) | **`0.903 ms` (`48` hits; `0` `InitPlan`s / function scans)** | **`25,280×` faster (`-99.997%` buffer hits)** |
| **`Q1b` `SELECT id, ..., is_locked FROM public.learner_lessons WHERE course_id = 'course_math_01'`** | `26,204.366 ms` (`1,571,852` hits) | **`92.057 ms` (`3,135` hits; `1` `InitPlan`, `loops=1`)** | **`284.7×` faster (`-99.80%` buffer hits)** |
| **`Q1c` `SELECT id, ..., steps, is_locked FROM public.learner_lessons WHERE course_id = 'course_eng_01'`** | `~26,200 ms` (`1,571,852+` hits; `unlocked_math` forced) | **`0.675 ms` (`31` hits; `1` `InitPlan`, `loops=0`)** | **`>38,000×` faster (`0` Math progression evaluations)** |
| **`Q2` `SELECT * FROM public.learner_lessons` (`59` published lessons)** | `28,266.877 ms` (`1,572,823` hits) | **`135.746 ms` (`3,175` hits; `1` `InitPlan`, `loops=1`)** | **`208.2×` faster (`-99.80%` buffer hits)** |
| **`Q3` `SELECT ... FROM public.learner_generated_lessons` (`400` rows)** | `81.963 ms` (`241` hits; recursive `sanitize_learner_content`) | **`3.471 ms` (`58` hits; pre-sanitized columns)** | **`23.6×` faster (`-75.9%` buffer hits)** |
| **`Q4` `SELECT public.get_math_progression()` (`2,500`-attempt user)** | `26,119.085 ms` (`1,572,364` hits) | **`132.043 ms` (`3,635` hits)** | **`197.8×` faster (`-99.77%` buffer hits)** |
| **`Q5` `SELECT public.submit_answer_attempt(...)` (`2,500`-attempt user)** | `214.452 ms` (`8,806` hits) | **`5,323` hits (`Index Only Scan` recalc)** | **`-39.6%` shared buffer hits (`0` `Seq Scan`s)** |
| **`Q8` `answer_attempts` `DISTINCT ON` skill recalc scan** | `2.097 ms` (`38` hits; `Bitmap Index Scan`) | **`37` hits (`Index Only Scan`)** | **`Index Only Scan` (`0` heap fetches)** |
| **`Q9` `award_xp` prior-correct `EXISTS` probe** | `1.345 ms` (`59` hits; `2,502` rows scanned) | **`0.495 ms` (`3` hits; `1`-row `Index Only Scan`)** | **`2.72×` faster (`-94.9%` buffer hits)** |
| **`Q11` `DELETE FROM auth.users` (`placement_answers_attempt_id_fkey`, `7` calls)** | `1` `Seq Scan` on `users` | **`58` hits (`0` `Seq Scan`s, `Index Scan` on all FKs)** | **`0` `Seq Scan`s across `17` `ON DELETE CASCADE` FKs** |

### 3.2 Client & Edge Network RTT / Request Waterfall Measurements

Verified deterministically via instrumented Supabase/HTTP request spies in `src/__tests__/w5_b4_network_waterfall_and_contracts.test.ts` (`7/7`), `mobile/test/features/w5_b4_network_waterfall_and_parity_test.dart` (`3/3`), and `supabase/functions/yolchi-tutor/w5_b4_client_reuse_test.ts` (`1/1` comprehensive primary-AI + multi-JWT flow):

| User / Edge Flow | Baseline (`W5-B3` `beb71ed`) | After (`W5-B4` `b00bb94`) | Delta |
|---|---|---|---|
| **Web Online Non-Final Quiz Submit (Correct Answer)** | `8–12` requests (`submit_answer_attempt` + `auth.getUser` + `6–7` `getProfile` table `SELECT`s) | **`1` RPC (`submit_answer_attempt`; `0` `SELECT`s, `0` `auth.getUser`)** | **`-88%` to `-92%` network requests (`1` RTT)** |
| **Web Online Non-Final Quiz Submit (Wrong Answer)** | `9–13` requests (`submit_answer_attempt` + `get_mistake_feedback` + `getProfile` `SELECT`s) | **`2` RPCs (`submit_answer_attempt` + `get_mistake_feedback`; `0` `getProfile` `SELECT`s)** | **`0` profile reload waterfall** |
| **Flutter Online Non-Final Quiz Submit (Correct Answer)** | `17–24` HTTP requests (`submit_answer_attempt` + `loadProfile` + `loadRoadmap`) | **`1` HTTP POST (`submit_answer_attempt`; `0` `GET`s)** | **`-94%` to `-96%` HTTP requests (`1` RTT)** |
| **Web `10` Consecutive Flashcard SRS Swipes (Hydrated)** | `10` `getProfile()` bursts (`60–70` `SELECT`s) + `10` upserts (`70–80` ops) | **`0` `SELECT`s + `10` `learner_profiles.upsert`s (`1` write/swipe)** | **`-100%` `getProfile()` waterfalls** |
| **Flutter `10` Consecutive Flashcard SRS Swipes (Hydrated)** | `10` pre-read `GET`s + `10` `getProfile()` bursts (`70` `GET`s) + `10` upserts (`90` HTTP reqs) | **`0` `GET`s + `10` `learner_profiles` `POST` upserts (`1` write/swipe)** | **`-88.9%` HTTP requests (`0` `GET`s)** |
| **Web & Flutter `getProfile()` with `520` Completed Lessons** | `3` sequential `.in('target_lesson_id', ...)` URL chunks (HTTP `414` risk at scale) | **`0` `.in(...)` queries (`1` parallel `get_completed_roadmap_node_ids` RPC)** | **`0` URI length growth (`O(1)` URL)** |
| **Web & Flutter `3` Concurrent `getProfile()` Callers** | `3` duplicate multi-query bursts (`18–21` queries) | **`1` coalesced in-flight `getProfile()` round-trip** | **`-66.7%` concurrent burst traffic** |
| **Edge `yolchi-tutor` (`diagnose_mistake` + `generate_lesson` w/ `3` AI items)** | `4` `service` `createClient()` + `2` `learner` `createClient()` calls | **`1` reused stateless `service` client + `1` lazy `learner` client (`0` on `diagnose_mistake`) + `1` batched `ai_practice_items.insert`** | **`-75%` `service` client init, `-50%` `learner` client init, `0` `N+1` writes** |

---

## 4. Changed Files (`24` Code, Migration & Test Files in Commit `b00bb94`)

- **Database & Edge (`5` files):**
  - `supabase/migrations/20261210000100_w5_b4_backend_database_and_query_perf.sql` *(Migration `#43`, strictly monotonic successor to `20261209000100`)*
  - `supabase/tests/w5_b4_backend_database_and_query_perf_regression.sql`
  - `supabase/config.toml`
  - `supabase/functions/yolchi-tutor/index.ts`
  - `supabase/functions/yolchi-tutor/w5_b4_client_reuse_test.ts`
- **Web (`10` files):**
  - `src/core/config/database.types.ts`
  - `src/domain/repositories/ILearnerRepository.ts`
  - `src/domain/usecases/GetRoadmapUseCase.ts`
  - `src/domain/usecases/SubmitLessonAnswerUseCase.ts`
  - `src/domain/usecases/SubmitReinforcementUseCase.ts`
  - `src/data/repositories/SupabaseLearnerRepository.ts`
  - `src/data/repositories/SupabaseCourseRepository.ts`
  - `src/data/repositories/SupabaseLessonRepository.ts`
  - `src/app/store/lessonSubmissionRunner.ts`
  - `src/__tests__/w5_b4_network_waterfall_and_contracts.test.ts`
- **Flutter Mobile (`9` files):**
  - `mobile/lib/domain/repositories/i_learner_repository.dart`
  - `mobile/lib/domain/usecases/get_roadmap_use_case.dart`
  - `mobile/lib/domain/usecases/submit_lesson_answer_use_case.dart`
  - `mobile/lib/domain/usecases/submit_reinforcement_use_case.dart`
  - `mobile/lib/data/repositories/supabase_learner_repository.dart`
  - `mobile/lib/app/providers/course_providers.dart`
  - `mobile/lib/app/providers/learner_providers.dart`
  - `mobile/lib/app/providers/lesson_session_providers.dart`
  - `mobile/test/features/w5_b4_network_waterfall_and_parity_test.dart`

---

## 5. Full Post-Edit Verification Matrix

| Layer | Exact Command / Gate | Exit Code | Verified Result & Counts |
|---|---|---|---|
| **PostgreSQL `17.11` Fresh Install, Idempotency, Rollback, `seed.sql` & Concurrency** | Disposable PG `17.11` (`cloud_default` + `legacy_grant`, `43` migrations + `2x` re-apply of `#43` + `24` `supabase/tests/*.sql` suites + transactional rollback + `seed.sql` + 8-worker/`80`-tx stress) | `0` | **`43/43` strictly monotonic migrations + `2x` idempotency + `24/24` SQL regression suites passed across BOTH postures (`48/48` runs) + rollback `PASS` + `seed.sql` `PASS` + 8-worker/`80`-tx concurrency (`deadlocks: 0`, `errors: 0`, `recordedAttempts: 40`, `recordedSessions: 4`) + `0` leftover `postgres` processes** |
| **Deno Edge Function** | `deno check --no-lock supabase/functions/yolchi-tutor/index.ts`, `deno test --no-lock --allow-env --allow-read supabase/functions/yolchi-tutor/` | `0` / `0` | `0` typecheck errors; **`47 passed | 0 failed`** across all `7` Edge test suites (incl. `w5_b4_client_reuse_test.ts`) |
| **Web Typecheck & Lint** | `npm run typecheck`, `npm run typecheck:tests`, `npm run lint` | `0` / `0` / `0` | `0` TS errors (`tsc -b` & `tsconfig.test.json`); `0` lint errors (`9` pre-existing Fast-Refresh warnings across `290` files) |
| **Web Full Vitest** | `npx vitest run --maxWorkers=4` | `0` | **`84/84` test files, `571/571` tests passed (`0` failed)**, incl. **`7/7`** `w5_b4_network_waterfall_and_contracts.test.ts` |
| **Web Production Build & Bundle Isolation** | `npm run build`, `npx vitest run src/__tests__/W0B2BundleAnswerKeyIsolation.test.ts` | `0` / `0` | `✓ built in 2.24s` (`2472` modules, `0` errors); post-build `W0B2BundleAnswerKeyIsolation.test.ts` **`6/6` passed** |
| **Curricula & Media Validators** | `node scripts/validate-english-curriculum.mjs`, `python scripts/verify-english-media.py`, `node scripts/validate-all-curricula.mjs` | `0` / `0` / `0` | All English, Math, IT, Logic & media integrity gates passed |
| **Web Playwright E2E** | `npm run test:e2e` | `0` | **All Playwright E2E suites passed** (`product-tour`, `journey`, `pitch-chatbot`, `w5-b1`, `w5-b2`, `pilot-knowledge-map`, `w4-b2-auth-callback-switch` Scenarios A/B/C) |
| **Flutter Static Analysis** | `flutter analyze --no-pub --fatal-infos` | `0` | **`No issues found!`** |
| **Flutter Full Suite** | `flutter test --no-pub -j 4` | `0` | **`697` passed, `2` pre-existing env-gated skips (`test/integration/local_supabase_test.dart`), `0` failed**, incl. **`3/3`** `w5_b4_network_waterfall_and_parity_test.dart` |
| **Git, Secret & Lockfile Hygiene** | `git diff --check`, secret regex scan, `git status` across all worktrees | `0` | `0` whitespace errors, `0` leaked secrets, `0` historical migration or existing test edits, `package-lock.json` & `mobile/pubspec.lock` untouched |

---

## 6. Review Status (Independent Skeptical Review Hardening `c3422a1` Applied; External 3-Track Sign-Off `PENDING_INDEPENDENT_REVIEW`)

Per Section 6 of the `W5-B4` specification (*"Reviewer xulosasini implementer o‘zicha `APPROVE` deb belgilamasin"*):

1. **Independent Skeptical Reviewer Pass (`c3422a1`):**
   - Identified, reproduced (`RED`), fixed, and re-verified (`GREEN`) 6 issues in `b00bb94`/`5ed7f36`: (a) `public.learner_lessons` `33×` `unlocked_math_lesson_ids()` loop on non-Math queries -> replaced with `LEFT JOIN LATERAL (SELECT (SELECT public.unlocked_math_lesson_ids_arr()) ... WHERE l.course_id = 'course_math_01' LIMIT 1)` (`0` loops / `0.675 ms` / `31` hits on English, `1` `InitPlan` on Math/`SELECT *`); (b) `O(A_lesson^2)` `historical_mastery` + missing `idx_answer_attempts_user_course_skill_q_first` -> replaced with `bilimyol_private.math_lesson_ever_mastered` (`24,273 -> 3,635` buffer hits) + covering ascending index; (c) double-application of `applyAnswerAttemptDelta` (`attemptCount` `+2`) & missing `cachedProfile` invalidation on Web & Flutter -> deduplicated per `idempotencyKey`, honored `totalAttempts`/`alreadyProcessed`, and invalidated `cachedProfile` on completion/placement/recalc mutations; (d) `sanitized_*` trigger bypass & missing `authenticated` column `REVOKE` on `generated_lessons` -> hardened triggers & column ACLs; (e) invalid Gemini mock schema in `w5_b4_client_reuse_test.ts` -> fixed to exercise primary `generated_lessons.insert` + batched `ai_practice_items.insert` + multi-JWT concurrency; and (f) aligned all report/ledger descriptions 1:1 with shipped code and `w5-b4-db-perf-after.json`.
2. **External 3-Reviewer Sign-Off (`Code Reviewer`, `Database/Performance Reviewer`, `Adversarial Challenger`):** **`PENDING_INDEPENDENT_REVIEW`** by separate independent review tracks if required by parent coordinator.

---

## 7. Blocked, Unverified & Cumulative Ledger Summary

- **Blocked (`1 / 121`, unchanged from `W0-B4`):** `FIX-P0-26` remains **`BLOCKED — RELEASE SIGNING CREDENTIALS MISSING`**. Zero `W5-B4` findings were blocked.
- **Unverified (`UNVERIFIED`):**
  - Hosted Supabase Cloud Supavisor pooler Dashboard settings and managed `authenticator` / `postgrest` role GUC configuration (`[db.pooler]` in `supabase/config.toml` and `ALTER ROLE` / `ALTER FUNCTION` timeouts are verified locally on PostgreSQL `17.11` only).
  - Staging and production Supabase apply of migration `20261210000100_w5_b4_backend_database_and_query_perf.sql` and live Edge Function deployment of `supabase/functions/yolchi-tutor/index.ts`.
  - Live local Docker `supabase start` stack (`2` pre-existing env-gated skips in `mobile/test/integration/local_supabase_test.dart` and `npm run test:e2e:supabase`).
- **Recounted Canonical 121-Row Ledger:**
  - **`104 / 121 FIXED_LOCAL`** (`27 P0`, `52 P1`, `25 P2`, `0 P3`)
  - **`1 / 121 BLOCKED`** (`FIX-P0-26`)
  - **`16 / 121 OPEN`** (`0 P0`, `3 P1`, `5 P2`, `8 P3` — all assigned to Wave 6 `W6-B1`..`W6-B4`)
  - **`0 / 121 VERIFIED_STAGING`**, **`0 / 121 VERIFIED_PRODUCTION`**
  - Baseline composite score **`49.28 / 100` (`NO-GO`)** preserved unchanged.
