import { logo } from "./brand";
import { t } from "./locale";
import "./archive-folder.css";

export interface ArchiveFolderChapter {
  id: string;
  title: string;
  depth?: number;
  label?: string;
  group?: boolean;
}

export interface ArchiveFolderView {
  id: string;
  title: string;
  section: string;
  summary?: string;
  chapters: readonly ArchiveFolderChapter[];
  active?: string;
  content?: HTMLElement;
}

export interface FolderOrigin {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface FolderOptions {
  immediate?: boolean;
  scrollTop?: number;
  spatial?: boolean;
}

const BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M20 12H5m0 0 6-6m-6 6 6 6"/></svg>';
const SHEET = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true"><path d="M6 3.5h8l4 4v13H6zM14 3.5v4h4m-9 5h6m-6 3h6"/></svg>';
const FORWARD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4 12h15m-5-5 5 5-5 5"/></svg>';
const FOLD_MS = 1420;
const PAPER_MS = 690;
const EASE = "cubic-bezier(.36,.03,.18,1)";
const FLAT = "rotateX(58deg) rotateZ(-8deg)";
const UPRIGHT = "rotateX(0deg) rotateZ(0deg)";
const OPEN_LID = "translate3d(76%,0,10px)";
const CLOSED_LID = "translate3d(0,0,10px)";

function settled(animations: Animation[]) {
  return Promise.all(animations.map(animation => animation.finished.catch(() => undefined)));
}

function play(animations: Animation[], forward: boolean) {
  for (const animation of animations) {
    const time = typeof animation.currentTime === "number" ? animation.currentTime : undefined;
    const duration = animation.effect?.getComputedTiming().endTime;
    if (animation.playState === "finished" && (forward ? time === duration : time === 0)) continue;
    animation.updatePlaybackRate(forward ? 1 : -1);
    animation.play();
  }
  return settled(animations);
}

function stop(animations: Animation[]) {
  for (const animation of animations) animation.cancel();
}

export class ArchiveFolder {
  private readonly backdrop: HTMLElement;
  private readonly backLabel: HTMLElement;
  private readonly work: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly position: HTMLElement;
  private readonly tray: HTMLElement;
  private readonly lid: HTMLElement;
  private readonly seal: SVGElement[];
  private readonly stack: HTMLElement;
  private readonly topSheet: HTMLElement;
  private readonly side: HTMLElement;
  private readonly heading: HTMLElement;
  private readonly context: HTMLElement;
  private readonly summary: HTMLElement;
  private readonly outline: HTMLElement;
  private readonly empty: HTMLElement;
  private readonly reader: HTMLElement;
  private readonly readerBody: HTMLElement;
  private readonly pageTitle: HTMLElement;
  private readonly pageContent: HTMLElement;
  private readonly caseId: HTMLElement;
  private readonly sheetTitle: HTMLElement;
  private readonly folioId: HTMLElement;
  private folderId?: string;
  private paperId?: string;
  private chapters?: readonly ArchiveFolderChapter[];
  private fold: Animation[] = [];
  private paper: Animation[] = [];
  private revision = 0;
  private reduced = false;
  private returning = false;
  private spatial = false;
  private spatialOpening = 0;
  private spatialReading = 0;

