import type { TimeLayer } from "./time-calendar";

export type Point = readonly [number, number];
export type EtchInk = "carbon" | "soft" | "press" | "brass" | "light";
export interface RingTrace {
  layer: TimeLayer;
  points: Point[];
  ink: EtchInk;
  weight: number;
  opacity: number;
  lag: number;
}

export const xy = ([x, y]: Point) => `${x.toFixed(2)} ${y.toFixed(2)}`;
export const path = (points: readonly Point[]) => "M" + points.map(xy).join("L");
export const series = <T>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));
export const sample = (point: (q: number) => Point, steps = 128) => series(steps + 1, i => point(i / steps));
export const polar = (a: number, r: number): Point => [Math.cos(a) * r, Math.sin(a) * r];
export const degrees = 180 / Math.PI;
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, q: number) => a + q * (b - a);
export const lerp = (a: Point, b: Point, q: number): Point => [mix(a[0], b[0], q), mix(a[1], b[1], q)];

export function pointOnTrace(points: Point[], q: number) {
  const pos = clamp(q) * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(pos));
  return lerp(points[i], points[i + 1], pos - i);
}

function strand(layer: TimeLayer, point: (q: number) => Point, ink: EtchInk, weight: number, opacity: number, lag: number): RingTrace {
  return { layer, points: sample(point), ink, weight, opacity, lag };
}

export const sun = [
  strand("day", q => polar(-1.23 + q * 5.86, 62), "brass", .52, .78, .047),
  strand("day", q => polar(-2.51 + q * 5.6, 48), "press", .49, .7, .057),
  strand("day", q => polar(-.72 + q * 5.98, 42), "brass", .84, .89, .068),
  strand("day", q => polar(.56 + q * 5.63, 37), "brass", .57, .81, .091),
];

// Two cuts meet at the horns. The outer cut stays still while the width of
// the illuminated inner arc varies. The walkable edge uses the same samples.
export const moonRadius = 600;
const reach = 1.38;
const bands = [0, .026, .06, .12, .21, .33, .48, .625, .75, .87, .934, .972, 1];
function cutAt(a: number, depth: number): Point {
  const apex = moonRadius - depth;
  const offset = (moonRadius ** 2 - apex ** 2) / (2 * (apex - moonRadius * Math.cos(reach)));
  const radius = Math.hypot(moonRadius * Math.sin(reach), moonRadius * Math.cos(reach) + offset);
  const r = Math.sqrt(radius ** 2 - (offset * Math.sin(a)) ** 2) - offset * Math.cos(a);
  return [r * Math.sin(a), r * Math.cos(a)];
}
const moonCuts = (depth: number) => bands.map((band, i) => strand(
  "month", q => cutAt((2 * q - 1) * reach, depth * band),
  i === 0 ? "carbon" : i === 12 ? "brass" : i % 3 === 1 ? "light" : "press",
  i === 0 ? 1.25 : i === 12 ? 1.04 : .56,
  i === 0 || i === 12 ? .95 : i === 1 || i === 11 ? .62 : .28, i * .0049,
));
const narrow = moonCuts(68);
const broad = moonCuts(107);
export const moonAt = (phase: number) => narrow.map((rail, i) => !i ? rail : ({
  ...rail,
  points: rail.points.map((p, j) => lerp(p, broad[i].points[j], phase)),
}));
export const moonPath = (moon: RingTrace[]) => path([...moon[0].points, ...moon[moon.length - 1].points.slice().reverse()]) + "Z";
// The two horns and the lowest point of the inner cut determine its circle.
// Fit the light in these coordinates so it follows the phase and the skew.
export function moonLightArc(moon: RingTrace[]) {
  const inner = moon[moon.length - 1].points;
  const [x, y] = inner[0];
  const bottom = inner[(inner.length - 1) / 2][1];
  const cy = (bottom * bottom - x * x - y * y) / (2 * (bottom - y));
  return { cy, radius: bottom - cy };
}

export function perchOn(moon: RingTrace[], angle: number): Point {
  return pointOnTrace(moon[moon.length - 1].points, (angle / reach + 1) / 2);
}

// An inclined ellipse in screen coordinates. Only sample its visible branch
// for the long archive strokes. Bodies follow the entire 2π orbit, even offscreen.
export function makeSky(w: number, h: number) {
  const portrait = clamp((1.24 - w / h) / .70);
  const blend = (wide: number, tall: number) => mix(wide, tall, portrait);
  const unit = clamp(Math.min(w / 1120, h / 740), .69, 1.38);
  const light: Point = [w * blend(.306, .325), h * blend(.346, .316)];
  const sunScale = Math.max(.67, Math.min(w * .00305, h * .00215, 2.85));
  const cx = w * blend(.349, .108);
  const cy = h * blend(.063, .224);
  const rx = w * blend(.532, .825);
  const ry = h * blend(.789, .543);
  const slope = -h * blend(.078, .058);
  const moonTransform = [rx / moonRadius, slope / moonRadius, 0, ry / moonRadius, cx, cy];
  const moonAngle = (x: number) => Math.asin(clamp((w * x - cx) / rx, -.99, .99));
  function plane(center: number, height: number, radius: number, depth: number, incline: number,
                 from: number, to: number, ink: EtchInk, weight: number, opacity: number, lag: number) {
    const angleAtX = (x: number) => Math.asin(clamp((x - center) / radius, -1, 1));
    function point(a: number, offset = 0): Point {
      const dx = radius * Math.sin(a);
      return [w * (center + dx), h * (height + depth * (Math.cos(a) - 1) + dx * incline) + offset];
    }
    const start = angleAtX(from);
    const end = angleAtX(to);
    const trace = strand("year", q => point(mix(start, end, q)), ink, weight, opacity, lag);
    return { trace, point, angleAtX, start, end };
  }
  const rails = [
    plane(.27, blend(.61, .589), 1.32, 1.23, -.34, -.095, 1.1, "press", 1.31, .87, .056),
    plane(.36, .34, 1.16, -.68, .39, -.13, 1.12, "brass", .88, .68, .039),
    plane(.49, .094, .82, -1.06, -1.33, -.18, .66, "press", .63, .51, .063),
    plane(.60, .177, 1.07, 1.32, .62, -.08, 1.1, "soft", .57, .56, .043),
    plane(.53, blend(.947, 1.053), 1.21, 1.34, -.44, -.14, 1.15, "brass", 1.58, .92, .063),
    plane(.655, .625, .91, -1.14, 1.91, .055, 1.17, "press", .54, .38, .045),
  ];
  return { w, h, unit, light, sunScale, moonTransform, moonAngle, rails, year: rails.map(rail => rail.trace) };
}
export type Sky = ReturnType<typeof makeSky>;
