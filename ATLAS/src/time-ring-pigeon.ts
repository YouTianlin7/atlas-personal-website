import type { Point } from "./time-ring-art";
import { articulate, pigeonArt, tailAngle, type Plumage } from "./time-ring-pigeon-art";

type Perch = { point: Point; tangent: Point };
type PigeonSpace = {
  bounds(): { width: number; height: number };
  perch(progress: number): Perch;
  orbit(progress: number): Point;
  passingStar(point?: Point): Point | undefined;
};
export type PigeonVisit = "perch" | "peek" | "pass";
type PigeonOptions = {
  visit?: PigeonVisit;
  feather?: boolean;
  peck?: boolean;
  fromLeft?: boolean;
  skittish?: boolean;
};
type Pointer = { x: number; y: number; speed: number };
type Foot = { progress: number; lift: number };
type Pose = Plumage & {
  feet?: readonly [Foot, Foot];
  toes?: readonly [Point, Point];
};

const svgNS = "http://www.w3.org/2000/svg";
const arriveAt = 3380;
const walkAt = 7600;
const leaveAt = 10800;
const exitDuration = 2290;
const featherDuration = 2920;
const TAU = 2 * Math.PI;
const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x));
const mix = (a: number, b: number, q: number) => a + (b - a) * q;
const mixPoint = (a: Point, b: Point, q: number): Point => [mix(a[0], b[0], q), mix(a[1], b[1], q)];
const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1]];
const subtract = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const multiply = (a: Point, factor: number): Point => [a[0] * factor, a[1] * factor];
const length = ([x, y]: Point) => Math.hypot(x, y);
const normalize = (point: Point) => multiply(point, 1 / Math.max(length(point), .001));
const decimal = (n: number) => n.toFixed(2);
const coords = ([x, y]: Point) => `${decimal(x)} ${decimal(y)}`;
const smooth = (from: number, to: number, progress: number) => {
  const x = clamp((progress - from) / (to - from));
  return x * x * (3 - 2 * x);
};

function cubic(a: Point, b: Point, c: Point, d: Point, q: number): Point {
  const near = mixPoint(a, b, q);
  const mid = mixPoint(b, c, q);
  const far = mixPoint(c, d, q);
  return mixPoint(mixPoint(near, mid, q), mixPoint(mid, far, q), q);
}

function footPath(hip: Point, foot: Point, reach: number, slope: number) {
  const ankle = coords([mix(hip[0], foot[0], .48) - 2.2, mix(hip[1], foot[1], .43)]);
  const toe = (x: number, y: number) => coords([foot[0] + x * reach, foot[1] + (y + x * slope) * reach]);
  return `M${coords(hip)}L${ankle}L${coords(foot)}Q${toe(3, -1.2)} ${toe(6, .25)}l.4 .83
    M${coords(foot)}Q${toe(1.8, .7)} ${toe(4, 1.3)}
    M${coords(foot)}Q${toe(-2, -.8)} ${toe(-3.2, .25)}`;
}

function blinkAt(elapsed: number, center: number) {
  return smooth(center - 75, center, elapsed) - smooth(center, center + 112, elapsed);
}

function choosePerch(space: PigeonSpace, width: number, height: number, size: number, facing: number) {
  const samples = [.16, .27, .38, .49, .60, .71, .82];
  let landing = .49;
  let best = Infinity;
  for (const q of samples) {
    const { point, tangent } = space.perch(q);
    const outside = Math.max(0, 42 - point[0], point[0] - width + 42, 68 - point[1], point[1] - height + 48);
    const depth = Math.abs(point[1] - height * .63) / height;
    const slant = Math.abs(normalize(tangent)[1]);
    const star = space.passingStar(point);
    const nearStar = star ? clamp(1 - length(subtract(star, point)) / (size * 5)) : 0;
    const score = outside + 10 * depth + 4 * slant + 23 * Math.max(0, slant - .4) + 6 * Math.abs(q - .5) - 5 * nearStar;
    if (score >= best) continue;
    best = score;
    landing = q;
  }
  const along = subtract(space.perch(landing + .025).point, space.perch(landing - .025).point);
  const direction = along[0] * facing >= 0 ? 1 : -1;
  const lengthPerTurn = Math.max(length(along) / .05, 1);
  const stride = Math.min(.32 * size / lengthPerTurn, .15) * direction;
  const stance = Math.min(.061 * size / lengthPerTurn, .035) * direction;
  return { landing, stride, stance };
}

