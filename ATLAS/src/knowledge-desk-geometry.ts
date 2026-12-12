import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** Dimensions shared by geometry, layout and continuity checks. */
export const FOLIO = { width: 5.1, height: 3.35, thickness: .26, shelfBack: -1.32, shelfStep: .37, focusZ: 2.12 } as const;

export function boxesGeometry(parts: readonly { size: [number, number, number]; at: [number, number, number] }[]) {
  const pieces = parts.map(({ size, at }) => new THREE.BoxGeometry(...size).translate(...at));
  const geometry = mergeGeometries(pieces, false)!;
  pieces.forEach(piece => piece.dispose());
  return geometry;
}

/** Merge only fixed pieces; labelled or articulated meshes keep their identity. */
export function mergeFixedPieces(group: THREE.Group, excluded: ReadonlySet<THREE.Object3D> = new Set()) {
  const batches = new Map<THREE.Material, THREE.Mesh[]>();
  for (const child of [...group.children]) {
    if (!(child instanceof THREE.Mesh) || Array.isArray(child.material) || excluded.has(child)) continue;
    const batch = batches.get(child.material) ?? [];
    batch.push(child); batches.set(child.material, batch);
  }
  for (const [material, meshes] of batches) {
    if (meshes.length < 2) continue;
    const parts = meshes.map(mesh => {
      mesh.updateMatrix();
      const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      return geometry.applyMatrix4(mesh.matrix);
    });
    const geometry = mergeGeometries(parts, false)!;
    parts.forEach(part => part.dispose());
    const combined = new THREE.Mesh(geometry, material);
    combined.castShadow = meshes.some(mesh => mesh.castShadow);
    combined.receiveShadow = meshes.some(mesh => mesh.receiveShadow);
    meshes.forEach(mesh => group.remove(mesh));
    group.add(combined);
  }
}

export function tabGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-.5, 0); shape.lineTo(-.36, .25); shape.lineTo(.35, .25);
  shape.quadraticCurveTo(.47, .25, .48, .16); shape.lineTo(.52, 0); shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: .075, bevelEnabled: true, bevelSize: .018, bevelThickness: .012, bevelSegments: 1, steps: 1, curveSegments: 3 });
  geometry.translate(0, 0, -.0375);
  return geometry;
}
