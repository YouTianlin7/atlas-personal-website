import assert from "node:assert/strict";
import { paperProjection } from "../src/paper-projection.ts";

const width = 544;
const height = 768;
const cases = [
  [{ x: 0, y: 0 }, { x: 544, y: 0 }, { x: 544, y: 768 }, { x: 0, y: 768 }],
  [{ x: -340, y: 140 }, { x: -110, y: 118 }, { x: -96, y: 452 }, { x: -325, y: 484 }],
  [{ x: 88, y: -11 }, { x: 377, y: 43 }, { x: 353, y: 468 }, { x: 44, y: 489 }],
];
for (const corners of cases) {
  const matrix = paperProjection(corners, width, height);
  assert.ok(matrix?.every(Number.isFinite));
  [[0, 0], [width, 0], [width, height], [0, height]].forEach(([x, y], i) => {
    const w = matrix[3] * x + matrix[7] * y + matrix[15];
    const projectedX = (matrix[0] * x + matrix[4] * y + matrix[12]) / w;
    const projectedY = (matrix[1] * x + matrix[5] * y + matrix[13]) / w;
    assert.ok(Math.abs(projectedX - corners[i].x) < 1e-8);
    assert.ok(Math.abs(projectedY - corners[i].y) < 1e-8);
  });
}
assert.equal(paperProjection(Array(4).fill({ x: 0, y: 0 }), width, height), undefined);
console.log("HTML paper projection matches all four physical corners at rest and through perspective.");
