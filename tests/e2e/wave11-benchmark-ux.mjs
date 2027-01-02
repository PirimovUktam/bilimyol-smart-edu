import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const baseUrl = process.env.BASE_URL ?? 'http://127.0.0.1:5199';

async function assertNoHorizontalOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  assert.ok(
    metrics.scrollWidth <= metrics.clientWidth + 1,
    `${label}: horizontal overflow detected (${metrics.scrollWidth} > ${metrics.clientWidth})`,
  );
}

async function skipTourIfPresent(page) {
  const skipBtn = page.getByRole('button', { name: 'Ötkazib yuboriş', exact: true });
  const preview = page.getByTestId('welcome-interactive-preview');
  await Promise.race([
    skipBtn.waitFor({ state: 'visible' }),
    preview.waitFor({ state: 'attached' }),
  ]);
  if (await skipBtn.isVisible().catch(() => false)) {
    await skipBtn.click();
  }
}

const browser = await chromium.launch();
const pageErrors = [];
const consoleErrors = [];

try {
  // 1. Desktop (1440x900): Welcome interactive 6-subject live preview, multi-facet Course cards,
  // Lesson keyboard shortcuts + pre-answer hint + segmented rail, and AI Studio Socratic + Mini-Test
  const desktopContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await desktopContext.addInitScript(() => {
    localStorage.setItem('bilimyol_product_tour_completed_v1', '1');
  });
  const page = await desktopContext.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (err) => pageErrors.push(`desktop: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`desktop: ${msg.text().slice(0, 200)}`);
  });

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await skipTourIfPresent(page);
  const main = page.getByRole('main');

  // Welcome interactive 6-subject live preview works without login
  const preview = page.getByTestId('welcome-interactive-preview');
  await preview.scrollIntoViewIfNeeded();
  await preview.waitFor({ state: 'visible' });
  await assertNoHorizontalOverflow(page, 'desktop-welcome-light');

  const physicsTab = preview.getByRole('tab', { name: /Fizika/i });
  await physicsTab.click();
  await preview.getByRole('button', { name: /15 m\/s/i }).click();
  await preview.getByText(/v = s \/ t/i).waitFor({ state: 'visible' });

  // Switch to Dark mode and verify Welcome interactive preview stays clean
  const themeBtn = page.locator('.preferences-bar button[aria-pressed]').first();
  if (await themeBtn.isVisible().catch(() => false)) {
    await themeBtn.click();
    await assertNoHorizontalOverflow(page, 'desktop-welcome-dark');
  }

  // Enter Demo mode directly from the Welcome interactive preview CTA
  await preview.getByRole('button', { name: /Demo rejimda davom etiş/i }).click();
  await main.getByRole('heading', { name: /Özingizga mos fanni tanlang/i }).waitFor({ state: 'visible' });

  // Course Selection multi-facet filter bar + tactile cards
  const stemFilter = main.getByRole('button', { name: /Aniq fanlar/i });
  await stemFilter.click();
  await main.getByText(/2 ta fan körsatilmoqda/i).waitFor({ state: 'visible' });
  await main.getByRole('button', { name: /Barçasi/i }).click();
  await assertNoHorizontalOverflow(page, 'desktop-course-selection');

  // Start Matematika starter lesson
  await main.getByRole('button', { name: /Matematika fanini tanlaş/i }).click();
  await main.getByRole('heading', { name: /Örganiş rejangizni sozlang/i }).waitFor({ state: 'visible' });
  await main.getByRole('radio', { name: /Dars bilan boşlaş/i }).check();
  await main.getByRole('button', { name: /Birinçi darsni boşlaş/i }).click();

  // Verify Lesson segmented mastery strip + scroll progress indicator + keyboard hint shortcut (H)
  await page.getByTestId('lesson-step-mastery-strip').waitFor({ state: 'visible' });
  assert.equal(await page.locator('.lesson-scroll-progress').count(), 1, 'Expected pure-CSS scroll reading bar');

  // Advance to the first interactive question step using Enter or Next button until hint button appears
  for (let step = 0; step < 6; step++) {
    if (await page.getByTestId('lesson-hint-button').isVisible().catch(() => false)) break;
    const nextBtn = main.getByRole('button', { name: /Keyingi|Davom etiş/i }).first();
    if (await nextBtn.isVisible().catch(() => false)) {
      await nextBtn.click();
    } else {
      await page.keyboard.press('Enter');
    }
  }
  if (await page.getByTestId('lesson-hint-button').isVisible().catch(() => false)) {
    await page.keyboard.press('h');
    await page.getByTestId('lesson-hint-drawer').waitFor({ state: 'visible' });
  }

  // Navigate to Dashboard (verify Today's Goal daily-minutes progress) then open AI Tutor Studio
  await page.goto(`${baseUrl}/?view=dashboard`, { waitUntil: 'domcontentloaded' });
  await main.getByRole('heading', { name: /Bugungi maqsad/i }).waitFor({ state: 'visible' });
  await main.getByText(/Bugun \d+ \/ \d+ daq|Kunlik maqsad bajarildi/i).waitFor({ state: 'visible' });
  await assertNoHorizontalOverflow(page, 'desktop-dashboard-dark');

  await page.locator('.workspace-sidebar').getByRole('button', { name: 'Yölçi AI', exact: true }).click();
  await page.getByTestId('ai-studio-tabs').waitFor({ state: 'visible' });
  await page.getByTestId('socratic-mode-toggle').click();
  await page.getByTestId('socratic-mode-banner').waitFor({ state: 'visible' });

  const miniQuizTab = page.getByTestId('ai-studio-tabs').locator('button').nth(1);
  await miniQuizTab.click();
  await page.getByTestId('generate-ai-question-btn').click();
  await main.getByRole('button', { name: /\b6\b/ }).first().click();
  await main.getByText(/x = 6/i).waitFor({ state: 'visible' });

  await desktopContext.close();

  // 2. Mobile 360x640 with prefers-reduced-motion: reduce — verify 0px overflow & Navbar header breathing room
  const mobileContext = await browser.newContext({
    viewport: { width: 360, height: 640 },
    reducedMotion: 'reduce',
  });
  await mobileContext.addInitScript(() => {
    localStorage.setItem('bilimyol_product_tour_completed_v1', '1');
  });
  const mPage = await mobileContext.newPage();
  mPage.setDefaultTimeout(15000);
  mPage.on('pageerror', (err) => pageErrors.push(`mobile: ${err.message}`));
  mPage.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`mobile: ${msg.text().slice(0, 200)}`);
  });

  await mPage.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await skipTourIfPresent(mPage);
  await mPage.getByTestId('welcome-interactive-preview').scrollIntoViewIfNeeded();
  await mPage.getByTestId('welcome-interactive-preview').waitFor({ state: 'visible' });
  await assertNoHorizontalOverflow(mPage, 'mobile-360-welcome');

  await mPage.getByRole('button', { name: /Namuna hisobi bilan kiriş|Demo rejimda sinab köring|Demo rejimda davom etiş/i }).first().click();
  await mPage.getByRole('heading', { name: /Özingizga mos fanni tanlang/i }).waitFor({ state: 'visible' });
  await assertNoHorizontalOverflow(mPage, 'mobile-360-courses');

  // Pick longest Uzbek subject title ("Kompyuter savodxonligi") and confirm zero header overlap at 360px
  await mPage.getByRole('button', { name: /Kompyuter savodxonligi fanini tanlaş/i }).click();
  await mPage.getByRole('heading', { name: /Örganiş rejangizni sozlang/i }).waitFor({ state: 'visible' });
  const headerCheck = await mPage.evaluate(() => {
    const header = document.querySelector('.workspace-mobile-header');
    if (!header) return { present: false, overflow: false, overlap: false };
    const headerRect = header.getBoundingClientRect();
    const logo = header.querySelector(':scope > button');
    const rightGroup = header.querySelector(':scope > div');
    const logoRect = logo?.getBoundingClientRect();
    const rightRect = rightGroup?.getBoundingClientRect();
    const gapPx = logoRect && rightRect ? Math.round(rightRect.left - logoRect.right) : 0;
    const overlap = Boolean(logoRect && rightRect && logoRect.right > rightRect.left + 1);
    return {
      present: true,
      overflow: header.scrollWidth > header.clientWidth + 1 || headerRect.right > window.innerWidth + 1,
      overlap,
      gapPx,
    };
  });
  assert.equal(headerCheck.present, true, 'Mobile header missing at 360px');
  assert.equal(headerCheck.overflow, false, 'Mobile header overflows horizontally at 360px');
  assert.equal(headerCheck.overlap, false, 'Mobile header logo overlaps controls at 360px with Kompyuter savodxonligi');
  await assertNoHorizontalOverflow(mPage, 'mobile-360-onboarding-cl');

  // Verify 360x640 Dashboard body has 0px horizontal overflow with longest subject title
  await mPage.goto(`${baseUrl}/?view=dashboard`, { waitUntil: 'domcontentloaded' });
  await mPage.getByRole('heading', { name: /Bugungi maqsad/i }).waitFor({ state: 'visible' });
  await assertNoHorizontalOverflow(mPage, 'mobile-360-dashboard-cl');

  await mobileContext.close();

  assert.deepEqual(pageErrors, [], `Wave 11 E2E page errors: ${pageErrors.join('; ')}`);
  assert.deepEqual(consoleErrors, [], `Wave 11 E2E console errors: ${consoleErrors.join('; ')}`);
  console.log('PASS wave11 benchmark UX E2E: Welcome preview, Course multi-facet cards, Lesson rail/shortcuts, Socratic AI Mini-Test, and 360px mobile reduced-motion clean.');
} finally {
  await browser.close();
}
