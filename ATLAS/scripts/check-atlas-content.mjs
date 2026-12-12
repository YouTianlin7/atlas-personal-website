import assert from "node:assert/strict";
import { test } from "node:test";
import { archiveText, languages, loadContent, readMarkdown, validateContent } from "./archive-content.mjs";
import { ancestors, archiveCassetteIndex, archiveLanes, archiveSections, columnFiles, fileAtSlot, fileLocation, indexAtPath, knowledgeFolderIndex, records, routePath, courseViews, subjectArchives, collectionStats, noteEntries, resolveNoteEntry, relationGroups, reservedSubjects } from "../src/data.ts";

const content = await loadContent();
const byId = (rows, id) => rows.find(record => record.id === id);
const indexOf = id => records.findIndex(record => record.id === id);
function invalid(change, expected) {
  const copy = structuredClone(content);
  change(copy.records);
  assert.throws(() => validateContent(copy), expected);
}

test("all downloads keep complete, single-language editions, including the source of each note", async () => {
  for (const record of content.records) {
    const section = content.sections.find(section => section.key === record.section);
    for (const language of languages) {
      const markdown = await readMarkdown(record, language);
      const file = archiveText(record, section, language, markdown);
      assert.ok(file.includes(record.abstract[language]));
      assert.ok(file.includes(record.title[language]));
      if (language === "en") {
        const translatedText = record.id === "AT-001" ? file : file;
        assert.doesNotMatch(translatedText, /\p{Script=Han}/u);
      }
      if (record.section === "knowledge" && record.kind === "document") {
        assert.match(markdown, /^## /m);
        assert.ok(file.includes(markdown.trim()));
      }
    }
  }
  for (const language of languages) {
    const orthogonality = await readMarkdown(byId(content.records, "AT-023"), language);
    assert.match(orthogonality, /^\$\$\n[\s\S]+\n\$\$/m);
    assert.match(orthogonality, /\$u=\(1,1\)\$/);
    const binarySearch = await readMarkdown(byId(content.records, "AT-028"), language);
    assert.ok(binarySearch.includes("```python\ndef lower_bound("));
  }
});

test("stable records, subject topic cassettes and a canonical path for each depth", () => {
  assert.equal(archiveSections.length, 5);
  const subjects = archiveLanes.filter(lane => lane.key === "knowledge");
  assert.deepEqual(subjects.map(lane => lane.subjectId), subjectArchives.map(subject => subject.id));
  for (const lane of subjects) {
    const subject = subjectArchives.find(subject => subject.id === lane.subjectId);
    assert.ok(lane.files.length > 1, `${subject.title} has multiple topic cassettes`);
    assert.ok(lane.files.every(index => records[index].parent === subject.recordIndex ||
      courseViews.some(course => course.recordIndex === index && course.subjectId === subject.id)));
  }
  assert.deepEqual(columnFiles(0).map(index => records[index].id), ["AT-001"]);
  const math = subjects.find(lane => lane.subjectId === "mathematics");
  for (const id of ["AT-021", "AT-032", "AT-047", "AT-052", "AT-053", "AT-054", "AT-055"])
    assert.ok(math.files.includes(indexOf(id)), `${id} has a slot in Mathematics`);
  assert.equal(knowledgeFolderIndex(indexOf("AT-023")), indexOf("AT-021"));
  assert.equal(knowledgeFolderIndex(indexOf("AT-051")), indexOf("AT-047"));
  for (const [i, record] of records.entries()) {
    assert.equal(indexAtPath(routePath(i)), i);
    assert.equal(fileAtSlot(fileLocation(i).slot), archiveCassetteIndex(i));
    if (record.parent !== undefined) assert.ok(records[record.parent].children.includes(i));
  }
  const algebra = indexOf("AT-021");
  const ortho = indexOf("AT-023");
  assert.deepEqual(ancestors(ortho), [indexOf("AT-005"), algebra, indexOf("AT-029")]);
  assert.ok(records[algebra].children.includes(indexOf("AT-029")));
  assert.equal(routePath(ortho), "knowledge/mathematics/linear-algebra/orthogonality-projection/orthogonality");
  assert.equal(indexAtPath("knowledge/mathematics/linear-algebra/orthogonality"), ortho);
  assert.equal(indexAtPath("/knowledge/computation/algorithms/binary-search/"), indexOf("AT-028"));
  assert.equal(indexAtPath("knowledge/mathematics/absent"), -1);
  assert.ok(records[indexOf("AT-024")].related.some(i => records[i].sectionKey === "research"));
});

test("reject incomplete editions, unsafe body paths, bad IDs and broken or circular relationships", () => {
  invalid(rows => delete rows[0].abstract.en, /缺少 en/);
  invalid(rows => rows.splice(0, 1), /唯一的独立档案/);
  invalid(rows => { rows[1].section = "profile"; }, /唯一的独立档案/);
  invalid(rows => { rows[1].id = rows[0].id; }, /重复编号/);
  invalid(rows => { byId(rows, "AT-023").slug = byId(rows, "AT-024").slug; }, /同级路径重复/);
  invalid(rows => { byId(rows, "AT-023").markdown.zh = "../outside.md"; }, /正文路径无效/);
  invalid(rows => { byId(rows, "AT-023").parentId = "AT-999"; }, /上级节点/);
  invalid(rows => { byId(rows, "AT-023").parentId = "AT-008"; }, /上级节点/);
  invalid(rows => { byId(rows, "AT-009").parentId = "AT-005"; }, /跨分类/);
  invalid(rows => { byId(rows, "AT-005").parentId = "AT-021"; }, /存在循环/);
  invalid(rows => { byId(rows, "AT-023").relatedIds = ["AT-999"]; }, /关联记录/);
});


test("subject identities, empty states and course references preserve one note body", () => {
  assert.equal(subjectArchives.length, 7);
  assert.equal(reservedSubjects.find(subject => subject.id === "business-management").enabled, false);
  assert.deepEqual(subjectArchives.map(subject => subject.fileNumber), Array.from({ length: 7 }, (_, i) => `K–0${i + 1}`));
  const math = indexOf("AT-005");
  assert.deepEqual(collectionStats(math), { entries: 8, notes: 5, collections: 8 });
  for (let id = 52; id <= 68; id++) {
    const record = records[indexOf(`AT-${String(id).padStart(3, "0")}`)];
    assert.equal(record.status, "empty");
    assert.equal(record.children.length, 0);
  }
  assert.deepEqual(collectionStats(indexOf("AT-040")), { entries: 3, notes: 0, collections: 3 });
  assert.deepEqual(collectionStats(indexOf("AT-041")), { entries: 2, notes: 0, collections: 2 });
  const entries = noteEntries("AT-024");
  assert.equal(entries.length, 4);
  assert.equal(new Set(entries.map(index => records[index].markdown)).size, 1);
  assert.equal(new Set(entries.map(index => records[index].entryId)).size, 4);
  const course = courseViews[0];
  assert.ok(columnFiles(1).includes(course.recordIndex));
  assert.equal(records[course.recordIndex].children.length, 4);
  assert.ok(records[course.recordIndex].children.every(index => records[index].noteId));
  assert.equal(resolveNoteEntry("AT-024", "entry-at-051"), indexOf("AT-051"));
  assert.equal(resolveNoteEntry("AT-025", "entry-at-051"), indexOf("AT-025"));
  assert.equal(resolveNoteEntry("orthogonal-projection"), indexOf("AT-025"));
  assert.equal(indexAtPath("knowledge/mathematics/geometry/projections"), indexOf("AT-025"));
  assert.equal(records[indexOf("AT-025")].parent, indexOf("AT-029"));
});

test("typed relations expose prerequisites, applications and symmetric related notes", () => {
  const projection = relationGroups(indexOf("AT-025"));
  assert.ok(projection.find(group => group.type === "prerequisites").entries.includes(indexOf("AT-031")));
  assert.ok(projection.find(group => group.type === "applications").entries.includes(indexOf("AT-024")));
  assert.ok(relationGroups(indexOf("AT-027")).find(group => group.type === "related").entries.includes(indexOf("AT-024")));
  assert.ok(relationGroups(indexOf("AT-024")).find(group => group.type === "related").entries.includes(indexOf("AT-027")));
});

test("validate note identity and relation semantics without rejecting normal related cycles", () => {
  const badHome = structuredClone(content);
  badHome.knowledge.notes.find(note => note.id === "AT-025").homeEntryId = "entry-at-051";
  assert.throws(() => validateContent(badHome), /homeEntryId/);
  const duplicate = structuredClone(content);
  const entry = duplicate.records.find(record => record.id === "AT-038");
  entry.parentId = "AT-029";
  assert.throws(() => validateContent(duplicate), /重复收录/);
  const cycle = structuredClone(content);
  cycle.knowledge.relations.push({ id: "cycle", type: "prerequisite-of", fromNoteId: "AT-024", to: { type: "note", id: "AT-030" } });
  assert.throws(() => validateContent(cycle), /严格前置关系存在循环/);
  const related = structuredClone(content);
  related.knowledge.relations.push({ id: "related-cycle", type: "related", fromNoteId: "AT-028", to: { type: "note", id: "AT-024" } });
  assert.doesNotThrow(() => validateContent(related));
  const privateContent = structuredClone(content);
  privateContent.knowledge.notes[0].visibility = "private";
  assert.throws(() => validateContent(privateContent), /私有内容/);
});
