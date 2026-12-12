// An open, asymmetric ink loop. The opening uses this exact centreline, so
// its engraved filaments become the mark printed on the physical documents.
export interface MarkPoint { x: number; y: number }
const curves = [
  [[51, 9], [34, 0], [11, 17], [9, 37]],
  [[9, 37], [7, 58], [24, 65], [40, 54]],
  [[40, 54], [54, 44], [63, 20], [55, 14]],
  [[55, 14], [46, 7], [29, 27], [22, 47]],
  [[22, 47], [18, 58], [17, 65], [16, 69]],
];

export const markSpine: readonly MarkPoint[] = curves.flatMap((points, segment) =>
  Array.from({ length: 25 }, (_, i) => {
    const t = i / 24;
    const u = 1 - t;
    return {
      x: u*u*u*points[0][0] + 3*u*u*t*points[1][0] + 3*u*t*t*points[2][0] + t*t*t*points[3][0],
      y: u*u*u*points[0][1] + 3*u*u*t*points[1][1] + 3*u*t*t*points[2][1] + t*t*t*points[3][1],
    };
  }).filter((_, i) => segment === 0 || i > 0),
);

export const markStroke = markSpine.map((point, i, points) => {
  const previous = points[Math.max(0, i - 1)];
  const next = points[Math.min(points.length - 1, i + 1)];
  const dx = next.x - previous.x;
  const dy = next.y - previous.y;
  const length = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  const taper = Math.pow(Math.sin(Math.PI * i / (points.length - 1)), .48);
  return { ...point, nx: -dy / length, ny: dx / length, width: (.65 + 4.3 * Math.sin(angle + .6) ** 2) * taper };
});

const outline = [
  ...markStroke.map(p => ({ x: p.x + p.nx*p.width/2, y: p.y + p.ny*p.width/2 })),
  ...markStroke.map(p => ({ x: p.x - p.nx*p.width/2, y: p.y - p.ny*p.width/2 })).reverse(),
];
export const markPath = outline.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(3)} ${p.y.toFixed(3)}`).join(" ") + " Z";
const paths = `<path d="${markPath}" fill="currentColor"/>`;
export const labelMarkSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 70 74" color="#252721">${paths}</svg>`;
export const logo = `<svg viewBox="0 0 70 74" aria-hidden="true">${paths}</svg>`;
export const brandHeading = `<span class="brand-emblem">${logo}</span><div class="brand-lockup"><h1>You</h1></div>`;
export const bootMarkContour = markPath;
