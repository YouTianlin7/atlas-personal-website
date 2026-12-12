import { clamp, degrees, mix, series } from "./time-ring-geometry";
import { noise } from "./time-ring-bodies";

const random = (lo: number, hi: number) => mix(lo, hi, Math.random());
const smooth = (t: number) => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};
type Bounds = { width: number; height: number };
let nextId = 0;

// A shower shares a radiant. Space the tracks at x = 61% and vary their
// inclinations just enough that they never cross within the frame.
function shower({ width, height }: Bounds) {
  const roll = Math.random();
  const rand = noise(Math.floor(Math.random() * 0xffffffff));
  const between = (lo: number, hi: number) => mix(lo, hi, rand());
  const take = (a: number[]) => a.splice(Math.floor(rand() * a.length), 1)[0];
  const portrait = width < height;
  const sign = rand() < .72 ? -1 : 1;
  const slope = between(.5, portrait ? .72 : .91);
  const depths = roll < .08 ? [.14, .53, .9] : roll < .3 ? [.26, .86] : [between(.24, .91)];
  const lanes = depths.length === 3 ? [.22, .33, .455] : depths.length === 2 ? [.24, .396] : [between(.22, .39)];
  let delay = 0;
  let gap = 0;
  return series(depths.length, () => {
    const near = take(depths) + between(-.09, .09);
    const y = take(lanes) + between(-.019, .019);
    const pitch = slope + between(-.035, .035);
    const run = (portrait ? 1.34 : 1) * (.19 + .245 * near + between(-.03, .03));
    // Keep the moment of ignition clear of the date and pendant.
    const rightEdge = Math.max(portrait ? .72 : .742, .61 + (y - .16) / pitch);
    const start = sign < 0
      ? between(.688, Math.min(.87, rightEdge))
      : Math.max(.61 - (y - .038) / pitch, between(portrait ? .413 : .32, .488));
    const end = clamp(start + sign * run, .12, .95);
    const dx = (end - start) * width;
    const dy = (end - start) * sign * pitch * height;
    const duration = 1.64 - .83 * near + between(-.12, .12);
    const plan = {
      delay, near, duration,
      x: width * start, y: height * (y + sign * pitch * (start - .61)),
      span: Math.hypot(dx, dy), tilt: Math.atan2(dy, dx) * degrees,
      scale: clamp(Math.min(width / 1050, height / 730), .82, 1.35) * (.68 + .73 * near),
      intensity: .58 + .36 * near + between(-.05, .06),
      persistence: .26 + .36 * near + between(-.058, .058),
      seed: Math.floor(rand() * 0xffffffff),
    };
    // Offset successive ignitions. A third streak can answer a close pair
    // after a longer breath, or catch the second just before it burns out.
    gap = gap === 0 ? between(.46, 1.17) : gap < .81 ? between(.99, 1.46) : between(.42, .68);
    delay += gap;
    return plan;
  });
}

