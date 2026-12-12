import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const modulePath = process.env.PLAYWRIGHT_MODULE;
const { chromium } = await import(modulePath ? pathToFileURL(resolve(modulePath)).href : "playwright");
const browser = await chromium.launch({ channel: process.env.REVIEW_CHANNEL || "chrome", headless: true });
const base = process.env.REVIEW_URL || "http://127.0.0.1:5181/";

async function openHall(page, query) {
  await page.goto(`${base}?lang=zh&${query}`);
  await page.locator("#loading").waitFor({ state: "detached" });
  await page.locator(".read-file").waitFor({ state: "visible" });
}

async function settledFolder(page) {
  await page.waitForFunction(() => {
    const stage = document.querySelector("#stage");
    const root = document.querySelector("#archive-folder");
    return !stage.dataset.folderTransfer && !root.hidden && !root.querySelector(".archive-folder-side").inert &&
      !root.getAnimations({ subtree: true }).some(animation => animation.playState === "running");
  });
}

async function openPaper(page, id) {
  await page.locator(`[data-folder-chapter="${id}"]`).click();
  await page.waitForFunction(chapter => {
    const sheet = document.querySelector(".archive-folder-paper");
    return new URL(location.href).searchParams.get("chapter") === chapter && !sheet.hidden && !sheet.inert;
  }, id);
  assert.equal(new URL(page.url()).searchParams.get("chapter"), id);
}

