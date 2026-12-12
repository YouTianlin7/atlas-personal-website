import type { Point } from "./time-ring-art";

export type Plumage = {
  point: Point;
  pitch: number;
  wing: number;
  flap: number;
  sweep?: number;
  stretch?: number;
  reach: number;
  nod: number;
  turn: number;
  yaw?: number;
  blink?: number;
};

const svgNS = "http://www.w3.org/2000/svg";
const rad = Math.PI / 180;
const d = (x: number) => x.toFixed(2);
const xy = ([x, y]: Point) => d(x) + " " + d(y);
const mix = (a: number, b: number, q: number) => a + q * (b - a);
const lerp = (a: Point, b: Point, q: number): Point => [mix(a[0], b[0], q), mix(a[1], b[1], q)];
const clamp = (x: number) => Math.min(1, Math.max(0, x));

// Each row runs from the leading shoulder, over the carpal joint and
// individual primaries to the trailing coverts. The wrist leads the tips.
const folded: Point[] = [
  [11, -34], [4, -40], [-9, -35], [-19, -32],
  [-41, -10], [-38, -10], [-34, -11], [-29, -12], [-23, -14], [-18, -15], [-12, -16], [-6, -17], [1, -19],
  [13, -22], [15, -31],
];
const raised: Point[] = [
  [10, -32], [19, -51], [11, -66], [4, -84],
  [-11, -99], [-19, -96], [-26, -88], [-31, -79], [-32, -70], [-32, -62], [-30, -53], [-26, -45], [-18, -36],
  [-10, -28], [-1, -26],
];
const glide: Point[] = [
  [10, -32], [-1, -39], [-17, -41], [-36, -46],
  [-60, -44], [-57, -40], [-51, -36], [-46, -33], [-40, -31], [-33, -29], [-26, -28], [-20, -27], [-13, -26],
  [-5, -25], [7, -26],
];
const dropped: Point[] = [
  [11, -32], [23, -20], [19, -5], [16, 11],
  [6, 31], [-2, 29], [-11, 23], [-18, 17], [-22, 9], [-24, 1], [-25, -6], [-24, -14], [-20, -20],
  [-10, -27], [-2, -33],
];

function wingLayer(far: boolean) {
  return `<g data-bird-${far ? "far" : "wing"} stroke-width="1">
    <path fill="${far ? '#8b9b9e' : '#596a72'}"/>
    <path stroke="#e7e4d7" stroke-width=".76" opacity=".8"/>
    <path fill="url(#time-dove-wing)" stroke-width=".62"/>
    <path stroke="#344950" stroke-width=".64" opacity=".76"/>
    <path fill="#364952" stroke="none"/>
    <path stroke="#faf7e9" stroke-width=".65"/>
  </g>`;
}

