import assert from 'node:assert/strict';
import { readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const port = Number(process.env.WAVE5_DEMO_E2E_PORT ?? '5196');
const host = '127.0.0.1';
const useExistingDist = process.env.USE_EXISTING_DIST === '1';
const outDir = useExistingDist ? 'dist' : 'dist-wave5-prod-e2e';
const mode = 'production';

if (!useExistingDist) {
  process.env.VITE_SUPABASE_URL = '';
  process.env.VITE_SUPABASE_ANON_KEY = '';
}

const { build, preview } = await import('vite');
if (!useExistingDist) {
  await build({ mode, build: { outDir } });
}

// Static production bundle guard: non-starter dist/assets/*.js must contain ZERO locked curriculum/placement answer keys.
const assetsDir = join(outDir, 'assets');
const assetFiles = await readdir(assetsDir);
const forbiddenCurriculumChunks = assetFiles.filter((file) =>
  /^(?:published-module-|a[12]-curriculum|b[12]-curriculum|c[12]-curriculum|computerLiteracy-|questions-)/i.test(file),
);
assert.deepEqual(
  forbiddenCurriculumChunks,
  [],
  `Production dist/assets bundled stripped curriculum/question banks: ${forbiddenCurriculumChunks.join(', ')}`,
);

const allowedDefaultFormOrDemoFiles = /^(?:starter-|AdminContentService-|ContentPage-|DemoAITutorService-)/;
const leakedAnswerKeyFiles = [];
for (const file of assetFiles) {
  if (!file.endsWith('.js')) continue;
  if (allowedDefaultFormOrDemoFiles.test(file)) continue;
  const content = await readFile(join(assetsDir, file), 'utf8');
  if (/["']?correct(?:Index|_index)["']?\s*:\s*\d+/.test(content)) {
    leakedAnswerKeyFiles.push(file);
  }
}
assert.deepEqual(
  leakedAnswerKeyFiles,
  [],
  `Production dist/assets leaked numeric answer keys in locked/runtime chunks: ${leakedAnswerKeyFiles.join(', ')}`,
);

const server = await preview({ mode, build: { outDir }, preview: { host, port, strictPort: true } });
const baseUrl = `http://${host}:${port}`;
const browser = await chromium.launch();

try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    reducedMotion: 'reduce',
  });
  await context.addInitScript(() => {
    localStorage.setItem('bilimyol_product_tour_completed_v1', '1');
    window.__onboardingPlanErrorFlashes = [];
    const observer = new MutationObserver(() => {
      if ((document.body?.innerText ?? '').includes('Rejani yuklab')) {
        window.__onboardingPlanErrorFlashes.push(Date.now());
      }
    });
    document.addEventListener('DOMContentLoaded', () => {
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    });
  });
  const page = await context.newPage();
  await page.route('https://fonts.googleapis.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/css', body: '/* E2E font stub */' }),
  );
  await page.route('https://fonts.gstatic.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'font/woff2', body: '' }),
  );
  // Delay roadmap-index chunks slightly so any premature useStudyPlan unavailable-flash race would reproduce.
  await page.route('**/assets/roadmap-index-*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    await route.continue();
  });

  const pageErrors = [];
  const consoleErrors = [];
  const jsAssets = new Map();

  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text().split('\n')[0].slice(0, 240));
    }
  });
  page.on('response', async (response) => {
    try {
      const url = new URL(response.url());
      if (url.origin !== baseUrl || !url.pathname.endsWith('.js')) return;
      if (jsAssets.has(url.pathname)) return;
      const buf = await response.body();
      jsAssets.set(url.pathname, buf.byteLength);
    } catch {
      // Ignore aborted responses during navigation teardown.
    }
  });

  page.setDefaultTimeout(15000);
  const main = page.getByRole('main');

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  const skipTourBtn = page.getByRole('button', { name: 'Ötkazib yuboriş', exact: true });
  const welcomeHeading = main.getByRole('heading', { name: 'Özingizga mos yöldan örganing.' });
  await Promise.race([
    skipTourBtn.waitFor({ state: 'visible' }),
    welcomeHeading.waitFor({ state: 'visible' }),
  ]);
  if (await skipTourBtn.isVisible().catch(() => false)) {
    await skipTourBtn.click();
  }
  await welcomeHeading.waitFor();

  // Enter Demo mode
  const demoEntryBtn = page.getByRole('button', { name: /Demo rejimda sinab köring|Namuna hisobi bilan kiriş/ });
  if (await demoEntryBtn.first().isVisible().catch(() => false)) {
    await demoEntryBtn.first().click();
  } else {
    await main.getByRole('button', { name: 'Kiriş', exact: true }).click();
    await main.getByRole('button', { name: 'Email va parol orqali kiriş' }).click();
    await main.getByRole('button', { name: 'Namuna hisobi bilan kiriş' }).click();
  }
  await main.getByRole('heading', { name: 'Özingizga mos fanni tanlang' }).waitFor();

  // 1. Verify ALL 6 subjects on Onboarding live preview under slow roadmap-index loading:
  // zero "Rejani yuklab bölmadi" error flashes AND zero premature starter-*.js downloads on Onboarding.
  const onboardingSubjects = [
    { name: 'Matematika', expectTitles: ['Qöşiş va ayirişdan boşlaymiz', 'Teng guruhlar va köpaytiriş'] },
    { name: 'Ingliz tili', expectTitles: ['Birinçi inglizça sözlar', 'Men, siz va oddiy gaplar'] },
    { name: 'Mantiq', expectTitles: ['Rost va yolğon gaplar', 'Mulohazani inkor qiliş'] },
    { name: 'Kompyuter savodxonligi', expectTitles: [] },
    { name: 'Fizika', expectTitles: [] },
    { name: 'Turk tili', expectTitles: [] },
  ];

  for (const subject of onboardingSubjects) {
    await page.evaluate(() => {
      window.__onboardingPlanErrorFlashes = [];
    });
    const startersBefore = Array.from(jsAssets.keys()).filter((p) => /\/starter-.*\.js$/.test(p)).length;

    await main.getByRole('button', { name: new RegExp(`${subject.name} fanini tanlaş`) }).click();
    await main.getByRole('heading', { name: 'Örganiş rejangizni sozlang' }).waitFor();
    const previewRegion = main.getByRole('region', { name: /Boşlanğiç reja namunasi|Örganiş rejangiz/ });
    // Wait for first session item list to populate cleanly.
    await previewRegion.locator('ol li').first().waitFor();
    for (const expectedTitle of subject.expectTitles) {
      await previewRegion.getByText(expectedTitle, { exact: false }).waitFor();
    }

    const flashes = await page.evaluate(() => window.__onboardingPlanErrorFlashes);
    assert.equal(
      flashes.length,
      0,
      `${subject.name} Onboarding preview flashed "Rejani yuklab bölmadi" (${flashes.length}x)`,
    );
    assert.equal(
      await main.getByText('Rejani yuklab bölmadi', { exact: false }).count(),
      0,
      `${subject.name} Onboarding preview rendered error card in production Demo mode`,
    );
    const startersAfter = Array.from(jsAssets.keys()).filter((p) => /\/starter-.*\.js$/.test(p)).length;
    assert.equal(
      startersAfter,
      startersBefore,
      `${subject.name} Onboarding preview eagerly fetched a starter lesson bundle before lesson start`,
    );

    await main.getByRole('button', { name: 'Fanlarga qaytiş' }).click();
    await main.getByRole('heading', { name: 'Özingizga mos fanni tanlang' }).waitFor();
  }

  // 2. Start Matematika starter lesson and verify Wave 4 decoded JS budget & lazy boundaries (fresh page for exact cold budget)
  const budgetContext = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    reducedMotion: 'reduce',
  });
  await budgetContext.addInitScript(() => {
    localStorage.setItem('bilimyol_product_tour_completed_v1', '1');
  });
  const budgetPage = await budgetContext.newPage();
  await budgetPage.route('https://fonts.googleapis.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/css', body: '/* E2E font stub */' }),
  );
  await budgetPage.route('https://fonts.gstatic.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'font/woff2', body: '' }),
  );
  const budgetJsAssets = new Map();
  budgetPage.on('pageerror', (err) => pageErrors.push(err.message));
  budgetPage.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text().split('\n')[0].slice(0, 240));
    }
  });
  budgetPage.on('response', async (response) => {
    try {
      const url = new URL(response.url());
      if (url.origin !== baseUrl || !url.pathname.endsWith('.js')) return;
      if (budgetJsAssets.has(url.pathname)) return;
      const buf = await response.body();
      budgetJsAssets.set(url.pathname, buf.byteLength);
    } catch {
      // Ignore aborted responses during navigation teardown.
    }
  });
  budgetPage.setDefaultTimeout(15000);
  const budgetMain = budgetPage.getByRole('main');
  await budgetPage.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  const budgetSkipTour = budgetPage.getByRole('button', { name: 'Ötkazib yuboriş', exact: true });
  const budgetWelcome = budgetMain.getByRole('heading', { name: 'Özingizga mos yöldan örganing.' });
  await Promise.race([
    budgetSkipTour.waitFor({ state: 'visible' }),
    budgetWelcome.waitFor({ state: 'visible' }),
  ]);
  if (await budgetSkipTour.isVisible().catch(() => false)) {
    await budgetSkipTour.click();
  }
  await budgetWelcome.waitFor();
  const budgetDemoBtn = budgetPage.getByRole('button', { name: /Demo rejimda sinab köring|Namuna hisobi bilan kiriş/ });
  if (await budgetDemoBtn.first().isVisible().catch(() => false)) {
    await budgetDemoBtn.first().click();
  } else {
    await budgetMain.getByRole('button', { name: 'Kiriş', exact: true }).click();
    await budgetMain.getByRole('button', { name: 'Email va parol orqali kiriş' }).click();
    await budgetMain.getByRole('button', { name: 'Namuna hisobi bilan kiriş' }).click();
  }
  await budgetMain.getByRole('heading', { name: 'Özingizga mos fanni tanlang' }).waitFor();
  await budgetMain.getByRole('button', { name: /Matematika fanini tanlaş/ }).click();
  await budgetMain.getByRole('heading', { name: 'Örganiş rejangizni sozlang' }).waitFor();
  await budgetMain.getByRole('radio', { name: /Dars bilan boşlaş/ }).check();
  await budgetMain.getByRole('button', { name: 'Birinçi darsni boşlaş' }).click();
  await budgetMain.getByRole('heading', { name: 'Qöşiş va ayirişdan boşlaymiz' }).waitFor();

  const totalJsBytes = Array.from(budgetJsAssets.values()).reduce((sum, n) => sum + n, 0);
  const totalJsMiB = totalJsBytes / (1024 * 1024);
  const flashcardChunks = Array.from(budgetJsAssets.keys()).filter((p) => /flashcard/i.test(p));
  const mathModuleChunks = Array.from(budgetJsAssets.keys()).filter((p) => /published-module-/i.test(p));

  await budgetContext.close();

  assert.equal(flashcardChunks.length, 0, `Unexpected flashcard chunks on demo math starter: ${flashcardChunks.join(', ')}`);
  assert.equal(mathModuleChunks.length, 0, `Unexpected math module chunks on demo math starter: ${mathModuleChunks.join(', ')}`);
  assert.ok(
    totalJsBytes < 2 * 1024 * 1024,
    `Decoded JS budget exceeded 2 MiB: ${totalJsMiB.toFixed(3)} MiB`,
  );
  assert.deepEqual(pageErrors, [], `Page errors detected: ${pageErrors.join('; ')}`);
  assert.deepEqual(consoleErrors, [], `Console errors detected: ${consoleErrors.join('; ')}`);

  console.log(
    `PASS wave5 prod demo smoke: all 6 Onboarding previews clean (0 error flashes, 0 premature starter fetches), decoded JS=${totalJsMiB.toFixed(3)} MiB (< 2 MiB), flashcards=0, published-module=0, leakedKeys=0`,
  );
} finally {
  await browser.close();
  server.httpServer.closeAllConnections?.();
  await new Promise((resolve) => server.httpServer.close(resolve));
  if (!useExistingDist) {
    await rm(outDir, { recursive: true, force: true });
  }
}
