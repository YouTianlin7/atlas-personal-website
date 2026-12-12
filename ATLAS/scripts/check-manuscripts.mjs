import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { manuscripts } from "../content/manuscripts/catalog.ts";

const modulePath = process.env.PLAYWRIGHT_MODULE;
const { chromium } = await import(modulePath ? pathToFileURL(resolve(modulePath)).href : "playwright");
const browser = await chromium.launch({ channel: process.env.REVIEW_CHANNEL || "chrome", headless: true });
const site = process.env.REVIEW_URL || "http://127.0.0.1:4173/";
const errors = [];
const open = async (path, width, height, reduce = false) => {
  const page = await browser.newPage({
    viewport: { width, height }, hasTouch: width < 600,
    reducedMotion: reduce ? "reduce" : "no-preference",
  });
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.setDefaultTimeout(14000);
  await page.goto(new URL(path, site).href);
  return page;
};
const index = ".ms-paper:not([data-turning]) .ms-index:not([hidden])";
const article = ".ms-paper:not([data-turning]) .ms-reader:not([hidden])";
const idle = "#parallel-site:not([data-manuscript-transition])";
const orbit = ".space-orbit";

try {
  for (const [width, height, language] of [[1440, 900, "en"], [390, 844, "zh"], [320, 620, "en"], [844, 390, "zh"]]) {
    const page = await open("/research?lang=" + language, width, height, true);
    await page.locator(index).waitFor();
    assert.equal(await page.locator(".ms-entry").count(), manuscripts.length);
    for (const { slug } of manuscripts) {
      const link = page.locator(`[data-note="${slug}"]`);
      await link.scrollIntoViewIfNeeded();
      if (width > 760) {
        await link.hover();
        await page.locator(`[data-figure="${slug}"] .ms-plate`).waitFor();
        assert.equal(await page.locator(".ms-study figcaption p").evaluate(p => !!p.textContent.trim()), true);
      } else {
        assert.equal(await link.locator(".ms-meta").isVisible(), true);
      }
      const position = await page.locator(index).evaluate(el => el.scrollTop);
      await link.evaluate(el => { window.titleNode = el.querySelector(".ms-title"); window.line = el.querySelector(".ms-line"); });
      await link.click();
      await page.locator(article).waitFor();
      assert.equal(await page.evaluate(() => document.querySelector(".ms-head .ms-title") === window.titleNode &&
        document.querySelector(".ms-head .ms-line") === window.line), true);
      assert.equal(await page.locator(".ms-prose").evaluate(p => p.innerText.length > 120), true);
      assert.equal(await page.locator(".ms-head,.ms-columns").evaluateAll(nodes =>
        nodes.every(el => el.scrollWidth <= el.clientWidth + 1)), true, slug + " reader overflow at " + width);
      await page.locator(".ms-margin .ms-plate[role=img]").waitFor();
      if (slug === "studentbench") {
        assert.equal(await page.locator(".katex-display").count(), 1);
        assert.equal(await page.locator(".ms-margin .ms-sample").count(), 11);
        assert.equal(await page.locator(".ms-margin .ms-sample text").count(), 2);
      }
      if (slug === "studies-in-motion") {
        assert.equal(await page.locator(".ms-margin svg.ms-plate path").count(),
          await page.locator(".ms-study svg.ms-plate path").count());
        await page.locator(".ms-margin input").fill("28");
        assert.equal(await page.locator(".ms-study svg.ms-plate path").count(), 28);
        assert.equal(await page.locator(".ms-margin svg.ms-plate path").count(), 28);
      }
      await page.locator(".ms-back").click();
      await page.locator(index).waitFor();
      assert.equal(await page.locator(index).evaluate(el => el.scrollTop), position);
      assert.equal(await link.evaluate(el => el.querySelector(".ms-title") === window.titleNode), true);
    }
    await page.close();
    console.log("Bilingual index, reader, shared nodes, return and reduced motion", width, height);
  }

  const page = await open("/research?lang=en", 960, 600);
  await page.locator(index).waitFor();
  const link = page.locator('[data-note="studentbench"]');
  await link.focus();
  await page.keyboard.press("Enter");
  await page.locator("[data-turning]").waitFor();
  await page.waitForTimeout(330);
  await page.keyboard.press("Escape");
  await page.locator(index).waitFor();
  assert.equal(await page.locator(".ms-title").count(), manuscripts.length);
  await page.goForward();
  await page.locator(article).waitFor();
  await page.locator(article).evaluate(e => e.scrollTop = 320);
  await page.goBack();
  await page.locator(index).waitFor();
  await page.goForward();
  await page.locator(article).waitFor();
  assert.equal(await page.locator(article).evaluate(e => e.scrollTop), 320);
  await page.reload();
  await page.locator(article).waitFor();
  await page.locator(".ms-back").click();
  await page.locator(index).waitFor();
  await page.locator('[data-note="studies-in-motion"]').click();
  await page.locator(article).waitFor();
  await page.locator('.ms-margin a[href*="phase-field"]').click();
  await page.locator('[data-project-heading]').waitFor();
  assert.match(page.url(), /phase-field\?view=demo/);
  await page.locator('[data-project-focus="back-gallery"]').click();
  await page.locator(".project-index").waitFor();
  await page.locator('[data-project-focus="manuscripts"]').click();
  await page.locator(index).waitFor();
  await page.close();
  console.log("Keyboard reversal, history, deep links, original gallery and demo");

  const early = await open("/memory?lang=en", 960, 600);
  await early.locator('[data-time-formation="gather"]').waitFor();
  await early.locator(orbit).click();
  await early.locator("[data-manuscript-unfold]").waitFor();
  assert.equal(await early.locator(orbit).getAttribute("aria-busy"), null);
  await early.emulateMedia({ reducedMotion: "reduce" });
  await early.locator(idle + " " + index).waitFor();
  assert.equal(await early.locator("[data-manuscript-unfold]").count(), 0);
  await early.close();
  console.log("Advance during ring formation, then change motion preference");

  const loop = await open("/?scene=profile&lang=zh", 1280, 800);
  await loop.locator(".read-file").waitFor();
  const before = await loop.locator(orbit).boundingBox();
  await loop.locator(orbit).click();
  await loop.locator('[data-time-ready="true"]').waitFor({ timeout: 27000 });
  await loop.locator(orbit).click();
  await loop.locator("[data-manuscript-unfold]").waitFor();
  assert.equal(await loop.locator("[data-manuscript-unfold] path[data-rule]").count(), 23);
  assert.equal(await loop.locator('[data-manuscript-unfold] path[data-rule="dial"]').count(), 4);
  assert.equal(await loop.locator("[data-manuscript-unfold] circle").count(), 12);
  await loop.locator(orbit).evaluate(b => b.click());
  // Sample the handover while both the engraving and the final plate exist.
  // Check in screen coordinates so a change of viewBox or layout is caught.
  const handover = await loop.waitForFunction(() => {
    const sheet = document.querySelector(".ms-paper");
    if (!(Number(sheet.style.getPropertyValue("--ms-registration")) > 0)) return;
    const arcs = [...document.querySelectorAll('[data-manuscript-unfold] path[data-rule="dial"]')];
    const plate = [...document.querySelectorAll(".ms-study [data-solar-rim]")];
    const at = (path, t) => path.getPointAtLength(t * path.getTotalLength()).matrixTransform(path.getScreenCTM());
    return arcs.flatMap((arc, i) => [0, .5, 1].map(t => {
      const a = at(arc, t), b = at(plate[i], t);
      return Math.hypot(a.x - b.x, a.y - b.y);
    }));
  });
  const offsets = await handover.jsonValue();
  assert.equal(offsets.length, 12);
  assert.ok(Math.max(...offsets) < .25, "Solar rims missed the plate by " + Math.max(...offsets) + "px");
  await handover.dispose();
  await loop.locator(idle + " " + index).waitFor();
  assert.deepEqual(await loop.locator(orbit).boundingBox(), before);
  await loop.locator(orbit).click();
  await loop.locator(".ms-reconstruction").waitFor();
  await loop.locator(idle + " .read-file").waitFor();
  await loop.goBack();
  await loop.locator(index).waitFor();
  await loop.locator('[data-note="financial-agent"]').click();
  await loop.locator(article).waitFor();
  await loop.locator(orbit).click();
  await loop.locator(".ms-reconstruction").waitFor();
  await loop.goBack();
  await loop.locator(article).waitFor();
  assert.equal(await loop.locator(".ms-reconstruction").count(), 0);
  assert.equal(await loop.locator("#project-space").evaluate(el => el.inert), false);
  await loop.close();
  console.log("Full spatial loop, duplicate activation, live archive and interrupted return");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
