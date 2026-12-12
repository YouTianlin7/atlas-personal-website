import { TAU } from "./time-calendar";
import { path, polar, sample, series, xy } from "./time-ring-geometry";

// All plates are engraved on the same 100-unit disc. Only the larger objects
// carry individual bands, pits or facets. Pinpricks stay legible at a distance.
const brass = "var(--time-etch-brass)";
const ink = "var(--time-etch-carbon)";
const ivory = "#fff6d8";
const paper = "var(--time-background)";
const line = (d: string, color: string, width: number, opacity = 1) =>
  `<path d="${d}" stroke="${color}" stroke-width="${width}" opacity="${opacity}" fill="none"/>`;
const rim = (r: number, color: string, width: number, opacity = 1) =>
  `<circle r="${r}" fill="none" stroke="${color}" stroke-width="${width}" opacity="${opacity}"/>`;

export function noise(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// A latitude curves around the globe, its ends disappearing at the limb.
// Short eddies interrupt the fine bands around an oval storm.
function weather() {
  const rand = noise(117);
  const stripes = series(55, i => {
    const v = (i - 27) / 28;
    const r = Math.sqrt(1 - v * v);
    const points = sample(t => {
      const a = Math.PI * t;
      const x = -50 * r * Math.cos(a);
      const bulge = r * Math.sin(a);
      const y = 49 * v + 10 * bulge;
      const eddy = Math.exp(-(((x + 13) / 16) ** 2 + ((y + 6) / 8) ** 2));
      return [x, y + (y + 6) * eddy * 1.65 + bulge * (.75 * Math.sin(a * 6 + v * 8) + .43 * Math.cos(a * 12 - i * .36))];
    }, 40);
    const color = ["#253943", "#f0d7a5", "#e7e9db", "#69807c", "#faf1d5"][i % 5];
    return line(path(points), color, .43 + rand() ** 2 * 2.45, .26 + rand() * .52);
  }).join("");
  return `${stripes}<g transform="translate(-13 -6) rotate(-4) scale(1 .46)">
    <ellipse rx="9" ry="7" fill="#dbbf8b"/>${rim(10.3, ivory, 1.2)}
    ${line("M8 0C8 10 -11 8 -7 -1S7 -6 4 0S-4 3 -2 0", "#886d4b", 1.65)}
  </g>`;
}

function craters() {
  const rand = noise(710);
  return series(23, i => {
    const [x, y] = polar(rand() * TAU, Math.sqrt(rand()) * 46);
    const r = i < 5 ? 7 + rand() * 5 : 1 + rand() * 4;
    return `<g transform="translate(${xy([x, y])}) scale(${r})">
      <circle r="1" fill="#666c66" opacity=".32"/>
      ${line("M-.98 0A1 1 0 0 1 .62 -.78", "#655b47", .28, .64)}
      ${line("M.95 -.12A1 1 0 0 1 -.43 .84", ivory, .25, .92)}
    </g>`;
  }).join("");
}

// Split the concentric ring into two physical halves. The far side is
// occluded by the globe. Only the near belt casts a shadow across the face.
function rings(near: boolean) {
  const bands = [[67, .85, "#8c7c58"], [72, 4, "#d0bd93"], [75, .9, "#866f48"],
    [80, 5.2, "#c8aa70"], [83, 1.1, ivory], [85, 1.3, "#816947"],
    [89, 2.8, "#c3ae80"], [92, .85, "#968157"], [101, .75, brass]] as const;
  return bands.map(([r, weight, color]) => {
    return line(`M${-r} 0A${r} ${r * .213} 0 0 ${near ? 0 : 1} ${r} 0`,
      color, weight, near ? .95 : .65);
  }).join("");
}

function engravedStar() {
  const rays = series(8, i => {
    const r = i % 2 ? 21 : i % 4 ? 40 : 56;
    return `<g transform="rotate(${i * 45})"><path d="M-5 -5L0 -${r}L5 -5L0 0Z" fill="${brass}"/>
      <path d="M0 -${r - 3}L3.1 -6L0 0Z" fill="${ivory}"/></g>`;
  }).join("");
  return `<g id="time-star-rose">
    ${rim(24, brass, 1.4, .73)}
    <circle r="31" fill="none" stroke="${brass}" stroke-width="2" stroke-dasharray="1 7.116"/>
    ${rays}<circle r="6.8" fill="${paper}" stroke="${brass}" stroke-width="1.8"/>
    <circle r="3" fill="${ink}"/>
    <use href="#time-star-light" transform="scale(45)" opacity="calc(.8 * var(--time-starlight))"/>
  </g>`;
}

export function bodyPlates() {
  const rand = noise(9517);
  const stipple = series(2, n => line(series(520, () =>
    `M${xy(polar(TAU * rand(), 49.5 * Math.sqrt(rand())))}h${(.24 + rand() * 1.45).toFixed(2)}`
  ).join(""), n ? ivory : "#28373b", n ? .85 : .67, n ? .5 : .31)).join("");
  // Broken hatching at the terminator keeps the dark side translucent.
  const hatching = series(18, i => {
    const x = (i - 3) * 3.68;
    return path(sample(q => [x * Math.sin(q * Math.PI), 50 * Math.cos(q * Math.PI)], 36));
  }).join("");
  return `
    <clipPath id="time-globe-cut"><circle r="50"/></clipPath>
    <radialGradient id="time-star-bloom">
      <stop stop-color="#fff5c9" stop-opacity=".85"/>
      <stop offset=".23" stop-color="#ffe4a3" stop-opacity=".29"/>
      <stop offset=".58" stop-color="#fff1d3" stop-opacity=".065"/>
      <stop offset="1" stop-color="#f8dda6" stop-opacity="0"/>
    </radialGradient>
    <g id="time-star-light">
      <circle r="2" fill="url(#time-star-bloom)"/>
      <path d="M0 -1.32L.07 -.06L.92 0L.07 .06L0 1.32L-.07 .06L-.92 0L-.07 -.06Z" fill="#fff3cd"/>
      <circle r=".21" fill="#fffdf3"/>
    </g>
    <linearGradient id="time-ocean" x1="0" x2="0" y1="0" y2="1">
      <stop stop-color="#98aca9"/><stop offset=".20" stop-color="#6e8586"/>
      <stop offset=".37" stop-color="#bdc1af"/><stop offset=".51" stop-color="#486066"/>
      <stop offset=".72" stop-color="#809b9a"/><stop offset="1" stop-color="#415860"/>
    </linearGradient>
    <radialGradient id="time-sphere-light" cx="-.62" cy="0" r="1.68"
       gradientUnits="userSpaceOnUse" gradientTransform="scale(50)">
      <stop stop-color="#fff5ce" stop-opacity=".83"/><stop offset=".35" stop-color="#fff1ce" stop-opacity=".27"/>
      <stop offset=".51" stop-color="#fff5e0" stop-opacity=".04"/><stop offset=".69" stop-color="#2a3a43" stop-opacity=".34"/>
      <stop offset=".97" stop-color="#172833" stop-opacity=".84"/><stop offset="1" stop-color="#455b62" stop-opacity=".73"/>
    </radialGradient>
    <linearGradient id="time-moon-bounce">
      <stop stop-color="#e0f7ff" stop-opacity=".88"/>
      <stop offset=".14" stop-color="#b7def0" stop-opacity=".43"/>
      <stop offset=".42" stop-color="#809caa" stop-opacity=".06"/>
      <stop offset=".83" stop-color="#152e3c" stop-opacity=".33"/>
      <stop offset="1" stop-color="#142d39" stop-opacity=".64"/>
    </linearGradient>
    <g id="time-reflected-light" opacity="var(--time-silver)">
      <circle r="50" fill="url(#time-moon-bounce)"/>
      ${line("M-28 40A49 49 0 0 1 -28 -40", "#e5f7fb", 1.35, .9)}
    </g>
    <g id="time-engraving-grain" stroke-linecap="round">${stipple}</g>
    <g id="time-hemisphere">
      <circle r="50" fill="url(#time-sphere-light)"/>
      ${line(hatching, "#203039", .64, .29)}
      ${line("M-28 40A49 49 0 0 1 -28 -40", ivory, 1.65, .86)}
      ${line("M-8 -47A47 47 0 0 1 32 34", "#cec9ae", .97, .35)}
    </g>
    <g id="time-clouds">${weather()}</g>
    <g id="time-basins">${craters()}</g>
    <g id="time-ring-back">${rings(false)}</g>
    <g id="time-ring-front">${rings(true)}</g>
    ${engravedStar()}
    <g id="time-shard">
      <path d="M-48 -6L-27 -36L7 -45L38 -27L49 6L20 42L-17 36L-39 17Z" fill="#889392" stroke="#626e6b" stroke-width="2.4"/>
      <path d="M-48 -6L-27 -36L7 -45L-8 -11L-39 17Z" fill="#dbd6bc"/>
      <path d="M-8 -11L7 -45L38 -27L22 7Z" fill="#bba77d"/>
      <path d="M-39 17L-8 -11L-17 36ZM22 7L49 6L20 42L-17 36Z" fill="#48575a"/>
      ${line("M-27 -36L-8 -11L-17 36M-8 -11L22 7L49 6M22 7L20 42M-39 17L-8 -11", ivory, 2.3, .75)}
      ${line("M-39 -7L-29 -22M-34 -4L-24 -20M-29 -2L-19 -18M-24 0L-14 -16", "#716955", 2, .8)}
    </g>`;
}

export const bodies = [
  // Rail, initial station, radius, orbital period in seconds, date response, motif.
  // Keep the main rail at one radian per calendar turn. The near brass rail
  // runs retrograde while idle. Its response is deliberately offset from
  // 4 × 2π / 12 so a one-year step won't swap planets in the same position.
  [0, .185, 15, 3630, 1, "luna"],
  [0, .738, 16, 2910, 1, "rose"],
  [1, .66, 12, -3450, .62, "atlas"],
  [1, .089, 3.5, -2900, .62, "gold"],
  [2, .434, 3.7, 11400, .18, "gold"],
  [2, .153, 1.8, 14600, .18, "ink"],
  [3, .787, 3.25, -10100, .24, "ink"],
  [4, .826, 40, -870, 1.86, "rings"],
  [5, .52, 4.7, 9200, .23, "star"],
  [0, .944, 9.1, 3340, 1, "shard"],
] as const;
type Motif = (typeof bodies)[number][5];
const foreground = ["rings", "luna", "atlas", "rings", "atlas", "luna"] as const;

function globe(motif: Motif) {
  const ringed = motif === "rings";
  const rocky = motif === "luna";
  const color = rocky ? "#cec5ad" : "url(#time-ocean)";
  const plate = rocky ? "basins" : "clouds";
  const armillary = motif === "atlas" ? `
    <ellipse rx="19" ry="50" stroke="${ivory}" stroke-width="2" fill="none"/>
    <ellipse rx="50" ry="17" stroke="${ivory}" stroke-width="2" fill="none"/>
    ${line("M0 -65V65M-63 0H63", brass, 1.5)}
    ${rim(65, brass, 1.8)}<circle cx="65" r="6" fill="${brass}"/>` : "";
  const moonlet = ringed ? `<g data-moonlet>
      <circle r="5.9" fill="#b9b59f" stroke="${ink}" stroke-width=".75"/>
      <use href="#time-hemisphere" transform="scale(.115)" clip-path="url(#time-globe-cut)"/>
    </g>` : "";
  return `${moonlet}<g data-globe>
    ${ringed ? '<use href="#time-ring-back"/>' : ""}
    <g clip-path="url(#time-globe-cut)">
      <circle r="50" fill="${color}"/>
      <use href="#time-${plate}"/>
      <use href="#time-engraving-grain"/>
      <use data-illumination href="#time-hemisphere" opacity="calc(1 - .5 * var(--time-sunset))"/>
      <use data-reflection href="#time-reflected-light"/>
      ${ringed ? line("M-58 17Q0 25 58 16", "#162f39", 6, .35) : ""}
    </g>
    ${rim(50, "#617370", ringed ? .72 : 1.68, .87)}
    ${ringed ? '<use href="#time-ring-front"/>' : armillary}
  </g>`;
}

function asteroidBelt() {
  const rand = noise(28);
  const chips = series(16, i => {
    const t = (i / 15 - .5) * 112;
    const x = t > 0 ? t + 42 : t - 45;
    const y = (rand() - .5) * 27 - .0015 * x * x;
    const size = i % 4 === 0 ? .145 : .019 + .046 * rand();
    return `<use href="#time-shard" transform="translate(${xy([x, y])}) scale(${size}) rotate(${rand() * 360})"/>`;
  }).join("");
  return `<g transform="rotate(-32)">${chips}<use href="#time-shard"/></g>`;
}

function motifPrint(kind: Motif) {
  switch (kind) {
    case "ink": case "gold": return `<circle r="50" fill="var(--time-star-${kind === "ink" ? "ice" : "gold"})"/>`;
    case "rose": return '<use href="#time-star-rose"/>';
    case "star": return `<path d="M0 -62Q3 -3 42 0Q3 3 0 62Q-3 3 -42 0Q-3 -3 0 -62Z" fill="var(--time-star-gold)"/>
      <use href="#time-star-light" transform="scale(58)" opacity="var(--time-starlight)"/>`;
    case "shard": return asteroidBelt();
    default: return globe(kind);
  }
}

export function satellites(rail: number, unit: number) {
  return bodies.map(([index, , radius, , , motif], id) => {
    if (rail !== index) return "";
    const near = rail === 4;
    const count = near ? 12 : 6;
    return series(count, station => {
      const kind: Motif = near ? foreground[station % foreground.length]
        : station % 3 === 0 ? motif : station % 2 === 0 ? "gold" : "star";
      const size = radius * unit * (near ? [1, .67, .64][station % 3] : [1, .46, .52, .87, .35, .58][station]);
      return `<g data-sky-body="${id}" data-star-track="${rail}" data-station="${station}" data-kind="${kind}"
          data-angle="${station * TAU / count}" data-radius="${size}">
          <g data-sky-figure>${motifPrint(kind)}</g>
        </g>`;
    }).join("");
  }).join("");
}
