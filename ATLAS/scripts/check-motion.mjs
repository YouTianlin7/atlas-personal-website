import assert from "node:assert/strict";
import { Vector3 } from "three";
import { ArchivePassage, archiveCameraAnchor, archiveOpeningAnchor } from "../src/archive-camera.ts";
import {
  archiveWave,
  extraction,
  selectionWave,
  selectionFold,
  baselineSelectionWave,
  rippleEnvelope,
  settlingWave,
  damp,
  idleWave,
} from "../src/motion.ts";
import { selectionWave as historicalWave } from "../reference/baseline-motion.ts";

// The signed outward wave underneath the You fold includes its original troughs.
let baselineTrough = false;
for (let frame = -1; frame <= 200; frame++) {
  for (let distance = 0; distance <= 32; distance += 0.5) {
    const restored = baselineSelectionWave(distance, frame / 60);
    assert.equal(restored, historicalWave(distance, frame / 60));
    baselineTrough ||= restored < -0.01;
  }
}
assert.ok(baselineTrough, "The original negative trough is restored");

let idleRange = 0;
for (let lane = 0; lane < 5; lane++) {
  for (let row = 0; row < 32; row++) {
    for (let frame = 0; frame < 60 * 13; frame++) {
      const a = idleWave(row, lane, frame / 60);
      const b = idleWave(row, lane, (frame + 1) / 60);
      idleRange = Math.max(idleRange, Math.abs(a));
      assert.ok(
        Math.abs(a) < 3.7 * 0.03,
        "Idle lift stays below 3% of card height",
      );
      assert.ok(
        Math.abs(b - a) * (1080 / 7.33) < 0.21,
        "Idle motion remains subpixel per frame",
      );
    }
  }
}
assert.ok(idleRange > 0.075, "Idle field remains perceptible without input");

const peak = (t) =>
  Array.from({ length: 32 }, (_, row) => archiveWave(row, 2, t)).reduce(
    (best, y, row, values) => (y > values[best] ? row : best),
    0,
  );
assert.ok(peak(23.3) > peak(22.7) + 6, "First crest must travel across rows");
assert.ok(peak(24.8) < peak(24.2) - 8, "Second crest must return across rows");
let maxFrameDelta = 0;
for (let frame = 550; frame < 800; frame++) {
  for (let row = 0; row < 32; row++)
    for (let lane = 0; lane < 5; lane++) {
      const a = archiveWave(row, lane, frame / 25);
      const b = archiveWave(row, lane, (frame + 1) / 25);
      assert.ok(Number.isFinite(a));
      maxFrameDelta = Math.max(maxFrameDelta, Math.abs(b - a));
    }
}
assert.ok(maxFrameDelta < 0.7, "25 fps samples must not teleport");
assert.ok(
  Math.abs(extraction(26.6) - extraction(27.2)) < 0.01,
  "Pause between extraction phases",
);
assert.ok(extraction(29) > 3 && extraction(25.1) === 0);
assert.ok(
  Math.abs(settlingWave(2, 26.1) - settlingWave(2, 26.5)) > 0.01,
  "Neighbors keep moving during the first extraction hold",
);
assert.ok(selectionWave(8, 1) > 0.1, "Click ripple reaches neighboring rows");
for (let frame = 0; frame <= 200; frame++) {
  for (let distance = 0; distance <= 32; distance += 0.5) {
    const y = selectionWave(distance, frame / 60);
    const age = frame / 60;
    const ramp = Math.max(0, Math.min(1, age / 0.2));
    const original =
      0.8 *
      ramp ** 3 *
      (10 + ramp * (-15 + 6 * ramp)) *
      Math.exp(-age * 1.15) *
      Math.cos((distance - age * 8) * 0.58) *
      Math.exp(-0.5 * ((distance - age * 8) / 3.4) ** 2);
    assert.ok(
      y >= 0 && y <= 0.8,
      "Selection pulse cannot create a negative trough",
    );
    if (age <= 3.2 && original > 0)
      assert.ok(
        Math.abs(y - original) < 1e-12,
        "Positive crests retain the baseline amplitude and timing",
      );
  }
}
const ripple = (distance, age) =>
  selectionWave(distance, age) * rippleEnvelope(distance, age);
for (let frame = 0; frame <= 200; frame++) {
  assert.equal(
    ripple(0, frame / 60),
    0,
    "The selected source cannot bounce on its own ripple",
  );
}
for (const distance of [3, 5, 8, 12]) {
  const crestTime = distance / 8;
  assert.equal(
    ripple(distance, crestTime),
    selectionWave(distance, crestTime),
    "The outward crest keeps its strength away from the source",
  );
  const edge = (distance - Math.PI / (2 * 0.58)) / 8;
  const epsilon = 1e-5;
  const velocity =
    (ripple(distance, edge + epsilon) - ripple(distance, edge - epsilon)) /
    (2 * epsilon);
  assert.ok(
    Math.abs(velocity) < 0.001,
    "Ripple edges approach rest without a velocity snap",
  );
}
// The two incoming crests join the outgoing one without a height jump.
assert.deepEqual(selectionFold(0), []);
assert.deepEqual(selectionFold(1.42), []);
const leftAndRight = selectionFold(0.25);
assert.equal(leftAndRight.length, 2);
assert.equal(leftAndRight[0].lane, -leftAndRight[1].lane);
assert.ok(leftAndRight[0].row < 0 && selectionFold(1)[0].row > 0);
const beforeJoin = selectionFold(0.72 - 1e-5);
const [afterJoin] = selectionFold(0.72 + 1e-5);
assert.ok(beforeJoin.every(crest => Math.abs(crest.lane) + Math.abs(crest.row) < 1e-6));
assert.ok(Math.abs(beforeJoin[0].height + beforeJoin[1].height - afterJoin.height) < 1e-6);
for (let frame = 0; frame < 86; frame++) {
  const peak = selectionFold(frame / 60).reduce((sum, crest) => sum + crest.height, 0);
  assert.ok(peak >= 0 && peak <= 0.26);
}

