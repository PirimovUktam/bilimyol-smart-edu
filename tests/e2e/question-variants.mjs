import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const STAGING_REF = 'ncidqtwzykziwcgbeyaw';
const PROD_REF = 'jlqbenwojcgbloamfyis';
const STAGING_URL = process.env.STAGING_SUPABASE_URL || `https://${STAGING_REF}.supabase.co`;
const STAGING_ANON_KEY =
  process.env.STAGING_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5jaWRxdHd6eWt6aXdjZ2JleWF3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIyNDUyNjQsImV4cCI6MjEwNzgyMTI2NH0.ROVGWOB8mUIWSnWpxp9vzGj8iLplXUMPnxQiaqtkiAg';
const SUPABASE_CLI_JS =
  process.env.SUPABASE_CLI_JS ||
  'C:\\Users\\user\\AppData\\Roaming\\npm\\node_modules\\supabase\\dist\\supabase.js';

const args = new Set(process.argv.slice(2));
const runDemo = args.has('--demo') || (!args.has('--staging') && !args.has('--demo'));
const runStaging = args.has('--staging') || (!args.has('--staging') && !args.has('--demo'));

function runStagingSql(sql) {
  if (!STAGING_URL.includes(STAGING_REF) || STAGING_URL.includes(PROD_REF)) {
    throw new Error(`SAFETY ABORT: non-Staging URL ${STAGING_URL}`);
  }
  const tmpFile = path.join(os.tmpdir(), `bilimyol_e2e_${crypto.randomUUID()}.sql`);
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
      // ignore
    }
  }
}

async function readActiveQuestionSnapshot(page) {
  const main = page.getByRole('main');
  const qRoot = main.locator('[data-question-mode]').first();
  await qRoot.waitFor({ state: 'visible', timeout: 15000 });
  const text = (await qRoot.locator('h3').first().innerText()).trim();
  const options = await qRoot.locator('[data-option-index]').allInnerTexts();
  return { text, options: options.map((o) => o.trim()) };
}

async function pickWrongOptionAndSubmit(page, knownCorrectSubstrings = []) {
  const main = page.getByRole('main');
  const optionButtons = main.locator('[data-option-index]');
  const count = await optionButtons.count();
  assert.ok(count >= 2, `Expected >= 2 option buttons, found ${count}`);

  // Pick an option that does not match any known correct answer substring
  let chosenIdx = -1;
  for (let i = 0; i < count; i++) {
    const label = (await optionButtons.nth(i).innerText()).trim();
    const looksCorrect = knownCorrectSubstrings.some((sub) => label.includes(sub));
    if (!looksCorrect) {
      chosenIdx = i;
      break;
    }
  }
  assert.ok(chosenIdx >= 0, 'Could not pick a wrong option');
  await optionButtons.nth(chosenIdx).click();
  await main.getByRole('button', { name: /TEKŞIRIŞ|TEKSHIRISH|ПРОВЕРИТЬ/i }).click();

  // Wait for wrong feedback + Yo'lchi next-example hint + retry button
  await main.locator('[data-testid="yolchi-next-example-hint"]').waitFor({ state: 'visible', timeout: 15000 });
  const retryBtn = main.locator('[data-testid="retry-new-variant-btn"]');
  await retryBtn.waitFor({ state: 'visible', timeout: 15000 });
  return retryBtn;
}

async function completePhysicsLabStep(page) {
  const main = page.getByRole('main');
  const labSection = main.locator('[data-physics-lab]').first();
  await labSection.waitFor({ state: 'visible', timeout: 15000 });
  // Click any prediction, record 1 measurement, confirm conclusion
  await labSection.locator('[data-prediction-option]').first().click();
  await labSection.getByRole('button', { name: /O‘lchovni yozish|Ölçovni yoziş/i }).click();
  await labSection.getByRole('button', { name: /Tajriba xulosasini tasdiqlash|Tajriba xulosasini tasdiqlaş/i }).click();
  await labSection.getByText(/Tajriba yakunlandi/i).waitFor({ state: 'visible', timeout: 10000 });
}

async function waitForLessonReady(page) {
  const main = page.getByRole('main');
  await main
    .locator('[data-question-mode], [data-physics-lab], nav button, button:has-text("Keyingi qadam")')
    .first()
    .waitFor({ state: 'visible', timeout: 25000 });
}

