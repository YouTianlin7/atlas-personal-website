import { t } from "./locale";
import { cyclesAt, timeAtDate } from "./time-calendar";
import type { Point } from "./time-ring-geometry";

// Dates and descriptions supplied for the time ring.
const milestones: Array<{ label: string; period: string; time: number; major: boolean }> = [];

export function mountTimeMilestones(host: HTMLElement, onInspecting: () => void, seek: (time: number) => void) {
  const hiddenPoint: Point = [-1000, -1000];
  const nodes = milestones.map(({ label, period, time, major }) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "time-ring__milestone";
    button.tabIndex = -1;
    button.dataset.major = String(major);
    button.setAttribute("aria-label", `${period} · ${label}`);
    button.innerHTML = `<span class="time-ring__milestone-label" aria-hidden="true"><span>
        <span class="time-ring__milestone-period">${period}</span><span>${label}</span></span></span>`;
    host.append(button);
    return { button, placement: cyclesAt("year", time), point: hiddenPoint };
  });
  const transit = document.createElement("div");
  transit.className = "time-ring__transit";
  transit.setAttribute("aria-hidden", "true");
  transit.innerHTML = '<span class="time-ring__milestone-label"><span></span></span>';
  const transitInk = transit.querySelector("span > span")!;
  host.append(transit);

  let active = false;
  let hovered = -1;
  let focused = -1;
  let pinned = -1;
  let inspecting = -1;
  let timer = 0;

  function show() {
    const next = active ? [pinned, focused, hovered].find(index => index >= 0) ?? -1 : -1;
    if (inspecting === next) return;
    if (inspecting >= 0) delete nodes[inspecting].button.dataset.inspecting;
    inspecting = next;
    if (next >= 0) {
      nodes[next].button.dataset.inspecting = "true";
      transit.removeAttribute("data-inspecting");
    }
    onInspecting();
  }

  function nearest(point: Point) {
    let candidate = -1;
    let distance = 23;
    for (const [index, node] of nodes.entries()) {
      if (node.button.hidden) continue;
      const next = Math.hypot(point[0] - node.point[0], point[1] - node.point[1]);
      if (next >= distance) continue;
      distance = next;
      candidate = index;
    }
    return candidate;
  }

  function select(index: number) {
    pinned = pinned === index ? -1 : index;
    show();
    if (pinned >= 0) seek(milestones[pinned].time);
    else if (focused >= 0) onInspecting();
  }

  function place(node: HTMLElement, [x, y]: Point, width: number, height: number) {
    const toLeft = x > (width <= 560 ? .5 : .62) * width;
    node.style.setProperty("--anchor-x", `${x.toFixed(2)}px`);
    node.style.setProperty("--anchor-y", `${y.toFixed(2)}px`);
    node.style.setProperty("--time-caption-room", Math.min(293, Math.max(108, (toLeft ? x : width - x) - 36)) + "px");
    node.dataset.labelSide = toLeft ? "left" : "right";
    const nearSun = width < height && x >= .46 * width && y < height * .55;
    node.dataset.labelHeight = nearSun || y < height * .32 ? "below" : "above";
  }

  for (const [index, node] of nodes.entries()) {
    node.button.addEventListener("focus", () => { focused = index; pinned = -1; show(); });
    node.button.addEventListener("blur", () => { focused = -1; show(); });
    node.button.addEventListener("click", () => select(index));
  }

  function dismiss() {
    hovered = pinned = -1;
    clearTimeout(timer);
    delete transit.dataset.inspecting;
    show();
  }

  return {
    position(time: number, project: (delta: number) => Point, width: number, height: number, destination?: number) {
      const current = cyclesAt("year", time);
      const points = nodes.map(node => {
        const delta = node.placement - current;
        return Math.abs(delta) > 1 ? hiddenPoint : project(delta);
      });
      // Nearby dates can otherwise overlap, especially on a narrow screen.
      // Separate their markers across the rail without changing their dates.
      for (let i = 0; i < points.length; i++) {
        for (let j = i + 1; j < points.length; j++) {
          const a = points[i], b = points[j];
          if (a === hiddenPoint || b === hiddenPoint) continue;
          const dx = b[0] - a[0], dy = b[1] - a[1];
          const distance = Math.hypot(dx, dy);
          if (distance >= 36) continue;
          const nx = distance ? -dy / distance : 0;
          const ny = distance ? dx / distance : 1;
          const offset = Math.sqrt(36 ** 2 - distance ** 2) / 2;
          points[i] = [a[0] - nx * offset, a[1] - ny * offset];
          points[j] = [b[0] + nx * offset, b[1] + ny * offset];
        }
      }
      for (const [index, node] of nodes.entries()) {
        node.button.toggleAttribute("data-homing", destination === milestones[index].time);
        const [x, y] = node.point = points[index];
        node.button.hidden = x < 11 || x > width - 11 || y < 14 || y > height - 14;
        if (node.button.hidden) {
          if (hovered === index) hovered = -1;
          if (focused === index) focused = -1;
          if (pinned === index) pinned = -1;
        } else place(node.button, node.point, width, height);
      }
      const travelling = destination !== undefined && pinned < 0 && focused < 0;
      const offset = travelling ? cyclesAt("year", destination) - current : 0;
      transit.toggleAttribute("data-travelling", travelling);
      place(transit, project(offset), width, height);
      show();
    },
    markDate(label: string) {
      if (inspecting >= 0 || !active) return;
      clearTimeout(timer);
      transitInk.textContent = label;
      transit.dataset.inspecting = "true";
      timer = window.setTimeout(() => delete transit.dataset.inspecting, 3400);
    },
    setActive(next: boolean) {
      active = next;
      if (!active) {
        focused = -1;
        dismiss();
      }
      for (const { button } of nodes) button.tabIndex = active ? 0 : -1;
      show();
    },
    dismiss,
    hover(point?: Point) {
      hovered = point ? nearest(point) : -1;
      show();
    },
    tap(point: Point) {
      const index = nearest(point);
      select(index);
      return index >= 0;
    },
    periodAt(time: number) {
      return pinned >= 0 && milestones[pinned].time === time ? milestones[pinned].period : undefined;
    },
    isInspecting: () => inspecting >= 0,
    constellation: () => nodes.map(node => node.point),
  };
}
