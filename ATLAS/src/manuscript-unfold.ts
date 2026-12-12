import type { TimeRing } from "./time-ring";
import { registrationAt } from "./manuscript-ink";
import { etchInk } from "./time-ring-art";
import { frameProjection } from "./time-ring-formation";
import { clamp, degrees, lerp, mix, path, type Point, type RingTrace } from "./time-ring-geometry";

interface Rule { x1: number; x2: number; y: number }
interface UnfoldOptions {
  host: HTMLElement;
  memory: HTMLElement;
  ring: TimeRing;
  lines: readonly Rule[];
  signal: AbortSignal;
  short: boolean;
  exposure?: number;
  reduced(): boolean;
  paint(progress: number): void;
}

const svgNS = "http://www.w3.org/2000/svg";
const etching = .166;
const paper = .49;

function ease(start: number, end: number, t: number) {
  const x = clamp((t - start) / (end - start));
  return x * x * x * (10 + x * (-15 + x * 6));
}

function channels(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
}

// A simultaneous change of paper and ink would lose every rail against the
// mid-grey sky. Move the boundary diagonally, exchanging ink at its midpoint.
function dawn(overlay: SVGSVGElement, width: number, height: number) {
  const paints = new Map<string, SVGLinearGradientElement>();
  const span = (width + height) / 2;
  return {
    stroke(from: number[], to: number[]) {
      const key = from.join("-") + "-" + to.join("-");
      let gradient = paints.get(key);
      if (!gradient) {
        gradient = document.createElementNS(svgNS, "linearGradient");
        gradient.id = "unfold-ink-" + paints.size;
        gradient.setAttribute("gradientUnits", "userSpaceOnUse");
        gradient.setAttribute("x1", String(width));
        gradient.setAttribute("x2", String(width - span * .8));
        gradient.setAttribute("y2", String(span * .8));
        gradient.innerHTML = `<stop stop-color="rgb(${to.join(" ")})"/>
          <stop offset=".5" stop-color="#1b2b30"/><stop offset=".5" stop-color="#fff5df"/>
          <stop offset="1" stop-color="rgb(${from.join(" ")})"/>`;
        overlay.prepend(gradient);
        paints.set(key, gradient);
      }
      return `url(#${gradient.id})`;
    },
    move(memory: HTMLElement, t: number) {
      const start = mix(-.8, 1, ease(.162, paper, t));
      memory.style.maskImage = `linear-gradient(225deg, transparent ${100 * start}%, black ${100 * start + 80}%)`;
      const shift = start * span;
      for (const gradient of paints.values()) gradient.setAttribute("gradientTransform", `translate(${-shift} ${shift})`);
    },
  };
}

type Rim = { center: Point; radius: number; angle: number; length: number; opacity: number; width: number };
const tau = 2 * Math.PI;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// Sample the actual drawing after the fonts, scroll position and responsive
// layout are resolved. On a narrow sheet the compass in the title is the dial.
function readDial(host: HTMLElement, bounds: DOMRect, first: Rule): Rim[] {
  const edges = Array.from(host.querySelectorAll<SVGPathElement>(".ms-paper [data-solar-rim]"));
  const rims: Rim[] = [];
  for (const edge of edges) {
    if (!edge.getBoundingClientRect().width) continue;
    const m = edge.getScreenCTM();
    if (!m) continue;
    const [x,y,r,a,b] = edge.dataset.solarRim!.split(" ").map(Number);
    const center = { x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f };
    if (center.y < bounds.top || center.y > bounds.bottom) continue;
    const scale = Math.hypot(m.a, m.b);
    rims.push({
      center: [center.x - bounds.left, center.y - bounds.top], radius: r * scale,
      angle: a / degrees, length: (b - a) / degrees, opacity: Number(edge.getAttribute("opacity") ?? 1),
      width: Number(edge.getAttribute("stroke-width") ?? 1.1) * scale,
    });
  }
  if (rims.length === 4) return rims;
  const rose = host.querySelector("#ms-heading circle")?.getBoundingClientRect();
  const visible = rose?.width && rose.y >= bounds.top;
  const center: Point = visible ? [rose.x + rose.width / 2 - bounds.left, rose.y + rose.height / 2 - bounds.top]
    : [first.x1, first.y];
  const r = visible ? rose.width / 2 : 1;
  return [1, .84, .55, .28].map(k => ({ center, radius: r * k, angle: -1, length: tau, opacity: .63, width: .75 }));
}

