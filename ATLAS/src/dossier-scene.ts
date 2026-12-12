import * as THREE from "three";
import { createDossierSurfaces } from "./dossier-materials";
import { createDossierCase, projectDossierCase, setDossierCaseOpening, setDossierSeal, type DossierCase, type DossierArchive } from "./dossier-case";
import { CameraDirector, type CameraAnchor } from "./camera-director";
import { dossierArrivalPose, dossierPaper, orbitRadius, paperHeight, paperWidth } from "./dossier-kinematics";
import { paperTexture, type DossierPreview } from "./dossier-print";
import { t } from "./locale";
import { normalizeQuality, renderDimensions, type RenderQuality } from "./render-quality";
import { resizeCanvas } from "./quality-renderer";
import type { SpatialRenderer } from "./spatial-renderer";
import { themeEnvironment } from "./theme-material";
import { disposeThreeTree } from "./three-resources";
import { paperProjection } from "./paper-projection";

export type { DossierPreview } from "./dossier-print";

export interface DossierFrame {
  opening: number;
  reading: number;
  readingContext?: number;
  angle: number;
  selected: number;
  theme: number;
  detailSwap?: number;
}

const lerp = THREE.MathUtils.lerp;
const ease = (value: number) => THREE.MathUtils.smoothstep(value, 0, 1);
const tau = Math.PI * 2;
const ground = new THREE.Color("#eae7e1");
const focused = new THREE.Color("#ffffff");
const unselected = new THREE.Color("#a19d90");
const parked = new THREE.Color("#858077");

function makePaper(preview: DossierPreview, index: number, count: number, surfaces: ReturnType<typeof createDossierSurfaces>) {
  const geometry = new THREE.BoxGeometry(paperWidth, paperHeight, .008, 10, 12, 1);
  const { paper: material, edge } = surfaces;
  const front = new THREE.MeshStandardMaterial({ ...material, transparent: true, map: paperTexture(preview, index, count) });
  const back = new THREE.MeshStandardMaterial({ ...material, transparent: true, map: paperTexture(preview, index, count, true) });
  const mesh = new THREE.Mesh(geometry, [edge, edge, edge, edge, front, back]);
  const vertex = geometry.getAttribute("position");
  const flat = Float32Array.from(vertex.array);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
  mesh.name = preview.id;
  mesh.userData.index = index;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, front, back, flat, bend: -1, previewURL: undefined as string | undefined };
}

function applyBend(paper: ReturnType<typeof makePaper>, bend: number) {
  if (Math.abs(bend - paper.bend) < .001) return;
  const positions = paper.mesh.geometry.getAttribute("position");
  for (let vertex = 0; vertex < positions.count; vertex++) {
    const x = paper.flat[vertex * 3] * 2 / paperWidth;
    const y = paper.flat[vertex * 3 + 1] * 2 / paperHeight;
    positions.setZ(vertex, paper.flat[vertex * 3 + 2] + bend * (x * x - .24) * (.68 + .32 * y));
  }
  positions.needsUpdate = true;
  paper.mesh.geometry.computeVertexNormals();
  paper.bend = bend;
}

export class DossierScene {
  private readonly scene = new THREE.Scene();
  private readonly presentation = new THREE.Group();
  private archive?: DossierArchive;
  private arrivalAmount = 1;
  private archiveLights: { light: THREE.Light; intensity: number }[] = [];
  private readonly hallCasePosition = new THREE.Vector3();
  private readonly ownLights: { light: THREE.Light; intensity: number }[] = [];
  private readonly floor: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private readonly camera = new THREE.PerspectiveCamera(29, 16 / 9, .2, 100);
  private readonly aim = new THREE.Vector3();
  private readonly position = new THREE.Vector3();
  private readonly director = new CameraDirector(this.camera, {
    position: new THREE.Vector3(2, 5, 12),
    aim: new THREE.Vector3(1.7, 1.9, 0),
    fov: 29,
  });
  private readonly paper: ReturnType<typeof makePaper>[];
  private casing: DossierCase;
  private readonly orbit: THREE.Group;
  private readonly orbitInk = new THREE.MeshBasicMaterial({ color: "#a7906c", transparent: true, opacity: 0, depthWrite: false });
  private readonly shadow: THREE.DirectionalLightShadow;
  private readonly ray = new THREE.Raycaster();
  private readonly rayPoint = new THREE.Vector2();
  private readonly listeners = new AbortController();
  private quality = normalizeQuality(undefined);
  private active = false;
  private disposed = false;
  private previousShadowType: THREE.ShadowMapType = THREE.PCFShadowMap;
  private frame?: DossierFrame;
  private dirty = true;
  private portrait = false;
  private renderingHallLanding = false;
  private hallLandingLift?: number;
  private arrival?: { anchor: CameraAnchor; amount: number };
  private readingFrame?: { x: number; y: number; height: number; width: number; left: number; top: number; pixelsHigh: number };
  private readonly readingTarget = new THREE.Vector3();
  private readonly readingBottom = new THREE.Vector3();

