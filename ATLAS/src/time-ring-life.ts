import type { Point } from "./time-ring-art";
import { makePigeon, type PigeonVisit } from "./time-ring-pigeon";
import { makeMeteors } from "./time-ring-meteor";

type Bounds = { width: number; height: number };
type ChartStar = { point: Point; track?: readonly [Point, Point] };
type PointerSample = { x: number; y: number; speed: number };
type EventKind = PigeonVisit | "star" | "constellation" | "recalibration";

interface RingLifeCallbacks {
  bounds(): Bounds;
  perch(progress: number): { point: Point; tangent: Point };
  orbit(progress: number): Point;
  passingStar(point?: Point): Point | undefined;
  distantFlight?(): SVGGElement | null;
  star(): ChartStar;
  constellation(): readonly Point[];
  setRecalibration(amount: number): void;
  setStarReleased(released: boolean, displacement?: Point): void;
  reduced?(): boolean;
}

interface EventEffect {
  paint(elapsed: number, pointer?: PointerSample): boolean;
  depart(elapsed: number): void;
  remove(): void;
}

interface Visit {
  kind: EventKind;
  startedAt: number;
  effect: EventEffect;
  group: SVGGElement;
  departAt?: number;
  departing?: boolean;
}

const svgNS = "http://www.w3.org/2000/svg";
const seenInPage = new Set<EventKind>();
const metal = "var(--time-life-metal, #a18b64)";
const birdVisits: readonly PigeonVisit[] = ["perch", "pass", "peek"];
const kinds: readonly EventKind[] = [...birdVisits, "star", "constellation", "recalibration"];
const isBird = (kind: EventKind): kind is PigeonVisit => kind === "perch" || kind === "pass" || kind === "peek";
const restAfterEvent = 38_000;
const yieldDuration = 280;

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string>) {
  const element = document.createElementNS(svgNS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

function wasSeen(kind: EventKind) {
  try {
    return seenInPage.has(kind) || sessionStorage.getItem(`atlas.ring-visit.${kind}`) === "1";
  } catch {
    return seenInPage.has(kind);
  }
}

function markSeen(kind: EventKind) {
  seenInPage.add(kind);
  try {
    sessionStorage.setItem(`atlas.ring-visit.${kind}`, "1");
  } catch {
    // The mounted page still remembers the event when storage is disabled.
  }
}

const randomBetween = (start: number, end: number) => start + Math.random() * (end - start);
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const at = ([x, y]: Point) => `${x.toFixed(2)} ${y.toFixed(2)}`;

function smooth(from: number, to: number, value: number) {
  const fraction = clamp((value - from) / (to - from));
  return fraction * fraction * (3 - 2 * fraction);
}

function within([x, y]: Point, { width, height }: Bounds, margin = 14) {
  return x >= margin && x <= width - margin && y >= margin && y <= height - margin;
}

function roomInDirection(position: number, direction: number, extent: number) {
  if (direction === 0) return Infinity;
  const edge = direction > 0 ? extent - 13 : 13;
  return (edge - position) / direction;
}

function driftingStar(callbacks: RingLifeCallbacks): EventEffect | undefined {
  const star = callbacks.star();
  const { width, height } = callbacks.bounds();
  if (!within(star.point, { width, height })) return;
  const [x, y] = star.point;
  const radialLength = Math.hypot(x - width / 2, y - height / 2);
  if (radialLength < 12) return;
  const normal: Point = [(x - width / 2) / radialLength, (y - height / 2) / radialLength];
  const edgeRoom = Math.min(roomInDirection(x, normal[0], width), roomInDirection(y, normal[1], height));
  const reach = Math.min(edgeRoom, Math.max(24, Math.min(73, Math.min(width, height) * .095)));
  if (reach < 14) return;

  const duration = 7_000;
  let interrupted: number | undefined;
  let displacement: Point = [0, 0];
  let interruptedAt: Point = [0, 0];
  callbacks.setStarReleased(true);

  return {
    paint(elapsed) {
      if (elapsed >= duration || (interrupted !== undefined && elapsed >= interrupted + yieldDuration)) return false;
      if (interrupted !== undefined) {
        const remaining = 1 - smooth(interrupted, interrupted + yieldDuration, elapsed);
        callbacks.setStarReleased(true, [interruptedAt[0] * remaining, interruptedAt[1] * remaining]);
        return true;
      }
      const progress = elapsed / duration;
      const excursion = smooth(0, .51, progress) * (1 - smooth(.56, 1, progress));
      const sway = Math.sin(progress * Math.PI * 2.4) * reach * .19 * excursion;
      const currentStar = callbacks.star();
      const [nx, ny] = normal;
      let tangent: Point = [-ny, nx];
      if (currentStar.track) {
        const [before, after] = currentStar.track;
        const span = distance(before, after);
        if (span > .5) tangent = [(after[0] - before[0]) / span, (after[1] - before[1]) / span];
      }
      displacement = [nx * reach * excursion + tangent[0] * sway, ny * reach * excursion + tangent[1] * sway];
      callbacks.setStarReleased(true, displacement);
      return true;
    },
    depart(elapsed) {
      interrupted = elapsed;
      interruptedAt = displacement;
    },
    remove() { callbacks.setStarReleased(false); },
  };
}

function constellationIndices(positions: readonly Point[], bounds: Bounds) {
  const visible = positions.map((point, index) => ({ index, point })).filter(({ point }) => within(point, bounds));
  const minimum = Math.max(20, Math.min(bounds.width, bounds.height) * .052);
  const maximum = Math.hypot(bounds.width, bounds.height) * .44;
  let best: readonly [number, number, number] | undefined;
  let shortest = Infinity;
  for (const middle of visible) {
    const neighbours = visible.filter(node => node !== middle).map(node => ({ ...node, distance: distance(node.point, middle.point) }))
      .filter(node => node.distance >= minimum && node.distance <= maximum).sort((a, b) => a.distance - b.distance);
    if (neighbours.length < 2) continue;
    const [first, last] = neighbours;
    const span = distance(first.point, last.point);
    const length = first.distance + last.distance;
    const [x, y] = middle.point;
    const area = Math.abs((first.point[0] - x) * (last.point[1] - y) - (first.point[1] - y) * (last.point[0] - x));
    // On the oversized rail a long chord has a very shallow angle. Measure
    // its actual separation in screen pixels so the thread remains visible.
    const altitude = area / Math.max(span, first.distance, last.distance);
    if (span < minimum || altitude < 5 || length >= shortest) continue;
    shortest = length;
    best = [first.index, middle.index, last.index];
  }
  return best;
}

function tracingConstellation(group: SVGGElement, callbacks: RingLifeCallbacks): EventEffect | undefined {
  const indices = constellationIndices(callbacks.constellation(), callbacks.bounds());
  if (!indices) return;
  const thread = svg("path", { fill: "none", stroke: metal, "stroke-width": ".85", "stroke-linecap": "round",
    "stroke-linejoin": "round", pathLength: "1", "stroke-dasharray": "1", "stroke-dashoffset": "1" });
  const rings = indices.map(() => svg("circle", { r: "3.4", fill: "none", stroke: metal, "stroke-width": ".75" }));
  group.setAttribute("opacity", "0");
  group.append(thread, ...rings);
  const duration = 7_400;
  let interrupted: number | undefined;

  return {
    paint(elapsed) {
      if (elapsed >= duration || (interrupted !== undefined && elapsed >= interrupted + yieldDuration)) return false;
      const positions = callbacks.constellation();
      const points = indices.map(index => positions[index]);
      if (points.some(point => !point)) return false;
      thread.setAttribute("d", `M${points.map(at).join("L")}`);
      const drawn = smooth(360, 2_650, elapsed);
      thread.setAttribute("stroke-dashoffset", String(1 - drawn));
      for (const [index, ring] of rings.entries()) {
        ring.setAttribute("transform", `translate(${at(points[index])})`);
        ring.setAttribute("opacity", String(smooth(index * 620, 550 + index * 620, elapsed)));
      }
      const fade = interrupted === undefined ? 1 : 1 - smooth(interrupted, interrupted + yieldDuration, elapsed);
      const inkAmount = smooth(0, 720, elapsed) * (1 - smooth(4_650, duration, elapsed));
      group.setAttribute("opacity", String(.72 * inkAmount * fade));
      return true;
    },
    depart(elapsed) { interrupted = elapsed; },
    remove() {},
  };
}

function resettingGears(callbacks: RingLifeCallbacks): EventEffect {
  const duration = 6_300;
  let interrupted: number | undefined;
  let stoppedAt = 0;
  let amount = 0;
  return {
    paint(elapsed) {
      if (elapsed >= duration || (interrupted !== undefined && elapsed >= interrupted + yieldDuration)) return false;
      const settle = Math.max(0, (elapsed - 2_420) / 1_000);
      const swing = Math.cos(5.2 * settle);
      amount = interrupted === undefined
        ? smooth(0, 2_350, elapsed) * (1 - smooth(5_300, duration, elapsed))
          * Math.exp(-1.3 * settle) * (swing < 0 ? swing * .32 : swing)
        : stoppedAt * (1 - smooth(interrupted, interrupted + yieldDuration, elapsed));
      callbacks.setRecalibration(amount);
      return true;
    },
    depart(elapsed) {
      interrupted = elapsed;
      stoppedAt = amount;
    },
    remove() { callbacks.setRecalibration(0); },
  };
}

export function mountRingLife(host: SVGGElement, callbacks: RingLifeCallbacks) {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const meteors = makeMeteors();
  // Space the glimpses apart, with the longer visit usually coming first.
  const roll = Math.random();
  const first: PigeonVisit = roll < .65 ? "perch" : roll < .85 ? "pass" : "peek";
  const others = birdVisits.filter(kind => kind !== first);
  if (first === "perch" && Math.random() < .5) others.reverse();
  const unseen = [first, ...others].filter(kind => !wasSeen(kind));
  const delays: Record<EventKind, number> = {
    perch: Infinity, pass: Infinity, peek: Infinity,
    star: randomBetween(71_000, 107_000),
    constellation: randomBetween(103_000, 147_000),
    recalibration: randomBetween(147_000, 195_000),
  };
  const arrivals = [randomBetween(30_000, 63_000), randomBetween(110_000, 156_000), randomBetween(196_000, 265_000)];
  unseen.forEach((kind, index) => { delays[kind] = arrivals[index]; });
  const chances: Record<EventKind, number> = { perch: 1, pass: 1, peek: 1, star: .62, constellation: .52, recalibration: .45 };
  const retryAt: Record<EventKind, number> = { perch: 0, pass: 0, peek: 0, star: 0, constellation: 0, recalibration: 0 };
  let active = false;
  let available = false;
  let interacting = false;
  let disposed = false;
  let idleSince = 0;
  let nextAfter = 0;
  let waitTimer = 0;
  let animation = 0;
  let visit: Visit | undefined;
  let pointer: (PointerSample & { time: number }) | undefined;

  function clearWait() {
    window.clearTimeout(waitTimer);
    waitTimer = 0;
  }

  function stopVisit() {
    cancelAnimationFrame(animation);
    animation = 0;
    const old = visit;
    visit = undefined;
    pointer = undefined;
    if (!old) return;
    old.effect.remove();
    old.group.remove();
    nextAfter = performance.now() + restAfterEvent;
  }

  function nextDeadline(kind: EventKind) {
    return Math.max(idleSince + delays[kind], nextAfter, retryAt[kind]);
  }

  function schedule() {
    clearWait();
    if (!available || interacting || visit) return;
    const deadlines = kinds.filter(kind => !wasSeen(kind)).map(nextDeadline);
    if (deadlines.length) waitTimer = window.setTimeout(startDueEvent, Math.max(0, Math.min(...deadlines) - performance.now()));
  }

  function paint(now: number) {
    animation = 0;
    if (!visit) return;
    if (callbacks.reduced?.()) {
      syncAvailability();
      return;
    }
    if (visit.departAt !== undefined && now >= visit.departAt) depart(visit, now);
    const nearPointer = pointer && now - pointer.time > 90 ? { ...pointer, speed: 0 } : pointer;
    if (visit.effect.paint(now - visit.startedAt, nearPointer)) animation = requestAnimationFrame(paint);
    else {
      stopVisit();
      schedule();
    }
  }

  function createEffect(kind: EventKind, group: SVGGElement): EventEffect | undefined {
    switch (kind) {
      case "pass":
      case "peek":
      case "perch":
        if (kind === "perch" && !within(callbacks.perch(.55).point, callbacks.bounds(), 20)) return;
        return makePigeon(group, callbacks, {
          visit: kind, feather: Math.random() < .16, peck: Math.random() < .48,
          skittish: Math.random() > .68, fromLeft: Math.random() < .5,
        });
      case "star": return driftingStar(callbacks);
      case "constellation": return tracingConstellation(group, callbacks);
      case "recalibration": return resettingGears(callbacks);
    }
  }

  function startDueEvent() {
    waitTimer = 0;
    if (!available || interacting || visit) return;
    if (callbacks.reduced?.()) {
      syncAvailability();
      return;
    }
    const now = performance.now();
    for (const kind of kinds) {
      if (wasSeen(kind) || nextDeadline(kind) > now) continue;
      retryAt[kind] = now + randomBetween(22_000, 40_000);
      if (Math.random() >= chances[kind]) continue;
      const group = svg("g", { "data-ring-event": isBird(kind) ? "pigeon" : kind, "pointer-events": "none" });
      // The crossing in the distance belongs behind the solid sun and moon.
      const plane = kind === "pass" ? callbacks.distantFlight?.() : null;
      (plane ?? host).append(group);
      const effect = createEffect(kind, group);
      if (!effect) {
        group.remove();
        continue;
      }
      markSeen(kind);
      visit = { kind, startedAt: now, effect, group };
      animation = requestAnimationFrame(paint);
      return;
    }
    schedule();
  }

  function syncAvailability() {
    const canPlay = !disposed && active && !document.hidden && !motion.matches && !callbacks.reduced?.();
    if (available === canPlay) return;
    available = canPlay;
    if (available) {
      idleSince = performance.now();
      schedule();
    } else {
      clearWait();
      stopVisit();
      meteors.clear();
    }
  }

  function trackPointer(event: PointerEvent) {
    if (!visit || !isBird(visit.kind) || event.pointerType === "touch") return;
    const surface = host.ownerSVGElement;
    if (!surface) return;
    const { left, top } = surface.getBoundingClientRect();
    const x = event.clientX - left;
    const y = event.clientY - top;
    const now = performance.now();
    // Pigeon flight uses screen-space speed in CSS pixels per millisecond.
    const speed = pointer ? Math.hypot(x - pointer.x, y - pointer.y) / Math.max(8, now - pointer.time) : 0;
    pointer = { x, y, speed, time: now };
  }

  function clearPointer(event: PointerEvent) {
    if (event.relatedTarget === null) pointer = undefined;
  }

  function depart(visit: Visit, now: number) {
    visit.departAt = undefined;
    if (visit.departing) return;
    visit.departing = true;
    visit.effect.depart(now - visit.startedAt);
  }

  document.addEventListener("visibilitychange", syncAvailability);
  motion.addEventListener("change", syncAvailability);
  window.addEventListener("pointermove", trackPointer, { passive: true });
  window.addEventListener("pointerout", clearPointer, { passive: true });

  return {
    advance(dt: number, sky: SVGGElement) {
      if (available) meteors.advance(dt, interacting || !!visit, sky, callbacks.bounds);
    },
    setActive(value: boolean) {
      active = value;
      if (!active) interacting = false;
      syncAvailability();
    },
    setInteracting(value: boolean, allowPerchToFollow = false) {
      const now = performance.now();
      if (interacting !== value) {
        interacting = value;
        idleSince = now;
      }
      if (value) {
        clearWait();
        if (!visit || visit.departing) return;
        if (visit.kind === "perch" && allowPerchToFollow) visit.departAt ??= now + 650;
        else depart(visit, now);
      } else {
        if (visit) visit.departAt = undefined;
        schedule();
      }
    },
    dispose() {
      disposed = true;
      syncAvailability();
      document.removeEventListener("visibilitychange", syncAvailability);
      motion.removeEventListener("change", syncAvailability);
      window.removeEventListener("pointermove", trackPointer);
      window.removeEventListener("pointerout", clearPointer);
    },
  };
}
