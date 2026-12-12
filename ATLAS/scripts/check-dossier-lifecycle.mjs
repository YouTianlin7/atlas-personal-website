import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const require = createRequire(import.meta.url);
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  cache.set(file, exports);
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const localRequire = id => id.startsWith(".") ? load(resolve(dirname(file), id.endsWith(".ts") ? id : `${id}.ts`)) : require(id);
  new Function("require", "exports", outputText)(localRequire, exports);
  return exports;
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const THREE = require("three");
const { DossierScene } = load(resolve(root, "src/dossier-scene.ts"));

function fixture() {
  let finishCompile;
  const pending = new Promise(resolve => { finishCompile = resolve; });
  const calls = { renderTargets: 0, updates: 0, releases: 0, shadows: 0 };
  const renderer = {
    shadowMap: { type: THREE.PCFShadowMap },
    localClippingEnabled: false,
    domElement: { width: 1440, height: 900 },
    toneMappingExposure: 1.17,
    getRenderTarget: () => null,
    setRenderTarget: () => { calls.renderTargets++; },
    compileAsync: () => pending,
  };
  const source = new THREE.Scene();
  const casing = {
    frame: new THREE.Group(),
    seal: Array.from({ length: 2 }, () => ({ strip: new THREE.Object3D(), edge: new THREE.Object3D() })),
    sealProgress: 1,
  };
  const cassette = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  casing.frame.add(shell);
  source.add(casing.frame, cassette);
  const scene = new THREE.Scene();
  const presentation = new THREE.Group();
  scene.add(presentation);
  const dossier = Object.create(DossierScene.prototype);
  Object.assign(dossier, {
    scene, presentation, casing,
    archive: {
      scene: source,
      anchor: { position: new THREE.Vector3(0, 0, 10), aim: new THREE.Vector3(), fov: 29 },
      release() {
        calls.releases++;
        source.removeFromParent();
        source.add(casing.frame);
      },
    },
    graphics: { renderer, environment: null },
    camera: new THREE.PerspectiveCamera(),
    archiveLights: [],
    listeners: new AbortController(),
    shadow: { dispose() { calls.shadows++; } },
    active: false,
    disposed: false,
    stageCase() {},
    update() { calls.updates++; },
  });
  return { dossier, source, casing, cassette, shell, renderer, calls, finishCompile };
}

const normal = fixture();
const completed = normal.dossier.warm();
assert.equal(normal.casing.frame.parent, normal.dossier.presentation);
assert.equal(normal.casing.frame.visible, true);
assert.equal(normal.cassette.parent, normal.source);
assert.equal(normal.renderer.localClippingEnabled, false);
assert.equal(normal.shell.material.clippingPlanes, null);
normal.finishCompile();
await completed;
assert.equal(normal.calls.updates, 2);
assert.equal(normal.calls.releases, 1);
assert.equal(normal.calls.renderTargets, 2);
assert.equal(normal.renderer.shadowMap.type, THREE.PCFShadowMap);
assert.equal(normal.renderer.toneMappingExposure, 1.17);
assert.equal(normal.casing.frame.parent, normal.source);
assert.equal(normal.casing.sealProgress, 0);
assert.equal(normal.cassette.parent, normal.source);
assert.equal(normal.renderer.localClippingEnabled, false);
assert.equal(normal.shell.material.clippingPlanes, null);

const interrupted = fixture();
const warming = interrupted.dossier.warm();
interrupted.dossier.dispose();
interrupted.dossier.dispose();
interrupted.finishCompile();
await warming;
assert.equal(interrupted.calls.updates, 0);
assert.equal(interrupted.calls.renderTargets, 0);
assert.equal(interrupted.calls.releases, 1);
assert.equal(interrupted.calls.shadows, 1);
assert.equal(interrupted.casing.frame.parent, interrupted.source);
assert.equal(interrupted.casing.sealProgress, 0);
assert.equal(interrupted.cassette.parent, interrupted.source);
assert.equal(interrupted.renderer.localClippingEnabled, false);
assert.equal(interrupted.shell.material.clippingPlanes, null);
assert.equal(interrupted.renderer.shadowMap.type, THREE.PCFShadowMap);
await interrupted.dossier.warm();
assert.equal(interrupted.calls.renderTargets, 0);
console.log("Dossier prewarm restores shared resources normally and does no rendering after disposal.");
