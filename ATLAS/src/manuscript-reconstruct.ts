import type { ArchiveStroke } from "./archive-strokes";

type Point = [number, number];
type Rule = { x1: number; x2: number; y: number };
type Options = {
  host: HTMLElement;
  paper: HTMLElement;
  rules: Rule[];
  strokes: ArchiveStroke[];
  signal: AbortSignal;
  short: boolean;
  reduced(): boolean;
};

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
function ease(a: number, b: number, t: number) {
  const x = clamp((t - a) / (b - a));
  return x * x * x * (10 + x * (6 * x - 15));
}

// A narrow reflection travels down the ruling, then over the real inlay.
function brass(c: CanvasRenderingContext2D, a: Point, b: Point, t: number, radius: number) {
  const base = "#a36a2d";
  if (t <= -radius || t >= 1 + radius) return base;
  const at = (u: number): Point => [mix(a[0], b[0], u), mix(a[1], b[1], u)];
  const sheen = c.createLinearGradient(...at(t - radius), ...at(t + radius));
  sheen.addColorStop(0, base);
  sheen.addColorStop(.5, "#f2c371");
  sheen.addColorStop(1, base);
  return sheen;
}

// Keep the first continuous flourish of each pen guide and a few engraved
// arcs of the plate in screen coordinates. Both move with the inked page.
function writing(paper: HTMLElement, height: number, rules: Rule[]) {
  const traces: Point[][] = [];
  const lines = rules.filter(l => l.y > 0 && l.y < height).map(l => ({ ...l, text: false }));
  for (const script of paper.querySelectorAll<SVGSVGElement>(".ms-script")) {
    const rect = script.getBoundingClientRect();
    if (!rect.width || rect.top >= height || rect.bottom < 0) continue;
    const k = rect.width / script.viewBox.baseVal.width;
    for (const pen of script.querySelectorAll<SVGPathElement>("[data-pen]")) {
      const length = Math.min(93, pen.getTotalLength());
      const x = rect.left + pen.transform.baseVal.getItem(0).matrix.e * k;
      traces.push(Array.from({ length: 17 }, (_, i): Point => {
        const p = pen.getPointAtLength(length * i / 16);
        return [x + p.x * k, rect.y + p.y * k];
      }));
    }
  }
  for (const path of paper.querySelectorAll<SVGPathElement>(".ms-plate .ms-trace")) {
    const r = path.getBoundingClientRect(), matrix = path.getScreenCTM();
    if (!matrix || !r.height || r.top > height || r.bottom < 0) continue;
    const length = path.getTotalLength();
    const parts = Math.min(4, Math.ceil(length / 275));
    for (let j = 0; j < parts; j++) {
      const points = Array.from({ length: 25 }, (_, i): Point => {
        const p = path.getPointAtLength(length * (j + i / 24) / parts).matrixTransform(matrix);
        return [p.x, p.y];
      });
      // Skip paths with disconnected subpaths (ticks, arrows and labels).
      if (!points.some(([x,y], i) => i && Math.hypot(x - points[i-1][0], y - points[i-1][1]) > 25))
        traces.push(points);
    }
  }
  // An article can be scrolled well beyond the heading. Lift the actual
  // typeset baselines there, including the last line of each paragraph.
  for (const el of paper.querySelectorAll(".ms-prose > p, .ms-head .ms-title, .ms-prose h3")) {
    const range = document.createRange();
    range.selectNodeContents(el);
    for (const r of range.getClientRects()) {
      if (r.width < 100 || r.top < 0 || r.bottom > height || lines.length >= 24) continue;
      if (!lines.some(l => Math.abs(l.y - r.bottom + 4) < 5))
        lines.push({ x1: r.left, x2: r.right, y: r.bottom - 4, text: true });
    }
  }
  if (!lines.length) {
    // On a very short screen only the illustration or the reader's back
    // link may be in view. Use its footing rather than skipping the return.
    const r = Array.from(paper.querySelectorAll(".ms-script,.ms-corner,.ms-margin > *, .ms-study"))
      .map(el => el.getBoundingClientRect()).find(r => r.width && r.top < height && r.bottom > 0);
    if (r) lines.push({ x1: r.left, x2: r.right, y: Math.min(r.bottom, height) - 2, text: true });
  }
  lines.sort((a, b) => a.y - b.y);
  return { lines, traces };
}

