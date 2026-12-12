import "./editorial.css";
import { archiveHost } from "./archive-host";
import { logo, brandHeading } from "./brand";
import { archiveSections } from "./data";
import { escapeHtml } from "./html";
import { lang, t } from "./locale";
import { introMarkup } from "./you-intro";

const icon = (path: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const navButton = (action: string, label: string, path: string) =>
  `<button data-action="${action}" aria-label="${label}" title="${label}">${icon(path)}<span>${label}</span>${action === "search" ? '<kbd class="nav-shortcut" aria-hidden="true">/</kbd>' : ""}</button>`;

const pageParams = new URLSearchParams(typeof location === "undefined" ? "" : location.search);
function archiveHref(key: string) {
  const params = new URLSearchParams({ scene: key });
  if (pageParams.has("lang")) params.set("lang", lang);
  if (pageParams.has("text")) params.set("text", pageParams.get("text")!);
  return `?${escapeHtml(params.toString())}`;
}
const sectionLinks = archiveSections.map(({ key, name }) =>
  `<a class="section-link" href="${archiveHref(key)}" data-archive-section="${key}"><span>${escapeHtml(name)}</span></a>`).join("");

export const shell = `
  <div id="three-scene" class="three-scene"></div>
  <div class="scene-atmosphere archive-atmosphere"></div>
  <header class="brand">${brandHeading}</header>
  <nav class="system-nav" aria-label="${t("网站导航", "Site navigation")}">
    ${navButton("search", t("检索", "Search"), '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>')}
    ${navButton("saved", t("收藏", "Saved"), '<path d="M7 4h10v16l-5-3-5 3Z"/>')}
    ${navButton("settings", t("设置", "Settings"), '<path d="M4 8h4m4 0h8M4 16h9m4 0h3"/><circle cx="10" cy="8" r="2"/><circle cx="15" cy="16" r="2"/>')}
    <label class="language-picker" title="${t("选择语言","Choose language")}">
      ${icon('<circle cx="12" cy="12" r="8.5"/><ellipse cx="12" cy="12" rx="4" ry="8.5"/><path d="M4 12h16"/>')}
      <select id="language" aria-label="${t("选择语言","Choose language")}">
        <option value="zh"${lang === "zh" ? " selected" : ""}>${t("中文","Chinese")}</option>
        <option value="en"${lang === "en" ? " selected" : ""}>${t("英文","English")}</option>
      </select>
    </label>
  </nav>
  ${introMarkup}
  <svg id="inspection-marks" viewBox="0 0 1920 1080" aria-hidden="true"><path id="inspection-lines"/><g id="inspection-corners"></g><circle id="inspection-point" r="1.8"/></svg>
  <section id="archive-ui" class="archive-ui" aria-label="${t("浏览档案","Browse the archive")}">
    <div class="archive-trail">
      <button class="collection-back" data-action="parent-collection" aria-label="${t("返回上一级","Back to parent collection")}" title="${t("返回上一级","Back to parent collection")}">${icon('<path d="M19 12H5m7-7-7 7 7 7"/>')}</button>
      <nav id="archive-path" aria-label="${t("当前位置","Breadcrumb")}"></nav>
    </div>
    <article class="archive-callout">
      <div class="record-code" aria-label="${t("档案编号","Record number")}"><i></i><span id="legacy-code">AT-<span id="selected-code">001</span></span><span id="knowledge-code" hidden></span></div>
      <h2 id="record-title"></h2>
      <p id="knowledge-meta" class="knowledge-meta" hidden></p>
      <span id="knowledge-transition" class="knowledge-transition" role="status" hidden>${t("正在展开索引…", "Unfolding the index…")}</span>
      <button class="read-file" data-action="open"><span id="archive-action-label">${t("展开档案","Open record")}</span>${icon('<path d="M4 12h16m-6-6 6 6-6 6"/>')}</button>
      <div id="knowledge-index" class="knowledge-index" hidden></div>
    </article>
    <div id="hover-label" class="hover-label" hidden>AT-<span id="hover-code">001</span> · <span id="hover-title"></span></div>
    <div class="archive-counter" aria-label="${t("当前档案","Current record")}"><div><span id="selected-number">01</span><i>/</i><span class="count-total">04</span></div></div>
    <div class="archive-navigation"><button data-action="prev" aria-label="${t("上一个档案","Previous record")}">${icon('<path d="m7 14 5-5 5 5"/>')}</button><div id="file-ticks" class="file-ticks"></div><button data-action="next" aria-label="${t("下一个档案","Next record")}">${icon('<path d="m7 10 5 5 5-5"/>')}</button></div>
    <nav class="section-rail" style="--section-count:${archiveSections.length}" aria-label="${t("档案分区","Collections")}">${sectionLinks}</nav>
  </section>
  <section id="detail-ui" class="detail-ui" aria-label="${t("档案正文","Record")}" hidden>
    <button class="back-button" data-action="back">${icon('<path d="m14 6-6 6 6 6"/>')}<span id="reader-back-label">${t("返回档案馆","Back to archive")}</span></button>
    <button id="relation-return" class="relation-return" data-action="relation-return" hidden>${t("返回来源笔记","Return to source note")}</button>
    <div class="object-caption"><span id="object-id"></span><button class="viewer-open" data-action="model-viewer">${t("查看模型","Inspect object")}</button></div>
    <article id="detail-content" class="detail-content"></article>
  </section>
  <div id="archive-portal" data-direction="in" aria-hidden="true"></div>
  <footer class="system-footer"${archiveHost ? " hidden" : ""}>${archiveHost ? "" : `<button data-action="replay">${icon('<path d="M6 9a7 7 0 1 1-1 5m1-9v5h5"/>')}${t("重播开场","Replay opening")}</button>`}</footer>
  <div id="modal-root"></div><div id="toast" class="toast" role="status"></div>
  <div id="loading" class="loading" role="status"><div class="loading-mark">${logo}</div><span>${t("正在打开档案馆","Opening the archive")}</span><i></i></div>
`;
