import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.BASE_URL;
assert(base, "Set BASE_URL to an isolated offline demo build.");

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1365, height: 900 } });
await context.addInitScript(() => { Math.random = () => 0.5; });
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

try {
  await page.goto(base + "/game", { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Ziyo parvozi" }).waitFor();
  assert.equal(new URL(page.url()).pathname, "/game");
  assert.equal(await page.getByRole("button", { name: "Parvozni boshlash" }).isVisible(), true);
  assert.equal(await page.getByRole("button", { name: /Javobni tekshirish/ }).count(), 0);
  assert.equal(await page.locator("canvas.cosmic-canvas").count(), 1);
  assert.equal(await page.locator(".cosmic-progress-track[role=progressbar]").getAttribute("aria-valuenow"), "0");
  assert.equal(await page.locator(".cosmic-discovery-card").count(), 3);
  assert.equal((await page.locator(".cosmic-codex-count").innerText()).replace(/\s+/g, " ").trim(), "0 / 3");
  assert.equal(await page.getByText("DARAJA 1 / 5").isVisible(), true);
  const soundButton = page.getByRole("button", { name: "Ovozni o‘chirish" });
  await soundButton.click();
  assert.equal(await page.getByRole("button", { name: "Ovozni yoqish" }).getAttribute("aria-pressed"), "false");
  await page.getByRole("button", { name: "Ovozni yoqish" }).click();
  assert.equal(await page.getByRole("button", { name: "Ovozni o‘chirish" }).getAttribute("aria-pressed"), "true");
  await page.getByRole("button", { name: /Qoron/ }).click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark");
  assert.equal(await page.locator("#game-title").evaluate((element) => getComputedStyle(element).color), "rgb(243, 245, 255)");

  await page.getByRole("button", { name: "Parvozni boshlash" }).click();
  const stage = page.locator(".cosmic-stage");
  await stage.focus();
  await page.keyboard.press("ArrowRight");
  assert.match(await page.getByRole("status").innerText(), /3-yo‘lak/);
  await page.keyboard.press("ArrowLeft");
  assert.match(await page.getByRole("status").innerText(), /2-yo‘lak/);
  await page.keyboard.press("Space");

  const progress = page.locator(".cosmic-progress-track[role=progressbar]");
  await page.waitForFunction(() => Number(document.querySelector('.cosmic-progress-track[role="progressbar"]')?.getAttribute("aria-valuenow")) > 0);
  await page.getByRole("button", { name: "Pauza" }).click();
  assert.match(await page.getByRole("status").innerText(), /pauzada/);
  const pausedAt = await progress.getAttribute("aria-valuenow");
  await page.waitForTimeout(280);
  assert.equal(await progress.getAttribute("aria-valuenow"), pausedAt);
  await page.getByRole("button", { name: "Davom etish" }).click();

  await stage.evaluate((element) => {
    element.dispatchEvent(new PointerEvent("pointerdown", {
      bubbles: true, pointerId: 7, pointerType: "touch", clientX: 220, clientY: 300,
    }));
    element.dispatchEvent(new PointerEvent("pointerup", {
      bubbles: true, pointerId: 7, pointerType: "touch", clientX: 165, clientY: 300,
    }));
  });
  assert.match(await page.getByRole("status").innerText(), /1-yo‘lak/);
  await page.getByRole("button", { name: "Sakrash" }).click();
  await page.getByRole("button", { name: "O‘ngga o‘tish" }).click();

  await page.setViewportSize({ width: 320, height: 780 });
  const mobileWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(mobileWidth <= 320, "The mobile game layout must not overflow horizontally.");
  const canvasSize = await page.locator("canvas.cosmic-canvas").evaluate((canvas) => ({
    width: canvas.width,
    height: canvas.height,
  }));
  assert.ok(canvasSize.width > 260 && canvasSize.height >= 300);

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Ziyo parvozi" }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Parvozni boshlash" }).isVisible(), true);
  const record = await page.evaluate(() => localStorage.getItem("bilimyol.cosmic-runner.v1"));
  assert.equal(record, null, "An unfinished run must not be recorded.");

  const fullRunContext = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  await fullRunContext.addInitScript(() => {
    let virtualTime = 0;
    let randomCalls = 0;
    let thirdSectorItem = 0;
    let jumpSent = false;
    const nativeRequestAnimationFrame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => nativeRequestAnimationFrame(() => {
      virtualTime += 80;
      if (!jumpSent && virtualTime >= 37_600) {
        jumpSent = true;
        document.querySelector(".cosmic-stage")?.dispatchEvent(new KeyboardEvent("keydown", {
          key: " ", code: "Space", bubbles: true,
        }));
      }
      callback(virtualTime);
    });
    Math.random = () => {
      const sector = Math.floor(virtualTime / 18_000);
      const phase = randomCalls++ % 3;
      if (phase === 1 || phase === 2) return 0.5;
      if (sector === 1) return 0.9;
      if (sector === 2) return thirdSectorItem++ === 0 ? 0.6 : 0.3;
      return 0.5;
    };
  });
  const fullRunPage = await fullRunContext.newPage();
  const fullRunErrors = [];
  fullRunPage.on("pageerror", (error) => fullRunErrors.push(error.message));
  await fullRunPage.goto(base + "/game", { waitUntil: "domcontentloaded" });
  await fullRunPage.getByRole("button", { name: "Parvozni boshlash" }).click();
  await fullRunPage.getByRole("heading", { name: "Koinot yo‘li zabt etildi!" }).waitFor({ timeout: 25_000 });
  await fullRunPage.waitForFunction(() => document.querySelectorAll('.cosmic-discovery-card[data-discovered="true"]').length === 3);
  const completedRecord = await fullRunPage.evaluate(() =>
    JSON.parse(localStorage.getItem("bilimyol.cosmic-runner.v1")),
  );
  assert.equal(completedRecord.runsPlayed, 1);
  assert.equal(await fullRunPage.locator('.cosmic-discovery-card[data-discovered="true"]').count(), 3);
  assert.ok(completedRecord.bestScore > 0);
  assert.ok(completedRecord.totalStars > 0);
  assert.equal(await fullRunPage.locator(".cosmic-progress-track[role=progressbar]").getAttribute("aria-valuenow"), "100");
  assert.deepEqual(fullRunErrors, []);
  await fullRunPage.reload({ waitUntil: "domcontentloaded" });
  await fullRunPage.getByRole("heading", { name: "Ziyo parvozi" }).waitFor();
  assert.equal(
    await fullRunPage.evaluate(() => localStorage.getItem("bilimyol.cosmic-runner.v1")),
    JSON.stringify(completedRecord),
  );
  await fullRunContext.close();

  assert.deepEqual(pageErrors, []);
  assert.deepEqual(consoleErrors, []);
  assert.deepEqual(remoteRequests, []);
  console.log("Cosmic runner E2E passed: standalone guest route, real canvas, keyboard and touch controls, pause/resume, responsive layout, clean reload, and no backend writes.");
} finally {
  await browser.close();
}
