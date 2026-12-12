import { InputManager, archiveShortcut } from "./input-manager";
import { lang, t, changeLanguage } from "./locale";
import { archiveHost, type ArchiveSnapshot } from "./archive-host";
import { memoryAlias, projectAlias, spaceUrl } from "./site-route";
import { InspectionOverlay } from "./inspection-overlay";
import { DocumentDecryption } from "./document-decryption";
import "./document-decryption.css";
import "./decryption.css";
import { escapeHtml } from "./html";
import {
  normalizeQuality,
  qualityPresets,
  type QualityPreset,
  type RenderQuality,
} from "./render-quality";
import { qualityMarkup, syncQualityUI } from "./quality-settings";
import { superPerformanceQuality, wallpaperQuality } from "./wallpaper-quality";
import "@kitlangton/rolling-number/styles.css";
import "./style.css";
import "./quality-settings.css";
import "./responsive.css";
import "./atlas.css";
import "./atlas-intro.css";
import { introDuration, introFlight, introPaper, paintIntro, sceneEntry, signatureTime } from "./you-intro";
import "./reader.css";
import "./knowledge.css";
import { KnowledgeNavigation } from "./knowledge-navigation";
import { MotionProfile } from "./motion-profile";
import { courseAt, knowledgeMetadata, knowledgeIndexMarkup, knowledgeSubject, readerSiblings, readerNavigation, knowledgeRelations } from "./knowledge-ui";
import { shell } from "./atlas-shell";
import { archiveLocation, readArchiveRoute, type ArchiveAddress, type ArchiveView } from "./archive-route";
import { archiveMarkdown } from "./reader-markdown";
import { viewportLayout } from "./viewport-layout";
import { assetUrl } from "./asset-url";
import {
  createRollingNumber,
  createRollingText,
} from "@kitlangton/rolling-number";
import { ArchiveScene } from "./scene";
import type { ArchiveStroke } from "./archive-strokes";
import { ModelViewer } from "./model-viewer";
import { SceneManager } from "./scene-manager";
import { SpatialRenderer } from "./spatial-renderer";
import { DossierScene } from "./dossier-scene";
import { DossierUI } from "./dossier-ui";
import { ArchiveFolder } from "./archive-folder";
import { FolderScene } from "./folder-scene";
import { folderChapters, folderForRecord, folderLocation, folderView, readFolderAddress, type FolderAddress } from "./archive-folder-content";
import { archiveCassetteIndex } from "./data";
import "./archive-folder-host.css";
import { dossier, dossierDocuments } from "./dossier-data";
import { dossierLocation, readDossierRoute, type DossierAddress } from "./dossier-route";
import { DossierMotion } from "./dossier-motion";
import { dossierTravelMs } from "./dossier-kinematics";
import { bindDossierPointer } from "./dossier-input";
import { ResearchScene } from "./research-scene";
import { ResearchUI } from "./research-ui";
import { researchProjects, type ResearchState } from "./research-data";
import { ContentTransition, SurfaceTransition } from "./ui-transitions";
import { ArchiveUnfold, type ArchiveUnfoldOrigin } from "./archive-unfold";
import "./archive-unfold.css";
import { wrap, type ArchiveNavigation } from "./archive-loop";
import {
  records,
  categories,
  archiveColumns,
  archiveLaneForSection,
  archiveSections,
  ancestors,
  columnFiles,
  defaultArchiveFile,
  fileLocation,
  routePath,
} from "./data";
import { TerminalAudio } from "./audio";
import { audioSettingsMarkup } from "./audio-settings";
import {
  createMotionPreferences,
  fullMotion,
  motionEnabled,
  motionPresetFor,
  motionSettingsMarkup,
  reducedMotion,
  type MotionKey,
  type MotionPreset,
  type StoredMotion,
} from "./motion-preferences";
import { StartupGate } from "./startup";
import {
  isWallpaper,
  wallpaperHost,
  wallpaperFrame,
  type WallpaperProperties,
} from "./wallpaper";
import "./startup.css";
import "./wallpaper.css";
import { Workbench } from "./workbench";
let workbench: Workbench | undefined;
import { ArchivePlayground } from "./archive-playground";
import { paintTheme } from "./theme-ui";
let playground: ArchivePlayground | undefined;
import { WallpaperEffects } from "./wallpaper-effects";
import { WallpaperBackground } from "./wallpaper-background";
import { enableGamepad } from "./gamepad";
let wallpaperEffects: WallpaperEffects | undefined;

const $ = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;

document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
if (!archiveHost) document.title = t("You · 个人档案馆", "You · Personal archive");
document.querySelector('meta[name="description"]')?.setAttribute("content", t("在三维档案馆中翻阅笔记、研究与观察。", "Browse notes, studies and observations in a spatial personal archive."));
$("#stage").innerHTML = shell;
const archiveUnfold = archiveHost ? new ArchiveUnfold($("#stage"), $("#detail-content")) : undefined;
let unfoldedIndex: number | undefined;
let originalSlotViewport: { width: number; height: number } | undefined;
let finishUnfoldClose = false;
const dossierRoot = document.createElement("section");
dossierRoot.id = "dossier-root";
dossierRoot.hidden = true;
$("#stage").append(dossierRoot);
const dossierUI = new DossierUI(dossierRoot, notify);
const folderRoot = document.createElement("section");
folderRoot.id = "archive-folder";
folderRoot.hidden = true;
$("#stage").append(folderRoot);
const archiveFolder = new ArchiveFolder(folderRoot, { select: selectFolderChapter, back: returnFromFolder });
const researchRoot = document.createElement("section");
researchRoot.id = "research-root";
researchRoot.hidden = true;
$("#stage").append(researchRoot);
const researchUI = new ResearchUI(researchRoot, {
  select: chooseResearchProject,
  action: researchAction,
  parameter: value => {
    researchState.parameter = Math.min(100, Math.max(5, Math.round(value)));
    syncResearch();
  },
  module: index => {
    researchState.module = Math.min(4, Math.max(0, index));
    researchState.expanded = true;
    researchState.sampleStep = -1;
    syncResearch();
  },
});

type Mode = "boot" | "archive" | "detail";
let mode: Mode = "boot",
  selected = 0,
  bootStart = 0,
  lastStep = "",
  ready = false;
let replayingIntro = false;
let introTargeted = false;
let collection: number | undefined;
const collectionMemory = new Map<number, number>();
const knowledgeMemory = new KnowledgeNavigation();
const directoryMemory = new Map<number, { open: boolean; scroll: number }>();
let renderedDirectory: number | undefined;
let directoryRevealFrame = 0;
function queueDirectoryReveal() {
  cancelAnimationFrame(directoryRevealFrame);
  directoryRevealFrame = requestAnimationFrame(() => {
    const panel = document.querySelector<HTMLElement>(".knowledge-directory > div");
    const row = panel?.querySelector<HTMLElement>(`[data-knowledge-entry="${selected}"]`);
    if (!panel || !row || !panel.clientHeight) return;
    const panelRect = panel.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    const scale = panelRect.height / panel.clientHeight || 1;
    if (rowRect.top < panelRect.top) panel.scrollTop -= (panelRect.top - rowRect.top) / scale;
    else if (rowRect.bottom > panelRect.bottom) panel.scrollTop += (rowRect.bottom - panelRect.bottom) / scale;
  });
}
let restoringReader = false;
let renderedReaderIndex = -1;
let hostedReader: ArchiveSnapshot["reader"];
const motionProfile = import.meta.env.DEV ? new MotionProfile() : undefined;
function publishMotionProfile() {
  if (motionProfile) $("#three-scene").dataset.motionProfile = JSON.stringify(motionProfile.snapshot());
}
function profileArchiveMotion(interaction: string) {
  if (!motionProfile || document.hidden) return;
  motionProfile.start(interaction, performance.now());
  publishMotionProfile();
}
if (import.meta.env.DEV) document.addEventListener("visibilitychange", () => {
  if (document.hidden && motionProfile?.cancelHidden()) publishMotionProfile();
});
function rememberReader() {
  const r = records[selected];
  if (mode === "detail" && !restoringReader && renderedReaderIndex === selected)
    knowledgeMemory.rememberReading(r.entryId ?? r.id, r.noteId ?? r.id, activeTab, $("#detail-content").scrollTop);
}
function restoreReaderPosition() {
  const r = records[selected];
  $("#detail-content").scrollTop = knowledgeMemory.readingPosition(r.entryId ?? r.id, r.noteId ?? r.id, activeTab);
  if (hostedReader?.index === selected && hostedReader.tab === activeTab) {
    $("#detail-content").scrollTop = hostedReader.top;
    hostedReader = undefined;
  }
  restoringReader = false;
}
const knowledgeLane = archiveLaneForSection("knowledge");
let passage: { address: ArchiveAddress; direction: "in" | "out"; cover: number; revealing: boolean; last: number } | undefined;
let modal: "search" | "saved" | "settings" | null = null,
  searchQuery = "",
  filter = categories[0];
let activeTab = "overview";
const initialUrl = archiveHost?.initialUrl ?? new URL(location.href);
const params = initialUrl.searchParams;
const shortcutReplay = params.get("intro") === "replay";
const initialRoute = readArchiveRoute(params);
const initialDossier = readDossierRoute(initialUrl);
const initialFolder = !initialDossier ? readFolderAddress(initialUrl, initialRoute) : undefined;
let hostedRequest: { url: URL; snapshot?: ArchiveSnapshot } | undefined;
let archiveActive = archiveHost?.active() ?? true;
let reconstruction: AbortSignal | undefined;
const browseHistory = !isWallpaper && !["freeze", "time", "review"].some(key => params.has(key));
let routeTimer: ReturnType<typeof setTimeout>;
let returningFromRecord = false;
$("#language").addEventListener("change", (event) => {
  const language = (event.currentTarget as HTMLSelectElement).value;
  if (language === "en" || language === "zh") {
    const url = new URL(location.href);
    changeLanguage(language, folderAddress ? folderLocation(url, folderAddress) : dossierAddress ? dossierLocation(url, dossierAddress)
      : archiveLocation(url, mode === "detail" ? "detail" : "archive", selected, collection));
  }
});
const reviewParams = import.meta.env.DEV ? params : new URLSearchParams();
let frozenTime = reviewParams.get("freeze") === "1"
  ? Math.max(0, Math.min(introDuration, Number(reviewParams.get("time")) || 0))
  : null;
let toastTimer: ReturnType<typeof setTimeout>;
let previousFocus: HTMLElement | null = null;
const detailTransition = new SurfaceTransition(
  $("#detail-ui"),
  undefined,
  180,
  180,
);
const tabTransition = new ContentTransition();
let modalTransition: SurfaceTransition | undefined;
let modalClosing = false;
let modalSiblings: { node: HTMLElement; inert: boolean }[] = [];
let pendingDetailFocus = false;
let bookmarkFeedback: Animation | undefined;
function readLocal<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}
const saved = new Set<string>(readLocal<string[]>("atlas-saved", []));
const storedPrefs = readLocal<
  Partial<{
    sound: boolean;
    music: boolean;
    soundVolume: number;
    musicVolume: number;
    reduced: boolean;
    quality: boolean;
    rendering: RenderQuality;
    superPerformance: boolean;
    colorTheme: "light" | "dark";
    motion: StoredMotion;
    motionPreset: MotionPreset;
  }>
>("atlas-settings", {});
const initialMotion = createMotionPreferences(
  storedPrefs.motion,
  storedPrefs.reduced ??
    (storedPrefs.motion === undefined
      ? matchMedia("(prefers-reduced-motion: reduce)").matches
      : undefined),
);
const initialMotionPreset = motionPresetFor(initialMotion);
const prefs = {
  sound: storedPrefs.sound ?? false,
  music: false,
  soundVolume: storedPrefs.soundVolume ?? 0.55,
  musicVolume: storedPrefs.musicVolume ?? 0.5,
  motion: initialMotion,
  motionPreset: initialMotionPreset,
  quality: storedPrefs.quality ?? true,
  superPerformance: storedPrefs.superPerformance ?? false,
  rendering: normalizeQuality(
    storedPrefs.rendering,
    storedPrefs.quality !== false,
  ),
  // The host can still control its standalone wallpaper. Web settings are light-only.
  colorTheme: isWallpaper && storedPrefs.colorTheme === "dark" ? "dark" : "light",
};
const motionActive = (key: MotionKey) => motionEnabled(prefs.motion, key);
const motionIsReduced = () =>
  Object.values(prefs.motion).every((value) => !value);
paintTheme(prefs.colorTheme === "dark" ? 1 : 0);
const rollingMotion = {
  duration: 460,
  motionBlur: true,
  animated: motionActive("rollingNumbers"),
};
const numberOptions = {
  ...rollingMotion,
  locales: "en-US",
  format: { minimumIntegerDigits: 2, useGrouping: false },
};
const fileCounter = createRollingNumber($("#selected-number"), {
  ...numberOptions,
  value: 1,
});
const codeOptions = {
  ...numberOptions,
  format: { minimumIntegerDigits: 3, useGrouping: false },
  value: 1,
};
const textOptions = {
  ...rollingMotion,
  animated: motionActive("rollingText"),
  transition: "direct" as const,
  stagger: "none" as const,
};
const hoverTitle = createRollingText($("#hover-title"), {
  ...textOptions,
  text: "",
});
const rollingTitles = [hoverTitle];
const selectedCode = createRollingNumber($("#selected-code"), codeOptions);
const hoverCode = createRollingNumber($("#hover-code"), codeOptions);
const audio = new TerminalAudio();
let musicSuppressed = false;
function configureAudio() {
  audio.configure({ ...prefs, music: prefs.music && !musicSuppressed });
}
configureAudio();
if (!archiveActive) audio.setHostPaused(true);
const reviewEntry =
  reviewParams.has("scene") ||
  reviewParams.has("time") ||
  reviewParams.get("review") === "1";
let started = false;
const loading = $("#loading");
if (shortcutReplay) loading.querySelector("span")!.textContent = t("正在重播开场…", "Replaying the opening…");
// The entry screen uses the actual viewport, including portrait phones; the
// reference animation still uses its calibrated 1920 x 1080 stage.
$("#viewport").append(loading);
$("#stage").inert = true;
const entry =
  !isWallpaper && !reviewEntry && !shortcutReplay && !initialDossier && !initialRoute.selectedFile && !params.has("scene") && !params.has("text") && prefs.sound
    ? new StartupGate({
        root: loading,
        unlock: () => audio.unlock(),
        cancel: () => audio.cancelEntry(),
        start: (silent) => completeStartup(silent),
      })
    : undefined;
if (entry) {
  audio.holdForEntry();
  if (prefs.music)
    void audio.prepareMusic().catch(() => {
      /* Entry offers retry. */
    });
}
let audioPreview = false,
  audioPreviewRequest = 0;
let scene: ArchiveScene | undefined;
let threeState: "on" | "closing" | "off" | "loading" = "on";
let resumeCell: { lane: number; row: number } | undefined;
let resumeSelection = -1;
let viewer: ModelViewer | undefined;
let graphics: SpatialRenderer | undefined;
let dossierScene: DossierScene | undefined;
let dossierAddress: DossierAddress | undefined;
let folderAddress: FolderAddress | undefined;
let folderLift: FolderScene | undefined;
type FolderTrip = {
  progress: number;
  speed: number;
  opening: number;
  reading: number;
  pages: number;
  clock: number;
  chapter?: string;
  target?: ArchiveAddress;
};
let folderTrip: FolderTrip | undefined;
const folderOpeningMs = 1480;
const folderReadingMs = 760;
let folderRevision = 0;
let folderClosing = false;
const folderReadingPositions = new Map<string, number>();
let researchScene: ResearchScene | undefined;
let researchActive = false;
let researchFailed = false;
const researchState: ResearchState = {
  selected: 0, view: params.get("research") === "workbench" ? "workbench" : "gallery",
  expanded: false, module: 0, sampleStep: -1, parameter: 10, compare: false,
  reduced: motionIsReduced(), dark: prefs.colorTheme === "dark",
};
const dossierMotion = new DossierMotion(dossierDocuments.length);
const dossierIndex = records.findIndex(record => record.id === dossier.id);
let dossierMotionTime = 0;
let dossierCanReturnAnimated = false;
let dossierTransfer: {
  destination: { dossier: DossierAddress } | { archive: ArchiveAddress };
  progress: number;
  speed: number;
  clock: number;
} | undefined;
const spatial = new SceneManager<{ archive: ArchiveScene; viewer: ModelViewer; dossier: DossierScene; folderLift: FolderScene; research: ResearchScene }>({
  archive: () => new ArchiveScene($("#three-scene"), undefined, false, "atlas", graphics ??= new SpatialRenderer()),
  dossier: () => new DossierScene(dossierUI.canvasHost, graphics!, dossierDocuments, dossierUI.readingSurface),
  folderLift: () => new FolderScene($("#three-scene"), graphics!),
  research: () => new ResearchScene(researchUI.canvasHost, graphics!, index => {
    if (!modal && researchActive) chooseResearchProject(index);
  }, index => {
    if (modal || !researchActive || researchState.view !== "workbench") return;
    researchState.module = index;
    researchState.sampleStep = -1;
    syncResearch();
  }),
  viewer: () => new ModelViewer(
    $("#stage"),
    graphics!,
    closeViewer,
    (sound) => audio.play(sound === "tick" ? "ui-tick" : sound),
  ),
});
let frameRequest = 0;
let shuttingDown = false;