function dialMotion(bounds: DOMRect, ring: TimeRing, rims: Rim[], node: SVGGElement | null) {
  const day = frameProjection(ring.project, "day", bounds);
  const x = day.place([1,0]);
  const start = Math.atan2(x[1] - day.center[1], x[0] - day.center[0]);
  const target = rims[0].center;
  const pocket = rims[0].radius < 12;
  const initial = node?.getAttribute("transform");
  // A single centre of curvature travels from the real date to the plate.
  // The face and its rims share this transform until the ink has come off.
  function pose(t: number) {
    const k = ease(0, .629, t);
    const lift = 4 * k * (1 - k);
    const [cx, cy] = lerp(day.center, target, k);
    const center: Point = [cx + (pocket ? .082 * bounds.width * lift : 0), cy - (pocket ? 0 : .156 * bounds.height * lift)];
    const angle = start + .97 * k;
    const size = mix(day.scale, rims[0].radius / 62, k);
    if (node) node.setAttribute("transform", `translate(${center.join(" ")}) scale(${size}) rotate(${angle * degrees})`);
    return { center, angle, size };
  }
  function carry(trace: RingTrace, rim: Rim) {
    const [u,v] = trace.points[0];
    const radius = Math.hypot(u,v);
    const angle = Math.atan2(v,u);
    const length = trace.points.reduce((sum, [x,y], i) => {
      if (!i) return sum;
      const [a,b] = trace.points[i - 1];
      return sum + wrap(Math.atan2(y,x) - Math.atan2(b,a));
    }, 0);
    const turn = wrap(rim.angle - start - .97 - angle);
    return ({center, angle: phase, size}: ReturnType<typeof pose>, t: number) => {
      const flow = ease(etching, .66, t);
      const r = mix(radius * size, rim.radius, flow);
      const first = angle + phase + turn * flow;
      const arc = mix(length, rim.length, flow);
      return trace.points.map((_, i): Point => {
        const a = first + i * arc / (trace.points.length - 1);
        return [center[0] + r * Math.cos(a), center[1] + r * Math.sin(a)];
      });
    };
  }
  return {
    pose, carry, day, start,
    restore() { if (node && initial) node.setAttribute("transform", initial); },
  };
}

