// One clock for the print, including the lettering. The archive has already
// drawn every contour by the time the first colour touches the paper.
function fade(start: number, end: number, t: number) {
  const x = Math.max(0, Math.min(1, (t - start) / (end - start)));
  return x * x * (3 - 2 * x);
}

// All exposure curves share the cord's reversible clock. The foil loses
// its reflection before the silver edge, stars and fine dust take the light.
export function twilightAt(t: number) {
  return {
    sunset: fade(.045, .675, t),
    silver: fade(.27, .92, t),
    starlight: fade(.345, .854, t),
    stardust: fade(.51, .99, t),
  };
}

export function printAt(t: number) {
  return {
    paper: fade(0, .52, t),
    halo: fade(0, .51, t),
    rays: fade(.07, .51, t),
    dust: fade(.05, .72, t),
    dials: fade(.21, .76, t),
    distant: fade(.225, .69, t),
    lunar: fade(.39, .92, t),
    middle: fade(.36, .86, t),
    near: fade(.485, .978, t),
    pendant: fade(.58, .944, t),
    markers: fade(.55, .94, t),
    heading: fade(.6, .96, t),
    date: fade(.68, 1, t),
  };
}

type Channels = keyof ReturnType<typeof printAt>;
type Wash = "solar" | "lunar";
const divisions = 24;

// Delay the outer stops, with enough overlap that there is no moving seam.
// Each point on the crescent takes nearly half the print to reach full ink.
export function pigment(t: number, distance: number, wash: Wash) {
  const start = wash === "solar" ? .18 * distance : .084 + .31 * distance;
  return fade(start, start + (wash === "solar" ? .396 + .15 * distance : .55), t);
}

// Two hands of light start at the upper index and meet at the lower one.
export function rayAt(t: number, turn: number) {
  const angle = 2 * Math.abs((turn + .75) % 1 - .5);
  const start = .12 + .28 * angle;
  return fade(start, start + .248, t);
}

// A very thin gold reflection follows the wet ink, then evaporates.
export function sheen(t: number, distance: number) {
  const peak = .434 + .367 * distance;
  return 1 - fade(0, .14, Math.abs(t - peak));
}

export function washMask(name: Wash) {
  const solar = name === "solar";
  const size = solar ? 42 : 630;
  const stops = (color: string) => Array.from({length: divisions + 1}, (_, i) =>
    `<stop offset="${i / divisions}" stop-color="${color}" stop-opacity="0"/>`).join("");
  const coords = solar ? 'cx="0" cy="0" r="37"' : 'cx="-70" cy="552" r="805"';
  return `
    <radialGradient id="time-${name}-ink" gradientUnits="userSpaceOnUse" ${coords}>${stops("white")}</radialGradient>
    ${solar ? "" : `<radialGradient id="time-wet-gold" gradientUnits="userSpaceOnUse" ${coords}>${stops("#ffe7a4")}</radialGradient>`}
    <mask id="time-${name}-wash" maskUnits="userSpaceOnUse" style="mask-type:alpha"
        x="-${size}" y="-${size}" width="${2 * size}" height="${2 * size}">
      <rect x="-${size}" y="-${size}" width="${2 * size}" height="${2 * size}" fill="url(#time-${name}-ink)"/>
    </mask>`;
}

export function bindPrint(host: SVGGElement) {
  const rays = host.querySelectorAll<SVGGElement>("[data-time-ray]");
  const gold = host.querySelectorAll<SVGStopElement>("#time-wet-gold stop");
  const layers = Array.from(host.querySelectorAll<SVGGElement>("[data-time-print]"),
    node => ({node, channel: node.dataset.timePrint as Channels}));
  const washes = (["solar", "lunar"] as const).map(name => ({
    name, layer: host.querySelector<SVGGElement>(`[data-wash="${name}"]`)!,
    stops: host.querySelectorAll<SVGStopElement>(`#time-${name}-ink stop`),
  }));
  function set(node: SVGElement, attribute: string, value: string) {
    if (node.getAttribute(attribute) !== value) node.setAttribute(attribute, value);
  }
  // The travelling dial carries its original face a little longer than the
  // ink on the other orbits. Ordinary formation shares a single exposure.
  let previous = 1, previousSun = 1;
  return (t: number, channels: ReturnType<typeof printAt>, solar = t) => {
    if (previous === t && solar === previousSun) return;
    if (solar < .65 || previousSun < .65) {
      rays.forEach((node, i) => {
        const growth = rayAt(solar, i / rays.length);
        set(node, "transform", `scale(${growth.toFixed(4)} 1)`);
      });
    }
    if (t < .95 || previous < .95) {
      gold.forEach((stop, i) => set(stop, "stop-opacity", sheen(t, i / divisions).toFixed(4)));
    }
    previous = t;
    previousSun = solar;
    const sun = solar === t ? channels : printAt(solar);
    for (const {node, channel} of layers) {
      const exposure = channel === "rays" || channel === "halo" ? sun : channels;
      set(node, "opacity", exposure[channel].toFixed(4));
    }
    for (const {name, layer, stops} of washes) {
      // Return to the unmasked engraving for idle motion and dragging.
      const ink = name === "solar" ? solar : t;
      if (pigment(ink, 1, name) === 1) {
        layer.removeAttribute("mask");
        continue;
      }
      set(layer, "mask", `url(#time-${name}-wash)`);
      stops.forEach((stop, i) => set(stop, "stop-opacity", pigment(ink, i / divisions, name).toFixed(4)));
    }
  };
}
