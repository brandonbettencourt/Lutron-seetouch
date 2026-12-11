import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  getDeviceSpec,
  isSeeTouchSpec,
  type KeypadConfiguration,
} from '../data/configurations';
import {
  getFinishById,
  WALL_PRESETS,
  type LutronFinish,
} from '../data/colors';
import {
  ARCHITECTURAL_DIMS,
  DESIGNER_DIMS,
  KEYPAD_BAY,
  MAESTRO_BAY,
  SUNNATA_BAY,
  createBezelFillerBarGeometry,
  createBezelInsertGeometry,
  createFassTabGeometry,
  createLedLensGeometry,
  createMaestroFrameGeometry,
  createMaestroLedPipGeometry,
  createMaestroRockerGeometry,
  createMaestroTapPaddleGeometry,
  createMetalBackTrimGeometry,
  createSeeTouchButtonGeometry,
  createSubplateGeometry,
  createSunnataFrameGeometry,
  createSunnataLightBarSegmentGeometry,
  createSunnataPaddleGeometry,
  createWallplateGeometry,
  getGangCenterX,
} from './GeometryBuilder';
import {
  createBrushedMetalTextures,
  createButtonEngravingTextures,
  createMaestroRockerTextures,
  createPolymerMicroGrainTexture,
  createRaiseLowerTextures,
  createStudioEnvironment,
  createWallTextures,
  drawSunnataLightBarCanvases,
} from './TextureFactory';
import {
  formatEngravingText,
  type CameraPresetId,
  type GangCount,
  type GangSlotState,
  type MockupState,
  type WallpaperState,
} from '../types';

const WALL_WIDTH_MM = 1140;
const WALL_HEIGHT_MM = 900;

interface SeeTouchButtonHandle {
  gangIndex: number;
  kind: 'main' | 'raise' | 'lower';
  index: number;
  group: THREE.Group;
  buttonMesh: THREE.Mesh;
  buttonMaterial: THREE.MeshPhysicalMaterial;
  ledMesh?: THREE.Mesh;
  ledMaterial?: THREE.MeshPhysicalMaterial;
  pressProgress: number;
  pressTarget: number;
  releaseTimer: number;
  widthMm: number;
  heightMm: number;
}

interface SunnataDeviceHandle {
  gangIndex: number;
  controlKind: 'dimmer' | 'switch' | 'fan';
  paddleGroup: THREE.Group;
  paddleMesh: THREE.Mesh;
  lightBarMesh: THREE.Mesh;
  lightBarMaterial: THREE.MeshPhysicalMaterial;
  lightBarAlbedoCanvas: HTMLCanvasElement;
  lightBarEmissiveCanvas: HTMLCanvasElement;
  lightBarAlbedoTex: THREE.CanvasTexture;
  lightBarEmissiveTex: THREE.CanvasTexture;
  lastLightBarKey: string;
  tiltCurrent: number;
  tiltTarget: number;
  tapImpulse: number;
}

interface MaestroDeviceHandle {
  gangIndex: number;
  controlKind: 'dimmer' | 'switch' | 'fan';
  tapGroup: THREE.Group;
  tapMesh: THREE.Mesh;
  tapProgress: number;
  tapTarget: number;
  tapReleaseTimer: number;
  rockerGroup?: THREE.Group;
  rockerMesh?: THREE.Mesh;
  rockerTilt: number;
  rockerTiltTarget: number;
  rockerReleaseTimer: number;
  ledMaterials: THREE.MeshPhysicalMaterial[];
}

interface CameraGoal {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

const GANG_CAMERA_SCALE: Record<GangCount, number> = {
  1: 1.0,
  2: 1.24,
  3: 1.52,
  4: 1.82,
};

function getCameraPresetPose(
  preset: CameraPresetId,
  gangCount: GangCount,
  selectedGangIndex: number
): { pos: [number, number, number]; target: [number, number, number] } {
  const s = GANG_CAMERA_SCALE[gangCount];
  if (preset === 'macro') {
    const focusX = getGangCenterX(
      Math.min(selectedGangIndex, gangCount - 1),
      gangCount
    );
    return {
      pos: [focusX - 42, 14, 98],
      target: [focusX - 1, 2, 8],
    };
  }
  if (preset === 'front') {
    return {
      pos: [0, 0, Math.round(236 * s)],
      target: [0, 0, 5],
    };
  }
  if (preset === 'side') {
    return {
      pos: [Math.round(-164 * s), -6, Math.round(74 * s)],
      target: [0, 0, 7],
    };
  }
  // hero (3/4 architectural angle)
  return {
    pos: [Math.round(-92 * s), Math.round(22 * Math.sqrt(s)), Math.round(212 * s)],
    target: [0, -1, 5],
  };
}

export interface SceneCallbacks {
  onSelectGang: (gangIndex: number) => void;
  onSeeTouchButtonClick: (gangIndex: number, btnIndex: number) => void;
  onSeeTouchRaiseLower: (gangIndex: number, direction: 'up' | 'down') => void;
  onToggleDevicePower: (gangIndex: number) => void;
  onChangeDeviceLevel: (gangIndex: number, level: number) => void;
  onStepDeviceLevel: (gangIndex: number, direction: 'up' | 'down') => void;
}

export class SeeTouchScene {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private studioEnv: THREE.Texture;
  private satinGrainTex: THREE.CanvasTexture;
  private matteGrainTex: THREE.CanvasTexture;
  private brushedMetalTex: {
    bumpMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
  };
  private antiqueMetalTex: {
    bumpMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
  };

  private wallMesh: THREE.Mesh;
  private wallMaterial: THREE.MeshStandardMaterial;
  private wallTextures: {
    map: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
  } | null = null;
  private wallpaperTexture: THREE.Texture | null = null;
  private loadedWallpaperUrl: string | null = null;
  private wallpaperLoadToken = 0;

  private keypadRoot: THREE.Group;
  private seeTouchButtons: SeeTouchButtonHandle[] = [];
  private sunnataHandles: SunnataDeviceHandle[] = [];
  private maestroHandles: MaestroDeviceHandle[] = [];

  // Lighting rig
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private greenSpillLight: THREE.PointLight;
  private whiteSpillLight: THREE.PointLight;

  // Animation & interaction
  private rafId: number | null = null;
  private lastFrameMs = performance.now();
  private needsRender = true;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDownPos = new THREE.Vector2();
  private cameraGoal: CameraGoal | null = null;
  private currentCameraPreset: CameraPresetId = 'hero';
  private lastGangCount: GangCount = 1;
  private lastSelectedGangIndex = 0;

  // Cached state keys to avoid redundant rebuilds
  private lastStructureKey = '';
  private lastEngravingKey = '';
  private lastWallKey = '';

  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialState: MockupState,
    callbacks: SceneCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.lastGangCount = initialState.gangCount;
    this.lastSelectedGangIndex = initialState.selectedGangIndex;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(
      container.clientWidth || 800,
      container.clientHeight || 600
    );
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x131519);

    this.studioEnv = createStudioEnvironment(this.renderer);
    this.scene.environment = this.studioEnv;

    this.satinGrainTex = createPolymerMicroGrainTexture(0.85);
    this.matteGrainTex = createPolymerMicroGrainTexture(1.35);
    this.brushedMetalTex = createBrushedMetalTextures('vertical', 1.0);
    this.antiqueMetalTex = createBrushedMetalTextures('vertical', 0.65);

