export interface PaperCorner { x: number; y: number }

/** Project an HTML sheet onto the four corners of its rendered paper plane.
 * CSS matrix3d uses column-major entries and a projective last row. */
export function paperProjection(corners: readonly PaperCorner[], width: number, height: number) {
  const [a, b, c, d] = corners;
  const dx1 = b.x - c.x;
  const dx2 = d.x - c.x;
  const dy1 = b.y - c.y;
  const dy2 = d.y - c.y;
  const residualX = a.x - b.x + c.x - d.x;
  const residualY = a.y - b.y + c.y - d.y;
  const determinant = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(determinant) < 1e-8 || width <= 0 || height <= 0) return;
  const perspectiveX = (residualX * dy2 - dx2 * residualY) / determinant;
  const perspectiveY = (dx1 * residualY - residualX * dy1) / determinant;
  return [
    (b.x - a.x + perspectiveX * b.x) / width,
    (b.y - a.y + perspectiveX * b.y) / width, 0, perspectiveX / width,
    (d.x - a.x + perspectiveY * d.x) / height,
    (d.y - a.y + perspectiveY * d.y) / height, 0, perspectiveY / height,
    0, 0, 1, 0,
    a.x, a.y, 0, 1,
  ];
}