function shootingStar(host: SVGGElement, plan: ReturnType<typeof shower>[number]) {
  const { x, y, tilt, near, span, scale, duration, persistence, intensity } = plan;
  const rand = noise(plan.seed);
  const id = `time-meteor-${++nextId}`;
  const cool = near < .37;
  const light = cool ? "#dce9ec" : "#f7cf82";
  const core = cool ? "#f8ffff" : "#fffbe3";
  const count = Math.round(3 + 11 * near);
  const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
  group.setAttribute("data-meteor", "");
  group.setAttribute("transform", `translate(${x} ${y}) rotate(${tilt})`);
  group.setAttribute("color", cool ? "var(--time-etch-press)" : "var(--time-etch-brass)");
  group.innerHTML = `
    <defs>
      <linearGradient id="${id}-train">
        <stop stop-color="currentColor" stop-opacity="0"/>
        <stop offset=".42" stop-color="currentColor" stop-opacity=".36"/>
        <stop offset=".91" stop-color="currentColor"/>
        <stop offset="1" stop-color="${light}"/>
      </linearGradient>
      <radialGradient id="${id}-air">
        <stop stop-color="currentColor" stop-opacity=".59"/>
        <stop offset=".36" stop-color="currentColor" stop-opacity=".2"/>
        <stop offset="1" stop-color="currentColor" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${id}-fire">
        <stop stop-color="${core}"/>
        <stop offset=".19" stop-color="${light}" stop-opacity=".71"/>
        <stop offset=".51" stop-color="${light}" stop-opacity=".19"/>
        <stop offset="1" stop-color="${light}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <g data-trail>
      <ellipse cx="67" rx="33" ry="3.3" fill="url(#${id}-air)" opacity=".56"/>
      <path d="M0 0 Q68 -.34 100 -1.05 L100 1.05 Q68 .34 0 0Z" fill="url(#${id}-train)"/>
      <path d="M55 0 L100 -.45 V.45Z" fill="${core}" opacity=".94"/>
    </g>
    <g data-embers fill="currentColor">${series(count, () => '<circle/>').join("")}</g>
    <g data-fire>
      <ellipse cx="-3.6" rx="13" ry="5.6" fill="url(#${id}-air)"/>
      <circle r="14" fill="url(#${id}-fire)"/>
      <ellipse cx="-9.2" rx="18" ry="3.5" fill="url(#${id}-fire)"/>
      <ellipse cx="-.84" rx="2.64" ry="1.52" fill="${core}"/>
    </g>`;
  host.append(group);
  const trail = group.querySelector("[data-trail]")!;
  const head = group.querySelector("[data-fire]")!;
  const drag = .08 + .15 * rand();
  const peak = .43 + .26 * rand();
  const travel = (t: number) => span * clamp(t) * (1 + drag * (1 - clamp(t)));
  // A grain is shed at one point on the pass, then drifts and cools in place.
  const grains = Array.from(group.querySelectorAll("[data-embers] circle"), node => {
    const birth = .16 + .71 * rand();
    const spread = (rand() - .5) * 15 * scale;
    const life = .29 + .32 * near + .48 * rand();
    node.setAttribute("r", String(scale * (.27 + .48 * rand())));
    node.setAttribute("cx", String(travel(birth)));
    return {node, birth, spread, life};
  });
  const end = Math.max(duration * (1 + persistence), ...grains.map(g => g.birth * duration + g.life));
  let age = 0;
  let yieldTime = 0;
  return {
    remove: () => group.remove(),
    tick(dt: number, interrupt: boolean) {
      age += dt;
      if (interrupt || yieldTime) yieldTime += dt;
      if (age >= end || yieldTime >= .28) return false;
      const t = age / duration;
      const at = travel(t);
      const tail = travel(t - persistence);
      const flare = Math.exp(-(((t - peak) / .145) ** 2));
      const glow = smooth(t / .23) * (1 - smooth((t - .68) / .32));
      const wake = smooth(t / .3) * (1 - smooth((t - .56) / (.44 + persistence * .37)));
      group.setAttribute("opacity", String(intensity * (1 - smooth(yieldTime / .28))));
      trail.setAttribute("transform", `translate(${tail} 0) scale(${(at - tail) / 100} ${scale})`);
      trail.setAttribute("opacity", String(wake));
      head.setAttribute("transform", `translate(${at} 0) scale(${scale * (.72 + .26 * glow + .21 * flare)})`);
      head.setAttribute("opacity", String(glow * (.78 + .22 * flare)));
      for (const {node, birth, spread, life} of grains) {
        const q = (age - birth * duration) / life;
        node.setAttribute("cy", String(spread * smooth(q) + 1.2 * clamp(q)));
        node.setAttribute("opacity", String(.81 * smooth(q * 7) * (1 - smooth(q))));
      }
      return true;
    },
  };
}

// Use the existing ambient clock. Sleeping tabs and reduced motion have
// no meteor timer or independent animation frame to cancel.
export function makeMeteors() {
  let wait = random(6.5, 12.5);
  let pending: ReturnType<typeof shower> = [];
  const active = new Set<ReturnType<typeof shootingStar>>();
  return {
    clear() {
      for (const star of active) star.remove();
      active.clear();
      pending = [];
    },
    advance(dt: number, busy: boolean, sky: SVGGElement, bounds: () => Bounds) {
      if (busy) {
        pending.length = 0;
        wait = Math.max(wait, 4);
      } else {
        wait -= dt;
        if (!active.size && !pending.length && wait <= 0) {
          pending = shower(bounds());
          dt = -wait;
          wait = random(36, 67);
        }
      }
      for (const star of active) {
        if (star.tick(dt, busy)) continue;
        star.remove();
        active.delete(star);
      }
      for (const plan of pending) plan.delay -= dt;
      while (pending.length && pending[0].delay <= 0) {
        const plan = pending.shift()!;
        const star = shootingStar(sky, plan);
        if (star.tick(-plan.delay, false)) active.add(star);
        else star.remove();
      }
    },
  };
}
