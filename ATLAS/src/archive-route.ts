import { ancestors, archiveCassetteIndex, archiveLaneForSection, courseViews, defaultArchiveFile, indexAtPath, records, resolveNoteEntry, routePath } from "./data.ts";

export type ArchiveView = "archive" | "detail";
export type ArchiveAddress = { view: ArchiveView; index: number; collection?: number };

function findRecord(value: string | null) {
  return value ? records.findIndex(record => record.id === value.toUpperCase()) : -1;
}

export function readArchiveRoute(params: URLSearchParams): ArchiveAddress & { selectedFile: boolean } {
  const section = params.get("scene")?.toLowerCase();
  const lane = Math.max(0, archiveLaneForSection(section));
  const file = findRecord(params.get("file"));
  const selection = findRecord(params.get("select"));
  const path = params.get("path")?.replace(/^\/+|\/+$/g, "");
  const node = path ? indexAtPath(path.startsWith("knowledge/") ? path : `knowledge/${path}`) : -1;
  const course = courseViews.find(course => course.id === params.get("course"))?.recordIndex ?? -1;
  let target = file >= 0 ? file : node >= 0 ? node : course;
  // The URL's note remains authoritative. An entry pointing at another note
  // must never swap the document; it only falls back to the note's home entry.
  if (target >= 0 && records[target].kind === "document" && records[target].noteId) {
    const record = records[target];
    const entryId = params.has("entry") ? params.get("entry") : record.id !== record.noteId ? record.entryId : undefined;
    target = resolveNoteEntry(record.noteId!, entryId);
  }
  if (target >= 0 && records[target].kind === "collection") {
    const files = records[target].children;
    return {
      view: "archive", collection: target,
      index: files.includes(selection) ? selection : files[0] ?? target, selectedFile: true,
    };
  }
  const index = target >= 0 ? target : selection >= 0 ? selection : defaultArchiveFile(lane);
  const view = target >= 0 || section === "detail" && records[index].kind !== "collection" ? "detail" : "archive";
  const physicalSelection = selection >= 0 && archiveCassetteIndex(selection) === selection;
  return {
    view,
    collection: view === "detail" || selection >= 0 && !physicalSelection ? records[index].parent : undefined,
    index, selectedFile: target >= 0 || selection >= 0,
  };
}

export function archiveLocation(url: URL, view: ArchiveView, index: number, ...scope: [] | [number | undefined]) {
  const next = new URL(url);
  const record = records[index];
  const collection = scope.length ? scope[0] : record.parent;
  const id = view === "detail" ? record.noteId ?? record.id : record.id;
  next.searchParams.set("scene", view === "detail" ? "detail" : record.sectionKey);
  next.searchParams.delete(view === "detail" ? "select" : "file");
  next.searchParams.set(view === "detail" ? "file" : "select", id);
  if (view === "detail" && record.noteId && record.entryId) next.searchParams.set("entry", record.entryId);
  else next.searchParams.delete("entry");
  const lineage = collection === undefined ? [] : [...ancestors(collection), collection];
  const course = courseViews.find(course => lineage.includes(course.recordIndex));
  if (course) next.searchParams.set("course", course.id);
  else next.searchParams.delete("course");
  if (collection !== undefined) next.searchParams.set("path", routePath(view === "detail" ? index : collection).replace(/^knowledge\//, ""));
  else next.searchParams.delete("path");
  next.searchParams.delete("intro");
  return next;
}
