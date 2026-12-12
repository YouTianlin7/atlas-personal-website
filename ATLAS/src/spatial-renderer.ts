import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

/** One canvas and one set of context-owned resources for the current page. */
export class SpatialRenderer {
  readonly renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  private room?: THREE.WebGLRenderTarget;
  private readonly events = new AbortController();

  constructor() {
    this.renderer.info.autoReset = false;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.domElement.addEventListener("webglcontextrestored", () => {
      this.room?.dispose();
      this.room = undefined;
    }, { signal: this.events.signal });
  }

  get environment() {
    if (!this.room) {
      const generator = new THREE.PMREMGenerator(this.renderer);
      const scene = new RoomEnvironment();
      try {
        this.room = generator.fromScene(scene, 0.04);
      } finally {
        scene.dispose();
        generator.dispose();
      }
    }
    return this.room.texture;
  }

  attach(host: HTMLElement, label: string, focusable = false) {
    const canvas = this.renderer.domElement;
    host.append(canvas);
    canvas.style.opacity = "";
    canvas.style.cursor = "";
    if (!focusable) canvas.style.touchAction = "";
    canvas.setAttribute("aria-label", label);
    if (focusable) canvas.tabIndex = 0;
    else canvas.removeAttribute("tabindex");
  }

  dispose() {
    this.events.abort();
    this.room?.dispose();
    this.room = undefined;
    this.renderer.forceContextLoss();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
