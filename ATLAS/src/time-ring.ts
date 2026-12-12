import { lang, t } from "./locale";
import {
  angleAt,
  cyclesAt,
  dateAt,
  keyboardStep,
  REFERENCE_TIME,
  TAU,
  timeAtCycles,
  turnDelta,
  type TimeLayer,
} from "./time-calendar";
import { clamp, mix, type Point, type RingTrace } from "./time-ring-geometry";
import { createTimeSky, radiansPerCycle } from "./time-ring-sky";
import { mountRingLife } from "./time-ring-life";
import { mountTimeMilestones } from "./time-ring-milestones";
import type { FormationFrame } from "./time-ring-formation";
import { printAt } from "./time-ring-print";
import { mountTimeCord } from "./time-ring-cord";
import "./time-ring.css";

type Snapshot = { time: number };
type Options = {
  onDateSettled?: (key: string) => void;
  motionReduced?: () => boolean;
  onNightChange?: (night: boolean) => void;
};
type Impressions = Pick<FormationFrame, "print" | "drift"> & { solar?: number };
type ArrowKey = "ArrowLeft" | "ArrowRight";
type KeyTurn = {
  key: ArrowKey;
  layer: TimeLayer;
  direction: -1 | 1;
  startedAt: number;
  startCycles: number;
  frame: number;
};
type Gesture = {
  pointer: number;
  layer: TimeLayer;
  mode: "horizontal" | "angle";
  inverse: DOMMatrix;
  startTime: number;
  startCycles: number;
  startX: number;
  lastAngle?: number;
  turn: number;
};

export type TimeRing = {
  daylight(): void;
  prepare(snapshot?: unknown): void;
  capture(): Snapshot;
  suspend(): void;
  pauseForUnfold(): void;
  setFormation(material: number, ready: boolean, impressions?: Impressions): void;
  traces(): readonly RingTrace[];
  project(point: Point, layer: TimeLayer, rail?: number): Point;
};

const layers = ["day", "month", "year"] as const;
const labels = {
  day: t("日轮，轻按左右键移动一天，按住加速转动", "Sun, tap Left or Right to move one day, or hold to accelerate"),
  month: t("月弧，轻按左右键移动一个月，按住加速转动", "Moon, tap Left or Right to move one month, or hold to accelerate"),
  year: t("岁轨，轻按左右键移动一年，按住加速转动", "Year orbit, tap Left or Right to move one year, or hold to accelerate"),
};
const coreRadius = 39;
const poleRadius = 16;
const horizontalUnitsPerTurn = 310;
const keyHoldDelay = 230;
const keyAccelerationSeconds = 3;
const keyTopTurnsPerSecond = { day: 3.5, month: .85, year: .55 };

function mapPoint(matrix: DOMMatrix, x: number, y: number): Point {
  return [matrix.a * x + matrix.c * y + matrix.e, matrix.b * x + matrix.d * y + matrix.f];
}

function segmentDistanceSquared(x: number, y: number, start: Point, end: Point) {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const lengthSquared = dx * dx + dy * dy;
  const along = lengthSquared ? ((x - start[0]) * dx + (y - start[1]) * dy) / lengthSquared : 0;
  const amount = Math.max(0, Math.min(1, along));
  return (x - start[0] - dx * amount) ** 2 + (y - start[1] - dy * amount) ** 2;
}

function timeFromSnapshot(snapshot: unknown) {
  if (typeof snapshot === "object" && snapshot && "time" in snapshot &&
      typeof snapshot.time === "number" && Number.isFinite(snapshot.time)) return snapshot.time;
  return REFERENCE_TIME;
}

