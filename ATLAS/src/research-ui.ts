import { escapeHtml as h } from "./html";
import { lang, t } from "./locale";
import { archiveSections } from "./data";
import { researchProjects, researchModules, type ResearchState } from "./research-data";
import "./research.css";

type Callbacks = { select(index: number): void; action(action: string): void; parameter(value: number): void; module(index: number): void };
const action = (key: string, label: string, primary = false) => `<button type="button" class="research-button${primary ? " research-primary" : ""}" data-research-action="${key}">${h(label)}</button>`;
const sectionHref = (key: string) => {
  const params = new URLSearchParams({ scene: key, lang });
  if (typeof location !== "undefined" && new URLSearchParams(location.search).get("text") === "1") params.set("text", "1");
  return `?${params}`;
};
const filters = [
  ["all", t("全部项目", "All studies")],
  ["model", t("模型", "Models")],
  ["system", t("系统", "Systems")],
  ["experiment", t("实验", "Experiments")],
];

export class ResearchUI {
  readonly canvasHost: HTMLElement;
  private readonly content: HTMLElement;
  private readonly back: HTMLElement;
  private readonly modeLabel: HTMLElement;
  private readonly objectLabel: HTMLElement;
  private readonly index: HTMLElement;
  private state?: ResearchState;
  private renderKey = "";
  private filter = "all";
  private readonly events = new AbortController();

  constructor(private readonly host: HTMLElement, private readonly callbacks: Callbacks) {
    host.classList.add("research");
    host.setAttribute("role", "region");
    host.setAttribute("aria-label", t("研究展厅", "Research gallery"));
    host.innerHTML = `
      <div class="research-canvas"></div>
      <div class="research-masthead">
        <button type="button" class="research-back" data-research-action="back">${t("返回档案馆", "Back to archive")}</button>
        <h1>${t("研究展厅", "Research gallery")} <span>RESEARCH SPACES</span></h1>
        <span class="research-space-mode">${t("展廊", "GALLERY")}</span>
      </div>
      <div class="research-object-caption"><span class="research-object-line"></span><span></span></div>
      <p class="research-fallback-note" hidden>${t("文本浏览模式 · 项目与实验控件仍可使用", "Text view · projects and experiment controls remain available")}</p>
      <section class="research-detail" aria-labelledby="research-project-title"></section>
      <footer class="research-collection">
        <div class="research-index-top">
          <span class="research-index-label">${t("项目索引", "STUDY INDEX")}</span>
          <div class="research-filters" aria-label="${t("按项目类型筛选", "Filter by study type")}">${filters.map(([key, title]) => `<button type="button" data-research-filter="${key}" aria-pressed="${key === "all"}">${title}</button>`).join("")}</div>
          <span class="research-demo-label">${t("交互演示 · 非个人研究成果", "INTERACTIVE STUDIES · DEMONSTRATION CONTENT")}</span>
        </div>
        <nav class="research-index" aria-label="${t("研究项目", "Research projects")}">${researchProjects.map((p, index) => `<button type="button" data-research-select="${index}" aria-pressed="false"><span class="research-index-meta"><span>${p.id}</span><span>${h(p.categoryLabel)}</span></span><strong>${h(p.title)}</strong><span class="research-index-mark" aria-hidden="true"></span></button>`).join("")}</nav>
      </footer>
      <nav class="research-section-nav" aria-label="${t("网站分区", "Site sections")}">${archiveSections.map(section => `<a href="${h(sectionHref(section.key))}" class="section-link" data-archive-section="${section.key}"${section.key === "research" ? ' aria-current="page"' : ""}>${h(section.name)}</a>`).join("")}</nav>`;
    this.canvasHost = host.querySelector<HTMLElement>(".research-canvas")!;
    this.content = host.querySelector<HTMLElement>(".research-detail")!;
    this.back = host.querySelector<HTMLElement>(".research-back")!;
    this.modeLabel = host.querySelector<HTMLElement>(".research-space-mode")!;
    this.objectLabel = host.querySelector<HTMLElement>(".research-object-caption > span:last-child")!;
    this.index = host.querySelector<HTMLElement>(".research-index")!;
    host.addEventListener("click", e => {
      const target = (e.target as Element).closest<HTMLElement>("button");
      if (!target) return;
      if (target.dataset.researchAction) callbacks.action(target.dataset.researchAction);
      else if (target.dataset.researchSelect !== undefined) callbacks.select(Number(target.dataset.researchSelect));
      else if (target.dataset.researchModule !== undefined) callbacks.module(Number(target.dataset.researchModule));
      else if (target.dataset.researchFilter) this.setFilter(target.dataset.researchFilter);
    }, { signal: this.events.signal });
    host.addEventListener("input", e => {
      if (e.target instanceof HTMLInputElement && e.target.matches("[data-research-parameter]")) callbacks.parameter(Number(e.target.value));
    }, { signal: this.events.signal });
  }

