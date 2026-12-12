import { archiveContent as content, knowledgeContent, type Publication, type KnowledgeRelation } from "./knowledge-content.ts";
import { lang, t } from "./locale.ts";
import { archiveHost } from "./archive-host.ts";
import { projectAlias } from "./site-route.ts";

export interface ArchiveRecord {
  id: string; sectionKey: string; kind: "collection" | "document"; slug: string;
  parent?: number; children: number[]; related: number[]; markdown?: string;
  title: string; en: string; department: string; category: string; date: string;
  lead: string; clearance: string; abstract: string; findings: string[]; searchText: string;
  noteId?: string; entryId: string; subjectId?: string; courseId?: string; fileNumber?: string;
  publication: Publication; status: "demo" | "empty"; tags: string[]; order: number;
  contextLabel?: string; relations: KnowledgeRelation[];
}

const demoProjects = import.meta.env?.DEV && new URLSearchParams(archiveHost?.initialUrl.search ?? "").get("demo") === "1";
export const archiveSections = content.sections
  .filter(section => !archiveHost || section.key !== "research" && section.key !== "chronicle")
  .map(section => ({ key: section.key, name: section.name[lang] }));
export const categories = [t("全部档案", "All records"), ...archiveSections.map(section => section.name)];
const sectionByKey = new Map(content.sections.map(section => [section.key, section]));
const indexById = new Map(content.records.map((record, index) => [record.id, index]));
const noteById = new Map(knowledgeContent.notes.map(note => [note.id, note]));

export const records: ArchiveRecord[] = content.records.map((record, index) => {
  const section = sectionByKey.get(record.section)!;
  const category = section.name[lang];
  const isPublishedProfile = record.id === "AT-001" && record.publication === "published";
  const searchText = [record.id, record.noteId ?? "", section.name.zh, section.name.en, record.title.zh,
    record.title.en, record.abstract.zh, record.abstract.en, ...record.findings.zh, ...record.findings.en,
    ...record.tags, record.contextLabel?.zh ?? "", record.contextLabel?.en ?? ""].join(" ").toLowerCase();
  return {
    id: record.id, sectionKey: record.section, kind: record.kind === "collection" ? "collection" : "document",
    slug: record.slug, parent: record.parentId ? indexById.get(record.parentId) : undefined,
    children: [], related: (record.relatedIds ?? []).map(id => indexById.get(id)!).filter(i => i !== undefined),
    markdown: record.markdown?.[lang], title: record.title[lang], en: record.title.en,
    category, department: category, date: record.section === "knowledge" ? t("演示初版", "Demo edition") : t("初版", "First edition"),
    lead: isPublishedProfile ? t("个人资料", "Personal profile") : record.section === "knowledge" ? t("演示内容", "Demonstration") : t("编辑示例", "Editorial sample"),
    clearance: isPublishedProfile ? t("已录入", "Recorded") : record.section !== "knowledge" ? t("示例", "Sample") : record.status === "empty" ? t("待录入", "Empty") : t("演示", "Demo"),
    abstract: record.abstract[lang], findings: record.findings[lang], searchText,
    noteId: record.noteId, entryId: record.entryId, publication: record.publication, status: record.status,
    tags: record.tags, order: record.order ?? index, contextLabel: record.contextLabel?.[lang],
    relations: knowledgeContent.relations.filter(relation => relation.fromNoteId === record.noteId || relation.to.id === record.noteId),
  };
});
records.forEach((record, index) => { if (record.parent !== undefined) records[record.parent].children.push(index); });
for (const record of records) record.children.sort((a, b) => records[a].order - records[b].order || records[a].id.localeCompare(records[b].id));

export function ancestors(index: number): number[] {
  const path: number[] = [], seen = new Set<number>();
  let parent = records[index]?.parent;
  while (parent !== undefined && !seen.has(parent)) {
    seen.add(parent); path.push(parent); parent = records[parent].parent;
  }
  return path.reverse();
}
export function routePath(index: number): string {
  return [records[index].sectionKey, ...ancestors(index).map(i => records[i].slug), records[index].slug].join("/");
}
const indexByPath = new Map(records.map((_, i) => [routePath(i), i]));
for (const [path, id] of Object.entries(knowledgeContent.aliases)) {
  const index = indexById.get(id); if (index !== undefined) indexByPath.set(path, index);
}
export function indexAtPath(path: string): number { return indexByPath.get(path.replace(/^\/+|\/+$/g, "")) ?? -1; }

