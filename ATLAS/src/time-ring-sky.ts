import { TAU, angleAt, type TimeLayer } from "./time-calendar";
import { renderRingArtwork } from "./time-ring-art";
import { bodies } from "./time-ring-bodies";
import { bindPrint } from "./time-ring-print";
import { clamp, degrees, makeSky, moonAt, moonLightArc, moonPath, path, perchOn, polar, sun, xy, type Point } from "./time-ring-geometry";

const map = (m: DOMMatrix, [x, y]: Point): Point => [x * m.a + y * m.c + m.e, x * m.b + y * m.d + m.f];
const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const zero: Point = [0, 0];
// A four-year turn spans one radian on the oversized date rail.
export const radiansPerCycle = 1;

export function createTimeSky(host: SVGGElement, w: number, h: number, time: number) {
  const sky = makeSky(w, h);
  const { rails, sunScale, light } = sky;
  const moonMatrix = new DOMMatrix(sky.moonTransform);
  let phase = (1 - Math.cos(angleAt("month", time))) / 2;
  let moon = moonAt(phase);
  host.innerHTML = renderRingArtwork(sky, moon);
  const get = <T extends SVGElement = SVGGElement>(selector: string) => host.querySelector<T>(selector)!;
  const day = get('[data-ring-layer="day"]');
  const month = get('[data-ring-layer="month"]');
  const face = get<SVGLinearGradientElement>("#time-sun-face");
  const foil = get<SVGRadialGradientElement>("#time-foil-glow");
  const edgeLight = get<SVGRadialGradientElement>("#time-edge-light");
  const silver = get<SVGRadialGradientElement>("#time-silver");
  const railLight = get<SVGRadialGradientElement>("#time-rail-light");
  const metal = get<SVGLinearGradientElement>("#time-moon-metal");
  const shadow = get("[data-lunar-shadow]");
  const starfield = get("[data-starfield]");
  const lunarEdge = get<SVGPathElement>("#time-etch-lunar-outline");
  const lunarScale = get("[data-lunar-scale]");
  const lunarLines = host.querySelectorAll<SVGPathElement>("[data-lunar-rail]");
  const moonStars = Array.from(host.querySelectorAll<SVGGElement>("[data-moon-star]"));
  const planes = rails.map((_, i) => get(`[data-orbit-plane="${i}"]`));
  const primary = host.querySelectorAll<SVGPathElement>("[data-orbit-primary],[data-orbit-clear],[data-orbit-glint]");
  const objects = Array.from(host.querySelectorAll<SVGGElement>("[data-sky-body]"), node => {
    const [index, x, , period, response] = bodies[Number(node.dataset.skyBody)];
    const angle = rails[index].angleAtX(x) + Number(node.dataset.angle);
    const radius = Number(node.dataset.radius);
    const figure = node.querySelector<SVGGElement>("[data-sky-figure]")!;
    const lighting = node.querySelector<SVGUseElement>("[data-illumination]");
    const bounce = node.querySelector<SVGUseElement>("[data-reflection]");
    const satellite = node.querySelector<SVGGElement>("[data-moonlet]");
    const kind = node.dataset.kind;
    return { node, figure, lighting, bounce, satellite, kind, index, angle, period, radius, response, at: angle, point: zero };
  });

  let lunarAngle = 0;
  let solarAngle = 0;
  let year = 0;
  let elapsed = 0;
  let trim = 0;
  let offset: Point = zero;
  const parallax = Math.min(1.35, w / 1300, h / 740);
  // A fixed date plane anchors the cursor. Positive offsets lie behind it,
  // negative offsets are closer to the viewer. Units are CSS pixels.
  const depth = [0, 0, 6, 12, -32, 9];
  const depthShift = (z: number) => new DOMMatrix().translate(
    offset[0] * z * parallax, offset[1] * z * parallax * .71);
  let displaced: (typeof objects)[number] | undefined;
  let shift: Point = zero;
  let visible: Point[] = [];
  const nearby: { point: Point; radius: number }[] = [];
  let moonPose = moonMatrix;
  const poses = rails.map(() => new DOMMatrix());
  let orbit = sky.year;
  const meridian = rails[0].angleAtX(.554);
  const project = (point: Point, layer: TimeLayer, rail?: number) =>
    layer === "month" ? map(moonPose, point) : layer === "day"
      ? map(new DOMMatrix().translate(...light).scale(sunScale).rotate(solarAngle * degrees), point)
      : rail === undefined ? point : map(poses[rail], point);

  function alignSilver() {
    const { cy, radius } = moonLightArc(moon);
    silver.setAttribute("cy", cy.toFixed(3));
    silver.setAttribute("fr", (radius - 52).toFixed(3));
    silver.setAttribute("r", (radius + 52).toFixed(3));
  }

  function deflect(angle: number, point: Point): Point {
    if (!displaced) return point;
    const q = clamp(1 - Math.abs(angle - displaced.at) / .084);
    const falloff = .28 * q * q * (3 - 2 * q);
    return [point[0] + shift[0] * falloff, point[1] + shift[1] * falloff];
  }

  function bendOrbit() {
    const [rail, ...others] = sky.year;
    const { start, end } = rails[0];
    const points = displaced ? rail.points.map((p, i) => deflect(start + (end - start) * i / (rail.points.length - 1), p)) : rail.points;
    const line = path(points);
    for (const node of primary) node.setAttribute("d", line);
    orbit = displaced ? [{ ...rail, points }, ...others] : sky.year;
  }

  function positionBodies() {
    visible = [];
    nearby.length = 0;
    const moonlight = map(moonPose, perchOn(moon, .29 + reflection));
    for (const body of objects) {
      const rail = rails[body.index];
      const angle = body.angle + elapsed * TAU / body.period - year * body.response;
      // Keep the entire ellipse, including the hidden return branch. Only
      // the presentation of out-of-frame bodies is culled.
      body.at = Math.atan2(Math.sin(angle), Math.cos(angle));
      const [x, y] = body.point = rail.point(body.at);
      const point: Point = body === displaced ? [x + shift[0], y + shift[1]] : body.index === 0 ? deflect(body.at, body.point) : body.point;
      const plane = poses[body.index];
      const screen = map(plane, point);
      const bleed = body.radius * 2.85 + 55;
      const inFrame = screen[0] > -bleed && screen[0] < w + bleed && screen[1] > -bleed && screen[1] < h + bleed;
      if (!inFrame) {
        if (!body.node.hasAttribute("display")) body.node.setAttribute("display", "none");
        continue;
      }
      body.node.removeAttribute("display");
      body.node.setAttribute("transform", `translate(${xy(point)})`);
      const near = body.index === 4;
      const perspective = near ? .98 + .24 * Math.sin(.42 - body.at) : 1 + .075 * Math.sin(body.at);
      const tilt = body.lighting ? (near ? 10 : 22) + 6 * Math.sin(body.at * 2 + elapsed * .044) :
        body.kind === "shard" ? elapsed * 1.4 : 0;
      const scale = body.radius * perspective / 50;
      body.figure.setAttribute("transform", `scale(${scale.toFixed(5)}) rotate(${tilt.toFixed(2)})`);
      if (body.lighting && body.bounce) {
        // The two lamps keep their bearings as their intensities cross.
        // A single interpolated angle could flip when a planet passes between them.
        const roll = Math.atan2(plane.b, plane.a) * degrees;
        const facing = ([x, y]: Point) => {
          const angle = Math.atan2(screen[1] - y, screen[0] - x) * degrees;
          return `rotate(${(angle - roll - tilt).toFixed(2)})`;
        };
        body.lighting.setAttribute("transform", facing(light));
        body.bounce.setAttribute("transform", facing(moonlight));
        body.bounce.setAttribute("opacity", clamp(dist(moonlight, screen) / (body.radius * 1.8)).toFixed(3));
      }
      if (body.satellite) {
        const a = elapsed * .126 + 3.78 - year * 5;
        const x = 119 * Math.cos(a), y = 33 * Math.sin(a);
        body.satellite.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
        // The small moon passes behind the globe on the far half of its orbit.
        const side = Math.sin(a) < 0 ? "back" : "front";
        if (body.satellite.dataset.side !== side) {
          body.satellite.dataset.side = side;
          if (side === "back") body.figure.prepend(body.satellite);
          else body.figure.append(body.satellite);
        }
      }
      if (near) nearby.push({point: screen, radius: scale * 50});
      visible.push(screen);
    }
    if (displaced) bendOrbit();
    for (const [i, node] of moonStars.entries()) {
      const a = 1.32 + elapsed * .03288 + TAU * i / moonStars.length + lunarAngle;
      const p = polar(a, 476);
      node.setAttribute("transform", `translate(${xy(p)})`);
      visible.push(map(moonPose, p));
    }
  }

  function transform(node: SVGGElement, pose: DOMMatrix) {
    const next = pose.toString();
    if (node.getAttribute("transform") !== next) node.setAttribute("transform", next);
  }

  // Pivot in window fractions, then angle in degrees and speed in radians/s.
  // Begin on the unrotated engraving so the archive handoff stays registered.
  const precession = [
    [2, .27, .41, .68, .039],
    [3, .72, .41, -.84, .088],
    [4, .58, .90, 1.48, .112],
    [5, .72, .41, 0, 0],
  ] as const;

  function setPose() {
    moonPose = depthShift(-14).multiply(moonMatrix);
    transform(month, moonPose);
    transform(starfield, depthShift(3));
    // Each slow precession takes its stars, registers and contour lines with it.
    for (const [i, x, y, amplitude, speed] of precession) {
      const sway = amplitude * Math.sin(elapsed * speed);
      const tilt = sway + (i === 5 ? 0 : trim * .82);
      poses[i] = depthShift(depth[i]).translate(w * x, h * y)
        .rotate(tilt).translate(-w * x, -h * y);
      transform(planes[i], poses[i]);
    }
  }

  let reflection = 0;
  let warmth = 0;
  function lighting(blend: number) {
    // All highlights move in the same slow sweep. The solar plate rotates
    // under the light, while the reflected edge stays on the actual crescent.
    const noon = solarAngle + .39 * Math.sin(elapsed * .097);
    // Dampen the reflected light, never the date. A fast drag along the
    // year rail can cover multiple solar revolutions in a single frame.
    const target = Math.sin(noon - .57) * .55 + .26 * Math.sin(.083 * elapsed) - .18 * offset[0];
    reflection += (target - reflection) * blend;
    warmth += (Math.cos(noon) - warmth) * blend;
    const bearing = -118 + 28 * reflection + 9 * offset[1] - solarAngle * degrees;
    face.setAttribute("gradientTransform", `rotate(${bearing.toFixed(2)})`);
    const center = (node: SVGRadialGradientElement, [x, y]: Point) => {
      node.setAttribute("cx", x.toFixed(2));
      node.setAttribute("cy", y.toFixed(2));
    };
    center(foil, polar(bearing / degrees, 23 + warmth * 7));
    const a = .29 + reflection;
    center(edgeLight, [560 * Math.sin(a), 560 * Math.cos(a)]);
    metal.setAttribute("gradientTransform", `translate(${(520 * Math.sin(a)).toFixed(2)} 0) rotate(-12)`);
    shadow.setAttribute("transform", `translate(${(2.4 + reflection * 3.2).toFixed(2)} ${(1.5 + .93 * warmth).toFixed(2)})`);
    center(railLight, rails[0].point(meridian + .32 * reflection + .067 * Math.sin(year * TAU)));
  }

  function setTime(next: number, angles?: Point, immediateLight = true) {
    solarAngle = (angles?.[0] ?? angleAt("day", next)) % TAU;
    lunarAngle = (angles?.[1] ?? angleAt("month", next)) % TAU;
    year = angleAt("year", next) / TAU * radiansPerCycle;
    day.setAttribute("transform", `translate(${xy(light)}) scale(${sunScale}) rotate(${solarAngle * degrees})`);
    lighting(immediateLight ? 1 : 0);
    lunarScale.setAttribute("transform", `rotate(${lunarAngle * degrees + 7})`);
    const value = (1 - Math.cos(lunarAngle)) / 2;
    if (value !== phase) {
      phase = value;
      moon = moonAt(phase);
      alignSilver();
      lunarEdge.setAttribute("d", moonPath(moon));
      lunarLines.forEach((line, i) => { if (i) line.setAttribute("d", path(moon[i].points)); });
    }
    positionBodies();
  }

  function nearbyBody() {
    return objects.filter(p => p.index === 0).sort((a, b) => dist(a.point, light) - dist(b.point, light))[0];
  }

  const perchPoint = (q: number) => map(moonPose, perchOn(moon, sky.moonAngle(.22 + .56 * q)));
  alignSilver();
  setPose();
  setTime(time);
  return {
    ...sky, setTime, project, meridian, print: bindPrint(host), get moonMatrix() { return moonPose; },
    meteorSky: get("[data-meteor-sky]"),
    traces: () => [...moon, ...orbit, ...sun],
    at(a: number) { return deflect(a, rails[0].point(a)); },
    pointOfYear(cycles: number) { return meridian + cycles * radiansPerCycle; },
    hitForeground(point: Point) {
      return nearby.some(body => dist(body.point, point) <= body.radius + 3);
    },
    paths() {
      return [
        ...orbit.map((rail, i) => ({ layer: rail.layer, points: rail.points.map(p => map(poses[i], p)) })),
        ...moon.map(rail => ({ layer: rail.layer, points: rail.points.map(p => map(moonPose, p)) })),
      ];
    },
    animate(seconds: number, parallax: Point) {
      const dt = seconds - elapsed;
      elapsed = seconds;
      offset = parallax;
      setPose();
      lighting(dt < 0 ? 1 : 1 - Math.exp(-dt * 6));
      positionBodies();
    },
    perch(q: number) {
      const [x, y] = perchPoint(q - .002);
      const [u, v] = perchPoint(q + .002);
      return { point: perchPoint(q), tangent: [u - x, v - y] as Point };
    },
    orbit: (q: number) => rails[1].point(rails[1].angleAtX(q)),
    passingStar(origin = perchPoint(.5)) {
      let nearest: Point | undefined;
      for (const point of visible) if (!nearest || dist(point, origin) < dist(nearest, origin)) nearest = point;
      return nearest;
    },
    star() {
      const body = displaced ?? nearbyBody();
      const a = body.at;
      return { point: body.point, track: [rails[0].point(a - .027), rails[0].point(a + .027)] as const };
    },
    release(released: boolean, displacement: Point = zero) {
      if (released && !displaced) {
        displaced = nearbyBody();
        displaced.node.setAttribute("data-star-released", "");
      }
      if (!released && displaced) {
        displaced.node.removeAttribute("data-star-released");
        displaced = undefined;
        bendOrbit();
      }
      shift = displacement;
      positionBodies();
    },
    calibrate(value: number) {
      trim = value;
      day.style.setProperty("--time-vernier-trim", `${value * -2.35}deg`);
    },
  };
}