function wingShape(parts: SVGPathElement[], openness: number, beat: number, sweep: number, far: boolean) {
  const pose = folded.map((p, i): Point => {
    const distal = i >= 4 && i <= 11;
    const lag = distal ? .14 : i <= 2 ? -.055 : .04;
    const pitch = beat - sweep * lag;
    const [x, y] = lerp(glide[i], pitch > 0 ? raised[i] : dropped[i], clamp(Math.abs(pitch)));
    const reach = i >= 4 && i <= 12 ? (13 - i) / 9 : i < 4 ? i / 4 : 0;
    const fold = -5 * sweep * reach;
    const perspective = far ? 39 * reach * (1 - .54 * Math.abs(beat)) : 0;
    return lerp(p, [x + perspective + fold, y + (far ? -19 : 0) * reach], openness);
  });
  const [root, wristControl, wrist, tipControl] = pose;
  const tips = pose.slice(4, 13);
  const anchor = (i: number) => lerp(wrist, root, i * .092);
  const base = (i: number) => lerp(anchor(i), tips[i], .39 + i * .043);
  const notch = (i: number) => lerp(lerp(tips[i], tips[i + 1], .58), anchor(i), .02 + openness * (.122 - .01 * i));
  const leading = `M${xy(root)}Q${xy(wristControl)} ${xy(wrist)}`;
  const trailing = `C${xy(pose[13])} ${xy(pose[14])} ${xy(root)}`;
  const cuts = tips.slice(1).map((tip, j) => {
    const nick = notch(j);
    return `Q${xy(lerp(tips[j], tip, .2))} ${xy(nick)}L${xy(lerp(tip, nick, .20))}Q${xy(tip)} ${xy(lerp(tip, tips[j + 2] ?? pose[13], .08))}`;
  }).join("");
  parts[0].setAttribute("d", `${leading}Q${xy(tipControl)} ${xy(tips[0])}${cuts}${trailing}Z`);
  parts[1].setAttribute("d", tips.slice(1).map((_, i) => {
    const a = lerp(tips[i], tips[i + 1], .46);
    return `M${xy(lerp(a, anchor(i), .085))}Q${xy(lerp(a, base(i + 1), .64))} ${xy(lerp(anchor(i), a, .32))}`;
  }).join(""));
  parts[2].setAttribute("d", `${leading}Q${xy(lerp(tipControl, wrist, .48))} ${xy(base(0))}` +
    tips.slice(1).map((_, i) => `Q${xy(lerp(tips[i], base(i), .79))} ${xy(base(i + 1))}`).join("") + trailing + "Z");
  const coverts = [0, 1, 2, 3, 4, 5, 6].map(i =>
    `M${xy(lerp(anchor(i), base(i), .57))}Q${xy(lerp(base(i + 1), tips[i], .08))} ${xy(base(i + 1))}`).join("");
  parts[3].setAttribute("d", coverts);
  const bars = [.0, .28].map(t => {
    const band = (i: number, edge: number) => xy(lerp(base(i), anchor(i), t + edge));
    return `M${band(0, .01)}Q${band(4, .05)} ${band(8, .0)}Q${band(4, .31)} ${band(0, .14)}Z`;
  });
  parts[4].setAttribute("d", bars.join(""));
  parts[5].setAttribute("d", [0, 1, 2].map(i =>
    `M${xy(lerp(root, pose[13], .13 + i * .12))}Q${xy(lerp(root, wristControl, .46 + i * .12))} ${xy(lerp(wrist, root, .24 + i * .14))}`).join(""));
}