  setState(state: ResearchState) {
    const previous = this.state;
    this.state = { ...state };
    const project = researchProjects[state.selected] ?? researchProjects[0];
    if (previous && previous.selected !== state.selected && this.host.closest('#stage:is([data-layout="compact"], [data-layout="portrait"])')) this.host.scrollTop = 0;
    this.host.dataset.view = state.view;
    this.host.dataset.reduced = String(state.reduced);
    this.host.dataset.project = project.slug;
    this.back.textContent = state.view === "gallery" ? t("返回档案馆", "Back to archive") : t("返回研究展厅", "Back to gallery");
    this.modeLabel.textContent = state.view === "gallery" ? t("展廊 / 浏览", "GALLERY / BROWSE") : project.mode;
    this.objectLabel.textContent = project.object;
    if (this.filter !== "all" && project.category !== this.filter) this.setFilter("all", false);
    const renderKey = `${state.selected}:${state.view}`;
    const changedView = renderKey !== this.renderKey;
    if (changedView) {
      const wasInContent = this.content.contains(document.activeElement);
      this.renderKey = renderKey;
      this.content.innerHTML = `
        <div class="research-project-meta"><span>${project.id}</span><span>${h(project.categoryLabel)}</span><span class="research-status">${t("演示", "DEMO")}</span></div>
        <h2 tabindex="-1" id="research-project-title">${h(project.title)}</h2>
        <p class="research-question">${h(project.question)}</p>
        ${state.view === "gallery" ? `<p class="research-description">${h(project.description)}</p><div class="research-main-actions">${action("open-workbench", t("进入实验台", "Open workbench"), true)}<span>${h(project.mode)}</span></div>` : this.workbenchMarkup(state.selected)}
      `;
      this.content.scrollTop = 0;
      if (previous && wasInContent) this.content.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    }
    this.index.querySelectorAll<HTMLButtonElement>("[data-research-select]").forEach(button => {
      const active = Number(button.dataset.researchSelect) === state.selected;
      button.setAttribute("aria-pressed", String(active));
      button.toggleAttribute("data-selected", active);
    });
    if (state.view === "workbench") {
      if (state.selected === 1 && (changedView || !previous || previous.expanded !== state.expanded || previous.module !== state.module || previous.sampleStep !== state.sampleStep)) this.updateModules(state);
      if (state.selected === 2 && (changedView || !previous || previous.parameter !== state.parameter || previous.compare !== state.compare)) this.updateExperiment(state);
    }
  }

