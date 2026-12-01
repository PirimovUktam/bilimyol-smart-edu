import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.BASE_URL;
assert(base, 'Set BASE_URL (or run via preview harness) to execute w5-b1-a11y-contrast-chrome.mjs');

const browser = await chromium.launch();
const pageErrors = [];
const consoleErrors = [];

const CONTRAST_EVALUATOR = () => {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 1;
  colorCanvas.height = 1;
  const colorCtx = colorCanvas.getContext('2d', { willReadFrequently: true });
  const parseRgba = (str) => {
    const raw = String(str ?? '').trim();
    if (!raw || raw === 'transparent') return [0, 0, 0, 0];
    const m = raw.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
    if (m) {
      return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
    }
    if (colorCtx) {
      colorCtx.clearRect(0, 0, 1, 1);
      colorCtx.fillStyle = raw;
      colorCtx.fillRect(0, 0, 1, 1);
      const data = colorCtx.getImageData(0, 0, 1, 1).data;
      return [data[0], data[1], data[2], data[3] / 255];
    }
    return null;
  };
  const blend = (fg, bg) => {
    const a = fg[3];
    return [
      Math.round(fg[0] * a + bg[0] * (1 - a)),
      Math.round(fg[1] * a + bg[1] * (1 - a)),
      Math.round(fg[2] * a + bg[2] * (1 - a)),
      1,
    ];
  };
  const lum = ([r, g, b]) => {
    const c = [r, g, b].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (fg, bg) => {
    const l1 = lum(fg);
    const l2 = lum(bg);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  const isVisible = (el) => {
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    if (el.classList.contains('sr-only')) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0.5 && rect.height > 0.5;
  };
  const resolveEffectiveBg = (el) => {
    const stack = [];
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const style = getComputedStyle(cur);
      const bg = parseRgba(style.backgroundColor);
      if (bg && bg[3] > 0) stack.push(bg);
      cur = cur.parentElement;
    }
    const bodyBg = parseRgba(getComputedStyle(document.body).backgroundColor) || [255, 255, 255, 1];
    let acc = [bodyBg[0], bodyBg[1], bodyBg[2], 1];
    for (let i = stack.length - 1; i >= 0; i--) {
      acc = blend(stack[i], acc);
    }
    return acc;
  };

  const failures = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const checked = new Set();
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const text = (node.nodeValue || '').trim();
    if (!text) continue;
    const el = node.parentElement;
    if (!el || checked.has(el) || !isVisible(el)) continue;
    checked.add(el);
    const style = getComputedStyle(el);
    // Skip gradient-clipped headings (-webkit-text-fill-color: transparent) where color fallback is verified separately
    if (style.webkitBackgroundClip === 'text' || style.backgroundClip === 'text') continue;
    // Skip disabled controls (WCAG 1.4.3 exempts inactive UI controls)
    if (el.closest('[disabled], [aria-disabled="true"]')) continue;
    const fgRaw = parseRgba(style.color);
    if (!fgRaw || fgRaw[3] === 0) continue;
    // Skip elements sitting on CSS gradient backgrounds where backgroundColor is transparent
    let hasGradientBg = false;
    let p = el;
    while (p && p.nodeType === 1) {
      const ps = getComputedStyle(p);
      if (ps.backgroundImage && ps.backgroundImage.includes('gradient')) {
        hasGradientBg = true;
        break;
      }
      const pBg = parseRgba(ps.backgroundColor);
      if (pBg && pBg[3] >= 0.95) break;
      p = p.parentElement;
    }
    if (hasGradientBg) continue;
    const bg = resolveEffectiveBg(el);
    const fg = blend(fgRaw, bg);
    const r = ratio(fg, bg);
    const fontSize = Number.parseFloat(style.fontSize) || 14;
    const fontWeight = Number.parseInt(style.fontWeight, 10) || 400;
    const isLarge = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
    const minReq = isLarge ? 3.0 : 4.5;
    if (r < minReq) {
      failures.push({
        text: text.slice(0, 60),
        tag: el.tagName.toLowerCase(),
        className: String(el.className || '').slice(0, 100),
        ratio: Number(r.toFixed(2)),
        required: minReq,
        fg: `rgb(${fg[0]},${fg[1]},${fg[2]})`,
        bg: `rgb(${bg[0]},${bg[1]},${bg[2]})`,
      });
    }
  }

  let stickyTop = 0;
  let fixedBottom = 0;
  for (const el of document.querySelectorAll('header, nav')) {
    if (!isVisible(el)) continue;
    const st = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    if (st.position === 'sticky' || st.position === 'fixed') {
      if (rect.top <= 120 && rect.height < 200) {
        stickyTop = Math.max(stickyTop, rect.bottom);
      } else if (rect.bottom >= window.innerHeight - 10 && rect.height < 200) {
        fixedBottom = Math.max(fixedBottom, rect.height);
      }
    }
  }
  return {
    failures,
    stickyChromeTotal: Math.round(stickyTop + fixedBottom),
    stickyTop: Math.round(stickyTop),
    fixedBottom: Math.round(fixedBottom),
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    hasPreferencesBar: Boolean(document.querySelector('.preferences-bar')),
    languageSelectCount: document.querySelectorAll('#interface-language').length,
  };
};

