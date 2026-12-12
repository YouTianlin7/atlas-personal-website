import { fields, manuscripts, type Field, type Manuscript } from "../content/manuscripts/catalog";
import { escapeHtml as esc } from "./html";
import { lang, t } from "./locale";
import { lettering, registrationAt } from "./manuscript-ink";
import { plate, studyQuestion, waves } from "./manuscript-figures";
import { mountProjectSpace, type ProjectSnapshot } from "./project-space";
import "katex/dist/katex.min.css";
import "./manuscripts.css";

const body = import.meta.glob<string>("../content/manuscripts/*.md", {
  query: "?archive", import: "default", eager: true,
});
const indexPath = "/research";
type Navigation = Parameters<typeof mountProjectSpace>[1] & { returnToIndex(): void };
type Snapshot = {
  slug?: string;
  scroll: number;
  reading: number;
  focus?: string;
  density?: number;
  gallery?: ProjectSnapshot;
};
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const numberOf = (note: Manuscript) => String(manuscripts.indexOf(note) + 1).padStart(2, "0");
const rule = '<span class="ms-line" aria-hidden="true"></span>';
const arrow = '<svg aria-hidden="true" class="ms-arrow" viewBox="0 0 16 16" fill="none" stroke="currentColor"><path d="M2 14 14 2 M3 2H14V13"/></svg>';

function category(field: Field, nav: Navigation) {
  const section = fields[field];
  const notes = manuscripts.filter(note => note.field === field);
  if (!notes.length) return "";
  return `<section class="ms-field" data-field="${field}">
    <h2 aria-label="${esc(t(section.zh, section.title))}">
      <span class="ms-roman">${section.number}.</span>
      ${lettering(field)}
    </h2>
    <div class="ms-entries">
      ${notes.map(note => `<a class="ms-entry" href="${esc(nav.url(indexPath + "/" + note.slug))}" data-note="${note.slug}" aria-description="${esc(note.status)}" data-ms-route>
        <span class="ms-number">${numberOf(note)}</span>
        <span class="ms-seat"><span class="ms-title">${esc(note.title)}</span></span>
        ${arrow}<span class="ms-meta">${esc(note.status)}</span>${rule}
      </a>`).join("")}
    </div>
  </section>`;
}

function study(note: Manuscript) {
  return `<figure class="ms-illustration" data-figure="${note.slug}">
    ${plate(note.slug)}
    <figcaption>
      <span class="ms-fig-number">${t("图", "Fig.")} ${numberOf(note)}</span>
      <p>${studyQuestion(note.slug)}</p>
      <span class="ms-progress">${esc(note.status)}</span>
    </figcaption>
  </figure>`;
}

function article(note: Manuscript, nav: Navigation) {
  const experiment = note.slug === "studies-in-motion";
  const section = fields[note.field];
  const markdown = body[`../content/manuscripts/${note.slug}.${lang}.md`];
  return `<article class="ms-leaf">
    <div class="ms-imprint">
      <span>${numberOf(note)} &nbsp; / &nbsp; ${esc(t(section.zh, section.title))}</span>
      <span>${esc(note.status)}</span>
    </div>
    <h1 tabindex="-1" class="ms-head"></h1>
    <div class="ms-columns">
      <div class="ms-prose">${markdown}</div>
      <aside class="ms-margin">
        <figure>${plate(note.slug)}
          ${experiment ? `<input type="range" min="3" max="36" aria-label="${t("线条数量", "Number of lines")}"/>` : ""}
        </figure>
        ${rule}
        <h2>${esc(note.margin.title)}</h2>
        <p>${esc(note.margin.note)}</p>
        ${note.materials ? `<nav aria-label="${t("相关作品", "Related works")}">${note.materials.map(link =>
          `<a href="${esc(nav.url(link.href))}" ${link.href.startsWith("/research") ? "data-ms-route" : ""}>${esc(link.label)} ${arrow}</a>`).join("")}</nav>` : ""}
      </aside>
    </div>
  </article>`;
}

