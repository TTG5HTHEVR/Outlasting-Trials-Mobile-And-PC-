import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import {
  Aabb2D,
  BATTERY_PLACEMENTS,
  BREAKER_PLACEMENTS,
  buildWallColliders,
  CELL_SIZE,
  cellToWorld,
  DRIP_LOCATIONS,
  ENTITY_PATROL_CELLS,
  findExitWorld,
  findGridPath,
  findSpawnWorld,
  hasLineOfSight,
  isIndustrialCell,
  isWallCell,
  LIGHT_PLACEMENTS,
  LOCKER_PLACEMENTS,
  MAP_COLS,
  MAP_HEIGHT,
  MAP_ROWS,
  NOTE_PLACEMENTS,
  PUDDLE_PLACEMENTS,
  resolveCircleAabbs,
  WALL_HEIGHT,
} from './level';
import {
  BreakerHandle,
  buildBatteryPickup,
  buildBoilerAssembly,
  buildBreakerPanel,
  buildFireExitDoor,
  buildFluorescentFixture,
  buildGurney,
  buildInteractiveLocker,
  buildIvStand,
  buildMedicalCart,
  buildMorgueBank,
  buildNotePickup,
  buildSecurityDesk,
  buildWheelchair,
  createSharedPropMaterials,
  ExitDoorHandle,
  LockerHandle,
  SharedMaterials,
} from './props';
import { createTextureLibrary, TextureLibrary } from './textures';
import { createEntityRig, EntityAnimState, EntityRig } from './entity';
import { createPlayerModelRig, PlayerModelRig } from './playerModel';
import { HorrorAudio } from './audio';
import { createSleepRoomRig, SleepRoomRig } from './sleepRoom';
import { createTutorialRoomRig, TutorialRoomRig } from './tutorialRoom';
import { MemberDelta } from './multiplayer';
import {
  CameraMode,
  DEFAULT_CUSTOMIZATION,
  DIFFICULTY_OPTIONS,
  GamePhase,
  GameSettings,
  GraphicsQuality,
  HudState,
  INITIAL_HUD_STATE,
  NOTE_DOCUMENTS,
  PartyMemberInfo,
  PlayerCustomization,
  PlayerLocation,
  ThreatDifficulty,
  TRIAL_OPTIONS,
  TrialDefinition,
  TrialId,
} from './types';

function detectMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  );
}