// Keep the twelve hour marks in circular order. Eleven become the eleven
// samples in the figure, the last lands on the boundary of the unknown arc.
function transferMarks(memory: HTMLElement, host: HTMLElement, overlay: SVGSVGElement,
                       dial: ReturnType<typeof dialMotion>, rim: Rim, bounds: DOMRect) {
  if (rim.radius < 12) return;
  const face = host.querySelector<SVGSVGElement>(".ms-study [data-figure='studentbench'] .ms-plate");
  if (!face) return;
  const targets = Array.from(face.querySelectorAll<SVGGraphicsElement>("[data-pin]"), el => {
    const rect = el.getBoundingClientRect();
    const x = rect.x + rect.width * .5 - bounds.left - rim.center[0];
    const y = rect.y + rect.height * .5 - bounds.top - rim.center[1];
    return { el, angle: Math.atan2(y,x), distance: Math.hypot(x,y) };
  }).sort((a,b) => a.angle - b.angle);
  const rays = memory.querySelector<SVGGElement>('[data-time-print="rays"]');
  if (!rays) return;
  const hours = [...rays.querySelectorAll<SVGCircleElement>("circle[transform]")];
  if (!hours.length || hours.length !== targets.length) return;
  const tint = Number(getComputedStyle(hours[0].parentElement!).opacity);
  // Find the circular offset with the lowest total extra angular travel.
  const align = (i: number, offset: number) =>
    wrap(targets[(i + offset) % targets.length].angle - dial.start - .97 - i * tau / hours.length);
  const cost = hours.map((_, offset) => hours.reduce((sum, _, i) => sum + align(i, offset) ** 2, 0));
  const offset = cost.indexOf(Math.min(...cost));
  const marks = hours.map((source, i) => {
    const target = targets[(i + offset) % targets.length];
    const node = document.createElementNS(svgNS, "circle");
    node.setAttribute("fill", getComputedStyle(source).fill);
    overlay.append(node);
    const distance = source.cx.baseVal.value;
    const radius = source.r.baseVal.value;
    const turn = align(i, offset);
    return { target, node, turn, distance, radius };
  });
  let exposure: number | undefined;
  return {
    move(t: number, {center, size, angle}: ReturnType<typeof dial.pose>) {
      if (exposure === undefined) {
        exposure = tint * Number(rays.getAttribute("opacity") ?? 1);
        hours.forEach(el => { el.style.visibility = "hidden"; });
      }
      face.style.translate = `${center[0]-rim.center[0]}px ${center[1]-rim.center[1]}px`;
      const place = ease(.245, .613, t);
      const ink = ease(.285, .504, t);
      const density = mix(exposure, 1, ease(etching, .36, t));
      for (const [i, mark] of marks.entries()) {
        const { target, node, turn, distance, radius } = mark;
        const a = angle + i * tau / hours.length + turn * place;
        const r = mix(distance * size, target.distance, place);
        const arrive = ease(.602 + .007 * i, .718 + .007 * i, t);
        node.setAttribute("cx", String(center[0] + r * Math.cos(a)));
        node.setAttribute("cy", String(center[1] + r * Math.sin(a)));
        node.setAttribute("r", String(mix(radius * size, rim.radius * .021, ink)));
        node.setAttribute("opacity", String(density * (1 - arrive)));
        target.el.style.setProperty("--pin",String(arrive));
      }
    },
    restore() {
      face.style.removeProperty("translate");
      hours.forEach(el => el.style.removeProperty("visibility"));
      targets.forEach(({el}) => el.style.removeProperty("--pin"));
    },
  };
}

