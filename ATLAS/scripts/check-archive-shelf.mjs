import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";
import { ArchiveShelf, createShelfStand, positionShelfStand } from "../src/archive-shelf.ts";
import { archiveCameraAnchor } from "../src/archive-camera.ts";

for (const size of [0, 1, 2, 9, 5000]) {
  const files = Array.from({ length: size }, (_, i) => 10000 - i);
  const shelf = new ArchiveShelf(files);
  assert.equal(shelf.cell(-1), undefined);
  assert.equal(shelf.file({ lane: 1, row: 12 }), undefined);
  assert.equal(shelf.file({ lane: 2, row: 11 }), undefined);
  for (const center of [12, 12.5, 12 + size / 2, 11 + size]) {
    const cells = shelf.visible(center);
    assert.ok(cells.length <= Math.min(size, 12));
    const indices = cells.map(cell => shelf.file(cell));
    assert.equal(new Set(indices).size, cells.length, "A physical slot has exactly one file");
    for (const [i, cell] of cells.entries()) assert.deepEqual(shelf.cell(indices[i]), cell);
    if (size > 0) {
      const stand = createShelfStand();
      positionShelfStand(stand, shelf, center);
      assert.equal(stand.scale.x, (size - 1) * 3.65 + 5.6);
      assert.ok(Math.abs(shelf.focusX(center)) <= 1);
    }
  }
}

for (const [width, height] of [[1280, 720], [1440, 900], [1920, 1080], [390, 844]]) {
  const model = new Vector3(0, -3.47, -2.17);
  const core = model.clone().add(new Vector3(0.55, 1.58, 0.116));
  const frame = {
    width, height, model, core, shot: 29.1, detail: 0, cinematic: false,
    atlasLook: true, layout: "", shelf: true,
  };
  const anchor = archiveCameraAnchor(frame);
  const camera = new PerspectiveCamera(anchor.fov, width / height, 5, 300);
  camera.position.copy(anchor.position);
  camera.lookAt(anchor.aim);
  camera.updateMatrixWorld();
  const card = model.clone().add(new Vector3(0, 1.85, 0)).project(camera);
  const screenX = (card.x + 1) / 2, screenY = (1 - card.y) / 2;
  assert.ok(width > height ? screenX > 0.3 && screenX < 0.38 : Math.abs(screenX - 0.5) < 0.01);
  assert.ok(width > height ? screenY > 0.4 && screenY < 0.5 : screenY > 0.3 && screenY < 0.39);
  const pair = new ArchiveShelf([21, 22]);
  const pairAnchor = archiveCameraAnchor({ ...frame, shelfFocusX: pair.focusX(12) });
  camera.position.copy(pairAnchor.position);
  camera.lookAt(pairAnchor.aim);
  camera.updateMatrixWorld();
  const second = new Vector3(pair.x(13, 12), -4.3 + 1.85, pair.z(13, 12)).project(camera);
  const secondX = (second.x + 1) / 2;
  assert.ok(width > height ? secondX > 0.5 && secondX < 0.64 : secondX > 0.85 && secondX < 1,
    "Show the next slot before the desktop title or peeking beside the mobile selection");
  for (const shelf of [true, false]) {
    const resting = archiveCameraAnchor({ ...frame, shelf });
    const restDistance = resting.position.distanceTo(resting.aim);
    let distance = restDistance;
    for (let step = 0; step <= 100; step++) {
      const pose = archiveCameraAnchor({ ...frame, shelf, portal: step / 100 });
      const next = pose.position.distanceTo(pose.aim);
      assert.ok(next <= distance + 1e-10 && next > camera.near, "Enter continuously without clipping the core");
      if (step <= 20) assert.ok(Math.abs(next - restDistance) < 1e-10, "Raise the cassette first");
      distance = next;
      if (step === 100) {
        assert.ok(pose.aim.distanceTo(core) < 1e-10);
        assert.ok(Math.abs(2 * next * Math.tan(pose.fov * Math.PI / 360) - 0.52) < 1e-10);
      }
    }
  }
}
console.log("Finite shelves, bounded pool, desktop/mobile framing and optical entry passed.");
