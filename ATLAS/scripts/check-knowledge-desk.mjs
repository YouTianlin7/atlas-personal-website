import assert from "node:assert/strict";
import { mkdir, rm } from "node:fs/promises";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { PerspectiveCamera, Vector3 } from "three";

// Geometry/state-only verification: this does not stand in for browser/GPU QA.
const canvasContext = new Proxy({ measureText: text => ({ width: text.length * 22 }) }, {
  get(target, key) { return key in target ? target[key] : () => {}; },
  set(target, key, value) { target[key] = value; return true; },
});
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => canvasContext }) };
const bundle = new URL("../.tools/knowledge-desk-check.mjs", import.meta.url);
await mkdir(new URL("../.tools/", import.meta.url), { recursive: true });
await build({ stdin: { contents: 'export { KnowledgeDesk } from "./src/knowledge-desk.ts"; export { records } from "./src/data.ts";',
  resolveDir: fileURLToPath(new URL("../", import.meta.url)), loader: "ts" },
  outfile: fileURLToPath(bundle), bundle: true, platform: "node", format: "esm", packages: "external", logLevel: "silent" });
try {
  const { KnowledgeDesk, records } = await import(bundle.href);
  const root = records.findIndex(record => record.slug === "mathematics");
  const child = records.findIndex(record => record.slug === "linear-algebra");
  const template = records.find(record => record.sectionKey === "knowledge" && record.kind === "document");
  const offset = records.length;
  for (let i = 0; i < 50; i++) records.push({ ...template, id: `TEST-${i}`, title: `Synthetic test ${i}`, parent: root, children: [] });
  const all = Array.from({length: 50}, (_, i) => offset + i);
  const camera = new PerspectiveCamera(34, 1440 / 900, 5, 300);
  const desk = new KnowledgeDesk();
  const sample = (frames = 90, width = 1440, height = 900, reduced = false) => {
    const anchor = desk.anchor(width, height);
    camera.aspect = width / height; camera.fov = anchor.fov;
    camera.position.copy(anchor.position); camera.lookAt(anchor.aim); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    for (let frame = 0; frame < frames; frame++) desk.update(1 / 60, reduced, width, height, camera);
    desk.group.updateMatrixWorld(true);
    desk.group.traverse(object => assert.ok(object.matrixWorld.elements.every(Number.isFinite), "Every rendered transform stays finite"));
  };
  for (const size of [0, 1, 7, 50]) {
    const files = all.slice(0, size);
    desk.setCollection(root, files); desk.select(files[0] ?? root); sample();
    assert.equal(desk.state.visibleSlots, Math.min(size, 5));
    for (let ordinal = 0; ordinal < size; ordinal++) {
      desk.select(files[ordinal]); sample(45);
      assert.equal(desk.displayedReadingIndex, files[ordinal]);
      const visible = desk.slots.filter(slot => slot.root.visible);
      assert.equal(new Set(visible.map(slot => slot.index)).size, visible.length);
      assert.ok(visible.some(slot => slot.index === files[ordinal]));
      assert.ok(visible.every(slot => Math.abs(slot.root.position.x + .12) < .001), "Folios share one fore-aft track, not a horizontal carousel");
      const selected = visible.find(slot => slot.index === files[ordinal]);
      assert.ok(visible.every(slot => slot === selected || slot.root.position.z < selected.root.position.z), "Selected folio reaches the front tray");
    }
    sample(60, 390, 844); assert.equal(desk.state.visibleSlots, Math.min(size, 3));
    sample(60, 1920, 1080); assert.equal(desk.state.visibleSlots, Math.min(size, 7));
    assert.ok(desk.state.cacheSize <= 32);
  }
  desk.setCollection(root, all.slice(0, 7)); desk.select(all[0]); sample();
  for (let i = 0; i < 15; i++) { desk.select(all[i % 7]); sample(1); }
  sample(); assert.equal(desk.displayedReadingIndex, all[0], "Latest intent wins without a queued carousel");
  const resting = desk.slots.find(slot => slot.index === all[0]).root.position.clone();
  desk.setReading(true); sample(60); assert.equal(desk.readingProgress, 1);
  const reading = desk.slots.find(slot => slot.index === all[0]);
  assert.ok(reading.root.visible, "The physical reading folio remains in the box");
  assert.ok(reading.root.position.distanceTo(resting) < .4, "Reading is a short rail motion, not a large flight to the DOM");
  desk.select(all[1]);
  assert.equal(desk.displayedReadingIndex, all[0]);
  let committed = false;
  for (let frame = 0; frame < 70; frame++) {
    const before = desk.displayedReadingIndex; sample(1);
    if (before !== desk.displayedReadingIndex) {
      committed = true; assert.equal(desk.readingContentProgress, 0); assert.equal(desk.readingProgress, 0);
    }
  }
  assert.ok(committed); assert.equal(desk.displayedReadingIndex, all[1]); assert.equal(desk.readingContentProgress, 1);
  desk.select(all[2]); sample(4); desk.select(all[1]); sample(50);
  assert.equal(desk.displayedReadingIndex, all[1]); assert.equal(desk.readingProgress, 1);
  desk.setReading(false); sample(30);
  desk.setCollection(root, [child]); desk.select(child); sample();
  desk.setCollection(child, all.slice(0, 5)); desk.select(all[0]);
  for (let frame = 0; frame < 70; frame++) {
    sample(1);
    assert.ok(desk.state.visibleSlots + Number(desk.state.sourceVisible) > 0, "Hierarchy retains an actual enclosing folio");
    assert.equal(desk.state.opening, 1, "Changing index does not reclose the case");
  }
  assert.equal(desk.state.collection, child); assert.equal(desk.state.transition, false);
  assert.ok(desk.source.root.visible, "The full-height mother folio stays behind the shorter leaves");
  assert.ok(desk.slots.filter(slot => slot.root.visible).every(slot => slot.root.scale.y < desk.source.root.scale.y));
  assert.ok(desk.contextSlots.some(slot => slot.root.visible), "Real subject folders remain at the rear");
  assert.ok(desk.state.meshCount < 65, `Stable nested view stays below 65 meshes (${desk.state.meshCount})`);
  for (let i = 0; i < 10; i++) {
    desk.setCollection(i % 2 ? child : root, i % 2 ? all.slice(0, 3) : [child]);
    desk.select(i % 2 ? all[0] : child); sample(3);
  }
  sample(); assert.equal(desk.state.collection, child); assert.equal(desk.state.transition, false);
  const bounds = () => {
    const points = [];
    desk.group.traverseVisible(object => {
      if (!object.isMesh) return;
      object.geometry.computeBoundingBox(); const {min,max}=object.geometry.boundingBox;
      for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z]){
        const p=object.localToWorld(new Vector3(x,y,z)).project(camera); points.push({x:(p.x+1)/2,y:(1-p.y)/2});
      }
    });
    return { left:Math.min(...points.map(p=>p.x)),right:Math.max(...points.map(p=>p.x)),top:Math.min(...points.map(p=>p.y)),bottom:Math.max(...points.map(p=>p.y))};
  };
  sample(90,1440,900); const desktop=bounds(); sample(90,390,844); const mobile=bounds();
  console.log("Projected depth-stack bounds",{desktop,mobile});
  assert.ok(desktop.left>=0 && desktop.right<.68 && desktop.top>.1 && desktop.bottom<.84);
  assert.ok(mobile.left>0 && mobile.right<1 && mobile.top>.1 && mobile.bottom<.48);
  const resources=()=>{const geometries=new Set(),materials=new Set();desk.group.traverse(o=>{if(o.isMesh){geometries.add(o.geometry);[o.material].flat().forEach(m=>materials.add(m));}});return{geometries:geometries.size,materials:materials.size};};
  const baseline=resources();
  for(let i=0;i<20;i++){desk.close();sample();assert.equal(desk.visible,false);desk.setCollection(child,all.slice(0,5));desk.select(all[i%5]);sample();assert.deepEqual(resources(),baseline);assert.ok(desk.state.cacheSize<=32);}
  desk.close();sample();desk.setArrival(0);desk.setCollection(root,[child]);desk.select(child);desk.setReading(true);sample(10);
  assert.equal(desk.state.opening,0);assert.equal(desk.readingProgress,0);
  desk.setArrival(1);sample(120);assert.equal(desk.state.opening,1);assert.equal(desk.readingProgress,1);
  desk.close();sample(1,390,844,true);assert.equal(desk.visible,false);
  let released=0;desk.ribGeometry.addEventListener("dispose",()=>released++);desk.dispose();desk.dispose();assert.equal(released,1);
  console.log(`Knowledge depth stack passed: bounded 0/1/7/50-item windows, front-to-back order, visible mother folio, short reading extraction, interrupted identity handoff, merged mesh budget and 20 reopen cycles. Stable ${baseline.geometries} geometries / ${baseline.materials} materials. Browser/GPU performance is measured separately.`);
} finally { await rm(bundle, { force: true }); }
