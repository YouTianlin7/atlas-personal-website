import {
  AmbientLight,
  BoxGeometry,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";

export interface CourtyardScene {
  setWindowCount(count: number, lightPhase: number, animate: boolean): void;
  suspend(): void;
  dispose(): void;
}

export interface CourtyardOpening {
  left: number;
  top: number;
  width: number;
  height: number;
}

const bays = [-5.4, -0.5, 4.4].map((x, index) => ({
  x,
  width: [2.26, 2.82, 2.37][index],
  height: [2.8, 3.28, 2.8][index],
}));

export function createCourtyard(canvas: HTMLCanvasElement, locateOpenings: (openings: CourtyardOpening[]) => void): CourtyardScene {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setClearColor(0xece7da);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));

  const scene = new Scene();
  const camera = new PerspectiveCamera(37, 1, 0.1, 75);
  const point = new Vector3();
  const corner = new Vector3();
  const wall = new MeshStandardMaterial({ color: 0xd8d3c8, roughness: 0.94 });
  const recess = new MeshStandardMaterial({ color: 0xb9b0a1, roughness: 0.86 });
  const floor = new MeshStandardMaterial({ color: 0xcac1b2, roughness: 0.92 });
  const seam = new MeshStandardMaterial({ color: 0x9d9586, roughness: 0.98 });
  const bevel = new MeshStandardMaterial({ color: 0xe7dcca, roughness: 0.79 });
  const aperture = new MeshStandardMaterial({ color: 0x88816d, roughness: 0.82 });
  const materials = [wall, recess, floor, seam, bevel, aperture];
  const geometries: BoxGeometry[] = [];
  function block(width: number, height: number, depth: number, x: number, y: number, z: number, surface: MeshStandardMaterial) {
    const geometry = new BoxGeometry(width, height, depth);
    geometries.push(geometry);
    const mesh = new Mesh(geometry, surface);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }

  block(33, 0.18, 30, 0, -0.12, -0.5, floor);
  for (const x of [-7, -3.4, 0.2, 3.8, 7.4]) block(0.012, 0.002, 21, x, -0.027, -3.5, seam).castShadow = false;
  for (const z of [-4, -0.8, 2.4, 5.6, 8.8]) block(19, 0.002, 0.012, 0, -0.027, z, seam).castShadow = false;

  let wallStart = -9.15;
  for (const bay of bays) {
    const left = bay.x - bay.width / 2;
    const right = bay.x + bay.width / 2;
    const pier = left - wallStart;
    const lintel = 5.9 - bay.height - 0.27;
    block(pier, 5.9, 0.85, wallStart + pier / 2, 2.95, -4.7, wall);
    block(bay.width, lintel, 0.85, bay.x, 5.9 - lintel / 2, -4.7, wall);
    block(bay.width, 0.27, 0.9, bay.x, 0.135, -4.68, bevel);
    block(0.065, bay.height, 0.9, left + 0.035, 0.27 + bay.height / 2, -4.71, bevel);
    block(0.065, bay.height, 0.9, right - 0.035, 0.27 + bay.height / 2, -4.71, recess);
    block(bay.width, 0.06, 0.86, bay.x, 0.22 + bay.height, -4.7, recess);
    block(bay.width + 0.51, 0.052, 0.52, bay.x, 0.045, -4.07, bevel);
    wallStart = right;
  }
  block(9.4 - wallStart, 5.9, 0.85, (9.4 + wallStart) / 2, 2.95, -4.7, wall);
  block(0.82, 5.9, 14.5, -9.15, 2.95, -0.9, wall);
  block(0.66, 4.8, 9.2, 9.1, 2.4, -5.9, wall);
  block(14.5, 0.42, 4.3, -1.5, 6, -7, wall);
  block(7.7, 0.36, 1.7, -5.45, 6, -3.45, wall);
  block(4.5, 0.36, 1.7, 7.1, 6, -3.45, wall);
  block(0.52, 4.2, 22, -9.3, 2.1, -8, recess);
  block(17.3, 4.25, 0.46, 0.15, 2.13, -10.2, recess);
  block(2.2, 0.31, 0.76, -6.9, 0.17, 0.7, bevel);
  block(1.95, 0.25, 0.61, -6.9, 0.106, 0.7, recess);

  const panels = bays.map((bay, index) => {
    const surface = aperture.clone();
    materials.push(surface);
    const back = block(bay.width + 1.15, 3.74, 0.15, bay.x + 0.31, 1.75, -7.3 - index * 0.19, surface);
    back.castShadow = false;
    return surface;
  });

  scene.add(new HemisphereLight(0xebf2fa, 0xb7a58b, 1.52));
  scene.add(new AmbientLight(0xdfd5bd, 0.22));
  const sunlight = new DirectionalLight(0xffe6c1, 3.3);
  sunlight.position.set(-2.8, 13, 3);
  sunlight.target.position.set(1.2, 0, -3.4);
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(2048, 2048);
  sunlight.shadow.camera.left = -12;
  sunlight.shadow.camera.right = 12;
  sunlight.shadow.camera.top = 10;
  sunlight.shadow.camera.bottom = -10;
  sunlight.shadow.camera.near = 0.5;
  sunlight.shadow.camera.far = 33;
  sunlight.shadow.normalBias = 0.032;
  sunlight.shadow.bias = -0.0007;
  scene.add(sunlight, sunlight.target);

  let paused = false;
  let frame = 0;
  let phase = 0;
  let lastCount = -1;
  let lightPhase = 0;
  let activeBays: number[] = [];
  const dimPanel = new Color(0x9a8d75);
  const litPanel = new Color(0xb9a484);
  const openingGlow = new Color(0xa87638);

  function draw() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (paused || !width || !height) return;
    camera.aspect = width / height;
    if (canvas.width !== Math.floor(width * renderer.getPixelRatio()) || canvas.height !== Math.floor(height * renderer.getPixelRatio()))
      renderer.setSize(width, height, false);
    const compact = camera.aspect < 1.6;
    camera.position.set(compact ? 1.55 : 3.3, 3.55 + phase * 0.13, compact ? 15.9 : 12.75);
    point.set(-0.2 - phase * 0.21, 1.3, -4.0);
    camera.lookAt(point);
    camera.updateProjectionMatrix();
    sunlight.position.x = -2.8 + phase * 2.35;
    renderer.render(scene, camera);
    locateOpenings(activeBays.map(index => {
      const bay = bays[index];
      let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
      for (const x of [bay.x - bay.width / 2, bay.x + bay.width / 2]) {
        for (const y of [0.26, bay.height + 0.23]) {
          corner.set(x, y, -4.25).project(camera);
          const xPercent = (1 + corner.x) * 50;
          const yPercent = (1 - corner.y) * 50;
          left = Math.min(left, xPercent);
          top = Math.min(top, yPercent);
          right = Math.max(right, xPercent);
          bottom = Math.max(bottom, yPercent);
        }
      }
      return { left, top, width: right - left, height: bottom - top };
    }));
    canvas.dataset.ready = "true";
  }

  const observer = new ResizeObserver(draw);
  observer.observe(canvas);
  return {
    setWindowCount(count, nextPhase, animate) {
      paused = false;
      if (count === lastCount && nextPhase === lightPhase) {
        draw();
        return;
      }
      lastCount = count;
      lightPhase = nextPhase;
      activeBays = count === 1 ? [1] : count === 2 ? [0, 1] : count >= 3 ? [0, 1, 2] : [];
      panels.forEach((material, index) => {
        const visible = activeBays.includes(index);
        material.color.copy(visible ? litPanel : dimPanel);
        material.emissive.copy(openingGlow);
        material.emissiveIntensity = visible ? 0.26 : 0.05;
      });
      cancelAnimationFrame(frame);
      if (!animate || phase === nextPhase) {
        phase = nextPhase;
        draw();
        return;
      }
      const start = performance.now();
      const previous = phase;
      const shift = (now: number) => {
        const progress = Math.min(1, (now - start) / 460);
        phase = previous + (nextPhase - previous) * (1 - (1 - progress) ** 3);
        draw();
        if (progress < 1 && !paused) frame = requestAnimationFrame(shift);
      };
      frame = requestAnimationFrame(shift);
    },
    suspend() {
      paused = true;
      cancelAnimationFrame(frame);
    },
    dispose() {
      paused = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      sunlight.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
