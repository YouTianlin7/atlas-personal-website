import assert from "node:assert/strict";
import { Matrix3, Matrix4, Euler, Vector3 } from "three";
import { OBB } from "three/addons/math/OBB.js";
import { dossierCover, dossierPaper, orbitRadius, paperHeight, paperWidth } from "../src/dossier-kinematics.ts";

const count = 9;
const tau = Math.PI * 2;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);
const sample = (opening, angle, reading = 0, selected = 0) =>
  Array.from({ length: count }, (_, index) => dossierPaper(index, count, opening, angle, reading, selected));

assert.ok(paperWidth < 4.54 && paperHeight < 3.27);
const stored = sample(0, 0);
stored.forEach((paper, index) => {
  near(paper.x, 0);
  near(paper.y, stored[0].y);
  near(paper.yaw, 0);

});
const depths = stored.map(paper => paper.z).sort((a, b) => b - a);
depths.slice(1).forEach((z, index) => assert.ok(depths[index] - z >= .008));
assert.ok(dossierCover(.05).front > 0);
assert.equal(dossierCover(.05).slide, 0);
assert.ok(dossierCover(1).trayZ < -orbitRadius);
assert.deepEqual(sample(.18, 0), stored, "The stack stays fully stored while the return camera starts moving");
assert.ok(sample(.27, 0)[0].z > stored[0].z + .01, "Sheets begin emerging during the lid's final deceleration");
assert.ok(dossierCover(.27).slide < dossierCover(1).slide);
assert.ok(Math.abs(sample(.45, 0)[1].x) > .1, "The stack spreads before its forward lift finishes");

for (let index = 0; index < count; index++) {
  const angle = -index * tau / count;
  const orbit = sample(1, angle, 0, index);
  const centers = new Set(orbit.map(paper => [paper.x.toFixed(5), paper.z.toFixed(5)].join(":")));
  assert.equal(centers.size, count);
  near(orbit[index].x, 0);
  near(orbit[index].z, orbitRadius + .22);
  const reading = sample(1, angle, 1, index);
  orbit.forEach((paper, other) => {
    const length = Math.hypot(paper.x, paper.z);
    near(Math.sin(paper.yaw), paper.x / length);
    near(Math.cos(paper.yaw), paper.z / length);
    if (other !== index) {
      near(reading[other].scale, .30);
      assert.ok(Math.abs(reading[other].x + 2.7) < 1.4, "Reading keeps neighbouring sheets in a small side orbit");
      near(reading[other].y, .65);
    }
  });
  assert.ok(reading[index].z > orbit[index].z);
  assert.ok(reading[index].y > orbit[index].y);

  const outward = Array.from({ length: 121 }, (_, frame) => sample(frame / 120, angle));
  const inward = Array.from({ length: 121 }, (_, frame) => sample((120 - frame) / 120, angle)).reverse();
  assert.deepEqual(outward, inward);
  assert.ok(outward.flat().every(paper => Object.values(paper).every(Number.isFinite)));
}

console.log("Nine stored sheets, independent outward-facing orbit, selected extraction and reversible paths passed.");

// Expanded bounding boxes include thickness and the maximum paper curvature.
// This catches the previous intersecting radial trajectories between keyframes.
function bounds(pose) {
  const rotation = new Matrix4().makeRotationFromEuler(new Euler(pose.pitch, pose.yaw, pose.roll, "YXZ"));
  return new OBB(
    new Vector3(pose.x, pose.y, pose.z),
    new Vector3(paperWidth / 2, paperHeight / 2, .004 + pose.bend).multiplyScalar(pose.scale),
    new Matrix3().setFromMatrix4(rotation),
  );
}
for (const angle of [0, -Math.PI * .83, Math.PI * .28]) {
  for (let frame = 0; frame <= 500; frame++) {
    const opening = frame / 500;
    const papers = sample(opening, angle).map(bounds);
    for (let first = 0; first < count; first++) {
      for (let second = first + 1; second < count; second++) {
        assert.ok(!papers[first].intersectsOBB(papers[second]), `Sheets ${first}/${second} intersect at ${opening}`);
      }
    }
  }
}
console.log("1,503 sampled opening poses remain collision-free, including paper thickness and curvature.");
