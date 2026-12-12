import { attachArchiveHost, type ArchiveSnapshot } from "./archive-host";
import { lang, t } from "./locale";
import { createMotionPreferences } from "./motion-preferences";
import { mountSpaceOrbit } from "./space-orbit";
import { describeUrl, spaceUrl, spaces, type Space } from "./site-route";
import { isWallpaper } from "./wallpaper";
import type { mountManuscripts } from "./manuscripts";
import type { mountTimeRing } from "./time-ring";
import "./site.css";

type HistoryMarker = { id: string; source?: string };
type Entry = HistoryMarker & {
  space: Space;
  url: URL;
  state: Record<string, unknown>;
  snapshot?: unknown;
  fromIndex?: boolean;
};
type NavigateOptions = { replace?: boolean; returnFromSource?: boolean };
type SpaceOptions = {
  navigate(target: string, options?: NavigateOptions): void;
  url(path: string): string;
};
type Room = {
  show(url: URL, snapshot: unknown, hasSource: boolean, immediate: boolean): void;
  capture(): unknown;
  suspend(): void;
  isRestorable?(): boolean;
};
const controls = new URL(location.href).searchParams;
const reference = import.meta.env.DEV && ["freeze", "time", "review"].some(key => controls.has(key));
if (isWallpaper || reference) void import("./main");
else startSite();