function closeViewer() {
  spatial.release("viewer");
  viewer = undefined;
  if (!scene || shuttingDown) return;
  spatial.activate("archive");
  scene.update(performance.now() / 1000);
  audio.setScene(mode);
  audio.play("page-close");
}
const accessLog: { id: string; time: string }[] = [];
const columnMemory = archiveColumns.map((_, lane) => defaultArchiveFile(lane));
let lastKnowledgeLane = knowledgeLane;
function recordAccess() {
  accessLog.unshift({
    id: records[selected].id,
    time: new Date().toLocaleTimeString("en-GB"),
  });
}
function saveAudioPrefs() {
  try {
    localStorage.setItem("atlas-settings", JSON.stringify(prefs));
  } catch {}
  configureAudio();
}
function superPerformanceEnabled() {
  return isWallpaper
    ? wallpaperHost()?.properties.superperformance?.value === true
    : prefs.superPerformance;
}
function effectiveRenderQuality() {
  return superPerformanceEnabled() ? superPerformanceQuality : prefs.rendering;
}
function savePrefs() {
  saveAudioPrefs();
  if (!motionActive("rollingText"))
    rollingTitles.forEach((title) => title.finish());
  if (!motionActive("rollingNumbers"))
    [fileCounter, selectedCode, hoverCode].forEach((counter) =>
      counter.finish(),
    );
  if (!motionActive("surfaceTransitions")) {
    detailTransition.finish();
    modalTransition?.finish();
    tabTransition.finish();
    bookmarkFeedback?.cancel();
  }
  scene?.setMotion(prefs.motion);
  scene?.setTheme(
    prefs.colorTheme === "dark",
    !motionActive("surfaceTransitions") || !started,
  );
  scene?.setSuperPerformance(superPerformanceEnabled());
  viewer?.setSuperPerformance(superPerformanceEnabled());
  scene?.setQuality(effectiveRenderQuality());
  viewer?.setQuality(effectiveRenderQuality());
  dossierScene?.setQuality(effectiveRenderQuality());
  folderLift?.setQuality(effectiveRenderQuality());
  syncResearch();
  viewer?.setMotion(prefs.motion);
  syncQualityUI(prefs.rendering);
  updateQualitySummary();
  fileCounter.update({
    animated: motionActive("rollingNumbers") && mode === "archive",
  });
  rollingTitles.forEach((title) =>
    title.update({
      animated: motionActive("rollingText") && mode === "archive",
    }),
  );
  selectedCode.update({
    animated: motionActive("rollingNumbers") && mode === "archive",
  });
  hoverCode.update({
    animated: motionActive("rollingNumbers") && mode === "archive",
  });
  $("#stage").classList.toggle("reduce-motion", motionIsReduced());
  $("#stage").classList.toggle(
    "reduce-surfaces",
    !motionActive("surfaceTransitions"),
  );
  workbench?.setMotion(prefs.motion);
  syncWallpaperBackground();
}
let previousLayout = "";
function fit() {
  if (!archiveActive) return;
  const stage = $("#stage");
  const viewport = $("#viewport");
  const coarse = matchMedia("(pointer: coarse)").matches;
  const reference =
    reviewParams.has("time") || reviewParams.get("review") === "1";
  const { width, height, scale, kind } = viewportLayout(
          viewport.clientWidth,
          viewport.clientHeight,
          coarse,
          mode === "boot" && reference,
        );
  stage.style.width = `${width}px`;
  stage.style.height = `${height}px`;
  stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
  stage.dataset.layout = kind;
  stage.dataset.touch = String(coarse);
  viewport.dataset.mobileBoot = String(
    mode === "boot" && (coarse || viewport.clientWidth < 1100),
  );
  stage.style.setProperty("--stage-scale", String(scale));
  stage.style.setProperty("--opening-width", `${width}px`);
  stage.style.setProperty("--opening-height", `${height}px`);
  stage.style.setProperty(
    "--opening-scan-scale",
    String(Math.min(1, width / 1920)),
  );
  stage.dataset.openingPortrait = String(width < height);
  // The software keyboard resizes dialogs without recomposing the 3D scene.
  const visible = window.visualViewport;
  const stageTop = (viewport.clientHeight - height * scale) / 2;
  stage.style.setProperty(
    "--modal-top",
    `${Math.max(0, (visible?.offsetTop ?? 0) - stageTop) / scale}px`,
  );
  stage.style.setProperty(
    "--modal-height",
    `${Math.min(height, (visible?.height ?? viewport.clientHeight) / scale)}px`,
  );
  $("#viewport").style.setProperty("--scale", String(scale));
  const marks = document.querySelector("#inspection-marks");
  marks?.setAttribute("viewBox", `0 0 ${width} ${height}`);
  const layoutKey = JSON.stringify([
    width,
    height,
    scale,
    kind,
    devicePixelRatio,
  ]);
  if (layoutKey !== previousLayout) {
    previousLayout = layoutKey;
    scene?.resize();
    viewer?.resize();
    dossierScene?.resize();
    folderLift?.resize();
    researchScene?.resize();
    queueDirectoryReveal();
  }
  updateQualitySummary();
  // Re-measure line covers and tab underline after wrapping changes.
  requestAnimationFrame(() => {
    documentDecryption.refresh();
    const tab = document.querySelector<HTMLElement>(
      ".detail-tabs button.active",
    );
    const indicator = document.querySelector<HTMLElement>(".tab-indicator");
    if (tab && indicator)
      indicator.style.transform = `translateX(${tab.offsetLeft}px) scaleX(${tab.offsetWidth})`;
  });
}
window.addEventListener("resize", fit);
window.visualViewport?.addEventListener("resize", fit);
window.visualViewport?.addEventListener("scroll", fit);
matchMedia("(pointer: coarse)").addEventListener("change", fit);
fit();

function visibleFiles() {
  return collection === undefined ? columnFiles(fileLocation(selected).lane) : records[collection].children;
}

function getArchiveAddress(view: ArchiveView = "archive"): ArchiveAddress {
  return { view, index: selected, collection };
}

function addressHref(address: ArchiveAddress) {
  const project = archiveHost && projectAlias(records[address.index].id);
  if (project) {
    const url = spaceUrl(`/research/${project}`, new URL(location.href));
    return escapeHtml(url.pathname + url.search);
  }
  const url = archiveLocation(new URL(location.href), address.view, address.index, address.collection);
  return escapeHtml(url.search);
}

function collectionAddress(index: number | undefined, selection?: number): ArchiveAddress {
  const lane = records[selected].sectionKey === "knowledge" ? fileLocation(selected).lane : lastKnowledgeLane;
  const files = index === undefined ? columnFiles(lane) : records[index].children;
  const preferred = selection ?? (index === undefined ? columnMemory[lane] : collectionMemory.get(index));
  return { view: "archive", collection: index, index: preferred !== undefined && files.includes(preferred) ? preferred : (files[0] ?? index ?? defaultArchiveFile(lane)) };
}

function renderArchivePath() {
  const path = $("#archive-path");
  if (collection === undefined) {
    path.replaceChildren();
    return;
  }
  const links = ancestors(collection).map(index =>
    `<a data-collection="${index}" href="${addressHref(collectionAddress(index))}">${escapeHtml(records[index].title)}</a>`);
  links.unshift(`<a data-collection="hub" href="${addressHref(collectionAddress(undefined))}">${t("知识库", "Knowledge")}</a>`);
  path.innerHTML = `${links.join("")}<span aria-current="page">${escapeHtml(records[collection].title)}</span>`;
  path.scrollLeft = path.scrollWidth;
}

function changeCollection(next?: number) {
  if (next === collection) return;
  collection = next;
  const stage = $("#stage");
  if (next === undefined) delete stage.dataset.collection;
  else stage.dataset.collection = records[next].slug;
  scene?.setCollection(next === undefined ? undefined : records[next].children, next);
  renderArchivePath();
}

function syncResearch() {
  const project = researchProjects.findIndex(project => project.id === records[selected].id);
  const visible = mode === "archive" && project >= 0 && !folderAddress && !dossierAddress && !dossierTransfer && !workbench?.enabled;
  if (!visible) {
    if (researchActive) {
      researchActive = false;
      researchRoot.hidden = true;
      delete $("#stage").dataset.research;
      if (spatial.active === "research" && scene) spatial.activate("archive");
      $("#archive-ui").inert = mode !== "archive" || Boolean(modal) || Boolean(folderAddress || dossierAddress || dossierTransfer);
      $("#archive-ui").setAttribute("aria-hidden", String($("#archive-ui").inert));
    }
    return;
  }
  researchActive = true;
  researchState.selected = project;
  researchState.reduced = motionIsReduced();
  researchState.dark = prefs.colorTheme === "dark";
  researchRoot.hidden = false;
  researchRoot.inert = Boolean(modal);
  $("#stage").dataset.research = researchState.view;
  $("#archive-ui").inert = true;
  $("#archive-ui").setAttribute("aria-hidden", "true");
  researchUI.setState(researchState);
  if (scene && graphics && !researchFailed && !viewer) {
    try {
      researchScene = spatial.activate("research");
      researchScene.setState(researchState);
    } catch (error) {
      researchFailed = true;
      spatial.release("research");
      researchScene = undefined;
      if (scene) spatial.activate("archive");
      console.error("Could not activate research gallery", error);
    }
  }
  researchUI.setFallback(!researchScene);
}

function chooseResearchProject(index: number) {
  if (!Number.isInteger(index) || !researchProjects[index] || modal || !ready) return;
  const target = records.findIndex(record => record.id === researchProjects[index].id);
  if (target < 0) return;
  const leavingWorkbench = researchState.view === "workbench";
  if (leavingWorkbench) writeRoute("replace");
  researchState.view = "gallery";
  researchState.expanded = false;
  researchState.sampleStep = -1;
  researchState.module = 0;
  select(target, undefined, "none");
  // Keep the address current before another action (notably a language change).
  // Leaving a workbench preserves its history entry and chosen exhibit.
  writeRoute(leavingWorkbench ? "push" : "replace");
}

function researchAction(action: string) {
  if (!researchActive || modal || !ready) return;
  if (action === "back" && researchState.view === "gallery") {
    researchState.view = "gallery";
    goToLane(0);
    return;
  }
  if (action === "open-workbench" || action === "back") {
    writeRoute("replace");
    researchState.view = action === "open-workbench" ? "workbench" : "gallery";
    if (action === "back") {
      researchState.expanded = false;
      researchState.sampleStep = -1;
    }
    syncResearch();
    writeRoute("push");
    audio.play(action === "back" ? "back" : "open");
    researchRoot.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    return;
  }
  if (action === "read-record") { openFile(); return; }
  if (action === "toggle-structure") {
    researchState.expanded = !researchState.expanded;
    researchState.sampleStep = -1;
  }
  if (action === "sample-next") {
    researchState.expanded = true;
    researchState.sampleStep = (researchState.sampleStep + 1) % 5;
    researchState.module = researchState.sampleStep;
  }
  if (action === "sample-reset") { researchState.sampleStep = -1; researchState.module = 0; }
  if (action === "toggle-compare") researchState.compare = !researchState.compare;
  syncResearch();
  audio.play("ui-tick");
}

function usesArchiveUnfold(index: number) {
  const record = records[index];
  return Boolean(archiveUnfold && record?.kind === "document"
    && (record.sectionKey === "knowledge" || record.sectionKey === "observatory"));
}

function archiveSource(index: number): ArchiveUnfoldOrigin | undefined {
  const stage = $("#stage");
  const frame = stage.getBoundingClientRect();
  if (!frame.width || !frame.height) return;
  const face = scene?.projectArchiveFace(index);
  if (face) {
    const xs = face.map(point => point[0] / stage.clientWidth);
    const ys = face.map(point => point[1] / stage.clientHeight);
    const x = Math.min(...xs), y = Math.min(...ys);
    const width = Math.max(...xs) - x, height = Math.max(...ys) - y;
    if (Number.isFinite(width + height) && width > .015 && height > .015 &&
        x + width > 0 && x < 1 && y + height > 0 && y < 1) {
      const outline = xs.map((point, corner) => ({ x: (point - x) / width, y: (ys[corner] - y) / height }));
      return { x, y, width, height, outline };
    }
  }
  const entry = stage.querySelector<HTMLElement>(`[data-knowledge-entry="${index}"]`) ??
    (index === selected ? $(".read-file") : undefined);
  const box = entry?.getBoundingClientRect();
  if (!box?.width || !box.height) return;
  return { x: (box.left - frame.left) / frame.width, y: (box.top - frame.top) / frame.height,
    width: box.width / frame.width, height: box.height / frame.height };
}

