import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.BASE_URL;
assert(base, "Set BASE_URL to an isolated offline demo build.");

const RECORD_KEY = "bilimyol.tafakkur-tarmogi.v1";
const HELP_KEY = "bilimyol.tafakkur-help-seen.v1";

// Mirrors the handcrafted level data: inventory order per level and the verified solution.
const LEVELS = [
  { id: "tt-01", inventory: ["a1"], solution: [[1, "a1"]] },
  { id: "tt-02", inventory: ["a1", "a2"], solution: [[1, "a1"], [2, "a2"]] },
  { id: "tt-03", inventory: ["a1", "a2", "a3"], solution: [[1, "a2"]] },
  { id: "tt-04", inventory: ["a1", "a2"], solution: [[3, "a1"]] },
  { id: "tt-05", inventory: ["a1", "a2"], solution: [[2, "a1"]] },
  { id: "tt-06", inventory: ["a1", "a2", "a3"], solution: [[2, "a3"]] },
  { id: "tt-07", inventory: ["a1", "a2", "a3"], solution: [[2, "a1"], [3, "a2"]] },
  { id: "tt-08", inventory: ["a1", "a2", "a3"], solution: [[2, "a1"]] },
  { id: "tt-09", inventory: ["a1", "a2", "a3", "a4"], solution: [[1, "a2"], [6, "a3"], [11, "a4"]] },
  { id: "tt-10", inventory: ["a1", "a2", "a3", "a4"], solution: [[10, "a1"]] },
  { id: "tt-11", inventory: ["a1", "a2", "a3", "a4"], solution: [[14, "a3"], [16, "a2"]] },
  { id: "tt-12", inventory: ["a1", "a2", "a3", "a4", "a5"], solution: [[1, "a1"], [3, "a2"], [4, "a3"]] },
];

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1365, height: 900 } });
const page = await context.newPage();
const pageErrors = [];
const consoleErrors = [];
const remoteRequests = [];
page.on("pageerror", (error) => pageErrors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
page.on("request", (request) => {
  const hostname = new URL(request.url()).hostname;
  if (/(^|\.)supabase\.(co|com)$/i.test(hostname)) remoteRequests.push(request.url());
});

const runButton = () => page.getByRole("button", { name: "Signalni ishga tushirish" });
const cell = (index) => page.locator(`.tf-board button[data-index="${index}"]`);
const tray = () => page.locator(".tf-tray-list .tf-tray-item");

async function place(level, remaining) {
  for (const [index, itemId] of level.solution) {
    const position = remaining.indexOf(itemId);
    assert.ok(position >= 0, `${level.id}: ${itemId} must still be in the tray`);
    await tray().nth(position).click();
    await cell(index).click();
    remaining.splice(position, 1);
  }
}

try {
  await page.goto(base + "/tafakkur", { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Tafakkur tarmog‘i", exact: true }).waitFor();
  assert.equal(new URL(page.url()).pathname, "/tafakkur");

  // First-visit guide: open at first visit, stays closed once seen.
  assert.equal(await page.locator(".tf-help").isVisible(), true);
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), HELP_KEY), "1");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Tafakkur tarmog‘i", exact: true }).waitFor();
  assert.equal(await page.locator(".tf-help").count(), 0, "The guide must not reopen after it was seen.");
  await page.getByRole("button", { name: "Qoida va yordam" }).click();
  assert.equal(await page.locator(".tf-help").isVisible(), true);
  assert.match(await page.locator(".tf-help").innerText(), /Modulni tanlang/);
  assert.match(await page.locator(".tf-help-note").innerText(), /Modulni bosib/);
  await page.getByRole("button", { name: "Qoida va yordam" }).click();

  // Disconnected signal gives readable feedback.
  await runButton().click();
  assert.match(await page.locator(".tf-trace").innerText(), /Yo‘l uzilgan/);

  // Wrong module in tt-02: readable reason, then Backspace removes it.
  await page.locator(".tf-level-card").nth(1).click();
  await tray().nth(0).click();
  await cell(1).click();
  await runButton().click();
  // A lone module cannot bridge source to gate: the failure must explain the broken path.
  assert.match(await page.locator(".tf-trace").innerText(), /Yo‘l uzilgan[\s\S]*uzluksiz yo‘l/);
  await cell(1).click();
  assert.match(await page.locator(".tf-inspector").innerText(), /TANLANGAN MODUL/);
  await page.locator(".tf-next-step").click();
  await page.keyboard.press("Backspace");
  assert.equal(await tray().count(), 2, "Backspace must return the module to the tray.");
  await page.keyboard.press("Escape");

  // Wrong value in tt-03 is reported with the reached value.
  await page.locator(".tf-level-card").nth(2).click();
  await tray().nth(0).click();
  await cell(1).click();
  await runButton().click();
  assert.match(await page.locator(".tf-trace").innerText(), /Manzil 7 ni kutadi, signal 9 keldi/);
  await page.locator(".tf-level-card").nth(0).click();

  // Keyboard: Enter runs from a non-interactive target.
  await tray().nth(0).click();
  await cell(1).click();
  await page.locator(".tf-next-step").click();
  await page.keyboard.press("Enter");
  await page.locator(".tf-win").waitFor();
  assert.match(await page.locator(".tf-win").innerText(), /Darvoza ochildi/);

  // Persistence after the first solve.
  const firstRecord = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), RECORD_KEY);
  assert.ok(firstRecord.results["tt-01"].stars > 0);
  assert.ok(firstRecord.results["tt-01"].attempts >= 1);

  let solved = 1;
  for (let i = 0; i < LEVELS.length - 1; i += 1) {
    const level = LEVELS[i];
    const remaining = [...level.inventory];
    // tt-01 is already solved above; the others are played here.
    if (i > 0) {
      await place(level, remaining);
      await runButton().click();
      await page.locator(".tf-win").waitFor();
      solved += 1;
    }
    await page.getByRole("button", { name: "Keyingi daraja" }).click();
  }

  // Inspector on a fixed module: locked, no actions.
  await page.locator(".tf-level-card").nth(3).click();
  await cell(4).click();
  assert.equal(await page.locator(".tf-inspector-locked").isVisible(), true);
  assert.equal(await page.locator(".tf-inspector-actions").count(), 0);

  // Parameter cycling and removal on a placed module.
  await page.locator(".tf-level-card").nth(1).click();
  await tray().nth(0).click();
  await cell(1).click();
  await cell(1).click();
  const glyphBefore = await page.locator('.tf-board button[data-index="1"] .tf-module-glyph').innerText();
  await page.locator(".tf-inspector-actions button", { hasText: "Keyingi qiymat" }).click();
  const glyphAfter = await page.locator('.tf-board button[data-index="1"] .tf-module-glyph').innerText();
  assert.notEqual(glyphAfter, glyphBefore, "Cycling must change the module value.");
  await page.locator(".tf-inspector-actions button.is-danger").click();
  assert.equal(await page.locator('.tf-board button[data-index="1"] .tf-module-glyph').count(), 0);

  // Toggle module: tt-11 ships an armed "even" filter in its tray.
  await page.locator(".tf-level-card").nth(10).click();
  await tray().nth(0).click();
  await cell(14).click();
  await cell(14).click();
  await page.locator(".tf-inspector-actions button", { hasText: "O‘chirish" }).click();
  assert.match(await page.locator('.tf-board button[data-index="14"] .tf-module-glyph').innerText(), /off/);
  await page.locator(".tf-inspector-actions button", { hasText: "Yoqish" }).click();
  assert.doesNotMatch(await page.locator('.tf-board button[data-index="14"] .tf-module-glyph').innerText(), /off/);
  await page.locator(".tf-inspector-actions button.is-danger").click();

  // Reset restores the level: full tray, no trace, no placed modules.
  await tray().nth(0).click();
  await cell(14).click();
  await runButton().click();
  await page.getByRole("button", { name: "Qayta boshlash" }).click();
  assert.equal(await tray().count(), 4);
  assert.equal(await page.locator(".tf-trace.is-fail, .tf-trace.is-success").count(), 0);
  assert.equal(await page.locator(".tf-board .tf-module-glyph").count(), 2, "Only the level's fixed modules stay after a reset.");

  // Final level completes the network.
  await page.locator(".tf-level-card").nth(11).click();
  const finalLevel = LEVELS[11];
  await place(finalLevel, [...finalLevel.inventory]);
  await runButton().click();
  await page.locator(".tf-win").waitFor();
  assert.match(await page.locator(".tf-next-step").innerText(), /Barcha darajalar yechildi/);
  assert.equal(await page.getByRole("button", { name: "Keyingi daraja" }).count(), 0);

  // Chapter map and record survive a reload.
  const record = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), RECORD_KEY);
  for (const level of LEVELS) assert.ok(record.results[level.id]?.stars > 0, `${level.id} must be recorded.`);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Tafakkur tarmog‘i", exact: true }).waitFor();
  assert.match(await page.locator(".tf-record strong").innerText(), new RegExp(`${LEVELS.length * 3} / ${LEVELS.length * 3}`));
  assert.match(await page.locator(".tf-record").innerText(), new RegExp(`${LEVELS.length} / ${LEVELS.length} daraja yechilgan`));
  assert.equal(await page.locator(".tf-level-card .tf-level-new").count(), 0, "Solved levels must not show YANGI.");
  assert.ok(await page.locator(".tf-level-card .tf-stars .is-on").count() > 0);

  // Responsive: no horizontal overflow at each required width.
  for (const width of [375, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(scrollWidth <= width, `The game must not overflow at ${width}px (got ${scrollWidth}).`);
    const boardBox = await page.locator(".tf-board").boundingBox();
    assert.ok(boardBox && boardBox.width <= width, `The board must fit at ${width}px.`);
  }
  await page.setViewportSize({ width: 375, height: 812 });
  const touchTarget = await page.locator(".tf-cell").first().boundingBox();
  assert.ok(touchTarget && touchTarget.height >= 32, "Cells must stay tappable on mobile.");
  await page.setViewportSize({ width: 1365, height: 900 });

  // Corrupted storage is ignored, the game still loads.
  const corrupted = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  await corrupted.addInitScript((key) => {
    try { localStorage.setItem(key, "{not json"); } catch { /* first blank document */ }
  }, RECORD_KEY);
  const corruptedPage = await corrupted.newPage();
  const corruptedErrors = [];
  corruptedPage.on("pageerror", (error) => corruptedErrors.push(error.message));
  await corruptedPage.goto(base + "/tafakkur", { waitUntil: "domcontentloaded" });
  await corruptedPage.getByRole("heading", { name: "Tafakkur tarmog‘i", exact: true }).waitFor();
  assert.equal(await corruptedPage.locator(".tf-board button").count() > 0, true);
  assert.deepEqual(corruptedErrors, []);
  await corrupted.close();

  // Reduced motion disables the cell transitions.
  const calm = await browser.newContext({ viewport: { width: 1024, height: 768 }, reducedMotion: "reduce" });
  const calmPage = await calm.newPage();
  await calmPage.goto(base + "/tafakkur", { waitUntil: "domcontentloaded" });
  await calmPage.getByRole("heading", { name: "Tafakkur tarmog‘i", exact: true }).waitFor();
  const transition = await calmPage.locator(".tf-cell").first().evaluate((element) => getComputedStyle(element).transitionDuration);
  assert.ok(/^0s|0s$/.test(transition), `Reduced motion must disable transitions (got ${transition}).`);
  await calm.close();

  assert.deepEqual(pageErrors, []);
  assert.deepEqual(consoleErrors, []);
  assert.deepEqual(remoteRequests, []);
  console.log("Tafakkur Tarmog'i E2E passed: 12 levels solved in the browser, wrong answers explained, keyboard controls, inspector, help guide, persistence, corrupted state, responsive widths and reduced motion.");
} finally {
  await browser.close();
}
