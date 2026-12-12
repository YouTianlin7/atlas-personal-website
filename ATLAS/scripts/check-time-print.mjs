import assert from "node:assert/strict";
import { test } from "node:test";
import { pigment, printAt, rayAt, sheen, twilightAt } from "../src/time-ring-print.ts";

test("the cord trades sunlight for silver, then stars and dust, in either direction", () => {
  const day = { sunset: 0, silver: 0, starlight: 0, stardust: 0 };
  const night = { sunset: 1, silver: 1, starlight: 1, stardust: 1 };
  assert.deepEqual(twilightAt(0), day);
  assert.deepEqual(twilightAt(1), night);
  const early = twilightAt(.31);
  assert.ok(early.sunset > early.silver && early.silver > 0 && !early.starlight);
  const middle = twilightAt(.5);
  assert.ok(middle.sunset > middle.silver && middle.silver > middle.starlight && !middle.stardust);
  for (const [start, end] of [[0, 100], [100, 34], [34, 79], [79, 0]]) {
    const direction = Math.sign(end - start);
    let before = twilightAt(start / 100);
    for (let i = start + direction; i !== end + direction; i += direction) {
      const current = twilightAt(i / 100);
      for (const key of Object.keys(day)) {
        const delta = direction * (current[key] - before[key]);
        assert.ok(delta >= 0 && delta < .032);
      }
      before = current;
    }
  }
});

test("the dry engraving gains colour continuously, including lettering and date markers", () => {
  const values = t => [
    ...Object.values(printAt(t)),
    ...["solar", "lunar"].flatMap(wash =>
      Array.from({length: 25}, (_, i) => pigment(t, i / 24, wash))),
  ];
  let before = values(0);
  assert.ok(before.every(v => v === 0));
  for (let frame = 1; frame <= 100; frame++) {
    const next = values(frame / 100);
    next.forEach((v, i) => {
      assert.ok(v >= before[i] && v <= 1);
      assert.ok(v - before[i] < .055);
    });
    before = next;
  }
  assert.ok(before.every(v => v === 1));
});

test("the sun unfolds in two directions and the moving reflection leaves no film", () => {
  for (let i=0; i<120; i++) {
    const angle = i / 120;
    assert.equal(rayAt(0, angle), 0);
    assert.equal(rayAt(1, angle), 1);
    assert.ok(Math.abs(rayAt(.39, angle) - rayAt(.39, 1.5-angle)) < 1e-10);
    assert.equal(sheen(0, angle), 0);
    assert.equal(sheen(1, angle), 0);
  }
  assert.ok(rayAt(.34, .75) > .9 && rayAt(.34, .25) === 0);
  assert.ok(sheen(.44, 0) > .99 && sheen(.44, 1) === 0);
  assert.ok(sheen(.80, 1) > .99 && sheen(.80, 0) === 0);
});

test("sunlight spreads first, then lunar ink, then the foreground and type", () => {
  for (const t of [.18, .28, .4, .52, .66, .8]) {
    assert.ok(pigment(t, 0, "solar") >= pigment(t, 0, "lunar"));
    for (const wash of ["solar", "lunar"]) {
      assert.ok(pigment(t, 0, wash) >= pigment(t, .5, wash));
      assert.ok(pigment(t, .5, wash) >= pigment(t, 1, wash));
    }
  }
  assert.ok(pigment(.29, 0, "solar") > .75 && pigment(.29, 1, "solar") < .25);
  assert.ok(pigment(.46, 0, "lunar") > .75 && pigment(.46, 1, "lunar") < .05);
  const { distant, middle, near, heading, date } = printAt(.69);
  assert.ok(distant > middle && middle > near && near > heading && heading > date);
});
