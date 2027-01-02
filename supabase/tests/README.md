# Local persistence and access-control regressions

Run these SQL files **only on a disposable local Supabase database**, after all
migrations have been applied. Do not point the commands at production. Fixtures
use reserved test IDs and `example.invalid` emails; each script rolls back its
transaction. `ON_ERROR_STOP` is required so a failed assertion fails the check.

## Prerequisites

- Docker and Supabase CLI for the local Supabase stack.
- `psql` for plain PostgreSQL assertions; pgTAP is not required.
- `LOCAL_DB_URL` pointing to that disposable database, using a database owner
  connection able to insert Auth fixtures and `SET ROLE` for the API roles.

From the repository root, start the local stack and apply pending migrations:

```bash
supabase start
supabase migration up --local
supabase db lint --local --level error --fail-on error
psql "$LOCAL_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/profile_bootstrap_regression.sql
psql "$LOCAL_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/p1_persistence_regression.sql
psql "$LOCAL_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/retired_relationship_absence.sql
psql "$LOCAL_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/tutor_and_learning_activity_regression.sql
psql "$LOCAL_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/placement_sessions_regression.sql
psql "$LOCAL_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/math_mastery_pilot_regression.sql
```

If the database has already applied a different version of one of these
migrations, merely editing that migration does not update it. Rebuild a
**disposable** database from the complete migration chain before testing. A
non-disposable deployment needs a separately reviewed forward migration, not
an automatic reset.

## What is covered

- Signup trigger creates authoritative student, learner and gamification rows;
  privileged signup metadata cannot assign an administrator role.
- Existing profiles accept safe-column updates; conflict-ignore provisioning
  preserves identity; direct role and identity updates remain forbidden.
- Learner JSON is recursively sanitized; admin content is role-gated; read views
  are not a writable bypass. Catalogue, profile and settings reads have explicit
  API-role privileges rather than depending on default `GRANT ALL`.
- Placement validation, atomic persistence, idempotency, score read-back,
  fixed XP, reinforcement score preservation, lesson completion and derived
  learner-state access boundaries.
- Service-role question/generated-content access needed by Edge persistence,
  with client-derived writes and anonymous profile access still forbidden.
- Forward migration removes retired relationship/invitation tables and RPCs,
  narrows profiles to student/admin, and preserves learner heartbeat storage.
- Every `public.admin_*` and `public.teacher_*` `SECURITY DEFINER` RPC enforces
  server-side role/permission checks (`42501` for students and `anon`) via
  `supabase/tests/admin_rpc_authorization_regression.sql`.

## Intentional `SECURITY DEFINER` Anti-Cheat Views (`security_definer_view` Advisor)

Supabase Security Advisor flags four views in `public` (`learner_lessons`,
`learner_generated_lessons`, `admin_lessons`, `admin_questions`) because they
run without `security_invoker = true`. This is intentional and required by the
anti-cheat boundary:

- Direct `SELECT` on the underlying answer-bearing tables (`public.lessons`,
  `public.questions`, `public.generated_lessons`) is revoked from `anon` and
  `authenticated` so learners can never query `correct_index`, `acceptedAnswers`,
  or `explanation` directly through PostgREST.
- `learner_lessons` and `learner_generated_lessons` use `security_barrier = true`
  and pass every JSONB step/question payload through `public.sanitize_learner_content(...)`
  before returning rows to `authenticated` learners (`anon` has zero grants).
- `admin_lessons` and `admin_questions` use `security_barrier = true` and filter
  with `WHERE is_admin()` so non-admin callers always receive zero rows.
- Switching these views to `security_invoker = true` without granting table-level
  `SELECT` would break learner and admin reads, while granting direct table-level
  `SELECT` would expose every answer key. `admin_rpc_authorization_regression.sql`
  enforces these privilege and row-isolation invariants on every CI run.

Also verify the migration chain in both legacy-default-grant and default-revoked
environments when changing privileges. PostgreSQL-WASM can help verify SQL in
isolation, but Auth must be stubbed there: passing it does **not** prove real
Supabase Auth, PostgREST, Edge HTTP behavior, or concurrent transaction safety.

## Related application checks

```bash
npm test -- --run
npx tsc -p tsconfig.app.json --noEmit
npm run build
npm run lint
deno check supabase/functions/yolchi-tutor/index.ts
```

From `mobile/`:

```bash
flutter analyze
flutter test
```

The auth action tests use the real provider's public actions via server-side
rendering; startup effects and mounted browser auth-event races still need a
browser smoke check. Lesson-session tests use controlled asynchronous repository
boundaries to verify stale responses, completion prerequisites and retries.

## Haqiqiy mahalliy Auth va PostgREST sinovi

Ajratilgan Supabase muhitida barcha migratsiyalar va `supabase/seed/seed.sql` qo‘llangan bo‘lishi kerak. Sozlangan Vite ilovasi, Yo‘lchi Edge Function va Mailpit ishga tushiriladi. Mahalliy Auth sinov hisoblarini darhol tasdiqlashi va veb ilovaning `/reset-password` manziliga yo‘naltirishga ruxsat berishi kerak.

`E2E_APP_URL`, `E2E_SUPABASE_URL`, `E2E_SUPABASE_ANON_KEY` va `E2E_MAIL_URL` qiymatlarini belgilab, `npm run test:e2e:supabase` ni ishga tushiring. Skript ilova, API va pochta uchun faqat loopback HTTP manzillarini qabul qiladi. `E2E_ADMIN_EMAIL` va `E2E_ADMIN_PASSWORD` berilsa, mahalliy administrator orqali nofaol fan yaratish ham tekshiriladi.

Flutter uchun mahalliy `SUPABASE_URL` va `SUPABASE_ANON_KEY` bilan birga `BILIMYOL_RUN_LOCAL_INTEGRATION=true` hamda `BILIMYOL_LOCAL_MAILBOX` qiymatlarini vaqtinchalik JSON fayliga yozing. `mobile/` ichida quyidagi buyruqni ishlating.

```bash
flutter test --dart-define-from-file=/path/to/local-defines.json test/integration/local_supabase_test.dart
```

Har ikki sinov yangi `example.test` hisobidan foydalanadi. Kalit va mahalliy sinov sozlamalarini Git’ga qo‘shmang.

Flutter orqali haqiqiy Yo‘lchi javobini sinash uchun shu integratsiya faylini `BILIMYOL_RUN_LOCAL_AI_INTEGRATION=true` bilan ishlating. Mahalliy API manzili haqiqiy AI provayderiga ulangan Edge funksiyasini xizmat qilishi kerak. Provayder kaliti Edge funksiyasi muhitida saqlanadi. Flutter sozlamalariga faqat mahalliy Supabase ochiq kaliti beriladi.
