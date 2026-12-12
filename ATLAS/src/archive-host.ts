export type ArchiveSnapshot = {
  reader?: { index: number; tab: string; top: number };
  dossier?: { index: number; top: number };
  folder?: { index: number; chapter: string; top: number };
  focus?: HTMLElement;
};

export type ArchiveHost = {
  initialUrl: URL;
  active(): boolean;
  write(action: "push" | "replace", state: object, url: URL): void;
  navigate(url: string): void;
  replayOpening(): void;
};

// The wallpaper host and the deterministic reference viewer use the archive alone.
export let archiveHost: ArchiveHost | undefined;
export function attachArchiveHost(host: ArchiveHost) {
  archiveHost = host;
}
