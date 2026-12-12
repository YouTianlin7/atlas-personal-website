import { bodyPlates, noise, satellites } from "./time-ring-bodies";
import { washMask } from "./time-ring-print";
import { TAU } from "./time-calendar";
import {
  mix, moonPath, path, polar, sample, series, sun, xy,
  type EtchInk, type Point, type RingTrace, type Sky,
} from "./time-ring-geometry";
export type { Point, RingTrace } from "./time-ring-geometry";

// Shared by the paper-spine transition and the finished engraving.
export const etchInk = {
  carbon: ["#38494f", "#c5d0cf"],
  soft: ["#a4a8a4", "#909997"],
  press: ["#667679", "#a0aaa7"],
  brass: ["#a88a53", "#c8b491"],
  light: ["#f3efe0", "#f0e5c7"],
} as const satisfies Record<EtchInk, readonly [string, string]>;
const ink = (key: EtchInk) => `var(--time-etch-${key})`;
const palette = Object.entries(etchInk).map(([k, [day, night]]) =>
  `--time-etch-${k}:color-mix(in srgb,${day},${night} var(--time-night))`).join(";");
const paper = "var(--time-background)";
const polarLine = (a: number, inner: number, outer: number) => path([polar(a, inner), polar(a, outer)]);
const chord = (r: number, a: number, b: number) => path(sample(t => polar(mix(a, b, t), r), 68));
const curve = (d: string, width: number, opacity: number, color = "currentColor", attrs = "") =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" opacity="${opacity}" ${attrs}/>`;
const rim = (r: number, width: number, opacity: number, color = "currentColor") =>
  `<circle r="${r}" fill="none" stroke="${color}" stroke-width="${width}" opacity="${opacity}"/>`;
const stroke = (rail: RingTrace, props = "") => curve(path(rail.points), rail.weight, rail.opacity, ink(rail.ink), props);
const sparkle = "M0 -1Q.056 -.062 .68 0Q.056 .062 0 1Q-.056 .062 -.68 0Q-.056 -.062 0 -1Z";

function starfield({ w, h, unit }: Sky) {
  const rand = noise(1007);
  const clouds = series(4, () => "");
  const glints: string[] = [];
  // A sparse, oblique belt of fine pinpricks mixed into the paper.
  for (let i = 0; i < Math.min(2900, w * h / 438); i++) {
    const x = rand(), y = i % 4 === 0 ? rand() : .87 - .81 * x + .24 * (rand() + rand() + rand() - 1.5);
    const group = Math.floor(rand() ** 2 * 4);
    const point = xy([x * w, y * h]);
    clouds[group] += `M${point}h.01`;
    if (group === 3 && i % 9 === 0)
      glints.push(`M${point}m0 -2v4m-1.42 -2h2.84`);
  }
  const crosses = [
    [.078, .431, 3.8], [.208, .91, 4], [.139, .193, 7.5], [.497, .38, 4.5],
    [.531, .16, 3.6], [.695, .24, 11], [.914, .59, 8.6], [.747, .877, 4], [.897, .798, 3.3],
  ].map(([x, y, r], i) => `<g transform="translate(${xy([x * w, y * h])}) scale(${r * unit})" fill="${ink(i % 3 === 0 ? "carbon" : "brass")}">
    ${i === 5 || i === 6 ? '<use href="#time-star-rose" transform="scale(.02)"/>' :
      `<path d="${sparkle}"/>${i % 3 !== 2 ? "" : rim(1.63, .08, .68, ink("brass"))}
        <use href="#time-star-light" opacity="calc(${i % 3 ? .85 : .55} * var(--time-${i % 2 ? "stardust" : "starlight"}))"/>`}
  </g>`).join("");
  return `<g data-starfield data-time-print="dust" stroke-linecap="round">
    ${clouds.map((d, i) => curve(d, (.65 + i * .29) * unit, .26 + i * .088,
      i === 3 ? "var(--time-star-gold)" : "var(--time-star-ice)")).join("")}
    <g opacity="var(--time-stardust)">${curve(glints.join(""), .56 * unit, .67, "#f5e4bd")}</g>
    <g opacity="calc(.76 + .24 * var(--time-starlight))">${crosses}</g>
    <g data-meteor-sky pointer-events="none"></g>
  </g>`;
}

