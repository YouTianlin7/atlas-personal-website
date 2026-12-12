type Point = { x: number; y: number };
export type ArchiveUnfoldOrigin = { x: number; y: number; width: number; height: number; outline?: readonly Point[] };

type Identity = { code: string; title: string };
type Geometry = {
  source: ArchiveUnfoldOrigin;
  reader: ArchiveUnfoldOrigin;
  sourceCode: Point;
  readerCode: Point;
  pullDistance: number;
};

const openingDuration = 730;
const closingDuration = 590;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const mix = (from: number, to: number, progress: number) => from + (to - from) * progress;
const smooth = (from: number, to: number, value: number) => {
  const progress = clamp((value - from) / (to - from), 0, 1);
  return progress * progress * (3 - 2 * progress);
};
const px = (value: number) => `${value.toFixed(2)}px`;
const translate = (x: number, y: number) => `translate3d(${px(x)}, ${px(y)}, 0)`;

/** Moves a decorative copy from the selected slot into the live reader's outline. */
export class ArchiveUnfold {
  private readonly root: HTMLDivElement;
  private readonly object: HTMLElement;
  private readonly cover: HTMLElement;
  private readonly title: HTMLElement;
  private readonly code: HTMLElement;
  private readonly resize: ResizeObserver;
  private origin?: ArchiveUnfoldOrigin;
  private previous?: number;
  private target = 0;
  private progress = 0;
  private geometry?: Geometry;
  private dirty = true;

  constructor(private readonly stage: HTMLElement, private readonly reader: HTMLElement) {
    this.root = document.createElement("div");
    this.root.id = "archive-unfold";
    this.root.hidden = true;
    this.root.setAttribute("aria-hidden", "true");
    this.root.innerHTML = `
      <div class="unfold-shade"></div>
      <div class="unfold-object">
        <div class="unfold-cover"><span class="unfold-title"></span></div>
      </div>
      <span class="unfold-code"></span>`;
    this.object = this.root.querySelector<HTMLElement>(".unfold-object")!;
    this.cover = this.root.querySelector<HTMLElement>(".unfold-cover")!;
    this.title = this.root.querySelector<HTMLElement>(".unfold-title")!;
    this.code = this.root.querySelector<HTMLElement>(".unfold-code")!;
    stage.insertBefore(this.root, reader.parentElement);
    this.resize = new ResizeObserver(() => this.invalidateLayout());
    this.resize.observe(stage);
    this.resize.observe(reader);
  }

  get openingOrOpen() { return this.target === 1; }
  get active() { return !this.root.hidden; }
  get visibility() { return smooth(.37, .82, this.progress); }
  get readable() { return this.target === 1 && this.progress >= .97; }
  get sourceLift() { return smooth(0, .08, this.progress); }

  invalidateLayout() { this.dirty = true; }

  setOpen(open: boolean, immediate: boolean, origin?: ArchiveUnfoldOrigin, identity?: Identity) {
    const target = Number(open);
    if (this.target !== target && this.progress === this.target) this.previous = undefined;
    if (open && this.root.hidden) {
      this.origin = origin;
      this.root.hidden = false;
      this.stage.setAttribute("data-unfold", "");
      this.dirty = true;
    } else if (origin) {
      this.origin = origin;
      this.dirty = true;
    }
    if (identity && (identity.code !== this.code.textContent || identity.title !== this.title.textContent)) {
      if (identity.code !== this.code.textContent && !origin) this.origin = undefined;
      this.code.textContent = identity.code;
      this.title.textContent = identity.title;
      this.dirty = true;
    }
    this.target = target;
    if (immediate) this.update(performance.now(), true);
  }

  update(now: number, reduced: boolean) {
    if (this.root.hidden) return;
    if (this.progress === this.target && this.target === 1 && !this.dirty) return;
    const direction = Math.sign(this.target - this.progress);
    const duration = direction > 0 ? openingDuration : closingDuration;
    const elapsed = this.previous === undefined ? 0 : clamp(now - this.previous, 0, 54);
    this.previous = now;
    this.progress = reduced ? this.target : clamp(this.progress + direction * elapsed / duration, 0, 1);
    if (this.progress === 0 && this.target === 0) {
      this.reset();
      return;
    }
    if (this.dirty) this.measure();
    this.paint();
    if (this.progress === this.target) this.previous = undefined;
  }