function unbind({ring, host, memory}: UnfoldOptions, bounds: DOMRect, rules: Rule[], night: number) {
  const { width, height } = bounds;
  const overlay = document.createElementNS(svgNS, "svg");
  overlay.dataset.manuscriptUnfold = "true";
  overlay.setAttribute("aria-hidden", "true");
  overlay.setAttribute("viewBox", `0 0 ${width} ${height}`);
  overlay.setAttribute("fill", "none");
  Object.assign(overlay.style, {
    position: "absolute", inset: "0", width: "100%", height: "100%",
    pointerEvents: "none", zIndex: "5", overflow: "hidden",
  });
  const register = readDial(host, bounds, rules[0]);
  const dial = dialMotion(bounds, ring, register, memory.querySelector('[data-ring-layer="day"]'));
  const moon = frameProjection(ring.project, "month", bounds);
  const traces = ring.traces();
  const layer = (key: RingTrace["layer"]) => traces.filter(trace => trace.layer === key);
  const years = layer("year"), months = layer("month"), days = layer("day");
  const [main, cross, rising, upper, near, falling] = years;
  // Preserve the print's original paint order, especially at the two horns.
  const ordered = [rising, falling, upper, cross, ...days, ...months, main, near];
  const originals = memory.querySelectorAll<SVGElement>("[data-sun-rails], [data-lunar-rail], [data-orbit-plane] > path");
  const sunrise = night > .5 ? dawn(overlay, width, height) : undefined;
  const ink = channels(etchInk.press[0]);
  const ruleOf = (trace: RingTrace) => {
    const q = trace.layer === "month" ? 1 - months.indexOf(trace) / (months.length - 1)
      : [upper, rising, cross, main, falling, near].indexOf(trace) / (years.length - 1);
    return Math.max(0, Math.round(q * (rules.length - 1)));
  };
  // All thirteen cuts keep a common curvature as their spacing increases.
  // Relax the upper horn first, underneath the rising dial. The broad nearest
  // cut is the last one to straighten. Year rails converge on the same fan.
  const contour = months.slice().reverse().map(edge => edge.points.map(moon.place));
  const portrait = clamp((1.22 - width / height) / .64);
  const tracks = ordered.map(trace => {
    const isSun = trace.layer === "day";
    const isMoon = trace.layer === "month";
    const plane = isMoon ? moon : isSun ? dial.day :
      frameProjection((point, layer) => ring.project(point, layer, years.indexOf(trace)), "year", bounds);
    const source = trace.points.map(plane.place);
    const slot = ruleOf(trace);
    const {x1, x2, y} = rules[slot];
    const lane = rules.length > 1 ? slot / (rules.length - 1) : .5;
    const fraction = isMoon ? 1 - months.indexOf(trace) / (months.length - 1) : lane;
    const rim = register[days.indexOf(trace)];
    const carry = rim && dial.carry(trace, rim);
    const node = document.createElementNS(svgNS, "path");
    node.dataset.layer = trace.layer;
    node.dataset.rule = isSun ? "dial" : String(slot);
    overlay.append(node);

    const dayInk = channels(etchInk[trace.ink][0]);
    const nightInk = channels(isMoon && trace.ink === "brass" ? "#ffefc9" : etchInk[trace.ink][1]);
    const initial = dayInk.map((value, j) => mix(value, nightInk[j], night));
    const gilded = trace.ink === "brass" || trace.ink === "light";
    const middle = channels(gilded ? "#ad7f41" : "#334d54");
    const final = isSun ? channels("#374d54") : ink;
    const crossing = sunrise?.stroke(initial, middle);
    const weight = trace.weight * plane.scale;
    const opacity = trace.opacity * (isSun ? 1 - .28 * night : 1);
    const lead = isMoon && (trace === months[0] || trace === months.at(-1));
    const pressure = lead || trace === main || trace === near ? 1.42 : .94;
    const sharing = ordered.filter(other => other.layer !== "day" && ruleOf(other) === slot).length;
    const finalOpacity = rim?.opacity ?? (1 - .65 ** (1 / sharing));
    const finish = isSun ? .66 : .588 + .202 * fraction;
    const cut = contour[Math.round(fraction * (contour.length - 1))];
    const samples = source.map(([x0, y0], j) => {
      const q = j / (source.length - 1);
      const target = mix(x1, x2, q);
      const [cx, cy] = cut[j];
      const start = etching + .03 * fraction;
      const lag = .092 * (1 - q);
      const horn = q * q * q;
      return { x0, y0, target, q, cx, cy, start, lag, horn };
    });
    function flatten(t: number) {
      const grip = ease(.175, .513, t) * (1 - ease(.464, finish, t));
      const join = isMoon ? 1 : ease(etching, .479 + fraction * .034, t);
      const relax = ease(.18, .393, t) * (1 - ease(.334, finish, t));
      const swing = ease(etching + .035 * fraction, .552 + .09 * fraction, t);
      const push = ease(.186, .41, t) * (1 - ease(.41, finish, t));
      return samples.map(({x0, y0, target, q, cx, cy, start, lag, horn}): Point => {
        const pull = ease(start + .012 + .045 * (1-q), finish, t);
        const unroll = ease(start + lag, finish, t);
        const bow = 4 * unroll * (1 - unroll);
        const arc = Math.sin(q * Math.PI) * (.108 * (fraction - .625) - .038);
        const x = mix(cx, target, pull) - width * .374 * (swing - pull) * q * (1 - portrait);
        const v = mix(cy, y, unroll) + height * (bow * arc +
          (.30 - .14 * portrait) * relax * horn - .055 * push * (1 - q) ** 2);
        // Keep a sliver of paper between the annual rail and its adjacent
        // lunar cut until they meet on the actual typeset baseline.
        const between = isMoon ? 0 : height * .012 * grip;
        return [mix(x0, x, join), mix(y0, v, join) - between];
      });
    }
    return (t: number, pose: ReturnType<typeof dial.pose>, registration: ReturnType<typeof registrationAt>) => {
      const open = ease(etching, .353, t);
      const close = ease(finish - .187, finish, t);
      const color = initial.map((value, j) => Math.round(mix(mix(value,middle[j],open),final[j],close)));
      const density = mix(opacity, isSun ? .82 : lead || trace === main ? .92 : isMoon ? .64 : .43, open);
      const strength = mix(density, finalOpacity, close) * (1 - (isSun ? registration.dial : registration.rules));
      const points = carry ? carry(pose,t) : flatten(t);
      node.setAttribute("d", path(points));
      node.setAttribute("stroke", crossing && t < paper ? crossing : `rgb(${color.join(" ")})`);
      node.setAttribute("stroke-width", String(mix(mix(weight, pressure, open), rim?.width ?? 1, close)));
      node.setAttribute("stroke-opacity", String(strength));
    };
  });
  const marks = transferMarks(memory, host, overlay, dial, register[0], bounds);
  return {
    draw(t: number) {
      const pose = dial.pose(t);
      if (t < etching) return;
      const registration = registrationAt(t);
      if (registration.rules === 1) return overlay.remove();
      if (!overlay.isConnected) {
        originals.forEach(node => { node.style.visibility = "hidden"; });
        host.append(overlay);
      }
      if (sunrise && t < paper) sunrise.move(memory, t);
      else memory.style.opacity = String(1 - ease(.29, paper, t));
      for (const track of tracks) track(t, pose, registration);
      marks?.move(t, pose);
    },
    remove() {
      overlay.remove();
      marks?.restore();
      dial.restore();
      originals.forEach(node => node.style.removeProperty("visibility"));
    },
  };
}