function ambientFeather(host: SVGGElement) {
  const group = document.createElementNS(svgNS, "g");
  group.dataset.timeFeather = "";
  group.setAttribute("fill", "none");
  group.setAttribute("stroke", "var(--time-pigeon-ink, #53676d)");
  group.setAttribute("stroke-linecap", "round");
  group.setAttribute("stroke-linejoin", "round");
  group.setAttribute("aria-hidden", "true");
  const strokes = [0, -1, 1].map((edge) => {
    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("stroke-width", edge === 0 ? ".79" : ".57");
    group.append(path);
    return { edge, path };
  });
  const barbs = document.createElementNS(svgNS, "path");
  barbs.setAttribute("stroke-width", ".43");
  group.append(barbs);
  host.append(group);
  return { group, strokes, barbs };
}

function glimpse(host: SVGGElement, space: PigeonSpace, kind: "peek" | "pass", facing: number, size: number) {
  const art = pigeonArt(host);
  art.animal.dataset.pigeonStage = kind;
  const { width, height } = space.bounds();
  const edge = facing > 0 ? 0 : 1;
  const duration = clamp(2400 + width * 2.45, 3600, 7900);
  let interrupted: number | undefined;
  let attention = 0;
  let last = 0;

  function peek(elapsed: number, pointer?: Pointer) {
    const hide = 1 - smooth(3900, 4600, elapsed);
    const retreat = interrupted === undefined ? 1 : 1 - smooth(interrupted, interrupted + 390, elapsed);
    const open = smooth(0, 720, elapsed) * hide * retreat;
    if (elapsed >= 4600 || !retreat) return false;
    const scale = clamp(Math.min(width * .00182, height * .0035), 1.58, 2.9);
    const rail = space.orbit(edge);
    const y = clamp(rail[1] + scale * 42, height * .29, height * .78);
    const eye: Point = [edge * width + facing * 10 * scale, y - 10 * scale];
    const target = pointer && length(subtract([pointer.x, pointer.y], eye)) < 97 * scale
      ? [pointer.x, pointer.y] as const : space.passingStar(eye);
    const tilt = target ? clamp((target[1] - eye[1]) / (60 * scale), -1, 1) : 0;
    attention = mix(attention, tilt, 1 - Math.exp(-(elapsed - last) / 180));
    last = elapsed;
    const lean = smooth(1050, 1480, elapsed) - smooth(3130, 3550, elapsed);
    const cock = smooth(1750, 2080, elapsed) - smooth(2450, 2760, elapsed);
    // Clip the breast and wings beyond the window even at full extension.
    articulate(art, {
      point: [edge * width - facing * scale * mix(84, 45 - lean, open), y + scale * (24 - 4 * lean)],
      pitch: 24 + 3 * cock, wing: 0, flap: 0, reach: 0,
      turn: 9 + lean * 2.8,
      nod: -25 + 8 * cock + 8 * attention + 1.55 * Math.sin(elapsed / 382),
      yaw: 1 - .16 * cock,
      blink: blinkAt(elapsed, 945) + blinkAt(elapsed, 2950),
    }, scale, facing);
    return true;
  }

  function pass(elapsed: number) {
    const yieldTime = Math.max(0, elapsed - (interrupted ?? elapsed));
    const q = (elapsed + 1.35 * yieldTime * smooth(0, 650, yieldTime)) / duration;
    if (q >= 1) return false;
    const margin = size / width;
    const progress = edge + facing * mix(-margin, 1 + margin, q);
    const track = space.orbit(progress);
    const tangent = subtract(space.orbit(progress + .005), space.orbit(progress - .005));
    const glide = smooth(.21, .35, q) - smooth(.57, .70, q);
    const beat = TAU * elapsed * .0037;
    const flap = mix(Math.sin(beat), .25, glide);
    const pitch = clamp(Math.atan2(tangent[1], tangent[0]) * facing * 34, -22, 22);
    const arch = Math.sin(q * Math.PI);
    const scale = (size / 88) * (.49 + .19 * arch);
    const lift = (.11 - .035 * flap) * size + height * .061 * arch;
    articulate(art, {
      point: [track[0], track[1] - lift], pitch, wing: 1, flap, sweep: Math.cos(beat) * (1 - glide),
      reach: 0, turn: 0, nod: -pitch * .63,
    }, scale, facing);
    art.animal.setAttribute("opacity", decimal(.68 + .18 * arch));
    return true;
  }

  return {
    paint: kind === "peek" ? peek : pass,
    depart(elapsed: number) { interrupted ??= elapsed; },
    remove() { art.animal.remove(); },
  };
}