export function mountTimeRing(root: HTMLElement, { onDateSettled, motionReduced, onNightChange }: Options = {}): TimeRing {
  root.classList.add("time-ring");
  root.setAttribute("aria-labelledby", "time-ring-heading");
  root.innerHTML = `
    <h1 class="time-ring__heading" id="time-ring-heading" tabindex="-1"><span>${t("时间之环", "Rings of Time")}</span></h1>
    <svg class="time-ring__clock" role="group" aria-label="${t("时间装置", "Time rings")}">
      <rect width="100%" height="100%" fill="transparent" aria-hidden="true"/>
      <g class="time-ring__material" aria-hidden="true"></g>
      ${layers.map(layer => `<g class="time-ring__control" data-ring-control="${layer}" role="group"
          tabindex="-1" aria-keyshortcuts="ArrowLeft ArrowRight" aria-label="${labels[layer]}">
        <circle cx="50%" cy="50%" r="1" fill="none" aria-hidden="true"/>
      </g>`).join("")}
    </svg>
    <svg class="time-ring__life" aria-hidden="true"><g/></svg>
    <div class="time-ring__milestones"></div>
    <time class="time-ring__date" aria-hidden="true"><span></span></time>
    <span class="time-ring__sr" role="status" aria-atomic="true"></span>`;

  const clock = root.querySelector<SVGSVGElement>(".time-ring__clock")!;
  clock.setAttribute("aria-hidden", "true");
  root.dataset.timeReady = "false";
  const date = root.querySelector<HTMLTimeElement>(".time-ring__date")!;
  const dateInk = date.querySelector("span")!;
  const heading = root.querySelector<HTMLElement>(".time-ring__heading")!;
  const marks = root.querySelector<HTMLElement>(".time-ring__milestones")!;
  const announcement = root.querySelector<HTMLElement>(".time-ring__sr")!;
  const material = clock.querySelector<SVGGElement>(".time-ring__material")!;
  const controls = Array.from(clock.querySelectorAll<SVGGElement>("[data-ring-control]"));
  let time = REFERENCE_TIME;
  let reading = dateAt(time, lang);
  let displayedLabel = "";
  let announcedKey: string | undefined;
  let gesture: Gesture | undefined;
  let keyTurn: KeyTurn | undefined;
  let ready = false;
  const bounds = root.getBoundingClientRect();
  let sky = createTimeSky(material, bounds.width, bounds.height, time);
  let tapStart: { pointer: number; x: number; y: number } | undefined;
  const systemMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const reduced = () => systemMotion.matches || Boolean(motionReduced?.());
  const cord = mountTimeCord(root, reduced, onNightChange);
  let animation = 0;
  let previous: number | undefined;
  let elapsed = 0;
  let view: Point = [0, 0];
  let target: Point = view;
  let selection: { start: number; end: number; at: number } | undefined;
  const milestones = mountTimeMilestones(marks, syncInteraction, seek);
  const life = mountRingLife(root.querySelector<SVGGElement>(".time-ring__life > g")!, {
    bounds: () => root.getBoundingClientRect(),
    distantFlight: () => material.querySelector<SVGGElement>("[data-distant-flight]"),
    perch: q => sky.perch(q),
    orbit: q => sky.orbit(q),
    passingStar: point => sky.passingStar(point),
    star: () => sky.star(),
    constellation: milestones.constellation,
    reduced,
    setRecalibration: amount => sky.calibrate(amount),
    setStarReleased(released, displacement) {
      sky.release(released, displacement);
      positionMilestones();
    },
  });

  function positionMilestones() {
    milestones.position(time, delta => sky.at(sky.pointOfYear(delta)), sky.w, sky.h, selection?.end);
  }

  function seek(end: number) {
    stopKeyTurn(false);
    if (reduced() || time === end) {
      time = end;
      drawTime();
      announceDate();
      return;
    }
    selection = { start: time, end, at: performance.now() };
    syncInteraction();
  }

  function stopSeek() {
    if (!selection) return;
    selection = undefined;
    drawTime();
    syncInteraction();
    announceDate();
  }

  function animate(now: number) {
    if (reduced() || !ready || document.hidden) return syncMotion();
    const dt = previous === undefined ? 0 : (now - previous) / 1000;
    previous = now;
    elapsed += dt;
    const ease = 1 - Math.exp(-dt * 5);
    view = [mix(view[0], target[0], ease), mix(view[1], target[1], ease)];
    if (selection) {
      const { start, end, at } = selection;
      const t = clamp((now - at) / 1180);
      const q = t * t * t * (10 + t * (-15 + t * 6));
      time = mix(start, end, q);
      if (t === 1) {
        time = end;
        stopSeek();
        milestones.markDate(reading.label);
      } else {
        // A long jump crosses many days. Move the engravings by the shortest
        // arc instead of strobing through dozens of solar revolutions.
        const between = (layer: TimeLayer) => {
          const from = angleAt(layer, start);
          const delta = angleAt(layer, end) - from;
          return from + q * Math.atan2(Math.sin(delta), Math.cos(delta));
        };
        drawTime([between("day"), between("month")]);
      }
    }
    sky.animate(elapsed, view);
    life.advance(dt, sky.meteorSky);
    animation = requestAnimationFrame(animate);
  }

  function syncMotion() {
    cancelAnimationFrame(animation);
    previous = undefined;
    const ambient = ready && !document.hidden && !reduced();
    cord.setActive(ready && !document.hidden);
    root.dataset.timeAmbient = String(ambient);
    life.setActive(ambient);
    if (ambient) animation = requestAnimationFrame(animate);
    else if (ready && selection) {
      time = selection.end;
      stopSeek();
    }
  }

  function syncInteraction() {
    const rotating = Boolean(gesture || keyTurn || selection);
    const busy = rotating || milestones.isInspecting();
    updateDate();
    root.dataset.timeBusy = String(busy);
    life.setInteracting(busy, rotating);
  }

  function layout() {
    const { width, height } = root.getBoundingClientRect();
    if (!width || !height || (sky.w === width && sky.h === height)) return;
    life.setActive(false);
    sky = createTimeSky(material, width, height, time);
    positionMilestones();
    syncMotion();
    syncInteraction();
  }
  new ResizeObserver(layout).observe(root);
  systemMotion.addEventListener("change", syncMotion);

  function drawTime(angles?: Point) {
    sky.setTime(time, angles, !ready || reduced());
    positionMilestones();
    reading = dateAt(time, lang);
    updateDate();
  }

  function updateDate() {
    // When visiting a source known only to a year or term, show that period
    // instead of suggesting that its representative coordinate is an event day.
    const period = milestones.periodAt(time);
    const label = period ?? reading.label;
    if (displayedLabel === label) return;
    displayedLabel = label;
    if (period) date.removeAttribute("datetime");
    else date.dateTime = reading.key;
    dateInk.textContent = label;
  }

  function announceDate() {
    if (!ready || gesture || keyTurn || selection || announcedKey === reading.key) return;
    announcedKey = reading.key;
    announcement.textContent = displayedLabel;
    onDateSettled?.(reading.key);
  }

  function hitLayer(event: PointerEvent): TimeLayer | undefined {
    const bounds = clock.getBoundingClientRect();
    const x = event.clientX - bounds.left, y = event.clientY - bounds.top;
    if (sky.hitForeground([x, y])) return "year";
    if (Math.hypot(x - sky.light[0], y - sky.light[1]) <= 66 * sky.sunScale) return "day";
    let distance = 21 ** 2;
    let hit: TimeLayer | undefined;
    for (const { layer, points } of sky.paths()) {
      let start = points[0];
      for (let i = 1; i < points.length; i++) {
        const end = points[i];
        const next = segmentDistanceSquared(x, y, start, end);
        start = end;
        if (next >= distance) continue;
        distance = next;
        hit = layer;
      }
    }
    return hit;
  }

  function moveGesture(event: PointerEvent, active: Gesture) {
    const [x, y] = mapPoint(active.inverse, event.clientX, event.clientY);
    if (active.mode === "horizontal") {
      active.turn = (x - active.startX) / horizontalUnitsPerTurn;
    } else {
      // An angle measured right on the rotation center is unstable. Keep the
      // same mode and reanchor the sample once the pointer leaves that area.
      if (Math.hypot(x, y) < poleRadius) {
        active.lastAngle = undefined;
        return;
      }
      const next = Math.atan2(y, x);
      if (active.lastAngle !== undefined) active.turn += turnDelta(active.lastAngle, next) / TAU;
      active.lastAngle = next;
    }
    time = active.turn === 0 ? active.startTime : timeAtCycles(active.layer, active.startCycles + active.turn);
  }

  function endGesture(commit: boolean) {
    const active = gesture;
    if (!active) return;
    // A normal release also emits lostpointercapture. Clear ownership first
    // so that event cannot roll a committed drag back to the start.
    gesture = undefined;
    delete clock.dataset.dragging;
    if (clock.hasPointerCapture(active.pointer)) clock.releasePointerCapture(active.pointer);
    if (!commit) {
      time = active.startTime;
      tapStart = undefined;
    }
    drawTime();
    syncInteraction();
    announceDate();
  }

  clock.addEventListener("pointerdown", event => {
    if (!ready || gesture || !event.isPrimary || event.button !== 0) return;
    if (document.activeElement instanceof HTMLElement && document.activeElement.matches(".time-ring__milestone"))
      document.activeElement.blur();
    tapStart = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
    stopSeek();
    const screen = clock.getScreenCTM();
    const layer = hitLayer(event);
    if (!layer || !screen) return;
    const matrix = DOMMatrix.fromMatrix(screen);
    // Keep an accessible pivot inside the window for full circular turns,
    // even on the year plane whose geometric center is beyond the edge.
    const plane = layer === "month" ? matrix.multiply(sky.moonMatrix) : layer === "day"
      ? matrix.translate(...sky.light).scale(sky.sunScale)
      : matrix.translate(sky.w * .45, sky.h * .24).scale(sky.w / 900, sky.h / 690);
    const inverse = plane.inverse();
    const [x, y] = mapPoint(inverse, event.clientX, event.clientY);
    const horizontal = layer === "day" && Math.hypot(x, y) <= coreRadius;
    clock.setPointerCapture(event.pointerId);
    stopKeyTurn(false);
    gesture = {
      pointer: event.pointerId,
      layer,
      mode: horizontal ? "horizontal" : "angle",
      inverse,
      startTime: time,
      startCycles: cyclesAt(layer, time),
      startX: x,
      lastAngle: horizontal ? undefined : Math.atan2(y, x),
      turn: 0,
    };
    milestones.dismiss();
    syncInteraction();
    clock.dataset.dragging = layer;
    event.preventDefault();
  });

  clock.addEventListener("pointermove", event => {
    if (!ready) return;
    if (gesture) {
      if (event.pointerId !== gesture.pointer) return;
      if (tapStart && Math.hypot(event.clientX - tapStart.x, event.clientY - tapStart.y) <= 6) return;
      tapStart = undefined;
      for (const sample of event.getCoalescedEvents?.() ?? []) moveGesture(sample, gesture);
      moveGesture(event, gesture);
      drawTime();
      return;
    }
    if (event.pointerType === "touch" || selection) return;
    const bounds = root.getBoundingClientRect();
    milestones.hover([event.clientX - bounds.left, event.clientY - bounds.top]);
    if (!reduced()) target = [2 * event.clientX / sky.w - 1, 2 * event.clientY / sky.h - 1];
    clock.classList.toggle("time-ring__clock--over", Boolean(hitLayer(event)));
  });

  clock.addEventListener("pointerup", event => {
    const layer = gesture?.layer;
    if (gesture && event.pointerId === gesture.pointer) {
      if (!tapStart || Math.hypot(event.clientX - tapStart.x, event.clientY - tapStart.y) > 6) {
        tapStart = undefined;
        moveGesture(event, gesture);
      }
      endGesture(true);
      if (!tapStart) milestones.markDate(reading.label);
    }
    if (event.pointerId !== tapStart?.pointer) return;
    const bounds = root.getBoundingClientRect();
    const distance = Math.hypot(event.clientX - tapStart.x, event.clientY - tapStart.y);
    tapStart = undefined;
    const point: Point = [event.clientX - bounds.left, event.clientY - bounds.top];
    if (distance > 6 || milestones.tap(point)) return;
    const primary = sky.rails[0];
    const a = primary.angleAtX(point[0] / sky.w);
    if (layer === "year" && Math.abs(primary.point(a)[1] - point[1]) < 22) {
      const delta = (a - sky.meridian) / radiansPerCycle;
      seek(Math.round(timeAtCycles("year", cyclesAt("year", time) + delta)));
      if (!selection) milestones.markDate(reading.label);
    } else milestones.dismiss();
  });
  for (const kind of ["pointercancel", "lostpointercapture"] as const) {
    clock.addEventListener(kind, event => {
      if (event.pointerId === gesture?.pointer) endGesture(false);
      if (event.pointerId === tapStart?.pointer) tapStart = undefined;
    });
  }
  clock.addEventListener("pointerleave", () => {
    target = [0, 0];
    milestones.hover();
    clock.classList.remove("time-ring__clock--over");
  });

  function stopKeyTurn(announce = true) {
    if (!keyTurn) return;
    cancelAnimationFrame(keyTurn.frame);
    keyTurn = undefined;
    syncInteraction();
    if (announce) announceDate();
  }

  function advanceKeyTurn(stamp: number) {
    if (!keyTurn) return;
    const seconds = (stamp - keyTurn.startedAt - keyHoldDelay) / 1000;
    if (seconds > 0) {
      // Integrate the speed from zero toward the layer's limit using elapsed
      // time. The curve has no gear change and is independent of frame rate.
      const rampOffset = keyAccelerationSeconds * Math.atan(seconds / keyAccelerationSeconds);
      const turns = keyTopTurnsPerSecond[keyTurn.layer] * (seconds - rampOffset);
      time = timeAtCycles(keyTurn.layer, keyTurn.startCycles + turns * keyTurn.direction);
      drawTime();
    }
    keyTurn.frame = requestAnimationFrame(advanceKeyTurn);
  }

  window.addEventListener("keydown", event => {
    if (root.inert) return;
    const { key, target } = event;
    if (ready && key === "Escape") {
      stopSeek();
      if (document.activeElement instanceof HTMLElement && document.activeElement.matches(".time-ring__milestone"))
        document.activeElement.blur();
      milestones.dismiss();
      return;
    }
    if (key !== "ArrowLeft" && key !== "ArrowRight") return;
    if (!ready || gesture || event.defaultPrevented || event.isComposing ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (target instanceof HTMLElement && target.isContentEditable) return;
    if (target instanceof Element && target.closest('input, textarea, select, [role="textbox"], [role="combobox"], [role="slider"], [role="spinbutton"]')) return;

    event.preventDefault();
    if (event.repeat || keyTurn?.key === key) return;
    stopSeek();
    milestones.dismiss();
    stopKeyTurn(false);
    const control = target instanceof Element ? target.closest<SVGGElement>("[data-ring-control]") : null;
    const layer = (control?.dataset.ringControl as TimeLayer | undefined) ?? "day";
    const direction = key === "ArrowRight" ? 1 : -1;
    keyTurn = {
      key, layer, direction, startedAt: performance.now(), startCycles: cyclesAt(layer, time),
      frame: requestAnimationFrame(advanceKeyTurn),
    };
    syncInteraction();
  });
  window.addEventListener("keyup", event => {
    const active = keyTurn;
    if (!active || event.key !== active.key) return;
    // Only a short press steps. A hold starts at the original angle and keeps
    // the last rendered position on release, even if a frame was delayed.
    if (performance.now() - active.startedAt < keyHoldDelay) {
      time = keyboardStep(active.layer, time, active.direction);
      drawTime();
    }
    stopKeyTurn();
    milestones.markDate(reading.label);
  });
  window.addEventListener("focusin", () => stopKeyTurn());

  const cancelInput = () => {
    tapStart = undefined;
    endGesture(false);
    stopKeyTurn();
  };
  window.addEventListener("blur", cancelInput);
  window.addEventListener("resize", () => endGesture(false));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelInput();
    syncMotion();
  });

  function setFormation(material: number, interactive: boolean, impressions?: Impressions) {
    const print = impressions?.print ?? material;
    const channels = printAt(print);
    root.style.setProperty("--time-material", String(material));
    root.style.setProperty("--time-paper-reveal", String(channels.paper));
    sky.print(print, channels, impressions?.solar);
    heading.style.opacity = String(channels.heading);
    date.style.opacity = String(channels.date);
    marks.style.opacity = String(channels.markers);
    cord.appear(channels.pendant);
    marks.inert = !interactive;
    if (impressions?.drift && !interactive && !reduced()) {
      elapsed = impressions.drift;
      sky.animate(elapsed, view);
    }
    if (ready === interactive) return;
    root.dataset.timeReady = String(interactive);
    clock.setAttribute("aria-hidden", String(!interactive));
    ready = interactive;
    for (const control of controls) control.setAttribute("tabindex", ready ? "0" : "-1");
    milestones.setActive(ready);
    syncMotion();
    syncInteraction();
    if (ready) {
      positionMilestones();
      announceDate();
    }
    else {
      selection = undefined;
      cancelInput();
      clock.classList.remove("time-ring__clock--over");
    }
  }

  drawTime();
  setFormation(0, false);

  return {
    daylight: cord.daylight,
    prepare(snapshot) {
      setFormation(0, false);
      time = timeFromSnapshot(snapshot);
      view = target = [0, 0];
      elapsed = 0;
      layout();
      sky.animate(0, view);
      announcedKey = undefined;
      announcement.textContent = "";
      drawTime();
    },
    capture() {
      return { time: gesture?.startTime ?? time };
    },
    suspend() {
      setFormation(0, false);
    },
    pauseForUnfold() {
      // Preserve the actual parallax and crescent for the retiring print.
      // Suspending here would erase the engraving and finish a half-lit sky.
      cancelInput();
      cancelAnimationFrame(animation);
      selection = undefined;
      root.dataset.timeAmbient = "false";
    },
    setFormation,
    traces: () => sky.traces(),
    project(point, layer, rail) {
      const [x, y] = sky.project(point, layer, rail);
      const { left, top } = root.getBoundingClientRect();
      return [x + left, y + top];
    },
  };
}
