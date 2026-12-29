import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import { createClient } from '@supabase/supabase-js';

const localUrl = (key) => {
  if (!process.env[key]) throw new Error(key + ' must point to a running disposable local test service.');
  const url = new URL(process.env[key]);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(url.hostname) || url.username || url.password) {
    throw new Error(key + ' must point to a disposable loopback service.');
  }
  return url.origin;
};
const app = localUrl('E2E_APP_URL');
const backend = localUrl('E2E_SUPABASE_URL');
const mail = localUrl('E2E_MAIL_URL');
const key = process.env.E2E_SUPABASE_ANON_KEY;
assert(key, 'A loopback Supabase anonymous key is required.');
const api = () => createClient(backend, key, { auth: { autoRefreshToken: false, persistSession: false } });
const learner = () => ({ email: 'qa+' + randomUUID() + '@example.test', password: 'QA-' + randomUUID() });
const waitFor = (locator) => locator.waitFor({ state: 'visible', timeout: 15000 });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
await page.route('https://fonts.googleapis.com/**', (route) => route.abort());
await page.route('https://fonts.gstatic.com/**', (route) => route.abort());
const errors = [];
const consoleErrors = [];
const failedRequests = [];
const placementRequests = [];
const diagnosisRequests = [];
page.on('pageerror', (error) => errors.push(error.name));
page.on('console', (message) => {
  if (message.type() === 'error') {
    const line = message.text().split('\n')[0].slice(0, 240);
    consoleErrors.push(line);
  }
});
page.on('response', (response) => {
  const url = new URL(response.url());
  if (url.origin === backend && response.status() >= 400) {
    failedRequests.push(url.pathname + ' ' + response.status());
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
  if (await skipTourBtn.isVisible().catch(() => false)) {
    await skipTourBtn.click();
  }
  await click('Röyxatdan ötiş');
  await page.getByLabel('Ism', { exact: true }).fill('Sinovçi');
  await page.getByLabel('Familiya', { exact: true }).fill('Oquvchi');
  await page.getByLabel('Email manzilingiz', { exact: true }).fill(account.email);
  await page.getByLabel('Parol', { exact: true }).fill(account.password);
  await page.getByLabel('Parolni takrorlang', { exact: true }).fill(account.password);
  await click('Röyxatdan ötiş');
  await waitFor(heading('Özingizga mos fanni tanlang'));
}

async function login(account, password = account.password) {
  const emailInput = page.getByLabel('Email manzilingiz', { exact: true });
  const emailToggle = page.getByTestId('switch-email-login-btn');
  await Promise.race([
    emailInput.waitFor({ state: 'visible' }),
    emailToggle.waitFor({ state: 'visible' }),
  ]);
  if (await emailToggle.isVisible().catch(() => false)) {
    await emailToggle.click();
  }
  await emailInput.fill(account.email);
  await page.getByLabel('Parol', { exact: true }).fill(password);
  await click('Kiriş');
}

async function mailLink(email) {
  for (let retry = 0; retry < 30; retry++) {
    const index = await fetch(mail + '/api/v1/messages').then((response) => response.json());
    const message = index.messages?.find((item) => item.To?.some((recipient) => recipient.Address === email));
    if (message) {
      const { HTML, Text } = await fetch(mail + '/api/v1/message/' + message.ID).then((response) => response.json());
      const link = (HTML ?? '').match(/href="([^"]+\/auth\/v1\/verify[^"]+)"/)?.[1] ??
        (Text ?? '').match(/https?:\/\/[^\s<>]+\/auth\/v1\/verify[^\s<>]+/)?.[0];
      if (link) {
        const url = new URL(link.replaceAll('&amp;', '&'));
        assert.equal(url.origin, backend, 'Recovery must stay on the disposable server.');
        return url.href;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error('Recovery message did not reach the local mailbox.');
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
  await waitFor(main.getByText('Töğri javob: 7', { exact: true }));
  assert.equal(diagnosisRequests.length, 0, 'Scoring does not depend on AI.');
  await click('Yölçi AI tahlili', main);
  const diagnosisPanel = page.getByRole('dialog', { name: 'Yölçi bilan xato tahlili' });
  await waitFor(diagnosisPanel.getByText('Tayyor izoh', { exact: true }));
  assert.equal(diagnosisRequests.length, 1);
  await click('Yopiş', diagnosisPanel);
  await click('Işlangan misolga qaytiş', main);
  await waitFor(heading('Birga misol köramiz'));
  await goToFirstAssessment();
  const resolveMathAdditionVariantAnswer = (questionText) => {
    const known = [
      [/6 ta daftardan 2 tasi/, '4'],
      [/47 ta daftar va 36 ta ru[cç]ka/i, '83'],
      [/164\s*[−-]\s*78/, '86'],
      [/125 ta olma/, '48'],
      [/315 ga teng/, '19'],
      [/38\s*\+\s*24/, '62'],
      [/91\s*[−-]\s*47/, '44'],
      [/26 ta, ikkin[cç]isida 19 ta/i, '45'],
      [/[oö][‘']?zaro qanday amallar/i, 'Teskarisi (invers)'],
      [/x\s*\+\s*17\s*=\s*40/i, '23'],
      [/2 ta daftar yoniga yana 3/, '5'],
      [/8 ta qalamdan 3 tasi/, '5'],
      [/4 ta qalamga yana 2/, '6'],
    ];
    for (const [pattern, answerText] of known) {
      if (pattern.test(questionText)) return answerText;
    }
    const expr = questionText.match(/(\d+)\s*([+−-])\s*(\d+)/);
    if (expr) {
      const a = Number(expr[1]);
      const b = Number(expr[3]);
      return String(expr[2] === '+' ? a + b : a - b);
    }
    throw new Error('Unknown math addition variant prompt: ' + questionText);
  };
  const answer = async (text) => {
    await main.getByText(text, { exact: true }).click();
    await click(/Tekşiriş/i, main);
    await click('Keyingi savol', main);
  };
  await waitFor(main.getByTestId('needs-variant-gate'));
  const variantResponsePromise = page.waitForResponse(
    (response) => new URL(response.url()).pathname.endsWith('/rpc/issue_question_variant'),
  );
  await main.getByTestId('request-variant-btn').click();
  const variantPayload = await (await variantResponsePromise).json();
  assert.equal(variantPayload?.status, 'issued', 'Returning after a wrong answer must issue a fresh question variant.');
  assert.notEqual(
    variantPayload?.question?.id,
    'q_pilot_lesson_math_starter_1',
    'Issued variant must not repeat the missed base question.',
  );
  await answer(resolveMathAdditionVariantAnswer(variantPayload.question.text));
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
  await click(/Ixtiyoriy diagnostika/, main);
  await waitFor(heading('Boşlanğiç diagnostika'));
  const totalPlacementQuestions = 12;
  const step = (number) => main.getByText(`${number} / ${totalPlacementQuestions} savol`, { exact: true });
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

  for (let number = 2; number <= totalPlacementQuestions; number++) {
    await waitFor(step(number));
    await option().check();
    if (number < totalPlacementQuestions) await click('Keyingi savol', main);
  }
  await click('Natijani köriş', main);
  const confirmation = page.getByRole('dialog', { name: 'Javoblarni topşirasizmi?' });
  await waitFor(confirmation);
  await click('Qaytiş', confirmation);
  await waitFor(step(totalPlacementQuestions));
  await click('Natijani köriş', main);
  await click('Topşiriş', confirmation);
  await waitFor(heading('Diagnostika yakunlandi'));
  await main.getByText('Javoblar tahlili', { exact: true }).click();
  await waitFor(main.getByText(/Siz belgilagan javob/).first());

  const placement = await owner.from('placement_attempts').select('id,score,weakest_skill_id').eq('course_id', 'course_eng_01').single();
  assert(placement.data?.weakest_skill_id);
  const answers = await owner.from('placement_answers').select('is_correct').eq('attempt_id', placement.data.id);
  assert.equal(answers.data?.length, totalPlacementQuestions);
  assert.equal(
    placement.data.score,
    Math.round(answers.data.filter(({ is_correct }) => is_correct).length * 100 / totalPlacementQuestions),
  );
  await click('Şaxsiy yölni köriş', main);
  await waitFor(heading('Mening ta’lim yölim'));
  console.log('PASS diagnostic resumes, grades once, reveals review after submission, and opens the roadmap');

  await click('Profil', page);
  await waitFor(heading('Profil'));
  const username = 'qa_' + randomUUID().replaceAll('-', '').slice(0, 12);
  const firstName = main.getByLabel('Ism', { exact: true });
  const lastName = main.getByLabel('Familiya', { exact: true });
  const usernameField = main.locator('#profile-username');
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
  await waitFor(main.getByText('Username majburiy: uni böş qoldirib bölmaydi.'));
  const keptIdentity = await owner.from('profiles').select('username').eq('id', ownerId).single();
  assert.equal(keptIdentity.data?.username, username);
  console.log('PASS profile identity, normalized username, reload persistence, and mandatory handle');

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
  await waitFor(heading('Bilim olişni boşlang!'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitFor(heading('Bilim olişni boşlang!'));
  await login(first, 'Wrong-' + randomUUID());
  await waitFor(main.getByRole('alert').getByText('Email yoki parol xato.'));
  await waitFor(heading('Xuş kelibsiz!'));
  console.log('PASS preferences and logout persisted, and invalid credentials keep the welcome screen');

  await click('Unutdingizmi?');
  await page.getByLabel('Email manzilingiz', { exact: true }).fill(first.email);
  await click('Tiklaş havolasini yuboriş');
  await waitFor(page.getByText('Sörov qabul qilindi'));
  await page.goto(await mailLink(first.email), { waitUntil: 'domcontentloaded' });
  const newPassword = 'QA-new-' + randomUUID();
  await page.getByLabel('Yangi parol', { exact: true }).fill(newPassword);
  await page.getByLabel('Parolni takrorlang', { exact: true }).fill(newPassword);
  await click('Parolni saqlaş');
  await waitFor(page.getByText('Parol yangilandi!'));
  await click('Kiriş sahifasiga qaytiş');
  await waitFor(heading('Bilim olişni boşlang!'));
  await login(first, newPassword);
  await waitFor(heading(/Assalomu alaykum, Sinovçi/));
  console.log('PASS real recovery email, password update and login with the new password');

  await click('Yölçi AI', nav);
  await waitFor(heading('Yölçi AI'));
  await page.getByRole('textbox', { name: 'Yölçi AI ga savol yozing' }).fill('Çiziqli tenglama qanday yeçiladi?');
  await click('Savolni yuboriş', main);
  await waitFor(main.getByRole('button', { name: 'Qayta uriniş' }));
  await click('Qayta uriniş', main);
  await waitFor(main.getByRole('button', { name: 'Qayta uriniş' }));
  assert.equal(await main.getByText('Çiziqli tenglama qanday yeçiladi?', { exact: true }).count(), 1);
  console.log('PASS unavailable AI is retryable and does not invent a chat answer');

  const outsider = api();
  const outsiderAuth = await outsider.auth.signUp(second);
  assert(!outsiderAuth.error && outsiderAuth.data.session, 'Second disposable learner can sign up.');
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

  if (process.env.E2E_ADMIN_EMAIL && process.env.E2E_ADMIN_PASSWORD) {
    const staff = { email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_ADMIN_PASSWORD };
    await page.evaluate(() => localStorage.clear());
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
    const course = await adminClient.from('courses').select('subject,is_active').eq('title', title).single();
    assert.deepEqual(course.data, { subject: 'logic', is_active: false });
    const invisible = await outsider.from('courses').select('id').eq('title', title);
    assert.deepEqual(invisible.data, []);
    await click(/Darsliklar \(/, main);
    await click(/Test Banki \(/, main);
    console.log('PASS authenticated CMS creates a real inactive course with its selected subject');
  }

  // Wave 3: live PostgREST flashcard SRS persistence + cross-user RLS + live delete-account Edge Function
  const srsWrite = await owner.from('learner_flashcard_srs').upsert({
    user_id: ownerId,
    course_id: 'course_eng_01',
    card_id: 'fc_e2e_wave3_1',
    state: {
      cardId: 'fc_e2e_wave3_1',
      status: 'remembered',
      bucket: 'learning',
      reviewCount: 1,
      intervalDays: 1,
      lastReviewedAt: '2026-12-29T10:00:00.000Z',
      nextReviewAt: '2026-12-30T10:00:00.000Z',
    },
  }, { onConflict: 'user_id,course_id,card_id' });
  assert(!srsWrite.error, 'Owner can upsert own learner_flashcard_srs row.');
  const ownerSrs = await owner.from('learner_flashcard_srs')
    .select('card_id,state')
    .eq('user_id', ownerId)
    .eq('card_id', 'fc_e2e_wave3_1')
    .single();
  assert.equal(ownerSrs.data?.state?.status, 'remembered');
  const outsiderSrsRead = await outsider.from('learner_flashcard_srs').select('card_id').eq('user_id', ownerId);
  assert.deepEqual(outsiderSrsRead.data, []);

  const unconfirmedDelete = await outsider.functions.invoke('delete-account', { body: { confirm: false } });
  assert.equal(unconfirmedDelete.error?.context?.status, 400, 'delete-account requires confirm: true.');
  const confirmedDelete = await outsider.functions.invoke('delete-account', { body: { confirm: true } });
  assert(!confirmedDelete.error, 'delete-account succeeds for authenticated disposable user.');
  assert.deepEqual(confirmedDelete.data, { ok: true, deleted: true });
  const deletedSignIn = await api().auth.signInWithPassword(second);
  assert(deletedSignIn.error, 'Deleted account can no longer sign in.');
  const ownerSrsAfterDelete = await owner.from('learner_flashcard_srs')
    .select('card_id')
    .eq('user_id', ownerId)
    .eq('card_id', 'fc_e2e_wave3_1')
    .single();
  assert.equal(ownerSrsAfterDelete.data?.card_id, 'fc_e2e_wave3_1');
  console.log('PASS live learner_flashcard_srs RLS and live delete-account Edge Function deletion');

  assert.deepEqual(errors, [], 'No browser exceptions.');
} catch (error) {
  // Do not print request bodies, recovery URLs or auth tokens in test logs.
  console.error('Configured journey failed:', error.name, error.message.split('\n')[0]);
  console.error('Browser exceptions:', errors);
  console.error('Browser console errors:', consoleErrors);
  console.error('Current route:', new URL(page.url()).pathname + new URL(page.url()).search);
  console.error('Visible route states:', await main.locator('[role="status"], [role="alert"]').allTextContents());
  console.error('Visible headings:', await main.getByRole('heading').allTextContents());
  console.error('Backend errors:', failedRequests);
  process.exitCode = 1;
} finally {
  await browser.close();
}
