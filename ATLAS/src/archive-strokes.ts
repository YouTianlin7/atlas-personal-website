import { Matrix4, Vector3, type InstancedMesh, type Camera } from "three";
import type { ArchiveCell } from "./archive-loop";

type Point = [number, number];
type Span = [number, number];
export type ArchiveStroke = {
  id: string;
  kind: "spine" | "frame" | "accent";
  a: Point;
  b: Point;
};

function cross(a: Point, b: Point, c: Point) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function outline(points: Point[]) {
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  function half() {
    const side: Point[] = [];
    for (const p of points) {
      while (side.length > 1 && cross(side[side.length - 2], side[side.length - 1], p) <= 0) side.pop();
      side.push(p);
    }
    side.pop();
    return side;
  }
  const first = half();
  points.reverse();
  return first.concat(half());
}

// Intersect the stroke's parameter interval with a convex silhouette.
// The viewport and the visible side of every cassette use the same test.
function inside(a: Point, b: Point, polygon: Point[]): Span | undefined {
  let start = 0, end = 1;
  for (let i = 0; i < polygon.length; i++) {
    const p = polygon[i], q = polygon[(i + 1) % polygon.length];
    const u = cross(p, q, a), v = cross(p, q, b);
    if (u < 0 && v < 0) return;
    if (u < 0) start = Math.max(start, u / (u - v));
    if (v < 0) end = Math.min(end, u / (u - v));
    if (start >= end) return;
  }
  return [start, end];
}

/** Read the machined outline from the actual mesh, excluding the inner window,
 * bevel subdivisions and repeated triangle vertices. The rear tray and the
 * front lip have different widths, heights, corner cuts and depths. */
function profile(mesh: InstancedMesh, surface: "front" | "back" | "tab") {
  const { geometry } = mesh;
  const position = geometry.getAttribute("position");
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const plane = surface === "front" ? max.z : surface === "back" ? min.z : max.y;
  const points: Point[] = [];
  for (let i = 0; i < position.count; i++) {
    if (surface === "tab") {
      if (position.getY(i) === plane) points.push([position.getX(i), position.getZ(i)]);
    } else if (position.getZ(i) === plane) points.push([position.getX(i), position.getY(i)]);
  }
  const rim = outline(points);
  const upper = Math.max(...rim.map(p => p[1]));
  const first = rim.findIndex(p => p[1] === upper);
  // Start at the upper right and follow the perimeter across the top lip.
  return rim.slice(first).concat(rim.slice(0, first)).map(([x, y]) =>
    surface === "tab" ? new Vector3(x, plane, y) : new Vector3(x, y, plane));
}

export function archiveStrokes(
  camera: Camera, bounds: DOMRect, batches: InstancedMesh[],
  cells: ArchiveCell[], selection: ArchiveCell, selectedMatrix: Matrix4,
): ArchiveStroke[] {
  const { left, top, width, height, right, bottom } = bounds;
  if (!width || !height) return [];
  const surface = (name: string) => batches.find(mesh => !Array.isArray(mesh.material) && mesh.material.name === name);
  const lid = surface("Ivory_Edges"), tray = surface("Optical_Diffuser"), marker = surface("Index_Inlay");
  if (!lid || !tray || !marker) return [];
  const front = profile(lid, "front"), back = profile(tray, "back"), tab = profile(marker, "tab");
  if (front.length !== 8 || back.length !== 8 || tab.length < 2) return [];

  // The lens looks from -X, +Z. Clip against the nearer rows first, including
  // the separately articulated selection, then return the drawing far to near.
  const queue = cells.map((cell, index) => ({ cell, index }));
  queue.push({ cell: selection, index: -1 });
  queue.sort((a, b) => b.cell.row - a.cell.row || a.cell.lane - b.cell.lane);
  const view: Point[] = [[left, top], [right, top], [right, bottom], [left, bottom]];
  const masks: Point[][] = [];
  const strokes: ArchiveStroke[] = [];
  const matrix = new Matrix4();
  const point = new Vector3();
  const project = (v: Vector3): Point => {
    point.copy(v).applyMatrix4(matrix).project(camera);
    return [left + (point.x + 1) * width / 2, top + (1 - point.y) * height / 2];
  };
  for (const { cell, index } of queue) {
    if (index < 0) matrix.copy(selectedMatrix);
    else {
      lid.getMatrixAt(index, matrix);
      matrix.premultiply(lid.matrixWorld);
    }
    const face = front.map(project), rear = back.map(project);
    const draw = (id: string, a: Point, b: Point, kind: ArchiveStroke["kind"] = "frame") => {
      const visible = inside(a, b, view);
      if (!visible) return;
      const spans = [visible];
      for (let j = masks.length - 1; j >= 0 && spans.length; j--) {
        const hidden = inside(a, b, masks[j]);
        if (!hidden) continue;
        const [u, v] = hidden;
        for (let i = spans.length - 1; i >= 0; i--) {
          const [s, e] = spans[i];
          if (v <= s || u >= e) continue;
          spans.splice(i, 1);
          if (s < u) spans.push([s, u]);
          if (e > v) spans.push([v, e]);
        }
      }
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const length = Math.hypot(dx, dy);
      const at = (t: number): Point => [a[0] + dx * t, a[1] + dy * t];
      spans.forEach(([s, e], part) => {
        if ((e - s) * length < 4) return;
        strokes.push({ id: `${cell.row}:${cell.lane}:${id}:${part}`, kind, a: at(s), b: at(e) });
      });
    };
    draw("lip", face[1], face[0], "spine");
    draw("tray", rear[1], rear[0]);
    draw("left", face[2], face[1]);
    draw("right", face[0], face[7]);
    draw("post", face[3], face[2]);
    draw("edge", face[6], face[7]);
    draw("joint", rear[1], face[1]);
    draw("cap", rear[0], face[0]);
    draw("tab", project(tab[1]), project(tab[0]), "accent");
    masks.push(outline([...face, ...rear]));
  }
  return strokes.reverse();
}
