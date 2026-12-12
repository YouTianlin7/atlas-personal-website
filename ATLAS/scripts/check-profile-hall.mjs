import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const modulePath = process.env.PLAYWRIGHT_MODULE;
const { chromium } = await import(modulePath ? pathToFileURL(resolve(modulePath)).href : "playwright");
const browser = await chromium.launch({
  channel: process.env.REVIEW_CHANNEL || "chrome",
  headless: true,
  args: process.platform === "darwin" ? ["--use-angle=metal"] : [],
});
const base = new URL(process.env.REVIEW_URL || "http://127.0.0.1:5180/");
base.search = "?scene=profile&lang=en";

const stats = (page) => page.evaluate(() => window.atlas.stats());

async function afterRenderedFrames(page, count = 2) {
  const { renderedFrames } = await stats(page);
  await page.waitForFunction((target) => window.atlas.stats().renderedFrames >= target, renderedFrames + count);
}

async function dragToAdjacentLane(page, context, mobile) {
  const start = await page.evaluate(() => {
    const canvas = document.querySelector("#three-scene canvas");
    const bounds = canvas.getBoundingClientRect();
    const lane = window.atlas.stats().dragProjection.lane;
    const positions = [[.61, .35], [.61, .28], [.61, .43], [.75, .35], [.48, .35]];
    return positions.map(([horizontal, vertical]) => ({
      x: bounds.left + bounds.width * horizontal,
      y: bounds.top + bounds.height * vertical,
    })).find(({ x, y }) => {
      const endX = x + lane.x * .86;
      const endY = y + lane.y * .86;
      return document.elementFromPoint(x, y) === canvas && endX > 0 && endX < innerWidth && endY > 0 && endY < innerHeight;
    });
  });
  assert.ok(start, "A visible canvas point has room for a drag into the adjacent lane");
  const { x, y } = start;
  // The loading layer can finish before the opening hall accepts input.
  // Wait for the hall itself to acknowledge a hover before starting the drag.
  const canvas = page.locator("#three-scene canvas");
  let canDrag = false;
  for (let attempt = 0; attempt < 30 && !canDrag; attempt++) {
    await page.mouse.move(x + attempt % 2, y);
    await page.waitForTimeout(100);
    canDrag = await canvas.evaluate(node => ["grab", "pointer"].includes(node.style.cursor));
  }
  assert.ok(canDrag, "The visible hall accepts pointer input after entering");
  const cdp = mobile ? await context.newCDPSession(page) : null;
  if (cdp) await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  else {
    await page.mouse.move(x, y);
    await page.mouse.down();
  }
  await page.waitForFunction(() => window.atlas.stats().holdingArchive, null, { timeout: 2000 });
  const source = await stats(page);
  const direction = source.dragProjection.lane;
  for (let step = 1; step <= 8; step++) {
    const fraction = .86 * step / 8;
    const point = { x: x + direction.x * fraction, y: y + direction.y * fraction };
    if (cdp) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [point] });
    else await page.mouse.move(point.x, point.y);
    await page.waitForTimeout(35);
  }
  const moved = await stats(page);
  assert.equal(moved.selectedCell.lane, source.selectedCell.lane + 1, "A real drag selects the adjacent lane");
  assert.equal(moved.selectedCell.row, source.selectedCell.row, "The drag stays on the same row");
  await page.waitForTimeout(180);
  if (cdp) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
  } else await page.mouse.up();
}

try {
  for (const [width, height, mobile] of [[1440, 900, false], [390, 844, true]]) {
    const viewport = { width, height };
    const context = await browser.newContext({ viewport, hasTouch: mobile, isMobile: mobile, reducedMotion: "no-preference" });
    try {
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.routeWebSocket(/.*/, (socket) => socket.close());
      await page.goto(base.href);
      await page.locator("#loading").waitFor({ state: "detached" });
      await page.waitForFunction(() => {
        const state = window.atlas?.stats();
        return !document.documentElement.hasAttribute("data-starting") && state?.mode === "archive" &&
          state.threeState === "on" && state.renderedFrames > 4 && state.extraction > .1;
      });

      const source = await stats(page);
      assert.equal(source.selected, "AT-001");
      assert.deepEqual(source.profileHall?.representations, ["selected"], "Profile starts with one selected dossier");
      assert.equal(source.profile.caseVisible, true, "The openable case is already in place before extraction");
      const slot = source.profileHall.cell;
      assert.deepEqual(slot, source.selectedCell);

      await page.evaluate(() => {
        window.profileHallTrace = [];
        let lastRenderedFrame = -1;
        const tick = () => {
          const { renderedFrames, selected, profile, profileHall } = window.atlas.stats();
          if (renderedFrames !== lastRenderedFrame) {
            window.profileHallTrace.push({ renderedFrames, selected, caseVisible: profile.caseVisible, ...profileHall });
            lastRenderedFrame = renderedFrames;
          }
          window.profileHallTraceFrame = requestAnimationFrame(tick);
        };
        tick();
      });

      await dragToAdjacentLane(page, context, mobile);
      await page.waitForFunction(() => {
        const state = window.atlas.stats();
        return state.selected !== "AT-001" && !state.archiveMomentum && state.returningFiles === 0;
      });
      // Allow the trace to collect the last displayed frame even if the hall
      // has become stationary and can reuse its composited canvas.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.keyboard.press("ArrowLeft");
      await afterRenderedFrames(page);
      assert.equal((await stats(page)).selected, "AT-001", "Returning selects the original Profile slot");

      for (let turn = 0; turn < 4; turn++) {
        await page.keyboard.press("ArrowRight");
        await afterRenderedFrames(page);
        assert.notEqual((await stats(page)).selected, "AT-001");
        await page.keyboard.press("ArrowLeft");
        await afterRenderedFrames(page);
        assert.equal((await stats(page)).selected, "AT-001");
      }

      const trace = await page.evaluate(() => {
        cancelAnimationFrame(window.profileHallTraceFrame);
        return window.profileHallTrace;
      });
      const renderedForms = new Set();
      for (const frame of trace) {
        assert.deepEqual(frame.cell, slot, "Trace follows the same physical cell across each selection change");
        assert.equal(frame.caseVisible, frame.selected === "AT-001", "The openable case follows the active selection");
        const shouldDraw = frame.inView || frame.selected === "AT-001";
        if (shouldDraw) assert.equal(frame.representations.length, 1, `Profile must occupy its in-view cell on rendered frame ${frame.renderedFrames}`);
        assert.ok(frame.representations.length <= 1, "The hall must not draw duplicate versions of the same cassette");
        for (const form of frame.representations) renderedForms.add(form);
      }
      assert.ok(trace.some((frame) => frame.selected !== "AT-001" && frame.inView), "The trace covers the cell while another document is selected");
      if (!mobile) assert.deepEqual(renderedForms, new Set(["selected", "returning", "instance"]));
      assert.equal(await page.locator("#stage canvas[data-engine]").count(), 1);
      assert.deepEqual(errors, []);
      console.log(`${width} × ${height}: ${trace.length} rendered frames checked through a real drag, return and four quick reversals.`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
