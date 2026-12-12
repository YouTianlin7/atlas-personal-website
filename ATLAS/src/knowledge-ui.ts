import { ancestors, collectionStats, courseViews, records, relationGroups, subjectArchives } from "./data";
import { escapeHtml as esc } from "./html";
import { t } from "./locale";

export function courseAt(index: number) {
  return courseViews.find(course => course.recordIndex === index || ancestors(index).includes(course.recordIndex));
}

export function knowledgeMetadata(index: number) {
  const record = records[index];
  if (record.kind !== "collection") return record.contextLabel
    ? `${record.contextLabel} · ${t("演示", "Demo")}`
    : t("笔记 · 演示内容", "Note · Demonstration");
  const stats = collectionStats(index);
  if (stats.entries === 0) return t("暂无条目", "No entries");
  return [
    stats.collections ? t(`${stats.collections} 个目录`, `${stats.collections} collections`) : "",
    stats.notes ? t(`${stats.notes} 篇笔记`, `${stats.notes} notes`) : "",
    t("演示", "Demo"),
  ].filter(Boolean).join(" · ");
}

export function knowledgeIndexMarkup(collection: number, selected: number) {
  const files = records[collection].children;
  if (!files.length) return "";
  return `<details class="knowledge-directory" open><summary><span class="knowledge-directory-name">${esc(records[collection].title)}</span><span class="knowledge-directory-count">${String(files.length).padStart(2, "0")}</span></summary><div role="group" aria-label="${t("目录条目", "Collection entries")}">${files.map((index, ordinal) => {
    const r = records[index];
    const title = r.contextLabel ?? r.title;
    const kind = r.kind === "collection" ? t("目录", "Index") : t("笔记", "Note");
    return `<button data-knowledge-entry="${index}" aria-label="${esc(`${title} ${kind}`)}" aria-pressed="${index === selected}"><span class="knowledge-entry-mark" aria-hidden="true">${String(ordinal + 1).padStart(2, "0")}</span><span class="knowledge-entry-title">${esc(title)}</span><small aria-hidden="true">${kind}</small></button>`;
  }).join("")}</div></details>`;
}

export function knowledgeSubject(index: number) {
  const root = ancestors(index)[0] ?? index;
  const course = courseAt(index);
  return subjectArchives.find(subject => course ? subject.id === course.subjectId : subject.recordIndex === root);
}

export function readerSiblings(index: number, collection?: number) {
  return collection === undefined ? [] : records[collection].children.filter(i => records[i].kind === "document");
}

export function readerNavigation(index: number, collection?: number) {
  const siblings = readerSiblings(index, collection);
  const position = siblings.indexOf(index);
  if (!siblings.length) return "";
  return `<nav class="knowledge-reader-nav" aria-label="${t("同目录笔记", "Notes in this collection")}"><p>${esc(records[collection!].title)} <span>${position + 1} / ${siblings.length}</span></p><div><button data-action="reader-prev"${position <= 0 ? " disabled" : ""}>${t("上一篇", "Previous note")}</button><button data-action="reader-start">${t("从头阅读", "Read from start")}</button><button data-action="reader-next"${position >= siblings.length - 1 ? " disabled" : ""}>${t("下一篇", "Next note")}</button></div></nav>`;
}

export function knowledgeRelations(index: number, href: (index: number) => string) {
  const groups = relationGroups(index);
  if (!groups.length) return "";
  return `<details class="knowledge-relations"><summary>${t("关联索引", "Connections")} <span>${groups.reduce((count, group) => count + group.entries.length, 0)}</span></summary><aside aria-label="${t("当前笔记的关联", "Connections to this note")}">${groups.map(group => `<section><h3>${esc(group.label)}</h3>${group.entries.map(i => `<a data-related-record="${i}" href="${href(i)}"><span>${esc(records[i].title)}</span><small>${esc(knowledgeSubject(i)?.title ?? records[i].category)}</small></a>`).join("")}</section>`).join("")}</aside></details>`;
}
