import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.BASE_URL;
assert(base, 'Use npm run test:e2e for an isolated demo build.');
const curriculum = JSON.parse(await readFile(new URL('../../content/computer-literacy/published.json', import.meta.url), 'utf8'));
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1365, height: 920 }, reducedMotion: 'reduce' });
const page = await context.newPage();
const remoteRequests = [];
page.on('request', (request) => {
  if (new URL(request.url()).hostname.endsWith('.supabase.co')) remoteRequests.push(request.url());
});
page.setDefaultTimeout(12000);
const main = page.getByRole('main');
const click = async (name, scope = main) => scope.getByRole('button', { name, exact: false }).first().click();
const heading = async (name) => main.getByRole('heading', { name, exact: false }).first().waitFor({ state: 'visible' });

try {
  await context.addInitScript(() => localStorage.setItem('bilimyol_auth_session', JSON.stringify({
    isDemoMode: true,
    profile: { id: 'guest_user_01', role: 'student', firstName: 'Sinov' },
  })));
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await heading('Qaysi dars aynan sizga mos?');
  await click('Ötkazib yuboriş');
  await heading('Özingizga mos yöldan örganing.');
  await click('Kiriş');
  await heading('Bilim olişni boşlang!');
  await click('Namuna hisobi bilan kiriş');
  await heading('Özingizga mos fanni tanlang');
  assert.equal(await main.getByRole('button', { name: /IT & Kodlaş fanini/ }).count(), 0, 'The retired course must not appear in the catalog.');
  await click(/Kompyuter savodxonligi fanini tanlaş/);
  const startFirstLesson = main.getByRole('button', { name: 'Birinçi darsni boşlaş', exact: true });
  assert.equal(await startFirstLesson.isEnabled(), true, 'A new learner should have the guided first-lesson route selected by default.');
  await startFirstLesson.click();
  await heading('Kompyuter savodxonligi nima va nima uçun kerak?');
  await main.locator('summary').filter({ hasText: 'Dars manbalari' }).click();
  assert.ok(await main.locator('a[href^="https://"]').count() > 0, 'Lesson sources should be visible as usable references.');

  const questions = curriculum.modules[0].lessons[0].quiz;
  assert.equal(questions.length, 5);
  for (let index = 0; index < 7; index++) await click('Keyingi qadam');
  await heading('Amaliy simulyatsiya');
  const activity = main.locator('[aria-labelledby="computer-activity-lesson_computer_00_01"]');
  const nextStep = main.getByRole('button', { name: 'Keyingi qadam', exact: false });
  assert.equal(await nextStep.isDisabled(), true, 'Learner must finish the simulator before skipping ahead.');
  const choices = activity.locator('select');
  await choices.nth(0).selectOption('vosita');
  await choices.nth(1).selectOption('natija');
  await click('Qayta boşlaş', activity);
  assert.equal(await nextStep.isDisabled(), true, 'Reset must remove the activity completion state.');
  await choices.nth(0).selectOption('vosita');
  await choices.nth(1).selectOption('natija');
  await activity.getByText('Maşq bajarildi', { exact: true }).waitFor();
  await click('Keyingi qadam');

  const toUz = (text) =>
    text
      .replace(/([og])(?:[‘ʻʼ´]|['’`](?=\p{L}))/giu, (_, v) => ({ o: 'ö', O: 'Ö', g: 'ğ', G: 'Ğ' }[v]))
      .replace(/([sc])h/giu, (_, c) => ({ s: 'ş', S: 'Ş', c: 'ç', C: 'Ç' }[c]));

  for (const question of questions) {
    await main.getByRole('heading', { name: toUz(question.prompt), exact: true }).waitFor();
    await main.locator(`[data-option-index="${question.correctIndex}"]`).click();
    await click(/TEKŞIRIŞ/i);
    await main.getByText('Töğri javob tanlandi!', { exact: true }).waitFor();
    await click('Keyingi savol');
  }
  await heading('Amaliy topşiriq');
  await click('Keyingi qadam');
  await heading('Xulosa va keyingi qadam');
  await click('Darsni yakunlaş');
  const completion = page.getByRole('dialog', { name: /Dars yakunlandi/ });
  await completion.waitFor();
  const progress = await page.evaluate(() => JSON.parse(sessionStorage.getItem('bilimyol_demo_progress') || '{}'));
  assert.ok(progress.profile?.completedLessonIds?.includes('lesson_computer_00_01'), 'Completed computer literacy progress should persist in the demo session.');
  await click('Ta’lim yöliga ötiş', completion);
  await page.goto(`${base}/?view=lesson&lessonId=lesson_computer_00_01`, { waitUntil: 'domcontentloaded' });
  await heading('Kompyuter savodxonligi nima va nima uçun kerak?');
  await click('Keyingi dars');
  await heading('Namuna rejimida birinçi dars oçiq');
  await main.getByRole('button', { name: 'Röyxatdan ötiş', exact: true }).waitFor();
  await main.getByRole('button', { name: 'Kiriş', exact: true }).waitFor();
  assert.equal(
    await main.getByRole('heading', { name: 'Kompyuter bilan işlaş: nimalardan boşlaş kerak?', exact: true }).count(),
    0,
    'The second lesson content must not render in demo mode.',
  );
  await page.reload({ waitUntil: 'domcontentloaded' });
  await heading('Namuna rejimida birinçi dars oçiq');
  await page.goto(`${base}/?view=lesson&lessonId=lesson_computer_00_02`, { waitUntil: 'domcontentloaded' });
  await heading('Namuna rejimida birinçi dars oçiq');
  await click('Röyxatdan ötiş');
  await heading('Hisob yarating');
  assert.equal(new URL(page.url()).pathname, '/register', 'The gate must direct demo learners to registration.');
  assert.equal(remoteRequests.length, 0, 'The demo course must not issue backend requests.');
  console.log('PASS computer literacy first demo lesson, completion persistence, second-lesson registration gate, direct-link blocking, and zero backend requests');
} finally {
  await browser.close();
}
