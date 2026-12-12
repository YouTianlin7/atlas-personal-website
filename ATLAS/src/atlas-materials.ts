import * as THREE from "three";

export const ATLAS_PALETTE = {
  environment: "#eae7e1",
  floor: "#e1ddd5",
  ceramic: "#f5f2eb",
  structure: "#d5d0c6",
  ink: "#171917",
  secondary: "#85847c",
  signal: "#be955f",
} as const;

const surfaces = {
  Optical_Diffuser: { color: "#c6c1b6", roughness: 0.51, metalness: 0.02 },
  Ivory_Edges: {
    color: ATLAS_PALETTE.ceramic,
    roughness: 0.32,
    metalness: 0.02,
    clearcoat: 0.18,
  },
  Cassette_Seam: { color: "#9e988c", roughness: 0.5, metalness: 0.15 },
  Frosted_Polymer: {
    color: "#fffbf2",
    roughness: 0.42,
    transmission: 0.84,
    thickness: 0.17,
    ior: 1.46,
    attenuationColor: "#ddd7cc",
    attenuationDistance: 1.7,
    clearcoat: 0.12,
    clearcoatRoughness: 0.38,
  },
  Ceramic_Panel: { color: "#f8f6f1", roughness: 0.46, metalness: 0.02, clearcoat: 0.12 },
  Seal_Registration: { color: "#c6c1b6", roughness: 0.9 },
  Internal_Ceramic: {
    color: ATLAS_PALETTE.structure,
    roughness: 0.52,
    metalness: 0.02,
  },
  Aperture_Vanes: { color: "#55574f", roughness: 0.49, metalness: 0.16 },
  Subsurface_Optics: { color: "#92897a", roughness: 0.31, metalness: 0.28 },
  Optical_Edges: { color: "#b9b1a1", roughness: 0.25, metalness: 0.56 },
  Optical_Glass_Body: {
    color: "#d0c6ad",
    roughness: 0.2,
    metalness: 0.04,
    clearcoat: 0.53,
  },
  Scale_Engraving: { color: "#79766c", roughness: 0.66 },
  Printed_Label: { color: "#d3cec2", roughness: 0.42 },
  Titanium_Fasteners: { color: "#9e9786", roughness: 0.23, metalness: 0.62 },
  Index_Inlay: { color: ATLAS_PALETTE.signal, roughness: 0.37, metalness: 0.3 },
} satisfies Record<string, THREE.MeshPhysicalMaterialParameters>;

export type AtlasSurface = keyof typeof surfaces;
export type CassetteFinish = "glazed" | "opaque";

export function atlasMaterial(name: AtlasSurface, finish: CassetteFinish = "glazed") {
  const material = new THREE.MeshPhysicalMaterial({
    name,
    envMapIntensity: 0.66,
    ...surfaces[name],
  });
  material.userData.atlasSurface = true;
  if (finish === "opaque" && name === "Optical_Diffuser") material.color.set(ATLAS_PALETTE.ceramic);
  if (name === "Optical_Glass_Body") {
    // Composite the lens in the opaque capture before the front glass
    // refracts it. WebGL can only sample one layer of physical transmission.
    material.opacity = 0.48;
    material.blending = THREE.CustomBlending;
    material.blendEquation = THREE.AddEquation;
    material.blendSrc = THREE.SrcAlphaFactor;
    material.blendDst = THREE.OneMinusSrcAlphaFactor;
    material.blendSrcAlpha = THREE.OneFactor;
    material.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    material.depthWrite = false;
    material.userData.opticalOrder = 20;
  }
  return material;
}

const arraySurfaces: Partial<
  Record<AtlasSurface, THREE.MeshPhysicalMaterialParameters>
> = {
  Optical_Diffuser: { color: "#c7c1b5" },
  Ivory_Edges: { color: "#eeeae1", roughness: 0.37, clearcoat: 0.09 },
  Cassette_Seam: { color: "#a49e91" },
  Titanium_Fasteners: { color: "#b5ae9e" },
  Index_Inlay: { color: "#b8b1a3", metalness: 0.12 },
  // The grazing rows use an opaque, specular approximation. The selected
  // card blends into physical transmission as it rises out of the array.
  Frosted_Polymer: {
    color: "#cbc8be",
    roughness: 0.31,
    transmission: 0,
    thickness: 0,
    clearcoat: 0.21,
  },
};

const opaqueExterior = new Set<AtlasSurface>([
  "Optical_Diffuser", "Ivory_Edges", "Cassette_Seam", "Ceramic_Panel", "Printed_Label",
  "Titanium_Fasteners", "Scale_Engraving", "Seal_Registration", "Index_Inlay",
]);

export function atlasArrayMaterial(name: AtlasSurface, finish: CassetteFinish = "glazed") {
  const opaque = finish === "opaque";
  if (opaque && !opaqueExterior.has(name)) return;
  const spec = opaque && name === "Optical_Diffuser" ? undefined : arraySurfaces[name];
  if (!opaque && !spec) return;
  const material = atlasMaterial(name, finish);
  if (spec) material.setValues(spec);
  return material;
}