function solarPrint() {
  const gold = "var(--time-sun-gold)";
  const rays = series(120, i => {
    const r = i % 10 === 0 ? (i % 30 ? 67 : 82) : i % 5 === 0 ? 59 : 51 + 4 * (i % 2);
    const mark = i % 10 === 0
      ? `<path d="M0 -.616L${r - 44} 0L0 .616Z" fill="${gold}"/>`
      : curve(`M1 0H${r - 44}`, i % 5 ? .32 : .65, i % 5 ? .69 : .92);
    return `<g transform="rotate(${i * 3}) translate(44 0)"><g data-time-ray>${mark}</g></g>`;
  }).join("");
  const rand = noise(722);
  const grain = series(1200, () => `M${xy(polar(rand() * TAU, Math.sqrt(rand()) * 36.4))}h${(.1 + rand() * .65).toFixed(2)}`).join("");
  const lines = series(26, i => curve(chord(18 + i * .72, -1.26 + .046 * i, 1.08 + i * .076), .32, .56)).join("");
  return `<g data-ring-layer="day" color="${gold}">
    <g data-time-print="halo"><circle r="114" fill="url(#time-halo)" opacity="calc(1 - .94 * var(--time-sunset))"/></g>
    <g data-time-print="rays"><g opacity="calc(1 - .26 * var(--time-sunset))">
      ${curve(chord(76, -2.91, -.87), .38, .79)}
      ${curve(chord(77.8, -2.65, -1.96), .32, .71)}
      ${curve(chord(71, .18, 1.83), .41, .74)}
      ${rim(57, .41, .7)}
      ${rays}
      ${series(12, i => `<circle cx="${i % 3 ? 70 : 85}" r="${i % 3 ? .78 : 1.08}" transform="rotate(${i * 30})" fill="${gold}"/>`).join("")}
    </g></g>
    <g data-wash="solar">
      <circle r="39.2" fill="${paper}"/>
      <circle r="37" fill="url(#time-sun-face)"/>
      <g opacity="calc(1 - .62 * var(--time-sunset))">
        ${curve(grain, .42, .57, ink("light"))}
        ${lines}
        ${rim(34.8, .43, .83, ink("light"))}
      </g>
      <circle r="37" fill="url(#time-foil-glow)" opacity="calc(1 - .91 * var(--time-sunset))"/>
      <g data-dial-ambient>
        ${curve(chord(31.8, 1.71, 5.6), .5, .88, ink("light"))}
        ${curve(chord(29, 1.98, 3.48), .43, .72)}
        ${curve(chord(21, 4.12, 6.72), .54, .82, ink("light"))}
        <circle cx="-31.8" r="1.14" fill="${ink("light")}"/>
      </g>
      ${rim(4.6, .48, .8)}
      <circle r="1.7" fill="${ink("light")}"/>
    </g>
    <g data-sun-rails opacity="calc(1 - .28 * var(--time-sunset))">${sun.map(rail => stroke(rail)).join("")}</g>
  </g>`;
}

