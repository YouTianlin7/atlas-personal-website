import * as THREE from "three";
import { CASSETTE } from "./atlas-cassette";
import { dossierRailPose } from "./dossier-case-motion";
import { projectDossierCase, setDossierSeal, type FolderArchive } from "./dossier-case";
import { dossierArrivalPose, dossierCenterHeight } from "./dossier-kinematics";
import { t } from "./locale";
import type { RenderQuality } from "./render-quality";
import type { SpatialRenderer } from "./spatial-renderer";
import { disposeThreeTree } from "./three-resources";

export type FolderRect = { x: number; y: number; width: number; height: number };

export type FolderFrame = {
  progress: number;
  opening: number;
  reading: number;
  pages: number;
  theme: number;
  layout: { model: FolderRect; parkedModel?: FolderRect; page?: FolderRect };
};

const { lerp, degToRad, radToDeg, smootherstep } = THREE.MathUtils;
const up = new THREE.Vector3(0, 1, 0);
const standingShot = new THREE.Vector3(-.26, .32, .91).normalize();
const tableShot = new THREE.Vector3(-.24, .81, .54).normalize();
const fov = 27;
const tangent = Math.tan(degToRad(fov / 2));
const paperDepth = .008;
const layerSpacing = .013;
const paperCenterX = -.16;
const paperCenterY = -.11;

