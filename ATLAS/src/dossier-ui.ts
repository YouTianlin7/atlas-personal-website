import { dossier, dossierDocuments, personalProfile, type DossierBlock, type DossierDocument } from "./dossier-data";
import type { DossierView } from "./dossier-route";
import { escapeHtml } from "./html";
import { lang, t } from "./locale";
import "./dossier.css";
import { logo } from "./brand";

const redacted = (text: string) => escapeHtml(text).replace(/█+/g, '<span class="dossier-redacted" role="img" aria-label="Redacted"></span>');
const ordinal = (index: number) => String(index + 1).padStart(2, "0");
const count = String(dossierDocuments.length).padStart(2, "0");
const available = dossierDocuments.filter(document => document.status === "published").length;
const arrow = (direction: "left" | "right") =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${direction === "left" ? "M19 12H5m7-7-7 7 7 7" : "M5 12h14m-7-7 7 7-7 7"}"/></svg>`;
const action = (key: string, label: string, direction: "left" | "right" = "right") =>
  `<button class="dossier-link" type="button" data-dossier-action="${key}">${direction === "left" ? arrow(direction) : ""}<span>${escapeHtml(label)}</span>${direction === "right" ? arrow(direction) : ""}</button>`;

function renderBlock(block: DossierBlock) {
  const heading = block.heading ? `<h3>${escapeHtml(block.heading)}</h3>` : "";
  if (block.kind === "prose") {
    return `<section class="dossier-prose">${heading}${block.paragraphs.map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join("")}</section>`;
  }
  if (block.kind === "fields") {
    return `<section>${heading}<dl class="dossier-fields">${block.entries.map(({ label, detail }) =>
      `<div><dt>${escapeHtml(label)}</dt><dd>${redacted(detail)}</dd></div>`).join("")}</dl></section>`;
  }
  const items = block.entries.map(({ label, detail, href, copy }) => {
    const linked = block.kind === "links" && href && /^(?:https?:\/\/|mailto:|tel:|\?|\/(?!\/))/i.test(href);
    if (block.kind === "links" && copy) {
      const value = linked ? `<a href="${escapeHtml(linkHref(href))}">${escapeHtml(detail)}</a>` : `<span>${escapeHtml(detail)}</span>`;
      return `<li class="dossier-contact"><div><strong>${escapeHtml(label)}</strong><div class="dossier-contact-value">${value}</div></div><button type="button" class="dossier-copy" data-dossier-copy="${escapeHtml(copy)}" aria-label="${escapeHtml(t(`复制${label}`, `Copy ${label}`))}">${t("复制", "Copy")}</button></li>`;
    }
    return `<li><strong>${linked ? `<a href="${escapeHtml(linkHref(href))}">${escapeHtml(label)} ${arrow("right")}</a>` : escapeHtml(label)}</strong>${detail ? `<p>${escapeHtml(detail)}</p>` : ""}</li>`;
  }).join("");
  const tag = block.kind === "steps" || block.kind === "timeline" ? "ol" : "ul";
  return `<section>${heading}<${tag} class="dossier-items dossier-${block.kind}">${items}</${tag}></section>`;
}

function linkHref(href: string) {
  if (!href.startsWith("?") && !href.startsWith("/")) return href;
  const target = new URL(href, location.href);
  const current = new URLSearchParams(location.search);
  target.searchParams.set("lang", lang);
  if (current.get("text") === "1") target.searchParams.set("text", "1");
  return target.pathname + target.search + target.hash;
}

function documentBody(document: DossierDocument) {
  const date = document.updatedAt;
  const lastUpdated = date ? new Date(date) : undefined;
  return `
    <header class="dossier-paper-heading">
      <div class="dossier-paper-masthead"><span class="dossier-paper-brand">${logo}<i>You</i></span><span>${document.status === "draft" ? `${t("待完善", "Draft")} · ` : ""}${escapeHtml(document.id)}</span></div>
      <h2 tabindex="-1" id="dossier-document-title">${escapeHtml(document.title)}</h2>
      <p class="dossier-deck">${redacted(document.summary)}</p>
    </header>
    ${lastUpdated && !Number.isNaN(lastUpdated.getTime()) ? `<p class="dossier-updated"><time datetime="${escapeHtml(date!)}">${new Intl.DateTimeFormat(lang === "zh" ? "zh-CN" : "en", { dateStyle: "long", timeZone: "UTC" }).format(lastUpdated)}</time></p>` : ""}
    <div class="dossier-blocks">${document.blocks.map(renderBlock).join("")}</div>`;
}