function lunarPrint(moon: RingTrace[]) {
  const rand = noise(371);
  const ivory = ink("light");
  const gild = "var(--time-lunar-gold)";
  const fibres = series(115, i => {
    const a = .16 + rand() * 1.7;
    const r = 490 + i * .95;
    return curve(chord(r, a, a + .1 + rand() * 1.4), rand() * .6 + .2, .08 + rand() * .32, i % 3 ? ivory : "#101c24");
  }).join("");
  const grain = series(4, i => {
    const p = series(1800, () => {
      const a = .13 + rand() * 2.4;
      const r = 492 + 108 * Math.sqrt(rand());
      return polarLine(a, r, r + .35 + rand() * .7);
    }).join("");
    return curve(p, .49 + i * .22, .21 + i * .085, i % 2 ? ivory : "#0b151a");
  }).join("");
  // The moving divisions are cut out by the real changing lunar silhouette.
  const scale = series(3, rank => curve(series(720, i => {
    const level = i % 15 === 0 ? 2 : i % 5 === 0 ? 1 : 0;
    return rank === level ? polarLine(i * TAU / 720, 593, [589.7, 586, 579][rank]) : "";
  }).join(""), [.53, .78, 1.1][rank], [.67, .84, .93][rank], rank === 2 ? gild : ivory)).join("");
  const indices = series(24, i =>
    `<g transform="rotate(${i * 15}) translate(566 0)" fill="${gild}">
      ${i % 3 === 0 ? rim(8, .63, .94, gild) + rim(11, .38, .57, ivory) +
        `<path d="${sparkle}" transform="rotate(90) scale(16)"/><circle r="1.5" fill="${ivory}"/>` :
        `<circle r="1.9"/>${rim(4.4, .55, .82, ivory)}`}
    </g>`).join("");
  return `<g data-ring-layer="month">
    <defs>
      <path id="time-etch-lunar-outline" d="${moonPath(moon)}"/>
      <clipPath id="time-etch-lunar-cut"><use href="#time-etch-lunar-outline"/></clipPath>
    </defs>
    <g data-time-print="distant">
      ${rim(476, .75, .59, ink("press"))}
      ${series(5, i => `<g data-moon-star="${i}"><path d="${sparkle}" transform="scale(${i % 2 ? 6.5 : 10})" fill="var(--time-star-gold)"/><circle r="1.25" fill="${paper}"/>
        <use href="#time-star-light" transform="scale(${i % 2 ? 6.5 : 10})" opacity="var(--time-starlight)"/></g>`).join("")}
    </g>
    <g data-wash="lunar">
      <g data-lunar-shadow fill="var(--time-cast)" opacity="calc(1 - .72 * var(--time-silver))">
        ${series(5, i => `<use href="#time-etch-lunar-outline" transform="translate(0 ${i * 1.55})" opacity="${.013 * (6 - i)}"/>`).join("")}
      </g>
      <use href="#time-etch-lunar-outline" fill="none" stroke="url(#time-silver)" stroke-width="104" stroke-linejoin="round" mask="url(#time-moon-air)" opacity="calc(.16 * var(--time-silver))"/>
      <g clip-path="url(#time-etch-lunar-cut)">
        <use href="#time-etch-lunar-outline" fill="url(#time-slate)"/>
        <use href="#time-etch-lunar-outline" fill="url(#time-silver)" opacity="calc(.9 * var(--time-silver))"/>
        ${fibres}${grain}
        <use href="#time-etch-lunar-outline" fill="url(#time-moon-metal)"/>
        <use href="#time-etch-lunar-outline" fill="url(#time-wet-gold)" opacity=".18"/>
        ${rim(594.4, 2.8, .91, "url(#time-wet-gold)")}${rim(560, .95, .75, "url(#time-wet-gold)")}
        <g data-time-print="lunar">
          ${rim(595.4, 1.1, .9, gild)}${rim(576, .65, .68, ivory)}
          ${rim(554, .73, .86, gild)}${rim(551, .42, .81, ivory)}
          <g data-lunar-scale>${scale}${indices}</g>
          <use href="#time-etch-lunar-outline" fill="none" stroke="url(#time-edge-light)" stroke-width="4.25"/>
          <use href="#time-etch-lunar-outline" fill="none" stroke="url(#time-silver-pass)" stroke-width="5.6"/>
        </g>
      </g>
    </g>
    <g style="--time-etch-brass:color-mix(in srgb,#a88a53,#ffefc9 var(--time-silver-pct))">
      ${moon.map((rail, i) => stroke(rail, "data-lunar-rail" + (i === 0 ? " data-moon-edge" : ""))).join("")}
    </g>
  </g>`;
}

