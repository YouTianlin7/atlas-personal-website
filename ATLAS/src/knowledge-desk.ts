import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { ancestors, records } from "./data";
import { lang, t } from "./locale";
import type { CameraAnchor } from "./camera-director";
import { disposeThreeTree } from "./three-resources";
import { boxesGeometry, FOLIO, mergeFixedPieces, tabGeometry } from "./knowledge-desk-geometry";

const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp;
const smooth = (n: number) => THREE.MathUtils.smoothstep(n, 0, 1);
const darkPaper = new THREE.Color("#6e7066");
type Slot = {
  root: THREE.Group; mount: THREE.Group; board: THREE.Mesh; paper: THREE.Mesh;
  binding: THREE.Mesh; ribs: THREE.Mesh[]; tab: THREE.Mesh;
  front: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  index: number; ordinal: number; focus: number; x: number; leaf: boolean;
};
type Motion = { from: number; target: number; elapsed: number; duration: number };
type CollectionMotion = { phase: "return" | "gather" | "unfold"; elapsed: number; sourceZ: number; sourceY: number };
const sameFiles = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((index, i) => index === b[i]);

/** A bounded depth index: books stay in the rear well, the chosen folio follows the rails. */
export class KnowledgeDesk {
  readonly group = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly lid = new THREE.Group();
  private readonly extension = new THREE.Group();
  private readonly contents = new THREE.Group();
  private readonly parentSpine = new THREE.Group();
  private readonly materials: THREE.MeshStandardMaterial[] = [];
  private readonly textureCache = new Map<string, THREE.CanvasTexture>();
  private readonly placeholder = this.blankTexture();
  private readonly slots: Slot[] = [];
  private readonly contextSlots: Slot[] = [];
  private readonly source: Slot;
  private readonly caseMaterial = this.surface("#e1d9cc", .82);
  private readonly edgeMaterial = this.surface("#b5a995", .91);
  private readonly paperMaterial = this.surface("#f0e9dc", .96);
  private readonly metalMaterial = this.surface("#a59a87", .48, .32);
  private readonly bindingMaterial = this.surface("#d2c4ae", .94);
  private readonly dividerMaterial = this.surface("#ded7cb", .8);
  private readonly goldMaterial = this.surface("#b29b75", .64, .12);
  private readonly label: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private readonly parentLabel: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private requested?: { collection: number; files: readonly number[] };
  private bound?: { collection: number; files: readonly number[] };
  private selected = -1;
  private displayedSelection = -1;
  private extractedIndex?: number;
  private slotArrangementHeld = false;
  private selectionProgress = 0;
  private opening = 0;
  private openingDrive = 0;
  private targetOpening = 0;
  private arrival = 1;
  private changing = false;
  private reading = 0;
  private targetReading = false;
  private collectionMotion?: CollectionMotion;
  private readonly motions = new Map<string, Motion>();
  private sceneTheme = -1;
  private disposed = false;
  private windowStart = -1;
  private lastCount = 0;
  private depth = 0;
  private latch = new THREE.Group();
  private readonly hinges: THREE.Mesh[] = [];
  private readonly screws: THREE.Mesh[] = [];
  private readonly ribGeometry = new THREE.BoxGeometry(1, 1, 1);
  private readonly roundGeometry = new RoundedBoxGeometry(1, 1, 1, 2, .035);
  private readonly folioGeometry = boxesGeometry([
    { size: [FOLIO.width, FOLIO.height, .075], at: [0, FOLIO.height / 2, .125] },
    { size: [FOLIO.width, FOLIO.height, .075], at: [0, FOLIO.height / 2, -.125] },
    { size: [.1, FOLIO.height, .25], at: [-FOLIO.width / 2 + .05, FOLIO.height / 2, 0] },
  ]);
  private readonly pageEdgesGeometry = boxesGeometry(Array.from({ length: 5 }, (_, i) => ({
    size: [FOLIO.width - .13, .012, .012] as [number, number, number],
    at: [.03, .038 + i * .014, -.07 + i * .035] as [number, number, number],
  })));
  private readonly folioTabGeometry = tabGeometry();
  constructor() {
    this.dividerMaterial.transparent = true;
    this.dividerMaterial.opacity = .87;
    this.dividerMaterial.depthWrite = false;
    this.group.name = "knowledge-index-desk";
    this.group.position.set(0, -4.51, -1.8);
    this.group.visible = false;
    this.group.add(this.body, this.lid, this.extension, this.contents, this.parentSpine);
    this.box(this.body, [6.8, .24, 4.1], [0, .13, 0], this.caseMaterial, true);
    this.box(this.body, [6.35, .065, 3.65], [0, .28, 0], this.bindingMaterial);
    this.box(this.body, [.18, 1.52, 4.05], [-3.32, .9, 0], this.caseMaterial, true);
    this.box(this.body, [.18, 1.52, 4.05], [3.32, .9, 0], this.caseMaterial, true);
    this.box(this.body, [6.5, 1.52, .18], [0, .9, -1.97], this.caseMaterial, true);
    this.box(this.body, [6.5, .4, .15], [0, .35, 2], this.caseMaterial, true);
    for (const x of [-3.13, 3.13]) {
      this.box(this.body, [.1, .085, 3.85], [x, .4, 0], this.metalMaterial);
      this.box(this.extension, [.12, .09, 3.8], [x, .16, 1.9], this.metalMaterial);
      this.box(this.extension, [.18, .13, 3.8], [x * .985, .05, 1.9], this.edgeMaterial);
      for (const z of [-1.6, 1.7]) this.screw(this.body, x, .46, z);
    }
    this.box(this.extension, [6.65, .18, 3.75], [0, .02, 1.9], this.caseMaterial, true);
    this.box(this.extension, [5.82, .025, 3.13], [0, .13, 2], this.paperMaterial);
    this.box(this.extension, [6.55, .28, .18], [0, .14, 3.78], this.caseMaterial, true);
    for (const x of [-2.4, 2.4]) this.box(this.extension, [.48, .24, .24], [x, .26, 3.46], this.bindingMaterial, true);
    this.extension.position.z = 1.72;
    this.lid.position.set(0, 1.62, -1.92);
    this.box(this.lid, [6.8, 4.35, .19], [0, 2.15, 0], this.caseMaterial, true);
    this.box(this.lid, [6.32, 3.84, .04], [0, 2.15, .12], this.bindingMaterial, true);
    this.box(this.lid, [6.13, .018, .014], [0, 2.78, .15], this.edgeMaterial);
    this.box(this.lid, [6.13, .018, .014], [0, .77, .15], this.edgeMaterial);
    for (const x of [-2.95, 2.95]) for (const y of [.44, 3.88]) {
      const screw = this.screw(this.lid, x, y, .17);
      screw.rotation.x = Math.PI / 2;
    }
    this.box(this.latch, [1.05, .19, .23], [0, 0, 0], this.metalMaterial, true);
    this.latch.position.set(0, 4.26, .07);
    this.lid.add(this.latch);
    for (const x of [-2.9, 2.9]) {
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .46, 16), this.metalMaterial);
      hinge.rotation.z = Math.PI / 2;
      hinge.position.set(x, 1.62, -1.86);
      hinge.castShadow = true;
      this.body.add(hinge);
      this.hinges.push(hinge);
      const strut = this.box(this.lid, [.12, 1.35, .14], [x, .6, .35], this.metalMaterial, true);
      strut.rotation.x = -.35;
    }
    this.label = this.textPlane(4.65, .42);
    this.label.position.set(-.35, 3.56, .155);
    this.lid.add(this.label);
    // The spine is the immediately enclosing item, never a second room.
    this.box(this.parentSpine, [4.75, .48, .19], [0, 0, 0], this.bindingMaterial, true);
    this.box(this.parentSpine, [.035, .4, .025], [-2.17, 0, .11], this.goldMaterial);
    this.parentLabel = this.textPlane(4.2, .36);
    this.parentLabel.position.set(.13, 0, .105);
    this.parentSpine.add(this.parentLabel);
    this.parentSpine.position.set(0, 4.15, -1.52);
    for (let i = 0; i < 7; i++) this.slots.push(this.makeSlot());
    this.source = this.makeSlot();
    this.source.root.name = "knowledge-source-cover";
    for (let i = 0; i < 4; i++) this.contextSlots.push(this.makeSlot());
    mergeFixedPieces(this.body);
    mergeFixedPieces(this.extension);
    mergeFixedPieces(this.lid, new Set([this.label]));
    mergeFixedPieces(this.parentSpine, new Set([this.parentLabel]));
    // These small one-off geometries were baked into their material batches.
    for (const mesh of [...this.hinges, ...this.screws]) if (!mesh.parent) mesh.geometry.dispose();
  }

  private blankTexture() {
    const canvas = document.createElement("canvas"); canvas.width = canvas.height = 1;
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }
  private surface(color: string, roughness: number, metalness = 0) {
    const material = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    material.userData.baseColor = color; this.materials.push(material); return material;
  }
  private box(parent: THREE.Object3D, size: [number, number, number], at: [number, number, number], material: THREE.MeshStandardMaterial, round = false) {
    const mesh = new THREE.Mesh(round ? this.roundGeometry : this.ribGeometry, material);
    mesh.scale.set(...size); mesh.position.set(...at);
    mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  }
  private screw(parent: THREE.Object3D, x: number, y: number, z: number) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .022, 8), this.metalMaterial);
    mesh.position.set(x, y, z); parent.add(mesh); this.screws.push(mesh); return mesh;
  }
  private textPlane(width: number, height: number) {
    const material = this.surface("#ffffff", .95);
    material.map = this.placeholder; material.transparent = true; material.depthWrite = false;
    material.polygonOffset = true; material.polygonOffsetFactor = -1;
    return new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  }
  private makeSlot(): Slot {
    const root = new THREE.Group(), mount = new THREE.Group();
    root.visible = mount.visible = false;
    const board = new THREE.Mesh(this.folioGeometry, this.bindingMaterial);
    board.castShadow = board.receiveShadow = true; root.add(board);
    const paper = this.box(root, [FOLIO.width - .14, FOLIO.height - .12, .17], [.025, FOLIO.height / 2, 0], this.paperMaterial);
    const binding = new THREE.Mesh(this.pageEdgesGeometry, this.edgeMaterial); root.add(binding);
    const tab = new THREE.Mesh(this.folioTabGeometry, this.bindingMaterial);
    tab.position.set(-1.65, FOLIO.height - .015, .105); tab.castShadow = true; root.add(tab);
    const front = this.textPlane(5.18, 3.8); front.position.set(0, 1.9, .171); root.add(front);
    // One small carrier supports the whole folio; books are not individual stands.
    this.box(mount, [5.24, .12, .35], [0, -.02, .02], this.caseMaterial, true);
    this.contents.add(root, mount);
    return { root, mount, board, paper, tab, front, binding, ribs: [], index: -1, ordinal: 0, focus: 0, x: 0, leaf: false };
  }
  private texture(index: number, ordinal = 0, tabX = 0, labelOnly = false) {
    const record = records[index];
    if (!record) return this.placeholder;
    const key = `${record.id}:${lang}:${labelOnly ? "label" : `${ordinal}:${tabX.toFixed(2)}`}`;
    const cached = this.textureCache.get(key);
    if (cached) return cached;
    const canvas = document.createElement("canvas");
    canvas.width = 512; canvas.height = labelOnly ? 48 : 384;
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#504a40";
    if (labelOnly) {
      c.font = '17px "Noto Sans SC", sans-serif';
      c.fillText(`${record.fileNumber ?? record.id}  /  ${record.title}`, 9, 31, 490);
    } else {
      c.textAlign = "center"; c.font = '15px "IBM Plex Mono", monospace';
      c.fillText(String(ordinal + 1).padStart(2, "0"), (tabX / 5.18 + .5) * 512, 38);
      c.textAlign = "left";
      c.font = '500 18px "Noto Sans SC", sans-serif';
      c.fillText(record.title, 33, 278, 435);
      c.fillStyle = "#918472"; c.font = '11px "IBM Plex Mono", monospace';
      c.fillText(record.fileNumber ?? record.id, 34, 304, 400);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 1;
    this.textureCache.set(key, texture); this.trimTextures(); return texture;
  }
  private trimTextures() {
    if (this.textureCache.size <= 32) return;
    const live = new Set([this.label.material.map, this.parentLabel.material.map, this.source.front.material.map,
      ...this.slots.map(slot => slot.front.material.map), ...this.contextSlots.map(slot => slot.front.material.map)]);
    for (const [key, texture] of this.textureCache) {
      if (this.textureCache.size <= 32) break;
      if (!live.has(texture)) { texture.dispose(); this.textureCache.delete(key); }
    }
  }
  /** Prepare only the visible bounded window; no entry performs a full archive upload. */
  preload(collection: number, files: readonly number[], renderer?: THREE.WebGLRenderer) {
    const lineage = ancestors(collection), subject = lineage[0] ?? collection;
    this.texture(subject, 0, 0, true); this.texture(collection, 0, 0, true);
    // Warm the actual desktop/mobile tab positions, not just a seven-tab layout.
    for (const window of new Set([Math.min(3, files.length), Math.min(5, files.length), Math.min(7, files.length)]))
      for (let i = 0; i < window; i++) this.texture(files[i], i, this.tabX(i, window));
    const context = records[subject]?.children ?? [];
    for (let i = 0; i < Math.min(4, context.length); i++) this.texture(context[i], i, this.tabX(i, Math.min(4, context.length)));
    if (renderer) this.warmupTextures(renderer);
  }
  warmupTextures(renderer: THREE.WebGLRenderer) {
    renderer.initTexture(this.placeholder);
    for (const texture of this.textureCache.values()) renderer.initTexture(texture);
  }
  setCollection(collection: number, files: readonly number[]) {
    if (this.requested?.collection === collection && sameFiles(this.requested.files, files) && this.targetOpening) return;
    const first = !this.bound || !this.visible;
    this.requested = { collection, files }; this.targetOpening = 1; this.group.visible = true;
    if (first) {
      this.bindRequested(); this.changing = false; this.selectionProgress = 0;
    } else if (this.bound?.collection === collection && sameFiles(this.bound.files, files) && !this.changing) return;
    else {
      this.changing = true;
      if (!this.collectionMotion || this.collectionMotion.phase === "unfold") {
        const source = this.source.root.visible ? this.source : this.slots.find(slot => slot.index === this.displayedSelection);
        this.collectionMotion = { phase: "return", elapsed: 0, sourceZ: source?.root.position.z ?? FOLIO.focusZ, sourceY: source?.root.position.y ?? .45 };
      }
    }
  }
  close() {
    this.targetOpening = 0; this.targetReading = false; this.changing = false; this.collectionMotion = undefined;
  }
  select(index: number) {
    this.selected = index;
    if (!this.changing && (!this.opening || this.displayedSelection < 0)) this.displayedSelection = index;
  }
  setReading(reading: boolean) { this.targetReading = reading; }
  setExtractedIndex(index?: number) { this.extractedIndex = index; }
  holdSlotArrangement(held: boolean) { this.slotArrangementHeld = held; }
  setArrival(progress: number) { this.arrival = clamp(progress, 0, 1); }
  get visible() { return this.group.visible; }
  get active() { return this.targetOpening === 1; }
  get ready() { return !this.changing && this.opening > .9; }
  get readingProgress() { return this.reading; }
  get displayedReadingIndex() { return this.displayedSelection; }
  get readingContentProgress() { return smooth((this.reading - .18) / .64); }
  get state() {
    return { opening: this.opening, transition: this.changing || this.displayedSelection !== this.selected,
      selected: this.selected, collection: this.bound?.collection,
      visibleSlots: this.slots.filter(slot => slot.root.visible).length,
      windowStart: this.windowStart, reading: this.reading, cacheSize: this.textureCache.size,
      displayedReadingIndex: this.displayedSelection, sourceVisible: this.source.root.visible,
      transitionPhase: this.collectionMotion?.phase, selectionProgress: this.selectionProgress,
      layout: "depth-stack", meshCount: this.visibleMeshCount() };
  }
  private visibleMeshCount() { let count = 0; this.group.traverseVisible(object => { if (object instanceof THREE.Mesh) count++; }); return count; }
  private advance(key: string, value: number, target: number, duration: number, dt: number, reduced: boolean) {
    if (reduced) { this.motions.delete(key); return target; }
    let motion = this.motions.get(key);
    if (!motion || motion.target !== target) {
      motion = { from: value, target, elapsed: 0, duration: Math.max(.06, duration * Math.abs(target - value)) };
      this.motions.set(key, motion);
    }
    motion.elapsed += dt;
    return mix(motion.from, target, smooth(motion.elapsed / motion.duration));
  }
  private tabX(ordinal: number, count: number) { return count < 2 ? .98 : mix(-1.7, 1.7, ordinal / (count - 1)); }
  private bindRequested() {
    if (!this.requested) return;
    this.bound = this.requested;
    const lineage = ancestors(this.bound.collection), subject = lineage[0] ?? this.bound.collection;
    this.depth = lineage.length;
    this.displayedSelection = this.bound.files.includes(this.selected) ? this.selected : (this.bound.files[0] ?? this.bound.collection);
    this.label.material.map = this.texture(subject, 0, 0, true);
    this.parentLabel.material.map = this.texture(this.bound.collection, 0, 0, true);
    this.windowStart = -1;
    for (const slot of this.slots) { slot.index = -1; slot.root.visible = slot.mount.visible = false; }
    const branch = lineage[1] ?? this.bound.collection;
    const context = this.depth ? (records[subject]?.children ?? []).filter(index => index !== branch).slice(0, 4) : [];
    this.contextSlots.forEach((slot, ordinal) => {
      slot.root.visible = ordinal < context.length;
      slot.mount.visible = false;
      if (ordinal < context.length) this.configureSlot(slot, context[ordinal], ordinal, context.length, false);
      else slot.index = -1;
    });
    if (this.depth) this.configureSlot(this.source, this.bound.collection, 0, 1, false);
  }
  private configureSlot(slot: Slot, index: number, ordinal: number, count: number, leaf: boolean, tabX = this.tabX(ordinal, count)) {
    slot.index = index; slot.ordinal = ordinal; slot.leaf = leaf;
    const x = tabX;
    slot.front.material.map = this.texture(index, ordinal, x);
    slot.front.material.opacity = 1;
    slot.tab.position.x = x;
    slot.board.visible = slot.binding.visible = !leaf;
    slot.paper.material = leaf ? this.dividerMaterial : this.paperMaterial;
    slot.paper.scale.z = leaf ? .045 : .17;
    slot.tab.material = leaf ? this.dividerMaterial : this.bindingMaterial;
    slot.front.position.z = leaf ? .035 : .171;
    slot.root.scale.set(leaf ? .91 : 1, leaf ? .67 : 1, 1);
  }
  private bindWindow(portrait: boolean, width: number) {
    if (!this.bound) return;
    const files = this.bound.files;
    const count = Math.min(portrait ? 3 : width >= 1800 ? 7 : 5, files.length);
    const target = Math.max(0, files.indexOf(this.displayedSelection));
    const start = clamp(target - Math.floor(count / 2), 0, Math.max(0, files.length - count));
    if (start === this.windowStart && count === this.lastCount) return;
    this.windowStart = start; this.lastCount = count;
    const active = new Set(files.slice(start, start + count));
    for (const slot of this.slots) if (!active.has(slot.index)) { slot.root.visible = slot.mount.visible = false; slot.index = -1; }
    for (let ordinal = start; ordinal < start + count; ordinal++) {
      const index = files[ordinal];
      let slot = this.slots.find(slot => slot.index === index);
      if (!slot) slot = this.slots.find(slot => slot.index < 0)!;
      this.configureSlot(slot, index, ordinal, count, this.depth > 0, this.tabX(ordinal - start, count));
      slot.root.visible = true;
    }
  }
  update(dt: number, reduced: boolean, width: number, height: number, _camera: THREE.Camera, theme = 0, _readingSurface?: HTMLElement) {
    if (!this.visible) return;
    const portrait = width < 720 || height > width;
    const move = (value: number, target: number, rate = 14) => reduced || Math.abs(target - value) < .0001 ? target : mix(value, target, 1 - Math.exp(-dt * rate));
    // Arrival is a geometric envelope, not a repeatedly restarted timer.
    this.openingDrive = this.advance("opening", this.openingDrive, this.targetOpening, this.targetOpening ? .64 : .5, dt, reduced);
    this.opening = this.openingDrive * smooth((this.arrival - .1) / .65);
    const swapping = !this.slotArrangementHeld && this.displayedSelection !== this.selected;
    const readingTarget = Number(this.targetReading && !this.changing && !swapping && this.opening > .95 && this.selectionProgress > .96);
    this.reading = this.advance("reading", this.reading, readingTarget, readingTarget ? .34 : .26, dt, reduced);
    const focusTarget = Number(!this.changing && !swapping && this.opening > .83);
    this.selectionProgress = this.advance("selection", this.selectionProgress, focusTarget, focusTarget ? .36 : .22, dt, reduced);
    if (this.reading === 0 && this.selectionProgress === 0 && !this.changing && swapping) {
      this.displayedSelection = this.selected; this.windowStart = -1;
    }
    if (!this.openingDrive && !this.targetOpening) { this.group.visible = false; return; }
    const motion = this.collectionMotion;
    if (motion) {
      if (motion.phase === "return" && this.reading === 0) {
        const source = this.source.root.visible ? this.source : this.slots.find(slot => slot.index === this.displayedSelection);
        if (source && source !== this.source) {
          this.configureSlot(this.source, source.index, source.ordinal, this.bound?.files.length ?? 1, false);
          this.source.root.position.copy(source.root.position);
          this.source.root.rotation.copy(source.root.rotation);
          this.source.root.scale.copy(source.root.scale);
        }
        if (source) {
          motion.sourceZ = this.source.root.position.z;
          motion.sourceY = this.source.root.position.y;
          this.source.root.visible = true;
        }
        motion.phase = "gather"; motion.elapsed = 0;
      }
      if (motion.phase !== "return") motion.elapsed += dt;
      if (motion.phase === "gather" && (reduced || motion.elapsed >= .16)) {
        this.bindRequested(); this.selectionProgress = 0;
        motion.phase = "unfold"; motion.elapsed = 0;
      }
      if (motion.phase === "unfold" && (reduced || motion.elapsed >= .38)) {
        this.changing = false; this.collectionMotion = undefined;
      }
    }
    this.bindWindow(portrait, width);
    const reveal = smooth((this.opening - .24) / .65);
    this.lid.rotation.x = mix(Math.PI / 2, -.24, smooth((this.opening - .04) / .79));
    this.extension.scale.z = .08 + .92 * smooth((this.opening - .18) / .68);
    this.latch.position.z = .07 + .1 * smooth(this.opening / .14);
    this.parentSpine.visible = this.depth > 0 && this.opening > .4;
    this.contents.position.set(0, 0, 0); this.contents.scale.setScalar(1);
    let rear = 0;
    for (const slot of this.slots) {
      if (slot.index < 0) { slot.mount.visible = false; continue; }
      slot.root.visible = true;
      const focused = slot.index === this.displayedSelection;
      const local = slot.ordinal - this.windowStart;
      const rank = focused ? this.lastCount - 1 : rear++;
      const base = this.depth ? 1.65 + rank * .18 : FOLIO.shelfBack + rank * FOLIO.shelfStep;
      const focus = focused ? this.selectionProgress : 0;
      const z = this.depth ? base + focus * .38 : mix(base, FOLIO.focusZ, focus);
      let targetZ = mix(-1.36 + local * .035, z, reveal);
      let targetY = mix(.42 + local * .055, .43 + (this.depth ? local * .045 : rank * .025), reveal);
      if (this.collectionMotion?.phase === "gather") {
        targetZ = mix(targetZ, this.collectionMotion.sourceZ - .12, smooth(this.collectionMotion.elapsed / .16));
        if (slot.index === this.source.index) slot.root.visible = false;
      } else if (this.collectionMotion?.phase === "unfold") {
        const progress = smooth(this.collectionMotion.elapsed / .38);
        targetZ = mix(this.collectionMotion.sourceZ + .02, targetZ, progress);
        targetY = mix(this.collectionMotion.sourceY, targetY, progress);
      }
      if (focused) { targetZ += .26 * this.reading; targetY += .05 * this.reading; }
      slot.root.position.set(-.12, move(slot.root.position.y, targetY), move(slot.root.position.z, targetZ));
      slot.root.rotation.set(mix(Math.PI / 2, -.055 - .055 * this.reading * Number(focused), reveal), 0, 0);
      slot.root.scale.set(this.depth ? .91 : 1, this.depth ? .67 : 1, 1);
      slot.focus = focus; slot.x = -.12;
      if (slot.index === this.extractedIndex) slot.root.visible = false;
      slot.mount.visible = slot.root.visible && focused && reveal > .75 && !this.depth;
      slot.mount.position.copy(slot.root.position); slot.mount.rotation.set(0, 0, 0);
      slot.front.material.opacity = 1;
    }
    for (const slot of this.contextSlots) {
      slot.root.visible = slot.index >= 0 && this.depth > 0;
      if (!slot.root.visible) continue;
      slot.root.position.set(-.12, .43 + slot.ordinal * .025, mix(-1.36 + slot.ordinal * .035, FOLIO.shelfBack + slot.ordinal * .42, reveal));
      slot.root.rotation.set(mix(Math.PI / 2, -.055, reveal), 0, 0); slot.root.scale.setScalar(1);
    }
    const sourceVisible = this.depth > 0 || Boolean(this.collectionMotion && this.collectionMotion.phase !== "return");
    this.source.root.visible = sourceVisible && this.source.index >= 0;
    this.source.mount.visible = this.depth > 0 && reveal > .75;
    if (this.source.root.visible) {
      const sourceMotion = this.collectionMotion;
      const phase = sourceMotion?.phase;
      const sourceProgress = phase === "unfold" ? smooth(sourceMotion!.elapsed / .38) : 1;
      const targetZ = mix(-1.25, 1.44, reveal);
      const targetY = .43;
      if (phase === "gather") {
        this.source.root.position.y = sourceMotion!.sourceY;
        this.source.root.position.z = sourceMotion!.sourceZ;
      } else {
        this.source.root.position.set(-.12, phase === "unfold" ? mix(sourceMotion!.sourceY, targetY, sourceProgress) : targetY,
          phase === "unfold" ? mix(sourceMotion!.sourceZ, targetZ, sourceProgress) : targetZ);
      }
      this.source.root.rotation.set(mix(Math.PI / 2, -.055, reveal), 0, 0);
      this.source.root.scale.setScalar(1);
      this.source.mount.position.copy(this.source.root.position); this.source.mount.rotation.set(0, 0, 0);
    }
    if (Math.abs(theme - this.sceneTheme) > .001) {
      this.sceneTheme = theme;
      for (const material of this.materials) {
        if (material.map) continue;
        material.color.set(material.userData.baseColor).lerp(darkPaper, theme * .65);
      }
    }
  }
  anchor(width: number, height: number): CameraAnchor {
    const portrait = width < 720 || height > width, aspect = width / Math.max(1, height);
    const direction = new THREE.Vector3(-.57, .36, .74).normalize();
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), direction).normalize();
    const up = new THREE.Vector3().crossVectors(direction, right).normalize();
    const aim = new THREE.Vector3(0, -2.0, .0);
    const span = portrait ? Math.max(18, 11.8 / aspect) : Math.max(14.8, 17.0 / aspect);
    aim.addScaledVector(right, portrait ? 0 : span * aspect * .17);
    aim.addScaledVector(up, -span * (portrait ? .225 : .045));
    const distance = 25;
    return { position: aim.clone().addScaledVector(direction, distance), aim,
      fov: THREE.MathUtils.radToDeg(2 * Math.atan(span / (2 * distance))) };
  }
  pick(ray: THREE.Raycaster): number | undefined {
    if (!this.ready || this.targetReading) return;
    const roots = this.slots.filter(slot => slot.root.visible).map(slot => slot.root);
    const hit = ray.intersectObjects(roots, true)[0];
    if (!hit) return;
    let object: THREE.Object3D | null = hit.object;
    while (object) {
      const slot = this.slots.find(slot => slot.root === object);
      if (slot) return slot.index;
      object = object.parent;
    }
  }
  projectPaper(camera: THREE.Camera, width: number, height: number, index = this.displayedSelection) {
    const slot = this.slots.find(slot => slot.index === index);
    if (!slot) return;
    slot.root.updateMatrixWorld(true);
    return [[-2.55, 3.35], [2.55, 3.35], [2.55, 0], [-2.55, 0]].map(([x, y]) => {
      const point = slot.root.localToWorld(new THREE.Vector3(x, y, .18)).project(camera);
      return [(point.x + 1) * width / 2, (1 - point.y) * height / 2];
    });
  }
  dispose() {
    if (this.disposed) return; this.disposed = true;
    const attached = new Set(this.materials.map(material => material.map));
    for (const texture of this.textureCache.values()) if (!attached.has(texture)) texture.dispose();
    if (!attached.has(this.placeholder)) this.placeholder.dispose();
    this.textureCache.clear(); disposeThreeTree(this.group); this.group.removeFromParent();
  }
}