    const aspect =
      (container.clientWidth || 800) / (container.clientHeight || 600);
    this.camera = new THREE.PerspectiveCamera(34, aspect, 1, 1800);
    const initialPose = getCameraPresetPose(
      'hero',
      initialState.gangCount,
      initialState.selectedGangIndex
    );
    this.camera.position.set(...initialPose.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...initialPose.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.enablePan = true;
    this.controls.minDistance = 58;
    this.controls.maxDistance = 520;
    this.controls.minPolarAngle = Math.PI * 0.14;
    this.controls.maxPolarAngle = Math.PI * 0.86;
    this.controls.minAzimuthAngle = -Math.PI * 0.48;
    this.controls.maxAzimuthAngle = Math.PI * 0.48;
    this.controls.addEventListener('start', () => {
      this.cameraGoal = null;
      this.needsRender = true;
    });
    this.controls.addEventListener('change', () => {
      this.needsRender = true;
    });

    // Studio lighting rig
    this.hemiLight = new THREE.HemisphereLight(0xf6f7fa, 0x3b3835, 0.52);
    this.scene.add(this.hemiLight);

    // Main architectural key light with wide frustum to frame up to 4-gang plates cleanly
    this.keyLight = new THREE.DirectionalLight(0xfffaf2, 2.15);
    this.keyLight.position.set(-105, 130, 185);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 40;
    this.keyLight.shadow.camera.far = 500;
    this.keyLight.shadow.camera.left = -185;
    this.keyLight.shadow.camera.right = 185;
    this.keyLight.shadow.camera.top = 135;
    this.keyLight.shadow.camera.bottom = -135;
    this.keyLight.shadow.bias = -0.00025;
    this.keyLight.shadow.normalBias = 0.09;
    this.keyLight.shadow.radius = 2.6;
    this.scene.add(this.keyLight);

    // Cool architectural window fill (right)
    this.fillLight = new THREE.DirectionalLight(0xdce8fa, 0.72);
    this.fillLight.position.set(135, 38, 135);
    this.scene.add(this.fillLight);

    // Low warm edge-definition rim light
    this.rimLight = new THREE.DirectionalLight(0xffe6cc, 0.5);
    this.rimLight.position.set(-60, -110, 100);
    this.scene.add(this.rimLight);

    // Subtle Lutron emerald backlight ambient bounce in dark rooms (seeTouch & Maestro)
    this.greenSpillLight = new THREE.PointLight(0x3cff78, 0, 120, 1.8);
    this.greenSpillLight.position.set(0, 0, 26);
    this.scene.add(this.greenSpillLight);

    // Subtle crisp white LED spill in dark rooms (Sunnata touch light bar)
    this.whiteSpillLight = new THREE.PointLight(0xeef4ff, 0, 115, 1.8);
    this.whiteSpillLight.position.set(4, 0, 26);
    this.scene.add(this.whiteSpillLight);

    // Architectural wall backdrop plane sized for up to 4-gang wide framing
    this.wallMaterial = new THREE.MeshStandardMaterial({
      color: 0xe5e2da,
      roughness: 0.88,
      metalness: 0.0,
    });
    const wallGeom = new THREE.PlaneGeometry(WALL_WIDTH_MM, WALL_HEIGHT_MM);
    this.wallMesh = new THREE.Mesh(wallGeom, this.wallMaterial);
    this.wallMesh.position.set(0, 0, 0);
    this.wallMesh.receiveShadow = true;
    this.scene.add(this.wallMesh);

    this.keypadRoot = new THREE.Group();
    this.scene.add(this.keypadRoot);

    this.updateState(initialState);

    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  public updateState(state: MockupState): void {
    const finish = getFinishById(state.finishId);
    const activeGangs = state.gangs.slice(0, state.gangCount);

    const structureKey = [
      state.style,
      state.gangCount,
      state.finishId,
      activeGangs.map((g) => g.deviceCode).join(','),
    ].join('|');

    const engravingKey = [
      structureKey,
      activeGangs.map((g) => g.labels.join('\u0001')).join('\u0002'),
      state.textAlignment,
      state.textCasing,
    ].join('|');

    const wallKey = state.wallpaper.imageUrl
      ? `wp|${state.wallpaper.imageUrl}|${state.wallpaper.repeatWidthInches}|${state.wallpaper.repeatMode}|${state.wallpaper.naturalAspect}`
      : `preset|${state.wallPresetId}|${state.wallColor}`;

    if (wallKey !== this.lastWallKey) {
      if (state.wallpaper.imageUrl) {
        this.updateWallpaper(state.wallpaper);
      } else {
        this.clearWallpaperTexture();
        this.updateWall(state.wallPresetId, state.wallColor);
      }
      this.lastWallKey = wallKey;
    }

    if (structureKey !== this.lastStructureKey) {
      this.rebuildAssembly(state, finish);
      this.lastStructureKey = structureKey;
      this.lastEngravingKey = engravingKey;
    } else if (engravingKey !== this.lastEngravingKey) {
      this.refreshEngravingTextures(state, finish);
      this.lastEngravingKey = engravingKey;
    }

    // Smoothly re-frame camera whenever gangCount changes (or selectedGang changes in Macro view)
    if (
      state.gangCount !== this.lastGangCount ||
      (this.currentCameraPreset === 'macro' &&
        state.selectedGangIndex !== this.lastSelectedGangIndex)
    ) {
      this.lastGangCount = state.gangCount;
      this.lastSelectedGangIndex = state.selectedGangIndex;
      this.setCameraPreset(
        this.currentCameraPreset,
        state.gangCount,
        state.selectedGangIndex
      );
    } else {
      this.lastSelectedGangIndex = state.selectedGangIndex;
    }

    this.updateLightingAndLeds(state, finish);
    this.needsRender = true;
  }

  public setCameraPreset(
    preset: CameraPresetId,
    gangCount: GangCount = this.lastGangCount,
    selectedGangIndex: number = this.lastSelectedGangIndex
  ): void {
    this.currentCameraPreset = preset;
    const pose = getCameraPresetPose(preset, gangCount, selectedGangIndex);
    this.cameraGoal = {
      position: new THREE.Vector3(...pose.pos),
      target: new THREE.Vector3(...pose.target),
    };
    this.needsRender = true;
  }

  public triggerButtonPressAnimation(
    gangIndex: number,
    kind: 'main' | 'raise' | 'lower',
    index: number = 0
  ): void {
    const handle = this.seeTouchButtons.find(
      (b) =>
        b.gangIndex === gangIndex &&
        b.kind === kind &&
        (kind !== 'main' || b.index === index)
    );
    if (handle) {
      handle.pressTarget = 1;
      handle.releaseTimer = 0.14;
      this.needsRender = true;
    }
  }

  public triggerDeviceTapAnimation(gangIndex: number): void {
    const sunnata = this.sunnataHandles.find((h) => h.gangIndex === gangIndex);
    if (sunnata) {
      sunnata.tapImpulse = 1;
      this.needsRender = true;
      return;
    }
    const maestro = this.maestroHandles.find((h) => h.gangIndex === gangIndex);
    if (maestro) {
      maestro.tapTarget = 1;
      maestro.tapReleaseTimer = 0.13;
      this.needsRender = true;
    }
  }

  public exportSnapshotPng(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png', 1.0);
  }

  private clearWallpaperTexture(): void {
    this.wallpaperLoadToken++;
    if (this.wallpaperTexture) {
      this.wallpaperTexture.dispose();
      this.wallpaperTexture = null;
    }
    this.loadedWallpaperUrl = null;
  }

  private applyWallpaperTransform(
    tex: THREE.Texture,
    wallpaper: WallpaperState
  ): void {
    const wrap =
      wallpaper.repeatMode === 'mirror'
        ? THREE.MirroredRepeatWrapping
        : THREE.RepeatWrapping;
    tex.wrapS = wrap;
    tex.wrapT = wrap;

    // Exact physical scaling against the 1140 × 900 mm wall backdrop
    const repeatWidthMm = Math.max(25.4, wallpaper.repeatWidthInches * 25.4);
    const aspect = wallpaper.naturalAspect > 0 ? wallpaper.naturalAspect : 1;
    const repeatHeightMm = repeatWidthMm / aspect;
    const repeatX = WALL_WIDTH_MM / repeatWidthMm;
    const repeatY = WALL_HEIGHT_MM / repeatHeightMm;

    tex.repeat.set(repeatX, repeatY);
    tex.offset.set(0.5 - repeatX / 2, 0.5 - repeatY / 2);
    tex.needsUpdate = true;
  }

  private updateWallpaper(wallpaper: WallpaperState): void {
    const url = wallpaper.imageUrl;
    if (!url) return;

    if (this.wallpaperTexture && this.loadedWallpaperUrl === url) {
      this.applyWallpaperTransform(this.wallpaperTexture, wallpaper);
      this.wallMaterial.map = this.wallpaperTexture;
      this.wallMaterial.bumpMap = this.matteGrainTex;
      this.wallMaterial.bumpScale = 0.08;
      this.wallMaterial.color.set(0xffffff);
      this.wallMaterial.roughness = 0.87;
      this.wallMaterial.needsUpdate = true;
      this.needsRender = true;
      return;
    }

    const token = ++this.wallpaperLoadToken;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (token !== this.wallpaperLoadToken) return;
      if (this.wallpaperTexture) {
        this.wallpaperTexture.dispose();
      }
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;

      const resolvedAspect =
        img.naturalWidth > 0 && img.naturalHeight > 0
          ? img.naturalWidth / img.naturalHeight
          : wallpaper.naturalAspect;

      this.applyWallpaperTransform(tex, {
        ...wallpaper,
        naturalAspect: resolvedAspect,
      });

      this.wallpaperTexture = tex;
      this.loadedWallpaperUrl = url;

      this.wallMaterial.map = tex;
      this.wallMaterial.bumpMap = this.matteGrainTex;
      this.wallMaterial.bumpScale = 0.08;
      this.wallMaterial.color.set(0xffffff);
      this.wallMaterial.roughness = 0.87;
      this.wallMaterial.needsUpdate = true;
      this.needsRender = true;
    };
    img.src = url;
  }