  constructor(private readonly root: HTMLElement, actions: { select(id: string): void; back(): void }) {
    root.classList.add("archive-folder");
    root.setAttribute("aria-labelledby", `${root.id}-title`);
    root.innerHTML = `
      <div class="archive-folder-backdrop" aria-hidden="true"></div>
      <button class="archive-folder-back" type="button">${BACK}<span></span></button>
      <div class="archive-folder-work">
        <div class="archive-folder-stage">
          <div class="archive-folder-position" aria-hidden="true">
            <div class="archive-folder-tray">
              <i class="archive-folder-rail"></i><i class="archive-folder-rail"></i>
              <div class="archive-folder-stack">
                <i class="archive-folder-layer"></i><i class="archive-folder-layer"></i><i class="archive-folder-layer"></i>
                <div class="archive-folder-top-sheet">
                  <span class="archive-folder-sheet-heading"></span>
                  <i></i><i></i><i></i>
                </div>
              </div>
              <div class="archive-folder-lid">
                <div class="archive-folder-lid-surface">
                  <span class="archive-folder-nameplate">${logo}<em>You</em><span class="archive-folder-case-id"></span></span>
                  <i class="archive-folder-register"></i>
                  <i class="archive-folder-fastener"></i><i class="archive-folder-fastener"></i><i class="archive-folder-fastener"></i><i class="archive-folder-fastener"></i>
                  <div class="archive-folder-inset"></div>
                  <svg class="archive-folder-seal" viewBox="0 0 500 370" fill="none" aria-hidden="true">
                    <path d="M65 303 435 117" class="archive-folder-etch"/>
                    <path d="M65 303 250 210" pathLength="1" class="archive-folder-seal-half"/>
                    <path d="M435 117 250 210" pathLength="1" class="archive-folder-seal-half"/>
                  </svg>
                </div>
              </div>
            </div>
          </div>
          <article class="archive-folder-paper" aria-labelledby="${root.id}-paper-title" hidden>
            <div class="archive-folder-paper-body" tabindex="0">
              <header class="archive-folder-paper-head">
                <div class="archive-folder-masthead">${logo}<em>You</em><span class="archive-folder-folio-id"></span></div>
                <h3 id="${root.id}-paper-title"></h3>
              </header>
              <div class="archive-folder-paper-content"></div>
            </div>
          </article>
        </div>
        <div class="archive-folder-side">
          <header>
            <p class="archive-folder-context"></p>
            <h2 id="${root.id}-title" tabindex="-1"></h2>
            <p class="archive-folder-summary" hidden></p>
          </header>
          <nav class="archive-folder-outline" aria-label="${t("文件目录", "Document index")}">
            <ul></ul>
          </nav>
          <p class="archive-folder-empty" hidden>${t("这份档案还没有收录章节。", "This folder has no chapters yet.")}</p>
        </div>
      </div>`;
    const find = (selector: string) => root.querySelector<HTMLElement>(selector)!;
    this.backdrop = find(".archive-folder-backdrop");
    this.backLabel = find(".archive-folder-back > span");
    this.work = find(".archive-folder-work");
    this.stage = find(".archive-folder-stage");
    this.position = find(".archive-folder-position");
    this.tray = find(".archive-folder-tray");
    this.lid = find(".archive-folder-lid");
    this.seal = Array.from(root.querySelectorAll<SVGElement>(".archive-folder-seal-half"));
    this.stack = find(".archive-folder-stack");
    this.topSheet = find(".archive-folder-top-sheet");
    this.side = find(".archive-folder-side");
    this.heading = find("h2");
    this.context = find(".archive-folder-context");
    this.summary = find(".archive-folder-summary");
    this.outline = find(".archive-folder-outline ul");
    this.empty = find(".archive-folder-empty");
    this.reader = find(".archive-folder-paper");
    this.readerBody = find(".archive-folder-paper-body");
    this.pageTitle = find("h3");
    this.pageContent = find(".archive-folder-paper-content");
    this.caseId = find(".archive-folder-case-id");
    this.sheetTitle = find(".archive-folder-sheet-heading");
    this.folioId = find(".archive-folder-folio-id");
    find(".archive-folder-back").addEventListener("click", actions.back);
    this.outline.addEventListener("click", event => {
      const link = (event.target as Element).closest<HTMLButtonElement>("button[data-folder-chapter]");
      if (link) actions.select(link.dataset.folderChapter!);
    });
    root.hidden = true;
  }

  setInert(value: boolean) { this.root.inert = value; }
  readingScroll() { return this.paperId && !this.reader.hidden ? this.readerBody : undefined; }

