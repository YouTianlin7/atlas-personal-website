import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { test } from "node:test";
import { hydrateArchive } from "../src/knowledge-content.ts";
import { validateContent } from "./archive-content.mjs";

// Synthetic records exist only in this test process; they are never saved,
// exported as downloads or counted as the user's knowledge collection.
const rawArchive = JSON.parse(await readFile(new URL("../content/archives.json", import.meta.url), "utf8"));
const rawKnowledge = JSON.parse(await readFile(new URL("../content/knowledge.json", import.meta.url), "utf8"));
const collectionId = "AT-9000";
function fixture(size) {
  const archive = structuredClone(rawArchive);
  const knowledge = structuredClone(rawKnowledge);
  archive.records.push({
    id: collectionId, section: "knowledge", kind: "collection", slug: "synthetic-scale", parentId: "AT-005",
    title: { zh: "测试目录（不导出）", en: "Synthetic directory (never exported)" },
    abstract: { zh: "仅供边界验证的合成元数据。", en: "Synthetic metadata for boundary verification only." },
    findings: { zh: ["测试数据。"], en: ["Test data."] },
    publication: "demo", status: size ? "demo" : "empty",
  });
  for (let i = 0; i < size; i++) {
    const id = `AT-${10000 + i}`;
    knowledge.notes.push({
      ...structuredClone(rawKnowledge.notes[0]), id, slug: `synthetic-note-${i}`,
      title: { zh: `合成验证笔记 ${i}`, en: `Synthetic verification note ${i}` },
      summary: { zh: "非用户资料，测试进程结束即销毁。", en: "Not user content; discarded when the test ends." },
      homeEntryId: `entry-${id.toLowerCase()}`, tags: [`synthetic-scale-${i}`],
    });
    archive.records.push({ id, section: "knowledge", kind: "document", slug: `synthetic-note-${i}`, parentId: collectionId, noteId: id, order: i });
  }
  return { archive, knowledge };
}

for (const size of [0, 1, 7, 50]) {
  test(`${size}-entry directory keeps exact identities and valid empty-state metadata`, () => {
    const { archive, knowledge } = fixture(size);
    const content = validateContent(hydrateArchive(archive, knowledge));
    const entries = content.records.filter(record => record.parentId === collectionId);
    assert.equal(entries.length, size);
    assert.equal(new Set(entries.map(record => record.entryId)).size, size);
    assert.equal(new Set(entries.map(record => record.noteId)).size, size);
    assert.deepEqual(entries.map(record => record.order), Array.from({ length: size }, (_, i) => i));
    assert.equal(content.records.find(record => record.id === collectionId).status, size ? "demo" : "empty");
    for (const entry of entries) {
      const note = content.knowledge.notes.find(note => note.id === entry.noteId);
      assert.equal(note.homeEntryId, entry.entryId);
      assert.equal(entry.markdown, note.content);
    }
  });
}

test("1000 synthetic notes validate and remain searchable without changing real content", () => {
  const { archive, knowledge } = fixture(1000);
  const started = performance.now();
  const content = validateContent(hydrateArchive(archive, knowledge));
  const validated = performance.now();
  const entries = content.records.filter(record => record.parentId === collectionId);
  const byEntry = new Map(entries.map(record => [record.entryId, record]));
  const byNote = new Map(content.knowledge.notes.map(note => [note.id, note]));
  assert.equal(byEntry.size, 1000);
  assert.equal(byNote.size, rawKnowledge.notes.length + 1000);
  const searchable = entries.map(record => ({
    id: record.id,
    text: [record.id, record.title.zh, record.title.en, record.abstract.zh, record.abstract.en, ...record.tags].join(" ").toLowerCase(),
  }));
  const query = "synthetic-scale-999";
  assert.deepEqual(searchable.filter(record => record.text.includes(query)).map(record => record.id), ["AT-10999"]);
  assert.equal(byEntry.get("entry-at-10999").noteId, "AT-10999");
  assert.equal(rawArchive.records.some(record => record.id === collectionId), false);
  assert.equal(rawKnowledge.notes.some(note => note.id === "AT-10999"), false);
  console.log(`Synthetic metadata only: hydrate + validation ${(validated - started).toFixed(2)} ms; index + search ${(performance.now() - validated).toFixed(2)} ms. This is not a browser rendering benchmark.`);
});
