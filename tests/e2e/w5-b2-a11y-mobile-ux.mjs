import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.BASE_URL;
assert(base, 'Set BASE_URL (or run via npm run test:e2e) to execute w5-b2-a11y-mobile-ux.mjs');

const browser = await chromium.launch();
const pageErrors = [];
const consoleErrors = [];
let externalFontRequests = 0;
let selfHostedFontResponses = 0;

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('request', (req) => {
    const url = req.url();
    if (url.includes('fonts.googleapis.com') || url.includes('fonts.gstatic.com')) {
      externalFontRequests += 1;
    }
  });
  page.on('response', (res) => {
    if (res.url().includes('/fonts/') && res.url().endsWith('.woff2') && res.status() === 200) {
      selfHostedFontResponses += 1;
    }
  });

  // 1. Self-hosted fonts & /login >= 44px touch targets (FIX-P1-31, FIX-P1-34)
  await page.goto(base + '/login', { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: /Xuş kelibsiz/ }).waitFor({ state: 'visible' });
  assert.equal(externalFontRequests, 0, 'External Google Fonts requests must be 0');
  assert(selfHostedFontResponses >= 1, `Expected self-hosted .woff2 fonts to load, got ${selfHostedFontResponses}`);
  const loadedFonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return Array.from(document.fonts)
      .filter((f) => f.status === 'loaded')
      .map((f) => f.family.replace(/['"]/g, ''));
  });
  assert(
    loadedFonts.some((f) => f.includes('Plus Jakarta Sans')),
    `Expected Plus Jakarta Sans to load from self-hosted /fonts/, got: ${JSON.stringify(loadedFonts)}`,
  );

  for (const label of [/Unutdingizmi/i, /Röyxatdan ötiş/i]) {
    const box = await page.getByRole('button', { name: label }).boundingBox();
    assert(box && box.height >= 44, `Login control ${label} height must be >= 44px, got ${JSON.stringify(box)}`);
  }
  console.log('PASS FIX-P1-31 self-hosted .woff2 fonts & FIX-P1-34 /login >= 44px targets');

  // 2. /pitch & /demo accessible names, heading hierarchy & keyboard scrubber (FIX-P0-22, FIX-P1-34)
  for (const route of ['/pitch', '/demo']) {
    await page.goto(base + route, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('h1', { state: 'visible' });
    const audit = await page.evaluate(() => {
      const unlabeled = [];
      for (const el of document.querySelectorAll('button, a[href]')) {
        const st = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (st.display === 'none' || st.visibility === 'hidden' || r.width < 1 || r.height < 1) continue;
        const name = (
          el.getAttribute('aria-label') ||
          el.getAttribute('title') ||
          el.textContent ||
          ''
        ).trim();
        if (!name) {
          unlabeled.push({ tag: el.tagName, cls: String(el.className).slice(0, 60) });
        }
      }
      const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6'))
        .filter((el) => {
          const st = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
        })
        .map((el) => Number(el.tagName.slice(1)));
      return { unlabeled, headings };
    });
    assert.deepEqual(audit.unlabeled, [], `Unlabeled controls on ${route}: ${JSON.stringify(audit.unlabeled)}`);
    if (route === '/pitch') {
      const topDemoBtn = page.getByRole('button', { name: /Demo sahifasini oçiş/i });
      const topDemoBox = await topDemoBtn.boundingBox();
      assert(topDemoBox && topDemoBox.height >= 44, `/pitch top CTA height must be >= 44px, got ${JSON.stringify(topDemoBox)}`);
    }
    if (route === '/demo') {
      assert.equal(audit.headings[0], 1, `/demo must start with <h1>, got ${JSON.stringify(audit.headings)}`);
      for (let i = 1; i < audit.headings.length; i += 1) {
        assert(
          audit.headings[i] - audit.headings[i - 1] <= 1,
          `/demo skipped heading level: h${audit.headings[i - 1]} -> h${audit.headings[i]} (${JSON.stringify(audit.headings)})`,
        );
      }
      // Switch to interactive simulation mode to verify player controls + keyboard slider
      const simBtn = page.getByRole('button', { name: /Interaktiv Qadamlar Simulyatori/i });
      await simBtn.waitFor({ state: 'visible' });
      await simBtn.click();
      for (const label of [/Pauza|Ijro etiş/i, /Qayta boşlaş/i, /Ovozni/i]) {
        const ctrl = page.getByRole('button', { name: label });
        await ctrl.waitFor({ state: 'visible' });
        const box = await ctrl.boundingBox();
        assert(box && box.width >= 44 && box.height >= 44, `/demo control ${label} must be >= 44x44px, got ${JSON.stringify(box)}`);
      }
      // Pause playback first so keyboard scrub proves paused slider + chapter sync
      const pauseBtn = page.getByRole('button', { name: /Pauza/i });
      if (await pauseBtn.isVisible()) {
        await pauseBtn.click();
      }
      const slider = page.getByRole('slider', { name: /Demo vaqt|Шкала времени/i });
      await slider.focus();
      const before = Number(await slider.getAttribute('aria-valuenow'));
      await page.keyboard.press('ArrowRight');
      const after = Number(await slider.getAttribute('aria-valuenow'));
      assert(after > before, `Expected keyboard ArrowRight on paused /demo slider to advance value strictly (${before} -> ${after})`);
    }
  }
  console.log('PASS FIX-P0-22 /pitch & /demo accessible names, heading hierarchy & keyboard scrubber');

  // 3. Demo login -> Onboarding non-beginner Diagnostic primary CTA & summary >= 44px (FIX-P2-17, FIX-P1-34)
  await page.goto(base + '/login', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Namuna hisobi bilan kiriş' }).click();
  await page.getByRole('heading', { name: /Özingizga mos fanni tanlang/ }).waitFor({ state: 'visible' });
  await page.getByRole('button', { name: /Matematika fanini tanlaş/ }).click();
  await page.getByRole('heading', { name: /Örganiş rejangiz/ }).waitFor({ state: 'visible' });

  const wrappedControls = await page
    .locator('details')
    .filter({ has: page.locator('#start-goal, #start-minutes') })
    .count();
  assert(wrappedControls === 0, `FIX-P3-01: Onboarding Goal/Daily Time must be expanded without <details>, got ${wrappedControls}`);
  const goalBox = await page.locator('#start-goal').boundingBox();
  const minutesBox = await page.locator('#start-minutes').boundingBox();
  assert(goalBox && goalBox.height >= 44, `Onboarding #start-goal height must be >= 44px, got ${JSON.stringify(goalBox)}`);
  assert(minutesBox && minutesBox.height >= 44, `Onboarding #start-minutes height must be >= 44px, got ${JSON.stringify(minutesBox)}`);

  await page.getByRole('radio', { name: /Bilimimni tekşiraman/ }).check();
  const primarySubmit = page.locator('form button[type="submit"]');
  const primaryText = (await primarySubmit.textContent()) ?? '';
  assert(
    /Tekşiruvni boşlaş|Diagnostika.*boşlaş/i.test(primaryText),
    `Diagnostic onboarding primary CTA must launch assessment, got: ${primaryText}`,
  );
  await page.getByRole('radio', { name: /Mavzuni özim tanlayman/ }).check();
  await page.getByRole('button', { name: 'Ta’lim yölini oçiş' }).click();
  await page.getByRole('heading', { name: /Mening ta’lim yölim/ }).waitFor({ state: 'visible' });
  console.log('PASS FIX-P2-17 Onboarding non-beginner Diagnostic primary CTA');

  // 4. Restricted Admin gate renders <h1> (FIX-P0-22)
  await page.goto(base + '/?view=admin', { waitUntil: 'domcontentloaded' });
  const adminH1 = page.locator('main h1');
  await adminH1.waitFor({ state: 'visible' });
  assert((await adminH1.textContent())?.trim().length > 0, 'Restricted Admin gate must render a visible <h1>');
  console.log('PASS FIX-P0-22 Restricted Admin full-page SectionState renders <h1>');

  // 5. English Roadmap has zero "(DEFERRED)" strings (FIX-P2-17)
  await page.goto(base + '/?view=course-selection', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Ingliz tili fanini tanlaş/ }).click();
  await page.getByRole('radio', { name: /Mavzuni özim tanlayman/ }).check();
  await page.getByRole('button', { name: 'Ta’lim yölini oçiş' }).click();
  await page.getByRole('heading', { level: 1, name: /Mening ta’lim yölim/ }).waitFor({ state: 'visible' });
  const engRoadmapText = (await page.locator('main').textContent()) ?? '';
  assert(!engRoadmapText.includes('(DEFERRED)'), 'English roadmap must not leak "(DEFERRED)" in UI');
  console.log('PASS FIX-P2-17 English CEFR roadmap has zero (DEFERRED) leaks');

  // 6. Progress period buttons >= 44px & Russian localization parity (FIX-P1-34, FIX-P2-18)
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(base + '/?view=progress', { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { level: 1 }).waitFor({ state: 'visible' });
  for (const label of [/7 kun/i, /30 kun/i]) {
    const box = await page.getByRole('button', { name: label }).boundingBox();
    assert(box && box.height >= 44, `Progress period button ${label} must be >= 44px, got ${JSON.stringify(box)}`);
  }

  // Switch to Russian and check Progress, Profile, Onboarding, Yolchi AI user label
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('#interface-language').selectOption('ru');
  await page.waitForFunction(() => document.documentElement.getAttribute('lang') === 'ru');

  await page.goto(base + '/?view=progress', { waitUntil: 'networkidle' });
  await page.getByRole('heading', { level: 1, name: /Результаты обучения/ }).waitFor({ state: 'visible' });
  const ruLoadedFonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return Array.from(document.fonts)
      .filter((f) => f.status === 'loaded')
      .map((f) => f.family.replace(/['"]/g, ''));
  });
  assert(
    ruLoadedFonts.some((f) => f.includes('Inter')),
    `Expected self-hosted Inter Cyrillic font to load on Russian UI, got: ${JSON.stringify(ruLoadedFonts)}`,
  );
  const ruProgress = (await page.locator('main').textContent()) ?? '';
  assert(!ruProgress.includes('Erishildi'), 'Russian ProgressView leaked "Erishildi"');
  assert(!ruProgress.includes('Hisoblanmoqda'), 'Russian ProgressView leaked "Hisoblanmoqda"');

  await page.goto(base + '/?view=profile', { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { level: 1, name: /Профиль/ }).waitFor({ state: 'visible' });
  const ruProfile = (await page.locator('main').textContent()) ?? '';
  assert(!ruProfile.includes('Namuna'), 'Russian ProfileView leaked "Namuna"');
  assert(!ruProfile.includes('Darajani sozlash'), 'Russian ProfileView leaked "Darajani sozlash"');

  await page.goto(base + '/?view=onboarding', { waitUntil: 'domcontentloaded' });
  await page.getByRole('radio').first().check();
  const ruOnboarding = (await page.locator('main').textContent()) ?? '';
  assert(!ruOnboarding.includes('boshlang‘ich dars'), 'Russian OnboardingView leaked Uzbek foundation copy');

  await page.goto(base + '/?view=ai-tutor', { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: /Напишите вопрос Yölçi AI/i }).fill('Помоги с примером');
  await page.getByRole('button', { name: /Отправить вопрос/i }).click();
  await page.getByText('Помоги с примером').waitFor({ state: 'visible' });
  const ruChat = (await page.locator('main').textContent()) ?? '';
  assert(ruChat.includes('Вы'), 'Russian YolchiMessageBubble must label user as "Вы"');
  assert(!/\bSiz\b/.test(ruChat), 'Russian YolchiAIChatView leaked "Siz"');
  console.log('PASS FIX-P2-18 Russian UI localization parity across Progress, Profile, Onboarding & AI Chat');

  assert.equal(externalFontRequests, 0, `Unexpected external Google Fonts requests: ${externalFontRequests}`);
  assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors.join('; ')}`);
  assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`);
  await context.close();
  console.log('W5-B2 E2E A11Y, SELF-HOSTED FONTS & MOBILE UX SUITE PASSED');
} finally {
  await browser.close();
}