function setMode(next: Mode, immediate = false, origin?: ArchiveUnfoldOrigin) {
  if (workbench?.enabled && next === "detail") next = "archive";
  const previousMode = mode;
  if (previousMode === "detail" && next !== "detail") rememberReader();
  const unfold = next === "detail" && usesArchiveUnfold(selected);
  const lessMotion = immediate || !motionActive("detailTransition") || !motionActive("surfaceTransitions");
  if (!unfold && archiveUnfold?.active) {
    const stage = $("#stage");
    const sameViewport = originalSlotViewport?.width === stage.clientWidth && originalSlotViewport.height === stage.clientHeight;
    const returnOrigin = !sameViewport && unfoldedIndex !== undefined ? archiveSource(unfoldedIndex) : undefined;
    archiveUnfold.setOpen(false, lessMotion || next !== "archive", returnOrigin);
  }
  finishUnfoldClose = !unfold && next === "archive" && archiveUnfold?.active === true;
  rollingTitles.forEach((title) =>
    title.update({
      animated: motionActive("rollingText") && next === "archive",
    }),
  );
  if (next !== "archive") {
    rollingTitles.forEach((title) => title.finish());
    hoverCode.finish();
    $("#hover-label").hidden = true;
  }
  mode = next;
  syncWallpaperBackground();
  audio.setScene(next);
  if (next !== "boot" && audioPreview) {
    audioPreview = false;
    audioPreviewRequest++;
    configureAudio();
  }
  $("#stage").dataset.mode = next;
  workbench?.syncVisibility();
  if (previousMode !== next) fit();
  $("#boot").inert = next !== "boot";
  $("#boot").setAttribute("aria-hidden", String(next !== "boot"));
  $("#archive-ui").inert =
    next !== "archive" || Boolean(modal) || Boolean(workbench?.enabled) || Boolean(passage) || Boolean(folderAddress || dossierAddress || dossierTransfer);
  $("#archive-ui").setAttribute(
    "aria-hidden",
    String(next !== "archive" || Boolean(workbench?.enabled) || Boolean(folderAddress || dossierAddress || dossierTransfer)),
  );
  $(".system-nav").inert = next === "boot" || Boolean(modal) || Boolean(passage);
  $(".system-footer").inert = next === "boot" || Boolean(modal) || Boolean(passage);
  if (next === "detail") {
    if (previousMode !== "detail")
      detailTransition.show(unfold || !motionActive("surfaceTransitions"));
  } else if (
    previousMode === "detail" ||
    (next === "boot" && !$("#detail-ui").hidden)
  ) {
    pendingDetailFocus = false;
    tabTransition.cancel();
    if (!finishUnfoldClose) detailTransition.hide(
      !motionActive("surfaceTransitions") || next === "boot" || immediate,
    );
    if (!modal && next === "archive")
      $(".read-file").focus({ preventScroll: true });
  }
  $("#detail-ui").inert = next !== "detail" || Boolean(modal) || Boolean(passage);
  scene?.setMode(next === "boot" || unfold ? "archive" : next);
  if (next === "archive") {
    try { localStorage.setItem("you-opening-v1-seen", "1"); } catch {}
  }
  if (next !== "boot") {
    scene?.setOpeningFlight();
    $("#viewport").style.setProperty("--you-paper", "0");
    delete $("#stage").dataset.intro;
    $("#stage").dataset.boot = "done";
  }
  if (next === "detail" && (previousMode !== "detail" || unfold && renderedReaderIndex !== selected)) {
    // A close can reverse before the old paper has returned. Keep that paper's
    // DOM until the desk hands over its identity, just as between two notes.
    const displayedIndex = scene?.displayedReadingIndex;
    const waitingForPaper = !unfold && records[selected].sectionKey === "knowledge"
      && displayedIndex !== undefined && displayedIndex !== selected;
    if (!waitingForPaper) renderDetail();
    pendingDetailFocus = !waitingForPaper;
    if (!scene && !unfold) {
      $("#detail-content").style.opacity = "1";
      $("#detail-content").style.translate = "0 0";
      $("#detail-content").inert = false;
      $("#detail-content").focus({ preventScroll: true });
      pendingDetailFocus = false;
    }
  }
  if (unfold && archiveUnfold) {
    const sameSlot = archiveUnfold.active && unfoldedIndex === selected;
    if (archiveUnfold.active && !archiveUnfold.openingOrOpen && !sameSlot) archiveUnfold.setOpen(false, true);
    if (!sameSlot) {
      const stage = $("#stage");
      originalSlotViewport = origin ? { width: stage.clientWidth, height: stage.clientHeight } : undefined;
    }
    const record = records[selected];
    unfoldedIndex = selected;
    archiveUnfold.setOpen(true, lessMotion || !origin && !archiveUnfold.active, sameSlot ? undefined : origin,
      { code: record.id, title: record.title });
    archiveUnfold.invalidateLayout();
    $("#detail-content").inert = !archiveUnfold.readable;
  }
  syncResearch();
}
function writeRoute(action: "replace" | "push", address = getArchiveAddress(), fromArchive?: boolean, fromCollection?: string | null) {
  clearTimeout(routeTimer);
  if (!browseHistory || !archiveActive) return;
  const current = new URL(location.href);
  const url = archiveLocation(current, address.view, address.index, address.collection);
  if (/^\/profile(?:\/|$)/.test(url.pathname)) url.pathname = "/";
  url.searchParams.delete("dossier");
  url.searchParams.delete("document");
  url.searchParams.delete("folder");
  url.searchParams.delete("chapter");
  if (address.view === "archive" && records[address.index].sectionKey === "research" && researchState.view === "workbench")
    url.searchParams.set("research", "workbench");
  else url.searchParams.delete("research");
  const previous = readArchiveRoute(current.searchParams);
  const keep = action === "replace" && previous.collection === address.collection && previous.view === address.view;
  if (keep && url.href === current.href && fromArchive === undefined && fromCollection === undefined) return;
  const state = {
    ...history.state,
    youArchiveReturn: fromArchive ?? (keep && Boolean(history.state?.youArchiveReturn)),
    youCollectionReturn: fromCollection !== undefined ? fromCollection : keep ? history.state?.youCollectionReturn : undefined,
    youDossierFrom: undefined,
    youFolderFromHall: undefined,
    youFolderChapterFromList: undefined,
  };
  if (archiveHost) archiveHost.write(action, state, url);
  else if (action === "push") history.pushState(state, "", url);
  else history.replaceState(state, "", url);
}
function select(index: number, navigation?: ArchiveNavigation, route: "track" | "section" | "none" = "track", keepReader = false) {
  if (route === "section") writeRoute("replace");
  if (!Number.isInteger(index) || !records[index]) return;
  if (route === "section" && records[index].sectionKey !== records[selected].sectionKey) {
    researchState.view = "gallery";
    researchState.expanded = false;
    researchState.sampleStep = -1;
  }
  if (route !== "none" && records[index].sectionKey === "knowledge") profileArchiveMotion(`select:${records[index].id}`);
  rememberReader();
  if (mode === "detail" && !keepReader) setMode("archive");
  selected = (index + records.length) % records.length;
  if (collection === undefined) {
    const lane = fileLocation(selected).lane;
    if (columnFiles(lane).includes(selected)) columnMemory[lane] = selected;
    if (records[selected].sectionKey === "knowledge") lastKnowledgeLane = lane;
  } else collectionMemory.set(collection, selected);
  activeTab = knowledgeMemory.readingTab(records[selected].entryId ?? records[selected].id, records[selected].noteId ?? records[selected].id, records[selected].markdown ? "notes" : "overview");
  scene?.select(selected, navigation);
  updateSelection(navigation);
  syncResearch();
  if (started && browseHistory) {
    if (route === "section") writeRoute("push");
    if (route === "track") {
      clearTimeout(routeTimer);
      routeTimer = setTimeout(() => {
        if (mode === "archive" && !passage) writeRoute("replace");
      }, 180);
    }
  }
  const columnMove =
    navigation && "axis" in navigation && navigation.axis === "lane";
  audio.play(
    columnMove ? "column" : "tick",
    columnMove ? navigation.direction * 0.45 : 0,
  );
}
function stepFile(direction: number) {
  const files = visibleFiles();
  if (files.length < 2) return;
  const ordinal = files.indexOf(selected);
  const next = collection === undefined ? (ordinal + direction + files.length) % files.length
    : Math.max(0, Math.min(files.length - 1, ordinal + direction));
  if (next !== ordinal) select(files[next], { axis: "row", direction });
}
function stepColumn(direction: number, discrete = true) {
  if (collection !== undefined) {
    stepFile(direction);
    return;
  }
  const lane = fileLocation(selected).lane;
  const next = wrap(lane + direction, archiveColumns.length);
  select(columnMemory[next], { axis: "lane", direction }, discrete ? "section" : "track");
}
function goToLane(lane: number) {
  if (columnMemory[lane] === undefined) return;
  const current = fileLocation(selected).lane;
  if (collection !== undefined) {
    const target = { view: "archive", index: columnMemory[lane] } satisfies ArchiveAddress;
    writeRoute("replace");
    writeRoute("push", target);
    travelTo(target, "out");
    return;
  }
  if (lane === current) return;
  const forward = wrap(lane - current, archiveColumns.length);
  select(columnMemory[lane], {
    axis: "lane", direction: forward <= archiveColumns.length / 2 ? forward : forward - archiveColumns.length,
  }, "section");
}
function updateSelection(navigation?: ArchiveNavigation) {
  const r = records[selected];
  const files = visibleFiles();
  const empty = collection !== undefined && !files.length;
  const title = $("#record-title");
  const changed = title.textContent !== r.title;
  title.textContent = r.title;
  if (changed && mode === "archive" && motionActive("rollingText")) {
    title.getAnimations().forEach(animation => animation.cancel());
    title.animate([{ opacity: 0.3, transform: "translateY(0.13em)" }, { opacity: 1, transform: "translateY(0)" }],
      { duration: 350, easing: "cubic-bezier(.18,.75,.29,1)" });
  }
  const section = archiveSections.findIndex(section => section.key === r.sectionKey);
  $(".section-rail").style.setProperty("--lane", String(Math.max(0, section)));
  $("#archive-action-label").textContent = selected === dossierIndex ? t("调取个人档案", "Access dossier")
    : r.sectionKey === "knowledge" || r.sectionKey === "observatory" ? t("调取档案", "Access archive")
    : r.kind === "collection" ? t("进入集合", "Open collection") : t("展开档案", "Open record");
  const knowledge = r.sectionKey === "knowledge";
  const subject = knowledge ? knowledgeSubject(selected) : undefined;
  $("#stage").toggleAttribute("data-knowledge", knowledge);
  $("#knowledge-code").hidden = !knowledge;
  $("#legacy-code").hidden = knowledge;
  $("#knowledge-code").textContent = knowledge
    ? `${subject?.fileNumber ?? "K"} / ${subject?.title ?? r.category}`
    : "";
  $("#knowledge-meta").hidden = !knowledge || empty;
  $("#knowledge-meta").textContent = knowledge ? knowledgeMetadata(selected) : "";
  const indexPanel = $("#knowledge-index");
  indexPanel.hidden = !knowledge || collection === undefined || empty;
  const previousDirectory = indexPanel.querySelector<HTMLDetailsElement>("details");
  if (renderedDirectory !== undefined && previousDirectory) directoryMemory.set(renderedDirectory, {
    open: previousDirectory.open, scroll: previousDirectory.querySelector("div")?.scrollTop ?? 0,
  });
  const focusedEntry = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.knowledgeEntry : undefined;
  indexPanel.innerHTML = knowledge && collection !== undefined ? knowledgeIndexMarkup(collection, selected) : "";
  renderedDirectory = collection;
  const directoryState = collection === undefined ? undefined : directoryMemory.get(collection);
  const directory = indexPanel.querySelector<HTMLDetailsElement>("details");
  if (directoryState && directory) {
    directory.open = directoryState.open;
    directory.querySelector("div")!.scrollTop = directoryState.scroll;
  }
  if (focusedEntry) indexPanel.querySelector<HTMLElement>(`[data-knowledge-entry="${focusedEntry}"]`)?.focus({ preventScroll: true });
  queueDirectoryReveal();
  $<HTMLButtonElement>('[data-action="open"]').disabled = empty;
  if (empty) $("#archive-action-label").textContent = t("尚未收录笔记", "No notes yet");
  $("#reader-back-label").textContent = collection !== undefined ? t("返回当前目录", "Back to collection") : t("返回档案馆", "Back to archive");
  $("#relation-return").hidden = knowledgeMemory.relationSourceCount === 0;
  renderArchivePath();
  document.querySelectorAll<HTMLAnchorElement>(".section-link[data-archive-section]").forEach(link => {
    if (link.dataset.archiveSection === r.sectionKey) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
  const direction =
    navigation && "axis" in navigation
      ? navigation.direction > 0
        ? "up"
        : "down"
      : "auto";
  selectedCode.update({
    value: Number(r.id.split("-")[1]),
    animated: motionActive("rollingNumbers") && mode === "archive",
    direction,
  });
  fileCounter.update({
    value: files.indexOf(selected) + 1,
    animated: motionActive("rollingNumbers") && mode === "archive",
    direction:
      navigation && "axis" in navigation && navigation.axis === "row"
        ? direction
        : "auto",
  });
  $(".count-total").textContent = String(files.length).padStart(2, "0");
  const ticks = $("#file-ticks");
  $<HTMLButtonElement>('.archive-navigation [data-action="prev"]').disabled = files.length < 2 || collection !== undefined && files.indexOf(selected) <= 0;
  $<HTMLButtonElement>('.archive-navigation [data-action="next"]').disabled = files.length < 2 || collection !== undefined && files.indexOf(selected) >= files.length - 1;
  if (ticks.childElementCount !== files.length) {
    ticks.replaceChildren(...files.map(() => document.createElement("button")));
  }
  ticks.querySelectorAll("button").forEach((button, slot) => {
    const index = files[slot],
      record = records[index];
    button.dataset.select = String(index);
    button.setAttribute("aria-label", `${t("选择", "Select")} ${record.id} · ${record.title}`);
    button.title = `${record.id} · ${record.title}`;
    button.classList.toggle("selected", index === selected);
    button.setAttribute("aria-pressed", String(index === selected));
  });
}
function replayBoot(forcePreview = false) {
  if (!ready) return;
  closeModal(() => replayBootAfterModal(forcePreview));
}
function replayBootAfterModal(forcePreview: boolean) {
  if (folderAddress) {
    clearFolder();
    writeRoute("replace");
  }
  if (dossierAddress) {
    leaveDossierImmediately();
    writeRoute("replace");
  }
  bootStart = performance.now() / 1000;
  frozenTime = null;
  lastStep = "";
  replayingIntro = true;
  introTargeted = false;
  paintIntro($("#stage"), 0, 0, 1);
  setMode(!motionActive("boot") && !forcePreview ? "archive" : "boot");
  audio.restartBoot();
  if (!forcePreview) audio.play("ui-tick");
}
function openFile(index = selected, followRelation = false) {
  if (!ready || returningFromRecord || workbench?.enabled || !records[index]) return;
  if (archiveHost) {
    const project = projectAlias(records[index].id);
    if (project || memoryAlias(records[index].id)) {
      archiveHost.navigate(project ? `/research/${project}` : "/memory");
      return;
    }
  }
  if (passage) finishPassage();
  if (collection === index && records[index].kind === "collection" && !records[index].children.length) return;
  rememberReader();
  if (followRelation && mode === "detail") {
    const r = records[selected];
    knowledgeMemory.pushRelationSource({ address: getArchiveAddress("detail"), entryId: r.entryId ?? r.id,
      noteId: r.noteId ?? r.id, tab: activeTab, scrollTop: $("#detail-content").scrollTop });
  } else if (mode !== "detail") knowledgeMemory.clearRelationSources();
  closeModal(() => {
    const folder = folderForRecord(index);
    if (folder) {
      const fromHall = mode === "archive" && !folderAddress && !dossierAddress;
      if (fromHall) writeRoute("replace", { view: "archive", index: selected });
      writeFolderRoute("push", folder, fromHall, false);
      enterFolder(folder);
      audio.play("open");
      return;
    }
    if (folderAddress) clearFolder();
    if (index === dossierIndex) {
      if (dossierAddress) {
        if (dossierAddress.view === "overview") dossierAction("open");
        else if (dossierAddress.view === "reading") returnFromDossier();
        return;
      }
      writeRoute("replace", getArchiveAddress(mode === "detail" ? "detail" : "archive"));
      goToDossier({ view: "orbit", index: 0 });
      return;
    }
    const fromDossier = Boolean(dossierAddress);
    if (fromDossier) leaveDossierImmediately();
    const record = records[index];
    const replacing = mode === "detail";
    if (!replacing && !fromDossier) writeRoute("replace");
    if (record.kind === "collection") {
      const target = collectionAddress(index);
      writeRoute("push", target, false, !replacing && collection === record.parent ? (collection === undefined ? null : records[collection].id) : undefined);
      travelTo(target, "in");
    } else {
      const address: ArchiveAddress = { view: "detail", index, collection: record.parent };
      writeRoute(replacing && !followRelation ? "replace" : "push", address,
        !replacing || !followRelation && Boolean(history.state?.youArchiveReturn));
      travelTo(address, directionTo(address));
    }
    audio.play("open");
  });
}
function returnToArchive() {
  rememberReader();
  if (passage) finishPassage();
  const target: ArchiveAddress = collection === undefined ? { view: "archive", index: selected } : collectionAddress(collection, selected);
  writeRoute("replace", getArchiveAddress("detail"));
  writeRoute("push", target, false);
  applyArchiveAddress(target);
  audio.play("back");
}
function parentCollection(index: number) {
  if (passage) finishPassage();
  const courseRoot = courseAt(index)?.recordIndex === index;
  const parentSelection = courseRoot ? knowledgeSubject(index)?.recordIndex : index;
  const target = collectionAddress(records[index].parent, parentSelection);
  writeRoute("replace");
  writeRoute("push", target, false);
  travelTo(target, "out");
  audio.play("back");
}
function switchReader(direction: number) {
  const siblings = readerSiblings(selected, collection);
  const next = siblings[siblings.indexOf(selected) + direction];
  if (next === undefined) return;
  rememberReader();
  const target: ArchiveAddress = { view: "detail", index: next, collection };
  writeRoute("replace", target);
  applyArchiveAddress(target);
}
function returnToRelationSource() {
  rememberReader();
  const source = knowledgeMemory.popRelationSource();
  if (!source) return;
  writeRoute("push", source.address);
  applyArchiveAddress(source.address);
  knowledgeMemory.rememberReading(source.entryId, source.noteId, source.tab, source.scrollTop);
  if (renderedReaderIndex === selected) setTab(source.tab, false);
  else activeTab = source.tab;
  $("#relation-return").hidden = knowledgeMemory.relationSourceCount === 0;
}
function followCollectionPath(target?: number) {
  if (collection === undefined || passage) return;
  if (target === records[collection].parent) {
    parentCollection(collection);
    return;
  }
  const lineage = [...ancestors(collection), collection];
  const child = target === undefined ? lineage[0] : lineage[lineage.indexOf(target) + 1];
  const address = collectionAddress(target, child);
  writeRoute("replace");
  writeRoute("push", address);
  travelTo(address, "out");
  audio.play("back");
}
function applyArchiveAddress(address: ArchiveAddress, immediate = false) {
  if (records[address.index].sectionKey === "knowledge" || records[selected].sectionKey === "knowledge")
    profileArchiveMotion(`${address.view}:${address.collection === undefined ? "hall" : records[address.collection].id}:${records[address.index].id}`);
  const changedCollection = address.collection !== collection;
  const origin = !immediate && !changedCollection && mode === "archive" && address.view === "detail" &&
    usesArchiveUnfold(address.index) ? archiveSource(address.index) : undefined;
  const continuousReader = mode === "detail" && address.view === "detail"
    && records[selected].sectionKey === "knowledge" && records[address.index].sectionKey === "knowledge";
  if (!continuousReader && mode === "detail" && (changedCollection || selected !== address.index))
    setMode("archive", archiveUnfold?.active === true);
  changeCollection(address.collection);
  if (changedCollection || selected !== address.index) select(address.index, undefined, "none", continuousReader);
  setMode(address.view, immediate, origin);
  if (continuousReader && !scene && !usesArchiveUnfold(selected)) renderDetail();
}
function directionTo(address: ArchiveAddress) {
  if (collection === undefined) return "in";
  return address.collection === undefined || ancestors(collection).includes(address.collection) ? "out" : "in";
}
function travelTo(address: ArchiveAddress, direction: "in" | "out") {
  if (records[address.index]?.sectionKey === "knowledge" || (collection !== undefined && records[collection].sectionKey === "knowledge")) {
    if (passage) finishPassage();
    applyArchiveAddress(address);
    return;
  }
  if ((!passage && address.collection === collection) || !scene ||
      !motionActive("detailTransition") || !motionActive("surfaceTransitions")) {
    if (passage) finishPassage();
    applyArchiveAddress(address);
    return;
  }
  const cover = passage?.cover ?? 0;
  passage = {
    address, direction, cover, revealing: address.collection === collection, last: performance.now(),
  };
  if (passage.revealing) applyArchiveAddress(address);
  $("#archive-portal").dataset.direction = direction;
  $("#archive-ui").inert = true;
  $("#detail-ui").inert = true;
  $(".system-nav").inert = true;
  $(".system-footer").inert = true;
}
function finishPassage() {
  passage = undefined;
  scene?.setPortal(0);
  $("#archive-portal").style.setProperty("--portal-veil", "0");
  $("#archive-ui").inert = mode !== "archive" || Boolean(modal) || Boolean(workbench?.enabled);
  $("#detail-ui").inert = mode !== "detail" || Boolean(modal);
  $(".system-nav").inert = mode === "boot" || Boolean(modal);
  $(".system-footer").inert = mode === "boot" || Boolean(modal);
  syncResearch();
  if (mode === "archive" && !modal) $(".read-file").focus({ preventScroll: true });
}
function updatePassage(ms: number) {
  const move = passage;
  if (!move) return;
  const dt = Math.min(64, Math.max(0, ms - move.last));
  move.last = ms;
  move.cover = move.revealing ? Math.max(0, move.cover - dt / 850) : Math.min(1, move.cover + dt / 1030);
  const cover = move.cover;
  scene?.setPortal(ease(cover));
  // Leave the cassette visible through most of the push, then hide the deck
  // change behind the close-up. The same envelope carries the camera back out.
  $("#archive-portal").style.setProperty("--portal-veil", String(ease((cover - 0.61) / 0.36)));
  if (!move.revealing && cover === 1) {
    move.revealing = true;
    applyArchiveAddress(move.address);
  } else if (move.revealing && cover === 0) {
    finishPassage();
  }
}

function dossierReduced() {
  return !scene || !motionActive("detailTransition") || !motionActive("surfaceTransitions");
}

function folderChapterKey(address: FolderAddress) {
  return `${address.index}:${address.chapter}`;
}

function rememberFolderReading() {
  if (!folderAddress?.chapter) return;
  if (folderTrip && folderTrip.chapter !== folderAddress.chapter) return;
  const page = archiveFolder.readingScroll();
  if (page) folderReadingPositions.set(folderChapterKey(folderAddress), page.scrollTop);
}

function renderFolder(immediate = false) {
  if (!folderAddress) return;
  const address = folderTrip ? { index: folderAddress.index, chapter: folderTrip.chapter } : folderAddress;
  archiveFolder.show(folderView(address, {
    saved: index => saved.has(records[index].noteId ?? records[index].id),
    toggleSaved: index => updateSavedRecord(index),
    link: index => {
      const target = folderForRecord(index, true);
      const url = new URL(location.href);
      return target ? folderLocation(url, target).search : archiveLocation(url, "detail", index).search;
    },
  }), {
    immediate,
    spatial: Boolean(folderLift),
    scrollTop: folderReadingPositions.get(folderChapterKey(address)),
  });
  archiveFolder.setInert(Boolean(modal));
}

function paintFolderLift(theme: number) {
  if (!folderTrip || !folderLift || !folderAddress) return;
  const { progress, opening, reading, pages } = folderTrip;
  $("#stage").style.setProperty("--folder-hall-ui", String(1 - ease(progress / .24)));
  archiveFolder.setSpatialProgress(opening, reading);
  folderLift.update({ progress, opening, reading, theme, layout: archiveFolder.spatialLayout(), pages });
}

function writeFolderRoute(action: "push" | "replace", address: FolderAddress,
  fromHall = Boolean(history.state?.youFolderFromHall), chapterFromList = Boolean(history.state?.youFolderChapterFromList)) {
  clearTimeout(routeTimer);
  if (!browseHistory || !archiveActive) return;
  const url = folderLocation(new URL(location.href), address);
  if (/^\/profile(?:\/|$)/.test(url.pathname)) url.pathname = "/";
  const state = { ...history.state, youFolderFromHall: fromHall, youFolderChapterFromList: chapterFromList, youDossierFrom: undefined };
  if (archiveHost) archiveHost.write(action, state, url);
  else if (action === "push") history.pushState(state, "", url);
  else history.replaceState(state, "", url);
}

function enterFolder(address: FolderAddress, immediate = false) {
  if (passage) finishPassage();
  if (viewer) closeViewer();
  if (dossierAddress || dossierTransfer) leaveDossierImmediately();
  if (folderAddress?.index === address.index) {
    const sameChapter = folderAddress.chapter === address.chapter;
    const wasClosing = folderClosing;
    if (!sameChapter) rememberFolderReading();
    folderAddress = address;
    if (folderClosing) { folderRevision++; folderClosing = false; }
    if (folderTrip) {
      folderTrip.target = undefined;
      folderTrip.clock = performance.now();
      if (immediate || dossierReduced()) {
        settleFolder();
      } else if (folderTrip.opening < 1) {
        $("#stage").dataset.folderTransfer = "enter";
      } else {
        delete $("#stage").dataset.folderTransfer;
      }
      return;
    }
    if (!sameChapter || wasClosing || folderRoot.hidden || immediate || folderRoot.inert) renderFolder(immediate);
    return;
  }
  if (folderAddress) clearFolder();
  const slot = archiveCassetteIndex(address.index);
  const canLift = selected === slot && !immediate && !dossierReduced() && mode === "archive" &&
    collection === undefined && spatial.active === "archive";
  changeCollection(undefined);
  if (mode !== "archive") setMode("archive", true);
  if (selected !== slot) select(slot, undefined, "none");
  folderAddress = address;
  $("#stage").dataset.folder = records[address.index].id;
  $("#archive-ui").inert = true;
  $("#archive-ui").setAttribute("aria-hidden", "true");
  $("#detail-ui").inert = true;
  $(".system-footer").inert = true;
  if (scene && spatial.active === "archive") {
    try {
      const target = spatial.prepare("folderLift");
      target.attachArchive(scene.dossierPresentation(true));
      folderLift = spatial.activate("folderLift");
      folderLift.setQuality(effectiveRenderQuality());
      folderTrip = { progress: 0, speed: 0, opening: 0, reading: 0, clock: performance.now(),
        pages: folderChapters(address.index).filter(item => !item.group).length };
      if (canLift) {
        $("#stage").dataset.folderTransfer = "enter";
        renderFolder();
        paintFolderLift(Number(prefs.colorTheme === "dark"));
      } else {
        settleFolder();
      }
      return;
    } catch (error) {
      spatial.release("folderLift");
      if (spatial.active !== "archive") spatial.activate("archive");
      folderLift = undefined;
      folderTrip = undefined;
      delete $("#stage").dataset.folderTransfer;
      console.error("Could not animate the archive folder lift", error);
    }
  }
  renderFolder(immediate || dossierReduced());
  if (!immediate) archiveFolder.focusNavigation();
}

function selectFolderChapter(chapter: string) {
  const active = folderAddress;
  if (!active || folderTrip?.target || (folderTrip && folderTrip.opening < .98) || folderClosing || modal || active.chapter === chapter ||
    !folderChapters(active.index).some(item => item.id === chapter && !item.group)) return;
  const address = { index: active.index, chapter };
  writeFolderRoute(active.chapter ? "replace" : "push", address, undefined,
    !active.chapter || Boolean(history.state?.youFolderChapterFromList));
  enterFolder(address);
  audio.play("page-open");
}

function returnFromFolder() {
  const active = folderAddress;
  if (!active || folderClosing || folderTrip?.target || returningFromRecord) return;
  if (active.chapter && (!folderTrip || folderTrip.opening === 1)) {
    if (browseHistory && history.state?.youFolderChapterFromList) {
      returningFromRecord = true;
      history.back();
    } else {
      const address = { index: active.index };
      writeFolderRoute("replace", address, undefined, false);
      enterFolder(address);
    }
    audio.play("page-close");
    return;
  }
  if (browseHistory && history.state?.youFolderFromHall) {
    returningFromRecord = true;
    history.back();
  } else {
    const target: ArchiveAddress = { view: "archive", index: archiveCassetteIndex(active.index) };
    writeRoute("replace", target);
    exitFolder(target);
  }
  audio.play("back");
}

function clearFolder(archive?: ArchiveAddress) {
  rememberFolderReading();
  folderRevision++;
  folderClosing = false;
  folderTrip = undefined;
  folderAddress = undefined;
  void archiveFolder.hide(true);
  delete $("#stage").dataset.folder;
  delete $("#stage").dataset.folderTransfer;
  $("#stage").style.removeProperty("--folder-hall-ui");
  if (spatial.active === "folderLift" && scene) spatial.activate("archive");
  folderLift = undefined;
  if (archive) applyArchiveAddress(archive);
  else setMode("archive", true);
}

function exitFolder(archive: ArchiveAddress, immediate = false) {
  if (immediate || dossierReduced()) { clearFolder(archive); return; }
  if (folderTrip) {
    folderTrip.target = archive;
    folderTrip.clock = performance.now();
    $("#stage").dataset.folderTransfer = "return";
    return;
  }
  const revision = ++folderRevision;
  folderClosing = true;
  void archiveFolder.hide().then(() => {
    if (folderRevision !== revision || !folderAddress) return;
    clearFolder(archive);
  });
}

function settleFolder() {
  if (!folderTrip || !folderAddress) return;
  Object.assign(folderTrip, { progress: 1, speed: 0, opening: 1, reading: Number(Boolean(folderAddress.chapter)),
    chapter: folderAddress.chapter });
  delete $("#stage").dataset.folderTransfer;
  renderFolder(true);
  paintFolderLift(Number(prefs.colorTheme === "dark"));
}

function updateFolderLift(ms: number, theme: number) {
  const trip = folderTrip;
  if (!trip || !folderLift || !folderAddress) return;
  const wantedChapter = trip.target ? undefined : folderAddress.chapter;
  if (dossierReduced() && (trip.target || trip.opening !== 1 || trip.reading !== Number(Boolean(wantedChapter)) || trip.chapter !== wantedChapter)) {
    if (trip.target) clearFolder(trip.target);
    else settleFolder();
    return;
  }
  const dt = Math.min(64, Math.max(0, ms - trip.clock));
  trip.clock = ms;
  if (trip.chapter !== wantedChapter && trip.reading > 0) {
    trip.reading = Math.max(0, trip.reading - dt / folderReadingMs);
  } else if (trip.target && trip.opening > 0) {
    trip.opening = Math.max(0, trip.opening - dt / folderOpeningMs);
  } else if (trip.target || trip.progress < 1) {
    const direction = trip.target ? -1 : 1;
    trip.speed += Math.sign(direction - trip.speed) * Math.min(Math.abs(direction - trip.speed), dt / 115);
    trip.progress = Math.max(0, Math.min(1, trip.progress + dt * trip.speed / dossierTravelMs));
    if (trip.progress === 0 && trip.target) {
      paintFolderLift(theme);
      clearFolder(trip.target);
      return;
    }
    if (trip.progress === 1) trip.speed = 0;
  } else if (trip.opening < 1) {
    trip.opening = Math.min(1, trip.opening + dt / folderOpeningMs);
    if (trip.opening === 1) {
      delete $("#stage").dataset.folderTransfer;
      archiveFolder.setSpatialProgress(1, 0);
      if (!modal) archiveFolder.focusNavigation();
    }
  } else {
    if (trip.chapter !== wantedChapter) {
      trip.chapter = wantedChapter;
      renderFolder();
    }
    if (wantedChapter) trip.reading = Math.min(1, trip.reading + dt / folderReadingMs);
  }
  paintFolderLift(theme);
}

function paintDossier(address: DossierAddress, immediate = false, animateArrival = false) {
  archiveUnfold?.setOpen(false, true);
  scene?.setExtractedIndex();
  scene?.holdArchiveSlots(false);
  const first = !dossierAddress;
  dossierAddress = address;
  // The trip uses the closed physical pose without visiting the overview screen.
  dossierMotion.go(dossierTransfer ? { view: "overview", index: address.index } : address, immediate || dossierReduced());
  dossierRoot.hidden = false;
  dossierRoot.inert = Boolean(modal);
  $("#stage").dataset.dossier = address.view;
  $("#archive-ui").inert = true;
  $("#archive-ui").setAttribute("aria-hidden", "true");
  $("#detail-ui").inert = true;
  $(".system-footer").inert = true;
  if (first && scene) {
    try {
      const presentation = scene.dossierPresentation();
      const target = spatial.prepare("dossier");
      target.attachArchive(presentation);
      target.setArrival(presentation.anchor, animateArrival ? 0 : 1);
      dossierScene = spatial.activate("dossier");
      dossierScene.setQuality(effectiveRenderQuality());
    }
    catch (error) {
      spatial.release("dossier");
      console.error("Could not activate 3D dossier", error);
    }
  }
  dossierUI.setTransferring(Boolean(dossierTransfer));
  dossierUI.setFallback(!dossierScene);
  dossierUI.setView(address.view, address.index, !immediate && !dossierReduced());
  if (immediate) {
    const frame = dossierMotion.frame;
    dossierUI.setProgress(frame.opening, frame.reading, frame.selected, frame.readingContext);
    dossierScene?.update({ ...frame, theme: Number(prefs.colorTheme === "dark") });
  }
}

function leaveDossierImmediately(address?: ArchiveAddress) {
  dossierAddress = undefined;
  dossierTransfer = undefined;
  dossierCanReturnAnimated = false;
  delete $("#stage").dataset.dossier;
  delete $("#stage").dataset.dossierTransfer;
  $("#stage").style.removeProperty("--dossier-hall-ui");
  dossierRoot.style.removeProperty("--dossier-arrival");
  dossierRoot.style.removeProperty("--dossier-hall-haze");
  dossierRoot.hidden = true;
  if (scene) spatial.activate("archive");
  dossierScene = undefined;
  if (address) applyArchiveAddress(address);
  else setMode("archive");
}

function writeDossierRoute(action: "push" | "replace", address: DossierAddress) {
  if (!browseHistory || !archiveActive) return;
  const url = dossierLocation(new URL(location.href), address);
  url.searchParams.delete("research");
  url.searchParams.delete("folder");
  url.searchParams.delete("chapter");
  const state = {
    ...history.state,
    youDossierFrom: action === "push" ? dossierAddress?.view ?? "hall" : history.state?.youDossierFrom,
    youFolderFromHall: undefined,
    youFolderChapterFromList: undefined,
  };
  if (action === "replace" && url.href === location.href) return;
  if (archiveHost) archiveHost.write(action, state, url);
  else if (action === "push") history.pushState(state, "", url);
  else history.replaceState(state, "", url);
}

function enterDossier(address: DossierAddress, immediate = false) {
  if (folderAddress) clearFolder();
  if (passage) finishPassage();
  if (dossierTransfer) {
    dossierTransfer.destination = { dossier: address };
    dossierTransfer.clock = performance.now();
    $("#stage").dataset.dossierTransfer = "enter";
    return;
  }
  if (dossierAddress) {
    paintDossier(address, immediate);
    return;
  }
  dossierCanReturnAnimated = mode === "archive" && collection === undefined &&
    selected === dossierIndex && spatial.active === "archive";
  if (mode !== "archive") setMode("archive");
  changeCollection(undefined);
  if (selected !== dossierIndex) select(dossierIndex, undefined, "none");
  if (immediate || dossierReduced() || !dossierCanReturnAnimated) {
    paintDossier(address, true);
    if (!immediate && address.view === "orbit") audio.play("open");
    return;
  }
  $("#stage").dataset.dossierTransfer = "enter";
  dossierRoot.style.setProperty("--dossier-arrival", "0");
  dossierRoot.style.setProperty("--dossier-hall-haze", "1");
  dossierTransfer = { destination: { dossier: address }, progress: 0, speed: 0, clock: performance.now() };
  paintDossier(address, true, true);
  if (!dossierScene) {
    cancelDossierTransfer();
    paintDossier(address, true);
    if (address.view === "orbit") audio.play("open");
  }
}

function cancelDossierTransfer() {
  dossierTransfer = undefined;
  dossierScene?.setArrival();
  dossierRoot.style.removeProperty("--dossier-arrival");
  dossierRoot.style.removeProperty("--dossier-hall-haze");
  delete $("#stage").dataset.dossierTransfer;
  $("#stage").style.removeProperty("--dossier-hall-ui");
  dossierUI.setTransferring(false);
}

function goToDossier(address: DossierAddress, method: "push" | "replace" = "push") {
  writeDossierRoute(method, address);
  enterDossier(address);
}

function returnFromDossier() {
  const destination = dossierTransfer?.destination;
  if (returningFromRecord || destination && "archive" in destination) return;
  const active = destination?.dossier ?? dossierAddress;
  if (!active) return;
  const from = browseHistory ? history.state?.youDossierFrom : undefined;
  const parent = active.view === "reading" ? "orbit" : active.view === "orbit" && from === "overview" ? "overview" : "hall";
  if (from === parent) {
    returningFromRecord = true;
    history.back();
    return;
  }
  if (parent !== "hall") goToDossier({ view: parent, index: active.index }, "replace");
  else {
    const archive: ArchiveAddress = { view: "archive", index: dossierIndex };
    writeRoute("replace", archive);
    exitDossier(archive);
  }
}

function chooseDossierDocument(index: number) {
  if (!dossierAddress || dossierAddress.view === "overview" || dossierTransfer) return;
  const count = dossierDocuments.length;
  const next = wrap(index, count);
  goToDossier({ view: dossierAddress.view, index: next }, "replace");
  audio.play("tick");
}

function dossierAction(action: string) {
  if (action === "back") returnFromDossier();
  if (!dossierAddress || dossierTransfer) return;
  if (action === "open" && dossierAddress.view === "overview") {
    goToDossier({ view: "orbit", index: dossierAddress.index });
    audio.play("open");
  }
  if (action === "read" && dossierAddress.view === "orbit") {
    goToDossier({ view: "reading", index: dossierAddress.index });
    audio.play("page-open");
  }
  if (action === "prev" || action === "next") {
    chooseDossierDocument(dossierAddress.index + (action === "prev" ? -1 : 1));
  }
}

const disposeDossierPointer = bindDossierPointer(
  dossierUI.canvasHost,
  () => dossierAddress?.view === "orbit" && Boolean(dossierScene) &&
    !dossierTransfer && !modal && !viewer?.isOpen && dossierMotion.frame.opening > .99 && dossierMotion.frame.reading < .03 &&
    dossierMotion.frame.readingContext < .03,
  {
    step: direction => chooseDossierDocument(dossierAddress!.index + direction),
    drag: delta => dossierMotion.drag(delta),
    release: velocity => chooseDossierDocument(dossierMotion.release(velocity)),
    tap: (x, y) => {
      const index = dossierScene?.pick(x, y);
      if (index === undefined) return;
      if (index === dossierAddress?.index) dossierAction("read");
      else chooseDossierDocument(index);
    },
  },
);

function exitDossier(archive: ArchiveAddress) {
  if (!dossierAddress || dossierReduced() || !dossierScene || !dossierCanReturnAnimated) {
    leaveDossierImmediately(archive);
    return;
  }
  $("#stage").dataset.dossierTransfer = "return";
  dossierTransfer ??= { destination: { archive }, progress: 1, speed: 0, clock: 0 };
  dossierTransfer.destination = { archive };
  dossierTransfer.clock = performance.now();
  paintDossier(dossierAddress);
}

function updateDossier(ms: number, theme: number) {
  const dt = dossierMotionTime ? (ms - dossierMotionTime) / 1000 : 0;
  dossierMotionTime = ms;
  const transfer = dossierTransfer;
  if (transfer) {
    const elapsed = Math.min(64, Math.max(0, ms - transfer.clock));
    transfer.clock = ms;
    const destination = transfer.destination;
    const entering = "dossier" in destination;
    // The returned sheets are seated before the lid approaches its last bit
    // of travel. Start the camera settling during that last movement.
    const waitingForLid = !entering &&
      (dossierMotion.frame.opening > .18 || dossierMotion.frame.reading > 0);
    if (!waitingForLid) {
      const direction = entering ? 1 : -1;
      const change = Math.min(Math.abs(direction - transfer.speed), elapsed / 115);
      transfer.speed += Math.sign(direction - transfer.speed) * change;
      transfer.progress = Math.max(0, Math.min(1, transfer.progress + elapsed * transfer.speed / dossierTravelMs));
    }
    dossierScene?.setArrival(dossierScene.archiveAnchor, transfer.progress);
    dossierRoot.style.setProperty("--dossier-arrival", String(ease((transfer.progress - .56) / .44)));
    dossierRoot.style.setProperty("--dossier-hall-haze", String(1 - ease((transfer.progress - .08) / .60)));
    if (!entering) {
      $("#stage").style.setProperty("--dossier-hall-ui", String(1 - ease(transfer.progress / .28)));
    }
    if ("dossier" in destination && transfer.progress === 1) {
      cancelDossierTransfer();
      paintDossier(destination.dossier);
      if (destination.dossier.view !== "overview") audio.play("open");
    } else if ("archive" in destination && transfer.progress === 0 && dossierMotion.frame.opening === 0) {
      leaveDossierImmediately(destination.archive);
      if (mode === "archive") $(".read-file").focus({ preventScroll: true });
    }
  }
  if (dossierAddress) {
    const frame = dossierMotion.step(dt, dossierReduced() || !dossierScene);
    dossierUI.setProgress(frame.opening, frame.reading, frame.selected, frame.readingContext);
    if (spatial.active === "dossier") dossierScene?.update({ ...frame, theme });
  }
}

function restoreArchiveRoute(url = new URL(location.href), immediate = false) {
  rememberReader();
  returningFromRecord = false;
  clearTimeout(routeTimer);
  if (!started || !browseHistory) return;
  if (modal) dismissModal();
  if (viewer) closeViewer();
  researchState.view = url.searchParams.get("research") === "workbench" ? "workbench" : "gallery";
  researchState.expanded = false;
  researchState.sampleStep = -1;
  const dossierRoute = readDossierRoute(url);
  if (dossierRoute) {
    if (!immediate && dossierAddress?.view === "reading" && dossierRoute.view === "orbit") {
      dossierRoute.index = dossierAddress.index;
      writeDossierRoute("replace", dossierRoute);
    }
    if (immediate && dossierTransfer) cancelDossierTransfer();
    enterDossier(dossierRoute, immediate);
    return;
  }
  const route = readArchiveRoute(url.searchParams);
  const folder = readFolderAddress(url, route);
  if (folder) {
    enterFolder(folder, immediate);
    return;
  }
  if (route.view === "archive" && route.collection === undefined) route.index = archiveCassetteIndex(route.index);
  if (folderAddress) {
    exitFolder(route, immediate);
    return;
  }
  if (dossierAddress || dossierTransfer) {
    if (immediate) leaveDossierImmediately(route);
    else exitDossier(route);
    return;
  }
  const returning = mode === "detail" && route.view === "archive";
  if (immediate) {
    if (passage) finishPassage();
    applyArchiveAddress(route, true);
  } else travelTo(route, directionTo(route));
  if (returning) audio.play("back");
}
const restoreStandaloneRoute = () => restoreArchiveRoute();
if (!archiveHost) window.addEventListener("popstate", restoreStandaloneRoute);
function updateSavedRecord(index: number) {
  const id = records[index].noteId ?? records[index].id;
  if (saved.has(id)) saved.delete(id);
  else saved.add(id);
  try {
    localStorage.setItem("atlas-saved", JSON.stringify([...saved]));
  } catch {}
  const added = saved.has(id);
  audio.play("confirm");
  notify(added ? t("已收藏", "Saved") : t("已取消收藏", "Removed from saved"));
  return added;
}
function toggleSaved() {
  const button = $<HTMLButtonElement>('[data-action="bookmark"]');
  const added = updateSavedRecord(selected);
  button.textContent = bookmarkLabel(added);
  button.setAttribute("aria-pressed", String(added));
  bookmarkFeedback?.cancel();
  if (motionActive("surfaceTransitions"))
    bookmarkFeedback = button.animate(
      [{ opacity: 0.45 }, { opacity: 1 }],
      { duration: 220, easing: "ease-out" },
    );
}
function bookmarkLabel(saved: boolean) {
  return saved ? t("取消收藏", "Remove from saved") : t("收藏", "Save");
}

function renderDetail() {
  tabTransition.cancel();
  renderedReaderIndex = selected;
  recordAccess();
  const r = records[selected];
  const tabs = [
    ["overview", t("概述", "Overview")],
    ["notes", t("笔记", "Notes")],
    ...(r.related.length && r.sectionKey !== "knowledge" ? [["related", t("关联档案", "Related")]] : []),
    ["history", t("访问记录", "Reading history")],
  ];
  const filename = `You-${r.id}.${lang}.txt`;
  restoringReader = true;
  if (!tabs.some(([name]) => name === activeTab)) activeTab = r.markdown ? "notes" : "overview";
  $("#object-id").textContent = r.id;
  $("#detail-content").innerHTML = `
    <div class="detail-kicker"><span>${[r.category, ...ancestors(selected).map(index => records[index].title)].map(escapeHtml).join(" / ")}</span>${usesArchiveUnfold(selected) ? `<span class="unfold-reader-code">${escapeHtml(r.id)}</span>` : ""}</div>
    <h2>${escapeHtml(r.title)}</h2>
    ${r.sectionKey === "knowledge" ? `<p class="knowledge-demo">${t("演示内容 · 用于展示知识档案结构", "Demonstration · Sample archive content")}</p>` : ""}
    <div class="detail-tabs" role="tablist">${tabs.map(([name, label]) => `<button id="tab-${name}" role="tab" aria-controls="tab-panel" data-tab="${name}">${label}</button>`).join("")}<i class="tab-indicator" aria-hidden="true"></i></div>
    <div id="tab-panel" class="tab-panel" role="tabpanel"></div>
    <div class="detail-actions"><button class="reader-bookmark" data-action="bookmark">${bookmarkLabel(saved.has(r.noteId ?? r.id))}</button>
    <a class="export-button" href="${assetUrl(`archives/${filename}`)}" download="${filename}">${t("下载文本", "Download text")}</a></div>
    ${r.sectionKey === "knowledge" ? knowledgeRelations(selected, index => addressHref({ view: "detail", index, collection: records[index].parent })) + readerNavigation(selected, collection) : ""}`;
  $("#detail-content").setAttribute("tabindex", "-1");
  $('[data-action="bookmark"]').setAttribute(
    "aria-pressed",
    String(saved.has(r.noteId ?? r.id)),
  );
  documentDecryption.reset(
    $("#detail-content"),
    usesArchiveUnfold(selected) || r.sectionKey === "knowledge" || !motionActive("documentReveal") ||
      !scene ||
      scene.decryptionFrame.phase === "clear",
  );
  setTab(activeTab, false);
}
function overview() {
  return `<p>${escapeHtml(records[selected].abstract)}</p>`;
}
function relatedRecords(indices: readonly number[]) {
  return `<section class="related-records"><ul>${indices.map(index => {
    const record = records[index];
    const target = record.kind === "collection" ? collectionAddress(index) : { view: "detail", index, collection: record.parent } satisfies ArchiveAddress;
    return `<li><a href="${addressHref(target)}" data-related-record="${index}">${escapeHtml(record.title)}</a></li>`;
  }).join("")}</ul></section>`;
}
function basicNotes(record: typeof records[number]) {
  return `<ul class="reader-notes">${record.findings.map(note => `<li>${escapeHtml(note)}</li>`).join("")}</ul>`;
}
function setTab(tab: string, sound = true) {
  if (sound && tab === activeTab) return;
  if (sound) rememberReader();
  activeTab = tab;
  restoringReader = true;
  document.querySelectorAll("[data-tab]").forEach((b) => {
    const active = (b as HTMLElement).dataset.tab === tab;
    b.classList.toggle("active", active);
    b.setAttribute("aria-selected", String(active));
    b.setAttribute("tabindex", active ? "0" : "-1");
  });
  const r = records[selected];
  const tabButton = $<HTMLButtonElement>(`[data-tab="${tab}"]`);
  const indicator = $(".tab-indicator");
  indicator.style.transition =
    sound && motionActive("surfaceTransitions") ? "" : "none";
  indicator.style.transform = `translateX(${tabButton.offsetLeft}px) scaleX(${tabButton.offsetWidth})`;
  const panel = $("#tab-panel");
  panel.setAttribute("aria-labelledby", tabButton.id);
  const markdown = tab === "notes" ? archiveMarkdown(r.markdown) : undefined;
  panel.innerHTML =
    tab === "overview"
      ? overview()
      : tab === "notes"
        ? markdown ? `<p role="status">${t("正在打开笔记…", "Opening notes…")}</p>` : basicNotes(r)
        : tab === "related" ? relatedRecords(r.related)
        : accessLog.filter(entry => entry.id === r.id).slice(0, 4)
            .map(entry => `<div class="log-row"><time>${entry.time}</time><span>${t("已读取", "Opened")}</span></div>`).join("");
  panel.scrollTop = 0;
  if (markdown) {
    const stillReading = () => panel.isConnected && mode === "detail" && records[selected] === r && activeTab === "notes";
    void markdown.then(html => {
      if (!stillReading()) return;
      panel.innerHTML = `<div class="reader-markdown">${html}</div>`;
      panel.querySelectorAll("table").forEach(table => { const wrapper = document.createElement("div"); wrapper.className = "reader-table"; wrapper.tabIndex = 0; table.replaceWith(wrapper); wrapper.append(table); });
      const headings = [...panel.querySelectorAll<HTMLElement>("h2,h3")];
      if (headings.length > 2) {
        headings.forEach((heading, index) => heading.id = `note-section-${index}`);
        panel.insertAdjacentHTML("afterbegin", `<details class="reader-contents"><summary>${t("文内目录", "On this page")}</summary>${headings.map(heading => `<button data-reader-heading="${heading.id}">${escapeHtml(heading.textContent ?? "")}</button>`).join("")}</details>`);
      }
      restoreReaderPosition();
      documentDecryption.refresh();
    }).catch(() => {
      if (!stillReading()) return;
      panel.innerHTML = `<p role="status">${t("笔记未能载入。", "Could not load the notes.")}</p><button data-action="reader-retry">${t("重新载入", "Retry")}</button>${basicNotes(r)}`;
      restoreReaderPosition();
    });
  }
  if (!markdown) restoreReaderPosition();
  documentDecryption.refresh();
  if (sound) {
    tabTransition.reveal($("#tab-panel"), !motionActive("surfaceTransitions"));
    audio.play("ui-tick");
  }
}
function notify(message: string) {
  clearTimeout(toastTimer);
  $("#toast").textContent = message;
  $("#toast").classList.add("visible");
  toastTimer = setTimeout(() => $("#toast").classList.remove("visible"), 2600);
}

function openModal(kind: NonNullable<typeof modal>) {
  if (!ready) return;
  if (!modal) {
    previousFocus = document.activeElement as HTMLElement;
    modalSiblings = [...$("#stage").children]
      .filter(
        (node): node is HTMLElement =>
          node instanceof HTMLElement && node.id !== "modal-root",
      )
      .map((node) => ({ node, inert: node.inert }));
    modalSiblings.forEach(({ node }) => (node.inert = true));
  }
  modalClosing = false;
  modal = kind;
  searchQuery = "";
  filter = categories[0];
  audio.play("page-open");
  renderModal();
}
function closeModal(afterClose?: () => void) {
  if (!modal) {
    afterClose?.();
    return;
  }
  if (modalClosing) return;
  modalClosing = true;
  audio.play("page-close");
  modalTransition!.hide(!motionActive("surfaceTransitions"), () => {
    dismissModal();
    afterClose?.();
  });
}
function dismissModal() {
  modalTransition?.dispose();
  modalTransition = undefined;
  modal = null;
  modalClosing = false;
  $("#modal-root").replaceChildren();
  modalSiblings.forEach(({ node, inert }) => (node.inert = inert));
  modalSiblings = [];
  $("#archive-ui").inert = mode !== "archive" || Boolean(workbench?.enabled) || Boolean(folderAddress || dossierAddress || dossierTransfer) || researchActive;
  $("#detail-ui").inert = mode !== "detail";
  if (archiveActive) previousFocus?.focus({ preventScroll: true });
}
function renderModal() {
  if (!modal) return;
  modalTransition?.dispose();
  const settings = modal === "settings";
  const title = settings ? t("设置", "Settings") : modal === "saved" ? t("收藏", "Saved") : t("档案索引", "Archive index");
  $("#modal-root").innerHTML = `
    <div class="modal-backdrop"><section class="terminal-modal ${settings ? "settings-modal" : ""}" role="dialog" aria-modal="true" aria-labelledby="modal-heading">
      <div class="modal-top"><h2 id="modal-heading">${title}</h2><button data-action="close-modal" aria-label="${t("关闭", "Close")}"><span aria-hidden="true">×</span></button></div>
      ${settings ? settingsMarkup() : `
        <div class="search-field"><span aria-hidden="true">⌕</span><input id="archive-search" type="search" autocomplete="off" placeholder="${t("搜索档案…", "Search records…")}" aria-label="${t("搜索档案", "Search records")}"/></div>
        <div class="category-filters">${categories.map(c => `<button data-filter="${escapeHtml(c)}" aria-pressed="${c === filter}" class="${c === filter ? "active" : ""}">${escapeHtml(c)}</button>`).join("")}</div>
        <div id="search-results" class="search-results"></div>
        <div class="modal-bottom"><span id="result-count" role="status"></span></div>`}
    </section></div>`;
  const backdrop = $(".modal-backdrop");
  backdrop.hidden = true;
  modalTransition = new SurfaceTransition(backdrop, $(".terminal-modal"));
  modalTransition.show(!motionActive("surfaceTransitions"));
  if (modal === "settings") updateQualitySummary();
  if (modal !== "settings") {
    renderResults();
    requestAnimationFrame(() => {
      if (backdrop.isConnected && !modalClosing) $("#archive-search").focus();
    });
  } else
    requestAnimationFrame(() => {
      if (backdrop.isConnected && !modalClosing)
        $('[data-action="close-modal"]').focus();
    });
  $("#modal-root")
    .querySelector(".modal-backdrop")
    ?.addEventListener("click", (e) => {
      if (e.target === e.currentTarget) closeModal();
    });
}
function renderResults() {
  const query = searchQuery.trim().normalize("NFKC").toLowerCase();
  const matchedNotes = new Set<string>();
  const results = records
    .map((r, i) => ({ r, i }))
    .filter(
      ({ r }) =>
        (!archiveHost || archiveSections.some(section => section.key === r.sectionKey)) &&
        (modal !== "saved" || saved.has(r.noteId ?? r.id)) &&
        (filter === categories[0] || r.category === filter) &&
        r.searchText.includes(query),
    ).filter(({ r }) => {
      if (!r.noteId) return true;
      if (matchedNotes.has(r.noteId)) return false;
      matchedNotes.add(r.noteId);
      return true;
    });
  const internal = modal !== "saved" && (filter === categories[0] || filter === archiveColumns[0])
    ? dossierDocuments.map((r, i) => ({ r, i })).filter(({ r }) => r.searchText.includes(query))
    : [];
  const rows = [
    ...results.map(({ r, i }) => `<button class="result-row" data-result="${i}"><span class="result-name"><b>${r.id}</b><span>${escapeHtml(r.title)}</span></span><span class="result-section">${escapeHtml(r.category)}</span></button>`),
    ...internal.map(({ r, i }) => `<button class="result-row" data-dossier-result="${i}"><span class="result-name"><b>${r.id}</b><span>${escapeHtml(r.title)}</span></span><span class="result-section">${escapeHtml(dossier.title)}</span></button>`),
  ];
  $("#search-results").innerHTML = rows.length
    ? rows.join("")
    : `<div class="empty-results"><strong>${modal === "saved" && !saved.size ? t("还没有收藏", "Nothing saved yet") : t("没有找到档案", "No matching records")}</strong><p>${modal === "saved" && !saved.size ? t("打开档案，选择「收藏」即可在这里再次阅读。", "Save a record while reading to find it here.") : t("试试其他关键词或区域。", "Try another keyword or section.")}</p><button data-action="reset-search">${t("查看全部档案", "Browse all records")}</button></div>`;
  $("#result-count").textContent = t(`${rows.length} 份档案`, `${rows.length} ${rows.length === 1 ? "record" : "records"}`);

}
function updateQualitySummary() {
  const summary = document.querySelector<HTMLElement>("#quality-summary");
  if (!summary) return;
  summary.textContent = superPerformanceEnabled() ? t("低负载模式已接管画质设置。", "Low power mode overrides the quality controls.") : "";
  summary.hidden = !summary.textContent;
}
function settingsMarkup() {
  return `<div class="settings-list">
    <label><div><strong>${t("低负载模式", "Low power mode")}</strong><span>${t("降低渲染分辨率，保留动效。", "Lower rendering resolution while keeping motion.")}</span></div>
    <input type="checkbox" data-pref="superPerformance" ${prefs.superPerformance ? "checked" : ""}/><i class="toggle"></i></label>
    ${audioSettingsMarkup(prefs)}</div>
    ${motionSettingsMarkup(prefs.motion, prefs.motionPreset)}
    ${qualityMarkup(prefs.rendering)}
    <div class="settings-bottom">${document.fullscreenEnabled ? `<button data-action="fullscreen">${document.fullscreenElement ? t("退出全屏", "Exit fullscreen") : t("全屏", "Fullscreen")}</button>` : ""}<button data-action="restart"${archiveHost ? ' aria-keyshortcuts="Y"' : ""}>${t("重播开场", "Replay opening")}${archiveHost ? " (Y)" : ""}</button></div>
    <div class="reader-credits"><a href="${assetUrl("fonts/MiSans-license.pdf")}" target="_blank" rel="noopener">${t("字体许可", "Font license")}</a></div>`;
}


document.addEventListener("fullscreenchange", () => {
  const button = document.querySelector<HTMLButtonElement>('[data-action="fullscreen"]');
  if (button) button.textContent = document.fullscreenElement ? t("退出全屏", "Exit fullscreen") : t("全屏", "Fullscreen");
});

document.addEventListener("input", (e) => {
  if (!archiveActive) return;
  const slider = e.target as HTMLInputElement;
  if (slider.dataset.quality) {
    const output = document.querySelector<HTMLOutputElement>(
      `[data-quality-output="${slider.dataset.quality}"]`,
    );
    if (output) output.value = `${slider.value}%`;
  }
  const volume = e.target as HTMLInputElement;
  if (
    volume.dataset.volume === "musicVolume" ||
    volume.dataset.volume === "soundVolume"
  ) {
    prefs[volume.dataset.volume] = Number(volume.value) / 100;
    volume
      .closest("label")
      ?.querySelector("output")
      ?.replaceChildren(`${volume.value}%`);
    saveAudioPrefs();
  }
  if ((e.target as HTMLElement).id === "archive-search") {
    searchQuery = (e.target as HTMLInputElement).value;
    renderResults();
  }
});
document.addEventListener("change", (e) => {
  if (!archiveActive) return;
  const el = e.target as HTMLInputElement;
  if (el.id === "quality-preset" && Object.hasOwn(qualityPresets, el.value)) {
    prefs.rendering = { ...qualityPresets[el.value as QualityPreset] };
    savePrefs();
  } else if (el.dataset.quality) {
    const key = el.dataset.quality as keyof RenderQuality;
    prefs.rendering = normalizeQuality({
      ...prefs.rendering,
      [key]: key === "antialias" ? el.value : Number(el.value),
    });
    savePrefs();
  }
  if (el.dataset.pref) {
    const key = el.dataset.pref;
    if (
      key === "sound" ||
      key === "music" ||
      key === "quality" ||
      key === "superPerformance"
    )
      prefs[key] = el.checked;
    if (key === "sound" || key === "music") saveAudioPrefs();
    else savePrefs();
    audio.play("confirm");
  }
  if (el.dataset.motion) {
    const key = el.dataset.motion as MotionKey;
    prefs.motion[key] = el.checked;
    prefs.motionPreset = motionPresetFor(prefs.motion);
    savePrefs();
    const motionRoot = $("#motion-settings");
    const advancedOpen =
      motionRoot.querySelector<HTMLDetailsElement>(".motion-advanced")?.open ??
      false;
    const settingsPanel = motionRoot.closest<HTMLElement>(".settings-modal");
    const scrollTop = settingsPanel?.scrollTop ?? 0;
    motionRoot.outerHTML = motionSettingsMarkup(
      prefs.motion,
      prefs.motionPreset,
    );
    $("#motion-settings").querySelector<HTMLDetailsElement>(
      ".motion-advanced",
    )!.open = advancedOpen;
    requestAnimationFrame(() => {
      if (settingsPanel) settingsPanel.scrollTop = scrollTop;
      document
        .querySelector<HTMLInputElement>(`[data-motion="${key}"]`)
        ?.focus({ preventScroll: true });
    });
    notify(
      key === "boot"
        ? t("下次开场时生效", "Applies the next time the opening plays")
        : el.checked
          ? t("已开启动画", "Motion enabled")
          : t("已关闭动画", "Motion disabled"),
    );
    audio.play("confirm");
  }
});
function showModelViewer() {
  const activeScene = scene;
  if (!activeScene) return;
  try {
    viewer = spatial.activate("viewer");
    viewer.setSuperPerformance(superPerformanceEnabled());
    viewer.setQuality(effectiveRenderQuality());
    viewer.setMotion(prefs.motion);
    activeScene.finishDecryption();
    const record = records[selected];
    viewer.open(record.id, record.title, () => activeScene.createAssemblyModel(), !motionActive("viewerNavigation"));
    audio.setScene("viewer");
    audio.play("page-open");
  } catch (error) {
    closeViewer();
    notify(t("模型查看器未能打开。", "Could not open the model viewer."));
    console.error(error);
  }
}

document.addEventListener("click", (e) => {
  if (!archiveActive) return;
  const archiveLink = (e.target as Element).closest<HTMLAnchorElement>("a[data-collection], a[data-related-record]");
  if (archiveLink) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!started || passage || modal) return;
    e.preventDefault();
    if (archiveLink.dataset.relatedRecord !== undefined) openFile(Number(archiveLink.dataset.relatedRecord), true);
    else followCollectionPath(archiveLink.dataset.collection === "hub" ? undefined : Number(archiveLink.dataset.collection));
    return;
  }
  const section = (e.target as Element).closest<HTMLAnchorElement>("a.section-link[data-archive-section]");
  if (section) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (started && mode === "archive" && !modal) {
      e.preventDefault();
      const lane = section.dataset.archiveSection === "knowledge"
        ? lastKnowledgeLane : archiveLaneForSection(section.dataset.archiveSection);
      goToLane(lane);
    }
    return;
  }
  if (!started || passage) return;
  if (modalClosing) return;
  const el = (e.target as Element).closest<HTMLElement>("button");
  if (!el) return;
  if (el.dataset.dossierAction) {
    dossierAction(el.dataset.dossierAction);
    return;
  }
  if (el.dataset.dossierSelect !== undefined) {
    chooseDossierDocument(Number(el.dataset.dossierSelect));
    return;
  }
  if (el.dataset.dossierResult !== undefined) {
    const index = Number(el.dataset.dossierResult);
    closeModal(() => {
      if (!dossierAddress) writeRoute("replace", getArchiveAddress(mode === "detail" ? "detail" : "archive"));
      goToDossier({ view: "reading", index });
    });
    return;
  }
  if (el.dataset.action === "motion-preset") {
    const preset = el.dataset.preset;
    if (preset !== "full" && preset !== "reduced") return;
    prefs.motionPreset = preset;
    prefs.motion = preset === "full" ? fullMotion() : reducedMotion();
    savePrefs();
    renderModal();
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLButtonElement>(
          `[data-action="motion-preset"][data-preset="${prefs.motionPreset}"]`,
        )
        ?.focus({ preventScroll: true }),
    );
    audio.play("confirm");
    return;
  }
  if (el.dataset.knowledgeEntry !== undefined) {
    const index = Number(el.dataset.knowledgeEntry);
    if (index === selected || usesArchiveUnfold(index)) openFile(index); else select(index);
    return;
  }
  if (el.dataset.readerHeading) {
    document.getElementById(el.dataset.readerHeading)?.scrollIntoView({ block: "start", behavior: "instant" });
    return;
  }
  if (el.dataset.select) {
    select(Number(el.dataset.select));
    return;
  }
  if (el.dataset.result) {
    openFile(Number(el.dataset.result));
    return;
  }
  if (el.dataset.filter) {
    filter = el.dataset.filter;
    document.querySelectorAll<HTMLButtonElement>("[data-filter]").forEach(button => {
      const active = button.dataset.filter === filter;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    renderResults();
    return;
  }
  if (el.dataset.tab) {
    setTab(el.dataset.tab);
    return;
  }
  const action = el.dataset.action;
  if (action === "toggle-three") {
    void toggleThree();
    return;
  }
  if (action === "sound-preview") audio.play("confirm");
  if (action === "reader-prev") switchReader(-1);
  if (action === "reader-next") switchReader(1);
  if (action === "reader-start") { $("#detail-content").scrollTop = 0; rememberReader(); }
  if (action === "reader-retry") setTab("notes", false);
  if (action === "relation-return") returnToRelationSource();
  if (action === "prev") stepFile(-1);
  if (action === "next") stepFile(1);
  if (action === "column-prev") stepColumn(-1);
  if (action === "column-next") stepColumn(1);
  if (action === "open") openFile();
  if (action === "model-viewer" && mode === "detail" && scene) {
    el.focus({ preventScroll: true });
    showModelViewer();
  }
  if (action === "back") {
    returnToArchive();
  }
  if (action === "parent-collection" && collection !== undefined) parentCollection(collection);
  if (action === "search" || action === "saved" || action === "settings") {
    el.focus({ preventScroll: true });
    openModal(action);
  }
  if (action === "close-modal") closeModal();
  if (action === "bookmark") toggleSaved();
  if (action === "reset-search") {
    modal = "search";
    searchQuery = "";
    filter = categories[0];
    renderModal();
  }
  if (action === "replay" || action === "restart") {
    if (archiveHost) archiveHost.replayOpening();
    else replayBoot();
  }
  if (action === "enable-motion") {
    prefs.motion = fullMotion();
    prefs.motionPreset = "full";
    savePrefs();
    replayBoot();
  }
  if (action === "fullscreen" && document.fullscreenEnabled) {
    if (document.fullscreenElement) void document.exitFullscreen();
    else
      void document.documentElement
        .requestFullscreen()
        .catch(() => notify(t("请使用浏览器的全屏快捷键", "Use your browser’s fullscreen shortcut")));
  }
});
function handleTerminalKey(e: KeyboardEvent) {
  if (e.defaultPrevented || e.isComposing || e.target instanceof HTMLSelectElement) return;
  if (e.target instanceof Element && e.target.closest(".space-orbit")) return;
  if (playground?.active && !modal) {
    if (e.key === "Escape") {
      e.preventDefault();
      playground.stop();
    } else if (
      [
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "Enter",
        "/",
      ].includes(e.key) &&
      !(e.target instanceof HTMLButtonElement)
    )
      e.preventDefault();
    return;
  }
  if (modalClosing) {
    e.preventDefault();
    return;
  }
  const typing = (e.target as HTMLElement).matches?.("input, textarea, [contenteditable]:not([contenteditable=false])");
  if (e.key === "Escape") {
    if (modal) closeModal();
    else if (researchActive) {
      e.preventDefault();
      researchAction("back");
    }
    else if (dossierAddress || dossierTransfer) {
      e.preventDefault();
      returnFromDossier();
    }
    else if (folderAddress) {
      e.preventDefault();
      returnFromFolder();
    }
    else if (mode === "detail") {
      const relationships = document.querySelector<HTMLDetailsElement>(".knowledge-relations[open]");
      if (relationships) relationships.open = false;
      else returnToArchive();
    }
    else if (mode === "archive" && collection !== undefined) parentCollection(collection);
    return;
  }
  if (modal && e.key === "Tab") {
    const focusables = [
      ...$("#modal-root").querySelectorAll<HTMLElement>(
        'a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]',
      ),
    ];
    const visible = focusables.filter(
      (el) =>
        el.tabIndex >= 0 &&
        !el.matches(":disabled") &&
        el.getClientRects().length > 0,
    );
    const first = visible[0],
      last = visible.at(-1);
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
    return;
  }
  if (typing || modal || !ready || e.metaKey || e.ctrlKey || e.altKey) return;
  if (folderAddress) {
    if (e.key === "/") { e.preventDefault(); openModal("search"); }
    return;
  }
  if (researchActive) {
    if (e.key === "/") { e.preventDefault(); openModal("search"); }
    else if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      chooseResearchProject(wrap(researchState.selected + (e.key === "ArrowLeft" ? -1 : 1), researchProjects.length));
    } else if (/^[1-4]$/.test(e.key)) {
      e.preventDefault();
      chooseResearchProject(Number(e.key) - 1);
    } else if (e.key === "Enter" && !(e.target as HTMLElement).closest("a,button")) {
      e.preventDefault();
      if (researchState.view === "gallery") researchAction("open-workbench");
    }
    return;
  }
  if (mode === "detail" && !window.getSelection()?.isCollapsed) return;
  if (dossierAddress || dossierTransfer) {
    if (e.key === "/") {
      e.preventDefault();
      openModal("search");
    }
    if (!dossierAddress) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      if (dossierAddress.view !== "overview") {
        e.preventDefault();
        dossierAction(e.key === "ArrowLeft" ? "prev" : "next");
      }
    } else if (dossierAddress.view === "orbit" && /^[1-9]$/.test(e.key)) {
      e.preventDefault();
      chooseDossierDocument(Number(e.key) - 1);
    } else if (e.key === "Enter" && !(e.target as HTMLElement).closest?.("a, button")) {
      dossierAction(dossierAddress.view === "overview" ? "open" : "read");
    }
    return;
  }
  const shortcut = archiveShortcut(e);
  if (!shortcut) return;
  if (shortcut.action === "lane" && mode === "archive") {
    e.preventDefault();
    goToLane(shortcut.index);
    return;
  }
  if (
    (e.target as HTMLElement).dataset.tab &&
    shortcut.action === "stepLane"
  ) {
    e.preventDefault();
    const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>(".detail-tabs [data-tab]"), tab => tab.dataset.tab!);
    setTab(
      tabs[(tabs.indexOf(activeTab) + shortcut.direction + tabs.length) % tabs.length],
    );
    $<HTMLButtonElement>(`[data-tab="${activeTab}"]`).focus();
    return;
  }
  if (shortcut.action === "search") {
    e.preventDefault();
    openModal("search");
  }
  if (shortcut.action === "saved" && mode === "archive") {
    e.preventDefault();
    openModal("saved");
  }
  if (shortcut.action === "stepLane" && mode === "archive") {
    e.preventDefault();
    stepColumn(shortcut.direction, !e.repeat);
  }
  if (shortcut.action === "stepFile" && mode === "archive") {
    e.preventDefault();
    stepFile(shortcut.direction);
  }
  if (
    shortcut.action === "open" &&
    (document.activeElement === document.body ||
      document.activeElement?.id === "detail-content" ||
      ["prev", "next", "column-prev", "column-next"].includes(
        (document.activeElement as HTMLElement)?.dataset.action ?? "",
      ) ||
      (document.activeElement as HTMLElement)?.dataset.select)
  ) {
    e.preventDefault();
    if (mode === "archive") openFile();
  }
}

