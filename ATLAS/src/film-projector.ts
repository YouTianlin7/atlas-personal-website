import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { CASSETTE, createAtlasCassette } from "./atlas-cassette";
import { disposeThreeTree } from "./three-resources";

type ProjectorFrame = { lens: { x: number; y: number } };
const mix = THREE.MathUtils.lerp;
const clamp = (value: number) => THREE.MathUtils.clamp(value, 0, 1);
const smooth = (value: number) => value * value * (3 - 2 * value);
const turn = Math.PI * 2;

function box(width: number, height: number, depth: number, radius: number, material: THREE.Material) {
  return new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 2, radius), material);
}

function axialCylinder(radius: number, depth: number, material: THREE.Material, segments = 48) {
  const geometry = new THREE.CylinderGeometry(radius, radius, depth, segments);
  geometry.rotateX(Math.PI / 2);
  return new THREE.Mesh(geometry, material);
}

function reelFlange(radius: number, windows: number) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, radius, 0, turn, false);
  const stride = turn / windows;
  const inside = .36 * radius;
  const outside = .79 * radius;
  for (let window = 0; window < windows; window++) {
    const begin = window * stride + .19;
    const end = (window + 1) * stride - .19;
    const hole = new THREE.Path();
    hole.moveTo(inside * Math.cos(begin), inside * Math.sin(begin));
    hole.lineTo(outside * Math.cos(begin), outside * Math.sin(begin));
    hole.absarc(0, 0, outside, begin, end, false);
    hole.lineTo(inside * Math.cos(end), inside * Math.sin(end));
    hole.absarc(0, 0, inside, end, begin, true);
    hole.closePath();
    shape.holes.push(hole);
  }
  return new THREE.ExtrudeGeometry(shape, {
    depth: .037,
    bevelEnabled: true,
    bevelThickness: .022,
    bevelSize: .024,
    bevelSegments: 2,
    curveSegments: 15,
  }).translate(0, 0, -.0185);
}

function makeReel(radius: number, windows: number, face: string, edge: string, loaded: number) {
  const reel = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: face, metalness: .46, roughness: .48 });
  const machined = new THREE.MeshStandardMaterial({ color: edge, metalness: .52, roughness: .36 });
  const emulsion = new THREE.MeshStandardMaterial({ color: "#342d26", roughness: .59, metalness: .10 });
  const geometry = reelFlange(radius, windows);
  const edgeGeometry = new THREE.TorusGeometry(radius * .957, .018, 6, 48);
  for (const z of [-.151, .151]) {
    const flange = new THREE.Mesh(geometry, metal);
    flange.position.z = z;
    const lip = new THREE.Mesh(edgeGeometry, machined);
    lip.position.z = z + Math.sign(z) * .029;
    reel.add(flange, lip);
  }
  reel.add(axialCylinder(loaded * radius, .242, emulsion));
  const hub = axialCylinder(radius * .224, .385, machined, 24);
  const key = axialCylinder(radius * .085, .05, emulsion, 6);
  key.position.z = .212;
  reel.add(hub, key);
  const pin = axialCylinder(.027, .028, emulsion, 12);
  pin.position.set(radius * .16, 0, .207);
  reel.add(pin);
  return reel;
}

function filmTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 24;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#372a1f";
  ctx.fillRect(0, 0, 256, 24);
  ctx.fillStyle = "#9d744c";
  ctx.fillRect(0, 1, 256, 3);
  ctx.fillRect(0, 20, 256, 3);
  for (let x = 4; x < 256; x += 16) {
    ctx.clearRect(x, 2, 6, 3);
    ctx.clearRect(x, 19, 6, 3);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeFilmPath() {
  const route = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-.57, 4.88, -.26),
    new THREE.Vector3(-.65, 4.52, -.15),
    new THREE.Vector3(-.29, 3.80, .16),
    new THREE.Vector3(.26, 3.80, .29),
    new THREE.Vector3(.54, 4.53, .42),
    new THREE.Vector3(.70, 4.74, .44),
  ]);
  const positions: number[] = [];
  const uvs: number[] = [];
  const faces: number[] = [];
  for (let index = 0; index <= 36; index++) {
    const t = index / 36;
    const position = route.getPoint(t);
    positions.push(position.x - .028, position.y, position.z - .069, position.x + .028, position.y, position.z + .069);
    uvs.push(t, 0, t, 1);
    if (index > 0) {
      const a = index * 2 - 2;
      faces.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: filmTexture(), side: THREE.DoubleSide, alphaTest: .48, roughness: .62 }));
}