  constructor(private readonly host: HTMLElement, private readonly graphics: SpatialRenderer, documents: readonly DossierPreview[], private readonly readingSurface?: HTMLElement) {
    const surfaces = createDossierSurfaces();
    this.casing = createDossierCase();
    this.paper = documents.map((preview, index) => makePaper(preview, index, documents.length, surfaces));
    this.scene.background = ground.clone();
    this.scene.fog = new THREE.Fog(ground, 34, 72);
    this.scene.add(this.presentation);
    this.presentation.add(this.casing.frame, ...this.paper.map(paper => paper.mesh));
    this.scene.environmentIntensity = .36;
    const key = new THREE.DirectionalLight("#fffdf8", 1.38);
    key.position.set(-5.5, 9, 6);
    const fill = new THREE.DirectionalLight("#e9edf0", .24);
    fill.position.set(6, 4, -4);
    const ambient = new THREE.HemisphereLight("#ffffff", "#a9aca5", .26);
    this.presentation.add(key, key.target, fill, fill.target, ambient);
    for (const light of [key, fill, ambient]) this.ownLights.push({ light, intensity: light.intensity });
    key.castShadow = true;
    this.shadow = key.shadow;
    Object.assign(this.shadow.camera, { left: -9.5, right: 9.5, bottom: -9, top: 9, far: 48, near: .5 });
    this.shadow.mapSize.set(1024, 1024);
    this.shadow.bias = -.0002;
    this.shadow.normalBias = .012;
    this.shadow.radius = 5;
    this.shadow.blurSamples = 8;
    this.shadow.camera.updateProjectionMatrix();
    const floor = this.floor = new THREE.Mesh(
      new THREE.PlaneGeometry(170, 170),
      new THREE.MeshStandardMaterial({ color: "#e2dfd5", roughness: .96, transparent: true }),
    );
    floor.name = "archive-floor";
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -.13;
    floor.receiveShadow = true;
    this.presentation.add(floor);
    this.orbit = this.makeOrbit();
    this.presentation.add(this.orbit);
    graphics.renderer.domElement.addEventListener("webglcontextrestored", () => {
      this.dirty = true;
      this.hallLandingLift = undefined;
    }, { signal: this.listeners.signal });
  }

  activate() {
    this.mountArchive();
    if (!this.active) this.previousShadowType = this.graphics.renderer.shadowMap.type;
    if (!this.archive) this.graphics.renderer.shadowMap.type = THREE.VSMShadowMap;
    this.active = true;
    this.graphics.attach(
      this.host,
      this.paper.length
        ? t("个人综合档案的三维模型。打开档案后可拖动纸张环。", "3D personal dossier. Open the dossier to drag and browse its paper orbit.")
        : t("档案盒抽取和解封的三维模型。", "3D archive case extraction and unsealing."),
    );
    this.graphics.renderer.domElement.style.touchAction = "pan-y";
    this.resize();
  }

  deactivate() {
    if (this.archive?.scene.parent === this.scene) {
      this.archiveLights.forEach(({ light, intensity }) => { light.intensity = intensity; });
      setDossierSeal(this.casing, 0);
      this.archive.release();
    }
    if (this.active) this.graphics.renderer.shadowMap.type = this.previousShadowType;
    this.active = false;
  }

  setArrival(anchor?: CameraAnchor, amount = 0) {
    this.arrival = anchor && amount < 1 ? { anchor, amount } : undefined;
    this.arrivalAmount = anchor ? amount : 1;
    this.dirty = true;
  }