function archiveCoverage(page) {
  return page.evaluate(() => {
    const stats = window.atlas?.stats();
    return stats && { count: stats.archiveCount, bounds: stats.poolBounds };
  });
}

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.routeWebSocket(/.*/, socket => socket.close());
  await openHall(page, "scene=knowledge&select=AT-021");
  assert.equal(await page.locator("#subject-rail, .subject-link").count(), 0);
  await page.evaluate(() => {
    const canvas = document.querySelector("#three-scene canvas");
    const haze = document.querySelector("#stage > .archive-atmosphere");
    window.folderContinuity = {
      canvas, haze, buffer: [canvas.width, canvas.height],
      world: window.atlas?.stats().sceneId,
      cassette: window.atlas?.stats().selectedCaseId,
      frames: [],
    };
    const sample = () => {
      const { frames, canvas, haze } = window.folderContinuity;
      const data = window.atlas?.stats().folderLift;
      frames.push({
        spatial: document.getElementById("stage").hasAttribute("data-folder"),
        sameCanvas: document.querySelector("#three-scene canvas") === canvas,
        sameHaze: document.querySelector("#stage > .archive-atmosphere") === haze,
        buffer: [canvas.width, canvas.height],
        data,
      });
      window.folderContinuity.frame = requestAnimationFrame(sample);
    };
    sample();
  });
  await page.locator(".read-file").click();
  const stage = page.locator("#stage");
  await page.waitForFunction(() => document.getElementById("stage").dataset.folderTransfer === "enter");
  if (await page.evaluate(() => Boolean(window.atlas))) {
    await page.waitForFunction(() => {
      const lift = window.atlas.stats().folderLift;
      return lift?.caseVisible && lift.seal > .05 && lift.seal < .95;
    });
  }
  await settledFolder(page);
  assert.equal(await stage.getAttribute("data-folder"), "AT-021");
  assert.equal(await page.locator("#stage canvas[data-engine]").count(), 1);
  assert.equal(await page.locator("#archive-folder").getAttribute("data-spatial"), "");
  assert.equal(await page.locator(".archive-folder-position").isVisible(), false);
  assert.equal(await page.locator(".archive-folder-backdrop").isVisible(), false);
  await openPaper(page, "AT-023");
  await page.locator(".archive-folder-paper-content .katex").first().waitFor({ state: "attached" });
  await openPaper(page, "AT-025");
  await page.waitForFunction(() => document.querySelector(".archive-folder-paper h3").textContent === "正交投影");
  await page.locator(".archive-folder-back").click();
  await page.locator(".archive-folder-paper").waitFor({ state: "hidden" });
  assert.equal(new URL(page.url()).searchParams.has("chapter"), false);
  await page.locator(".archive-folder-back").click();
  await page.waitForFunction(() => document.getElementById("stage").dataset.folderTransfer === "return");
  await page.waitForFunction(() => !document.getElementById("stage").dataset.folder);
  assert.equal(new URL(page.url()).searchParams.get("select"), "AT-021");
  const trace = await page.evaluate(() => {
    const { frame, frames, world, cassette, buffer } = window.folderContinuity;
    cancelAnimationFrame(frame);
    return { frames, world, cassette, buffer };
  });
  assert.ok(trace.frames.every(frame => frame.sameCanvas && frame.sameHaze &&
    frame.buffer.every((dimension, axis) => dimension === trace.buffer[axis])),
  "Extraction, opening, reading, and return retain the hall canvas, haze, and drawing buffer");
  if (trace.world) {
    const active = trace.frames.filter(frame => frame.spatial && frame.data).map(frame => frame.data);
    assert.ok(active.length && active.every(frame => frame.id === trace.cassette && frame.sceneId === trace.world && frame.caseVisible));
    const { width, height } = await stage.evaluate(element => ({ width: element.clientWidth, height: element.clientHeight }));
    const inTransit = active.filter(frame => frame.arrival > .15 && frame.arrival < .95);
    const offscreen = inTransit.filter(({ corners }) => {
      const xs = corners.map(([x]) => x), ys = corners.map(([, y]) => y);
      return Math.max(...xs) <= 0 || Math.min(...xs) >= width || Math.max(...ys) <= 0 || Math.min(...ys) >= height;
    });
    assert.ok(inTransit.length > 3, "The trace covers the moving case");
    assert.deepEqual(offscreen.slice(0, 3).map(({ arrival, corners }) => ({ arrival, corners })), [],
      "The live case stays in the camera frame while it is extracted and returned");
    assert.ok(active.some(frame => frame.opening > .95 && frame.reading > .95 && frame.pageVisible));
  }
  await openHall(page, "scene=observatory&select=AT-013");
  const hallCoverage = await archiveCoverage(page);
  await page.locator(".read-file").click();
  await settledFolder(page);
  const folderCoverage = await archiveCoverage(page);
  await openPaper(page, "overview");
  const paperCoverage = await archiveCoverage(page);
  if (hallCoverage) {
    assert.ok(folderCoverage.count > 0 && paperCoverage.count > 0);
    assert.notDeepEqual(folderCoverage, hallCoverage, "The overhead folder camera packs its own visible archive rows");
    assert.notDeepEqual(paperCoverage, folderCoverage, "The reading camera repacks the rows after the folder moves");
  }
  assert.deepEqual(errors, []);
  await context.close();

  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  const mobile = await phone.newPage();
  mobile.on("pageerror", error => errors.push(error.message));
  await openHall(mobile, "scene=observatory&select=AT-015");
  await mobile.locator(".read-file").click();
  await settledFolder(mobile);
  assert.equal(await mobile.locator("#archive-folder h2").textContent(), "社会观察");
  await openPaper(mobile, "notes");
  assert.match(await mobile.locator(".archive-folder-paper-content").textContent(), /公共长椅/);
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await mobile.reload();
  await mobile.locator(".archive-folder-paper").waitFor({ state: "visible" });
  assert.match(await mobile.locator(".archive-folder-paper-content").textContent(), /公共长椅/);
  await mobile.locator(".archive-folder-back").click();
  await mobile.locator(".archive-folder-paper").waitFor({ state: "hidden" });
  await mobile.locator(".archive-folder-back").click();
  await mobile.locator("#archive-folder").waitFor({ state: "hidden" });
  assert.deepEqual(errors, []);
  await phone.close();

  const appearance = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  await appearance.addInitScript(() => {
    if (!localStorage.getItem("atlas-settings")) localStorage.setItem("atlas-settings", JSON.stringify({ colorTheme: "dark" }));
  });
  const preferences = await appearance.newPage();
  preferences.on("pageerror", error => errors.push(error.message));
  await openHall(preferences, "scene=observatory&select=AT-013");
  assert.notEqual(await preferences.locator("html").getAttribute("data-dark-surface"), "true");
  await preferences.getByRole("button", { name: "设置", exact: true }).click();
  await preferences.locator(".terminal-modal").waitFor({ state: "visible" });
  assert.equal(await preferences.locator("[data-color-theme], .theme-settings").count(), 0);
  await preferences.keyboard.press("Escape");
  await preferences.locator(".terminal-modal").waitFor({ state: "hidden" });
  const next = preferences.locator(".space-orbit");
  assert.equal((await next.innerText()).trim(), "时间之环");
  await next.click();
  const daylight = preferences.locator('#memory-space.time-ring[data-time-theme="light"][data-time-ready="true"]');
  const night = preferences.locator('#memory-space.time-ring[data-time-theme="dark"]');
  // Browsers may serialize color-mix() as color(srgb …) or rgb(…).
  const paperColor = node => {
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.fillStyle = getComputedStyle(node).backgroundColor;
    ctx.fillRect(0, 0, 1, 1);
    return Array.from(ctx.getImageData(0, 0, 1, 1).data);
  };
  // The ring opens in daylight even when the browser still has the old archive theme preference.
  await daylight.waitFor({ state: "visible" });
  assert.equal((await next.innerText()).trim(), "思想手稿");
  assert.equal(await next.getAttribute("data-night"), null);
  await preferences.locator(".time-ring__pull").click();
  await night.waitFor({ state: "visible" });
  assert.deepEqual(await night.evaluate(paperColor), [40, 45, 46, 255]);
  assert.equal(await next.getAttribute("data-night"), "");
  assert.notEqual(await preferences.locator("html").getAttribute("data-dark-surface"), "true");
  await preferences.goBack();
  await preferences.locator(".read-file").waitFor({ state: "visible" });
  assert.equal((await next.innerText()).trim(), "时间之环");
  assert.equal(await next.getAttribute("data-night"), null);
  assert.notEqual(await preferences.locator("html").getAttribute("data-dark-surface"), "true");
  await preferences.goto(new URL("memory?lang=zh", base).href);
  await daylight.waitFor({ state: "visible" });
  assert.deepEqual(await daylight.evaluate(paperColor), [241, 240, 235, 255]);
  assert.equal(await next.getAttribute("data-night"), null);
  assert.notEqual(await preferences.locator("html").getAttribute("data-dark-surface"), "true");
  assert.deepEqual(errors, []);
  await appearance.close();
  console.log("Folder continuity, overhead archive coverage, mobile reading, light archive settings, and independent dark time ring passed.");
} finally {
  await browser.close();
}
