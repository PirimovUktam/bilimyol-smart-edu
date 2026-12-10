import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = Number(process.env.ENGLISH_E2E_PORT ?? '5200');
const host = '127.0.0.1';
const outDir = 'dist-english-starter-e2e';
const mode = 'e2e-offline';

process.env.VITE_SUPABASE_URL = '';
process.env.VITE_SUPABASE_ANON_KEY = '';

const { build, preview } = await import('vite');
await build({ mode, build: { outDir } });
const server = await preview({ mode, build: { outDir }, preview: { host, port, strictPort: true } });
const base = `http://${host}:${port}`;

const browser = await chromium.launch();
let assertions = 0;

async function checkNoOverflow(page, label, width) {
  const sizes = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  assert(
    sizes.scroll <= sizes.width + 1,
    `${label} overflow at ${width}px: ${JSON.stringify(sizes)}`
  );
  assertions++;
}

async function checkThemeSwitchAndContrast(page, label) {
  const root = page.locator('html');
  assert.equal(await root.getAttribute('data-theme'), 'light');
  const lightColors = await page.evaluate(() => {
    const bodyBg = getComputedStyle(document.body).backgroundColor;
    const card = document.querySelector('.edtech-card');
    const cardStyle = card ? getComputedStyle(card) : null;
    return {
      bodyBg,
      cardBg: cardStyle?.backgroundColor ?? null,
      cardColor: cardStyle?.color ?? null,
    };
  });

  await page.getByRole('button', { name: 'Qoronği rejimni yoqiş' }).click();
  assert.equal(await root.getAttribute('data-theme'), 'dark');
  const darkColors = await page.evaluate(() => {
    const bodyBg = getComputedStyle(document.body).backgroundColor;
    const card = document.querySelector('.edtech-card');
    const cardStyle = card ? getComputedStyle(card) : null;
    return {
      bodyBg,
      cardBg: cardStyle?.backgroundColor ?? null,
      cardColor: cardStyle?.color ?? null,
    };
  });
  assert.notEqual(darkColors.bodyBg, lightColors.bodyBg, `${label}: dark background must differ from light background`);
  if (lightColors.cardBg && darkColors.cardBg) {
    assert.notEqual(darkColors.cardBg, lightColors.cardBg, `${label}: dark card surface must differ from light surface`);
    assert.notEqual(darkColors.cardColor, darkColors.cardBg, `${label}: dark card text must contrast with card surface`);
  }
  assertions++;

  // Switch back to light so subsequent selectors keep a predictable baseline
  await page.getByRole('button', { name: 'Yoruğ rejimni yoqiş' }).click();
  assert.equal(await root.getAttribute('data-theme'), 'light');
}

async function verifyAudioPlayPauseReplay(
  page,
  main,
  src,
  { keyboardReplay = false, minDurationSeconds = 5 } = {},
) {
  const audio = main.locator(`audio[src="${src}"]`);
  await audio.waitFor({ state: 'visible' });
  await page.waitForFunction(
    ([targetSrc, minDuration]) => {
      const el = document.querySelector(`audio[src="${targetSrc}"]`);
      return Boolean(el && Number.isFinite(el.duration) && el.duration >= minDuration);
    },
    [src, minDurationSeconds],
  );

  // Genuine audio playback
  await audio.evaluate(async (el) => {
    el.muted = true;
    await el.play();
  });
  await page.waitForFunction((targetSrc) => {
    const el = document.querySelector(`audio[src="${targetSrc}"]`);
    return Boolean(el && !el.paused && el.currentTime > 0);
  }, src);
  const playingState = await audio.evaluate((el) => ({
    paused: el.paused,
    currentTime: el.currentTime,
    duration: el.duration,
  }));
  assert(
    !playingState.paused && playingState.currentTime > 0 && playingState.duration >= minDurationSeconds,
    `Audio must actively play with duration >= ${minDurationSeconds}s, got ${JSON.stringify(playingState)}`
  );
  assertions++;

  // Genuine pause transition
  await audio.evaluate((el) => el.pause());
  const pausedState = await audio.evaluate((el) => ({ paused: el.paused }));
  assert.equal(pausedState.paused, true, 'Audio must transition to paused === true after pause()');
  assertions++;

  // Seek mid-track and verify Replay resets near 0s AND actively resumes playback
  await audio.evaluate((el) => {
    el.currentTime = 1.5;
  });
  const replayBtn = main.getByRole('button', { name: 'Qayta tinglaş' });
  if (keyboardReplay) {
    await replayBtn.focus();
    await page.keyboard.press('Enter');
  } else {
    await replayBtn.click();
  }
  await page.waitForFunction((targetSrc) => {
    const el = document.querySelector(`audio[src="${targetSrc}"]`);
    return Boolean(el && !el.paused && el.currentTime < 0.5);
  }, src);
  const replayedState = await audio.evaluate((el) => ({
    paused: el.paused,
    currentTime: el.currentTime,
  }));
  assert(
    replayedState.currentTime < 0.5 && !replayedState.paused,
    `Replay must reset audio < 0.5s and actively resume playback, got ${JSON.stringify(replayedState)}`
  );
  assertions++;

  await audio.evaluate((el) => el.pause());
}

