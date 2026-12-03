import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const rootDir = process.cwd();
const DEMO_SESSION_KEY = 'bilimyol_demo_session';
const DEMO_BUTTON_RE = /Namuna hisobi|Демо|Demo/i;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
};

function startStaticServer(distDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const pathname = (req.url || '/').split('?')[0];
      let filePath = path.join(distDir, pathname === '/' ? 'index.html' : pathname);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function buildVariant(outDir, envOverrides, mode = 'production') {
  const prevEnv = {};
  for (const [k, v] of Object.entries(envOverrides)) {
    prevEnv[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    const { build } = await import('vite');
    await build({
      mode,
      logLevel: 'error',
      build: { outDir, emptyOutDir: true },
    });
  } finally {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

async function verifyProductionVariant(browser, label, outDir, envOverrides) {
  const absOut = path.resolve(rootDir, outDir);
  await buildVariant(outDir, envOverrides, 'production');
  const { server, baseUrl } = await startStaticServer(absOut);
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.addInitScript(() => {
      localStorage.setItem('bilimyol.product_tour_completed', 'true');
      localStorage.setItem('bilimyol.language', 'uz');
      localStorage.setItem('bilimyol.theme', 'light');
    });
    const page = await context.newPage();
    const demoChunkRequests = [];
    page.on('request', (req) => {
      if (/InMemory-demo-core|InMemoryDemoFacade/i.test(req.url())) {
        demoChunkRequests.push(req.url());
      }
    });

    // 1. /, /login, /register must render 0 Demo buttons (and / must actually render WelcomeView, not ProductTourView)
    for (const routePath of ['/', '/login', '/register']) {
      await page.goto(`${baseUrl}${routePath}`, { waitUntil: 'networkidle' });
      if (routePath === '/') {
        const hasWelcomeCta = await page
          .getByRole('button', { name: /Kirish/i })
          .first()
          .isVisible()
          .catch(() => false);
        assert.equal(
          hasWelcomeCta,
          true,
          `[${label}] Expected WelcomeView (with Kirish button) to render on /, not ProductTourView`,
        );
      }
      const demoButtons = await page.evaluate(() => {
        const re = /Namuna hisobi|Демо|Demo/i;
        return Array.from(document.querySelectorAll('button'))
          .map((b) => (b.textContent || '').trim())
          .filter((text) => re.test(text));
      });
      assert.deepEqual(
        demoButtons,
        [],
        `[${label}] Expected 0 Demo buttons on ${routePath}, found: ${JSON.stringify(demoButtons)}`,
      );
      if (routePath === '/login') {
        const bodyText = await page.evaluate(() => document.body.innerText || '');
        assert.equal(
          /namuna rejimida|деморежим/i.test(bodyText),
          false,
          `[${label}] Expected /login not to instruct users to try demo mode in production`,
        );
      }
    }

    // 1b. Public /demo showcase must not activate Demo auth session or load InMemory-demo-core
    await page.goto(`${baseUrl}/demo`, { waitUntil: 'networkidle' });
    const demoSessionAfterShowcase = await page.evaluate(
      (key) => sessionStorage.getItem(key),
      DEMO_SESSION_KEY,
    );
    assert.equal(
      demoSessionAfterShowcase,
      null,
      `[${label}] Visiting /demo showcase must not create ${DEMO_SESSION_KEY} in production`,
    );

    // 2. Forged bilimyol_demo_session must be purged and redirected to /login on all protected deep links
    for (const protectedPath of [
      '/?view=dashboard',
      '/?view=roadmap',
      '/?view=lesson&lessonId=lesson_math_functions_03',
    ]) {
      await page.evaluate((key) => {
        sessionStorage.setItem(
          key,
          JSON.stringify({
            isDemoMode: true,
            profile: {
              id: 'guest_user_01',
              firstName: 'Foydalanuvchi',
              lastName: '',
              email: 'guest@bilimyol.uz',
              role: 'student',
            },
          }),
        );
      }, DEMO_SESSION_KEY);

      await page.goto(`${baseUrl}${protectedPath}`, { waitUntil: 'networkidle' });
      await page.waitForURL((u) => u.pathname === '/login', { timeout: 10000 });
      const remaining = await page.evaluate((key) => sessionStorage.getItem(key), DEMO_SESSION_KEY);
      assert.equal(
        remaining,
        null,
        `[${label}] Expected forged ${DEMO_SESSION_KEY} to be purged on ${protectedPath}`,
      );
    }

    assert.deepEqual(
      demoChunkRequests,
      [],
      `[${label}] Expected 0 demo facade/core network requests in production, got: ${JSON.stringify(demoChunkRequests)}`,
    );

    await context.close();
    console.log(`[PASS] ${label}: 0 Demo CTAs, forged sessionStorage purged & redirected to /login, 0 demo chunks loaded.`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(absOut, { recursive: true, force: true });
  }
}

async function verifyPreviewVariant(browser) {
  const outDir = 'dist-demo-iso-preview';
  const absOut = path.resolve(rootDir, outDir);
  await buildVariant(
    outDir,
    { VERCEL_ENV: 'preview', VITE_APP_ENV: '', VITE_VERCEL_ENV: '' },
    'production',
  );
  const { server, baseUrl } = await startStaticServer(absOut);
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.addInitScript(() => {
      localStorage.setItem('bilimyol.product_tour_completed', 'true');
      localStorage.setItem('bilimyol.language', 'uz');
      localStorage.setItem('bilimyol.theme', 'light');
    });
    const page = await context.newPage();

    await page.goto(`${baseUrl}/register`, { waitUntil: 'networkidle' });
    const demoBtn = page.getByRole('button', { name: DEMO_BUTTON_RE });
    await demoBtn.waitFor({ state: 'visible', timeout: 10000 });
    await demoBtn.click();

    await page
      .getByRole('heading', { name: /O‘zingizga mos fanni tanlang|Mening kurslarim/ })
      .waitFor({ state: 'visible', timeout: 15000 });
    const stored = await page.evaluate((key) => JSON.parse(sessionStorage.getItem(key) || 'null'), DEMO_SESSION_KEY);
    assert.equal(stored?.isDemoMode, true, '[preview] Expected Demo session to activate on /register click');
    assert.equal(stored?.profile?.id, 'guest_user_01', '[preview] Expected guest_user_01 demo profile');

    await context.close();
    console.log('[PASS] preview (VERCEL_ENV=preview): RegisterView Demo flow preserved end-to-end.');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(absOut, { recursive: true, force: true });
  }
}

const browser = await chromium.launch({ headless: true });
try {
  await verifyProductionVariant(browser, 'production-default', 'dist-demo-iso-prod-default', {
    VERCEL_ENV: '',
    VITE_APP_ENV: '',
    VITE_VERCEL_ENV: '',
  });
  await verifyProductionVariant(browser, 'production-vercel', 'dist-demo-iso-prod-vercel', {
    VERCEL_ENV: 'production',
    VITE_APP_ENV: 'preview', // Even conflicting VITE_APP_ENV=preview must fail closed when VERCEL_ENV=production!
    VITE_VERCEL_ENV: '',
  });
  await verifyProductionVariant(browser, 'production-vercel-conflict', 'dist-demo-iso-prod-vercel-conflict', {
    VERCEL_ENV: 'production',
    VITE_APP_ENV: 'development',
    VITE_VERCEL_ENV: 'preview', // Even conflicting VITE_VERCEL_ENV=preview + VITE_APP_ENV=development must fail closed when VERCEL_ENV=production!
  });
  await verifyPreviewVariant(browser);
  console.log('ALL compiled Production & Preview Demo isolation checks PASSED.');
} finally {
  await browser.close();
}