const inputManager = new InputManager(
  document,
  () => {
    if (!archiveActive || reconstruction || !started || mode === "boot") return "inactive";
    if (viewer?.isOpen) return "viewer";
    return modal || modalClosing ? "modal" : "archive";
  },
  handleTerminalKey,
);
if (import.meta.hot) import.meta.hot.dispose(() => inputManager.dispose());

const ease = (t: number) => {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
};
function bootFrame(time: number) {
  const stage = $("#stage");
  const paper = introPaper(time, replayingIntro);
  const flight = replayingIntro && time < .7 ? 1 : introFlight(time);
  paintIntro(stage, time, paper, flight);
  scene?.setOpeningFlight(flight);
  if (!introTargeted && time >= .7) {
    introTargeted = true;
    changeCollection(undefined);
    select(dossierIndex, undefined, "none");
    writeRoute("replace");
  }
  const step = time < signatureTime ? "trace" : time < sceneEntry ? "signature" : "entry";
  if (step !== lastStep) {
    stage.dataset.intro = step;
    stage.dataset.boot = step === "entry" && scene ? "array" : "access";
    if (frozenTime === null && step === "signature") audio.play("brand");
    if (frozenTime === null && step === "entry") audio.play("array");
    lastStep = step;
  }
  if (time >= introDuration && frozenTime === null) {
    setMode("archive");
    if (!scene && shortcutReplay) openModal("search");
    else if (document.activeElement === document.body) {
      $(".read-file").focus({ preventScroll: true });
    }
    return;
  }
}

