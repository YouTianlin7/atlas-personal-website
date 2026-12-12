import fs from "node:fs/promises";
import { hydrateArchive } from "../src/knowledge-content.ts";

export const languages = ["zh", "en"];
const contentDirectory = new URL("../content/", import.meta.url);
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const isText = value => typeof value === "string" && value.trim().length > 0;
const isNotes = value => Array.isArray(value) && value.length > 0 && value.every(isText);

export function validateContent(content) {
  if (!content || !Array.isArray(content.sections) || !Array.isArray(content.records))
    throw new Error("档案须包含分类与记录。");
  const errors = [];
  const sections = new Set();
  for (const section of content.sections) {
    if (!isText(section?.key) || !slugPattern.test(section.key) || sections.has(section.key)) errors.push("分类标识缺失、无效或重复。");
    sections.add(section?.key);
    for (const language of languages) {
      if (!isText(section?.name?.[language])) errors.push(`分类名称缺少 ${language} 翻译。`);
    }
  }
  if (sections.size !== 5) errors.push("阵列须包含五个分类。");
  const byId = new Map();
  const paths = new Set();
  for (const record of content.records) {
    if (!record || typeof record !== "object") {
      errors.push("档案无效。");
      continue;
    }
    const { id, section, kind, slug, parentId, markdown } = record;
    if (!/^AT-\d{3,}$/.test(id)) errors.push(`档案编号无效 ${id}。`);
    if (byId.has(id)) errors.push(`重复编号 ${id}。`);
    byId.set(id, record);
    if (!sections.has(section)) errors.push(`${id} 使用了未知分类。`);
    if (!["document", "collection"].includes(kind)) errors.push(`${id} 的节点类型无效。`);
    if (typeof slug !== "string" || !slugPattern.test(slug)) errors.push(`${id} 的 slug 无效。`);
    const path = [section, parentId ?? "", slug].join("/");
    if (paths.has(path)) errors.push(`${id} 的同级路径重复。`);
    paths.add(path);
    for (const language of languages) {
      for (const key of ["title", "abstract"]) {
        if (!isText(record[key]?.[language])) errors.push(`${id} 的 ${key} 缺少 ${language} 翻译。`);
      }
      const findings = record.findings?.[language];
      const emptyCatalog = kind === "collection" && record.status === "empty" && Array.isArray(findings) && findings.length === 0;
      if (!emptyCatalog && !isNotes(findings)) errors.push(`${id} 的笔记缺少 ${language} 翻译。`);
      if (markdown !== undefined || (section === "knowledge" && kind === "document")) {
        const path = markdown?.[language];
        if (!isText(path) || !new RegExp(`^${language}/[a-z0-9]+(?:-[a-z0-9]+)*\\.md$`).test(path))
          errors.push(`${id} 的 ${language} 正文路径无效。`);
      }
    }
  }

  const parents = new Set();
  for (const { id, section, parentId, relatedIds } of byId.values()) {
    if (parentId !== undefined) {
      const parent = byId.get(parentId);
      if (!parent || parent.section !== section || parent.kind !== "collection")
        errors.push(`${id} 的上级节点不存在、跨分类或不是集合。`);
      parents.add(parentId);
      const visited = new Set([id]);
      let next = parent;
      while (next) {
        if (visited.has(next.id)) {
          errors.push(`${id} 的上级路径存在循环。`);
          break;
        }
        visited.add(next.id);
        next = byId.get(next.parentId);
      }
    }
    if (relatedIds !== undefined && (!Array.isArray(relatedIds) || relatedIds.some(ref => ref === id || !byId.has(ref)) || new Set(relatedIds).size !== relatedIds.length))
      errors.push(`${id} 的关联记录无效或重复。`);
  }
  for (const { id, kind, status } of byId.values()) {
    if (kind === "collection" && !parents.has(id) && status !== "empty") errors.push(`${id} 的空集合须明确标记 empty。`);
    if (status === "empty" && parents.has(id)) errors.push(`${id} 已有内容，不能标记 empty。`);
  }
  const profile = [...byId.values()].filter(record => record.section === "profile");
  if (profile.length !== 1 || profile[0].id !== "AT-001" || profile[0].parentId !== undefined)
    errors.push("个人总览在大厅中须对应唯一的独立档案 AT-001。");
  const counts = [...sections].filter(key => !["profile", "knowledge"].includes(key)).map(key =>
    [...byId.values()].filter(record => record.section === key && record.parentId === undefined).length);
  if (counts.some(count => count < 3 || count > 6 || count !== counts[0]))
    errors.push("研究、观察与时间分类须有同样数量的顶层档案，每类三至六份。");
  if (content.knowledge) validateKnowledge(content, byId, errors);
  if (errors.length) throw new Error(errors.join("\n"));
  return content;
}