async function enterEnglishStarter(context) {
  const page = await context.newPage();
  const errors = [];
  const remoteRequests = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    const hostname = new URL(request.url()).hostname;
    if (hostname.endsWith('.supabase.co')) remoteRequests.push(request.url());
  });
  page.setDefaultTimeout(15000);

  // Slow network simulation for English lesson media assets
  await page.route('**/lesson-media/english/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 350));
    await route.continue();
  });

  await page.goto(base, { waitUntil: 'domcontentloaded' });
  const main = page.getByRole('main');
  const click = (name, root = main) =>
    root.getByRole('button', { name, exact: typeof name === 'string' }).click();
  const heading = (name) =>
    main.getByRole('heading', { name }).first().waitFor({ state: 'visible' });

  const tourSkipBtn = main.getByRole('button', { name: 'Ötkazib yuboriş', exact: true });
  const loginBtn = main.getByRole('button', { name: 'Kiriş', exact: true });
  await Promise.race([
    tourSkipBtn.waitFor({ state: 'visible' }),
    loginBtn.waitFor({ state: 'visible' }),
  ]);
  if (await tourSkipBtn.isVisible().catch(() => false)) {
    await tourSkipBtn.click();
  }

  await loginBtn.click();
  await heading('Xuş kelibsiz!');
  await click('Namuna hisobi bilan kiriş');
  await heading('Özingizga mos fanni tanlang');
  await click(/Ingliz tili fanini tanlaş/);
  await heading('Örganiş rejangizni sozlang');
  await main.getByRole('radio', { name: /Dars bilan boşlaş/ }).check();
  await click('Birinçi darsni boşlaş');
  await heading('Birinçi inglizça sözlar');

  return { page, main, click, heading, errors, remoteRequests };
}

async function completeMcqLesson(page, main, click, optionText) {
  for (let guard = 0; guard < 6; guard++) {
    const stepBadge = main.getByText(/^Qadam \d+ \/ \d+$/).first();
    await stepBadge.waitFor({ state: 'visible' });
    const badgeText = (await stepBadge.textContent())?.trim() || '';
    const match = badgeText.match(/^Qadam (\d+) \/ (\d+)$/);
    if (match && Number(match[1]) >= Number(match[2])) {
      break;
    }
    const checkBtn = main.getByRole('button', { name: /Tekşiriş/i });
    if (await checkBtn.isVisible().catch(() => false)) {
      break;
    }
    const curStep = match ? Number(match[1]) : 1;
    await click('Keyingi qadam');
    // Wait for AnimatePresence mode="wait" to finish exiting the previous card and mount the next step card
    await main
      .locator('.edtech-card span.highlight', { hasText: new RegExp(`^Qadam ${curStep + 1}$`) })
      .waitFor({ state: 'visible' });
  }
  const checkBtn = main.getByRole('button', { name: /Tekşiriş/i });
  await checkBtn.waitFor({ state: 'visible' });
  await main.getByText(optionText, { exact: true }).first().click();
  await checkBtn.click();
  await main.getByText('Töğri javob!', { exact: true }).waitFor();
  const dialog = page.getByRole('dialog', { name: 'Dars yakunlandi' });
  await dialog.waitFor();
  await click('Ta’lim yöliga ötiş', dialog);
  await dialog.waitFor({ state: 'hidden' });
}

