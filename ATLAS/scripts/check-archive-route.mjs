import assert from "node:assert/strict";
import { test } from "node:test";
import { archiveLocation, readArchiveRoute } from "../src/archive-route.ts";
import { archiveLaneForSection, archiveSections, columnFiles, courseViews, defaultArchiveFile, records, resolveNoteEntry, routePath } from "../src/data.ts";

const read = query => readArchiveRoute(new URLSearchParams(query));
const indexOf = id => records.findIndex(record => record.id === id);
const address = (view, id, selectedFile, collectionId) => ({
  view, index: indexOf(id), selectedFile,
  collection: collectionId ? indexOf(collectionId) : undefined,
});

test("each of the five section links opens its first cassette", () => {
  for (const scene of ["profile", "knowledge", "research", "observatory", "chronicle"]) {
    assert.deepEqual(read({ scene }), {
      view: "archive", index: defaultArchiveFile(archiveLaneForSection(scene)), selectedFile: false, collection: undefined,
    });
  }
});

test("a topic can be selected in its subject's hall lane without opening its collection", () => {
  const source = new URL("https://example.test/?scene=detail&file=AT-023&path=mathematics/linear-algebra");
  for (const index of columnFiles(archiveLaneForSection("knowledge"))) {
    const url = archiveLocation(source, "archive", index, undefined);
    assert.equal(url.searchParams.get("scene"), "knowledge");
    assert.equal(url.searchParams.get("path"), null);
    assert.deepEqual(readArchiveRoute(url.searchParams), { view: "archive", index, collection: undefined, selectedFile: true });
  }
});

test("non-knowledge file links and legacy detail links retain their semantics", () => {
  assert.deepEqual(read({ scene: "profile", file: "at-014", select: "AT-001" }), address("detail", "AT-014", true));
  assert.deepEqual(read({ scene: "chronicle", select: "AT-019" }), address("archive", "AT-019", true));
  assert.deepEqual(read({ scene: "detail", select: "AT-019" }), address("detail", "AT-019", true));
  assert.deepEqual(read({ scene: "detail" }), address("detail", "AT-001", false));
  assert.equal(read({ scene: "detail", file: "AT-005" }).collection, indexOf("AT-005"));
});

test("collection routes keep a valid direct selection and ignore an unrelated selection", () => {
  for (const [index, record] of records.entries()) {
    if (record.kind !== "collection") continue;
    const query = { scene: "knowledge", path: routePath(index) };
    const defaultIndex = record.children[0] ?? index;
    assert.deepEqual(read(query), { view: "archive", collection: index, index: defaultIndex, selectedFile: true });
    const last = record.children.at(-1) ?? index;
    assert.equal(read({ ...query, select: records[last].id }).index, last);
    assert.equal(read({ ...query, select: "AT-001" }).index, defaultIndex);
  }
});

test("legacy subject and moved note paths keep opening their original objects", () => {
  assert.equal(records[read({ path: "knowledge/computation/algorithms/binary-search" }).index].noteId, "AT-028");
  assert.equal(records[read({ path: "mathematics/linear-algebra/orthogonality" }).index].noteId, "AT-023");
  assert.equal(records[read({ path: "mathematics/linear-algebra/least-squares" }).index].noteId, "AT-024");
});

test("a missing or mismatched entry cannot change the URL's requested note", () => {
  const note = records.find(record => record.noteId && record.id === record.noteId);
  assert.ok(note, "At least one canonical sample note exists");
  const another = records.find(record => record.noteId && record.noteId !== note.noteId);
  for (const entry of ["missing-entry", another.entryId]) {
    const result = read({ file: note.noteId, entry });
    assert.equal(records[result.index].noteId, note.noteId);
    assert.equal(result.index, resolveNoteEntry(note.noteId));
    assert.equal(result.view, "detail");
  }
  for (const record of records.filter(record => record.noteId === note.noteId)) {
    const result = read({ file: note.noteId, entry: record.entryId });
    assert.equal(records[result.index].entryId, record.entryId);
    assert.equal(result.collection, record.parent);
  }
});

test("an invalid path or identifier falls back to a real selection", () => {
  assert.deepEqual(read({ scene: "unknown", select: "missing", file: "../x" }), address("archive", "AT-001", false));
  assert.deepEqual(read({ scene: "knowledge", path: "title/unknown" }), address("archive", "AT-021", false));
  assert.deepEqual(read({ scene: "observatory", file: "AT-999" }), address("archive", "AT-013", false));
  assert.deepEqual(read({ file: "absent", select: "AT-001" }), address("archive", "AT-001", true));
  assert.equal(read({ path: "../../no", file: "AT-023" }).index, resolveNoteEntry("AT-023"));
});

test("course deep links preserve course entry identities while sharing canonical note files", () => {
  assert.ok(courseViews.length > 0);
  for (const course of courseViews) {
    const route = read({ course: course.id });
    assert.equal(route.collection, course.recordIndex);
    assert.equal(route.index, records[course.recordIndex].children[0] ?? course.recordIndex);
    for (const index of records[course.recordIndex].children) {
      const record = records[index];
      if (record.kind !== "document") continue;
      const url = archiveLocation(new URL("https://example.test/"), "detail", index, course.recordIndex);
      assert.equal(url.searchParams.get("file"), record.noteId);
      assert.equal(url.searchParams.get("entry"), record.entryId);
      assert.equal(url.searchParams.get("course"), course.id);
      assert.equal(readArchiveRoute(url.searchParams).index, index);
    }
  }
});

test("all record and empty-directory addresses round-trip independently of language", () => {
  const prior = new URL("https://example.test/you/?scene=chronicle&select=stale&file=old&path=obsolete&entry=stale&course=stale&intro=1&lang=zh&text=1");
  for (const [index, record] of records.entries()) {
    for (const view of record.kind === "collection" ? ["archive"] : ["archive", "detail"]) {
      const current = archiveLocation(prior, view, index);
      const params = current.searchParams;
      assert.deepEqual(readArchiveRoute(params), { view, index, collection: record.parent, selectedFile: true });
      assert.equal(params.get("scene"), view === "detail" ? "detail" : record.sectionKey);
      assert.equal(params.get(view === "detail" ? "file" : "select"), view === "detail" ? record.noteId ?? record.id : record.id);
      assert.equal(params.has(view === "detail" ? "select" : "file"), false);
      const expectedPath = record.parent === undefined ? null : routePath(view === "detail" ? index : record.parent).split("/").slice(1).join("/");
      assert.equal(params.get("path"), expectedPath);
      assert.equal(params.has("intro"), false);
      assert.equal(params.get("lang"), "zh");
      assert.equal(params.get("text"), "1");
      assert.equal(current.pathname, "/you/");
    }
    if (record.kind === "collection") {
      const child = record.children.at(-1) ?? index;
      const current = archiveLocation(prior, "archive", child, index);
      assert.equal(current.searchParams.get("scene"), "knowledge");
      assert.equal(current.searchParams.get("path"), routePath(index).replace("knowledge/", ""));
      assert.deepEqual(readArchiveRoute(current.searchParams), { view: "archive", index: child, collection: index, selectedFile: true });
    }
  }
  assert.equal(archiveSections.length, 5);
  assert.equal(prior.searchParams.get("intro"), "1");
  assert.equal(prior.searchParams.get("file"), "old");
});
