import type { TimeLayer } from "./time-calendar";
import { etchInk } from "./time-ring-art";
import { clamp, lerp, mix, path, xy, type Point, type RingTrace } from "./time-ring-geometry";

export type ScreenEdge = readonly [Point, Point];
export interface FormationFrame {
  phase: "outline" | "lines" | "gather" | "frame" | "material" | "ready";
  paper: number;
  material: number;
  print: number;
  drift?: number;
  archive: number;
}

interface FormationOptions {
  host: HTMLElement;
  edges: readonly ScreenEdge[];
  traces: readonly RingTrace[];
  project(point: Point, layer: TimeLayer): Point;
  signal: AbortSignal;
  short: boolean;
  dark: boolean;
  reduced(): boolean;
  paint(frame: FormationFrame): void;
}

const svgNS = "http://www.w3.org/2000/svg";
const settled: FormationFrame = { phase: "ready", paper: 1, material: 1, print: 1, archive: 0 };

function ease(from: number, to: number, progress: number) {
  const t = clamp((progress - from) / (to - from));
  return t * t * t * (10 + t * (-15 + t * 6));
}
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];

function measuredSources(edges: readonly ScreenEdge[], bounds: DOMRect) {
  const local = ([x, y]: Point): Point => [x - bounds.left, y - bounds.top];
  const visible = edges.map(([a, b]) => {
    const length = distance(a, b);
    return { edge: [local(a), local(b)] as ScreenEdge, length };
  }).filter(({ length, edge: [a, b] }) => Number.isFinite(length) && Math.abs(b[0] - a[0]) > 1);
  if (!visible.length) return;

  const { edge: [a, b], length } = visible.reduce((longest, line) =>
    line.length > longest.length ? line : longest);
  const direction = b[0] - a[0];
  const axis: Point = [(b[0] - a[0]) / length * Math.sign(direction),
    (b[1] - a[1]) / length * Math.sign(direction)];
  const normal: Point = [-axis[1], axis[0]];
  const lines = visible.map(({ edge: [a, b] }): ScreenEdge =>
    dot([b[0] - a[0], b[1] - a[1]], axis) >= 0 ? [a, b] : [b, a]);
  lines.sort((first, second) => dot(lerp(...first, .5), normal) - dot(lerp(...second, .5), normal));
  return lines;
}

export function frameProjection(project: FormationOptions["project"], layer: TimeLayer, bounds: DOMRect) {
  const origin = project([0, 0], layer);
  const right = project([100, 0], layer);
  const down = project([0, 100], layer);
  const x: Point = [(right[0] - origin[0]) / 100, (right[1] - origin[1]) / 100];
  const y: Point = [(down[0] - origin[0]) / 100, (down[1] - origin[1]) / 100];
  const center: Point = [origin[0] - bounds.left, origin[1] - bounds.top];
  return {
    center, scale: Math.sqrt(Math.abs(x[0] * y[1] - x[1] * y[0])),
    place: ([a, b]: Point): Point => [center[0] + a * x[0] + b * y[0], center[1] + a * x[1] + b * y[1]],
  };
}

const turn = Math.PI * 2;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// Extend clipped roof lips along their own tangents. Sampling all the rows at
// the same x keeps the spacing ordered through the first travelling fold.
function extend([a, b]: ScreenEdge, x: number): Point {
  return [x, mix(a[1], b[1], (x - a[0]) / (b[0] - a[0]))];
}

function fold(bounds: DOMRect, lane: number, x: number, crest: number, portrait: number): Point {
  const length = turn * (1 - .11 * portrait);
  const span = .02 + (.142 - .027 * portrait) * (1 - Math.cos(length * (x - crest - .06)));
  const bow = .50 - .34 * (x - .5) - (.227 - .070 * portrait) * Math.cos(length * (x - crest));
  return [bounds.width * x, bounds.height * (bow + lane * span)];
}