export function makePigeon(host: SVGGElement, space: PigeonSpace, options: PigeonOptions = {}) {
  const { width, height } = space.bounds();
  const facing = options.fromLeft === false ? -1 : 1;
  const size = clamp(width * .058, 46, 94);
  const visit = options.visit ?? "perch";
  host.dataset.pigeonVisit = visit;
  if (visit !== "perch") return glimpse(host, space, visit, facing, size);
  const scale = size / 88;
  const { landing, stride, stance } = choosePerch(space, width, height, size, facing);
  const edge = facing > 0 ? -size / width : 1 + size / width;
  const wake = document.createElementNS(svgNS, "path");
  wake.setAttribute("fill", "none");
  wake.setAttribute("stroke", "var(--time-pigeon-ink, #53676d)");
  wake.setAttribute("stroke-width", ".65");
  wake.setAttribute("stroke-linecap", "round");
  wake.setAttribute("aria-hidden", "true");
  host.append(wake);
  const art = pigeonArt(host);
  art.animal.style.visibility = "hidden";
  let prior: { elapsed: number; pose: Pose; velocity: Point } | undefined;
  let departure: { at: number; pose: Pose; velocity: Point } | undefined;
  let feather: ReturnType<typeof ambientFeather> | undefined;
  let featherOrigin: Point | undefined;
  let featherTarget = 0;
  let headTilt = 0;
  let headYaw = 1;
  let starSample: { at: number; point: Point; distance: number } | undefined;
  let removed = false;

  function stancePitch(tangent: Point) {
    // Let the tail clear the high side when the moon rises steeply on phones.
    const slope = normalize(tangent)[1] * facing;
    return clamp(slope * (slope > 0 ? 45 : 16), -12, 27);
  }

  function arrival(elapsed: number): Pose {
    const { point: target, tangent } = space.perch(landing);
    const q = clamp(elapsed / arriveAt);
    // Trace the same distant orbit the stars use. Ease out of it and let both
    // components of velocity fall to zero at the exact moving lunar contact.
    const pointAt = (t: number) => {
      const progress = mix(edge, target[0] / width, 1 - (1 - t) ** 1.65);
      const [x, y] = space.orbit(progress);
      const glide = smooth(.28, 1, t);
      const heightAboveRail = size * (.38 + .93 * Math.sin(Math.PI * glide));
      return [mix(x, progress * width, glide), mix(y - heightAboveRail, target[1], glide)] as const;
    };
    const ground = pointAt(q);
    const look = subtract(pointAt(Math.min(1, q + .01)), pointAt(Math.max(0, q - .01)));
    const settle = smooth(.79, 1, q);
    const glide = smooth(.21, .33, q) - smooth(.50, .61, q);
    const beat = elapsed * .00355 * TAU + .32;
    const flare = smooth(.71, .81, q);
    const flap = mix(mix(Math.sin(beat), .25, glide), .89, flare);
    const pitch = mix(clamp(Math.atan2(look[1], Math.abs(look[0]) + .01) * 28, -15, 15), -14, flare);
    return {
      point: add(ground, [0, flap * size * .032 * (1 - flare)]),
      pitch: mix(pitch, stancePitch(tangent), settle),
      wing: 1 - settle,
      stretch: 1 - smooth(.68, .96, q),
      flap,
      sweep: Math.cos(beat) * (1 - glide) * (1 - flare),
      reach: smooth(.72, 1, q) * .75,
      nod: -8 * Math.sin(Math.PI * q) * (1 - settle),
      turn: 0,
    };
  }

  function perched(elapsed: number, pointer?: Pointer): Pose {
    const first = smooth(walkAt, walkAt + 815, elapsed);
    const second = smooth(walkAt + 1120, walkAt + 2050, elapsed);
    const progress = landing + stride * (first + second) / 2;
    const { point, tangent } = space.perch(progress);
    const dimensions = normalize(tangent);
    const standing = smooth(arriveAt, arriveAt + 315, elapsed);
    const balance = smooth(.53, .93, Math.abs(dimensions[1])) * standing;
    const listen = elapsed - arriveAt;
    const fold = Math.sin(Math.PI * smooth(0, 620, listen)) * .07;
    const glanceBack = smooth(420, 890, listen) - smooth(1390, 1820, listen);
    const glanceAhead = smooth(1660, 2080, listen) - smooth(2550, 3050, listen);
    const eye: Point = [point[0] + size * .22 * facing, point[1] - size * .62];
    const star = space.passingStar(eye);
    const starDistance = star ? length(subtract(star, eye)) : Infinity;
    const nearDelta = pointer ? subtract([pointer.x, pointer.y], eye) : undefined;
    const nearby = nearDelta && length(nearDelta) < size * 1.9;
    const gaze = nearby ? nearDelta : star && subtract(star, eye);
    const interest = nearby ? 1 : (1 - smooth(1.75 * size, 4.1 * size, starDistance)) * smooth(170, 710, listen);
    const dt = prior ? Math.max(0, elapsed - prior.elapsed) : 16;
    const yaw = gaze ? clamp(facing * gaze[0] / (size * .44), -1, 1) : 1;
    const tilt = gaze ? Math.atan2(gaze[1], Math.abs(gaze[0]) + 1) * 14 : 0;
    headTilt = mix(headTilt, tilt * interest, 1 - Math.exp(-dt / 146));
    headYaw = mix(headYaw, mix(1 - glanceBack * 1.85, yaw, interest), 1 - Math.exp(-dt / 122));
    const lean = Math.sin(listen / 665) * 2.2 + (glanceAhead * 9 - glanceBack * 6) * (1 - interest);
    const peck = options.peck ? Math.sin(Math.PI * smooth(3250, 3820, listen)) ** 3 * (1 - interest) : 0;
    const stepLift = (q: number) => Math.sin(Math.PI * q) ** 2;
    const bow = Math.sin(Math.PI * smooth(0, 330, listen));
    const step = stepLift(first) + stepLift(second);
    const breath = Math.sin(listen / 460) * standing;
    const rise = (bow * .025 - step * .022 - breath * .006) * size;
    const pitch = stancePitch(tangent) + step * 2 + peck * 9 + bow * 2;
    // A close approach can startle the bird. Ignore discontinuities when the
    // nearest visible body changes, and never manufacture a star for the pose.
    const approaching = star && starSample && starDistance < starSample.distance
      && length(subtract(star, starSample.point)) < size * .45
      && starSample.distance - starDistance > (elapsed - starSample.at) * .001;
    const alarm = options.skittish && approaching && listen > 1280 && starDistance < size * 1.62;
    const startled = nearby && pointer!.speed > .82 && length(nearDelta) < size * 1.13 && standing >= 1;
    if (alarm || startled) beginDeparture(elapsed);
    starSample = star && { at: elapsed, point: star, distance: starDistance };
    return {
      point: add(point, [0, rise]),
      pitch,
      wing: fold + balance * (.22 + .16 * Math.sin(elapsed / 1000 * TAU * 2.35)),
      stretch: .12 * bow + .25 * peck + .07 * step,
      flap: mix(.48, Math.sin(elapsed / 1000 * TAU * 2.35) * .75, balance),
      reach: mix(.75, 1, standing),
      nod: standing * (lean + 28 * peck + headTilt - .52 * pitch),
      turn: standing * ((headYaw - 1) * 2 + glanceAhead * 2.7 + 3.1 * step + peck * 5 - bow * 2),
      yaw: headYaw,
      blink: blinkAt(listen, 1440) + blinkAt(listen, 4670),
      feet: [
        { progress: mix(landing - stance, landing + stride - stance, first), lift: stepLift(first) * size * .10 },
        { progress: mix(landing + stance, landing + stride + stance, second), lift: stepLift(second) * size * .11 },
      ],
    };
  }

  function takeoff(elapsed: number, leaving: NonNullable<typeof departure>): Pose {
    const { pose, velocity, at } = leaving;
    const q = clamp((elapsed - at) / exitDuration);
    const end: Point = [facing > 0 ? width + size * 1.3 : -size * 1.3, height * .16];
    const speedScale = exitDuration / 3100;
    const c1 = add(pose.point, multiply(velocity, speedScale));
    const c2: Point = [mix(pose.point[0], end[0], .79), Math.min(pose.point[1] - height * .17, height * .24)];
    const opening = smooth(0, .125, q);
    const stretch = smooth(.07, .30, q);
    const beat = Math.max(0, elapsed - at - 262) * .00365 * TAU;
    const flap = Math.cos(beat);
    const retract = smooth(.048, .23, q);
    const crouch = Math.sin(Math.PI * smooth(0, .068, q)) * (1 - pose.wing);
    const lift = smooth(.054, .23, q) * (1 - smooth(.25, .55, q));
    const point = add(cubic(pose.point, c1, c2, end, q), [0, size * (.029 * crouch - .18 * lift + flap * .026 * stretch)]);
    return {
      point,
      pitch: mix(pose.pitch, -12 + 6 * smooth(.49, 1, q), opening),
      wing: mix(pose.wing, 1, opening),
      stretch: mix(pose.stretch ?? pose.wing, 1, stretch),
      sweep: mix(pose.sweep ?? 0, -Math.sin(beat), opening),
      flap: mix(pose.flap, flap, opening),
      reach: pose.reach * (1 - retract),
      nod: pose.nod * (1 - opening),
      turn: pose.turn * (1 - opening),
      yaw: mix(pose.yaw ?? 1, 1, opening),
      blink: (pose.blink ?? 0) * (1 - opening),
      toes: pose.toes && [mixPoint(pose.toes[0], [-8, -8], retract), mixPoint(pose.toes[1], [-5, -8], retract)],
    };
  }

  function localPoint(point: Point, pose: Pose) {
    const x = (point[0] - pose.point[0]) / (facing * scale);
    const y = (point[1] - pose.point[1]) / scale;
    const angle = pose.pitch * Math.PI / 180;
    return [x * Math.cos(angle) + y * Math.sin(angle), y * Math.cos(angle) - x * Math.sin(angle)] as const;
  }

  function screenPoint(point: Point, pose: Pose): Point {
    const angle = pose.pitch * Math.PI / 180;
    const x = point[0] * Math.cos(angle) - point[1] * Math.sin(angle);
    const y = point[0] * Math.sin(angle) + point[1] * Math.cos(angle);
    return add(pose.point, [x * scale * facing, y * scale]);
  }

  function tailTip(pose: Pose) {
    const angle = tailAngle(pose) * Math.PI / 180;
    return screenPoint([-22 - 28 * Math.cos(angle) - 10 * Math.sin(angle), -21 - 28 * Math.sin(angle) + 10 * Math.cos(angle)], pose);
  }

  function drawWake(pose: Pose, elapsed: number) {
    const fade = departure ? 1 - smooth(0, 240, elapsed - departure.at) : 1;
    const forming = smooth(0, 500, elapsed) * (1 - smooth(1730, arriveAt - 180, elapsed)) * fade;
    if (forming <= 0) {
      wake.setAttribute("opacity", "0");
      return;
    }
    const tail = tailTip(pose);
    const trailing = [-1, 1].map((line) => {
      const distance = size * (line < 0 ? 1.01 : .63) * (.5 + .5 * forming);
      const tip = add(tail, [-facing * distance, line * size * .065]);
      const bend = add(tail, [-facing * distance * .40, -size * .064]);
      return `M${coords(tip)}Q${coords(bend)} ${coords(add(tail, [0, line * .47]))}`;
    });
    wake.setAttribute("d", trailing.join(""));
    wake.setAttribute("opacity", decimal(.39 * forming));
  }

  function drawAnimal(pose: Pose, elapsed: number) {
    articulate(art, pose, scale, facing);
    art.animal.dataset.pigeonStage = departure ? "depart" : elapsed < arriveAt ? "arrive" : elapsed < walkAt ? "watch" : "walk";
    art.animal.style.visibility = departure && elapsed - departure.at >= exitDuration ? "hidden" : "visible";

    const groundFoot = pose.feet?.map(({ progress, lift }) =>
      localPoint(add(space.perch(progress).point, [0, -lift]), pose));
    const restFoot = pose.reach <= .75 ? pose.reach / .75 : 1;
    const grip = smooth(arriveAt, arriveAt + 330, elapsed);
    const nearToe = groundFoot ? mixPoint([-4, 0], groundFoot[0], grip) : mixPoint([-8, -8], [-4, 0], restFoot);
    const farToe = groundFoot ? mixPoint([4, 0], groundFoot[1], grip) : mixPoint([-5, -8], [4, 0], restFoot);
    pose.toes ??= [nearToe, farToe];
    const [dx, dy] = space.perch(landing).tangent;
    const slope = Math.tan(Math.atan2(dy * facing, dx) - pose.pitch * Math.PI / 180);
    art.nearFoot.setAttribute("d", footPath([-3, -13], pose.toes[0], pose.reach, slope));
    art.farFoot.setAttribute("d", footPath([3, -13], pose.toes[1], pose.reach, slope));
    art.nearFoot.setAttribute("opacity", decimal(smooth(0, .56, pose.reach)));
    art.farFoot.setAttribute("opacity", decimal(.69 * smooth(0, .56, pose.reach)));
  }

  function paintFeather(pose: Pose, elapsed: number, leaving: NonNullable<typeof departure>) {
    const age = elapsed - leaving.at - 380;
    if (!options.feather || age < 0 || leaving.at < arriveAt) return;
    const q = clamp(age / featherDuration);
    if (!feather) {
      feather = ambientFeather(host);
      featherOrigin = tailTip(pose);
      const origin = featherOrigin;
      let best = Infinity;
      for (let i = 2; i < 29; i++) {
        const sample = i / 30;
        const candidate = space.perch(sample).point;
        const above = Math.max(0, origin[1] + size * .65 - candidate[1]);
        const score = length(subtract(candidate, add(origin, [facing * size, size * 1.7]))) + above * 3;
        if (score >= best) continue;
        best = score;
        featherTarget = sample;
      }
    }
    const origin = featherOrigin!;
    const destination = space.perch(featherTarget).point;
    const drift = cubic(origin, add(origin, [facing * size * .45, -size * .32]),
      add(destination, [-facing * size * 1.45, -size * .3]), destination, q);
    const flatten = smooth(.53, .88, q);
    const angle = 1.1 + .85 * Math.sin(q * TAU * 1.55) - q * .74;
    const axis: Point = [Math.cos(angle), Math.sin(angle)];
    const normal: Point = [-axis[1], axis[0]];
    const shape = (t: number, edge: number) => add(add(drift, multiply(axis, size * .32 * (t - .5))),
      multiply(normal, size * Math.sin(Math.PI * t) * (edge * .053 + Math.sin(Math.PI * t) * .028)));
    // Sample the moon's true upper edge once for the three feather contours.
    const span = Math.min(.09, Math.abs(stride) * 1.65);
    const rail = Array.from({ length: 19 }, (_, i) => space.perch(featherTarget + (i / 18 - .5) * span).point);
    const flattenPoint = (t: number, edge: number) => mixPoint(shape(t, edge), rail[Math.round(t * 18)], flatten);
    for (const { path, edge } of feather.strokes) {
      const points = rail.map((_, index) => flattenPoint(index / 18, edge));
      path.setAttribute("d", `M${points.map(coords).join("L")}`);
    }
    feather.barbs.setAttribute("d", Array.from({ length: 6 }, (_, index) => {
      const t = .19 + index * .104;
      return `M${coords(flattenPoint(t + .078, -1))}L${coords(flattenPoint(t, 0))}L${coords(flattenPoint(t + .13, 1))}`;
    }).join(""));
    feather.barbs.setAttribute("opacity", decimal(1 - flatten));
    feather.group.setAttribute("opacity", decimal(.77 * smooth(0, .06, q) * (1 - smooth(.83, 1, q))));
  }

  function beginDeparture(elapsed: number) {
    if (departure || removed) return;
    if (prior) {
      const velocity = length(prior.velocity) > 875 ? multiply(normalize(prior.velocity), 875) : prior.velocity;
      departure = { at: elapsed, pose: prior.pose, velocity };
    } else {
      departure = { at: elapsed, pose: arrival(elapsed), velocity: [0, 0] };
    }
  }

  return {
    paint(elapsed: number, pointer?: Pointer) {
      if (removed) return false;
      if (!departure && elapsed >= leaveAt) beginDeparture(elapsed);
      if (departure && elapsed - departure.at >= Math.max(exitDuration, options.feather ? featherDuration + 380 : 0)) return false;
      const next = departure ? takeoff(elapsed, departure)
        : elapsed < arriveAt ? arrival(elapsed) : perched(elapsed, pointer);
      // Pointer-triggered takeoff starts from the pose that was actually seen.
      const pose = departure && elapsed === departure.at ? departure.pose : next;
      drawWake(pose, elapsed);
      drawAnimal(pose, elapsed);
      if (departure) paintFeather(pose, elapsed, departure);
      const dt = prior ? (elapsed - prior.elapsed) / 1000 : 0;
      const velocity = prior && dt > 0 ? multiply(subtract(pose.point, prior.pose.point), 1 / dt) : [0, 0] as const;
      prior = { elapsed, pose, velocity };
      return true;
    },
    depart: beginDeparture,
    remove() {
      removed = true;
      wake.remove();
      art.animal.remove();
      feather?.group.remove();
    },
  };
}
