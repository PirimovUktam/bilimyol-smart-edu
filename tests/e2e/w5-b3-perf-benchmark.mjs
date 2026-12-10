import { brotliCompressSync, constants as zlibConstants, gzipSync } from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const rootDir = process.cwd();
const outJsonArg = process.argv[2] || path.join(rootDir, 'dist-perf-out.json');
const port = Number(process.env.PERF_PORT ?? '5288');
const host = '127.0.0.1';
const outDir = 'dist-perf';

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

function parsePngDimensions(buf) {
  if (buf.length < 24) return null;
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < 8; i++) {
    if (buf[i] !== sig[i]) return null;
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function measureMediaAndFlutterAssets() {
  const webEngFiles = walkFiles(path.join(rootDir, 'public', 'lesson-media', 'english'));
  const flutterEngFiles = walkFiles(path.join(rootDir, 'mobile', 'assets', 'lesson_media', 'english'));
  const publicImages = walkFiles(path.join(rootDir, 'public', 'images'));
  const flutterAllAssets = [
    ...walkFiles(path.join(rootDir, 'mobile', 'assets', 'lesson_media')),
    ...walkFiles(path.join(rootDir, 'mobile', 'assets', 'tour')),
  ];

  const sumBytes = (files) => files.reduce((acc, f) => acc + fs.statSync(f).size, 0);
  const byExt = (files, ext) => files.filter((f) => f.toLowerCase().endsWith(ext));

  let totalRgbaBytesFull = 0;
  let totalRgbaBytesDownsampled3x = 0;
  const pngDetails = [];
  for (const f of flutterAllAssets) {
    if (!f.toLowerCase().endsWith('.png')) continue;
    const buf = fs.readFileSync(f);
    const dims = parsePngDimensions(buf);
    if (!dims) continue;
    const rel = path.relative(rootDir, f).replace(/\\/g, '/');
    const rgbaFull = dims.width * dims.height * 4;
    // Target logical display boxes at DPR=2.0..3.0 (DPR=2.625 mid-tier Android, ~360dp logical width):
    // tour: 342x190dp -> 898px width -> capped to intrinsic width
    // lesson_media / flashcard: ~342dp width (900px @ 2.625x) vs 1600x1200 intrinsic!
    const targetCacheWidth = rel.includes('/tour/')
      ? Math.min(dims.width, Math.round(342 * 2.0))
      : Math.min(dims.width, Math.round(342 * 2.5));
    const scale = targetCacheWidth / dims.width;
    const targetCacheHeight = Math.max(1, Math.round(dims.height * scale));
    const rgbaDownsampled = targetCacheWidth * targetCacheHeight * 4;
    totalRgbaBytesFull += rgbaFull;
    totalRgbaBytesDownsampled3x += rgbaDownsampled;
    pngDetails.push({
      file: rel,
      diskBytes: buf.length,
      width: dims.width,
      height: dims.height,
      rgbaFullBytes: rgbaFull,
      rgbaWithCacheWidthBytes: rgbaDownsampled,
    });
  }

  const teamAvatars = walkFiles(path.join(rootDir, 'public', 'images', 'team'));

  return {
    webEnglishAudioWavCount: byExt(webEngFiles, '.wav').length,
    webEnglishAudioM4aCount: byExt(webEngFiles, '.m4a').length,
    webEnglishAudioBytes: sumBytes(webEngFiles.filter((f) => /\.(wav|m4a|mp3|ogg)$/i.test(f))),
    flutterEnglishAudioWavCount: byExt(flutterEngFiles, '.wav').length,
    flutterEnglishAudioM4aCount: byExt(flutterEngFiles, '.m4a').length,
    flutterEnglishAudioBytes: sumBytes(flutterEngFiles.filter((f) => /\.(wav|m4a|mp3|ogg)$/i.test(f))),
    publicImagesCount: publicImages.length,
    publicImagesBytes: sumBytes(publicImages),
    teamAvatarCount: teamAvatars.length,
    teamAvatarBytes: sumBytes(teamAvatars),
    flutterPngCount: pngDetails.length,
    flutterTourDiskBytes: sumBytes(walkFiles(path.join(rootDir, 'mobile', 'assets', 'tour'))),
    flutterDecodedRgbaFullBytes: totalRgbaBytesFull,
    flutterDecodedRgbaCacheWidthBytes: totalRgbaBytesDownsampled3x,
    pngDetails,
  };
}

function measureBundle(buildOutDir) {
  const indexHtmlPath = path.join(buildOutDir, 'index.html');
  const html = fs.readFileSync(indexHtmlPath, 'utf8');
  const assetsDir = path.join(buildOutDir, 'assets');
  const allAssetFiles = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir) : [];

  const assetStats = new Map();
  for (const name of allAssetFiles) {
    const full = path.join(assetsDir, name);
    if (!fs.statSync(full).isFile()) continue;
    const raw = fs.readFileSync(full);
    const gz = gzipSync(raw, { level: 9 });
    const br = brotliCompressSync(raw, {
      params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11 },
    });
    assetStats.set(`/assets/${name}`, {
      name,
      ext: path.extname(name).toLowerCase(),
      rawBytes: raw.length,
      gzipBytes: gz.length,
      brotliBytes: br.length,
    });
  }

  const initialHrefs = [];
  const tagRegex = /<(?:script\b[^>]*?\bsrc|link\b[^>]*?\brel=["'](?:modulepreload|stylesheet)["'][^>]*?\bhref|link\b[^>]*?\bhref=["'][^"']+["'][^>]*?\brel=["'](?:modulepreload|stylesheet)["'])[^>]*>/gi;
  for (const match of html.matchAll(tagRegex)) {
    const tag = match[0];
    const attrMatch = tag.match(/\b(?:src|href)=["']([^"']+)["']/i);
    if (attrMatch && attrMatch[1].startsWith('/assets/')) {
      if (!initialHrefs.includes(attrMatch[1])) {
        initialHrefs.push(attrMatch[1]);
      }
    }
  }

  const initialAssets = initialHrefs.map((href) => assetStats.get(href)).filter(Boolean);
  const lazyAssets = [...assetStats.entries()]
    .filter(([href]) => !initialHrefs.includes(href))
    .map(([, s]) => s)
    .sort((a, b) => b.rawBytes - a.rawBytes);

  const sumField = (arr, field) => arr.reduce((acc, item) => acc + item[field], 0);
  const initialJs = initialAssets.filter((a) => a.ext === '.js');
  const initialCss = initialAssets.filter((a) => a.ext === '.css');
  const allList = [...assetStats.values()];

  return {
    totalAssetCount: allList.length,
    totalRawBytes: sumField(allList, 'rawBytes'),
    totalGzipBytes: sumField(allList, 'gzipBytes'),
    totalBrotliBytes: sumField(allList, 'brotliBytes'),
    initialAssetCount: initialAssets.length,
    initialRawBytes: sumField(initialAssets, 'rawBytes'),
    initialGzipBytes: sumField(initialAssets, 'gzipBytes'),
    initialBrotliBytes: sumField(initialAssets, 'brotliBytes'),
    initialJsRawBytes: sumField(initialJs, 'rawBytes'),
    initialJsGzipBytes: sumField(initialJs, 'gzipBytes'),
    initialJsBrotliBytes: sumField(initialJs, 'brotliBytes'),
    initialCssRawBytes: sumField(initialCss, 'rawBytes'),
    initialCssGzipBytes: sumField(initialCss, 'gzipBytes'),
    initialAssets,
    top15LazyAssets: lazyAssets.slice(0, 15),
  };
}

const PERF_INIT_SCRIPT = () => {
  window.__PERF_METRICS__ = {
    fcp: null,
    lcp: null,
    cls: 0,
    longTasks: [],
    maxEventDuration: null,
  };

  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.name === 'first-contentful-paint' && window.__PERF_METRICS__.fcp === null) {
          window.__PERF_METRICS__.fcp = entry.startTime;
        }
      }
    }).observe({ type: 'paint', buffered: true });
  } catch {}

  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        window.__PERF_METRICS__.lcp = entry.startTime;
      }
    }).observe({ type: 'largest-contentful-paint', buffered: true });
  } catch {}

  try {
    let sessionValue = 0;
    let sessionEntries = [];
    let maxSessionValue = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.hadRecentInput) continue;
        const first = sessionEntries[0];
        const last = sessionEntries[sessionEntries.length - 1];
        if (
          sessionValue &&
          entry.startTime - last.startTime < 1000 &&
          entry.startTime - first.startTime < 5000
        ) {
          sessionValue += entry.value;
          sessionEntries.push(entry);
        } else {
          sessionValue = entry.value;
          sessionEntries = [entry];
        }
        if (sessionValue > maxSessionValue) {
          maxSessionValue = sessionValue;
          window.__PERF_METRICS__.cls = maxSessionValue;
        }
      }
    }).observe({ type: 'layout-shift', buffered: true });
  } catch {}

  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        window.__PERF_METRICS__.longTasks.push({
          startTime: entry.startTime,
          duration: entry.duration,
        });
      }
    }).observe({ type: 'longtask', buffered: true });
  } catch {}

  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (
          window.__PERF_METRICS__.maxEventDuration === null ||
          entry.duration > window.__PERF_METRICS__.maxEventDuration
        ) {
          window.__PERF_METRICS__.maxEventDuration = entry.duration;
        }
      }
    }).observe({ type: 'event', durationThreshold: 16, buffered: true });
  } catch {}
};

