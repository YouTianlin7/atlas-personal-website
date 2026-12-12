import { MathUtils } from "three";

const { clamp, lerp } = MathUtils;
const tau = Math.PI * 2;
export const paperWidth = 2.06;
export const paperHeight = paperWidth * Math.SQRT2;
export const orbitRadius = 4.12;
export const dossierCenterHeight = 1.88;
export const dossierTiming = { opening: 4.2, closing: 2.45, reading: 1.55 } as const;
export const dossierTravelMs = 2150;
const guideHeight = paperHeight / 2 + 0.26;

function between(start: number, end: number, value: number) {
  const t = clamp((value - start) / (end - start), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Lift the closed cassette as the camera approaches, then clear the seal. */
export function dossierArrivalPose(progress: number) {
  const hallApproachStart = .045;
  const hallLandingEnd = .24;
  return {
    lift: 3.08 * between(0, .74, progress),
    approach: between(hallApproachStart, .99, progress),
    upright: between(.08, .74, progress),
    seal: between(.52, .97, progress),
    retreat: between(.38, 1, progress),
    hallLanding: progress <= hallLandingEnd,
    hallEffects: 1 - between(hallApproachStart, hallLandingEnd, progress),
  };
}

/** The lid eases along its nested tracks while the sheets begin to emerge.
 * The tray then retreats behind the spreading stack and settles to one side. */
export function dossierCover(opening: number) {
  const release = between(0.006, 0.075, opening);
  const slide = between(0.075, 0.29, opening);
  const withdraw = between(0.40, 0.80, opening);
  const park = between(0.49, 0.95, opening);
  const lay = between(0.68, 0.98, opening);
  return {
    front: .17 * release,
    slide: 3.82 * slide,
    trayX: -4.1 * park,
    trayY: dossierCenterHeight - 1.43 * lay,
    trayZ: -7.5 * withdraw,
    trayTilt: -1.42 * lay,
    index: park,
  };
}

/** The stack begins moving through the clearance left by the slowing lid.
 * Lifting and spreading overlap, carrying each sheet through a curved path
 * into its ring position. Stored depth order follows the destination depth. */
export function dossierPaper(index: number, count: number, opening: number, angle: number, reading: number, selected: number, _swap = 0, readingX = -.72, readingContext = reading) {
  const phase = index * tau / count;
  const baseYaw = Math.atan2(Math.sin(phase), Math.cos(phase));
  const rank = index === 0 ? 0 : index <= count / 2 ? index * 2 - 1 : (count - index) * 2;
  const lift = between(0.235, 0.52, opening);
  const spread = between(0.34, 0.84, opening);
  const turn = between(0.71 + rank * .005, 0.94 + rank * .005, opening);
  const rotate = angle * between(0.57, 0.97, opening);
  const targetYaw = Math.atan2(Math.sin(phase + angle), Math.cos(phase + angle));
  const front = 1 - between(0, .44, Math.abs(targetYaw));
  const focused = front * between(0.90, 1, opening);
  const radius = orbitRadius + focused * 0.22;
  const extract = index === selected ? between(0, 1, reading) : 0;
  const context = between(.13, .86, readingContext) * (index === selected ? 1 - extract : 1);
  const contextScale = lerp(1, .30, context);
  const stockSize = lerp(.78, 1, lift);
  const stackZ = .073 - rank * lerp(.012, .034, lift);
  const fanX = Math.sin(phase) * radius * spread;
  const fanZ = lerp(stackZ + 1.18 * lift, Math.cos(phase) * radius, spread);
  const yaw = baseYaw * turn + rotate;
  const readingYaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  const flight = Math.sin(Math.PI * spread);
  const free = between(.78, .96, spread);
  const bend = free * (0.005 + 0.025 * flight) + 0.035 * Math.sin(Math.PI * extract);
  return {
    x: (fanX * Math.cos(rotate) + fanZ * Math.sin(rotate)) * contextScale +
      (readingX === 0 ? 0 : -2.7) * context + readingX * extract,
    y: lerp(lerp(1.60 + .59 * lift, guideHeight + focused * .12, spread) + .13 * flight, .65, context) + .36 * extract,
    z: (fanZ * Math.cos(rotate) - fanX * Math.sin(rotate)) * contextScale - 2.8 * context + 1.22 * extract,
    pitch: -0.025 * Math.sin(Math.PI * turn) - 0.08 * extract,
    yaw: extract > 0 ? readingYaw * (1 - .96 * extract) : yaw,
    roll: 0,
    scale: stockSize * contextScale + extract * .08,
    bend,
  };
}
