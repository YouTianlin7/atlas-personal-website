import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { KnowledgeBackdrop } from "../src/knowledge-backdrop.ts";

function fixture() {
  const outer = new THREE.WebGLRenderTarget(12, 12);
  const renderer = {
    target: outer, face: 2, mip: 3, autoClear: false, toneMappingExposure: 1.6,
    width: 800, height: 600, calls: [],
    getRenderTarget() { return this.target; },
    getActiveCubeFace() { return this.face; },
    getActiveMipmapLevel() { return this.mip; },
    setRenderTarget(target, face = 0, mip = 0) { this.target = target; this.face = face; this.mip = mip; },
    getDrawingBufferSize(size) { return size.set(this.width, this.height); },
    initRenderTarget(target) { this.calls.push({ action: "init", target }); },
    compileAsync(scene, camera) {
      this.calls.push({ action: "compile", scene, camera, target: this.target });
      return Promise.resolve();
    },
    render(scene, camera) {
      this.calls.push({ action: "render", scene, camera, target: this.target, autoClear: this.autoClear, exposure: this.toneMappingExposure });
    },
  };
  const source = new THREE.Scene();
  source.background = new THREE.Color("#e9e6df");
  const camera = new THREE.PerspectiveCamera();
  const backdrop = new KnowledgeBackdrop();
  const assertRestored = (exposure = 1.6) => {
    assert.equal(renderer.target, outer);
    assert.equal(renderer.face, 2);
    assert.equal(renderer.mip, 3);
    assert.equal(renderer.autoClear, false);
    assert.equal(renderer.toneMappingExposure, exposure);
  };
  return { renderer, source, camera, backdrop, assertRestored };
}

test("warmup compiles screen quad and offscreen source variants, restoring the caller target", async () => {
  const { renderer, source, camera, backdrop, assertRestored } = fixture();
  await backdrop.warmup(renderer, source, camera);
  const [init, screen, offscreen] = renderer.calls;
  assert.equal(init.action, "init");
  assert.equal(init.target.width, 800);
  assert.equal(init.target.height, 600);
  assert.equal(screen.target, null);
  assert.notEqual(screen.scene, source);
  assert.equal(offscreen.target, init.target);
  assert.equal(offscreen.scene, source);
  assertRestored();
  assert.equal(backdrop.render(renderer, 1), false);
  backdrop.dispose();
});

test("pending and rejected compile promises never retain the offscreen target or shared renderer settings", async () => {
  const { renderer, source, camera, backdrop, assertRestored } = fixture();
  let rejectCompile;
  let compilations = 0;
  renderer.compileAsync = function () {
    compilations++;
    this.autoClear = true; this.toneMappingExposure = .2;
    if (compilations === 1) return Promise.resolve();
    return new Promise((_, reject) => { rejectCompile = reject; });
  };
  const pending = backdrop.warmup(renderer, source, camera);
  assertRestored();
  await Promise.resolve();
  assert.equal(compilations, 2);
  assertRestored();
  rejectCompile(new Error("shader failed"));
  await assert.rejects(pending, /shader failed/);
  assertRestored();
  backdrop.dispose();
});

test("synchronous compilation exceptions restore render state", async () => {
  const { renderer, source, camera, backdrop, assertRestored } = fixture();
  renderer.compileAsync = function () {
    this.autoClear = true; this.toneMappingExposure = .3;
    throw new Error("compile threw");
  };
  await assert.rejects(backdrop.warmup(renderer, source, camera), /compile threw/);
  assertRestored();
  backdrop.dispose();
});

test("capture and presentation restore target, autoClear and exposure", () => {
  const { renderer, source, camera, backdrop, assertRestored } = fixture();
  backdrop.capture(renderer, source, camera);
  const capture = renderer.calls.at(-1);
  assert.equal(capture.scene, source);
  assert.notEqual(capture.target, renderer.target);
  assert.equal(capture.autoClear, true);
  assertRestored();
  renderer.toneMappingExposure = .8;
  assert.equal(backdrop.render(renderer, .4), true);
  const presentation = renderer.calls.at(-1);
  assert.equal(presentation.exposure, 1.6);
  assert.equal(presentation.autoClear, true);
  assert.equal(presentation.scene.children[0].material.opacity, .4);
  assertRestored(.8);
  backdrop.dispose();
});

test("render exceptions restore exposure and a failed recapture invalidates the old image", () => {
  const { renderer, source, camera, backdrop, assertRestored } = fixture();
  backdrop.capture(renderer, source, camera);
  renderer.render = function () {
    this.toneMappingExposure = .2;
    this.autoClear = false;
    this.setRenderTarget(null);
    throw new Error("draw failed");
  };
  assert.throws(() => backdrop.render(renderer, 1), /draw failed/);
  assertRestored();
  renderer.width = 1200;
  assert.throws(() => backdrop.capture(renderer, source, camera), /draw failed/);
  assertRestored();
  assert.equal(backdrop.render(renderer, 1), false);
  backdrop.dispose();
});

test("resize and clear keep a single target/texture, releasing resized storage and disposing once", async () => {
  const { renderer, source, camera, backdrop } = fixture();
  await backdrop.warmup(renderer, source, camera);
  const retained = renderer.calls[0].target;
  const texture = retained.texture;
  let disposals = 0;
  retained.addEventListener("dispose", () => disposals++);
  for (const [width, height] of [[800, 600], [390, 844], [1440, 900], [0, 0], [800, 600]]) {
    renderer.width = width; renderer.height = height;
    backdrop.capture(renderer, source, camera);
    assert.equal(renderer.calls.at(-1).target, retained);
    assert.equal(retained.texture, texture);
    assert.equal(retained.width, Math.max(1, width));
    assert.equal(retained.height, Math.max(1, height));
    backdrop.clear();
    assert.equal(backdrop.render(renderer, 1), false);
  }
  assert.equal(disposals, 4);
  backdrop.dispose();
  backdrop.dispose();
  assert.equal(disposals, 5);
  const calls = renderer.calls.length;
  backdrop.capture(renderer, source, camera);
  await backdrop.warmup(renderer, source, camera);
  assert.equal(backdrop.render(renderer, 1), false);
  assert.equal(renderer.calls.length, calls);
});

test("prewarming after a size change invalidates the previously captured frame", async () => {
  const { renderer, source, camera, backdrop } = fixture();
  backdrop.capture(renderer, source, camera);
  assert.equal(backdrop.render(renderer, 1), true);
  renderer.width = 1200;
  await backdrop.warmup(renderer, source, camera);
  assert.equal(backdrop.render(renderer, 1), false);
  backdrop.dispose();
});