  spatialLayout() {
    const model = this.rect(this.stage);
    const page = this.rect(this.reader);
    const parkedY = page.y + page.height + model.height * .035;
    return {
      model,
      page,
      parkedModel: { x: model.x, y: parkedY, width: model.width, height: model.y + model.height - parkedY },
    };
  }

  setSpatialProgress(opening: number, reading: number) {
    if (!this.spatial) return;
    this.spatialOpening = opening;
    this.spatialReading = reading;
    const navigation = Math.max(0, Math.min(1, (opening - .34) / .56));
    const ink = this.paperId ? Math.max(0, Math.min(1, (reading - .88) / .12)) : 0;
    const reveal = opening * opening * (3 - 2 * opening);
    this.root.parentElement?.style.setProperty("--folder-hall-haze", String(1 - .80 * reveal));
    this.side.style.opacity = String(navigation);
    this.side.inert = opening < .98;
    this.reader.style.opacity = String(ink);
    this.reader.style.visibility = ink > 0 ? "visible" : "hidden";
    this.reader.inert = reading < .995 || !this.paperId;
  }

  focusNavigation() {
    if (this.side.inert) {
      this.backLabel.parentElement?.focus({ preventScroll: true });
      return;
    }
    const chapter = this.outline.querySelector<HTMLElement>('[aria-current="page"]');
    (chapter ?? this.heading).focus({ preventScroll: true });
  }

  show(view: ArchiveFolderView, options: FolderOptions = {}) {
    const revision = ++this.revision;
    const spatial = Boolean(options.spatial);
    const fresh = this.root.hidden || this.folderId !== view.id || this.spatial !== spatial;
    this.spatial = spatial;
    this.root.toggleAttribute("data-spatial", spatial);
    this.root.hidden = false;
    this.root.dataset.folder = view.id;
    this.root.dataset.stage = "open";
    this.reduced = Boolean(options.immediate) || matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.backLabel.textContent = view.active ? t("放回纸页", "Return sheet") : t("返回档案大厅", "Back to archive");
    this.heading.textContent = view.title;
    this.context.textContent = `${view.id}  /  ${view.section}`;
    this.summary.textContent = view.summary ?? "";
    this.summary.hidden = !view.summary;
    this.caseId.textContent = view.id;
    this.sheetTitle.textContent = view.title;
    if (fresh || !this.sameChapters(view.chapters)) this.renderOutline(view.chapters);
    this.paintActive(view.active);

    if (spatial) {
      this.finishFolder();
      if (fresh) {
        this.clearPaper();
        this.folderId = view.id;
      }
      const chapter = view.chapters.find(chapter => chapter.id === view.active && !chapter.group);
      if (chapter) {
        const newPaper = this.paperId !== chapter.id;
        this.mountPaper(view, chapter);
        if (newPaper || options.scrollTop !== undefined) this.readerBody.scrollTop = options.scrollTop ?? 0;
      } else if (this.paperId) this.clearPaper();
      // Geometry remains measurable while the physical sheet is still in the tray.
      this.reader.hidden = false;
      this.setSpatialProgress(fresh ? 0 : this.spatialOpening, fresh || !chapter ? 0 : this.spatialReading);
      this.returning = false;
      return;
    }

    this.root.parentElement?.style.removeProperty("--folder-hall-haze");
    this.side.style.removeProperty("opacity");
    this.side.inert = false;
    this.reader.style.removeProperty("opacity");
    this.reader.style.removeProperty("visibility");
    if (fresh) {
      this.folderId = view.id;
      this.clearPaper();
      this.configureFolder();
    }
    if (this.reduced || fresh && !this.fold.length) this.finishFolder();
    const waiting = fresh || this.returning ? play(this.fold, true) : settled(this.fold);
    this.returning = false;
    if (this.reduced) void this.updatePaper(view, revision, options.scrollTop);
    else void waiting.then(() => this.updatePaper(view, revision, options.scrollTop));
  }