function makeTransport() {
  const transport = new THREE.Group();
  const arms = new THREE.MeshStandardMaterial({ color: "#504b42", roughness: .55, metalness: .32 });
  const guide = new THREE.MeshStandardMaterial({ color: "#8e775a", roughness: .46, metalness: .40 });
  const feed = makeReel(1.02, 5, "#9d8058", "#c5a677", .65);
  const takeup = makeReel(.85, 6, "#565953", "#a4a295", .49);
  feed.position.set(-1.26, 4.88, -.34);
  takeup.position.set(1.13, 4.72, .38);

  function support(reel: THREE.Group) {
    const bottom = new THREE.Vector3(Math.sign(reel.position.x) * .6, 3.51, reel.position.z - .22);
    const top = reel.position.clone();
    top.z -= .22;
    const axis = top.clone().sub(bottom);
    const strut = box(.23, axis.length(), .24, .047, arms);
    strut.position.copy(bottom).addScaledVector(axis, .5);
    strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
    transport.add(strut);
  }

  support(feed);
  support(takeup);
  const gate = box(.60, .27, .33, .045, arms);
  gate.position.set(0, 3.79, .024);
  transport.add(gate);
  for (const x of [-.24, .24]) {
    const roller = axialCylinder(.094, .20, guide, 20);
    roller.position.set(x, 3.85, .22);
    transport.add(roller);
  }
  transport.add(feed, takeup, makeFilmPath());
  return { transport, feed, takeup };
}

function flareTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext("2d")!;
  const falloff = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  falloff.addColorStop(0, "#fff5d5f4");
  falloff.addColorStop(.24, "#ffe2a6ca");
  falloff.addColorStop(.46, "#edb5736f");
  falloff.addColorStop(.78, "#d79c3220");
  falloff.addColorStop(1, "#d79c3200");
  ctx.fillStyle = falloff;
  ctx.fillRect(0, 0, 96, 96);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeLens() {
  const barrel = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: "#4d4a3e", roughness: .55, metalness: .43 });
  const brass = new THREE.MeshStandardMaterial({ color: "#ae8757", roughness: .36, metalness: .48 });
  barrel.add(axialCylinder(.42, .38, steel));
  for (const z of [-.14, -.055, .028, .107]) {
    const grip = axialCylinder(.447, .04, steel);
    grip.position.z = z;
    barrel.add(grip);
  }
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.374, .048, 8, 48), brass);
  rim.position.z = .209;
  const glassMaterial = new THREE.MeshPhysicalMaterial({ color: "#3d3125", roughness: .25, metalness: .23, clearcoat: .64, emissive: "#efaa57", emissiveIntensity: 0 });
  const glass = axialCylinder(.332, .026, glassMaterial);
  glass.position.z = .193;
  const flareMaterial = new THREE.MeshBasicMaterial({ map: flareTexture(), transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
  const flare = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 1.14), flareMaterial);
  flare.position.z = .268;
  barrel.add(rim, glass, flare);
  return { barrel, flare, flareMaterial, glassMaterial };
}

