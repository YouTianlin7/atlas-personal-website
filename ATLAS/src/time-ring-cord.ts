import { t } from "./locale";
import { clamp, series } from "./time-ring-geometry";
import { twilightAt } from "./time-ring-print";
import "./time-ring-cord.css";

function pendant() {
  const tips = series(8, i => {
    const length = i % 2 ? 10.1 : i % 4 ? 15.6 : 19;
    const spread = i % 2 ? 2.8 : 4.7;
    return `<g transform="rotate(${i * 45})">
      <path d="M0 -${length}L${spread} -4L0 0L-${spread} -4Z" fill="url(#time-pin-brass)" stroke="var(--pin-edge)" stroke-width=".58"/>
      <path d="M0 -${length - .9}L-${spread - .5} -4L0 -1Z" fill="#fff3cd" opacity=".92"/>
    </g>`;
  }).join("");
  return `<svg viewBox="-30 -31 60 62" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="time-pin-brass" x1="0" x2="1" y1="0" y2="1">
        <stop stop-color="#f8dfa2"/><stop offset=".58" stop-color="#c5a066"/><stop offset="1" stop-color="#8f6633"/>
      </linearGradient>
      <radialGradient id="time-pin-fire">
        <stop stop-color="#fff5c3"/><stop offset=".4" stop-color="#f4d396" stop-opacity=".44"/>
        <stop offset="1" stop-color="#ebc076" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <g class="time-pull__thread" stroke="var(--pin-edge)">
      <path d="M0 -370V-26" stroke="transparent" stroke-width="22"/>
      <path d="M0 -370V-30" stroke-width=".88"/>
      <circle cy="-46" r="1" fill="var(--time-background)" stroke-width=".8"/>
      <path d="M0 -35L2 -31L0 -27L-2 -31Z" fill="url(#time-pin-brass)" stroke-width=".55"/>
      <path d="M0 -27V-24" stroke-width="1"/>
      <circle cy="-21.6" r="2.6" stroke-width=".96"/>
    </g>
    <g class="time-pull__gem">
      <circle class="time-pull__light" r="39" fill="url(#time-pin-fire)"/>
      <g stroke="var(--pin-edge)" stroke-width=".68">
        <path d="M-5 -16.3 A17 17 0 0 0 -7 15.5 M5 16.3 A17 17 0 0 0 7 -15.5"/>
        <circle r="13.4" stroke-dasharray=".65 3.56" stroke-width="1.25"/>
      </g>
      ${tips}
      <circle r="4.3" fill="var(--pin-heart)" stroke="#d7b573" stroke-width="1.2"/>
      <circle r="1.5" cx="-.7" cy="-.9" fill="#ffefbf"/>
      <path d="M0 19V23" stroke="var(--pin-edge)" stroke-width=".8"/>
      <circle cy="24" r="1.6" fill="url(#time-pin-brass)" stroke="var(--pin-edge)" stroke-width=".5"/>
    </g>
  </svg>`;
}

interface Spring { x: number; v: number }

// Solve the damped movement analytically. The suspension swings more slowly
// than the stretch, and a second pull keeps the momentum of the first one.
function spring(state: Spring, goal: number, damping: number, rate: number, dt: number) {
  const d = state.x - goal, b = (state.v + damping * d) / rate;
  const decay = Math.exp(-damping * dt), c = Math.cos(rate * dt), s = Math.sin(rate * dt);
  const position = decay * (d * c + b * s);
  state.x = goal + position;
  state.v = rate * decay * (b * c - d * s) - damping * position;
}