async function setupDemoSession(page) {
  await page.goto(base + '/login', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Namuna hisobi bilan kirish' }).click();
  await page.getByRole('heading', { name: /O‘zingizga mos fanni tanlang/ }).waitFor({ state: 'visible' });
  await page.getByRole('button', { name: /Matematika fanini tanlash/ }).click();
  await page.getByRole('heading', { name: /O‘rganish rejangizni sozlang/ }).waitFor({ state: 'visible' });
  await page.getByRole('radio', { name: /Asoslarini bilaman/ }).check();
  await page.getByRole('button', { name: 'Ta’lim yo‘lini ochish' }).click();
  await page.getByRole('heading', { name: /Mening ta’lim yo‘lim/ }).waitFor({ state: 'visible' });
}

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  await page.route('https://fonts.googleapis.com/**', (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }),
  );
  await page.route('https://fonts.gstatic.com/**', (r) => r.abort());

  await setupDemoSession(page);

  const publicAndWorkspaceRoutes = [
    { label: 'pitch', url: '/pitch' },
    { label: 'demo', url: '/demo' },
    { label: 'dashboard', url: '/?view=dashboard', workspace: true },
    { label: 'course-selection', url: '/?view=course-selection', workspace: true },
    { label: 'onboarding', url: '/?view=onboarding', workspace: true },
    { label: 'placement', url: '/?view=placement', workspace: true },
    { label: 'roadmap', url: '/?view=roadmap', workspace: true },
    { label: 'knowledge-map', url: '/?view=knowledge-map', workspace: true },
    { label: 'lesson', url: '/?view=lesson&lessonId=lesson_math_algebra_01' },
    { label: 'ai-tutor', url: '/?view=ai-tutor', workspace: true },
    { label: 'progress', url: '/?view=progress', workspace: true },
    { label: 'profile', url: '/?view=profile', workspace: true },
  ];

  // 1. Contrast audit across Light & Dark modes at 1440x900
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => {
      localStorage.setItem('bilimyol.theme', t);
    }, theme);
    for (const route of publicAndWorkspaceRoutes) {
      await page.goto(base + route.url, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('main h1, main h2', { state: 'visible' });
      const res = await page.evaluate(CONTRAST_EVALUATOR);
      assert(
        res.scrollWidth <= res.clientWidth + 1,
        `Overflow on ${route.label} (${theme} 1440): ${res.scrollWidth} > ${res.clientWidth}`,
      );
      assert.equal(
        res.failures.length,
        0,
        `WCAG contrast failures on ${route.label} (${theme}): ${JSON.stringify(res.failures.slice(0, 6))}`,
      );
      if (route.workspace) {
        assert.equal(res.hasPreferencesBar, false, `Workspace ${route.label} must not mount .preferences-bar`);
        assert.equal(res.languageSelectCount, 1, `Workspace ${route.label} must have exactly 1 #interface-language`);
      }
    }
  }
  console.log('PASS WCAG AA contrast (Light & Dark, 12 routes = 24 states, 0 failures)');

  // 1b. Verify .fade-up animation finishes cleanly without locking .edtech-card-hover -6px lift
  const motionCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  const motionPage = await motionCtx.newPage();
  motionPage.setDefaultTimeout(12000);
  await motionPage.route('https://fonts.googleapis.com/**', (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }),
  );
  await motionPage.route('https://fonts.gstatic.com/**', (r) => r.abort());
  await setupDemoSession(motionPage);
  await motionPage.goto(base + '/?view=dashboard', { waitUntil: 'domcontentloaded' });
  const hoverCard = motionPage.locator('.edtech-card-hover').first();
  await hoverCard.waitFor({ state: 'visible' });
  await motionPage.waitForTimeout(950);
  await hoverCard.hover();
  await motionPage.waitForTimeout(260);
  const hoverTransform = await hoverCard.evaluate((el) => getComputedStyle(el).transform);
  assert(
    hoverTransform.includes('-6'),
    `Expected .edtech-card-hover:hover to apply translateY(-6px), got transform=${hoverTransform}`,
  );
  await motionCtx.close();
  console.log('PASS .edtech-card-hover lifts -6px after .fade-up entrance finishes');

  // 2. Mobile sticky chrome <= 132px & zero overflow across 375x812, 320x568, 768x1024
  await page.evaluate(() => localStorage.setItem('bilimyol.theme', 'light'));
  for (const vp of [
    { width: 375, height: 812 },
    { width: 320, height: 568 },
    { width: 768, height: 1024 },
  ]) {
    await page.setViewportSize(vp);
    for (const url of ['/?view=dashboard', '/?view=roadmap', '/?view=knowledge-map', '/?view=profile']) {
      await page.goto(base + url, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('main h1, main h2', { state: 'visible' });
      const res = await page.evaluate(CONTRAST_EVALUATOR);
      assert(
        res.scrollWidth <= res.clientWidth + 1,
        `Horizontal overflow at ${vp.width}x${vp.height} on ${url}: ${res.scrollWidth} > ${res.clientWidth}`,
      );
      assert.equal(res.hasPreferencesBar, false, `No separate .preferences-bar at ${vp.width}x${vp.height} on ${url}`);
      assert(
        res.stickyChromeTotal <= 132,
        `Mobile sticky chrome on ${url} at ${vp.width}x${vp.height} exceeded 132px: ${res.stickyChromeTotal}px (top=${res.stickyTop}, bottom=${res.fixedBottom})`,
      );
      assert.equal(res.languageSelectCount, 1, `Unique #interface-language at ${vp.width}x${vp.height} on ${url}`);
    }
  }
  console.log('PASS Mobile sticky chrome <= 132px & zero overflow on 375x812, 320x568, 768x1024');

  // 3. Dashboard "Bilim xaritasi" tile -> /?view=knowledge-map + segmented toggle
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(base + '/?view=dashboard', { waitUntil: 'domcontentloaded' });
  await page.getByRole('main').getByRole('button', { name: 'Bilim xaritasi' }).click();
  await page.getByRole('heading', { level: 1, name: /Bilim xaritasi/ }).waitFor({ state: 'visible' });
  assert(page.url().includes('view=knowledge-map'), `Expected view=knowledge-map, got ${page.url()}`);

  // Segmented toggle back to Roadmap
  await page
    .getByRole('main')
    .getByRole('navigation', { name: /Ta’lim yo‘li|Bilim xaritasi/i })
    .getByRole('button', { name: 'Ta’lim yo‘li' })
    .click();
  await page.getByRole('heading', { level: 1, name: /Mening ta’lim yo‘lim/ }).waitFor({ state: 'visible' });
  console.log('PASS Dashboard Bilim xaritasi tile & Roadmap/Knowledge-Map segmented toggle');

  // 4. Cross-course lesson deep link 1-tap switch
  await page.goto(base + '/?view=lesson&lessonId=lesson_eng_starter', { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { level: 1, name: /Dars noto‘g‘ri fanda/ }).waitFor({ state: 'visible' });
  await page.getByRole('button', { name: /Ingliz tili.*ochish/i }).click();
  await page.getByRole('heading', { name: /Birinchi inglizcha so‘zlar/ }).waitFor({ state: 'visible' });
  console.log('PASS Cross-course lesson 1-tap switch opens English lesson');

  // 5. English CEFR Roadmap Light & Dark contrast check (was 34 failures!)
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => localStorage.setItem('bilimyol.theme', t), theme);
    await page.goto(base + '/?view=roadmap', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('main h1', { state: 'visible' });
    const res = await page.evaluate(CONTRAST_EVALUATOR);
    assert.equal(
      res.failures.length,
      0,
      `English Roadmap contrast failures (${theme}): ${JSON.stringify(res.failures.slice(0, 6))}`,
    );
  }
  console.log('PASS English CEFR Roadmap Light & Dark contrast (0 failures)');

  assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors.join('; ')}`);
  assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`);
  await context.close();
  console.log('W5-B1 E2E A11Y, CONTRAST & CHROME SUITE PASSED');
} finally {
  await browser.close();
}