export function pigeonArt(host: SVGGElement) {
  const animal = document.createElementNS(svgNS, "g");
  animal.dataset.timePigeon = "";
  animal.style.visibility = "hidden";
  animal.setAttribute("fill", "none");
  animal.setAttribute("stroke-linecap", "round");
  animal.setAttribute("stroke-linejoin", "round");
  animal.setAttribute("aria-hidden", "true");
  animal.setAttribute("pointer-events", "none");
  animal.setAttribute("stroke", "#33454b");
  const eye = `<path d="M-2.7 .1 Q-.5 -2.95 2.5 -.2 Q.35 2.78 -2.7 .1" fill="#dfceae" stroke-width=".54"/>
    <circle r="1.67" fill="#bf8446" stroke-width=".44"/><circle r="1.04" fill="#202c31" stroke="none"/>
    <circle cx=".42" cy="-.53" r=".38" fill="#fffdf3" stroke="none"/>`;
  animal.innerHTML = `<defs>
    <linearGradient id="time-dove-wing" x1=".79" x2=".28" y1=".18" y2=".84">
      <stop stop-color="#f8f6ea"/><stop offset=".29" stop-color="#d7ddda"/>
      <stop offset=".77" stop-color="#adbcbd"/><stop offset="1" stop-color="#829398"/>
    </linearGradient>
    <linearGradient id="time-dove-breast" x1=".53" x2=".34" y1="0" y2="1">
      <stop stop-color="#839398"/><stop offset=".17" stop-color="#4f626c"/>
      <stop offset=".31" stop-color="#486967"/><stop offset=".46" stop-color="#78838b"/>
      <stop offset=".66" stop-color="#c8d1cc"/><stop offset=".8" stop-color="#f8f5e8"/>
      <stop offset="1" stop-color="#b3bfbc"/>
    </linearGradient>
    <clipPath id="time-dove-cut"><use href="#time-dove-contour"/></clipPath>
  </defs>
  ${wingLayer(true)}
  <g data-bird-tail>
    <path d="M-16 -29Q-33 -21 -52 -13Q-52 -10 -50 -10Q-50 -8 -48 -8Q-47 -6.2 -45 -6.7Q-31 -8 -14 -15Z" fill="#4a5961" stroke-width=".92"/>
    <path d="M-43 -16Q-42 -12 -39 -9L-36 -10Q-39 -13 -39 -17Z" fill="#263741" stroke="none"/>
    <path d="M-21 -21L-50 -11M-25 -17L-48 -8.7 M-29 -19L-50 -12" stroke="#d6d9cd" stroke-width=".54"/>
  </g>
  <g data-bird-feet stroke="#88503d" stroke-width="1.08">
    <path data-bird-far-foot/><path data-bird-near-foot/>
  </g>
  <path data-bird-body id="time-dove-contour" fill="url(#time-dove-breast)" stroke-width="1.02"/>
  <g clip-path="url(#time-dove-cut)">
    <path data-bird-breast stroke="#fcf9eb" stroke-width=".57"/>
    <path d="M-20 -17Q-14 -14 -3 -12.5 M-12 -14Q-3 -10.5 4 -11 M-9 -12Q-3 -10 3 -9.5
      M13 -12q7 -2.2 12 -8 M16 -12.4Q22 -16 25 -20 M22 -18.3l3 -4
      M27 -30q-.7 3.1 -3 5.3 M27 -26.5q-1.6 3.7 -5 5.4 M25 -22.3q-3 3.7 -6.3 4.7
      M20 -19.2l3 -2.8 M12 -13.6q2.2 -.3 4.6 -2.7" stroke-width=".49" opacity=".66"/>
  </g>
  <g data-bird-head>
    <path d="M-8 -3Q-6 -9 .5 -8.7Q5 -8.4 8 -3.2Q2 -6 -8 -3" fill="#dbe2d9" stroke="none" opacity=".38"/>
    <path d="M-7.7 -3Q-5.7 -8 -1 -8M-5 -4.7Q-2.7 -7 1.7 -7M-2.5 -4.9Q.2 -6.2 4.1 -5.3" stroke="#f8f5e9" stroke-width=".39" opacity=".63"/>
    <path data-bird-cheek d="M-8 0Q-7 -4 -4 -5 M-7 1Q-6 -2 -3.1 -3.1 M-6.1 1.8Q-4 -.9 -2.8 -1.2
      M-6 2.7q1.6 -1.4 3.2 -1.6 M-5.8 3.6Q-3 2 -1 2.3 M-4 4.7Q-1.6 3.2 .6 3.6
      M-2 5.7Q.9 4.5 4 4.3 M2 6.4L5 5.1" stroke="#ece9d8" stroke-width=".43"/>
    <g data-bird-left-eye>${eye}</g>
    <g data-bird-right-eye>${eye}</g>
    <path data-bird-beak fill="#37464a" stroke-width=".65"/>
    <path data-bird-cere fill="#fbf8e9" stroke-width=".48"/>
    <path data-bird-mandible stroke="#d7d0bc" stroke-width=".38"/>
  </g>
  ${wingLayer(false)}`;
  host.append(animal);
  const part = <T extends SVGElement = SVGGElement>(key: string) => animal.querySelector<T>(`[data-bird-${key}]`)!;
  const path = (key: string) => part<SVGPathElement>(key);
  return {
    animal, far: part("far"), tail: part("tail"), body: path("body"), breast: path("breast"),
    head: part("head"), leftEye: part("left-eye"), rightEye: part("right-eye"), cheek: path("cheek"),
    beak: path("beak"), cere: path("cere"), mandible: path("mandible"),
    nearFoot: path("near-foot"), farFoot: path("far-foot"),
    farPaths: Array.from(part("far").querySelectorAll("path")),
    wingPaths: Array.from(part("wing").querySelectorAll("path")),
  };
}

export function tailAngle(pose: Plumage) {
  return (pose.stretch ?? pose.wing) * (24 - pose.flap * 4.5) + pose.nod * .075;
}