  private measure() {
    this.dirty = false;
    const viewport = this.stage.getBoundingClientRect();
    const width = this.stage.clientWidth;
    const height = this.stage.clientHeight;
    const scaleX = viewport.width / width || 1;
    const scaleY = viewport.height / height || 1;
    const localRect = (element: HTMLElement): ArchiveUnfoldOrigin => {
      const rect = element.getBoundingClientRect();
      return {
        x: (rect.left - viewport.left) / scaleX,
        y: (rect.top - viewport.top) / scaleY,
        width: rect.width / scaleX,
        height: rect.height / scaleY,
      };
    };
    const origin = this.origin ?? { x: .41, y: .43, width: .18, height: .22 };
    const source = { x: origin.x * width, y: origin.y * height, width: origin.width * width,
      height: origin.height * height, outline: origin.outline };
    const measuredReader = localRect(this.reader);
    const reader = measuredReader.width && measuredReader.height
      ? measuredReader : { x: width * .12, y: height * .18, width: width * .76, height: height * .71 };
    const mark = this.reader.querySelector<HTMLElement>(".detail-kicker > span:last-child");
    const measuredMark = mark ? localRect(mark) : undefined;
    const readerCode = measuredMark?.height
      ? { x: measuredMark.x, y: measuredMark.y + this.reader.scrollTop }
      : { x: reader.x + reader.width * .15, y: reader.y + 24 };
    const corner = source.outline?.[0];
    const sourceCode = { x: source.x + Math.max(4, source.width * ((corner?.x ?? 0) + .095)),
      y: source.y + Math.max(5, source.height * ((corner?.y ?? 0) + .11)) };
    this.geometry = { source, reader, sourceCode, readerCode, pullDistance: clamp(height * .048, 21, 54) };
    this.cover.style.width = px(source.width);
    this.cover.style.height = px(source.height);
    this.cover.style.setProperty("--unfold-cover-title-x", px(sourceCode.x - source.x));
    this.cover.style.setProperty("--unfold-cover-title-y", px(sourceCode.y - source.y + clamp(source.height * .18, 12, 31)));
  }

  private paint() {
    const { source, reader, sourceCode, readerCode, pullDistance } = this.geometry!;
    const progress = this.progress;
    const pull = smooth(0, .39, progress) * pullDistance;
    const spread = smooth(.26, .95, progress);
    const mark = smooth(.92, 1, progress);
    const x = mix(source.x, reader.x, spread);
    const y = mix(source.y + pull, reader.y, spread);
    const width = mix(source.width, reader.width, spread);
    const height = mix(source.height, reader.height, spread);
    const top = clamp(y - reader.y, 0, reader.height);
    const right = clamp(reader.x + reader.width - x - width, 0, reader.width);
    const bottom = clamp(reader.y + reader.height - y - height, 0, reader.height);
    const left = clamp(x - reader.x, 0, reader.width);

    this.stage.style.setProperty("--unfold-room", String(smooth(.03, .78, progress)));
    this.stage.style.setProperty("--unfold-reader", String(this.visibility));
    this.stage.style.setProperty("--unfold-ink", String(smooth(.48, .88, progress)));
    this.stage.style.setProperty("--unfold-mark", String(mark));
    this.stage.style.setProperty("--unfold-clip", progress < .95
      ? `inset(${px(top)} ${px(right)} ${px(bottom)} ${px(left)} round 7px)` : "none");
    this.root.dataset.state = this.target === 0 ? "returning"
      : progress === 1 ? "open" : progress < .26 ? "extracting" : "unfolding";
    this.object.hidden = this.code.hidden = progress === 1;
    if (progress === 1) return;

    this.object.style.width = px(width);
    this.object.style.height = px(height);
    this.object.style.opacity = String(this.sourceLift * (1 - smooth(.84, 1, progress)));
    this.object.style.transform = translate(x, y);
    if (source.outline && progress < .28) {
      const squared = smooth(.02, .28, progress);
      const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
      this.object.style.clipPath = `polygon(${source.outline.map((point, index) =>
        `${mix(point.x, corners[index][0], squared) * 100}% ${mix(point.y, corners[index][1], squared) * 100}%`).join(", ")})`;
    } else this.object.style.removeProperty("clip-path");
    this.object.style.setProperty("--unfold-spread", String(spread));
    this.cover.style.setProperty("--unfold-hinge", `${-86 * smooth(.28, .71, progress)}deg`);
    this.cover.style.setProperty("--unfold-cover", String(1 - smooth(.57, .72, progress)));
    this.code.style.transform = translate(mix(sourceCode.x, readerCode.x, spread), mix(sourceCode.y + pull, readerCode.y, spread));
    this.code.style.opacity = String(this.sourceLift * (1 - mark));
    this.code.style.setProperty("--unfold-code-light", `${smooth(.30, .67, progress) * 100}%`);
  }

  pause() { this.previous = undefined; }

  private reset() {
    this.root.hidden = true;
    delete this.root.dataset.state;
    this.stage.removeAttribute("data-unfold");
    this.stage.style.removeProperty("--unfold-room");
    this.stage.style.removeProperty("--unfold-reader");
    this.stage.style.removeProperty("--unfold-ink");
    this.stage.style.removeProperty("--unfold-mark");
    this.stage.style.removeProperty("--unfold-clip");
    this.target = 0;
    this.progress = 0;
    this.origin = undefined;
    this.previous = undefined;
    this.dirty = true;
  }

  dispose() {
    this.resize.disconnect();
    this.reset();
    this.root.remove();
  }
}