function railPrint(sky: Sky, index: number) {
  const { trace, point, angleAtX } = sky.rails[index];
  const color = ink(trace.ink);
  const local = (x: number, offset = 0) => point(angleAtX(x), offset);
  const preview = (a: number, b: number, offset: number) =>
    path(sample(q => local(mix(a, b, q), offset * sky.unit)));
  function ruler(a: number, b: number, offset: number) {
    const n = Math.round((b - a) * sky.w / (6 * sky.unit));
    const ticks = series(n + 1, i => {
      const t = angleAtX(mix(a, b, i / n));
      const [x, y] = point(t, offset * sky.unit);
      const [x2, y2] = point(t + .001);
      const [x1, y1] = point(t - .001);
      const span = (i % 5 === 0 ? 6.5 : 2.9) * Math.sign(offset) * sky.unit / Math.hypot(x2 - x1, y2 - y1);
      return path([[x, y], [x + span * (y2 - y1), y - span * (x2 - x1)]]);
    }).join("");
    return curve(preview(a, b, offset), .63, .76) + curve(ticks, .78, .82);
  }
  const gauges = [
    () => ruler(-.01, .156, 10) + ruler(.646, .893, 11) + curve(preview(-.02, 1.03, -3.2), .58, .48),
    () => curve(preview(-.05, 1.03, 6), .65, .77, color, 'stroke-dasharray="1 5"') + ruler(.784, 1.01, -12),
    () => ruler(.175, .318, -18) + curve(preview(.07, .666, -9), .59, .47),
    () => curve(preview(.31, .75, 4), .66, .76, color, 'stroke-dasharray="2 5"'),
    () => ruler(.502, .770, 14) + curve(preview(.29, 1.1, -3.4), .81, .74) +
      curve(preview(.34, 1.1, 3.8), .81, .59) +
      curve(preview(.47, 1.09, 6.8), 1.12, .92, color, 'stroke-dasharray="1 5"') +
      curve(preview(.28, 1.08, -12.9), .54, .57),
    () => "",
  ];
  const registers = [
    [.029, .91], [.49, .823], [.246, .52], [.646], [.62, .942], [.817],
  ][index].map(x => `<g transform="translate(${xy(local(x))}) scale(${sky.unit})">
      <circle r="3.3" fill="${paper}" stroke="currentColor" stroke-width=".79"/>
      <circle r="1.1" fill="currentColor"/>
    </g>`).join("");
  return `<g data-orbit-plane="${index}" color="${color}">
    ${index === 0 ? `<g data-time-print="dials">${curve(path(trace.points), 5, .89, paper, "data-orbit-clear")}</g>` : ""}
    ${index === 4 ? `<g data-time-print="dials">${curve(path(trace.points), 6 * sky.unit, .44, "var(--time-orbit-bed)")}</g>` : ""}
    ${stroke(trace, index === 0 ? "data-orbit-primary" : "")}
    <g data-time-print="dials">
      <g opacity="${[1, .83, .67, .56, 1, .52][index]}">${gauges[index]()}${registers}</g>
      ${index === 0 || index === 4 ? curve(path(trace.points), index === 0 ? 1.45 : 1.8, 1, "url(#time-rail-light)", index === 0 ? "data-orbit-glint" : "") : ""}
    </g>
    <g data-time-print="${index === 4 ? "near" : index < 2 ? "middle" : "distant"}">${satellites(index, sky.unit)}</g>
  </g>`;
}

