import archiveSource from "../content/archives.json" with { type: "json" };
import knowledgeSource from "../content/knowledge.json" with { type: "json" };

export type LocalizedText = { zh: string; en: string };
export type Publication = "demo" | "draft" | "published";
export interface KnowledgeNote {
  id: string; slug: string; title: LocalizedText; summary: LocalizedText;
  findings: { zh: string[]; en: string[] }; content: LocalizedText;
  homeEntryId: string; kind: string; tags: string[]; publication: Publication;
  visibility: "public" | "private"; revision: string;
}
export interface SubjectArchiveSource {
  id: string; fileNumber: string; title: LocalizedText; rootCollectionId: string | null;
  order: number; enabled: boolean; publication: Publication;
}
export interface CourseViewSource {
  id: string; title: LocalizedText; rootCollectionId: string; subjectId: string; publication: Publication;
}
export interface KnowledgeRelation {
  id: string; fromNoteId: string; type: "prerequisite-of" | "related" | "applied-in";
  to: { type: "note" | "project"; id: string };
}
export interface KnowledgeSource {
  subjects: SubjectArchiveSource[]; notes: KnowledgeNote[]; courses: CourseViewSource[];
  relations: KnowledgeRelation[]; aliases: Record<string, string>;
}
export interface ArchiveSourceRecord {
  id: string; section: string; kind: string; slug: string; parentId?: string;
  title?: LocalizedText; abstract?: LocalizedText; findings?: { zh: string[]; en: string[] };
  markdown?: LocalizedText; relatedIds?: string[]; noteId?: string; order?: number;
  publication?: Publication; status?: "demo" | "empty"; contextLabel?: LocalizedText;
}
export interface ArchiveSource {
  sections: Array<{ key: string; name: LocalizedText }>;
  records: ArchiveSourceRecord[];
}
export type HydratedRecord = ArchiveSourceRecord & {
  title: LocalizedText; abstract: LocalizedText; findings: { zh: string[]; en: string[] };
  tags: string[]; entryId: string; publication: Publication; status: "demo" | "empty";
};

/** Notes own their text; an archive record is a collection or an entry referring to a note. */
export function hydrateArchive(source: ArchiveSource, knowledge: KnowledgeSource) {
  const notes = new Map(knowledge.notes.map(note => [note.id, note]));
  const records = source.records.map((record): HydratedRecord => {
    const note = record.noteId ? notes.get(record.noteId) : undefined;
    if (record.noteId && !note) throw new Error(`${record.id} references missing note ${record.noteId}.`);
    // Private content must be excluded before bundling, never merely hidden by UI.
    if (note?.visibility === "private") throw new Error(`${note.id} is private; remove it from this public content manifest before building.`);
    return {
      ...record,
      title: note?.title ?? record.title!, abstract: note?.summary ?? record.abstract!,
      findings: note?.findings ?? record.findings!, markdown: note?.content ?? record.markdown,
      tags: note?.tags ?? [], entryId: `entry-${record.id.toLowerCase()}`,
      publication: note?.publication ?? record.publication ?? "demo", status: record.status ?? "demo",
    };
  });
  return { ...source, records, knowledge };
}

export const knowledgeContent = knowledgeSource as KnowledgeSource;
export const archiveContent = hydrateArchive(archiveSource as ArchiveSource, knowledgeContent);
