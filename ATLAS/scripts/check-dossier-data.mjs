import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { columnFiles, records } from "../src/data.ts";
import { dossier, dossierDocuments, dossierSlugs, legacyDossierSlug, personalProfile } from "../src/dossier-data.ts";

test("the archive exposes one Profile parent and nine ordered child documents", () => {
  assert.deepEqual(columnFiles(0).map(index => records[index].id), [dossier.id]);
  assert.equal(dossier.kind, "personal-dossier");
  assert.equal(dossierDocuments.length, 9);
  assert.equal(new Set(dossierDocuments.map(document => document.id)).size, 9);
  assert.deepEqual(dossierDocuments.map(document => document.slug), [...dossierSlugs]);
  assert.ok(dossierDocuments.every((document, index) =>
    document.id === `P-${String(index + 1).padStart(3, "0")}` &&
    document.order === index + 1 && document.parentId === dossier.id &&
    document.title && document.summary && document.blocks.length && document.marks.length));
  assert.deepEqual(["at-002", "AT-003", "AT-004"].map(legacyDossierSlug), [
    "education", "research-interests", "biography",
  ]);
  assert.equal(legacyDossierSlug("AT-005"), undefined);
});

test("the nine documents have been entered and dated", () => {
  for (const document of dossierDocuments) {
    assert.equal(document.status, "published", document.slug);
    assert.match(document.updatedAt, /^\d{4}-\d{2}-\d{2}$/, document.slug);
  }
});

test("identity and education contain the owner's confirmed information", () => {
  assert.deepEqual(personalProfile, {
    name: "████",
    affiliation: { zh: "北京大学", en: "Peking University" },
    major: { zh: "████", en: "████" },
    role: { zh: "████", en: "████" },
    enrollmentYear: "████",
  });
  const fieldValues = slug => dossierDocuments.find(document => document.slug === slug).blocks
    .filter(block => block.kind === "fields").flatMap(block => block.entries.map(entry => entry.detail));
  assert.deepEqual(fieldValues("identity"), [
    personalProfile.name, personalProfile.affiliation.en, personalProfile.major.en,
    personalProfile.role.en, String(personalProfile.enrollmentYear),
  ]);
  assert.deepEqual(fieldValues("education"), [
    personalProfile.affiliation.en, personalProfile.major.en,
    personalProfile.role.en, String(personalProfile.enrollmentYear),
  ]);
});

test("dossier lookup includes both editions while the surface gets just one", () => {
  const searchTerms = {
    identity: [personalProfile.name, personalProfile.affiliation.zh, personalProfile.affiliation.en],
    education: [personalProfile.major.zh, personalProfile.major.en, personalProfile.role.zh, personalProfile.role.en, "████"],
  };
  for (const [slug, terms] of Object.entries(searchTerms)) {
    const document = dossierDocuments.find(document => document.slug === slug);
    for (const term of terms) {
      assert.ok(document.searchText.includes(term.toLowerCase()), `${slug} search should include ${term}`);
    }
  }
  const renderEdition = lang => JSON.parse(execFileSync(process.execPath, [
    "--experimental-strip-types", "--input-type=module", "-e", `
      globalThis.window = {};
      globalThis.location = { search: "?lang=${lang}" };
      const { dossier } = await import(${JSON.stringify(new URL("../src/dossier-data.ts", import.meta.url).href)});
      const { documents, ...overview } = dossier;
      console.log(JSON.stringify({ overview, documents: documents.map(({ searchText, ...document }) => document) }));
    `,
  ], { encoding: "utf8" }));
  const english = renderEdition("en");
  const chinese = renderEdition("zh");
  assert.doesNotMatch(JSON.stringify(english).replaceAll(personalProfile.name, ""), /\p{Script=Han}/u);
  assert.match(JSON.stringify(chinese), /个人综合档案/);
  for (const [index, document] of english.documents.entries()) {
    assert.equal(document.id, chinese.documents[index].id);
    assert.equal(document.status, chinese.documents[index].status);
    assert.notEqual(document.title, chinese.documents[index].title);
    assert.deepEqual(document.blocks.map(block => block.kind), chinese.documents[index].blocks.map(block => block.kind));
  }
});
