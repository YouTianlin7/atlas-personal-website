import assert from "node:assert/strict";
import { test } from "node:test";
import { makeSky, moonAt, moonLightArc, perchOn, sun } from "../src/time-ring-geometry.ts";

const sizes = [[1440, 900], [1920, 720], [900, 900], [390, 844], [320, 680]];
const distance = ([x, y], [u, v]) => Math.hypot(x - u, y - v);

test("the archive strokes land on the open rails, lunar cuts and solar seal", () => {
  for (const [w, h] of sizes) {
    const { light, rails } = makeSky(w, h);
    const moon = moonAt(.5);
    assert.equal(rails.length + moon.length + sun.length, 23);
    assert.ok(light[0] < w * .4 && light[1] < h * .4);
    const main = rails[0];
    const left = main.point(-Math.PI / 2)[0], right = main.point(Math.PI / 2)[0];
    assert.ok(right - left > w * 2 && right - left < w * 3);
    const center = (main.point(0)[1] + main.point(Math.PI)[1]) / 2;
    assert.ok(center < 0);
  }
});

test("satellites stay on a continuous ellipse and take the hidden branch back", () => {
  for (const [w, h] of sizes) {
    for (const { point, trace, start, end } of makeSky(w, h).rails) {
      let visible = 0;
      for (let i = 0; i < 2048; i++) {
        const a = (i / 1024 - 1) * Math.PI;
        const [x, y] = point(a);
        assert.ok(distance([x, y], point(a + 2 * Math.PI)) < 1e-8);
        if (x < 0 || y < 0 || x > w || y > h) continue;
        visible++;
        assert.ok(a >= start && a <= end);
      }
      assert.ok(visible > 0 && visible < 1024);
      const n = trace.points.length - 1;
      trace.points.forEach((p, i) => assert.ok(distance(p, point(start + (end - start) * i / n)) < 1e-8));
    }
  }
});

test("the lunar horns stay fixed and the pigeon walks on the changing inner edge", () => {
  const rim = moonAt(0)[0].points;
  for (const phase of [0, .23, .5, .82, 1]) {
    const moon = moonAt(phase);
    for (const { points } of moon) {
      for (const index of [0, rim.length - 1]) assert.ok(distance(points[index], rim[index]) < 1e-8);
    }
    const inner = moon.at(-1).points;
    for (let i = 1; i < inner.length - 1; i++) {
      const p = perchOn(moon, Math.atan2(rim[i][0], rim[i][1]));
      assert.ok(distance(p, inner[i]) < 1e-8);
      assert.ok(Math.hypot(...p) < Math.hypot(...rim[i]));
    }
  }
});

test("the silver highlight follows the inner cut through a full lunar cycle", () => {
  for (let i = 0; i <= 60; i++) {
    const moon = moonAt((1 - Math.cos(i * Math.PI / 30)) / 2);
    const { cy, radius } = moonLightArc(moon);
    for (const [x, y] of moon.at(-1).points)
      assert.ok(Math.abs(Math.hypot(x, y - cy) - radius) < .14);
  }
});
