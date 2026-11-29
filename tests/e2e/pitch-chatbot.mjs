import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.BASE_URL;
assert(base, 'Use npm run test:e2e for an isolated demo build.');

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const pageErrors = [];
const consoleErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});
page.setDefaultTimeout(12000);

async function assertNoHorizontalOverflow(routeLabel, width) {
  const metrics = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  assert(
    metrics.scrollWidth <= metrics.clientWidth + 1,
    `${routeLabel} horizontal overflow at ${width}px: ${JSON.stringify(metrics)}`,
  );
}

try {
  // 1. /pitch at 1440x900
  await page.goto(`${base}/pitch`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: /BilimYo‘l Smart Edu/i }).waitFor({ state: 'visible' });
  await assertNoHorizontalOverflow('/pitch', 1440);

  const pitchBodyText = (await page.locator('body').textContent()) ?? '';
  assert(!/Gemini\s*2\.5\s*Flash/i.test(pitchBodyText), 'Stale Gemini 2.5 Flash string found on /pitch');

  // 2. Live #ai-chatbot DOM interaction on /pitch (offline demo build -> honest Demo / Oflayn label)
  const chatSection = page.locator('#ai-chatbot');
  await chatSection.scrollIntoViewIfNeeded();

  const statusBadge = chatSection.getByTestId('pitch-provider-status');
  await statusBadge.waitFor({ state: 'visible' });
  const initialStatus = (await statusBadge.textContent()) ?? '';
  assert(/Demo|Oflayn/i.test(initialStatus), `Expected Demo/Oflayn status, got: ${initialStatus}`);

  const chatInput = chatSection.getByLabel(/Yo‘lchi AI ga savol/i);
  const sendButton = chatSection.getByRole('button', { name: /Savolni yuborish/i });
  await chatInput.fill('Funksiya nima?');
  await sendButton.click();

  await chatSection.getByText('Funksiya nima?', { exact: true }).waitFor({ state: 'visible' });
  await page.waitForFunction(() => {
    const log = document.querySelector('#ai-chatbot [role="log"]');
    return Boolean(log && log.children.length >= 3);
  });

  const postStatus = (await statusBadge.textContent()) ?? '';
  assert(/Demo|Oflayn|zaxira/i.test(postStatus), `Expected honest demo/offline badge, got: ${postStatus}`);
  assert(!/Gemini/i.test(postStatus), `Demo mode must never claim Gemini, got: ${postStatus}`);

  // Sample prompt click
  await chatSection.getByRole('button', { name: /Present Perfect va Past Simple/i }).click();
  await page.waitForFunction(() => {
    const log = document.querySelector('#ai-chatbot [role="log"]');
    return Boolean(log && log.children.length >= 5);
  });

  // 3. /pitch at 390x844 mobile viewport
  await page.setViewportSize({ width: 390, height: 844 });
  await assertNoHorizontalOverflow('/pitch', 390);
  const inputBox = await chatInput.boundingBox();
  const btnBox = await sendButton.boundingBox();
  assert(inputBox && btnBox, 'Chat input and send button must have bounding boxes at 390x844');
  assert(inputBox.height >= 40, `Expected >=40px chat input height, got ${inputBox.height}`);
  assert(Math.abs(inputBox.height - btnBox.height) <= 2, `Input (${inputBox.height}) and send button (${btnBox.height}) heights must match`);

  // 4. /demo honesty & overflow check at 1440x900 & 390x844
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base}/demo`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: /BilimYo‘l Smart Edu Demo Videosi/i }).waitFor({ state: 'visible' });
  await assertNoHorizontalOverflow('/demo', 1440);
  const demoBodyText = (await page.locator('body').textContent()) ?? '';
  assert(!/Gemini\s*2\.5\s*Flash/i.test(demoBodyText), 'Stale Gemini 2.5 Flash string found on /demo');

  await page.setViewportSize({ width: 390, height: 844 });
  await assertNoHorizontalOverflow('/demo', 390);

  assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
  assert.deepEqual(consoleErrors, [], `Unexpected console errors: ${consoleErrors.join('; ')}`);
  console.log('PASS /pitch & /demo E2E: chatbot interaction, honest provider badge, 1440x900 & 390x844 zero overflow/errors');
} finally {
  await browser.close();
}