function selectionControls() {
  const previous = t("上一份文件", "Previous document");
  const next = t("下一份文件", "Next document");
  return `
    <button class="dossier-arrow" type="button" data-dossier-action="prev" aria-label="${previous}" title="${previous}">${arrow("left")}</button>
    <div class="dossier-ticks">${dossierDocuments.map((document, i) =>
      `<button type="button" data-dossier-select="${i}" aria-pressed="false" aria-label="${escapeHtml(document.title)}" title="${escapeHtml(document.title)}"><span>${ordinal(i)}</span></button>`).join("")}</div>
    <button class="dossier-arrow" type="button" data-dossier-action="next" aria-label="${next}" title="${next}">${arrow("right")}</button>`;
}

const backLabels: Record<DossierView, string> = {
  overview: t("返回档案馆", "Back to archive"),
  orbit: t("合上档案", "Close dossier"),
  reading: t("返回环形档案", "Back to documents"),
};

function interpolate(value: number, start: number, end: number) {
  const p = Math.min(1, Math.max(0, (value - start) / (end - start)));
  return p * p * (3 - 2 * p);
}

export class DossierUI {
  readonly canvasHost: HTMLElement;
  private readonly overview: HTMLElement;
  private readonly orbit: HTMLElement;
  private readonly reader: HTMLElement;
  private readonly paper: HTMLElement;
  private readonly previewTitle: HTMLElement;
  private readonly previewSummary: HTMLElement;
  private readonly previewCode: HTMLElement;
  private readonly back: HTMLElement;
  private readonly counts: NodeListOf<HTMLElement>;
  private readonly selectors: NodeListOf<HTMLButtonElement>;
  private readonly directory: HTMLDetailsElement;
  private readonly directoryButtons: NodeListOf<HTMLButtonElement>;
  private readonly events = new AbortController();
  private view?: DossierView;
  private selected = -1;
  private readingSelected = -1;
  private slide?: Animation;
  private lastOpening = -1;
  private lastReading = -1;
  private lastContext = -1;
  private activeLayer: DossierView | null | undefined;
  private focusPending = false;
  private transferring = false;

  get readingSurface() { return this.reader; }

