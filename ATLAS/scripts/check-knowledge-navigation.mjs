import assert from "node:assert/strict";
import { test } from "node:test";
import { KnowledgeNavigation } from "../src/knowledge-navigation.ts";

test("one note remembers different entry positions and tabs", () => {
  const memory = new KnowledgeNavigation();
  memory.rememberReading("math-projection", "projection", "notes", 420);
  memory.rememberReading("math-projection", "projection", "overview", 18);
  memory.rememberReading("course-projection", "projection", "notes", 96);
  assert.equal(memory.readingPosition("math-projection", "projection", "notes"), 420);
  assert.equal(memory.readingPosition("math-projection", "projection", "overview"), 18);
  assert.equal(memory.readingPosition("course-projection", "projection", "notes"), 96);
  assert.equal(memory.readingTab("math-projection", "projection"), "overview");
  assert.equal(memory.readingTab("course-projection", "projection"), "notes");
  assert.equal(memory.readingPosition("new-entry", "projection", "notes"), 0);
  assert.equal(memory.readingPosition("math-projection", "different-note", "notes"), 0);
});

test("relation sources preserve complete addresses without replacing sibling context", () => {
  const memory = new KnowledgeNavigation();
  const source = { address: { view: "detail", index: 7, collection: 2 }, entryId: "course-projection", noteId: "projection", tab: "notes", scrollTop: 612, focusedControlId: "application" };
  memory.pushRelationSource(source);
  source.address.index = 88;
  memory.pushRelationSource({ address: { view: "detail", index: 12, collection: 9 }, entryId: "stats-ols", noteId: "ols", tab: "notes", scrollTop: 190 });
  memory.rememberReading("stats-next", "regression", "notes", 90);
  assert.equal(memory.relationSourceCount, 2);
  assert.deepEqual(memory.popRelationSource().address, { view: "detail", index: 12, collection: 9 });
  const returned = memory.popRelationSource();
  assert.deepEqual(returned.address, { view: "detail", index: 7, collection: 2 });
  assert.equal(returned.scrollTop, 612);
  assert.equal(returned.focusedControlId, "application");
  assert.equal(memory.relationSourceCount, 0);
  assert.equal(memory.popRelationSource(), undefined);
  assert.equal(memory.readingPosition("stats-next", "regression", "notes"), 90);
});

test("subject and course windows are independent and snapshots cannot be mutated externally", () => {
  const memory = new KnowledgeNavigation();
  const position = { selectedEntryId: "projection", windowStart: 14, focusedControlId: "read" };
  memory.rememberCollection("subject", "linear-algebra", position);
  memory.rememberCollection("course", "linear-algebra", { selectedEntryId: "inner-product", windowStart: 0 });
  position.windowStart = 99;
  const restored = memory.collectionPosition("subject", "linear-algebra");
  assert.equal(restored.windowStart, 14);
  restored.windowStart = 77;
  assert.equal(memory.collectionPosition("subject", "linear-algebra").windowStart, 14);
  assert.equal(memory.collectionPosition("course", "linear-algebra").windowStart, 0);
});

test("latest intent wins after rapid navigation and cancellation", () => {
  const memory = new KnowledgeNavigation();
  const requests = Array.from({ length: 20 }, () => memory.beginTransition());
  for (const token of requests.slice(0, -1)) assert.equal(memory.isCurrentTransition(token), false);
  assert.equal(memory.isCurrentTransition(requests.at(-1)), true);
  const back = memory.beginTransition();
  assert.equal(memory.isCurrentTransition(requests.at(-1)), false);
  assert.equal(memory.isCurrentTransition(back), true);
});

test("bounded memory evicts oldest contexts and tolerates invalid offsets", () => {
  const memory = new KnowledgeNavigation(2, 2);
  for (const index of [1, 2, 3]) {
    memory.rememberReading(`entry-${index}`, "note", "notes", index * 10);
    memory.rememberCollection("subject", `collection-${index}`, { selectedEntryId: null, windowStart: index });
    memory.pushRelationSource({ address: { view: "detail", index }, entryId: `source-${index}`, noteId: "source", tab: "notes", scrollTop: index });
  }
  assert.equal(memory.readingPosition("entry-1", "note", "notes"), 0);
  assert.equal(memory.collectionPosition("subject", "collection-1"), undefined);
  assert.equal(memory.relationSourceCount, 2);
  assert.equal(memory.popRelationSource().address.index, 3);
  assert.equal(memory.popRelationSource().address.index, 2);
  memory.rememberReading("clean", "note", "notes", NaN);
  assert.equal(memory.readingPosition("clean", "note", "notes"), 0);
  memory.rememberReading("clean", "note", "notes", -10);
  assert.equal(memory.readingPosition("clean", "note", "notes"), 0);
  assert.throws(() => new KnowledgeNavigation(0), RangeError);
});
