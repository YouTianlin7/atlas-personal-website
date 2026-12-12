import assert from "node:assert/strict";
import { mkdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { Group, MathUtils, Object3D, Quaternion, Vector3 } from "three";

const bundle = new URL("../.tools/knowledge-handoff-check.mjs", import.meta.url);
await mkdir(new URL("../.tools/", import.meta.url), { recursive: true });
await build({
  entryPoints: [fileURLToPath(new URL("../src/knowledge-handoff.ts", import.meta.url))],
  outfile: fileURLToPath(bundle), bundle: true, platform: "node", format: "esm", packages: "external", logLevel: "silent",
});

const close = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, `${message}: ${actual} ≠ ${expected}`);
const sameVector = (actual, expected, message) => close(actual.distanceTo(expected), 0, message);
const span = anchor => 2 * anchor.position.distanceTo(anchor.aim) * Math.tan(MathUtils.degToRad(anchor.fov / 2));
const snapshot = anchor => ({ position: anchor.position.toArray(), aim: anchor.aim.toArray(), fov: anchor.fov });

try {
  const { interpolateAnchor, sourceDeskPose } = await import(bundle.href);
  const from = { position: new Vector3(-95, 55, 84), aim: new Vector3(0, 0, 0), fov: 4.14 };
  const to = { position: new Vector3(-11, 8.2, 19.1), aim: new Vector3(0, -2.3, -.75), fov: 32 };
  const before = [snapshot(from), snapshot(to)];
  for (const [progress, expected] of [[0, from], [1, to], [-1, from], [2, to]]) {
    const result = interpolateAnchor(from, to, progress);
    sameVector(result.position, expected.position, "Endpoint position");
    sameVector(result.aim, expected.aim, "Endpoint aim");
    close(result.fov, expected.fov, "Endpoint lens");
  }
  const fromSpan = span(from), toSpan = span(to);
  for (let frame = 0; frame <= 100; frame++) {
    const progress = frame / 100;
    const result = interpolateAnchor(from, to, progress);
    const reverse = interpolateAnchor(to, from, 1 - progress);
    const currentSpan = span(result);
    assert.ok(currentSpan >= Math.min(fromSpan, toSpan) - 1e-9 && currentSpan <= Math.max(fromSpan, toSpan) + 1e-9,
      "The subject cannot shrink through an overshooting field of view");
    close(currentSpan, MathUtils.lerp(fromSpan, toSpan, progress), "Projected view height");
    sameVector(result.position, reverse.position, "Reversible position");
    sameVector(result.aim, reverse.aim, "Reversible aim");
    close(result.fov, reverse.fov, "Reversible lens");
  }
  const midpoint = interpolateAnchor(from, to, .5);
  close(span(midpoint), (fromSpan + toSpan) / 2, "Midpoint view height");
  const naiveMidpoint = { ...midpoint, fov: (from.fov + to.fov) / 2 };
  assert.ok(span(naiveMidpoint) > span(midpoint) * 1.8, "The fixture detects the former mid-flight shrink");
  assert.deepEqual([snapshot(from), snapshot(to)], before, "Interpolation leaves both anchors unchanged");
  midpoint.position.set(1, 2, 3);
  midpoint.aim.set(4, 5, 6);
  assert.deepEqual([snapshot(from), snapshot(to)], before, "Returned vectors do not alias source anchors");

  const parent = new Group();
  parent.position.set(4, -2, 6);
  parent.rotation.y = .3;
  parent.scale.setScalar(1.2);
  const model = new Object3D();
  model.position.set(-2, .4, -1.5);
  model.rotation.y = -.2;
  parent.add(model);
  const original = { position: model.position.toArray(), quaternion: model.quaternion.toArray(), scale: model.scale.toArray() };
  const pose = sourceDeskPose(model);
  const posedCenter = new Vector3(0, .5, 0).multiply(pose.scale).applyQuaternion(pose.quaternion).add(pose.position);
  sameVector(posedCenter, model.localToWorld(new Vector3(0, 1.85, 0)), "Closed desk shares the source cassette center");
  close(pose.scale.x * 6.8, 5 * 1.2, "Closed desk shares the source cassette width");
  const expectedRotation = model.getWorldQuaternion(new Quaternion()).multiply(
    new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2));
  close(1 - Math.abs(pose.quaternion.dot(expectedRotation)), 0, "Closed desk starts upright in the source frame");
  assert.deepEqual({ position: model.position.toArray(), quaternion: model.quaternion.toArray(), scale: model.scale.toArray() }, original,
    "The source model's local transform is preserved");
  console.log("Knowledge handoff passed: endpoint lenses, bounded spans, reversible path, source alignment and immutable inputs.");
} finally {
  await rm(bundle, { force: true });
}