async function selectCourseAndOpenLesson(page, baseUrl, subjectRegex, lessonId) {
  const main = page.getByRole('main');
  await main.getByRole('button', { name: subjectRegex }).click();
  // Wait for course selection to persist and transition to onboarding or roadmap/dashboard
  await page.waitForFunction(
    () => !window.location.search.includes('view=course-selection'),
    { timeout: 15000 },
  ).catch(() => {});
  await page.waitForTimeout(300);
  await page.goto(`${baseUrl}/?view=lesson&lessonId=${lessonId}`, { waitUntil: 'domcontentloaded' });
  await waitForLessonReady(page);
}

async function advanceToQuestionMatching(page, pattern, maxSteps = 20, intermediateAnswers = []) {
  const main = page.getByRole('main');
  await waitForLessonReady(page);
  for (let i = 0; i < maxSteps; i++) {
    const hasLab = await main.locator('[data-physics-lab]').first().isVisible().catch(() => false);
    if (hasLab) {
      const done = await main.getByText(/Tajriba yakunlandi/i).isVisible().catch(() => false);
      if (!done) await completePhysicsLabStep(page);
    }
    const qHeading = main.locator('[data-question-mode] h3').first();
    if (await qHeading.isVisible().catch(() => false)) {
      const txt = (await qHeading.innerText()).trim();
      if (pattern.test(txt)) return txt;
      const nextBtnNow = main.getByRole('button', { name: /Keyingi qadam|Keyingi savol/i }).first();
      if (!(await nextBtnNow.isVisible().catch(() => false))) {
        const opts = main.locator('[data-option-index]');
        const optCount = await opts.count();
        if (optCount > 0) {
          let picked = 0;
          for (let j = 0; j < optCount; j++) {
            const lbl = (await opts.nth(j).innerText()).trim();
            if (intermediateAnswers.some((ans) => lbl.includes(ans))) {
              picked = j;
              break;
            }
          }
          await opts.nth(picked).click();
          await main.getByRole('button', { name: /TEKŞIRIŞ|TEKSHIRISH|ПРОВЕРИТЬ/i }).click();
          await main.getByRole('button', { name: /Keyingi qadam|Keyingi savol/i }).first().waitFor({ state: 'visible', timeout: 10000 });
        }
      }
    }
    const nextBtn = main.getByRole('button', { name: /Keyingi qadam|Keyingi savol/i }).first();
    if (await nextBtn.isVisible().catch(() => false)) {
      await nextBtn.click();
      await page.waitForTimeout(200);
    } else {
      // Try step navigation tabs
      const tabs = main.locator('nav button');
      const tabCount = await tabs.count();
      const curIdx = await tabs.evaluateAll((els) => els.findIndex((el) => el.getAttribute('aria-current') === 'step'));
      if (curIdx >= 0 && curIdx + 1 < tabCount) {
        await tabs.nth(curIdx + 1).click();
        await page.waitForTimeout(200);
      } else {
        break;
      }
    }
  }
  throw new Error(`Did not reach question matching ${pattern}`);
}

