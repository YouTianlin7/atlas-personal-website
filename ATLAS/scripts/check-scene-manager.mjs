import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const path = new URL("../src/scene-manager.ts", import.meta.url);
const { outputText } = ts.transpileModule(await readFile(path, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const { SceneManager } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);

function trackedScene(name, events) {
  events.push(`new ${name}`);
  return {
    activate() { events.push(`enter ${name}`); },
    deactivate() { events.push(`leave ${name}`); },
    dispose() { events.push(`dispose ${name}`); },
  };
}

test("preparation is lazy, scene switches are exclusive, and release is reentrant", () => {
  const events = [];
  const manager = new SceneManager({
    archive: () => trackedScene("archive", events),
    viewer: () => {
      const scene = trackedScene("viewer", events);
      return {
        ...scene,
        dispose() {
          assert.notEqual(manager.active, "viewer");
          scene.dispose();
          manager.release("viewer");
        },
      };
    },
  });
  assert.deepEqual(events, []);
  const archive = manager.prepare("archive");
  assert.equal(manager.active, undefined);
  assert.equal(manager.activate("archive"), archive);
  manager.activate("archive");
  const viewer = manager.prepare("viewer");
  assert.equal(manager.active, "archive");
  assert.equal(manager.activate("viewer"), viewer);
  manager.release("viewer");
  assert.equal(manager.active, undefined);
  assert.notEqual(manager.prepare("viewer"), viewer);
  manager.activate("archive");
  manager.dispose();
  manager.dispose();
  assert.throws(() => manager.prepare("archive"), /disposed/);
  assert.deepEqual(events, [
    "new archive", "enter archive", "new viewer", "leave archive", "enter viewer",
    "leave viewer", "dispose viewer", "new viewer", "enter archive",
    "leave archive", "dispose archive", "dispose viewer",
  ]);
});

test("factory and activation errors preserve the last working scene", () => {
  const events = [];
  let ready = false;
  const manager = new SceneManager({
    archive: () => trackedScene("archive", events),
    viewer: () => {
      if (!ready) throw new Error("not loaded");
      const scene = trackedScene("viewer", events);
      return { ...scene, activate() { scene.activate(); throw new Error("unavailable"); } };
    },
  });
  manager.activate("archive");
  assert.throws(() => manager.activate("viewer"), /not loaded/);
  assert.equal(manager.active, "archive");
  ready = true;
  assert.throws(() => manager.activate("viewer"), /unavailable/);
  assert.equal(manager.active, "archive");
  assert.deepEqual(events, [
    "new archive", "enter archive", "new viewer", "leave archive",
    "enter viewer", "leave viewer", "enter archive",
  ]);
});

test("a broken destructor does not leak other prepared scenes", () => {
  const events = [];
  const manager = new SceneManager({
    archive: () => trackedScene("archive", events),
    viewer: () => ({
      ...trackedScene("viewer", events),
      dispose() { throw new Error("GPU cleanup failed"); },
    }),
  });
  manager.prepare("archive");
  manager.activate("viewer");
  assert.throws(() => manager.dispose(), AggregateError);
  assert.equal(manager.active, undefined);
  assert.ok(events.includes("dispose archive"));
  manager.dispose();
});