export function mountManuscripts(root: HTMLElement, nav: Navigation, reduced: () => boolean) {
  root.setAttribute("aria-label", t("思想手稿", "Manuscripts"));
  root.innerHTML = `<div class="ms-paper">
    <section class="ms-index" aria-labelledby="ms-heading">
      <h1 id="ms-heading" tabindex="-1" class="ms-corner" aria-label="${t("第三空间 · 思想手稿", "Space III · Manuscripts")}">
        <span>III</span>
        <svg aria-hidden="true" viewBox="0 0 56 24" fill="none" stroke="currentColor">
          <path d="M1 12H55M28 0v24" stroke-width=".6"/><path d="M28 2Q28 12 38 12Q28 12 28 22Q28 12 18 12Q28 12 28 2" fill="currentColor" stroke="none"/>
          <circle cx="28" cy="12" r="6" stroke-width=".55"/>
        </svg> Manuscripts
      </h1>
      <div class="ms-spread">
        <div class="ms-catalog">${(Object.keys(fields) as Field[]).map(field => category(field, nav)).join("")}</div>
        <div class="ms-study">${study(manuscripts[0])}</div>
      </div>
    </section>
    <section class="ms-reader" hidden></section>
    <a class="ms-back ms-corner" data-ms-route href="${esc(nav.url(indexPath))}" hidden><span>←</span> ${t("思想手稿", "Manuscripts")}</a>
  </div><div class="space-panel" data-ms-gallery hidden></div>`;
  const paper = root.querySelector<HTMLElement>(".ms-paper")!;
  const index = paper.querySelector<HTMLElement>(".ms-index")!;
  const reader = paper.querySelector<HTMLElement>(".ms-reader")!;
  const back = paper.querySelector<HTMLAnchorElement>(".ms-back")!;
  const galleryRoot = root.querySelector<HTMLElement>("[data-ms-gallery]")!;
  const gallery = mountProjectSpace(galleryRoot, nav);
  const links = [...index.querySelectorAll<HTMLAnchorElement>(".ms-entry")];
  const pens = [...index.querySelectorAll<SVGSVGElement>(".ms-script")].map(svg => {
    const letters = svg.querySelector("text")!;
    const guides = [...svg.querySelectorAll<SVGPathElement>("[data-pen]")];
    const lengths = guides.map(g => g.getTotalLength());
    const total = lengths.reduce((a, b) => a + b, 0);
    return (amount: number) => {
      if (amount === 1) return letters.removeAttribute("mask");
      letters.setAttribute("mask", letters.dataset.mask!);
      let distance = total * amount;
      guides.forEach((g, i) => {
        g.style.strokeDashoffset = String(1 - clamp(distance / lengths[i]));
        g.style.visibility = distance > 0 ? "" : "hidden";
        distance -= lengths[i];
      });
    };
  });

  let active: Manuscript | undefined;
  let selected: HTMLAnchorElement | undefined;
  let suspended = true;
  let indexScroll = 0;
  let changing: { finish(): void; reverse(): void } | undefined;

  // Keep the last plate in the margin so the pointer can move over to read it.
  const margin = index.querySelector<HTMLElement>(".ms-study")!;
  let preview = links[0];
  preview.dataset.preview = "";
  function previewStudy(link: HTMLAnchorElement, animate: boolean) {
    if (!animate) {
      margin.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
      margin.replaceChildren(margin.lastElementChild!);
    }
    if (link === preview) return;
    delete preview.dataset.preview;
    preview = link;
    preview.dataset.preview = "";
    const note = manuscripts.find(n => n.slug === link.dataset.note)!;
    const old = margin.lastElementChild!;
    const opacity = getComputedStyle(old).opacity;
    margin.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
    margin.replaceChildren(old);
    margin.insertAdjacentHTML("beforeend", study(note));
    const next = margin.lastElementChild!;
    if (reduced() || !animate) return old.remove();
    old.setAttribute("aria-hidden", "true");
    const retire = old.animate([{ opacity }, { opacity: 0, translate: "0 -6px" }],
      { duration: 245, easing: "ease-in", fill: "both" });
    retire.onfinish = () => old.remove();
    next.animate([{ opacity: 0, translate: "0 9px" }, { opacity: 1, translate: "0 0" }],
      { delay: 145, duration: 590, easing: "cubic-bezier(.2,.62,.22,1)", fill: "backwards" });
    next.querySelectorAll(".ms-trace").forEach(path => path.animate([
      { strokeDasharray: "1", strokeDashoffset: "1" }, { strokeDasharray: "1", strokeDashoffset: "0" },
    ], { delay: 135, duration: 830, fill: "backwards", easing: "ease-in-out" }));
  }
  for (const link of links) {
    link.addEventListener("pointerenter", e => {
      if (e.pointerType === "mouse" && !index.inert && !root.inert && !changing) previewStudy(link, true);
    });
    link.addEventListener("focus", () => { if (!changing) previewStudy(link, true); });
  }

  function capture(): Snapshot {
    if (!paper.hidden && !index.hidden) indexScroll = index.scrollTop;
    return {
      slug: active?.slug, scroll: indexScroll, reading: reader.scrollTop,
      focus: links.find(link => link === document.activeElement)?.dataset.note,
      density: reader.querySelector("input")?.valueAsNumber,
      gallery: galleryRoot.hidden ? undefined : gallery.capture(),
    };
  }

  function seatTitle() {
    if (!selected) return;
    const seat = selected.querySelector<HTMLElement>(".ms-seat")!;
    seat.append(reader.querySelector(".ms-title")!);
    seat.style.removeProperty("width");
    selected.append(reader.querySelector(".ms-head .ms-line")!);
    selected.removeAttribute("data-selected");
    selected = undefined;
    reader.replaceChildren();
  }

  // The actual title and rule travel together. Both scroll containers keep
  // their own layout while the title is on loan to the reader.
  function expand(note: Manuscript, opening: boolean, animate: boolean, snapshot?: Snapshot) {
    const target = links.find(link => link.dataset.note === note.slug)!;
    previewStudy(target, false);
    index.hidden = reader.hidden = back.hidden = false;
    index.inert = opening;
    reader.inert = back.inert = !opening;
    index.scrollTop = snapshot?.scroll ?? indexScroll;
    indexScroll = index.scrollTop;
    if (opening && !selected) {
      selected = target;
      reader.innerHTML = article(note, nav);
      const input = reader.querySelector("input");
      if (input) {
        // The drawing keeps its density as it travels between both views.
        const small = reader.querySelector(".ms-plate")!;
        const large = margin.querySelector(".ms-plate")!;
        input.valueAsNumber = snapshot?.slug === note.slug && snapshot.density
          ? snapshot.density : large.childElementCount;
        const draw = () => {
          const ink = waves(input.valueAsNumber);
          large.innerHTML = small.innerHTML = ink;
        };
        input.oninput = draw;
        draw();
      }
    }
    const seat = target.querySelector<HTMLElement>(".ms-seat")!;
    const head = reader.querySelector<HTMLElement>(".ms-head")!;
    const title = head.querySelector<HTMLElement>(".ms-title")
      ?? seat.querySelector<HTMLElement>(".ms-title")!;
    const line = head.querySelector<HTMLElement>(".ms-line") ?? target.querySelector<HTMLElement>(".ms-line")!;
    const reading = opening ? (snapshot?.slug === note.slug ? snapshot.reading : 0) : reader.scrollTop;
    reader.scrollTop = 0;
    let position = target.getBoundingClientRect();
    if (!opening && (position.bottom < 0 || position.top > paper.clientHeight)) {
      index.scrollTop += position.top - paper.clientHeight / 2;
      position = target.getBoundingClientRect();
    }
    const start = seat.getBoundingClientRect();
    if (opening) seat.style.width = start.width + "px";
    const font = parseFloat(getComputedStyle(seat).fontSize);
    target.dataset.selected = "";
    head.append(title, line);
    const end = title.getBoundingClientRect();
    const finish = () => {
      changing = undefined;
      group.forEach(animation => animation.cancel());
      paper.removeAttribute("data-turning");
      if (!opening) seatTitle();
      else reader.scrollTop = reading;
      reader.hidden = back.hidden = !opening;
      index.hidden = opening;
      if (animate) (opening ? head : target).focus({ preventScroll: true });
    };
    const group: Animation[] = [];
    if (!animate || reduced()) return finish();
    paper.dataset.turning = "";
    changing = {
      finish,
      reverse() {
        opening = !opening;
        index.inert = opening;
        reader.inert = back.inert = !opening;
        for (const animation of group) animation.reverse();
      },
    };
    const duration = 1560;
    // Reverse the same timing envelope on close, including the margin rules.
    const move = (node: Element, frames: Keyframe[], from: number, to: number) => {
      group.push(node.animate(frames, {
        duration: to - from, delay: opening ? from : duration - to, endDelay: opening ? duration - to : from, fill: "both",
        direction: opening ? "normal" : "reverse", easing: "cubic-bezier(.38,.02,.19,1)",
      }));
    };
    const scale = font / parseFloat(getComputedStyle(title).fontSize);
    const signal = "#906a3e";
    const transform = `translate(${start.left - end.left}px,${start.top - end.top}px) scale(${scale})`;
    move(title, [{ transform, color: signal }, { transform: "none" }], 205, 1095);
    const last = line.getBoundingClientRect();
    move(line, [
      { transform: `translate(${position.left - last.left}px,${position.bottom - 1 - last.top}px) scaleX(${position.width / last.width})`, backgroundColor: signal, opacity: .9 },
      { transform: "none" },
    ], 145, 1130);
    if (reading) {
      move(reader.querySelector(".ms-leaf")!, [{ transform: "none" }, { transform: `translateY(${-reading}px)` }], 960, duration);
      move(reader, [{ clipPath: "inset(-100% 0 -100%)" }, { clipPath: "inset(0)" }], 915, 970);
    }
    const others = index.querySelectorAll(".ms-corner, h2, .ms-entry:not([data-selected]), [data-selected] > :is(.ms-meta,.ms-number,.ms-arrow)");
    others.forEach((node, i) => move(node, [
      { opacity: getComputedStyle(node).opacity, translate: "0" },
      { opacity: 0, translate: "-32px" },
    ], 50 + i % 4 * 38, 510 + i % 4 * 35));
    const illustration = margin.querySelector(".ms-illustration:last-child .ms-plate");
    const marginal = reader.querySelector(".ms-plate");
    const a = illustration?.getBoundingClientRect();
    const b = marginal?.getBoundingClientRect();
    if (a?.width && b?.width && marginal && illustration) {
      // The plate follows its title into the typeset margin.
      move(illustration, [{ opacity: 0 }, { opacity: 0 }], 0, duration);
      move(margin.querySelector(".ms-illustration:last-child figcaption")!, [{ opacity: 1 }, { opacity: 0 }], 30, 470);
      move(marginal, [
        { transformOrigin: "0 0", transform: `translate(${a.left-b.left}px,${a.top-b.top}px) scale(${a.width/b.width})` },
        { transformOrigin: "0 0", transform: "none" },
      ], 165, 1210);
    } else {
      move(margin, [{ opacity: 1 }, { opacity: 0 }], 30, 490);
      if (marginal) move(marginal, [{ opacity: 0 }, { opacity: 1 }], 875, 1450);
    }
    move(reader.querySelector(".ms-margin .ms-line")!, [{ transform: "scaleX(0)" }, { transform: "none" }], 760, 1290);
    reader.querySelectorAll(".ms-prose > *, .ms-margin > :not(.ms-line,figure), .ms-margin input, .ms-imprint").forEach((el, i) => {
      const delay = Math.min(290, i * 58);
      move(el, [{ opacity: 0, translate: "0 12px" }, { opacity: 1, translate: "0 0" }], 795 + delay, 1270 + delay);
    });
    move(back, [{ opacity: 0 }, { opacity: 1 }], 1050, duration);
    const turn = changing;
    void Promise.allSettled(group.map(animation => animation.finished)).then(() => {
      if (turn === changing) finish();
    });
  }

  function show(url: URL, saved: unknown, source: boolean) {
    const snapshot = saved as Snapshot | undefined;
    const slug = url.pathname.replace(/^\/research\/?/, "").replace(/\/$/, "");
    const note = manuscripts.find(n => n.slug === slug);
    const legacy = !note && (Boolean(slug) || ["type", "q", "status", "gallery"].some(param => url.searchParams.has(param)));
    if (changing && !legacy && ((active && !note) || (!active && note && note.slug === selected?.dataset.note))) {
      active = note;
      if (note) document.title = note.title + " · " + t("思想手稿", "Manuscripts");
      changing.reverse();
      return;
    }
    changing?.finish();
    const animate = !suspended && !paper.hidden;
    suspended = false;
    galleryRoot.hidden = !legacy;
    paper.hidden = legacy;
    if (legacy) {
      gallery.show(url, snapshot?.gallery, { hasSource: source });
      return;
    }
    gallery.suspend();
    const previous = active;
    active = note;
    if (note) {
      if (previous) seatTitle();
      expand(note, true, animate && !previous, snapshot);
      document.title = note.title + " · " + t("思想手稿", "Manuscripts");
    } else if (previous) expand(previous, false, animate, snapshot);
    else {
      index.hidden = index.inert = false;
      reader.hidden = back.hidden = true;
      index.scrollTop = snapshot?.scroll ?? 0;
      if (snapshot?.focus) links.find(link => link.dataset.note === snapshot.focus)?.focus({ preventScroll: true });
    }
  }

  paper.addEventListener("click", event => {
    const link = (event.target as Element).closest<HTMLAnchorElement>("[data-ms-route]");
    if (!link || event.button || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (changing && link !== back) return;
    if (link === back) nav.returnToIndex();
    else nav.navigate(link.href);
  });
  window.addEventListener("keydown", event => {
    if (suspended || paper.hidden || root.inert || event.defaultPrevented || event.repeat || event.isComposing) return;
    if (event.key === "Escape" && active) {
      event.preventDefault();
      nav.returnToIndex();
    }
  });
  window.addEventListener("resize", () => changing?.finish());
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", () => {
    if (reduced()) changing?.finish();
  });

  function lines() {
    const rules = [...paper.querySelectorAll<HTMLElement>(".ms-line")].map(node => {
      const r = node.getBoundingClientRect();
      return { x1: r.left, x2: r.right, y: r.top + r.height / 2 };
    }).filter(l => l.x2 > l.x1).sort((a, b) => a.y - b.y);
    const seen = rules.filter(l => l.y >= 0 && l.y <= paper.clientHeight);
    return seen.length ? seen : rules;
  }

  const sections = [...index.querySelectorAll<HTMLElement>(".ms-field")].map(node => ({
    node, entries: node.querySelectorAll<HTMLElement>(".ms-entry"),
  }));
  const sweep = (t: number) => t * t * (3 - 2 * t);
  function inscribe(progress: number) {
    if (progress === 1 && !paper.hasAttribute("data-writing")) return;
    if (progress > 0 && progress < .435 && paper.hasAttribute("data-writing")) return;
    const amount = clamp((progress - .565) / .435);
    paper.toggleAttribute("data-writing", progress < 1);
    const registration = registrationAt(progress);
    paper.style.setProperty("--ms-rules", String(registration.rules));
    paper.style.setProperty("--ms-ink", String(amount));
    paper.style.setProperty("--ms-pencil", String(sweep(clamp((progress - .477) / .245))));
    paper.style.setProperty("--ms-registration", String(registration.dial));
    sections.forEach(({ node, entries }, i) => {
      const t = amount - i * .157;
      const stroke = clamp(t / (i ? .347 : .478));
      pens[i](.45 * stroke + .55 * sweep(stroke));
      node.style.setProperty("--ms-seal", String(sweep(clamp(t / .21))));
      entries.forEach((el, j) => {
        const ink = clamp((t - (i ? .122 : .188) - j * .08) / .394);
        el.style.setProperty("--ms-letter", String(sweep(ink)));
      });
    });
  }

  return {
    show, capture, lines, inscribe, paper,
    isRestorable: () => galleryRoot.hidden || gallery.isRestorable(),
    suspend() { changing?.finish(); suspended = true; gallery.suspend(); },
  };
}