try {
  // =========================================================================
  // Flow 1: Full Starter Lesson E2E ("I'm Sam"), Media, Flashcards, Broken Nodes & Isolation
  // =========================================================================
  const context = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    reducedMotion: 'reduce',
  });
  const { page, main, click, heading, errors, remoteRequests } = await enterEnglishStarter(context);

  // Step 1: Concept
  await heading('Asosiy tuşunça');
  await main.getByText(/«Hello» — salom/).first().waitFor();
  await checkNoOverflow(page, 'starter-step-1', 1440);
  await page.setViewportSize({ width: 390, height: 844 });
  await checkNoOverflow(page, 'starter-step-1', 390);
  await page.setViewportSize({ width: 1440, height: 960 });

  // Step 2: Real two-voice WAV audio + Tashkent greeting illustration + Replay + Transcript
  await click('Keyingi qadam');
  await heading('Birga misol köramiz');

  const img = main.locator('img[src="/lesson-media/english/a1-starter-greeting.png"]');
  await img.waitFor({ state: 'visible' });
  // The media route above is deliberately slowed by 350ms, so the <img> can be laid out
  // (visible) before its bytes arrive; wait for the decode instead of sampling instantly.
  await img.evaluate((el) =>
    el.complete && el.naturalWidth > 0
      ? undefined
      : new Promise((resolve, reject) => {
          el.addEventListener('load', () => resolve(undefined), { once: true });
          el.addEventListener('error', () => reject(new Error('Starter illustration failed to load')), { once: true });
        }),
  );
  const imgMeta = await img.evaluate((el) => ({
    complete: el.complete,
    naturalWidth: el.naturalWidth,
    alt: el.getAttribute('alt') || '',
  }));
  assert(imgMeta.complete && imgMeta.naturalWidth > 0, 'Starter illustration must load cleanly');
  assert(imgMeta.alt.trim().length > 10, 'Starter illustration must have meaningful alt text');
  assertions += 2;

  // Current approved neural-TTS dialogue duration in content/english/a1-curriculum.json is 4.327s.
  await verifyAudioPlayPauseReplay(page, main, '/lesson-media/english/a1-starter-dialogue.m4a', {
    keyboardReplay: true,
    minDurationSeconds: 4,
  });

  // Open & verify speaker-labeled collapsible transcript via keyboard Space
  const transcriptSummary = main.locator('summary', { hasText: 'Matnli bayon' });
  await transcriptSummary.focus();
  await page.keyboard.press('Space');
  await main.getByText('Aziza:').waitFor({ state: 'visible' });
  await main.getByText('Ben:').waitFor({ state: 'visible' });
  assertions += 2;

  // Responsive & dark mode check on Step 2
  await checkThemeSwitchAndContrast(page, 'starter-step-2');
  await page.setViewportSize({ width: 390, height: 844 });
  await checkNoOverflow(page, 'starter-step-2', 390);
  await page.getByRole('button', { name: 'Qoronği rejimni yoqiş' }).click();
  await checkNoOverflow(page, 'starter-step-2-dark', 390);
  await page.getByRole('button', { name: 'Yoruğ rejimni yoqiş' }).click();
  await page.setViewportSize({ width: 1440, height: 960 });

  // Open & close Yölçi AI help modal before advancing, then verify reload restores Step 2
  await click('Yölçidan söraş');
  const helpDialog = page.getByRole('dialog', { name: 'Yölçi bilan şu dars haqida' });
  await helpDialog.waitFor({ state: 'visible' });
  await click('Yopiş', helpDialog);
  await heading('Birga misol köramiz');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await heading('Birga misol köramiz');
  assertions++;

  // Step 3: Flashcards (390px + Dark Mode + Audio + Keyboard + Re-queue + Non-mastery check)
  await click('Keyingi qadam');
  await heading('Iboralarni eslab qolamiz');
  await main.getByRole('heading', { name: "What's your name?" }).waitFor({ state: 'visible' });
  assert.equal(await main.getByText('Ismingiz nima?').count(), 0, 'Answer must stay hidden before reveal');

  await checkThemeSwitchAndContrast(page, 'starter-step-3-front');
  await page.setViewportSize({ width: 390, height: 844 });
  await checkNoOverflow(page, 'starter-step-3', 390);
  await page.getByRole('button', { name: 'Qoronği rejimni yoqiş' }).click();
  await checkNoOverflow(page, 'starter-step-3-dark', 390);
  await page.getByRole('button', { name: 'Yoruğ rejimni yoqiş' }).click();
  await page.setViewportSize({ width: 1440, height: 960 });

  // Keyboard activation of flashcard audio ("Talaffuzni tinglaş")
  const fcAudioBtn1 = main.getByRole('button', { name: /Talaffuzni tinglaş/ });
  await fcAudioBtn1.waitFor({ state: 'visible' });
  const fcAudio1Promise = page.waitForResponse(
    (res) =>
      res.url().includes('/lesson-media/english/a1-starter-whats-your-name.m4a') &&
      (res.status() === 200 || res.status() === 206)
  );
  await fcAudioBtn1.focus();
  await page.keyboard.press('Enter');
  await fcAudio1Promise;
  assertions++;

  // Keyboard activation of "Javobni köriş"
  const revealBtn = main.getByRole('button', { name: 'Javobni köriş' });
  await revealBtn.focus();
  await page.keyboard.press('Enter');
  await main.getByText('Ismingiz nima?', { exact: true }).waitFor({ state: 'visible' });
  await main.getByText('/wɒts jɔː neɪm/', { exact: true }).waitFor({ state: 'visible' });
  assertions += 3;

  await checkThemeSwitchAndContrast(page, 'starter-step-3-revealed');
  await page.setViewportSize({ width: 390, height: 844 });
  await checkNoOverflow(page, 'starter-step-3-revealed', 390);
  await page.setViewportSize({ width: 1440, height: 960 });

  // Flipping alone MUST NOT complete the lesson
  const progressAfterFlip = await page.evaluate(() =>
    JSON.parse(sessionStorage.getItem('bilimyol_demo_progress') || '{}')
  );
  assert(!progressAfterFlip?.profile?.completedLessonIds?.includes('lesson_eng_starter'));
  assertions++;

  // Keyboard Space on "Yana maşq qilaman" -> moves to fc_eng_starter_2 ("Nice to meet you.")
  const needPracticeBtn = main.getByRole('button', { name: 'Yana maşq qilaman' });
  await needPracticeBtn.focus();
  await page.keyboard.press('Space');
  await main.getByRole('heading', { name: 'Nice to meet you.' }).waitFor({ state: 'visible' });
  const fcAudio2Promise = page.waitForResponse(
    (res) =>
      res.url().includes('/lesson-media/english/a1-starter-nice-to-meet-you.m4a') &&
      (res.status() === 200 || res.status() === 206)
  );
  await click(/Talaffuzni tinglaş/);
  await fcAudio2Promise;
  await click('Javobni köriş');
  await main.getByText('Tanişganimdan xursandman.', { exact: true }).waitFor({ state: 'visible' });
  const rememberedBtn = main.getByRole('button', { name: 'Eslab qoldim' });
  await rememberedBtn.focus();
  await page.keyboard.press('Enter');

  // Re-queued card 1 ("What's your name?") must return!
  await main.getByRole('heading', { name: "What's your name?" }).waitFor({ state: 'visible' });
  await click('Javobni köriş');
  await click('Eslab qoldim');
  await main.getByRole('heading', { name: 'Barça kartoçkalar körib çiqildi' }).waitFor({ state: 'visible' });
  assertions += 4;

  // Step 4: Free-Text Exercise (390px + Dark Mode + Anti-spoiler + Wrong Feedback + Keyboard Submit)
  await click('Keyingi qadam');
  await heading('Örganganingizni sinab köring');

  const step4Text = await main.innerText();
  assert(!step4Text.includes("I'm Sam"), 'Step 4 prompt must NOT leak "I\'m Sam"');
  assert(!step4Text.includes('My name is Sam'), 'Step 4 prompt must NOT leak "My name is Sam"');
  assertions += 2;

  await checkThemeSwitchAndContrast(page, 'starter-step-4');
  await page.setViewportSize({ width: 390, height: 844 });
  await checkNoOverflow(page, 'starter-step-4', 390);
  await page.setViewportSize({ width: 1440, height: 960 });

  // Empty submit shows inline validation error
  await click(/Tekşiriş/i);
  await main.getByText(/Javob maydoni böş/).waitFor({ state: 'visible' });

  const input = main.getByRole('textbox', { name: /Javobingizni ingliz tilida yozing/ });
  // Wrong attempt 1: "Sam"
  await input.fill('Sam');
  await click(/Tekşiriş/i);
  await main.getByText(/Faqat ismning özi yetarli emas/).waitFor({ state: 'visible' });
  assert.equal(await main.getByText(/Töğri javob:/).count(), 0, 'Must NOT reveal answer on text_input mistake');
  assert.equal(await main.getByRole('button', { name: 'Keyingi savol' }).count(), 0, 'Must NOT allow advancing on mistake');
  await checkThemeSwitchAndContrast(page, 'starter-step-4-wrong-feedback');
  await page.setViewportSize({ width: 390, height: 844 });
  await checkNoOverflow(page, 'starter-step-4-wrong-feedback', 390);
  await page.getByRole('button', { name: 'Qoronği rejimni yoqiş' }).click();
  await checkNoOverflow(page, 'starter-step-4-wrong-feedback-dark', 390);
  await page.getByRole('button', { name: 'Yoruğ rejimni yoqiş' }).click();
  await page.setViewportSize({ width: 1440, height: 960 });
  assertions += 3;

  // Wrong attempt 2: "Goodbye"
  await input.fill('Goodbye');
  await click(/Tekşiriş/i);
  await main.getByText(/xayrlaşuv sözi/).waitFor({ state: 'visible' });
  assert.equal(await main.getByText(/Töğri javob:/).count(), 0);
  assertions += 2;

  // Correct attempt via keyboard Enter: "I'm Sam"
  await input.fill("I'm Sam");
  await input.press('Enter');
  await main.getByText('Töğri javob!', { exact: true }).waitFor({ state: 'visible' });
  const completionDialog = page.getByRole('dialog', { name: 'Dars yakunlandi' });
  await completionDialog.waitFor({ state: 'visible' });
  await click('Ta’lim yöliga ötiş', completionDialog);
  assertions += 2;

  // Reload persistence check after completion
  await heading('Boşlanğiç darslar');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await heading('Boşlanğiç darslar');
  const savedAfterStarter = await page.evaluate(() =>
    JSON.parse(sessionStorage.getItem('bilimyol_demo_progress') || '{}')
  );
  assert(
    savedAfterStarter?.profile?.completedLessonIds?.includes('lesson_eng_starter'),
    'lesson_eng_starter must persist in completedLessonIds after reload'
  );
  assert(savedAfterStarter?.profile?.xp >= 22, 'XP must persist after reload');
  assertions += 2;

  // Complete lesson_eng_foundation_02 -> unlocks English Roadmap -> open node_eng_read!
  await click('Boşlanğiç darsni oçiş');
  await heading('Men, siz va oddiy gaplar');
  await completeMcqLesson(page, main, click, 'am');

  await heading('Mening ta’lim yölim');
  await checkNoOverflow(page, 'english-roadmap', 1440);

  // Verify current 4-module CEFR A1 roadmap renders legacy core nodes without broken-lesson errors
  // and keeps later-module nodes locked behind their prerequisites.
  for (const lockedTitle of ['Grammar', 'Vocabulary', 'Listening', 'Reading']) {
    const card = main.locator('li').filter({ has: page.getByRole('heading', { name: lockedTitle, exact: true }) });
    await card.first().waitFor({ state: 'visible' });
    assert.equal(
      await card.first().getByText('Bu mavzu uçun dars mavjud emas.').count(),
      0,
      `${lockedTitle} node must resolve to a real lesson`,
    );
    assert.equal(
      await card.first().getByRole('button', { name: 'Darsni boşlaş' }).count(),
      0,
      `${lockedTitle} node must stay locked until earlier CEFR A1 prerequisites are completed`,
    );
    assertions += 2;
  }

  // First unlocked CEFR A1 roadmap node: Module 1 Greetings (real neural-TTS audio >= 7s + word_match)
  const greetingsCard = main
    .locator('li')
    .filter({ has: page.getByRole('heading', { name: 'Salomlaşiş va sözlarni moslaş', exact: true }) });
  await greetingsCard.getByRole('button', { name: 'Darsni boşlaş' }).click();
  await heading('Kun vaqtiga qarab salomlaşiş');

  // Step 2: real morning gate audio (8.002s) + speaker-labeled transcript
  await click('Keyingi qadam');
  await heading('Maktab darvozasi oldidagi suhbat');
  await verifyAudioPlayPauseReplay(
    page,
    main,
    '/lesson-media/english/a1/a1-m1-morning-gate-dialogue.m4a',
    { minDurationSeconds: 7 },
  );
  await main.locator('summary', { hasText: 'Matnli bayon' }).click();
  await main.locator('details').getByText(/Good morning, Mr\. Karim/).first().waitFor({ state: 'visible' });
  assertions += 2;

  // Step 3: flashcards -> Step 4: word_match (4 deterministic pairs)
  await click('Keyingi qadam');
  await heading('Salomlaşiş kartoçkalari');
  await click('Keyingi qadam');
  await heading('Sözlarni moslaş maşqi');
  const pairs = [
    ['Good morning', 'Xayrli tong'],
    ['Good evening', 'Xayrli keç'],
    ['How are you?', 'Ahvolingiz qanday?'],
    ["I'm fine, thanks.", 'Yaxşiman, rahmat.'],
  ];
  for (const [left, right] of pairs) {
    await main.getByRole('button', { name: left }).first().click();
    await main.getByRole('button', { name: right }).first().click();
  }
  await click(/Tekşiriş/i);
  await main.getByText('Töğri javob!', { exact: true }).waitFor({ state: 'visible' });
  const m1Dialog = page.getByRole('dialog', { name: 'Dars yakunlandi' });
  await m1Dialog.waitFor({ state: 'visible' });
  await click('Ta’lim yöliga ötiş', m1Dialog);
  await m1Dialog.waitFor({ state: 'hidden' });
  assertions += 2;

  // Back on roadmap: Module 1 Lesson 2 (Speaking) is now unlocked and mobile layout has no overflow
  await heading('Mening ta’lim yölim');
  const speakingCard = main
    .locator('li')
    .filter({ has: page.getByRole('heading', { name: 'Speaking: Özini taniştiriş', exact: true }) });
  await speakingCard.getByRole('button', { name: 'Darsni boşlaş' }).waitFor({ state: 'visible' });
  await page.setViewportSize({ width: 390, height: 844 });
  await checkNoOverflow(page, 'english-roadmap-mobile', 390);
  await page.setViewportSize({ width: 1440, height: 960 });
  assertions += 2;

  // Course isolation check: switch to Mathematics -> course_math_01 remains uncompleted & untouched
  await click('Fanni almaştiriş', page);
  await heading('Özingizga mos fanni tanlang');
  await click(/Matematika fanini tanlaş/);
  await heading('Örganiş rejangizni sozlang');
  const isolationState = await page.evaluate(() =>
    JSON.parse(sessionStorage.getItem('bilimyol_demo_progress') || '{}')
  );
  assert(!isolationState?.profile?.completedLessonIds?.includes('lesson_math_starter'));
  assert(!isolationState?.profile?.completedLessonIds?.includes('lesson_math_algebra_01'));
  assert(
    !(isolationState?.profile?.completedNodeIds || []).some((id) => String(id).startsWith('node_math_')),
    'completedNodeIds must not contain any node_math_* entries'
  );
  assert.equal(isolationState?.profile?.scoresByCourse?.course_math_01, undefined);
  assert.equal(isolationState?.profile?.courseLevels?.course_math_01, undefined);
  assertions += 5;

  assert.deepEqual(remoteRequests, []);
  assert.deepEqual(errors, []);
  await context.close();

  // =========================================================================
  // Flow 2: Fresh Context Verifies "My name is Sam" Variant Acceptance
  // =========================================================================
  const context2 = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    reducedMotion: 'reduce',
  });
  const ctx2 = await enterEnglishStarter(context2);
  await ctx2.heading('Asosiy tuşunça');
  await ctx2.click('Keyingi qadam'); // Step 2
  await ctx2.heading('Birga misol köramiz');
  await ctx2.click('Keyingi qadam'); // Step 3
  await ctx2.heading('Iboralarni eslab qolamiz');
  await ctx2.click('Keyingi qadam'); // Step 4
  await ctx2.heading('Örganganingizni sinab köring');
  await ctx2.main.getByRole('textbox', { name: /Javobingizni ingliz tilida yozing/ }).fill('My name is Sam.');
  await ctx2.click(/Tekşiriş/i);
  await ctx2.main.getByText('Töğri javob!', { exact: true }).waitFor({ state: 'visible' });
  await ctx2.page.getByRole('dialog', { name: 'Dars yakunlandi' }).waitFor({ state: 'visible' });
  assertions += 2;
  assert.deepEqual(ctx2.remoteRequests, []);
  assert.deepEqual(ctx2.errors, []);
  await context2.close();

  console.log(`ENGLISH STARTER E2E PASSED — ${assertions} assertions verified`);
} catch (error) {
  console.error('English starter E2E failed:', error?.stack || error?.message || error);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.httpServer.closeAllConnections?.();
  await new Promise((resolve) => server.httpServer.close(resolve));
  await rm(outDir, { recursive: true, force: true });
}
