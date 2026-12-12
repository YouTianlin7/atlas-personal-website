import { t } from "./locale";
import { openingEase as smooth, openingLayout, openingLineCount, openingLinePath } from "./opening-motion";
import { openingFlight, openingTiming as timing } from "./opening-timing";

const lines = Array.from({ length: openingLineCount }, (_, i) =>
  `<path class="intro-filament${i % 6 === 0 ? " filament-brass" : ""}" d="${openingLinePath(i, 0, 1080, 620)}"/>`,
).join("");

export const introMarkup = `<section id="boot" class="boot you-intro" aria-label="${t("You 开场", "You opening sequence")}">
  <div class="intro-stock" aria-hidden="true"></div>
  <svg class="intro-plate" viewBox="-540 -310 1080 620" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="you-ink-depth" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff" class="intro-depth-far"/>
        <stop offset=".24" stop-color="#fff" class="intro-depth-mid"/>
        <stop offset=".55" stop-color="#fff"/>
      </linearGradient>
      <mask id="you-ink-mask" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#you-ink-depth)"/></mask>
    </defs>
    <g class="intro-engraving" mask="url(#you-ink-mask)">${lines}</g>
  </svg>
  <div class="intro-title" aria-hidden="true"><div class="intro-word"><span>Y</span><span>o</span><span>u</span></div><i class="intro-baseline"></i></div>
</section>`;

export const introDuration = timing.duration;
export const sceneEntry = timing.sceneEntry;
export const signatureTime = timing.letters[1] + .28;

export function introPaper(time: number, replay = false) {
  const settle = replay ? smooth(0, .7, time) : 1;
  return settle * (1 - smooth(...timing.paperOut, time));
}

export function introFlight(time: number) {
  return openingFlight(time);
}

type IntroNodes = { filaments: NodeListOf<SVGPathElement> };
let nodes: IntroNodes | undefined;
let lastStage: HTMLElement | undefined;
let lastTrace = -1;

export function paintIntro(stage: HTMLElement, time: number, paper: number, flight = introFlight(time)) {
  const style = stage.style;
  if (stage !== lastStage) {
    nodes = {
      filaments: stage.querySelectorAll<SVGPathElement>(".intro-filament"),
    };
    lastStage = stage;
    lastTrace = -1;
  }
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  const layout = openingLayout(width, height, time);
  if (time < timing.paperOut[1] || lastTrace < timing.paperOut[1]) {
    nodes?.filaments.forEach((path, i) => {
      path.setAttribute("d", openingLinePath(i, time, width, height));
      // Entry is real movement from outside the viewport. Only the later
      // perspective handoff fades ink into the already-visible archive.
      const leave = 1 - smooth(timing.lineOut[0] + i * .006, timing.lineOut[1] + i * .006, time);
      path.style.opacity = leave.toFixed(4);
    });
    lastTrace = time;
  }
  style.setProperty("--you-title-size", `${layout.typeSize}px`);
  style.setProperty("--you-title-x", `${layout.titleX}px`);
  // The original strokes become the ink mark themselves. They never hide
  // behind a filled replacement, and the same paths then unwind into depth.
  const merge = smooth(...timing.inkMerge, time) * (1 - smooth(...timing.inkRelease, time));
  style.setProperty("--you-merge", `${(merge * 100).toFixed(3)}%`);
  style.setProperty("--you-stroke", (.82 - .2 * merge).toFixed(3));
  style.setProperty("--you-stroke-strong", (1.1 - .48 * merge).toFixed(3));
  style.setProperty("--you-depth", smooth(...timing.depth, time).toFixed(4));
  for (let i = 0; i < 3; i++) style.setProperty(`--you-letter-${i}`, smooth(timing.letters[0] + i * .14, timing.letters[1] + i * .14, time).toFixed(4));
  style.setProperty("--you-rule", (smooth(...timing.ruleIn, time) * (1 - smooth(...timing.ruleOut, time))).toFixed(4));
  style.setProperty("--you-title-exit", smooth(...timing.titleOut, time).toFixed(4));
  // Reveal the foreground first, in the same direction as the paper spines.
  // There is no separate portal, circular cut or reset before the live camera.
  style.setProperty("--you-curtain", `${(111 - 137 * smooth(...timing.curtain, time)).toFixed(3)}%`);
  stage.parentElement?.style.setProperty("--you-paper", paper.toFixed(4));
  style.setProperty("--you-atmosphere", smooth(4 / 7, 6.8 / 7, flight).toFixed(4));
  // The next-space control lives outside the scaled archive stage.
  const hud = stage.closest<HTMLElement>("#parallel-site") ?? stage;
  hud.style.setProperty("--you-hud", smooth(...timing.hud, time).toFixed(4));
}
