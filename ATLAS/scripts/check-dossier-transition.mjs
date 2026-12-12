import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const modulePath = process.env.PLAYWRIGHT_MODULE;
const { chromium } = await import(modulePath ? pathToFileURL(resolve(modulePath)).href : "playwright");
const browser = await chromium.launch({ channel: process.env.REVIEW_CHANNEL || "chrome", headless: true });
const base = process.env.REVIEW_URL || "http://127.0.0.1:5180/";
const errors = [];
const stageCanvas = "#stage canvas[data-engine]";

async function ready(page, query) {
  page.on("pageerror", error => errors.push(error.message));
  await page.routeWebSocket(/.*/, socket => socket.close());
  await page.goto(`${base}${query}`);
  await page.locator("html[data-starting]").waitFor({ state: "detached" });
  await page.locator("#loading").waitFor({ state: "detached" });
}

async function settled(page, view) {
  await page.waitForFunction(expected => {
    const stage = document.querySelector("#stage");
    const root = document.querySelector("#dossier-root");
    const layers = { overview: ".dossier-overview", orbit: ".dossier-orbit", reading: ".dossier-reading" };
    return stage.dataset.dossier === expected && !stage.dataset.dossierTransfer &&
      !root.querySelector(layers[expected]).inert;
  }, view);
}

async function continuousHandoff(page) {
  await page.waitForFunction(() => Boolean(document.querySelector("#stage").dataset.dossierTransfer));
  assert.equal(await page.locator(stageCanvas).count(), 1, "The live scene must keep one WebGL canvas throughout the transfer");
  assert.equal(await page.locator("#dossier-transfer-veil").count(), 0, "The transition must use the live scene");
  assert.equal(await page.locator(".dossier-overview").isVisible(), false, "The closed overview never appears during travel");
}

async function settledHall(page) {
  await page.waitForFunction(() => {
    const stage = document.querySelector("#stage");
    return !stage.dataset.dossier && !stage.dataset.dossierTransfer && stage.dataset.mode === "archive";
  });
}

