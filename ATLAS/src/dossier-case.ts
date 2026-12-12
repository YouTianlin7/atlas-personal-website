import * as THREE from "three";
import { CASSETTE, createAtlasCassette } from "./atlas-cassette";
import { createDossierSurfaces } from "./dossier-materials";
import { dossierCenterHeight, dossierCover } from "./dossier-kinematics";
import { dossierMechanics, dossierRailPose } from "./dossier-case-motion";
import type { CameraAnchor } from "./camera-director";

function seated(group: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

export interface DossierCase {
  frame: THREE.Group;
  cover: THREE.Group;
  rails: { track: THREE.Group; extension: THREE.Group }[];
  seal: { strip: THREE.Mesh; edge: THREE.Mesh }[];
  sealProgress: number;
}

export function createDossierCase(): DossierCase {
  const frame = new THREE.Group();
  const cover = new THREE.Group();
  const rails: DossierCase["rails"] = [];
  frame.name = "dossier-case";
  cover.name = "dossier-sliding-cover";

  const cassette = createAtlasCassette(true, "opaque");
  for (const part of [...cassette.children]) {
    part.position.y -= dossierCenterHeight;
    const mesh = part as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
    mesh.castShadow = mesh.material.name === "Optical_Diffuser";
    mesh.receiveShadow = true;
    (part.userData.cassetteSide === "lid" ? cover : frame).add(part);
  }

  const { seam, nickel, brass } = createDossierSurfaces();
  const graphite = new THREE.MeshStandardMaterial({ color: "#161b18", roughness: .48, metalness: .22 });
  // The lid first clears the rim along short posts, then extends sideways on two slides.
  for (const sign of [-1, 1]) {
    const y = sign * dossierMechanics.railY;
    for (const x of [-1.85, 1.85]) {
      seated(frame, new THREE.BoxGeometry(.14, .075, .205), seam, x, y, -.01).name = "cover-guide";
    }
    const track = new THREE.Group();
    track.name = "cover-track";
    track.position.y = y;
    frame.add(track);
    seated(track, new THREE.BoxGeometry(4.58, .12, .156), nickel, 0, 0, -.044);
    seated(track, new THREE.BoxGeometry(4.58, .16, .022), seam, 0, 0, .045);
    for (const edge of [-1, 1]) {
      seated(track, new THREE.BoxGeometry(4.58, .026, .10), nickel, 0, edge * .067, .10);
    }
    const extension = new THREE.Group();
    extension.name = "telescoping-cover-track";
    track.add(extension);
    seated(extension, new THREE.BoxGeometry(4.42, .072, .060), nickel, 0, 0, .10);
    for (const x of [-1.85, -.65, .65, 1.85]) {
      seated(extension, new THREE.CylinderGeometry(.028, .028, .070, 16), graphite, x, 0, .106);
    }
    seated(cover, new THREE.BoxGeometry(4.36, .032, .022), nickel, 0, y, .146);
    // The small side tabs meet their stops only at maximum extension.
    seated(track, new THREE.BoxGeometry(.06, .045, .05), brass, 2.38, sign * .095, .10);
    seated(extension, new THREE.BoxGeometry(.10, .045, .05), nickel, .38, sign * .095, .10);
    seated(extension, new THREE.BoxGeometry(.06, .045, .045), brass, .26, -sign * .095, .135);
    seated(cover, new THREE.BoxGeometry(.10, .045, .045), nickel, -1.75, y - sign * .095, .135);
    rails.push({ track, extension });
  }

  const { y, z, angle, halfLength } = CASSETTE.seal;
  const registration = new THREE.Group();
  registration.name = "dossier-seal";
  registration.position.set(0, y - dossierCenterHeight, z);
  registration.rotation.z = angle;
  const decal = {
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, toneMapped: false,
  };
  const ink = new THREE.MeshBasicMaterial({ color: "#161b18", ...decal });
  const highlight = new THREE.MeshBasicMaterial({ color: "#a48960", ...decal });
  const stripGeometry = new THREE.PlaneGeometry(halfLength, .024);
  const edgeGeometry = new THREE.PlaneGeometry(.04, .028);
  const seal = [-1, 1].map(() => {
    const strip = new THREE.Mesh(stripGeometry, ink);
    const edge = new THREE.Mesh(edgeGeometry, highlight);
    strip.position.z = .001;
    edge.position.z = .002;
    registration.add(strip, edge);
    return { strip, edge };
  });

  cover.add(registration);
  frame.add(cover);
  const casing = { frame, cover, rails, seal, sealProgress: 0 };
  setDossierSeal(casing, 0);
  return casing;
}

/** Hold the outside endpoints in place while the opening in the middle widens. */
export function setDossierSeal(casing: DossierCase, progress: number) {
  const amount = THREE.MathUtils.clamp(progress, 0, 1);
  const { halfLength } = CASSETTE.seal;
  const remaining = 1 - amount;
  casing.sealProgress = amount;
  casing.seal.forEach(({ strip, edge }, i) => {
    const direction = i === 0 ? -1 : 1;
    strip.visible = amount < 1;
    strip.scale.x = remaining;
    strip.position.x = direction * halfLength * (1 - remaining / 2);
    edge.visible = amount > .025 && amount < .975;
    edge.position.x = direction * halfLength * amount;
  });
}

/** Move the shared shell, lid and two-stage runners together. */
export function setDossierCaseOpening(casing: DossierCase, opening: number) {
  const pose = dossierCover(opening);
  const rails = dossierRailPose(pose.slide);
  casing.frame.position.set(pose.trayX, pose.trayY, pose.trayZ);
  casing.frame.rotation.set(pose.trayTilt, -pose.index * .12, 0);
  casing.cover.position.set(rails.slide, 0, pose.front);
  casing.rails.forEach(({ track, extension }) => {
    track.position.z = pose.front;
    extension.position.x = rails.extension;
  });
  casing.frame.userData.caseOpening = THREE.MathUtils.clamp(opening, 0, 1);
}

export function projectDossierCase(casing: DossierCase, camera: THREE.Camera, width: number, height: number) {
  casing.frame.updateWorldMatrix(true, false);
  const halfWidth = CASSETTE.width / 2;
  return [[-halfWidth, CASSETTE.height], [halfWidth, CASSETTE.height], [halfWidth, 0], [-halfWidth, 0]].map(([x, y]) => {
    const point = casing.frame.localToWorld(new THREE.Vector3(x, y - dossierCenterHeight, CASSETTE.label.z)).project(camera);
    return [(point.x + 1) * width / 2, (1 - point.y) * height / 2];
  });
}

export interface DossierArchive {
  scene: THREE.Scene;
  casing: DossierCase;
  label?: { material: THREE.MeshBasicMaterial; initialOpacity: number };
  caseRotation: THREE.Quaternion;
  origin: THREE.Vector3;
  anchor: CameraAnchor;
  near: number;
  far: number;
  pixelBudget(): number;
  renderLanding(camera: THREE.PerspectiveCamera, effects: number): void;
  renderStage?(scene: THREE.Scene, camera: THREE.PerspectiveCamera, focus: THREE.Vector3, effects: number): void;
  exposure: number;
  environmentIntensity: number;
  release(): void;
}

export type FolderArchive = DossierArchive & {
  renderFolder(camera: THREE.PerspectiveCamera, focus: THREE.Vector3, blend: number, reading?: number): void;
};
