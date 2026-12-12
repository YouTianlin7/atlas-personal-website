import assert from "node:assert/strict";
import { openingLayout, openingLineCount, openingLinePoints } from "../src/opening-motion.ts";
import { openingTiming as timing } from "../src/opening-timing.ts";
import { markStroke } from "../src/brand.ts";

// Test the actual visible rectangle of the cropped SVG, including segments
// whose endpoints both lie outside. A long stroke crossing the whole viewport
// must not pass merely because its control points are off-screen.
function visibleSamples(points, halfWidth, halfHeight) {
  const visible = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const dx = b.x - a.x, dy = b.y - a.y;
    let start = 0, end = 1;
    for (const [direction, distance] of [[-dx, a.x + halfWidth], [dx, halfWidth - a.x], [-dy, a.y + halfHeight], [dy, halfHeight - a.y]]) {
      if (direction === 0) {
        if (distance < 0) { start = 1; end = 0; break; }
        continue;
      }
      const ratio = distance / direction;
      if (direction < 0) start = Math.max(start, ratio);
      else end = Math.min(end, ratio);
      if (start > end) break;
    }
    if (start > end) continue;
    for (const t of [start, (start + end) / 2, end]) visible.push({ x: a.x + dx*t, y: a.y + dy*t });
  }
  return visible;
}