function withdraw(paper: HTMLElement, height: number, rate: number) {
  const animations: Animation[] = [];
  const nodes = paper.querySelectorAll(".ms-corner,.ms-roman,.ms-script,.ms-study," +
    ".ms-entry > :not(.ms-line),.ms-imprint,.ms-head .ms-title,.ms-prose > *,.ms-margin > :not(.ms-line)");
  for (const el of nodes) {
    const r = el.getBoundingClientRect();
    if (!r.width || r.top > height || r.bottom < 0) continue;
    const heading = el.matches(".ms-script");
    const illustration = el.matches(".ms-study,.ms-margin > figure");
    const title = el.matches(".ms-seat,.ms-head .ms-title,.ms-prose > *");
    const lag = clamp(r.top / height) * 335 + (heading ? 295 : 0);
    const duration = heading ? 1460 : illustration ? 1580 : 1250;
    const opacity = Number(getComputedStyle(el).opacity);
    const mask = heading || title ? {
      maskImage: "linear-gradient(to right,black 40%,transparent 60%)", maskSize: "250% 100%",
    } : {};
    animations.push(el.animate([
      { opacity, ...mask, maskPosition: "0% 50%", translate: "0 0" },
      { opacity: 0, ...mask, maskPosition: "100% 50%", translate: title ? "0 0.35em" : "0 0" },
    ], { duration: rate * duration, delay: rate * lag, easing: "cubic-bezier(.45,0,.32,1)", fill: "both" }));
  }
  return () => animations.forEach(a => a.cancel());
}

// Rectify the two vanishing directions of the held scene. At the end of
// the camera move the inverse transform lands on each clipped mesh vertex.
function projection(strokes: ArchiveStroke[], width: number, height: number) {
  function slope(name: string, fallback: number) {
    let dx = 0, dy = 0;
    for (const { id, a, b } of strokes) if (id.includes(name)) {
      dx += b[0] - a[0];
      dy += b[1] - a[1];
    }
    return dx ? dy / dx : fallback;
  }
  const lip = slope(":lip:", -.44), joint = slope(":joint:", .34);
  const cx = width / 2, cy = height / 2;
  const spanU = (joint * width + height) / (joint - lip);
  const spanV = (height - lip * width) / (joint - lip);
  const plane = ([x, y]: Point): Point => {
    const u = (joint * (x - cx) - (y - cy)) / (joint - lip);
    return [.5 + u / spanU, .5 + (x - cx - u) / spanV];
  };
  // The DOM and all canvas vertices share this homography. This keeps the
  // ink glued to its line as the page tips away, even while still readable.
  function camera(ms: number) {
    const t = clamp(ms / 5040);
    const turn = mix(t * t * (3 - 2 * t), ease(0, 5040, ms), .36);
    const pitch = Math.sin(Math.PI * turn);
    const ux = mix(width, spanU, turn), uy = spanU * lip * turn;
    const vx = spanV * turn, vy = mix(height, spanV * joint, turn) - .16 * height * pitch;
    const px = .09 * pitch, py = -.46 * pitch;
    const d = 1 - .5 * (px + py);
    const matrix = `matrix3d(${[
      (ux + cx * px) / width, (uy + cy * px) / width, 0, px / width,
      (vx + cx * py) / height, (vy + cy * py) / height, 0, py / height,
      0, 0, 1, 0, cx * d - .5 * (ux + vx), cy * d - .5 * (uy + vy), 0, d,
    ].join(",")})`;
    const project = (u: number, v: number): Point => {
      u -= .5; v -= .5;
      const scale = 1 / (1 + px * u + py * v);
      return [cx + (ux * u + vx * v) * scale, cy + (uy * u + vy * v) * scale];
    };
    return { matrix, project };
  }
  return { plane, camera };
}