  async hide(immediate = false) {
    if (this.root.hidden) return;
    const revision = ++this.revision;
    const skip = immediate || this.reduced || this.spatial;
    this.returning = true;
    this.root.dataset.stage = "return";
    if (!skip) {
      await this.returnPaper(false);
      if (revision !== this.revision) return;
      await play(this.fold, false);
    }
    if (revision !== this.revision) return;
    this.root.hidden = true;
    this.root.parentElement?.style.removeProperty("--folder-hall-haze");
    this.returning = false;
    this.clearPaper();
    this.finishFolder();
    delete this.root.dataset.folder;
  }

  private sameChapters(chapters: readonly ArchiveFolderChapter[]) {
    return this.chapters?.length === chapters.length && chapters.every((item, index) => {
      const old = this.chapters![index];
      return item.id === old.id && item.title === old.title && item.depth === old.depth && item.label === old.label && item.group === old.group;
    });
  }

  private renderOutline(chapters: readonly ArchiveFolderChapter[]) {
    this.chapters = chapters;
    this.outline.replaceChildren(...chapters.map(chapter => {
      const item = document.createElement("li");
      item.style.setProperty("--archive-folder-depth", String(Math.min(3, Math.max(0, chapter.depth ?? 0))));
      if (chapter.group) {
        const label = document.createElement("h3");
        label.textContent = chapter.title;
        item.classList.add("archive-folder-group");
        item.append(label);
        return item;
      }
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.folderChapter = chapter.id;
      button.innerHTML = `${SHEET}<span></span>${FORWARD}`;
      const caption = button.querySelector("span")!;
      caption.textContent = chapter.title;
      if (chapter.label) {
        const code = document.createElement("small");
        code.textContent = chapter.label;
        caption.prepend(code);
      }
      item.append(button);
      return item;
    }));
    const noPages = chapters.every(chapter => chapter.group);
    this.stack.hidden = noPages;
    this.empty.hidden = !noPages;
    this.outline.parentElement!.hidden = noPages;
  }