  private workbenchMarkup(selected: number) {
    const read = `<div class="research-reading-link">${action("read-record", t("阅读原始档案", "Read source record"))}</div>`;
    if (selected === 1) return `
      <div class="research-workbench-actions">${action("toggle-structure", t("查看结构", "Inspect structure"), true)}${action("sample-next", t("查看示例流程", "Follow a sample"))}</div>
      <div class="research-modules" aria-label="${t("系统模块", "System modules")}">${researchModules.map((m, i) => `<button type="button" data-research-module="${i}" aria-pressed="false"><span class="research-module-tick" aria-hidden="true"></span><span>${h(m.name)}</span></button>`).join("")}</div>
      <article class="research-module-detail" aria-live="polite"><span class="research-module-code"></span><h3></h3><p></p><div class="research-module-example"></div></article>
      <div class="research-sample-status"><span aria-live="polite"></span>${action("sample-reset", t("重置流程", "Reset sample"))}</div>
      <p class="research-method-note">${h(researchProjects[selected].method)}</p>${read}`;
    if (selected === 2) return `
      <div class="research-observatory">
        <div class="research-screen-header"><span>${t("样本分布", "SAMPLE VALUES")}</span><span data-research-chart-scale></span></div>
        <div class="research-chart" role="img"></div>
        <div class="research-statistics"><div><span>${t("均值", "Mean")}</span><strong data-research-mean></strong></div><div><span>${t("中位数", "Median")}</span><strong>3.0</strong></div><div><span>${t("样本量", "Sample size")}</span><strong>5</strong></div></div>
      </div>
      <div class="research-parameter-head"><label for="research-parameter">${t("第五个观测值", "Fifth observation")} <span>x</span></label><output for="research-parameter" data-research-value>10</output></div>
      <input id="research-parameter" data-research-parameter type="range" min="5" max="100" step="1" value="10">
      <div class="research-parameter-scale" aria-hidden="true"><span>5</span><span>100</span></div>
      <div class="research-compare-actions">${action("toggle-compare", t("与初始样本对照", "Compare with baseline"))}<span data-research-difference></span></div>
      <p class="research-method-note">${h(researchProjects[selected].method)}</p>${read}`;
    if (selected === 0) return `
      <div class="research-reading-panel"><span class="research-small-label">${t("观察提示", "OBSERVATION GUIDE")}</span><h3>${t("结构与投影", "Structure & projection")}</h3><p>${h(researchProjects[selected].method)}</p><dl class="research-observation-fields"><div><dt>${t("观察对象", "Subject")}</dt><dd>${t("几何顶点与连线", "Geometric vertices and edges")}</dd></div><div><dt>${t("关注关系", "Look for")}</dt><dd>${t("相连、重叠与遮挡", "Connection, overlap and occlusion")}</dd></div></dl></div>${read}`;
    return `<div class="research-reading-panel"><span class="research-small-label">${t("记录框架", "OBSERVATION FRAMEWORK")}</span><h3>${t("一次只改变一个条件", "Change one condition at a time")}</h3><p>${h(researchProjects[selected].method)}</p><ol class="research-log-steps"><li>${t("固定物体，选定起始机位。", "Keep the object fixed; choose an initial viewpoint.")}</li><li>${t("移动机位，比较可见边缘。", "Move the viewpoint and compare visible edges.")}</li><li>${t("记录差异，并写下观察限制。", "Record the differences and the limits of the observation.")}</li></ol></div>${read}`;
  }

  private updateModules(state: ResearchState) {
    const index = Math.min(4, Math.max(0, state.module));
    const module = researchModules[index];
    this.content.querySelector<HTMLElement>('[data-research-action="toggle-structure"]')!.textContent = state.expanded ? t("重新组装", "Reassemble") : t("查看结构", "Inspect structure");
    this.content.querySelector('[data-research-action="toggle-structure"]')!.setAttribute("aria-pressed", String(state.expanded));
    this.content.querySelector<HTMLElement>('[data-research-action="sample-next"]')!.textContent = state.sampleStep < 0 ? t("查看示例流程", "Follow a sample") : state.sampleStep >= 4 ? t("再次查看流程", "Run sample again") : t("下一环节", "Next stage");
    this.content.querySelectorAll<HTMLElement>("[data-research-module]").forEach(button => {
      const i = Number(button.dataset.researchModule);
      button.setAttribute("aria-pressed", String(i === index));
      button.toggleAttribute("data-sample-active", i === state.sampleStep);
    });
    const detail = this.content.querySelector<HTMLElement>(".research-module-detail")!;
    detail.querySelector(".research-module-code")!.textContent = module.short;
    detail.querySelector("h3")!.textContent = module.title;
    detail.querySelector("p")!.textContent = module.body;
    detail.querySelector(".research-module-example")!.textContent = module.example;
    this.content.querySelector(".research-sample-status > span")!.textContent = state.sampleStep >= 0 ? `${t("示例流程", "Sample flow")} · ${Math.min(5, state.sampleStep + 1)} / 5` : t("选择模块，查看它的职责。", "Choose a module to inspect its role.");
    (this.content.querySelector('[data-research-action="sample-reset"]') as HTMLButtonElement).hidden = state.sampleStep < 0;
  }

