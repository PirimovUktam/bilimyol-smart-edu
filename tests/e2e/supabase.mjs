import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';

const localUrl = (key) => {
  const raw = process.env[key]?.trim();
  if (!raw) throw new Error(key + ' must point to a running disposable local test service.');
  let url;
  try {
    url = new URL(raw);
  } catch {
    // Do not echo raw input so malformed credentialed URLs never leak into CI logs.
    throw new Error(key + ' is not a valid URL.');
  }
  const match = /^http:\/\/(?:127\.0\.0\.1|localhost):(\d+)\/?$/.exec(raw);
  const port = match ? Number(match[1]) : Number.NaN;
  if (
    !match ||
    url.protocol !== 'http:' ||
    !['127.0.0.1', 'localhost'].includes(url.hostname) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    url.username ||
    url.password
  ) {
    throw new Error(key + ' must point to a disposable loopback service with an explicit port and no credentials.');
  }
  return url.origin;
};
const isPrivilegedSupabaseKey = (rawKey) => {
  const trimmed = rawKey.trim();
  if (!trimmed) return false;
  if (/^sb_secret_/i.test(trimmed) || /service_role/i.test(trimmed)) return true;
  const parts = trimmed.split('.');
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
    return typeof payload?.role === 'string' && payload.role.trim().toLowerCase() === 'service_role';
  } catch {
    return false;
  }
};
const app = localUrl('E2E_APP_URL');
const backend = localUrl('E2E_SUPABASE_URL');
const mail = localUrl('E2E_MAIL_URL');
const key = process.env.E2E_SUPABASE_ANON_KEY?.trim();
assert(key, 'A loopback Supabase anonymous key is required.');
assert(!isPrivilegedSupabaseKey(key), 'E2E_SUPABASE_ANON_KEY must not be a privileged sb_secret_ or service_role key.');
const api = () => createClient(backend, key, { auth: { autoRefreshToken: false, persistSession: false } });
const learner = () => ({ email: 'qa+' + randomUUID() + '@example.test', password: 'QA-' + randomUUID() });
const waitFor = (locator) => locator.waitFor({ state: 'visible', timeout: 15000 });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
await page.route('https://fonts.googleapis.com/**', (route) => route.abort());
await page.route('https://fonts.gstatic.com/**', (route) => route.abort());
const redactLogText = (raw) =>
  String(raw ?? '')
    .split('\n')[0]
    .replace(/((?:https?|wss?):\/\/)[^/\s"'?#]+@/gi, '$1<redacted>@')
    .replace(/\bBearer\s+\S+/gi, 'Bearer <redacted>')
    .replace(/\?[^\s"'#]+/g, '?<redacted>')
    .replace(/#[^\s"']+/g, '#<redacted>');
const errors = [];
const consoleErrors = [];
const failedRequests = [];
const unexpectedFailedRequests = [];
const expectedFailureScopes = [];
const placementRequests = [];
const diagnosisRequests = [];

async function allowExpectedBackendFailure(matcher, run) {
  expectedFailureScopes.push(matcher);
  try {
    return await run();
  } finally {
    const idx = expectedFailureScopes.lastIndexOf(matcher);
    if (idx !== -1) expectedFailureScopes.splice(idx, 1);
  }
}

page.on('pageerror', (error) => errors.push(error.name));
page.on('console', (message) => {
  if (message.type() === 'error') {
    consoleErrors.push(redactLogText(message.text()).slice(0, 240));
  }
});
page.on('response', (response) => {
  const url = new URL(response.url());
  if (url.origin === backend && response.status() >= 400) {
    const entry = `${url.pathname} ${response.status()}`;
    failedRequests.push(entry);
    const isExpected = expectedFailureScopes.some((matcher) => matcher(url.pathname, response.status()));
    if (!isExpected) {
      unexpectedFailedRequests.push(entry);
    }
  }
});
page.on('request', (request) => {
  if (new URL(request.url()).pathname.endsWith('/rpc/advance_placement')) placementRequests.push(request.method());
  if (new URL(request.url()).pathname.endsWith('/functions/v1/yolchi-tutor') &&
      request.method() === 'POST' && request.postDataJSON()?.action === 'diagnose_mistake') {
    diagnosisRequests.push(request);
  }
});
page.setDefaultTimeout(15000);
const click = (name, root = page) => root.getByRole('button', { name, exact: typeof name === 'string' }).click();
const heading = (name) => page.getByRole('heading', { name });
const nav = page.getByRole('navigation', { name: 'Asosiy navigatsiya' });
const main = page.getByRole('main');
const first = learner();
const second = learner();

async function switchSubject(name) {
  await click('Fanni almaştiriş');
  await waitFor(heading('Özingizga mos fanni tanlang'));
  await click(name, main);
}

async function signup(account) {
  await page.goto(app, { waitUntil: 'domcontentloaded' });
  const skipTourBtn = page.getByRole('button', { name: 'Ötkazib yuboriş', exact: true });
  const registerBtn = page.getByRole('button', { name: 'Röyxatdan ötiş', exact: true });
  // ProductTourView is lazy-loaded on first visit; race both entry CTAs before deciding.
  const entry = await Promise.race([
    skipTourBtn.waitFor({ state: 'visible', timeout: 15000 }).then(() => 'tour'),
    registerBtn.waitFor({ state: 'visible', timeout: 15000 }).then(() => 'welcome'),
  ]);
  if (entry === 'tour') {
    await skipTourBtn.click();
  }
  await click('Röyxatdan ötiş');
  await page.getByLabel('Ism', { exact: true }).fill('Sinovçi');
  await page.getByLabel('Familiya', { exact: true }).fill('Oquvchi');
  await page.getByLabel('Email manzilingiz', { exact: true }).fill(account.email);
  await page.getByLabel('Parol', { exact: true }).fill(account.password);
  await page.getByLabel('Parolni takrorlang', { exact: true }).fill(account.password);
  await click('Röyxatdan ötiş');
  await waitFor(page.getByRole('status'));
  await page.goto(await mailLink(account.email, 'signup'), { waitUntil: 'domcontentloaded' });
  await waitFor(heading('Özingizga mos fanni tanlang'));
}

async function login(account, password = account.password) {
  await page.getByLabel('Email manzilingiz', { exact: true }).fill(account.email);
  await page.getByLabel('Parol', { exact: true }).fill(password);
  await click('Kiriş');
}

async function mailLink(email, expectedType) {
  for (let retry = 0; retry < 30; retry++) {
    const index = await fetch(mail + '/api/v1/messages').then((response) => response.json());
    const messages = (index.messages ?? []).filter((item) =>
      item.To?.some((recipient) => recipient.Address === email)
    );
    for (const message of messages) {
      const { HTML, Text } = await fetch(mail + '/api/v1/message/' + message.ID).then((response) => response.json());
      const link = (HTML ?? '').match(/href="([^"]+\/auth\/v1\/verify[^"]+)"/)?.[1] ??
        (Text ?? '').match(/https?:\/\/[^\s<>]+\/auth\/v1\/verify[^\s<>]+/)?.[0];
      if (!link) continue;
      const url = new URL(link.replaceAll('&amp;', '&'));
      assert.equal(url.origin, backend, 'Auth verification link must stay on the disposable server.');
      if (!expectedType || url.searchParams.get('type') === expectedType) {
        return url.href;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error('Auth (' + (expectedType ?? 'any') + ') message did not reach the local mailbox.');
}

try {
  await signup(first);
  await waitFor(main.getByRole('button', { name: /Matematika fanini tanlaş/ }));
  await click('Boş sahifa', nav);
  await waitFor(heading(/Assalomu alaykum, Sinovçi/));
  assert.equal(await page.evaluate(() => localStorage.getItem('bilimyol_auth_session')), null);
  await waitFor(main.getByRole('button', { name: 'Fan tanlaş', exact: true }));
  console.log('PASS configured signup and authoritative profile');

  await switchSubject(/Ingliz tili fanini tanlaş/);
  await main.getByRole('radio', { name: /Dars bilan boşlaş/ }).check();
  await click('Birinçi darsni boşlaş', main);
  await waitFor(heading('Birinçi inglizça sözlar'));
  await waitFor(heading('Asosiy tuşunça'));
  assert.deepEqual(placementRequests, [], 'Starting from zero never opens a diagnostic session.');
  assert.equal(await main.getByRole('button', { name: 'Test', exact: true }).count(), 0);
  await click('Keyingi qadam', main);
  await waitFor(heading('Birga misol köramiz'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitFor(heading('Birga misol köramiz'));
  await click('Ta’lim yöliga qaytiş', main);
  await click('Boş sahifa', nav);
  await click('Davom etiş', main);
  await waitFor(heading('Birinçi inglizça sözlar'));
  await page.goto(app + '/?view=lesson&lessonId=lesson_math_starter', { waitUntil: 'domcontentloaded' });
  await waitFor(heading('Dars notöğri fanda'));
  assert.equal(await heading('Qöşiş va ayirişdan boşlaymiz').count(), 0);
  console.log('PASS configured beginner starts with English instruction, resumes after reload, and cannot open a foreign lesson');

  await click('Yöl xaritasiga qaytiş', main);
  await switchSubject(/Matematika fanini tanlaş/);
  await main.getByRole('radio', { name: /Mavzuni özim tanlayman/ }).check();
  await click('Ta’lim yölini oçiş', main);
  await waitFor(heading('Mening ta’lim yölim'));
  await click('Boş sahifa', nav);
  await click('Davom etiş', main);
  await waitFor(heading('Qöşiş va ayirişdan boşlaymiz'));
  await waitFor(heading('Asosiy tuşunça'));
  const goToFirstAssessment = async () => {
    await click('Keyingi qadam', main);
    await waitFor(heading('Birga maşq qilamiz'));
    await click('Keyingi qadam', main);
    await waitFor(heading(/Jami neçta tugma/));
  };
  await click('Keyingi qadam', main);
  await waitFor(heading('Birga misol köramiz'));
  await goToFirstAssessment();
  assert.equal(await main.getByText(/Töğri javob:/).count(), 0);
  await main.getByText('1', { exact: true }).click();
  await click(/Tekşiriş/i, main);
  // Per FIX-P0-28 (bilimyol_private.submit_answer_attempt; resolve_mistake_context
  // backs diagnose_mistake), the 1st wrong attempt on a math-pilot item withholds
  // correctOption and returns a guidance hint.
  await waitFor(main.getByText('Ishlangan misolni ko‘rib chiqing va qayta urinib ko‘ring.', { exact: true }));
  assert.equal(
    await main.getByText(/Töğri javob:/).count(),
    0,
    'First wrong math-pilot attempt must withhold the correct answer (anti-spoiler).',
  );
  assert.equal(diagnosisRequests.length, 0, 'Scoring does not depend on AI.');
  const isTutorResponse = (response) => {
    const url = new URL(response.url());
    return (
      url.origin === backend &&
      url.pathname.endsWith('/functions/v1/yolchi-tutor') &&
      response.request().method() === 'POST'
    );
  };
  const [diagnosisResponse] = await Promise.all([
    page.waitForResponse(isTutorResponse),
    click('Yölçi AI tahlili', main),
  ]);
  assert.equal(
    diagnosisResponse.status(),
    200,
    'Unconfigured diagnose_mistake must return HTTP 200 deterministic fallback.',
  );
  const diagnosisPanel = page.getByRole('dialog', { name: 'Yölçi bilan xato tahlili' });
  await waitFor(diagnosisPanel.getByText('Tayyor izoh', { exact: true }));
  assert.equal(diagnosisRequests.length, 1);
  await click('Yopiş', diagnosisPanel);
  await click('Işlangan misolga qaytiş', main);
  await waitFor(heading('Birga misol köramiz'));
  await goToFirstAssessment();
  const answer = async (text) => {
    await main.getByText(text, { exact: true }).click();
    await click(/Tekşiriş/i, main);
    await click('Keyingi savol', main);
  };
  await answer('7');
  await answer('5');
  await answer('6 toşga 2 toş qöşildi');
  await waitFor(heading('Qoidani eslang'));
  await click('Keyingi qadam', main);
  await answer('11 − 3');
  await answer('1');
  await click('Darsni yakunlaş', main);
  await waitFor(page.getByRole('heading', { name: /Dars.*yakunlandi/i }));
  await click('Ta’lim yöliga ötiş');
  await waitFor(heading('Teng guruhlar va köpaytiriş'));
  assert.equal(await main.locator('li').filter({ has: heading('Tenglamalar') })
    .getByRole('button', { name: 'Darsni boşlaş' }).count(), 0);
  await click('Natijalar', nav);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitFor(main.getByText('28', { exact: true }).first());

  const owner = api();
  const ownerAuth = await owner.auth.signInWithPassword(first);
  assert(!ownerAuth.error && ownerAuth.data.user, 'Owner signs in through Auth.');
  const ownerId = ownerAuth.data.user.id;
  const plans = await owner.from('learner_profiles').select('course_levels').eq('user_id', ownerId).single();
  assert.deepEqual(plans.data?.course_levels, { course_eng_01: 'beginner', course_math_01: 'intermediate' });
  const completed = await owner.from('lesson_progress').select('lesson_id,status').eq('user_id', ownerId).single();
  assert.deepEqual(completed.data, { lesson_id: 'lesson_math_starter', status: 'completed' });
  const stats = await owner.from('gamification_profiles').select('xp').eq('user_id', ownerId).single();
  assert.equal(stats.data?.xp, 28);
  console.log('PASS math remediation, two checkpoints, first prerequisite unlock and persisted XP');

  await switchSubject(/Ingliz tili fanini tanlaş/);
  // Live non-MCQ rich English exercise submission (text_input in lesson_eng_starter)
  await click('Davom etiş', main);
  await waitFor(heading('Birinçi inglizça sözlar'));
  await waitFor(heading('Birga misol köramiz'));
  await click('Keyingi qadam', main);
  await waitFor(heading('Iboralarni eslab qolamiz'));
  await click('Keyingi qadam', main);
  await waitFor(heading('Örganganingizni sinab köring'));
  await main.getByRole('textbox', { name: /Javobingizni ingliz tilida yozing/ }).fill("I'm Sam");
  await click(/Tekşiriş/i, main);
  await waitFor(main.getByText('Töğri javob!', { exact: true }));
  const engCompleteDialog = page.getByRole('dialog', { name: /Dars.*yakunlandi/i });
  await waitFor(engCompleteDialog);
  await click('Ta’lim yöliga ötiş', engCompleteDialog);
  await engCompleteDialog.waitFor({ state: 'hidden', timeout: 15000 });
  const engAttempt = await owner
    .from('answer_attempts')
    .select('question_id,is_correct')
    .eq('user_id', ownerId)
    .eq('question_id', 'q_lesson_eng_starter_quiz')
    .order('created_at', { ascending: false })
    .limit(1)
    .single();
  assert.deepEqual(engAttempt.data, { question_id: 'q_lesson_eng_starter_quiz', is_correct: true });
  const engCompleted = await owner
    .from('lesson_progress')
    .select('lesson_id,status')
    .eq('user_id', ownerId)
    .eq('lesson_id', 'lesson_eng_starter')
    .single();
  assert.deepEqual(engCompleted.data, { lesson_id: 'lesson_eng_starter', status: 'completed' });
  console.log('PASS live rich English text_input grading and completion persisted');

  await click('Boş sahifa', nav);
  await click(/Ixtiyoriy diagnostika/, main);
  await waitFor(heading('Boşlanğiç diagnostika'));
  const step = (number) => main.getByText(number + ' / 8 savol', { exact: true });
  const option = () => main.getByRole('radio').first();
  await waitFor(step(1));
  await option().check();
  await click('Keyingi savol', main);
  await waitFor(step(2));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitFor(step(2));
  const unfinished = await owner.from('placement_attempts').select('id').eq('course_id', 'course_eng_01');
  assert.deepEqual(unfinished.data, []);
  assert.equal(await main.getByText('Javoblar tahlili').count(), 0);

  for (let number = 2; number <= 8; number++) {
    await waitFor(step(number));
    await option().check();
    if (number < 8) await click('Keyingi savol', main);
  }
  await click('Natijani köriş', main);
  const confirmation = page.getByRole('dialog', { name: 'Javoblarni topşirasizmi?' });
  await waitFor(confirmation);
  await click('Qaytiş', confirmation);
  await waitFor(step(8));
  await click('Natijani köriş', main);
  await click('Topşiriş', confirmation);
  await waitFor(heading('Diagnostika yakunlandi'));
  await waitFor(main.getByText(/CEFR daraja:\s*(Pre-A1|A1|A2|B1)/));
  await main.getByText('Javoblar tahlili', { exact: true }).click();
  await waitFor(main.getByText(/Siz belgilagan javob/).first());

  const roundHalfUp = (numerator, denominator) => {
    assert(denominator > 0, 'Denominator must be positive.');
    return Math.floor((2 * numerator + denominator) / (2 * denominator));
  };
  const placement = await owner.from('placement_attempts').select('id,score,weakest_skill_id').eq('course_id', 'course_eng_01').single();
  assert(placement.data?.weakest_skill_id);
  const answers = await owner.from('placement_answers').select('question_id,is_correct').eq('attempt_id', placement.data.id);
  assert.equal(answers.data?.length, 8);
  const placementProfile = await owner
    .from('learner_profiles')
    .select('placement_score_by_course,placement_skill_scores_by_course')
    .eq('user_id', ownerId)
    .single();
  assert.equal(placementProfile.data?.placement_score_by_course?.course_eng_01, placement.data.score);
  const placementSkillMap = placementProfile.data?.placement_skill_scores_by_course?.course_eng_01 ?? {};
  const placementSkillEntries = Object.entries(placementSkillMap);
  assert(placementSkillEntries.length >= 4, 'English placement must score all core skills.');
  let totalPlacementSkillAttempts = 0;
  let sumPlacementSkillScores = 0;
  for (const [, skillRecord] of placementSkillEntries) {
    assert(Number.isInteger(skillRecord?.score) && skillRecord.score >= 0 && skillRecord.score <= 100);
    totalPlacementSkillAttempts += Number(skillRecord?.attemptCount ?? 0);
    sumPlacementSkillScores += skillRecord.score;
  }
  assert.equal(totalPlacementSkillAttempts, 8);
  // Matches bilimyol_private.compute_placement_skill_scores overall average (round half away from zero).
  assert.equal(placement.data.score, roundHalfUp(sumPlacementSkillScores, placementSkillEntries.length));
  await click('Şaxsiy yölni köriş', main);
  await waitFor(heading('Mening ta’lim yölim'));
  console.log('PASS diagnostic resumes, grades once, reveals review after submission, and opens the roadmap');

  await click('Profil', page);
  await waitFor(heading('Profil'));
  const username = 'qa_' + randomUUID().replaceAll('-', '').slice(0, 12);
  const firstName = main.getByLabel('Ism', { exact: true });
  const lastName = main.getByLabel('Familiya', { exact: true });
  const usernameField = main.getByLabel('Foydalanuvçi nomi (ixtiyoriy)', { exact: true });
  await firstName.fill('Sinovçi Ali');
  await lastName.fill('Karimov');
  await usernameField.fill(username.toUpperCase());
  await click('Profilni saqlaş', main);
  await waitFor(main.getByText('Profil saqlandi.'));
  const savedIdentity = await owner.from('profiles').select('first_name,last_name,username').eq('id', ownerId).single();
  assert.deepEqual(savedIdentity.data, { first_name: 'Sinovçi Ali', last_name: 'Karimov', username });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitFor(usernameField);
  assert.equal(await firstName.inputValue(), 'Sinovçi Ali');
  assert.equal(await lastName.inputValue(), 'Karimov');
  assert.equal(await usernameField.inputValue(), username);
  await usernameField.fill('');
  await click('Profilni saqlaş', main);
  await waitFor(main.getByText('Profil saqlandi.'));
  const clearedIdentity = await owner.from('profiles').select('username').eq('id', ownerId).single();
  assert.equal(clearedIdentity.data?.username, null);
  console.log('PASS profile identity, normalized username, reload persistence, and optional removal');

  await page.getByLabel('Kunlik vaqt', { exact: true }).selectOption('30');
  await click('Sozlamalarni saqlaş', main);
  await waitFor(main.getByText('Örganiş sozlamalari saqlandi.'));
  const reminder = page.getByRole('checkbox', { name: 'Kunlik eslatmani körsatiş' });
  await reminder.click();
  await page.waitForFunction(() => {
    const input = document.querySelector('main input[type=checkbox]');
    return input && !input.checked && !input.disabled;
  });
  const prefs = await owner.from('learner_profiles').select('daily_minutes').eq('user_id', ownerId).single();
  assert.equal(prefs.data?.daily_minutes, 30);
  const reminders = await owner.from('user_preferences').select('notifications_enabled').eq('user_id', ownerId).single();
  assert.equal(reminders.data?.notifications_enabled, false);
  await click('Çiqiş', main);
  await waitFor(heading('Xuş kelibsiz!'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitFor(heading('Xuş kelibsiz!'));
  await allowExpectedBackendFailure(
    (pathname, status) => pathname.endsWith('/auth/v1/token') && status === 400,
    async () => {
      await Promise.all([
        page.waitForResponse((response) => {
          const url = new URL(response.url());
          return url.origin === backend && url.pathname.endsWith('/auth/v1/token') && response.status() === 400;
        }),
        login(first, 'Wrong-' + randomUUID()),
      ]);
      await waitFor(main.getByRole('alert').getByText('Email yoki parol xato.'));
    },
  );
  await waitFor(heading('Xuş kelibsiz!'));
  console.log('PASS preferences and logout persisted, and invalid credentials keep the welcome screen');

  await click('Unutdingizmi?');
  await page.getByLabel('Email manzilingiz', { exact: true }).fill(first.email);
  await click('Tiklaş havolasini yuboriş');
  await waitFor(page.getByText('Sörov qabul qilindi'));
  await page.goto(await mailLink(first.email, 'recovery'), { waitUntil: 'domcontentloaded' });
  const newPassword = 'QA-new-' + randomUUID();
  await page.getByLabel('Yangi parol', { exact: true }).fill(newPassword);
  await page.getByLabel('Parolni takrorlang', { exact: true }).fill(newPassword);
  await click('Parolni saqlaş');
  await waitFor(page.getByText('Parol yangilandi!'));
  await click('Kiriş sahifasiga qaytiş');
  await waitFor(heading('Xuş kelibsiz!'));
  await login(first, newPassword);
  await waitFor(heading(/Assalomu alaykum, Sinovçi/));
  console.log('PASS real recovery email, password update and login with the new password');

  await click('Yölçi AI', nav);
  await waitFor(heading('Yölçi AI'));
  await page.getByRole('textbox', { name: 'Yölçi AI ga savol yozing' }).fill('Çiziqli tenglama qanday yeçiladi?');
  await allowExpectedBackendFailure(
    (pathname, status) => pathname.endsWith('/functions/v1/yolchi-tutor') && status === 503,
    async () => {
      const [initialTutorResponse] = await Promise.all([
        page.waitForResponse(isTutorResponse),
        click('Savolni yuboriş', main),
      ]);
      assert.equal(
        initialTutorResponse.status(),
        503,
        'Unconfigured yolchi-tutor chat request must return HTTP 503.',
      );
      await waitFor(main.getByRole('button', { name: 'Qayta uriniş' }));
      const [retryTutorResponse] = await Promise.all([
        page.waitForResponse(isTutorResponse),
        click('Qayta uriniş', main),
      ]);
      assert.equal(
        retryTutorResponse.status(),
        503,
        'Retried unconfigured yolchi-tutor chat request must return HTTP 503.',
      );
      await waitFor(main.getByRole('button', { name: 'Qayta uriniş' }));
    },
  );
  assert.equal(await main.getByText('Çiziqli tenglama qanday yeçiladi?', { exact: true }).count(), 1);
  console.log('PASS unavailable AI is retryable and does not invent a chat answer');

  const outsider = api();
  const outsiderAuth = await outsider.auth.signUp(second);
  assert(!outsiderAuth.error && outsiderAuth.data.user, 'Second disposable learner can sign up.');
  const confirmUrl = await mailLink(second.email, 'signup');
  const confirmRes = await fetch(confirmUrl, { redirect: 'manual' });
  assert(confirmRes.status >= 200 && confirmRes.status < 400, 'Second disposable learner confirms email.');
  const outsiderLogin = await outsider.auth.signInWithPassword(second);
  assert(!outsiderLogin.error && outsiderLogin.data.session, 'Second disposable learner signs in after confirmation.');
  const readOther = await outsider.from('lesson_progress').select('lesson_id').eq('user_id', ownerId);
  assert.deepEqual(readOther.data, []);
  const readPlacement = await outsider.from('placement_answers').select('id').eq('attempt_id', placement.data.id);
  assert.deepEqual(readPlacement.data, []);
  const oldGrader = await outsider.rpc('evaluate_placement_answer', {
    p_course_id: 'course_eng_01', p_question_id: 'q_live_eng_vocab_context', p_selected_index: 0,
  });
  assert.equal(oldGrader.error?.code, '42501');
  const admin = await outsider.from('admin_lessons').select('id');
  assert.deepEqual(admin.data, []);
  const gradeAsOther = await outsider.rpc('submit_answer_attempt', {
    p_user_id: ownerId, p_course_id: 'course_math_01', p_skill_id: 'skill_math_addition',
    p_lesson_id: 'lesson_math_starter', p_question_id: 'q_pilot_lesson_math_starter_1',
    p_selected_index: 0, p_selected_text: '7',
  });
  assert.equal(gradeAsOther.error?.code, '42501');
  const diagnosis = await outsider.functions.invoke('yolchi-tutor', { body: {
    action: 'diagnose_mistake', courseId: 'course_math_01', skillId: 'skill_math_addition',
    questionId: 'q_pilot_lesson_math_starter_1', correctOption: 'not evaluated',
  } });
  assert.equal(diagnosis.error?.context?.status, 403);
  console.log('PASS cross-user RLS, admin isolation, impersonated scoring and pre-answer AI diagnosis denied');

  const requireAdmin = process.env.E2E_REQUIRE_ADMIN === 'true';
  if (requireAdmin) {
    assert(
      process.env.E2E_ADMIN_EMAIL && process.env.E2E_ADMIN_PASSWORD,
      'E2E_REQUIRE_ADMIN=true requires E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD (Admin CMS E2E must not be skipped in CI).',
    );
  }
  if (process.env.E2E_ADMIN_EMAIL && process.env.E2E_ADMIN_PASSWORD) {
    const staff = { email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_ADMIN_PASSWORD };
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
    await page.goto(app + '/login', { waitUntil: 'domcontentloaded' });
    await login(staff);
    await waitFor(heading(/Administrator Konsoli/));
    await page.setViewportSize({ width: 390, height: 844 });
    await click(/Yangi Fan Qöşiş/i, main);
    const editor = page.getByRole('dialog', { name: 'Fan ma’lumotlari' });
    await waitFor(editor);
    const title = 'QA kursi ' + randomUUID().slice(0, 8);
    await editor.getByLabel('Fan nomi').fill(title);
    await editor.getByLabel('Tavsifi').fill('Mahalliy administrator sinovi.');
    await editor.getByLabel('Fan turi').selectOption('logic');
    await editor.getByLabel('Holat').selectOption('false');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await click('Saqlaş', editor);
    await waitFor(heading(title));

    const adminClient = api();
    const auth = await adminClient.auth.signInWithPassword(staff);
    assert(!auth.error);
    // Independently verify difficulty-weighted placement scoring (easy=0.75, medium=1.00, hard=1.25)
    // using admin_questions metadata while keeping placement questions hidden from learners via RLS.
    const placementMeta = await adminClient
      .from('admin_questions')
      .select('id,skill_id,difficulty')
      .eq('course_id', 'course_eng_01')
      .in('id', answers.data.map(({ question_id }) => question_id));
    assert.equal(placementMeta.data?.length, 8);
    const metaById = new Map(placementMeta.data.map((row) => [row.id, row]));
    const weightBuckets = new Map();
    for (const answer of answers.data) {
      const qMeta = metaById.get(answer.question_id);
      assert(qMeta, `Missing question metadata for placement answer ${answer.question_id}.`);
      // Scale weights by 4 (easy=3, medium=4, hard=5) for exact integer rounding matching Postgres NUMERIC.
      const weight = qMeta.difficulty === 'easy' ? 3 : qMeta.difficulty === 'hard' ? 5 : 4;
      const bucket = weightBuckets.get(qMeta.skill_id) ?? { earned: 0, possible: 0 };
      bucket.earned += answer.is_correct ? weight : 0;
      bucket.possible += answer.is_correct ? weight : Math.min(weight, 4);
      weightBuckets.set(qMeta.skill_id, bucket);
    }
    assert.equal(weightBuckets.size, placementSkillEntries.length);
    let expectedSkillSum = 0;
    for (const [skillId, bucket] of weightBuckets.entries()) {
      const expectedSkillScore = Math.max(0, Math.min(100, roundHalfUp(bucket.earned * 100, bucket.possible)));
      assert.equal(placementSkillMap[skillId]?.score, expectedSkillScore);
      expectedSkillSum += expectedSkillScore;
    }
    assert.equal(placement.data.score, roundHalfUp(expectedSkillSum, weightBuckets.size));
    const course = await adminClient.from('courses').select('subject,is_active').eq('title', title).single();
    assert.deepEqual(course.data, { subject: 'logic', is_active: false });
    const invisible = await outsider.from('courses').select('id').eq('title', title);
    assert.deepEqual(invisible.data, []);
    const isBackendGet = (suffix) => (response) => {
      const url = new URL(response.url());
      return (
        url.origin === backend &&
        url.pathname.endsWith(suffix) &&
        response.request().method() === 'GET'
      );
    };
    const [lessonsResponse] = await Promise.all([
      page.waitForResponse(isBackendGet('/rest/v1/admin_lessons')),
      click('Darslar', main),
    ]);
    assert(
      lessonsResponse.status() < 400,
      `Admin CMS Darslar request failed with HTTP ${lessonsResponse.status()}.`,
    );
    await waitFor(main.getByRole('button', { name: 'Darslar', exact: true, pressed: true }));
    await waitFor(main.getByRole('button', { name: 'Yangi Dars Qöşiş', exact: true }));
    await main.locator('div[aria-busy="false"]').waitFor({ state: 'attached', timeout: 15000 });
    await main.getByRole('status').filter({ hasText: 'Yuklanmoqda…' }).waitFor({ state: 'hidden', timeout: 15000 });
    assert.equal(
      await main.getByText('Kontentni yuklab bölmadi. Qayta urinib köring.', { exact: true }).count(),
      0,
    );
    const [questionsResponse, skillOptionsResponse] = await Promise.all([
      page.waitForResponse(isBackendGet('/rest/v1/admin_questions')),
      page.waitForResponse(isBackendGet('/rest/v1/skills')),
      click('Test Savollari', main),
    ]);
    assert(
      questionsResponse.status() < 400,
      `Admin CMS Test Savollari request failed with HTTP ${questionsResponse.status()}.`,
    );
    assert(
      skillOptionsResponse.status() < 400,
      `Admin CMS skill options request failed with HTTP ${skillOptionsResponse.status()}.`,
    );
    await waitFor(main.getByRole('button', { name: 'Test Savollari', exact: true, pressed: true }));
    await waitFor(main.getByRole('button', { name: 'Yangi Savol Qöşiş', exact: true }));
    await main.locator('div[aria-busy="false"]').waitFor({ state: 'attached', timeout: 15000 });
    await main.getByRole('status').filter({ hasText: 'Yuklanmoqda…' }).waitFor({ state: 'hidden', timeout: 15000 });
    assert.equal(
      await main.getByText('Kontentni yuklab bölmadi. Qayta urinib köring.', { exact: true }).count(),
      0,
    );
    console.log('PASS authenticated CMS creates a real inactive course with its selected subject');
  }
  assert.deepEqual(
    unexpectedFailedRequests,
    [],
    `Unexpected backend >=400 responses: ${unexpectedFailedRequests.join(', ')}`,
  );
  assert.deepEqual(errors, [], 'No browser exceptions.');
} catch (error) {
  // Do not print request bodies, recovery URLs or auth tokens in test logs.
  const shotDir = process.env.QA_SCREENSHOT_DIR || 'artifacts/e2e/screenshots/supabase';
  try {
    await mkdir(shotDir, { recursive: true });
    await page.screenshot({ path: path.join(shotDir, 'supabase-journey-failure.png'), fullPage: true });
  } catch {
    /* Best-effort diagnostic artifact capture. */
  }
  const safeMessage = String(error?.message ?? '')
    .split('\n')[0]
    .replace(/((?:https?|wss?):\/\/)[^/\s"'?#]+@/gi, '$1<redacted>@')
    .replace(/\bBearer\s+\S+/gi, 'Bearer <redacted>')
    .replace(/\?[^\s"'#]+/g, '?<redacted>')
    .replace(/#[^\s"']+/g, '#<redacted>');
  const isSafeScalar = (value) =>
    typeof value === 'number' || typeof value === 'boolean' || value === null;
  const assertionDetail =
    error?.name === 'AssertionError' && isSafeScalar(error?.actual) && isSafeScalar(error?.expected)
      ? ` (actual=${String(error.actual)}, expected=${String(error.expected)})`
      : '';
  console.error('Configured journey failed:', error?.name ?? 'Error', `${safeMessage}${assertionDetail}`);
  console.error('Browser exceptions:', errors);
  console.error('Browser console errors:', consoleErrors);
  console.error('Current route:', new URL(page.url()).pathname);
  console.error('Visible route states:', (await main.locator('[role="status"], [role="alert"]').allTextContents()).map(redactLogText));
  console.error('Visible headings:', await main.getByRole('heading').allTextContents());
  console.error('Backend errors:', failedRequests);
  console.error('Unexpected backend errors:', unexpectedFailedRequests);
  process.exitCode = 1;
} finally {
  await browser.close();
}