function validateKnowledge(content, byId, errors) {
  const { notes, subjects, courses, relations } = content.knowledge;
  const noteById = new Map(), entryById = new Map();
  for (const note of notes) {
    if (noteById.has(note.id)) errors.push(`重复 noteId ${note.id}。`);
    noteById.set(note.id, note);
    if (!["demo", "draft", "published"].includes(note.publication)) errors.push(`${note.id} publication 无效。`);
    if (note.visibility !== "public") errors.push(`${note.id} 私有内容不能进入公开内容清单。`);
    if (!Array.isArray(note.tags) || !note.tags.every(isText)) errors.push(`${note.id} tags 无效。`);
  }
  const duplicateEntries = new Set();
  for (const record of content.records) {
    if (entryById.has(record.entryId)) errors.push(`重复 entryId ${record.entryId}。`);
    entryById.set(record.entryId, record);
    if (!record.noteId) continue;
    if (!noteById.has(record.noteId)) errors.push(`${record.id} 的 noteId 不存在。`);
    if (!record.parentId) errors.push(`${record.id} 的笔记不能直接出现在大厅。`);
    const key = `${record.parentId}/${record.noteId}`;
    if (duplicateEntries.has(key)) errors.push(`${record.id} 在同一目录重复收录笔记。`);
    duplicateEntries.add(key);
  }
  for (const note of notes) {
    if (entryById.get(note.homeEntryId)?.noteId !== note.id) errors.push(`${note.id} 的 homeEntryId 未引用此笔记。`);
  }
  const roots = new Set();
  const subjectIds = new Set();
  const numberIds = new Set();
  for (const subject of subjects) {
    if (subjectIds.has(subject.id) || numberIds.has(subject.fileNumber)) errors.push(`${subject.id} 的学科标识或编号重复。`);
    subjectIds.add(subject.id); numberIds.add(subject.fileNumber);
    if (!subject.enabled) continue;
    const root = byId.get(subject.rootCollectionId);
    if (!root || root.kind !== "collection" || root.parentId || root.section !== "knowledge") errors.push(`${subject.id} 的学科根目录无效。`);
    roots.add(subject.rootCollectionId);
  }
  if (subjects.filter(subject => subject.enabled).length !== 7) errors.push("知识库须配置七个启用学科。");
  const courseIds = new Set();
  for (const course of courses) {
    if (courseIds.has(course.id)) errors.push(`重复课程 ${course.id}。`);
    courseIds.add(course.id);
    const root = byId.get(course.rootCollectionId);
    if (!root || root.kind !== "collection" || root.parentId || root.section !== "knowledge") errors.push(`${course.id} 的课程根目录无效。`);
    if (!subjectIds.has(course.subjectId)) errors.push(`${course.id} 的学科引用无效。`);
    if (roots.has(course.rootCollectionId)) errors.push(`${course.id} 与其他根目录重复。`);
    roots.add(course.rootCollectionId);
  }
  for (const record of content.records) if (record.section === "knowledge" && !record.parentId && !roots.has(record.id)) errors.push(`${record.id} 未登记为学科或课程根。`);
  const relationIds = new Set(), relationPairs = new Set(), prerequisites = new Map();
  for (const relation of relations) {
    if (relationIds.has(relation.id)) errors.push(`重复关系 ${relation.id}。`);
    relationIds.add(relation.id);
    if (!["prerequisite-of", "related", "applied-in"].includes(relation.type)) errors.push(`${relation.id} 关系类型无效。`);
    const from = relation.fromNoteId, to = relation.to.id;
    if (!noteById.has(from) || from === to) errors.push(`${relation.id} 关系源无效或指向自己。`);
    if (relation.to.type === "note") {
      if (!noteById.has(to)) errors.push(`${relation.id} 关系目标笔记不存在。`);
    } else if (relation.to.type !== "project" || relation.type !== "applied-in" || byId.get(to)?.section !== "research") errors.push(`${relation.id} 应用目标类型无效。`);
    const pair = relation.type === "related" ? [from, to].sort().join("/") : `${from}/${to}`;
    const key = `${relation.type}/${pair}`;
    if (relationPairs.has(key)) errors.push(`${relation.id} 关系重复。`);
    relationPairs.add(key);
    if (relation.type === "prerequisite-of") prerequisites.set(from, [...(prerequisites.get(from) ?? []), to]);
  }
  const visiting = new Set(), visited = new Set();
  function visit(id) {
    if (visiting.has(id)) { errors.push(`${id} 的严格前置关系存在循环。`); return; }
    if (visited.has(id)) return;
    visiting.add(id);
    for (const next of prerequisites.get(id) ?? []) visit(next);
    visiting.delete(id); visited.add(id);
  }
  for (const id of prerequisites.keys()) visit(id);
}

export async function readMarkdown(record, language) {
  const path = record.markdown?.[language];
  if (!path) return "";
  const text = await fs.readFile(new URL(path, contentDirectory), "utf8");
  if (!isText(text)) throw new Error(`${record.id} 的正文为空 ${path}。`);
  return text;
}

export async function loadContent() {
  const file = new URL("archives.json", contentDirectory);
  const knowledgeFile = new URL("knowledge.json", contentDirectory);
  const knowledge = JSON.parse(await fs.readFile(knowledgeFile, "utf8"));
  const content = validateContent(hydrateArchive(JSON.parse(await fs.readFile(file, "utf8")), knowledge));
  await Promise.all(content.records.flatMap(record => languages.map(language => readMarkdown(record, language))));
  return content;
}

export function archiveText(record, section, language, markdown = "") {
  const lines = [
    `You · ${section.name[language]}`,
    `${record.id}  ${record.title[language]}`,
    "",
    record.abstract[language],
  ];
  if (markdown) lines.push("", markdown.trim());
  lines.push("", language === "en" ? "Notes" : "笔记", ...record.findings[language], "");
  return lines.join("\n");
}