const inspectionOverlay = new InspectionOverlay();
const documentDecryption = new DocumentDecryption();
// A newly opened archive can introduce another font shard. Re-measure its
// redaction lines after font swap while retaining the current reveal progress.
document.fonts.addEventListener("loadingdone", () =>
  documentDecryption.refresh(),
);

let frameCount = 0,
  frameStart = performance.now(),
  fps = 0;
const frameIntervals: number[] = [];
let previousFrameTime = 0;
function frame(ms: number) {
  frameRequest = 0;
  if (!archiveActive || shuttingDown) return;
  const profileFrameStart = motionProfile ? performance.now() : 0;
  if (!wallpaperFrame(ms)) {
    frameRequest = requestAnimationFrame(frame);
    return;
  }
  if (document.hidden) {
    previousFrameTime = 0;
    archiveUnfold?.pause();
    if (motionProfile?.cancelHidden()) publishMotionProfile();
    frameRequest = requestAnimationFrame(frame);
    return;
  }
  if (import.meta.env.DEV && previousFrameTime) {
    frameIntervals.push(ms - previousFrameTime);
    if (frameIntervals.length > 240) frameIntervals.shift();
  }
  previousFrameTime = ms;
  workbench?.tick();
  const time = ms / 1000;
  updatePassage(ms);
  const desiredTheme = Number(prefs.colorTheme === "dark");
  const theme = dossierAddress || researchActive ? desiredTheme : scene?.themeAmount ?? desiredTheme;
  paintTheme(theme);
  updateDossier(ms, theme);
  updateFolderLift(ms, theme);
  viewer?.setTheme(theme);
  playground?.tick(time);
  if (mode === "boot" && ready) bootFrame(frozenTime ?? time - bootStart);
  wallpaperEffects?.update(
    time,
    motionIsReduced(),
    motionActive("pointerParallax"),
  );
  archiveUnfold?.update(ms, !motionActive("detailTransition") || !motionActive("surfaceTransitions"));
  const unfoldingReader = archiveUnfold?.openingOrOpen ? archiveUnfold : undefined;
  const archiveIsOpen = archiveUnfold?.active === true;
  scene?.setExtractedIndex(archiveIsOpen && archiveUnfold.sourceLift > .78 ? unfoldedIndex : undefined);
  scene?.holdArchiveSlots(archiveIsOpen && originalSlotViewport !== undefined);
  if (!archiveIsOpen && finishUnfoldClose) {
    finishUnfoldClose = false;
    detailTransition.hide(true);
  }
  if (spatial.active === "archive") scene?.update(time);
  if (spatial.active === "research") researchScene?.update(ms);
  const unfolding = mode === "archive" && !archiveIsOpen && collection !== undefined && Boolean(scene?.knowledgeDeskState?.transition);
  if ($("#knowledge-transition").hidden === unfolding) {
    $("#knowledge-transition").hidden = !unfolding;
    $("#knowledge-index").setAttribute("aria-busy", String(unfolding));
  }
  if (spatial.active === "viewer") viewer?.update(time);
  if (threeState === "closing" && scene?.presentationHidden) releaseThree();
  playground?.position();
  if ((scene || unfoldingReader) && mode === "detail") {
    const visibility = unfoldingReader?.visibility ?? scene?.detailVisibility ?? 0;
    const readable = unfoldingReader?.readable ?? visibility >= .1;
    if (renderedReaderIndex !== selected && (unfoldingReader || scene?.displayedReadingIndex === selected)) {
      renderDetail();
      unfoldingReader?.invalidateLayout();
      pendingDetailFocus = true;
    }
    if (!unfoldingReader && scene) documentDecryption.update(
      time, scene.decryptionFrame,
      records[selected].sectionKey === "knowledge" || !motionActive("documentReveal"),
    );
    $("#detail-content").style.opacity = String(visibility);
    $("#detail-content").style.translate =
      unfoldingReader ? "0 0" : `0 ${(1 - visibility) * 18}px`;
    $("#detail-content").inert = !readable || renderedReaderIndex !== selected;
    if (
      pendingDetailFocus &&
      renderedReaderIndex === selected &&
      readable &&
      !modal &&
      !passage &&
      !viewer?.isOpen
    ) {
      $("#detail-content").focus({ preventScroll: true });
      pendingDetailFocus = false;
    }
  }
  $("#stage").style.setProperty(
    "--detail-shade",
    String(mode === "boot" ? 0 : (scene?.detailVisibility ?? 0)),
  );
  const currentScene = scene;
  if (currentScene && !archiveIsOpen && !folderAddress && !dossierAddress && !researchActive && records[selected].sectionKey !== "knowledge")
    inspectionOverlay.render(
      currentScene.decryptionFrame,
      (x, y) => currentScene.projectCard(x, y),
      !dossierTransfer && motionActive("modelDecryption"),
    );
  frameCount++;
  if (ms - frameStart > 1000) {
    fps = (frameCount * 1000) / (ms - frameStart);
    frameStart = ms;
    frameCount = 0;
    $("#three-scene").dataset.fps = String(Math.round(fps));
    const renderStats = scene?.getStats() ?? { loaded: false, drawCalls: 0, triangles: 0 };
    motionProfile?.observeCounters(renderStats);
    const intervals = [...frameIntervals].sort((a, b) => a - b);
    $("#three-scene").dataset.renderStats = JSON.stringify({ ...renderStats,
      ...(import.meta.env.DEV && intervals.length ? { frameTiming: { samples: intervals.length,
        p50: intervals[Math.floor(intervals.length * .5)], p95: intervals[Math.floor(intervals.length * .95)],
        max: intervals[intervals.length - 1] } } : {}),
    });
  }
  if (motionProfile) {
    const profileFrameEnd = performance.now();
    if (motionProfile.frame(ms, profileFrameEnd - profileFrameStart, profileFrameEnd)) publishMotionProfile();
  }
  frameRequest = requestAnimationFrame(frame);
}
function bindScene(scene: ArchiveScene, cell?: { lane: number; row: number }) {
  scene.allowsPointer = () => mode === "archive" && !folderAddress && inputManager.allowsPointer("archive");
  scene.setCollection(collection === undefined ? undefined : records[collection].children, collection);
  scene.select(selected, cell ? { cell } : undefined);
  scene.onSelect = (i, cell) => {
    if (mode !== "archive" || modal || viewer?.isOpen) return;
    select(i, cell ? { cell } : undefined);
  };
  scene.onOpen = () => {
    if (mode === "archive" && !modal && !viewer?.isOpen) openFile();
  };
  scene.onExtract = index => {
    if (mode !== "archive" || modal || viewer?.isOpen || passage || collection === undefined ||
        records[index].parent !== collection || !usesArchiveUnfold(index)) return false;
    openFile(index);
    return true;
  };
  scene.onNavigate = (axis, direction) => {
    if (mode !== "archive" || modal || viewer?.isOpen) return;
    if (axis === "lane") stepColumn(direction);
    else stepFile(direction);
  };
  scene.onHover = (i) => {
    const label = $("#hover-label");
    if (i === null) {
      label.hidden = true;
      hoverCode.finish();
      hoverTitle.finish();
      return;
    }
    const animated = motionActive("rollingText") && mode === "archive";
    const numbersAnimated =
      motionActive("rollingNumbers") && mode === "archive";
    hoverCode.update({
      value: Number(records[i].id.split("-")[1]),
      animated: !label.hidden && numbersAnimated,
    });
    hoverTitle.update({
      text: records[i].title,
      animated: !label.hidden && animated,
    });
    label.hidden = false;
    // Prepare the first visible value so the next hover can animate immediately.
    hoverCode.update({ animated: numbersAnimated });
    hoverTitle.update({ animated });
  };
}
function syncThreeButton() {
  $("#stage").dataset.threeState = threeState;
  syncWallpaperBackground();
  const button = document.querySelector<HTMLButtonElement>(
    '[data-action="toggle-three"]',
  );
  if (!button) return;
  button.textContent =
    threeState === "loading"
      ? "3D 载入中…"
      : threeState === "closing"
        ? "3D 关闭中…"
        : threeState === "off"
          ? "3D 关闭"
          : "3D 开启";
  button.disabled = threeState === "loading";
  button.setAttribute("aria-pressed", String(threeState === "on"));
  button.title =
    threeState === "off"
      ? "重新载入三维模型"
      : threeState === "closing"
        ? "取消关闭，恢复三维画面"
        : "卸载三维模型，保留 2D 界面";
}
function releaseThree() {
  if (!scene) return;
  resumeCell = { ...scene.getStats().selectedCell };
  resumeSelection = selected;
  spatial.release("viewer");
  viewer = undefined;
  if (folderAddress) clearFolder();
  spatial.release("folderLift");
  spatial.release("dossier");
  spatial.release("research");
  researchScene = undefined;
  researchUI.setFallback(true);
  spatial.release("archive");
  scene = undefined;
  graphics?.dispose();
  graphics = undefined;
  if (mode === "detail") {
    $("#detail-content").style.opacity = "1";
    $("#detail-content").style.translate = "0 0";
    $("#detail-content").inert = false;
    documentDecryption.reset($("#detail-content"), true);
  }
  threeState = "off";
  syncThreeButton();
  $("#hover-label").hidden = true;
  delete $("#three-scene").dataset.renderQuality;
  updateQualitySummary();
}
async function toggleThree() {
  if (!isWallpaper || !ready || threeState === "loading") return;
  if (threeState === "closing") {
    scene?.setPresentationVisible(true, !motionActive("surfaceTransitions"));
    threeState = "on";
    syncThreeButton();
    return;
  }
  if (scene) {
    playground?.stop();
    threeState = "closing";
    syncThreeButton();
    scene.setPresentationVisible(false, !motionActive("surfaceTransitions"));
    if (!motionActive("surfaceTransitions")) releaseThree();
    return;
  }
  threeState = "loading";
  syncThreeButton();
  let next: ArchiveScene | undefined;
  try {
    next = spatial.activate("archive");
    next.renderer.domElement.style.opacity = "0";
    next.setPresentationVisible(false, true);
    await next.load();
    if (shuttingDown) return;
    next.setMode(mode === "detail" && !usesArchiveUnfold(selected) ? "detail" : "archive");
    bindScene(next, resumeSelection === selected ? resumeCell : undefined);
    next.revealImmediately();
    scene = next;
    scene.setTheme(prefs.colorTheme === "dark", true);
    scene.setArchiveCoverage(
      wallpaperHost()?.properties.archivecoverage?.value === "extra",
    );
    savePrefs();
    scene.setPresentationVisible(true, !motionActive("surfaceTransitions"));
    threeState = "on";
    syncThreeButton();
  } catch (error) {
    spatial.release("archive");
    graphics?.dispose();
    graphics = undefined;
    scene = undefined;
    threeState = "off";
    syncThreeButton();
    notify(t("三维模型载入失败。请重新开启三维显示。", "Could not load the 3D model. Turn on 3D to retry."));
    console.error(error);
  }
}