export function createFilmProjector(canvas: HTMLCanvasElement): { draw(timeSeconds: number, transport: number, illumination: number): ProjectorFrame; dispose(): void } | undefined {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return undefined;
  }
  renderer.setClearColor("#eae3d5", 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .96;
  renderer.transmissionResolutionScale = .62;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 40);
  const generator = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const studio = generator.fromScene(room, .04);
  scene.environment = studio.texture;
  scene.environmentIntensity = .89;
  room.dispose();
  generator.dispose();

  const key = new THREE.DirectionalLight("#fff0d6", 1.86);
  key.position.set(-5.4, 8.6, 6.7);
  const rim = new THREE.DirectionalLight("#ffddb1", 1.1);
  rim.position.set(4.5, 6.1, -4.7);
  const fill = new THREE.HemisphereLight("#f9f4e8", "#958477", .92);
  scene.add(key, rim, fill);

  const body = createAtlasCassette();
  body.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return;
    const material = part.material as THREE.MeshPhysicalMaterial;
    if (material.name === "Frosted_Polymer") material.roughness = .33;
  });
  const foot = box(5.23, .20, 1.16, .075, new THREE.MeshStandardMaterial({ color: "#827365", roughness: .61, metalness: .26 }));
  foot.position.set(0, -.11, -.23);

  const { transport, feed, takeup } = makeTransport();
  const lens = makeLens();
  scene.add(body, foot, transport, lens.barrel);
  const projected = new THREE.Vector3();
  let lastFrame: ProjectorFrame = { lens: { x: .57, y: .55 } };
  let width = 0;
  let height = 0;
  let ratio = 0;
  let disposed = false;

  function draw(timeSeconds: number, progress: number, illumination: number) {
    if (disposed || renderer.getContext().isContextLost()) return lastFrame;
    const nextWidth = canvas.clientWidth;
    const nextHeight = canvas.clientHeight;
    if (!nextWidth || !nextHeight) return lastFrame;
    const nextRatio = Math.min(window.devicePixelRatio || 1, 1.45);
    if (width !== nextWidth || height !== nextHeight || ratio !== nextRatio) {
      width = nextWidth;
      height = nextHeight;
      ratio = nextRatio;
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
    }

    const reveal = smooth(clamp(progress));
    const light = clamp(illumination);
    transport.visible = reveal > .012;
    transport.position.y = -2.54 * (1 - reveal);
    transport.position.z = -.48 * (1 - reveal);
    feed.rotation.z = .20 - timeSeconds * 1.02;
    takeup.rotation.z = -.15 - timeSeconds * 1.34;
    lens.barrel.visible = reveal > .25;
    lens.barrel.position.set(CASSETTE.core.x, CASSETTE.core.y, mix(-.30, .423, reveal));
    lens.flare.visible = light > .006;
    lens.flareMaterial.opacity = light * .93;
    lens.glassMaterial.emissiveIntensity = light * .99;
    key.intensity = mix(1.86, 1.3, light);
    rim.intensity = mix(1.1, 1.66, light);
    fill.intensity = mix(.92, .74, light);

    const aspect = width / height;
    const viewHeight = Math.max(mix(4.73, 7.18, reveal), 6.2 / aspect);
    camera.left = -viewHeight * aspect / 2;
    camera.right = -camera.left;
    camera.top = viewHeight / 2;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    const anchorY = mix(1.76, 2.85, reveal);
    camera.position.set(mix(3.43, 4.06, reveal), anchorY + mix(2.57, 2.94, reveal), 12);
    camera.lookAt(0, anchorY, 0);
    camera.updateMatrixWorld();

    const front = lens.barrel.visible ? lens.barrel.position.z + lens.flare.position.z : .229;
    projected.set(CASSETTE.core.x, CASSETTE.core.y, front).project(camera);
    lastFrame = { lens: { x: (projected.x + 1) / 2, y: (1 - projected.y) / 2 } };
    renderer.render(scene, camera);
    return lastFrame;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    scene.environment = null;
    studio.dispose();
    disposeThreeTree(scene);
    renderer.dispose();
  }

  return { draw, dispose };
}
