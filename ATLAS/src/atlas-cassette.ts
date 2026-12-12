import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { atlasMaterial, type AtlasSurface, type CassetteFinish } from "./atlas-materials.ts";

// Model coordinates match the array engine: the sole sits at y=0, the
// optical face points toward +Z, and the part depth is below the row pitch.
export const CASSETTE = {
  width: 5,
  height: 3.7,
  core: { x: 0.55, y: 1.58, z: 0.116 },
  label: { x: -1.35, y: 3.1, z: 0.235, width: 1.53, height: 0.39 },
  seal: { y: 1.6, z: 0.162, angle: Math.atan2(.93, 1.85), halfLength: Math.hypot(1.85, .93) },
} as const;

type Part =
  | "fasteners"
  | "cover"
  | "optical-lenses"
  | "optical-core"
  | "substrate"
  | "carrier";
type Batch = {
  surface: AtlasSurface;
  part: Part;
  geometries: THREE.BufferGeometry[];
};
type Point = [number, number];

// A shallow straight cut is subpixel at the array distance. It can share
// the edge batch without the additional triangles of a rounded perimeter.
function shallowMark(width: number, height: number, depth: number) {
  return new THREE.BoxGeometry(width, height, depth).toNonIndexed();
}

function cutCorners(width: number, height: number, chop: number): Point[] {
  const x = width / 2,
    y = height / 2;
  return [
    [-x + chop, -y],
    [x - chop, -y],
    [x, -y + chop],
    [x, y - chop],
    [x - chop, y],
    [-x + chop, y],
    [-x, y - chop],
    [-x, -y + chop],
  ];
}

function trace(path: THREE.Path, points: Point[]) {
  path.moveTo(...points[0]);
  for (const point of points.slice(1)) path.lineTo(...point);
  path.closePath();
  return path;
}

function profile(
  width: number,
  height: number,
  chop: number,
  depth: number,
  bevel: number,
  hole?: Point[],
) {
  const shape = new THREE.Shape();
  trace(shape, cutCorners(width - 2 * bevel, height - 2 * bevel, chop));
  if (hole) shape.holes.push(trace(new THREE.Path(), [...hole].reverse()));
  return new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel,
    steps: 1,
    curveSegments: 1,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
  }).translate(0, 0, bevel - depth / 2);
}

function polygon(sides: number, radius: number, angle: number): Point[] {
  return Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2 + angle;
    return [Math.cos(a) * radius, Math.sin(a) * radius];
  });
}

function opticalRing(
  sides: number,
  outer: number,
  inner: number,
  depth: number,
  angle = 0,
) {
  const shape = new THREE.Shape();
  trace(shape, polygon(sides, outer, angle));
  if (inner > 0)
    shape.holes.push(
      trace(new THREE.Path(), polygon(sides, inner, angle).reverse()),
    );
  const bevel = 0.006;
  return new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel,
    steps: 1,
    curveSegments: 1,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
  }).translate(0, 0, bevel - depth / 2);
}