export function renderRingArtwork(sky: Sky, moon: RingTrace[]) {
  return `
    <defs>
      <style>
        .time-ring__material {
          ${palette};
          --time-sunset-pct: calc(100% * var(--time-sunset));
          --time-silver-pct: calc(100% * var(--time-silver));
          --time-stars-pct: calc(100% * var(--time-starlight));
          --time-sun-gold:color-mix(in srgb,#a88a53,#b89b6d var(--time-sunset-pct));
          --time-sun-high:color-mix(in srgb,#f8eabd,#b49261 var(--time-sunset-pct));
          --time-sun-low:color-mix(in srgb,#c8a05b,#574839 var(--time-sunset-pct));
          --time-lunar-gold:color-mix(in srgb,#e5cd95,#fff0cf var(--time-silver-pct));
          --time-star-gold:color-mix(in srgb,var(--time-etch-brass),#ffe4a8 var(--time-stars-pct));
          --time-star-ice:color-mix(in srgb,var(--time-etch-carbon),#e2f5ff calc(100% * var(--time-stardust)));
          --time-cast:color-mix(in srgb,#443d30,#0e1618 var(--time-night));
          --time-orbit-bed:color-mix(in srgb,#dfd5ba,#6a604d var(--time-night));
          --time-halo:color-mix(in srgb,#ffedc5,#f6cb86 var(--time-night));
        }
      </style>
      ${washMask("solar")}
      ${washMask("lunar")}
      <linearGradient id="time-sun-face" x1="37" y1="0" x2="-37" y2="0" gradientUnits="userSpaceOnUse">
        <stop stop-color="var(--time-sun-high)"/><stop offset="1" stop-color="var(--time-sun-low)"/>
      </linearGradient>
      <linearGradient id="time-slate" x1="0" x2=".95" y1=".33" y2=".82">
        <stop stop-color="color-mix(in srgb,#829091,#b3c7c7 var(--time-silver-pct))"/>
        <stop offset=".5" stop-color="color-mix(in srgb,#43595f,#72949f var(--time-silver-pct))"/>
        <stop offset=".8" stop-color="color-mix(in srgb,#354950,#476575 var(--time-silver-pct))"/>
        <stop offset="1" stop-color="color-mix(in srgb,#58696a,#7b929c var(--time-silver-pct))"/>
      </linearGradient>
      <radialGradient id="time-silver" gradientUnits="userSpaceOnUse" cx="0">
        <stop stop-color="#b5dfef" stop-opacity="0"/>
        <stop offset=".34" stop-color="#b8deeb" stop-opacity=".22"/>
        <stop offset=".47" stop-color="#d5eff6" stop-opacity=".69"/>
        <stop offset=".5" stop-color="#fffae5" stop-opacity=".97"/>
        <stop offset=".56" stop-color="#daeff3" stop-opacity=".67"/>
        <stop offset=".72" stop-color="#c1dfec" stop-opacity=".31"/>
        <stop offset="1" stop-color="#b1d9e8" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="time-horns" gradientUnits="userSpaceOnUse" x1="-590" x2="590" y1="0" y2="0">
        <stop stop-color="white" stop-opacity="0"/>
        <stop offset=".14" stop-color="white"/><stop offset=".86" stop-color="white"/>
        <stop offset="1" stop-color="white" stop-opacity="0"/>
      </linearGradient>
      <mask id="time-moon-air" maskUnits="userSpaceOnUse" x="-600" y="0" width="1200" height="670">
        <rect x="-600" width="1200" height="670" fill="url(#time-horns)"/>
      </mask>
      <linearGradient id="time-silver-pass" gradientUnits="userSpaceOnUse" x1="600" y1="0" x2="-600" y2="0">
        ${series(21, i => {
          const at = (.22 + .56 * i / 20).toFixed(3);
          return `<stop offset="${i / 20}" stop-color="#fff8d9" stop-opacity="clamp(0, 1 - 5 * max(var(--time-silver) - ${at}, ${at} - var(--time-silver)), 1)"/>`;
        }).join("")}
      </linearGradient>
      <radialGradient id="time-halo">
        <stop offset=".29" stop-color="var(--time-halo)" stop-opacity=".38"/>
        <stop offset=".57" stop-color="var(--time-halo)" stop-opacity=".16"/>
        <stop offset="1" stop-color="var(--time-halo)" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="time-foil-glow" r="36" gradientUnits="userSpaceOnUse">
        <stop stop-color="#fff7de" stop-opacity=".78"/>
        <stop offset="1" stop-color="#ffefd0" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="time-moon-metal" x1="-520" y1="0" x2="520" y2="0" gradientUnits="userSpaceOnUse">
        <stop stop-color="#132f3d" stop-opacity=".23"/>
        <stop offset=".28" stop-color="#193340" stop-opacity=".03"/>
        <stop offset=".48" stop-color="#d8e2d4" stop-opacity=".12"/>
        <stop offset=".52" stop-color="color-mix(in srgb,#ffe4ae,#e0f6ff var(--time-silver-pct))" stop-opacity=".235"/>
        <stop offset=".57" stop-color="#cfdad3" stop-opacity=".12"/>
        <stop offset=".8" stop-color="#152e3b" stop-opacity=".26"/>
        <stop offset="1" stop-color="#142c36" stop-opacity=".08"/>
      </linearGradient>
      <radialGradient id="time-edge-light" r="255" gradientUnits="userSpaceOnUse">
        <stop stop-color="color-mix(in srgb,#fffce1,#fcffff var(--time-silver-pct))"/>
        <stop offset=".54" stop-color="color-mix(in srgb,#fae8b3,#d6eff4 var(--time-silver-pct))" stop-opacity=".47"/>
        <stop offset="1" stop-color="var(--time-lunar-gold)" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="time-rail-light" r="${sky.w * .24}" gradientUnits="userSpaceOnUse">
        <stop stop-color="#fff2c6"/><stop offset=".25" stop-color="#dcb067" stop-opacity=".98"/>
        <stop offset="1" stop-color="#d1ac6d" stop-opacity="0"/>
      </radialGradient>
      ${bodyPlates()}
    </defs>
    ${starfield(sky)}
    <g data-ring-layer="year">
      ${[2, 5, 3, 1].map(i => railPrint(sky, i)).join("")}
      <g data-distant-flight pointer-events="none"></g>
      ${solarPrint()}
      ${lunarPrint(moon)}
      ${railPrint(sky, 0)}
      ${railPrint(sky, 4)}
    </g>`;
}