async function start() {
  try {
    if (isWallpaper) await window.rhineWallpaperPropertiesReady;
    if (!params.has("text") && (!isWallpaper || wallpaperHost()?.properties.load3donstartup?.value !== false)) {
      try {
        scene = spatial.activate("archive");
        scene.setTheme(prefs.colorTheme === "dark", true);
        await scene.load();
      } catch {
        spatial.release("archive");
        graphics?.dispose();
        graphics = undefined;
        scene = undefined;
      }
    }
    if (shuttingDown) return;
    if (!scene) {
      $("#stage").dataset.textOnly = "true";
      $(".viewer-open").hidden = true;
    }
    if (scene) bindScene(scene);
    savePrefs();
    ready = true;
    changeCollection(initialFolder ? undefined : initialRoute.collection);
    const bootSelection = initialFolder ? archiveCassetteIndex(initialFolder.index) :
      initialRoute.collection === undefined && initialRoute.view === "archive" ? archiveCassetteIndex(initialRoute.index) : initialRoute.index;
    select(bootSelection, undefined, "none");
    if (scene && (initialDossier || initialRoute.index === dossierIndex)) {
      try {
        const prepared = spatial.prepare("dossier");
        prepared.attachArchive(scene.dossierPresentation());
        await prepared.warm();
      } catch (error) {
        spatial.release("dossier");
        console.error("Could not prepare dossier", error);
      }
    }
    if (shuttingDown) return;
    if (entry) entry.ready();
    else {
      if (isWallpaper) {
        // CEF allows automatic audio; never block the visual on audio policy or decoding.
        await Promise.race([
          audio.unlock(),
          new Promise((resolve) => setTimeout(resolve, 3000)),
        ]);
      }
      completeStartup(false);
    }
  } catch (error) {
    console.error(error);
    $("#loading").innerHTML =
      `<div class="error-state"><strong>${t("档案未能载入", "Unable to load the archive")}</strong><p>${t("请刷新页面重试。", "Refresh to try again.")}</p></div>`;
  }
}
function completeStartup(silent: boolean) {
  if (started || !ready || shuttingDown) return;
  started = true;
  if (silent) {
    prefs.sound = false;
    prefs.music = false;
    saveAudioPrefs();
  }
  audio.releaseEntry();
  audio.restartBoot();
  bootStart =
    performance.now() / 1000 -
    (Number(reviewParams.get("time")) || 0);
  paintIntro($("#stage"), frozenTime ?? 0, 1);
  setMode("boot");
  if (
    frozenTime === null && ((!scene && !shortcutReplay) || initialFolder || initialDossier || params.has("scene") || initialRoute.selectedFile ||
      !motionActive("boot") || (!shortcutReplay && params.get("intro") !== "1" && readLocal<number>("you-opening-v1-seen", 0) === 1))
  )
    setMode("archive");
  if (mode === "archive" && (records[selected].sectionKey === "knowledge" || records[selected].sectionKey === "observatory"))
    scene?.placeInitialSelection();
  if (initialDossier) enterDossier(initialDossier, true);
  else if (initialFolder) enterFolder(initialFolder, true);
  else if (initialRoute.view === "detail") setMode("detail", true);
  if (isWallpaper && wallpaperHost()?.properties.boot?.value === false)
    setMode("archive");
  $("#stage").inert = false;
  if (mode === "boot") bootFrame(frozenTime ?? 0);
  else if (shortcutReplay) {
    writeRoute("replace");
    notify(t("已返回档案大厅 · 开场动效已关闭", "Back in the archive · opening motion is off"));
  }
  if (archiveActive && spatial.active === "archive") scene?.update(performance.now() / 1000);
  document.documentElement.removeAttribute("data-starting");
  loading.inert = true;
  const loadingFade = loading.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: motionActive("surfaceTransitions") ? 480 : 0,
    easing: "ease-out",
    fill: "forwards",
  });
  void loadingFade.finished.then(() => {
    const restoreFocus =
      loading.contains(document.activeElement) ||
      document.activeElement === document.body;
    loading.remove();
    if (entry && restoreFocus && folderAddress) archiveFolder.focusNavigation();
    else if (entry && restoreFocus && mode !== "boot") $(".read-file").focus({ preventScroll: true });
  });
  if (archiveActive) frameRequest = requestAnimationFrame(frame);
  if (!scene && mode === "archive" && !researchActive && !folderAddress && !dossierAddress) openModal("search");
  if (archiveActive && hostedRequest) restoreHostedArchive(hostedRequest.url, hostedRequest.snapshot);
}
export function captureHostedArchive(): ArchiveSnapshot {
  const active = document.activeElement;
  return {
    focus: active instanceof HTMLElement && $("#viewport").contains(active) ? active : undefined,
    reader: mode === "detail" && renderedReaderIndex === selected
      ? { index: selected, tab: activeTab, top: $("#detail-content").scrollTop } : undefined,
    dossier: dossierAddress?.view === "reading"
      ? { index: dossierAddress.index, top: $(".dossier-document").scrollTop } : undefined,
    folder: folderAddress?.chapter
      ? { index: folderAddress.index, chapter: folderAddress.chapter, top: archiveFolder.readingScroll()?.scrollTop ?? 0 } : undefined,
  };
}

