import assert from "node:assert/strict";
import { test } from "node:test";
import {
  angleAt, cyclesAt, dateAt, keyboardStep, REFERENCE_TIME, TAU, timeAtCycles, timeAtDate, turnDelta,
} from "../src/time-calendar.ts";

const layers = ["day", "month", "year"];
function close(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} should be within ${tolerance} of ${expected}`);
}

test("the visible date and query key round by the same ordinal on both sides of zero", () => {
  assert.equal(REFERENCE_TIME, timeAtDate(2026, 11, 11));
  assert.deepEqual(dateAt(REFERENCE_TIME), {
    key: "2026-12-11", label: "二〇二六年　十二月　十一日", ordinal: 0,
    year: 2026, monthIndex: 11, day: 11,
  });
  assert.equal(dateAt(0.499).key, "2026-12-11");
  assert.equal(dateAt(0.5).key, "2026-12-12");
  assert.equal(dateAt(-0.5).key, "2026-12-11");
  assert.equal(dateAt(-0.50001).key, "2026-12-10");
  assert.equal(dateAt(timeAtDate(2000, 0, 20)).label, "二〇〇〇年　一月　二十日");
});

test("the date label follows the website language at the same Gregorian instant", () => {
  assert.equal(dateAt(REFERENCE_TIME, "en").label, "11 December 2026");
  const time = timeAtDate(2024, 2, 1) - 0.51;
  const chinese = dateAt(time, "zh");
  assert.deepEqual(dateAt(time, "en"), { ...chinese, label: "29 February 2024" });
  assert.equal(chinese.label, "二〇二四年　二月　二十九日");
});

test("the Gregorian ordinal crosses short months, leap centuries and year zero", () => {
  assert.equal(timeAtDate(2024, 2, 1) - timeAtDate(2024, 1, 28), 2);
  assert.equal(timeAtDate(2025, 2, 1) - timeAtDate(2025, 1, 28), 1);
  assert.equal(timeAtDate(1900, 2, 1) - timeAtDate(1900, 1, 28), 1);
  assert.equal(timeAtDate(2000, 2, 1) - timeAtDate(2000, 1, 28), 2);
  assert.equal(dateAt(timeAtDate(2024, 2, 1) - 0.51).key, "2024-02-29");
  assert.equal(dateAt(timeAtDate(2026, 11, 31) + 0.5).key, "2027-01-01");
  assert.equal(dateAt(timeAtDate(0, 0, 1) - 1).key, "-000001-12-31");
  assert.equal(dateAt(timeAtDate(0, 1, 29)).key, "0000-02-29");
});

test("day, month and year cycles advance continuously at their configured scales", () => {
  for (const layer of layers) assert.equal(angleAt(layer, REFERENCE_TIME), 0);
  close(angleAt("day", 12), TAU);
  const start = timeAtDate(2024, 0, 1);
  close(cyclesAt("month", timeAtDate(2024, 6, 1)) - cyclesAt("month", start), 1);
  close(cyclesAt("year", timeAtDate(2028, 0, 1)) - cyclesAt("year", start), 1);
  for (const boundary of [timeAtDate(2024, 1, 1), timeAtDate(2024, 2, 1), timeAtDate(2025, 0, 1)]) {
    for (const layer of ["month", "year"]) {
      const before = cyclesAt(layer, boundary - 1e-4);
      const after = cyclesAt(layer, boundary + 1e-4);
      assert.ok(before < cyclesAt(layer, boundary) && cyclesAt(layer, boundary) < after);
      assert.ok(after - before < 1e-5, `${layer} rolls through the boundary without a jump`);
    }
  }
});

test("fractional pointer positions round-trip without wrapping or snapping across many turns", () => {
  for (const layer of layers) {
    for (const time of [-811.701, -0.75, -0.001, 0.001, 62.22, 3_000.047, timeAtDate(-44, 2, 15) + 0.4]) {
      close(timeAtCycles(layer, cyclesAt(layer, time)), time);
    }
    const time = timeAtDate(2024, 1, 29) + 0.43;
    const initialCycles = cyclesAt(layer, time);
    const forward = timeAtCycles(layer, initialCycles + 11.61);
    assert.ok(forward > time);
    close(cyclesAt(layer, forward) - initialCycles, 11.61);
    close(timeAtCycles(layer, cyclesAt(layer, forward) - 11.61), time);
  }
});

test("keyboard steps preserve the elapsed fraction of unequal months and years", () => {
  const time = timeAtDate(2024, 0, 1) + 31 * 0.75;
  const next = keyboardStep("month", time, 1);
  close(next, timeAtDate(2024, 1, 1) + 29 * 0.75);
  close(keyboardStep("month", next, -1), time);
  close(keyboardStep("year", timeAtDate(2024, 0, 1) + 366 * 0.75, 1), timeAtDate(2025, 0, 1) + 365 * 0.75);
  assert.equal(keyboardStep("day", timeAtDate(2026, 11, 31) + 0.2, 1), timeAtDate(2027, 0, 1) + 0.2);
});

test("summing pointer samples through the atan2 seam preserves whole turns and reversal", () => {
  const start = 2.98;
  const increment = TAU / 24;
  const sample = i => Math.atan2(Math.sin(start + i * increment), Math.cos(start + i * increment));
  let turn = 0;
  for (let i = 0; i < 72; i++) {
    const delta = turnDelta(sample(i), sample(i + 1));
    close(delta, increment);
    turn += delta / TAU;
  }
  close(turn, 3);
  for (let i = 72; i > 0; i--) turn += turnDelta(sample(i), sample(i - 1)) / TAU;
  close(turn, 0);
});
