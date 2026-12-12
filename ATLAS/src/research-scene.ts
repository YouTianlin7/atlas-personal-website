import * as THREE from "three";
import type { SpatialRenderer } from "./spatial-renderer";
import { box, makeResearchModel, researchMaterials, updateDataModel } from "./research-models";
import { t } from "./locale";

export interface ResearchSceneState {
  selected: number;
  view: "gallery" | "workbench";
  expanded: boolean;
  module: number;
  sampleStep: number;
  parameter: number;
  compare: boolean;
  reduced: boolean;
  dark: boolean;
}

/** A retained gallery using the page's single renderer; motion always starts from the current pose. */
export class ResearchScene {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-6, 6, 4.5, -4.5, .1, 100);
  private readonly materials = researchMaterials();
  private readonly models = Array.from({ length: 4 }, (_, i) => makeResearchModel(i, this.materials));
  private readonly rail = new THREE.Group();
  private readonly groundMaterial = new THREE.ShadowMaterial({ color: "#625e54", opacity: .24 });
  private readonly ray = new THREE.Raycaster();
  private readonly rayPoint = new THREE.Vector2();
  private readonly resizeObserver: ResizeObserver;
  private readonly listeners = new AbortController();
  private state: ResearchSceneState = { selected: 0, view: "gallery", expanded: false, module: -1, sampleStep: -1, parameter: 10, compare: false, reduced: false, dark: false };
  private active = false;
  private disposed = false;
  private dirty = true;
  private lastTime = 0;
  private detail = 0;
  private separation = 0;
  private aspect = 1.4;
  private previous?: { shadow: boolean; shadowType: THREE.ShadowMapType; shadowAuto: boolean; exposure: number; autoClear: boolean; pixelRatio: number; size: THREE.Vector2; clear: THREE.Color; alpha: number };

  constructor(private readonly host: HTMLElement, private readonly graphics: SpatialRenderer, private readonly onSelect: (index: number) => void, private readonly onModule?: (index: number) => void) {
    // A shadow catcher on an unlit clear color keeps the canvas exactly continuous with the DOM paper.
    this.scene.background = null;
    this.scene.fog = new THREE.Fog("#eae7e1", 22, 46);
    this.scene.environmentIntensity = .48;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), this.groundMaterial);
    floor.rotation.x = -Math.PI / 2; floor.position.y = -.035; floor.receiveShadow = true; this.scene.add(floor);
    const key = new THREE.DirectionalLight("#fff9ed", 2.45); key.position.set(-5, 9, 6); key.castShadow = true;
    Object.assign(key.shadow.camera, { left: -12, right: 12, top: 10, bottom: -10, near: .5, far: 40 });
    key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.00035; key.shadow.normalBias = .025; key.shadow.radius = 3;
    const fill = new THREE.DirectionalLight("#e5e9ef", .7); fill.position.set(6, 4, -5);
    this.scene.add(key, key.target, fill, new THREE.HemisphereLight("#ffffff", "#b0a899", .85));
    this.scene.add(this.rail);
    for (const z of [-1.4, -.4]) {
      box(this.rail, [26, .025, .24], [0, -.006, z], this.materials.recess, .007);
      for (const offset of [-.08, .08]) box(this.rail, [26, .035, .035], [0, .011, z + offset], this.materials.metal, .006);
    }
    for (let i = -24; i <= 24; i++) box(this.rail, [.014, .004, i % 4 === 0 ? .22 : .1], [i * .5, .017, 1.8], this.materials.recess, .001);
    for (let i = 0; i < this.models.length; i++) {
      this.scene.add(this.models[i].root);
      this.models[i].root.position.set(i * 3.9, 0, i === 0 ? 1.15 : -1.65);
    }
    this.resizeObserver = new ResizeObserver(() => this.resize()); this.resizeObserver.observe(host);
    let pointer: { x: number; y: number; id: number } | undefined;
    const signal = this.listeners.signal;
    host.addEventListener("pointerdown", e => { if (this.active && e.button === 0) pointer = { x: e.clientX, y: e.clientY, id: e.pointerId }; }, { signal });
    host.addEventListener("pointerup", e => {
      if (!pointer || e.pointerId !== pointer.id) return;
      const tap = Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) < 8; pointer = undefined;
      if (!tap) return;
      if (this.state.view === "gallery") { const selected = this.pick(e.clientX, e.clientY); if (selected !== undefined) this.onSelect(selected); }
      else if (this.state.selected === 1 && this.state.expanded) { const module = this.pickModule(e.clientX, e.clientY); if (module !== undefined) this.onModule?.(module); }
    }, { signal });
    host.addEventListener("pointercancel", () => { pointer = undefined; }, { signal });
    host.addEventListener("pointermove", e => {
      if (this.active) {
        const hover = this.state.view === "gallery" ? this.pick(e.clientX, e.clientY) : this.state.selected === 1 && this.state.expanded ? this.pickModule(e.clientX, e.clientY) : undefined;
        graphics.renderer.domElement.style.cursor = hover !== undefined ? "pointer" : "default";
      }
    }, { signal, passive: true });
  }

  activate() {
    if (this.active || this.disposed) return;
    const renderer = this.graphics.renderer;
    this.previous = { shadow: renderer.shadowMap.enabled, shadowType: renderer.shadowMap.type, shadowAuto: renderer.shadowMap.autoUpdate, exposure: renderer.toneMappingExposure, autoClear: renderer.autoClear, pixelRatio: renderer.getPixelRatio(), size: renderer.getSize(new THREE.Vector2()), clear: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() };
    this.graphics.attach(this.host, t("研究展厅：点击展品选择项目", "Research gallery: select a project exhibit"));
    renderer.domElement.style.touchAction = "pan-y";
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = true; this.active = true; this.lastTime = 0; this.dirty = true; this.resize();
  }

  deactivate() {
    if (!this.active) return;
    this.active = false; this.lastTime = 0;
    const renderer = this.graphics.renderer, previous = this.previous;
    if (previous) {
      renderer.shadowMap.enabled = previous.shadow; renderer.shadowMap.type = previous.shadowType; renderer.shadowMap.autoUpdate = previous.shadowAuto;
      renderer.toneMappingExposure = previous.exposure; renderer.autoClear = previous.autoClear; renderer.setPixelRatio(previous.pixelRatio); renderer.setSize(previous.size.x, previous.size.y);
      renderer.setClearColor(previous.clear, previous.alpha);
    }
    renderer.domElement.style.cursor = "";
  }

  setState(state: ResearchSceneState) {
    const previous = this.state;
    this.state = { ...state, selected: Math.max(0, Math.min(3, state.selected)), parameter: Math.max(5, Math.min(100, state.parameter)) };
    if (state.parameter !== previous.parameter || state.compare !== previous.compare) updateDataModel(this.models[2], this.state.parameter, state.compare);
    if (state.dark !== previous.dark) {
      const color = state.dark ? "#11181b" : "#eae7e1";
      (this.scene.fog as THREE.Fog).color.set(color); this.groundMaterial.color.set(state.dark ? "#080a08" : "#625e54"); this.groundMaterial.opacity = state.dark ? .38 : .24;
    }
    this.dirty = true;
  }

  resize() {
    if (!this.active) return;
    const bounds = this.host.getBoundingClientRect();
    const width = Math.max(1, this.host.clientWidth), height = Math.max(1, this.host.clientHeight);
    this.aspect = width / height;
    // Account for the existing scaled 1920px stage without oversampling it.
    const scale = bounds.width / width || 1;
    this.graphics.renderer.setPixelRatio(Math.min(1.7, window.devicePixelRatio || 1) * scale);
    this.graphics.renderer.setSize(width, height); this.dirty = true;
  }

  update(ms: number) {
    if (!this.active || this.disposed) return;
    const dt = this.lastTime ? Math.min(.06, Math.max(0, (ms - this.lastTime) / 1000)) : .016;
    this.lastTime = ms;
    const factor = this.state.reduced ? 1 : 1 - Math.exp(-dt * 6.5);
    let moving = false;
    const approach = (value: number, target: number) => {
      if (Math.abs(value - target) < .001) return target;
      moving = true; return THREE.MathUtils.lerp(value, target, factor);
    };
    this.detail = approach(this.detail, this.state.view === "workbench" ? 1 : 0);
    this.separation = approach(this.separation, this.state.expanded && this.state.view === "workbench" ? 1 : 0);
    this.models.forEach((model, index) => {
      const selected = index === this.state.selected;
      const x = (index - this.state.selected) * (3.9 + this.detail * 1.3);
      // Park neighboring exhibits beyond the inspection framing, then return them along the same rail.
      const z = selected ? 1.15 : -1.65 - this.detail * 12;
      model.root.position.x = approach(model.root.position.x, x);
      model.root.position.z = approach(model.root.position.z, z);
      const scale = selected ? 1 + this.detail * .1 : .79;
      model.root.scale.setScalar(approach(model.root.scale.x, scale));
    });
    this.models[1].modules.forEach((part, i) => {
      part.position.x = (i - 2) * (.5 + this.separation * .47);
      const isActive = this.state.selected === 1 && this.state.view === "workbench" && (this.state.sampleStep >= 0 ? this.state.sampleStep === i : this.state.module === i);
      part.position.z = approach(part.position.z, isActive && this.separation > .1 ? .17 : 0);
      this.models[1].moduleLights[i].emissiveIntensity = isActive ? 2 : .2;
    });
    if (!this.dirty && !moving) return;
    this.dirty = false;
    const width = THREE.MathUtils.lerp(12.5, 8.6, this.detail);
    const vertical = Math.max(THREE.MathUtils.lerp(6.8, 5.2, this.detail), width / this.aspect);
    this.camera.left = -vertical * this.aspect / 2; this.camera.right = vertical * this.aspect / 2;
    this.camera.top = vertical / 2; this.camera.bottom = -vertical / 2;
    this.camera.position.set(-5.4 + this.detail * 1.1, 6.1 - this.detail * .7, 10.6);
    this.camera.lookAt(.5 * (1 - this.detail), .65 + this.detail * .16, 0);
    this.camera.updateProjectionMatrix();
    const renderer = this.graphics.renderer;
    this.scene.environment = this.graphics.environment; this.scene.environmentIntensity = this.state.dark ? .35 : .48;
    renderer.setClearColor(this.state.dark ? "#11181b" : "#eae7e1", 1);
    renderer.toneMappingExposure = this.state.dark ? .75 : 1.04; renderer.shadowMap.needsUpdate = true;
    renderer.info.reset(); renderer.render(this.scene, this.camera);
  }

  pick(clientX: number, clientY: number) {
    if (!this.active) return;
    const bounds = this.graphics.renderer.domElement.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    this.rayPoint.set((clientX - bounds.left) / bounds.width * 2 - 1, 1 - (clientY - bounds.top) / bounds.height * 2);
    this.ray.setFromCamera(this.rayPoint, this.camera);
    return this.ray.intersectObjects(this.models.map(model => model.root), true)[0]?.object.userData.project as number | undefined;
  }

  private pickModule(clientX: number, clientY: number) {
    if (!this.active) return;
    const bounds = this.graphics.renderer.domElement.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    this.rayPoint.set((clientX - bounds.left) / bounds.width * 2 - 1, 1 - (clientY - bounds.top) / bounds.height * 2);
    this.ray.setFromCamera(this.rayPoint, this.camera);
    return this.ray.intersectObjects(this.models[1].modules, true)[0]?.object.userData.module as number | undefined;
  }

  dispose() {
    if (this.disposed) return; this.deactivate(); this.disposed = true; this.resizeObserver.disconnect(); this.listeners.abort();
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>();
    this.scene.traverse(object => {
      if (object instanceof THREE.Mesh) { geometries.add(object.geometry); [object.material].flat().forEach(material => materials.add(material)); }
      if (object instanceof THREE.DirectionalLight) object.shadow.map?.dispose();
    });
    materials.forEach(material => { Object.values(material).forEach(value => { if (value instanceof THREE.Texture) textures.add(value); }); material.dispose(); });
    textures.forEach(texture => texture.dispose()); geometries.forEach(geometry => geometry.dispose()); this.scene.clear();
    // The shared environment remains owned by SpatialRenderer.
    this.scene.environment = null;
  }
}