  constructor(private readonly host: HTMLElement, private readonly notify: (message: string) => void) {
    host.classList.add("dossier");
    host.setAttribute("role", "region");
    host.setAttribute("aria-label", dossier.title);
    host.innerHTML = `
      <div class="dossier-canvas"></div>
      <div class="scene-atmosphere archive-atmosphere dossier-hall-haze" aria-hidden="true"></div>
      <div class="dossier-haze" aria-hidden="true"></div>
      <nav class="dossier-location" aria-label="${t("个人档案导航", "Dossier navigation")}">
        <button type="button" class="dossier-link dossier-back" data-dossier-action="back">${arrow("left")}<span></span></button>
      </nav>
      <details class="dossier-directory">
        <summary>${t("文件目录", "Documents")} <span>${count}</span></summary>
        <nav aria-label="${t("直接阅读文件", "Open a document")}">
          <p>${t("个人档案", "Personal dossier")}<span>${t(`${available} 份已录入`, `${available} available`)}</span></p>
          <ol>${dossierDocuments.map((document, i) => `<li><button type="button" data-dossier-result="${i}"><span class="dossier-directory-number">${ordinal(i)}</span><span>${escapeHtml(document.title)}</span><small>${document.status === "draft" ? t("待完善", "Draft") : t("已录入", "Available")}</small></button></li>`).join("")}</ol>
        </nav>
      </details>
      <section class="dossier-overview dossier-side" aria-labelledby="dossier-heading">
        <p class="dossier-code"><span>${redacted(personalProfile.name)}</span><span>${escapeHtml(personalProfile.affiliation[lang])}</span></p>
        <h2 tabindex="-1" id="dossier-heading">${escapeHtml(dossier.title)}</h2>
        <div class="dossier-actions">${action("open", t("打开档案", "Open dossier"))}</div>
      </section>
      <div class="dossier-orbit">
        <section class="dossier-preview dossier-side" aria-labelledby="dossier-preview-title">
          <p class="dossier-code" id="dossier-preview-code"></p>
          <h2 tabindex="-1" id="dossier-preview-title" aria-live="polite"></h2>
          <p class="dossier-deck"></p>
          ${action("read", t("阅读文件", "Read document"))}
        </section>
        <nav class="dossier-index" aria-label="${t("文件目录", "Document index")}">
          <ol>${dossierDocuments.map((document, i) => `<li><button type="button" data-dossier-select="${i}" aria-pressed="false"><span>${ordinal(i)}</span>${escapeHtml(document.title)}</button></li>`).join("")}</ol>
        </nav>
        <nav class="dossier-orbit-nav" aria-label="${t("切换文件", "Browse documents")}">
          <div class="dossier-counter" aria-hidden="true"><span data-dossier-number>01</span><small> / ${count}</small></div>
          ${selectionControls()}
        </nav>
      </div>
      <section class="dossier-reading" aria-labelledby="dossier-document-title">
        <img class="dossier-paper-preview" alt="" aria-hidden="true">
        <article class="dossier-document" tabindex="0"></article>
        <nav class="dossier-reader-nav" aria-label="${t("阅读顺序", "Reading order")}">
          ${action("prev", t("上一份", "Previous"), "left")}
          <span class="dossier-reader-count"><span data-dossier-number>01</span> / ${count}</span>
          ${action("next", t("下一份", "Next"))}
        </nav>
      </section>
    `;
    const get = <E extends HTMLElement = HTMLElement>(selector: string) => host.querySelector<E>(selector)!;
    this.canvasHost = get(".dossier-canvas");
    this.overview = get(".dossier-overview");
    this.orbit = get(".dossier-orbit");
    this.reader = get(".dossier-reading");
    this.paper = get(".dossier-document");
    this.previewTitle = get("#dossier-preview-title");
    this.previewSummary = get(".dossier-preview .dossier-deck");
    this.previewCode = get("#dossier-preview-code");
    this.back = get(".dossier-back > span");
    this.counts = host.querySelectorAll("[data-dossier-number]");
    this.selectors = host.querySelectorAll("[data-dossier-select]");
    this.directory = get<HTMLDetailsElement>(".dossier-directory");
    this.directoryButtons = this.directory.querySelectorAll("[data-dossier-result]");
    const options = { signal: this.events.signal };
    host.addEventListener("click", event => {
      const target = event.target as HTMLElement;
      const copyButton = target.closest<HTMLButtonElement>("[data-dossier-copy]");
      if (copyButton) void this.copyContact(copyButton);
      if (target.closest("[data-dossier-result]")) {
        this.directory.open = false;
        this.focusPending = true;
      }
    }, options);
    host.addEventListener("keydown", event => {
      if (event.key === "Escape" && this.directory.open) {
        event.preventDefault();
        event.stopPropagation();
        this.directory.open = false;
        this.directory.querySelector("summary")?.focus();
      } else if (event.key !== "Escape" && (event.target as HTMLElement).closest(".dossier-directory")) {
        // Native summary and button keys must not also invoke scene shortcuts.
        event.stopPropagation();
      }
    }, options);
    document.addEventListener("pointerdown", event => {
      if (!this.directory.contains(event.target as Node)) this.directory.open = false;
    }, options);
    this.setView("overview", 0);
    this.setProgress(0, 0);
  }