async function verifyHallReturn(page, hallSize) {
  await page.evaluate(canvasSelector => {
    const stage = document.querySelector("#stage");
    const hall = document.querySelector("#archive-ui");
    const dossier = document.querySelector("#dossier-root");
    const arrivingHaze = dossier.querySelector(".dossier-hall-haze");
    const hallHaze = stage.querySelector(":scope > .archive-atmosphere");
    const canvas = document.querySelector(canvasSelector);
    const size = () => [canvas.width, canvas.height];
    const haze = (element) => ({
      opacity: Number(getComputedStyle(element).opacity),
      background: getComputedStyle(element, "::before").backgroundImage,
    });
    const trace = {
      startSize: size(), dimensionWrites: [], sameCanvas: true, fade: [],
      inspectLanding: Boolean(window.atlas), landing: [], lastReturnHaze: null, firstHall: null, resumed: [],
    };
    const logWrites = mutations => trace.dimensionWrites.push(...mutations.map(record => record.attributeName));
    const observer = new MutationObserver(logWrites);
    observer.observe(canvas, { attributes: true, attributeFilter: ["width", "height"] });
    let request;
    const sample = (ms = performance.now()) => {
      trace.sameCanvas &&= document.querySelector(canvasSelector) === canvas && document.querySelectorAll(canvasSelector).length === 1;
      if (stage.dataset.dossierTransfer === "return") {
        const opacity = Number(getComputedStyle(hall).opacity);
        trace.fade.push({ opacity, inert: hall.inert });
        const frame = window.atlas?.stats().dossier;
        if (frame) {
          trace.landing.push({
            progress: frame.arrival,
            usedHallRenderer: frame.renderingHallLanding,
            cameraPosition: frame.cameraPosition,
            fieldOfView: frame.fieldOfView,
          });
        }
        if (opacity > .85) trace.lastReturnHaze = haze(arrivingHaze);
      } else if (trace.fade.length && !stage.dataset.dossier && !stage.dataset.dossierTransfer) {
        const frame = window.atlas?.stats();
        trace.firstHall ??= {
          ms,
          mode: stage.dataset.mode,
          canvasInHall: canvas.parentElement?.id === "three-scene",
          size: size(),
          opacity: Number(getComputedStyle(hall).opacity),
          inert: hall.inert,
          dossierHidden: dossier.hidden,
          haze: haze(hallHaze),
          cameraPosition: frame?.cameraPosition,
          fieldOfView: frame?.fieldOfView,
        };
        if (frame) trace.resumed.push({ ms, cameraPosition: frame.cameraPosition });
        if (ms - trace.firstHall.ms >= 140) return;
      }
      request = requestAnimationFrame(sample);
    };
    window.dossierReturnTrace = trace;
    window.stopDossierReturnTrace = () => {
      cancelAnimationFrame(request);
      logWrites(observer.takeRecords());
      observer.disconnect();
      return trace;
    };
    sample();
  }, stageCanvas);
  await page.keyboard.press("Escape");
  await continuousHandoff(page);
  await page.waitForFunction(() => window.dossierReturnTrace.firstHall !== null);
  await page.waitForFunction(() => !window.dossierReturnTrace.inspectLanding ||
    window.dossierReturnTrace.resumed.at(-1)?.ms >= window.dossierReturnTrace.firstHall.ms + 140);
  const trace = await page.evaluate(() => window.stopDossierReturnTrace());
  assert.ok(trace.sameCanvas, "The same WebGL canvas survives the full return");
  assert.deepEqual(trace.dimensionWrites, [], "The handoff never resets the canvas drawing buffer at a fixed viewport");
  assert.deepEqual(trace.firstHall.size, trace.startSize, "The drawing buffer dimensions stay fixed while returning");
  assert.deepEqual(trace.firstHall.size, hallSize, "The first hall frame has its original dimensions");
  assert.ok(trace.fade[0].opacity < .05 && trace.fade.some(frame => frame.opacity > .05 && frame.opacity < .95)
    && trace.fade.at(-1).opacity > .85, "The hall interface fades in before the scene handoff");
  assert.ok(trace.fade.every(frame => frame.inert), "The returning interface is still inert during the fade");
  const firstHall = trace.firstHall;
  assert.equal(firstHall.mode, "archive");
  assert.ok(firstHall.canvasInHall && firstHall.dossierHidden && !firstHall.inert && firstHall.opacity > .95,
    "The first hall frame restores the live canvas and interactive archive controls");
  assert.ok(trace.lastReturnHaze && Math.abs(trace.lastReturnHaze.opacity - firstHall.haze.opacity) < .02,
    "The background haze has the same opacity before and after the handoff");
  assert.equal(trace.lastReturnHaze.background, firstHall.haze.background,
    "The returning and settled hall use the same background haze gradient");

  if (trace.inspectLanding) {
    const landing = trace.landing.filter(frame => frame.progress <= .24);
    assert.ok(landing.some(frame => frame.progress > .045 && frame.usedHallRenderer),
      "The live hall's render path starts before the cassette reaches its slot");
    assert.ok(landing.every(frame => frame.usedHallRenderer),
      "The live hall's render path stays active throughout the landing");
    const endpoint = landing.findLast(frame => frame.progress <= .045 && frame.usedHallRenderer);
    assert.ok(endpoint, "The trace contains a rendered hall frame before the return has finished");
    const cameraGap = Math.hypot(...endpoint.cameraPosition.map((position, axis) => position - firstHall.cameraPosition[axis]));
    assert.ok(cameraGap < .1, `The return finishes at the hall camera position (gap: ${cameraGap})`);
    const lensGap = Math.abs(endpoint.fieldOfView - firstHall.fieldOfView);
    assert.ok(lensGap < .05, `The hall keeps the landing frame's field of view (gap: ${lensGap}°)`);
    for (const frame of trace.resumed.filter(frame => frame.ms - firstHall.ms < 120)) {
      const gap = Math.hypot(...frame.cameraPosition.map((position, axis) => position - firstHall.cameraPosition[axis]));
      assert.ok(gap < .30, `The resumed camera eases out of the landing pose (gap: ${gap})`);
    }
  }
}

async function traceStart(page) {
  return page.evaluate(() => {
    if (!window.atlas) return false;
    window.dossierTrace = [];
    window.sampleDossier = () => {
      const state = window.atlas.stats();
      const overview = document.querySelector(".dossier-overview");
      window.dossierTrace.push({
        ...(state.dossier || state.profile),
        transfer: document.querySelector("#stage").dataset.dossierTransfer,
        view: document.querySelector("#stage").dataset.dossier,
        overviewVisible: overview.getClientRects().length > 0 && getComputedStyle(overview).visibility === "visible",
        title: document.querySelector("#dossier-document-title")?.textContent,
      });
    };
    const sample = () => {
      window.sampleDossier();
      window.dossierTraceFrame = requestAnimationFrame(sample);
    };
    sample();
    return true;
  });
}

async function traceEnd(page) {
  return page.evaluate(() => {
    cancelAnimationFrame(window.dossierTraceFrame);
    window.sampleDossier?.();
    return window.dossierTrace || [];
  });
}