export function flushHostedArchive() {
  if (started && archiveActive && mode === "archive" && !folderAddress && !dossierAddress && !passage)
    writeRoute("replace");
}

function waitForArchiveReturn(signal: AbortSignal, duration: number, ready: () => boolean) {
  return new Promise<void>(resolve => {
    if (signal.aborted) { resolve(); return; }
    let frame = 0;
    const until = performance.now() + duration;
    const finish = () => {
      cancelAnimationFrame(frame);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const check = (now: number) => {
      if (ready() || now >= until) finish();
      else frame = requestAnimationFrame(check);
    };
    signal.addEventListener("abort", finish, { once: true });
    frame = requestAnimationFrame(check);
  });
}

/**
 * Put the live archive away without changing its stored address. The outer
 * site has already saved that address and its reader snapshot for Back.
 */
export async function collectTimeRingSource(signal: AbortSignal, onLevel: () => void) {
  if (!started || !archiveActive || !scene || signal.aborted) return [];
  if (modal) dismissModal();
  if (viewer) closeViewer();
  if (passage) finishPassage();
  clearTimeout(routeTimer);
  const hall: ArchiveAddress = {
    view: "archive", index: collection === undefined && !researchActive ? selected : dossierIndex,
  };
  if (folderAddress) {
    exitFolder(hall);
    await waitForArchiveReturn(signal, 4100, () => !folderAddress);
    if (signal.aborted) return [];
    if (folderAddress) clearFolder(hall);
  } else if (dossierAddress || dossierTransfer) {
    exitDossier(hall);
    await waitForArchiveReturn(signal, 5300, () => !dossierAddress && !dossierTransfer);
    if (signal.aborted) return [];
    if (dossierAddress || dossierTransfer) leaveDossierImmediately(hall);
  } else if (mode !== "archive") {
    setMode("archive");
    await waitForArchiveReturn(signal, 780, () => !archiveUnfold?.active);
    if (signal.aborted) return [];
  }
  if (!scene || signal.aborted) return [];
  const archive = scene;
  if (collection !== undefined || researchActive) applyArchiveAddress(hall);
  archive.setTimeRingHandoff(true);
  onLevel();
  // Give the flat wall its own beat. Never trace a frame that still has relief.
  const hold = 235;
  let flatSince: number | undefined;
  await waitForArchiveReturn(signal, 3500, () => {
    if (scene !== archive) return true;
    if (!archive.timeRingSettled) {
      flatSince = undefined;
      return false;
    }
    flatSince ??= performance.now();
    return performance.now() - flatSince >= hold;
  });
  return signal.aborted || scene !== archive || !archive.timeRingSettled ? [] : archive.projectTimeRingEdges();
}

export function releaseTimeRingSource() {
  scene?.setTimeRingHandoff(false);
}

export type { ArchiveStroke };

/** A direct manuscript visit may be the first time the GPU scene is loaded.
 * The host keeps the paper on screen until the landing frame is available. */
export async function collectArchiveReconstruction(signal: AbortSignal): Promise<ArchiveStroke[]> {
  if (!archiveActive || signal.aborted) return [];
  releaseArchiveReconstruction();
  reconstruction = signal;
  signal.addEventListener("abort", releaseArchiveReconstruction, { once: true });
  if (!started) await waitForArchiveReturn(signal, 8000, () => started || reconstruction !== signal);
  if (reconstruction !== signal) return [];
  if (!scene || !started || spatial.active !== "archive" || mode !== "archive" || collection !== undefined ||
      folderAddress || dossierAddress || researchActive || passage || modal) {
    releaseArchiveReconstruction();
    return [];
  }
  const strokes = scene.holdReconstruction();
  if (!strokes.length) releaseArchiveReconstruction();
  return strokes;
}

export function releaseArchiveReconstruction() {
  if (!reconstruction) return;
  reconstruction.removeEventListener("abort", releaseArchiveReconstruction);
  reconstruction = undefined;
  scene?.releaseReconstruction();
}

export function setArchiveActive(next: boolean) {
  if (archiveActive === next || shuttingDown) return;
  if (!next) {
    releaseArchiveReconstruction();
    rememberReader();
    archiveUnfold?.pause();
    if (modal) dismissModal();
    if (viewer) closeViewer();
    if (passage) {
      const target = passage.address;
      finishPassage();
      applyArchiveAddress(target);
    }
    if (folderAddress && folderTrip) {
      if (folderTrip.target) clearFolder(folderTrip.target);
      else enterFolder(folderAddress, true);
    } else if (folderAddress && folderClosing) enterFolder(folderAddress, true);
    if (dossierTransfer) {
      const target = dossierTransfer.destination;
      cancelDossierTransfer();
      if ("dossier" in target) paintDossier(target.dossier, true);
      else leaveDossierImmediately(target.archive);
    } else if (dossierAddress) paintDossier(dossierAddress, true);
    if (mode === "boot" && started) setMode("archive");
    clearTimeout(routeTimer);
    cancelAnimationFrame(frameRequest);
    cancelAnimationFrame(directoryRevealFrame);
    frameRequest = 0;
    previousFrameTime = 0;
    dossierMotionTime = 0;
  }
  archiveActive = next;
  audio.setHostPaused(!next);
  if (next) {
    fit();
    if (started && !frameRequest) frameRequest = requestAnimationFrame(frame);
  }
}

export function restoreHostedArchiveSnapshot(snapshot?: ArchiveSnapshot) {
  if (snapshot?.reader && mode === "detail" && snapshot.reader.index === selected) {
    const { tab, top } = snapshot.reader;
    hostedReader = snapshot.reader;
    if (activeTab !== tab) {
      activeTab = tab;
      if (renderedReaderIndex === selected) renderDetail();
    } else if (renderedReaderIndex === selected && !restoringReader) restoreReaderPosition();
  }
  if (snapshot?.dossier && dossierAddress?.view === "reading" && dossierAddress.index === snapshot.dossier.index)
    $(".dossier-document").scrollTop = snapshot.dossier.top;
  if (snapshot?.folder && folderAddress?.index === snapshot.folder.index && folderAddress.chapter === snapshot.folder.chapter) {
    folderReadingPositions.set(folderChapterKey(folderAddress), snapshot.folder.top);
    const page = archiveFolder.readingScroll();
    if (page) page.scrollTop = snapshot.folder.top;
  }
  if (snapshot?.focus?.isConnected && !snapshot.focus.closest("[inert], [hidden]"))
    snapshot.focus.focus({ preventScroll: true });
}

export function restoreHostedArchive(url: URL, snapshot?: ArchiveSnapshot, immediate = true) {
  if (!started) {
    hostedRequest = { url, snapshot };
    return;
  }
  hostedRequest = undefined;
  restoreArchiveRoute(url, immediate);
  restoreHostedArchiveSnapshot(snapshot);
}
updateSelection();
const customBackground = isWallpaper
  ? new WallpaperBackground($("#stage"), notify)
  : undefined;
function syncWallpaperBackground(retry = false) {
  customBackground?.update(
    wallpaperHost()?.properties ?? {},
    mode !== "boot" && (threeState === "off" || threeState === "loading"),
    !motionActive("surfaceTransitions"),
    retry,
  );
}
if (isWallpaper) {
  const apply = (properties: WallpaperProperties) => {
    const theme = properties.colortheme?.value;
    if (theme === "light" || theme === "dark") prefs.colorTheme = theme;
    scene?.setArchiveCoverage(
      properties.archivecoverage?.value === "extra" ||
        wallpaperHost()?.properties.archivecoverage?.value === "extra",
    );
    for (const key of ["sound", "music"] as const)
      if (typeof properties[key]?.value === "boolean")
        prefs[key] = properties[key].value as boolean;
    if (typeof properties.reduced?.value === "boolean") {
      prefs.motion = properties.reduced.value ? reducedMotion() : fullMotion();
      prefs.motionPreset = motionPresetFor(prefs.motion);
    }
    for (const key of ["soundVolume", "musicVolume"] as const) {
      const value = properties[key.toLowerCase()]?.value;
      if (typeof value === "number" && Number.isFinite(value))
        prefs[key] = Math.max(0, Math.min(1, value / 100));
    }
    const qualityProperties = { ...wallpaperHost()?.properties, ...properties };
    if (
      Object.keys(properties).some(
        (key) => key === "renderquality" || key.startsWith("quality"),
      )
    )
      prefs.rendering = wallpaperQuality(qualityProperties, prefs.rendering);
    savePrefs();
    if (
      properties.customwallpaperfile ||
      properties.customwallpaper?.value === true
    )
      syncWallpaperBackground(true);
    if (properties.boot?.value === false && started && mode === "boot")
      setMode("archive");
    // Keep an already-open settings surface in sync without replacing focused controls.
    document
      .querySelectorAll<HTMLInputElement>("[data-pref]")
      .forEach((input) => {
        const key = input.dataset.pref as
          "sound" | "music" | "quality" | "superPerformance";
        if (key in prefs) input.checked = prefs[key];
      });
    document
      .querySelectorAll<HTMLInputElement>("[data-motion]")
      .forEach((input) => {
        input.checked = prefs.motion[input.dataset.motion as MotionKey];
      });
    document
      .querySelectorAll<HTMLElement>('[data-action="motion-preset"]')
      .forEach((button) => {
        button.setAttribute(
          "aria-pressed",
          String(button.dataset.preset === prefs.motionPreset),
        );
      });
    for (const key of ["soundVolume", "musicVolume"] as const) {
      const input = document.querySelector<HTMLInputElement>(
        `[data-volume="${key}"]`,
      );
      if (input) {
        input.value = String(Math.round(prefs[key] * 100));
        input
          .closest("label")
          ?.querySelector("output")
          ?.replaceChildren(`${input.value}%`);
      }
    }
  };
  window.addEventListener("rhine-wallpaper-properties", (event) =>
    apply((event as CustomEvent<WallpaperProperties>).detail),
  );
  let pausedAt: number | undefined;
  const pause = () => {
    const paused = wallpaperHost()?.paused ?? false;
    if (paused && pausedAt === undefined) pausedAt = performance.now();
    if (!paused && pausedAt !== undefined) {
      if (started && mode === "boot")
        bootStart += (performance.now() - pausedAt) / 1000;
      pausedAt = undefined;
    }
    audio.setHostPaused(paused);
  };
  window.addEventListener("rhine-wallpaper-pause", pause);
  apply(wallpaperHost()?.properties ?? {});
  pause();
}
if (isWallpaper) {
  workbench = new Workbench(
    $("#stage"),
    () => {
      if (ready && mode !== "boot") setMode("archive");
    },
    (lane) => {
      if (ready && !modal) select(columnMemory[lane]);
    },
  );
  workbench.setMotion(prefs.motion);
  playground = new ArchivePlayground(
    $("#stage"),
    () => scene,
    () => ({
      enabled: !!workbench?.enabled && mode === "archive" && ready,
      paused:
        Boolean(modal) ||
        modalClosing ||
        Boolean(wallpaperHost()?.paused) ||
        document.hidden,
      reduced: motionIsReduced(),
    }),
    (value) => {
      musicSuppressed = value;
      configureAudio();
    },
    () => audio.play("tick"),
  );
  wallpaperEffects = new WallpaperEffects($("#stage"), () => scene);
  document.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>(
      "[data-workbench-mode]",
    );
    if (button)
      closeModal(() => {
        workbench!.setEnabled(button.dataset.workbenchMode === "workbench");
      });
  });
}
void start();
enableGamepad();
// Deterministic review controls: the running application, never a video surrogate.
if (import.meta.env.DEV) Object.assign(window, {
  atlas: {
    // The review button supplies a real user activation. Preferences stay local to this preview.
    playBootPreview: async () => {
      if (!ready || !navigator.userActivation.isActive) return false;
      const request = ++audioPreviewRequest;
      audioPreview = true;
      audio.configure({ ...prefs, sound: true });
      const unlocked = await audio.unlock();
      if (request !== audioPreviewRequest) return false;
      if (!unlocked) {
        audioPreview = false;
        configureAudio();
        return false;
      }
      replayBoot(true);
      return true;
    },
    seek: (t: number) => {
      replayingIntro = false;
      paintIntro($("#stage"), t, introPaper(t));
      setMode("boot");
      bootStart = performance.now() / 1000 - t;
      lastStep = "";
    },
    archive: () => setMode("archive"),
    detail: () => openFile(),
    select: (i: number) => select(i),
    stats: () => ({
      ...scene?.getStats(),
      dossier: dossierScene?.getStats(),
      folderLift: folderLift?.getStats(),
      research: researchActive ? { ...researchState, spatial: spatial.active === "research" } : undefined,
      threeState,
      fps: Math.round(fps),
      mode,
      ready,
      startup: started ? "started" : (entry?.phase ?? "loading"),
      motion: { reduced: motionIsReduced(), preset: prefs.motionPreset },
      bootTime:
        mode === "boot"
          ? started
            ? (frozenTime ?? performance.now() / 1000 - bootStart)
            : 0
          : null,
      selected: records[selected].id,
      saved: [...saved],
      audio: audio.stats(),
      wallpaper: isWallpaper ? wallpaperHost() : null,
    }),
  },
});
function disposeSpatialSite() {
  if (shuttingDown) return;
  shuttingDown = true;
  archiveUnfold?.dispose();
  disposeDossierPointer();
  dossierUI.dispose();
  researchUI.dispose();
  clearTimeout(routeTimer);
  window.removeEventListener("popstate", restoreStandaloneRoute);
  cancelAnimationFrame(frameRequest);
  try {
    // Prewarming can borrow the archive before becoming the active scene.
    // Restore its case before the archive releases its own resources.
    try { spatial.release("dossier"); }
    finally { spatial.dispose(); }
  } finally {
    graphics?.dispose();
    graphics = undefined;
    audio.dispose();
  }
}
window.addEventListener("pagehide", (event) => {
  if (!event.persisted) disposeSpatialSite();
});
if (import.meta.hot) import.meta.hot.dispose(disposeSpatialSite);
