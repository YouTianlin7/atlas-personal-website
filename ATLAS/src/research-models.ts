import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { t } from "./locale";

/** Models and materials are independent of navigation and motion. */
export function researchMaterials() {
  return {
    shell: new THREE.MeshStandardMaterial({ color: "#dcd8cf", roughness: .35, metalness: .18 }),
    white: new THREE.MeshStandardMaterial({ color: "#f0ede7", roughness: .49, metalness: .05 }),
    graphite: new THREE.MeshStandardMaterial({ color: "#32332f", roughness: .39, metalness: .38 }),
    dark: new THREE.MeshStandardMaterial({ color: "#171d1d", roughness: .29, metalness: .15 }),
    metal: new THREE.MeshStandardMaterial({ color: "#ada99d", roughness: .23, metalness: .88 }),
    brass: new THREE.MeshStandardMaterial({ color: "#968468", roughness: .32, metalness: .77 }),
    recess: new THREE.MeshStandardMaterial({ color: "#77766d", roughness: .55, metalness: .26 }),
    paper: new THREE.MeshStandardMaterial({ color: "#f4f1e9", roughness: .94, metalness: 0 }),
    signal: new THREE.MeshStandardMaterial({ color: "#f7dcc0", emissive: "#ffd8a1", emissiveIntensity: 1.8, roughness: .4 }),
  };
}
export type ResearchMaterials = ReturnType<typeof researchMaterials>;
export function box(parent: THREE.Object3D, size: [number, number, number], at: [number, number, number], material: THREE.Material, radius = .035) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(...size, 2, Math.min(radius, Math.min(...size) / 3)), material);
  mesh.position.set(...at); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
function cylinder(parent: THREE.Object3D, radius: number, height: number, at: [number, number, number], material: THREE.Material, rotation = 0) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 24), material);
  mesh.position.set(...at); mesh.rotation.z = rotation; mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