export const subjectArchives = knowledgeContent.subjects.filter(subject => subject.enabled).sort((a, b) => a.order - b.order).map(subject => ({
  ...subject, title: subject.title[lang], recordIndex: indexById.get(subject.rootCollectionId!)!,
}));
export const reservedSubjects = knowledgeContent.subjects.filter(subject => !subject.enabled);
export const courseViews = knowledgeContent.courses.map(course => ({
  ...course, title: course.title[lang], recordIndex: indexById.get(course.rootCollectionId)!,
}));
for (const [index, record] of records.entries()) {
  const root = ancestors(index)[0] ?? index;
  const subject = subjectArchives.find(subject => subject.recordIndex === root);
  const course = courseViews.find(course => course.recordIndex === root);
  record.subjectId = subject?.id ?? course?.subjectId;
  record.fileNumber = subject?.fileNumber ?? subjectArchives.find(subject => subject.id === course?.subjectId)?.fileNumber;
  record.courseId = course?.id;
  if (record.sectionKey === "knowledge") record.searchText += ` ${record.fileNumber?.toLowerCase() ?? ""} ${record.subjectId ?? ""} ${ancestors(index).map(i => `${records[i].title} ${records[i].en}`).join(" ").toLowerCase()}`;
}
export const knowledgeEntries = records.flatMap((record, recordIndex) => record.sectionKey === "knowledge" && record.parent !== undefined ? [{
  id: record.entryId, recordIndex, collectionId: records[record.parent].id, order: record.order,
  target: { type: record.noteId ? "note" as const : "collection" as const, id: record.noteId ?? record.id },
}] : []);
export function noteEntries(noteId: string): number[] { return records.flatMap((record, index) => record.noteId === noteId ? [index] : []); }
export function resolveNoteEntry(noteId: string, entryId?: string | null): number {
  const note = noteById.get(noteId) ?? knowledgeContent.notes.find(note => note.slug === noteId);
  if (!note) return -1;
  const entries = noteEntries(note.id);
  return entries.find(index => records[index].entryId === entryId) ?? entries.find(index => records[index].entryId === note.homeEntryId) ?? entries[0] ?? -1;
}
export function collectionStats(index: number) {
  const collection = records[index], notes = new Set<string>(), visited = new Set<number>();
  const visit = (i: number) => {
    if (visited.has(i)) return; visited.add(i);
    const record = records[i]; if (record.noteId) notes.add(record.noteId);
    record.children.forEach(visit);
  };
  visit(index);
  return { entries: collection.children.length, notes: notes.size, collections: collection.children.filter(i => records[i].kind === "collection").length };
}
export function relationGroups(index: number): Array<{ type: "prerequisites" | "applications" | "related"; label: string; entries: number[] }> {
  const noteId = records[index]?.noteId;
  if (!noteId) return [];
  const groups = [
    { type: "prerequisites" as const, label: t("前置知识", "Prerequisites"), entries: [] as number[] },
    { type: "applications" as const, label: t("后续与应用", "Applications"), entries: [] as number[] },
    { type: "related" as const, label: t("相关知识", "Related notes"), entries: [] as number[] },
  ];
  for (const relation of knowledgeContent.relations) {
    let target: string | undefined, group = 2;
    if (relation.type === "prerequisite-of") {
      if (relation.to.id === noteId) { target = relation.fromNoteId; group = 0; }
      else if (relation.fromNoteId === noteId) { target = relation.to.id; group = 1; }
    } else if (relation.type === "applied-in" && relation.fromNoteId === noteId) { target = relation.to.id; group = 1; }
    else if (relation.type === "related") {
      if (relation.fromNoteId === noteId) target = relation.to.id;
      else if (relation.to.id === noteId) target = relation.fromNoteId;
    }
    if (target) {
      const targetIndex = resolveNoteEntry(target);
      const resolved = targetIndex >= 0 ? targetIndex : indexById.get(target);
      if (resolved !== undefined && resolved >= 0 && !groups[group].entries.includes(resolved)) groups[group].entries.push(resolved);
    }
  }
  for (const related of records[index].related) if (!groups.some(group => group.entries.includes(related))) groups[2].entries.push(related);
  if (archiveHost) for (const group of groups)
    group.entries = group.entries.filter(i => !projectAlias(records[i].id) || demoProjects);
  return groups.filter(group => group.entries.length);
}
// Preserve the existing generic related-links consumer while exposing typed groups to the knowledge reader.
for (const [index, record] of records.entries()) if (record.noteId) record.related = [...new Set(relationGroups(index).flatMap(group => group.entries))];

type ArchiveLane = { key: string; name: string; subjectId?: string; files: number[] };

export const archiveLanes = archiveSections.flatMap((section): ArchiveLane[] => {
  if (section.key !== "knowledge") return [{
    ...section,
    files: records.flatMap((record, index) => record.sectionKey === section.key && record.parent === undefined ? [index] : []),
  }];
  return subjectArchives.map(subject => {
    const files = [
      ...records[subject.recordIndex].children,
      ...courseViews.filter(course => course.subjectId === subject.id).map(course => course.recordIndex),
    ];
    return { key: section.key, name: subject.title, subjectId: subject.id, files: files.length ? files : [subject.recordIndex] };
  });
});

export const archiveColumns = archiveLanes.map(lane => lane.name);

export function archiveLaneForSection(key: string | undefined) {
  return archiveLanes.findIndex(lane => lane.key === key);
}

export function knowledgeFolderIndex(index: number) {
  if (records[index]?.sectionKey !== "knowledge") return;
  const trail = [...ancestors(index), index];
  const [root, topic] = trail;
  return subjectArchives.some(subject => subject.recordIndex === root) ? topic ?? root : root;
}

export function archiveCassetteIndex(index: number) {
  const archive = knowledgeFolderIndex(index) ?? ancestors(index)[0] ?? index;
  const subject = subjectArchives.find(subject => subject.recordIndex === archive);
  const lane = subject ? archiveLanes.findIndex(lane => lane.subjectId === subject.id) : -1;
  return lane >= 0 ? defaultArchiveFile(lane) : archive;
}

export function columnFiles(lane: number) { return archiveLanes[lane].files; }
export function defaultArchiveFile(lane: number) {
  const files = columnFiles(lane);
  return files.find(index => records[index].kind === "document" || records[index].children.length > 0) ?? files[0];
}
export function fileLocation(index: number) {
  const cassette = archiveCassetteIndex(index);
  const containingLane = archiveLanes.findIndex(lane => lane.files.includes(cassette));
  const lane = Math.max(0, containingLane);
  const row = 12 + Math.max(0, columnFiles(lane).indexOf(cassette));
  return { lane, row, slot: lane * 32 + row };
}
export function fileAtSlot(slot: number) {
  const files = columnFiles(Math.floor(slot / 32));
  return files[Math.max(0, Math.min(files.length - 1, (slot % 32) - 12))];
}
