import type { Space } from "./site-route";

// Each contour starts at the left edge and uses four cubics. Keep the same
// control points when a ring flattens into a rule or folds into a case spine.
function ring(rx: number, ry: number) {
  const x = 22, y = 17, dx = rx * .552285, dy = ry * .552285;
  return [
    x-rx,y, x-rx,y-dy, x-dx,y-ry, x,y-ry, x+dx,y-ry, x+rx,y-dy, x+rx,y,
    x+rx,y+dy, x+dx,y+ry, x,y+ry, x-dx,y+ry, x-rx,y+dy, x-rx,y,
  ];
}

function rule(y: number, end: number) {
  const left = 5, mid = (left + end) / 2;
  return [
    left,y, left,y, mid,y, mid,y, mid,y, end,y, end,y,
    end,y, mid,y, mid,y, mid,y, left,y, left,y,
  ];
}

function spine(x: number, y: number) {
  return [
    x,y, x,y, x+7,y-3, x+7,y-3, x+7,y-3, x+7,y+20, x+7,y+20,
    x+7,y+20, x,y+23, x,y+23, x,y+23, x,y, x,y,
  ];
}

const drawings = {
  memory:   [ring(20, 10.8), ring(15.7, 7.6), ring(11, 4.4), [2, 17, 2.8, -24]],
  research: [rule(9, 33), rule(17, 39), rule(25, 26), [35, 17, 2.6, 0]],
  archive:  [spine(7, 9), spine(18, 6), spine(29, 3), [21.5, 9, 1.65, 0]],
} satisfies Record<Space, number[][]>;

export function mountSpaceOrbit(button: HTMLButtonElement) {
  button.innerHTML = `
    <svg class="orbit-mark" viewBox="0 0 44 34" aria-hidden="true" fill="none">
      <g>
        <path/><path/><path/>
        <circle/>
      </g>
    </svg>
    <span class="orbit-label"></span>
    <svg class="orbit-arrow" viewBox="0 0 24 16" aria-hidden="true" fill="none">
      <path d="M1 8h21m-5-5 5 5-5 5"/>
    </svg>`;
  const label = button.querySelector<HTMLElement>(".orbit-label")!;
  const dial = button.querySelector("g")!;
  const strokes = dial.querySelectorAll("path");
  const pin = dial.querySelector("circle")!;
  let pose: number[][] | undefined;
  let frame = 0;
  let lettering: Animation | undefined;

  function draw(shape: number[][]) {
    pose = shape;
    strokes.forEach((path, i) => {
      const [x, y, ...curves] = shape[i];
      path.setAttribute("d", `M${x} ${y}C${curves.join(" ")}Z`);
    });
    const [x, y, r, angle] = shape[3];
    dial.setAttribute("transform", `rotate(${angle} 22 17)`);
    pin.setAttribute("cx", String(x));
    pin.setAttribute("cy", String(y));
    pin.setAttribute("r", String(r));
  }

  return function showDestination(space: Space, title: string, reduced: boolean) {
    if (button.dataset.next === space && (!reduced || !frame)) return;
    cancelAnimationFrame(frame);
    frame = 0;
    lettering?.cancel();
    lettering = undefined;
    button.dataset.next = space;
    label.textContent = title;
    const target = drawings[space];
    const start = pose;
    if (!start || reduced) return draw(target);

    // Interrupted visits continue from the last drawn contour. No idle loop.
    const began = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - began) / 680));
      if (t === 1) {
        frame = 0;
        draw(target);
        return;
      }
      const mix = t * t * (3 - 2 * t);
      draw(target.map((row, i) => row.map((n, j) => start[i][j] + (n - start[i][j]) * mix)));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    lettering = label.animate([
      { opacity: .15, transform: "translateY(4px)" },
      { opacity: 1, transform: "none" },
    ], { duration: 440, easing: "cubic-bezier(.22,.74,.28,1)" });
  };
}