function rod(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, radius: number, material: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), 10), material);
  mesh.position.copy(a).add(b).multiplyScalar(.5); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  mesh.castShadow = true; parent.add(mesh); return mesh;
}
function texture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
  draw(canvas.getContext("2d")!); const result = new THREE.CanvasTexture(canvas); result.colorSpace = THREE.SRGBColorSpace; result.anisotropy = 4; return result;
}
function label(parent: THREE.Object3D, text: string, width: number, height: number, at: [number, number, number], dark = false) {
  const map = texture(768, 160, ctx => {
    ctx.fillStyle = dark ? "#30332f" : "#dcd8cf"; ctx.fillRect(0, 0, 768, 160);
    ctx.fillStyle = dark ? "#dedbd0" : "#44473e"; ctx.font = '500 48px "MiSans", sans-serif'; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, 384, 80);
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({ map, roughness: .66, metalness: .08 }));
  mesh.position.set(...at); parent.add(mesh); return mesh;
}
function bolts(parent: THREE.Object3D, x: number, y: number, z: number, material: THREE.Material) {
  for (const sign of [-1, 1]) cylinder(parent, .025, .014, [sign * x, y, z], material).rotation.x = Math.PI / 2;
}
function foot(parent: THREE.Object3D, mats: ResearchMaterials, width = 3.05) {
  box(parent, [width - .18, .07, 2.0], [0, .08, 0], mats.graphite);
  box(parent, [width, .5, 2.2], [0, .36, 0], mats.shell, .075);
  box(parent, [width - .13, .045, 2.08], [0, .635, 0], mats.white, .015);
  box(parent, [.26, .035, .014], [width / 2 - .38, .36, 1.108], mats.signal, .007);
  for (const x of [-.95, .95]) box(parent, [.14, .065, 2.35], [x, .045, 0], mats.metal, .02);
  bolts(parent, width / 2 - .16, .22, 1.108, mats.metal);
}
export interface ResearchModel {
  root: THREE.Group; modules: THREE.Group[]; moduleLights: THREE.MeshStandardMaterial[];
  bars: THREE.Mesh[]; comparison: THREE.Mesh[]; screen?: THREE.CanvasTexture; projection?: THREE.Group;
}
export function makeResearchModel(index: number, mats: ResearchMaterials): ResearchModel {
  const root = new THREE.Group(); const model: ResearchModel = { root, modules: [], moduleLights: [], bars: [], comparison: [] };
  foot(root, mats, index === 1 ? 3.65 : 3.05);
  label(root, ["GEOMETRY / MODEL", "SYSTEM / ARCHITECTURE", "DATA / OBSERVATORY", "RECORD / METHODS"][index], 1.95, .12, [-.23, .365, 1.112]);
  if (index === 0) geometryModel(model, mats); if (index === 1) systemModel(model, mats); if (index === 2) consoleModel(model, mats); if (index === 3) notebookModel(model, mats);
  root.traverse(object => { if (object instanceof THREE.Mesh) object.userData.project = index; }); return model;
}
function geometryModel(model: ResearchModel, mats: ResearchMaterials) {
  const group = new THREE.Group(); group.position.set(0, 1.66, 0); group.rotation.set(.05, -.28, .12); model.root.add(group);
  box(model.root, [1.75, .1, 1.55], [0, .74, 0], mats.graphite);
  const points = Array.from({ length: 8 }, (_, i) => new THREE.Vector3((i & 1 ? 1 : -1) * .75, (i & 2 ? 1 : -1) * .75, (i & 4 ? 1 : -1) * .75));
  for (let i = 0; i < 8; i++) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.052, 16, 10), mats.brass); ball.position.copy(points[i]); ball.castShadow = true; group.add(ball);
    for (let j = i + 1; j < 8; j++) if ([1, 2, 4].includes(i ^ j)) rod(group, points[i], points[j], .019, mats.brass);
  }
  rod(group, points[0], points[7], .012, mats.metal); rod(group, points[1], points[6], .012, mats.metal);
  const cut = new THREE.Group(); group.add(cut); cut.rotation.set(.18, .05, -.36); model.projection = cut;
  const material = new THREE.MeshStandardMaterial({ color: "#9ba6a2", transparent: true, opacity: .24, roughness: .8, metalness: .15, side: THREE.DoubleSide, depthWrite: false });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 1.7), material); plane.rotation.x = -Math.PI / 2; cut.add(plane);
  const corners = [new THREE.Vector3(-.975, 0, -.85), new THREE.Vector3(.975, 0, -.85), new THREE.Vector3(.975, 0, .85), new THREE.Vector3(-.975, 0, .85)];
  for (let i = 0; i < 4; i++) rod(cut, corners[i], corners[(i + 1) % 4], .009, mats.metal);
  label(model.root, "PLANE ∩ SOLID", .95, .11, [0, .745, .784], true);
}
function systemModel(model: ResearchModel, mats: ResearchMaterials) {
  const body = new THREE.Group(); body.position.y = .67; model.root.add(body);
  for (const z of [-.43, .43]) {
    box(body, [3.2, .09, .09], [0, .18, z], mats.metal);
    for (const x of [-1.4, 1.4]) box(body, [.23, .27, .23], [x, .135, z], mats.shell);
  }
  const names = ["INPUT", "INDEX", "MODEL", "STATE", "READ"];
  for (let i = 0; i < 5; i++) {
    const part = new THREE.Group(); part.position.set((i - 2) * .5, .95, 0); body.add(part); model.modules.push(part);
    const tall = i === 2 ? 1.34 : i === 0 || i === 4 ? 1.15 : 1.23;
    box(part, [.48, tall, .94], [0, 0, 0], i === 2 ? mats.graphite : mats.white, .085);
    box(part, [.04, tall - .12, .8], [-.233, 0, 0], mats.metal, .01); box(part, [.1, .32, .35], [0, -tall / 2 - .1, 0], mats.metal);
    cylinder(part, .16, .58, [0, 0, -.02], mats.metal, Math.PI / 2);
    box(part, [.33, .38, .035], [0, .13, .48], mats.dark, .02);
    const signal = mats.signal.clone(); signal.emissiveIntensity = .3; model.moduleLights.push(signal);
    box(part, [.2, .027, .015], [0, .13, .506], signal, .006); label(part, names[i], .33, .07, [0, -.2, .501], i === 2);
    for (let v = 0; v < 4; v++) box(part, [.2, .014, .012], [0, -.34 - v * .035, .48], mats.recess, .003);
    bolts(part, .175, .43, .475, mats.metal);
    if (i === 0 || i === 4) {
      box(part, [.31, .06, .42], [0, tall / 2 + .12, -.04], mats.metal, .025);
      for (const z of [-.21, .13]) box(part, [.07, .15, .06], [0, tall / 2 + .05, z], mats.metal, .018);
    }
  }
  for (const z of [-.18, -.11, -.04]) box(body, [4.1, .024, .024], [0, .9, z], mats.brass, .005);
  model.modules.forEach((part, index) => part.traverse(object => { if (object instanceof THREE.Mesh) object.userData.module = index; }));
}
function consoleModel(model: ResearchModel, mats: ResearchMaterials) {
  const stand = new THREE.Group(); stand.position.set(0, .68, 0); model.root.add(stand);
  box(stand, [2.67, .23, 1.81], [0, .17, 0], mats.white, .09);
  const display = new THREE.Group(); display.position.set(0, 1.2, -.55); display.rotation.x = -.12; stand.add(display);
  box(display, [2.66, 1.75, .23], [0, 0, 0], mats.white, .12); box(display, [2.4, 1.43, .05], [0, .02, .13], mats.graphite, .07);
  model.screen = texture(1024, 600, ctx => drawDataScreen(ctx, 10, false));
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.26, 1.3), new THREE.MeshBasicMaterial({ map: model.screen })); screen.position.set(0, .02, .159); display.add(screen);
  box(stand, [2.25, .085, .72], [0, .33, .22], mats.graphite, .025);
  for (let i = 0; i < 5; i++) {
    model.bars.push(box(stand, [.22, 1, .25], [-.83 + i * .415, .4, .18], mats.metal, .012));
    const comparison = box(stand, [.12, 1, .2], [-.68 + i * .415, .4, .15], mats.brass, .01); comparison.visible = false; model.comparison.push(comparison);
  }
  box(stand, [1.35, .02, .045], [-.37, .295, .715], mats.recess, .01); box(stand, [.14, .09, .2], [-.3, .31, .715], mats.metal, .025);
  const knob = cylinder(stand, .18, .08, [.94, .31, .68], mats.metal);
  for (let i = 0; i < 20; i++) { const angle = i * Math.PI / 10; box(knob, [.014, .045, .023], [Math.cos(angle) * .172, 0, Math.sin(angle) * .172], mats.recess, .003); }
  box(knob, [.018, .008, .12], [0, .045, -.06], mats.graphite, .003); updateDataModel(model, 10, false);
}
export function updateDataModel(model: ResearchModel, parameter: number, compare: boolean) {
  if (!model.bars.length) return;
  const values = [1, 2, 3, 4, parameter], max = Math.ceil(Math.max(10, parameter) / 10) * 10;
  values.forEach((value, i) => {
    const height = value / max * .62; model.bars[i].scale.y = height; model.bars[i].position.y = .37 + height / 2;
    const baseline = [1, 2, 3, 4, 10][i] / max * .62; model.comparison[i].visible = compare; model.comparison[i].scale.y = baseline; model.comparison[i].position.y = .37 + baseline / 2;
  });
  if (model.screen) { drawDataScreen((model.screen.image as HTMLCanvasElement).getContext("2d")!, parameter, compare); model.screen.needsUpdate = true; }
}
function drawDataScreen(ctx: CanvasRenderingContext2D, parameter: number, compare: boolean) {
  ctx.fillStyle = "#242b29"; ctx.fillRect(0, 0, 1024, 600); ctx.font = '24px "IBM Plex Mono", monospace'; ctx.fillStyle = "#d1d2c7";
  ctx.fillText("SAMPLE / 1 · 2 · 3 · 4 · " + parameter, 48, 57);
  const max = Math.ceil(Math.max(10, parameter) / 10) * 10, base = 460, height = 290;
  ctx.lineWidth = 1; ctx.strokeStyle = "#55605a";
  for (let i = 0; i < 5; i++) { const y = base - i * height / 4; ctx.beginPath(); ctx.moveTo(90, y); ctx.lineTo(950, y); ctx.stroke(); }
  [1, 2, 3, 4, parameter].forEach((v, i) => {
    const x = 170 + i * 165; ctx.fillStyle = "#c2c7bb"; ctx.fillRect(x - 24, base - v / max * height, 46, v / max * height);
    if (compare) { ctx.fillStyle = "#9d8764"; ctx.fillRect(x + 27, base - [1, 2, 3, 4, 10][i] / max * height, 15, [1, 2, 3, 4, 10][i] / max * height); }
    ctx.fillStyle = "#b3bbae"; ctx.fillText(String(v), x - 15, base + 39);
  });
  const mean = (10 + parameter) / 5; ctx.strokeStyle = "#c1a47a"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(90, base - mean / max * height); ctx.lineTo(950, base - mean / max * height); ctx.stroke();
  ctx.fillStyle = "#c1a47a"; ctx.fillText("MEAN " + mean.toFixed(1), 55, 565); ctx.fillStyle = "#c1c6bb"; ctx.fillText("MEDIAN 3.0", 650, 565);
}
function notebookModel(model: ResearchModel, mats: ResearchMaterials) {
  const notebook = new THREE.Group(); notebook.position.set(0, 1.42, 0); notebook.rotation.set(-.27, -.12, -.04); model.root.add(notebook);
  box(notebook, [1.72, 1.88, .18], [0, 0, 0], mats.graphite, .05);
  for (let i = 0; i < 5; i++) box(notebook, [1.55, 1.75, .017], [.035 * i, .015 * i, .1 + i * .02], mats.paper, .006);
  const map = texture(720, 860, ctx => {
    ctx.fillStyle = "#f4f1e9"; ctx.fillRect(0, 0, 720, 860); ctx.fillStyle = "#4e5148"; ctx.font = '30px "MiSans", sans-serif'; ctx.fillText(t("实验手记", "LAB NOTEBOOK"), 62, 95);
    ctx.font = '21px "IBM Plex Mono", monospace'; ctx.fillText("OBSERVE / CHANGE / RECORD", 62, 150); ctx.lineWidth = 2; ctx.strokeStyle = "#b0a994";
    for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.moveTo(62, 210 + i * 62); ctx.lineTo(640, 210 + i * 62); ctx.stroke(); }
    ctx.strokeStyle = "#747b6e"; ctx.lineWidth = 3; ctx.strokeRect(90, 285, 170, 140); ctx.strokeRect(410, 285, 170, 140);
    ctx.beginPath(); ctx.moveTo(260, 355); ctx.lineTo(410, 355); ctx.stroke(); ctx.font = '22px "IBM Plex Mono", monospace'; ctx.fillText("A", 162, 365); ctx.fillText("B", 485, 365); ctx.fillText("ONE VARIABLE AT A TIME", 62, 790);
  });
  const page = new THREE.Mesh(new THREE.PlaneGeometry(1.47, 1.65), new THREE.MeshStandardMaterial({ map, roughness: .95 })); page.position.set(.13, .06, .191); notebook.add(page);
  for (const x of [-.5, .5]) box(notebook, [.25, .13, .1], [x, .94, .18], mats.metal, .025);
  box(model.root, [1.95, .13, .42], [0, .73, .5], mats.metal, .035); cylinder(model.root, .035, 1.65, [1.14, 1.31, .24], mats.brass, -.17).rotation.x = -.15;
}