async function interruptHandoff(page, inspectMotion) {
  await traceStart(page);
  await page.getByRole("button", { name: "Access dossier", exact: true }).click();
  await continuousHandoff(page);
  if (inspectMotion) {
    await page.waitForFunction(() => window.atlas.stats().dossier?.arrival > .68);
    const mid = await page.evaluate(() => window.atlas.stats().dossier.arrival);
    await page.keyboard.press("Escape");
    await page.waitForFunction(start => {
      const { dossier } = window.atlas.stats();
      return document.querySelector("#stage").dataset.dossierTransfer === "return" && dossier?.arrival < start - .06;
    }, mid);

    await page.evaluate(() => history.forward());
    await page.waitForFunction(start => {
      const { dossier } = window.atlas.stats();
      return document.querySelector("#stage").dataset.dossierTransfer === "enter" && dossier?.arrival > start + .05;
    }, mid);
    await page.evaluate(() => history.back());
  } else {
    await page.waitForTimeout(1000);
    await page.keyboard.press("Escape");
  }
  await settledHall(page);
  const trace = await traceEnd(page);
  if (inspectMotion) {
    const handoff = trace.filter(frame => Number.isFinite(frame.arrival));
    const directionChanges = [["return", -1], ["enter", 1]];
    for (const [direction, sign] of directionChanges) {
      assert.ok(handoff.some((frame, i) => i > 0 && frame.transfer === direction &&
        handoff[i - 1].transfer === direction && sign * (frame.arrival - handoff[i - 1].arrival) > .001),
        `The ${direction} route continues moving from its in-flight pose`);
    }
    assert.ok(handoff.some((frame, i) => i > 0 && frame.transfer === "enter" && handoff[i - 1].transfer === "return"),
      "Browser Forward actually reverses an in-flight return");
    assert.ok(handoff.every((frame, i) => i === 0 || Math.abs(frame.arrival - handoff[i - 1].arrival) < .07),
      "Redirecting the transfer preserves its current progress");
    assert.equal(new Set(trace.map(frame => frame.id)).size, 1, "A reversed transfer keeps the same model");
    assert.ok(trace.every(frame => frame.caseVisible), "The case stays visible through a reversal and reseating");
    assert.ok(trace.every(frame => !frame.opening), "An interrupted entrance returns with the lid still shut");
    assert.equal(handoff.at(-1).seal, 0, "Returning to the hall restores the closed seal");
  }
  assert.equal(await page.locator(stageCanvas).count(), 1);
}

