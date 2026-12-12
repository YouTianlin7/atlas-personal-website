import { markStroke } from "./brand.ts";
import { PerspectiveCamera, Vector3 } from "three";
import { archiveCameraAnchor, archiveOpeningAnchor } from "./archive-camera.ts";
import { openingFlight, openingTiming as timing } from "./opening-timing.ts";

export const openingLineCount = 19;
export const clampOpening = (x: number) => Math.max(0, Math.min(1, x));
export const openingEase = (from: number, to: number, time: number) => {
  const x = clampOpening((time - from) / (to - from));
  return x*x*x*(10 + x*(-15 + 6*x));
};
const mix = (a: number, b: number, p: number) => a + (b - a) * p;

let projection: { width: number; height: number; time: number; camera: PerspectiveCamera } | undefined;
function openingCamera(width: number, height: number, time: number) {
  if (projection?.width === width && projection.height === height && projection.time === time) return projection.camera;
  const rest = archiveCameraAnchor({ shot: 29.1, detail: 0, cinematic: false, atlasLook: true,
    width, height, layout: "", model: new Vector3(0, -2.05, -2.17) });
  const anchor = archiveOpeningAnchor(rest, openingFlight(time));
  const camera = new PerspectiveCamera(anchor.fov, width / height, .1, 300);
  camera.position.copy(anchor.position);
  camera.lookAt(anchor.aim);
  camera.updateMatrixWorld();
  projection = { width, height, time, camera };
  return camera;
}

export function openingLayout(width: number, height: number, time: number) {
  const svgScale = Math.max(width / 1080, height / 620);
  const symbolWidth = Math.min(width * .22, 130);
  const typeSize = Math.min(width * .29, 240);
  const gap = Math.max(24, Math.min(44, width * .026));
  const compositionWidth = symbolWidth + gap + typeSize * 1.35;
  const move = openingEase(...timing.signature, time);
  const scale = mix(3.2, symbolWidth / (52 * svgScale), move);
  const x = (-compositionWidth / 2 + symbolWidth / 2) / svgScale * move;
  // The word travels with the same composition while the lines are still
  // gathering, instead of appearing at a separate fixed screen position.
  const titleX = width / 2 + (x + 26 * scale) * svgScale + gap + typeSize * 1.35 / 2;
  return { svgScale, symbolWidth, typeSize, gap, scale, x, titleX, width: width / svgScale, height: height / svgScale };
}

/** Each engraved line is the same contour throughout: a travelling sheet,
 * a pressure stroke, the settled emblem, then a spine in a perspective field. */
export function openingLinePoints(index: number, time: number, width: number, height: number) {
  const band = index / (openingLineCount - 1) * 2 - 1;
  const layout = openingLayout(width, height, time);
  const delay = index * .028;
  const enter = openingEase(timing.enter[0] + delay, timing.enter[1] + delay, time);
  const unfurl = openingEase(timing.turn[0] + delay, timing.turn[1] + delay, time);
  const gather = openingEase(timing.gather[0] + delay * .35, timing.gather[1] + delay * .35, time);
  const angle = (-10 + 15 * enter) * Math.PI / 180 * (1 - gather);
  // Keep the turning ribbon within the visible composition. A fixed oversized
  // loop previously overshot a phone screen, then snapped back toward the mark.
  const arcScale = Math.max(6.6, Math.min(17, layout.width / 60));
  const arcWave = Math.min(150, layout.width * .14);
  const fan = Math.min(72, layout.width * .065);
  // Project real row coordinates through the same lens as the live flight.
  // The far ends remain separate in the fog: no artificial radial focal dot.
  const camera = openingCamera(width, height, time);
  const rowZ = -2.17 + (index - (openingLineCount - 1) / 2 - 51) * .62;
  const far = new Vector3(160, -.84, rowZ).project(camera);
  const near = new Vector3(mix(-11, -17, openingEase(...timing.near, time)), -.84, rowZ).project(camera);
  const farX = far.x * layout.width / 2, farY = -far.y * layout.height / 2;
  const nearX = near.x * layout.width / 2, nearY = -near.y * layout.height / 2;
  // The complete stroke starts beyond the actual cropped SVG viewport. Its
  // leading tip crosses the left edge first; the tail still follows from off
  // screen as the ribbon turns. Nothing is revealed in the middle of a path.
  const margin = Math.max(42, layout.height * .08);
  const tailLength = Math.max(layout.width * 1.65, layout.height * 1.1);
  const tipX = mix(-layout.width / 2 - margin, layout.width / 2 + tailLength * .1, enter);
  const tipY = layout.height * (-.18 + .12 * enter + band * .045);
  return markStroke.map((point, i, points) => {
    const q = i / (points.length - 1);
    // The free tail leads; the bend travels back around the ink loop. Every
    // released section remains attached to the part that still forms the mark.
    const release = openingEase(timing.unfold[0] + index * .012 + (1 - q) * timing.unwindDelay,
      timing.unfold[1] + index * .012, time);
    const px = point.x - 35 + point.nx * point.width * band / 2;
    const py = point.y - 37 + point.ny * point.width * band / 2;
    const travelX = px * arcScale + Math.sin(q * Math.PI * 2) * arcWave +
      band * fan * .3 + layout.width * mix(-.12, .06, enter);
    const travelY = py * arcScale * .75 + band * fan * (.6 + .3 * Math.sin(q * Math.PI)) +
      layout.height * mix(-.12, .015, enter);
    const arrivingX = tipX - tailLength * (1 - q);
    const arrivingY = tipY - tailLength * .16 * (1 - q) +
      Math.sin(q * Math.PI) * (layout.height * .13 + band * 28);
    const wideX = mix(arrivingX, travelX * Math.cos(angle) - travelY * Math.sin(angle), unfurl);
    const wideY = mix(arrivingY, travelX * Math.sin(angle) + travelY * Math.cos(angle), unfurl);
    const lockedX = px * layout.scale + layout.x;
    const lockedY = py * layout.scale;
    const inkX = mix(wideX, lockedX, gather);
    const inkY = mix(wideY, lockedY, gather);
    const depth = q ** 1.65;
    const spineX = mix(farX, nearX, depth);
    const spineY = mix(farY, nearY, depth);
    return { x: mix(inkX, spineX, release), y: mix(inkY, spineY, release) };
  });
}

export function openingLinePath(index: number, time: number, width: number, height: number) {
  return openingLinePoints(index, time, width, height).map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(" ");
}
