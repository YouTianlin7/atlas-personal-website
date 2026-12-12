/** One clock for the drawn contours, paper curtain and live archive camera. */
export const openingTiming = {
  enter: [.08, 3.25],
  turn: [1.35, 4.85],
  gather: [3.45, 7.2],
  signature: [6.8, 10.5],
  inkMerge: [6.55, 7.9],
  letters: [7.3, 8.75],
  ruleIn: [8, 9.1],
  inkRelease: [10.6, 12.1],
  titleOut: [11, 11.95],
  ruleOut: [11.05, 11.9],
  unfold: [10.4, 14.1],
  unwindDelay: .85,
  depth: [12.2, 14.2],
  near: [12.6, 14.55],
  curtain: [13.2, 15],
  lineOut: [14.35, 15.05],
  paperOut: [15, 15.45],
  hud: [20.45, 22.4],
  sceneEntry: 14,
  flightEnd: 22,
  duration: 22.6,
} as const;

export function openingFlight(time: number) {
  return Math.max(0, Math.min(1, (time - openingTiming.sceneEntry) /
    (openingTiming.flightEnd - openingTiming.sceneEntry)));
}
