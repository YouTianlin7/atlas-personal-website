import assert from "node:assert/strict";
import { test } from "node:test";
import { dossierTiming } from "../src/dossier-kinematics.ts";
import { DossierMotion } from "../src/dossier-motion.ts";
import { dossierDocuments } from "../src/dossier-data.ts";
import { dossierLocation, readDossierRoute } from "../src/dossier-route.ts";

const origin = new URL("https://archive.example/?lang=zh&text=1&scene=profile&select=AT-001");
const route = (view, index = 0) => ({ view, index });
const advance = (motion, duration, reduced = false) => {
  for (let frame = 0; frame < Math.ceil(duration * 60); frame++) motion.step(1 / 60, reduced);
  return motion.frame;
};

test("all internal documents round-trip with both entry modes and preferences", () => {
  for (const [index, document] of dossierDocuments.entries()) {
    for (const view of ["overview", "orbit", "reading"]) {
      const address = route(view, index);
      const url = dossierLocation(origin, address);
      assert.deepEqual(readDossierRoute(url), address);
      assert.equal(url.searchParams.get("lang"), "zh");
      assert.equal(url.searchParams.get("text"), "1");
    }
    assert.deepEqual(readDossierRoute(new URL(`/profile/${document.slug}`, origin)), route("reading", index));
  }
  assert.equal(readDossierRoute(origin), undefined);
  assert.deepEqual(readDossierRoute(new URL("?file=AT-001", origin)), route("overview"));
  assert.deepEqual(readDossierRoute(new URL("?file=AT-002", origin)), route("reading", 2));
  assert.deepEqual(readDossierRoute(new URL("?select=AT-003", origin)), route("reading", 4));
});

test("a closing request reverses the live opening without jumping or queueing", () => {
  const motion = new DossierMotion(9);
  for (let cycle = 0; cycle < 20; cycle++) {
    motion.go(route("orbit"));
    const opening = advance(motion, dossierTiming.opening * .48).opening;
    assert.ok(opening > 0.4 && opening < 0.6);
    motion.go(route("overview"));
    assert.equal(motion.frame.opening, opening);
    assert.equal(advance(motion, dossierTiming.closing * .6).opening, 0);
  }
  motion.go(route("reading", 8));
  assert.equal(advance(motion, dossierTiming.opening + dossierTiming.reading + .3).reading, 1);
  motion.go(route("orbit", 8));
  assert.equal(advance(motion, dossierTiming.reading + .1).reading, 0);
  assert.equal(motion.frame.selected, 8);
});

test("first and ninth are adjacent, and the most recent request wins", () => {
  const motion = new DossierMotion(9);
  motion.go(route("orbit", 8), true);
  const prior = motion.frame.angle;
  assert.ok(prior > 0 && prior < Math.PI / 3);
  for (const selected of [3, 5, 1, 0]) motion.go(route("orbit", selected));
  assert.deepEqual(advance(motion, 1.5), { opening: 1, reading: 0, readingContext: 0, selected: 0, angle: 0, detailSwap: 0 });
  motion.go(route("reading", 6));
  assert.equal(advance(motion, .1, true).reading, 1);
});

test("switching a reader returns its sheet, aligns the compact ring, then draws the next sheet", () => {
  const motion = new DossierMotion(9);
  motion.go(route("reading", 0), true);
  const firstAngle = motion.frame.angle;
  motion.go(route("reading", 4));
  assert.equal(motion.frame.selected, 0, "A new route cannot replace the held sheet");
  let sawReturned = false;
  let sawRotation = false;
  let sawExtraction = false;
  for (let frame = 0; frame < 360; frame++) {
    const before = motion.frame;
    const state = motion.step(1 / 60, false);
    assert.equal(state.readingContext, 1, "Reading layout stays compact throughout a page change");
    if (state.selected === 0) {
      assert.equal(state.angle, firstAngle, "Ring cannot rotate through a sheet that is still out");
      if (state.reading === 0) sawReturned = true;
    } else {
      assert.ok(sawReturned);
      assert.equal(state.selected, 4);
      if (state.reading === 0 && state.angle !== firstAngle) sawRotation = true;
      if (state.reading > 0) {
        assert.ok(sawRotation);
        assert.ok(Math.abs(Math.sin((state.angle + 4 * Math.PI * 2 / 9) / 2)) < .002);
        sawExtraction = true;
      }
    }
    if (before.selected !== state.selected) assert.equal(before.reading, 0);
  }
  assert.ok(sawReturned && sawRotation && sawExtraction);
  assert.equal(motion.frame.reading, 1);
});

test("a changed or cancelled request never teleports a held page and reading reversals retain velocity", () => {
  const motion = new DossierMotion(9);
  motion.go(route("orbit", 0), true);
  motion.go(route("reading", 0));
  advance(motion, .65);
  const before = motion.frame.reading;
  motion.go(route("orbit", 0));
  assert.equal(motion.frame.reading, before);
  assert.ok(motion.step(1 / 60, false).reading > before, "Retain a short, controlled deceleration before reversing");
  motion.go(route("reading", 0));
  advance(motion, 2);
  motion.go(route("reading", 2));
  advance(motion, .6);
  motion.go(route("reading", 8));
  assert.equal(motion.frame.selected, 0);
  motion.go(route("orbit", 8));
  advance(motion, 4);
  assert.equal(motion.frame.reading, 0);
  assert.equal(motion.frame.readingContext, 0);
  assert.equal(motion.frame.selected, 8);
  motion.go(route("reading", 5), true);
  assert.equal(motion.frame.selected, 5);
  assert.equal(motion.frame.reading, 1);
  assert.equal(motion.frame.readingContext, 1);
});

test("reversals preserve velocity briefly, then reverse without a position jump", () => {
  const motion = new DossierMotion(9);
  motion.go(route("orbit"));
  const before = advance(motion, 1.6).opening;
  motion.go(route("overview"));
  assert.equal(motion.frame.opening, before);
  assert.ok(motion.step(1 / 60, false).opening > before);
  assert.ok(advance(motion, .5).opening < before);
  motion.go(route("orbit"));
  assert.equal(advance(motion, dossierTiming.opening + .5).opening, 1);
  motion.drag(Math.PI * 24);
  motion.go(route("overview"));
  assert.ok(Math.abs(motion.frame.angle) <= Math.PI);
  assert.equal(advance(motion, dossierTiming.closing + .5).opening, 0);
});
