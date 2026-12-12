import "katex/dist/katex.min.css";

const documents = import.meta.glob<string>("../content/{en,zh}/**/*.md", {
  query: "?archive",
  import: "default",
});

export function archiveMarkdown(path?: string) {
  return path ? documents[`../content/${path}`]?.() : undefined;
}
