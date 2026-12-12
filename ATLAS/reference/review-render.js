import { DirectionalLight, MathUtils, Mesh, Spherical, Vector3 } from "three";
import { ArchiveScene } from "../src/scene.ts";
import { smooth } from "../src/motion.ts";

const container = document.querySelector("#scene");
const status = document.querySelector("#status");
const start = 21.92;
const duration = 13.08;
const defaults = { yaw: 0, pitch: 0, fov: 1, exposure: 1, lighting: 1, roughness: 0, fixed: false };
let time = 4.64;
let tuning = { ...defaults };
let archive;
let frame;
let queued = false;
let frozenPose;
let capturePose;
let drawCount = 0;

function send(type, extras = {}) {
  window.parent.postMessage({ type: `atlas-review:${type}`, ...extras }, location.origin);
}

function installProbe() {
  // The main site never installs these dev-only camera and render probes.
  const camera = archive.camera;
  const project = camera.updateProjectionMatrix.bind(camera);
  const lookAt = camera.lookAt.bind(camera);
  const aim = new Vector3();
  const orbit = new Spherical();
  const vector = new Vector3();
  const pivot = new Vector3();
  const roughness = { value: 0 };
  const probedMaterials = new Set();
  archive.scene.traverse((object) => {
    if (!(object instanceof Mesh) || object.name === "archive-floor") return;
    const material = object.material;
    if (!material.isMeshStandardMaterial || probedMaterials.has(material)) return;
    probedMaterials.add(material);
    // Apply after the glass reveal shader computes its own roughness.
    const originalCompile = material.onBeforeCompile.bind(material);
    const originalKey = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      originalCompile(shader, renderer);
      shader.uniforms.atlasReviewRoughness = roughness;
      shader.fragmentShader = "uniform float atlasReviewRoughness;\n" + shader.fragmentShader.replace(
        "#include <metalnessmap_fragment>",
        "roughnessFactor = clamp(roughnessFactor + atlasReviewRoughness, 0.02, 1.0);\n#include <metalnessmap_fragment>",
      );
    };
    material.customProgramCacheKey = () => `${originalKey}-atlas-review`;
  });
  let originalExposure = 1;
  let originalEnvironment = 1;
  const lights = new Map();
  let drawing = false;

  camera.lookAt = (value, y, z) => {
    if (value instanceof Vector3) aim.copy(value);
    else aim.set(value, y, z);
    lookAt(value, y, z);
  };
  camera.updateProjectionMatrix = () => {
    if (!drawing) return project();
    const dynamicPose = { position: camera.position.toArray(), aim: aim.toArray(), fov: camera.fov };
    if (tuning.fixed) frozenPose ??= tuning.pose ?? dynamicPose;
    else frozenPose = undefined;
    capturePose = frozenPose;
    const pose = frozenPose ?? dynamicPose;
    if (frozenPose || tuning.yaw || tuning.pitch) {
      pivot.fromArray(pose.aim);
      orbit.setFromVector3(vector.fromArray(pose.position).sub(pivot));
      orbit.theta += MathUtils.degToRad(tuning.yaw);
      orbit.phi -= MathUtils.degToRad(tuning.pitch);
      camera.position.copy(vector.setFromSpherical(orbit.makeSafe()).add(pivot));
      lookAt(pivot);
    }
    camera.fov = pose.fov * tuning.fov;
    originalExposure = archive.renderer.toneMappingExposure;
    originalEnvironment = archive.scene.environmentIntensity;
    archive.renderer.toneMappingExposure *= tuning.exposure;
    archive.scene.environmentIntensity *= tuning.lighting;
    roughness.value = tuning.roughness;
    if (tuning.lighting !== 1) {
      archive.scene.traverse((object) => {
        if (!(object instanceof DirectionalLight)) return;
        lights.set(object, object.intensity);
        object.intensity *= tuning.lighting;
      });
    }
    project();
  };

  return (cinematic, afterDraw) => {
    drawing = true;
    try {
      archive.update(performance.now() / 1000, cinematic);
      afterDraw?.();
    } finally {
      drawing = false;
      for (const [light, intensity] of lights) light.intensity = intensity;
      lights.clear();
      archive.renderer.toneMappingExposure = originalExposure;
      archive.scene.environmentIntensity = originalEnvironment;
    }
  };
}

function applyFrame(data) {
  time = Math.min(duration, Math.max(0, data.time));
  const previous = tuning;
  tuning = { ...defaults, ...data.settings };
  if (!tuning.fixed || !previous.fixed || JSON.stringify(previous.pose) !== JSON.stringify(tuning.pose)) {
    frozenPose = undefined;
  }
}

function draw(captureId) {
  if (!frame) return;
  const shot = start + time;
  const zoom = 0.55 * smooth((shot - 27.3) / 1.65) + 0.45 * smooth((shot - 29) / 5);
  const pose = () => capturePose ? structuredClone(capturePose) : undefined;
  frame({ reveal: 1, lift: 0, zoom, time: shot }, () => {
    if (captureId === undefined) return;
    const cameraPose = pose();
    archive.renderer.domElement.toBlob((image) => {
      send("capture", { id: captureId, image, pose: cameraPose });
    }, "image/png");
  });
  // Limit DOM updates in the parent when the slider is dragged continuously.
  if (++drawCount % 4 === 1 || captureId !== undefined) {
    send("stats", { calls: archive.renderer.info.render.calls, fov: archive.camera.fov });
  }
}

function queueDraw() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    draw();
  });
}

window.addEventListener("message", ({ origin, source, data }) => {
  if (origin !== location.origin || source !== window.parent || !frame || !data || !Number.isFinite(data.time)) return;
  if (data.type === "atlas-review:frame") {
    applyFrame(data);
    queueDraw();
  } else if (data.type === "atlas-review:capture") {
    applyFrame(data);
    try { draw(data.id); }
    catch (error) {
      console.error(error);
      send("capture", { id: data.id, image: null });
    }
  }
});

try {
  archive = new ArchiveScene(container);
  await archive.load();
  archive.setMode("hidden");
  frame = installProbe();
  const resizeObserver = new ResizeObserver(() => {
    archive.resize();
    queueDraw();
  });
  resizeObserver.observe(container);
  window.addEventListener("pagehide", (event) => {
    if (event.persisted) return;
    resizeObserver.disconnect();
    archive.dispose();
  }, { once: true });
  draw();
  status.hidden = true;
  send("ready");
} catch (error) {
  archive?.dispose();
  status.textContent = "三维场景无法载入";
  send("error", { reason: error.message });
  console.error(error);
}