  setView(mode: DossierView, selected: number, animated = false) {
    const changedMode = mode !== this.view;
    const changedDocument = selected !== this.selected;
    if (!changedMode && !changedDocument) {
      this.syncAccessibility();
      return;
    }
    this.view = mode;
    this.directory.open = false;
    this.selected = selected;
    this.host.dataset.view = mode;
    if (changedMode) this.focusPending = true;
    this.back.textContent = backLabels[mode];

    const document = dossierDocuments[selected];
    if (changedDocument) {
      this.previewTitle.textContent = document.title;
      this.previewSummary.textContent = document.summary;
      this.previewCode.textContent = document.id + (document.status === "draft" ? ` · ${t("待完善", "Draft")}` : "");
      for (const number of this.counts)
        if (!number.closest(".dossier-reading")) number.textContent = ordinal(selected);
      for (const button of this.selectors)
        button.setAttribute("aria-pressed", String(Number(button.dataset.dossierSelect) === selected));
    }
    for (const button of this.directoryButtons) {
      if (mode !== "overview" && Number(button.dataset.dossierResult) === selected) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    }

    if (mode === "reading") {
      this.slide?.cancel();
      if (changedMode && this.lastReading === 0) this.paper.scrollTop = 0;
      // Animated selection follows the physical sheet, not the requested route.
      // The motion frame hands over its identity only after the old page returns.
      if (!animated) this.showDocument(selected);
    } else if (animated && changedDocument && !changedMode) {
      this.slide?.cancel();
      this.slide = this.previewTitle.animate([{ opacity: 0.3, transform: "translateY(7px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: 330, easing: "cubic-bezier(.17,.72,.24,1)" });
    }

    this.syncAccessibility();
  }

  private showDocument(selected: number) {
    if (selected === this.readingSelected) return;
    this.readingSelected = selected;
    this.paper.innerHTML = documentBody(dossierDocuments[selected]);
    this.paper.scrollTop = 0;
    this.reader.dataset.document = dossierDocuments[selected].id;
    this.reader.querySelector<HTMLElement>("[data-dossier-number]")!.textContent = ordinal(selected);
    this.focusPending = true;
  }

  setProgress(opening: number, reading: number, selected = this.selected, context = reading) {
    if (this.view === "reading") this.showDocument(selected);
    if (opening === this.lastOpening && reading === this.lastReading && context === this.lastContext) return;
    this.lastOpening = opening;
    this.lastReading = reading;
    this.lastContext = context;
    const overview = 1 - interpolate(opening, 0.015, 0.115);
    const orbit = this.view === "reading" ? 0 : interpolate(opening, 0.90, 1) * (1 - interpolate(context, 0.04, 0.43));
    const article = interpolate(reading, 0, 0.09);
    const detail = interpolate(reading, 0.62, 0.90);
    this.host.style.setProperty("--dossier-overview", overview.toFixed(3));
    this.host.style.setProperty("--dossier-orbit", orbit.toFixed(3));
    this.host.style.setProperty("--dossier-article", article.toFixed(3));
    this.host.style.setProperty("--dossier-chrome", Math.max(overview, orbit, article).toFixed(3));
    this.host.style.setProperty("--dossier-reader-detail", detail.toFixed(3));
    this.host.style.setProperty("--dossier-reader-ink", interpolate(reading, .18, .46).toFixed(3));
    this.syncAccessibility();
  }

  setFallback(enabled: boolean) {
    this.host.dataset.fallback = String(enabled);
    this.syncAccessibility();
  }

  setTransferring(enabled: boolean) {
    this.transferring = enabled;
    if (enabled) {
      this.directory.open = false;
      this.focusPending = true;
    }
    this.syncAccessibility();
  }

  dispose() {
    this.events.abort();
    this.slide?.cancel();
  }

  private async copyContact(button: HTMLButtonElement) {
    const value = button.dataset.dossierCopy;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      if (button.isConnected) button.textContent = t("已复制", "Copied");
      this.notify(t("已复制到剪贴板", "Copied to clipboard"));
    } catch {
      const field = button.closest("li")?.querySelector(".dossier-contact-value");
      if (field) {
        const range = document.createRange();
        range.selectNodeContents(field);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
      this.notify(t("自动复制不可用，请复制已选中的文字", "Automatic copy is unavailable. Copy the selected text."));
    }
  }

  private syncAccessibility() {
    const opening = this.lastOpening;
    const reading = this.lastReading;
    const interactive = !this.transferring && (this.host.dataset.fallback === "true" || (
      this.view === "overview" ? opening <= 0.025 && reading === 0 :
      this.view === "orbit" ? opening >= 0.99 && reading < 0.03 && this.lastContext < .03 :
      reading >= 0.94
    ));
    const active = interactive ? this.view ?? null : null;
    this.directory.inert = !interactive;
    if (active !== this.activeLayer) {
      this.activeLayer = active;
      const layers = { overview: this.overview, orbit: this.orbit, reading: this.reader };
      for (const [view, layer] of Object.entries(layers)) {
        const hidden = active !== view;
        layer.inert = hidden;
        layer.setAttribute("aria-hidden", String(hidden));
      }
    }
    if (active && this.focusPending && !this.host.hidden && !this.host.inert) {
      this.focusPending = false;
      const heading = active === "overview" ? this.overview.querySelector<HTMLElement>("h2") :
        active === "orbit" ? this.previewTitle : this.paper.querySelector<HTMLElement>("h2");
      heading?.focus({ preventScroll: true });
    }
  }
}
