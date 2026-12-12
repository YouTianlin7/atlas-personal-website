import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import * as THREE from "three";
import { OBB } from "three/addons/math/OBB.js";
import { ROW_SPACING } from "../src/archive-loop.ts";
import { dossierArrivalPose, dossierCenterHeight, dossierCover, dossierPaper, paperHeight, paperWidth } from "../src/dossier-kinematics.ts";
import { dossierMechanics, dossierRailPose } from "../src/dossier-case-motion.ts";

const require = createRequire(import.meta.url);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file);
  if (file.endsWith("dossier-materials.ts")) return { createDossierSurfaces: () => ({
    ...Object.fromEntries(["seam", "nickel", "brass"].map(key => [key, new THREE.MeshStandardMaterial()])),
  }) };
  const exports = {};
  cache.set(file, exports);
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const localRequire = id => id.startsWith(".") ? load(resolve(dirname(file), id.endsWith(".ts") ? id : `${id}.ts`)) : require(id);
  new Function("require", "exports", outputText)(localRequire, exports);
  return exports;
}
const { createDossierCase, setDossierCaseOpening, setDossierSeal } = load(resolve(root, "src/dossier-case.ts"));
const { CASSETTE, createAtlasCassette } = load(resolve(root, "src/atlas-cassette.ts"));
const casing = createDossierCase();
const near = (a, b, message) => assert.ok(Math.abs(a - b) < 1e-7, message ?? `${a} != ${b}`);

setDossierCaseOpening(casing, 0);
const standard = createAtlasCassette(false, "opaque");
const standardBounds = new THREE.Box3().setFromObject(standard);
const closedBounds = new THREE.Box3().setFromObject(casing.frame);
for (const edge of ["min", "max"])
  for (const axis of ["x", "y", "z"])
    near(closedBounds[edge][axis], standardBounds[edge][axis], `Closed ${edge} ${axis} must match every standard cassette`);
assert.ok(closedBounds.getSize(new THREE.Vector3()).z < ROW_SPACING);
const front = casing.cover.children.filter(part => part.userData.cassetteSide === "lid");
const tray = casing.frame.children.filter(part => part.userData.cassetteSide === "tray");
assert.ok(front.length && tray.length, "The standard shell has a movable lid and a tray");
assert.ok([...front, ...tray].every(mesh => !mesh.material.transparent && mesh.material.transmission === 0));

const sealSnapshot = () => casing.seal.map(({ strip, edge }) => [strip.visible, strip.scale.x, strip.position.x, edge.visible, edge.position.x]);
const sealFrames = Array.from({ length: 241 }, (_, frame) => {
  const { seal } = dossierArrivalPose(frame / 240);
  setDossierSeal(casing, seal);
  casing.seal.forEach(({ strip }, index) => {
    const sign = index === 0 ? -1 : 1;
    near(strip.position.x + sign * .5 * CASSETTE.seal.halfLength * strip.scale.x, sign * CASSETTE.seal.halfLength,
      "A strip's outside endpoint stays pinned while the center opens");
    assert.equal(strip.visible, seal < 1);
  });
  return sealSnapshot();
});
assert.equal(dossierArrivalPose(.5).seal, 0, "The seal holds while the case first rises");
assert.ok(dossierArrivalPose(.74).seal > 0 && dossierArrivalPose(.74).seal < 1);
assert.equal(dossierArrivalPose(1).seal, 1, "The scan finishes before opening the lid");
for (let frame = 240; frame >= 0; frame--) {
  setDossierSeal(casing, dossierArrivalPose(frame / 240).seal);
  assert.deepEqual(sealSnapshot(), sealFrames[frame], "The same trace runs backward without a jump");
}