  attachArchive(archive: DossierArchive) {
    if (!this.archive) {
      this.casing.frame.removeFromParent();
      disposeThreeTree(this.casing.frame);
    }
    this.archive = archive;
    this.casing = archive.casing;
    this.presentation.position.copy(archive.origin);
    this.archiveLights = [];
    archive.scene.traverse(object => {
      if (object instanceof THREE.Light) this.archiveLights.push({ light: object, intensity: object.intensity });
    });
    this.camera.far = 400;
    this.dirty = true;
  }

  private mountArchive() {
    const archive = this.archive;
    if (!archive || archive.scene.parent === this.scene) return;
    this.scene.add(archive.scene);
    this.presentation.attach(this.casing.frame);
    this.casing.frame.visible = true;
  }

  async warm() {
    if (!this.archive || this.disposed) return;
    const renderer = this.graphics.renderer;
    const target = new THREE.WebGLRenderTarget(64, 64);
    const previousTarget = renderer.getRenderTarget();
    const previousExposure = renderer.toneMappingExposure;
    this.previousShadowType = renderer.shadowMap.type;
    this.mountArchive();
    this.scene.environment = this.graphics.environment;
    this.active = true;
    this.camera.aspect = renderer.domElement.width / renderer.domElement.height;
    try {
      // Borrowed lights keep their shadow maps ready for the live hall.
      await renderer.compileAsync(this.scene, this.camera);
      if (this.disposed) return;
      renderer.setRenderTarget(target);
      this.setArrival(this.archive.anchor, .48);
      this.update({ opening: 0, reading: 0, angle: 0, selected: 0, theme: 0 });
      this.setArrival(this.archive.anchor, 1);
      this.update({ opening: 1, reading: 0, angle: 0, selected: 0, theme: 0 });
    } finally {
      if (!this.disposed) {
        this.deactivate();
        renderer.setRenderTarget(previousTarget);
        renderer.toneMappingExposure = previousExposure;
        this.frame = undefined;
        this.dirty = true;
      }
      target.dispose();
    }
  }

  get archiveAnchor() { return this.archive?.anchor; }

  getStats() {
    const travel = dossierArrivalPose(this.arrivalAmount);
    return {
      id: this.casing.frame.uuid,
      caseVisible: this.casing.frame.visible,
      corners: projectDossierCase(this.casing, this.camera, this.host.clientWidth, this.host.clientHeight),
      arrival: this.arrivalAmount,
      lift: this.archive ? travel.lift : 0,
      seal: this.casing.sealProgress,
      opening: this.frame?.opening,
      reading: this.frame?.reading,
      readingContext: this.frame?.readingContext,
      renderingHallLanding: this.renderingHallLanding,
      cameraPosition: this.camera.position.toArray(),
      fieldOfView: this.camera.fov,
      selected: this.frame?.selected,
    };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.deactivate();
    this.listeners.abort();
    this.scene.environment = null;
    this.shadow.dispose();
    disposeThreeTree(this.scene);
    this.archive = undefined;
  }

  setQuality(quality: RenderQuality) {
    const changed = Object.keys(quality).some(key => quality[key as keyof RenderQuality] !== this.quality[key as keyof RenderQuality]);
    if (!changed) return;
    this.quality = normalizeQuality(quality);
    this.resize();
  }

  resize() {
    if (!this.active) return;
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    const bounds = this.host.getBoundingClientRect();
    this.portrait = width / height < 1.06;
    const renderer = this.graphics.renderer;
    const dimensions = renderDimensions(this.quality, width, height, bounds.width / width, devicePixelRatio,
      renderer.capabilities.maxTextureSize, this.archive?.pixelBudget() ?? 3_686_400);
    resizeCanvas(renderer, width, height, dimensions.ratio);
    renderer.shadowMap.enabled = this.quality.shadows > 0;
    const shadowSize = Math.min(1536, this.quality.shadows || 512);
    if (shadowSize !== this.shadow.mapSize.x) {
      this.shadow.map?.dispose();
      this.shadow.map = null;
      this.shadow.mapPass?.dispose();
      this.shadow.mapPass = null;
      this.shadow.mapSize.set(shadowSize, shadowSize);
    }
    this.director.resize(width, height, bounds.height, this.portrait ? "portrait" : "desktop");
    if (this.readingSurface) {
      const surface = this.readingSurface;
      this.readingFrame = {
        x: 2 * (surface.offsetLeft + surface.offsetWidth / 2) / width - 1,
        y: 1 - 2 * (surface.offsetTop + surface.offsetHeight / 2) / height,
        height: surface.offsetHeight / height,
        width: surface.offsetWidth,
        pixelsHigh: surface.offsetHeight,
        left: surface.offsetLeft,
        top: surface.offsetTop,
      };
    }
    this.dirty = true;
    this.hallLandingLift = undefined;
  }