export function mountTimeCord(root: HTMLElement, reduced: () => boolean, onNightChange?: (night: boolean) => void) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "time-ring__pull";
  button.innerHTML = pendant();
  button.disabled = true;
  button.setAttribute("aria-label", t("时间之环夜间模式", "Night mode for Rings of Time"));
  root.append(button);
  let dark = root.dataset.timeTheme === "dark";
  let amount = Number(dark);
  let corner = dark;
  let hold: {id: number; x: number; y: number; since: number} | undefined;
  let request = 0, last = 0, releaseAt = 0;
  let draw = 0, swing = 0;
  const rope = {x: 0, v: 0}, angle = {x: 0, v: 0};

  function label() {
    button.setAttribute("aria-pressed", String(dark));
    button.title = dark ? t("拉一下，回到白昼", "Pull for daylight") : t("拉一下，入夜", "Pull for night");
  }

  function shade() {
    // The ink follows the paper. Keep the centre of the gradient attached
    // to the suspension even when the pendant springs away from it.
    const moving = amount > 0 && amount < 1;
    for (const [key, level] of Object.entries(twilightAt(amount))) {
      root.style.setProperty(`--time-${key}`, level.toFixed(5));
    }
    root.toggleAttribute("data-twilight", moving);
    if (moving) {
      root.style.setProperty("--time-tide", `${(amount * 192 - 46).toFixed(3)}%`);
      root.style.setProperty("--time-night", `${(100 * amount).toFixed(3)}%`);
      root.style.setProperty("--time-clearance", String((2 * amount - 1) ** 4));
    } else {
      root.style.removeProperty("--time-tide");
      root.style.removeProperty("--time-night");
      root.style.removeProperty("--time-clearance");
    }
    const next = amount > .68;
    if (corner !== next) {
      corner = next;
      onNightChange?.(next);
    }
  }

  function pose() {
    button.style.setProperty("--cord-draw", `${rope.x.toFixed(2)}px`);
    button.style.setProperty("--cord-angle", `${angle.x.toFixed(3)}deg`);
  }

  function settle() {
    cancelAnimationFrame(request);
    request = releaseAt = 0;
    const key = hold?.id;
    hold = undefined;
    if (key !== undefined && button.hasPointerCapture(key)) button.releasePointerCapture(key);
    draw = swing = angle.x = angle.v = rope.x = rope.v = 0;
    amount = Number(dark);
    pose();
    shade();
  }

  function tick(now: number) {
    request = 0;
    if (reduced() || document.hidden || button.disabled) return settle();
    const dt = clamp((now - last) / 1000, 0, .1);
    last = now;
    if (releaseAt && now >= releaseAt) {
      releaseAt = draw = swing = 0;
      angle.v += angle.x > 0 ? -23 : 23;
    }
    spring(rope, draw, hold || releaseAt ? 21 : 8.5, hold || releaseAt ? 11 : 14, dt);
    spring(angle, swing, hold ? 10 : 2.55, hold ? 9 : 6.9, dt);
    pose();
    if (!releaseAt && amount !== Number(dark)) {
      amount = clamp(amount + (dark ? 1 : -1) * dt / 2.65);
      shade();
    }
    const restless = (s: Spring, target: number) => Math.abs(s.x - target) + Math.abs(s.v) > .016;
    if (releaseAt || restless(rope, draw) || restless(angle, swing) || amount !== Number(dark))
      request = requestAnimationFrame(tick);
  }

  function run() {
    if (reduced()) return settle();
    if (!request) {
      last = performance.now();
      request = requestAnimationFrame(tick);
    }
  }

  function pull(since: number) {
    if (button.disabled) return;
    dark = !dark;
    // Keep the current colours on the very first frame of a reversal.
    root.style.setProperty("--time-night", `${amount * 100}%`);
    root.dataset.timeTheme = dark ? "dark" : "light";
    label();
    releaseAt = Math.max(performance.now() + 24, since + 205);
    draw = Math.max(draw, 28);
    run();
  }

  function cancel() {
    if (!hold) return;
    const {id} = hold;
    hold = undefined;
    if (button.hasPointerCapture(id)) button.releasePointerCapture(id);
    draw = swing = 0;
    run();
  }

  button.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || hold || button.disabled || reduced()) return;
    hold = {id: event.pointerId, x: event.clientX, y: event.clientY, since: performance.now()};
    button.setPointerCapture(event.pointerId);
    releaseAt = 0;
    draw = 25;
    swing = -1;
    run();
  });
  button.addEventListener("pointermove", event => {
    if (hold?.id !== event.pointerId) return;
    draw = clamp(24 + (event.clientY - hold.y) * .75, 4, 76);
    swing = clamp((hold.x - event.clientX) * .19, -10, 10);
    run();
  });
  button.addEventListener("pointerup", event => {
    if (hold?.id !== event.pointerId) return;
    const {since} = hold;
    hold = undefined;
    pull(since);
  });
  // Native keyboard, accessibility and reduced-motion clicks have no drag.
  button.addEventListener("click", event => {
    if (event.detail === 0 || reduced()) pull(performance.now());
  });
  button.addEventListener("pointercancel", cancel);
  button.addEventListener("lostpointercapture", cancel);
  button.addEventListener("keydown", event => {
    if (event.key === "Escape") cancel();
    if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
  });
  window.addEventListener("blur", cancel);
  label();
  shade();

  return {
    daylight() {
      dark = false;
      root.dataset.timeTheme = "light";
      label();
      settle();
    },
    setActive(active: boolean) {
      button.disabled = !active;
      if (!active || reduced()) settle();
    },
    appear(progress: number) {
      button.style.opacity = String(progress);
      button.style.setProperty("--cord-entry", `${(-44 * (1 - progress)).toFixed(2)}px`);
    },
  };
}