// The breast, throat, head and mantle share one contour even as the neck
// reaches forward in flight, retracts to brake, or turns over the shoulder.
export function articulate(art: ReturnType<typeof pigeonArt>, pose: Plumage, scale: number, facing: number) {
  const { wing, flap, nod, turn, yaw = 1, blink = 0, sweep = 0, stretch = wing } = pose;
  art.animal.style.visibility = "visible";
  art.animal.setAttribute("transform", `translate(${xy(pose.point)}) scale(${scale * facing} ${scale}) rotate(${d(pose.pitch)})`);
  art.far.setAttribute("opacity", d(.9 * clamp(wing * 2)));
  art.tail.setAttribute("transform", `rotate(${d(tailAngle(pose))} -22 -21)`);
  const x = 17 + 17 * stretch + turn;
  const y = -54 + 23 * stretch + Math.max(0, nod) * .17;
  const tilt = Math.max(-28, Math.min(32, nod * yaw));
  const c = Math.cos(tilt * rad), s = Math.sin(tilt * rad);
  const p = (a: number, b: number) => d(x + a * c - b * s) + " " + d(y + b * c + a * s);
  const shoulder = -36 + 2 * stretch;
  const chin = p(7.5, 6);
  const neck = p(-9.7, -.4 - 2 * stretch);
  const chest = 30 + 1.5 * stretch;
  art.body.setAttribute("d", `M-30 -22 C-23 -29 -16 -34 -4 ${shoulder}
    C4 ${shoulder - 3 + 3 * stretch} ${p(-10 - 4 * stretch, 6 - 8 * stretch)} ${neck}
    C${p(-9.4, -7)} ${p(-5.3, -9.6)} ${p(.2, -9.6)}
    C${p(5.2, -9.6)} ${p(7.5, -6.3)} ${p(9.4, -3)}
    Q${p(11.9, 1)} ${chin}
    C${p(5.4, 10)} ${chest + 2.6 * stretch} ${-39 + stretch * 16} ${chest} ${-29 + stretch * 7}
    C${chest} -16 18 ${-9 - stretch * 3} 6 ${-9 - stretch * 3} Q1 ${-7 - stretch * 4} -4 ${-10 - stretch * 3} C-15 -13 -24 -15 -30 -22Z`);
  art.breast.setAttribute("d", [0, 1, 2, 3].map(i =>
    `M${p(-6.9 + i * .6, 5.6 + i * 2.15)}q1.5 2.7 4 3.3m-1.3 -2q1.9 1.6 4.2 1.9m-1.7 -1.6q2.3 1.3 4.2 1.4`).join(""));
  art.breast.setAttribute("opacity", d(.53 * (1 - stretch)));
  art.head.setAttribute("transform", `translate(${d(x)} ${d(y)}) rotate(${d(tilt)})`);
  const front = 1 - Math.abs(yaw);
  const bill = 8.5 * yaw, tip = 17.65 * yaw, spread = 2.5 * front;
  art.cheek.setAttribute("transform", yaw < 0 ? "scale(-1 1)" : "");
  art.cheek.setAttribute("opacity", d(.76 * clamp((Math.abs(yaw) - .25) / .64)));
  art.beak.setAttribute("d", `M${d(bill - spread)} -2 Q${d(tip)} -.3 ${d(tip)} ${d(3.6 + 3 * front)}
    Q${d(tip - yaw * 1.6)} ${d(2.4 + 3.1 * front)} ${d(bill + spread)} .7Z`);
  art.cere.setAttribute("d", `M${d(bill - spread - yaw)} -.6 Q${d(bill - spread + yaw)} -6.3 ${d(bill + spread + 4.4 * yaw)} -.5
    Q${d(bill + spread + 1.6 * yaw)} -.95 ${d(bill - spread - yaw)} .6Z`);
  art.mandible.setAttribute("d", `M${d(bill + spread + 1.2 * yaw)} .15L${d(tip - 2.9 * yaw)} ${d(2 + front * 2.9)}`);
  for (const [eye, side] of [[art.leftEye, -1], [art.rightEye, 1]] as const) {
    const offset = 1.85 * yaw + side * 6.3 * front;
    eye.setAttribute("opacity", d(clamp((side * yaw + .55) / .27)));
    eye.setAttribute("transform", `translate(${d(offset)} -2.1) scale(1 ${d(1 - .93 * blink)})`);
  }
  wingShape(art.farPaths, wing, flap * .88 + .11 + .16 * sweep, sweep, true);
  wingShape(art.wingPaths, wing, flap, sweep, false);
}
