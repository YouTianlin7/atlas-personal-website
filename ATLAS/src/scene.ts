import { t } from "./locale";
import { createDossierCase, projectDossierCase, setDossierCaseOpening, setDossierSeal, type FolderArchive } from "./dossier-case";
import { dossierId } from "./dossier-data";
import { dossierCenterHeight } from "./dossier-kinematics";
import * as THREE from "three";
import { ArchiveVisibility } from "./archive-visibility";
import { archiveStrokes } from "./archive-strokes";
import { ArchiveShelf, createShelfStand, positionShelfStand } from "./archive-shelf";
import { KnowledgeDesk } from "./knowledge-desk";
import { KnowledgeBackdrop } from "./knowledge-backdrop";
import { ArchiveDrawCoverage, ArchiveShadowCoverage } from "./archive-draw-coverage";
import { InstanceUpdates } from "./instance-updates";
import { RenderState } from "./render-state";
import { SharedDepthAO, SharedDepthBokeh } from "./shared-depth";
import { disposeThreeTree } from "./three-resources";
import { ThemeWave } from "./theme-motion";
import { themeMaterial, themeEnvironment } from "./theme-material";
import { RhythmMotion, rhythmDisplacement, quietBands, type MusicBands, type RhythmStyle } from "./archive-play-motion";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { archiveExposure, createArchiveLighting, type LightingLook } from "./archive-lighting";
import { SpatialRenderer } from "./spatial-renderer";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import { normalizeQuality, type RenderQuality } from "./render-quality";
import { applyTextureQuality, resizeQuality } from "./quality-renderer";
import { CardAppearance } from "./appearance";
import { configureInternalOptics } from "./internal-optics";
import { DecryptionController } from "./decryption";
import { archiveColumns, fileAtSlot, fileLocation, records } from "./data";
import {
  cellKey,
  sameCell,
  selectionCell,
  fileAtCell,
  poolCell,
  LOOP_COLUMNS,
  LOOP_ROWS,
  COLUMN_SPACING,
  ROW_SPACING,
  type ArchiveCell,
  type ArchiveNavigation,
} from "./archive-loop";
import { labelMarkSvg } from "./brand";
import { CameraDirector, type CameraAnchor } from "./camera-director";
import { interpolateAnchor, sourceDeskPose } from "./knowledge-handoff";
import { ArchivePassage, archiveCameraAnchor, archiveOpeningAnchor, initialArchiveAnchor } from "./archive-camera";
import { MotionEngine } from "./motion-engine";
import { ArchiveDrag, ArchivePlaneMomentum, type DragAxis, type DragProjection, type DragPosition } from "./archive-drag";
import { createAtlasCassette, CASSETTE } from "./atlas-cassette";
import { atlasArrayMaterial, ATLAS_PALETTE, type AtlasSurface } from "./atlas-materials";
import { fullMotion, reducedMotion, type MotionPreferences } from "./motion-preferences";
import {
  archiveWave,
  extraction,
  baselineSelectionWave,
  settlingWave,
  damp,
  columnStrength,
  idleWave,
  cinematicField,
  INSPECTION_LIFT,
  returnStep,
} from "./motion";