function ruledStock() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d")!;
  context.strokeStyle = "#ad9b7955";
  context.lineWidth = 1.5;
  context.beginPath();
  for (let row = 56; row < 228; row += 20) {
    context.moveTo(23, row);
    context.lineTo(row < 95 ? 185 : 228, row);
  }
  context.stroke();
  context.fillStyle = "#a48960aa";
  context.fillRect(23, 34, 30, 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function sameRect(a?: FolderRect, b?: FolderRect) {
  return a === b || Boolean(a && b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);
}

/** Projects the moving cassette and sheets through the hall's camera passes. */
export class FolderScene {
  private readonly camera = new THREE.PerspectiveCamera(fov);
  private readonly presentation = new THREE.Group();
  private readonly paperAssembly = new THREE.Group();
  private readonly stack = new THREE.Group();
  private readonly drawnSheet = new THREE.Group();
  private readonly ink = new THREE.MeshBasicMaterial({ map: ruledStock(), transparent: true, depthWrite: false });
  private readonly corner = new THREE.Vector3();
  private readonly modelCorners = Array.from({ length: 16 }, () => new THREE.Vector3());
  private readonly bounds = new THREE.Box3();
  private readonly axis = new THREE.Vector3();
  private readonly initialAxis = new THREE.Vector3();
  private readonly originCenter = new THREE.Vector3();
  private readonly originProjection = new THREE.Vector2();
  private readonly right = new THREE.Vector3();
  private readonly upwards = new THREE.Vector3();
  private readonly center = new THREE.Vector3();
  private readonly cameraAim = new THREE.Vector3();
  private readonly focus = new THREE.Vector3();
  private readonly storedPoint = new THREE.Vector3();
  private readonly presentedPoint = new THREE.Vector3();
  private readonly paperSize = new THREE.Vector3();
  private readonly listeners = new AbortController();
  private archive?: FolderArchive;
  private frame?: FolderFrame;
  private originDepth = 0;
  private active = false;
  private dirty = true;

  constructor(private readonly host: HTMLElement, private readonly graphics: SpatialRenderer) {
    this.presentation.name = "archive-folder-presentation";
    this.paperAssembly.name = "archive-folder-sheets";
    this.stack.name = "archive-folder-paper-stack";
    this.drawnSheet.name = "archive-folder-drawn-sheet";
    const stock = new THREE.MeshStandardMaterial({ color: "#fbfaf5", roughness: .92, emissive: "#d8cdb8", emissiveIntensity: .12 });
    const stockEdge = new THREE.MeshStandardMaterial({ color: "#ded6c8", roughness: .98 });
    const geometry = new THREE.BoxGeometry(1, 1, paperDepth);
    const materials = [stockEdge, stockEdge, stockEdge, stockEdge, stock, stock];
    for (let layer = 0; layer < 4; layer++) {
      const sheet = new THREE.Mesh(geometry, materials);
      sheet.position.set(layer % 2 ? .003 : -.002, 0, layer * layerSpacing);
      sheet.rotation.z = (layer % 2 ? 1 : -1) * .008;
      sheet.receiveShadow = true;
      this.stack.add(sheet);
    }
    const sheet = new THREE.Mesh(geometry, materials);
    sheet.receiveShadow = true;
    const lines = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.ink);
    lines.position.z = paperDepth / 2 + .0007;
    this.drawnSheet.add(sheet, lines);
    this.paperAssembly.add(this.stack, this.drawnSheet);
    this.graphics.renderer.domElement.addEventListener("webglcontextrestored", () => { this.dirty = true; }, { signal: this.listeners.signal });
  }

  attachArchive(archive: FolderArchive) {
    if (this.active) this.deactivate();
    this.archive = archive;
    this.frame = undefined;
    this.dirty = true;
  }

  activate() {
    const archive = this.archive;
    if (!archive) throw new Error("An archive scene is required to open a folder.");
    if (!this.active) {
      this.active = true;
      archive.scene.add(this.presentation);
      this.presentation.add(archive.casing.frame);
      archive.casing.frame.add(this.paperAssembly);
      archive.casing.frame.visible = true;
      this.paperAssembly.visible = false;
      this.initialAxis.copy(archive.anchor.position).sub(archive.anchor.aim).normalize();
      this.originCenter.set(0, dossierCenterHeight, 0).applyQuaternion(archive.caseRotation).add(archive.origin);
    }
    this.graphics.attach(this.host, t("档案盒抽取、解封、开盖和抽页的三维模型。", "3D archive case extraction, opening, and reading."));
    this.resize();
  }

  deactivate() {
    if (!this.active) return;
    this.active = false;
    this.paperAssembly.removeFromParent();
    if (this.archive) {
      setDossierSeal(this.archive.casing, 0);
      this.archive.release();
    }
    this.presentation.removeFromParent();
  }

  dispose() {
    this.deactivate();
    this.listeners.abort();
    disposeThreeTree(this.paperAssembly);
    this.archive = undefined;
  }

  setQuality(quality: RenderQuality) {
    const texture = this.ink.map!;
    const anisotropy = Math.min(quality.anisotropy, this.graphics.renderer.capabilities.getMaxAnisotropy());
    if (texture.anisotropy !== anisotropy) {
      texture.anisotropy = anisotropy;
      texture.needsUpdate = true;
      this.dirty = true;
    }
  }

  resize() {
    this.camera.aspect = Math.max(1, this.host.clientWidth) / Math.max(1, this.host.clientHeight);
    this.camera.updateProjectionMatrix();
    if (this.archive) this.measureHallCenter(this.archive);
    this.dirty = true;
  }

  private measureHallCenter(archive: FolderArchive) {
    const offset = this.corner.copy(this.originCenter).sub(archive.anchor.position);
    const heightAtCase = Math.tan(degToRad(archive.anchor.fov / 2));
    this.right.crossVectors(up, this.initialAxis).normalize();
    this.upwards.crossVectors(this.initialAxis, this.right);
    this.originDepth = -offset.dot(this.initialAxis);
    const halfHeight = this.originDepth * heightAtCase;
    this.originProjection.set(offset.dot(this.right) / (halfHeight * this.camera.aspect), offset.dot(this.upwards) / halfHeight);
  }

  update(frame: FolderFrame) {
    const archive = this.archive;
    if (!this.active || !archive) return;
    const previous = this.frame;
    if (!this.dirty && previous && previous.progress === frame.progress && previous.opening === frame.opening &&
        previous.reading === frame.reading && previous.pages === frame.pages && previous.theme === frame.theme &&
        sameRect(previous.layout.model, frame.layout.model) && sameRect(previous.layout.parkedModel, frame.layout.parkedModel) &&
        sameRect(previous.layout.page, frame.layout.page)) return;
    this.frame = frame;
    this.dirty = false;
    const cameraTravel = dossierArrivalPose(frame.progress);
    // Let a fast selection at the viewport edge catch up before the physical
    // lift. A normal in-frame selection uses the full extraction timing.
    const offscreen = Math.max(0, Math.abs(this.originProjection.x) - .85, Math.abs(this.originProjection.y) - .85);
    const lead = Math.min(.24, offscreen * .4);
    const liftProgress = Math.max(0, (frame.progress - lead) / (1 - lead));
    const travel = dossierArrivalPose(liftProgress);
    if (previous && previous.theme !== frame.theme) {
      archive.casing.frame.traverse(object => {
        const theme = object.userData.themeAmount as { value: number } | undefined;
        if (theme) theme.value = frame.theme;
      });
    }
    if (archive.label) archive.label.material.opacity = lerp(archive.label.initialOpacity, 1, smootherstep(frame.progress, 0, .7));
    this.stageCase(archive, frame.opening, travel);
    this.focus.copy(this.center);
    this.stageCamera(archive, frame, cameraTravel.approach);
    this.stagePaper(archive, frame);
    archive.renderFolder(this.camera, this.focus, smootherstep(frame.progress, 0, .35), frame.reading);
  }

  getStats() {
    const archive = this.archive;
    const frame = this.frame;
    if (!archive || !frame) return;
    return {
      id: archive.casing.frame.uuid,
      sceneId: archive.scene.uuid,
      arrival: frame.progress,
      opening: frame.opening,
      reading: frame.reading,
      seal: archive.casing.sealProgress,
      caseVisible: archive.casing.frame.visible,
      pageVisible: this.paperAssembly.visible && this.drawnSheet.visible,
      corners: projectDossierCase(archive.casing, this.camera, this.host.clientWidth, this.host.clientHeight),
      cameraPosition: this.camera.position.toArray(),
      fieldOfView: this.camera.fov,
    };
  }

  private stageCase(archive: FolderArchive, opening: number, travel: ReturnType<typeof dossierArrivalPose>) {
    const { frame, cover, rails } = archive.casing;
    const tilt = smootherstep(opening, .02, .69);
    const front = .17 * smootherstep(opening, .61, .74);
    const slide = 3.82 * smootherstep(opening, .70, 1);
    const rail = dossierRailPose(slide);
    this.presentation.position.copy(archive.origin);
    this.presentation.position.y += travel.lift;
    frame.position.set(0, dossierCenterHeight, 0).applyQuaternion(archive.caseRotation);
    frame.position.lerp(this.corner.set(0, dossierCenterHeight + .16 * tilt, .4 * tilt), travel.upright);
    frame.rotation.set(-Math.PI / 2 * tilt, 0, -.08 * tilt, "YXZ");
    frame.quaternion.slerp(archive.caseRotation, 1 - travel.upright);
    frame.userData.caseOpening = opening;
    cover.position.set(rail.slide, 0, front);
    rails.forEach(({ track, extension }) => {
      track.position.z = front;
      extension.position.x = rail.extension;
    });
    setDossierSeal(archive.casing, travel.seal);
    this.presentation.updateMatrixWorld(true);
    this.center.set(rail.slide / 2, 0, front / 2).applyMatrix4(frame.matrixWorld);
  }

  private stageCamera(archive: FolderArchive, { opening, reading, progress, layout }: FolderFrame, approach: number) {
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    const model = layout.model;
    const parked = layout.parkedModel;
    const parking = parked ? smootherstep(reading, .08, .86) : 0;
    const modelWidth = lerp(model.width, parked?.width ?? model.width, parking);
    const modelHeight = lerp(model.height, parked?.height ?? model.height, parking);
    const x = lerp(model.x, parked?.x ?? model.x, parking) + modelWidth / 2;
    const y = lerp(model.y, parked?.y ?? model.y, parking) + modelHeight / 2;

    this.axis.copy(standingShot).lerp(tableShot, smootherstep(opening, .02, .78)).normalize();
    this.right.crossVectors(up, this.axis).normalize();
    this.upwards.crossVectors(this.axis, this.right);
    this.bounds.makeEmpty();
    const { frame, cover } = archive.casing;
    let vertex = 0;
    // Fit the extremes of the same assembly, including the moving cover.
    for (const part of [frame, cover]) {
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
        const worldCorner = this.modelCorners[vertex++].set(sx * CASSETTE.width / 2, sy * CASSETTE.height / 2, sz * .24)
          .applyMatrix4(part.matrixWorld);
        const corner = this.corner.copy(worldCorner).sub(this.center);
        corner.set(corner.dot(this.right), corner.dot(this.upwards), corner.dot(this.axis));
        this.bounds.expandByPoint(corner);
      }
    }
    const { min, max } = this.bounds;
    const pixelDensity = .91 * Math.min(
      Math.max(1, modelWidth) / Math.max(.1, max.x - min.x),
      Math.max(1, modelHeight, model.height * .44) / Math.max(.1, max.y - min.y),
    );
    const targetDistance = height / (2 * tangent * pixelDensity) + Math.max(.6, max.z);
    const unitPerPixel = targetDistance * 2 * tangent / height;
    const targetX = (2 * (x - (min.x + max.x) / (2 * unitPerPixel)) / width) - 1;
    const targetY = 1 - (2 * (y + (min.y + max.y) / (2 * unitPerPixel)) / height);
    this.axis.lerp(this.initialAxis, 1 - approach).normalize();
    this.right.crossVectors(up, this.axis).normalize();
    this.upwards.crossVectors(this.axis, this.right);
    // Keep the lifted cassette on the path from its original pixel to the
    // work area. Orbiting between world aims would let the long lens pan it
    // out of the picture midway, even with both endpoint shots aligned.
    const track = smootherstep(progress, 0, .87);
    const offscreenCorrection = smootherstep(progress, 0, .35);
    const fromX = lerp(this.originProjection.x, THREE.MathUtils.clamp(this.originProjection.x, -.67, .67), offscreenCorrection);
    const fromY = lerp(this.originProjection.y, THREE.MathUtils.clamp(this.originProjection.y, -.67, .67), offscreenCorrection);
    const centerX = lerp(fromX, targetX, track);
    const centerY = lerp(fromY, targetY, track);
    const startingSpan = 2 * this.originDepth * Math.tan(degToRad(archive.anchor.fov / 2));
    const distance = lerp(this.originDepth, targetDistance, approach);
    const span = lerp(startingSpan, targetDistance * 2 * tangent, approach);
    this.cameraAim.copy(this.center)
      .addScaledVector(this.right, -centerX * span * this.camera.aspect / 2)
      .addScaledVector(this.upwards, -centerY * span / 2);
    this.camera.position.copy(this.cameraAim).addScaledVector(this.axis, distance);
    this.camera.lookAt(this.cameraAim);
    this.camera.fov = radToDeg(2 * Math.atan(span / (2 * distance)));
    this.camera.near = lerp(archive.near, .25, approach);
    this.camera.far = archive.far;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    if (parking) {
      // The reading camera keeps the opened folder recognizable without a
      // large pullback. Shift any overhang up into the screen, at its own depth.
      const bottom = .985 * height;
      const tangentAtShot = Math.tan(degToRad(this.camera.fov / 2));
      let moveUp = 0;
      for (const worldCorner of this.modelCorners) {
        const corner = this.corner.copy(worldCorner).applyMatrix4(this.camera.matrixWorldInverse);
        const atCorner = -2 * corner.z * tangentAtShot / height;
        moveUp = Math.max(moveUp, (height / 2 - bottom) * atCorner - corner.y);
      }
      this.camera.position.addScaledVector(this.upwards, -moveUp);
      this.camera.updateMatrixWorld();
    }
  }

  private stagePaper(archive: FolderArchive, { pages, opening, reading, layout }: FolderFrame) {
    this.paperAssembly.visible = pages > 0 && opening > .56;
    if (!this.paperAssembly.visible) return;
    const target = layout.page;
    const aspect = target && target.height > 0 ? target.width / target.height : 1;
    const stockWidth = Math.min(3.46, 2.92 * aspect);
    const stockHeight = stockWidth / aspect;
    const layers = Math.min(this.stack.children.length, pages - 1);
    this.stack.position.set(paperCenterX, paperCenterY, .017);
    this.stack.scale.set(stockWidth, stockHeight, 1);
    this.stack.children.forEach((sheet, index) => { sheet.visible = index < layers; });
    this.storedPoint.set(paperCenterX, paperCenterY, this.stack.position.z + layers * layerSpacing);
    this.paperSize.set(stockWidth, stockHeight, 1);
    const motion = target ? smootherstep(reading, .10, .86) : 0;
    this.drawnSheet.quaternion.identity();
    this.drawnSheet.position.copy(this.storedPoint);
    this.drawnSheet.scale.copy(this.paperSize);
    if (target && reading > 0) {
      const { frame } = archive.casing;
      const width = Math.max(1, this.host.clientWidth);
      const height = Math.max(1, this.host.clientHeight);
      const lift = .64 * smootherstep(reading, 0, .25) * (1 - motion);
      this.drawnSheet.position.z += lift;
      this.drawnSheet.position.x -= .46 * smootherstep(reading, .04, .33) * (1 - motion);
      this.presentedPoint.copy(this.storedPoint).applyMatrix4(frame.matrixWorld).applyMatrix4(this.camera.matrixWorldInverse);
      const depth = Math.max(this.camera.near + .6, -this.presentedPoint.z * .90);
      const worldPerPixel = 2 * depth * Math.tan(degToRad(this.camera.fov / 2)) / height;
      this.presentedPoint.set(
        (target.x + target.width / 2 - width / 2) * worldPerPixel,
        (height / 2 - target.y - target.height / 2) * worldPerPixel,
        -depth,
      ).applyMatrix4(this.camera.matrixWorld);
      this.focus.lerp(this.presentedPoint, motion);
      frame.worldToLocal(this.presentedPoint);
      this.drawnSheet.position.lerp(this.presentedPoint, motion);
      const facing = frame.quaternion.clone().invert().multiply(this.camera.quaternion);
      this.drawnSheet.quaternion.slerp(facing, motion);
      this.drawnSheet.scale.lerp(this.paperSize.set(target.width * worldPerPixel, target.height * worldPerPixel, 1), motion);
    }
    this.ink.opacity = 1 - smootherstep(reading, .68, .87);
    this.paperAssembly.updateMatrixWorld(true);
  }
}