async function runDemoSuite() {
  console.log('\n=== [E2E] DEMO MODE (Offline build) ===');
  let server = null;
  let baseUrl = process.env.BASE_URL || '';
  if (!baseUrl) {
    const port = Number(process.env.E2E_VARIANTS_DEMO_PORT ?? '5198');
    const prevUrl = process.env.VITE_SUPABASE_URL;
    const prevKey = process.env.VITE_SUPABASE_ANON_KEY;
    process.env.VITE_SUPABASE_URL = '';
    process.env.VITE_SUPABASE_ANON_KEY = '';
    const { build, preview } = await import('vite');
    const outDir = 'dist-e2e';
    await build({ mode: 'e2e-offline', build: { outDir } });
    server = await preview({
      mode: 'e2e-offline',
      build: { outDir },
      preview: { host: '127.0.0.1', port, strictPort: true },
    });
    if (prevUrl !== undefined) process.env.VITE_SUPABASE_URL = prevUrl;
    if (prevKey !== undefined) process.env.VITE_SUPABASE_ANON_KEY = prevKey;
    baseUrl = `http://127.0.0.1:${port}`;
  }

  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.setDefaultTimeout(15000);

  try {
    // Seed product tour completion so we go straight to Welcome -> Login -> Demo
    await context.addInitScript(() => {
      localStorage.setItem('bilimyol_product_tour_completed', 'true');
    });
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    const skipBtn = page.getByRole('button', { name: 'Ötkazib yuboriş' });
    if (await skipBtn.isVisible().catch(() => false)) await skipBtn.click();
    await page.getByRole('button', { name: 'Kiriş', exact: true }).first().click();
    await page.getByRole('button', { name: 'Namuna hisobi bilan kiriş' }).click();
    await page.getByRole('heading', { name: 'Özingizga mos fanni tanlang' }).waitFor({ state: 'visible' });

    // 1. MATH (Demo): lesson_math_functions_01 -> q_math_func_01_lesson (f(x) = 2x + 3, ans 11)
    await selectCourseAndOpenLesson(page, baseUrl, /Matematika fanini tanlaş/, 'lesson_math_functions_01');
    await advanceToQuestionMatching(page, /2x\s*\+\s*3/);
    const mathBefore = await readActiveQuestionSnapshot(page);
    const mathRetryBtn = await pickWrongOptionAndSubmit(page, ['11']);
    await mathRetryBtn.click();
    await page.waitForFunction(
      (prevText) => {
        const el = document.querySelector('[data-question-mode] h3');
        return el && el.textContent && el.textContent.trim() !== prevText;
      },
      mathBefore.text,
    );
    const mathAfter = await readActiveQuestionSnapshot(page);
    assert.notEqual(mathAfter.text, mathBefore.text, 'Demo Math variant must change question text');
    assert.notDeepEqual(mathAfter.options, mathBefore.options, 'Demo Math variant must change options');
    console.log(`[E2E Demo] Math PASS: "${mathBefore.text}" -> "${mathAfter.text}"`);

    // Refresh preserves active Math variant!
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForLessonReady(page);
    const mathAfterReload = await readActiveQuestionSnapshot(page);
    assert.equal(mathAfterReload.text, mathAfter.text, 'Demo Math active variant must survive page reload');
    console.log('[E2E Demo] Math Refresh PASS: active variant preserved across reload.');

    // 2. PHYSICS (Demo): lesson_phys_01_01 -> q_phys_01_01_02 (54 km/soat, 2 daqiqa -> 1800 m)
    await page.goto(`${baseUrl}/?view=course-selection`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Özingizga mos fanni tanlang' }).waitFor({ state: 'visible' });
    await selectCourseAndOpenLesson(page, baseUrl, /Fizika fanini tanlaş/, 'lesson_phys_01_01');
    await advanceToQuestionMatching(page, /54\s*km\/soat|km\/soat/i, 20, [
      '1,1125 kg',
      'metr (m), kilogramm (kg)',
    ]);
    const physBefore = await readActiveQuestionSnapshot(page);
    const physRetryBtn = await pickWrongOptionAndSubmit(page, ['1800 m', '1800']);
    await physRetryBtn.click();
    await page.waitForFunction(
      (prevText) => {
        const el = document.querySelector('[data-question-mode] h3');
        return el && el.textContent && el.textContent.trim() !== prevText;
      },
      physBefore.text,
    );
    const physAfter = await readActiveQuestionSnapshot(page);
    assert.notEqual(physAfter.text, physBefore.text, 'Demo Physics variant must change question text');
    console.log(`[E2E Demo] Physics PASS: "${physBefore.text.slice(0, 60)}..." -> "${physAfter.text.slice(0, 60)}..."`);

    // 3. ENGLISH POOL (Demo): lesson_eng_a1_u1_checkpoint -> q_eng_a1_u1_cp_main -> q_eng_a1_u1_cp_alt
    await page.goto(`${baseUrl}/?view=course-selection`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Özingizga mos fanni tanlang' }).waitFor({ state: 'visible' });
    await selectCourseAndOpenLesson(page, baseUrl, /Ingliz tili fanini tanlaş/, 'lesson_eng_a1_u1_checkpoint');
    await advanceToQuestionMatching(page, /14:00|Anvar/i, 8);
    const engBefore = await readActiveQuestionSnapshot(page);
    const engRetryBtn = await pickWrongOptionAndSubmit(page, [
      'Good afternoon, Miss Nilufar. My name is Anvar.',
      'Good afternoon',
    ]);
    await engRetryBtn.click();
    await page.waitForFunction(
      (prevText) => {
        const el = document.querySelector('[data-question-mode] h3');
        return el && el.textContent && el.textContent.trim() !== prevText;
      },
      engBefore.text,
    );
    const engAfter = await readActiveQuestionSnapshot(page);
    assert.notEqual(engAfter.text, engBefore.text, 'Demo English pool variant must change question text');
    console.log(`[E2E Demo] English Pool PASS: "${engBefore.text.slice(0, 55)}..." -> "${engAfter.text.slice(0, 55)}..."`);

    assert.deepEqual(pageErrors, [], `Demo mode had uncaught pageerrors: ${pageErrors.join('; ')}`);
  } finally {
    await browser.close();
    if (server) {
      server.httpServer.closeAllConnections?.();
      await new Promise((resolve) => server.httpServer.close(resolve));
    }
  }
}

async function runStagingSuite() {
  console.log('\n=== [E2E] STAGING MODE (Real Supabase ncidqtwzykziwcgbeyaw) ===');
  const fixtureId = crypto.randomUUID();
  const suffix = fixtureId.replace(/-/g, '').slice(0, 12);
  const email = `variant-e2e-${suffix}@example.invalid`;
  const password = `VarE2e!${suffix}2026`;
  const username = `vare2e_${suffix}`;
  const port = Number(process.env.E2E_VARIANTS_STAGING_PORT ?? '5197');
  const baseUrl = `http://127.0.0.1:${port}`;

  runStagingSql(`
    INSERT INTO auth.users (
      id, instance_id, aud, role, email, encrypted_password,
      email_confirmed_at, confirmation_token, recovery_token,
      email_change_token_new, email_change,
      created_at, updated_at, raw_app_meta_data, raw_user_meta_data
    ) VALUES (
      '${fixtureId}'::uuid,
      '00000000-0000-0000-0000-000000000000'::uuid,
      'authenticated', 'authenticated', '${email}',
      extensions.crypt('${password}', extensions.gen_salt('bf')),
      now(), '', '', '', '',
      now(), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"first_name":"Variant","last_name":"E2E"}'::jsonb
    );
    INSERT INTO auth.identities (
      id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    ) VALUES (
      gen_random_uuid(), '${fixtureId}'::uuid, '${fixtureId}',
      jsonb_build_object('sub', '${fixtureId}', 'email', '${email}'),
      'email', now(), now(), now()
    );
    INSERT INTO public.profiles (id, first_name, last_name, email, display_name, role, username, account_status)
    VALUES ('${fixtureId}'::uuid, 'Variant', 'E2E', '${email}', 'Variant E2E', 'student', '${username}', 'active')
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

  const prevUrl = process.env.VITE_SUPABASE_URL;
  const prevKey = process.env.VITE_SUPABASE_ANON_KEY;
  process.env.VITE_SUPABASE_URL = STAGING_URL;
  process.env.VITE_SUPABASE_ANON_KEY = STAGING_ANON_KEY;
  const { build, preview } = await import('vite');
  const outDir = 'dist-e2e';
  await build({ mode: 'e2e-staging', build: { outDir } });
  const server = await preview({
    mode: 'e2e-staging',
    build: { outDir },
    preview: { host: '127.0.0.1', port, strictPort: true },
  });
  if (prevUrl !== undefined) process.env.VITE_SUPABASE_URL = prevUrl;
  else delete process.env.VITE_SUPABASE_URL;
  if (prevKey !== undefined) process.env.VITE_SUPABASE_ANON_KEY = prevKey;
  else delete process.env.VITE_SUPABASE_ANON_KEY;

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    const variantRpcPayloads = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('response', async (res) => {
      if (res.url().includes('/rpc/issue_question_variant')) {
        try {
          variantRpcPayloads.push(await res.json());
        } catch {
          // ignore
        }
      }
    });
    page.setDefaultTimeout(20000);

    await context.addInitScript(() => {
      localStorage.setItem('bilimyol_product_tour_completed', 'true');
    });

    await page.goto(`${baseUrl}/login`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.getByLabel('Email manzilingiz', { exact: true }).waitFor({ state: 'visible', timeout: 30000 });
    await page.getByLabel('Email manzilingiz', { exact: true }).fill(email);
    await page.getByLabel('Parol', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Kiriş', exact: true }).click();
    await page.getByRole('heading', { name: 'Özingizga mos fanni tanlang' }).waitFor({ state: 'visible', timeout: 20000 });

    // 1. MATH (Staging): lesson_math_add_sub_01 -> q_pilot_lesson_math_add_sub_01_1 (38 + 24 = 62)
    await selectCourseAndOpenLesson(page, baseUrl, /Matematika fanini tanlaş/, 'lesson_math_add_sub_01');
    await advanceToQuestionMatching(page, /38\s*\+\s*24/);
    const mathBefore = await readActiveQuestionSnapshot(page);
    const mathRetryBtn = await pickWrongOptionAndSubmit(page, ['62']);
    await mathRetryBtn.click();
    await page.waitForFunction(
      (prevText) => {
        const el = document.querySelector('[data-question-mode] h3');
        return el && el.textContent && el.textContent.trim() !== prevText;
      },
      mathBefore.text,
    );
    const mathAfter = await readActiveQuestionSnapshot(page);
    assert.notEqual(mathAfter.text, mathBefore.text, 'Staging Math variant must change question text');
    assert.notDeepEqual(mathAfter.options, mathBefore.options, 'Staging Math variant must change options');
    assert.ok(variantRpcPayloads.length >= 1, 'Expected real /rpc/issue_question_variant network response');
    for (const p of variantRpcPayloads) {
      assert.equal(p?.question?.correctIndex, undefined, 'T10 Staging network: no correctIndex');
      assert.equal(p?.question?.correct_index, undefined, 'T10 Staging network: no correct_index');
      assert.equal(p?.question?.explanation, undefined, 'T10 Staging network: no explanation');
    }
    console.log(`[E2E Staging] Math PASS: "${mathBefore.text}" -> "${mathAfter.text}"`);

    // Refresh preserves active variant via get_lesson_variant_state RPC!
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForLessonReady(page);
    const mathAfterReload = await readActiveQuestionSnapshot(page);
    assert.equal(mathAfterReload.text, mathAfter.text, 'Staging Math active variant must persist after reload');
    console.log('[E2E Staging] Math Refresh PASS: active variant restored from Staging RPC.');

    // 2. PHYSICS (Staging): lesson_phys_01_01 -> q_phys_01_01_02
    await page.goto(`${baseUrl}/?view=course-selection`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Özingizga mos fanni tanlang' }).waitFor({ state: 'visible' });
    await selectCourseAndOpenLesson(page, baseUrl, /Fizika fanini tanlaş/, 'lesson_phys_01_01');
    await advanceToQuestionMatching(page, /54\s*km\/soat|km\/soat/i, 20, [
      '1,1125 kg',
      'metr (m), kilogramm (kg)',
    ]);
    const physBefore = await readActiveQuestionSnapshot(page);
    const physRetryBtn = await pickWrongOptionAndSubmit(page, ['1800 m', '1800']);
    await physRetryBtn.click();
    await page.waitForFunction(
      (prevText) => {
        const el = document.querySelector('[data-question-mode] h3');
        return el && el.textContent && el.textContent.trim() !== prevText;
      },
      physBefore.text,
    );
    const physAfter = await readActiveQuestionSnapshot(page);
    assert.notEqual(physAfter.text, physBefore.text, 'Staging Physics variant must change question text');
    console.log(`[E2E Staging] Physics PASS: "${physBefore.text.slice(0, 60)}..." -> "${physAfter.text.slice(0, 60)}..."`);

    assert.deepEqual(pageErrors, [], `Staging E2E had uncaught pageerrors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Staging E2E had console errors: ${consoleErrors.join('; ')}`);
  } finally {
    await browser.close();
    server.httpServer.closeAllConnections?.();
    await new Promise((resolve) => server.httpServer.close(resolve));
    runStagingSql(`
      DELETE FROM auth.users WHERE id = '${fixtureId}'::uuid;
      DELETE FROM public.questions WHERE is_variant = true AND id NOT IN (
        SELECT DISTINCT variant_question_id FROM bilimyol_private.question_variant_issues
      );
    `);
    console.log(`[E2E Staging] Cleaned up fixture user ${fixtureId}.`);
  }
}

if (runDemo) await runDemoSuite();
if (runStaging) await runStagingSuite();
console.log('\n[E2E question-variants] ALL SUITES PASSED.');