const coarse = { value: 5, velocity: -2 },
  fine = { ...coarse };
for (let i = 0; i < 30; i++) damp(coarse, -3, 4, 1 / 30);
for (let i = 0; i < 120; i++) damp(fine, -3, 4, 1 / 120);
assert.ok(
  Math.abs(coarse.value - fine.value) < 1e-9,
  "Spring must be frame-rate independent",
);
const before = coarse.value;
damp(coarse, 6, 4, 1 / 120);
assert.ok(
  Math.abs(coarse.value - before) < 0.05,
  "Retargeting must preserve position continuity",
);

function passageAtSpeed(fps, direction) {
  const passage = new ArchivePassage();
  passage.sample(0, 1 / fps, true);
  let pose;
  for (let frame = 1; frame <= fps; frame++) {
    pose = passage.sample(direction * frame / fps, 1 / fps, true);
  }
  return { passage, pose: { ...pose } };
}
const { passage, pose: forwardPose } = passageAtSpeed(60, 1);
const reversePose = passageAtSpeed(60, -1).pose;
assert.ok(forwardPose.turn > 0.5);
assert.equal(forwardPose.turn, -reversePose.turn);
assert.equal(forwardPose.spread, reversePose.spread);
for (const fps of [30, 120]) {
  const { pose } = passageAtSpeed(fps, 1);
  assert.ok(Math.abs(pose.turn - forwardPose.turn) < 1e-10);
  assert.ok(Math.abs(pose.spread - forwardPose.spread) < 1e-10);
}
for (let frame = 1; frame <= 20; frame++) {
  const pose = passage.sample(1 - frame / 60, 1 / 60, true);
  assert.ok(pose.spread > 0.6, "Keep the lens open through a reversal");
  if (frame === 1) assert.ok(pose.turn > 0, "Retain the previous turn on the first frame");
  if (frame === 20) assert.ok(pose.turn < 0, "Then turn into the reversed motion");
}
let resting;
for (let frame = 0; frame < 120; frame++) resting = passage.sample(1 - 20 / 60, 1 / 60, true);
assert.equal(resting, undefined, "A stationary column returns exactly to its original framing");
assert.equal(passage.sample(4, 1 / 60, false), undefined, "Reduced motion");
assert.equal(passage.sample(7, 1 / 60, true), undefined, "Enabling mid-browse");
assert.equal(passage.sample(10, 5, true), undefined, "Returning from a suspended tab");
const jump = passage.sample(30, 0.2, true);
assert.ok(jump.turn < 0.37 && jump.spread < 0.27, "A slow frame has a bounded response");

for (const [width, height] of [[1440, 900], [390, 844]]) {
  const frame = {
    shot: 29.1, detail: 0, cinematic: false, atlasLook: true,
    width, height, layout: "", model: new Vector3(),
  };
  const rest = archiveCameraAnchor(frame);
  const opening = archiveOpeningAnchor(rest, 0);
  assert.ok(opening.position.distanceTo(opening.aim) < 30, "Opening starts close enough for strong foreground parallax");
  assert.ok(opening.fov > rest.fov * 5, "Opening uses a short lens before settling into the hall");
  const early = archiveOpeningAnchor(rest, .7 / 7);
  const rush = archiveOpeningAnchor(rest, 1.7 / 7);
  assert.ok(early.aim.distanceTo(rush.aim) > 20, "The visible rush crosses many rows within one second");
  const approach = archiveOpeningAnchor(rest, 6.8 / 7);
  const stopped = archiveOpeningAnchor(rest, 1);
  assert.ok(stopped.position.distanceTo(rest.position) < 1e-10, "Flight and hall share the final camera position");
  assert.ok(stopped.aim.distanceTo(rest.aim) < 1e-10, "Flight and hall share the final aim");
  assert.ok(Math.abs(stopped.fov - rest.fov) < 1e-10, "Flight and hall share the final projection");
  assert.ok(approach.position.distanceTo(stopped.position) < .1, "The last fifth of a second brakes to a stationary frame");
  const after = archiveOpeningAnchor(rest, 1.1);
  assert.deepEqual(stopped, after, "Holding the last frame never overshoots");
  const moving = archiveCameraAnchor({ ...frame, passage: forwardPose });
  assert.ok(moving.fov > rest.fov * 1.03 && moving.fov < rest.fov * 1.07);
  assert.ok(moving.aim.distanceTo(rest.aim) < 0.25, "Keep the active archive in view");
  const film = { ...frame, cinematic: true };
  assert.deepEqual(archiveCameraAnchor(film), archiveCameraAnchor({ ...film, passage: forwardPose }));
}
console.log(
  JSON.stringify(
    {
      forwardPeaks: [peak(22.7), peak(23.3)],
      returnPeaks: [peak(24.2), peak(24.8)],
      maxFrameDelta,
      checks: "passed",
    },
    null,
    2,
  ),
);
