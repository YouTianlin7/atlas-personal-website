import assert from "node:assert/strict";
import * as THREE from "three";
import { createAtlasCassette } from "../src/atlas-cassette.ts";
import { atlasArrayMaterial } from "../src/atlas-materials.ts";

const packed = createAtlasCassette(false, "opaque");
const openable = createAtlasCassette(true, "opaque");
const glazed = createAtlasCassette();
const inspector = createAtlasCassette(true, "opaque", true);
function triangles(part) {
  const vertices = part.geometry.attributes.position.array;
  return Array.from({ length: vertices.length / 9 }, (_, i) => vertices.slice(i * 9, (i + 1) * 9).join(","));
}
assert.deepEqual(new THREE.Box3().setFromObject(packed), new THREE.Box3().setFromObject(glazed),
  "The opaque case keeps the original width, height and thickness");
for (const part of packed.children) {
  const { material } = part;
  const arrayMaterial = atlasArrayMaterial(material.name, "opaque");
  assert.ok(arrayMaterial?.opacity === 1 && arrayMaterial.depthWrite && !arrayMaterial.transmission && !arrayMaterial.transparent);
  assert.ok(material.opacity === 1 && material.depthWrite && !material.transmission && !material.transparent);
  const pieces = openable.children.filter(piece => piece.material.name === material.name);
  assert.ok(pieces.every(piece => piece.material.color.equals(material.color)));
  assert.deepEqual(pieces.flatMap(triangles).sort(), triangles(part).sort(),
    `${material.name} has identical geometry in the packed and openable forms`);
}
const panel = packed.children.find(part => part.material.name === "Ceramic_Panel");
assert.ok(atlasArrayMaterial("Ceramic_Panel", "opaque").color.equals(panel.material.color));
assert.ok(atlasArrayMaterial("Index_Inlay", "opaque").color.equals(atlasArrayMaterial("Index_Inlay").color));
assert.equal(openable.children.find(part => part.material.name === "Ceramic_Panel")?.userData.cassetteSide, "lid");
assert.equal(openable.children.find(part => part.material.name === "Optical_Diffuser")?.userData.cassetteSide, "tray");
assert.ok(!packed.children.some(part => part.userData.assemblyPart === "optical-core"));
assert.ok(inspector.children.some(part => part.userData.assemblyPart === "optical-core"));
assert.equal(inspector.children.find(part => part.material.name === "Ceramic_Panel")?.material.transmission, 0);

console.log("Matching cassette exteriors, fixed shell dimensions, opaque finishes, and optional inspector optics passed.");