export function createAtlasCassette(
  splitAssembly = false,
  finish: CassetteFinish = "glazed",
  includeOptics = finish === "glazed",
) {
  const batches = new Map<string, Batch>();
  const add = (
    part: Part,
    surface: AtlasSurface,
    geometry: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
  ) => {
    const key = splitAssembly ? `${part}/${surface}` : surface;
    const batch = batches.get(key) ?? { part, surface, geometries: [] };
    // All extrusion geometry has one set of flat vertex attributes. Merge by
    // both surface and disassembly layer so the array stays economical.
    geometry.clearGroups();
    batch.geometries.push(geometry.translate(x, y, z));
    batches.set(key, batch);
  };
  const cutout = cutCorners(4.37, 2.45, 0.2).map(([x, y]): Point => [
    x,
    y - 0.25,
  ]);
  add(
    "carrier",
    "Optical_Diffuser",
    profile(4.98, 3.68, 0.26, 0.14, 0.022),
    0,
    1.85,
    -0.145,
  );
  add(
    "carrier",
    "Cassette_Seam",
    profile(4.98, 3.66, 0.25, 0.05, 0.008),
    0,
    1.85,
    -0.063,
  );
  add(
    "carrier",
    "Ivory_Edges",
    profile(5, 3.7, 0.27, 0.27, 0.03, cutout),
    0,
    1.85,
    0.053,
  );
  add(
    "cover",
    finish === "opaque" ? "Ceramic_Panel" : "Frosted_Polymer",
    profile(4.42, 2.49, 0.2, 0.08, 0.016),
    0,
    1.6,
    0.12,
  );
  add(
    "cover",
    "Cassette_Seam",
    profile(4.5, 2.57, 0.22, 0.024, 0.004, cutCorners(4.4, 2.47, 0.2)),
    0,
    1.6,
    0.159,
  );
  if (finish === "opaque") {
    const { angle, halfLength, y, z } = CASSETTE.seal;
    const faceMark = (width: number, height: number) => new THREE.PlaneGeometry(width, height).toNonIndexed();
    add("cover", "Seal_Registration", faceMark(2 * halfLength, .009).rotateZ(angle), 0, y, z);
    for (const sign of [-1, 1]) {
      add("cover", "Scale_Engraving", faceMark(.014, .12).rotateZ(angle),
        sign * 1.85, y + sign * .93, z);
    }
    for (let tick = 0; tick < 7; tick++) {
      add("cover", "Scale_Engraving", faceMark(.014, tick % 3 === 0 ? .086 : .052),
        1.55 + tick * .066, .55, z);
    }
  }
  if (includeOptics) {
    add(
      "substrate",
      "Internal_Ceramic",
      profile(4.32, 2.41, 0.2, 0.045, 0.012),
      0,
      1.6,
      -0.013,
    );

    // Optical assembly: one hexagonal aperture nested in a circular actuator,
    // with six oblique blades and a centered translucent stepped lens.
    const { x: cx, y: cy } = CASSETTE.core;
    add(
      "optical-core",
      "Subsurface_Optics",
      opticalRing(6, 1.035, 0.69, 0.045, Math.PI / 6),
      cx,
      cy,
      0.025,
    );
    add(
      "optical-core",
      "Optical_Edges",
      opticalRing(36, 0.83, 0.75, 0.047),
      cx,
      cy,
      0.047,
    );
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3;
      add(
        "optical-core",
        "Aperture_Vanes",
        profile(0.56, 0.19, 0.07, 0.029, 0.008).rotateZ(angle + 0.54),
        cx + Math.cos(angle) * 0.47,
        cy + Math.sin(angle) * 0.47,
        0.053,
      );
    }
    add(
      "optical-lenses",
      "Optical_Edges",
      opticalRing(36, 0.37, 0.302, 0.039),
      cx,
      cy,
      0.067,
    );
    add(
      "optical-lenses",
      "Optical_Glass_Body",
      opticalRing(32, 0.31, 0, 0.032),
      cx,
      cy,
      0.088,
    );
    add(
      "optical-lenses",
      "Optical_Glass_Body",
      opticalRing(32, 0.2, 0, 0.024),
      cx,
      cy,
      0.104,
    );

    // Channel details are visible through the window yet remain independent
    // of the optical module. They share a batch with the small scale marks.
    for (let i = 0; i < 10; i++) {
      add(
        "substrate",
        "Scale_Engraving",
        shallowMark(i % 3 === 0 ? 0.22 : 0.115, 0.022, 0.009),
        -1.95,
        0.75 + i * 0.16,
        0.017,
      );
    }
    for (let i = 0; i < 6; i++) {
      add(
        "substrate",
        "Scale_Engraving",
        shallowMark(0.53, 0.038, 0.013),
        -1.28,
        1.17 + i * 0.1,
        0.025,
      );
    }
    add(
      "substrate",
      "Optical_Edges",
      profile(0.045, 1.46, 0.01, 0.015, 0.004),
      -0.88,
      1.57,
      0.025,
    );
    add(
      "substrate",
      "Optical_Edges",
      profile(0.068, 1.46, 0.01, 0.017, 0.004),
      1.77,
      1.57,
      0.027,
    );
  }

  const { x, y, z, width, height } = CASSETTE.label;
  add(
    "cover",
    "Printed_Label",
    profile(width + 0.1, height + 0.07, 0.055, 0.023, 0.007),
    x,
    y,
    z - 0.02,
  );
  add(
    "cover",
    "Index_Inlay",
    profile(0.56, 0.105, 0.036, 0.021, 0.005),
    1.89,
    3.22,
    0.19,
  );
  add(
    "cover",
    "Index_Inlay",
    profile(0.56, 0.061, 0.027, 0.11, 0.005).rotateX(-Math.PI / 2),
    1.89,
    3.69,
    0.001,
  );
  // Two visible machined sections read as a repeatable pattern even when the
  // view is grazing and only the edge of each cassette is visible.
  for (const x of [-2.3, 2.3]) {
    for (const y of [0.52, 3.28]) {
      add(
        "fasteners",
        "Titanium_Fasteners",
        opticalRing(6, 0.061, 0, 0.024, Math.PI / 6),
        x,
        y,
        0.187,
      );
      add(
        "fasteners",
        "Scale_Engraving",
        shallowMark(0.061, 0.013, 0.009).rotateZ(Math.PI / 6),
        x,
        y,
        0.2,
      );
    }
  }
  for (const x of [-1.9, -1.78, -1.66, 0.85, 0.97, 1.09]) {
    add(
      "carrier",
      "Cassette_Seam",
      shallowMark(0.046, 0.18, 0.02).rotateX(-Math.PI / 2),
      x,
      3.684,
      0.019,
    );
  }

  const group = new THREE.Group();
  group.name = "ATLAS ceramic archive cassette";
  for (const { part, surface, geometries } of batches.values()) {
    const merged = mergeGeometries(geometries);
    geometries.forEach((geometry) => geometry.dispose());
    if (!merged) throw new Error(`Could not merge ATLAS surface ${surface}`);
    const mesh = new THREE.Mesh(merged, atlasMaterial(surface, finish));
    mesh.name = `${part}/${surface}`;
    mesh.userData.assemblyPart = part;
    if (splitAssembly) {
      mesh.userData.cassetteSide = part === "cover" || part === "fasteners" || surface === "Ivory_Edges" ? "lid" : "tray";
    }
    group.add(mesh);
  }
  return group;
}
