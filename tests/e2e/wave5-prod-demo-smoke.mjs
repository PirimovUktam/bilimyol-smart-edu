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
  });
  const page = await context.newPage();
  await page.route('https://fonts.googleapis.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/css', body: '/* E2E font stub */' }),
  );
  await page.route('https://fonts.gstatic.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'font/woff2', body: '' }),
  );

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

  // 1. Matematika Onboarding live preview check
  await main.getByRole('button', { name: /Matematika fanini tanlaş/ }).click();
  await main.getByRole('heading', { name: 'Örganiş rejangizni sozlang' }).waitFor();
  const mathPreview = main.getByRole('region', { name: /Boşlanğiç reja namunasi|Örganiş rejangiz/ });
  await mathPreview.getByText('Qöşiş va ayirişdan boşlaymiz', { exact: false }).waitFor();
  await mathPreview.getByText('Teng guruhlar va köpaytiriş', { exact: false }).waitFor();
  assert.equal(
    await main.getByText('Rejani yuklab bölmadi', { exact: false }).count(),
    0,
    'Matematika Onboarding preview must not render error card in production Demo mode',
  );

  // 2. Ingliz tili Onboarding live preview check
  await main.getByRole('button', { name: 'Fanlarga qaytiş' }).click();
  await main.getByRole('heading', { name: 'Özingizga mos fanni tanlang' }).waitFor();
  await main.getByRole('button', { name: /Ingliz tili fanini tanlaş/ }).click();
  await main.getByRole('heading', { name: 'Örganiş rejangizni sozlang' }).waitFor();
  const engPreview = main.getByRole('region', { name: /Boşlanğiç reja namunasi|Örganiş rejangiz/ });
  await engPreview.getByText('Birinçi inglizça sözlar', { exact: false }).waitFor();
  await engPreview.getByText('Men, siz va oddiy gaplar', { exact: false }).waitFor();
  assert.equal(
    await main.getByText('Rejani yuklab bölmadi', { exact: false }).count(),
    0,
    'Ingliz tili Onboarding preview must not render error card in production Demo mode',
  );

  // 3. Start Matematika starter lesson and verify Wave 4 decoded JS budget & lazy boundaries
  await main.getByRole('button', { name: 'Fanlarga qaytiş' }).click();
  await main.getByRole('heading', { name: 'Özingizga mos fanni tanlang' }).waitFor();
  await main.getByRole('button', { name: /Matematika fanini tanlaş/ }).click();
  await main.getByRole('heading', { name: 'Örganiş rejangizni sozlang' }).waitFor();
  await main.getByRole('radio', { name: /Dars bilan boşlaş/ }).check();
  await main.getByRole('button', { name: 'Birinçi darsni boşlaş' }).click();
  await main.getByRole('heading', { name: 'Qöşiş va ayirişdan boşlaymiz' }).waitFor();

  const totalJsBytes = Array.from(jsAssets.values()).reduce((sum, n) => sum + n, 0);
  const totalJsMiB = totalJsBytes / (1024 * 1024);
  const flashcardChunks = Array.from(jsAssets.keys()).filter((p) => /flashcard/i.test(p));
  const mathModuleChunks = Array.from(jsAssets.keys()).filter((p) => /published-module-/i.test(p));

  assert.equal(flashcardChunks.length, 0, `Unexpected flashcard chunks on demo math starter: ${flashcardChunks.join(', ')}`);
  assert.equal(mathModuleChunks.length, 0, `Unexpected math module chunks on demo math starter: ${mathModuleChunks.join(', ')}`);
  assert.ok(
    totalJsBytes < 2 * 1024 * 1024,
    `Decoded JS budget exceeded 2 MiB: ${totalJsMiB.toFixed(3)} MiB`,
  );
  assert.deepEqual(pageErrors, [], `Page errors detected: ${pageErrors.join('; ')}`);
  assert.deepEqual(consoleErrors, [], `Console errors detected: ${consoleErrors.join('; ')}`);

  console.log(
    `PASS wave5 prod demo smoke: Matematika & Ingliz tili Onboarding previews clean, decoded JS=${totalJsMiB.toFixed(3)} MiB (< 2 MiB), flashcards=0, published-module=0, leakedKeys=0`,
  );
} finally {
  await browser.close();
  server.httpServer.closeAllConnections?.();
  await new Promise((resolve) => server.httpServer.close(resolve));
  if (!useExistingDist) {
    await rm(outDir, { recursive: true, force: true });
  }
}
