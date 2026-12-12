import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, extname, resolve } from "node:path";
import type { Plugin } from "vite";
import type { ArchiveSource } from "./src/knowledge-content";
import { dossierSlugs } from "./src/dossier-data";
import { publicMemories } from "./src/memory-content";
import { publicProjects } from "./src/project-content";
import { manuscripts } from "./content/manuscripts/catalog";

const legacyRoot = resolve(import.meta.dirname, "../dist");
const archiveManifest = resolve(import.meta.dirname, "content/archives.json");
const migratedSections = new Set(["research", "chronicle"]);
const legacyDirectories = ["assets", "identity", "exploration", "creation", "evolution", "connection", "folio", "lab", "works"];
const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
};

async function legacyFiles() {
  const sources = new Map([["emergence/index.html", "index.html"]]);
  for (const directory of legacyDirectories) {
    for (const file of await readdir(resolve(legacyRoot, directory), { recursive: true, withFileTypes: true })) {
      if (!file.isFile() || !mime[extname(file.name)]) continue;
      const path = resolve(file.parentPath, file.name).slice(legacyRoot.length + 1);
      sources.set(path, path);
    }
  }
  return sources;
}

async function readLegacy(source: string) {
  const file = await readFile(resolve(legacyRoot, source));
  if (!source.endsWith(".html")) return file;
  const html = file.toString("utf8").replace(/href="(?:\.\.\/)+"/g, 'href="/emergence/"');
  return source === "index.html"
    ? html.replace("<head>", '<head><base href="/">').replaceAll('href="./"', 'href="/emergence/"')
    : html;
}

const publicRoutePaths = () => [
  "archive", "profile", "profile/overview", "profile/orbit",
  ...dossierSlugs.map(slug => `profile/${slug}`),
  "research",
  ...manuscripts.map(note => `research/${note.slug}`),
  ...publicProjects().filter(project => project.publication === "public" && !project.isDemo)
    .map(project => `research/${encodeURIComponent(project.slug)}`),
  "memory",
  ...publicMemories.records.map(record => `memory/${encodeURIComponent(record.id)}`),
];

export function parallelSiteOutput(): Plugin {
  let output: string;
  const removedExports: string[] = [];
  return {
    name: "parallel-site-output",
    apply: "build",
    enforce: "pre",
    configResolved(config) {
      output = resolve(config.root, config.build.outDir);
    },
    async load(id) {
      if (id !== archiveManifest) return;
      const source = JSON.parse(await readFile(archiveManifest, "utf8")) as ArchiveSource;
      for (const record of source.records.filter(record => migratedSections.has(record.section))) {
        for (const language of ["zh", "en"]) removedExports.push(`archives/You-${record.id}.${language}.txt`);
      }
      return JSON.stringify({
        ...source,
        sections: source.sections.filter(section => !migratedSections.has(section.key)),
        records: source.records.filter(record => !migratedSections.has(record.section)),
      });
    },
    async closeBundle() {
      const write = async (target: string, content: Uint8Array | string) => {
        const path = resolve(output, target);
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, content);
      };
      const index = await readFile(resolve(output, "index.html"));
      const legacy = await legacyFiles();
      await Promise.all([
        ...publicRoutePaths().map(path => write(`${path}/index.html`, index)),
        ...Array.from(legacy, async ([destination, source]) => write(destination, await readLegacy(source))),
        ...removedExports.map(path => rm(resolve(output, path), { force: true })),
        write("404.html", `<!doctype html><meta charset="utf-8"><title>页面不存在 · You</title>
<script>if (/^\\/(?:research|memory)(?:\\/|$)/.test(location.pathname)) {
  location.replace("/?spacePath=" + encodeURIComponent(location.pathname + location.search + location.hash));
}</script><h1>页面不存在 · Page not found</h1><p><a href="/">返回首页 · Return home</a></p>`),
      ]);
    },
  };
}

export function legacySitePreview(): Plugin {
  return {
    name: "parallel-site-legacy-preview",
    apply: "serve",
    async configureServer(server) {
      const sources = await legacyFiles();
      server.middlewares.use(async (request, response, next) => {
        if (request.method !== "GET" && request.method !== "HEAD") return next();
        const raw = new URL(request.url ?? "/", "http://localhost").pathname.slice(1);
        const destination = sources.has(raw) ? raw : `${raw.replace(/\/$/, "")}/index.html`;
        const source = sources.get(destination);
        if (!source) return next();
        try {
          const content = await readLegacy(source);
          response.setHeader("Content-Type", mime[extname(source)]);
          response.end(request.method === "HEAD" ? undefined : content);
        } catch (error) {
          next(error);
        }
      });
    },
  };
}
