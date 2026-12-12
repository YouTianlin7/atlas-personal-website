import { archiveLocation, type ArchiveAddress } from "./archive-route";
import { assetUrl } from "./asset-url";
import { records, knowledgeFolderIndex } from "./data";
import { lang, t } from "./locale";
import { archiveMarkdown } from "./reader-markdown";
import type { ArchiveFolderView } from "./archive-folder";

export type FolderAddress = { index: number; chapter?: string };

export function folderForRecord(index: number, read = false): FolderAddress | undefined {
  const record = records[index];
  if (record?.sectionKey === "observatory") return { index, chapter: read ? "overview" : undefined };
  if (record?.sectionKey !== "knowledge") return;
  const folder = knowledgeFolderIndex(index) ?? index;
  if (folder === index) {
    return { index, chapter: read && record.kind === "document" ? "overview" : undefined };
  }
  return { index: folder, chapter: record.children.length ? undefined : record.id };
}

export function readFolderAddress(url: URL, legacy: ArchiveAddress): FolderAddress | undefined {
  const code = url.searchParams.get("folder");
  if (code) {
    const index = records.findIndex(record => record.id === code.toUpperCase());
    const address = folderForRecord(index);
    if (!address) return;
    const chapter = url.searchParams.get("chapter");
    const available = chapter && folderChapters(address.index).some(item => !item.group && item.id === chapter);
    return { index: address.index, chapter: available ? chapter : address.chapter };
  }
  if (legacy.view === "detail") return folderForRecord(legacy.index, true);
  if (legacy.collection !== undefined) return folderForRecord(legacy.collection);
}

export function folderLocation(url: URL, address: FolderAddress) {
  const next = archiveLocation(url, "archive", address.index, undefined);
  next.searchParams.set("folder", records[address.index].id);
  if (address.chapter) next.searchParams.set("chapter", address.chapter);
  else next.searchParams.delete("chapter");
  for (const key of ["dossier", "document", "research"]) next.searchParams.delete(key);
  return next;
}

type Chapter = ArchiveFolderView["chapters"][number] & { record: number };

export function folderChapters(index: number): Chapter[] {
  const record = records[index];
  if (record.kind === "document") {
    return [
      { id: "overview", title: t("概述", "Overview"), record: index },
      ...(record.markdown || record.findings.length ? [{ id: "notes", title: t("笔记", "Notes"), record: index }] : []),
      ...(record.related.length ? [{ id: "related", title: t("关联档案", "Related records"), record: index }] : []),
    ];
  }
  function collect(child: number, depth: number): Chapter[] {
    const entry = records[child];
    return [
      { id: entry.id, title: entry.title, depth, group: Boolean(entry.children.length), record: child },
      ...entry.children.flatMap(nested => collect(nested, depth + 1)),
    ];
  }
  return record.children.flatMap(child => collect(child, 0));
}

export function folderView(address: FolderAddress, actions: {
  saved(record: number): boolean;
  toggleSaved(record: number): void;
  link(record: number): string;
}): ArchiveFolderView {
  const folder = records[address.index];
  const chapters = folderChapters(address.index);
  const chapter = chapters.find(item => !item.group && item.id === address.chapter);
  const content = chapter && chapterContent(chapter, actions);
  return {
    id: folder.id,
    title: folder.title,
    section: folder.category,
    summary: folder.abstract || undefined,
    chapters,
    active: chapter?.id,
    content,
  };
}

function chapterContent(chapter: Chapter, actions: Parameters<typeof folderView>[1]) {
  const record = records[chapter.record];
  const article = document.createElement("article");
  const body = document.createElement("div");
  article.append(body);
  const markdown = chapter.id !== "overview" && chapter.id !== "related" && archiveMarkdown(record.markdown);
  if (markdown) {
    body.className = "reader-markdown";
    body.textContent = t("正在打开笔记…", "Opening notes…");
    void markdown.then(html => {
      body.innerHTML = html;
      const first = body.firstElementChild;
      if (first?.matches("h1,h2") && first.textContent?.trim() === chapter.title) first.remove();
      body.querySelectorAll("table").forEach(table => {
        const wrapper = document.createElement("div");
        wrapper.className = "reader-table";
        wrapper.tabIndex = 0;
        table.replaceWith(wrapper);
        wrapper.append(table);
      });
    }).catch(() => {
      body.textContent = t("笔记未能载入。", "The notes could not be loaded.");
    });
  } else if (chapter.id === "related") {
    const links = document.createElement("ul");
    for (const index of record.related) {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = actions.link(index);
      link.dataset.relatedRecord = String(index);
      link.textContent = records[index].title;
      item.append(link);
      links.append(item);
    }
    body.append(links);
  } else if (record.status === "empty" || chapter.id === "overview" || !record.findings.length) {
    const paragraph = document.createElement("p");
    paragraph.textContent = record.abstract || t("这份档案暂未录入内容。", "This record has no content yet.");
    body.append(paragraph);
  } else {
    const list = document.createElement("ul");
    for (const finding of record.findings) {
      const item = document.createElement("li");
      item.textContent = finding;
      list.append(item);
    }
    body.append(list);
  }
  if (record.kind === "document") {
    const controls = document.createElement("div");
    controls.className = "archive-folder-paper-actions";
    const bookmark = document.createElement("button");
    bookmark.type = "button";
    const updateBookmark = () => {
      const saved = actions.saved(chapter.record);
      bookmark.textContent = saved ? t("取消收藏", "Remove from saved") : t("收藏", "Save");
      bookmark.setAttribute("aria-pressed", String(saved));
    };
    bookmark.addEventListener("click", () => { actions.toggleSaved(chapter.record); updateBookmark(); });
    updateBookmark();
    const filename = `You-${record.id}.${lang}.txt`;
    const download = document.createElement("a");
    download.href = assetUrl(`archives/${filename}`);
    download.download = filename;
    download.textContent = t("下载文本", "Download text");
    controls.append(bookmark, download);
    article.append(controls);
  }
  return article;
}