export function animateUnfold(options: UnfoldOptions) {
  const {host, memory, ring, lines, signal, short, reduced, paint} = options;
  if (signal.aborted) return Promise.resolve();
  const bounds = host.getBoundingClientRect();
  const rules = lines.filter(({x1, x2, y}) => x2 > x1 && [x1, x2, y].every(Number.isFinite))
    .map(({x1, x2, y}) => ({x1: x1 - bounds.left, x2: x2 - bounds.left, y: y - bounds.top}));
  const duration = short ? 6250 : 7600;
  const exposed = options.exposure ?? 1;
  const ready = memory.dataset.timeReady === "true";
  let strokes: ReturnType<typeof unbind> | undefined;
  let request = 0;
  let start: number | undefined;
  let suspended = false;
  let closed = false;
  return new Promise<void>((resolve, reject) => {
    function cleanup() {
      closed = true;
      cancelAnimationFrame(request);
      window.removeEventListener("resize", finish);
      signal.removeEventListener("abort", cancel);
      strokes?.remove();
      memory.style.removeProperty("mask-image");
      if (!suspended) ring.suspend();
      suspended = true;
    }
    function cancel() {
      cleanup();
      resolve();
    }
    function finish() {
      if (closed) return;
      cleanup();
      memory.style.opacity = "0";
      try {
        paint(1);
        resolve();
      } catch (error) {
        reject(error);
      }
    }
    function step(stamp: number) {
      try {
        start ??= stamp;
        const t = (stamp - start) / duration;
        if (t >= 1 || reduced()) return finish();
        if (!strokes) {
          const night = parseFloat(getComputedStyle(memory).getPropertyValue("--time-night")) / 100 || 0;
          strokes = unbind(options, bounds, rules, night);
        }
        if (!suspended && t < paper) {
          ring.setFormation(1, ready, {
            print: exposed * (1 - ease(0, etching, t)),
            solar: exposed * (1 - ease(.056, .565, t)),
          });
        } else if (!suspended) {
          memory.style.opacity = "0";
          memory.style.removeProperty("mask-image");
          ring.suspend();
          suspended = true;
        }
        strokes.draw(t);
        paint(t);
        if (!closed) request = requestAnimationFrame(step);
      } catch (error) {
        cleanup();
        reject(error);
      }
    }
    if (reduced() || !rules.length || !bounds.width || !bounds.height) return finish();
    ring.pauseForUnfold();
    signal.addEventListener("abort", cancel, {once:true});
    window.addEventListener("resize", finish);
    request = requestAnimationFrame(step);
  });
}
