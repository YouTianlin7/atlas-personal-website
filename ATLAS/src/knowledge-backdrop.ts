import * as THREE from "three";

/** A single retained hall frame; the moving desk never redraws the glass array. */
export class KnowledgeBackdrop {
  private readonly target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: false,
  });
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material = new THREE.MeshBasicMaterial({
    map: this.target.texture, transparent: true, depthTest: false, depthWrite: false,
  });
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
  private readonly size = new THREE.Vector2();
  private exposure = 1;
  private captured = false;
  private disposed = false;

  constructor() {
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  async warmup(renderer: THREE.WebGLRenderer, source: THREE.Scene, camera: THREE.Camera) {
    if (this.disposed) return;
    await this.preserveRenderer(renderer, () => {
      this.resizeTarget(renderer);
      renderer.initRenderTarget(this.target);
      // The quad is eventually presented on screen, even if the caller was
      // rendering into a post-processing target when warmup began.
      renderer.setRenderTarget(null);
      return renderer.compileAsync(this.scene, this.camera);
    });
    if (this.disposed) return;
    // Offscreen output has a different color/tone-mapping shader key. Compile
    // that variant before the first click as well as the visible desk variant.
    await this.preserveRenderer(renderer, () => {
      renderer.setRenderTarget(this.target);
      return renderer.compileAsync(source, camera);
    });
  }

  capture(renderer: THREE.WebGLRenderer, source: THREE.Scene, camera: THREE.Camera) {
    if (this.disposed) return;
    // A failed draw or resize must not expose a stale/partially drawn texture.
    this.captured = false;
    const exposure = renderer.toneMappingExposure;
    this.preserveRenderer(renderer, () => {
      this.resizeTarget(renderer);
      renderer.setRenderTarget(this.target);
      renderer.autoClear = true;
      renderer.render(source, camera);
    });
    this.exposure = exposure;
    this.scene.background = source.background instanceof THREE.Color ? source.background.clone() : new THREE.Color("#e9e6df");
    this.captured = true;
  }

  render(renderer: THREE.WebGLRenderer, opacity: number) {
    if (this.disposed || !this.captured || !Number.isFinite(opacity) || opacity <= .001) return false;
    this.material.opacity = Math.min(1, opacity);
    this.preserveRenderer(renderer, () => {
      renderer.autoClear = true;
      renderer.toneMappingExposure = this.exposure;
      renderer.render(this.scene, this.camera);
    });
    return true;
  }

  private resizeTarget(renderer: THREE.WebGLRenderer) {
    renderer.getDrawingBufferSize(this.size);
    const width = Math.max(1, Math.floor(this.size.x));
    const height = Math.max(1, Math.floor(this.size.y));
    if (width !== this.target.width || height !== this.target.height) this.captured = false;
    this.target.setSize(width, height);
  }

  /** Restore synchronously, including before an asynchronous compile settles. */
  private preserveRenderer<T>(renderer: THREE.WebGLRenderer, action: () => T): T {
    const target = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace();
    const mip = renderer.getActiveMipmapLevel();
    const autoClear = renderer.autoClear;
    const exposure = renderer.toneMappingExposure;
    try { return action(); }
    finally {
      try { renderer.setRenderTarget(target, face, mip); }
      finally {
        renderer.autoClear = autoClear;
        renderer.toneMappingExposure = exposure;
      }
    }
  }

  clear() { this.captured = false; }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.clear();
    this.target.dispose(); this.material.dispose(); this.quad.geometry.dispose();
  }
}
