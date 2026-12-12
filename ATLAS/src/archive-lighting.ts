import * as THREE from "three";

export type LightingLook = "baseline" | "refined" | "atlas";

// Each scene owns its lights. The shared renderer owns the studio environment.
export function createArchiveLighting(
  scene: THREE.Scene,
  look: LightingLook = "baseline",
) {
  const refined = look === "refined";
  const atlas = look === "atlas";
  scene.environmentIntensity = atlas ? 0.57 : refined ? 0.52 : 0.48;
  scene.add(
    new THREE.HemisphereLight(
      atlas ? "#fffcf5" : "#fffaf5",
      atlas ? "#c2bbac" : refined ? "#b49b80" : "#b4a18c",
      atlas ? 0.77 : refined ? 0.5 : 0.65,
    ),
  );
  const key = new THREE.DirectionalLight(
    atlas ? "#fffbf2" : refined ? "#fff4e5" : "#fff7ed",
    atlas ? 1.6 : refined ? 1.7 : 1.4,
  );
  key.position.set(
    ...((atlas ? [-11, 16, 5] : refined ? [-8, 14, 4] : [-6, 14, -5]) as [
      number,
      number,
      number,
    ]),
  );
  const fill = new THREE.DirectionalLight(
    "#ffffff",
    atlas ? 0.44 : refined ? 0.3 : 0.6,
  );
  fill.position.set(7, 8, -10);
  scene.add(key, fill);
  return key;
}

export function archiveExposure(look: LightingLook) {
  return look === "atlas" ? 1.1 : look === "refined" ? 1 : 1.05;
}