function snapshot() {
  return [casing.frame, casing.cover, ...casing.rails.flatMap(({ track, extension }) => [track, extension])]
    .map(object => [object.position.toArray(), object.rotation.toArray(), object.scale.toArray()]);
}
function overlap(a0, a1, b0, b1) { return Math.min(a1, b1) - Math.max(a0, b0); }
const d = dossierMechanics;
for (let frame = 0; frame <= 500; frame++) {
  const opening = frame / 500;
  const pose = dossierCover(opening);
  const rails = dossierRailPose(pose.slide);
  assert.ok(overlap(-d.railHalfLength, d.railHalfLength, rails.extension - d.extensionHalfLength, rails.extension + d.extensionHalfLength) > 2.5);
  assert.ok(overlap(rails.extension - d.extensionHalfLength, rails.extension + d.extensionHalfLength, rails.slide - d.runnerHalfLength, rails.slide + d.runnerHalfLength) > 2.4);
  near(d.runnerBack - d.rollerFront, .001);
  if (opening <= .40) near(pose.trayZ, 0);
  if (pose.slide > 0) near(pose.front, .17, "The lid first clears the rim, then slides sideways");
}
near(dossierCover(0).trayY, dossierCenterHeight);
near(dossierCover(.30).slide, d.coverTravel);
assert.ok(dossierCover(1).slide - d.coverHalfWidth - paperWidth / 2 > .28);

function meshBounds(mesh) {
  mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox;
  const center = box.getCenter(new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
  const half = box.getSize(new THREE.Vector3()).multiply(mesh.getWorldScale(new THREE.Vector3())).multiplyScalar(.5);
  const rotation = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(mesh.getWorldQuaternion(new THREE.Quaternion())));
  return new OBB(center, half, rotation);
}
function paperBounds(pose) {
  const rotation = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pose.pitch, pose.yaw, pose.roll, "YXZ"));
  return new OBB(new THREE.Vector3(pose.x, pose.y, pose.z),
    new THREE.Vector3(paperWidth / 2, paperHeight / 2, .004 + pose.bend).multiplyScalar(pose.scale),
    new THREE.Matrix3().setFromMatrix4(rotation));
}
// Check actual triangles when a bound overlaps the paper. A box alone would
// also occupy the original open rim or the empty area between small details.
function intersectsSurface(mesh, paper) {
  const intoPaper = new THREE.Matrix4().setFromMatrix3(paper.rotation).setPosition(paper.center).invert().multiply(mesh.matrixWorld);
  const box = new THREE.Box3(paper.halfSize.clone().negate(), paper.halfSize);
  const triangle = new THREE.Triangle();
  const points = [triangle.a, triangle.b, triangle.c];
  const vertices = mesh.geometry.getAttribute("position");
  const index = mesh.geometry.getIndex();
  for (let offset = 0; offset < (index?.count ?? vertices.count); offset += 3) {
    points.forEach((point, corner) => point.fromBufferAttribute(vertices,
      index ? index.getX(offset + corner) : offset + corner).applyMatrix4(intoPaper));
    if (box.intersectsTriangle(triangle)) return true;
  }
  return false;
}
const mechanics = [];
casing.frame.traverse(child => { if (child.isMesh) mechanics.push(child); });
for (const angle of [0, -.83 * Math.PI, .28 * Math.PI, -8 * Math.PI * 2 / 9]) {
  for (let frame = 0; frame <= 500; frame++) {
    const opening = frame / 500;
    setDossierCaseOpening(casing, opening);
    casing.frame.updateMatrixWorld(true);
    const hardware = mechanics.map(meshBounds);
    for (let index = 0; index < 9; index++) {
      const paper = paperBounds(dossierPaper(index, 9, opening, angle, 0, 0));
      hardware.forEach((part, partIndex) => assert.ok(!part.intersectsOBB(paper) || !intersectsSurface(mechanics[partIndex], paper),
        `Paper ${index} crosses ${mechanics[partIndex].name} at ${opening}, angle ${angle}`));
    }
  }
}
const openings = Array.from({ length: 241 }, (_, frame) => {
  setDossierCaseOpening(casing, frame / 240);
  return snapshot();
});
for (let frame = 240; frame >= 0; frame--) {
  setDossierCaseOpening(casing, frame / 240);
  assert.deepEqual(snapshot(), openings[frame]);
}
console.log("Matching opaque exterior, 241 reversible seal poses, reversible lid and engaged rails, and 2,004 paper / hardware clearance samples passed.");
