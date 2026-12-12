const $ = (selector) => document.querySelector(selector);
const scene = $("#scene");
const timeInput = $("#time");
const fixedInput = $("#fixed");
const playButton = $("#play");
const tuneInputs = [...document.querySelectorAll("[data-tune]")];
const defaults = Object.fromEntries(tuneInputs.map((input) => [input.id, Number(input.value)]));
const duration = Number(timeInput.max);
const step = 1 / 60;
const notice = $("#notice");
let time = 4.64;
let ready = false;
let playback = null;
let lastDrawRequest = 0;
let referenceUrl = "";
let pinned = null;
let capture = null;
let serial = 0;
let settings = { ...defaults, fixed: false };

function send(type, extras = {}) {
  scene.contentWindow.postMessage({ type: `atlas-review:${type}`, ...extras }, location.origin);
}

function updateControls() {
  timeInput.value = String(time);
  $("#stamp").textContent = `${time.toFixed(2)} s / ${duration.toFixed(2)} s · 帧 ${Math.round(time / step)}`;
  for (const input of tuneInputs) {
    const value = settings[input.id];
    input.value = String(value);
    const sign = value > 0 ? "+" : "";
    $(`output[for="${input.id}"]`).textContent = input.id === "yaw" || input.id === "pitch"
      ? `${sign}${value.toFixed(2)}°`
      : input.id === "roughness" ? `${sign}${value.toFixed(2)}` : `${value.toFixed(2)}×`;
  }
  fixedInput.checked = settings.fixed;
}

function requestRender() {
  if (!ready || lastDrawRequest) return;
  lastDrawRequest = requestAnimationFrame(() => {
    lastDrawRequest = 0;
    send("frame", { time, settings });
  });
}

function pause() {
  if (playback !== null) cancelAnimationFrame(playback);
  playback = null;
  playButton.textContent = "播放";
}

function seek(next) {
  time = Math.min(duration, Math.max(0, next));
  updateControls();
  requestRender();
}

function play() {
  if (playback !== null) {
    pause();
    return;
  }
  if (time >= duration) seek(0);
  playButton.textContent = "暂停";
  let previous = performance.now();
  function tick(now) {
    const delta = Math.min((now - previous) / 1000, 0.1);
    previous = now;
    seek(time + delta * Number($("#speed").value));
    if (time < duration) playback = requestAnimationFrame(tick);
    else pause();
  }
  playback = requestAnimationFrame(tick);
}

function previewImage(blob, caption) {
  if (referenceUrl) URL.revokeObjectURL(referenceUrl);
  referenceUrl = URL.createObjectURL(blob);
  const image = $("#reference");
  image.src = referenceUrl;
  image.hidden = false;
  $("#reference-placeholder").hidden = true;
  $("#reference-caption").textContent = caption;
  $("#swap").disabled = capture !== null || !pinned;
}

function captureFrame(action) {
  if (!ready || capture) return;
  pause();
  capture = { id: ++serial, action, time, settings: { ...settings }, swap: pinned };
  for (const id of ["#pin", "#swap", "#export"]) $(id).disabled = true;
  send("capture", { id: capture.id, time, settings });
}

window.addEventListener("message", ({ origin, source, data }) => {
  if (origin !== location.origin || source !== scene.contentWindow || !data) return;
  if (data.type === "atlas-review:ready") {
    ready = true;
    document.querySelectorAll("[data-ready]").forEach((input) => { input.disabled = false; });
    requestRender();
  }
  if (data.type === "atlas-review:error") {
    $("#stats").textContent = "实时场景不可用";
    notice.textContent = `加载失败：${data.reason}`;
  }
  if (data.type === "atlas-review:stats") {
    $("#stats").textContent = `${data.calls} draw calls · FOV ${data.fov.toFixed(2)}°`;
  }
  if (data.type !== "atlas-review:capture" || !capture || data.id !== capture.id) return;
  const { action, swap, time: frameTime, settings: frameSettings } = capture;
  capture = null;
  $("#pin").disabled = $("#export").disabled = false;
  if (!(data.image instanceof Blob)) {
    notice.textContent = "当前帧无法导出。请重试。";
  } else if (action === "export") {
    const download = document.createElement("a");
    download.href = URL.createObjectURL(data.image);
    download.download = `you-review-${frameTime.toFixed(2)}s.png`;
    download.click();
    setTimeout(() => URL.revokeObjectURL(download.href), 5000);
    notice.textContent = `已导出 ${frameTime.toFixed(2)} 秒的三维画面。`;
  } else {
    frameSettings.pose = data.pose;
    pinned = { time: frameTime, settings: frameSettings };
    previewImage(data.image, `快照 · ${frameTime.toFixed(2)} s`);
    if (action === "swap") {
      settings = { ...swap.settings };
      seek(swap.time);
    }
  }
  $("#swap").disabled = !pinned;
});

$("#reference-file").addEventListener("change", (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  if (file.type && !file.type.startsWith("image/")) {
    notice.textContent = "请选择图片文件。";
    return;
  }
  pinned = null;
  previewImage(file, file.name);
  event.target.value = "";
});
$("#reference").addEventListener("error", () => {
  $("#reference").hidden = true;
  $("#reference-placeholder").hidden = false;
  $("#reference-caption").textContent = "无法读取图片";
});
$("#pin").addEventListener("click", () => captureFrame("pin"));
$("#swap").addEventListener("click", () => captureFrame("swap"));
$("#export").addEventListener("click", () => captureFrame("export"));
playButton.addEventListener("click", play);
$("#previous").addEventListener("click", () => { pause(); seek(time - step); });
$("#next").addEventListener("click", () => { pause(); seek(time + step); });
timeInput.addEventListener("input", () => { pause(); seek(Number(timeInput.value)); });
for (const button of document.querySelectorAll("[data-time]")) {
  button.addEventListener("click", () => { pause(); seek(Number(button.dataset.time)); });
}
for (const input of tuneInputs) {
  input.addEventListener("input", () => {
    settings[input.id] = Number(input.value);
    updateControls();
    requestRender();
  });
}
fixedInput.addEventListener("change", () => {
  settings = { ...settings, fixed: fixedInput.checked, pose: undefined };
  requestRender();
});
$("#reset").addEventListener("click", () => {
  settings = { ...defaults, fixed: false };
  updateControls();
  requestRender();
});

const initial = new URLSearchParams(location.search).get("time");
if (initial !== null && Number.isFinite(Number(initial))) time = Number(initial);
seek(time);
scene.src = "./review-render.html";
