export const spaces = ["archive", "memory", "research"] as const;
export type Space = typeof spaces[number];

const projectAliases = new Map([
  ["AT-009", "geometry-study"],
  ["AT-010", "system-architecture"],
  ["AT-011", "data-analysis"],
  ["AT-012", "lab-notebook"],
]);

const memoryAliases = new Set(["AT-017", "AT-018", "AT-019", "AT-020"]);
const preferences = ["lang", "text", "demo"] as const;

export function spaceUrl(path: string, from: URL): URL {
  const target = new URL(path, from.origin);
  for (const key of preferences) {
    const value = from.searchParams.get(key);
    if (value !== null && !target.searchParams.has(key)) target.searchParams.set(key, value);
  }
  return target;
}

export function projectAlias(id: string) {
  return projectAliases.get(id.toUpperCase());
}

export function memoryAlias(id: string) {
  return memoryAliases.has(id.toUpperCase());
}

export function describeUrl(request: URL): { space: Space; url: URL } {
  if (/^\/research(?:\/|$)/.test(request.pathname)) return { space: "research", url: request };
  if (/^\/memory(?:\/|$)/.test(request.pathname)) return { space: "memory", url: request };

  const id = request.searchParams.get("file") ?? request.searchParams.get("select") ?? "";
  const scene = request.searchParams.get("scene");
  const project = projectAlias(id);
  if (scene === "research" || project) {
    const view = request.searchParams.get("research") === "workbench"
      ? "?view=method" : "";
    const path = project ? `/research/${project}${view}` : "/research";
    return { space: "research", url: spaceUrl(path, request) };
  }
  if (scene === "chronicle" || memoryAlias(id))
    return { space: "memory", url: spaceUrl("/memory", request) };
  return { space: "archive", url: request };
}
