import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { openingTiming as timing } from "../src/opening-timing.ts";

const modulePath = process.env.PLAYWRIGHT_MODULE;
const { chromium } = await import(modulePath ? pathToFileURL(resolve(modulePath)).href : "playwright");
const browser = await chromium.launch({
  channel: process.env.REVIEW_CHANNEL || "chrome",
  headless: true,
  args: process.platform === "darwin" ? ["--use-angle=metal"] : [],
});
const base = process.env.REVIEW_URL || "http://127.0.0.1:5180/";
const failures = [];
const openingTimeout = Math.ceil((timing.duration + 8) * 1000);
const flightTime = progress => timing.sceneEntry + progress * (timing.flightEnd - timing.sceneEntry);

async function sample(page) {
  await page.evaluate(() => {
    window.introSamples = [];
    let originalFilaments;
    function tick() {
      const stage = document.querySelector("#stage");
      const loading = document.querySelector("#loading");
      const boot = document.querySelector("#boot");
      const canvas = document.querySelector("#three-scene canvas");
      const filaments = [...document.querySelectorAll(".intro-filament")];
      if (!originalFilaments && filaments.length) originalFilaments = filaments;
      const filament = filaments[0];
      const engraving = document.querySelector(".intro-engraving");
      const engravingOpacity = engraving ? Number(getComputedStyle(engraving).opacity) : 0;
      const paperOpacity = boot ? Number(getComputedStyle(boot).opacity) : 1;
      const stats = window.atlas?.stats();
      const hud = stage ? Number(getComputedStyle(stage).getPropertyValue("--you-hud")) : 0;
      const mode = stage?.dataset.mode;
      const title = hud > .8 || mode === "archive" ? document.querySelector("#record-title")?.getBoundingClientRect() : undefined;
      const signature = document.querySelector(".intro-title");
      const letters = signature?.querySelectorAll(".intro-word span");
      window.introSamples.push({
        mode,
        paper: paperOpacity,
        loading: loading ? Number(getComputedStyle(loading).opacity) : null,
        width: stage?.clientWidth,
        height: stage?.clientHeight,
        canvas: canvas ? [canvas.width, canvas.height, canvas.clientWidth, canvas.clientHeight].join("x") : null,
        camera: stats?.cameraPosition,
        fov: stats?.fieldOfView,
        time: stats?.bootTime,
        selected: stats?.selected,
        hud,
        title: title && [title.x, title.y, title.width, title.height],
        signatureOpacity: letters?.length === 3 ? Math.min(Number(getComputedStyle(signature).opacity),
          ...Array.from(letters, letter => Number(getComputedStyle(letter).opacity))) : 0,
        curtain: stage ? parseFloat(getComputedStyle(stage).getPropertyValue("--you-curtain")) : 111,
        ink: filament ? Number(getComputedStyle(filament).opacity) * engravingOpacity : 0,
        filamentCount: filaments.length,
        sameFilaments: Boolean(originalFilaments && filaments.length === originalFilaments.length &&
          filaments.every((node, index) => node === originalFilaments[index])),
        sealPresent: Boolean(document.querySelector(".intro-seal")),
        allInkVisible: filaments.length > 0 && filaments.every(node => {
          const style = getComputedStyle(node);
          return Number(style.opacity) * engravingOpacity * paperOpacity > .98 &&
            style.visibility === "visible" && style.display !== "none" &&
            style.stroke !== "none" && parseFloat(style.strokeWidth) > 0;
        }),
      });
      window.introSampleFrame = requestAnimationFrame(tick);
    }
    tick();
  });
}

function assertContinuousMark(frames) {
  const identity = frames.filter(frame => frame.time >= 5 && frame.time <= timing.unfold[0] + 1.4);
  const fullyVisible = identity.filter(frame => frame.signatureOpacity === 1);
  assert.ok(fullyVisible.at(-1)?.time - fullyVisible[0]?.time >= 1.8,
    "The complete You wordmark stays fully visible for about two seconds");
  assert.ok(identity.some(frame => frame.time < 5.5) && identity.some(frame => frame.time > timing.unfold[0] + .9),
    "The gathered mark and its unwinding are both sampled");
  assert.ok(identity.every(frame => frame.filamentCount === 19 && frame.sameFilaments),
    "The same nineteen path objects continuously gather, form the mark and unwind");
  assert.ok(identity.every(frame => !frame.sealPresent && frame.allInkVisible),
    "No independent solid mark or hidden line layer replaces the moving ink");
}

async function assertUninterruptedOpening(page, viewport) {
  assert.equal(await page.locator('#skip, .mobile-entry, [data-action="skip"]').count(), 0, "The opening must have no skip controls on desktop or mobile");
  assert.equal(await page.locator("#stage").getAttribute("data-mode"), "boot");
  assert.equal(await page.locator(".intro-seal").count(), 0, "The mark is made by the original strokes, without a replacement object");
  assert.ok(await page.locator(".intro-filament").evaluateAll(nodes => nodes.every(node => {
    const style = getComputedStyle(node);
    return style.strokeDasharray === "none" && style.opacity === "1";
  })), "The entry strokes move in as continuous opaque paths");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await page.keyboard.press("/");
  await page.mouse.click(viewport.width / 2, viewport.height / 2);
  await page.waitForTimeout(1000);
  assert.equal(await page.locator("#stage").getAttribute("data-mode"), "boot", "Keys and clicks must not end the opening early");
}

