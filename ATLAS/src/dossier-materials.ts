import { CanvasTexture, MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping } from "three";

/** Small linear height maps keep the sliding rails and paper grain in the lighting. */
function surfaceGrain(brushed: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d")!;
  const pixels = context.createImageData(256, 256);
  let seed = 9137;
  for (let y = 0; y < 256; y++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const fibre = 98 + (seed % 44);
    for (let x = 0; x < 256; x++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const level = brushed ? fibre + seed % 24 : 106 + seed % 44;
      const offset = (y * 256 + x) * 4;
      pixels.data.set([level, level, level, 255], offset);
    }
  }
  context.putImageData(pixels, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(brushed ? 2 : 5, brushed ? 2 : 7);
  texture.anisotropy = 4;
  return texture;
}

export function createDossierSurfaces() {
  const grain = surfaceGrain(false);
  const brushed = surfaceGrain(true);
  return {
    seam: new MeshStandardMaterial({ color: "#5c645c", roughness: .86 }),
    nickel: new MeshPhysicalMaterial({
      color: "#b3b8b2", roughness: .31, metalness: .84,
      bumpMap: brushed, bumpScale: .006, envMapIntensity: 1.05,
    }),
    brass: new MeshPhysicalMaterial({
      color: "#b59a6b", roughness: .38, metalness: .72,
      bumpMap: brushed, bumpScale: .004, envMapIntensity: .78,
    }),
    edge: new MeshStandardMaterial({ color: "#d8d8d2", roughness: 1 }),
    paper: { roughness: .94, metalness: 0, bumpMap: grain, bumpScale: .0012, envMapIntensity: .28 },
  };
}
