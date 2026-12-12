import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkMath from "remark-math";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeKatex from "rehype-katex";
import rehypeStringify from "rehype-stringify";

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkMath)
  .use(remarkRehype)
  .use(rehypeKatex, { trust: false, maxExpand: 500, maxSize: 12 })
  .use(rehypeStringify);

export async function renderArchiveMarkdown(source, path) {
  const file = await processor.process({ value: source, path });
  if (file.messages.length) {
    throw new Error(file.messages.map(message => message.toString()).join("\n"));
  }
  return String(file);
}
