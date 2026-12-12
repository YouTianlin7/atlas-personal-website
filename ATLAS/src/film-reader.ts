import "./film-reader.css";
import type { createFilmProjector } from "./film-projector";

type Projector = NonNullable<ReturnType<typeof createFilmProjector>>;
export type FilmOrigin = { x: number; y: number; width: number; height: number };
type Point = { x: number; y: number };

const duration = 1050;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const lerp = (from: number, to: number, progress: number) => from + (to - from) * progress;
const smooth = (from: number, to: number, progress: number) => {
  const t = clamp((progress - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Reversible screen-space handoff between the selected archive and the projection. */
export class FilmReader {
  private readonly set: HTMLElement;
  private readonly dock: HTMLElement;
  private readonly projector: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly beam: HTMLElement;
  private renderer?: Projector;
  private prepared = false;
  private disposed = false;
  private source?: FilmOrigin;
  private seat: FilmOrigin = { x: 0, y: 0, width: 1, height: 1 };
  private screen: Point = { x: 0, y: 0 };
  private lens: Point = { x: .62, y: .61 };
  private layoutKey = "";
  private progress = 0;
  private target = 0;
  private previous = 0;
  private reelClock = 0;
  private lastDraw = -Infinity;
  private lastTransport = -1;
  private lastLight = -1;

  constructor(private readonly stage: HTMLElement, private readonly reader: HTMLElement) {
    this.set = document.createElement("div");
    this.set.id = "film-set";
    this.set.className = "film-set";
    this.set.setAttribute("aria-hidden", "true");
    this.set.hidden = true;
    this.set.innerHTML = `
      <div class="film-room"></div>
      <div class="film-dock"></div>
      <div class="film-beam"></div>
      <div class="film-projector" data-renderer="fallback">
        <canvas></canvas><div class="film-projector-fallback"><i></i><i></i></div>
      </div>`;
    stage.insertBefore(this.set, reader.parentElement);
    this.dock = this.set.querySelector<HTMLElement>(".film-dock")!;
    this.projector = this.set.querySelector<HTMLElement>(".film-projector")!;
    this.canvas = this.projector.querySelector("canvas")!;
    this.beam = this.set.querySelector<HTMLElement>(".film-beam")!;
  }

  get openingOrOpen() { return this.target === 1; }
  get visibility() { return smooth(.63, .97, this.progress); }
  get readable() { return this.progress >= .97; }

  invalidateLayout() { this.layoutKey = ""; }

  prepare() {
    if (this.prepared || this.disposed) return;
    this.prepared = true;
    void import("./film-projector").then(({ createFilmProjector }) => {
      if (this.disposed) return;
      this.renderer = createFilmProjector(this.canvas);
      this.lastDraw = -Infinity;
    }).catch(() => { /* The same controls and reader are available with the CSS projector. */ });
  }

  setOpen(open: boolean, immediate: boolean, origin?: FilmOrigin) {
    const target = Number(open);
    if (open && this.target === 0 && this.progress === 0) {
      this.source = origin;
      this.layoutKey = "";
    }
    this.target = target;
    if (open) {
      this.set.hidden = false;
      this.stage.setAttribute("data-film", "");
    }
    if (immediate) {
      this.progress = target;
      this.update(performance.now(), true, false);
    }
  }

  private measure() {
    const { clientWidth: width, clientHeight: height } = this.stage;
    const layout = this.stage.dataset.layout;
    const key = `${width}:${height}:${layout}`;
    if (key === this.layoutKey) return;
    this.layoutKey = key;
    this.lastDraw = -Infinity;
    this.seat = { x: this.dock.offsetLeft, y: this.dock.offsetTop, width: this.dock.offsetWidth, height: this.dock.offsetHeight };
    this.projector.style.width = `${this.seat.width}px`;
    this.projector.style.height = `${this.seat.height}px`;
    const portrait = layout === "portrait";
    // Both positions are in the stage's design coordinates, before its viewport scale.
    this.screen = portrait
      ? { x: this.reader.offsetLeft + this.reader.offsetWidth * .31, y: this.reader.offsetTop + 1 }
      : { x: this.reader.offsetLeft + 1, y: this.reader.offsetTop + this.reader.offsetHeight * .43 };
  }

  update(now: number, reduced: boolean, playing: boolean) {
    if (this.set.hidden) return;
    const dt = this.previous ? clamp(now - this.previous, 0, 48) : 0;
    this.previous = now;
    const direction = Math.sign(this.target - this.progress);
    this.progress = reduced ? this.target : clamp(this.progress + direction * dt / duration, 0, 1);
    if (this.progress === 0 && this.target === 0) {
      this.set.hidden = true;
      this.stage.removeAttribute("data-film");
      this.stage.style.removeProperty("--film-room");
      this.stage.style.removeProperty("--film-screen");
      this.previous = 0;
      return;
    }
    this.measure();
    const p = this.progress;
    const slide = smooth(0, .63, p);
    const room = smooth(0, .68, p);
    const move = smooth(.56, .86, p);
    const ignition = smooth(.64, .81, p);
    const light = reduced ? 0 : ignition * (1 - smooth(.85, 1, p) * .81);
    if (playing && !reduced && this.target === 1 && p > .6) this.reelClock += dt * move / 1000;
    this.stage.style.setProperty("--film-screen", String(this.visibility));
    this.stage.style.setProperty("--film-room", String(room));
    this.set.style.setProperty("--film-beam", String(light));
    this.set.style.setProperty("--film-transport", String(move));
    this.set.dataset.state = this.readable && this.target === 1 ? "playing" : this.target ? "threading" : "returning";

    const { x, y, width, height } = this.seat;
    const source = this.source;
    const stageWidth = this.stage.clientWidth, stageHeight = this.stage.clientHeight;
    const centerX = source ? (source.x + source.width / 2) * stageWidth : stageWidth * .39;
    const centerY = source ? (source.y + source.height / 2) * stageHeight : stageHeight * .44;
    const scaleFrom = source && width > 0
      ? clamp(source.width * stageWidth / (width * .71), .6, 2.45) : 1.15;
    const scale = lerp(scaleFrom, 1, slide);
    const left = lerp(centerX - width * scaleFrom / 2, x, slide);
    const top = lerp(centerY - height * scaleFrom * .62, y, slide);
    this.projector.style.transform = `translate3d(${left}px, ${top}px, 0) scale(${scale})`;
    this.projector.style.opacity = String(smooth(0, .13, p));
    this.projector.style.setProperty("--film-feed-angle", `${this.reelClock * 154}deg`);
    this.projector.style.setProperty("--film-take-angle", `${this.reelClock * -204}deg`);
    if (this.renderer && width > 0 && height > 0 &&
      now - this.lastDraw >= 32 && (playing && !reduced || move !== this.lastTransport || light !== this.lastLight || this.lastDraw === -Infinity)) {
      this.projector.dataset.renderer = "webgl";
      try {
        this.lens = this.renderer.draw(reduced ? 0 : this.reelClock, move, light).lens;
      } catch {
        this.renderer.dispose();
        this.renderer = undefined;
        this.projector.dataset.renderer = "fallback";
      }
      this.lastDraw = now;
      this.lastTransport = move;
      this.lastLight = light;
    }

    const lens = this.renderer ? this.lens : { x: .81, y: .605 };
    const sourceX = left + lens.x * width * scale;
    const sourceY = top + lens.y * height * scale;
    const beamProgress = smooth(.64, .785, p);
    const tipX = lerp(sourceX, this.screen.x, beamProgress);
    const tipY = lerp(sourceY, this.screen.y, beamProgress);
    const spread = 22 * beamProgress;
    this.beam.style.clipPath = this.stage.dataset.layout === "portrait"
      ? `polygon(${sourceX - 2}px ${sourceY}px, ${tipX - spread}px ${tipY}px, ${tipX + spread}px ${tipY}px, ${sourceX + 2}px ${sourceY}px)`
      : `polygon(${sourceX}px ${sourceY - 2}px, ${tipX}px ${tipY - spread}px, ${tipX}px ${tipY + spread}px, ${sourceX}px ${sourceY + 2}px)`;
  }

  pause() { this.previous = 0; }

  dispose() {
    this.disposed = true;
    this.renderer?.dispose();
    this.set.remove();
  }
}
