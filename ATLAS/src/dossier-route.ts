import { dossierDocuments, legacyDossierSlug } from "./dossier-data.ts";

export type DossierView = "overview" | "orbit" | "reading";
export type DossierAddress = { view: DossierView; index: number };

export function readDossierRoute(url: URL): DossierAddress | undefined {
  const { searchParams } = url;
  const file = searchParams.get("file")?.toUpperCase();
  const selection = searchParams.get("select")?.toUpperCase();
  const byPath = /^\/profile(?:\/([^/]+))?\/?$/.exec(url.pathname);
  const direct = searchParams.get("dossier") ?? (byPath && (byPath[1] ?? "overview"))
    ?? (file === "AT-001" ? "overview" : legacyDossierSlug(file ?? selection ?? ""));
  const slug = direct === "overview" || direct === "orbit" ? searchParams.get("document") : direct ?? file;
  const index = dossierDocuments.findIndex(document => document.slug === slug || document.id === slug);
  if (index >= 0 && direct !== "overview" && direct !== "orbit") return { view: "reading", index };
  if (direct !== "overview" && direct !== "orbit") return;
  return { view: direct, index: Math.max(0, index) };
}

export function dossierLocation(url: URL, address: DossierAddress) {
  const next = new URL(url);
  const slug = dossierDocuments[address.index].slug;
  if (/^\/profile(?:\/|$)/.test(next.pathname)) next.pathname = "/";
  for (const key of ["scene", "select", "file", "path", "intro", "document"]) next.searchParams.delete(key);
  next.searchParams.set("dossier", address.view === "reading" ? slug : address.view);
  if (address.view !== "reading" && address.index !== 0) next.searchParams.set("document", slug);
  return next;
}
