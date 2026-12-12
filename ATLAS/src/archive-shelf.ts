import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from "three";
import type { ArchiveCell } from "./archive-loop";

const firstRow = 12;
const pitch = 3.65;

/** A finite row of physical slots. Only slots near the camera consume instances. */
export class ArchiveShelf {
  readonly files: readonly number[];
  constructor(files: readonly number[]) { this.files = files; }

  cell(index: number): ArchiveCell | undefined {
    const ordinal = this.files.indexOf(index);
    if (ordinal >= 0) return { lane: 2, row: firstRow + ordinal };
  }

  file(cell: ArchiveCell) {
    return cell.lane === 2 ? this.files[cell.row - firstRow] : undefined;
  }

  visible(center: number) {
    const low = Math.max(firstRow, Math.floor(center) - 5);
    const high = Math.min(firstRow + this.files.length - 1, Math.ceil(center) + 5);
    const cells: ArchiveCell[] = [];
    for (let row = low; row <= high; row++) cells.push({ lane: 2, row });
    return cells;
  }

  x(row: number, center: number) { return (row - center) * pitch; }
  z(row: number, center: number) { return -2.17 - Math.min(1.3, Math.abs(row - center) * 0.9); }
  yaw(row: number, center: number) { return -0.22 * Math.tanh(row - center); }
  focusX(center: number) {
    const midpoint = firstRow + (this.files.length - 1) / 2;
    return Math.max(-0.45, Math.min(0.45, this.x(midpoint, center)));
  }
}

/** Two machined lips and the tray between them share one box geometry. */
export function createShelfStand() {
  const group = new Group();
  group.name = "collection-shelf";
  const block = new BoxGeometry(1, 1, 1);
  const metal = new MeshStandardMaterial({ color: "#a7a097", roughness: 0.56, metalness: 0.25 });
  const groove = new MeshStandardMaterial({ color: "#9b754a", roughness: 0.44, metalness: 0.35 });
  for (const [material, y, z, height, depth] of [
    [metal, -4.49, -2.76, 0.25, 2.45],
    [groove, -4.34, -1.60, 0.05, 0.075],
    [groove, -4.347, -3.92, 0.035, 0.06],
  ] as const) {
    const part = new Mesh(block, material);
    part.position.set(0, y, z);
    part.scale.set(1, height, depth);
    part.receiveShadow = true;
    group.add(part);
  }
  return group;
}

export function positionShelfStand(group: Group, shelf: ArchiveShelf, center: number) {
  const left = shelf.x(firstRow, center) - 2.8;
  const right = shelf.x(firstRow + shelf.files.length - 1, center) + 2.8;
  group.scale.x = right - left;
  group.position.x = (left + right) / 2;
}