async function captureDemoStorageSnapshot(browser, baseUrl, subjectLabel) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (!url.startsWith(baseUrl) && !url.startsWith('data:') && !url.startsWith('blob:')) {
      return route.abort();
    }
    return route.continue();
  });

  await page.goto(`${baseUrl}/login`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Namuna hisobi bilan kirish' }).click();
  await page.getByRole('heading', { name: /O‘zingizga mos fanni tanlang/ }).waitFor({ state: 'visible' });
  await page.getByRole('button', { name: new RegExp(subjectLabel) }).click();
  await page.getByRole('heading', { name: /O‘rganish rejangizni sozlang/ }).waitFor({ state: 'visible' });
  await page.getByRole('radio', { name: /Asoslarini bilaman/ }).check();
  await page.getByRole('button', { name: 'Ta’lim yo‘lini ochish' }).click();
  await page.getByRole('heading', { name: /Mening ta’lim yo‘lim/ }).waitFor({ state: 'visible' });

  const storage = await page.evaluate(() => {
    const local = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k) local[k] = localStorage.getItem(k);
    }
    const session = {};
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k) session[k] = sessionStorage.getItem(k);
    }
    return { local, session };
  });
  await ctx.close();
  return storage;
}

async function runSingleBenchmark(browser, baseUrl, routeSpec, profileSpec) {
  const context = await browser.newContext({
    viewport: profileSpec.viewport,
    deviceScaleFactor: profileSpec.deviceScaleFactor,
    isMobile: profileSpec.isMobile,
    hasTouch: profileSpec.hasTouch,
    serviceWorkers: 'block',
  });

  await context.addInitScript(PERF_INIT_SCRIPT);
  if (routeSpec.storage) {
    await context.addInitScript((snap) => {
      if (snap.local) {
        for (const [k, v] of Object.entries(snap.local)) {
          if (v !== null && v !== undefined) localStorage.setItem(k, String(v));
        }
      }
      if (snap.session) {
        for (const [k, v] of Object.entries(snap.session)) {
          if (v !== null && v !== undefined) sessionStorage.setItem(k, String(v));
        }
      }
    }, routeSpec.storage);
  }

  const page = await context.newPage();
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (!url.startsWith(baseUrl) && !url.startsWith('data:') && !url.startsWith('blob:')) {
      return route.abort();
    }
    return route.continue();
  });

  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.clearBrowserCache');

  const reqMeta = new Map();
  let totalEncodedBytes = 0;
  let jsEncodedBytes = 0;
  let mediaEncodedBytes = 0;
  const loadedChunks = [];

  cdp.on('Network.responseReceived', (ev) => {
    reqMeta.set(ev.requestId, {
      url: ev.response.url,
      mimeType: ev.response.mimeType || '',
      type: ev.type || '',
    });
  });
  cdp.on('Network.loadingFinished', (ev) => {
    const meta = reqMeta.get(ev.requestId);
    const bytes = ev.encodedDataLength || 0;
    totalEncodedBytes += bytes;
    if (meta) {
      if (meta.url.endsWith('.js') || meta.mimeType.includes('javascript')) {
        jsEncodedBytes += bytes;
        const shortName = meta.url.split('/').pop();
        if (shortName) loadedChunks.push({ name: shortName, bytes });
      } else if (
        meta.mimeType.startsWith('audio/') ||
        meta.mimeType.startsWith('video/') ||
        meta.mimeType.startsWith('image/')
      ) {
        mediaEncodedBytes += bytes;
      }
    }
  });

  if (profileSpec.slow4g) {
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
      connectionType: 'cellular4g',
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }

  await page.goto(`${baseUrl}${routeSpec.path}`, { waitUntil: 'load', timeout: 45000 });
  if (routeSpec.waitForText) {
    await page.getByText(routeSpec.waitForText).first().waitFor({ state: 'visible', timeout: 25000 }).catch(() => {});
  }
  await page.waitForTimeout(profileSpec.slow4g ? 1200 : 500);

  // Snapshot pre-interaction CWV (so test click does not pollute LCP)
  const preInteract = await page.evaluate(() => {
    const m = window.__PERF_METRICS__;
    const fcp = m.fcp ?? 0;
    let tbt = 0;
    let maxLongTask = 0;
    for (const t of m.longTasks) {
      if (t.duration > maxLongTask) maxLongTask = t.duration;
      if (t.startTime >= fcp && t.duration > 50) {
        tbt += t.duration - 50;
      }
    }
    return {
      fcp: m.fcp !== null ? Math.round(m.fcp) : null,
      lcp: m.lcp !== null ? Math.round(m.lcp) : null,
      cls: Number((m.cls || 0).toFixed(4)),
      tbt: Math.round(tbt),
      maxLongTask: Math.round(maxLongTask),
    };
  });

  // Trigger 1 lightweight interactive tap/click for INP lab proxy
  const btn = page.locator('button:visible').first();
  if ((await btn.count()) > 0) {
    await btn.click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(150);
  }
  const inpProxy = await page.evaluate(() => {
    const d = window.__PERF_METRICS__.maxEventDuration;
    return d !== null ? Math.round(d) : null;
  });

  await context.close();

  return {
    routeId: routeSpec.id,
    path: routeSpec.path,
    profile: profileSpec.id,
    ...preInteract,
    inpProxy,
    jsTransferBytes: jsEncodedBytes,
    mediaTransferBytes: mediaEncodedBytes,
    totalTransferBytes: totalEncodedBytes,
    loadedJsChunkCount: loadedChunks.length,
  };
}

