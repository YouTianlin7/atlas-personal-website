import fs from "node:fs/promises";
import { archiveText, languages, loadContent, readMarkdown } from "./archive-content.mjs";

const { records, sections } = await loadContent();
const byKey = new Map(sections.map(section => [section.key, section]));
const output = new URL("../public/archives/", import.meta.url);
await fs.mkdir(output, { recursive: true });

for (const record of records) {
  for (const language of languages) {
    const file = new URL(`You-${record.id}.${language}.txt`, output);
    const markdown = await readMarkdown(record, language);
    await fs.writeFile(file, archiveText(record, byKey.get(record.section), language, markdown), "utf8");
  }
}
console.log(`Prepared ${records.length} records in ${languages.length} languages.`);