export function reconstruct({ host, paper, strokes, rules, signal, short, reduced }: Options): Promise<void> {
  const width = host.clientWidth, height = host.clientHeight;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (signal.aborted || reduced() || !ctx || !width || !height || !strokes.length) return Promise.resolve();
  const { lines, traces } = writing(paper, height, rules);
  if (!lines.length) return Promise.resolve();
  const dpi = Math.min(2, devicePixelRatio);
  canvas.width = width * dpi;
  canvas.height = height * dpi;
  canvas.setAttribute("aria-hidden", "true");
  canvas.className = "ms-reconstruction";
  Object.assign(canvas.style, {
    position: "absolute", inset: "0", width: "100%", height: "100%", zIndex: "5", pointerEvents: "none",
  });
  ctx.scale(dpi, dpi);
  ctx.lineCap = "round";

  const { camera, plane } = projection(strokes, width, height);
  const edges = strokes.map(({ a, b, id }) => {
    const [r, l, part] = id.split(":");
    const reverse = ["left", "post", "edge", "cap", "joint"].includes(part);
    return { row: +r, lane: +l, part, a: plane(reverse ? b : a), b: plane(reverse ? a : b) };
  });
  // Occlusion occasionally hides the front lip but leaves its tray visible.
  // Let that tray inherit the line too, especially the partially raised file.
  const lips = edges.filter(e => e.part === "lip" || e.part === "tray" &&
    !edges.some(s => s.row === e.row && s.lane === e.lane && s.part === "lip"))
    .sort((a,b) => a.row - b.row || a.lane - b.lane);
  if (!lips.length) return Promise.resolve();
  const ids = [...new Set(lips.map(s => s.row))];
  const lanes = [...new Set(lips.map(s => s.lane))].sort((a,b) => a - b);
  const columns = lanes.map((lane, i) => {
    const u = i / lanes.length;
    const marks = lips.filter(s => s.lane === lane);
    const top = ids.indexOf(marks[0].row);
    const bottom = ids.indexOf(marks[marks.length - 1].row);
    // Pick a nearby pen as the beginning of each seam. When reading below
    // the plate, start at a point on the visible typeset line instead.
    const score = (p: Point[]) => {
      const [x,y] = p[Math.floor(p.length / 2)];
      return Math.hypot(x / width - u, (y / height - (top + bottom) / 2 / ids.length) * .32);
    };
    const source = i ? traces.sort((a,b) => score(a) - score(b)).shift() : undefined;
    const y = lines[Math.floor(lines.length / 2)].y;
    const points: Point[] = source ?? [[u * width,y], [u * width,y]];
    if (points[0][1] > points[points.length - 1][1]) points.reverse();
    return { u, points, top, bottom, gold: i % 3 === 1 };
  });

  // Partition a rule into the actual visible spines, sharing one endpoint
  // between neighbours until their lids begin to turn.
  const anchors = lines.map((l,i) => Math.round((ids.length - 1) *
    mix(l.y / height, (i + .5) / lines.length, .6)));
  const rows = ids.map((row,i) => {
    const nearest = anchors.reduce((a,b) => Math.abs(b-i) < Math.abs(a-i) ? b : a);
    const line = lines[anchors.indexOf(nearest)];
    const v = (i + .5) / ids.length;
    const parts = lips.filter(s => s.row === row);
    const cells = parts.map(({ lane, a, b, part }, j) => {
      const index = lanes.indexOf(lane);
      const left = columns[index].u;
      const right = j + 1 < parts.length ? columns[lanes.indexOf(parts[j+1].lane)].u : (index + 1) / columns.length;
      const rim = edges.filter(e => e.row === row && e.lane === lane && e.part !== part);
      const lag = 1250 * Math.hypot(v - .49, (left + right) / 2 - .45);
      return { a, b, left, right, index, rim, lag, tray: part === "tray", split: 0 };
    });
    return { id: row, line, v, primary: nearest === i, cells, depth: v };
  });
  const rowsById = new Map(rows.map(row => [row.id, row]));
  const margins = edges.filter(e => !lips.some(s => s.row === e.row && s.lane === e.lane));
  const duration = short ? 5600 : 6800;
  const restore = withdraw(paper, height, duration / 6800);
  const leaves = paper.querySelectorAll<HTMLElement>(".ms-index:not([hidden]),.ms-reader:not([hidden])");
  leaves.forEach(el => { el.style.transformOrigin = "0 0"; });
  paper.style.setProperty("--ms-rules", "0");
  host.append(canvas);

  function draw(c: CanvasRenderingContext2D, ms: number) {
    const { project, matrix } = camera(ms);
    if (ms < 2100) leaves.forEach(el => { el.style.transform = matrix; });
    c.clearRect(0, 0, width, height);
    const extend = ease(250, 1980, ms);
    const fan = ease(415, 3040, ms);
    const trim = ease(1860, 3800, ms);
    const stroke = (a: Point, b: Point, color: string | CanvasGradient, weight: number, alpha: number, t = 1) => {
      if (!alpha || !t) return;
      c.strokeStyle = color;
      c.lineWidth = weight;
      c.globalAlpha = alpha;
      c.beginPath();
      c.moveTo(...a);
      c.lineTo(mix(a[0], b[0], t), mix(a[1], b[1], t));
      c.stroke();
    };
    const tone = (gold: boolean, t: number, a: Point, b: Point) => gold
      ? brass(c, a, b, mix(-.5, 1.5, ease(4130, 4930, t)), .5) : "#726d5e";

    for (const row of rows) {
      row.depth = mix(row.line.y / height, row.v, fan);
      for (const cell of row.cells) cell.split = ease(2500, 4280, ms - cell.lag);
    }
    // The seams unroll in place, then break at the same intersections as
    // the ruling. Each short piece is pulled into the hinge of a real lid.
    if (ms < 2500) columns.forEach(({ u, points, top, bottom, gold }, i) => {
      if (!i) return;
      const attach = ease(510 + u * 170, 1470 + u * 220, ms);
      const straighten = ease(660 + u * 190, 2160 + u * 160, ms);
      const alpha = ease(315 + u * 225, 1180 + u * 180, ms);
      if (!alpha) return;
      const a = rows[Math.max(0, top - 1)].depth, b = rows[bottom].depth;
      const start = project(u, a), end = project(u, b);
      c.strokeStyle = gold ? brass(c, start, end, mix(-.2, 1.2, ease(1040, 2470, ms)), .2) : "#344d51";
      c.lineWidth = gold ? 1.48 : .95;
      c.globalAlpha = alpha * .84;
      c.beginPath();
      points.forEach(([x,y], k) => {
        // The ends meet moving lines first. Let the original curvature
        // unbend between them while both ends stay on the paper.
        const s = k / (points.length - 1);
        const chord = mix(points[0][0], points[points.length - 1][0], s);
        const bow = (x - chord) / width * (1 - straighten);
        const p = project(mix(chord / width, u, attach) + bow, mix(y / height, mix(a,b,s), attach));
        if (k) c.lineTo(...p); else c.moveTo(...p);
      });
      c.stroke();
    });

    const previous = columns.map(col => rows[Math.max(0, col.top - 1)].depth);
    for (const { id, line, depth, primary, cells } of rows) {
      const reveal = line.text ? ease(0, 1040, ms) : 1;
      const opacity = primary ? reveal * mix(.26, .92, extend) : ease(.04, .51, fan) * .66;
      const weight = primary ? 1 + .44 * extend : .95;
      if (ms < 2500) {
        const left = mix(mix(line.x1 / width, 0, extend), cells[0].left, trim);
        const right = mix(mix(line.x2 / width, 1, extend), cells[cells.length - 1].right, trim);
        stroke(project(left, depth), project(mix(left, right, reveal), depth), "#20373c", weight, opacity);
        continue;
      }

      for (const cell of cells) {
        const { left, right, a, b, index, rim, lag, tray, split } = cell;
        const t = ms - lag;
        const edge = (u: number, [x, y]: Point, v = depth) =>
          project(mix(u,x,split), mix(v,y,split));
        const first = edge(left, a), last = edge(right, b);
        const settle = ease(3760, 4890, t);
        const ink = tray ? `rgb(${mix(32,114,split)} ${mix(55,109,split)} ${mix(60,94,split)})` : "#20373c";
        const thick = mix(mix(weight, 1.48, split), tray ? .95 : 1.08, settle);
        const alpha = mix(opacity, tray ? .82 : .96, split);
        stroke(first, last, ink, thick, alpha);
        if (trim < 1) {
          if (cell === cells[0]) {
            const tip = project(mix(left,a[0],split) * trim, mix(depth,a[1],split));
            stroke(first, tip, ink, weight, opacity);
          }
          if (cell === cells[cells.length - 1]) {
            const tip = project(mix(1,mix(right,b[0],split),trim), mix(depth,b[1],split));
            stroke(last, tip, ink, weight, opacity);
          }
        }
        if (index) {
          const hinge = rim.find(e => e.part === "joint");
          const start = edge(left, hinge?.a ?? a);
          const end = edge(left, hinge?.b ?? a, previous[index]);
          const gold = columns[index].gold;
          stroke(start, end, gold ? "#a36a2d" : "#344d51", gold ? mix(1.48,.95,split) : .95, .84);
          if (split) stroke(start, end, "#726d5e", .95, split * .94);
          previous[index] = depth;
        }
        for (const { part, a, b } of rim) {
          if (index && part === "joint") continue;
          const tab = part === "tab";
          // Both ends of the post and bevel start folded against the lip
          // and rise in lockstep. Only the long rear edge has to be drawn.
          const open = tab ? ease(3870, 4540, t) : part === "tray" ? ease(3010, 3840, t)
            : part === "post" || split > 0 ? 1 : 0;
          if (!open) continue;
          const atRight = ["right","cap","edge","tab"].includes(part);
          const u = atRight ? right : left;
          const origin = edge(u,a), target = edge(part === "tray" ? right : u,b);
          if (part === "post") {
            // The near cap clips this post. Its foot must ride *that*
            // cassette's opening angle, even while the two lift in a wave.
            const next = rowsById.get(id + 1);
            const near = next?.cells.find(n => n.index === index - 1);
            if (next && near) {
              const foot = project(mix(near.right,b[0],near.split), mix(next.depth,b[1],near.split));
              const meet = ease(2500, 3080, ms);
              target[0] = mix(target[0], foot[0], meet);
              target[1] = mix(target[1], foot[1], meet);
            }
          }
          if (tab) {
            const pos = clamp((a[0] - cell.a[0]) / (cell.b[0] - cell.a[0]));
            origin[0] = mix(mix(first[0],last[0],pos), origin[0], open);
            origin[1] = mix(mix(first[1],last[1],pos), origin[1], open);
          }
          stroke(origin, target, tone(tab,t,origin,target), tab ? 1.95 : .95, tab ? 1 : .82, open);
        }
      }
    }
    // A few casings only have a clipped corner visible at the viewport edge.
    const border = ease(4330, 5070, ms);
    if (border) for (const { a,b,part } of margins) {
      const start = project(...a), end = project(...b);
      stroke(start,end,tone(part === "tab",ms,start,end),part === "tab" ? 1.95 : .95,.82,border);
    }

    // A soft wave from the middle brings the resting GPU image through
    // the paper. Keep the last hairline on top until the material arrives.
    if (ms >= 5120) {
      const edge = mix(-71, 100, (ms - 5120) / 1680);
      const mask = (at: number) => `radial-gradient(ellipse farthest-corner at 45% 44%, transparent ${at}%, black ${at + 62}%)`;
      paper.style.maskImage = mask(edge + 9);
      canvas.style.maskImage = mask(edge);
    }
  }

  return new Promise<void>(resolve => {
    let request = 0;
    const start = performance.now();
    function finish() {
      cancelAnimationFrame(request);
      window.removeEventListener("resize", finish);
      signal.removeEventListener("abort", finish);
      restore();
      leaves.forEach(el => {
        el.style.removeProperty("transform-origin");
        el.style.removeProperty("transform");
      });
      paper.style.removeProperty("mask-image");
      paper.style.removeProperty("--ms-rules");
      canvas.remove();
      resolve();
    }
    function step(stamp: number) {
      const elapsed = Math.max(0, stamp - start);
      if (elapsed >= duration || reduced() || signal.aborted) return finish();
      draw(ctx!, elapsed * 6800 / duration);
      request = requestAnimationFrame(step);
    }
    window.addEventListener("resize", finish);
    signal.addEventListener("abort", finish, { once: true });
    step(start);
  });
}
