import { escapeHtml as esc } from "./html";
import { lang, t } from "./locale";
import { publicProjects, type Project, type ProjectKind, type ProjectLink, type ProjectObservation, type ProjectStatus, type ProjectStructure, type ProjectView } from "./project-content";
import { projectExamples } from "./project-demo-content";
import "./project-space.css";

type ProjectNavigator = {
  navigate(target: string, options?: { replace?: boolean; returnFromSource?: boolean }): void;
  url(path: string): string;
};
type Viewport = { scroll: number; focus?: string };
type Filters = { kind: string; status: string; query: string };
type Gallery = Filters & Viewport & { selected?: string };
type ProjectVisit = { ids: string[]; gallery: Gallery; filtered: boolean };
type Workbench = { expanded: boolean; module: number | null; step: number | null; value: number; compare: boolean };
export type ProjectSnapshot = {
  address: string;
  viewport: Viewport;
  gallery: Gallery;
  visit?: ProjectVisit;
  workbenches: Record<string, Workbench>;
};

const hall = "/research";
const galleryHome = hall + "?gallery=1";

const kindNames: Record<ProjectKind, string> = {
  installation: t("数字装置", "Digital installation"), animation: t("交互动画", "Interactive animation"),
  study: t("生成式研究", "Generative study"), paper: t("论文", "Paper"),
  software: t("软件系统", "Software system"), experiment: t("实验", "Experiment"),
};
const statusNames: Record<ProjectStatus, string> = {
  released: t("已发布", "Released"), prototype: t("原型", "Prototype"),
  concept: t("概念", "Concept"), teaching: t("教学示例", "Teaching example"),
};
const viewNames: Record<ProjectView, string> = {
  overview: t("概览", "Overview"), method: t("方法", "Method"), results: t("结果", "Results"),
  resources: t("资料", "Resources"), demo: t("演示", "Demo"),
};
const workbenchDefault = (value: number): Workbench => ({ expanded: false, module: null, step: null, value, compare: false });

function projectPath(slug: string, view: ProjectView = "overview") {
  return `${hall}/${encodeURIComponent(slug)}${view === "overview" ? "" : `?view=${view}`}`;
}

function galleryPath(filters: Filters) {
  const query = new URLSearchParams();
  if (filters.kind) query.set("type", filters.kind);
  if (filters.status) query.set("status", filters.status);
  if (filters.query) query.set("q", filters.query);
  return query.size ? `${hall}?${query}` : galleryHome;
}

function views(project: Project): ProjectView[] {
  const available: ProjectView[] = ["overview"];
  if (project.method || project.workbench) available.push("method");
  if (project.results) available.push("results");
  if (project.resources?.length) available.push("resources");
  if (project.demos?.length || project.workbench?.kind === "observation") available.push("demo");
  return available;
}

function filteredProjects(projects: Project[], filters: Filters) {
  const query = filters.query.trim().toLocaleLowerCase();
  return projects.filter(project => {
    if (filters.kind && project.kind !== filters.kind) return false;
    if (filters.status && project.status !== filters.status) return false;
    const haystack = [project.title, project.slug, project.question, project.summary, project.medium, kindNames[project.kind]];
    return !query || haystack.join(" ").toLocaleLowerCase().includes(query);
  });
}

function title(value: string) {
  return `<h1 data-project-heading data-project-focus="heading" tabindex="-1">${esc(value)}</h1>`;
}

function detailMeta(project: Project) {
  return `<p class="project-meta"><span>${esc(kindNames[project.kind])}</span><span>${esc(statusNames[project.status])}</span>${project.isDemo ? `<strong>${t("开发样例", "Development sample")}</strong>` : ""}</p>`;
}

function exhibit(project: Project) {
  const artwork = project.exhibit;
  if (artwork && "image" in artwork) {
    return `<img class="project-photo" src="${esc(artwork.image)}" alt="${esc(artwork.description)}" decoding="async">`;
  }
  if (artwork && "glyph" in artwork) {
    return `<svg class="project-glyph" viewBox="0 0 280 205" role="img" aria-label="${esc(artwork.description)}"><use href="/assets/glyphs.svg#${artwork.glyph}"/></svg>`;
  }
  return `<span class="project-text-exhibit" aria-hidden="true"><i></i><b>${esc(project.title)}</b><small>${esc(project.medium ?? kindNames[project.kind])}</small></span>`;
}

