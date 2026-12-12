import { defineConfig } from "vite";
import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { legacySitePreview, parallelSiteOutput } from "./parallel-site-output";
import { renderArchiveMarkdown } from "./scripts/render-markdown.mjs";

const hasNovecento = ["Normal", "DemiBold", "Bold"].every(weight =>
  existsSync(`public/fonts/novecento/webFonts/NovecentoSansWide${weight}/font.woff2`),
);
export default defineConfig(({ mode }) => ({
  base: mode === "wallpaper" ? "./" : "/",
  define: {
    __RHINE_NOVECENTO__: JSON.stringify(hasNovecento),
  },
  plugins: [{
    name: "archive-markdown",
    enforce: "pre",
    async load(id) {
      if (!id.endsWith(".md?archive")) return;
      const path = id.slice(0, -"?archive".length);
      this.addWatchFile(path);
      const html = await renderArchiveMarkdown(await readFile(path, "utf8"), path);
      return `export default ${JSON.stringify(html)};`;
    },
  }, ...(mode === "wallpaper" ? [{
    name: "wallpaper-host",
    transformIndexHtml(html: string) {
      return { html: html.replace(/\s*<link rel="manifest"[^>]*>/, ""), tags: [{
        tag: "script", children: readFileSync("wallpaper/host.js", "utf8"), injectTo: "head-prepend" as const,
      }] };
    },
  }] : [parallelSiteOutput(), legacySitePreview()])],
}));