// Custom Bodycam / Cinema / Night-Vision Horror Post-Processing Shader
const HorrorPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uGrain: { value: 0.055 },
    uAberration: { value: 0.0018 },
    uVignette: { value: 0.85 },
    uDistortion: { value: 0.08 },
    uNightVision: { value: 0.0 },
    uThreat: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uGrain;
    uniform float uAberration;
    uniform float uVignette;
    uniform float uDistortion;
    uniform float uNightVision;
    uniform float uThreat;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    vec2 barrel(vec2 uv, float k) {
      vec2 c = uv - 0.5;
      float r2 = dot(c, c);
      return c * (1.0 + k * r2) + 0.5;
    }

    void main() {
      vec2 uv = uDistortion > 0.001 ? barrel(vUv, uDistortion) : vUv;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
        gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
        return;
      }

      vec2 dir = uv - 0.5;
      float dist = length(dir);
      float ca = uAberration * (0.4 + dist * 1.9);

      float r = texture2D(tDiffuse, uv + dir * ca).r;
      float g = texture2D(tDiffuse, uv).g;
      float b = texture2D(tDiffuse, uv - dir * ca).b;
      vec3 col = vec3(r, g, b);

      // Subtle gritty cinema grade: desaturated shadows, cold slate-teal undertone
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 graded = mix(vec3(lum), col, 0.78);
      graded *= mix(vec3(0.92, 0.98, 1.03), vec3(1.03, 0.99, 0.95), smoothstep(0.05, 0.55, lum));

      // Night vision phosphor green amplification mode
      if (uNightVision > 0.01) {
        float boosted = pow(max(0.0, lum * 4.4), 0.76);
        float scan = 0.94 + 0.06 * sin(uv.y * 540.0 + uTime * 8.0);
        vec3 nv = vec3(boosted * 0.24, boosted * 1.08, boosted * 0.34) * scan;
        graded = mix(graded, nv, uNightVision);
      }

      // Film grain stronger in shadows and under fear
      float n = (rand(uv * 317.0 + fract(uTime * 19.3)) - 0.5);
      float shadowWeight = mix(1.35, 0.55, clamp(lum * 2.2, 0.0, 1.0));
      graded += n * uGrain * shadowWeight;

      // Subtle threat pulse crimson edge bleed
      float edge = smoothstep(0.28, 0.78, dist);
      graded = mix(graded, graded * vec3(1.18, 0.65, 0.65) + vec3(0.04, 0.0, 0.0), edge * uThreat * 0.45);

      // Optical lens vignette
      float vig = smoothstep(0.88, 0.22 - uThreat * 0.08, dist * uVignette);
      graded *= mix(0.22, 1.0, vig);

      gl_FragColor = vec4(max(graded, 0.0), 1.0);
    }
  `,
};

interface FlickerFixture {
  light: THREE.PointLight;
  tubeMat: THREE.MeshStandardMaterial;
  baseIntensity: number;
  flicker: number;
  phase: number;
  type: 'fluorescent' | 'emergency' | 'cold';
}

interface BatteryItem {
  mesh: THREE.Group;
  collected: boolean;
  worldPos: THREE.Vector3;
}

interface NoteItem {
  mesh: THREE.Group;
  id: string;
  read: boolean;
  worldPos: THREE.Vector3;
}

interface WaterDrop {
  drop: THREE.Mesh;
  ripple: THREE.Mesh;
  x: number;
  z: number;
  y: number;
  vy: number;
  rippleAge: number;
  delay: number;
}

type EntityAiState = 'patrol' | 'stare' | 'chase' | 'search';

export interface LocalNetworkState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  crouching: boolean;
  sprinting: boolean;
  moving: boolean;
  flashlightOn: boolean;
  location: PlayerLocation;
}

interface RemotePlayerVisual {
  id: string;
  username: string;
  isLeader: boolean;
  rig: PlayerModelRig;
  nameSprite: THREE.Sprite;
  nameTex: THREE.CanvasTexture;
  nameMat: THREE.SpriteMaterial;
  targetPos: THREE.Vector3;
  targetYaw: number;
  crouching: boolean;
  sprinting: boolean;
  moving: boolean;
  flashlightOn: boolean;
  location: PlayerLocation;
  customizationKey: string;
}

function makeNameplateTexture(username: string, isLeader: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 56;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 56);

  ctx.fillStyle = 'rgba(8, 10, 14, 0.78)';
  ctx.fillRect(10, 8, 236, 40);
  ctx.strokeStyle = isLeader ? 'rgba(232, 193, 108, 0.9)' : 'rgba(220, 216, 206, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 8, 236, 40);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px monospace';
  ctx.fillStyle = isLeader ? '#f2d289' : '#ebe7dc';
  const label = isLeader ? `★ ${username}` : username;
  ctx.fillText(label.slice(0, 18), 128, 29);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const BEST_TIME_KEY = 'ward_four_best_escape_s';
const ONBOARDED_KEY = 'ward_four_onboarded';

// Pre-allocated scratch vectors (zero GC in render loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecForward = new THREE.Vector3();
const _vecRight = new THREE.Vector3();
const _vecMove = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class WardFourEngine {
  private container: HTMLElement;
  private onHudUpdate: (state: HudState) => void;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private postPass: ShaderPass | null = null;

  private tex: TextureLibrary;
  private sharedMats: SharedMaterials;
  private audio = new HorrorAudio();
  private entity: EntityRig;
  private playerModel: PlayerModelRig;
  private sleepRoom!: SleepRoomRig;
  private tutorialRoom!: TutorialRoomRig;
  private tutorialMoved = false;
  private tutorialLooked = false;
  private tutorialLightToggled = false;
  private tutorialCrouched = false;
  private tutorialBreaker = false;
  private tutorialLockerTested = false;
  private tutorialInLocker = false;
  private tutorialLockerOpen = 0;
  private tutorialLookAccum = 0;
  public onTutorialCompleted?: () => void;
  private wakeTimer = 0;
  private wakeBlink = 0;
  private wakeStepPlayed = false;
  private inSleepRoomStage = false;
  private roomSavedPos = new THREE.Vector3();
  private roomSavedYaw = 0;
  private roomSavedPitch = 0;
  private customizeKeyLight!: THREE.DirectionalLight;
  private customizeRimLight!: THREE.PointLight;
  private customizeReturnPhase: GamePhase = 'title';
  private customizeYaw = 0.25;
  private targetCustomizeYaw = 0.25;
  private customization: PlayerCustomization = { ...DEFAULT_CUSTOMIZATION };
  private activeTrialId: TrialId = 'standard';
  private activeDifficulty: ThreatDifficulty = 'standard';
  private remotePlayers = new Map<string, RemotePlayerVisual>();
  private localMoving = false;
  private localSprinting = false;
  public onBreakerActivatedLocal?: (breakerId: string) => void;
  public onEscapedLocal?: (elapsedSeconds: number) => void;
  public onCaughtLocal?: () => void;
  public onLocalStateTick?: (state: LocalNetworkState) => void;
  private isMobile: boolean;
  private performanceMode: boolean;

  private colliders: Aabb2D[] = [];
  private fixtures: FlickerFixture[] = [];
  private breakers: BreakerHandle[] = [];
  private lockers: LockerHandle[] = [];
  private batteries: BatteryItem[] = [];
  private notes: NoteItem[] = [];
  private exitDoor!: ExitDoorHandle;
  private dustPoints!: THREE.Points;
  private waterDrops: WaterDrop[] = [];

  // Flashlight rig
  private flashRig = new THREE.Group();
  private flashSpot!: THREE.SpotLight;
  private flashFill!: THREE.SpotLight;
  private flashTarget = new THREE.Object3D();
  private flashConeMesh!: THREE.Mesh;
  private nvFillLight!: THREE.PointLight;
  private hemiLight!: THREE.HemisphereLight;

  // Player state
  private playerPos = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private targetYaw = 0;
  private targetPitch = 0;
  private flashYaw = 0;
  private flashPitch = 0;
  private eyeHeight = 1.66;
  private bobTimer = 0;
  private prevBobSin = 0;
  private camBobFwd = 0;
  private camPitchBob = 0;
  private idleStillTime = 0;
  private manualLookCooldown = 0;
  private paranoidTimer = 3.2 + Math.random() * 2.5;
  private paranoidPhase = 0; // 0 = calm, 1 = quick snap A, 2 = fast double-check B
  private paranoidHold = 0;
  private paranoidDir = 1;
  private paranoidGoalYaw = 0;
  private paranoidGoalPitch = 0;
  private paranoidGoalRoll = 0;
  private paranoidYaw = 0;
  private paranoidPitch = 0;
  private paranoidRoll = 0;
  private battery = 1.0;
  private stamina = 1.0;
  private flashlightOn = true;
  private crouching = false;
  private activeLocker: LockerHandle | null = null;
  private preHidePos = new THREE.Vector3();
  private keys = new Set<string>();
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualSprint = false;
  private draggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Entity AI state
  private entityPos = new THREE.Vector3();
  private entityYaw = 0;
  private entityAi: EntityAiState = 'patrol';
  private entityPath: Array<{ x: number; z: number }> = [];
  private entityPathTimer = 0;
  private entityStateTimer = 0;
  private entityStepTimer = 0;
  private lastKnownPlayer = new THREE.Vector3();
  private spottedCooldown = 0;
  private patrolIndex = 0;

  // Game & HUD state
  private phase: GamePhase = 'title';
  private settings: GameSettings = {
    cameraMode: 'bodycam',
    graphics: 'auto',
    sensitivity: 1.0,
    volume: 0.78,
    muted: false,
  };
  private breakersOn = 0;
  private elapsedSeconds = 0;
  private time = 0;
  private statusMessage: string | null = null;
  private statusTimer = 0;
  private jumpscareTimer = 0;
  private batteriesCollected = 0;
  private notesRead = 0;
  private caughtCount = 0;
  private bestEscapeSeconds: number | null = null;
  private threatSmooth = 0;
  private hudEmitAccum = 0;
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private pointerLocked = false;
  private contextLost = false;

  // Track procedural geometries for clean disposal
  private extraGeos: THREE.BufferGeometry[] = [];
  private extraMats: THREE.Material[] = [];

  constructor(container: HTMLElement, onHudUpdate: (state: HudState) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.isMobile = detectMobileDevice();
    this.performanceMode = this.isSoftwareGl || this.isMobile;

    try {
      const savedBest = localStorage.getItem(BEST_TIME_KEY);
      if (savedBest) {
        const parsed = parseFloat(savedBest);
        if (Number.isFinite(parsed) && parsed > 0) this.bestEscapeSeconds = parsed;
      }
      const savedCustom = localStorage.getItem('ward_four_player_custom');
      if (savedCustom) {
        this.customization = { ...DEFAULT_CUSTOMIZATION, ...JSON.parse(savedCustom) };
      }
    } catch {
      // ignore storage errors
    }

    // 1. Renderer setup (lighter DPR / no heavy shadow maps on mobile performance mode)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isMobile,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.isMobile ? 1.16 : 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : this.isMobile ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );
    this.renderer.shadowMap.enabled = !this.performanceMode;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // 2. Scene & cool damp basement atmosphere
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05080b);
    this.scene.fog = new THREE.FogExp2(0x05080b, this.isMobile ? 0.072 : 0.088);

    // Studio RoomEnvironment reflection map for wet puddles & stainless steel
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = this.isMobile ? 0.28 : 0.22;
    pmrem.dispose();

    // 3. Camera
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(68, w / h, 0.06, 60);
    this.scene.add(this.camera);

    // 4. Post-processing (desktop ultra mode only; mobile uses lightweight ACES + CSS filter)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.34, 0.42, 0.72);
      this.composer.addPass(this.bloomPass);
      this.postPass = new ShaderPass(HorrorPostShader);
      this.composer.addPass(this.postPass);
    }

    // 5. Procedural PBR Textures & Shared Materials (128px on mobile for fast crisp load)
    this.tex = createTextureLibrary(this.renderer, this.isMobile ? 128 : 256);
    this.sharedMats = createSharedPropMaterials(this.tex);

    // 6. Lighting Base (slightly brighter ambient bounce on mobile so corridors read cleanly)
    this.hemiLight = new THREE.HemisphereLight(0x2d434c, 0x161210, this.isMobile ? 0.48 : 0.34);
    this.scene.add(this.hemiLight);

    // Dedicated showcase lights used only inside the Character Customizer
    this.customizeKeyLight = new THREE.DirectionalLight(0xffe6c4, 0);
    this.customizeKeyLight.position.set(1.8, 3.2, 20.5);
    this.scene.add(this.customizeKeyLight);
    this.customizeRimLight = new THREE.PointLight(0x78b0c4, 0, 8, 1.4);
    this.customizeRimLight.position.set(-1.6, 2.1, 15.8);
    this.scene.add(this.customizeRimLight);

    // 7. Build world architecture, props, particles, entity, flashlight, customizable player model
    this.buildArchitecture();
    this.buildPropsAndObjectives();
    this.buildAtmosphereParticles();
    this.buildFlashlightRig();

    this.entity = createEntityRig(this.tex);
    this.scene.add(this.entity.root);

    this.sleepRoom = createSleepRoomRig();
    this.scene.add(this.sleepRoom.group);

    this.tutorialRoom = createTutorialRoomRig();
    this.scene.add(this.tutorialRoom.group);

    this.playerModel = createPlayerModelRig();
    this.playerModel.applyCustomization(this.customization);
    this.scene.add(this.playerModel.root);

    let alreadyOnboarded = false;
    try {
      alreadyOnboarded = localStorage.getItem(ONBOARDED_KEY) === '1';
    } catch {
      alreadyOnboarded = false;
    }
    this.resetWorldState(alreadyOnboarded ? 'title' : 'onboarding');

    if (!this.isSoftwareGl && !this.isMobile) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastTimestamp = performance.now();
    this.emitHud();
    this.loop(this.lastTimestamp);
  }

  private buildArchitecture(): void {
    this.colliders = buildWallColliders();

    const wallTileMat = new THREE.MeshStandardMaterial({
      map: this.tex.wallTile.map,
      normalMap: this.tex.wallTile.normalMap,
      roughnessMap: this.tex.wallTile.roughnessMap,
      roughness: 0.85,
      metalness: 0.06,
    });
    const wallConcreteMat = new THREE.MeshStandardMaterial({
      map: this.tex.wallConcrete.map,
      normalMap: this.tex.wallConcrete.normalMap,
      roughnessMap: this.tex.wallConcrete.roughnessMap,
      roughness: 0.9,
      metalness: 0.05,
    });
    const floorTileMat = new THREE.MeshStandardMaterial({
      map: this.tex.floorWetTile.map,
      normalMap: this.tex.floorWetTile.normalMap,
      roughnessMap: this.tex.floorWetTile.roughnessMap,
      roughness: 0.9,
      metalness: 0.14,
    });
    const floorConcreteMat = new THREE.MeshStandardMaterial({
      map: this.tex.floorConcrete.map,
      normalMap: this.tex.floorConcrete.normalMap,
      roughnessMap: this.tex.floorConcrete.roughnessMap,
      roughness: 0.78,
      metalness: 0.18,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      map: this.tex.ceilingDrop.map,
      normalMap: this.tex.ceilingDrop.normalMap,
      roughnessMap: this.tex.ceilingDrop.roughnessMap,
      roughness: 0.96,
      metalness: 0.02,
    });

    this.extraMats.push(wallTileMat, wallConcreteMat, floorTileMat, floorConcreteMat, ceilingMat);

    // Build instanced walls, floors, ceilings
    const wallGeo = new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT, CELL_SIZE);
    const planeGeo = new THREE.PlaneGeometry(CELL_SIZE, CELL_SIZE);
    this.extraGeos.push(wallGeo, planeGeo);

    const tileWallPositions: THREE.Vector3[] = [];
    const concreteWallPositions: THREE.Vector3[] = [];
    const tileFloorPositions: THREE.Vector3[] = [];
    const concreteFloorPositions: THREE.Vector3[] = [];
    const ceilingPositions: THREE.Vector3[] = [];

    for (let r = 0; r < MAP_HEIGHT; r++) {
      for (let c = 0; c < MAP_COLS; c++) {
        const p = cellToWorld(c, r);
        if (isWallCell(c, r)) {
          const adjInd =
            isIndustrialCell(c + 1, r) ||
            isIndustrialCell(c - 1, r) ||
            isIndustrialCell(c, r + 1) ||
            isIndustrialCell(c, r - 1);
          if (adjInd) concreteWallPositions.push(new THREE.Vector3(p.x, WALL_HEIGHT / 2, p.z));
          else tileWallPositions.push(new THREE.Vector3(p.x, WALL_HEIGHT / 2, p.z));
        } else {
          if (isIndustrialCell(c, r)) {
            concreteFloorPositions.push(new THREE.Vector3(p.x, 0, p.z));
          } else {
            tileFloorPositions.push(new THREE.Vector3(p.x, 0, p.z));
          }
          ceilingPositions.push(new THREE.Vector3(p.x, WALL_HEIGHT, p.z));
        }
      }
    }

    const dummy = new THREE.Object3D();

    const makeInst = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      positions: THREE.Vector3[],
      rotX: number,
      castShadow: boolean,
      receiveShadow: boolean,
    ) => {
      if (positions.length === 0) return;
      const inst = new THREE.InstancedMesh(geo, mat, positions.length);
      inst.castShadow = castShadow;
      inst.receiveShadow = receiveShadow;
      for (let i = 0; i < positions.length; i++) {
        dummy.position.copy(positions[i]);
        dummy.rotation.set(rotX, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      this.scene.add(inst);
    };

    makeInst(wallGeo, wallTileMat, tileWallPositions, 0, true, true);
    makeInst(wallGeo, wallConcreteMat, concreteWallPositions, 0, true, true);
    makeInst(planeGeo, floorTileMat, tileFloorPositions, -Math.PI / 2, false, true);
    makeInst(planeGeo, floorConcreteMat, concreteFloorPositions, -Math.PI / 2, false, true);
    makeInst(planeGeo, ceilingMat, ceilingPositions, Math.PI / 2, false, true);

    // Standing water puddles for ultra-realistic glossy wet reflections!
    const puddleMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1114,
      alphaMap: this.tex.puddleMask,
      map: this.tex.puddleMask,
      transparent: true,
      opacity: 0.72,
      roughness: 0.04,
      metalness: 0.45,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.extraMats.push(puddleMat);

    const puddleGeo = new THREE.PlaneGeometry(1, 1);
    puddleGeo.rotateX(-Math.PI / 2);
    this.extraGeos.push(puddleGeo);
    for (const p of PUDDLE_PLACEMENTS) {
      const m = new THREE.Mesh(puddleGeo, puddleMat);
      m.position.set(p.x, 0.012, p.z);
      m.scale.set(p.scaleX, 1, p.scaleZ);
      m.rotation.y = p.rotY;
      m.receiveShadow = true;
      this.scene.add(m);
    }

    // Overhead industrial utility pipes along main north-south spine & cross hall
    const pipeGeoNS = new THREE.CylinderGeometry(0.065, 0.065, 48, 10);
    pipeGeoNS.rotateX(Math.PI / 2);
    const pipeGeoEW = new THREE.CylinderGeometry(0.055, 0.055, 48, 10);
    pipeGeoEW.rotateZ(Math.PI / 2);
    this.extraGeos.push(pipeGeoNS, pipeGeoEW);

    for (const px of [-3.35, -3.12, 3.25]) {
      const pMesh = new THREE.Mesh(pipeGeoNS, this.sharedMats.metalRust);
      pMesh.position.set(px, WALL_HEIGHT - 0.24 - (px > 0 ? 0.06 : 0), 0);
      this.scene.add(pMesh);
    }
    const crossCenter = cellToWorld(6, 3);
    for (const pz of [-1.25, 1.2]) {
      const pMesh = new THREE.Mesh(pipeGeoEW, this.sharedMats.metalDark);
      pMesh.position.set(0, WALL_HEIGHT - 0.28, crossCenter.z + pz);
      this.scene.add(pMesh);
    }

    // Eerie wall tally decal inside Isolation Wing + Warning Placard near Reception
    const tallyMat = new THREE.MeshStandardMaterial({
      map: this.tex.wallTally,
      transparent: true,
      roughness: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const placardMat = new THREE.MeshStandardMaterial({
      map: this.tex.warningPlacard,
      roughness: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.extraMats.push(tallyMat, placardMat);

    const isoWall = cellToWorld(1, 5);
    const tally = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), tallyMat);
    tally.position.set(isoWall.x - CELL_SIZE * 0.495, 1.55, isoWall.z);
    tally.rotation.y = Math.PI / 2;
    this.scene.add(tally);

    const recWall = cellToWorld(5, 9);
    const placard = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.38), placardMat);
    placard.position.set(recWall.x + CELL_SIZE * 0.505, 1.72, recWall.z);
    placard.rotation.y = Math.PI / 2;
    this.scene.add(placard);

    // Overhead practical fluorescent / emergency lighting rigs
    for (let i = 0; i < LIGHT_PLACEMENTS.length; i++) {
      const lp = LIGHT_PLACEMENTS[i];
      const { group, tubeMat } = buildFluorescentFixture(this.sharedMats, lp.color, lp.rotY ?? 0);
      group.position.set(lp.x, WALL_HEIGHT - 0.02, lp.z);
      this.scene.add(group);
      this.extraMats.push(tubeMat);

      const light = new THREE.PointLight(lp.color, lp.intensity, lp.distance, 1.8);
      light.position.set(lp.x, WALL_HEIGHT - 0.36, lp.z);
      this.scene.add(light);

      this.fixtures.push({
        light,
        tubeMat,
        baseIntensity: lp.intensity,
        flicker: lp.flicker,
        phase: i * 1.9 + 0.7,
        type: lp.type,
      });
    }

    // Subtle cool shaft near south exit grate
    const exitPos = findExitWorld();
    const exitLight = new THREE.PointLight(0xd93829, 3.6, 10, 2);
    exitLight.position.set(exitPos.x, 2.7, exitPos.z - 0.6);
    exitLight.name = 'exitSignLight';
    this.scene.add(exitLight);
  }

  private buildPropsAndObjectives(): void {
    // Reception security desk & CRT tucked cleanly on east side of main hall
    const deskZ = cellToWorld(7, 10).z + 0.25;
    const desk = buildSecurityDesk(this.sharedMats, this.tex, 1.35, deskZ);
    this.scene.add(desk);
    this.colliders.push({
      minX: 0.15,
      maxX: 2.55,
      minZ: deskZ - 0.5,
      maxZ: deskZ + 0.5,
    });

    // Main corridor ominous gurney tucked slightly off-center + wheelchair
    const gurneyMain = buildGurney(this.sharedMats, true);
    const gmZ = cellToWorld(6, 8).z - 0.5;
    gurneyMain.position.set(-2.35, 0, gmZ);
    gurneyMain.rotation.y = 0.22;
    this.scene.add(gurneyMain);
    this.colliders.push({
      minX: -2.85,
      maxX: -1.85,
      minZ: gmZ - 0.95,
      maxZ: gmZ + 0.95,
    });

    const wc = buildWheelchair(this.sharedMats);
    wc.position.set(2.45, 0, cellToWorld(7, 6).z + 0.4);
    wc.rotation.y = -2.35;
    this.scene.add(wc);

    // Isolation wing gurney (west)
    const isoPos = cellToWorld(1, 5);
    const isoGurney = buildGurney(this.sharedMats, false);
    isoGurney.position.set(isoPos.x - 0.6, 0, isoPos.z);
    isoGurney.rotation.y = 0.05;
    this.scene.add(isoGurney);
    this.colliders.push({
      minX: isoPos.x - 1.05,
      maxX: isoPos.x - 0.15,
      minZ: isoPos.z - 0.95,
      maxZ: isoPos.z + 0.95,
    });

    // Exam theater gurney, IV stand, medical cart (east)
    const exPos = cellToWorld(12, 6);
    const exGurney = buildGurney(this.sharedMats, true);
    exGurney.position.set(exPos.x + 0.1, 0, exPos.z - 0.8);
    exGurney.rotation.y = Math.PI / 2;
    this.scene.add(exGurney);
    this.scene.add(buildIvStand(this.sharedMats, exPos.x - 0.7, exPos.z - 1.2));
    this.scene.add(buildMedicalCart(this.sharedMats, exPos.x - 0.4, exPos.z + 0.5, 0.15));

    // Boiler room industrial tank (NW)
    const bPos = cellToWorld(2, 1);
    this.scene.add(buildBoilerAssembly(this.sharedMats, bPos.x - 0.3, bPos.z - 0.3));
    this.colliders.push({
      minX: bPos.x - 1.4,
      maxX: bPos.x + 0.75,
      minZ: bPos.z - 1.35,
      maxZ: bPos.z + 0.75,
    });

    // Cold storage morgue locker bank (NE)
    const mPos = cellToWorld(12, 2);
    this.scene.add(buildMorgueBank(this.sharedMats, mPos.x + 1.32, mPos.z + 0.2, -Math.PI / 2));

    // Interactive Fire Exit Door
    const exitWorld = findExitWorld();
    this.exitDoor = buildFireExitDoor(this.sharedMats, this.tex, exitWorld.x, exitWorld.z);
    this.scene.add(this.exitDoor.group);

    // 3 Interactive Power Breakers
    for (const bp of BREAKER_PLACEMENTS) {
      const handle = buildBreakerPanel(this.sharedMats, this.tex, bp.x, bp.z, bp.rotY, bp.id!);
      this.scene.add(handle.group);
      this.breakers.push(handle);
    }

    // Interactive Steel Lockers (hiding spots)
    for (const lp of LOCKER_PLACEMENTS) {
      const handle = buildInteractiveLocker(this.sharedMats, lp.x, lp.z, lp.rotY, lp.id!);
      this.scene.add(handle.group);
      this.lockers.push(handle);
    }

    // Interactive Batteries
    for (const bat of BATTERY_PLACEMENTS) {
      const mesh = buildBatteryPickup(this.sharedMats, bat.x, bat.y, bat.z);
      this.scene.add(mesh);
      this.batteries.push({
        mesh,
        collected: false,
        worldPos: new THREE.Vector3(bat.x, bat.y, bat.z),
      });
    }

    // Interactive Notes
    for (const n of NOTE_PLACEMENTS) {
      const mesh = buildNotePickup(this.sharedMats, n.x, n.y, n.z, n.rotY);
      this.scene.add(mesh);
      this.notes.push({
        mesh,
        id: n.id,
        read: false,
        worldPos: new THREE.Vector3(n.x, n.y + 0.1, n.z),
      });
    }
  }

  private buildAtmosphereParticles(): void {
    // Floating dust motes suspended in damp air (lighter count on mobile)
    const count = this.isMobile ? 120 : 420;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 44;
      positions[i * 3 + 1] = 0.25 + Math.random() * (WALL_HEIGHT - 0.4);
      positions[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: this.tex.dustSprite,
      size: 0.09,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: 0xc8d2ce,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.scene.add(this.dustPoints);
    this.extraGeos.push(geo);
    this.extraMats.push(mat);

    // Dripping water drops from leaking ceiling pipes into puddles with ripple rings
    const dropGeo = new THREE.SphereGeometry(0.018, 6, 6);
    dropGeo.scale(0.65, 2.2, 0.65);
    const dropMat = new THREE.MeshBasicMaterial({ color: 0xaec6cc, transparent: true, opacity: 0.65 });
    const rippleGeo = new THREE.RingGeometry(0.05, 0.075, 24);
    rippleGeo.rotateX(-Math.PI / 2);
    this.extraGeos.push(dropGeo, rippleGeo);
    this.extraMats.push(dropMat);

    for (let i = 0; i < DRIP_LOCATIONS.length; i++) {
      const loc = DRIP_LOCATIONS[i];
      const drop = new THREE.Mesh(dropGeo, dropMat);
      drop.position.set(loc.x, WALL_HEIGHT - 0.3, loc.z);
      this.scene.add(drop);

      const rMat = new THREE.MeshBasicMaterial({
        color: 0x8eaeb4,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const ripple = new THREE.Mesh(rippleGeo, rMat);
      ripple.position.set(loc.x, 0.018, loc.z);
      this.scene.add(ripple);
      this.extraMats.push(rMat);

      this.waterDrops.push({
        drop,
        ripple,
        x: loc.x,
        z: loc.z,
        y: WALL_HEIGHT - 0.3,
        vy: 0,
        rippleAge: 9,
        delay: i * 0.75 + Math.random() * 1.2,
      });
    }
  }

  private buildFlashlightRig(): void {
    this.scene.add(this.flashRig);
    this.scene.add(this.flashTarget);

    // Focused high-intensity tactical LED core beam
    this.flashSpot = new THREE.SpotLight(0xfff1dc, 28, 28, Math.PI / 6.2, 0.62, 1.35);
    this.flashSpot.castShadow = !this.isSoftwareGl;
    this.flashSpot.shadow.mapSize.set(1024, 1024);
    this.flashSpot.shadow.bias = -0.0004;
    this.flashSpot.shadow.normalBias = 0.02;
    this.flashSpot.shadow.camera.near = 0.15;
    this.flashSpot.shadow.camera.far = 26;
    this.flashSpot.target = this.flashTarget;
    this.flashRig.add(this.flashSpot);

    // Softer outer spill halo so peripheral corridors feel natural
    this.flashFill = new THREE.SpotLight(0xcddae0, 6.2, 16, Math.PI / 3.4, 0.9, 1.6);
    this.flashFill.castShadow = false;
    this.flashFill.target = this.flashTarget;
    this.flashRig.add(this.flashFill);

    // Night vision gentle ambient boost light attached to camera
    this.nvFillLight = new THREE.PointLight(0x88ffaa, 0, 18, 1.1);
    this.camera.add(this.nvFillLight);

    // Subtle volumetric hazy flashlight beam cone
    const coneGeo = new THREE.ConeGeometry(1.55, 7.2, 24, 1, true);
    coneGeo.translate(0, -3.6, 0);
    coneGeo.rotateX(Math.PI / 2);
    const coneMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xeef0e4) },
        uOpacity: { value: 0.048 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float fadeLen = smoothstep(0.0, 0.9, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
          float fresnel = pow(abs(dot(vNormal, vViewDir)), 1.7);
          float a = fadeLen * fresnel * uOpacity;
          gl_FragColor = vec4(uColor, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.flashConeMesh = new THREE.Mesh(coneGeo, coneMat);
    this.flashConeMesh.position.set(0.14, -0.11, -0.18);
    this.flashRig.add(this.flashConeMesh);
    this.extraGeos.push(coneGeo);
    this.extraMats.push(coneMat);
  }

  private getActiveTrial(): TrialDefinition {
    return TRIAL_OPTIONS.find((t) => t.id === this.activeTrialId) ?? TRIAL_OPTIONS[1];
  }

  private getActiveDifficulty() {
    return DIFFICULTY_OPTIONS.find((d) => d.id === this.activeDifficulty) ?? DIFFICULTY_OPTIONS[0];
  }

  public startTutorial(): void {
    this.audio.unlock();
    this.audio.setVolume(this.settings.volume, this.settings.muted);
    this.exitPointerLock();
    this.resetWorldState('tutorial');
    this.tutorialRoom.reset();
    this.tutorialMoved = false;
    this.tutorialLooked = false;
    this.tutorialLightToggled = false;
    this.tutorialCrouched = false;
    this.tutorialBreaker = false;
    this.tutorialLockerTested = false;
    this.tutorialInLocker = false;
    this.tutorialLockerOpen = 0;
    this.tutorialLookAccum = 0;
    this.playerPos.copy(this.tutorialRoom.spawnPos);
    this.yaw = 0;
    this.pitch = 0;
    this.targetYaw = 0;
    this.targetPitch = 0;
    this.eyeHeight = 1.64;
    this.crouching = false;
    this.flashlightOn = true;
    this.battery = 1.0;
    this.entity.root.visible = false;
    this.playerModel.root.visible = true;
    this.playerModel.setFirstPersonMode(true);
    this.flashRig.visible = true;
    this.customizeKeyLight.intensity = 0;
    this.customizeRimLight.intensity = 0;
    if (!this.isMobile) this.requestPointerLock();
    this.emitHud();
  }

  public skipTutorial(): void {
    if (this.phase !== 'tutorial') return;
    this.completeTutorial();
  }

  private completeTutorial(): void {
    try {
      localStorage.setItem(ONBOARDED_KEY, '1');
    } catch {
      // ignore storage errors
    }
    this.audio.playExitUnlock();
    this.tutorialInLocker = false;
    if (this.onTutorialCompleted) {
      this.onTutorialCompleted();
    } else {
      this.enterRoom();
    }
  }

  private getTutorialProgress(): { step: number; label: string } {
    if (!this.tutorialMoved) {
      return {
        step: 0,
        label: this.isMobile
          ? 'Walk forward with the left joystick'
          : 'Walk forward (WASD)',
      };
    }
    if (!this.tutorialLooked) {
      return {
        step: 1,
        label: this.isMobile
          ? 'Drag the right side to look around'
          : 'Look around with the mouse',
      };
    }
    if (!this.tutorialLightToggled) {
      return {
        step: 2,
        label: this.isMobile
          ? 'Tap the Light button to test your flashlight'
          : 'Toggle your flashlight (F)',
      };
    }
    if (!this.tutorialCrouched) {
      return {
        step: 3,
        label: this.isMobile
          ? 'Tap Crouch to duck under the yellow pipe'
          : 'Crouch under the yellow pipe (C)',
      };
    }
    if (!this.tutorialBreaker) {
      return {
        step: 4,
        label: this.isMobile
          ? 'Walk to the red Breaker and tap Use'
          : 'Flip the practice breaker (E)',
      };
    }
    if (!this.tutorialLockerTested) {
      return {
        step: 5,
        label: this.isMobile
          ? 'Test the steel Locker — tap Use to hide inside'
          : 'Hide inside the steel locker (E)',
      };
    }
    return {
      step: 6,
      label: this.isMobile
        ? 'Approach the green BEGIN door and tap Use'
        : 'Open the green BEGIN door (E)',
    };
  }

  public enterRoom(): void {
    this.audio.unlock();
    this.audio.setVolume(this.settings.volume, this.settings.muted);
    this.exitPointerLock();
    this.resetWorldState('waking');
    this.inSleepRoomStage = true;
    this.wakeTimer = 0;
    this.wakeBlink = 1;
    this.wakeStepPlayed = false;
    this.playerModel.root.visible = false;
    this.entity.root.visible = false;
    this.flashRig.visible = false;
    this.customizeKeyLight.intensity = 0;
    this.customizeRimLight.intensity = 0;
    this.emitHud();
  }

  public skipWakeUp(): void {
    if (this.phase !== 'waking') return;
    this.finishWakeUp();
  }

  private finishWakeUp(): void {
    this.phase = 'room';
    this.inSleepRoomStage = true;
    this.wakeBlink = 0;
    this.playerPos.copy(this.sleepRoom.roomSpawnPos);
    this.yaw = -0.24;
    this.pitch = -0.02;
    this.targetYaw = -0.24;
    this.targetPitch = -0.02;
    this.eyeHeight = 1.64;
    this.crouching = false;
    this.playerModel.root.visible = true;
    this.playerModel.setFirstPersonMode(true);
    this.entity.root.visible = false;
    this.flashRig.visible = false;
    this.showStatus('Walk to the Trial Terminal to deploy', 3.4);
    this.emitHud();
  }

  public returnToRoom(): void {
    this.audio.unlock();
    this.exitPointerLock();
    this.resetWorldState('room');
    this.inSleepRoomStage = true;
    this.wakeBlink = 0;
    this.playerPos.copy(this.sleepRoom.roomSpawnPos);
    this.yaw = -0.24;
    this.pitch = -0.02;
    this.targetYaw = -0.24;
    this.targetPitch = -0.02;
    this.eyeHeight = 1.64;
    this.playerModel.root.visible = true;
    this.playerModel.setFirstPersonMode(true);
    this.entity.root.visible = false;
    this.flashRig.visible = false;
    this.customizeKeyLight.intensity = 0;
    this.customizeRimLight.intensity = 0;
    this.emitHud();
  }

  public openTerminal(): void {
    this.audio.unlock();
    this.audio.playFlashlightClick(true);
    this.roomSavedPos.copy(this.playerPos);
    this.roomSavedYaw = this.yaw;
    this.roomSavedPitch = this.pitch;
    this.exitPointerLock();
    this.phase = 'lobby';
    this.inSleepRoomStage = true;
    this.wakeBlink = 0;
    this.playerModel.root.visible = false;
    this.entity.root.visible = false;
    this.flashRig.visible = false;
    this.emitHud();
  }

  public closeTerminal(): void {
    if (this.phase !== 'lobby') return;
    this.audio.playFlashlightClick(false);
    this.phase = 'room';
    this.inSleepRoomStage = true;
    this.playerPos.copy(this.roomSavedPos);
    this.yaw = this.roomSavedYaw;
    this.pitch = this.roomSavedPitch;
    this.targetYaw = this.roomSavedYaw;
    this.targetPitch = this.roomSavedPitch;
    this.playerModel.root.visible = true;
    this.playerModel.setFirstPersonMode(true);
    this.customizeKeyLight.intensity = 0;
    this.customizeRimLight.intensity = 0;
    this.emitHud();
  }

  public openLobby(): void {
    this.returnToRoom();
  }

  public setTrial(id: TrialId): void {
    this.activeTrialId = id;
    this.emitHud();
  }

  public setDifficulty(diff: ThreatDifficulty): void {
    this.activeDifficulty = diff;
    this.emitHud();
  }

  public startTrial(id?: TrialId, diff?: ThreatDifficulty): void {
    if (id) this.activeTrialId = id;
    if (diff) this.activeDifficulty = diff;
    this.startGame();
  }

  public joinLeaderRoom(leaderUsername?: string): void {
    this.returnToRoom();
    if (leaderUsername) {
      this.showStatus(`Entered ${leaderUsername}'s Sleep Room`, 3.4);
    }
  }

  public startSyncedTrial(
    id: TrialId,
    diff: ThreatDifficulty,
    breakersActivated: string[] = [],
  ): void {
    this.activeTrialId = id;
    this.activeDifficulty = diff;
    this.startGame();
    for (const breakerId of breakersActivated) {
      this.applyRemoteBreaker(breakerId, false);
    }
  }

  public syncPartyMembers(members: PartyMemberInfo[], localId: string | null): void {
    const aliveIds = new Set<string>();
    for (const m of members) {
      if (localId && m.id === localId) continue;
      aliveIds.add(m.id);
      const custKey = JSON.stringify(m.customization);
      const existing = this.remotePlayers.get(m.id);
      if (existing) {
        if (existing.username !== m.username || existing.isLeader !== m.isLeader) {
          existing.username = m.username;
          existing.isLeader = m.isLeader;
          existing.nameTex.dispose();
          existing.nameTex = makeNameplateTexture(m.username, m.isLeader);
          existing.nameMat.map = existing.nameTex;
          existing.nameMat.needsUpdate = true;
        }
        if (existing.customizationKey !== custKey) {
          existing.customizationKey = custKey;
          existing.rig.applyCustomization(m.customization);
        }
        existing.location = m.location;
        existing.targetPos.set(m.x, m.y, m.z);
        existing.targetYaw = m.yaw;
        existing.crouching = m.crouching;
        existing.sprinting = m.sprinting;
        existing.moving = m.moving;
        existing.flashlightOn = m.flashlightOn;
      } else {
        const rig = createPlayerModelRig();
        rig.setFirstPersonMode(false);
        rig.applyCustomization(m.customization);
        rig.root.position.set(m.x, m.y, m.z);
        rig.root.rotation.y = m.yaw + Math.PI;

        const nameTex = makeNameplateTexture(m.username, m.isLeader);
        const nameMat = new THREE.SpriteMaterial({
          map: nameTex,
          transparent: true,
          depthWrite: false,
        });
        const nameSprite = new THREE.Sprite(nameMat);
        nameSprite.position.set(0, 2.04, 0);
        nameSprite.scale.set(1.18, 0.26, 1);
        rig.root.add(nameSprite);

        this.scene.add(rig.root);
        this.remotePlayers.set(m.id, {
          id: m.id,
          username: m.username,
          isLeader: m.isLeader,
          rig,
          nameSprite,
          nameTex,
          nameMat,
          targetPos: new THREE.Vector3(m.x, m.y, m.z),
          targetYaw: m.yaw,
          crouching: m.crouching,
          sprinting: m.sprinting,
          moving: m.moving,
          flashlightOn: m.flashlightOn,
          location: m.location,
          customizationKey: custKey,
        });
      }
    }

    for (const [id, rp] of this.remotePlayers.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(rp.rig.root);
        rp.rig.dispose();
        rp.nameTex.dispose();
        rp.nameMat.dispose();
        this.remotePlayers.delete(id);
      }
    }
  }

  public applyRemoteMemberDelta(delta: MemberDelta): void {
    const rp = this.remotePlayers.get(delta.id);
    if (!rp) return;
    rp.targetPos.set(delta.x, delta.y, delta.z);
    rp.targetYaw = delta.yaw;
    rp.crouching = delta.crouching;
    rp.sprinting = delta.sprinting;
    rp.moving = delta.moving;
    rp.flashlightOn = delta.flashlightOn;
    rp.location = delta.location;
  }

  public applyRemoteBreaker(breakerId: string, unlocked: boolean, activatedBy?: string): void {
    const b = this.breakers.find((item) => item.id === breakerId);
    if (!b || b.activated) return;
    const reqBreakers = this.getActiveTrial().requiredBreakers;
    b.activated = true;
    b.pilotMat.color.setHex(0x28c76f);
    b.pilotMat.emissive.setHex(0x36ee88);
    const pl = b.group.getObjectByName('pilotLight') as THREE.PointLight | undefined;
    if (pl) pl.color.setHex(0x36ee88);
    this.breakersOn += 1;
    this.audio.playBreakerSwitch();

    if (this.exitDoor.statusMats[this.breakersOn - 1]) {
      this.exitDoor.statusMats[this.breakersOn - 1].color.setHex(0x28c76f);
      this.exitDoor.statusMats[this.breakersOn - 1].emissive.setHex(0x36ee88);
    }

    if (unlocked || this.breakersOn >= reqBreakers) {
      this.exitDoor.unlocked = true;
      this.exitDoor.signMat.emissive.setHex(0x36ee88);
      const exitL = this.scene.getObjectByName('exitSignLight') as THREE.PointLight | undefined;
      if (exitL) exitL.color.setHex(0x36ee88);
      this.audio.playExitUnlock();
      this.showStatus('Interlock released — run south to the fire exit', 4.6);
    } else if (activatedBy) {
      this.showStatus(`${activatedBy} restored breaker ${this.breakersOn}/${reqBreakers}`, 3.2);
    }
    this.emitHud();
  }

  private updateRemotePlayers(dt: number): void {
    if (this.remotePlayers.size === 0) return;
    const localInRoom =
      this.phase === 'waking' ||
      this.phase === 'room' ||
      this.phase === 'lobby' ||
      (this.phase === 'customize' && this.inSleepRoomStage);
    const localInTrial =
      this.phase === 'playing' ||
      this.phase === 'note' ||
      this.phase === 'paused' ||
      this.phase === 'jumpscare';

    for (const rp of this.remotePlayers.values()) {
      const visible =
        (localInRoom && rp.location === 'room') ||
        (localInTrial && rp.location === 'trial');
      rp.rig.root.visible = visible;
      if (!visible) continue;

      const damp = 1 - Math.exp(-10 * dt);
      rp.rig.root.position.lerp(rp.targetPos, damp);

      const targetRot = rp.targetYaw + Math.PI;
      let diff = targetRot - rp.rig.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rp.rig.root.rotation.y += diff * damp;

      const moveSpeed = rp.moving ? (rp.crouching ? 1.85 : rp.sprinting ? 4.8 : 3.05) : 0;
      rp.rig.updateAnimation(dt, this.time, moveSpeed, rp.crouching, false, false);
    }
  }

  public startGame(): void {
    this.audio.unlock();
    this.audio.setVolume(this.settings.volume, this.settings.muted);
    this.resetWorldState('playing');
    if (!this.isMobile) this.requestPointerLock();
    this.emitHud();
  }

  public restartGame(): void {
    this.audio.unlock();
    this.resetWorldState('playing');
    if (!this.isMobile) this.requestPointerLock();
    this.emitHud();
  }

  public resumeGame(): void {
    if (this.phase === 'paused' || this.phase === 'note') {
      this.phase = 'playing';
      if (!this.isMobile) this.requestPointerLock();
      this.emitHud();
    }
  }

  public pauseGame(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.exitPointerLock();
      this.emitHud();
    }
  }

  public returnToTitle(): void {
    this.exitPointerLock();
    this.resetWorldState('title');
    this.emitHud();
  }

  public closeNote(): void {
    if (this.phase === 'note') {
      this.phase = 'playing';
      if (!this.isMobile) this.requestPointerLock();
      this.emitHud();
    }
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...partial };
    this.audio.setVolume(this.settings.volume, this.settings.muted);
    this.applyGraphicsMode(this.settings.graphics);
    this.emitHud();
  }

  private applyGraphicsMode(mode: GraphicsQuality): void {
    const perf =
      this.isSoftwareGl || mode === 'performance' || (mode === 'auto' && this.isMobile);
    this.performanceMode = perf;
    this.renderer.shadowMap.enabled = !perf;
    this.flashSpot.castShadow = !perf;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : perf ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.toneMappingExposure = perf ? 1.16 : 1.08;
    if (this.dustPoints) {
      this.dustPoints.visible = true;
    }
    this.onResize();
  }

  public openCustomizer(fromPhase: GamePhase): void {
    this.audio.unlock();
    this.exitPointerLock();
    if (fromPhase === 'room') {
      this.roomSavedPos.copy(this.playerPos);
      this.roomSavedYaw = this.yaw;
      this.roomSavedPitch = this.pitch;
    }
    this.customizeReturnPhase =
      fromPhase === 'paused' || fromPhase === 'lobby' || fromPhase === 'room'
        ? fromPhase
        : 'title';
    this.inSleepRoomStage = fromPhase === 'lobby' || fromPhase === 'room';
    this.phase = 'customize';
    this.customizeYaw = this.inSleepRoomStage ? -0.45 : 0.22;
    this.targetCustomizeYaw = this.customizeYaw;
    this.playerModel.setFirstPersonMode(false);
    this.playerModel.root.visible = true;
    this.flashRig.visible = false;
    this.emitHud();
  }

  public closeCustomizer(): void {
    this.phase = this.customizeReturnPhase;
    if (this.phase === 'paused') {
      this.inSleepRoomStage = false;
      this.playerModel.setFirstPersonMode(true);
    } else if (this.phase === 'room') {
      this.inSleepRoomStage = true;
      this.playerPos.copy(this.roomSavedPos);
      this.yaw = this.roomSavedYaw;
      this.pitch = this.roomSavedPitch;
      this.targetYaw = this.roomSavedYaw;
      this.targetPitch = this.roomSavedPitch;
      this.playerModel.setFirstPersonMode(true);
      this.playerModel.root.visible = true;
      this.customizeKeyLight.intensity = 0;
      this.customizeRimLight.intensity = 0;
    } else if (this.phase === 'lobby') {
      this.inSleepRoomStage = true;
      this.playerModel.root.visible = false;
    } else {
      this.inSleepRoomStage = false;
      this.playerModel.root.visible = false;
    }
    this.emitHud();
  }

  public setCustomization(c: PlayerCustomization): void {
    this.customization = { ...c };
    this.playerModel.applyCustomization(this.customization);
    try {
      localStorage.setItem('ward_four_player_custom', JSON.stringify(this.customization));
    } catch {
      // ignore storage errors
    }
    this.emitHud();
  }

  public rotateCustomize(dx: number): void {
    this.targetCustomizeYaw += dx * 0.011;
  }

  public toggleMute(): void {
    this.settings.muted = !this.settings.muted;
    this.audio.setVolume(this.settings.volume, this.settings.muted);
    this.emitHud();
  }

  public setVirtualMove(x: number, y: number): void {
    this.virtualMoveX = Math.max(-1, Math.min(1, x));
    this.virtualMoveY = Math.max(-1, Math.min(1, y));
  }

  public setVirtualSprint(active: boolean): void {
    this.virtualSprint = active;
  }

  public addVirtualLook(dx: number, dy: number): void {
    if (this.phase !== 'playing' && this.phase !== 'room' && this.phase !== 'tutorial') return;
    const sens = 0.0046 * this.settings.sensitivity;
    this.targetYaw -= dx * sens;
    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch - dy * sens, -1.25, 1.25);
    if (Math.hypot(dx, dy) > 0.5) this.cancelParanoidLook();

    if (this.phase === 'tutorial') {
      this.tutorialLookAccum += Math.hypot(dx, dy);
      if (this.tutorialLookAccum > 48) this.tutorialLooked = true;
    }

    if (this.activeLocker && this.phase === 'playing') {
      const base = this.activeLocker.lookYaw;
      let diff = this.targetYaw - base;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      diff = THREE.MathUtils.clamp(diff, -0.58, 0.58);
      this.targetYaw = base + diff;
      this.targetPitch = THREE.MathUtils.clamp(this.targetPitch, -0.35, 0.35);
    }
  }

  public triggerInteract(): void {
    this.audio.unlock();
    if (this.phase === 'note') {
      this.closeNote();
      return;
    }
    if (this.phase === 'playing' || this.phase === 'room' || this.phase === 'tutorial') {
      this.tryInteract();
    }
  }

  public triggerFlashlight(): void {
    this.audio.unlock();
    if (this.phase !== 'playing' && this.phase !== 'tutorial') return;
    if (this.phase === 'tutorial') {
      this.flashlightOn = !this.flashlightOn;
      this.tutorialLightToggled = true;
      this.audio.playFlashlightClick(this.flashlightOn);
      this.emitHud();
      return;
    }
    if (this.battery > 0.01) {
      this.flashlightOn = !this.flashlightOn;
      this.audio.playFlashlightClick(this.flashlightOn);
    } else {
      this.flashlightOn = false;
      this.audio.playFlashlightClick(false);
      this.showStatus('Battery depleted — find spare cells');
    }
    this.emitHud();
  }

  public triggerCrouch(): void {
    this.audio.unlock();
    if (
      (this.phase !== 'playing' && this.phase !== 'room' && this.phase !== 'tutorial') ||
      this.activeLocker ||
      this.tutorialInLocker
    )
      return;
    this.crouching = !this.crouching;
    if (this.phase === 'tutorial' && this.crouching) {
      this.tutorialCrouched = true;
    }
    this.emitHud();
  }

  public triggerNightVision(): void {
    this.audio.unlock();
    if (this.phase !== 'playing') return;
    const nextMode: CameraMode = this.settings.cameraMode === 'nightvision' ? 'bodycam' : 'nightvision';
    this.settings.cameraMode = nextMode;
    this.audio.playFlashlightClick(nextMode === 'nightvision');
    this.emitHud();
  }

  public unlockAudio(): void {
    this.audio.unlock();
  }

  public forceResize(): void {
    this.onResize();
  }

  private resetWorldState(targetPhase: GamePhase): void {
    this.phase = targetPhase;
    const spawn = findSpawnWorld();
    this.playerPos.set(spawn.x, 0, spawn.z);
    this.yaw = 0; // Looking straight north (-Z) down main corridor
    this.pitch = 0;
    this.targetYaw = 0;
    this.targetPitch = 0;
    this.flashYaw = 0;
    this.flashPitch = 0;
    this.eyeHeight = 1.66;
    this.bobTimer = 0;
    const trial = this.getActiveTrial();
    this.battery = targetPhase === 'playing' ? trial.startBattery : 1.0;
    this.stamina = 1.0;
    this.flashlightOn = true;
    this.crouching = false;
    this.activeLocker = null;
    this.breakersOn = 0;
    const baseHemi = this.isMobile ? 0.48 : 0.34;
    this.hemiLight.intensity =
      targetPhase === 'playing' ? baseHemi * trial.lightMultiplier : baseHemi;
    this.elapsedSeconds = 0;
    this.batteriesCollected = 0;
    this.notesRead = 0;
    this.threatSmooth = 0;
    this.statusMessage = null;
    this.statusTimer = 0;
    this.jumpscareTimer = 0;
    this.wakeBlink = 0;
    this.inSleepRoomStage =
      targetPhase === 'waking' || targetPhase === 'room' || targetPhase === 'lobby';
    this.keys.clear();
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.virtualSprint = false;

    // Reset breakers
    for (const b of this.breakers) {
      b.activated = false;
      b.progress = 0;
      b.leverPivot.rotation.x = 0.85;
      b.pilotMat.color.setHex(0xcc2218);
      b.pilotMat.emissive.setHex(0xff2818);
      const pl = b.group.getObjectByName('pilotLight') as THREE.PointLight | undefined;
      if (pl) pl.color.setHex(0xff3020);
    }

    // Reset lockers
    for (const l of this.lockers) {
      l.openAmount = 0;
      l.doorPivot.rotation.y = 0;
    }

    // Reset batteries & notes
    for (const bat of this.batteries) {
      bat.collected = false;
      bat.mesh.visible = true;
    }
    for (const n of this.notes) {
      n.read = false;
    }

    // Reset exit door
    this.exitDoor.unlocked = false;
    this.exitDoor.openProgress = 0;
    this.exitDoor.leftDoor.rotation.y = 0;
    this.exitDoor.rightDoor.rotation.y = 0;
    this.exitDoor.signMat.emissive.setHex(0xff3b29);
    for (const m of this.exitDoor.statusMats) {
      m.color.setHex(0xcc2218);
      m.emissive.setHex(0xff2818);
    }

    // Place entity far north in shadows so player gets atmospheric buildup first
    const startCell = cellToWorld(6, 2);
    this.entityPos.set(startCell.x, 0, startCell.z);
    this.entityYaw = 0;
    this.entityAi = 'patrol';
    this.entityPath = [];
    this.entityPathTimer = 0;
    this.entityStateTimer = 0;
    this.spottedCooldown = 0;
    this.patrolIndex = 0;
    this.entity.root.position.copy(this.entityPos);
    this.entity.root.visible = true;

    this.flashRig.visible = targetPhase === 'playing';
  }

  private requestPointerLock(): void {
    try {
      const el = this.renderer.domElement;
      if (el.requestPointerLock && document.pointerLockElement !== el) {
        const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Graceful drag-look fallback if pointer lock blocked in sandboxed iframe
          });
        }
      }
    } catch {
      // Fallback active
    }
  }

  private exitPointerLock(): void {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    } catch {
      // ignore
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
    window.visualViewport?.addEventListener('resize', this.onResize);
    document.addEventListener('fullscreenchange', this.onResize);
    document.addEventListener('webkitfullscreenchange', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    window.visualViewport?.removeEventListener('resize', this.onResize);
    document.removeEventListener('fullscreenchange', this.onResize);
    document.removeEventListener('webkitfullscreenchange', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
  };

  private onResize = (): void => {
    const w = this.container.clientWidth || window.visualViewport?.width || window.innerWidth;
    const h = this.container.clientHeight || window.visualViewport?.height || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) this.composer.setSize(w, h);
    if (this.bloomPass) this.bloomPass.resolution.set(w, h);
  };

  private onPointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.pointerLocked = locked;
    this.emitHud();
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (this.phase !== 'playing' && this.phase !== 'room' && this.phase !== 'tutorial') return;
    this.audio.unlock();
    if (!this.pointerLocked && !this.isMobile) {
      this.draggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.requestPointerLock();
    }
  };

  private onMouseUp = (): void => {
    this.draggingLook = false;
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing' && this.phase !== 'room' && this.phase !== 'tutorial') return;
    const sens = 0.0021 * this.settings.sensitivity;
    let movedDist = 0;
    if (this.pointerLocked) {
      this.targetYaw -= e.movementX * sens;
      this.targetPitch = THREE.MathUtils.clamp(this.targetPitch - e.movementY * sens, -1.25, 1.25);
      movedDist = Math.hypot(e.movementX, e.movementY);
    } else if (this.draggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.targetYaw -= dx * sens * 1.4;
      this.targetPitch = THREE.MathUtils.clamp(this.targetPitch - dy * sens * 1.4, -1.25, 1.25);
      movedDist = Math.hypot(dx, dy);
    }
    if (movedDist > 0.6) {
      this.cancelParanoidLook();
    }
    if (this.phase === 'tutorial' && movedDist > 0) {
      this.tutorialLookAccum += movedDist;
      if (this.tutorialLookAccum > 60) this.tutorialLooked = true;
    }

    // Clamp head turn while peeking inside a locker
    if (this.activeLocker && this.phase === 'playing') {
      const base = this.activeLocker.lookYaw;
      let diff = this.targetYaw - base;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      diff = THREE.MathUtils.clamp(diff, -0.58, 0.58);
      this.targetYaw = base + diff;
      this.targetPitch = THREE.MathUtils.clamp(this.targetPitch, -0.35, 0.35);
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat && (e.code === 'KeyF' || e.code === 'KeyE' || e.code === 'KeyN' || e.code === 'KeyP')) return;
    this.keys.add(e.code);

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'playing') {
        this.pauseGame();
      } else if (this.phase === 'note') {
        this.closeNote();
      } else if (this.phase === 'paused') {
        this.resumeGame();
      } else if (this.phase === 'lobby') {
        this.closeTerminal();
      } else if (this.phase === 'waking') {
        this.skipWakeUp();
      }
      return;
    }

    if (this.phase === 'note' && e.code === 'KeyE') {
      this.closeNote();
      return;
    }

    if (this.phase === 'room') {
      if (e.code === 'KeyC' || e.code === 'ControlLeft') {
        this.crouching = !this.crouching;
      } else if (e.code === 'KeyE') {
        this.tryInteract();
      }
      return;
    }

    if (this.phase === 'tutorial') {
      if (e.code === 'KeyF') {
        this.flashlightOn = !this.flashlightOn;
        this.tutorialLightToggled = true;
        this.audio.playFlashlightClick(this.flashlightOn);
        this.emitHud();
      } else if (e.code === 'KeyC' || e.code === 'ControlLeft') {
        if (!this.tutorialInLocker) {
          this.crouching = !this.crouching;
          if (this.crouching) this.tutorialCrouched = true;
          this.emitHud();
        }
      } else if (e.code === 'KeyE') {
        this.tryInteract();
      }
      return;
    }

    if (this.phase !== 'playing') return;

    if (e.code === 'KeyF') {
      if (this.battery > 0.01) {
        this.flashlightOn = !this.flashlightOn;
        this.audio.playFlashlightClick(this.flashlightOn);
      } else {
        this.flashlightOn = false;
        this.audio.playFlashlightClick(false);
        this.showStatus('Battery depleted — find spare cells');
      }
      this.emitHud();
    } else if (e.code === 'KeyN') {
      const nextMode: CameraMode = this.settings.cameraMode === 'nightvision' ? 'bodycam' : 'nightvision';
      this.settings.cameraMode = nextMode;
      this.audio.playFlashlightClick(nextMode === 'nightvision');
      this.emitHud();
    } else if (e.code === 'KeyC' || e.code === 'ControlLeft') {
      if (!this.activeLocker) {
        this.crouching = !this.crouching;
      }
    } else if (e.code === 'KeyE') {
      this.tryInteract();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private showStatus(msg: string, duration = 3.2): void {
    this.statusMessage = msg;
    this.statusTimer = duration;
    this.emitHud();
  }

  private getActiveInteractable(): {
    key: string;
    label: string;
    action: () => void;
  } | null {
    if (this.phase === 'tutorial') {
      if (this.tutorialInLocker) {
        return {
          key: 'E',
          label: 'Exit practice locker',
          action: () => {
            this.tutorialInLocker = false;
            this.playerPos.copy(this.tutorialRoom.lockerExitPos);
            this.audio.playLockerDoor(true);
            this.tutorialLockerOpen = 0;
            this.emitHud();
          },
        };
      }
      this.camera.getWorldDirection(_vecForward);
      let bestScore = 999;
      let best: { key: string; label: string; action: () => void } | null = null;
      const exitUnlocked = this.tutorialBreaker && this.tutorialLockerTested;
      for (const item of this.tutorialRoom.interactables) {
        if (item.id === 'breaker' && this.tutorialBreaker) continue;
        _vecA.subVectors(item.pos, this.camera.position);
        const dist = _vecA.length();
        if (dist > item.radius || dist < 0.05) continue;
        _vecA.divideScalar(dist);
        const dot = _vecA.dot(_vecForward);
        if (dot < 0.35) continue;
        const score = dist * (1.5 - dot);
        if (score < bestScore) {
          bestScore = score;
          const label =
            item.id === 'exit' && !exitUnlocked
              ? 'Door locked — flip breaker & test locker'
              : item.label;
          best = {
            key: item.key,
            label,
            action: () => {
              if (item.id === 'breaker') {
                this.tutorialBreaker = true;
                this.tutorialRoom.breakerPilotMat.color.setHex(0x28c76f);
                this.tutorialRoom.breakerPilotMat.emissive.setHex(0x36ee88);
                this.tutorialRoom.breakerLight.color.setHex(0x36ee88);
                this.audio.playBreakerSwitch();
                this.showStatus('Breaker restored — now test the locker', 3.2);
                this.emitHud();
              } else if (item.id === 'locker') {
                this.tutorialInLocker = true;
                this.tutorialLockerTested = true;
                this.tutorialLockerOpen = 0;
                this.playerPos.copy(this.tutorialRoom.lockerInsidePos);
                this.targetYaw = Math.PI / 2;
                this.yaw = Math.PI / 2;
                this.audio.playLockerDoor(false);
                this.showStatus('Quiet inside — press Use / E to step out', 3.2);
                this.emitHud();
              } else {
                if (this.tutorialBreaker && this.tutorialLockerTested) {
                  this.completeTutorial();
                } else {
                  this.audio.playLockerDoor(false);
                  this.showStatus('Flip the breaker and test the locker first', 3.2);
                }
              }
            },
          };
        }
      }
      return best;
    }

    if (this.phase === 'room') {
      this.camera.getWorldDirection(_vecForward);
      let bestScore = 999;
      let best: { key: string; label: string; action: () => void } | null = null;
      for (const item of this.sleepRoom.interactables) {
        _vecA.subVectors(item.pos, this.camera.position);
        const dist = _vecA.length();
        if (dist > item.radius || dist < 0.05) continue;
        _vecA.divideScalar(dist);
        const dot = _vecA.dot(_vecForward);
        if (dot < 0.42) continue;
        const score = dist * (1.5 - dot);
        if (score < bestScore) {
          bestScore = score;
          best = {
            key: item.key,
            label: item.label,
            action: () => {
              if (item.id === 'terminal') {
                this.openTerminal();
              } else if (item.id === 'wardrobe') {
                this.openCustomizer('room');
              } else {
                this.audio.playLockerDoor(false);
                this.showStatus('Door sealed — deploy from the Trial Terminal', 3.2);
              }
            },
          };
        }
      }
      return best;
    }

    if (this.activeLocker) {
      return {
        key: 'E',
        label: 'Exit locker',
        action: () => this.exitLocker(),
      };
    }

    // Look vector in world space
    this.camera.getWorldDirection(_vecForward);
    let bestScore = 999;
    let best: { key: string; label: string; action: () => void } | null = null;

    const consider = (pos: THREE.Vector3, maxDist: number, minDot: number, label: string, action: () => void) => {
      _vecA.subVectors(pos, this.camera.position);
      const dist = _vecA.length();
      if (dist > maxDist || dist < 0.05) return;
      _vecA.divideScalar(dist);
      const dot = _vecA.dot(_vecForward);
      if (dot < minDot) return;
      const score = dist * (1.5 - dot);
      if (score < bestScore) {
        bestScore = score;
        best = { key: 'E', label, action };
      }
    };

    // Breakers
    for (const b of this.breakers) {
      if (!b.activated) {
        consider(b.worldPos, 2.55, 0.72, 'Flip breaker', () => this.activateBreaker(b));
      }
    }

    // Lockers
    for (const l of this.lockers) {
      consider(l.worldPos, 2.35, 0.72, 'Hide inside locker', () => this.enterLocker(l));
    }

    // Batteries
    for (const bat of this.batteries) {
      if (!bat.collected) {
        consider(bat.worldPos, 2.4, 0.72, 'Take battery', () => {
          bat.collected = true;
          bat.mesh.visible = false;
          this.battery = Math.min(1, this.battery + 0.52);
          this.batteriesCollected += 1;
          this.audio.playPickup();
          this.showStatus('Battery installed');
        });
      }
    }

    // Notes
    for (const n of this.notes) {
      consider(n.worldPos, 2.5, 0.72, 'Read incident note', () => {
        if (!n.read) {
          n.read = true;
          this.notesRead += 1;
        }
        this.audio.playPickup();
        this.phase = 'note';
        this.exitPointerLock();
        this.onHudUpdate(this.buildHudSnapshot(n.id));
      });
    }

    // Fire Exit Door
    const reqBreakers = this.getActiveTrial().requiredBreakers;
    consider(
      this.exitDoor.worldPos,
      2.8,
      0.7,
      this.exitDoor.unlocked
        ? 'Escape through exit'
        : `Exit locked (${this.breakersOn}/${reqBreakers} breakers)`,
      () => {
        if (this.exitDoor.unlocked) {
          this.phase = 'escaped';
          this.exitPointerLock();
          if (this.bestEscapeSeconds === null || this.elapsedSeconds < this.bestEscapeSeconds) {
            this.bestEscapeSeconds = this.elapsedSeconds;
            try {
              localStorage.setItem(BEST_TIME_KEY, this.elapsedSeconds.toFixed(1));
            } catch {
              // ignore
            }
          }
          this.onEscapedLocal?.(this.elapsedSeconds);
          this.emitHud();
        } else {
          this.audio.playLockerDoor(false);
          const left = Math.max(0, reqBreakers - this.breakersOn);
          this.showStatus(`Restore ${left} more breaker${left === 1 ? '' : 's'} to release interlock`);
        }
      },
    );

    return best;
  }

  private tryInteract(): void {
    const found = this.getActiveInteractable();
    if (found) found.action();
  }

  private activateBreaker(b: BreakerHandle): void {
    const reqBreakers = this.getActiveTrial().requiredBreakers;
    b.activated = true;
    b.pilotMat.color.setHex(0x28c76f);
    b.pilotMat.emissive.setHex(0x36ee88);
    const pl = b.group.getObjectByName('pilotLight') as THREE.PointLight | undefined;
    if (pl) pl.color.setHex(0x36ee88);
    this.breakersOn += 1;
    this.audio.playBreakerSwitch();

    // Sync diegetic exit door LED bulbs
    if (this.exitDoor.statusMats[this.breakersOn - 1]) {
      this.exitDoor.statusMats[this.breakersOn - 1].color.setHex(0x28c76f);
      this.exitDoor.statusMats[this.breakersOn - 1].emissive.setHex(0x36ee88);
    }

    if (this.breakersOn >= reqBreakers) {
      this.exitDoor.unlocked = true;
      this.exitDoor.signMat.emissive.setHex(0x36ee88);
      const exitL = this.scene.getObjectByName('exitSignLight') as THREE.PointLight | undefined;
      if (exitL) exitL.color.setHex(0x36ee88);
      this.audio.playExitUnlock();
      this.showStatus('Interlock released — run south to the fire exit', 4.6);
    } else {
      this.showStatus(`Breaker ${this.breakersOn} of ${reqBreakers} restored`, 3.2);
    }

    // Power surge noise alerts the entity to investigate this wing!
    this.lastKnownPlayer.copy(this.playerPos);
    this.entityAi = 'search';
    this.entityStateTimer = 10;
    this.entityPath = findGridPath(this.entityPos.x, this.entityPos.z, this.playerPos.x, this.playerPos.z);
    this.onBreakerActivatedLocal?.(b.id);
    this.emitHud();
  }

  private enterLocker(l: LockerHandle): void {
    this.activeLocker = l;
    this.preHidePos.copy(this.playerPos);
    this.crouching = false;
    this.playerPos.set(l.insidePos.x, 0, l.insidePos.z);
    this.targetYaw = l.lookYaw;
    this.targetPitch = 0;
    this.yaw = l.lookYaw;
    this.pitch = 0;
    l.openAmount = 1;
    this.audio.playLockerDoor(false);
    // Turning off flashlight helps avoid detection if hiding
    if (this.flashlightOn) {
      this.flashlightOn = false;
      this.audio.playFlashlightClick(false);
    }
    this.emitHud();
  }

  private exitLocker(): void {
    if (!this.activeLocker) return;
    const l = this.activeLocker;
    this.activeLocker = null;
    this.playerPos.set(l.exitPos.x, 0, l.exitPos.z);
    resolveCircleAabbs(this.playerPos, 0.32, this.colliders);
    l.openAmount = 1;
    this.audio.playLockerDoor(true);
    this.emitHud();
  }

  private isInPuddle(x: number, z: number): boolean {
    for (const p of PUDDLE_PLACEMENTS) {
      const dx = (x - p.x) / (p.scaleX * 0.45);
      const dz = (z - p.z) / (p.scaleZ * 0.45);
      if (dx * dx + dz * dz < 1) return true;
    }
    return false;
  }

  private updateTitleCamera(dt: number): void {
    // Slow eerie creeping dolly down the flickering wet main corridor
    const glide = Math.sin(this.time * 0.14) * 5.2;
    const cx = Math.sin(this.time * 0.22) * 0.28;
    const cz = 11.5 + glide;
    this.camera.position.set(cx, 1.52 + Math.sin(this.time * 0.9) * 0.035, cz);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(
      -0.02 + Math.sin(this.time * 0.35) * 0.015,
      Math.sin(this.time * 0.19) * 0.11,
      Math.sin(this.time * 0.42) * 0.012,
    );

    // Place entity hauntingly framed straight down the center of the flooded corridor
    const haunt = cellToWorld(6, 3);
    this.entityPos.set(Math.sin(this.time * 0.28) * 0.4, 0, haunt.z);
    this.entity.root.position.copy(this.entityPos);
    this.entity.root.rotation.y = 0;
    this.entity.updateAnimation(dt, this.time, 'stare', 0);

    // Hide player body during title corridor glide
    this.playerModel.root.visible = false;
    this.customizeKeyLight.intensity = 0;
    this.customizeRimLight.intensity = 0;
    this.flashRig.visible = false;
  }

  private updateCustomizeCamera(dt: number): void {
    // Stage the customized Reagent either inside Sleep Room 04 or Reception depending on origin
    const stageX = this.inSleepRoomStage ? this.sleepRoom.origin.x + 1.05 : 0;
    const stageZ = this.inSleepRoomStage ? this.sleepRoom.origin.z + 0.15 : cellToWorld(6, 11).z;
    this.customizeYaw = THREE.MathUtils.damp(this.customizeYaw, this.targetCustomizeYaw, 9, dt);

    this.playerModel.root.visible = true;
    this.playerModel.setFirstPersonMode(false);
    this.playerModel.root.position.set(stageX, 0, stageZ);
    this.playerModel.root.rotation.y = this.customizeYaw;
    this.playerModel.updateAnimation(dt, this.time, 0, false, true, true);

    const portraitOffset = this.camera.aspect < 0.85 ? 0.9 : 0.0;
    const camShiftX = this.camera.aspect >= 1.1 ? (this.inSleepRoomStage ? 0.42 : -0.45) : 0;
    this.camera.position.set(
      stageX + camShiftX,
      1.36,
      stageZ + 2.35 + portraitOffset,
    );
    this.camera.lookAt(stageX + camShiftX * 0.55, 1.06, stageZ);

    this.customizeKeyLight.intensity = 2.95;
    this.customizeKeyLight.position.set(stageX + 1.65, 2.85, stageZ + 2.35);
    this.customizeKeyLight.target.position.set(stageX, 1.12, stageZ);
    if (!this.customizeKeyLight.target.parent) {
      this.scene.add(this.customizeKeyLight.target);
    }
    this.customizeRimLight.intensity = 7.6;
    this.customizeRimLight.position.set(stageX - 1.55, 2.25, stageZ - 1.45);

    this.entity.root.visible = false;
    this.flashRig.visible = false;
  }

  private updateLobbyCamera(dt: number): void {
    // Frame the glowing CRT Trial Terminal in Sleep Room 04 with subtle idle breathing drift
    const ox = this.sleepRoom.origin.x;
    const oz = this.sleepRoom.origin.z;
    const drift = Math.sin(this.time * 0.32) * 0.08;
    const desktopShift = this.camera.aspect >= 1.1 ? 0.48 : 0;

    this.camera.position.set(ox - 0.15 + desktopShift + drift, 1.38 + Math.sin(this.time * 0.55) * 0.02, oz - 0.72);
    this.camera.lookAt(ox + desktopShift * 0.55, 1.24, oz - 2.35);

    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 60, 6, dt);
    this.camera.updateProjectionMatrix();

    this.playerModel.root.visible = false;
    this.customizeKeyLight.intensity = 0;
    this.customizeRimLight.intensity = 0;
    this.entity.root.visible = false;
    this.flashRig.visible = false;
  }

  private updateWaking(dt: number): void {
    this.wakeTimer += dt;
    const t = this.wakeTimer;
    const smooth = (a: number, b: number) => {
      const u = THREE.MathUtils.clamp((t - a) / (b - a), 0, 1);
      return u * u * (3 - 2 * u);
    };

    // Cinematic groggy eyelid blinks: shut -> crack open -> heavy blink -> wide awake
    let blink = 0;
    if (t < 0.45) blink = 1.0;
    else if (t < 1.15) blink = 1.0 - smooth(0.45, 1.15) * 0.72;
    else if (t < 1.55) blink = 0.28 + smooth(1.15, 1.55) * 0.62;
    else if (t < 2.35) blink = 0.9 - smooth(1.55, 2.35) * 0.78;
    else blink = 0.12 * (1 - smooth(2.35, 3.25));
    this.wakeBlink = THREE.MathUtils.clamp(blink, 0, 1);

    const pillow = this.sleepRoom.cotPillowPos;
    const stand = this.sleepRoom.roomSpawnPos;

    // 0..2.1s lying on cot gazing up at ceiling lamp, gently rolling head toward the Trial Terminal
    // 2.1..3.25s sitting up on the edge of the cot
    // 3.25..4.25s standing up and stepping off into Sleep Room 04 facing the glowing CRT terminal
    const sitUp = smooth(1.9, 3.15);
    const standUp = smooth(2.95, 4.15);

    const posX = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(pillow.x, pillow.x + 0.68, sitUp),
      stand.x,
      standUp,
    );
    const posY =
      THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(pillow.y + 0.08, 1.18, sitUp),
        1.64,
        standUp,
      ) + Math.sin(t * 2.1) * 0.012;
    const posZ = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(pillow.z + 0.15, pillow.z + 0.55, sitUp),
      stand.z,
      standUp,
    );

    const headGlance = smooth(0.9, 2.05);
    const pitchStart = 1.28; // staring straight up at flickering fluorescent tube
    const pitchMid = 0.08;
    const pitchEnd = -0.02;
    const pitch = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(pitchStart, pitchMid, sitUp),
      pitchEnd,
      standUp,
    );

    const yawStart = -1.25;
    const yawMid = -0.92;
    const yawEnd = -0.24;
    const yaw = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(yawStart, yawMid, headGlance),
      yawEnd,
      standUp,
    );

    const roll =
      THREE.MathUtils.lerp(-0.18, 0.04, smooth(0.6, 2.8)) * (1 - standUp) +
      Math.sin(t * 1.4) * 0.015 * (1 - standUp);

    if (t >= 3.35 && !this.wakeStepPlayed) {
      this.wakeStepPlayed = true;
      this.audio.playFootstep(false, false, false);
    }

    this.camera.position.set(posX, posY, posZ);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(pitch, yaw, roll);
    this.camera.fov = THREE.MathUtils.lerp(62, 68, standUp);
    this.camera.updateProjectionMatrix();

    this.playerModel.root.visible = false;
    this.entity.root.visible = false;
    this.flashRig.visible = false;
    this.customizeKeyLight.intensity = 0;
    this.customizeRimLight.intensity = 0;

    if (t >= 4.25) {
      this.finishWakeUp();
    }
  }

  private updateRoomPlayer(dt: number): void {
    const lookSmooth = 1 - Math.exp(-26 * dt);
    this.yaw = THREE.MathUtils.lerp(this.yaw, this.targetYaw, lookSmooth);
    this.pitch = THREE.MathUtils.lerp(this.pitch, this.targetPitch, lookSmooth);

    let fwd = this.virtualMoveY;
    let strafe = this.virtualMoveX;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;

    const len = Math.hypot(fwd, strafe);
    let moving = false;
    const sprinting = (this.keys.has('ShiftLeft') || this.virtualSprint) && !this.crouching;

    if (len > 0.02) {
      fwd /= len;
      strafe /= len;
      const speed = this.crouching ? 1.55 : sprinting ? 3.8 : 2.65;
      const forwardX = -Math.sin(this.yaw);
      const forwardZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);

      this.playerPos.x += (forwardX * fwd + rightX * strafe) * speed * dt;
      this.playerPos.z += (forwardZ * fwd + rightZ * strafe) * speed * dt;
      moving = true;

      // Resolve room furniture AABBs & outer wall bounds
      resolveCircleAabbs(this.playerPos, 0.34, this.sleepRoom.colliders);
      this.playerPos.x = THREE.MathUtils.clamp(
        this.playerPos.x,
        this.sleepRoom.bounds.minX,
        this.sleepRoom.bounds.maxX,
      );
      this.playerPos.z = THREE.MathUtils.clamp(
        this.playerPos.z,
        this.sleepRoom.bounds.minZ,
        this.sleepRoom.bounds.maxZ,
      );
    }

    const targetEye = this.crouching ? 1.05 : 1.64;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 9, dt);

    const lookState = this.updateParanoidIdle(dt, moving, false);
    let bobY = 0;
    let bobX = 0;
    let bobFwd = 0;
    let pitchBob = 0;
    let rollBob = 0;
    if (moving) {
      const bobSpeed = this.crouching ? 5.8 : sprinting ? 11.4 : 8.2;
      const bobAmp = this.crouching ? 0.026 : sprinting ? 0.064 : 0.044;
      this.bobTimer += dt * bobSpeed;
      const s = Math.sin(this.bobTimer);
      const c = Math.cos(this.bobTimer);
      bobY = Math.abs(s) * bobAmp - bobAmp * 0.42;
      bobX = Math.cos(this.bobTimer * 0.5) * bobAmp * 0.58;
      bobFwd = (sprinting ? 0.085 : this.crouching ? 0.04 : 0.055) + Math.abs(c) * 0.018;
      pitchBob = Math.sin(this.bobTimer) * (sprinting ? 0.016 : 0.009);
      rollBob = Math.cos(this.bobTimer * 0.5) * (sprinting ? 0.014 : 0.008);
      if (this.prevBobSin >= 0 && s < 0) {
        this.audio.playFootstep(false, sprinting, this.crouching);
      }
      this.prevBobSin = s;
    } else {
      const breath = Math.sin(this.time * 2.05);
      const sway = Math.sin(this.time * 0.78);
      bobY = breath * 0.014;
      bobX = sway * 0.018;
      pitchBob = breath * 0.006;
      rollBob = sway * 0.006;
    }
    this.camBobFwd = THREE.MathUtils.damp(this.camBobFwd, bobFwd, 8, dt);
    this.camPitchBob = THREE.MathUtils.damp(this.camPitchBob, pitchBob, 10, dt);

    if (Math.abs(this.camera.fov - 68) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 68, 7, dt);
      this.camera.updateProjectionMatrix();
    }

    const camYaw = this.yaw + lookState.yaw;
    const camPitch = THREE.MathUtils.clamp(this.pitch + lookState.pitch + this.camPitchBob, -1.25, 1.25);
    const fwdX = -Math.sin(camYaw);
    const fwdZ = -Math.cos(camYaw);
    const rightX = Math.cos(camYaw);
    const rightZ = -Math.sin(camYaw);

    this.camera.position.set(
      this.playerPos.x + fwdX * this.camBobFwd + rightX * bobX,
      this.eyeHeight + bobY,
      this.playerPos.z + fwdZ * this.camBobFwd + rightZ * bobX,
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(camPitch, camYaw, rollBob + lookState.roll);

    this.flashRig.visible = false;
    this.entity.root.visible = false;
    this.customizeKeyLight.intensity = 0;
    this.customizeRimLight.intensity = 0;

    // Grounded first-person Reagent body kept cleanly behind the moving eye line
    this.playerModel.root.visible = true;
    this.playerModel.setFirstPersonMode(true);
    this.positionFirstPersonBody(camYaw, moving, sprinting);
    this.localMoving = moving;
    this.localSprinting = sprinting;
    const roomSpeed = moving ? (this.crouching ? 1.85 : sprinting ? 4.8 : 3.05) : 0;
    this.playerModel.updateAnimation(dt, this.time, roomSpeed, this.crouching, false, false);
  }

  private updateTutorialPlayer(dt: number): void {
    const lookSmooth = 1 - Math.exp(-26 * dt);
    this.yaw = THREE.MathUtils.lerp(this.yaw, this.targetYaw, lookSmooth);
    this.pitch = THREE.MathUtils.lerp(this.pitch, this.targetPitch, lookSmooth);

    let moving = false;
    const sprinting = (this.keys.has('ShiftLeft') || this.virtualSprint) && !this.crouching;

    if (!this.tutorialInLocker) {
      let fwd = this.virtualMoveY;
      let strafe = this.virtualMoveX;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;

      const len = Math.hypot(fwd, strafe);
      if (len > 0.02) {
        fwd /= len;
        strafe /= len;
        const speed = this.crouching ? 1.6 : sprinting ? 4.4 : 2.95;
        const forwardX = -Math.sin(this.yaw);
        const forwardZ = -Math.cos(this.yaw);
        const rightX = Math.cos(this.yaw);
        const rightZ = -Math.sin(this.yaw);

        this.playerPos.x += (forwardX * fwd + rightX * strafe) * speed * dt;
        this.playerPos.z += (forwardZ * fwd + rightZ * strafe) * speed * dt;
        moving = true;
        this.tutorialMoved = true;

        resolveCircleAabbs(this.playerPos, 0.34, this.tutorialRoom.colliders);
        this.playerPos.x = THREE.MathUtils.clamp(
          this.playerPos.x,
          this.tutorialRoom.bounds.minX,
          this.tutorialRoom.bounds.maxX,
        );
        this.playerPos.z = THREE.MathUtils.clamp(
          this.playerPos.z,
          this.tutorialRoom.bounds.minZ,
          this.tutorialRoom.bounds.maxZ,
        );
      }
    }

    const targetEye = this.crouching ? 1.02 : 1.64;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 9, dt);

    const lookState = this.updateParanoidIdle(dt, moving && !this.tutorialInLocker, this.tutorialInLocker);
    let bobY = 0;
    let bobX = 0;
    let bobFwd = 0;
    let pitchBob = 0;
    let rollBob = 0;
    if (moving && !this.tutorialInLocker) {
      const bobSpeed = this.crouching ? 5.8 : sprinting ? 11.4 : 8.2;
      const bobAmp = this.crouching ? 0.026 : sprinting ? 0.064 : 0.044;
      this.bobTimer += dt * bobSpeed;
      const s = Math.sin(this.bobTimer);
      const c = Math.cos(this.bobTimer);
      bobY = Math.abs(s) * bobAmp - bobAmp * 0.42;
      bobX = Math.cos(this.bobTimer * 0.5) * bobAmp * 0.58;
      bobFwd = (sprinting ? 0.085 : this.crouching ? 0.04 : 0.055) + Math.abs(c) * 0.018;
      pitchBob = Math.sin(this.bobTimer) * (sprinting ? 0.016 : 0.009);
      rollBob = Math.cos(this.bobTimer * 0.5) * (sprinting ? 0.014 : 0.008);
      if (this.prevBobSin >= 0 && s < 0) {
        this.audio.playFootstep(false, sprinting, this.crouching);
      }
      this.prevBobSin = s;
    } else {
      const breath = Math.sin(this.time * 2.05);
      const sway = Math.sin(this.time * 0.78);
      bobY = breath * 0.014;
      bobX = this.tutorialInLocker ? 0 : sway * 0.016;
      pitchBob = breath * 0.006;
      rollBob = sway * 0.005;
    }
    this.camBobFwd = THREE.MathUtils.damp(this.camBobFwd, bobFwd, 8, dt);
    this.camPitchBob = THREE.MathUtils.damp(this.camPitchBob, pitchBob, 10, dt);

    const camYaw = this.yaw + lookState.yaw;
    const camPitch = THREE.MathUtils.clamp(this.pitch + lookState.pitch + this.camPitchBob, -1.25, 1.25);
    const fwdX = -Math.sin(camYaw);
    const fwdZ = -Math.cos(camYaw);
    const rightX = Math.cos(camYaw);
    const rightZ = -Math.sin(camYaw);

    this.camera.position.set(
      this.playerPos.x + fwdX * this.camBobFwd + rightX * bobX,
      this.eyeHeight + bobY,
      this.playerPos.z + fwdZ * this.camBobFwd + rightZ * bobX,
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(camPitch, camYaw, rollBob + lookState.roll);

    // Flashlight rig active in tutorial so toggling F / Light gives immediate visual beam feedback
    this.flashRig.visible = true;
    const fLag = 1 - Math.exp(-14 * dt);
    this.flashYaw = THREE.MathUtils.lerp(this.flashYaw, camYaw, fLag);
    this.flashPitch = THREE.MathUtils.lerp(this.flashPitch, camPitch, fLag);
    this.flashRig.position.copy(this.camera.position);
    this.flashRig.rotation.order = 'YXZ';
    this.flashRig.rotation.set(this.flashPitch, this.flashYaw, 0);
    _vecForward.set(0, 0, -1).applyEuler(this.flashRig.rotation);
    this.flashTarget.position.copy(this.flashRig.position).addScaledVector(_vecForward, 10);

    const power = this.flashlightOn ? 1.0 : 0.0;
    this.flashSpot.intensity = 28 * power;
    this.flashFill.intensity = 5.5 * power;
    this.flashConeMesh.visible = !this.performanceMode && this.flashlightOn;

    this.entity.root.visible = false;
    this.customizeKeyLight.intensity = 0;
    this.customizeRimLight.intensity = 0;
    this.playerModel.root.visible = !this.tutorialInLocker;
    this.playerModel.setFirstPersonMode(true);
    this.positionFirstPersonBody(camYaw, moving && !this.tutorialInLocker, sprinting);
    const tutSpeed = moving && !this.tutorialInLocker ? (this.crouching ? 1.85 : sprinting ? 4.8 : 3.05) : 0;
    this.playerModel.updateAnimation(
      dt,
      this.time,
      tutSpeed,
      this.crouching,
      this.flashlightOn,
      false,
    );
  }

  private updatePlayer(dt: number): void {
    // Smooth look interpolation for organic heavy bodycam feel
    const lookSmooth = 1 - Math.exp(-26 * dt);
    this.yaw = THREE.MathUtils.lerp(this.yaw, this.targetYaw, lookSmooth);
    this.pitch = THREE.MathUtils.lerp(this.pitch, this.targetPitch, lookSmooth);

    let moving = false;
    let sprinting = false;

    if (!this.activeLocker) {
      let fwd = this.virtualMoveY;
      let strafe = this.virtualMoveX;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;

      const moveLen = Math.sqrt(fwd * fwd + strafe * strafe);
      moving = moveLen > 0.08;
      const wantsSprint =
        (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualSprint) &&
        fwd > 0.25 &&
        !this.crouching;
      sprinting = wantsSprint && this.stamina > 0.08 && moving;

      if (sprinting) {
        this.stamina = Math.max(0, this.stamina - dt * 0.24);
      } else {
        this.stamina = Math.min(1, this.stamina + dt * (moving ? 0.14 : 0.22));
      }

      const speed = this.crouching ? 1.85 : sprinting ? 5.15 : 3.1;
      const throttle = Math.min(1, moveLen);

      _vecForward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      _vecRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      _vecMove.set(0, 0, 0);
      _vecMove.addScaledVector(_vecForward, fwd);
      _vecMove.addScaledVector(_vecRight, strafe);
      if (moving && _vecMove.lengthSq() > 0.001) {
        _vecMove.normalize().multiplyScalar(speed * throttle * dt);
        this.playerPos.add(_vecMove);
        resolveCircleAabbs(this.playerPos, 0.34, this.colliders);
      }

      // Noise draws the entity if sprinting nearby
      if (sprinting) {
        const dist = this.entityPos.distanceTo(this.playerPos);
        if (dist < 14) {
          this.lastKnownPlayer.copy(this.playerPos);
          if (this.entityAi === 'patrol') {
            this.entityAi = 'search';
            this.entityStateTimer = 7.0;
            this.entityPath = findGridPath(this.entityPos.x, this.entityPos.z, this.playerPos.x, this.playerPos.z);
          }
        }
      }
    }

    // Smooth crouch height & natural walking head-bob synced footsteps
    const targetEye = this.crouching ? 1.05 : 1.66;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 9, dt);

    const lookState = this.updateParanoidIdle(dt, moving && !this.activeLocker, Boolean(this.activeLocker));
    let bobY = 0;
    let bobX = 0;
    let bobFwd = 0;
    let pitchBob = 0;
    let rollBob = 0;
    if (moving && !this.activeLocker) {
      const bobSpeed = this.crouching ? 5.8 : sprinting ? 12.2 : 8.4;
      const bobAmp = this.crouching ? 0.028 : sprinting ? 0.072 : 0.048;
      this.bobTimer += dt * bobSpeed;
      const s = Math.sin(this.bobTimer);
      const c = Math.cos(this.bobTimer);
      bobY = Math.abs(s) * bobAmp - bobAmp * 0.42;
      bobX = Math.cos(this.bobTimer * 0.5) * bobAmp * 0.58;
      bobFwd = (sprinting ? 0.095 : this.crouching ? 0.042 : 0.058) + Math.abs(c) * 0.022;
      pitchBob = Math.sin(this.bobTimer) * (sprinting ? 0.018 : 0.01);
      rollBob = Math.cos(this.bobTimer * 0.5) * (sprinting ? 0.016 : 0.008);

      // Trigger footstep audio right at the trough of each stride
      if (this.prevBobSin >= 0 && s < 0) {
        this.audio.playFootstep(this.isInPuddle(this.playerPos.x, this.playerPos.z), sprinting, this.crouching);
      }
      this.prevBobSin = s;
    } else {
      // Anxious breathing & nervous stance shift when standing still
      const breathRate = 1.9 + this.threatSmooth * 2.4;
      const breath = Math.sin(this.time * breathRate);
      const sway = Math.sin(this.time * 0.8);
      bobY = breath * (0.014 + this.threatSmooth * 0.016);
      bobX = this.activeLocker ? 0 : sway * (0.018 + this.threatSmooth * 0.012);
      pitchBob = breath * (0.006 + this.threatSmooth * 0.008);
      rollBob = sway * 0.006;
    }
    this.camBobFwd = THREE.MathUtils.damp(this.camBobFwd, bobFwd, 8, dt);
    this.camPitchBob = THREE.MathUtils.damp(this.camPitchBob, pitchBob, 10, dt);

    // Dynamic FOV kick during sprinting or high terror
    const targetFov = sprinting ? 74 : this.activeLocker ? 62 : 68 + this.threatSmooth * 4.5;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }

    // Apply camera transform synced with stride & subtle paranoid glances
    const camYaw = this.yaw + lookState.yaw;
    const camPitch = THREE.MathUtils.clamp(this.pitch + lookState.pitch + this.camPitchBob, -1.25, 1.25);
    const camFwdX = -Math.sin(camYaw);
    const camFwdZ = -Math.cos(camYaw);
    const camRightX = Math.cos(camYaw);
    const camRightZ = -Math.sin(camYaw);

    this.camera.position.set(
      this.playerPos.x + camFwdX * this.camBobFwd + camRightX * bobX,
      this.eyeHeight + bobY,
      this.playerPos.z + camFwdZ * this.camBobFwd + camRightZ * bobX,
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(camPitch, camYaw, rollBob + lookState.roll);

    // Smoothly animate locker doors
    for (const l of this.lockers) {
      const targetOpen = l === this.activeLocker ? 0.0 : 0.0;
      l.openAmount = THREE.MathUtils.damp(l.openAmount, targetOpen, 7, dt);
      l.doorPivot.rotation.y = -l.openAmount * 1.45;
    }

    // Animate breaker levers & exit doors
    for (const b of this.breakers) {
      if (b.activated && b.progress < 1) {
        b.progress = Math.min(1, b.progress + dt * 5.2);
        b.leverPivot.rotation.x = THREE.MathUtils.lerp(0.85, -0.78, b.progress);
      }
    }
    if (this.exitDoor.unlocked && this.exitDoor.openProgress < 1) {
      this.exitDoor.openProgress = Math.min(1, this.exitDoor.openProgress + dt * 1.2);
      this.exitDoor.leftDoor.rotation.y = this.exitDoor.openProgress * 0.5;
      this.exitDoor.rightDoor.rotation.y = -this.exitDoor.openProgress * 0.5;
    }

    // Flashlight battery drain & weighted lag
    if (this.flashlightOn && this.battery > 0) {
      const drainMult = this.getActiveTrial().drainMultiplier * this.getActiveDifficulty().drainMult;
      this.battery = Math.max(0, this.battery - dt * 0.0085 * drainMult);
      if (this.battery <= 0) {
        this.flashlightOn = false;
        this.audio.playFlashlightClick(false);
        this.showStatus('Flashlight battery dead');
      }
    }

    this.flashRig.visible = true;
    const fLag = 1 - Math.exp(-13 * dt);
    this.flashYaw = THREE.MathUtils.lerp(this.flashYaw, camYaw, fLag);
    this.flashPitch = THREE.MathUtils.lerp(this.flashPitch, camPitch, fLag);

    this.flashRig.position.copy(this.camera.position);
    this.flashRig.rotation.order = 'YXZ';
    this.flashRig.rotation.set(this.flashPitch, this.flashYaw, 0);

    _vecForward.set(0, 0, -1).applyEuler(this.flashRig.rotation);
    this.flashTarget.position.copy(this.flashRig.position).addScaledVector(_vecForward, 10);

    // Subtle flashlight flicker when battery is low or entity is very close
    let beamMult = 1.0;
    if (this.battery < 0.22) {
      beamMult *= Math.random() < 0.14 ? 0.25 : 0.72;
    }
    if (this.threatSmooth > 0.55 && Math.random() < (this.threatSmooth - 0.5) * 0.22) {
      beamMult *= 0.2;
    }
    const power = this.flashlightOn ? beamMult : 0.0;
    this.flashSpot.intensity = 28 * power;
    this.flashFill.intensity = 6.2 * power;
    this.flashConeMesh.visible = !this.performanceMode && this.flashlightOn && power > 0.1;

    // Sync grounded first-person player body & customizable hands/rig/legs cleanly behind eye line
    this.customizeKeyLight.intensity = 0;
    this.customizeRimLight.intensity = 0;
    this.entity.root.visible = true;
    this.playerModel.root.visible = !this.activeLocker;
    this.playerModel.setFirstPersonMode(true);
    this.positionFirstPersonBody(camYaw, moving && !this.activeLocker, sprinting);
    this.localMoving = moving;
    this.localSprinting = sprinting;
    const moveSpd = moving ? (this.crouching ? 1.85 : sprinting ? 5.15 : 3.1) : 0;
    this.playerModel.updateAnimation(dt, this.time, moveSpd, this.crouching, this.flashlightOn, false);
  }

  private cancelParanoidLook(): void {
    this.manualLookCooldown = 0.75;
    this.idleStillTime = 0;
    this.paranoidPhase = 0;
    this.paranoidGoalYaw = 0;
    this.paranoidGoalPitch = 0;
    this.paranoidGoalRoll = 0;
    this.paranoidTimer = 3.2 + Math.random() * 3.8;
  }

  private updateParanoidIdle(
    dt: number,
    moving: boolean,
    blocked: boolean,
  ): { yaw: number; pitch: number; roll: number } {
    if (this.manualLookCooldown > 0) this.manualLookCooldown = Math.max(0, this.manualLookCooldown - dt);

    if (moving || blocked || this.manualLookCooldown > 0) {
      this.idleStillTime = 0;
      this.paranoidPhase = 0;
      this.paranoidGoalYaw = 0;
      this.paranoidGoalPitch = 0;
      this.paranoidGoalRoll = 0;
    } else {
      this.idleStillTime += dt;
      if (this.idleStillTime > 1.0) {
        if (this.paranoidPhase === 0) {
          this.paranoidTimer -= dt;
          if (this.paranoidTimer <= 0) {
            this.paranoidDir = Math.random() < 0.5 ? -1 : 1;
            this.paranoidPhase = 1;
            this.paranoidHold = 0.44 + Math.random() * 0.34;
            const amp = 0.34 + Math.random() * 0.22;
            this.paranoidGoalYaw = this.paranoidDir * amp;
            this.paranoidGoalPitch = (Math.random() - 0.45) * 0.14;
            this.paranoidGoalRoll = this.paranoidDir * -0.028;
          }
        } else if (this.paranoidPhase === 1) {
          this.paranoidHold -= dt;
          if (this.paranoidHold <= 0) {
            if (Math.random() < 0.52) {
              // Fast paranoid double-check across the opposite side
              this.paranoidDir *= -1;
              this.paranoidPhase = 2;
              this.paranoidHold = 0.38 + Math.random() * 0.32;
              const amp = 0.36 + Math.random() * 0.22;
              this.paranoidGoalYaw = this.paranoidDir * amp;
              this.paranoidGoalPitch = (Math.random() - 0.42) * 0.12;
              this.paranoidGoalRoll = this.paranoidDir * -0.03;
            } else {
              this.paranoidPhase = 0;
              this.paranoidGoalYaw = 0;
              this.paranoidGoalPitch = 0;
              this.paranoidGoalRoll = 0;
              this.paranoidTimer = 3.8 + Math.random() * 4.2;
            }
          }
        } else {
          this.paranoidHold -= dt;
          if (this.paranoidHold <= 0) {
            this.paranoidPhase = 0;
            this.paranoidGoalYaw = 0;
            this.paranoidGoalPitch = 0;
            this.paranoidGoalRoll = 0;
            this.paranoidTimer = 4.2 + Math.random() * 4.5;
          }
        }
      }
    }

    // Fast whip-snap during paranoid glance; clean quick settle on return/cancel
    const rate = this.paranoidPhase > 0 ? 15.5 : 10.5;
    const damp = 1 - Math.exp(-rate * dt);
    this.paranoidYaw += (this.paranoidGoalYaw - this.paranoidYaw) * damp;
    this.paranoidPitch += (this.paranoidGoalPitch - this.paranoidPitch) * damp;
    this.paranoidRoll += (this.paranoidGoalRoll - this.paranoidRoll) * damp;
    return {
      yaw: this.paranoidYaw,
      pitch: this.paranoidPitch,
      roll: this.paranoidRoll,
    };
  }

  /**
   * Seats the grounded Reagent torso/legs cleanly behind the camera eye line
   * so looking down shows chest rig, arms, legs, and boots without ever clipping inside the mesh.
   */
  private positionFirstPersonBody(camYaw: number, moving: boolean, sprinting: boolean): void {
    const lookDownExtra = Math.max(0, -this.pitch) * 0.14;
    const backDist =
      0.32 +
      (moving ? 0.04 : 0) +
      (sprinting ? 0.04 : 0) +
      (this.crouching ? 0.08 : 0) +
      lookDownExtra;
    const backX = Math.sin(camYaw) * backDist;
    const backZ = Math.cos(camYaw) * backDist;
    this.playerModel.root.position.set(
      this.camera.position.x + backX,
      0,
      this.camera.position.z + backZ,
    );
    this.playerModel.root.rotation.y = camYaw + Math.PI;
  }

  private updateEntityAI(dt: number): void {
    this.spottedCooldown = Math.max(0, this.spottedCooldown - dt);
    const distToPlayer = this.entityPos.distanceTo(this.playerPos);

    const trial = this.getActiveTrial();
    const diff = this.getActiveDifficulty();
    const sightMult = trial.entitySightMultiplier * diff.sightMult;
    const speedMult = trial.entitySpeedMultiplier * diff.speedMult;

    // Check line of sight to player
    const los = !this.activeLocker && distToPlayer < (this.flashlightOn ? 19 : 11) * sightMult && hasLineOfSight(
      this.entityPos.x,
      this.entityPos.z,
      this.playerPos.x,
      this.playerPos.z,
    );

    // Is player shining beam near entity?
    let beamOnEntity = false;
    if (los && this.flashlightOn && distToPlayer < 17 * sightMult) {
      this.camera.getWorldDirection(_vecForward);
      _vecB.subVectors(this.entityPos, this.camera.position).normalize();
      if (_vecB.dot(_vecForward) > 0.86) beamOnEntity = true;
    }

    // Difficulty scales with breakers restored
    const aggr = this.breakersOn; // 0, 1, 2, 3

    if (los) {
      this.lastKnownPlayer.copy(this.playerPos);
      if (this.entityAi === 'patrol' || this.entityAi === 'search') {
        if (distToPlayer > 7.5 && beamOnEntity) {
          // Chilling creepy freeze-stare before charging!
          this.entityAi = 'stare';
          this.entityStateTimer = 1.15;
          if (this.spottedCooldown <= 0) {
            this.audio.playSpotStinger();
            this.spottedCooldown = 8.0;
          }
        } else {
          this.entityAi = 'chase';
          if (this.spottedCooldown <= 0) {
            this.audio.playSpotStinger();
            this.spottedCooldown = 8.0;
          }
        }
      } else if (this.entityAi === 'stare') {
        this.entityStateTimer -= dt;
        if (this.entityStateTimer <= 0 || distToPlayer < 6.5) {
          this.entityAi = 'chase';
        }
      }
    } else if (this.entityAi === 'chase') {
      // Lost sight: keep searching last known point
      this.entityAi = 'search';
      this.entityStateTimer = 6.5;
      this.entityPath = findGridPath(this.entityPos.x, this.entityPos.z, this.lastKnownPlayer.x, this.lastKnownPlayer.z);
    }

    let animState: EntityAnimState = 'patrol';
    let speed = (1.9 + aggr * 0.35) * speedMult;

    if (this.entityAi === 'stare') {
      animState = 'stare';
      speed = 0;
      const targetYaw = Math.atan2(this.playerPos.x - this.entityPos.x, this.playerPos.z - this.entityPos.z);
      this.entityYaw = THREE.MathUtils.lerp(this.entityYaw, targetYaw, dt * 8);
    } else if (this.entityAi === 'chase') {
      animState = 'chase';
      speed = (3.35 + aggr * 0.34) * speedMult;
      this.entityPathTimer -= dt;
      if (this.entityPathTimer <= 0 || this.entityPath.length === 0) {
        this.entityPathTimer = 0.45;
        this.entityPath = findGridPath(this.entityPos.x, this.entityPos.z, this.playerPos.x, this.playerPos.z);
      }
    } else if (this.entityAi === 'search') {
      animState = 'patrol';
      speed = (2.4 + aggr * 0.25) * speedMult;
      this.entityStateTimer -= dt;
      if (this.entityStateTimer <= 0 || (this.entityPath.length === 0 && this.entityPos.distanceTo(this.lastKnownPlayer) < 1.5)) {
        this.entityAi = 'patrol';
        this.entityPath = [];
      }
    } else {
      // Patrol waypoints
      this.entityPathTimer -= dt;
      if (this.entityPath.length === 0 && this.entityPathTimer <= 0) {
        this.patrolIndex = (this.patrolIndex + 1 + Math.floor(Math.random() * 2)) % ENTITY_PATROL_CELLS.length;
        const wp = ENTITY_PATROL_CELLS[this.patrolIndex];
        const worldWp = cellToWorld(wp.col, wp.row);
        this.entityPath = findGridPath(this.entityPos.x, this.entityPos.z, worldWp.x, worldWp.z);
        this.entityPathTimer = 1.2;
      }
    }

    // Follow BFS path smoothly
    if (speed > 0 && this.entityPath.length > 0) {
      const next = this.entityPath[0];
      const dx = next.x - this.entityPos.x;
      const dz = next.z - this.entityPos.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d < 0.45) {
        this.entityPath.shift();
      } else {
        const vx = dx / d;
        const vz = dz / d;
        this.entityPos.x += vx * speed * dt;
        this.entityPos.z += vz * speed * dt;
        const targetYaw = Math.atan2(vx, vz);
        let diff = targetYaw - this.entityYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.entityYaw += diff * Math.min(1, dt * 6.5);
      }

      // Spatialized dragging footsteps
      this.entityStepTimer -= dt * (this.entityAi === 'chase' ? 2.1 : 1.0);
      if (this.entityStepTimer <= 0) {
        this.entityStepTimer = 0.62;
        // Compute stereo pan relative to player facing direction
        _vecA.subVectors(this.entityPos, this.playerPos).normalize();
        _vecRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
        const pan = _vecA.dot(_vecRight);
        this.audio.playEntityStep(distToPlayer, pan);
      }
    }

    this.entity.root.position.copy(this.entityPos);
    this.entity.root.rotation.y = this.entityYaw;
    this.entity.updateAnimation(dt, this.time, animState, speed / 3.2);

    // Threat intensity for audio heartbeat + vignette + grain
    const rawThreat = Math.max(0, 1 - distToPlayer / 18) * (this.entityAi === 'chase' ? 1.2 : 0.78);
    this.threatSmooth = THREE.MathUtils.damp(this.threatSmooth, Math.min(1, rawThreat), 3.4, dt);

    // Caught check!
    if (!this.activeLocker && distToPlayer < 1.28 && hasLineOfSight(this.entityPos.x, this.entityPos.z, this.playerPos.x, this.playerPos.z)) {
      this.triggerJumpscare();
    }
  }

  private triggerJumpscare(): void {
    this.phase = 'jumpscare';
    this.jumpscareTimer = 1.45;
    this.caughtCount += 1;
    this.exitPointerLock();
    this.audio.playJumpscare();

    // Place entity right in front of player's face
    _vecForward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.entityPos.copy(this.playerPos).addScaledVector(_vecForward, 0.92);
    this.entity.root.position.copy(this.entityPos);
    this.entity.root.rotation.y = Math.atan2(this.playerPos.x - this.entityPos.x, this.playerPos.z - this.entityPos.z);
    this.flashRig.visible = true;
    this.onCaughtLocal?.();
    this.emitHud();
  }

  private updateJumpscare(dt: number): void {
    this.jumpscareTimer -= dt;
    // Violent camera shake & strobe beam
    const shake = 0.08 + Math.random() * 0.06;
    this.camera.position.set(
      this.playerPos.x + (Math.random() - 0.5) * shake,
      this.eyeHeight + 0.14 + (Math.random() - 0.5) * shake,
      this.playerPos.z + (Math.random() - 0.5) * shake,
    );
    this.camera.lookAt(this.entityPos.x, 1.98, this.entityPos.z);
    this.flashSpot.intensity = Math.random() > 0.35 ? 36 : 4;
    this.flashRig.position.copy(this.camera.position);
    this.flashTarget.position.set(this.entityPos.x, 1.9, this.entityPos.z);
    this.flashRig.lookAt(this.entityPos.x, 1.95, this.entityPos.z);
    this.entity.updateAnimation(dt, this.time, 'jumpscare', 1);
    this.threatSmooth = 1.0;

    if (this.jumpscareTimer <= 0) {
      this.phase = 'dead';
      this.emitHud();
    }
  }

  private updateEnvironmentEffects(dt: number): number {
    let flickerEnergy = 0;

    // Flickering overhead fluorescent tubes & emergency lamps
    for (const f of this.fixtures) {
      if (f.type === 'emergency') {
        const pulse = 0.8 + Math.sin(this.time * 2.1 + f.phase) * 0.2;
        f.light.intensity = f.baseIntensity * pulse;
        f.tubeMat.emissiveIntensity = 1.4 + pulse * 0.8;
      } else {
        const wave =
          Math.sin(this.time * 13.7 + f.phase) *
          Math.sin(this.time * 4.3 + f.phase * 1.7) *
          Math.sin(this.time * 31.1 + f.phase);
        const dropOut = wave > 0.62 - f.flicker * 0.16 ? 0.18 : 1.0;
        const target = f.baseIntensity * dropOut * (this.breakersOn > 0 ? 1.0 + this.breakersOn * 0.08 : 1.0);
        f.light.intensity = THREE.MathUtils.lerp(f.light.intensity, target, dt * 18);
        f.tubeMat.emissiveIntensity = f.light.intensity / f.baseIntensity * 2.1;
        if (dropOut < 0.5) flickerEnergy += 0.35;
      }
    }

    // Gentle upward/sideways drifting dust motes
    const posAttr = this.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      let y = posAttr.getY(i) + dt * 0.045;
      let x = posAttr.getX(i) + Math.sin(this.time * 0.4 + i) * dt * 0.015;
      if (y > WALL_HEIGHT - 0.15) y = 0.25;
      if (x > 22) x = -22;
      posAttr.setXY(i, x, y);
    }
    posAttr.needsUpdate = true;

    // Dripping ceiling water & expanding puddle ripples
    for (const wd of this.waterDrops) {
      if (wd.delay > 0) {
        wd.delay -= dt;
        wd.drop.visible = false;
      } else {
        wd.drop.visible = true;
        wd.vy -= 9.8 * dt;
        wd.y += wd.vy * dt;
        if (wd.y <= 0.02) {
          wd.y = WALL_HEIGHT - 0.28;
          wd.vy = 0;
          wd.delay = 1.4 + Math.random() * 2.8;
          wd.rippleAge = 0;
        }
        wd.drop.position.set(wd.x, wd.y, wd.z);
      }

      if (wd.rippleAge < 1.2) {
        wd.rippleAge += dt;
        const t = wd.rippleAge / 1.2;
        const sc = 0.8 + t * 5.2;
        wd.ripple.scale.set(sc, 1, sc);
        (wd.ripple.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.35;
      } else {
        (wd.ripple.material as THREE.MeshBasicMaterial).opacity = 0;
      }
    }

    // Camera mode lighting adjustments
    const inRoomView =
      this.phase === 'waking' ||
      this.phase === 'room' ||
      this.phase === 'lobby' ||
      this.phase === 'tutorial' ||
      (this.phase === 'customize' && this.inSleepRoomStage);
    const nv = this.phase === 'playing' && this.settings.cameraMode === 'nightvision';
    const trialLight = this.phase === 'playing' ? this.getActiveTrial().lightMultiplier : 1.0;
    const baseHemi = (this.performanceMode ? 0.52 : 0.34) * trialLight;
    this.nvFillLight.intensity = nv ? (this.performanceMode ? 20 : 14) : 0;
    this.hemiLight.intensity = inRoomView
      ? 0.55
      : nv
        ? this.performanceMode
          ? 1.55
          : 1.15
        : baseHemi;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density =
        this.phase === 'tutorial'
          ? 0.026
          : inRoomView
            ? 0.018
            : nv
              ? 0.05
              : this.performanceMode
                ? 0.072
                : 0.088;
    }

    if (this.postPass) {
      this.postPass.uniforms.uTime.value = this.time;
      this.postPass.uniforms.uNightVision.value = THREE.MathUtils.damp(
        this.postPass.uniforms.uNightVision.value,
        nv ? 1.0 : 0.0,
        9,
        dt,
      );
      this.postPass.uniforms.uDistortion.value =
        this.phase === 'playing' && this.settings.cameraMode === 'bodycam' ? 0.095 : 0.0;
      this.postPass.uniforms.uGrain.value = inRoomView
        ? 0.024
        : (this.settings.cameraMode === 'cinema' ? 0.028 : 0.058) + this.threatSmooth * 0.055;
      this.postPass.uniforms.uAberration.value = inRoomView
        ? 0.0006
        : (this.settings.cameraMode === 'cinema' ? 0.0008 : 0.0018) + this.threatSmooth * 0.0045;
      this.postPass.uniforms.uVignette.value = inRoomView
        ? 0.52
        : 0.85 + this.threatSmooth * 0.45;
      this.postPass.uniforms.uThreat.value = inRoomView ? 0 : this.threatSmooth;
    }

    this.sleepRoom.update(this.time, dt);
    this.tutorialRoom.update(
      this.time,
      dt,
      this.tutorialBreaker,
      this.tutorialBreaker && this.tutorialLockerTested,
      this.tutorialLockerOpen,
    );

    return Math.min(1, flickerEnergy);
  }

  private buildHudSnapshot(noteId?: string | null): HudState {
    const interact =
      this.phase === 'playing' || this.phase === 'room' || this.phase === 'tutorial'
        ? this.getActiveInteractable()
        : null;
    const tut = this.phase === 'tutorial' ? this.getTutorialProgress() : null;
    const activeNote =
      this.phase === 'note' && noteId ? (NOTE_DOCUMENTS[noteId] ?? null) : null;
    return {
      phase: this.phase,
      breakersOn: this.breakersOn,
      totalBreakers: this.getActiveTrial().requiredBreakers,
      battery: this.battery,
      stamina: this.stamina,
      flashlightOn: this.flashlightOn,
      nightVisionOn: this.phase === 'playing' && this.settings.cameraMode === 'nightvision',
      crouching: this.crouching,
      hiding: this.activeLocker !== null || this.tutorialInLocker,
      threatLevel: this.threatSmooth,
      promptKey: interact ? interact.key : null,
      promptLabel: interact ? interact.label : null,
      activeNote,
      elapsedSeconds: this.elapsedSeconds,
      pointerLocked: this.pointerLocked,
      statusMessage: this.statusMessage,
      batteriesCollected: this.batteriesCollected,
      notesRead: this.notesRead,
      totalNotes: this.notes.length,
      caughtCount: this.caughtCount,
      bestEscapeSeconds: this.bestEscapeSeconds,
      performanceMode: this.performanceMode,
      activeTrialId: this.activeTrialId,
      activeDifficulty: this.activeDifficulty,
      wakeBlink: this.wakeBlink,
      tutorialStep: tut ? tut.step : 0,
      tutorialTotal: 7,
      tutorialLabel: tut ? tut.label : null,
    };
  }

  private emitHud(): void {
    this.onHudUpdate(this.buildHudSnapshot(null));
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private loop = (timestamp = performance.now()): void => {
    if (this.disposed) return;

    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const dt = Math.min(0.08, Math.max(0.001, rawDt));
    this.time += dt;

    if (this.statusTimer > 0) {
      this.statusTimer -= dt;
      if (this.statusTimer <= 0) {
        this.statusMessage = null;
      }
    }

    if (this.phase === 'title' || this.phase === 'onboarding') {
      this.updateTitleCamera(dt);
    } else if (this.phase === 'tutorial') {
      this.updateTutorialPlayer(dt);
    } else if (this.phase === 'waking') {
      this.updateWaking(dt);
    } else if (this.phase === 'room') {
      this.updateRoomPlayer(dt);
    } else if (this.phase === 'lobby') {
      this.updateLobbyCamera(dt);
    } else if (this.phase === 'customize') {
      this.updateCustomizeCamera(dt);
    } else if (this.phase === 'playing') {
      this.elapsedSeconds += dt;
      this.updatePlayer(dt);
      this.updateEntityAI(dt);
    } else if (this.phase === 'jumpscare') {
      this.updateJumpscare(dt);
    }

    const flickerEnergy = this.updateEnvironmentEffects(dt);
    this.updateRemotePlayers(dt);
    if (
      this.phase === 'room' ||
      this.phase === 'lobby' ||
      this.phase === 'playing' ||
      this.phase === 'waking'
    ) {
      this.onLocalStateTick?.({
        x: this.playerPos.x,
        y: 0,
        z: this.playerPos.z,
        yaw: this.yaw,
        crouching: this.crouching,
        sprinting: this.localSprinting,
        moving: this.localMoving && (this.phase === 'room' || this.phase === 'playing'),
        flashlightOn: this.phase === 'playing' && this.flashlightOn,
        location: this.phase === 'playing' ? 'trial' : 'room',
      });
    }
    this.audio.updateAmbience(dt, this.threatSmooth, flickerEnergy, this.phase === 'playing');

    if (!this.contextLost) {
      if (this.composer && !this.performanceMode) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    }

    // Throttle React HUD updates smoothly (~10 Hz for playing/room/tutorial, ~30 Hz for smooth waking eyelids)
    this.hudEmitAccum += dt;
    const emitInterval = this.phase === 'waking' ? 0.033 : 0.1;
    if (
      this.hudEmitAccum >= emitInterval &&
      (this.phase === 'playing' ||
        this.phase === 'room' ||
        this.phase === 'waking' ||
        this.phase === 'tutorial')
    ) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.loop(performance.now()));
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.unbindEvents();
    this.exitPointerLock();
    this.audio.dispose();
    this.entity.dispose();
    this.sleepRoom.dispose();
    this.tutorialRoom.dispose();
    this.playerModel.dispose();
    for (const rp of this.remotePlayers.values()) {
      this.scene.remove(rp.rig.root);
      rp.rig.dispose();
      rp.nameTex.dispose();
      rp.nameMat.dispose();
    }
    this.remotePlayers.clear();
    this.tex.dispose();
    for (const g of this.extraGeos) g.dispose();
    for (const m of this.extraMats) m.dispose();
    Object.values(this.sharedMats).forEach((m) => m.dispose());
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

export { INITIAL_HUD_STATE };
