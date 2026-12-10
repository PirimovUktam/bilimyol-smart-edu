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
  await heading('Xuş kelibsiz!');
  await click('Namuna hisobi bilan kiriş');
  await heading('Özingizga mos fanni tanlang');
  assert.equal(await main.getByRole('button', { name: /IT & Kodlaş fanini/ }).count(), 0, 'The retired course must not appear in the catalog.');
  await click(/Kompyuter savodxonligi fanini tanlaş/);
  const startFirstLesson = main.getByRole('button', { name: 'Birinçi darsni boşlaş', exact: true });
  assert.equal(await startFirstLesson.isEnabled(), true, 'A new learner should have the guided first-lesson route selected by default.');
  await startFirstLesson.click();
  await heading('Kompyuter savodxonligi nima va nima uchun kerak?');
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
  await click('Qayta boshlash', activity);
  assert.equal(await nextStep.isDisabled(), true, 'Reset must remove the activity completion state.');
  await choices.nth(0).selectOption('vosita');
  await choices.nth(1).selectOption('natija');
  await activity.getByText('Mashq bajarildi', { exact: true }).waitFor();
  await click('Keyingi qadam');

  for (const question of questions) {
    await main.getByRole('heading', { name: question.prompt, exact: true }).waitFor();
    await main.locator(`[data-option-index="${question.correctIndex}"]`).click();
    await click(/TEKŞIRIŞ/i);
    await main.getByText('Töğri javob tanlandi!', { exact: true }).waitFor();
    await click('Keyingi savol');
  }
  await heading('Amaliy topshiriq');
  await click('Keyingi qadam');
  await heading('Xulosa va keyingi qadam');
  await click('Darsni yakunlaş');
  const completion = page.getByRole('dialog', { name: /Dars yakunlandi/ });
  await completion.waitFor();
  const progress = await page.evaluate(() => JSON.parse(sessionStorage.getItem('bilimyol_demo_progress') || '{}'));
  assert.ok(progress.profile?.completedLessonIds?.includes('lesson_computer_00_01'), 'Completed computer literacy progress should persist in the demo session.');
  await click('Ta’lim yöliga ötiş', completion);
  await page.goto(`${base}/?view=lesson&lessonId=lesson_computer_00_01`, { waitUntil: 'domcontentloaded' });
  await heading('Kompyuter savodxonligi nima va nima uchun kerak?');
  await click('Keyingi dars');
  await heading('Kompyuter bilan ishlash: nimalardan boshlash kerak?');
  await click('Keyingi qadam');
  await heading('Asosiy tushuncha 1');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await heading('Asosiy tushuncha 1');
  const resumedProgress = await page.evaluate(() => JSON.parse(sessionStorage.getItem('bilimyol_demo_progress') || '{}'));
  assert.ok(resumedProgress.profile?.completedLessonIds?.includes('lesson_computer_00_01'), 'Refresh must preserve completed lessons.');
  await click('Oldingi dars');
  await heading('Kompyuter savodxonligi nima va nima uchun kerak?');

  const openKeyboardActivity = async (lessonId, lessonTitle) => {
    await page.goto(`${base}/?view=lesson&lessonId=${lessonId}`, { waitUntil: 'domcontentloaded' });
    await heading(lessonTitle);
    const activity = main.locator(`[aria-labelledby="computer-activity-${lessonId}"]`);
    const nextBtn = main.getByRole('button', { name: 'Keyingi qadam' }).first();
    for (let step = 0; step < 20; step++) {
      if (await activity.count() > 0 || await nextBtn.isDisabled().catch(() => false)) break;
      await nextBtn.click();
    }
    await activity.waitFor({ state: 'visible' });
    return activity;
  };

  const keyboardBasics = await openKeyboardActivity('lesson_computer_02_02', 'Klaviatura tuzilishi va tugmalarning vazifalari');
  await keyboardBasics.getByRole('button', { name: 'Space', exact: true }).click();
  await keyboardBasics.getByRole('button', { name: 'Shift', exact: true }).click();
  await keyboardBasics.getByRole('button', { name: 'A / a', exact: true }).click();
  await keyboardBasics.getByRole('button', { name: '← kursor', exact: true }).click();
  await keyboardBasics.getByRole('button', { name: 'Tab: keyingi maydon', exact: true }).click();
  await keyboardBasics.getByText('Mashq bajarildi', { exact: true }).waitFor();

  const keyboardShortcuts = await openKeyboardActivity('lesson_computer_02_03', 'Muhim klaviatura tugmalari va keyboard shortcuts');
  await keyboardShortcuts.getByRole('button', { name: 'Ctrl+S: saqlash', exact: true }).click();
  await keyboardShortcuts.getByRole('button', { name: 'Ctrl+A: tanlash', exact: true }).click();
  await keyboardShortcuts.getByRole('button', { name: 'Ctrl+C: nusxalash', exact: true }).click();
  await keyboardShortcuts.getByRole('button', { name: 'Alt+Tab: oynani almashtirish', exact: true }).click();
  await keyboardShortcuts.getByRole('button', { name: 'Windows+L: qulflash', exact: true }).click();
  await keyboardShortcuts.getByText('Mashq bajarildi', { exact: true }).waitFor();

  const keyboardEditing = await openKeyboardActivity('lesson_computer_02_04', 'Matn yozish va amaliy mashqlar');
  await keyboardEditing.getByRole('button', { name: 'Takroriy “dars”ni belgilang', exact: true }).click();
  await keyboardEditing.getByRole('button', { name: 'Delete', exact: true }).click();
  await keyboardEditing.getByRole('button', { name: 'Ctrl+A: jumlani tanlash', exact: true }).click();
  await keyboardEditing.getByRole('button', { name: 'Ctrl+C: nusxalash', exact: true }).click();
  await keyboardEditing.getByRole('button', { name: 'Ctrl+V: pastga qo‘yish', exact: true }).click();
  await keyboardEditing.getByText('Mashq bajarildi', { exact: true }).waitFor();

  await page.goto(`${base}/?view=lesson&lessonId=lesson_computer_03_01`, { waitUntil: 'domcontentloaded' });
  await heading('Windows nima va operatsion tizim qanday ishlaydi?');
  // The lesson opens on its introduction. Advance to its visual explanation
  // before checking the embedded reduced-motion controls.
  const bootMotion = main.locator('[data-motion-id="computer_boot"]');
  const loadingFallback = main.locator('[role="status"]').filter({ hasText: /yuklan/i });
  for (let step = 0; step < 12; step++) {
    await loadingFallback.waitFor({ state: 'hidden', timeout: 12000 }).catch(() => {});
    if (await bootMotion.count() > 0) break;
    await click('Keyingi qadam');
  }
  await bootMotion.waitFor({ state: 'visible' });
  await bootMotion.getByRole('button', { name: /Qadamlarni qo‘lda ko‘ring/ }).waitFor();
  assert.equal(await bootMotion.getByRole('button', { name: /Qadamlarni qo‘lda ko‘ring/ }).isDisabled(), true, 'Reduced motion should disable automatic animation and keep the step controls available.');
  assert.equal(remoteRequests.length, 0, 'The demo course must not issue backend requests.');
  console.log('PASS course registration, lesson sources, scoped simulator, reset, quiz scoring, completion, demo persistence, next-lesson navigation, and all three keyboard tasks');
} finally {
  await browser.close();
}