  private paintActive(active?: string) {
    for (const button of this.outline.querySelectorAll<HTMLButtonElement>("button")) {
      if (button.dataset.folderChapter === active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    }
  }

  private rect(element: HTMLElement): FolderOrigin {
    const outer = this.root.getBoundingClientRect();
    const inner = element.getBoundingClientRect();
    const sx = outer.width / this.root.clientWidth || 1;
    const sy = outer.height / this.root.clientHeight || 1;
    return { x: (inner.left - outer.left) / sx, y: (inner.top - outer.top) / sy, width: inner.width / sx, height: inner.height / sy };
  }

  private configureFolder() {
    this.finishFolder();
    if (this.reduced) return;
    const fold = (element: Element, frames: Keyframe[]) => {
      const animation = element.animate(frames, { duration: FOLD_MS, fill: "both" });
      animation.pause();
      animation.currentTime = 0;
      this.fold.push(animation);
    };
    fold(this.backdrop, [{ opacity: .72, offset: 0 }, { opacity: 1, offset: .36 }, { opacity: 1 }]);
    fold(this.position, [{ transform: "translate3d(0,12px,0) scale(.93)", easing: EASE }, { transform: "none", offset: .64 }, { transform: "none" }]);
    fold(this.tray, [
      { transform: UPRIGHT, offset: 0 }, { transform: UPRIGHT, offset: .25, easing: EASE },
      { transform: FLAT, offset: .72 }, { transform: FLAT },
    ]);
    fold(this.lid, [
      { transform: CLOSED_LID, offset: 0 }, { transform: CLOSED_LID, offset: .55, easing: EASE },
      { transform: "translate3d(0,0,18px)", offset: .65, easing: EASE }, { transform: OPEN_LID },
    ]);
    fold(this.side, [{ opacity: 0 }, { opacity: 0, offset: .40, easing: EASE }, { opacity: 1, offset: .86 }, { opacity: 1 }]);
    for (const segment of this.seal) {
      fold(segment, [{ strokeDasharray: "1 0" }, { strokeDasharray: "1 0", offset: .08, easing: EASE }, { strokeDasharray: "0 1", offset: .37 }, { strokeDasharray: "0 1" }]);
    }
  }

  private finishFolder() {
    stop(this.fold);
    this.fold = [];
  }

  private async updatePaper(view: ArchiveFolderView, revision: number, scrollTop = 0) {
    if (revision !== this.revision) return;
    if (this.paperId && this.paperId !== view.active) {
      await this.returnPaper(this.reduced);
      if (revision !== this.revision) return;
      this.clearPaper();
    }
    const chapter = view.chapters.find(chapter => chapter.id === view.active && !chapter.group);
    if (!chapter) return;
    const samePaper = this.paperId === chapter.id;
    this.mountPaper(view, chapter);
    if (samePaper) {
      if (this.reduced) this.finishPaper();
      else void play(this.paper, true);
      this.reader.inert = false;
      return;
    }
    this.reader.inert = !this.reduced;
    this.readerBody.scrollTop = scrollTop;
    if (!this.reduced) {
      this.configurePaper();
      await play(this.paper, true);
      if (revision !== this.revision) return;
    }
    this.reader.inert = false;
  }

  private mountPaper(view: ArchiveFolderView, chapter: ArchiveFolderChapter) {
    if (view.content && this.pageContent.firstElementChild !== view.content) this.pageContent.replaceChildren(view.content);
    if (this.paperId === chapter.id) return;
    this.paperId = chapter.id;
    this.pageTitle.textContent = chapter.title;
    this.folioId.textContent = chapter.label || view.id;
    if (!view.content) this.pageContent.replaceChildren();
    this.work.dataset.reading = "true";
    this.reader.hidden = false;
  }

  private configurePaper(fromOpen = false) {
    this.finishPaper();
    const start = this.rect(this.topSheet);
    const finish = this.rect(this.reader);
    if (!finish.width || !finish.height) return;
    const sx = Math.max(.17, start.width / finish.width);
    const sy = Math.max(.12, start.height / finish.height);
    const x = start.x - finish.x;
    const y = start.y - finish.y;
    const moving = this.reader.animate([
      { transform: `translate3d(${x}px,${y}px,0) scale(${sx},${sy}) rotate(-7deg)`, opacity: .88, easing: EASE },
      { transform: `translate3d(${x + 29}px,${y - 66}px,0) scale(${sx + .10},${sy + .08}) rotate(-3deg)`, opacity: 1, offset: .42, easing: EASE },
      { transform: "none", opacity: 1 },
    ], { duration: PAPER_MS, fill: "both" });
    const ink = this.readerBody.animate([{ opacity: 0 }, { opacity: 0, offset: .42 }, { opacity: 1 }], { duration: PAPER_MS, fill: "both" });
    this.paper = [moving, ink];
    for (const animation of this.paper) {
      animation.pause();
      animation.currentTime = fromOpen ? PAPER_MS : 0;
    }
  }

  private async returnPaper(immediate: boolean) {
    if (!this.paperId) return;
    this.reader.inert = true;
    if (immediate) return;
    if (!this.paper.length || this.paper.every(animation => animation.playState === "finished" && animation.playbackRate > 0)) {
      this.configurePaper(true);
    }
    await play(this.paper, false);
  }

  private finishPaper() {
    stop(this.paper);
    this.paper = [];
  }

  private clearPaper() {
    this.finishPaper();
    this.reader.hidden = true;
    this.reader.inert = true;
    this.paperId = undefined;
    this.pageContent.replaceChildren();
    delete this.work.dataset.reading;
  }
}
