import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const STAGING_REF = 'ncidqtwzykziwcgbeyaw';
const PROD_REF = 'jlqbenwojcgbloamfyis';
const STAGING_URL = process.env.STAGING_SUPABASE_URL || `https://${STAGING_REF}.supabase.co`;
const STAGING_ANON_KEY =
  process.env.STAGING_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5jaWRxdHd6eWt6aXdjZ2JleWF3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIyNDUyNjQsImV4cCI6MjEwNzgyMTI2NH0.ROVGWOB8mUIWSnWpxp9vzGj8iLplXUMPnxQiaqtkiAg';
const SUPABASE_CLI_JS =
  process.env.SUPABASE_CLI_JS ||
  'C:\\Users\\user\\AppData\\Roaming\\npm\\node_modules\\supabase\\dist\\supabase.js';

if (!STAGING_URL.includes(STAGING_REF) || STAGING_URL.includes(PROD_REF)) {
  throw new Error(`SAFETY ABORT: Refusing to run concurrency check against non-Staging URL: ${STAGING_URL}`);
}

function runStagingSql(sql) {
  const tmpFile = path.join(os.tmpdir(), `bilimyol_conc_${crypto.randomUUID()}.sql`);
  fs.writeFileSync(tmpFile, sql, 'utf8');
  try {
    const cleanEnv = { ...process.env };
    delete cleanEnv.SUPABASE_ACCESS_TOKEN;
    let lastErr;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        return execFileSync(
          process.execPath,
          [SUPABASE_CLI_JS, 'db', 'query', '--linked', '--project-ref', STAGING_REF, '-f', tmpFile],
          { env: cleanEnv, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
        );
      } catch (err) {
        lastErr = err;
        const msg = `${err?.stdout || ''}${err?.stderr || ''}${err?.message || ''}`;
        if (attempt < 3 && /Transport error|ECONNRESET|ETIMEDOUT|fetch failed/i.test(msg)) {
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000);
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
  } finally {
    try {
      fs.unlinkSync(tmpFile);
    } catch {
      // ignore temp cleanup failure
    }
  }
}

const fixtureId = crypto.randomUUID();
const suffix = fixtureId.replace(/-/g, '').slice(0, 12);
const email = `variant-qa-${suffix}@example.invalid`;
const password = `VarQa!${suffix}2026`;
const username = `varqa_${suffix}`;

async function main() {
  console.log(`[verify-variant-concurrency] Creating Staging fixture user ${email} (${fixtureId})...`);
  runStagingSql(`
    INSERT INTO auth.users (
      id, instance_id, aud, role, email, encrypted_password,
      email_confirmed_at, confirmation_token, recovery_token,
      email_change_token_new, email_change,
      created_at, updated_at, raw_app_meta_data, raw_user_meta_data
    ) VALUES (
      '${fixtureId}'::uuid,
      '00000000-0000-0000-0000-000000000000'::uuid,
      'authenticated',
      'authenticated',
      '${email}',
      extensions.crypt('${password}', extensions.gen_salt('bf')),
      now(), '', '', '', '',
      now(), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"first_name":"Variant","last_name":"Concurrency"}'::jsonb
    );

    INSERT INTO auth.identities (
      id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    ) VALUES (
      gen_random_uuid(),
      '${fixtureId}'::uuid,
      '${fixtureId}',
      jsonb_build_object('sub', '${fixtureId}', 'email', '${email}'),
      'email',
      now(), now(), now()
    );

    INSERT INTO public.profiles (id, first_name, last_name, email, display_name, role, username, account_status)
    VALUES ('${fixtureId}'::uuid, 'Variant', 'Concurrency', '${email}', 'Variant Concurrency', 'student', '${username}', 'active')
    ON CONFLICT (id) DO UPDATE SET account_status = 'active';

    WITH RECURSIVE prereq_chain AS (
      SELECT dep AS node_id
      FROM public.roadmap_nodes rn,
           LATERAL jsonb_array_elements_text(COALESCE(rn.prerequisites, '[]'::jsonb)) AS dep
      WHERE rn.id = 'node_math_add_sub' AND rn.course_id = 'course_math_01'
      UNION
      SELECT dep AS node_id
      FROM prereq_chain pc
      JOIN public.roadmap_nodes rn ON rn.id = pc.node_id AND rn.course_id = 'course_math_01',
           LATERAL jsonb_array_elements_text(COALESCE(rn.prerequisites, '[]'::jsonb)) AS dep
    )
    INSERT INTO public.answer_attempts (
      user_id, course_id, skill_id, lesson_id, question_id,
      selected_index, selected_answer, is_correct, idempotency_key
    )
    SELECT
      '${fixtureId}'::uuid, 'course_math_01', item.skill_id, item.lesson_id, item.question_id,
      0, 'fixture', true, 'fixture:' || item.question_id
    FROM prereq_chain pc
    JOIN public.roadmap_nodes rn ON rn.id = pc.node_id AND rn.course_id = 'course_math_01'
    JOIN bilimyol_private.math_pilot_items item ON item.lesson_id = rn.target_lesson_id
    ON CONFLICT DO NOTHING;
  `);

  const client = createClient(STAGING_URL, STAGING_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: signInData, error: signInErr } = await client.auth.signInWithPassword({
    email,
    password,
  });
  assert.ifError(signInErr);
  assert.equal(signInData.user?.id, fixtureId, 'Signed-in user ID must match Staging fixture');
  console.log('[verify-variant-concurrency] Signed in to Staging successfully.');

  // Fetch lesson_math_add_sub_01 via safe learner_lessons view and verify unlock
  const { data: lessonRow, error: lessonErr } = await client
    .from('learner_lessons')
    .select('id, course_id, skill_id, steps')
    .eq('id', 'lesson_math_add_sub_01')
    .single();
  assert.ifError(lessonErr);
  assert.ok(lessonRow, 'lesson_math_add_sub_01 must be readable');

  const targetStep = (lessonRow.steps || []).find(
    (s) => s?.interactiveQuestion?.id === 'q_pilot_lesson_math_add_sub_01_1',
  );
  assert.ok(targetStep?.interactiveQuestion, 'q_pilot_lesson_math_add_sub_01_1 must exist in lesson_math_add_sub_01');
  const q = targetStep.interactiveQuestion;
  assert.equal(q.correctIndex, undefined, 'learner_lessons must not leak correctIndex');

  // 38 + 24 = 62 -> pick an option != '62'
  const wrongIdx = q.options.findIndex((opt) => String(opt).trim() !== '62');
  assert.ok(wrongIdx >= 0, 'Must find a wrong option index');

  const { data: submitData, error: submitErr } = await client.rpc('submit_answer_attempt', {
    p_user_id: fixtureId,
    p_course_id: lessonRow.course_id,
    p_skill_id: lessonRow.skill_id,
    p_lesson_id: lessonRow.id,
    p_question_id: q.id,
    p_selected_index: wrongIdx,
    p_selected_text: q.options[wrongIdx],
    p_idempotency_key: `conc_wrong_${suffix}`,
  });
  assert.ifError(submitErr);
  assert.equal(submitData?.is_correct, false, 'Submitted wrong answer must be graded false');
  console.log('[verify-variant-concurrency] Wrong attempt recorded; firing 8 parallel same-key RPCs...');

  // Phase A: 8 parallel calls with the SAME request_key -> exactly 1 issue row
  const sharedKey = `conc_same_${suffix}`;
  const sameKeyResults = await Promise.all(
    Array.from({ length: 8 }, () =>
      client.rpc('issue_question_variant', {
        p_lesson_id: lessonRow.id,
        p_question_id: q.id,
        p_request_key: sharedKey,
      }),
    ),
  );

  const sameIssueIds = new Set();
  const sameVariantIds = new Set();
  for (const r of sameKeyResults) {
    assert.ifError(r.error);
    assert.equal(r.data?.status, 'issued');
    assert.equal(r.data?.question?.correctIndex, undefined, 'T10: issued variant must not leak correctIndex');
    assert.equal(r.data?.question?.correct_index, undefined, 'T10: issued variant must not leak correct_index');
    assert.equal(r.data?.question?.explanation, undefined, 'T10: issued variant must not leak explanation');
    sameIssueIds.add(r.data.variant.issueId);
    sameVariantIds.add(r.data.variant.variantQuestionId);
  }
  assert.equal(sameIssueIds.size, 1, `Expected 1 unique issueId across 8 same-key calls, got ${sameIssueIds.size}`);
  assert.equal(sameVariantIds.size, 1, `Expected 1 unique variantQuestionId, got ${sameVariantIds.size}`);
  const firstIssueId = [...sameIssueIds][0];
  const firstVariantId = [...sameVariantIds][0];
  console.log(`[verify-variant-concurrency] Phase A PASS: 8 parallel same-key calls -> 1 issue (${firstIssueId}, variant=${firstVariantId})`);

  // Phase B: 8 parallel calls with 8 DISTINCT request_keys while active -> still 1 active issue
  console.log('[verify-variant-concurrency] Firing 8 parallel distinct-key RPCs while variant active...');
  const distinctResults = await Promise.all(
    Array.from({ length: 8 }, (_, idx) =>
      client.rpc('issue_question_variant', {
        p_lesson_id: lessonRow.id,
        p_question_id: q.id,
        p_request_key: `conc_diff_${suffix}_${idx}`,
      }),
    ),
  );
  for (const r of distinctResults) {
    assert.ifError(r.error);
    assert.equal(r.data?.status, 'issued');
    assert.equal(r.data?.reused, true, 'Distinct keys while active must reuse active issue');
    assert.equal(r.data.variant.issueId, firstIssueId);
    assert.equal(r.data.variant.variantQuestionId, firstVariantId);
  }
  console.log('[verify-variant-concurrency] Phase B PASS: 8 parallel distinct-key calls -> reused same 1 active issue.');

  // Verify exact DB row counts via SQL
  const countOut = runStagingSql(`
    SELECT
      count(*) AS total_issues,
      count(*) FILTER (WHERE status = 'active') AS active_issues
    FROM bilimyol_private.question_variant_issues
    WHERE user_id = '${fixtureId}'::uuid;
  `);
  console.log('[verify-variant-concurrency] DB issue counts:', countOut.trim());
  assert.match(countOut, /"total_issues":\s*1\b|total_issues[\s|]+1/i, 'DB must hold exactly 1 total issue');
  assert.match(countOut, /"active_issues":\s*1\b|active_issues[\s|]+1/i, 'DB must hold exactly 1 active issue');
}

try {
  await main();
  console.log('[verify-variant-concurrency] ALL CHECKS PASSED.');
} finally {
  console.log(`[verify-variant-concurrency] Cleaning up Staging fixture ${fixtureId}...`);
  const cleanupOut = runStagingSql(`
    DELETE FROM auth.users WHERE id = '${fixtureId}'::uuid;
    DELETE FROM public.questions WHERE is_variant = true AND id NOT IN (
      SELECT DISTINCT variant_question_id FROM bilimyol_private.question_variant_issues
    );
    SELECT
      (SELECT count(*) FROM public.profiles) AS profiles_cnt,
      (SELECT count(*) FROM public.lesson_progress) AS lesson_progress_cnt,
      (SELECT count(*) FROM public.answer_attempts) AS answer_attempts_cnt,
      (SELECT count(*) FROM public.placement_attempts) AS placement_attempts_cnt,
      (SELECT count(*) FROM bilimyol_private.question_variant_issues) AS residual_issues_cnt,
      (SELECT count(*) FROM public.questions WHERE is_variant = true) AS residual_variant_rows_cnt;
  `);
  console.log('[verify-variant-concurrency] Post-cleanup Staging snapshot:\n' + cleanupOut.trim());
}