  private updateExperiment(state: ResearchState) {
    const value = Math.max(5, Math.min(100, Math.round(state.parameter)));
    const mean = (10 + value) / 5;
    const baseline = [1, 2, 3, 4, 10];
    const values = [1, 2, 3, 4, value];
    const maximum = state.compare ? Math.max(value, 10) : value;
    const ceiling = Math.max(10, Math.ceil(maximum / 10) * 10);
    const chart = this.content.querySelector<HTMLElement>(".research-chart")!;
    const chartLabel = t(`样本：1、2、3、4、${value}。均值 ${mean.toFixed(1)}，中位数 3。${state.compare ? "浅色柱为初始样本，共用纵轴。" : ""}`, `Sample: 1, 2, 3, 4, ${value}. Mean ${mean.toFixed(1)}, median 3.${state.compare ? " Pale bars show the baseline on the same axis." : ""}`);
    chart.setAttribute("aria-label", chartLabel);
    const y = (v: number) => 144 - v / ceiling * 108;
    chart.innerHTML = `<svg viewBox="0 0 450 175" aria-hidden="true"><g class="research-chart-grid">${[0, ceiling / 2, ceiling].map(v => `<path d="M35 ${y(v)}H435"/><text x="25" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join("")}</g>${values.map((v, i) => {
      const x = 68 + i * 78;
      return `${state.compare ? `<rect class="research-bar-baseline" x="${x - 17}" y="${y(baseline[i])}" width="22" height="${144 - y(baseline[i])}"/>` : ""}<rect class="research-bar${i === 4 ? " research-bar-variable" : ""}" x="${x + (state.compare ? 6 : -8)}" y="${y(v)}" width="${state.compare ? 22 : 32}" height="${144 - y(v)}" rx="1"/><text class="research-bar-value" x="${x + (state.compare ? 17 : 8)}" y="${y(v) - 8}" text-anchor="middle">${v}</text><text class="research-axis-label" x="${x + 5}" y="165" text-anchor="middle">${i === 4 ? "x" : i + 1}</text>`;
    }).join("")}<path class="research-mean-line" d="M35 ${y(mean)}H435"/></svg>${state.compare ? `<div class="research-chart-legend"><span>${t("当前样本", "Current sample")}</span><span>${t("初始样本 x = 10", "Baseline x = 10")}</span></div>` : ""}`;
    this.content.querySelector("[data-research-mean]")!.textContent = mean.toFixed(1);
    this.content.querySelector("[data-research-value]")!.textContent = String(value);
    this.content.querySelector("[data-research-chart-scale]")!.textContent = `0 – ${ceiling}`;
    const input = this.content.querySelector<HTMLInputElement>("[data-research-parameter]")!;
    if (input.value !== String(value)) input.value = String(value);
    input.setAttribute("aria-valuetext", t(`${value}；均值 ${mean.toFixed(1)}，中位数 3`, `${value}; mean ${mean.toFixed(1)}, median 3`));
    this.content.querySelector('[data-research-action="toggle-compare"]')!.setAttribute("aria-pressed", String(state.compare));
    this.content.querySelector('[data-research-action="toggle-compare"]')!.textContent = state.compare ? t("关闭对照", "Close comparison") : t("与初始样本对照", "Compare with baseline");
    this.content.querySelector<HTMLElement>("[data-research-difference]")!.textContent = state.compare ? `${t("均值变化", "Δ mean")} ${(mean - 4) >= 0 ? "+" : ""}${(mean - 4).toFixed(1)}` : "";
  }

  private setFilter(filter: string, select = true) {
    this.filter = filter;
    this.host.querySelectorAll<HTMLElement>("[data-research-filter]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.researchFilter === filter)));
    this.index.querySelectorAll<HTMLButtonElement>("[data-research-select]").forEach(button => {
      const project = researchProjects[Number(button.dataset.researchSelect)];
      button.hidden = filter !== "all" && project.category !== filter;
    });
    if (select && this.state && filter !== "all" && researchProjects[this.state.selected].category !== filter) {
      const index = researchProjects.findIndex(project => project.category === filter);
      if (index >= 0) this.callbacks.select(index);
    }
  }

  setFallback(fallback: boolean) {
    this.host.dataset.fallback = String(fallback);
    (this.host.querySelector(".research-fallback-note") as HTMLElement).hidden = !fallback;
  }

  dispose() { this.events.abort(); }
}
