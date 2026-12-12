import { escapeHtml as html } from "./html.ts";
import { t } from "./locale.ts";
import {
  matchesMemoryPeriod,
  memoryBounds,
  memoryDate,
  memoryText,
  prepareMemoryCollection,
  publicMemories,
  type MemoryCollection,
  type MemoryMedia,
  type MemoryRecord,
} from "./memory-content.ts";
import type { CourtyardScene } from "./memory-courtyard.ts";
import { memoryDemos } from "./memory-demos.ts";
import "./memory-space.css";

interface BrowseState {
  period: string;
  place: string;
  topic: string;
  query: string;
  selected: string;
  indexOpen: boolean;
  hallScroll?: number;
  hallFocus?: string;
}

interface MemoryPosition {
  path: string;
  browse: BrowseState;
  scroll: number;
  focus: string;
  audio: Record<string, number>;
}

export interface MemorySnapshot extends MemoryPosition {
  sources: MemoryPosition[];
}

interface MemoryOptions {
  navigate(target: string, options?: { replace?: boolean; returnFromSource?: boolean }): void;
  url(path: string): string;
}

interface MemoryLocation {
  id: string;
  reflection: string;
  filters: Pick<BrowseState, "period" | "place" | "topic" | "query">;
  path: string;
}

const emptyBrowse = (): BrowseState => ({ period: "", place: "", topic: "", query: "", selected: "", indexOpen: false });
const emptyPosition = (path: string, browse = emptyBrowse()): MemorySnapshot => ({ path, browse, scroll: 0, focus: "", audio: {}, sources: [] });
const defaultCollection = prepareMemoryCollection(publicMemories);
let developerCollection: MemoryCollection | undefined;

function browsePath(browse: BrowseState) {
  const query = new URLSearchParams();
  if (browse.period) query.set("period", browse.period);
  if (browse.place) query.set("place", browse.place);
  if (browse.topic) query.set("topic", browse.topic);
  if (browse.query.trim()) query.set("q", browse.query.trim());
  return `/memory${query.size ? `?${query}` : ""}`;
}

function readerPath(id: string, reflection = "") {
  return `/memory/${encodeURIComponent(id)}${reflection ? `?${new URLSearchParams({ reflection })}` : ""}`;
}

function locationFor(url: URL): MemoryLocation {
  const pathname = url.pathname.replace(/\/+$/, "");
  let id = pathname.slice("/memory/".length);
  try { id = decodeURIComponent(id); } catch { /* Invalid encoded IDs have no matching record. */ }
  const reflection = url.searchParams.get("reflection") || "";
  const filters = {
    period: url.searchParams.get("period") || "",
    place: url.searchParams.get("place") || "",
    topic: url.searchParams.get("topic") || "",
    query: (url.searchParams.get("q") || "").slice(0, 150),
  };
  return { id, reflection, filters, path: id ? readerPath(id, reflection) : browsePath({ ...emptyBrowse(), ...filters }) };
}

const forward = '<span class="memory-arrow" aria-hidden="true">↗</span>';
const number = (value: number) => String(value).padStart(2, "0");
const readText = (value?: MemoryRecord["excerpt"]) => value ? html(memoryText(value)) : "";
const timeText = (record: MemoryRecord) => html(memoryDate(record.occurred));
const recordTitle = (record: MemoryRecord) => html(memoryText(record.title));
const demoMark = `<span class="memory-demo">${t("开发样例", "Development sample")}</span>`;