const ease = (t: number) => {
  t = THREE.MathUtils.clamp(t, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const dossierIndex = records.findIndex(record => record.id === dossierId);
export class ArchiveScene {
  private inputEvents = new AbortController();
  private readonly graphics: SpatialRenderer;
  private active = false;
  private folderBorrowed = false;
  private packFolderCells?: (camera: THREE.PerspectiveCamera) => void;
  private drawCalls = 0;
  private triangles = 0;
  allowsPointer = () => true;
  private get canvasLabel() {
    return this.shelf
      ? t("子档案展架。点选档案，或上下滑动翻阅。", "Collection shelf. Select a record or scroll to browse.")
      : t("档案阵列。点选档案，左右拖动切换分区，上下滑动翻阅。", "Archive array. Select a record, drag sideways to change collections, or scroll to browse.");
  }
  activate() {
    this.scene.environment = this.graphics.environment;
    this.graphics.attach(this.container, this.canvasLabel);
    this.active = true;
    this.resize();
    this.shadowState.invalidate();
  }
  deactivate() {
    this.active = false;
    this.cancelPointer();
  }
  private presence = 1;
  private placeInitialCamera = false;
  private openingFlight?: number;
  private timeRingHandoff = false;
  private reconstructionHeld = false;
  private timeRingLevel = 0;
  private timeRingStartLevel = 0;
  private timeRingStarted = -Infinity;
  private idlePhaseOffset = 0;
  private dossierResumeStart = -Infinity;
  setOpeningFlight(progress?: number) { this.openingFlight = progress; }
  setTimeRingHandoff(active: boolean) {
    if (this.timeRingHandoff === active) return;
    this.timeRingStartLevel = this.timeRingLevel;
    this.timeRingStarted = performance.now() / 1000;
    this.timeRingHandoff = active;
    if (!active) return;
    this.cancelPointer();
    this.setHover(null);
    this.pendingPulse = null;
  }
  get timeRingSettled() {
    return this.timeRingHandoff && this.timeRingLevel === 1 && this.detail < .04 && !this.outgoing.length &&
      !this.knowledgeHandoff && !this.knowledgeDesk?.visible;
  }
  private presenceTarget = 1;
  setPresentationVisible(visible: boolean, immediate = false) {
    this.presenceTarget = Number(visible);
    if (immediate) this.presence = this.presenceTarget;
    if (!visible) this.cancelPointer();
  }
  get presentationHidden() { return this.presenceTarget === 0 && this.presence === 0; }
  private presentationDrop(cell: ArchiveCell) {
    const delay = .15 * (1 + Math.tanh((cell.row - this.selectedCell.row) * .1 + (cell.lane - this.selectedCell.lane) * .25));
    return 35 * Math.pow(THREE.MathUtils.clamp((1 - this.presence - delay) / .7, 0, 1), 2);
  }
  revealImmediately() { this.reveal = this.targetReveal; }
  placeInitialSelection() {
    this.layoutChanged = true;
    this.select(this.selectedIndex, { cell: this.selectedCell });
    this.revealImmediately();
    this.placeInitialCamera = true;
  }
  dispose() {
    this.deactivate();
    this.releaseKnowledgeSource();
    this.knowledgeBackdrop.dispose();
    this.knowledgeFloor.dispose();
    this.inputEvents.abort();
    this.scene.environment = null;
    if (this.shelfStand && !this.shelfStand.parent) disposeThreeTree(this.shelfStand);
    this.knowledgeDesk?.dispose();
    disposeThreeTree(this.scene);
    this.appearance.disposeSources();
    this.model.clear();
    this.outgoing = [];
    this.instances = [];
    this.assemblyTemplate?.then(disposeThreeTree).catch(() => {});
    this.assemblyTemplate = undefined;
    this.light.shadow.map?.dispose();
    for (const pass of this.composer.passes) pass.dispose();
    this.composer.dispose();
    if (!this.sharedRenderer) this.graphics.dispose();
    this.loaded = false;
  }
  uiOnlyParallax = false;
  private theme = new ThemeWave();
  private subduedIndex = { value: 0 };
  private selectedIndexOnly = false;
  private superPerformance = false;
  setSuperPerformance(enabled: boolean) {
    if (this.superPerformance === enabled) return;
    this.superPerformance = enabled;
    for (const inst of this.instances) {
      const original = (inst.userData.fullMaterial ??= inst.material) as THREE.MeshPhysicalMaterial;
      if (enabled && !inst.userData.fastMaterial) {
        const fast = original.clone();
        fast.onBeforeCompile = original.onBeforeCompile;
        fast.customProgramCacheKey = original.customProgramCacheKey.bind(original);
        fast.transmission = 0;
        fast.clearcoat = 0;
        fast.roughness = Math.max(.45, original.roughness);
        inst.userData.fastMaterial = fast;
      }
      inst.material = enabled ? inst.userData.fastMaterial : original;
      inst.visible = !enabled || original.name.replace(/\.\d+$/, "") !== "Titanium_Fasteners";
    }
    if (this.knowledgeHandoff) this.knowledgeHandoff.instanceVisibility = this.instances.map(instance => instance.visible);
    this.resize();
  }
  setSelectedIndexAccent(onlySelected: boolean) { this.selectedIndexOnly = onlySelected; }
  private themeAttribute?: THREE.InstancedBufferAttribute;
  get themeAmount() { return this.theme.background(performance.now() / 1000); }
  setTheme(dark: boolean, immediate = false) { this.theme.set(dark, performance.now() / 1000, this.selectedCell, immediate); }
  private playfield = { enabled: false, bands: quietBands(), strength: 1, flatten: 0, target: null as string | null, breathing: true };
  private flatMix = 0;
  private rhythm = new RhythmMotion();
  private rhythmStyle: RhythmStyle = "legacy";
  setRhythmStyle(style: RhythmStyle) { this.rhythmStyle = style; }
  private relayLifts = new Map<string, number>();
  private relayPoints = new Map<string, { cell: ArchiveCell; point: THREE.Vector3 }>();
  private relayActive = false;
  onRelayPick?: (key: string | null) => void;
  setPlayfield(enabled: boolean, bands: MusicBands, strength: number, flatten: number, target: string | null, breathing = true) {
    this.playfield = { enabled, bands, strength, flatten, target, breathing };
  }
  setRelayActive(active: boolean) {
    if (active === this.relayActive) return;
    this.cancelPointer(); this.setHover(null); this.relayActive = active;
    this.pointer.set(0, 0);
  }
  relayPulse(key: string) {
    const cell = this.relayPoints.get(key)?.cell;
    if (cell && !this.reduced) this.emitPulse(cell);
  }
  projectRelay(key: string) {
    const item = this.relayPoints.get(key);
    if (!item) return null;
    const point = item.point.clone().project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    return { x: rect.left + (point.x + 1) * rect.width / 2, y: rect.top + (1 - point.y) * rect.height / 2 };
  }
  relayCandidates() {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.scene.updateMatrixWorld(true);
    return [...this.relayPoints.keys()].filter(key => {
      const p = this.projectRelay(key)!;
      const x = (p.x - rect.left) / rect.width, y = (p.y - rect.top) / rect.height;
      if (x < .18 || x > .82 || y < .32 || y > .76) return false;
      const hit = this.pickCell(p.x, p.y);
      return hit && cellKey(hit) === key;
    });
  }
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  // The reference uses a long lens 72–140 units from the cassette. A 0.1 near
  // plane quantizes adjacent optical layers to the same depth (visible shimmer).
  // All visible foreground geometry is beyond 5; retain the framing and lens.
  readonly camera = new THREE.PerspectiveCamera(34, 16 / 9, 5, 300);
  private composer: EffectComposer;
  private ao: SharedDepthAO;
  private bokeh: BokehPass;
  private instances: THREE.InstancedMesh[] = [];
  private matrixUpdates?: InstanceUpdates;
  private themeUpdates?: InstanceUpdates;
  private renderState = new RenderState();
  private shadowState = new RenderState();
  private renderedFrames = 0;
  private reusedFrames = 0;
  private visibility = new ArchiveVisibility();
  private drawCoverage = new ArchiveDrawCoverage();
  private shadowCoverage?: ArchiveShadowCoverage;
  private instanceCapacity = LOOP_COLUMNS * LOOP_ROWS;
  private drawnCells: ArchiveCell[] = [];
  private profileInstanceInView = false;
  private extraCoverage = false;
  setArchiveCoverage(extra: boolean) { this.extraCoverage = extra; }
  private model = new THREE.Group();
  private readonly selectedCase = createDossierCase();
  private appearance = new CardAppearance();
  private decryption = new DecryptionController();
  private cursor = new THREE.Vector2();
  private raycaster = new THREE.Raycaster();
  private dummy = new THREE.Object3D();
  private cells: ArchiveCell[] = [];
  private selectedCell: ArchiveCell = { lane: 2, row: 12 };
  private shelf?: ArchiveShelf;
  private knowledgeDesk?: KnowledgeDesk;
  private knowledgeCollection?: number;
  private preparingKnowledgeHall = false;
  private readonly knowledgeBackdrop = new KnowledgeBackdrop();
  private readonly knowledgeFloor = new THREE.ShadowMaterial({ color: "#645440", opacity: .22 });
  get knowledgeDeskState() { return this.knowledgeDesk?.state; }
  get displayedReadingIndex() { return this.knowledgeDesk?.displayedReadingIndex; }
  private knowledgeHandoff?: {
    anchor: CameraAnchor;
    pose: ReturnType<typeof sourceDeskPose>;
    progress: number;
    sourcePosition: THREE.Vector3;
    instanceVisibility: boolean[];
  };
  private shelfStand?: THREE.Group;
  private layoutChanged = false;
  private awaitingShelfFrame = false;
  private hubLocation?: { cell: ArchiveCell; origin: ArchiveCell };
  private selectedIndex = 0;
  private extractedIndex?: number;
  private portal = 0;
  private looping = false;
  private coordinateOrigin: ArchiveCell = { lane: 0, row: 0 };
  private lift = { value: 0, velocity: 0 };
  private rail = { value: 0, velocity: 0 };
  private shoulder = { value: 12, velocity: 0 };
  private laneFocus = { value: 2, velocity: 0 };
  private columnCamera = { value: 0, velocity: 0 };
  private returnY: number | null = null;
  private canInspect = false;
  private clearance = 0;
  private pulseGain = 1;
  private idleGain = 0;
  private lastInteraction = 0;
  private scanTime = 29.1;
  private scanBlend = 0;
  private readonly cameraDirector = new CameraDirector(this.camera, initialArchiveAnchor());
  private readonly archivePassage = new ArchivePassage();
  private outgoing: {
    group: THREE.Group;
    slot: number;
    cell: ArchiveCell;
    lift: { value: number; velocity: number };
    returnY: number | null;
    clarity: number;
  }[] = [];
  private readonly motionEngine: MotionEngine;
  private pendingPulse: ArchiveCell | null = null;
  private selectedSlot = 76;
  private detail = 0;
  private targetDetail = 0;
  private reveal = 0;
  private targetReveal = 0;
  private pointer = new THREE.Vector2();
  private dragging = false;
  private hoverCell: ArchiveCell | null = null;
  private hoverLifts = new Map<string, number>();
  private archiveDrag = new ArchiveDrag();
  private dragTrack: DragPosition | null = null;
  private navigatingDrag = false;
  private archiveMomentum: { motion: ArchivePlaneMomentum; time: number } | null = null;
  private holdingArchive = false;
  private cancelPointer = () => {};
  private pendingHover: Pick<PointerEvent, 'clientX' | 'clientY' | 'pointerType'> | null = null;
  private flushHover = () => {};
  private rotation = 0;
  private targetRotation = 0;
  private light: THREE.DirectionalLight;
  private loaded = false;
  private labelCanvas = document.createElement("canvas");
  private labelTexture?: THREE.CanvasTexture;
  private caseLabel?: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private labelMark = new Image();
  private motion: MotionPreferences = fullMotion();
  private quality = normalizeQuality(undefined);
  private appliedQuality = "";
  private smaa = new SMAAPass();
  private aoKernelSize = 32;
  onSelect?: (index: number, cell?: ArchiveCell) => void;
  onOpen?: () => void;
  onExtract?: (index: number) => boolean;
  onHover?: (index: number | null) => void;
  onNavigate?: (axis: "row" | "lane", direction: number) => void;
  constructor(
    private container: HTMLElement,
    selectionPulse = baselineSelectionWave,
    private readonly deferSelectionPulse = false,
    private readonly lightingLook: LightingLook = "atlas",
    private readonly sharedRenderer?: SpatialRenderer,
  ) {
    this.motionEngine = new MotionEngine(selectionPulse, this.deferSelectionPulse);
    this.graphics = sharedRenderer ?? new SpatialRenderer();
    this.renderer = this.graphics.renderer;
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.renderState.invalidate();
      this.shadowState.invalidate();
    }, { signal: this.inputEvents.signal });
    this.scene.background = new THREE.Color(ATLAS_PALETTE.environment);
    // The frame updates world matrices once after simulation; subsequent
    // beauty, normal, depth and transmission renders reuse those same matrices.
    this.scene.matrixWorldAutoUpdate = false;
    this.scene.fog = new THREE.Fog(ATLAS_PALETTE.environment, 22, 47);
    this.light = createArchiveLighting(this.scene, lightingLook);
    this.light.castShadow = true;
    Object.assign(this.light.shadow.camera, {
      left: -16,
      right: 16,
      top: 15,
      bottom: -15,
      near: 0.1,
      far: 45,
    });
    this.light.shadow.mapSize.set(2048, 2048);
    this.light.shadow.normalBias = lightingLook === "refined" ? 0.018 : 0.035;
    this.light.shadow.bias = lightingLook === "refined" ? -0.00012 : -0.0003;
    this.light.shadow.radius = 4;
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshStandardMaterial({ color: ATLAS_PALETTE.floor, roughness: 0.95 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.name = "archive-floor";
    floor.position.y = -4.63;
    floor.receiveShadow = true;
    this.scene.add(floor);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.ao = new SharedDepthAO(
      this.scene,
      this.camera,
      container.clientWidth,
      container.clientHeight,
    );
    this.ao.kernelRadius = lightingLook === "refined" ? 0.44 : 0.38;
    this.ao.minDistance = 0.001;
    this.ao.maxDistance = 0.09;
    this.composer.addPass(this.ao);
    this.bokeh = new SharedDepthBokeh(this.scene, this.camera, {
      focus: 25,
      aperture: 0.0018,
      maxblur: 0.011,
    }, () => this.ao);
    this.composer.addPass(this.bokeh);
    this.smaa.enabled = false;
    this.composer.addPass(this.smaa);
    this.composer.addPass(new OutputPass());
    this.bindPointer();
    if (!sharedRenderer) this.activate();
  }
  async load(assetUrl?: string) {
    this.labelMark.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(labelMarkSvg)}`;
    await this.labelMark.decode();
    const sourceModel = assetUrl
      ? (await new GLTFLoader().loadAsync(assetUrl)).scene
      : createAtlasCassette(false, "opaque");
    if (this.inputEvents.signal.aborted) {
      disposeThreeTree(sourceModel);
      return;
    }
    sourceModel.updateMatrixWorld(true);
    const meshes: THREE.Mesh[] = [];
    sourceModel.traverse((o) => {
      if (o instanceof THREE.Mesh) meshes.push(o);
    });
    const count = LOOP_COLUMNS * LOOP_ROWS;
    for (let index = 0; index < count; index++) {
      const cell = poolCell(index);
      this.cells.push(cell);
    }
    const cassetteSurfaces = new Map<string, THREE.Mesh>();
    for (const mesh of meshes) {
      const geom = mesh.geometry
        .clone()
        .applyMatrix4(mesh.matrixWorld)
        .scale(1, 1, 1);
      const source = mesh.material as THREE.MeshStandardMaterial;
      const name = source.name.replace(/\.\d+$/, "");
      const mat = source.clone() as THREE.MeshPhysicalMaterial;
      if (assetUrl) {
        mat.envMapIntensity = 0.6;
        if (name === "Frosted_Polymer") {
          mat.color.set("#fffdfa");
          mat.transmission = 0.9;
          mat.thickness = 0.12;
          mat.roughness = 0.21;
          mat.ior = 1.46;
          mat.attenuationColor = new THREE.Color("#eee6df");
          mat.attenuationDistance = 2;
        }
        if (name === "Internal_Ceramic") {
          mat.color.set(this.lightingLook === "refined" ? "#c4baae" : "#c7beb6");
          mat.roughness = 0.6;
        }
        if (name === "Printed_Label") mat.color.set("#eae5dc");
        if (name === "Ivory_Edges") {
          mat.color.set("#f0e7df");
          mat.roughness = 0.31;
          mat.transmission = 0.65;
          mat.thickness = 0.04;
        }
        if (name === "Optical_Diffuser") {
          mat.color.set("#e2dad4");
          mat.transmission = 0;
          mat.roughness = 0.7;
        }
        if (name === "Subsurface_Optics") {
          mat.color.set(this.lightingLook === "refined" ? "#b9a796" : "#b9aba1");
          mat.roughness = 0.48;
          mat.metalness = 0.05;
        }
        if (name === "Optical_Edges") {
          // Internal refractive shoulders must be in the opaque capture: WebGL's
          // screen-space transmission cannot recursively sample another glass mesh.
          mat.transmission = 0;
          mat.color.set(this.lightingLook === "refined" ? "#d8c7b5" : "#d4c7be");
          mat.roughness = 0.26;
          mat.metalness = 0.08;
        }
        configureInternalOptics(name, mat);
      }
      if (name === "Carbon_Ink") continue;
      const selectedMesh = new THREE.Mesh(geom, mat);
      selectedMesh.userData.surface = name;
      selectedMesh.castShadow = name === "Optical_Diffuser";
      selectedMesh.receiveShadow = true;
      this.model.add(selectedMesh);
      cassetteSurfaces.set(name, selectedMesh);
      let arrayMat = assetUrl ? undefined : atlasArrayMaterial(name as AtlasSurface, "opaque");
      if (assetUrl) {
        // Only the shell, edge and fasteners remain visible within tightly packed rows.
        // Keep sub-millimetre optical/typographic geometry on the extracted cassette.
        if (
          ![
            "Frosted_Polymer",
            "Ivory_Edges",
            "Titanium_Fasteners",
            "Index_Inlay",
            "Optical_Diffuser",
          ].includes(name)
        ) {
          this.appearance.register(name, mat);
          continue;
        }
        arrayMat = mat.clone();
        if (name === "Frosted_Polymer") {
          arrayMat.transmission = 0.78;
          if (this.lightingLook === "refined") {
            // Longer oblique paths pick up the warm body tint, while the thin
            // edges and the extracted clear cover retain a brighter response.
            arrayMat.thickness = 0.28;
            arrayMat.attenuationColor.set("#d4c7b4");
            arrayMat.attenuationDistance = 1.2;
          }
          arrayMat.transparent = false;
          arrayMat.color.set("#fff7ed");
          arrayMat.onBeforeCompile = (shader) => {
            shader.vertexShader =
              "varying float vPanelHeight;\n" + shader.vertexShader;
            shader.vertexShader = shader.vertexShader.replace(
              "#include <begin_vertex>",
              "#include <begin_vertex>\nvPanelHeight = position.y / 3.7;",
            );
            shader.fragmentShader =
              "varying float vPanelHeight;\n" + shader.fragmentShader;
            shader.fragmentShader = shader.fragmentShader.replace(
              "#include <color_fragment>",
              "#include <color_fragment>\ndiffuseColor.rgb *= mix(vec3(0.40, 0.30, 0.20), vec3(1.0, 0.98, 0.94), smoothstep(0.1, 1.0, vPanelHeight));",
            );
          };
          arrayMat.roughness = 0.28;
          arrayMat.clearcoat = 0.3;
          arrayMat.clearcoatRoughness = 0.25;
        }
        if (name === "Optical_Diffuser") arrayMat.color.set("#806447");
        if (name === "Ivory_Edges") {
          arrayMat.transmission = 0;
          arrayMat.color.set(
            this.lightingLook === "refined" ? "#dcc9b0" : "#fff5e9",
          );
          arrayMat.roughness = 0.38;
        }
        if (name === "Index_Inlay") {
          arrayMat.color.set("#e4d6c5");
          arrayMat.metalness = 0.05;
        }
      }
      if (!arrayMat) {
        this.appearance.register(name, mat);
        continue;
      }
      this.appearance.register(name, mat, arrayMat);
      this.themeAttribute ??= new THREE.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage);
      geom.setAttribute("archiveTheme", this.themeAttribute);
      themeMaterial(arrayMat, name, true, this.subduedIndex);
      const inst = new THREE.InstancedMesh(geom, arrayMat, count);
      // All surfaces move rigidly together; share the transform buffer on the GPU.
      inst.instanceMatrix = this.instances[0]?.instanceMatrix ?? inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      inst.castShadow = name === "Optical_Diffuser";
      inst.receiveShadow = true;
      inst.frustumCulled = false;
      this.instances.push(inst);
      this.scene.add(inst);
    }
    disposeThreeTree(sourceModel);
    this.shadowCoverage = new ArchiveShadowCoverage(this.instances.find(mesh => mesh.castShadow)!);
    this.scene.add(this.shadowCoverage.mesh);
    this.labelCanvas.width = 1200;
    this.labelCanvas.height = 320;
    this.labelTexture = new THREE.CanvasTexture(this.labelCanvas);
    this.labelTexture.colorSpace = THREE.SRGBColorSpace;
    this.labelTexture.anisotropy =
      this.renderer.capabilities.getMaxAnisotropy();
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(CASSETTE.label.width, CASSETTE.label.height),
      new THREE.MeshBasicMaterial({
        map: this.labelTexture,
        toneMapped: false,
        transparent: true,
        depthWrite: false,
      }),
    );
    label.position.set(CASSETTE.label.x, CASSETTE.label.y, CASSETTE.label.z);
    this.model.add(label);
    this.appearance.prepare(this.model);
    this.appearance.apply(this.model, 0);
    if (!assetUrl) {
      // The articulated dossier shares the exact selected archive finishes.
      this.selectedCase.frame.traverse(object => {
        if (!(object instanceof THREE.Mesh) || !object.userData.cassetteSide) return;
        const surface = cassetteSurfaces.get((object.material as THREE.Material).name);
        if (!surface) return;
        (object.material as THREE.Material).dispose();
        object.material = surface.material;
        object.castShadow = surface.castShadow;
        object.userData.themeAmount = surface.userData.themeAmount;
      });
    }
    const caseLabel = label.clone();
    caseLabel.position.y -= dossierCenterHeight;
    caseLabel.userData.themeAmount = label.userData.themeAmount;
    this.selectedCase.cover.add(caseLabel);
    this.caseLabel = caseLabel;
    this.drawLabel(this.selectedIndex);
    this.scene.add(this.model);
    this.selectedCase.frame.visible = false;
    this.scene.add(this.selectedCase.frame);
    this.model.position.copy(this.cellPosition(this.selectedCell));
    // Prepare the small index mechanism during initial loading, not on the
    // first extraction frame. Maps remain attached throughout its lifetime.
    this.knowledgeDesk ??= new KnowledgeDesk();
    this.scene.add(this.knowledgeDesk.group);
    const root = records.findIndex(record => record.sectionKey === "knowledge" && record.kind === "collection");
    const preload = (index: number) => {
      const record = records[index];
      if (record.kind !== "collection") return;
      this.knowledgeDesk!.preload(index, record.children);
      record.children.forEach(preload);
    };
    if (root >= 0) preload(root);
    this.knowledgeDesk.warmupTextures(this.renderer);
    await this.renderer.compileAsync(this.knowledgeDesk.group, this.camera, this.scene);
    await this.knowledgeBackdrop.warmup(this.renderer, this.scene, this.camera);
    const floor = this.scene.getObjectByName("archive-floor") as THREE.Mesh;
    const floorMaterial = floor.material;
    let floorWarmup: Promise<unknown>;
    try { floor.material = this.knowledgeFloor; floorWarmup = this.renderer.compileAsync(floor, this.camera, this.scene); }
    finally { floor.material = floorMaterial; }
    await floorWarmup;
    this.loaded = true;
  }

  private assemblyTemplate?: Promise<THREE.Group>;
  async createAssemblyModel() {
    this.assemblyTemplate ??= Promise.resolve()
      .then(() => createAtlasCassette(true, "opaque", true))
      .catch((error) => {
        this.assemblyTemplate = undefined;
        throw error;
      });
    const template = await this.assemblyTemplate;
    if (this.inputEvents.signal.aborted) throw new Error("Archive scene was released.");
    const model = new THREE.Group();
    const meshes: THREE.Mesh[] = [];
    template.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const name = (object.material as THREE.Material).name.replace(
        /\.\d+$/,
        "",
      );
      const material = (object.material as THREE.MeshPhysicalMaterial).clone();
      const mesh = new THREE.Mesh(object.geometry.clone().applyMatrix4(object.matrixWorld), material);
      mesh.renderOrder = material.userData.opticalOrder ?? 0;
      themeMaterial(material, name).value = this.themeAmount;
      mesh.userData.assemblyPart = object.userData.assemblyPart;
      model.add(mesh);
      meshes.push(mesh);
    });
    const canvas = document.createElement("canvas");
    canvas.width = this.labelCanvas.width;
    canvas.height = this.labelCanvas.height;
    canvas.getContext("2d")!.drawImage(this.labelCanvas, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(CASSETTE.label.width, CASSETTE.label.height),
      new THREE.MeshBasicMaterial({
        map: texture,
        toneMapped: false,
        transparent: true,
        depthWrite: false,
      }),
    );
    label.position.set(CASSETTE.label.x, CASSETTE.label.y, CASSETTE.label.z);
    label.userData.assemblyPart = "cover";
    label.userData.themeAmount = themeMaterial(label.material, "Printed_Canvas");
    label.userData.themeAmount.value = this.themeAmount;
    model.add(label);
    meshes.push(label);
    return {
      model,
      dispose: () => {
        for (const mesh of meshes) {
          mesh.geometry.dispose();
          (mesh.material as THREE.Material).dispose();
        }
        texture.dispose();
      },
    };
  }
  setCollection(files?: readonly number[], collectionIndex?: number) {
    const knowledge = files !== undefined && collectionIndex !== undefined && records[collectionIndex]?.sectionKey === "knowledge";
    if (knowledge) {
      if (!this.knowledgeDesk?.active && !this.knowledgeHandoff && this.drawnCells.length) this.captureKnowledgeSource();
      this.knowledgeDesk ??= new KnowledgeDesk();
      this.scene.add(this.knowledgeDesk.group);
      this.knowledgeDesk.setCollection(collectionIndex, files);
      this.knowledgeCollection = collectionIndex;
    } else {
      this.knowledgeDesk?.close();
      this.knowledgeCollection = undefined;
    }
    const previous = this.shelf?.files;
    if (previous === files || (files && previous && files.length === previous.length
      && files.every((index, i) => index === previous[i]))) return;
    if (!this.shelf) this.hubLocation = { cell: { ...this.selectedCell }, origin: { ...this.coordinateOrigin } };
    this.cancelPointer();
    this.setHover(null);
    this.hoverLifts.clear();
    this.motionEngine.clear();
    this.pendingPulse = null;
    this.clearOutgoing();
    this.shelf = files ? new ArchiveShelf(files) : undefined;
    if (this.shelf) {
      this.shelfStand ??= createShelfStand();
      this.scene.add(this.shelfStand);
      this.shelfStand.visible = this.shelf.files.length > 0;
      this.coordinateOrigin = { lane: 0, row: 0 };
    } else {
      this.shelfStand?.removeFromParent();
      if (this.hubLocation) {
        this.selectedCell = this.hubLocation.cell;
        this.coordinateOrigin = this.hubLocation.origin;
      }
    }
    this.model.visible = !files || files.length > 0;
    if (this.active && this.renderer.domElement.parentElement === this.container)
      this.renderer.domElement.setAttribute("aria-label", this.canvasLabel);
    this.layoutChanged = true;
    this.awaitingShelfFrame = true;
    this.renderState.invalidate();
    this.shadowState.invalidate();
  }
  /** Retain one GPU frame instead of compiling transparent hall materials on click. */
  private captureKnowledgeSource() {
    const deskVisible = this.knowledgeDesk?.group.visible;
    if (this.knowledgeDesk) this.knowledgeDesk.group.visible = false;
    try { this.knowledgeBackdrop.capture(this.renderer, this.scene, this.camera); }
    finally { if (this.knowledgeDesk) this.knowledgeDesk.group.visible = Boolean(deskVisible); }
    this.knowledgeHandoff = {
      anchor: {
        position: this.camera.position.clone(),
        aim: this.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(this.cameraDirector.distanceToAim).add(this.camera.position),
        fov: this.camera.fov,
      },
      pose: sourceDeskPose(this.model), progress: 0,
      sourcePosition: this.model.position.clone(),
      instanceVisibility: this.instances.map(instance => instance.visible),
    };
  }
  private releaseKnowledgeSource() {
    const handoff = this.knowledgeHandoff;
    if (!handoff) return;
    this.instances.forEach((instance, index) => { instance.visible = handoff.instanceVisibility[index] ?? true; });
    this.knowledgeHandoff = undefined;
    this.knowledgeBackdrop.clear();
    if (this.shadowCoverage) this.shadowCoverage.mesh.visible = true;
  }
  setPortal(amount: number) {
    this.portal = Number.isFinite(amount) ? THREE.MathUtils.clamp(amount, 0, 1) : 0;
  }
  private clearOutgoing() {
    for (const old of this.outgoing) {
      this.scene.remove(old.group);
      this.appearance.dispose(old.group);
    }
    this.outgoing.length = 0;
  }
  private fileForCell(cell: ArchiveCell) {
    return this.shelf ? this.shelf.file(cell) : fileAtCell(cell);
  }
  setMode(mode: "hidden" | "archive" | "detail") {
    if (mode !== "archive") this.dossierResumeStart = -Infinity;
    this.cancelPointer();
    this.setHover(null);
    this.knowledgeDesk?.setReading(mode === "detail");
    if (mode === "detail") this.decryption.enter(this.scanBlend > .9 && this.decryption.clarity > .999);
    else this.decryption.leave();
    if (mode === "hidden") this.decryption.select();
    if (mode !== "archive") this.pendingPulse = null;
    this.looping = mode !== "hidden";
    if (!this.looping) {
      const canonical = this.shelf?.cell(this.selectedIndex) ?? fileLocation(fileAtSlot(this.selectedSlot));
      this.selectedCell = { lane: canonical.lane, row: canonical.row };
      this.coordinateOrigin = { lane: 0, row: 0 };
      this.clearOutgoing();
    }
    this.lastInteraction = this.motionEngine.time;
    this.targetReveal = mode === "hidden" ? 0 : 1;
    this.targetDetail = mode === "detail" ? 1 : 0;
    this.dragging = false;
    if (mode !== "detail") {
      this.targetRotation = 0;
      if (this.rotation !== 0) this.returnY = this.model.position.y;
    } else this.returnY = null;
  }
  // Legacy review pages use the old whole-scene toggle.
  setReduced(value: boolean) { this.setMotion(value ? reducedMotion() : fullMotion()); }
  setMotion(value: MotionPreferences) {
    if ((!value.pointerParallax || !value.dragMomentum) && (this.motion.pointerParallax || this.motion.dragMomentum)) this.cancelPointer();
    if (!value.dragMomentum) {
      this.archiveMomentum = null;
      this.columnCamera.velocity = 0;
      this.rail.velocity = 0;
    }
    if (!value.pointerParallax) this.pointer.set(0, 0);
    if (!value.selectionWave) {
      this.motionEngine.clear();
      this.pendingPulse = null;
    }
    if (!value.idleWave) this.idleGain = 0;
    this.motion = { ...value };
    if (!value.modelDecryption) {
      this.appearance.setClarity(this.model, this.modelClarity());
      for (const old of this.outgoing) {
        old.clarity = 0;
        this.appearance.setClarity(old.group, 0);
      }
    }
  }
  private get reduced() { return Object.values(this.motion).every(value => !value); }
  private modelClarity() {
    // Disabling the reveal animation preserves the material state of each mode.
    return this.motion.modelDecryption ? this.decryption.clarity : this.targetDetail;
  }
  setQuality(value: RenderQuality | boolean) {
    const quality =
      typeof value === "boolean"
        ? normalizeQuality(undefined, value)
        : normalizeQuality(value);
    const key = JSON.stringify(quality);
    if (this.appliedQuality === key) return;
    this.appliedQuality = key;
    this.quality = quality;
    if (quality.aoSamples && quality.aoSamples !== this.aoKernelSize) {
      const old = this.ao;
      this.ao = new SharedDepthAO(this.scene, this.camera, 1, 1, quality.aoSamples);
      this.ao.kernelRadius = old.kernelRadius;
      this.ao.minDistance = old.minDistance;
      this.ao.maxDistance = old.maxDistance;
      const index = this.composer.passes.indexOf(old);
      this.composer.removePass(old);
      this.composer.insertPass(this.ao, index);
      old.dispose();
      this.aoKernelSize = quality.aoSamples;
    }
    this.ao.enabled = quality.aoSamples > 0;
    this.bokeh.enabled = quality.depthOfField > 0;
    this.smaa.enabled = quality.antialias === "smaa";
    const size = Math.min(
      quality.shadows || 1024,
      this.renderer.capabilities.maxTextureSize,
    );
    if (this.light.shadow.mapSize.x !== size) {
      this.light.shadow.map?.dispose();
      this.light.shadow.map = null;
      this.light.shadow.mapSize.set(size, size);
    }
    this.light.shadow.needsUpdate = true;
    applyTextureQuality(this.scene, this.renderer, quality);
    this.resize();
  }
  private cellPosition(cell: ArchiveCell) {
    return new THREE.Vector3(
      (cell.lane - 2) * COLUMN_SPACING,
      -4.6,
      (cell.row - 15.5) * ROW_SPACING,
    );
  }
  private rebaseCoordinates() {
    // Periodically reduce the logical coordinates while preserving every
    // relative position, spring velocity, ripple and idle phase.
    const shift = {
      lane:
        Math.abs(this.selectedCell.lane) > 2048
          ? Math.round((this.selectedCell.lane - 2) / archiveColumns.length) * archiveColumns.length
          : 0,
      row:
        Math.abs(this.selectedCell.row) > 2048
          ? Math.floor((this.selectedCell.row - 12) / 8) * 8
          : 0,
    };
    if (!shift.lane && !shift.row) return;
    this.setHover(null);
    this.hoverLifts.clear();
    this.selectedCell.lane -= shift.lane;
    this.selectedCell.row -= shift.row;
    this.coordinateOrigin.lane += shift.lane;
    this.coordinateOrigin.row += shift.row;
    this.laneFocus.value -= shift.lane;
    this.shoulder.value -= shift.row;
    this.columnCamera.value -= shift.lane * COLUMN_SPACING;
    this.rail.value += shift.row * ROW_SPACING;
    for (const old of this.outgoing) {
      old.cell.lane -= shift.lane;
      old.cell.row -= shift.row;
    }
    this.motionEngine.rebase(shift);
    if (this.pendingPulse) {
      this.pendingPulse.lane -= shift.lane;
      this.pendingPulse.row -= shift.row;
    }
  }
  private outgoingModel() {
    const group = this.model.clone(true);
    group.visible = true;
    const label = group.children[group.children.length - 1] as THREE.Mesh;
    const canvas = document.createElement("canvas");
    canvas.width = this.labelCanvas.width;
    canvas.height = this.labelCanvas.height;
    canvas.getContext("2d")!.drawImage(this.labelCanvas, 0, 0);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    // Replace the shared label material before preparing the clone's theme hooks.
    label.material = new THREE.MeshBasicMaterial({ map, toneMapped: false, transparent: true, depthWrite: false });
    this.appearance.prepare(group);
    this.appearance.apply(group, ease(this.lift.value / 0.4));
    this.appearance.setClarity(group, this.modelClarity());
    return group;
  }
  select(index: number, navigation?: ArchiveNavigation) {
    if (!this.navigatingDrag) this.cancelPointer();
    this.setHover(null);
    this.lastInteraction = this.motionEngine.time;
    this.knowledgeDesk?.select(index);
    const child = this.shelf?.cell(index);
    if (this.shelf && !child) return;
    const canonical = fileLocation(index);
    const next = canonical.slot;
    const cell = child ?? (this.looping
      ? selectionCell(index, this.selectedCell, navigation)
      : { lane: canonical.lane, row: canonical.row });
    const changed = !sameCell(cell, this.selectedCell) || this.layoutChanged;
    if (changed) this.dossierResumeStart = -Infinity;
    if (this.layoutChanged) {
      const position = this.cellPosition(cell);
      this.columnCamera = { value: position.x, velocity: 0 };
      this.rail = { value: -2.17 - position.z, velocity: 0 };
      this.shoulder = { value: cell.row, velocity: 0 };
      this.laneFocus = { value: cell.lane, velocity: 0 };
      this.lift = { value: 0.4, velocity: 0 };
      this.detail = 0;
      this.layoutChanged = false;
    } else if (!this.knowledgeDesk?.active && this.looping && changed && this.loaded &&
      (this.model.visible || this.selectedCase.frame.visible) && this.lift.value > 0.0001) {
      const group = this.outgoingModel();
      this.scene.add(group);
      this.outgoing.push({
        group,
        slot: this.selectedSlot,
        cell: { ...this.selectedCell },
        lift: { ...this.lift },
        returnY: group.rotation.y !== 0 ? group.position.y : null,
        clarity: this.modelClarity(),
      });
      this.lift.value = 0;
      this.lift.velocity = 0;
    }
    this.selectedSlot = next;
    this.selectedIndex = index;
    this.selectedCell = cell;
    if (changed) {
      this.decryption.select();
      this.rotation = 0;
      this.returnY = null;
    }
    const returning = this.outgoing.findIndex((o) => sameCell(o.cell, cell));
    if (returning >= 0) {
      const o = this.outgoing[returning];
      this.lift = { ...o.lift };
      this.rotation = o.group.rotation.y;
      this.returnY = o.returnY;
      this.decryption.select(o.clarity);
      this.scene.remove(o.group);
      this.appearance.dispose(o.group);
      this.outgoing.splice(returning, 1);
    }
    if (this.knowledgeDesk?.visible) {
      this.pendingPulse = null;
      this.motionEngine.clear();
    } else if (this.deferSelectionPulse) {
      this.pendingPulse = this.looping ? { ...cell } : null;
    } else this.emitPulse(cell);
    this.targetRotation = 0;
    this.drawLabel(index);
  }
  private emitPulse(cell: ArchiveCell) {
    if (!this.motion.selectionWave) return;
    this.motionEngine.emit(cell);
  }
  private drawLabel(index: number) {
    if (!this.labelTexture) return;
    const c = this.labelCanvas.getContext("2d")!;
    const { width, height } = this.labelCanvas;
    const file = records[index];
    c.fillStyle = "#ebe7dd";
    c.fillRect(0, 0, width, height);
    c.fillStyle = ATLAS_PALETTE.ink;
    c.drawImage(this.labelMark, 44, 49, 160, 169);
    c.font = "italic 145px Baskerville, Georgia, serif";
    c.fillText("You", 236, 186);
    c.fillStyle = "#908673";
    c.fillRect(648, 63, 3, 140);
    c.fillStyle = ATLAS_PALETTE.ink;
    c.font = "82px monospace";
    c.fillText(file.id.toUpperCase(), 710, 160, 430);
    for (let i = 0; i < 23; i++) {
      const tick = i % 4 === 0 ? 22 : 10;
      c.fillRect(710 + i * 19, 215 - tick, 3, tick);
    }
    this.labelTexture.needsUpdate = true;
  }
  private ensureInstanceCapacity(required: number) {
    if (required <= this.instanceCapacity) return;
    const capacity = Math.max(required, this.instanceCapacity * 2);
    const matrix = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 16), 16).setUsage(THREE.DynamicDrawUsage);
    matrix.array.set(this.instances[0].instanceMatrix.array);
    for (const inst of this.instances) {
      inst.dispose();
      inst.instanceMatrix = matrix;
    }
    const previousTheme = this.themeAttribute;
    this.themeAttribute = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage);
    if (previousTheme) this.themeAttribute.array.set(previousTheme.array);
    for (const inst of this.instances) inst.geometry.setAttribute("archiveTheme", this.themeAttribute);
    this.matrixUpdates = new InstanceUpdates(matrix);
    this.themeUpdates = new InstanceUpdates(this.themeAttribute);
    this.instanceCapacity = capacity;
  }
  resize() {
    if (!this.active && !this.folderBorrowed) return;
    this.renderState.invalidate();
    this.renderer.shadowMap.enabled = this.quality.shadows > 0;
    const w = this.container.clientWidth,
      h = this.container.clientHeight;
    const kind = this.container.closest<HTMLElement>("[data-layout]")?.dataset.layout ?? "";
    const displayHeight = this.container.getBoundingClientRect().height;
    this.cameraDirector.resize(w, h, displayHeight, kind);
    if (this.knowledgeHandoff?.progress === 1) {
      this.knowledgeHandoff.anchor = archiveCameraAnchor({
        shot: 29.1, detail: 0, cinematic: false, atlasLook: this.lightingLook === "atlas",
        width: w, height: h, layout: kind, model: this.knowledgeHandoff.sourcePosition,
        shelf: false, portal: 0,
      });
    }
    const dimensions = resizeQuality(
      this.renderer,
      this.composer,
      this.container,
      this.quality,
      this.superPerformance,
    );
    this.ao.setSize(
      Math.max(1, Math.floor(dimensions.width * this.quality.aoResolution)),
      Math.max(1, Math.floor(dimensions.height * this.quality.aoResolution)),
    );
    this.ao.setSharing(this.ao.enabled && this.bokeh.enabled && this.quality.aoResolution === 1 && !this.superPerformance);
    this.container.dataset.renderQuality = JSON.stringify({
      ...JSON.parse(this.container.dataset.renderQuality!),
      aoSamples: this.ao.enabled ? this.aoKernelSize : 0,
      aoWidth: this.ao.width,
      aoHeight: this.ao.height,
      shadows: this.renderer.shadowMap.enabled
        ? this.light.shadow.mapSize.x
        : 0,
      depthOfField: this.bokeh.enabled ? this.quality.depthOfField : 0,
    });
  }
  private canBrowse() {
    return (
      this.active &&
      this.allowsPointer() &&
      this.presenceTarget === 1 &&
      this.portal === 0 &&
      !this.awaitingShelfFrame &&
      (!this.shelf || this.shelf.files.length > 0) &&
      this.looping &&
      !this.targetDetail &&
      this.detail < 0.2 &&
      this.reveal >= 0.8 &&
      this.loaded &&
      !this.container.closest("[inert]")
    );
  }
  private setHover(cell: ArchiveCell | null) {
    if (
      (!cell && !this.hoverCell) ||
      (cell && this.hoverCell && sameCell(cell, this.hoverCell))
    )
      return;
    this.hoverCell = cell ? { ...cell } : null;
    this.onHover?.(cell ? this.fileForCell(cell) ?? null : null);
  }
  private pickCell(x: number, y: number) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.cursor.set(
      ((x - r.left) / r.width) * 2 - 1,
      (-(y - r.top) / r.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.cursor, this.camera);
    if (this.knowledgeDesk?.visible) {
      const index = this.knowledgeDesk.pick(this.raycaster);
      return index === undefined ? null : this.shelf?.cell(index) ?? null;
    }
    const targets = [this.instances[0], this.model, this.selectedCase.frame, ...this.outgoing.map(o => o.group)];
    const hit = this.raycaster.intersectObjects(targets.filter(object => object.visible), true)[0];
    if (!hit) return null;
    if (hit.instanceId !== undefined) {
      const cell = this.drawnCells[hit.instanceId];
      return cell ? { ...cell } : null;
    }
    let object: THREE.Object3D | null = hit.object;
    while (object) {
      const copy = this.outgoing.find((o) => o.group === object);
      if (copy) return { ...copy.cell };
      object = object.parent;
    }
    return { ...this.selectedCell };
  }
  private trackCoordinate(axis: DragAxis, value: number) {
    return axis === "lane"
      ? value / COLUMN_SPACING + 2
      : (-value - 2.17) / ROW_SPACING + 15.5;
  }
  private dragProjection(): DragProjection {
    if (this.shelf) {
      const rowHeight = THREE.MathUtils.clamp(this.container.clientHeight * 0.1, 50, 90);
      return { lane: { x: 100, y: 0 }, row: { x: 0, y: -rowHeight } };
    }
    this.model.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);
    const center = this.model.localToWorld(new THREE.Vector3(0, 1.85, 0));
    const rect = this.renderer.domElement.getBoundingClientRect();
    const project = (motion: THREE.Vector3) => {
      const from = center
        .clone()
        .addScaledVector(motion, -0.5)
        .project(this.camera);
      const to = center
        .clone()
        .addScaledVector(motion, 0.5)
        .project(this.camera);
      return {
        x: ((to.x - from.x) * rect.width) / 2,
        y: (-(to.y - from.y) * rect.height) / 2,
      };
    };
    // Positive navigation moves the array along -X for columns and -Z for rows.
    return {
      lane: project(new THREE.Vector3(-COLUMN_SPACING, 0, 0)),
      row: project(new THREE.Vector3(0, 0, -ROW_SPACING)),
    };
  }
  private trackPosition(axis: DragAxis, coordinate: number) {
    return axis === "lane"
      ? (coordinate - 2) * COLUMN_SPACING
      : -2.17 - (coordinate - 15.5) * ROW_SPACING;
  }
  private navigatePlane(coordinate: DragPosition) {
    const goal = { lane: Math.round(coordinate.lane), row: Math.round(coordinate.row) };
    if (sameCell(goal, this.selectedCell)) return;
    const from = { ...this.selectedCell };
    const steps = Math.min(64, Math.max(Math.abs(goal.lane - from.lane), Math.abs(goal.row - from.row)));
    this.navigatingDrag = true;
    try {
      // Select physical cells along the travelled segment in one update per cell.
      // Column memory is updated by onSelect, but never pulls a held plane away.
      for (let i = 1; i <= steps; i++) {
        const cell = {
          lane: Math.round(from.lane + (goal.lane - from.lane) * i / steps),
          row: Math.round(from.row + (goal.row - from.row) * i / steps),
        };
        if (!sameCell(cell, this.selectedCell)) this.onSelect?.(fileAtCell(cell), cell);
      }
    } finally {
      this.navigatingDrag = false;
    }
  }
  private stopMomentum() {
    if (this.archiveMomentum) {
      this.columnCamera.velocity = 0;
      this.rail.velocity = 0;
    }
    this.archiveMomentum = null;
  }
  private bindPointer() {
    const canvas = this.renderer.domElement;
    let activePointer: number | null = null;
    let previousX = 0,
      startX = 0,
      startY = 0,
      moved = false;
    let browse = false,
      cancelled = false;
    let startTrack = { lane: 0, row: 0 };
    let shelfDragStep = 0;
    let wheelTotal = 0,
      wheelTime = 0;
    const pointers = new Set<number>();
    const hover = (e: Pick<PointerEvent, 'clientX' | 'clientY' | 'pointerType'>) => {
      if (
        e.pointerType !== "mouse" ||
        !this.canBrowse() ||
        this.archiveMomentum
      )
        return;
      const r = canvas.getBoundingClientRect();
      this.pointer.set(
        (e.clientX - r.left) / r.width - 0.5,
        (e.clientY - r.top) / r.height - 0.5,
      );
      const cell = this.pickCell(e.clientX, e.clientY);
      this.setHover(cell);
      canvas.style.cursor = cell ? "pointer" : "grab";
    };
    this.flushHover = () => {
      const sample = this.pendingHover;
      this.pendingHover = null;
      if (sample) hover(sample);
    };
    const reset = () => {
      this.pendingHover = null;
      const id = activePointer;
      activePointer = null;
      this.dragging = false;
      this.dragTrack = null;
      this.holdingArchive = false;
      browse = false;
      this.setHover(null);
      canvas.style.cursor = this.canBrowse() ? "grab" : "default";
      if (id !== null && canvas.hasPointerCapture(id))
        canvas.releasePointerCapture(id);
    };
    this.cancelPointer = () => {
      cancelled = true;
      this.stopMomentum();
      pointers.clear();
      wheelTotal = 0;
      reset();
    };
    const moveArchive = (e: PointerEvent) => {
      const pending = !this.archiveDrag.active;
      for (const sample of e.getCoalescedEvents?.() ?? []) {
        this.archiveDrag.move(sample.clientX, sample.clientY, sample.timeStamp);
      }
      this.archiveDrag.move(e.clientX, e.clientY, e.timeStamp);
      moved ||= this.archiveDrag.moved;
      if (!this.archiveDrag.active) return;
      if (this.shelf) {
        const step = Math.round(this.archiveDrag.value.row);
        const count = step - shelfDragStep;
        if (count) {
          shelfDragStep = step;
          const ordinal = this.shelf.files.indexOf(this.selectedIndex);
          const length = this.shelf.files.length;
          if (!length) return;
          const target = this.shelf.files[THREE.MathUtils.clamp(ordinal + count, 0, length - 1)];
          const cell = this.shelf.cell(target)!;
          this.navigatingDrag = true;
          try { this.onSelect?.(target, cell); } finally { this.navigatingDrag = false; }
        }
        return;
      }
      if (pending) {
        startTrack = { lane: this.columnCamera.value, row: this.rail.value };
      }
      this.setHover(null);
      this.lastInteraction = this.motionEngine.time;
      canvas.style.cursor = "grabbing";
      this.dragTrack = {
        lane: startTrack.lane + this.archiveDrag.value.lane * COLUMN_SPACING,
        row: startTrack.row - this.archiveDrag.value.row * ROW_SPACING,
      };
      this.columnCamera.value = this.dragTrack.lane;
      this.rail.value = this.dragTrack.row;
      this.columnCamera.velocity = this.rail.velocity = 0;
      this.navigatePlane({
        lane: this.trackCoordinate("lane", this.columnCamera.value),
        row: this.trackCoordinate("row", this.rail.value),
      });
    };
    canvas.addEventListener("pointerdown", (e) => {
      if (!this.active || !this.allowsPointer()) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (!this.canBrowse() && !this.canInspect) return;
      this.dossierResumeStart = -Infinity;
      this.pendingHover = null;
      pointers.add(e.pointerId);
      if (pointers.size > 1) {
        cancelled = true;
        reset();
        return;
      }
      activePointer = e.pointerId;
      cancelled = false;
      moved = this.archiveMomentum !== null;
      shelfDragStep = 0;
      startX = previousX = e.clientX;
      startY = e.clientY;
      browse = this.canBrowse();
      this.stopMomentum();
      if (browse) {
        this.columnCamera.velocity = 0;
        this.rail.velocity = 0;
      }
      this.holdingArchive = browse;
      this.dragging = !browse && this.canInspect;
      startTrack = { lane: this.columnCamera.value, row: this.rail.value };
      this.archiveDrag.start(e.clientX, e.clientY, this.dragProjection(), e.timeStamp);
      this.setHover(null);
      canvas.setPointerCapture(e.pointerId);
      if (this.relayActive) { this.holdingArchive = false; this.dragging = false; }
    }, { signal: this.inputEvents.signal });
    canvas.addEventListener("pointermove", (e) => {
      if (!this.active || !this.allowsPointer()) return;
      if (this.relayActive) {
        if (e.pointerId === activePointer) moved ||= Math.hypot(e.clientX - startX, e.clientY - startY) > 7;
        return;
      }
      if (activePointer !== null && e.pointerId !== activePointer) return;
      if (activePointer === null) {
        // Coalesce uncaptured hover only; dragging and release velocity stay immediate.
        this.pendingHover = { clientX: e.clientX, clientY: e.clientY, pointerType: e.pointerType };
        return;
      }
      if (cancelled) return;
      moved ||= Math.hypot(e.clientX - startX, e.clientY - startY) > 7;
      if (browse) {
        if (!this.canBrowse()) {
          this.cancelPointer();
          return;
        }
        moveArchive(e);
        return;
      }
      if (this.dragging && this.canInspect) {
        this.targetRotation = THREE.MathUtils.clamp(
          this.targetRotation + (e.clientX - previousX) * 0.004,
          -0.8,
          0.8,
        );
        previousX = e.clientX;
      }
    }, { signal: this.inputEvents.signal });
    canvas.addEventListener("pointerup", (e) => {
      pointers.delete(e.pointerId);
      if (e.pointerId !== activePointer) return;
      if (this.relayActive) {
        if (!cancelled && !moved) { const cell = this.pickCell(e.clientX, e.clientY); this.onRelayPick?.(cell ? cellKey(cell) : null); }
        reset(); return;
      }
      if (!cancelled && browse && this.canBrowse()) {
        moveArchive(e);
        if (this.archiveDrag.active) {
          if (!this.shelf && this.motion.dragMomentum) {
            this.archiveMomentum = {
              time: performance.now() / 1000,
              motion: new ArchivePlaneMomentum(
                { lane: this.trackCoordinate("lane", this.columnCamera.value), row: this.trackCoordinate("row", this.rail.value) },
                this.archiveDrag.releaseVelocity(e.timeStamp, false),
              ),
            };
          }
        } else if (!moved) {
          const cell = this.pickCell(e.clientX, e.clientY);
          const index = cell ? this.fileForCell(cell) : undefined;
          if (index !== undefined && this.onExtract) {
            const extract = this.onExtract;
            if (extract(index)) {
              reset();
              return;
            }
          }
          if (cell && sameCell(cell, this.selectedCell) && this.onOpen) {
            reset();
            this.onOpen();
            return;
          }
          if (cell && index !== undefined) this.onSelect?.(index, cell);
        }
      }
      reset();
    }, { signal: this.inputEvents.signal });
    canvas.addEventListener("pointercancel", (e) => {
      pointers.delete(e.pointerId);
      if (e.pointerId === activePointer) {
        cancelled = true;
        reset();
      }
    }, { signal: this.inputEvents.signal });
    canvas.addEventListener("lostpointercapture", (e) => {
      pointers.delete(e.pointerId);
      if (e.pointerId === activePointer) {
        cancelled = true;
        reset();
      }
    }, { signal: this.inputEvents.signal });
    canvas.addEventListener("pointerleave", () => {
      this.pendingHover = null;
      this.pointer.set(0, 0);
      this.setHover(null);
    }, { signal: this.inputEvents.signal });
    canvas.addEventListener(
      "wheel",
      (e) => {
        if (this.relayActive) { e.preventDefault(); return; }
        if (
          !this.canBrowse() ||
          activePointer !== null ||
          e.ctrlKey ||
          Math.abs(e.deltaX) > Math.abs(e.deltaY)
        )
          return;
        e.preventDefault();
        if (this.archiveMomentum) this.stopMomentum();
        const now = performance.now();
        const delta = THREE.MathUtils.clamp(
          e.deltaY *
            (e.deltaMode === 1
              ? 40
              : e.deltaMode === 2
                ? canvas.clientHeight
                : 1),
          -300,
          300,
        );
        if (now - wheelTime > 180 || Math.sign(delta) !== Math.sign(wheelTotal))
          wheelTotal = 0;
        wheelTime = now;
        wheelTotal += delta;
        const steps = Math.min(3, Math.floor(Math.abs(wheelTotal) / 100));
        if (!steps) return;
        const direction = Math.sign(wheelTotal);
        wheelTotal -= direction * steps * 100;
        this.navigatingDrag = true;
        try {
          for (let i = 0; i < steps; i++) this.onNavigate?.("row", direction);
        } finally {
          this.navigatingDrag = false;
        }
      },
      { ...{ passive: false }, signal: this.inputEvents.signal },
    );
    window.addEventListener("blur", () => this.cancelPointer(), { signal: this.inputEvents.signal });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.cancelPointer();
    }, { signal: this.inputEvents.signal });
    window.addEventListener("resize", () => this.cancelPointer(), { signal: this.inputEvents.signal });
    // After multi-touch cancels capture, a finger can finish outside the canvas.
    window.addEventListener("pointerup", (e) => pointers.delete(e.pointerId), { signal: this.inputEvents.signal });
    window.addEventListener("pointercancel", (e) =>
      pointers.delete(e.pointerId), { signal: this.inputEvents.signal }
    );
  }
  update(
    time: number,
    cinematic?: { reveal: number; lift: number; zoom: number; time: number },
  ) {
    if (!this.active || this.reconstructionHeld) return;
    // Let the suspended camera and array gain speed after landing. Consume the
    // held portion of the frame without advancing waves or idle time.
    const resumeSpeed = ease((time - this.dossierResumeStart) / .42);
    if (resumeSpeed < 1) {
      const held = Math.max(0, time - this.motionEngine.time) * (1 - resumeSpeed);
      const paused = this.motionEngine.resume(this.motionEngine.time + held);
      this.lastInteraction += paused;
      this.idlePhaseOffset += paused;
    }
    const stepTime = this.motionEngine.step(time);
    const elapsed = resumeSpeed === 0 ? 0 : stepTime.elapsed;
    const dt = resumeSpeed === 0 ? 0 : stepTime.dt;
    if (!this.loaded) return;
    const levelTime = this.timeRingHandoff ? 1.42 : .88;
    const levelProgress = this.motion.surfaceTransitions ? ease((time - this.timeRingStarted) / levelTime) : 1;
    this.timeRingLevel = THREE.MathUtils.lerp(this.timeRingStartLevel, Number(this.timeRingHandoff), levelProgress);
    const relief = cinematic ? 1 : 1 - this.timeRingLevel;
    this.flushHover();
    const step = !this.motion.surfaceTransitions ? 1 : Math.min(elapsed, .25) / 1.1;
    this.presence += Math.sign(this.presenceTarget - this.presence) * Math.min(step, Math.abs(this.presenceTarget - this.presence));
    this.renderer.domElement.style.opacity = String(THREE.MathUtils.clamp(this.presence / .16, 0, 1));
    this.theme.beginFrame();
    this.scene.environment = this.graphics.environment;
    themeEnvironment(this.scene, this.renderer, this.themeAmount, archiveExposure(this.lightingLook));
    if (this.openingFlight !== undefined) {
      // Less fill gives the near rows readable side faces. Restore the exact
      // hall lighting long before the camera stops; exposure never switches.
      const fill = THREE.MathUtils.lerp(.74, 1, ease((this.openingFlight * 7 - 2.7) / 1.8));
      this.scene.environmentIntensity *= fill;
      for (const light of this.scene.children)
        if (light instanceof THREE.HemisphereLight) light.intensity *= fill;
    }
    if ((this.knowledgeDesk?.visible || this.knowledgeHandoff) && !cinematic && !this.preparingKnowledgeHall) {
      // Deep links have no previously rendered hall. Prepare its actual pose
      // without presenting a frame, then use the same return shot as entry.
      if (this.knowledgeCollection === undefined && !this.knowledgeHandoff) {
        this.preparingKnowledgeHall = true;
        try { this.update(time); this.captureKnowledgeSource(); }
        finally { this.preparingKnowledgeHall = false; }
        this.knowledgeHandoff!.progress = 1;
      }
      this.updateKnowledgeDesk(dt);
      return;
    }
    const blend = 1 - Math.exp(-dt * (this.motion.selectionTransition ? 2.8 : 35));
    const detailBlend = 1 - Math.exp(-dt * (this.motion.detailTransition ? 2.8 : 35));
    this.reveal = cinematic
      ? cinematic.reveal
      : THREE.MathUtils.lerp(this.reveal, this.targetReveal, blend);
    this.rotation = this.targetDetail
      ? THREE.MathUtils.lerp(this.rotation, this.targetRotation, detailBlend)
      : returnStep(this.rotation, dt, !this.motion.detailTransition);
    const shot = cinematic?.time ?? 29.1;
    if (cinematic) {
      this.scanTime = shot;
      this.scanBlend = 1;
    } else {
      this.scanTime += dt;
      this.scanBlend *= Math.exp(-dt * 3);
    }
    if (!this.canBrowse()) {
      this.setHover(null);
      if (this.holdingArchive || this.archiveMomentum) this.cancelPointer();
    }
    if (!this.shelf && this.looping && !cinematic && !this.holdingArchive && !this.archiveMomentum) this.rebaseCoordinates();
    const momentum = !cinematic ? this.archiveMomentum : null;
    if (momentum) {
      momentum.motion.step(Math.min(Math.max(time - momentum.time, 0), 0.25));
      momentum.time = time;
      this.navigatePlane(momentum.motion.value);
      this.lastInteraction = time;
    }
    const hoverKey = !cinematic && this.hoverCell ? cellKey(this.hoverCell) : null;
    if (hoverKey && !this.hoverLifts.has(hoverKey)) this.hoverLifts.set(hoverKey, 0);
    for (const [key, value] of this.hoverLifts) {
      const target = key === hoverKey ? 0.28 : 0;
      const next = cinematic ? 0 : !this.motion.selectionTransition ? target : THREE.MathUtils.lerp(value, target, 1 - Math.exp(-dt * 14));
      if (target === 0 && next < 0.0001) this.hoverLifts.delete(key);
      else this.hoverLifts.set(key, next);
    }
    const hoverLift = (cell: ArchiveCell) => this.hoverLifts.get(cellKey(cell)) ?? 0;
    const chosen = this.cellPosition(this.selectedCell);
    const selectedRow = this.selectedCell.row;
    const selectedLane = this.selectedCell.lane;
    damp(this.shoulder, selectedRow, this.motion.selectionTransition ? 5 : 35, dt);
    damp(this.laneFocus, selectedLane, this.motion.selectionTransition ? 4 : 35, dt);
    // A held or freely coasting plane owns both tracks; selection cannot pull it.
    if ((!this.holdingArchive || this.shelf) && !momentum) {
      damp(this.columnCamera, chosen.x, this.motion.selectionTransition ? 3.7 : 35, dt);
      damp(this.rail, cinematic ? 0 : -2.17 - chosen.z, this.motion.selectionTransition ? 3.7 : 35, dt);
    }
    if (momentum) {
      this.columnCamera.value = this.trackPosition("lane", momentum.motion.lane.value);
      this.rail.value = this.trackPosition("row", momentum.motion.row.value);
      this.columnCamera.velocity = momentum.motion.lane.velocity * COLUMN_SPACING;
      this.rail.velocity = -momentum.motion.row.velocity * ROW_SPACING;
      if (momentum.motion.phase === "idle") this.archiveMomentum = null;
    }
    if (this.dragTrack && !cinematic) {
      this.columnCamera.value = this.dragTrack.lane;
      this.rail.value = this.dragTrack.row;
      this.columnCamera.velocity = this.rail.velocity = 0;
    }
    if (cinematic) {
      this.rail.value = 0;
      this.rail.velocity = 0;
      this.lift.value = extraction(shot);
      this.lift.velocity = 0;
      this.shoulder.value = selectedRow;
      this.laneFocus.value = selectedLane;
      this.laneFocus.velocity = 0;
      this.columnCamera.value = chosen.x;
      this.columnCamera.velocity = 0;
    }
    // Keep the illuminated set near the origin. Lateral navigation is a track
    // movement of the whole array, just like the existing front/back rail.
    const trackX = cinematic ? 0 : this.columnCamera.value;
    const shelf = !cinematic && this.looping ? this.shelf : undefined;
    const shelfCenter = this.trackCoordinate("row", this.rail.value);
    if (this.shelfStand) this.shelfStand.visible = Boolean(shelf?.files.length);
    if (shelf && this.shelfStand) positionShelfStand(this.shelfStand, shelf, shelfCenter);
    const portal = cinematic || this.reduced ? 0 : this.portal;
    const aligningCopy = this.outgoing.some((o) => o.returnY !== null);
    const idle =
      !cinematic &&
      !this.timeRingHandoff &&
      this.motion.idleWave &&
      this.targetReveal > 0 &&
      !this.targetDetail &&
      this.detail < 0.01 &&
      this.returnY === null &&
      !aligningCopy &&
      time - this.lastInteraction > 2.5;
    this.idleGain = cinematic
      ? 0
      : THREE.MathUtils.lerp(
          this.idleGain,
          idle ? (this.playfield.enabled ? (this.playfield.breathing && !this.relayActive ? 1 - this.playfield.bands.activity : 0) : 1) : 0,
          1 - Math.exp(-dt * (idle ? 0.8 : 4)),
        );
    this.pulseGain = THREE.MathUtils.lerp(
      this.pulseGain,
      this.targetDetail || this.returnY !== null || aligningCopy ? 0 : 1,
      1 - Math.exp(-dt * 8),
    );
    const play = this.playfield;
    const activePlay = !cinematic && !this.targetDetail && play.enabled;
    const rhythm = this.rhythm.update(activePlay && !this.reduced ? play.bands : quietBands(), time, dt, this.rhythmStyle);
    this.flatMix += ((activePlay ? play.flatten : 0) - this.flatMix) * (this.reduced ? 1 : 1 - Math.exp(-dt * 4));
    this.subduedIndex.value = Math.max(Number(this.selectedIndexOnly), this.flatMix);
    const indexDim = (lift: number) => this.selectedIndexOnly
      ? 1 - ease(lift / .4) * (1 - this.flatMix)
      : this.flatMix;
    const gameTarget = activePlay ? play.target : null;
    if (gameTarget && !this.relayLifts.has(gameTarget)) this.relayLifts.set(gameTarget, 0);
    for (const [key, height] of this.relayLifts) {
      const next = height + ((key === gameTarget ? .95 : 0) - height) * (this.reduced ? 1 : 1 - Math.exp(-dt * 8));
      if (next < .001 && key !== gameTarget) this.relayLifts.delete(key); else this.relayLifts.set(key, next);
    }
    const spectrumPoint = new THREE.Vector3();
    const screenX = (row: number, lane: number) => {
      spectrumPoint.set((lane - 2) * COLUMN_SPACING - trackX, -4.6, (row - 15.5) * ROW_SPACING + this.rail.value).project(this.camera);
      return (spectrumPoint.x + 1) / 2;
    };
    this.motionEngine.prepareSelection(!cinematic && this.motion.selectionWave ? this.pulseGain : 0);
    const fieldCache = new Map<number, Map<number, number>>();
    // The flyover uses the live archive. A travelling crest crosses its rows
    // while the camera is close; its envelope is zero well before handoff.
    const openingTime = this.openingFlight === undefined ? undefined : this.openingFlight * 7;
    const calculateField = (row: number, lane: number) => {
      if (cinematic)
        return cinematicField(
          row,
          lane,
          shot,
          this.shoulder.value,
          this.laneFocus.value,
        );
      const openingHeight = openingTime === undefined ? 0 : archiveWave(
        row - selectedRow + 36,
        lane - selectedLane + 2,
        22 + openingTime,
      );
      const height = openingHeight +
        archiveWave(
          row + this.coordinateOrigin.row,
          lane + this.coordinateOrigin.lane,
          this.scanTime,
        ) *
          this.scanBlend;
      const breathing = idleWave(
          row + this.coordinateOrigin.row,
          lane + this.coordinateOrigin.lane,
        time - this.idlePhaseOffset,
        ) *
          this.idleGain;
      const pulseHeight = this.motion.selectionWave ? this.motionEngine.selectionHeight(row, lane) : 0;
      const distance = row - this.shoulder.value;
      if (shelf) return 0.27 + 0.46 * Math.exp(-distance * distance * 1.4) + breathing + 0.5 * pulseHeight;
      return (
        (height +
        settlingWave(distance, 26.56) *
          columnStrength(lane, this.laneFocus.value)) * (1 - this.flatMix) + breathing + pulseHeight +
        (activePlay && !this.reduced ? rhythmDisplacement(row, lane, time, play.bands, play.strength, rhythm, screenX(row, lane)) : 0) +
        (this.relayLifts.get(cellKey({ row, lane })) ?? 0)
      );
    };
    const field = (row: number, lane: number): number => {
      let values = fieldCache.get(lane);
      if (!values) { values = new Map(); fieldCache.set(lane, values); }
      const previous = values.get(row);
      if (previous !== undefined) return previous;
      const value = relief === 0 ? 0 : calculateField(row, lane) * relief;
      values.set(row, value);
      return value;
    };
    const selectedBase = chosen.y + field(selectedRow, selectedLane);
    if (!cinematic) {
      if (this.returnY !== null && this.rotation !== 0) {
        this.lift.value = this.returnY - selectedBase;
        this.lift.velocity = 0;
      } else {
        this.returnY = null;
        damp(
          this.lift,
          this.targetDetail
            ? INSPECTION_LIFT
            : this.timeRingHandoff || this.outgoing.some(
                  (o) =>
                    o.returnY !== null &&
                    o.cell.lane === selectedLane &&
                    Math.abs(o.cell.row - selectedRow) < 5,
                )
              ? 0
              : 0.4 * this.targetReveal * (1 - this.flatMix),
          this.timeRingHandoff
            ? 12
            : !this.motion.detailTransition
            ? 35
            : this.deferSelectionPulse &&
                !this.targetDetail &&
                this.lift.value < 0.4
              ? 7.6
              : 4.2,
          dt,
        );
      }
    }
    const cameraTarget = this.targetDetail
      ? ease((this.lift.value - 0.8) / 2.4)
      : this.returnY !== null
        ? this.detail
        : ease((this.lift.value - 0.4) / (INSPECTION_LIFT - 0.4));
    this.detail = cinematic
      ? cinematic.zoom
      : THREE.MathUtils.lerp(this.detail, cameraTarget, detailBlend);
    const detail = this.detail;
    // Keep the physical decryption timeline alive even when its model visuals
    // are disabled; the document mask uses the same timeline independently.
    this.decryption.update(dt, detail > .78 && this.lift.value > 3.3, false,
      cinematic ? shot + 5 : undefined);
    this.appearance.apply(this.model, ease(this.lift.value / 0.4));
    this.appearance.setClarity(this.model, Math.max(this.modelClarity(), ease(portal / 0.52)));
    // Reference 26.92–27.76: the array travels horizontally into a white field.
    const entry = cinematic ? ease((shot - 21.9) / 0.86) : this.reveal;
    const entranceTime = THREE.MathUtils.clamp((shot - 21.92) / 0.75, 0, 1);
    const entryZ = cinematic
      ? -23 * (1 - entranceTime) ** 2
      : -28 * (1 - entry);
    for (let i = this.outgoing.length - 1; i >= 0; i--) {
      const o = this.outgoing[i];
      const p = this.cellPosition(o.cell);
      const baseY = p.y + field(o.cell.row, o.cell.lane);
      o.group.rotation.y = returnStep(o.group.rotation.y, dt, !this.motion.detailTransition);
      if (o.returnY !== null) {
        o.lift.value = o.returnY - baseY;
        o.lift.velocity = 0;
        if (o.group.rotation.y === 0) o.returnY = null;
      } else damp(o.lift, 0, !this.motion.detailTransition ? 35 : this.timeRingHandoff ? 8.5 : 4.5, dt);
      o.group.position.set(
        shelf ? shelf.x(o.cell.row, shelfCenter) : p.x - trackX,
        baseY + relief * (o.lift.value + hoverLift(o.cell) - this.presentationDrop(o.cell)),
        shelf ? shelf.z(o.cell.row, shelfCenter) + entryZ : p.z + entryZ + this.rail.value,
      );
      const quality = ease(o.lift.value / 0.4);
      o.clarity = this.motion.modelDecryption ? o.clarity * Math.exp(-dt * 9) : 0;
      this.appearance.apply(o.group, quality);
      this.appearance.setTheme(o.group, this.theme.sample(o.cell, time), indexDim(o.lift.value));
      this.appearance.setClarity(o.group, o.clarity);
      const { row, lane } = o.cell;
      o.group.rotation.x =
        (field(row + 0.5, lane) - field(row - 0.5, lane)) *
        0.024 *
        (1 - detail) *
        (1 - quality);
      if (relief === 0 || (o.lift.value < 0.0001 && Math.abs(o.group.rotation.y) < 0.0001)) {
        this.scene.remove(o.group);
        this.appearance.dispose(o.group);
        this.outgoing.splice(i, 1);
      }
    }
    if (
      this.pendingPulse &&
      !cinematic &&
      !this.targetDetail &&
      this.targetReveal
    ) {
      const selectedY = selectedBase + this.lift.value;
      const oldCardsLower = this.outgoing.every(
        (old) =>
          old.cell.lane !== selectedLane ||
          Math.abs(old.cell.row - selectedRow) > 4 ||
          old.group.position.y + 0.015 < selectedY,
      );
      // The new file causes the wave: finish most of its rise and let nearby
      // outgoing files get below it before starting the outward pulse.
      if (this.lift.value >= 0.35 && this.returnY === null && oldCardsLower) {
        if (this.motion.selectionWave) this.emitPulse(this.pendingPulse);
        this.pendingPulse = null;
      }
    }
    this.appearance.setTheme(this.model, this.theme.sample(this.selectedCell, time), indexDim(this.lift.value));
    this.model.position.set(
      shelf ? shelf.x(selectedRow, shelfCenter) : chosen.x - trackX,
      chosen.y + field(selectedRow, selectedLane) + (this.lift.value + hoverLift(this.selectedCell)
        - this.presentationDrop(this.selectedCell) + 2.85 * ease(portal / 0.55)) * relief,
      shelf ? shelf.z(selectedRow, shelfCenter) + entryZ : chosen.z + entryZ + this.rail.value,
    );
    // Extraction only changes elevation. Reframing belongs to the camera.
    this.model.rotation.set(
      (field(selectedRow + 0.5, selectedLane) -
        field(selectedRow - 0.5, selectedLane)) *
        0.024 *
        (1 - detail) *
        (1 - ease(this.lift.value / 0.4)),
      cinematic ? 0 : (this.rotation + (shelf?.yaw(selectedRow, shelfCenter) ?? 0) * (1 - detail)) * relief,
      0,
    );
    const showSelection = this.selectedIndex !== this.extractedIndex && (!shelf || shelf.files.length > 0);
    const section = records[this.selectedIndex].sectionKey;
    const articulated = !cinematic && !shelf && (this.selectedIndex === dossierIndex || section === "knowledge" || section === "observatory");
    this.model.visible = showSelection && !articulated;
    this.selectedCase.frame.visible = showSelection && articulated;
    if (this.selectedCase.frame.visible) this.placeSelectedCase(this.model.position, this.model.quaternion);
    const layout = this.container.closest<HTMLElement>("[data-layout]")?.dataset.layout ?? "";
    const responsiveOpening = Boolean(cinematic) && layout === "opening";
    const passage = this.archivePassage.sample(
      this.coordinateOrigin.lane + trackX / COLUMN_SPACING,
      elapsed,
      !cinematic && !this.timeRingHandoff && !shelf && this.portal === 0 && this.looping && this.presenceTarget === 1 && !this.targetDetail
        && detail < 0.02 && this.motion.selectionTransition,
    );
    let anchor = archiveCameraAnchor({
      shot,
      detail,
      cinematic: Boolean(cinematic),
      atlasLook: this.lightingLook === "atlas",
      width: this.container.clientWidth,
      height: this.container.clientHeight,
      layout,
      model: this.model.position,
      shelf: Boolean(shelf),
      shelfFocusX: shelf?.focusX(shelfCenter),
      portal,
      core: portal > 0 ? this.model.localToWorld(new THREE.Vector3(CASSETTE.core.x, CASSETTE.core.y, CASSETTE.core.z)) : undefined,
      passage,
      pointer: this.motion.pointerParallax && !this.uiOnlyParallax ? this.pointer : undefined,
    });
    if (this.openingFlight !== undefined) anchor = archiveOpeningAnchor(anchor, this.openingFlight);
    const handoffView = !shelf ? 1 - relief : 0;
    if (handoffView > 0) {
      // Raise the lens as the live rows become one level plane. A more open
      // view reads the full length of the paper rather than the case faces.
      const aim = anchor.aim.clone();
      aim.y = -4.6 + CASSETTE.height - .03;
      const offset = anchor.position.clone().sub(anchor.aim);
      const horizontal = Math.hypot(offset.x, offset.z);
      const distance = offset.length();
      const elevation = Math.atan2(offset.y, horizontal) + THREE.MathUtils.degToRad(13);
      offset.multiplyScalar(distance * Math.cos(elevation) / horizontal);
      offset.y = distance * Math.sin(elevation);
      anchor = interpolateAnchor(anchor, { aim, position: aim.clone().add(offset), fov: anchor.fov }, handoffView);
    }
    const transition = (this.targetDetail || detail > 0.01)
      ? this.motion.detailTransition : this.motion.selectionTransition;
    const cameraBlend = this.placeInitialCamera || this.preparingKnowledgeHall || cinematic || this.openingFlight !== undefined || !transition
      ? 1 : 1 - Math.exp(-dt * 5);
    this.placeInitialCamera = false;
    this.cameraDirector.moveTo(anchor, Math.max(cameraBlend, ease(portal / 0.72), ease((handoffView - .87) / .13)));
    const fog = this.scene.fog as THREE.Fog;
    // The camera position is damped after its target distance changes. Anchor
    // fog to the rendered camera, or entry puts the array behind the far plane
    // until the camera catches up (a brief white wash that exit never showed).
    const renderedDistance = this.cameraDirector.distanceToAim;
    const fogTheme = this.themeAmount;
    fog.near = renderedDistance + THREE.MathUtils.lerp(5 - 4 * fogTheme, -1, detail) + 9 * handoffView;
    fog.far = renderedDistance + THREE.MathUtils.lerp(25 - 9 * fogTheme, 12, detail) + 11 * handoffView;

    // Music can depend on projected X; invalidate after the camera advances.
    if (activePlay && !this.reduced) fieldCache.clear();
    // Build and compact the instance set only after the actual damped camera
    // is final for this frame. Picking uses the same packed index-to-cell map.
    const fixed = (Boolean(cinematic) || !this.looping) && !responsiveOpening;
    const trackZ = entryZ + this.rail.value;
    const hidden = new Set(this.outgoing.map(o => cellKey(o.cell)));
    hidden.add(cellKey(this.selectedCell));
    const packCells = (camera: THREE.PerspectiveCamera, hallFrame: boolean) => {
      this.cells = shelf ? shelf.visible(shelfCenter) : fixed ? Array.from({ length: 160 }, (_, i) => poolCell(i))
        : this.visibility.update(camera, fog.far, trackX, trackZ, this.extraCoverage);
      this.drawnCells = [];
      if (hallFrame) this.relayPoints.clear();
      this.drawCoverage.update(camera);
      const profileCell = import.meta.env.DEV && hallFrame && !shelf ? selectionCell(dossierIndex, this.selectedCell) : undefined;
      if (hallFrame) this.profileInstanceInView = false;
      this.shadowCoverage?.begin();
      this.matrixUpdates ??= new InstanceUpdates(this.instances[0].instanceMatrix);
      if (this.themeAttribute) this.themeUpdates ??= new InstanceUpdates(this.themeAttribute);
      for (const cell of this.cells) {
        const { row, lane } = cell;
        const hiddenCell = hidden.has(cellKey(cell));
        const tracksProfile = profileCell && sameCell(cell, profileCell);
        if (hiddenCell && !tracksProfile) continue;
        const x = shelf ? shelf.x(row, shelfCenter) : (lane - 2) * COLUMN_SPACING - trackX;
        const y = -4.6 + field(row, lane) + (hoverLift(cell) - this.presentationDrop(cell)) * relief;
        const z = shelf ? shelf.z(row, shelfCenter) + entryZ : (row - 15.5) * ROW_SPACING + trackZ;
        if (tracksProfile) {
          this.profileInstanceInView = this.drawCoverage.contains(x, y, z);
          if (hiddenCell) continue;
        }
        if (!shelf && !fixed && !this.visibility.intersects(x, y, z)) continue;

        const slope = field(row + .5, lane) - field(row - .5, lane);
        this.dummy.position.set(x, y, z);
        this.dummy.rotation.set(slope * .024 * (1 - detail), shelf?.yaw(row, shelfCenter) ?? 0, 0);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        if (hallFrame && play.enabled) this.relayPoints.set(cellKey(cell), { cell: { ...cell }, point: new THREE.Vector3(0, 3.5, 0).applyMatrix4(this.dummy.matrix) });
        this.shadowCoverage?.add(this.dummy.matrix);
        if (!this.drawCoverage.contains(x, y, z)) continue;
        const i = this.drawnCells.length;
        this.ensureInstanceCapacity(i + 1);
        this.drawnCells.push(cell);
        this.themeUpdates?.scalar(i, this.theme.sample(cell, time));
        this.matrixUpdates!.set(i * 16, this.dummy.matrix.elements);
      }
      if (hallFrame) this.awaitingShelfFrame = false;
      const countChanged = this.instances[0].count !== this.drawnCells.length;
      const visibleMatricesChanged = this.matrixUpdates!.commit();
      const shadowMatricesChanged = this.shadowCoverage?.commit() ?? false;
      const matricesChanged = visibleMatricesChanged || shadowMatricesChanged;
      for (const inst of this.instances) {
        inst.count = this.drawnCells.length;
        if (this.preparingKnowledgeHall) inst.visible = true;
      }
      // Picking uses only the first instanced surface. The other batches disable
      // renderer culling and do not need an O(n) bound recomputation each frame.
      if (matricesChanged || countChanged || !this.instances[0].boundingSphere) this.instances[0].computeBoundingSphere();
      this.themeUpdates?.commit();
      return matricesChanged;
    };
    const matricesChanged = packCells(this.camera, true);
    // The folder borrows this frame's hall. Keep the same field and slot
    // coordinates, but repack the array as its camera tilts and pans.
    if (this.folderBorrowed) this.packFolderCells = camera => packCells(camera, false);
    let neighborTop = -Infinity;
    const lane = selectedLane,
      row = selectedRow;
    for (let r = row - 5; r <= row + 5; r++) {
      if (r !== row)
        neighborTop = Math.max(neighborTop, -4.6 + field(r, lane) + 3.76);
    }
    for (const o of this.outgoing) {
      if (o.cell.lane === lane && Math.abs(o.cell.row - row) <= 5) {
        neighborTop = Math.max(neighborTop, o.group.position.y + 3.76);
      }
    }
    this.clearance = this.model.position.y - neighborTop;
    this.canInspect =
      !cinematic &&
      Boolean(this.targetDetail) &&
      detail > 0.9 &&
      this.pulseGain < 0.01 &&
      this.clearance > 0.3;
    this.container.dataset.inspection =
      this.returnY !== null
        ? "aligning"
        : this.canInspect
          ? "ready"
          : this.targetDetail
            ? "lifting"
            : "preview";
    const focalPoint = this.model.position
      .clone()
      .add(new THREE.Vector3(0, 2, 0))
      .applyMatrix4(this.camera.matrixWorldInverse);
    const bokehUniforms = this.bokeh.uniforms as Record<
      string,
      { value: number }
    >;
    bokehUniforms.focus.value = -focalPoint.z;
    bokehUniforms.aperture.value =
      (THREE.MathUtils.lerp(0.0003, 0.0008, detail) *
        this.quality.depthOfField) /
      100;
    if (this.preparingKnowledgeHall) { this.scene.updateMatrixWorld(true); return; }
    this.renderer.info.reset();
    // Keep all simulation and picking current. Reuse the composited canvas only
    // when its actual inputs are identical, including late textures and materials.
    const state = this.renderState;
    this.scene.updateMatrixWorld();
    // A changed instance buffer already proves the image changed. Avoid a
    // material/matrix snapshot on those busy frames; capture when it settles.
    if (matricesChanged || cinematic) {
      state.invalidate();
    } else {
      state.begin();
      state.floats(...this.camera.projectionMatrix.elements, ...this.camera.matrixWorldInverse.elements,
        ...this.camera.position.toArray(),
        fog.near, fog.far, this.themeAmount, this.subduedIndex.value,
        bokehUniforms.focus.value, bokehUniforms.aperture.value);
      this.scene.traverse(object => {
        state.add(object.id, Number(object.visible));
        if (!(object instanceof THREE.Mesh)) return;
        object.modelViewMatrix.multiplyMatrices(this.camera.matrixWorldInverse, object.matrixWorld);
        object.normalMatrix.getNormalMatrix(object.modelViewMatrix);
        state.floats(...object.modelViewMatrix.elements, ...object.normalMatrix.elements, ...object.matrixWorld.elements);
        const mat = object.material as THREE.MeshPhysicalMaterial;
        // Three increments material.version for its own double-sided transmission
        // passes. Track application-controlled inputs, not that render-side counter.
        state.add(object.geometry.id, mat.uuid, mat.map?.uuid, mat.map?.version ?? 0);
        state.floats(
          mat.opacity, mat.roughness, mat.metalness, mat.transmission, mat.thickness,
          mat.attenuationDistance, mat.clearcoat, mat.clearcoatRoughness,
          mat.color.r, mat.color.g, mat.color.b,
          mat.attenuationColor?.r ?? 0, mat.attenuationColor?.g ?? 0, mat.attenuationColor?.b ?? 0);
        for (const name of ['appearance', 'glassClarity', 'themeAmount', 'subduedIndex'])
          state.floats(object.userData[name]?.value ?? 0);
        if (object instanceof THREE.InstancedMesh)
          state.add(object.count, object.instanceMatrix.version, this.themeAttribute?.version ?? 0);
      });
      if (!state.end()) { this.reusedFrames++; return; }
    }
    this.renderedFrames++;
    const shadow = this.shadowState;
    shadow.begin();
    shadow.add(this.light.shadow.mapSize.x, Number(this.renderer.shadowMap.enabled));
    shadow.floats(...this.light.matrixWorld.elements, ...this.light.target.matrixWorld.elements);
    this.scene.traverseVisible(object => {
      if (!(object instanceof THREE.Mesh) || !object.castShadow) return;
      shadow.add(object.id, object.geometry.id);
      shadow.floats(...object.matrixWorld.elements);
      if (object instanceof THREE.InstancedMesh) shadow.add(object.count, object.instanceMatrix.version);
    });
    this.renderer.shadowMap.needsUpdate = shadow.end() || this.light.shadow.needsUpdate;
    if (this.superPerformance) this.renderer.render(this.scene, this.camera);
    else this.composer.render();
    this.drawCalls = this.renderer.info.render.calls;
    this.triangles = this.renderer.info.render.triangles;
  }
  /** The desk shares the archive's lights, canvas, quality settings and input. */
  private updateKnowledgeDesk(dt: number) {
    const desk = this.knowledgeDesk!;
    // Hall ripples have no owner in the rail mechanism. Do not retain a deferred
    // pulse that the hall-only extraction branch would otherwise never commit.
    this.pendingPulse = null;
    if (this.motionEngine.pulses.length) this.motionEngine.clear();
    const reduced = !this.motion.detailTransition || !this.motion.surfaceTransitions;
    const width = this.container.clientWidth, height = this.container.clientHeight;
    const handoff = this.knowledgeHandoff;
    if (handoff) {
      // On return the page and lid settle first, then the closed case retraces
      // the same shot. A new click reverses this scalar from its current value.
      const target = this.knowledgeCollection !== undefined ? 1 : 0;
      if (target || desk.state.opening < .12 || reduced)
        handoff.progress = reduced ? target : THREE.MathUtils.clamp(handoff.progress + (target ? 1 : -1) * dt / 1.05, 0, 1);
    }
    const travel = handoff ? ease(handoff.progress) : 1;
    const hallVisibility = 1 - ease(travel / .68);
    const anchor = desk.anchor(width, height);
    this.cameraDirector.moveTo(handoff ? interpolateAnchor(handoff.anchor, anchor, travel) : anchor, 1);
    desk.setArrival(handoff ? travel : 1);
    if (handoff) {
      desk.group.position.copy(handoff.pose.position).lerp(new THREE.Vector3(0, -4.51, -1.8), travel);
      desk.group.quaternion.copy(handoff.pose.quaternion).slerp(new THREE.Quaternion(), travel);
      desk.group.scale.copy(handoff.pose.scale).lerp(new THREE.Vector3(1, 1, 1), travel);
    }
    this.model.visible = false;
    this.selectedCase.frame.visible = false;
    if (this.shelfStand) this.shelfStand.visible = false;
    this.outgoing.forEach(copy => { copy.group.visible = false; });
    for (const instance of this.instances) instance.visible = false;
    if (this.shadowCoverage) this.shadowCoverage.mesh.visible = false;
    this.shadowState.invalidate();
    desk.setExtractedIndex(this.extractedIndex);
    desk.update(dt, reduced, width, height, this.camera, this.themeAmount, document.getElementById("detail-content") ?? undefined);
    if (handoff) desk.group.visible = handoff.progress > .015;
    this.detail = desk.readingProgress;
    this.reveal = 1;
    this.lift.value = this.targetDetail ? INSPECTION_LIFT : .4;
    this.lift.velocity = 0;
    this.decryption.update(dt, this.detail > .6, false);
    if (this.detail > .75) this.decryption.finish();
    this.awaitingShelfFrame = false;
    this.canInspect = false;
    this.container.dataset.inspection = this.targetDetail ? "ready" : "preview";
    const fog = this.scene.fog as THREE.Fog;
    const distance = this.cameraDirector.distanceToAim;
    fog.near = distance + THREE.MathUtils.lerp(5, 7, travel);
    fog.far = distance + THREE.MathUtils.lerp(25, 45, travel);
    this.scene.updateMatrixWorld(true);
    // The matte desk needs less diffuse fill than the translucent hall shells.
    // Keep these render-local: the next hall, dossier and viewer retain their
    // exact lighting baseline and renderer exposure.
    const exposure = this.renderer.toneMappingExposure;
    const environment = this.scene.environmentIntensity;
    const floor = this.scene.getObjectByName("archive-floor") as THREE.Mesh;
    const floorMaterial = floor.material;
    floor.material = this.knowledgeFloor;
    const lights = this.scene.children.filter((object): object is THREE.Light => object instanceof THREE.Light)
      .map(light => ({ light, intensity: light.intensity }));
    this.renderer.toneMappingExposure = exposure * THREE.MathUtils.lerp(1, .86, travel);
    this.scene.environmentIntensity = environment * THREE.MathUtils.lerp(1, .48, travel);
    for (const { light } of lights) {
      if (light instanceof THREE.HemisphereLight) light.intensity *= THREE.MathUtils.lerp(1, .45, travel);
      else if (light !== this.light) light.intensity *= THREE.MathUtils.lerp(1, .55, travel);
    }
    const restoreLighting = () => {
      floor.material = floorMaterial;
      this.renderer.toneMappingExposure = exposure;
      this.scene.environmentIntensity = environment;
      for (const { light, intensity } of lights) light.intensity = intensity;
    };
    const state = this.renderState;
    state.begin();
    state.floats(...this.camera.projectionMatrix.elements, ...this.camera.matrixWorldInverse.elements, this.themeAmount,
      this.renderer.toneMappingExposure, this.scene.environmentIntensity, ...lights.map(({ light }) => light.intensity));
    this.scene.traverseVisible(object => {
      if (!(object instanceof THREE.Mesh)) return;
      state.add(object.id, object.geometry.id);
      state.floats(...object.matrixWorld.elements);
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials as THREE.MeshStandardMaterial[]) {
        state.add(material.map?.uuid, material.map?.version ?? 0);
        state.floats(material.opacity, material.color.r, material.color.g, material.color.b);
      }
    });
    if (!state.end()) { this.reusedFrames++; restoreLighting(); return; }
    this.renderer.info.reset();
    this.renderer.shadowMap.needsUpdate = true;
    const background = this.scene.background;
    const autoClear = this.renderer.autoClear;
    try {
      if (handoff && this.knowledgeBackdrop.render(this.renderer, hallVisibility)) {
        this.scene.background = null;
        this.renderer.autoClear = false;
        this.renderer.clearDepth();
      }
      this.renderer.render(this.scene, this.camera);
    } finally {
      this.scene.background = background;
      this.renderer.autoClear = autoClear;
      restoreLighting();
    }
    this.renderedFrames++;
    this.drawCalls = this.renderer.info.render.calls;
    this.triangles = this.renderer.info.render.triangles;
    if (handoff && handoff.progress === 0 && this.knowledgeCollection === undefined) {
      desk.group.visible = false;
      this.releaseKnowledgeSource();
      this.model.visible = true;
      this.renderState.invalidate();
    }
  }
  projectCard(x: number, y: number) {
    if (this.knowledgeDesk?.visible) {
      const corners = this.knowledgeDesk.projectPaper(this.camera, this.container.clientWidth, this.container.clientHeight);
      if (corners) return [
        THREE.MathUtils.lerp(corners[3][0], corners[1][0], (x + 2.5) / 5),
        THREE.MathUtils.lerp(corners[3][1], corners[1][1], y / 3.7),
      ];
    }
    this.model.updateMatrixWorld(true);
    const p = this.model
      .localToWorld(new THREE.Vector3(x, y, 0.255))
      .project(this.camera);
    return [(p.x + 1) * this.container.clientWidth / 2, (1 - p.y) * this.container.clientHeight / 2];
  }
  projectArchiveFace(index: number) {
    const width = this.container.clientWidth, height = this.container.clientHeight;
    if (this.knowledgeDesk?.visible)
      return this.knowledgeDesk.projectPaper(this.camera, width, height, index);
    if (index !== this.selectedIndex || !this.loaded) return;
    if (this.selectedCase.frame.visible) return projectDossierCase(this.selectedCase, this.camera, width, height);
    this.model.updateMatrixWorld(true);
    const halfWidth = CASSETTE.width / 2;
    return [[-halfWidth, CASSETTE.height], [halfWidth, CASSETTE.height], [halfWidth, 0], [-halfWidth, 0]].map(([x, y]) => {
      const point = this.model.localToWorld(new THREE.Vector3(x, y, .255)).project(this.camera);
      return [(point.x + 1) * width / 2, (1 - point.y) * height / 2];
    });
  }
  /** Render the destination once. Its packed instances, the lifted selection
   * and the real camera stay registered with the drawing until it is lifted. */
  holdReconstruction() {
    if (!this.active || !this.loaded || this.shelf || this.targetDetail || this.knowledgeDesk?.visible || this.knowledgeHandoff) return [];
    this.clearOutgoing();
    this.setTimeRingHandoff(false);
    this.timeRingLevel = this.timeRingStartLevel = 0;
    this.pointer.set(0, 0);
    this.pendingHover = null;
    this.hoverLifts.clear();
    this.placeInitialSelection();
    this.pendingPulse = null;
    this.motionEngine.clear();
    this.archivePassage.sample(0, 0, false);
    this.idleGain = this.scanBlend = 0;
    this.lastInteraction = performance.now() / 1000;
    this.renderState.invalidate();
    this.update(this.lastInteraction);
    const strokes = archiveStrokes(this.camera, this.renderer.domElement.getBoundingClientRect(),
      this.instances, this.drawnCells, this.selectedCell, this.model.matrixWorld);
    this.reconstructionHeld = strokes.length > 0;
    return strokes;
  }
  releaseReconstruction() {
    if (!this.reconstructionHeld) return;
    this.reconstructionHeld = false;
    const paused = this.motionEngine.resume(performance.now() / 1000);
    this.lastInteraction += paused;
    this.idlePhaseOffset += paused;
  }
  /** Complete roof lines across the level archive, in viewport CSS pixels. */
  projectTimeRingEdges() {
    const batch = this.instances[0];
    if (!this.loaded || !batch?.visible || !this.timeRingSettled) return [];
    const { width, height, left, top } = this.container.getBoundingClientRect();
    if (!width || !height) return [];
    type Point = readonly [number, number];
    type Edge = readonly [Point, Point];
    type Row = { left: number; right: number; y: number; z: number };
    const rows = new Map<number, Row>();
    const matrix = new THREE.Matrix4();
    const center = new THREE.Vector3();
    const halfSpine = CASSETTE.width / 2 - .30;
    const roof = CASSETTE.height - .03;
    const collect = (index: number, transform: THREE.Matrix4) => {
      center.setFromMatrixPosition(transform);
      const a = center.x - halfSpine;
      const b = center.x + halfSpine;
      const row = rows.get(index);
      if (row) {
        row.left = Math.min(row.left, a);
        row.right = Math.max(row.right, b);
      } else {
        rows.set(index, { left: a, right: b, y: center.y + roof, z: center.z });
      }
    };
    if (this.model.visible || this.selectedCase.frame.visible) collect(this.selectedCell.row, this.model.matrixWorld);
    this.drawnCells.forEach(({ row }, index) => {
      batch.getMatrixAt(index, matrix);
      collect(row, matrix.premultiply(batch.matrixWorld));
    });

    const projected = new THREE.Vector3();
    const project = (x: number, y: number, z: number): Point => {
      projected.set(x, y, z).project(this.camera);
      return [(projected.x + 1) * width / 2, (1 - projected.y) * height / 2];
    };
    const clip = (row: Row, lip: number): Edge | undefined => {
      // Continue each roof lip across the small joins in this row. Trimming
      // only at the viewport keeps the full stroke available for the morph.
      let a = project(row.left, row.y, row.z + lip);
      let b = project(row.right, row.y, row.z + lip);
      if (a[0] > b[0]) [a, b] = [b, a];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      if (!Number.isFinite(dx + dy) || dx <= 0) return;
      let from = 0, to = 1;
      for (const [start, delta, limit] of [[a[0], dx, width], [a[1], dy, height]]) {
        if (Math.abs(delta) < .001) {
          if (start < 0 || start > limit) return;
          continue;
        }
        const first = -start / delta;
        const last = (limit - start) / delta;
        from = Math.max(from, Math.min(first, last));
        to = Math.min(to, Math.max(first, last));
      }
      if (dx * (to - from) < width * .32) return;
      const screen = (t: number): Point => [left + a[0] + dx * t, top + a[1] + dy * t];
      return [screen(from), screen(to)];
    };

    const ordered = [...rows.values()].sort((a, b) => a.z - b.z);
    const front = .188;
    const back = -.19;
    const count = 23;
    const lipLines = (lips: number[]) => ordered.flatMap(row => lips.flatMap(lip => {
      const edge = clip(row, lip);
      return edge ? [edge] : [];
    }));
    const main = lipLines([front]);
    const lines = main.length >= count ? main : lipLines([back, front]);
    if (lines.length <= count) return lines;
    return Array.from({ length: count }, (_, i) => lines[Math.round(i * (lines.length - 1) / (count - 1))]);
  }
  setExtractedIndex(index?: number) {
    if (this.extractedIndex === index) return;
    this.extractedIndex = index;
    this.renderState.invalidate();
  }
  holdArchiveSlots(held: boolean) {
    this.knowledgeDesk?.holdSlotArrangement(held);
  }
  get decryptionFrame() { return this.decryption.frame; }

  private placeSelectedCase(position: THREE.Vector3, rotation: THREE.Quaternion) {
    this.selectedCase.frame.quaternion.copy(rotation);
    this.selectedCase.frame.position.set(0, dossierCenterHeight, 0).applyQuaternion(rotation).add(position);
  }

  /** Draw the live hall with the dossier at its current lift or landing pose. */
  private renderDossierLanding(camera: THREE.PerspectiveCamera, effects: number) {
    const frame = this.selectedCase.frame;
    const parent = frame.parent!;
    const position = frame.position.clone();
    const rotation = frame.quaternion.clone();
    this.scene.attach(frame);
    try {
      const focus = frame.position.clone().add(new THREE.Vector3(0, 2 - dossierCenterHeight, 0).applyQuaternion(frame.quaternion));
      this.renderArchiveCamera(this.scene, camera, focus, effects);
    } finally {
      parent.add(frame);
      frame.position.copy(position);
      frame.quaternion.copy(rotation);
    }
  }

  private renderArchiveCamera(scene: THREE.Scene, camera: THREE.PerspectiveCamera, target: THREE.Vector3,
    effects: number, apertureScale = 1) {
    if (this.superPerformance) {
      this.renderer.render(scene, camera);
      return;
    }
    const colourPass = this.composer.passes[0] as RenderPass;
    const aoEnabled = this.ao.enabled;
    const bokehEnabled = this.bokeh.enabled;
    const uniforms = this.bokeh.uniforms as Record<string, { value: number }>;
    const aperture = uniforms.aperture.value;
    const focus = uniforms.focus.value;
    const distance = -target.clone().applyMatrix4(camera.matrixWorldInverse).z;
    colourPass.scene = this.ao.scene = this.bokeh.scene = scene;
    colourPass.camera = this.ao.camera = this.bokeh.camera = camera;
    this.ao.enabled = aoEnabled && effects > 0;
    this.bokeh.enabled = bokehEnabled && effects > 0;
    this.ao.occlusionWeight.value = effects;
    uniforms.aperture.value = aperture * effects * apertureScale;
    uniforms.focus.value = distance;
    try { this.composer.render(); }
    finally {
      colourPass.scene = this.ao.scene = this.bokeh.scene = this.scene;
      colourPass.camera = this.ao.camera = this.bokeh.camera = this.camera;
      this.ao.enabled = aoEnabled;
      this.bokeh.enabled = bokehEnabled;
      this.ao.occlusionWeight.value = 1;
      uniforms.aperture.value = aperture;
      uniforms.focus.value = focus;
    }
  }

  dossierPresentation(useSelectedCassette = false): FolderArchive {
    if (useSelectedCassette) this.folderBorrowed = true;
    this.update(performance.now() / 1000);
    const position = this.model.position.clone();
    const rotation = this.model.quaternion.clone();
    const hallFocusOffset = new THREE.Vector3(0, 2, 0).sub(new THREE.Vector3(0, dossierCenterHeight, 0).applyQuaternion(rotation));
    const visible = this.selectedCase.frame.visible;
    const selectedVisible = this.model.visible;
    if (useSelectedCassette) this.model.visible = false;
    const material = this.caseLabel?.material;
    const label = material && { material, initialOpacity: material.opacity };
    const anchor = {
      position: this.camera.position.clone(),
      aim: this.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(this.cameraDirector.distanceToAim).add(this.camera.position),
      fov: this.camera.fov,
    };
    return {
      scene: this.scene,
      casing: this.selectedCase,
      label,
      caseRotation: rotation,
      origin: position,
      anchor,
      near: this.camera.near,
      far: this.camera.far,
      pixelBudget: () => this.superPerformance ? 921_600 : 8_294_400,
      renderLanding: (camera, effects) => this.renderDossierLanding(camera, effects),
      renderStage: (stage, camera, target, effects) => this.renderArchiveCamera(stage, camera, target, effects),
      renderFolder: (camera, target, blend, reading = 0) => {
        this.packFolderCells?.(camera);
        this.scene.environment = this.graphics.environment;
        themeEnvironment(this.scene, this.renderer, this.themeAmount, archiveExposure(this.lightingLook));
        this.scene.updateMatrixWorld(true);
        this.renderer.info.reset();
        this.renderer.shadowMap.needsUpdate = true;
        const focus = target.clone().addScaledVector(hallFocusOffset, 1 - blend);
        this.renderArchiveCamera(this.scene, camera, focus, 1, 1 - .92 * ease(reading));
      },
      exposure: this.renderer.toneMappingExposure,
      environmentIntensity: this.scene.environmentIntensity,
      release: () => {
        this.scene.removeFromParent();
        this.scene.position.set(0, 0, 0);
        this.scene.visible = true;
        this.scene.add(this.selectedCase.frame);
        setDossierCaseOpening(this.selectedCase, 0);
        setDossierSeal(this.selectedCase, 0);
        this.placeSelectedCase(position, rotation);
        this.selectedCase.frame.visible = visible;
        this.model.visible = selectedVisible;
        if (useSelectedCassette) {
          this.folderBorrowed = false;
          this.packFolderCells = undefined;
        }
        if (label) label.material.opacity = label.initialOpacity;
        if (!this.active) {
          // The source is frozen while borrowed. Resume its ripples in place
          // instead of aging them by the time spent reading the dossier.
          const now = performance.now() / 1000;
          const paused = this.motionEngine.resume(now);
          this.lastInteraction += paused;
          this.idlePhaseOffset += paused;
          if (this.motion.detailTransition && this.motion.surfaceTransitions) this.dossierResumeStart = now;
        }
        this.renderState.invalidate();
        this.shadowState.invalidate();
      },
    };
  }
  finishDecryption() { this.decryption.finish(); }
  get detailVisibility() {
    if (this.knowledgeDesk?.visible) return this.knowledgeDesk.readingContentProgress;
    return ease((this.detail - 0.25) / 0.55);
  }
  private profileHallStats() {
    const cell = selectionCell(dossierIndex, this.selectedCell);
    const returning = this.outgoing.find(copy => sameCell(copy.cell, cell))?.group;
    const selected = sameCell(this.selectedCell, cell);
    const representations = [
      ...(selected && this.selectedCase.frame.visible && this.selectedCase.frame.parent === this.scene ? ["selected"] : []),
      ...(returning?.visible ? ["returning"] : []),
      ...(this.instances[0]?.visible && this.drawnCells.some(drawn => sameCell(drawn, cell)) ? ["instance"] : []),
    ];
    const position = (selected ? this.model : returning)?.position;
    const inView = position
      ? this.drawCoverage.contains(position.x, position.y, position.z)
      : this.profileInstanceInView;
    return { cell, representations, inView };
  }
  getStats() {
    this.model.updateMatrixWorld(true);
    const project = (x: number, y: number, z: number) => {
      const p = this.model
        .localToWorld(new THREE.Vector3(x, y, z))
        .project(this.camera);
      return [Math.round((p.x + 1) * this.container.clientWidth / 2), Math.round((1 - p.y) * this.container.clientHeight / 2)];
    };
    return {
      sceneId: this.scene.uuid,
      selectedCaseId: this.selectedCase.frame.uuid,
      profile: { id: this.selectedCase.frame.uuid, caseVisible: this.selectedIndex === dossierIndex && this.selectedCase.frame.visible, corners: projectDossierCase(this.selectedCase, this.camera, this.container.clientWidth, this.container.clientHeight) },
      profileHall: import.meta.env.DEV && !this.shelf ? this.profileHallStats() : undefined,
      decryption: { ...this.decryption.frame, clarity: this.decryption.clarity, modelClarity: this.modelClarity() },
      topLeft: project(-2.5, 3.7, 0),
      topRight: project(2.5, 3.7, 0),
      labelTopLeft: project(CASSETTE.label.x - CASSETTE.label.width / 2, CASSETTE.label.y + CASSETTE.label.height / 2, CASSETTE.label.z),
      labelBottomLeft: project(CASSETTE.label.x - CASSETTE.label.width / 2, CASSETTE.label.y - CASSETTE.label.height / 2, CASSETTE.label.z),
      modelPosition: this.model.position
        .toArray()
        .map((v) => Math.round(v * 10000) / 10000),
      cameraPosition: this.camera.position
        .toArray()
        .map((v) => Math.round(v * 10000) / 10000),
      fieldOfView: this.camera.fov,
      loaded: this.loaded,
      drawCalls: this.active ? this.drawCalls : 0,
      renderedFrames: this.renderedFrames,
      reusedFrames: this.reusedFrames,
      superPerformance: this.superPerformance,
      presentation: this.presence,
      triangles: this.active ? this.triangles : 0,
      archiveCount: this.drawnCells.length,
      collectionSize: this.shelf?.files.length ?? null,
      knowledgeDesk: this.knowledgeDesk?.state ?? null,
      knowledgeHandoff: this.knowledgeHandoff ? { progress: this.knowledgeHandoff.progress, backdrop: true } : null,
      rendererMemory: { ...this.renderer.info.memory },
      rendererPrograms: this.renderer.info.programs?.length ?? 0,
      portal: this.portal,
      archiveCandidates: this.cells.length,
      archiveCulled: this.cells.length - this.drawnCells.length,
      archiveCapacity: this.instanceCapacity,
      archiveCoverage: this.extraCoverage ? "extra" : "standard",
      returningFiles: this.outgoing.length,
      selectionPhase: this.pendingPulse
        ? "lifting"
        : this.motionEngine.pulses.length
          ? "wave"
          : "settled",
      pendingPulse: this.pendingPulse ? { ...this.pendingPulse } : null,
      pulses: this.motionEngine.pulses.map((pulse) => ({ ...pulse })),
      referenceTime: Math.round((this.scanTime + 5) * 100) / 100,
      selectedSlot: this.selectedSlot,
      selectedIndex: this.selectedIndex,
      selectedLane: this.shelf ? this.selectedCell.lane : Math.floor(this.selectedSlot / 32),
      selectedCell: { ...this.selectedCell },
      hoverCell: this.hoverCell ? { ...this.hoverCell } : null,
      hoverLifts: Object.fromEntries(this.hoverLifts),
      dragTrack: this.dragTrack ? { ...this.dragTrack } : null,
      archiveMomentum: this.archiveMomentum ? {
        phase: this.archiveMomentum.motion.phase,
        value: this.archiveMomentum.motion.value,
        velocity: this.archiveMomentum.motion.velocity,
      } : null,
      holdingArchive: this.holdingArchive,
      dragProjection: this.dragProjection(),
      dragMapping: this.archiveDrag.active ? "free" : null,
      coordinateOrigin: { ...this.coordinateOrigin },
      poolBounds: {
        minLane: Math.min(...this.cells.map((c) => c.lane)),
        maxLane: Math.max(...this.cells.map((c) => c.lane)),
        minRow: Math.min(...this.cells.map((c) => c.row)),
        maxRow: Math.max(...this.cells.map((c) => c.row)),
      },
      laneFocus: this.laneFocus.value,
      columnCamera: this.columnCamera.value,
      rotation: this.rotation,
      clearance: this.clearance,
      canInspect: this.canInspect,
      returnPhase: this.returnY !== null ? "aligning" : "lowering",
      extraction: Math.round(this.lift.value * 1000) / 1000,
      appearance: Math.round(ease(this.lift.value / 0.4) * 1000) / 1000,
      cameraDetail: Math.round(this.detail * 1000) / 1000,
      idleGain: this.idleGain,
      flatten: this.flatMix,
      spectrumActivity: this.playfield.bands.activity,
      selectedIndexDim: this.model.children.find(child => child.userData.surface === "Index_Inlay")?.userData.subduedIndex?.value,
      returningIndexDims: this.outgoing.map(o => ({ cell: o.cell, dim: o.group.children.find(child => child.userData.surface === "Index_Inlay")?.userData.subduedIndex?.value })),
      cameraDistance: this.cameraDirector.distanceToAim,
      cameraNear: this.camera.near,
      cameraFar: this.camera.far,
      fogNear: (this.scene.fog as THREE.Fog).near,
      fogFar: (this.scene.fog as THREE.Fog).far,
      returningAppearance: this.outgoing.map((o) => ({
        slot: o.slot,
        clarity: o.group.children.find(child => child.userData.surface === "Frosted_Polymer")?.userData.glassClarity?.value,
        cell: { ...o.cell },
        lift: o.lift.value,
        quality: ease(o.lift.value / 0.4),
        rotation: o.group.rotation.y,
        worldY: o.group.position.y,
        phase: o.returnY !== null ? "aligning" : "lowering",
      })),
      rail: Math.round(this.rail.value * 1000) / 1000,
    };
  }
}
