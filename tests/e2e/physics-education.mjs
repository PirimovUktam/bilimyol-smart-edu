import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.BASE_URL;
assert(base, 'Use npm run test:e2e for an isolated demo build.');
const curriculum = JSON.parse(
  await readFile(new URL('../../content/physics/published.json', import.meta.url), 'utf8'),
);

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  reducedMotion: 'reduce',
});
const page = await context.newPage();
const remoteRequests = [];
page.on('request', (request) => {
  if (new URL(request.url()).hostname.endsWith('.supabase.co')) {
    remoteRequests.push(request.url());
  }
});
page.setDefaultTimeout(15000);

const main = page.getByRole('main');
const click = async (name, scope = main) =>
  scope.getByRole('button', { name, exact: false }).first().click();
const heading = async (name) =>
  main.getByRole('heading', { name, exact: false }).first().waitFor({ state: 'visible' });

const PROTECTED_PHYSICS_TOKENS =
  /\b(?:Shift|Ohm|Kirchhoff|Archimedes|Wheatstone|Fahrenheit|Schr[öo]dinger|Mach|Bohr|Rutherford|kWh|mAh|Flashcard|Flashcards)(?=(?:['’]?(?:ni|ga|da|dan|lar(?:i|ni|ga|da|dan)?|ning|i|ini|iga|ida|idan))?\b)/gi;

const toUz = (text) => {
  const saved = [];
  const masked = text
    .replace(/\$\$[\s\S]*?\$\$|\$(?!\s)(?:[^$\n\\]|\\.)+?(?<!\s)\$|\\[a-zA-Z]+/g, (m) => {
      saved.push(m);
      return `__UZ_KEEP_${saved.length - 1}__`;
    })
    .replace(PROTECTED_PHYSICS_TOKENS, (m) => {
      saved.push(m);
      return `__UZ_KEEP_${saved.length - 1}__`;
    });
  const converted = masked
    .replace(/([og])(?:[‘ʻʼ´]|['’`](?=\p{L}))/giu, (_, v) => ({ o: 'ö', O: 'Ö', g: 'ğ', G: 'Ğ' }[v]))
    .replace(/([sc])h/giu, (_, c) => ({ s: 'ş', S: 'Ş', c: 'ç', C: 'Ç' }[c]));
  return converted.replace(/__UZ_KEEP_(\d+)__/g, (_, idx) => saved[Number(idx)]);
};

const setDemoPhysicsLesson = (id) =>
  page.evaluate(
    (lessonId) =>
      localStorage.setItem(
        'bilimyol_demo_started_lessons_by_course',
        JSON.stringify({ course_physics_01: lessonId }),
      ),
    id,
  );

async function assertNoHorizontalOverflow(label) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  assert.ok(
    metrics.scrollWidth <= metrics.innerWidth + 1,
    `Horizontal overflow on ${label}: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`,
  );
}

async function assertWcagContrast(locator, minRatio, label) {
  const result = await locator.first().evaluate((el) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#090E1A';
    ctx.fillRect(0, 0, 1, 1);

    const chain = [];
    let cur = el;
    while (cur && cur.nodeType === 1) {
      chain.push(cur);
      cur = cur.parentElement;
    }
    chain.reverse();
    for (const node of chain) {
      const bg = getComputedStyle(node).backgroundColor;
      if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, 1, 1);
      }
    }
    const [bgR, bgG, bgB] = ctx.getImageData(0, 0, 1, 1).data;

    ctx.fillStyle = `rgb(${bgR}, ${bgG}, ${bgB})`;
    ctx.fillRect(0, 0, 1, 1);
    ctx.fillStyle = getComputedStyle(el).color;
    ctx.fillRect(0, 0, 1, 1);
    const [fgR, fgG, fgB] = ctx.getImageData(0, 0, 1, 1).data;

    const lin = (c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    const lBg = 0.2126 * lin(bgR) + 0.7152 * lin(bgG) + 0.0722 * lin(bgB);
    const lFg = 0.2126 * lin(fgR) + 0.7152 * lin(fgG) + 0.0722 * lin(fgB);
    const ratio = (Math.max(lBg, lFg) + 0.05) / (Math.min(lBg, lFg) + 0.05);
    return {
      ratio: Number(ratio.toFixed(2)),
      fg: `rgb(${fgR},${fgG},${fgB})`,
      bg: `rgb(${bgR},${bgG},${bgB})`,
    };
  });
  assert.ok(
    result.ratio >= minRatio,
    `Low WCAG contrast on ${label}: ${result.ratio}:1 < ${minRatio}:1 (fg=${result.fg}, bg=${result.bg})`,
  );
}

try {
  await context.addInitScript(() =>
    localStorage.setItem(
      'bilimyol_auth_session',
      JSON.stringify({
        isDemoMode: true,
        profile: { id: 'guest_user_01', role: 'student', firstName: 'Fizik' },
      }),
    ),
  );

  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await heading('Qaysi dars aynan sizga mos?');
  await click('Ötkazib yuboriş');
  await heading('Özingizga mos yöldan örganing.');
  await click('Kiriş');
  await heading('Bilim olişni boşlang!');
  await click('Namuna hisobi bilan kiriş');
  await heading('Özingizga mos fanni tanlang');

  // Responsive check on SubjectSelector at 390px mobile and 1440px desktop
  await page.setViewportSize({ width: 390, height: 844 });
  await assertNoHorizontalOverflow('SubjectSelector 390px');
  await page.setViewportSize({ width: 1440, height: 900 });
  await assertNoHorizontalOverflow('SubjectSelector 1440px');

  await click(/Fizika fanini tanlaş/);
  const startFirstLesson = main.getByRole('button', { name: 'Birinçi darsni boşlaş', exact: true });
  assert.equal(
    await startFirstLesson.isEnabled(),
    true,
    'Physics course must default to guided first-lesson route for new learners.',
  );
  await startFirstLesson.click();

  const firstLesson = curriculum.modules[0].lessons[0];
  await heading(toUz(firstLesson.title));

  // External provenance/bibliography must never be exposed in the learner UI
  assert.equal(
    await main.locator('a[href^="https://"]').count(),
    0,
    'External bibliography links must not be shown in the physics learner UI.',
  );

  // Step 1 -> Step 2 (Visual Diagram)
  await click('Keyingi qadam');
  await heading('2. Fizik model');
  await page.setViewportSize({ width: 390, height: 844 });
  await assertNoHorizontalOverflow('PhysicsVisualDiagram 390px');
  await page.setViewportSize({ width: 1440, height: 900 });

  // Steps 2 -> 3 -> 4 -> 5 (Formula step with KaTeX — zero parse errors)
  await click('Keyingi qadam');
  await click('Keyingi qadam');
  await click('Keyingi qadam');
  await heading('5. Formulalar, kattaliklar va SI birliklari');
  assert.ok(
    (await main.locator('.katex').count()) > 0,
    'KaTeX physics formulas must render cleanly.',
  );
  assert.equal(
    await main.locator('.katex-error').count(),
    0,
    'KaTeX formula rendering must produce zero .katex-error elements.',
  );

  // Step 5 -> 6 (Worked examples — rendered once as structured cards, never duplicated) -> 7 (Virtual Laboratory)
  await click('Keyingi qadam');
  await heading('6. Bosqiçma-bosqiç yeçilgan masalalar');
  assert.equal(
    await main.getByText(toUz(firstLesson.workedExamples[0].title), { exact: false }).count(),
    1,
    'Step 6 worked examples must render once as structured cards without duplicate plain-text dump.',
  );
  await click('Keyingi qadam');
  await heading('7. Virtual laboratoriya');

  const labSection = main.locator('[data-physics-lab="measurement_si"]');
  await labSection.waitFor({ state: 'visible' });

  // Responsive check on Virtual Lab at 360px, 390px mobile and 1440px desktop
  await page.setViewportSize({ width: 360, height: 800 });
  await assertNoHorizontalOverflow('PhysicsVirtualLab 360px');
  await page.setViewportSize({ width: 390, height: 844 });
  await assertNoHorizontalOverflow('PhysicsVirtualLab 390px');
  await page.setViewportSize({ width: 1440, height: 900 });
  await assertNoHorizontalOverflow('PhysicsVirtualLab 1440px');

  const nextStepBtn = main.getByRole('button', { name: 'Keyingi qadam', exact: false });
  assert.equal(
    await nextStepBtn.isDisabled(),
    true,
    'Learner must complete the virtual laboratory before advancing.',
  );

  // Select a wrong hypothesis prediction first to verify readable WCAG contrast & that prediction alone cannot bypass experimentation
  const wrongPredIdx = (firstLesson.lab.correctPredictionIndex + 1) % 4;
  const wrongPredBtn = labSection.locator(`[data-prediction-option="${wrongPredIdx}"]`);
  await wrongPredBtn.click();
  await assertWcagContrast(wrongPredBtn, 4.5, 'PhysicsVirtualLab wrong prediction option');
  assert.equal(
    await labSection.getByRole('button', { name: 'Tajriba xulosasini tasdiqlaş', exact: false }).isDisabled(),
    true,
    'Selecting a prediction without running an experiment must keep conclusion confirmation locked.',
  );

  // Log a measurement trial, test reset, then confirm conclusion
  await click('Ölçovni yoziş', labSection);
  await labSection.getByText('Tajriba ölçovlari jadvali (1)').waitFor();

  await click('Qayta boşlaş', labSection);
  assert.equal(
    await nextStepBtn.isDisabled(),
    true,
    'Resetting the virtual lab must re-lock step progression.',
  );

  await labSection.locator(`[data-prediction-option="${firstLesson.lab.correctPredictionIndex}"]`).click();
  await click('Ölçovni yoziş', labSection);
  await click('Tajriba xulosasini tasdiqlaş', labSection);
  await labSection.getByText('Tajriba yakunlandi', { exact: true }).waitFor();
  assert.equal(await nextStepBtn.isEnabled(), true, 'Confirming conclusion must unlock Next Step.');
  await click('Keyingi qadam');

  // Step 8: Test mid-lesson browser reload persistence — must clamp back to Step 7 Virtual Lab so reload never skips unconfirmed lab state
  await heading('8. Grafik tahlil va amaliy tadqiqot');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await heading('7. Virtual laboratoriya');
  const reloadedLab = main.locator('[data-physics-lab="measurement_si"]');
  await reloadedLab.locator(`[data-prediction-option="${firstLesson.lab.correctPredictionIndex}"]`).click();
  await click('Ölçovni yoziş', reloadedLab);
  await click('Tajriba xulosasini tasdiqlaş', reloadedLab);
  await click('Keyingi qadam');

  // Step 8 (Graph analysis & practical activity) -> Step 9 (Common mistakes) -> Step 10 (Visible Mustahkamlaş maşqlari!)
  await heading('8. Grafik tahlil va amaliy tadqiqot');
  await click('Keyingi qadam');
  await heading('9. Tipik xatolar va notöğri tasavvurlar');
  await click('Keyingi qadam');

  // Step 10: Visible Mustahkamlaş maşqlari (Section 5, Item 11)
  await heading('10. Mustahkamlaş maşqlari');
  await main.getByText('Mustahkamlaş maşqi', { exact: true }).waitFor();
  await main.getByRole('heading', { name: toUz(firstLesson.reinforcement.prompt), exact: true }).waitFor();
  await main.locator(`[data-option-index="${firstLesson.reinforcement.correctIndex}"]`).click();
  await click(/TEKŞIRIŞ/i);
  await main.getByText('Töğri javob tanlandi!', { exact: true }).waitFor();
  await click('Keyingi savol');

  // Step 11: Flashcards
  await heading('11. Flashcardlar — faol xotira maşqi');
  await click('Keyingi qadam');

  // Steps 12..16: 5-tier assessment questions (Beginner -> A+ Challenge)
  const questions = firstLesson.quiz;
  assert.equal(questions.length, 5);
  for (const question of questions) {
    await main.getByRole('heading', { name: toUz(question.prompt), exact: true }).waitFor();
    await main.locator(`[data-option-index="${question.correctIndex}"]`).click();
    await click(/TEKŞIRIŞ/i);
    await main.getByText('Töğri javob tanlandi!', { exact: true }).waitFor();
    await click('Keyingi savol');
  }

  // Step 17: Final summary, Milliy Sertifikat Diagnostic Error Analysis + Grade Band, & complete lesson
  await heading('17. Yakuniy xulosa va keyingi qadam');
  const errorAnalysis = main.locator('[data-testid="physics-error-analysis"]');
  await errorAnalysis.waitFor({ state: 'visible' });
  await assertWcagContrast(errorAnalysis.locator('h3'), 4.5, 'PhysicsErrorAnalysis main score heading');
  await errorAnalysis.getByText('6 / 6 (100%)', { exact: false }).waitFor();
  await errorAnalysis.getByText('A+ Daraja', { exact: true }).waitFor();
  const certBand = errorAnalysis.locator('[data-testid="physics-certificate-band"]');
  await certBand.waitFor({ state: 'visible' });
  await certBand.getByText('A+', { exact: true }).waitFor();

  await page.setViewportSize({ width: 360, height: 800 });
  await assertNoHorizontalOverflow('PhysicsErrorAnalysis 360px');
  await page.setViewportSize({ width: 1440, height: 900 });
  await click('Darsni yakunlaş');
  const completion = page.getByRole('dialog', { name: /Dars yakunlandi/ });
  await completion.waitFor();

  const progress = await page.evaluate(() =>
    JSON.parse(sessionStorage.getItem('bilimyol_demo_progress') || '{}'),
  );
  assert.ok(
    progress.profile?.completedLessonIds?.includes('lesson_phys_01_01'),
    'Completed physics lesson progress must persist.',
  );

  await click('Ta’lim yöliga ötiş', completion);
  await main.getByText('1 / 3', { exact: false }).first().waitFor();

  // Check Beginner Foundation Roadmap responsive layout at 390px and 1440px
  await page.setViewportSize({ width: 390, height: 844 });
  await assertNoHorizontalOverflow('PhysicsFoundationRoadmap 390px');
  await page.setViewportSize({ width: 1440, height: 900 });
  await assertNoHorizontalOverflow('PhysicsFoundationRoadmap 1440px');

  // Switch study plan route to Full Map ('map') to verify all 8 modules + 42 virtual labs + SRS Flashcard Hub
  await page.goto(`${base}/?view=onboarding&edit=1`, { waitUntil: 'domcontentloaded' });
  await main.locator('input[name="entry-route"][value="map"]').check({ force: true });
  await main.locator('form button[type="submit"]').click();

  await main.getByText('8 modul · 42 virtual laboratoriya', { exact: false }).waitFor();
  await main.locator('#phys_m01-heading').waitFor();
  await main.locator('#phys_m08-heading').waitFor();

  // Toggle Spaced Repetition (SRS) Flashcard Hub on Roadmap
  const srsBtn = main.locator('button[aria-expanded="false"]').first();
  await srsBtn.click();
  await main.locator('button[aria-expanded="true"]').first().waitFor();

  // Check Full 8-Module + SRS Hub Roadmap responsive layout at 390px mobile and 1440px desktop
  await page.setViewportSize({ width: 390, height: 844 });
  await assertNoHorizontalOverflow('PhysicsFullRoadmap+SRS 390px');
  await page.setViewportSize({ width: 1440, height: 900 });
  await assertNoHorizontalOverflow('PhysicsFullRoadmap+SRS 1440px');

  // Demo mode second-lesson gate check (before explicitly previewing other labs)
  await page.goto(`${base}/?view=lesson&lessonId=lesson_phys_01_02`, {
    waitUntil: 'domcontentloaded',
  });
  await heading('Namuna rejimida birinçi dars oçiq');

  // =========================================================================
  // LIVE HEADLESS CHROMIUM AUDIT OF ALL 42 VIRTUAL LABS + MAGNETIC FIELD LINES
  // =========================================================================
  const allTeachingLessons = curriculum.modules.flatMap((m) => m.lessons);
  assert.equal(allTeachingLessons.length, 42, 'Expected 42 physics teaching lessons to audit live in Chromium.');
  const foundationSet = new Set(curriculum.course.foundationLessonIds);

  for (const lesson of allTeachingLessons) {
    // lesson_phys_01_01 was already walked through all 17 steps above; still audit all remaining 41 + re-verify 01_01 SVG bounds cleanly
    const lessonId = lesson.id;
    const simKind = lesson.lab.simKind;

    await setDemoPhysicsLesson(lessonId);
    await page.goto(`${base}/?view=lesson&lessonId=${lessonId}`, { waitUntil: 'domcontentloaded' });
    await heading('1. Fizik hodisa');

    if (foundationSet.has(lessonId)) {
      for (let s = 0; s < 4; s++) await click('Keyingi qadam');
    } else {
      await main.locator('nav button').nth(4).click();
    }
    await heading('5. Formulalar');
    assert.equal(
      await main.locator('.katex-error').count(),
      0,
      `Zero KaTeX errors expected on ${lessonId}`,
    );

    if (foundationSet.has(lessonId)) {
      await click('Keyingi qadam');
      await click('Keyingi qadam');
    } else {
      await main.locator('nav button').nth(6).click();
    }
    await heading('7. Virtual laboratoriya');

    const activeLab = main.locator(`[data-physics-lab="${simKind}"]`);
    await activeLab.waitFor({ state: 'visible' });
    assert.equal(await main.locator('.katex-error').count(), 0, `Zero KaTeX errors in lab ${simKind}`);

    const apparatusSvg = activeLab.locator('svg[viewBox="0 0 400 220"]').first();
    const box = await apparatusSvg.boundingBox();
    assert.ok(
      box && box.width > 120 && box.height > 70,
      `Apparatus SVG for ${simKind} must render non-degenerate bounds (got ${JSON.stringify(box)})`,
    );

    const hasNaNAttr = await apparatusSvg.evaluate((svgEl) => svgEl.outerHTML.includes('NaN'));
    assert.equal(hasNaNAttr, false, `SVG markup for ${simKind} must not contain NaN coordinates`);

    if (simKind === 'magnetic_induction') {
      const fieldLines = activeLab.locator('[data-magnetic-field-lines="true"]');
      await fieldLines.waitFor({ state: 'visible' });
      const loopCount = await fieldLines.locator('path').count();
      assert.ok(loopCount >= 4, `magnetic_induction must render >=4 closed dipole magnetic field loops, got ${loopCount}`);
    }

    // Verify slider interactivity updates live simulation state & mobile 360px zero overflow
    const firstSlider = activeLab.locator('input[type="range"]').first();
    await firstSlider.evaluate((el) => {
      const input = el;
      input.value = input.max;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const hasNaNAfterMax = await apparatusSvg.evaluate((svgEl) => svgEl.outerHTML.includes('NaN'));
    assert.equal(hasNaNAfterMax, false, `SVG markup for ${simKind} at max slider bound must not contain NaN`);

    await page.setViewportSize({ width: 360, height: 800 });
    await assertNoHorizontalOverflow(`VirtualLab ${simKind} 360px`);
    await page.setViewportSize({ width: 1440, height: 900 });
  }

  // Verify Russian locale (ru) + Dark theme + 360px mobile chrome on wide AC RLC / Transformer lab (Attack 1)
  await page.goto(`${base}/?view=profile`, { waitUntil: 'domcontentloaded' });
  await heading('Profil');
  await click('Qoronği rejimni yoqiş', page);
  await page.locator('#interface-language').selectOption('ru');
  await heading('Профиль');
  assert.equal(await page.locator('html').getAttribute('lang'), 'ru');
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');

  await setDemoPhysicsLesson('lesson_phys_04_08');
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(`${base}/?view=lesson&lessonId=lesson_phys_04_08`, { waitUntil: 'domcontentloaded' });
  await main.locator('[data-physics-lab="ac_transformer_lab"]').waitFor({ state: 'visible' });
  assert.equal(await main.locator('.katex-error').count(), 0, 'Zero KaTeX errors in ru+dark at 360px');
  await assertNoHorizontalOverflow('VirtualLab ac_transformer_lab ru+dark 360px');

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base}/?view=profile`, { waitUntil: 'domcontentloaded' });
  await heading('Профиль');
  await click('Включить светлую тему', page);
  await page.locator('#interface-language').selectOption('uz');
  await heading('Profil');

  // =========================================================================
  // LIVE CHROMIUM VERIFICATION OF 24-QUESTION MULTI-DOMAIN MOCK EXAM & ERROR ANALYSIS
  // =========================================================================
  await setDemoPhysicsLesson('lesson_phys_09_01');
  await page.goto(`${base}/?view=lesson&lessonId=lesson_phys_09_01`, { waitUntil: 'domcontentloaded' });
  await heading('Fizika Milliy Sertifikat A+ Yakuniy Mock Imtihoni');
  await click('Keyingi qadam');

  const mockQuestions = curriculum.finalAssessment.questions;
  assert.equal(mockQuestions.length, 24);
  // Answer 20 out of 24 right (83% -> Grade Band 'A', passing >=80% threshold, leaving 4 missed in M1/M2 for domain diagnostic check)
  for (let i = 0; i < mockQuestions.length; i++) {
    const q = mockQuestions[i];
    await main.getByRole('heading', { name: toUz(q.prompt), exact: true }).waitFor();
    const pickIdx = i < 4 ? (q.correctIndex + 1) % 4 : q.correctIndex;
    await main.locator(`[data-option-index="${pickIdx}"]`).click();
    await click(/TEKŞIRIŞ/i);
    await click('Keyingi savol');
  }

  await heading('Sinov yakuni va xatolar tahlili');
  const mockAnalysis = main.locator('[data-testid="physics-error-analysis"]');
  await mockAnalysis.waitFor({ state: 'visible' });
  await assertWcagContrast(mockAnalysis.locator('h3'), 4.5, 'FinalMockErrorAnalysis main score heading');
  await mockAnalysis.getByText('20 / 24 (83%)', { exact: false }).waitFor();
  await mockAnalysis.locator('[data-testid="physics-certificate-band"]').getByText('A', { exact: true }).waitFor();
  const domainBreakdown = mockAnalysis.locator('[data-testid="physics-domain-breakdown"]');
  await domainBreakdown.waitFor({ state: 'visible' });
  await domainBreakdown.getByText('1-modul · Fizika asoslari', { exact: false }).waitFor();
  await domainBreakdown.getByText('8-modul · Kvant va yadro fizikasi', { exact: false }).waitFor();
  await domainBreakdown.getByText('Mustahkamlaş tavsiya etiladigan bölimlar:', { exact: false }).waitFor();

  await page.setViewportSize({ width: 360, height: 800 });
  await assertNoHorizontalOverflow('FinalMockErrorAnalysis 360px');
  await page.setViewportSize({ width: 1440, height: 900 });

  assert.equal(remoteRequests.length, 0, 'Demo physics session must issue zero remote requests.');

  console.log(
    'PASS physics E2E: 17-step lesson (with visible Step 10 Mustahkamlash mashqlari), WCAG contrast >=4.5:1, reload clamp, KaTeX, live SVG bounds & magnetic field lines across ALL 42 virtual labs, ru 360px check, 24-item multi-domain A+ Mock Exam error analysis & grade band, 360px/390px/1440px zero overflow, and demo gate',
  );
} finally {
  await browser.close();
}