  private updateWall(presetId: string, colorHex: string): void {
    const preset =
      WALL_PRESETS.find((p) => p.id === presetId) ?? WALL_PRESETS[0];

    if (this.wallTextures) {
      this.wallTextures.map.dispose();
      this.wallTextures.bumpMap.dispose();
    }

    const textures = createWallTextures(preset.textureType, colorHex);
    // Keep physical grain density matched to our expanded 1140 × 900 mm wall
    const rx = (WALL_WIDTH_MM / 780) * textures.map.repeat.x;
    const ry = (WALL_HEIGHT_MM / 780) * textures.map.repeat.y;
    textures.map.repeat.set(rx, ry);
    textures.bumpMap.repeat.set(rx, ry);
    this.wallTextures = textures;

    this.wallMaterial.map = textures.map;
    this.wallMaterial.bumpMap = textures.bumpMap;
    this.wallMaterial.bumpScale =
      preset.textureType === 'grasscloth'
        ? 0.68
        : preset.textureType === 'drywall'
          ? 0.22
          : preset.textureType === 'plaster'
            ? 0.42
            : preset.textureType === 'wood'
              ? 0.35
              : 0.48;
    this.wallMaterial.color.set(0xffffff);
    this.wallMaterial.roughness = preset.roughness;
    this.wallMaterial.needsUpdate = true;
  }