async function readerFits(page) {
  const bounds = await page.locator(".dossier-reader-nav").boundingBox();
  const sheet = await page.locator(".dossier-reading").boundingBox();
  const viewport = page.viewportSize();
  assert.ok(bounds && bounds.y >= 0 && bounds.y + bounds.height <= viewport.height, "Reading controls remain inside the viewport");
  assert.ok(sheet.width > viewport.width * .54, "The foreground paper is the dominant reading surface");
}

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" });
  const page = await context.newPage();
  await ready(page, "?scene=profile&lang=en");
  const hallSize = await page.locator(stageCanvas).evaluate(canvas => [canvas.width, canvas.height]);
  const inspectMotion = await traceStart(page);
  await page.getByRole("button", { name: "Access dossier", exact: true }).click();
  await continuousHandoff(page);
  await settled(page, "orbit");
  const entry = await traceEnd(page);
  if (inspectMotion) {
    const transfer = entry.filter(frame => frame.transfer === "enter");
    assert.ok(transfer.length > 0 && transfer.every(frame => Number.isFinite(frame.arrival)),
      "The live dossier owns the lift from the start of the transition");
    const flight = entry.filter(frame => Number.isFinite(frame.arrival));
    assert.ok(flight[0].arrival < .07 && flight.at(-1).arrival === 1, "The handoff traverses one complete progress range");
    assert.ok(flight.every((frame, i) => i === 0 ||
      frame.arrival >= flight[i - 1].arrival && frame.arrival - flight[i - 1].arrival < .07),
      "The entrance advances without restarting or jumping ahead");
    assert.ok(transfer.some(frame => frame.lift > .03), "The case rises out of its slot");
    assert.ok(transfer.every(frame => frame.opening === 0), "The lid stays shut throughout extraction");
    assert.ok(transfer.some(frame => frame.seal === 0 && frame.lift > .03), "The shut case initially rises with the seal intact");
    assert.ok(transfer.some(frame => frame.seal > .05 && frame.seal < .95), "The seal parts progressively during extraction");
    assert.ok(flight.every(frame => !frame.opening || frame.seal === 1), "The case opens only after the seal clears");
    assert.ok(flight.some(frame => frame.arrival === 1 && frame.opening > .05 && frame.opening < .9),
      "The lid opens progressively once the case is out, without a second click");
    assert.ok(entry.every(frame => frame.view !== "overview" && !frame.overviewVisible),
      "The hall entry never shows the closed overview");
    assert.equal(new Set(entry.map(frame => frame.id)).size, 1, "Extraction and opening retain the same case object");
    assert.ok(entry.every(frame => frame.caseVisible), "The case stays visible from the hall through the end of extraction");
  }
  assert.equal(await page.locator(stageCanvas).count(), 1);
  await page.keyboard.press("9");
  await page.getByRole("button", { name: "Read document", exact: true }).click();
  await settled(page, "reading");
  const lastTitle = await page.locator("#dossier-document-title").textContent();
  assert.equal(lastTitle, "Contact");
  await readerFits(page);
  await traceStart(page);
  await page.locator('.dossier-reading [data-dossier-action="next"]').click();
  await page.waitForFunction(() => document.querySelector("#dossier-document-title")?.textContent === "Identity");
  await settled(page, "reading");
  const exchange = await traceEnd(page);
  if (inspectMotion) {
    const changed = exchange.findIndex(frame => frame.selected === 0);
    assert.ok(changed > 0, "The original sheet remains selected while it returns");
    assert.ok(exchange.slice(0, changed).every(frame => frame.title === lastTitle), "The returning sheet retains its printed content");
    assert.ok(exchange[changed].reading < .03, "Content changes only after the old sheet is back in its slot");
    assert.ok(exchange.every(frame => frame.readingContext === 1), "Changing documents keeps the compact reading composition");
    assert.ok(exchange.some(frame => frame.selected === 0 && frame.reading > .1 && frame.reading < .9), "The next sheet physically extracts");
  }
  await page.keyboard.press("Escape");
  await settled(page, "orbit");
  await verifyHallReturn(page, hallSize);

  await interruptHandoff(page, inspectMotion);
  for (const delay of [220, 1100, 2100]) {
    await page.getByRole("button", { name: "Access dossier", exact: true }).click();
    await continuousHandoff(page);
    await page.waitForFunction(() => !document.querySelector("#stage").dataset.dossierTransfer);
    await page.waitForTimeout(delay);
    await page.keyboard.press("Escape");
    await settledHall(page);
  }
  await context.close();

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const phone = await mobile.newPage();
  await ready(phone, "?scene=profile&lang=zh");
  await phone.getByRole("button", { name: "调取个人档案", exact: true }).click();
  await settled(phone, "orbit");
  await phone.locator('.dossier-ticks [data-dossier-select="4"]').click();
  await phone.locator('[data-dossier-action="read"]').click();
  await settled(phone, "reading");
  assert.equal(await phone.locator("#dossier-document-title").textContent(), "研究兴趣");
  await readerFits(phone);
  assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.equal(await phone.locator(stageCanvas).count(), 1);
  await mobile.close();

  const reduced = await browser.newContext({ reducedMotion: "reduce" });
  const quiet = await reduced.newPage();
  await ready(quiet, "?scene=profile&lang=en");
  await quiet.getByRole("button", { name: "Access dossier", exact: true }).click();
  await settled(quiet, "orbit");
  await quiet.getByRole("button", { name: "Close dossier", exact: true }).click();
  await settledHall(quiet);
  assert.equal(await quiet.locator("#dossier-transfer-veil").count(), 0);

  await ready(quiet, "?dossier=overview&lang=en");
  await settled(quiet, "overview");
  await quiet.locator('[data-dossier-action="open"]').click();
  await settled(quiet, "orbit");
  await quiet.getByRole("button", { name: "Close dossier", exact: true }).click();
  await settled(quiet, "overview");

  await ready(quiet, "?scene=profile&lang=en&text=1");
  await quiet.getByRole("searchbox", { name: "Search records", exact: true }).fill("AT-001");
  await quiet.locator("#search-results .result-row").filter({ hasText: "AT-001" }).click();
  await settled(quiet, "orbit");
  assert.equal(await quiet.locator("#dossier-root").getAttribute("data-fallback"), "true");
  await quiet.getByRole("button", { name: "Read document", exact: true }).click();
  await settled(quiet, "reading");
  await quiet.getByRole("button", { name: "Back to documents", exact: true }).click();
  await settled(quiet, "orbit");
  await quiet.getByRole("button", { name: "Close dossier", exact: true }).click();
  await settledHall(quiet);

  await reduced.close();
  assert.deepEqual(errors, []);
  console.log("Continuous case lift and automatic opening, in-flight route reversal, sheet exchange, direct return without canvas resize, interrupted openings, responsive reader, reduced motion and text fallback passed.");
} finally {
  await browser.close();
}