  update(frame: DossierFrame) {
    if (!this.active) return;
    const { opening, reading, readingContext: context = reading, angle, selected, theme, detailSwap = 0 } = frame;
    const previous = this.frame;
    if (!this.dirty && previous && opening === previous.opening && reading === previous.reading &&
        angle === previous.angle && selected === previous.selected && theme === previous.theme &&
        detailSwap === (previous.detailSwap ?? 0) && context === (previous.readingContext ?? previous.reading)) return;
    this.frame = { ...frame };
    this.dirty = false;
    if (this.archive && previous && theme !== previous.theme) {
      this.casing.frame.traverse(object => {
        const themeAmount = object.userData.themeAmount as { value: number } | undefined;
        if (themeAmount) themeAmount.value = theme;
      });
    }
    const vision = THREE.MathUtils.smootherstep(opening, .30, .96);
    const travel = dossierArrivalPose(this.arrivalAmount);
    if (this.archive) {
      this.presentation.position.copy(this.archive.origin);
      this.presentation.position.y += travel.lift;
      const { label } = this.archive;
      if (label) label.material.opacity = lerp(label.initialOpacity, 1, ease(this.arrivalAmount / .7));
    }
    this.stageCase(opening, travel);
    this.orbit.visible = opening > .67;
    const readingContext = THREE.MathUtils.smootherstep(context, .13, .86);
    this.orbit.scale.setScalar(lerp(1, .30, readingContext));
    this.orbit.position.set(this.portrait ? 0 : -2.7 * readingContext, -.12, -2.8 * readingContext);
    this.orbitInk.opacity = .20 * ease((opening - .67) / .33) * (1 - .72 * readingContext);
    this.paper.forEach((paper, index) => {
      const pose = dossierPaper(index, this.paper.length, opening, angle, reading, selected, detailSwap, this.portrait ? 0 : -.72, context);
      paper.mesh.position.set(pose.x, pose.y, pose.z);
      paper.mesh.rotation.set(pose.pitch, pose.yaw, pose.roll, "YXZ");
      paper.mesh.scale.setScalar(pose.scale);
      const dissolve = index === selected && this.readingFrame ? ease(reading / .09) : 0;
      paper.front.opacity = paper.back.opacity = 1 - dissolve;
      // The closed cover hides the stack during extraction.
      paper.mesh.visible = opening > 0;
      applyBend(paper, pose.bend * (index === selected ? 1 - dissolve : 1));
      const backward = (1 - Math.cos(angle + index * tau / this.paper.length)) * .16 * vision;
      paper.front.color.copy(focused).lerp(unselected, backward).lerp(parked, index === selected ? 0 : reading * .28);
      paper.back.color.copy(paper.front.color);
    });
    this.stageCamera(vision, context, opening);
    if (this.arrival) {
      const { anchor } = this.arrival;
      const progress = travel.approach;
      const startSpan = 2 * anchor.position.distanceTo(anchor.aim) * Math.tan(THREE.MathUtils.degToRad(anchor.fov / 2));
      const endSpan = 2 * this.director.distanceToAim * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
      this.director.moveTo(anchor, 1 - progress);
      this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(lerp(startSpan, endSpan, progress) / (2 * this.director.distanceToAim)));
      this.camera.updateProjectionMatrix();
    }
    this.stageReading(reading, selected);
    const renderer = this.graphics.renderer;
    this.scene.environment = this.graphics.environment;
    const fog = this.scene.fog as THREE.Fog;
    const nearFog = lerp(34, 20.4, vision);
    // Keep the taller portrait pullback from washing out the moving sheets.
    const fogOffset = this.portrait && opening > 0
      ? Math.max(0, this.director.distanceToAim + 1.5 - nearFog)
      : 0;
    fog.near = nearFog + fogOffset;
    fog.far = lerp(72, 32, vision) + fogOffset;
    themeEnvironment(this.scene, renderer, theme, 1.04);
    if (this.archive) {
      const progress = travel.retreat;
      this.camera.near = lerp(this.archive.near, .2, travel.approach);
      this.camera.far = lerp(this.archive.far, 400, travel.approach);
      this.camera.updateProjectionMatrix();
      this.archive.scene.visible = progress < 1;
      this.archive.scene.position.y = -24 * progress;
      this.floor.material.opacity = ease((progress - .18) / .70);
      this.ownLights.forEach(({ light, intensity }) => { light.intensity = intensity * progress * (1 - .35 * theme); });
      this.archiveLights.forEach(({ light, intensity }) => { light.intensity = intensity * (1 - progress); });
      this.scene.environmentIntensity = lerp(this.archive.environmentIntensity, this.scene.environmentIntensity, progress);
      renderer.toneMappingExposure = lerp(this.archive.exposure, renderer.toneMappingExposure, progress);
      const sourceFog = this.archive.scene.fog as THREE.Fog;
      fog.near = lerp(sourceFog.near, fog.near, progress);
      fog.far = lerp(sourceFog.far, fog.far, progress);
      fog.color.lerp(sourceFog.color, 1 - progress);
      (this.scene.background as THREE.Color).lerp(this.archive.scene.background as THREE.Color, 1 - progress);
    }
    renderer.info.reset();
    renderer.shadowMap.needsUpdate = true;
    // Introduce the hall's finishing passes as the case nears its slot.
    const archive = this.archive;
    this.renderingHallLanding = Boolean(archive && travel.hallLanding && opening === 0 && !renderer.getRenderTarget());
    if (archive && this.renderingHallLanding) {
      const previousLift = this.hallLandingLift;
      const atRest = travel.hallEffects === 1 && travel.approach === 0;
      // These final samples differ only by a sub-pixel lift. Hold the exact
      // landing image while the interface finishes its fade.
      if (atRest && previousLift === 0 && theme === previous?.theme) return;
      renderer.shadowMap.needsUpdate = previousLift === undefined || Math.abs(previousLift - travel.lift) > .09;
      if (renderer.shadowMap.needsUpdate) this.hallLandingLift = travel.lift;
      if (atRest) this.hallLandingLift = 0;
      archive.renderLanding(this.camera, travel.hallEffects);
    } else {
      this.hallLandingLift = undefined;
      if (archive?.renderStage && !renderer.getRenderTarget()) {
        const focus = this.casing.frame.getWorldPosition(this.readingTarget);
        archive.renderStage(this.scene, this.camera, focus, travel.hallEffects);
      } else renderer.render(this.scene, this.camera);
    }
  }

  pick(x: number, y: number) {
    if (!this.active || !this.frame || this.frame.opening < .9 || this.frame.reading > .12) return;
    const canvas = this.graphics.renderer.domElement.getBoundingClientRect();
    if (!canvas.width || !canvas.height) return;
    this.rayPoint.set(2 * (x - canvas.left) / canvas.width - 1, 1 - 2 * (y - canvas.top) / canvas.height);
    this.ray.setFromCamera(this.rayPoint, this.camera);
    return this.ray.intersectObjects(this.paper.map(paper => paper.mesh), false)[0]?.object.userData.index as number | undefined;
  }

  private stageCase(opening: number, travel: ReturnType<typeof dossierArrivalPose>) {
    setDossierCaseOpening(this.casing, opening);
    setDossierSeal(this.casing, lerp(travel.seal, 1, ease(opening / .035)));
    const archive = this.archive;
    if (!archive || travel.upright === 1) return;
    const frame = this.casing.frame;
    this.hallCasePosition.copy(frame.position).applyQuaternion(archive.caseRotation);
    frame.position.lerp(this.hallCasePosition, 1 - travel.upright);
    frame.quaternion.slerp(archive.caseRotation, 1 - travel.upright);
  }

  private stageReading(reading: number, selected: number) {
    if (!this.readingFrame || !this.readingSurface) return;
    if (reading === 0) {
      this.readingSurface.style.transform = "";
      return;
    }
    this.readingSurface.style.setProperty("--dossier-paper-light", String(.96 + .04 * ease(reading / .55)));
    const item = this.paper[selected];
    const paper = item.mesh;
    const frame = this.readingFrame;
    // Let the sheet clear its neighbouring edges before carrying it toward the reader.
    const amount = THREE.MathUtils.smootherstep(reading, .16, .97);
    paper.updateWorldMatrix(true, false);
    paper.getWorldPosition(this.readingTarget);
    const depth = this.readingTarget.project(this.camera).z;
    this.readingTarget.set(frame.x, frame.y + frame.height, depth).unproject(this.camera);
    this.readingBottom.set(frame.x, frame.y - frame.height, depth).unproject(this.camera);
    const scale = this.readingTarget.distanceTo(this.readingBottom) / paperHeight;
    this.readingTarget.set(frame.x, frame.y, depth).unproject(this.camera);
    paper.parent?.worldToLocal(this.readingTarget);
    paper.position.lerp(this.readingTarget, amount);
    const rotation = this.camera.quaternion.clone();
    if (paper.parent) rotation.premultiply(paper.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
    paper.quaternion.slerp(rotation, amount);
    paper.scale.setScalar(lerp(paper.scale.x, scale, amount));
    paper.updateWorldMatrix(true, false);

    const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => {
      const point = paper.localToWorld(new THREE.Vector3(x * paperWidth / 2, y * paperHeight / 2, .004)).project(this.camera);
      return {
        x: (point.x + 1) * this.host.clientWidth / 2 - frame.left,
        y: (1 - point.y) * this.host.clientHeight / 2 - frame.top,
      };
    });
    const projection = paperProjection(corners, frame.width, frame.pixelsHigh);
    if (projection) this.readingSurface.style.transform = `matrix3d(${projection.join(",")})`;
    const preview = this.readingSurface.querySelector<HTMLImageElement>(".dossier-paper-preview");
    if (preview && preview.dataset.document !== paper.name) {
      item.previewURL ??= (item.front.map!.image as HTMLCanvasElement).toDataURL();
      preview.src = item.previewURL;
      preview.dataset.document = paper.name;
    }
  }

  private stageCamera(vision: number, reading: number, opening: number) {
    const aspect = this.camera.aspect;
    const portrait = this.portrait;
    const angle = lerp(portrait ? 34 : 29, portrait ? 36 : 28, vision);
    const visibleWidth = 2 * Math.tan(THREE.MathUtils.degToRad(angle / 2)) * aspect;
    const close = portrait ? Math.max(12, 5.86 / visibleWidth) : Math.max(10.3, 10 / visibleWidth);
    const open = portrait ? Math.max(14.7, 3.5 / visibleWidth + orbitRadius) : Math.max(20.3, 18.4 / visibleWidth);
    // Keep room for the wide sheet fan on portrait screens until the pages
    // have rotated inward into the narrower finished ring.
    const clearance = THREE.MathUtils.smootherstep(opening, .11, .36) *
      (1 - THREE.MathUtils.smootherstep(opening, portrait ? .68 : .55, portrait ? .985 : .94));
    const distance = lerp(close, open, vision) + (portrait ? 13.8 * clearance + 9 * Math.sin(Math.PI * vision) : 1.4 * clearance);
    const coverOffset = 1.9 * THREE.MathUtils.smootherstep(opening, .11, .36) *
      (1 - THREE.MathUtils.smootherstep(opening, .45, .74));
    const emphasis = ease(reading);
    const aimX = portrait ? coverOffset : lerp(1.58, 2.55, vision) + .3 * coverOffset - .78 * emphasis;
    const aimHeight = portrait ? lerp(.03, -.14, vision) : lerp(1.86, .65, vision);
    this.aim.set(aimX, aimHeight, portrait ? 1.05 * vision : 0);
    this.position.set(aimX + 1.55 * (1 - vision), aimHeight + lerp(2.7, 6.2, vision),
      this.aim.z + distance + 1.2 * emphasis);
    this.position.add(this.presentation.position);
    this.aim.add(this.presentation.position);
    this.director.moveTo({ position: this.position, aim: this.aim, fov: angle }, 1);
  }

  private makeOrbit() {
    const guide = new THREE.Group();
    guide.position.y = -.12;
    for (const [inner, outer] of [[orbitRadius - .57, orbitRadius - .55], [orbitRadius + .37, orbitRadius + .40]]) {
      const track = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 128), this.orbitInk);
      track.rotation.x = -Math.PI / 2;
      guide.add(track);
    }
    const datum = new THREE.PlaneGeometry(.035, .12).rotateX(-Math.PI / 2);
    for (let index = 0; index < this.paper.length; index++) {
      const angle = index * tau / this.paper.length;
      const line = new THREE.Mesh(datum, this.orbitInk);
      line.position.set((orbitRadius + .53) * Math.sin(angle), .001, (orbitRadius + .53) * Math.cos(angle));
      line.rotation.y = angle;
      guide.add(line);
    }
    return guide;
  }
}