for (const [width, height] of [[1440, 900], [390, 844], [900, 640], [1920, 1080]]) {
  const points = (line, time) => openingLinePoints(line, time, width, height);
  const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const travel = (a, b) => points(9, a).reduce((sum, p, i) => sum + gap(p, points(9, b)[i]), 0) / markStroke.length;
  const entryLayout = openingLayout(width, height, 0);
  const halfWidth = entryLayout.width / 2, halfHeight = entryLayout.height / 2;
  for (let line = 0; line < openingLineCount; line++) {
    let previous = points(line, 0), entered = false;
    assert.equal(visibleSamples(previous, halfWidth + 1, halfHeight + 1).length, 0,
      `Line ${line} must start completely off-screen, including stroke-width clearance at ${width} × ${height}`);
    for (let frame = 1; frame <= 960; frame++) {
      const current = points(line, frame / 480);
      const visible = visibleSamples(current, halfWidth, halfHeight);
      if (visible.length) {
        const step = Math.max(...current.map((point, index) => gap(point, previous[index])));
        const inset = Math.max(...visible.map(point => Math.min(halfWidth - Math.abs(point.x), halfHeight - Math.abs(point.y))));
        assert.ok(inset <= step + 2 / entryLayout.svgScale,
          `Line ${line} must first enter at a viewport edge, not appear inside it at ${width} × ${height}`);
        entered = true;
        break;
      }
      previous = current;
    }
    assert.ok(entered, `Line ${line} must visibly enter within the opening beat at ${width} × ${height}`);
  }
  assert.ok(travel(1, 2.2) * entryLayout.svgScale > width * .25, "The incoming ribbon visibly travels across the screen");
  const identityStart = timing.letters[1] + .28;
  const identityEnd = timing.unfold[0];
  assert.ok(identityEnd - identityStart >= 1.25, "The complete word and recognizable mark share a readable interval");
  const identityTravel = travel(identityStart, identityEnd) * entryLayout.svgScale;
  assert.ok(identityTravel > 1 && identityTravel < width * .08,
    "The recognizable identity keeps a small, bounded movement instead of stopping before the next scene");
  assert.ok(timing.signature[1] > timing.unfold[0], "Composition movement overlaps the start of unwinding");
  assert.ok(travel(timing.unfold[0] + .4, timing.unfold[1] - .25) * entryLayout.svgScale > width * .1,
    "The mark unfolds into visible depth before the archive takes over");
  const identityTime = (identityStart + identityEnd) / 2;
  const layout = openingLayout(width, height, identityTime);
  let peakVisibleSpeed = 0;
  const sampleStep = 1 / 120;
  for (let time = sampleStep; time < timing.signature[1]; time += sampleStep) {
    for (let line = 0; line < openingLineCount; line++) {
      const before = points(line, time - sampleStep / 2);
      const after = points(line, time + sampleStep / 2);
      for (let i = 0; i < before.length; i++) {
        const x = (before[i].x + after[i].x) / 2;
        const y = (before[i].y + after[i].y) / 2;
        if (Math.abs(x) > halfWidth || Math.abs(y) > halfHeight) continue;
        peakVisibleSpeed = Math.max(peakVisibleSpeed, gap(before[i], after[i]) / sampleStep * layout.svgScale);
      }
    }
  }
  assert.ok(peakVisibleSpeed < width * 1.4, "Visible contours keep the slower entry and gathering pace");
  for (let line = 0; line < openingLineCount; line++) {
    const band = line / (openingLineCount - 1) * 2 - 1;
    const printedPoint = (index, time) => {
      const p = markStroke[index], current = openingLayout(width, height, time);
      return { x: (p.x - 35 + p.nx*p.width*band/2)*current.scale + current.x,
        y: (p.y - 37 + p.ny*p.width*band/2)*current.scale };
    };
    for (const time of [identityStart, identityTime, identityEnd]) {
      const assembled = points(line, time);
      for (let i = 0; i < markStroke.length; i++) {
        assert.ok(gap(assembled[i], printedPoint(i, time)) < 1e-9,
          "Every moving filament retains the printed mark's recognizable contour before it unwinds");
      }
    }
    const unwindTime = timing.unfold[0] + line * .012 + timing.unwindDelay * .7;
    const unwinding = points(line, unwindTime);
    const headDisplacement = gap(unwinding[0], printedPoint(0, unwindTime));
    const tailDisplacement = gap(unwinding.at(-1), printedPoint(markStroke.length - 1, unwindTime));
    assert.ok(headDisplacement < 1e-9, "The head still belongs to the recognizable mark while the free tail leaves");
    assert.ok(tailDisplacement * layout.svgScale > 1, "The free tail actually moves first instead of the whole path flattening at once");
    const perspective = points(line, timing.unfold[1] + (openingLineCount - 1) * .012 + .05);
    const first = perspective[0], last = perspective.at(-1);
    for (const p of perspective) {
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
      const cross = (p.x-first.x)*(last.y-first.y) - (p.y-first.y)*(last.x-first.x);
      assert.ok(Math.abs(cross) < 1e-7, "The outgoing contour must form a continuous perspective spine");
    }
    const delay = line * .028;
    const boundaries = [0,
      ...timing.enter.map(time => time + delay),
      ...timing.turn.map(time => time + delay),
      ...timing.gather.map(time => time + delay * .35),
      ...timing.signature,
      ...markStroke.map((_, index) => timing.unfold[0] + line * .012 +
        (1 - index / (markStroke.length - 1)) * timing.unwindDelay),
      timing.unfold[1] + line * .012,
      ...timing.near, timing.sceneEntry, ...timing.curtain, ...timing.paperOut];
    for (const time of boundaries) {
      const step = .00001;
      const before = points(line, time - step), current = points(line, time), after = points(line, time + step);
      for (let i = 0; i < before.length; i++) {
        assert.ok(gap(before[i], after[i]) < 1, "Phase boundaries preserve the moving contour");
        const velocityChange = Math.hypot(after[i].x - 2 * current[i].x + before[i].x,
          after[i].y - 2 * current[i].y + before[i].y) / step * layout.svgScale;
        assert.ok(velocityChange < 2, `Line ${line} keeps continuous velocity at ${time.toFixed(3)}s`);
      }
    }
  }
  console.log(`Off-screen entry, slower contours (${Math.round(peakVisibleSpeed)} px/s peak), moving identity, tail-first unwinding, perspective handoff and continuous velocity passed at ${width} × ${height}`);
}