  private createWallplateMaterial(
    finish: LutronFinish
  ): THREE.MeshPhysicalMaterial {
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(finish.hex),
      roughness: finish.roughness,
      metalness: finish.metalness,
      clearcoat: finish.clearcoat,
      clearcoatRoughness: finish.clearcoatRoughness,
      envMapIntensity: finish.metalness > 0.5 ? 1.25 : 0.95,
    });

    if (finish.surface === 'satin') {
      mat.bumpMap = this.satinGrainTex;
      mat.bumpScale = 0.045;
    } else if (finish.surface === 'matte') {
      mat.bumpMap = this.matteGrainTex;
      mat.bumpScale = 0.08;
    } else if (
      finish.surface === 'metal-brushed' ||
      finish.surface === 'metal-anodized'
    ) {
      mat.bumpMap = this.brushedMetalTex.bumpMap;
      mat.bumpScale = finish.surface === 'metal-anodized' ? 0.05 : 0.085;
      mat.roughnessMap = this.brushedMetalTex.roughnessMap;
    } else if (finish.surface === 'metal-antique') {
      mat.bumpMap = this.antiqueMetalTex.bumpMap;
      mat.bumpScale = 0.075;
      mat.roughnessMap = this.antiqueMetalTex.roughnessMap;
    }

    return mat;
  }

  private getButtonSurfaceParams(finish: LutronFinish): {
    hex: string;
    surface: 'gloss' | 'satin' | 'matte';
    roughness: number;
    clearcoat: number;
    clearcoatRoughness: number;
    isDarkButton: boolean;
  } {
    if (finish.pairedButton) {
      return {
        hex: finish.pairedButton.hex,
        surface: finish.pairedButton.surface,
        roughness: finish.pairedButton.roughness,
        clearcoat: finish.pairedButton.surface === 'satin' ? 0.06 : 0.0,
        clearcoatRoughness: 0.5,
        isDarkButton: finish.pairedButton.isDarkButton,
      };
    }
    const surface: 'gloss' | 'satin' | 'matte' =
      finish.surface === 'gloss'
        ? 'gloss'
        : finish.surface === 'matte'
          ? 'matte'
          : 'satin';
    return {
      hex: finish.hex,
      surface,
      roughness: finish.roughness,
      clearcoat: finish.clearcoat,
      clearcoatRoughness: finish.clearcoatRoughness,
      isDarkButton: finish.isDarkButton,
    };
  }

  private createDevicePolymerMaterial(
    buttonParams: ReturnType<SeeTouchScene['getButtonSurfaceParams']>
  ): THREE.MeshPhysicalMaterial {
    return new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(buttonParams.hex),
      roughness: buttonParams.roughness,
      metalness: 0.0,
      clearcoat: buttonParams.clearcoat,
      clearcoatRoughness: buttonParams.clearcoatRoughness,
      bumpMap:
        buttonParams.surface === 'gloss'
          ? null
          : buttonParams.surface === 'matte'
            ? this.matteGrainTex
            : this.satinGrainTex,
      bumpScale: buttonParams.surface === 'matte' ? 0.075 : 0.045,
      envMapIntensity: 0.92,
    });
  }

  private disposeKeypadGroup(): void {
    const shared = new Set<THREE.Texture | null>([
      this.satinGrainTex,
      this.matteGrainTex,
      this.brushedMetalTex.bumpMap,
      this.brushedMetalTex.roughnessMap,
      this.antiqueMetalTex.bumpMap,
      this.antiqueMetalTex.roughnessMap,
    ]);
    const disposedMats = new Set<THREE.Material>();

    this.keypadRoot.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (disposedMats.has(m)) continue;
          disposedMats.add(m);
          if (
            m instanceof THREE.MeshPhysicalMaterial ||
            m instanceof THREE.MeshStandardMaterial
          ) {
            if (m.map && !shared.has(m.map)) m.map.dispose();
            if (m.emissiveMap && !shared.has(m.emissiveMap))
              m.emissiveMap.dispose();
            if (m.bumpMap && !shared.has(m.bumpMap)) m.bumpMap.dispose();
            if (m.roughnessMap && !shared.has(m.roughnessMap))
              m.roughnessMap.dispose();
          }
          m.dispose();
        }
      }
    });
    this.keypadRoot.clear();
    this.seeTouchButtons = [];
    this.sunnataHandles = [];
    this.maestroHandles = [];
  }

  private rebuildAssembly(state: MockupState, finish: LutronFinish): void {
    this.disposeKeypadGroup();

    const isMetal = finish.category === 'metal';
    const buttonParams = this.getButtonSurfaceParams(finish);
    const plateDims =
      state.style === 'designer' ? DESIGNER_DIMS : ARCHITECTURAL_DIMS;
    const gangCount = state.gangCount;

    // 1. Multi-gang dark sub-plate shadow reveal against the wall
    const subplateMat = new THREE.MeshStandardMaterial({
      color: 0x101114,
      roughness: 0.85,
      metalness: 0.0,
    });
    const subplateMesh = new THREE.Mesh(
      createSubplateGeometry(state.style, gangCount),
      subplateMat
    );
    subplateMesh.castShadow = true;
    subplateMesh.receiveShadow = true;
    this.keypadRoot.add(subplateMesh);

    // 2. Metal wallplate authentic matte-black polycarbonate side adapter trim
    if (isMetal) {
      const trimMat = new THREE.MeshPhysicalMaterial({
        color: 0x18191c,
        roughness: 0.56,
        metalness: 0.0,
        bumpMap: this.matteGrainTex,
        bumpScale: 0.05,
      });
      const trimMesh = new THREE.Mesh(
        createMetalBackTrimGeometry(state.style, gangCount),
        trimMat
      );
      trimMesh.castShadow = true;
      trimMesh.receiveShadow = true;
      this.keypadRoot.add(trimMesh);
    }

    // 3. Screwless snap-on 1–4 Gang Wallplate
    const wallplateMat = this.createWallplateMaterial(finish);
    const wallplateMesh = new THREE.Mesh(
      createWallplateGeometry(state.style, isMetal, gangCount),
      wallplateMat
    );
    wallplateMesh.castShadow = true;
    wallplateMesh.receiveShadow = true;
    this.keypadRoot.add(wallplateMesh);

    // Shared interior carrier & bezel polymer materials across gangs
    const carrierColor = new THREE.Color(buttonParams.hex).multiplyScalar(
      buttonParams.isDarkButton ? 0.3 : 0.58
    );
    const cavityMat = new THREE.MeshStandardMaterial({
      color: carrierColor,
      roughness: 0.86,
      metalness: 0.0,
    });
    const bezelMat = this.createDevicePolymerMaterial(buttonParams);

    // 4. Populate each gang opening 0 .. gangCount-1
    for (let g = 0; g < gangCount; g++) {
      const gangState = state.gangs[g];
      const spec = getDeviceSpec(gangState.deviceCode);
      const gangGroup = new THREE.Group();
      gangGroup.position.set(getGangCenterX(g, gangCount), 0, 0);
      this.keypadRoot.add(gangGroup);

      // Molded interior carrier backing behind this gang opening
      const cavityMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(
          plateDims.openingWidth - 0.6,
          plateDims.openingHeight - 0.6
        ),
        cavityMat
      );
      cavityMesh.position.set(0, 0, KEYPAD_BAY.cavityBackZ);
      cavityMesh.receiveShadow = true;
      gangGroup.add(cavityMesh);

      if (isSeeTouchSpec(spec)) {
        this.buildSeeTouchGang(
          gangGroup,
          g,
          gangState,
          spec,
          state,
          buttonParams,
          bezelMat
        );
      } else if (spec.family === 'sunnata') {
        this.buildSunnataGang(
          gangGroup,
          g,
          gangState,
          spec.controlKind as 'dimmer' | 'switch' | 'fan',
          buttonParams,
          bezelMat
        );
      } else {
        this.buildMaestroGang(
          gangGroup,
          g,
          gangState,
          spec.controlKind as 'dimmer' | 'switch' | 'fan',
          buttonParams,
          bezelMat
        );
      }
    }
  }

  private buildSeeTouchGang(
    gangGroup: THREE.Group,
    gangIndex: number,
    gangState: GangSlotState,
    config: KeypadConfiguration,
    state: MockupState,
    buttonParams: ReturnType<SeeTouchScene['getButtonSurfaceParams']>,
    bezelMat: THREE.MeshPhysicalMaterial
  ): void {
    const bezelMesh = new THREE.Mesh(
      createBezelInsertGeometry(state.style),
      bezelMat
    );
    bezelMesh.castShadow = true;
    bezelMesh.receiveShadow = true;
    gangGroup.add(bezelMesh);

    const slots = config.slots;
    const bayTop = KEYPAD_BAY.bayH / 2;
    const bayBottom = -KEYPAD_BAY.bayH / 2;

    const addFillerIfWide = (upperY: number, lowerY: number) => {
      const gapH = upperY - lowerY;
      if (gapH > 2.2) {
        const fillerH = gapH - 1.3;
        const fillerCenterY = (upperY + lowerY) / 2;
        const fillerMesh = new THREE.Mesh(
          createBezelFillerBarGeometry(KEYPAD_BAY.buttonWidth + 0.5, fillerH),
          bezelMat
        );
        fillerMesh.position.set(0, fillerCenterY, 0);
        fillerMesh.castShadow = true;
        fillerMesh.receiveShadow = true;
        gangGroup.add(fillerMesh);
      }
    };

    if (slots.length > 0) {
      addFillerIfWide(bayTop, slots[0].centerY + slots[0].height / 2);
      for (let i = 0; i < slots.length - 1; i++) {
        const bottomOfCurr = slots[i].centerY - slots[i].height / 2;
        const topOfNext = slots[i + 1].centerY + slots[i + 1].height / 2;
        addFillerIfWide(bottomOfCurr, topOfNext);
      }
      const last = slots[slots.length - 1];
      addFillerIfWide(last.centerY - last.height / 2, bayBottom);
    }

    let mainBtnIdx = 0;
    for (const slot of slots) {
      if (!slot.isRaiseLower) {
        const idx = mainBtnIdx++;
        const rawLabel = gangState.labels[idx] ?? slot.defaultLabel;
        const formattedLabel = formatEngravingText(rawLabel, state.textCasing);

        const group = new THREE.Group();
        group.position.set(0, slot.centerY, 0);

        const textures = createButtonEngravingTextures({
          text: formattedLabel,
          buttonHex: buttonParams.hex,
          isDarkButton: buttonParams.isDarkButton,
          alignment: state.textAlignment,
          buttonHeightMm: slot.height,
          surface: buttonParams.surface,
        });

        const buttonMat = new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          map: textures.map,
          emissive: new THREE.Color(0x36ff72),
          emissiveMap: textures.emissiveMap,
          emissiveIntensity: 0.4,
          bumpMap: textures.bumpMap,
          bumpScale: 0.14,
          roughness: buttonParams.roughness,
          metalness: 0.0,
          clearcoat: buttonParams.clearcoat,
          clearcoatRoughness: buttonParams.clearcoatRoughness,
          envMapIntensity: 0.95,
        });

        const buttonGeom = createSeeTouchButtonGeometry(
          KEYPAD_BAY.buttonWidth,
          slot.height,
          3.15
        );
        const buttonMesh = new THREE.Mesh(buttonGeom, buttonMat);
        buttonMesh.castShadow = true;
        buttonMesh.receiveShadow = true;
        buttonMesh.userData = {
          interactive: true,
          family: 'seetouch',
          gangIndex,
          kind: 'main',
          index: idx,
        };
        group.add(buttonMesh);

        const ledMat = new THREE.MeshPhysicalMaterial({
          color: buttonParams.isDarkButton ? 0x2c362e : 0xbcc5bc,
          emissive: new THREE.Color(0x3aff74),
          emissiveIntensity: 0,
          roughness: 0.2,
          metalness: 0.0,
          clearcoat: 0.85,
          clearcoatRoughness: 0.1,
        });
        const ledGeom = createLedLensGeometry(
          KEYPAD_BAY.buttonWidth,
          slot.height,
          3.15
        );
        const ledMesh = new THREE.Mesh(ledGeom, ledMat);
        ledMesh.userData = {
          interactive: true,
          family: 'seetouch',
          gangIndex,
          kind: 'main',
          index: idx,
        };
        group.add(ledMesh);

        gangGroup.add(group);
        this.seeTouchButtons.push({
          gangIndex,
          kind: 'main',
          index: idx,
          group,
          buttonMesh,
          buttonMaterial: buttonMat,
          ledMesh,
          ledMaterial: ledMat,
          pressProgress: 0,
          pressTarget: 0,
          releaseTimer: 0,
          widthMm: KEYPAD_BAY.buttonWidth,
          heightMm: slot.height,
        });
      } else {
        const centerGap = 0.95;
        const halfW = (KEYPAD_BAY.buttonWidth - centerGap) / 2;
        const sides: Array<{
          kind: 'lower' | 'raise';
          dir: 'down' | 'up';
          offsetX: number;
        }> = [
          { kind: 'lower', dir: 'down', offsetX: -(halfW + centerGap) / 2 },
          { kind: 'raise', dir: 'up', offsetX: (halfW + centerGap) / 2 },
        ];

        for (const side of sides) {
          const group = new THREE.Group();
          group.position.set(side.offsetX, slot.centerY, 0);

          const textures = createRaiseLowerTextures({
            direction: side.dir,
            buttonHex: buttonParams.hex,
            isDarkButton: buttonParams.isDarkButton,
            halfWidthMm: halfW,
            heightMm: slot.height,
            surface: buttonParams.surface,
          });

          const rlMat = new THREE.MeshPhysicalMaterial({
            color: 0xffffff,
            map: textures.map,
            emissive: new THREE.Color(0x36ff72),
            emissiveMap: textures.emissiveMap,
            emissiveIntensity: 0.4,
            bumpMap: textures.bumpMap,
            bumpScale: 0.15,
            roughness: buttonParams.roughness,
            metalness: 0.0,
            clearcoat: buttonParams.clearcoat,
            clearcoatRoughness: buttonParams.clearcoatRoughness,
            envMapIntensity: 0.95,
          });

          const rlGeom = createSeeTouchButtonGeometry(halfW, slot.height, 2.95);
          const rlMesh = new THREE.Mesh(rlGeom, rlMat);
          rlMesh.castShadow = true;
          rlMesh.receiveShadow = true;
          rlMesh.userData = {
            interactive: true,
            family: 'seetouch',
            gangIndex,
            kind: side.kind,
            index: -1,
          };
          group.add(rlMesh);

          gangGroup.add(group);
          this.seeTouchButtons.push({
            gangIndex,
            kind: side.kind,
            index: -1,
            group,
            buttonMesh: rlMesh,
            buttonMaterial: rlMat,
            pressProgress: 0,
            pressTarget: 0,
            releaseTimer: 0,
            widthMm: halfW,
            heightMm: slot.height,
          });
        }
      }
    }
  }

  private buildSunnataGang(
    gangGroup: THREE.Group,
    gangIndex: number,
    gangState: GangSlotState,
    controlKind: 'dimmer' | 'switch' | 'fan',
    buttonParams: ReturnType<SeeTouchScene['getButtonSurfaceParams']>,
    bezelMat: THREE.MeshPhysicalMaterial
  ): void {
    // 1. Flush Sunnata insert surround frame
    const frameMesh = new THREE.Mesh(createSunnataFrameGeometry(), bezelMat);
    frameMesh.castShadow = true;
    frameMesh.receiveShadow = true;
    gangGroup.add(frameMesh);

    // 2. Subtle recessed FASS service pull-tab at bottom center
    const fassMesh = new THREE.Mesh(
      createFassTabGeometry(SUNNATA_BAY.fassW, SUNNATA_BAY.fassH),
      bezelMat
    );
    fassMesh.position.set(0, SUNNATA_BAY.fassCenterY, 0);
    fassMesh.castShadow = true;
    fassMesh.receiveShadow = true;
    gangGroup.add(fassMesh);

    // 3. Sculpted Sunnata decorator rocker paddle (pivots cleanly around X)
    const paddleMat = this.createDevicePolymerMaterial(buttonParams);
    const paddleGroup = new THREE.Group();
    paddleGroup.position.set(
      SUNNATA_BAY.paddleCenterX,
      SUNNATA_BAY.windowCenterY,
      KEYPAD_BAY.bezelFrontZ
    );
    const initialTilt = gangState.isOn ? -0.044 : 0.044;
    paddleGroup.rotation.x = initialTilt;

    const paddleMesh = new THREE.Mesh(
      createSunnataPaddleGeometry(SUNNATA_BAY.paddleW, SUNNATA_BAY.paddleH),
      paddleMat
    );
    paddleMesh.castShadow = true;
    paddleMesh.receiveShadow = true;
    paddleMesh.userData = {
      interactive: true,
      family: 'sunnata',
      part: 'paddle',
      gangIndex,
    };
    paddleGroup.add(paddleMesh);
    gangGroup.add(paddleGroup);

    // 4. Right-edge dark recessed light-bar trough + single sleek continuous frosted white LED light bar
    const troughMat = new THREE.MeshStandardMaterial({
      color: buttonParams.isDarkButton ? 0x101216 : 0x262930,
      roughness: 0.78,
      metalness: 0.0,
    });
    const troughMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(
        SUNNATA_BAY.lightBarW + 0.75,
        SUNNATA_BAY.lightBarH + 0.75
      ),
      troughMat
    );
    troughMesh.position.set(
      SUNNATA_BAY.lightBarCenterX,
      SUNNATA_BAY.windowCenterY,
      KEYPAD_BAY.bezelFrontZ - 0.85
    );
    gangGroup.add(troughMesh);

    const lightBarAlbedoCanvas = document.createElement('canvas');
    lightBarAlbedoCanvas.width = 64;
    lightBarAlbedoCanvas.height = 512;
    const lightBarEmissiveCanvas = document.createElement('canvas');
    lightBarEmissiveCanvas.width = 64;
    lightBarEmissiveCanvas.height = 512;

    drawSunnataLightBarCanvases(lightBarAlbedoCanvas, lightBarEmissiveCanvas, {
      controlKind,
      isOn: gangState.isOn,
      level: gangState.level,
      isDarkButton: buttonParams.isDarkButton,
    });

    const lightBarAlbedoTex = new THREE.CanvasTexture(lightBarAlbedoCanvas);
    lightBarAlbedoTex.colorSpace = THREE.SRGBColorSpace;
    lightBarAlbedoTex.anisotropy = 4;

    const lightBarEmissiveTex = new THREE.CanvasTexture(lightBarEmissiveCanvas);
    lightBarEmissiveTex.colorSpace = THREE.SRGBColorSpace;
    lightBarEmissiveTex.anisotropy = 4;

    const lightBarMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: lightBarAlbedoTex,
      emissive: new THREE.Color(0xf4f8ff),
      emissiveMap: lightBarEmissiveTex,
      emissiveIntensity: 1.5,
      roughness: 0.22,
      metalness: 0.0,
      clearcoat: 0.88,
      clearcoatRoughness: 0.12,
    });

    const lightBarMesh = new THREE.Mesh(
      createSunnataLightBarSegmentGeometry(
        SUNNATA_BAY.lightBarW,
        SUNNATA_BAY.lightBarH
      ),
      lightBarMaterial
    );
    lightBarMesh.position.set(
      SUNNATA_BAY.lightBarCenterX,
      SUNNATA_BAY.windowCenterY,
      0
    );
    lightBarMesh.castShadow = true;
    lightBarMesh.receiveShadow = true;
    lightBarMesh.userData = {
      interactive: true,
      family: 'sunnata',
      part: 'lightbar',
      gangIndex,
    };
    gangGroup.add(lightBarMesh);

    this.sunnataHandles.push({
      gangIndex,
      controlKind,
      paddleGroup,
      paddleMesh,
      lightBarMesh,
      lightBarMaterial,
      lightBarAlbedoCanvas,
      lightBarEmissiveCanvas,
      lightBarAlbedoTex,
      lightBarEmissiveTex,
      lastLightBarKey: `${gangState.isOn}|${Math.round(gangState.level)}|${buttonParams.isDarkButton}`,
      tiltCurrent: initialTilt,
      tiltTarget: initialTilt,
      tapImpulse: 0,
    });
  }

  private buildMaestroGang(
    gangGroup: THREE.Group,
    gangIndex: number,
    _gangState: GangSlotState,
    controlKind: 'dimmer' | 'switch' | 'fan',
    buttonParams: ReturnType<SeeTouchScene['getButtonSurfaceParams']>,
    bezelMat: THREE.MeshPhysicalMaterial
  ): void {
    const hasRocker = controlKind !== 'switch';

    // 1. Flush Maestro surround bezel frame
    const frameMesh = new THREE.Mesh(
      createMaestroFrameGeometry(hasRocker),
      bezelMat
    );
    frameMesh.castShadow = true;
    frameMesh.receiveShadow = true;
    gangGroup.add(frameMesh);

    // 2. Classic Maestro FASS tab at bottom center
    const fassMesh = new THREE.Mesh(
      createFassTabGeometry(MAESTRO_BAY.fassW, MAESTRO_BAY.fassH),
      bezelMat
    );
    fassMesh.position.set(0, MAESTRO_BAY.fassCenterY, 0);
    fassMesh.castShadow = true;
    fassMesh.receiveShadow = true;
    gangGroup.add(fassMesh);

    // 3. Large smooth flat-pillowed Maestro Tap Switch Paddle
    const tapW = hasRocker ? MAESTRO_BAY.dimmerTapW : MAESTRO_BAY.switchTapW;
    const tapX = hasRocker
      ? MAESTRO_BAY.dimmerTapCenterX
      : MAESTRO_BAY.switchTapCenterX;

    const tapGroup = new THREE.Group();
    tapGroup.position.set(tapX, MAESTRO_BAY.windowCenterY, 0);

    const tapMat = this.createDevicePolymerMaterial(buttonParams);
    const tapMesh = new THREE.Mesh(
      createMaestroTapPaddleGeometry(tapW, MAESTRO_BAY.tapH),
      tapMat
    );
    tapMesh.castShadow = true;
    tapMesh.receiveShadow = true;
    tapMesh.userData = {
      interactive: true,
      family: 'maestro',
      part: 'tap',
      gangIndex,
    };
    tapGroup.add(tapMesh);
    gangGroup.add(tapGroup);

    // 4. Right narrow vertical Raise/Lower dimming or fan-speed rocker (Dimmer & Fan)
    let rockerGroup: THREE.Group | undefined;
    let rockerMesh: THREE.Mesh | undefined;
    if (hasRocker) {
      rockerGroup = new THREE.Group();
      rockerGroup.position.set(
        MAESTRO_BAY.rockerCenterX,
        MAESTRO_BAY.windowCenterY,
        KEYPAD_BAY.bezelFrontZ
      );

      const rockerTex = createMaestroRockerTextures({
        buttonHex: buttonParams.hex,
        isDarkButton: buttonParams.isDarkButton,
        surface: buttonParams.surface,
      });

      const rockerMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: rockerTex.map,
        bumpMap: rockerTex.bumpMap,
        bumpScale: 0.14,
        roughness: buttonParams.roughness,
        metalness: 0.0,
        clearcoat: buttonParams.clearcoat,
        clearcoatRoughness: buttonParams.clearcoatRoughness,
        envMapIntensity: 0.95,
      });

      rockerMesh = new THREE.Mesh(
        createMaestroRockerGeometry(MAESTRO_BAY.rockerW, MAESTRO_BAY.rockerH),
        rockerMat
      );
      rockerMesh.castShadow = true;
      rockerMesh.receiveShadow = true;
      rockerMesh.userData = {
        interactive: true,
        family: 'maestro',
        part: 'rocker',
        gangIndex,
      };
      rockerGroup.add(rockerMesh);
      gangGroup.add(rockerGroup);
    }

    // 5. Left vertical column of emerald-green status LEDs (7 on Dimmer/Fan, 1 on Switch)
    const ledCount = hasRocker ? 7 : 1;
    const ledMaterials: THREE.MeshPhysicalMaterial[] = [];
    const colSpan = 31.0; // vertical span for the 7 LEDs (bottom-to-top)

    for (let i = 0; i < ledCount; i++) {
      const yPos =
        ledCount === 1
          ? MAESTRO_BAY.windowCenterY
          : MAESTRO_BAY.windowCenterY -
            colSpan / 2 +
            (i / (ledCount - 1)) * colSpan;

      const ledMat = new THREE.MeshPhysicalMaterial({
        color: buttonParams.isDarkButton ? 0x263128 : 0xbcc5bc,
        emissive: new THREE.Color(0x28ff68),
        emissiveIntensity: 0,
        roughness: 0.2,
        metalness: 0.0,
        clearcoat: 0.85,
        clearcoatRoughness: 0.1,
      });
      const ledMesh = new THREE.Mesh(createMaestroLedPipGeometry(), ledMat);
      ledMesh.position.set(MAESTRO_BAY.ledColX, yPos, 0);
      gangGroup.add(ledMesh);
      ledMaterials.push(ledMat);
    }

    this.maestroHandles.push({
      gangIndex,
      controlKind,
      tapGroup,
      tapMesh,
      tapProgress: 0,
      tapTarget: 0,
      tapReleaseTimer: 0,
      rockerGroup,
      rockerMesh,
      rockerTilt: 0,
      rockerTiltTarget: 0,
      rockerReleaseTimer: 0,
      ledMaterials,
    });
  }

  private refreshEngravingTextures(
    state: MockupState,
    finish: LutronFinish
  ): void {
    const buttonParams = this.getButtonSurfaceParams(finish);

    for (const handle of this.seeTouchButtons) {
      if (handle.kind !== 'main') continue;
      const gangState = state.gangs[handle.gangIndex];
      if (!gangState) continue;
      const spec = getDeviceSpec(gangState.deviceCode);
      if (!isSeeTouchSpec(spec)) continue;

      const mainSlots = spec.slots.filter((s) => !s.isRaiseLower);
      const slot = mainSlots[handle.index];
      if (!slot) continue;

      const rawLabel = gangState.labels[handle.index] ?? slot.defaultLabel;
      const formattedLabel = formatEngravingText(rawLabel, state.textCasing);

      const prevMap = handle.buttonMaterial.map;
      const prevEmissive = handle.buttonMaterial.emissiveMap;
      const prevBump = handle.buttonMaterial.bumpMap;

      const textures = createButtonEngravingTextures({
        text: formattedLabel,
        buttonHex: buttonParams.hex,
        isDarkButton: buttonParams.isDarkButton,
        alignment: state.textAlignment,
        buttonHeightMm: handle.heightMm,
        surface: buttonParams.surface,
      });

      handle.buttonMaterial.map = textures.map;
      handle.buttonMaterial.emissiveMap = textures.emissiveMap;
      handle.buttonMaterial.bumpMap = textures.bumpMap;
      handle.buttonMaterial.needsUpdate = true;

      prevMap?.dispose();
      prevEmissive?.dispose();
      prevBump?.dispose();
    }
  }

  private updateLightingAndLeds(
    state: MockupState,
    finish: LutronFinish
  ): void {
    const room = Math.max(0, Math.min(1, state.roomLight / 100));
    const bl = Math.max(0, Math.min(1, state.backlight / 100));
    const buttonParams = this.getButtonSurfaceParams(finish);

    // Smoothly transition studio lighting from bright daylight -> warm dusk -> dark night
    const keyFactor = 0.055 + 0.945 * Math.pow(room, 1.2);
    this.keyLight.intensity = 2.25 * keyFactor;
    this.fillLight.intensity = 0.72 * (0.07 + 0.93 * room);
    this.rimLight.intensity = 0.52 * (0.12 + 0.88 * room);
    this.hemiLight.intensity = 0.52 * (0.08 + 0.92 * room);

    const duskWeight = Math.sin(room * Math.PI) * (1 - room * 0.45);
    const keyColor = new THREE.Color(0xfffaf2).lerp(
      new THREE.Color(0xffcfa0),
      duskWeight * 0.55
    );
    if (room < 0.22) {
      keyColor.lerp(new THREE.Color(0x8aa8d8), ((0.22 - room) / 0.22) * 0.6);
    }
    this.keyLight.color.copy(keyColor);

    this.scene.environmentIntensity = 0.14 + 0.92 * room;

    const bgLuma = 0.025 + 0.055 * room;
    (this.scene.background as THREE.Color).setRGB(
      bgLuma,
      bgLuma * 1.04,
      bgLuma * 1.14
    );

    this.renderer.toneMappingExposure = 0.92 + 0.16 * room;

    const darkness = 1 - room;
    const daylightMask = 0.06 + 1.75 * Math.pow(darkness, 1.55);
    const darkPlasticBoost = buttonParams.isDarkButton ? 1.25 : 1.0;
    const engravingEmissive = bl * daylightMask * darkPlasticBoost * 1.4;

    // 1. Update seeTouch backlit engraving & green LEDs
    let greenGlowCount = 0;
    for (const handle of this.seeTouchButtons) {
      handle.buttonMaterial.emissiveIntensity = engravingEmissive;

      if (handle.kind === 'main' && handle.ledMaterial) {
        const gangState = state.gangs[handle.gangIndex];
        const isActive = Boolean(gangState?.activeLeds[handle.index]);
        if (isActive) greenGlowCount++;

        if (isActive) {
          handle.ledMaterial.color.setHex(0x16db52);
          handle.ledMaterial.emissive.setHex(0x22ff64);
          handle.ledMaterial.emissiveIntensity = 1.9 + darkness * 2.4;
        } else {
          handle.ledMaterial.color.setHex(
            buttonParams.isDarkButton ? 0x28302a : 0xc8cfc8
          );
          handle.ledMaterial.emissive.setHex(0x1f6e36);
          handle.ledMaterial.emissiveIntensity = bl * darkness * 0.14;
        }
      }
    }

    // 2. Update Sunnata tilting paddles & sleek continuous frosted-white LED touch light bars
    let whiteGlowCount = 0;
    for (const sunnata of this.sunnataHandles) {
      const gangState = state.gangs[sunnata.gangIndex];
      if (!gangState) continue;

      sunnata.tiltTarget = gangState.isOn ? -0.044 : 0.044;
      const barKey = `${gangState.isOn}|${Math.round(gangState.level)}|${buttonParams.isDarkButton}`;
      if (barKey !== sunnata.lastLightBarKey) {
        drawSunnataLightBarCanvases(
          sunnata.lightBarAlbedoCanvas,
          sunnata.lightBarEmissiveCanvas,
          {
            controlKind: sunnata.controlKind,
            isOn: gangState.isOn,
            level: gangState.level,
            isDarkButton: buttonParams.isDarkButton,
          }
        );
        sunnata.lightBarAlbedoTex.needsUpdate = true;
        sunnata.lightBarEmissiveTex.needsUpdate = true;
        sunnata.lastLightBarKey = barKey;
      }

      if (gangState.isOn) {
        whiteGlowCount += 1.15;
        sunnata.lightBarMaterial.emissiveIntensity = 1.65 + darkness * 2.15;
      } else {
        whiteGlowCount += 0.35;
        sunnata.lightBarMaterial.emissiveIntensity = 0.75 + darkness * 1.45;
      }
    }

    // 3. Update Maestro emerald-green LED columns
    for (const maestro of this.maestroHandles) {
      const gangState = state.gangs[maestro.gangIndex];
      if (!gangState) continue;
      const leds = maestro.ledMaterials;

      if (leds.length === 1) {
        const mat = leds[0];
        if (gangState.isOn) {
          greenGlowCount += 0.9;
          mat.color.setHex(0x16db52);
          mat.emissive.setHex(0x22ff64);
          mat.emissiveIntensity = 1.9 + darkness * 2.4;
        } else {
          mat.color.setHex(buttonParams.isDarkButton ? 0x2a3b2e : 0xb5cbb8);
          mat.emissive.setHex(0x22ff64);
          mat.emissiveIntensity = 0.22 + darkness * 0.55;
        }
      } else {
        // 7-LED vertical dimmer / fan indicator column
        const activeIdx = Math.max(
          0,
          Math.min(
            leds.length - 1,
            Math.round((gangState.level / 100) * (leds.length - 1))
          )
        );
        if (gangState.isOn) greenGlowCount += 1.0;

        for (let i = 0; i < leds.length; i++) {
          const mat = leds[i];
          if (gangState.isOn) {
            if (i === activeIdx) {
              mat.color.setHex(0x18e858);
              mat.emissive.setHex(0x26ff68);
              mat.emissiveIntensity = 2.15 + darkness * 2.6;
            } else if (i < activeIdx) {
              mat.color.setHex(0x1ea346);
              mat.emissive.setHex(0x1fe65a);
              mat.emissiveIntensity = 0.28 + darkness * 0.5;
            } else {
              mat.color.setHex(buttonParams.isDarkButton ? 0x262f28 : 0xc6cec6);
              mat.emissive.setHex(0x1c6932);
              mat.emissiveIntensity = darkness * 0.06;
            }
          } else if (i === 0) {
            // Soft bottom green locator LED when OFF
            mat.color.setHex(0x1ea346);
            mat.emissive.setHex(0x22ff64);
            mat.emissiveIntensity = 0.24 + darkness * 0.62;
          } else {
            mat.color.setHex(buttonParams.isDarkButton ? 0x252c27 : 0xc6cec6);
            mat.emissive.setHex(0x1b5e2f);
            mat.emissiveIntensity = 0;
          }
        }
      }
    }

    // Ambient night LED light spill onto wallplate & bezel
    const hasSeeTouch = this.seeTouchButtons.length > 0;
    const greenNightSpill =
      darkness *
      ((hasSeeTouch ? bl * 0.8 : 0) + Math.min(4, greenGlowCount) * 0.24);
    this.greenSpillLight.intensity = greenNightSpill * 24;

    const whiteNightSpill = darkness * Math.min(4, whiteGlowCount) * 0.34;
    this.whiteSpillLight.intensity = whiteNightSpill * 22;
  }

  private getInteractiveMeshes(): THREE.Object3D[] {
    const meshes: THREE.Object3D[] = [];
    for (const b of this.seeTouchButtons) {
      meshes.push(b.buttonMesh);
      if (b.ledMesh) meshes.push(b.ledMesh);
    }
    for (const s of this.sunnataHandles) {
      meshes.push(s.paddleMesh, s.lightBarMesh);
    }
    for (const m of this.maestroHandles) {
      meshes.push(m.tapMesh);
      if (m.rockerMesh) meshes.push(m.rockerMesh);
    }
    return meshes;
  }

  private raycastInteractive(event: PointerEvent): THREE.Intersection | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(
      this.getInteractiveMeshes(),
      false
    );
    return hits.length > 0 ? hits[0] : null;
  }

  private onPointerDown = (event: PointerEvent): void => {
    this.pointerDownPos.set(event.clientX, event.clientY);
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (event.buttons !== 0) {
      this.renderer.domElement.style.cursor = 'grabbing';
      return;
    }
    const hit = this.raycastInteractive(event);
    this.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
  };

  private onPointerUp = (event: PointerEvent): void => {
    const dx = event.clientX - this.pointerDownPos.x;
    const dy = event.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 5) return;

    const hit = this.raycastInteractive(event);
    if (!hit) return;

    const data = hit.object.userData as {
      family?: 'seetouch' | 'sunnata' | 'maestro';
      gangIndex?: number;
      kind?: 'main' | 'raise' | 'lower';
      index?: number;
      part?: 'paddle' | 'lightbar' | 'tap' | 'rocker';
    };

    if (typeof data.gangIndex !== 'number') return;
    const gangIndex = data.gangIndex;
    this.callbacks.onSelectGang(gangIndex);

    if (data.family === 'seetouch') {
      const handle = this.seeTouchButtons.find(
        (b) => b.buttonMesh === hit.object || b.ledMesh === hit.object
      );
      if (handle) {
        handle.pressTarget = 1;
        handle.releaseTimer = 0.13;
        this.needsRender = true;
      }
      if (data.kind === 'main' && typeof data.index === 'number') {
        this.callbacks.onSeeTouchButtonClick(gangIndex, data.index);
      } else if (data.kind === 'raise') {
        this.callbacks.onSeeTouchRaiseLower(gangIndex, 'up');
      } else if (data.kind === 'lower') {
        this.callbacks.onSeeTouchRaiseLower(gangIndex, 'down');
      }
      return;
    }

    if (data.family === 'sunnata') {
      const sunnata = this.sunnataHandles.find(
        (h) => h.gangIndex === gangIndex
      );
      if (data.part === 'paddle') {
        if (sunnata) {
          sunnata.tapImpulse = 1;
          this.needsRender = true;
        }
        this.callbacks.onToggleDevicePower(gangIndex);
      } else if (data.part === 'lightbar' && sunnata) {
        if (sunnata.controlKind === 'switch') {
          this.callbacks.onToggleDevicePower(gangIndex);
        } else {
          const localPt = sunnata.lightBarMesh.worldToLocal(hit.point.clone());
          const frac = Math.max(
            0.05,
            Math.min(1, localPt.y / SUNNATA_BAY.lightBarH + 0.5)
          );
          const level =
            sunnata.controlKind === 'fan'
              ? Math.max(1, Math.min(4, Math.ceil(frac * 4))) * 25
              : Math.round((frac * 100) / 5) * 5;
          this.callbacks.onChangeDeviceLevel(gangIndex, level);
        }
      }
      return;
    }

    if (data.family === 'maestro') {
      const maestro = this.maestroHandles.find(
        (h) => h.gangIndex === gangIndex
      );
      if (data.part === 'tap') {
        if (maestro) {
          maestro.tapTarget = 1;
          maestro.tapReleaseTimer = 0.13;
          this.needsRender = true;
        }
        this.callbacks.onToggleDevicePower(gangIndex);
      } else if (data.part === 'rocker' && maestro?.rockerGroup) {
        const localPt = maestro.rockerGroup.worldToLocal(hit.point.clone());
        const dir: 'up' | 'down' = localPt.y >= 0 ? 'up' : 'down';
        maestro.rockerTiltTarget = dir === 'up' ? -0.095 : 0.095;
        maestro.rockerReleaseTimer = 0.14;
        this.needsRender = true;
        this.callbacks.onStepDeviceLevel(gangIndex, dir);
      }
    }
  };

  private handleResize(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.needsRender = true;
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastFrameMs) / 1000);
    const dt = Math.min(0.05, rawDt);
    this.lastFrameMs = now;

    let animating = false;

    // 1. Smooth camera preset glide (uses larger dt cap so slow GPUs finish cleanly without stalling)
    if (this.cameraGoal) {
      animating = true;
      const camDt = Math.min(0.28, rawDt);
      const alpha = 1 - Math.exp(-8.5 * camDt);
      this.camera.position.lerp(this.cameraGoal.position, alpha);
      this.controls.target.lerp(this.cameraGoal.target, alpha);
      if (
        this.camera.position.distanceTo(this.cameraGoal.position) < 0.75 &&
        this.controls.target.distanceTo(this.cameraGoal.target) < 0.35
      ) {
        this.camera.position.copy(this.cameraGoal.position);
        this.controls.target.copy(this.cameraGoal.target);
        this.cameraGoal = null;
      }
    }

    // 2. seeTouch tactile button press animations
    for (const b of this.seeTouchButtons) {
      if (b.releaseTimer > 0) {
        animating = true;
        b.releaseTimer -= dt;
        if (b.releaseTimer <= 0) b.pressTarget = 0;
      }
      if (b.pressProgress !== b.pressTarget) {
        animating = true;
        const speed = b.pressTarget > b.pressProgress ? 28 : 16;
        b.pressProgress +=
          (b.pressTarget - b.pressProgress) * Math.min(1, dt * speed);
        if (Math.abs(b.pressProgress - b.pressTarget) < 0.002) {
          b.pressProgress = b.pressTarget;
        }
        b.group.position.z = -b.pressProgress * 1.15;
      }
    }

    // 3. Sunnata paddle tilt & tactile tap animations
    for (const s of this.sunnataHandles) {
      if (s.tapImpulse > 0) {
        animating = true;
        s.tapImpulse = Math.max(0, s.tapImpulse - dt * 7.5);
      }
      if (Math.abs(s.tiltCurrent - s.tiltTarget) > 0.0008 || s.tapImpulse > 0) {
        animating = true;
        s.tiltCurrent +=
          (s.tiltTarget - s.tiltCurrent) * Math.min(1, dt * 18);
        if (Math.abs(s.tiltCurrent - s.tiltTarget) <= 0.0008) {
          s.tiltCurrent = s.tiltTarget;
        }
        s.paddleGroup.rotation.x = s.tiltCurrent;
        s.paddleGroup.position.z =
          KEYPAD_BAY.bezelFrontZ - Math.sin(s.tapImpulse * Math.PI) * 0.7;
      }
    }

    // 4. Maestro tap depression & vertical dimming rocker tilt animations
    for (const m of this.maestroHandles) {
      if (m.tapReleaseTimer > 0) {
        animating = true;
        m.tapReleaseTimer -= dt;
        if (m.tapReleaseTimer <= 0) m.tapTarget = 0;
      }
      if (m.tapProgress !== m.tapTarget) {
        animating = true;
        const speed = m.tapTarget > m.tapProgress ? 28 : 16;
        m.tapProgress +=
          (m.tapTarget - m.tapProgress) * Math.min(1, dt * speed);
        if (Math.abs(m.tapProgress - m.tapTarget) < 0.002) {
          m.tapProgress = m.tapTarget;
        }
        m.tapGroup.position.z = -m.tapProgress * 1.1;
      }

      if (m.rockerGroup) {
        if (m.rockerReleaseTimer > 0) {
          animating = true;
          m.rockerReleaseTimer -= dt;
          if (m.rockerReleaseTimer <= 0) m.rockerTiltTarget = 0;
        }
        if (Math.abs(m.rockerTilt - m.rockerTiltTarget) > 0.001) {
          animating = true;
          m.rockerTilt +=
            (m.rockerTiltTarget - m.rockerTilt) * Math.min(1, dt * 22);
          if (Math.abs(m.rockerTilt - m.rockerTiltTarget) <= 0.001) {
            m.rockerTilt = m.rockerTiltTarget;
          }
          m.rockerGroup.rotation.x = m.rockerTilt;
        }
      }
    }

    const controlsMoved = this.controls.update();
    if (animating || controlsMoved || this.needsRender) {
      this.needsRender = false;
      this.renderer.render(this.scene, this.camera);
    }
  };

  public dispose(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener(
      'pointerdown',
      this.onPointerDown
    );
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.removeEventListener(
      'pointermove',
      this.onPointerMove
    );

    this.disposeKeypadGroup();
    this.clearWallpaperTexture();
    this.wallMesh.geometry.dispose();
    this.wallMaterial.dispose();
    this.wallTextures?.map.dispose();
    this.wallTextures?.bumpMap.dispose();
    this.studioEnv.dispose();
    this.satinGrainTex.dispose();
    this.matteGrainTex.dispose();
    this.brushedMetalTex.bumpMap.dispose();
    this.brushedMetalTex.roughnessMap.dispose();
    this.antiqueMetalTex.bumpMap.dispose();
    this.antiqueMetalTex.roughnessMap.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