function normalized(value: string) {
  return value.toLocaleLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

function searchText(record: MemoryRecord, collection: MemoryCollection) {
  const fields = [
    record.title, record.excerpt, ...(record.body ?? []),
    ...(record.reflections?.flatMap(reflection => [reflection.title, ...reflection.body]) ?? []),
    ...(record.media?.flatMap(media => [media.caption, media.kind === "audio" ? media.transcript : media.alt]) ?? []),
    ...(record.places?.map(place => collection.places[place]) ?? []),
    ...(record.topics?.map(topic => collection.topics[topic]) ?? []),
  ];
  return normalized(fields.filter(value => value !== undefined).map(memoryText).join(" "));
}

function filtered(collection: MemoryCollection, browse: BrowseState) {
  const terms = normalized(browse.query.trim()).split(/\s+/).filter(Boolean);
  return collection.records.filter(record => {
    if (!matchesMemoryPeriod(record, browse.period)) return false;
    if (browse.place && !record.places?.includes(browse.place)) return false;
    if (browse.topic && !record.topics?.includes(browse.topic)) return false;
    if (!terms.length) return true;
    const haystack = searchText(record, collection);
    return terms.every(term => haystack.includes(term));
  });
}

function timeGroup(record: MemoryRecord): string {
  if (record.occurred.precision === "unknown") return "unrecorded";
  const span = memoryBounds(record.occurred);
  if (!span) return "approximate";
  return span[0].slice(0, 4) === span[1].slice(0, 4) ? span[0].slice(0, 4) : "multi-year";
}

function periodOptions(collection: MemoryCollection) {
  const available = new Map<string, string>();
  for (const record of collection.records) {
    const span = memoryBounds(record.occurred);
    if (!span) continue;
    for (const boundary of span) {
      const year = boundary.slice(0, 4);
      available.set(year, memoryDate({ precision: "year", value: year }));
      if (record.occurred.precision === "year") continue;
      const month = boundary.slice(0, 7);
      available.set(month, memoryDate({ precision: "month", value: month }));
    }
  }
  const options = [...available].sort(([keyA], [keyB]) => keyB.slice(0, 4).localeCompare(keyA.slice(0, 4)) || keyA.length - keyB.length || keyB.localeCompare(keyA));
  const named = new Map(collection.records.flatMap(record => (record.periods ?? []).map(period => [period, memoryText(collection.periods[period])] as const)));
  options.push(...named);
  if (collection.records.some(record => timeGroup(record) === "approximate")) options.push(["approximate", t("约略时间", "Approximate dates")]);
  if (collection.records.some(record => timeGroup(record) === "unrecorded")) options.push(["unrecorded", t("日期未记", "Dates unrecorded")]);
  return options;
}

function openableOptions(collection: MemoryCollection, field: "places" | "topics") {
  const keys = new Set(collection.records.flatMap(record => record[field] ?? []));
  return [...keys].map(id => [id, memoryText(collection[field][id])] as const);
}

function groupTitle(key: string) {
  switch (key) {
    case "unrecorded": return t("日期未记", "Dates unrecorded");
    case "approximate": return t("约略时间", "Approximate dates");
    case "multi-year": return t("跨年记录", "Multi-year entries");
    default: return memoryDate({ precision: "year", value: key });
  }
}

function labelOptions(values: readonly (readonly [string, string])[], selected: string, defaultLabel: string) {
  const supported = !selected || values.some(([value]) => value === selected);
  // An explicit URL may ask for a period with no entries yet.
  const selectedLabel = /^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/.test(selected)
    ? memoryDate({ precision: selected.length === 4 ? "year" : "month", value: selected })
    : t("所选筛选", "Selected filter");
  return `<option value="">${defaultLabel}</option>${supported ? "" : `<option selected value="${html(selected)}">${html(selectedLabel)}</option>`}${values.map(([value, name]) =>
    `<option value="${html(value)}"${value === selected ? " selected" : ""}>${html(name)}</option>`).join("")}`;
}

export function mountMemorySpace(root: HTMLElement, options: MemoryOptions) {
  root.classList.add("memory-space");
  root.setAttribute("tabindex", "-1");
  const narrow = matchMedia("(max-width: 760px)");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const reduceMotion = () => {
    if (reduced.matches || document.querySelector("#stage.reduce-surfaces")) return true;
    try {
      const settings = JSON.parse(localStorage.getItem("atlas-settings") || "{}");
      return settings?.motionPreset === "reduced" || settings?.motion?.surfaceTransitions === false;
    } catch { return false; }
  };
  const textOnly = () => currentUrl.searchParams.get("text") === "1";
  let currentUrl = new URL("/memory", location.href);
  let collection = defaultCollection;
  let view = locationFor(currentUrl);
  let state = emptyPosition(view.path);
  let pending: MemorySnapshot | undefined;
  let active = false;
  let builtHall = false;
  let crossSource = false;
  let animation: Animation | undefined;
  let canvasScene: CourtyardScene | undefined;
  let loadingCanvas: HTMLCanvasElement | undefined;
  let restoration = 0;

  function link(path: string, label: string, intent: string, attributes = "") {
    return `<a href="${html(options.url(path))}" data-memory-intent="${intent}" ${attributes}>${label}</a>`;
  }

  function windowSlice(results: readonly MemoryRecord[]) {
    const size = narrow.matches ? 1 : 3;
    const index = Math.max(0, results.findIndex(record => record.id === state.browse.selected));
    const start = index - index % size;
    return { start, size, visible: results.slice(start, start + size) };
  }

  function capture(): MemorySnapshot {
    const index = root.querySelector<HTMLDetailsElement>("#memory-time-index");
    const audio = { ...state.audio };
    for (const player of root.querySelectorAll<HTMLAudioElement>("audio[data-memory-audio]")) {
      if (player.dataset.memoryAudio && Number.isFinite(player.currentTime)) audio[player.dataset.memoryAudio] = player.currentTime;
    }
    const focus = document.activeElement instanceof HTMLElement && root.contains(document.activeElement)
      ? document.activeElement.id : state.focus;
    return {
      ...state,
      browse: { ...state.browse, indexOpen: index?.open ?? state.browse.indexOpen },
      audio,
      sources: [...state.sources],
      scroll: root.scrollTop,
      focus,
    };
  }

  function showHallScaffold() {
    root.innerHTML = `
      <div class="memory-shell">
        <header class="memory-heading" aria-labelledby="memory-title">
          <div>
            <p class="memory-overline">${t("时间记忆大厅", "Memory hall")}</p>
            <h1 id="memory-title" tabindex="-1">${t("时间庭院", "The Time Courtyard")}</h1>
          </div>
          <form class="memory-filters" aria-label="${t("筛选记忆", "Filter memories")}">
            <label for="memory-period">${t("时期", "Period")}<select id="memory-period" name="period"></select></label>
            <label for="memory-place">${t("地点", "Place")}<select id="memory-place" name="place"></select></label>
            <label for="memory-topic">${t("主题", "Topic")}<select id="memory-topic" name="topic"></select></label>
            <label class="memory-query" for="memory-query">${t("搜索", "Search")}<input type="search" id="memory-query" name="q" maxlength="150" autocomplete="off" placeholder="${t("标题或正文", "Title or text")}"></label>
          </form>
        </header>
        <section class="memory-courtyard" aria-label="${t("庭院窗口", "Courtyard windows")}">
          <div class="memory-courtyard-drawing" aria-hidden="true"><i></i><i></i><i></i></div>
          <canvas class="memory-courtyard-render" aria-hidden="true"></canvas>
          <div class="memory-portal-links" aria-hidden="true"></div>
          <div class="memory-window-band"></div>
        </section>
        <div class="memory-hall-footer">
          <p class="memory-range" role="status" aria-live="polite"></p>
          <div class="memory-page-controls"></div>
        </div>
        <details id="memory-time-index" class="memory-time-index"><summary id="memory-index-toggle">${t("时间目录", "Chronological index")}<span aria-hidden="true">+</span></summary><div class="memory-time-index-content"></div></details>
      </div>`;
    builtHall = true;
  }

  function loadCourtyard(count: number, light: number, animate: boolean) {
    if (!active || textOnly() || !builtHall) return;
    const canvas = root.querySelector<HTMLCanvasElement>(".memory-courtyard-render")!;
    if (canvasScene) {
      canvasScene.setWindowCount(count, light, animate);
      return;
    }
    if (loadingCanvas === canvas || canvas.dataset.unavailable) return;
    loadingCanvas = canvas;
    void import("./memory-courtyard.ts").then(({ createCourtyard }) => {
      if (!active || !canvas.isConnected || loadingCanvas !== canvas) return;
      canvasScene = createCourtyard(canvas, openings => {
        const portals = root.querySelectorAll<HTMLElement>(".memory-portal");
        openings.forEach((opening, index) => {
          const portal = portals[index];
          if (!portal) return;
          portal.style.left = `${opening.left}%`;
          portal.style.top = `${opening.top}%`;
          portal.style.width = `${opening.width}%`;
          portal.style.height = `${opening.height}%`;
        });
      });
      const results = filtered(collection, state.browse);
      const { visible } = windowSlice(results);
      canvasScene.setWindowCount(visible.length, lightFor(state.browse.period), false);
    }).catch(() => {
      // Filters, the window labels and the reader are HTML, including in the fallback.
      canvas.dataset.unavailable = "true";
    }).finally(() => {
      if (loadingCanvas === canvas) loadingCanvas = undefined;
    });
  }

  function lightFor(period: string) {
    if (!period) return 0;
    const month = /^\d{4}-(\d{2})$/.exec(period)?.[1];
    return month ? (Number(month) - 6) / 6 : -0.5;
  }

  function renderHall(reshuffle: boolean) {
    if (!builtHall) showHallScaffold();
    const browse = state.browse;
    const results = filtered(collection, browse);
    if (!results.some(record => record.id === browse.selected)) browse.selected = results[0]?.id ?? "";
    const { visible, start, size } = windowSlice(results);
    const form = root.querySelector<HTMLFormElement>(".memory-filters")!;
    const fields = [
      ["period", periodOptions(collection), t("所有时期", "All periods")],
      ["place", openableOptions(collection, "places"), t("所有地点", "All places")],
      ["topic", openableOptions(collection, "topics"), t("所有主题", "All topics")],
    ] as const;
    for (const [field, values, heading] of fields) {
      const select = form.elements.namedItem(field) as HTMLSelectElement;
      const next = labelOptions(values, browse[field], heading);
      if (select.dataset.options !== next) {
        select.innerHTML = next;
        select.dataset.options = next;
      }
      select.closest("label")!.hidden = field !== "period" && !values.length && !browse[field];
    }
    const input = form.elements.namedItem("q") as HTMLInputElement;
    if (input.value !== browse.query) input.value = browse.query;
    const stage = root.querySelector<HTMLElement>(".memory-courtyard")!;
    stage.dataset.openings = String(visible.length);
    stage.style.setProperty("--memory-sun", String(lightFor(browse.period)));
    stage.querySelector<HTMLElement>(".memory-portal-links")!.innerHTML = visible.map(record =>
      link(readerPath(record.id), "", "open", `class="memory-portal" tabindex="-1" title="${recordTitle(record)}"`),
    ).join("");
    const band = stage.querySelector<HTMLElement>(".memory-window-band")!;
    band.innerHTML = visible.length ? visible.map(record => {
      const medium = record.media?.[0];
      const marker = medium?.kind === "audio" ? t("声音", "Audio") : medium?.kind === "photo" ? t("照片", "Photo") : "";
      return link(readerPath(record.id), `<span class="memory-window-date">${timeText(record)} ${marker ? `<em>${marker}</em>` : ""}</span><strong>${recordTitle(record)}</strong>${record.excerpt ? `<small>${readText(record.excerpt)}</small>` : ""}${record.isDemo ? demoMark : ""}${forward}`, "open", `class="memory-window" id="memory-window-${record.id}"${record.id === browse.selected ? " data-selected" : ""}`);
    }).join("") : `
      <div class="memory-empty">
        <p>${collection.records.length ? t("这组筛选没有记忆", "No memories match these filters") : t("暂无公开记忆", "No public memories yet")}</p>
        ${browsePath(browse) !== "/memory" ? link("/memory", t("清除筛选", "Clear filters"), "clear") : ""}
      </div>`;
    const status = root.querySelector<HTMLElement>(".memory-range")!;
    status.textContent = results.length
      ? t(`${number(start + 1)}–${number(start + visible.length)} ／ 共 ${number(results.length)} 条`, `${number(start + 1)}–${number(start + visible.length)} of ${number(results.length)} entries`)
      : t("0 条记录", "0 entries");
    root.querySelector<HTMLElement>(".memory-page-controls")!.innerHTML = `
      <button type="button" data-memory-page="previous" id="memory-prev-group" ${start > 0 ? "" : "disabled"}><span aria-hidden="true">←</span> ${t("上一组", "Previous")}</button>
      <button type="button" data-memory-page="next" id="memory-next-group" ${start + size < results.length ? "" : "disabled"}>${t("下一组", "Next")} <span aria-hidden="true">→</span></button>`;
    const index = root.querySelector<HTMLDetailsElement>("#memory-time-index")!;
    index.open = browse.indexOpen;
    const grouped = new Map<string, MemoryRecord[]>();
    for (const record of results) {
      const key = timeGroup(record);
      const group = grouped.get(key) ?? [];
      group.push(record);
      grouped.set(key, group);
    }
    index.querySelector<HTMLElement>(".memory-time-index-content")!.innerHTML = results.length
      ? [...grouped].map(([key, group]) => `<section><h2>${html(groupTitle(key))}</h2><ul>${group.map(record => `<li>${link(readerPath(record.id), `<span class="memory-index-date">${timeText(record)}</span><strong>${recordTitle(record)}</strong>${record.isDemo ? demoMark : ""}${forward}`, "open", `id="memory-index-${record.id}"`)}</li>`).join("")}</ul></section>`).join("")
      : `<p>${t("所选范围内暂无记录。", "There are no entries in this range.")}</p>`;
    if (reshuffle && !reduceMotion()) {
      animation?.cancel();
      animation = band.animate([{ opacity: 0.62, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: 360, easing: "cubic-bezier(.21,.76,.27,1)" });
    }
    loadCourtyard(visible.length, lightFor(browse.period), reshuffle && !reduceMotion());
  }

  function mediaMarkup(media: MemoryMedia, index: number) {
    const source = html(media.src);
    const caption = html(memoryText(media.caption));
    const failure = t("媒体暂不可用。", "This media is unavailable.");
    if (media.kind === "photo") {
      return `<figure class="memory-media"><button type="button" class="memory-photo-button" data-memory-photo="${index}" aria-label="${t("放大照片", "Enlarge photo")}"><img loading="lazy" src="${source}" alt="${html(memoryText(media.alt))}"></button><figcaption>${caption}</figcaption><p data-media-error hidden>${failure}</p></figure>`;
    }
    return `<figure class="memory-media"><figcaption>${caption}</figcaption><audio controls preload="none" data-memory-audio="${view.id}:${index}" src="${source}" aria-label="${caption}"></audio><p>${html(memoryText(media.transcript))}</p><p data-media-error hidden>${failure}</p></figure>`;
  }

  function renderMissing() {
    root.innerHTML = `<section class="memory-reader memory-missing">
      ${link("/memory", `← ${t("返回时间庭院", "Back to the courtyard")}`, "courtyard", 'class="memory-back"')}
      <h1 id="memory-title" tabindex="-1">${t("找不到这条记忆", "Memory not found")}</h1>
      <p>${t("这条记录当前不可访问。", "This entry is unavailable.")}</p>
      ${crossSource ? `<button type="button" data-memory-cross-return>${t("返回来源", "Return to source")}</button>` : ""}
    </section>`;
  }

  function renderReader() {
    builtHall = false;
    canvasScene?.dispose();
    canvasScene = undefined;
    const record = collection.records.find(item => item.id === view.id);
    if (!record) {
      renderMissing();
      return;
    }
    const reflection = record.reflections?.find(item => item.id === view.reflection);
    const results = filtered(collection, state.browse);
    const at = results.indexOf(record);
    const related = record.related?.flatMap(relation => {
      const target = collection.records.find(item => item.id === relation.id);
      return target ? [{ target, reason: memoryText(relation.reason) }] : [];
    }) ?? [];
    const places = (record.places ?? []).flatMap(place => {
      const neighbors = collection.records.filter(item => item !== record && item.places?.includes(place));
      return neighbors.length ? [{ place, neighbors }] : [];
    });
    const lastSource = state.sources.at(-1);
    root.innerHTML = `
      <article class="memory-reader" aria-labelledby="memory-title">
        <nav class="memory-reader-nav" aria-label="${t("记忆导航", "Memory navigation")}">
          ${link(browsePath(state.browse), `← ${t("返回时间庭院", "Back to the courtyard")}`, "courtyard", 'class="memory-back" id="memory-back"')}
          ${lastSource ? link(lastSource.path, t("返回来源记忆", "Return to the source entry"), "source", 'class="memory-back"') : ""}
          ${!lastSource && crossSource ? `<button type="button" class="memory-back" data-memory-cross-return>${t("返回来源", "Return to source")}</button>` : ""}
          <span>${t("时间庭院", "Time Courtyard")} <span aria-hidden="true">/</span> ${t("记忆", "Memory")}</span>
        </nav>
        <header class="memory-reader-header">
          <div class="memory-overline memory-reader-date">${t("发生", "Occurred")} · ${timeText(record)} ${record.isDemo ? demoMark : ""}</div>
          <h1 id="memory-title" tabindex="-1">${recordTitle(record)}</h1>
          ${record.excerpt ? `<p>${readText(record.excerpt)}</p>` : ""}
          <dl>${record.recorded ? `<div><dt>${t("记录时间", "Recorded")}</dt><dd>${html(memoryDate(record.recorded))}</dd></div>` : ""}${record.places?.length ? `<div><dt>${t("地点", "Place")}</dt><dd>${record.places.map(place => html(memoryText(collection.places[place]))).join(" · ")}</dd></div>` : ""}</dl>
        </header>
        <div class="memory-reader-columns">
          <div>
            ${record.reflections?.length ? `<nav class="memory-layers" aria-label="${t("阅读视角", "Reading perspective")}">
              ${link(readerPath(record.id), t("当时 · 原记录", "Then · original entry"), "layer", !reflection ? 'aria-current="page"' : "")}
              ${record.reflections.map(item => link(readerPath(record.id, item.id), `${t("后来", "Later")} · ${html(memoryDate(item.written))}`, "layer", item === reflection ? 'aria-current="page"' : "")).join("")}
            </nav>` : ""}
            ${view.reflection && !reflection ? `<p class="memory-notice" role="status">${t("这条后记当前不可访问。以下是原记录。", "That reflection is unavailable. The original entry follows.")}</p>` : ""}
            <section class="memory-prose${reflection ? " memory-reflection" : ""}" tabindex="-1" id="memory-content" aria-label="${reflection ? t("后来回看", "Reflection") : t("原记录", "Original entry")}">
              ${reflection ? `<p class="memory-overline">${t("回望时间", "Reflection date")} · ${html(memoryDate(reflection.written))}</p>${reflection.title ? `<h2>${html(memoryText(reflection.title))}</h2>` : ""}` : ""}
              ${(reflection?.body ?? record.body ?? []).map(paragraph => `<p>${html(memoryText(paragraph))}</p>`).join("")}
              ${reflection ? "" : (record.media ?? []).map(mediaMarkup).join("")}
            </section>
            ${results.length > 1 ? `<nav class="memory-entry-pager" aria-label="${t("当前范围内的记忆", "Memories in the current range")}">
              <p>${number(at + 1)}/${number(results.length)} · ${state.browse.period ? html(periodOptions(collection).find(([key]) => key === state.browse.period)?.[1] ?? t("所选时期", "Selected period")) : t("当前浏览范围", "Current browsing range")}</p>
              <div>${results[at - 1] ? link(readerPath(results[at - 1].id), `← ${t("上一条", "Previous entry")}`, "adjacent") : ""}
              ${results[at + 1] ? link(readerPath(results[at + 1].id), `${t("下一条", "Next entry")} →`, "adjacent") : ""}</div></nav>` : ""}
          </div>
          ${places.length || related.length || record.project ? `<aside class="memory-relations" aria-label="${t("相关记忆", "Related memories")}">
            ${places.map(({ place, neighbors }) => `<section><h2>${t("同一地点", "At the same place")}</h2><p>${html(memoryText(collection.places[place]))}</p><ul>${neighbors.slice(0, 4).map(other => `<li>${link(readerPath(other.id), `<span>${timeText(other)}</span><strong>${recordTitle(other)}</strong>${forward}`, "related", `id="memory-at-${place}-${other.id}"`)}</li>`).join("")}</ul></section>`).join("")}
            ${related.length ? `<section><h2>${t("关联记录", "Related entries")}</h2><ul>${related.slice(0, 4).map(({ target, reason }) => `<li>${link(readerPath(target.id), `<span>${html(reason)}</span><strong>${recordTitle(target)}</strong>${forward}`, "related", `id="memory-related-${target.id}"`)}</li>`).join("")}</ul></section>` : ""}
            ${record.project && /^\/research\/[a-z\d-]+$/.test(record.project.path) ? `<section><h2>${t("关联项目", "Related project")}</h2>${link(record.project.path, `${html(memoryText(record.project.reason))}${forward}`, "project")}</section>` : ""}
          </aside>` : ""}
        </div>
      </article>`;
    for (const audio of root.querySelectorAll<HTMLAudioElement>("audio[data-memory-audio]")) {
      const position = state.audio[audio.dataset.memoryAudio ?? ""];
      if (position) {
        audio.preload = "metadata";
        audio.addEventListener("loadedmetadata", () => { audio.currentTime = Math.min(position, audio.duration); }, { once: true });
      }
    }
  }

  function move(path: string, next: MemorySnapshot, replace = false) {
    const destination = locationFor(new URL(options.url(path), location.href));
    if (destination.path === view.path) return;
    pending = { ...next, path: destination.path };
    options.navigate(path, { replace });
  }

  function resetHall() {
    const current = capture();
    const browse = { ...emptyBrowse(), indexOpen: current.browse.indexOpen };
    if (view.path === "/memory") {
      state.browse = browse;
      renderHall(true);
      return;
    }
    move("/memory", { ...current, browse, focus: "memory-period" }, !view.id);
  }

  function returnToCourtyard() {
    const current = capture();
    const browse = { ...current.browse, selected: view.id };
    const focus = collection.records.some(record => record.id === view.id)
      ? browse.hallFocus || `memory-window-${view.id}`
      : "memory-title";
    move(browsePath(browse), { ...emptyPosition("", browse), scroll: browse.hallScroll ?? 0, focus });
  }

  function openRecord(path: string, intent: string) {
    const current = capture();
    const target = locationFor(new URL(options.url(path), location.href));
    const includesTarget = filtered(collection, current.browse).some(record => record.id === target.id);
    const groups = includesTarget ? current.browse : emptyBrowse();
    const browse = { ...groups, selected: target.id };
    if (intent === "layer") {
      move(path, { ...current, scroll: 0, focus: "memory-content" });
      return;
    }
    if (!view.id) {
      browse.hallScroll = current.scroll;
      browse.hallFocus = current.focus.startsWith("memory-index-") ? `memory-index-${target.id}` : `memory-window-${target.id}`;
    } else {
      browse.hallFocus = browse.hallFocus?.startsWith("memory-index-") ? `memory-index-${target.id}` : `memory-window-${target.id}`;
    }
    const { sources: priorSources, ...sourcePosition } = current;
    const sources = intent === "related" ? [...priorSources, sourcePosition].slice(-12) : priorSources;
    move(path, { ...emptyPosition("", browse), sources, focus: "memory-title" });
  }

  function changeFilters(input: HTMLInputElement | HTMLSelectElement) {
    const field = input.name === "q" ? "query" : input.name;
    if (field !== "query" && field !== "period" && field !== "place" && field !== "topic") return;
    const current = capture();
    const browse = { ...current.browse, [field]: input.value, selected: "" };
    const path = browsePath(browse);
    if (path === view.path) {
      state.browse = browse;
      renderHall(false);
      return;
    }
    move(path, { ...current, browse, focus: input.id }, true);
  }

  function enlargePhoto(source: HTMLButtonElement) {
    const image = source.querySelector("img");
    if (!image?.complete || !image.naturalWidth) return;
    const dialog = document.createElement("dialog");
    dialog.className = "memory-lightbox";
    dialog.innerHTML = `<form method="dialog"><button type="submit" autofocus>${t("关闭照片", "Close photo")}</button></form><img src="${html(image.src)}" alt="${html(image.alt)}">`;
    dialog.addEventListener("close", () => {
      dialog.remove();
      if (active) source.focus({ preventScroll: true });
    }, { once: true });
    root.append(dialog);
    dialog.showModal();
  }

  root.addEventListener("click", event => {
    if (!active || !(event.target instanceof Element)) return;
    const control = event.target.closest<HTMLElement>("[data-memory-intent], [data-memory-page], [data-memory-photo], [data-memory-cross-return]");
    if (!control) return;
    if (control instanceof HTMLAnchorElement) {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const path = `${control.pathname}${control.search}`;
      event.preventDefault();
      switch (control.dataset.memoryIntent) {
        case "clear": resetHall(); break;
        case "courtyard": returnToCourtyard(); break;
        case "source": {
          const source = state.sources.at(-1);
          if (source) move(source.path, { ...source, sources: state.sources.slice(0, -1) });
          break;
        }
        case "project": options.navigate(path); break;
        case "open":
        case "related":
        case "adjacent":
        case "layer": openRecord(path, control.dataset.memoryIntent); break;
      }
      return;
    }
    if (control.hasAttribute("data-memory-cross-return")) {
      options.navigate("/memory", { returnFromSource: true });
      return;
    }
    if (control.hasAttribute("data-memory-photo") && control instanceof HTMLButtonElement) {
      enlargePhoto(control);
      return;
    }
    if (control.dataset.memoryPage) {
      const results = filtered(collection, state.browse);
      const { start, size } = windowSlice(results);
      const record = results[start + (control.dataset.memoryPage === "next" ? size : -size)];
      if (!record) return;
      state = capture();
      state.browse.selected = record.id;
      renderHall(true);
      const button = root.querySelector<HTMLButtonElement>(`#${control.id}`);
      const fallback = root.querySelector<HTMLElement>(`#memory-window-${record.id}`);
      (button?.disabled ? fallback : button)?.focus({ preventScroll: true });
    }
  });

  root.addEventListener("submit", event => { if (event.target instanceof HTMLFormElement && event.target.matches(".memory-filters")) event.preventDefault(); });
  root.addEventListener("input", event => {
    if (event.target instanceof HTMLInputElement && !(event as InputEvent).isComposing) changeFilters(event.target);
  });
  root.addEventListener("compositionend", event => { if (event.target instanceof HTMLInputElement) changeFilters(event.target); });
  root.addEventListener("change", event => { if (event.target instanceof HTMLSelectElement) changeFilters(event.target); });
  root.addEventListener("keydown", event => {
    if (event.key !== "Escape" || event.defaultPrevented || !active || !view.id || root.querySelector("dialog[open]")) return;
    if (event.target instanceof Element && event.target.closest("input, audio, video, select, [contenteditable]")) return;
    event.preventDefault();
    returnToCourtyard();
  });
  root.addEventListener("error", event => {
    if (!(event.target instanceof HTMLImageElement || event.target instanceof HTMLAudioElement)) return;
    const warning = event.target.closest(".memory-media")?.querySelector<HTMLElement>("[data-media-error]");
    if (!warning) return;
    warning.hidden = false;
    if (event.target instanceof HTMLImageElement) event.target.closest("button")?.setAttribute("hidden", "");
  }, true);
  narrow.addEventListener("change", () => {
    if (active && builtHall) {
      state = capture();
      renderHall(false);
    }
  });

  return {
    show(url: URL, snapshot?: MemorySnapshot, context?: { hasSource: boolean }) {
      const previous = view;
      currentUrl = url;
      view = locationFor(url);
      crossSource = context?.hasSource ?? false;
      const candidate = pending?.path === view.path ? pending : snapshot?.path === view.path ? snapshot : undefined;
      pending = undefined;
      state = candidate ? { ...candidate, browse: { ...candidate.browse } } : emptyPosition(view.path);
      const dev = import.meta.env.DEV && url.searchParams.get("demo") === "1";
      collection = dev ? (developerCollection ??= prepareMemoryCollection(publicMemories, memoryDemos())) : defaultCollection;
      if (!view.id) {
        // A routed filter wins over a saved filter. Keep trailing spaces during live typing.
        const liveQuery = candidate?.browse.query;
        Object.assign(state.browse, view.filters);
        if (typeof liveQuery === "string" && liveQuery.trim() === view.filters.query) state.browse.query = liveQuery;
      } else {
        if (!filtered(collection, state.browse).some(record => record.id === view.id)) state.browse = emptyBrowse();
        state.browse.selected = view.id;
      }
      active = true;
      const needsFocus = !candidate || Boolean(state.focus);
      if (view.id) {
        for (const audio of root.querySelectorAll<HTMLAudioElement>("audio")) audio.pause();
        renderReader();
        if (!reduceMotion() && previous.path !== view.path) {
          const prose = root.querySelector(previous.id ? ".memory-prose" : ".memory-reader-header");
          animation?.cancel();
          animation = prose?.animate([{ opacity: 0.74, transform: "translateY(5px)" }, { opacity: 1, transform: "none" }], { duration: previous.id ? 230 : 350, easing: "ease-out" });
        }
      } else {
        renderHall(previous.path !== view.path && !previous.id);
      }
      cancelAnimationFrame(restoration);
      const restore = () => {
        if (!active) return;
        root.scrollTop = state.scroll;
        if (needsFocus) {
          const target = (state.focus ? root.querySelector<HTMLElement>(`#${CSS.escape(state.focus)}`) : null)
            ?? root.querySelector<HTMLElement>("#memory-title");
          if (target !== document.activeElement) target?.focus({ preventScroll: true });
          if (!view.id && /^memory-(window|index)-/.test(state.focus)) target?.scrollIntoView({ block: "nearest" });
        }
      };
      restore();
      restoration = requestAnimationFrame(restore);
    },
    capture,
    isRestorable: () => !view.id || collection.records.some(record => record.id === view.id),
    suspend() {
      active = false;
      pending = undefined;
      cancelAnimationFrame(restoration);
      animation?.cancel();
      canvasScene?.suspend();
      root.querySelector<HTMLDialogElement>("dialog[open]")?.close();
      for (const audio of root.querySelectorAll<HTMLAudioElement>("audio")) audio.pause();
    },
  };
}