process.env.VITE_SUPABASE_URL = '';
process.env.VITE_SUPABASE_ANON_KEY = '';

const { build, preview } = await import('vite');
const fullOutDir = path.join(rootDir, outDir);
// Use Vite 'preview' mode (identical minified/tree-shaken production build,
// with non-production Preview Demo mode enabled while production builds stay fail-closed).
const benchMode = 'preview';
await build({ mode: benchMode, build: { outDir } });

const bundleReport = measureBundle(fullOutDir);
const assetReport = measureMediaAndFlutterAssets();

const server = await preview({
  mode: benchMode,
  build: { outDir },
  preview: { host, port, strictPort: true },
});
const baseUrl = `http://${host}:${port}`;
const browser = await chromium.launch();

let routeResults = [];
try {
  const mathDemoStorage = await captureDemoStorageSnapshot(browser, baseUrl, 'Matematika');
  const engDemoStorage = await captureDemoStorageSnapshot(browser, baseUrl, 'Ingliz tili');
  // Ensure roadmap view lands on roadmap, not starter redirect
  engDemoStorage.local['bilimyol.product_tour_completed'] = 'true';
  mathDemoStorage.local['bilimyol.product_tour_completed'] = 'true';

  const routes = [
    { id: 'tour_cold', path: '/', storage: null },
    {
      id: 'welcome_landing',
      path: '/',
      storage: { local: { 'bilimyol.product_tour_completed': 'true' }, session: {} },
    },
    {
      id: 'pitch_showcase',
      path: '/pitch',
      storage: { local: { 'bilimyol.product_tour_completed': 'true' }, session: {} },
    },
    {
      id: 'demo_showcase',
      path: '/demo',
      storage: { local: { 'bilimyol.product_tour_completed': 'true' }, session: {} },
    },
    {
      id: 'dashboard_demo',
      path: '/?view=dashboard',
      storage: mathDemoStorage,
      waitForText: /Mening ta’lim yo‘lim|Boshqaruv/i,
    },
    {
      id: 'roadmap_eng_31nodes',
      path: '/?view=roadmap',
      storage: engDemoStorage,
      waitForText: /Greetings|Salomlashuv|A1/i,
    },
    {
      id: 'lesson_math_graph',
      path: '/?view=lesson&lessonId=lesson_math_functions_03',
      storage: mathDemoStorage,
      waitForText: /Funksiya|2x/i,
    },
    {
      id: 'lesson_eng_audio_fc',
      path: '/?view=lesson&lessonId=lesson_eng_a1_m1_greetings',
      storage: engDemoStorage,
      waitForText: /Greetings|Salomlashuv|Good morning/i,
    },
  ];

  const profiles = [
    {
      id: 'desktop',
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      isMobile: false,
      hasTouch: false,
      slow4g: false,
    },
    {
      id: 'mobile_slow4g_4xcpu',
      viewport: { width: 375, height: 812 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      slow4g: true,
    },
  ];

  for (const routeSpec of routes) {
    for (const profileSpec of profiles) {
      const res = await runSingleBenchmark(browser, baseUrl, routeSpec, profileSpec);
      routeResults.push(res);
      console.log(
        `[${res.profile}] ${res.routeId}: FCP=${res.fcp}ms LCP=${res.lcp}ms CLS=${res.cls} TBT=${res.tbt}ms maxLT=${res.maxLongTask}ms JS=${(res.jsTransferBytes / 1024).toFixed(1)}KB`,
      );
    }
  }

  // Bonus measurement: Russian locale cold landing on Mobile Slow-4G
  const ruRes = await runSingleBenchmark(
    browser,
    baseUrl,
    {
      id: 'welcome_landing_ru',
      path: '/',
      storage: {
        local: {
          'bilimyol.product_tour_completed': 'true',
          'bilimyol.language': 'ru',
        },
        session: {},
      },
    },
    profiles[1],
  );
  routeResults.push(ruRes);
  console.log(
    `[${ruRes.profile}] ${ruRes.routeId}: FCP=${ruRes.fcp}ms LCP=${ruRes.lcp}ms CLS=${ruRes.cls} TBT=${ruRes.tbt}ms`,
  );
} finally {
  await browser.close();
  server.httpServer.closeAllConnections?.();
  await new Promise((resolve) => server.httpServer.close(resolve));
  fs.rmSync(fullOutDir, { recursive: true, force: true });
}

const fullReport = {
  generatedAt: new Date().toISOString(),
  bundle: bundleReport,
  assets: assetReport,
  routes: routeResults,
};
fs.mkdirSync(path.dirname(outJsonArg), { recursive: true });
fs.writeFileSync(outJsonArg, JSON.stringify(fullReport, null, 2));
console.log(`Saved benchmark report to ${outJsonArg}`);