function resources(links: ProjectLink[], internal = false, nav?: ProjectNavigator) {
  return `<ul class="project-links">${links.map((link, index) => `<li>
    <a ${internal ? "data-project-route" : ""} href="${esc(internal && nav ? nav.url(link.href) : link.href)}" data-project-focus="link-${index}">${esc(link.label)} <span aria-hidden="true">↗</span></a>
    ${link.note ? `<p>${esc(link.note)}</p>` : ""}</li>`).join("")}</ul>`;
}

export function mountProjectSpace(root: HTMLElement, nav: ProjectNavigator) {
  root.classList.add("project-space");
  root.setAttribute("aria-label", t("项目展厅", "Research gallery"));
  const published = publicProjects().filter(project => project.publication === "public" && !project.isDemo);
  let projects = published;
  let address = hall;
  let gallery: Gallery = { kind: "", status: "", query: "", scroll: 0 };
  let visit: ProjectVisit | undefined;
  let activeProject: Project | undefined;
  let hasSource = false;
  let restorable = true;
  let workbenches: ProjectSnapshot["workbenches"] = {};
  let renderId = 0;

  function link(path: string, text: string, focus: string, classes = "", current = false) {
    return `<a class="${classes}" data-project-route data-project-focus="${esc(focus)}" href="${esc(nav.url(path))}"${current ? ' aria-current="page"' : ""}>${esc(text)}</a>`;
  }

  function capture(): ProjectSnapshot {
    const element = document.activeElement as HTMLElement | null;
    const viewport = { scroll: root.scrollTop, focus: element && root.contains(element) ? element.dataset.projectFocus : undefined };
    const atGallery = address.startsWith(`${hall}?`) || address === hall;
    return structuredClone({ address, viewport, gallery: atGallery ? { ...gallery, ...viewport } : gallery, visit, workbenches });
  }

  function restoreViewport(viewport?: Viewport) {
    const token = ++renderId;
    root.scrollTop = viewport?.scroll ?? 0;
    if (!viewport) return;
    const restore = () => {
      if (token !== renderId || root.closest("[hidden], [inert]")) return;
      root.scrollTop = viewport.scroll;
      if (!viewport.focus) return;
      const target = Array.from(root.querySelectorAll<HTMLElement>("[data-project-focus]"))
        .find(node => node.dataset.projectFocus === viewport.focus);
      (target ?? root.querySelector<HTMLElement>("[data-project-heading]"))?.focus({ preventScroll: true });
    };
    if (root.closest("[hidden], [inert]")) requestAnimationFrame(restore);
    else restore();
  }

  function selectOptions(key: "kind" | "status", active: string) {
    const choices = [...new Set(projects.map(project => project[key]))];
    return `<option value="">${key === "kind" ? t("全部类型", "All types") : t("全部状态", "All statuses")}</option>${choices.map(choice => {
      const name = key === "kind" ? kindNames[choice as ProjectKind] : statusNames[choice as ProjectStatus];
      return `<option value="${choice}"${choice === active ? " selected" : ""}>${esc(name)}</option>`;
    }).join("")}`;
  }

  function galleryResults() {
    const matches = filteredProjects(projects, gallery);
    if (!matches.length) {
      return `<section class="project-empty"><h2>${t("没有符合条件的项目", "No matching projects")}</h2>
        <p>${t("可以更换关键词或清除筛选。", "Try a different search or clear the filters.")}</p>${link(galleryHome, t("清除筛选", "Clear filters"), "clear", "project-action")}</section>`;
    }
    const selected = Math.max(0, matches.findIndex(project => project.slug === gallery.selected));
    const featured = matches[selected];
    const start = Math.max(0, Math.min(selected - 1, matches.length - 3));
    const displayed = matches.slice(start, start + 3);
    if (displayed.length === 3 && displayed[1] !== featured) {
      displayed.splice(displayed.indexOf(featured), 1);
      displayed.splice(1, 0, featured);
    }
    return `<div class="project-gallery">
      <div class="project-display" data-exhibits="${displayed.length}">
        ${displayed.map(project => `<a class="project-stand${project === featured ? " is-featured" : ""}" data-project-route data-project-focus="stand-${project.slug}" href="${esc(nav.url(projectPath(project.slug)))}" aria-label="${esc(project.title)}">
            <span class="project-stand-art">${exhibit(project)}</span><span class="project-plinth"></span><span class="project-stand-title">${esc(project.title)}</span>
          </a>`).join("")}
      </div>
      <section class="project-spotlight" aria-labelledby="project-spotlight-title">
        ${detailMeta(featured)}
        <h2 id="project-spotlight-title">${esc(featured.title)}</h2>
        <p>${esc(featured.question ?? featured.summary)}</p>
        ${link(projectPath(featured.slug), t("查看项目", "View project"), `view-${featured.slug}`, "project-action")}
      </section>
    </div>
    <section class="project-index" aria-labelledby="project-index-title">
      <div class="project-index-heading"><h2 id="project-index-title">${t("项目索引", "Project index")}</h2><p>${t(`${matches.length} 项`, `${matches.length} ${matches.length === 1 ? "project" : "projects"}`)}</p></div>
      <ul>${matches.map(project => `<li><a data-project-route data-project-index data-project-focus="index-${project.slug}" href="${esc(nav.url(projectPath(project.slug)))}"${featured === project ? ' data-selected="true"' : ""}>
        <span>${esc(project.title)}${project.isDemo ? `<small>${t("开发样例", "Development sample")}</small>` : ""}</span><span>${esc(kindNames[project.kind])} <b aria-hidden="true">↗</b></span></a></li>`).join("")}</ul>
    </section>`;
  }

  function renderGallery() {
    root.innerHTML = `<div class="project-wrap">
      <nav class="project-breadcrumb">${link(hall, t("← 思想手稿", "← Manuscripts"), "manuscripts", "project-back")}</nav>
      <header class="project-hall-heading"><div>${lang === "zh" ? '<p class="project-label" lang="en">RESEARCH</p>' : ""}${title(t("项目展厅", "Research gallery"))}</div></header>
      ${projects.length ? `<form class="project-filter" role="search" aria-label="${t("筛选项目", "Filter projects")}">
        <label class="project-search"><span>${t("搜索项目", "Search projects")}</span><input type="search" name="q" data-project-focus="search" maxlength="120" value="${esc(gallery.query)}" placeholder="${t("关键词", "Keyword")}"></label>
        <label><span>${t("类型", "Type")}</span><select name="kind" data-project-focus="filter-kind">${selectOptions("kind", gallery.kind)}</select></label>
        <label><span>${t("状态", "Status")}</span><select name="status" data-project-focus="filter-status">${selectOptions("status", gallery.status)}</select></label>
      </form><div data-project-results>${galleryResults()}</div>` : `<section class="project-empty"><p>${t("暂无公开项目。", "There are no public projects yet.")}</p></section>`}
    </div>`;
  }

  function structure(config: ProjectStructure, workbench: Workbench) {
    return `<section class="project-bench" data-project-bench aria-label="${t("结构拆解台", "Structure workbench")}">
      <header><h2>${t("结构拆解台", "Structure workbench")}</h2><p>${esc(config.description)}</p></header>
      <div class="project-module-deck" data-project-module-deck style="--project-modules:${config.modules.length}">${config.modules.map((module, index) => `<button type="button" data-project-module="${index}" data-project-focus="module-${index}" aria-pressed="false"><span>${index + 1}</span>${esc(module.name)}</button>`).join("")}</div>
      <div class="project-bench-controls">
        <button type="button" class="project-action" data-project-action="expand" data-project-focus="expand" aria-pressed="${workbench.expanded}">${workbench.expanded ? t("重新组装", "Reassemble") : t("查看结构", "Explore structure")}</button>
        <button type="button" class="project-action" data-project-action="step" data-project-focus="step">${t("查看流程", "View sequence")}</button>
      </div>
      <div class="project-module-reading" data-project-module-reading aria-live="polite"></div>
    </section>`;
  }

  function observation(config: ProjectObservation, workbench: Workbench) {
    return `<section class="project-bench" aria-label="${t("实验观察台", "Experiment observatory")}">
      <header><h2>${t("实验观察台", "Experiment observatory")}</h2><p>${esc(config.description)}</p></header>
      <div class="project-bench-controls project-experiment-controls">
        <label for="project-parameter">${esc(config.parameter)} <output for="project-parameter" data-project-parameter-value>${workbench.value}</output></label>
        <input id="project-parameter" type="range" min="${config.minimum}" max="${config.maximum}" value="${workbench.value}" data-project-parameter data-project-focus="parameter">
        <label><input type="checkbox" data-project-compare data-project-focus="compare"${workbench.compare ? " checked" : ""}> ${t("对照初始样本", "Compare with baseline")}</label>
        <button type="button" class="project-action" data-project-action="reset" data-project-focus="reset">${t("重置", "Reset")}</button>
      </div>
      <div class="project-observation" data-project-observation></div>
    </section>`;
  }

  function renderView(project: Project, view: ProjectView) {
    if (view === "overview") {
      return `<div class="project-overview">
        <div class="project-copy"><h2>${t("项目概览", "Project overview")}</h2><p>${esc(project.summary)}</p>${project.medium ? `<p class="project-medium">${esc(project.medium)}</p>` : ""}
        ${project.related?.length ? `<h3>${t("相关内容", "Related reading")}</h3>${resources(project.related, true, nav)}` : ""}
        ${project.demos?.length ? link(projectPath(project.slug, "demo"), t("查看演示", "View demos"), "view-demos", "project-action") : ""}
        </div><figure class="project-detail-art">${exhibit(project)}</figure>
      </div>`;
    }
    if (view === "resources" || (view === "demo" && project.demos?.length)) {
      return `<section class="project-copy"><h2>${esc(viewNames[view])}</h2>${resources((view === "resources" ? project.resources : project.demos) ?? [])}</section>`;
    }
    const section = view === "results" ? project.results : project.method;
    const body = section ? `<section class="project-copy"><h2>${esc(section.heading)}</h2>${section.paragraphs.map(paragraph => `<p>${esc(paragraph)}</p>`).join("")}</section>` : "";
    const config = project.workbench;
    if (view === "method" && config?.kind === "structure") {
      return `${body}${structure(config, workbenches[project.slug] ??= workbenchDefault(0))}`;
    }
    if ((view === "method" || view === "demo") && config?.kind === "observation") {
      return `${view === "method" ? body : ""}${observation(config, workbenches[project.slug] ??= workbenchDefault(config.baseline))}`;
    }
    return body;
  }

  function renderProject(project: Project, view: ProjectView, unavailableView: boolean) {
    const range = visit?.ids ?? [];
    const index = range.indexOf(project.slug);
    const previous = projects.find(candidate => candidate.slug === range[index - 1]);
    const next = projects.find(candidate => candidate.slug === range[index + 1]);
    root.innerHTML = `<div class="project-wrap project-detail">
      <nav class="project-breadcrumb" aria-label="${t("项目位置", "Project location")}">${link(galleryPath(visit?.gallery ?? gallery), t("← 返回展厅", "← Back to gallery"), "back-gallery", "project-back")}
        ${hasSource ? `<button type="button" class="project-back" data-project-action="source">${t("返回来源", "Return to source")}</button>` : ""}
      </nav>
      <header class="project-detail-heading">${detailMeta(project)}${title(project.title)}${project.question ? `<p>${esc(project.question)}</p>` : ""}</header>
      <nav class="project-tabs" aria-label="${t("项目栏目", "Project sections")}">${views(project).map(item => link(projectPath(project.slug, item), viewNames[item], `tab-${item}`, "project-tab", item === view)).join("")}</nav>
      <div class="project-view" data-project-view="${view}">${unavailableView ? `<p class="project-view-notice" role="status">${t("该栏目不可用，现显示项目概览。", "That section is unavailable. Showing the project overview.")}</p>` : ""}${renderView(project, view)}</div>
      ${range.length > 1 ? `<nav class="project-pagination" aria-label="${t("切换项目", "Browse projects")}"><p>${visit?.filtered ? t("当前筛选结果", "Current filter results") : t("全部可用项目", "All available projects")} · ${index + 1} / ${range.length}</p><div>
      ${previous ? link(projectPath(previous.slug), `← ${previous.title}`, "previous", "project-back") : ""}
      ${next ? link(projectPath(next.slug), `${next.title} →`, "next", "project-back") : ""}</div></nav>` : ""}
    </div>`;
    updateStructure();
    updateObservation();
  }

  function updateStructure() {
    const deck = root.querySelector<HTMLElement>("[data-project-module-deck]");
    const config = activeProject?.workbench;
    if (!activeProject || !deck || config?.kind !== "structure") return;
    const flow = config.modules;
    const { expanded, module, step } = workbenches[activeProject.slug];
    deck.dataset.expanded = String(expanded);
    deck.querySelectorAll<HTMLButtonElement>("[data-project-module]").forEach(button => {
      button.setAttribute("aria-pressed", String(Number(button.dataset.projectModule) === module));
    });
    const expand = root.querySelector<HTMLButtonElement>('[data-project-action="expand"]')!;
    expand.setAttribute("aria-pressed", String(expanded));
    expand.textContent = expanded ? t("重新组装", "Reassemble") : t("查看结构", "Explore structure");
    const stepButton = root.querySelector<HTMLButtonElement>('[data-project-action="step"]')!;
    stepButton.textContent = step === null ? t("查看流程", "View sequence") : step === flow.length - 1 ? t("重看流程", "Restart sequence") : t("下一步", "Next step");
    const reading = root.querySelector<HTMLElement>("[data-project-module-reading]")!;
    const selected = module === null ? undefined : flow[module];
    reading.innerHTML = selected ? `<h3>${step === null ? "" : `${step + 1} / ${flow.length} · `}${esc(selected.name)}</h3><p>${esc(selected.body)}</p>`
      : `<p>${expanded ? t("选择一块模块以查看职责。", "Select a module to read its role.") : t("展开结构或直接选择模块。", "Expand the structure or choose a module.")}</p>`;
  }

  function plot(sample: number[], maximum: number, label: string) {
    const sorted = [...sample].sort((a, b) => a - b);
    const mean = (sample.reduce((sum, number) => sum + number, 0) / sample.length).toFixed(1);
    const median = (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
    return `<figure class="project-plot"><figcaption>${esc(label)}</figcaption>
      <div class="project-bars" aria-hidden="true">${sample.map(number => `<span style="--sample:${number / maximum * 100}%"><i></i><b>${number}</b></span>`).join("")}</div>
      <p class="project-sample">[${sample.join(", ")}]</p><dl><div><dt>${t("均值", "Mean")}</dt><dd>${mean}</dd></div><div><dt>${t("中位数", "Median")}</dt><dd>${median}</dd></div></dl>
    </figure>`;
  }

  function updateObservation() {
    const charts = root.querySelector<HTMLElement>("[data-project-observation]");
    const config = activeProject?.workbench;
    if (!activeProject || !charts || config?.kind !== "observation") return;
    const { value, compare } = workbenches[activeProject.slug];
    const input = root.querySelector<HTMLInputElement>("[data-project-parameter]")!;
    input.value = String(value);
    root.querySelector<HTMLOutputElement>("[data-project-parameter-value]")!.value = String(value);
    root.querySelector<HTMLInputElement>("[data-project-compare]")!.checked = compare;
    const maximum = Math.max(...config.fixed, config.maximum);
    charts.innerHTML = `<p class="project-chart-scale">${t(`同一尺度 0—${maximum} · 无量纲`, `Shared scale 0–${maximum} · unitless`)}</p><div class="project-plots">${plot([...config.fixed, value], maximum, t("当前样本", "Current sample"))}${compare ? plot([...config.fixed, config.baseline], maximum, t("初始样本", "Baseline sample")) : ""}</div>`;
  }

  function show(url: URL, snapshot?: ProjectSnapshot, context?: { hasSource: boolean }) {
    const before = snapshot ? structuredClone(snapshot) : capture();
    projects = import.meta.env.DEV && url.searchParams.get("demo") === "1"
      ? [...published, ...projectExamples().filter(project => project.isDemo && project.publication !== "private")]
      : published;
    workbenches = before.workbenches;
    hasSource = context?.hasSource ?? false;
    const relative = url.pathname.replace(/^\/research\/?/, "").replace(/\/$/, "");
    let slug = relative;
    try { slug = decodeURIComponent(relative); } catch { /* Invalid slugs render the missing view. */ }
    const filters = { kind: url.searchParams.get("type") ?? "", status: url.searchParams.get("status") ?? "", query: (url.searchParams.get("q") ?? "").slice(0, 120) };
    const galleryURL = galleryPath(filters);
    activeProject = projects.find(project => project.slug === slug);
    restorable = !slug || Boolean(activeProject);

    if (!slug) {
      const savedGallery = snapshot?.address === galleryURL;
      const sameFilters = savedGallery || galleryURL === galleryPath(before.gallery);
      const earlierProject = projects.find(project => projectPath(project.slug) === before.address.split("?")[0]);
      gallery = {
        ...filters,
        query: savedGallery ? before.gallery.query : filters.query,
        selected: sameFilters ? earlierProject?.slug ?? before.gallery.selected : undefined,
        scroll: sameFilters ? before.gallery.scroll : 0,
        focus: sameFilters ? earlierProject ? `stand-${earlierProject.slug}` : before.gallery.focus : undefined,
      };
      address = galleryURL;
      visit = undefined;
      renderGallery();
      const filterFocus = before.address.split("?")[0] === hall && before.viewport.focus;
      const viewport = before.address === address ? before.viewport : filterFocus ? { scroll: 0, focus: filterFocus } : gallery;
      restoreViewport(viewport);
      return;
    }

    gallery = before.gallery;
    const project = activeProject;
    const requestedView = url.searchParams.get("view") ?? "overview";
    if (!project) {
      address = `${hall}/${relative}`;
      visit = undefined;
      root.innerHTML = `<div class="project-wrap"><section class="project-empty">${title(t("找不到这个项目", "Project not found"))}
        <p>${t("这条项目链接可能已更新，或项目当前没有公开。", "This project link may have changed, or the project may not be public.")}</p>
        ${link(galleryHome, t("返回展厅", "Back to gallery"), "back-gallery", "project-action")}</section></div>`;
      restoreViewport();
      return;
    }

    const view = views(project).find(item => item === requestedView) ?? "overview";
    const matches = filteredProjects(projects, gallery);
    const remembered = before.visit;
    const rememberedIds = remembered?.ids.filter(id => projects.some(candidate => candidate.slug === id)) ?? [];
    if (remembered && rememberedIds.includes(project.slug)) {
      visit = { ...remembered, ids: rememberedIds };
    } else if (matches.includes(project)) {
      visit = { ids: matches.map(candidate => candidate.slug), gallery, filtered: galleryPath(gallery) !== galleryHome };
    } else {
      visit = { ids: projects.map(candidate => candidate.slug), gallery: { kind: "", status: "", query: "", scroll: 0 }, filtered: false };
    }
    gallery = { ...visit.gallery, selected: project.slug };
    address = projectPath(project.slug, view);
    renderProject(project, view, view !== requestedView);
    if (before.address === address) {
      restoreViewport(before.viewport);
    } else {
      restoreViewport({ scroll: 0, focus: before.address.split("?")[0] === projectPath(project.slug) ? `tab-${view}` : "heading" });
    }
  }

  root.addEventListener("click", event => {
    const anchor = (event.target as Element).closest<HTMLAnchorElement>("a[data-project-route]");
    if (anchor && event.button === 0 && !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      nav.navigate(anchor.href);
      return;
    }
    const control = (event.target as Element).closest<HTMLElement>("[data-project-action], [data-project-module]");
    if (!control) return;
    const action = control.dataset.projectAction;
    if (action === "source") { nav.navigate(address, { returnFromSource: true }); return; }
    if (!activeProject) return;
    const config = activeProject.workbench;
    if (!config) return;
    const workbench = workbenches[activeProject.slug];
    if (action === "expand") {
      workbench.expanded = !workbench.expanded;
      workbench.step = workbench.module = null;
    } else if (action === "step" && config.kind === "structure") {
      workbench.expanded = true;
      workbench.module = workbench.step = ((workbench.step ?? -1) + 1) % config.modules.length;
    } else if (action === "reset" && config.kind === "observation") {
      workbench.value = config.baseline;
      workbench.compare = false;
      updateObservation();
      return;
    } else if (control.dataset.projectModule !== undefined) {
      workbench.expanded = true;
      workbench.module = Number(control.dataset.projectModule);
      workbench.step = null;
    }
    updateStructure();
  });

  root.addEventListener("keydown", event => {
    const target = event.target as HTMLElement;
    if (!target.matches("[data-project-index]")) return;
    const keyboardOrder = Array.from(root.querySelectorAll<HTMLElement>("[data-project-index]"));
    const current = keyboardOrder.indexOf(target);
    const offset = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!offset) return;
    event.preventDefault();
    keyboardOrder[current + offset]?.focus();
  });

  root.addEventListener("input", event => {
    const input = event.target as HTMLInputElement;
    if (input.matches("[data-project-parameter]") && activeProject) {
      workbenches[activeProject.slug].value = input.valueAsNumber;
      updateObservation();
    } else if (input.matches('input[name="q"]')) {
      gallery.query = input.value;
      const target = root.querySelector("[data-project-results]");
      if (target) target.innerHTML = galleryResults();
    }
  });

  root.addEventListener("change", event => {
    const input = event.target as HTMLInputElement;
    if (input.matches("[data-project-compare]") && activeProject) {
      workbenches[activeProject.slug].compare = input.checked;
      updateObservation();
      return;
    }
    if (input.name === "kind" || input.name === "status") {
      nav.navigate(nav.url(galleryPath({ ...gallery, [input.name]: input.value })), { replace: true });
    }
  });

  root.addEventListener("submit", event => {
    event.preventDefault();
    nav.navigate(nav.url(galleryPath(gallery)), { replace: true });
  });

  return { show, capture, isRestorable: () => restorable, suspend() { renderId++; } };
}
