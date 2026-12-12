/** Input is scoped to the orbit canvas. The reading panel keeps native scrolling. */
export function bindDossierPointer(
  host: HTMLElement,
  active: () => boolean,
  actions: {
    step(direction: number): void;
    drag(delta: number): void;
    release(velocity: number): void;
    tap(x: number, y: number): void;
  },
) {
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  let pointer: { id: number; x: number; startX: number; startY: number; time: number; moved: boolean; velocity: number } | undefined;
  let wheel = 0;
  let lastWheel = 0;
  host.addEventListener("pointerdown", event => {
    if (!active() || pointer || event.button !== 0 || !event.isPrimary) return;
    pointer = {
      id: event.pointerId, x: event.clientX, startX: event.clientX, startY: event.clientY,
      moved: false, velocity: 0, time: event.timeStamp,
    };
    host.setPointerCapture(event.pointerId);
  }, { signal });
  host.addEventListener("pointermove", event => {
    if (!pointer || event.pointerId !== pointer.id || !active()) return;
    if (!pointer.moved && Math.abs(event.clientX - pointer.startX) < 6) return;
    pointer.moved = true;
    const width = Math.max(300, host.getBoundingClientRect().width);
    const delta = (event.clientX - pointer.x) * (width < 600 ? .008 : .0065);
    const dt = Math.max(8, event.timeStamp - pointer.time) / 1000;
    pointer.velocity = pointer.velocity * .35 + delta / dt * .65;
    pointer.x = event.clientX;
    pointer.time = event.timeStamp;
    actions.drag(delta);
  }, { signal });
  host.addEventListener("pointerup", event => {
    if (pointer?.id !== event.pointerId) return;
    const drag = pointer;
    pointer = undefined;
    if (!active()) return;
    if (drag.moved) actions.release(event.timeStamp - drag.time < 95 ? drag.velocity : 0);
    else if (Math.abs(event.clientY - drag.startY) < 8) actions.tap(event.clientX, event.clientY);
  }, { signal });
  const cancel = (event: PointerEvent) => {
    if (pointer?.id !== event.pointerId) return;
    if (pointer.moved && active()) actions.release(0);
    pointer = undefined;
  };
  host.addEventListener("pointercancel", cancel, { signal });
  host.addEventListener("lostpointercapture", cancel, { signal });
  host.addEventListener("wheel", event => {
    if (!active() || event.ctrlKey) return;
    event.preventDefault();
    const raw = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (event.timeStamp - lastWheel > 160 || Math.sign(raw) !== Math.sign(wheel)) wheel = 0;
    lastWheel = event.timeStamp;
    wheel += raw * (event.deltaMode === 1 ? 17 : event.deltaMode === 2 ? 110 : 1);
    if (Math.abs(wheel) < 68) return;
    actions.step(Math.sign(wheel));
    wheel = 0;
  }, { passive: false, signal });
  return () => lifecycle.abort();
}