try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, reducedMotion: "no-preference", serviceWorkers: "block" });
    const page = await context.newPage();
    await page.routeWebSocket("**", socket => socket.close());
    page.on("pageerror", error => failures.push(error.message));
    await page.goto(`${base}?intro=1`);
    await sample(page);
    await page.waitForFunction(() => window.atlas?.stats().startup === "started");
    await page.waitForSelector("#loading", { state: "detached" });
    await assertUninterruptedOpening(page, viewport);
    await page.waitForFunction(() => document.querySelector("#stage").dataset.mode === "archive", null, { timeout: openingTimeout });
    await page.waitForFunction(() => window.introSamples.some(frame => frame.mode === "archive"));
    const frames = await page.evaluate(() => {
      cancelAnimationFrame(window.introSampleFrame);
      return window.introSamples;
    });
    const loadedFrames = frames.filter(frame => frame.loading !== null);
    if (loadedFrames.length) assert.ok(loadedFrames.at(-1).loading < .12, "Loading layer must finish fading before removal");
    const bootFrames = frames.filter(frame => frame.mode === "boot");
    assertContinuousMark(bootFrames);
    assert.ok(bootFrames.at(-1).time >= timing.duration - .1, "The first visit must play the full opening");
    assert.ok(bootFrames.at(-1).paper < .01, "Opening must reach transparency before handoff");
    const activeFrames = frames.filter(frame => frame.mode === "boot" || frame.mode === "archive");
    assert.equal(new Set(activeFrames.map(frame => `${frame.width}x${frame.height}`)).size, 1, "Stage must keep the same dimensions through opening");
    assert.equal(new Set(activeFrames.map(frame => frame.canvas).filter(Boolean)).size, 1, "Canvas must keep the same resolution through opening");
    const journey = frames.filter(frame => frame.camera && frame.time >= flightTime(.19));
    assert.ok(journey.length > 1, "The running camera is sampled throughout the flight");
    const distance = (a, b) => Math.hypot(...a.map((value, index) => value - b[index]));
    assert.ok(distance(journey[0].camera, journey.at(-1).camera) > 10, "The camera must visibly fly across the live archive");
    const early = frames.find(frame => frame.camera && frame.time >= flightTime(.125) && frame.time < flightTime(.16));
    const crossing = frames.find(frame => frame.camera && frame.time >= flightTime(.27) && frame.time < flightTime(.31));
    assert.ok(early && crossing, "The revealed foreground and its fast crossing are both sampled");
    assert.ok(early.fov > journey.at(-1).fov * 4, "Visible foreground flight starts with a short lens");
    assert.ok(distance(early.camera, crossing.camera) > 20, "The opening crosses the archive rapidly while the curtain is gone");
    const stopped = frames.findLast(frame => frame.mode === "boot" && frame.camera);
    const interactive = frames.find(frame => frame.mode === "archive" && frame.camera);
    assert.ok(distance(stopped.camera, interactive.camera) < .02, "The final film frame and first interactive frame must share their camera");
    assert.ok(stopped.title && interactive.title && distance(stopped.title, interactive.title) < .5,
      "The archive title stays in the same position and keeps the same size across the opening handoff");
    assert.equal(stopped.selected, "AT-001", "The flight must finish on the personal dossier");
    assert.ok(bootFrames.some(frame => frame.time >= timing.sceneEntry && frame.curtain < 40 && frame.ink > .05 && frame.paper > .9),
      "The outgoing ink stays visible while the real archive foreground is revealed");
    assert.ok(bootFrames.some(frame => frame.paper < .01 && frame.hud < .05), "The flight needs an unobstructed view before the navigation arrives");

    await Promise.all([
      page.waitForURL(url => url.searchParams.get("intro") === "replay"),
      page.keyboard.press("y"),
    ]);
    await sample(page);
    await page.waitForFunction(() => window.atlas?.stats().startup === "started");
    await page.waitForSelector("#loading", { state: "detached" });
    await assertUninterruptedOpening(page, viewport);
    await page.waitForFunction(() => document.querySelector("#stage").dataset.mode === "archive", null, { timeout: openingTimeout });
    const replayFrames = await page.evaluate(() => {
      cancelAnimationFrame(window.introSampleFrame);
      return window.introSamples.filter(frame => frame.mode === "boot");
    });
    assertContinuousMark(replayFrames);
    const replay = replayFrames.at(-1);
    assert.ok(replay.time >= timing.duration - .1, "Replay must play the full opening");
    assert.equal(replay.selected, "AT-001", "Replay must finish on the personal dossier");
    assert.equal(await page.locator("#three-scene canvas").count(), 1);
    await page.goto(base);
    await page.waitForFunction(() => window.atlas?.stats().startup === "started");
    assert.equal(await page.locator("#stage").getAttribute("data-mode"), "archive", "Returning visitor must enter the hall directly");
    await context.close();
    console.log(`Full opening, replay, no skip controls, return visit passed at ${viewport.width} × ${viewport.height}`);
  }
  const context = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block" });
  const page = await context.newPage();
  page.on("pageerror", error => failures.push(error.message));
  await page.goto(`${base}?intro=1`);
  await page.waitForFunction(() => window.atlas?.stats().startup === "started");
  assert.equal(await page.locator("#stage").getAttribute("data-mode"), "archive");
  await context.close();
  assert.deepEqual(failures, []);
  console.log("Reduced motion and browser error checks passed");
} finally {
  await browser.close();
}
