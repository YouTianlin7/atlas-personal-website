import assert from "node:assert/strict";
import { test } from "node:test";
import { MotionProfile } from "../src/motion-profile.ts";

test("the first stalled interval is measured from the frame before the click", () => {
  const profile = new MotionProfile(100);
  profile.frame(1000, 3, 1003);
  profile.start("open:math", 1010);
  profile.frame(1160, 26, 1186);
  const result = profile.snapshot().latest;
  assert.equal(result.interaction, "open:math");
  assert.equal(result.status, "complete");
  assert.equal(result.samples, 1);
  assert.equal(result.max, 160);
  assert.equal(result.firstFrameDelay, 150);
  assert.equal(result.framesOver33, 1);
  assert.equal(result.framesOver50, 1);
  assert.equal(result.jsFrameCost.max, 26);
  assert.equal(result.duration, 176);
});

test("whole-window percentiles retain stalls even after smooth settling frames", () => {
  const profile = new MotionProfile(2500);
  profile.frame(0, 1, 1);
  profile.start("read:projection", 5);
  profile.frame(120, 45, 165);
  let timestamp = 120;
  for (let frame = 0; frame < 150; frame++) {
    timestamp += 16;
    profile.frame(timestamp, 2, timestamp + 2);
  }
  const result = profile.snapshot().latest;
  assert.equal(result.status, "complete");
  assert.equal(result.p50, 16);
  assert.equal(result.max, 120);
  assert.equal(result.framesOver50, 1);
  assert.equal(result.jsFrameCost.max, 45);
  assert.ok(result.duration >= 2500);
});

test("a slow final callback is retained in the following visual frame interval", () => {
  const profile = new MotionProfile(100);
  profile.frame(0, 1, 1);
  profile.start("late-stall", 1);
  profile.frame(90, 150, 240);
  assert.notEqual(profile.snapshot().active, null);
  profile.frame(250, 1, 251);
  assert.equal(profile.snapshot().latest.max, 160);
  assert.equal(profile.snapshot().latest.jsFrameCost.max, 150);
});

test("completed and interrupted interactions are distinct and only the last two remain", () => {
  const profile = new MotionProfile(30);
  profile.frame(0, 1, 1);
  profile.start("open", 2);
  profile.frame(16, 1, 17);
  profile.start("back", 18);
  assert.equal(profile.snapshot().latest.status, "superseded");
  profile.frame(32, 1, 33);
  profile.frame(48, 1, 49);
  assert.equal(profile.snapshot().latest.interaction, "back");
  assert.equal(profile.snapshot().previous.interaction, "open");
  profile.start("reopen", 50);
  profile.frame(82, 1, 83);
  assert.equal(profile.snapshot().latest.interaction, "reopen");
  assert.equal(profile.snapshot().previous.interaction, "back");
});

test("counter peaks use existing sampled stats and are explicitly not per-frame GPU peaks", () => {
  const profile = new MotionProfile(10);
  profile.start("open", 0);
  profile.observeCounters({ drawCalls: 400, rendererPrograms: 42, rendererMemory: { geometries: 30, textures: 10 } });
  profile.observeCounters({ drawCalls: 56, rendererPrograms: 45, rendererMemory: { geometries: 29, textures: 12 } });
  profile.frame(16, 2, 18);
  assert.deepEqual(profile.snapshot().latest.sampledCounters, {
    cadence: "existing-1s-stats", samples: 2, drawCalls: 400, programs: 45, geometries: 30, textures: 12,
  });
});

test("background time cancels the recording and cannot contaminate the next measurement", () => {
  const profile = new MotionProfile(20);
  profile.frame(0, 1, 1);
  profile.start("cancelled", 2);
  profile.frame(16, 1, 17);
  assert.equal(profile.cancelHidden(), true);
  assert.equal(profile.snapshot().latest, null);
  assert.equal(profile.snapshot().active, null);
  profile.frame(30000, 1, 30001);
  profile.start("visible", 30002);
  profile.frame(30016, 1, 30017);
  profile.frame(30032, 1, 30033);
  assert.equal(profile.snapshot().latest.max, 16);
  assert.equal(profile.snapshot().cancelled, null);
});

test("high refresh or abnormal timestamps cannot grow the buffer indefinitely", () => {
  const profile = new MotionProfile(2500, 4);
  profile.start("bounded", 0);
  for (let frame = 1; frame <= 20; frame++) profile.frame(frame, .1, frame + .1);
  assert.equal(profile.snapshot().latest.samples, 4);
  assert.equal(profile.snapshot().latest.status, "capacity");
  assert.equal(profile.snapshot().active, null);
});
