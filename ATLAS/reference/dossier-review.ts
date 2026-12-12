import { DossierScene } from "../src/dossier-scene";
import { dossierTiming } from "../src/dossier-kinematics";
import { DossierUI } from "../src/dossier-ui";
import { dossierDocuments, dossierId } from "../src/dossier-data";
import { records } from "../src/data";
import { ArchiveScene } from "../src/scene";
import { SpatialRenderer } from "../src/spatial-renderer";
import { brandHeading } from "../src/brand";
import { lang } from "../src/locale";
import "../src/atlas.css";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const controls = $<HTMLFieldSetElement>("review-controls");
const stage = $("stage");
const status = $("status");
const opening = $<HTMLInputElement>("opening");
const reading = $<HTMLInputElement>("reading");
const angle = $<HTMLInputElement>("angle");
const sheet = $<HTMLSelectElement>("document");
const layout = $<HTMLSelectElement>("layout");
const speed = $<HTMLSelectElement>("speed");
const layouts = { desktop: [1920, 1080], compact: [900, 640], portrait: [390, 844] } as const;

function setup() {
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  stage.querySelector(".brand")!.innerHTML = brandHeading;
  sheet.replaceChildren(...dossierDocuments.map((document, index) => new Option(`${document.id} · ${document.title}`, String(index))));
  const ui = new DossierUI($("dossier-root"));
  const graphics = new SpatialRenderer();
  let scene: DossierScene;
  try {
    scene = new DossierScene(ui.canvasHost, graphics, dossierDocuments, ui.readingSurface);
    scene.activate();
  } catch (error) {
    graphics.dispose();
    throw error;
  }
  let frame = 0;
  let motion: { from: number; to: number; time: number; duration: number; slider: HTMLInputElement } | undefined;

  function draw() {
    const selected = Number(sheet.value);
    const open = Number(opening.value);
    const read = Number(reading.value);
    const offset = Number(angle.value);
    $("opening-value").textContent = open.toFixed(3);
    $("reading-value").textContent = read.toFixed(3);
    $("angle-value").textContent = `${offset.toFixed(1)}°`;
    const view = open < 0.6 ? "overview" : read > 0 ? "reading" : "orbit";
    stage.dataset.dossier = view;
    const focused = document.activeElement as HTMLElement | null;
    ui.setView(view, selected);
    if (focused && controls.contains(focused) && document.activeElement !== focused)
      focused.focus({ preventScroll: true });
    ui.setProgress(open, read);
    scene.update({
      opening: open,
      reading: read,
      angle: offset * Math.PI / 180 - selected * 2 * Math.PI / dossierDocuments.length,
      selected,
      theme: 0,
    });
  }

  function fit() {
    const kind = layout.value as keyof typeof layouts;
    const [width, height] = layouts[kind];
    const scale = Math.min(1, $("review-frame").clientWidth / width);
    stage.dataset.layout = kind;
    stage.style.width = `${width}px`;
    stage.style.height = `${height}px`;
    stage.style.transform = `scale(${scale})`;
    stage.style.setProperty("--stage-scale", String(scale));
    $("review-window").style.width = `${width * scale}px`;
    $("review-window").style.height = `${height * scale}px`;
    scene.resize();
    draw();
  }

  function pause() {
    motion = undefined;
    cancelAnimationFrame(frame);
  }

  function tick(now: number) {
    if (!motion) return;
    const ratio = Math.min(1, (now - motion.time) / motion.duration);
    motion.slider.value = String(motion.from + (motion.to - motion.from) * ratio);
    draw();
    if (ratio < 1) frame = requestAnimationFrame(tick);
    else pause();
  }

  function play(slider: HTMLInputElement, from: number, to: number, seconds: number) {
    pause();
    motion = { from, to, time: performance.now(), duration: 1000 * seconds * Math.abs(to - from) / Number(speed.value), slider };
    frame = requestAnimationFrame(tick);
  }

  function pose(open: number, read: number, offset = 0) {
    pause();
    opening.value = String(open);
    reading.value = String(read);
    angle.value = String(offset);
    draw();
  }

  const observer = new ResizeObserver(fit);
  observer.observe($("review-frame"));
  layout.addEventListener("change", fit);
  for (const control of [opening, reading, angle, sheet])
    control.addEventListener("input", () => { pause(); draw(); });
  $("presets").addEventListener("click", event => {
    const button = (event.target as Element).closest<HTMLButtonElement>("[data-pose]");
    if (!button) return;
    const [open, read, offset] = button.dataset.pose!.split(",").map(Number);
    pose(open, read, offset);
  });
  $("open-play").addEventListener("click", () => { pose(0, 0); play(opening, 0, 1, dossierTiming.opening); });
  $("close-play").addEventListener("click", () => { pose(1, 0); play(opening, 1, 0, dossierTiming.closing); });
  $("read-play").addEventListener("click", () => { pose(1, 0); play(reading, 0, 1, dossierTiming.reading); });
  $("pause").addEventListener("click", pause);
  $("dossier-root").addEventListener("click", event => {
    const button = (event.target as Element).closest<HTMLButtonElement>("[data-dossier-action], [data-dossier-select]");
    if (!button) return;
    if (button.dataset.dossierSelect !== undefined) {
      sheet.value = button.dataset.dossierSelect;
      pose(1, 0);
      return;
    }
    const action = button.dataset.dossierAction;
    if (action === "open") play(opening, Number(opening.value), 1, dossierTiming.opening);
    else if (action === "read") play(reading, Number(reading.value), 1, dossierTiming.reading);
    else if (action === "back" && Number(reading.value) > 0) play(reading, Number(reading.value), 0, dossierTiming.reading);
    else if (action === "back" && Number(opening.value) > 0) play(opening, Number(opening.value), 0, dossierTiming.closing);
    else if (action === "back") location.assign("/?scene=profile");
    else if (action === "prev" || action === "next") {
      sheet.value = String((sheet.selectedIndex + (action === "prev" ? -1 : 1) + dossierDocuments.length) % dossierDocuments.length);
      draw();
    }
  });
  function exportPNG(canvas: HTMLCanvasElement, filename: string) {
    canvas.toBlob(blob => {
      if (!blob) { status.textContent = "Could not capture the scene."; return; }
      const address = URL.createObjectURL(blob);
      const download = document.createElement("a");
      download.href = address;
      download.download = filename;
      download.click();
      setTimeout(() => URL.revokeObjectURL(address), 1000);
      status.textContent = `Exported ${filename}`;
    });
  }
  $("export").addEventListener("click", () => {
    scene.resize();
    draw();
    exportPNG(graphics.renderer.domElement, `you-dossier-${layout.value}-${Number(opening.value).toFixed(3)}-${Number(reading.value).toFixed(3)}.png`);
  });
  $("contact-sheet").addEventListener("click", async () => {
    const poses = Array.from($("presets").querySelectorAll<HTMLButtonElement>("[data-pose]"));
    const source = graphics.renderer.domElement;
    const sheetImage = document.createElement("canvas");
    const columns = 2;
    const width = 720;
    const height = Math.round(width * source.height / source.width);
    const gutter = 18;
    const caption = 43;
    const header = 78;
    sheetImage.width = columns * width + (columns + 1) * gutter;
    sheetImage.height = header + Math.ceil((poses.length + 2) / columns) * (height + caption) + gutter;
    const ink = sheetImage.getContext("2d");
    if (!ink) { status.textContent = "Could not create the keyframe sheet."; return; }
    ink.fillStyle = "#ece9e2";
    ink.fillRect(0, 0, sheetImage.width, sheetImage.height);
    ink.fillStyle = "#242620";
    ink.font = "29px Georgia, serif";
    ink.fillText("You · Personal Dossier", gutter, 38);
    ink.fillStyle = "#615e54";
    ink.font = "15px system-ui, sans-serif";
    ink.fillText(`Opening and return · ${dossierDocuments[sheet.selectedIndex].id} · ${layout.selectedOptions[0].textContent}`, gutter, 61);
    const previous = [Number(opening.value), Number(reading.value), Number(angle.value)] as const;
    const archiveHost = document.createElement("div");
    archiveHost.className = "dossier-canvas";
    stage.prepend(archiveHost);
    pause();
    controls.disabled = true;
    stage.inert = true;
    status.textContent = "Rendering the hall and dossier keyframes…";
    let archive: ArchiveScene | undefined;
    const capture = (index: number, label: string) => {
      const x = gutter + index % columns * (width + gutter);
      const y = header + Math.floor(index / columns) * (height + caption);
      // Copy straight after rendering, before WebGL clears its presentation buffer.
      ink.drawImage(source, x, y, width, height);
      ink.fillStyle = "#242620";
      ink.fillText(`${String(index + 1).padStart(2, "0")}  ${label}`, x, y + height + 24);
    };
    try {
      archive = new ArchiveScene(archiveHost, undefined, false, "atlas", graphics);
      await archive.load();
      const profile = records.findIndex(record => record.id === dossierId);
      if (profile < 0) throw new Error("Missing the central archive's Profile record.");
      const hall = archive;
      let time = performance.now() / 1000;
      function advance(steps: number) {
        for (let step = 0; step < steps; step++) {
          time += 0.05;
          hall.update(time);
        }
      }

      scene.deactivate();
      hall.activate();
      hall.setReduced(true);
      hall.setMode("archive");
      hall.revealImmediately();
      hall.select(profile);
      advance(7);
      capture(0, "Hall · Profile selected");

      hall.deactivate();
      scene.activate();
      poses.forEach((preset, index) => {
        const [open, read, offset] = preset.dataset.pose!.split(",").map(Number);
        scene.resize();
        pose(open, read, offset);
        capture(index + 1, preset.textContent ?? "");
      });

      scene.deactivate();
      hall.activate();
      hall.setMode("detail");
      advance(7);
      hall.setReduced(false);
      hall.setMode("archive");
      advance(9);
      capture(poses.length + 1, "Return to hall");
      exportPNG(sheetImage, `you-dossier-keyframes-${layout.value}.png`);
    } catch (error) {
      status.textContent = "Could not render the keyframe sheet.";
      console.error(error);
    } finally {
      archive?.dispose();
      scene.activate();
      archiveHost.remove();
      pose(...previous);
      stage.inert = false;
      controls.disabled = false;
    }
  });
  window.addEventListener("pagehide", event => {
    if (event.persisted) return;
    observer.disconnect();
    pause();
    scene.deactivate();
    scene.dispose();
    graphics.dispose();
  });
  fit();
  controls.disabled = false;
  status.textContent = "Live model. Use the sliders to inspect or export a frame.";
}

try {
  setup();
} catch (error) {
  status.textContent = "Unable to render the dossier preview.";
  console.error(error);
}