// The four tangent lines curl through increasing curvature at constant arc
// length. They share a center and rotate together until the gaps open to
// their actual calendar positions. This also handles a nonzero saved date.
export function solarCurl(target: Point[], center: Point) {
  const radius = distance(center, target[0]);
  const bearing = ([x, y]: Point) => Math.atan2(y - center[1], x - center[0]);
  const arc = target.reduce((sum, p, i) => i ? sum + wrap(bearing(p) - bearing(target[i - 1])) : 0, 0);
  const registration = wrap(bearing(target[0]) + arc / 2 - Math.PI / 2);
  return (t: number) => {
    const bend = Math.max(.00001, ease(.414, .793, t));
    const align = ease(.744, 1, t);
    const sweep = mix(5.82, arc, align);
    const spin = Math.PI * ease(.472, .944, t) + registration * align;
    const c = Math.cos(spin), s = Math.sin(spin);
    return (q: number): Point => {
      const a = sweep * (q - .5) * bend;
      const x = radius * Math.sin(a) / bend;
      const y = radius * ((1 - Math.cos(a)) / bend - 1);
      return [center[0] + x * c - y * s, center[1] + x * s + y * c];
    };
  };
}

function movingStroke(bounds: DOMRect, source: ScreenEdge, target: Point[], layer: TimeLayer,
                      lane: number, local: number, center: Point) {
  const portrait = clamp((1.2 - bounds.width / bounds.height) / .66);
  const curl = layer === "day" ? solarCurl(target, center) : undefined;
  const samples = target.map((destination, i) => {
    const q = i / (target.length - 1);
    const x = 1.36 * q - .18;
    const start = extend(source, x * bounds.width);
    const lift = q * .126;
    const spread = .047 + .125 * (1 + Math.cos(turn * (q - .42))) / 2;
    const bowl: Point = [bounds.width * (x - .083 * Math.sin(q * Math.PI)),
      bounds.height * (.48 + .39 * Math.sin(.99 * Math.PI * q) - .33 * q + spread * local)];
    return { q, x, start, lift, bowl, destination };
  });
  return (t: number): Point[] => {
    if (t >= 1) return target;
    const sun = curl?.(t);
    const crest = .08 + .32 * ease(.04, .69, t);
    return samples.map(({ q, x, start, lift, bowl, destination }) => {
      const raised = lerp(start, fold(bounds, lane, x, crest, portrait), ease(lift, .302 + lift, t));
      if (sun) {
        const pull = ease(.247, .557, t);
        return lerp(raised, sun(q), pull);
      }
      if (layer === "month") {
        const sweep = ease(.349 + .064 * q, .653 + .064 * q, t);
        const fall = ease(.586 + .111 * q, .882 + .111 * q, t);
        return lerp(lerp(raised, bowl, sweep), destination, fall);
      }
      const peel = .103 * (1 - q) + .17 * local;
      const reveal = ease(.184 + peel, .595 + peel, t);
      return lerp(raised, destination, reveal);
    });
  };
}

// A travelling hairline stays on the actual curve, including while it bends.
// The fine tip leads a short wake into the first colour impression.
function glint(overlay: SVGSVGElement, color: string) {
  const group = document.createElementNS(svgNS, "g");
  group.setAttribute("opacity", "0");
  const wake = document.createElementNS(svgNS, "polyline");
  wake.setAttribute("stroke", color);
  wake.setAttribute("stroke-width", "1.67");
  const tip = document.createElementNS(svgNS, "g");
  const flare = document.createElementNS(svgNS, "polygon");
  flare.setAttribute("points", "0 -9 1.4 -1.6 6 0 1.4 1.6 0 9 -1.4 1.6 -6 0 -1.4 -1.6");
  flare.setAttribute("fill", color);
  const pin = document.createElementNS(svgNS, "circle");
  pin.setAttribute("r", "1.06");
  pin.setAttribute("fill", "#fff3c9");
  tip.append(flare, pin);
  group.append(wake, tip);
  overlay.append(group);
  return (points: Point[], progress: number) => {
    const strength = ease(0, .13, progress) * (1 - ease(.89, 1, progress));
    group.setAttribute("opacity", String(strength));
    if (!strength) return;
    const position = progress * (points.length - 1);
    const i = Math.min(points.length - 2, Math.floor(position));
    const p = lerp(points[i], points[i + 1], position - i);
    const tail = Math.max(0, position - 6);
    const j = Math.floor(tail);
    const trail = [lerp(points[j], points[j + 1], tail - j), ...points.slice(j + 1, i + 1), p];
    wake.setAttribute("points", trail.map(xy).join(" "));
    tip.setAttribute("transform", `translate(${xy(p)}) scale(${strength})`);
  };
}