function startSite() {
  const titles = {
    archive: t("档案", "Archive"),
    research: t("思想手稿", "Manuscripts"),
    memory: t("时间之环", "Rings of Time"),
  };
  document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
  const viewport = document.querySelector<HTMLElement>("#viewport")!;
  viewport.hidden = true;
  const site = document.createElement("div");
  site.id = "parallel-site";
  site.innerHTML = `
    <button class="space-orbit" type="button" aria-label="${t("切换空间", "Switch space")}"></button>
    <div class="space-content">
      <main id="project-space" class="space-panel" hidden></main>
      <main id="memory-space" class="space-panel" data-time-theme="light" hidden></main>
      <div class="space-loading" role="status" hidden></div>
      <div class="space-divider" aria-hidden="true"></div>
    </div>`;
  viewport.before(site);
  const surface = site.querySelector<HTMLElement>(".space-content")!;
  surface.prepend(viewport);
  const panels = {
    archive: viewport,
    research: site.querySelector<HTMLElement>("#project-space")!,
    memory: site.querySelector<HTMLElement>("#memory-space")!,
  };
  const orbitButton = site.querySelector<HTMLButtonElement>(".space-orbit")!;
  const showDestination = mountSpaceOrbit(orbitButton);
  const loading = site.querySelector<HTMLElement>(".space-loading")!;
  const divider = site.querySelector<HTMLElement>(".space-divider")!;
  const systemMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const rooms: Partial<Record<Space, Room>> = {};
  const downloads: Partial<Record<Space, Promise<Room>>> = {};
  const entries = new Map<string, Entry>();
  const last: Partial<Record<Space, Entry>> = {};
  const displayed: Partial<Record<Space, string>> = {};
  let sequence = 0;
  let revision = 0;
  let current: Entry;
  let frame: Animation[] = [];
  let archiveUrl: URL | undefined;
  let archiveApply: typeof import("./main") | undefined;
  let timeRing: ReturnType<typeof mountTimeRing> | undefined;
  type Formation = { controller: AbortController; archive: boolean; print?: number; continueToPaper?: boolean };
  let formation: Formation | undefined;
  let timeHasFormed = false;
  let manuscripts: ReturnType<typeof mountManuscripts> | undefined;
  let manuscriptTransition: AbortController | undefined;
  let unfolded = false;
  let reconstructed = false;
  // Direct links can open either 2D room before the archive settings UI
  // exists. Read the same saved preference until that UI takes over.
  let savedReduction = false;
  try {
    const saved = JSON.parse(localStorage.getItem("atlas-settings") ?? "{}");
    savedReduction = !createMotionPreferences(saved?.motion, saved?.reduced).surfaceTransitions;
  } catch { /* The system setting works even with storage disabled. */ }
  const nextId = () => `${Date.now()}-${++sequence}`;

  function nextSpace() {
    return spaces[(spaces.indexOf(current.space) + 1) % spaces.length];
  }

  function updateOrbit() {
    const here = titles[current.space];
    const destination = nextSpace();
    const next = destination === "archive" ? t("档案大厅", "Archive Hall") : titles[destination];
    orbitButton.setAttribute("aria-label", t(`当前为${here}，切换至${next}`, `Currently in ${here}. Switch to ${next}`));
    showDestination(destination, next, reduceMotion());
  }

  function syncOrbitTheme(dark: boolean) {
    orbitButton.toggleAttribute("data-night", dark);
  }

  function makeEntry(request: URL, state = history.state, marker?: HistoryMarker): Entry {
    return { ...describeUrl(request), id: marker?.id ?? nextId(), source: marker?.source, state: state ?? {} };
  }

  function store(entry: Entry, action: "push" | "replace") {
    const state = { ...entry.state, atlasSpace: { id: entry.id, source: entry.source } };
    if (action === "push") history.pushState(state, "", entry.url);
    else history.replaceState(state, "", entry.url);
    entries.set(entry.id, entry);
  }

  function capture() {
    const room = rooms[current.space];
    if (room && displayed[current.space] === current.id) {
      current.snapshot = room.capture();
      if (room.isRestorable?.() ?? true) last[current.space] = current;
    }
    entries.set(current.id, current);
  }

  function museumLink(path: string) {
    const target = spaceUrl(path, current.url);
    return `${target.pathname}${target.search}${target.hash}`;
  }

  const options: SpaceOptions = { url: museumLink, navigate };
  function load(space: Space): Promise<Room> {
    const existing = downloads[space];
    if (existing) return existing;
    const pending = (async (): Promise<Room> => {
      if (space === "research") {
        const { mountManuscripts } = await import("./manuscripts");
        manuscripts = mountManuscripts(panels.research, {
          ...options,
          returnToIndex() {
            if (current.fromIndex) history.back();
            else navigate("/research", { replace: true });
          },
        }, reduceMotion);
        await Promise.allSettled(["48px Pinyon", "italic 30px Cormorant", "500 28px Cormorant"]
          .map(font => document.fonts.load(font)));
        return manuscripts;
      }
      if (space === "memory") {
        const { mountTimeRing } = await import("./time-ring");
        // Load the lettering while the calendar is in use, before measuring the rules.
        void load("research").catch(() => {});
        const room = timeRing = mountTimeRing(panels.memory, {
          motionReduced: reduceMotion,
          onNightChange: dark => {
            if (current.space === "memory") syncOrbitTheme(dark);
          },
        });
        return {
          show: (_url, snapshot) => room.prepare(snapshot),
          capture: room.capture,
          suspend: room.suspend,
        };
      }
      const initialUrl = current.url;
      archiveUrl = initialUrl;
      attachArchiveHost({
        initialUrl,
        active: () => current.space === "archive",
        navigate,
        replayOpening,
        write(action, state, url) {
          if (current.space !== "archive") return;
          const previous = current;
          if (action === "push") capture();
          current = makeEntry(url, state, {
            id: action === "replace" ? previous.id : nextId(),
            source: previous.source,
          });
          archiveUrl = url;
          store(current, action);
          displayed.archive = current.id;
          last.archive = current;
        },
      });
      const room = archiveApply = await import("./main");
      return {
        show(url, snapshot, _source, immediate) {
          room.setArchiveActive(true);
          if (archiveUrl?.href !== url.href) {
            archiveUrl = url;
            room.restoreHostedArchive(url, snapshot as ArchiveSnapshot | undefined, immediate);
          }
          else room.restoreHostedArchiveSnapshot(snapshot as ArchiveSnapshot | undefined);
        },
        capture: room.captureHostedArchive,
        suspend: () => room.setArchiveActive(false),
      };
    })();
    downloads[space] = pending.then(room => rooms[space] = room).catch(error => {
      delete downloads[space];
      throw error;
    });
    return downloads[space]!;
  }

  function reduceMotion() {
    return systemMotion.matches || (archiveApply
      ? viewport.querySelector("#stage")!.classList.contains("reduce-surfaces")
      : savedReduction);
  }

  function releaseArchiveForTime(keepActive: boolean) {
    archiveApply?.releaseTimeRingSource();
    panels.archive.style.removeProperty("opacity");
    if (keepActive) return;
    panels.archive.hidden = true;
    rooms.archive?.suspend();
  }

  function suspendBeforeEnter(from: Space, to: Space) {
    if (from !== to && from !== "memory" && !(from === "archive" && to === "memory")) rooms[from]?.suspend();
  }

  function finishManuscriptTransition() {
    if (!manuscriptTransition) return;
    manuscriptTransition.abort();
    manuscriptTransition = undefined;
    delete site.dataset.manuscriptTransition;
    orbitButton.removeAttribute("aria-disabled");
    manuscripts?.inscribe(1);
    panels.memory.style.removeProperty("opacity");
    panels.archive.style.removeProperty("opacity");
  }

  function enter(entry: Entry, previous?: Space, focus = false) {
    const switching = previous !== undefined && previous !== entry.space;
    const operation = ++revision;
    finishManuscriptTransition();
    frame.forEach(animation => animation.cancel());
    frame = [];
    const partialPrint = formation?.print;
    orbitButton.removeAttribute("aria-busy");
    if (formation) {
      formation.controller.abort();
      if (formation.archive) releaseArchiveForTime(entry.space === "archive");
      formation = undefined;
    }
    delete site.dataset.timeFormation;
    panels.memory.style.removeProperty("opacity");
    const reduced = reduceMotion();
    const playTime = entry.space === "memory" && !reduced && displayed.memory !== entry.id;
    const startFromArchive = playTime && previous === "archive" && archiveApply !== undefined;
    const leaveTime = switching && previous === "memory" && !reduced &&
      (panels.memory.dataset.timeReady === "true" || (entry.space === "research" && partialPrint !== undefined));
    const unfold = leaveTime && entry.space === "research";
    const rebuild = previous === "research" && entry.space === "archive" && manuscripts && !manuscripts.paper.hidden &&
      entry.url.searchParams.get("scene") === "profile" && !reduced;
    const bridge = unfold || rebuild ? new AbortController() : undefined;
    if (bridge) {
      manuscriptTransition = bridge;
      site.dataset.manuscriptTransition = unfold ? "unfold" : "rebuild";
      orbitButton.setAttribute("aria-disabled", "true");
    }
    // Settle the paper before exposing the first archive stroke, including
    // when a return interrupts the fade out of the previous night scene.
    if (entry.space === "memory" && previous === "archive") {
      timeRing?.daylight();
      panels.memory.dataset.timeTheme = "light";
    }
    const darkTime = panels.memory.dataset.timeTheme === "dark";
    const transition: Formation | undefined = playTime ? { controller: new AbortController(), archive: startFromArchive } : undefined;
    formation = transition;
    if (entry.space === "memory" && previous === "archive" && !startFromArchive) rooms.archive?.suspend();
    if (entry.space !== "memory" && !leaveTime && !panels.memory.hidden) rooms.memory?.suspend();
    if (startFromArchive) {
      // The room will temporarily put the selection away. Force a full route
      // restore on return even if the saved archive URL still matches.
      archiveUrl = undefined;
      panels.memory.style.opacity = "0";
      site.dataset.timeFormation = "stow";
    }
    site.dataset.space = entry.space;
    for (const space of spaces) {
      const leaving = (space === "archive" && startFromArchive) || (space === "memory" && leaveTime) || (space === "research" && !!rebuild);
      panels[space].hidden = space !== entry.space && !leaving;
      panels[space].inert = space !== entry.space || !!bridge;
    }
    const edges = transition && startFromArchive
      ? archiveApply!.collectTimeRingSource(transition.controller.signal, () => {
        if (revision === operation && !transition.controller.signal.aborted)
          site.dataset.timeFormation = "level";
      }) : Promise.resolve([]);
    document.title = `You · ${titles[entry.space]}`;
    const panel = panels[entry.space];
    const existing = rooms[entry.space];
    loading.hidden = Boolean(existing) || startFromArchive || !!bridge;
    loading.textContent = t(`正在打开${titles[entry.space]}…`, `Opening ${titles[entry.space].toLowerCase()}…`);
    syncOrbitTheme(darkTime && ((entry.space === "memory" && !startFromArchive) || leaveTime));
    updateOrbit();
    if (leaveTime && !unfold) {
      const duration = 460;
      const fade = panels.memory.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration, easing: "ease-in-out", fill: "forwards",
      });
      frame.push(fade);
      window.setTimeout(() => {
        if (revision === operation) syncOrbitTheme(false);
      }, duration / 2);
      void fade.finished.then(() => {
        if (revision !== operation) return;
        panels.memory.hidden = true;
        rooms.memory?.suspend();
        fade.cancel();
      }, () => {});
    }
    if (switching && entry.space !== "memory" && !bridge) {
      const direction = spaces.indexOf(entry.space) > spaces.indexOf(previous) ? 1 : -1;
      frame.push(panel.animate([
        { opacity: reduced ? .7 : .36, transform: reduced ? "none" : `translateX(${direction * 36}px)` },
        { opacity: 1, transform: "none" },
      ], { duration: reduced ? 100 : 620, easing: "cubic-bezier(.22,.74,.28,1)" }));
      if (!reduced) frame.push(divider.animate([
        { opacity: 0, transform: `translateX(${direction * 38}vw)` },
        { opacity: .8, offset: .3 },
        { opacity: 0, transform: `translateX(${direction * -28}vw)` },
      ], { duration: 540, easing: "cubic-bezier(.3,.5,.5,1)" }));
    }
    const animations = frame;
    const display = async (room: Room) => {
      if (revision !== operation) return;
      loading.hidden = true;
      displayed[entry.space] = entry.id;
      const retainFocus = switching && document.activeElement === orbitButton;
      room.show(entry.url, entry.snapshot, Boolean(entry.source && entries.has(entry.source)), previous !== "archive");
      if (bridge && manuscripts) {
        const { signal } = bridge;
        const book = manuscripts;
        try {
          if (unfold && timeRing && !book.paper.hidden) {
            book.inscribe(0);
            const { animateUnfold } = await import("./manuscript-unfold");
            if (signal.aborted) return;
            let daylight = !darkTime;
            await animateUnfold({
              host: surface, memory: panels.memory, ring: timeRing, signal, short: unfolded,
              reduced: reduceMotion, lines: book.lines(), exposure: partialPrint,
              paint(progress) {
                if (!daylight && progress >= .305) {
                  daylight = true;
                  syncOrbitTheme(false);
                }
                book.inscribe(progress);
              },
            });
            if (!signal.aborted) unfolded = true;
          } else if (rebuild && archiveApply) {
            const [{ reconstruct }, strokes] = await Promise.all([
              import("./manuscript-reconstruct"), archiveApply.collectArchiveReconstruction(signal),
            ]);
            if (signal.aborted) return;
            await reconstruct({
              host: surface, paper: book.paper, rules: book.lines(), strokes, signal,
              short: reconstructed, reduced: reduceMotion,
            });
            if (!signal.aborted) reconstructed = true;
          }
        } catch (error) {
          console.error(error);
        } finally {
          if (revision === operation) {
            if (unfold) {
              syncOrbitTheme(false);
              panels.memory.hidden = true;
              rooms.memory?.suspend();
            } else {
              panels.research.hidden = true;
              archiveApply?.releaseArchiveReconstruction();
            }
            finishManuscriptTransition();
            panel.inert = false;
          }
        }
        if (revision !== operation) return;
      }
      if (entry.space === "memory" && timeRing) {
        const ring = timeRing;
        if (transition) {
          const [{ animateTimeRingFormation }, sourceEdges] = await Promise.all([import("./time-ring-formation"), edges]);
          if (revision !== operation || transition.controller.signal.aborted) return;
          await animateTimeRingFormation({
            host: surface,
            edges: sourceEdges,
            traces: ring.traces(),
            project: ring.project,
            signal: transition.controller.signal,
            short: timeHasFormed,
            dark: darkTime,
            reduced: reduceMotion,
            paint(result) {
              const ready = result.phase === "ready";
              ring.setFormation(result.material, ready, result);
              site.dataset.timeFormation = result.phase;
              if (result.material) {
                transition.print = result.print;
                if (transition.continueToPaper) queueMicrotask(() => {
                  if (revision === operation) selectSpace("research");
                });
              }
              if (!startFromArchive) return;
              panels.memory.style.opacity = String(result.paper);
              if (transition.archive) {
                if (result.archive <= 0) {
                  releaseArchiveForTime(false);
                  transition.archive = false;
                } else panels.archive.style.opacity = String(result.archive);
              }
            },
          });
          if (revision !== operation || transition.controller.signal.aborted) return;
          formation = undefined;
          panels.memory.style.removeProperty("opacity");
        } else {
          ring.setFormation(1, true);
          site.dataset.timeFormation = "ready";
        }
        timeHasFormed = true;
      }
      if (retainFocus) requestAnimationFrame(() => {
        if (revision === operation && (panel.contains(document.activeElement) || document.activeElement === document.body))
          orbitButton.focus({ preventScroll: true });
      });
      if (room.isRestorable?.() ?? true) last[entry.space] = current;
      await Promise.allSettled(animations.map(animation => animation.finished));
      if (revision !== operation) return;
      if (focus && !panel.contains(document.activeElement) && document.activeElement !== orbitButton) {
        const heading = panel.querySelector<HTMLElement>("h1, [role=heading]");
        if (heading) {
          if (!heading.hasAttribute("tabindex")) heading.tabIndex = -1;
          heading.focus({ preventScroll: true });
        } else orbitButton.focus({ preventScroll: true });
      }
    };
    void (existing ? display(existing) : load(entry.space).then(display)).catch(error => {
      if (revision !== operation) return;
      console.error(error);
      if (bridge) {
        finishManuscriptTransition();
        if (unfold) rooms.memory?.suspend();
        panels[unfold ? "memory" : "research"].hidden = true;
        panel.inert = false;
      }
      if (transition?.archive) {
        releaseArchiveForTime(false);
        transition.archive = false;
      }
      if (entry.space === "memory") syncOrbitTheme(darkTime);
      if (entry.space === "memory" && timeRing) {
        formation = undefined;
        orbitButton.removeAttribute("aria-busy");
        panels.memory.style.removeProperty("opacity");
        site.dataset.timeFormation = "ready";
        timeRing.setFormation(1, true);
        if (transition?.continueToPaper) selectSpace("research");
        return;
      }
      loading.hidden = false;
      loading.textContent = t("页面未能加载。请刷新重试。", "The page couldn’t load. Refresh to try again.");
    });
  }

  function navigate(target: string, { replace = false, returnFromSource = false }: NavigateOptions = {}, viaNav = false) {
    const source = returnFromSource && current.source ? entries.get(current.source) : undefined;
    if (returnFromSource && !source) return;
    const resolved = source ?? makeEntry(spaceUrl(target, current.url), {});
    const switching = resolved.space !== current.space;
    if (viaNav && !switching) return;
    if (!source && resolved.url.href === current.url.href) return;
    if (switching && current.space === "archive") archiveApply?.flushHostedArchive();
    capture();
    const previous = current;
    suspendBeforeEnter(previous.space, resolved.space);
    current = {
      ...resolved,
      id: replace ? previous.id : nextId(),
      source: source ? source.source : switching && !viaNav ? previous.id : switching ? resolved.source : previous.source,
      snapshot: resolved.snapshot ?? (switching ? undefined : previous.snapshot),
      fromIndex: !switching && !replace && /^\/research\/?$/.test(previous.url.pathname) && !manuscripts?.paper.hidden,
    };
    store(current, replace ? "replace" : "push");
    enter(current, previous.space, switching);
  }

  function selectSpace(space: Space) {
    if (space === current.space) return;
    if (manuscriptTransition) return;
    // A second click while the orbits are being drawn used to skip the
    // unfolding entirely. Continue from the first complete outline instead.
    if (space === "research" && current.space === "memory" && formation && formation.print === undefined && !reduceMotion()) {
      formation.continueToPaper = true;
      orbitButton.setAttribute("aria-busy", "true");
      return;
    }
    if (space === "archive" && current.space === "research") {
      // The mesh returns to the hall camera. Back still restores a deep archive visit.
      navigate("/?scene=profile", {}, true);
      return;
    }
    const remembered = last[space];
    if (!remembered) {
      navigate(space === "archive" ? "/" : `/${space}`, {}, true);
      return;
    }
    if (current.space === "archive") archiveApply?.flushHostedArchive();
    capture();
    const previous = current;
    suspendBeforeEnter(previous.space, space);
    current = { ...remembered, id: nextId(), url: spaceUrl(space === "research" ? "/research" : remembered.url.href, previous.url) };
    store(current, "push");
    enter(current, previous.space, true);
  }

  orbitButton.addEventListener("click", () => selectSpace(nextSpace()));

  function replayOpening() {
    // Load the ordinary startup entry so every space starts with a fresh opening.
    location.assign(spaceUrl("/?intro=replay", current.url).href);
  }

  // Capture before local controls handle keys, including the dossier directory.
  window.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.repeat ||
        event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key.toLowerCase();
    // Honor the typed Latin letter on remapped layouts, and fall back to the
    // physical key when an input source reports a non-Latin or unknown key.
    if (key !== "y" && (event.code !== "KeyY" || /^[a-z]$/.test(key))) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable ||
        target.closest('textarea, select, [role="textbox"]'))) return;
    if (target instanceof HTMLInputElement &&
        !["button", "checkbox", "radio", "range", "reset", "submit"].includes(target.type)) return;
    event.preventDefault();
    replayOpening();
  }, { capture: true });

  window.addEventListener("popstate", () => {
    capture();
    const previous = current;
    const marker = history.state?.atlasSpace as HistoryMarker | undefined;
    const request = new URL(location.href);
    const visited = marker && entries.get(marker.id);
    current = visited?.url.href === request.href ? visited : makeEntry(request, history.state, marker);
    suspendBeforeEnter(previous.space, current.space);
    if (!visited || current.url.href !== request.href) store(current, "replace");
    enter(current, previous.space, previous.space !== current.space);
  });
  document.addEventListener("visibilitychange", () => {
    if (manuscriptTransition) {
      if (document.hidden) enter(current);
      return;
    }
    if (current.space === "archive" || !rooms[current.space]) return;
    if (document.hidden) {
      capture();
      rooms[current.space]?.suspend();
      formation?.controller.abort();
    } else enter(current);
  });

  const fallback = controls.get("spacePath");
  const requested = fallback && /^\/(?:research|memory)(?:[\/?#]|$)/.test(fallback)
    ? new URL(fallback, location.origin) : new URL(location.href);
  current = makeEntry(requested, history.state, history.state?.atlasSpace);
  store(current, "replace");
  systemMotion.addEventListener("change", updateOrbit);
  const archiveStage = viewport.querySelector("#stage");
  if (archiveStage) new MutationObserver(updateOrbit).observe(archiveStage, { attributes: true, attributeFilter: ["class"] });
  enter(current);
  if (current.space !== "archive") document.documentElement.removeAttribute("data-starting");
}