function inkChannels(color: string) {
  const parsed = Number.parseInt(color.slice(1), 16);
  return [(parsed >> 16) & 255, (parsed >> 8) & 255, parsed & 255];
}

function inkBlend(source: number[], target: number[], t: number) {
  return `rgb(${source.map((value, i) => Math.round(value + (target[i] - value) * t)).join(" ")})`;
}

export function animateTimeRingFormation(options: FormationOptions): Promise<void> {
  const { host, edges, traces: ringTraces, project, signal, short, dark, reduced, paint } = options;
  if (signal.aborted) return Promise.resolve();
  const bounds = host.getBoundingClientRect();
  if (reduced() || bounds.width <= 0 || bounds.height <= 0) {
    paint(settled);
    return Promise.resolve();
  }

  const projection = {
    day: frameProjection(project, "day", bounds),
    month: frameProjection(project, "month", bounds),
    year: frameProjection(project, "year", bounds),
  };
  if (Object.values(projection).some(({ scale }) => !Number.isFinite(scale) || scale < .001)) {
    paint(settled);
    return Promise.resolve();
  }
  const measured = measuredSources(edges, bounds);

  const overlay = document.createElementNS(svgNS, "svg");
  overlay.setAttribute("aria-hidden", "true");
  overlay.setAttribute("viewBox", `0 0 ${bounds.width} ${bounds.height}`);
  overlay.setAttribute("preserveAspectRatio", "none");
  overlay.setAttribute("fill", "none");
  overlay.setAttribute("stroke-linecap", "round");
  overlay.dataset.timeFormation = "true";
  overlay.dataset.source = measured ? "archive" : "loose";
  Object.assign(overlay.style, {
    position: "absolute", inset: "0", width: "100%", height: "100%",
    zIndex: "5", pointerEvents: "none", overflow: "hidden",
  });
  const theme = dark ? 1 : 0;
  const paperInk = inkChannels(etchInk.soft[theme]);
  const sourceInk = measured ? inkChannels(etchInk.soft[0]) : paperInk;
  const lines = document.createElementNS(svgNS, "g");
  overlay.append(lines);
  // Upper rows peel to the far ellipses first. The next four roll into the
  // sun. The lower fan folds from the inside to the outside of the moon.
  const [primary, crossing, rising, upper, near, falling] = ringTraces.filter(trace => trace.layer === "year");
  const day = ringTraces.filter(trace => trace.layer === "day");
  const moon = ringTraces.filter(trace => trace.layer === "month").reverse();
  const traces = [rising, upper, falling, ...day, crossing, primary, ...moon, near];
  const guides = traces.map((_, i) => measured?.[Math.round(i / (traces.length - 1) * (measured.length - 1))]);
  const strands = traces.map((trace, index) => {
    const lane = 2 * index / (traces.length - 1) - 1;
    const { width, height } = bounds;
    const guide = guides[index];
    const source: ScreenEdge = guide ?? [[0, height * (.77 + lane * .26)], [width, height * (.23 + lane * .26)]];
    const geometry = projection[trace.layer];
    const target = trace.points.map(geometry.place);
    const local = trace.layer === "month" ? 2 * moon.indexOf(trace) / (moon.length - 1) - 1 : (lane + 1) / 2;
    const motion = movingStroke(bounds, source, target, trace.layer, lane, local, projection.day.center);
    const node = document.createElementNS(svgNS, "path");
    node.setAttribute("data-layer", trace.layer);
    lines.append(node);
    const accent = trace === primary || trace === day[0] || trace === moon[0];
    const shared = guide ? guides.filter(g => g === guide).length : 1;
    const gilded = trace.layer === "day" || trace === moon[0] || trace === near;
    const color = gilded ? "brass" : accent || index % 4 === 1 ? "carbon" : "press";
    return {
      node, lane, motion, first: path(source), last: path(target),
      lead: accent ? glint(overlay, etchInk.brass[theme]) : undefined,
      trace, width: Math.max(.42, geometry.scale * trace.weight), accent,
      ink: inkChannels(etchInk[trace.ink][theme]), wave: inkChannels(etchInk[color][theme]),
      sourceOpacity: 1 - .39 ** (1 / shared),
    };
  });
  host.append(overlay);

  const linesStart = measured ? (short ? 840 : 1050) : 0;
  const gatherStart = measured ? linesStart + (short ? 270 : 360) : 280;
  const sweepDuration = measured ? (short ? 3250 : 4130) : (short ? 2590 : 3160);
  const frameStart = gatherStart + sweepDuration;
  const registrationStart = frameStart + 310;
  const printDuration = short ? 5840 : 7400;
  const duration = registrationStart + printDuration;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");

  return new Promise<void>(resolve => {
    let request = 0;
    let closed = false;
    let firstPaint: number | undefined;
    const cleanup = () => {
      if (closed) return;
      closed = true;
      cancelAnimationFrame(request);
      window.removeEventListener("resize", finish);
      motion.removeEventListener("change", motionChanged);
      signal.removeEventListener("abort", cleanup);
      overlay.remove();
      resolve();
    };
    const finish = () => {
      if (closed) return;
      try {
        if (!signal.aborted) paint(settled);
      } finally {
        cleanup();
      }
    };
    const motionChanged = () => {
      if (reduced()) finish();
    };
    let dryFramePainted = false;
    const draw = (elapsed: number) => {
      const t = (elapsed - gatherStart) / sweepDuration;
      const print = (elapsed - registrationStart) / printDuration;
      const phase = measured && elapsed >= linesStart && elapsed < gatherStart ? "lines"
        : elapsed < gatherStart ? "outline" : elapsed < frameStart ? "gather"
          : print < 0 ? "frame" : "material";
      // The dry strokes already coincide. Swap them in place: cross-fading
      // two copies would thin the hairlines just before the colour arrives.
      const material = print < 0 ? 0 : 1;
      overlay.dataset.phase = phase;
      lines.style.opacity = String(ease(0, measured ? 570 : 445, elapsed) * (1 - material));
      const lift = ease(-.04, .32, t);
      const settle = ease(.653, 1, t);
      const paper = measured ? ease(185, linesStart, elapsed) : ease(0, 620, elapsed);
      const surfaceInk = paperInk.map((channel, i) => mix(sourceInk[i], channel, paper));
      for (const strand of strands) {
        const { node, trace, lead, sourceOpacity, accent, width, wave, ink } = strand;
        const points = t > 0 && (!dryFramePainted || lead) ? strand.motion(t) : undefined;
        if (!dryFramePainted) {
          const tint = surfaceInk.map((channel, i) => mix(channel, wave[i], lift));
          // A slow pressure change travels across the fan from lip to lip.
          const ripple = .5 + .5 * Math.cos(turn * (strand.lane * .86 - t * 1.71));
          const pressure = mix(.94, accent ? 1.54 : .82 + .44 * ripple, lift);
          const opacity = mix(sourceOpacity, accent ? .94 : .54 + .22 * ripple, lift);
          node.setAttribute("d", t >= 1 ? strand.last : points ? path(points) : strand.first);
          node.setAttribute("stroke", inkBlend(tint, ink, settle));
          node.setAttribute("stroke-width", String(mix(pressure, width, settle)));
          node.setAttribute("stroke-opacity", String(mix(opacity, trace.opacity, settle)));
        }
        if (lead && points) {
          const offset = trace.layer === "year" ? (t - .30) / .59
            : trace.layer === "month" ? (t - .568) / .695 : (t - .52) / .715;
          lead(points, mix(clamp(offset), ease(0, 1, offset), .46));
        }
      }
      dryFramePainted = t >= 1;
      paint({
        phase, material,
        print: clamp(print),
        // Begin drifting before the first distant stars become visible.
        // The ambient frame loop inherits this clock once the date is ready.
        drift: Math.max(0, print - .255) * printDuration / 1000,
        paper,
        archive: measured ? 1 - ease(315, linesStart, elapsed) : 1 - ease(0, 450, elapsed),
      });
    };
    const step = (stamp: number) => {
      if (closed) return;
      if (signal.aborted) {
        cleanup();
        return;
      }
      if (reduced()) {
        finish();
        return;
      }
      firstPaint ??= stamp;
      const elapsed = stamp - firstPaint;
      if (elapsed >= duration) finish();
      else {
        draw(elapsed);
        if (!closed) request = requestAnimationFrame(step);
      }
    };
    window.addEventListener("resize", finish);
    motion.addEventListener("change", motionChanged);
    signal.addEventListener("abort", cleanup, { once: true });
    draw(0);
    if (!closed) request = requestAnimationFrame(step);
  });
}
