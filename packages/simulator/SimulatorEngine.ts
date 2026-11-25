import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  CameraId,
  DetectedObject2D,
  PerceptionFrame,
  VirtualCameraSpec,
} from '../cameras';
import { getCameraById } from '../cameras';
import type { ScenarioId } from '../road-memory';
import { SAN_FRANCISCO_SCENARIO, type ScenarioDefinition } from '../../scenarios/san-francisco';
import { createProceduralTexturePack, type ProceduralTexturePack } from './proceduralTextures';
import { buildHondaPreludeModel, type HondaPreludeRig } from './hondaPrelude';
import {
  buildBridgeConflictHazard,
  buildSanFranciscoWorld,
  buildTrafficVehicle,
} from './trafficAndProps';

export type ViewportCameraMode =
  | { kind: 'HERO_THREE_QUARTER' }
  | { kind: 'DRIVE_CHASE' }
  | { kind: 'SURROUNDINGS' }
  | { kind: 'VEHICLE_CAMERA'; cameraId: CameraId }
  | { kind: 'ROUTE_OVERVIEW' }
  | { kind: 'PARKING_360' }
  | { kind: 'PARKING_CAMERA'; cameraId: CameraId };

interface TrafficActor {
  id: string;
  type: 'VEHICLE' | 'TAXI' | 'TRUCK' | 'EMERGENCY';
  label: string;
  mesh: THREE.Group;
  laneIndex: number;
  x: number;
  z: number; // Negative Z is forward travel direction
  speedMph: number;
  baseSpeedMph: number;
  opposing: boolean;
  lightbarRed?: THREE.MeshStandardMaterial;
  lightbarBlue?: THREE.MeshStandardMaterial;
}

interface ConflictEntity {
  active: boolean;
  resolved: boolean;
  label: string;
  type: 'HAZARD';
  x: number;
  z: number;
  mesh: THREE.Group;
}

export interface EgoVisualInput {
  lateralOffsetMeters: number;
  distanceTraveledMeters: number;
  headingRad: number;
  speedMph: number;
  wheelRotationRad: number;
  steeringAngleDeg: number;
  braking: boolean;
  turnSignal: 'OFF' | 'LEFT' | 'RIGHT';
  laneIndex: number;
  autonomyActive: boolean;
}

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _worldPt = new THREE.Vector3();
const _projPt = new THREE.Vector3();
const _egoQuat = new THREE.Quaternion();
const _upAxis = new THREE.Vector3(0, 1, 0);

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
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

export class SimulatorEngine {
  public readonly isSoftwareGl: boolean;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly canvas: HTMLCanvasElement;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;

  private textures: ProceduralTexturePack;
  private prelude: HondaPreludeRig;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private trajectoryGroup: THREE.Group;
  private routeRibbon: THREE.Mesh;
  private leftSignalStrip: THREE.Mesh;
  private rightSignalStrip: THREE.Mesh;

  private scenarioDef: ScenarioDefinition = SAN_FRANCISCO_SCENARIO;
  private worldGroup: THREE.Group | null = null;
  private trafficActors: TrafficActor[] = [];
  private conflictEntity: ConflictEntity | null = null;

  private containerEl: HTMLElement | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private viewMode: ViewportCameraMode = { kind: 'DRIVE_CHASE' };
  private cameraInitialized = false;
  private elapsedSec = 0;

  constructor() {
    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.display = 'block';

    this.scene = new THREE.Scene();

    // Bright soft studio environment map for minimalist clay & pearl metallic reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.25, 1400);

    // Clean neutral studio lighting tailored for bright white/gray clay semantic visualization
    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0xd8dee6, 1.48);
    this.hemiLight.position.set(0, 60, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffffff, 1.12);
    this.sunLight.position.set(28, 62, 34);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 160;
    const d = 38;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTexturePack(maxAniso);

    // Build Hero Honda Prelude (pearl silver-white semantic render)
    this.prelude = buildHondaPreludeModel(this.textures.contactShadow);
    this.scene.add(this.prelude.root);

    // Navigation-blue predicted driving trajectory + crisp blue active lane rails
    this.trajectoryGroup = new THREE.Group();

    const ribbonGeo = new THREE.PlaneGeometry(1.72, 56);
    ribbonGeo.rotateX(-Math.PI / 2);
    const ribbonMat = new THREE.MeshBasicMaterial({
      map: this.textures.trajectoryChevron,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.routeRibbon = new THREE.Mesh(ribbonGeo, ribbonMat);
    this.routeRibbon.position.set(0, 0.045, -30.5);
    this.trajectoryGroup.add(this.routeRibbon);

    const railGeo = new THREE.PlaneGeometry(0.12, 66);
    railGeo.rotateX(-Math.PI / 2);
    const railMat = new THREE.MeshBasicMaterial({
      color: 0x2563eb,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    const leftRail = new THREE.Mesh(railGeo, railMat);
    leftRail.position.set(-1.68, 0.048, -28);
    this.trajectoryGroup.add(leftRail);

    const rightRail = new THREE.Mesh(railGeo, railMat);
    rightRail.position.set(1.68, 0.048, -28);
    this.trajectoryGroup.add(rightRail);

    // 3D amber turn-signal projection strips on left/right of ego lane when changing lanes
    const signalStripGeo = new THREE.PlaneGeometry(0.24, 18);
    signalStripGeo.rotateX(-Math.PI / 2);
    const leftSigMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const rightSigMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.leftSignalStrip = new THREE.Mesh(signalStripGeo, leftSigMat);
    this.leftSignalStrip.position.set(-1.95, 0.055, -10.5);
    this.leftSignalStrip.visible = false;
    this.trajectoryGroup.add(this.leftSignalStrip);

    this.rightSignalStrip = new THREE.Mesh(signalStripGeo, rightSigMat);
    this.rightSignalStrip.position.set(1.95, 0.055, -10.5);
    this.rightSignalStrip.visible = false;
    this.trajectoryGroup.add(this.rightSignalStrip);

    this.trajectoryGroup.position.set(1.85, 0, 0);
    this.scene.add(this.trajectoryGroup);

    // WebGL context loss safety
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    this.loadScenario('san-francisco');
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  public getScenarioDefinition(): ScenarioDefinition {
    return this.scenarioDef;
  }

  public attachToContainer(el: HTMLElement | null, mode: ViewportCameraMode): void {
    this.viewMode = mode;
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.containerEl = el;
    if (!el) return;

    if (this.canvas.parentElement !== el) {
      el.innerHTML = '';
      el.appendChild(this.canvas);
    }

    const syncSize = () => {
      if (!this.containerEl) return;
      const rect = this.containerEl.getBoundingClientRect();
      const w = Math.max(240, Math.floor(rect.width));
      const h = Math.max(180, Math.floor(rect.height));
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    };

    syncSize();
    this.resizeObserver = new ResizeObserver(syncSize);
    this.resizeObserver.observe(el);
    this.cameraInitialized = false;
  }

  public setViewMode(mode: ViewportCameraMode): void {
    this.viewMode = mode;
    this.cameraInitialized = false;
  }

  public loadScenario(_scenarioId: ScenarioId = 'san-francisco'): ScenarioDefinition {
    this.clearWorldObjects();

    this.scenarioDef = SAN_FRANCISCO_SCENARIO;
    this.scene.background = new THREE.Color(this.scenarioDef.skyColorHex);
    this.scene.fog = new THREE.FogExp2(this.scenarioDef.fogColorHex, this.scenarioDef.fogDensity);

    this.worldGroup = buildSanFranciscoWorld(this.textures);
    this.scene.add(this.worldGroup);

    // Spawn simplified clay traffic actors (opposing lanes rendered as subtle translucent silhouettes)
    for (const seed of this.scenarioDef.initialTraffic) {
      const { group, lightbarRed, lightbarBlue } = buildTrafficVehicle({
        type: seed.type,
        colorHex: seed.colorHex,
        contactShadowTex: this.textures.contactShadow,
        ghosted: Boolean(seed.opposing),
      });
      const x = seed.opposing
        ? this.scenarioDef.opposingLaneCenters[seed.laneIndex] ?? -5.6
        : this.scenarioDef.laneCenters[seed.laneIndex] ?? 1.85;
      const z = -seed.zOffsetFromStart;
      group.position.set(x, 0, z);
      if (seed.opposing) {
        group.rotation.y = Math.PI;
      }
      this.scene.add(group);
      this.trafficActors.push({
        id: seed.id,
        type: seed.type,
        label: seed.label,
        mesh: group,
        laneIndex: seed.laneIndex,
        x,
        z,
        speedMph: seed.speedMph,
        baseSpeedMph: seed.speedMph,
        opposing: Boolean(seed.opposing),
        lightbarRed,
        lightbarBlue,
      });
    }

    this.cameraInitialized = false;
    return this.scenarioDef;
  }

  public triggerConflictEvent(egoZ: number): { label: string; zAheadMeters: number } {
    if (this.conflictEntity) {
      this.scene.remove(this.conflictEntity.mesh);
      this.conflictEntity = null;
    }

    const aheadDist = 74;
    const conflictZ = egoZ - aheadDist;
    const hazardMesh = buildBridgeConflictHazard(this.textures);
    const laneX = this.scenarioDef.laneCenters[1]; // Blocks Right Lane (Lane 2)
    hazardMesh.position.set(laneX, 0, conflictZ);
    this.scene.add(hazardMesh);
    this.conflictEntity = {
      active: true,
      resolved: false,
      label: 'Bay Bridge Lane Closure',
      type: 'HAZARD',
      x: laneX,
      z: conflictZ,
      mesh: hazardMesh,
    };
    return { label: this.scenarioDef.conflictName, zAheadMeters: aheadDist };
  }

  public clearConflictEvent(): void {
    if (this.conflictEntity) {
      this.scene.remove(this.conflictEntity.mesh);
      this.conflictEntity = null;
    }
  }

  public hasActiveConflict(): boolean {
    return Boolean(this.conflictEntity?.active && !this.conflictEntity.resolved);
  }

  public stepAndRender(params: {
    dt: number;
    isRunning: boolean;
    ego: EgoVisualInput;
    cameras: VirtualCameraSpec[];
  }): PerceptionFrame {
    const { dt, isRunning, ego, cameras } = params;
    const clampedDt = Math.min(dt, 0.1);
    if (isRunning) {
      this.elapsedSec += clampedDt;
      // Scroll predicted trajectory chevrons forward smoothly in sync with vehicle speed
      const speedMps = ego.speedMph * 0.44704;
      this.textures.trajectoryChevron.offset.y =
        (this.textures.trajectoryChevron.offset.y - speedMps * clampedDt * 0.22) % 1;
    }

    const egoZ = -ego.distanceTraveledMeters;
    const egoX = ego.lateralOffsetMeters;

    // 1. Update Honda Prelude Hero transform & animations
    this.prelude.root.position.set(egoX, 0, egoZ);
    this.prelude.root.rotation.y = ego.headingRad;
    this.prelude.updateVisuals({
      wheelRotationRad: ego.wheelRotationRad,
      steeringAngleDeg: ego.steeringAngleDeg,
      braking: ego.braking,
      turnSignal: ego.turnSignal,
      elapsedSec: this.elapsedSec,
      autonomyActive: ego.autonomyActive,
    });

    // Move sun shadow frustum with hero car
    this.sunLight.position.set(egoX + 24, 56, egoZ + 26);
    this.sunLight.target.position.set(egoX, 0, egoZ - 16);
    this.sunLight.target.updateMatrixWorld();

    // Update predicted blue trajectory ribbon + lane-boundary rails + amber turn-signal strips
    const targetLaneX = this.scenarioDef.laneCenters[ego.laneIndex] ?? egoX;
    this.trajectoryGroup.position.set(
      THREE.MathUtils.lerp(this.trajectoryGroup.position.x, targetLaneX, 0.09),
      0,
      egoZ
    );
    const blinkOn = Math.floor(this.elapsedSec * 2.8) % 2 === 0;
    this.leftSignalStrip.visible = ego.turnSignal === 'LEFT' && blinkOn;
    this.rightSignalStrip.visible = ego.turnSignal === 'RIGHT' && blinkOn;
    this.trajectoryGroup.visible =
      this.viewMode.kind === 'ROUTE_OVERVIEW' ||
      this.viewMode.kind === 'SURROUNDINGS' ||
      this.viewMode.kind === 'DRIVE_CHASE';

    // 2. Update Traffic Actors
    for (const actor of this.trafficActors) {
      if (isRunning) {
        let effectiveMph = actor.baseSpeedMph;
        // Slow down if conflict ahead in same lane
        if (
          !actor.opposing &&
          this.conflictEntity &&
          this.conflictEntity.active &&
          Math.abs(actor.x - this.conflictEntity.x) < 1.8
        ) {
          const distToConf = actor.z - this.conflictEntity.z;
          if (distToConf > 6 && distToConf < 28) {
            effectiveMph = 0;
          }
        }

        actor.speedMph = THREE.MathUtils.lerp(actor.speedMph, effectiveMph, Math.min(1, clampedDt * 3.5));
        const mps = actor.speedMph * 0.44704;
        actor.z += actor.opposing ? mps * clampedDt : -mps * clampedDt;

        // Loop traffic smoothly around ego vehicle so corridor remains lively
        if (!actor.opposing && actor.z > egoZ + 80) {
          actor.z = egoZ - 260 - Math.random() * 140;
        } else if (actor.opposing && actor.z > egoZ + 95) {
          actor.z = egoZ - 320 - Math.random() * 120;
        }
        actor.mesh.position.set(actor.x, 0, actor.z);
      }
    }

    // 3. Mark bridge hazard resolved once Prelude clears work zone
    if (this.conflictEntity && egoZ < this.conflictEntity.z - 18) {
      this.conflictEntity.resolved = true;
    }

    // 4. Update Active Camera
    this.updateActiveCamera(ego, cameras, clampedDt);

    // 5. Render frame if attached to DOM
    if (this.containerEl) {
      this.renderer.render(this.scene, this.camera);
    }

    // 6. Compute live Perception Metadata + 3D-to-2D Bounding Projections + Parking Proximity
    return this.computePerceptionFrame(ego, cameras);
  }

  private updateActiveCamera(ego: EgoVisualInput, cameras: VirtualCameraSpec[], dt: number): void {
    const egoX = ego.lateralOffsetMeters;
    const egoZ = -ego.distanceTraveledMeters;
    const dampAlpha = this.cameraInitialized ? 1 - Math.exp(-7.5 * dt) : 1;

    if (this.viewMode.kind === 'HERO_THREE_QUARTER') {
      const targetFov = 38;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, dampAlpha);
        this.camera.updateProjectionMatrix();
      }
      _camPos.set(egoX - 4.35, 1.78, egoZ - 5.15);
      _camTarget.set(egoX + 0.1, 0.78, egoZ + 0.2);
      this.camera.position.lerp(_camPos, dampAlpha);
      this.camera.lookAt(_camTarget);
    } else if (this.viewMode.kind === 'DRIVE_CHASE') {
      // Elevated semantic FSD perspective showing Prelude, blue lane rails, predicted trajectory & clay traffic
      const speedFovBoost = Math.min(4.5, ego.speedMph * 0.08);
      const targetFov = 48 + speedFovBoost;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, dampAlpha);
        this.camera.updateProjectionMatrix();
      }
      _camPos.set(egoX * 0.94, 4.45, egoZ + 8.6);
      _camTarget.set(egoX, 0.9, egoZ - 22);
      this.camera.position.lerp(_camPos, dampAlpha);
      this.camera.lookAt(_camTarget);
    } else if (this.viewMode.kind === 'SURROUNDINGS') {
      if (Math.abs(this.camera.fov - 54) > 0.1) {
        this.camera.fov = 54;
        this.camera.updateProjectionMatrix();
      }
      _camPos.set(egoX, 7.8, egoZ + 12.2);
      _camTarget.set(egoX, 0.8, egoZ - 18);
      this.camera.position.lerp(_camPos, dampAlpha);
      this.camera.lookAt(_camTarget);
    } else if (this.viewMode.kind === 'ROUTE_OVERVIEW') {
      if (Math.abs(this.camera.fov - 48) > 0.1) {
        this.camera.fov = 48;
        this.camera.updateProjectionMatrix();
      }
      _camPos.set(egoX + 20, 26, egoZ + 28);
      _camTarget.set(egoX - 2, 0.5, egoZ - 42);
      this.camera.position.lerp(_camPos, dampAlpha);
      this.camera.lookAt(_camTarget);
    } else if (this.viewMode.kind === 'PARKING_360') {
      if (Math.abs(this.camera.fov - 50) > 0.1) {
        this.camera.fov = 50;
        this.camera.updateProjectionMatrix();
      }
      _camPos.set(egoX, 15.5, egoZ + 1.4);
      _camTarget.set(egoX, 0, egoZ - 0.5);
      this.camera.position.lerp(_camPos, dampAlpha);
      this.camera.lookAt(_camTarget);
    } else if (this.viewMode.kind === 'VEHICLE_CAMERA' || this.viewMode.kind === 'PARKING_CAMERA') {
      const spec = getCameraById(cameras, this.viewMode.cameraId);
      if (Math.abs(this.camera.fov - spec.fovDeg) > 0.1) {
        this.camera.fov = spec.fovDeg;
        this.camera.updateProjectionMatrix();
      }
      _egoQuat.setFromAxisAngle(_upAxis, ego.headingRad);
      _camPos.set(spec.position[0], spec.position[1], spec.position[2]).applyQuaternion(_egoQuat);
      _camPos.x += egoX;
      _camPos.z += egoZ;

      _camTarget.set(spec.lookAtOffset[0], spec.lookAtOffset[1], spec.lookAtOffset[2]).applyQuaternion(_egoQuat);
      _camTarget.x += egoX;
      _camTarget.z += egoZ;

      this.camera.position.copy(_camPos);
      this.camera.lookAt(_camTarget);
    }

    this.camera.updateMatrixWorld();
    this.cameraInitialized = true;
  }

  private projectBox(worldX: number, worldY: number, worldZ: number, objWidth: number, objHeight: number) {
    _worldPt.set(worldX, worldY, worldZ);
    _projPt.copy(_worldPt).project(this.camera);
    const inFront = _projPt.z >= -1 && _projPt.z <= 1;
    const x = (_projPt.x + 1) * 0.5;
    const y = (1 - _projPt.y) * 0.5;
    const dist = Math.max(4, this.camera.position.distanceTo(_worldPt));
    const scale = 12 / dist;
    const w = Math.min(0.42, Math.max(0.055, objWidth * scale * 0.16));
    const h = Math.min(0.48, Math.max(0.06, objHeight * scale * 0.2));
    const visible = inFront && x > 0.02 && x < 0.98 && y > 0.04 && y < 0.94;
    return { x, y, w, h, visible };
  }

  private computePerceptionFrame(ego: EgoVisualInput, cameras: VirtualCameraSpec[]): PerceptionFrame {
    const egoX = ego.lateralOffsetMeters;
    const egoZ = -ego.distanceTraveledMeters;
    const laneWidth = 3.6;

    const visibleObjects: DetectedObject2D[] = [];
    const hazards: string[] = [];

    let frontDistM = 42;
    let rearDistM = 36;
    let leftDistM = 11.5;
    let rightDistM = Math.max(0.9, 4.1 - egoX);

    let leftLaneClear = ego.laneIndex > 0;
    let rightLaneClear = ego.laneIndex < this.scenarioDef.laneCenters.length - 1;

    // 1. Traffic vehicles
    for (const actor of this.trafficActors) {
      const dz = egoZ - actor.z;
      const dx = actor.x - egoX;
      const dist = Math.hypot(dx, dz);
      if (dist > 140) continue;

      const laneOffset = dx / laneWidth;

      if (Math.abs(dx) < 1.65) {
        if (dz > 2.2) frontDistM = Math.min(frontDistM, Math.max(0.5, dz - 4.4));
        if (dz < -2.2) rearDistM = Math.min(rearDistM, Math.max(0.5, Math.abs(dz) - 4.4));
      }
      if (Math.abs(dz) < 5.5) {
        if (dx < -1.1) leftDistM = Math.min(leftDistM, Math.max(0.4, Math.abs(dx) - 1.9));
        if (dx > 1.1) rightDistM = Math.min(rightDistM, Math.max(0.4, dx - 1.9));
      }

      if (!actor.opposing && dz > -16 && dz < 34) {
        if (laneOffset < -0.55 && laneOffset > -1.45) leftLaneClear = false;
        if (laneOffset > 0.55 && laneOffset < 1.45) rightLaneClear = false;
      }

      if (dz > -24 && dz < 115) {
        const threatLevel: DetectedObject2D['threatLevel'] =
          !actor.opposing && Math.abs(laneOffset) < 0.6 && dz > 0 && dz < 22
            ? 'CRITICAL'
            : !actor.opposing && Math.abs(laneOffset) < 0.65 && dz > 0 && dz < 42
              ? 'CAUTION'
              : 'NOMINAL';
        visibleObjects.push({
          id: actor.id,
          type: actor.type,
          label: actor.label,
          distanceMeters: dist,
          laneOffset,
          relativeSpeedMph: actor.opposing ? -(actor.speedMph + ego.speedMph) : actor.speedMph - ego.speedMph,
          confidence: Math.max(0.76, Math.min(0.99, 0.99 - dist * 0.0014)),
          screenBox: this.projectBox(
            actor.x,
            actor.type === 'TRUCK' ? 1.55 : 0.9,
            actor.z,
            2.0,
            actor.type === 'TRUCK' ? 2.6 : 1.5
          ),
          threatLevel,
        });
      }
    }

    // 2. Active Conflict Entity (Bay Bridge lane closure)
    if (this.conflictEntity && this.conflictEntity.active && !this.conflictEntity.resolved) {
      const dz = egoZ - this.conflictEntity.z;
      const dx = this.conflictEntity.x - egoX;
      const dist = Math.hypot(dx, dz);
      const laneOffset = dx / laneWidth;

      if (Math.abs(dx) < 2.2 && dz > 0) {
        frontDistM = Math.min(frontDistM, Math.max(0.6, dz - 5.2));
      }
      if (dz > -12 && dz < 120) {
        hazards.push(`${this.conflictEntity.label} (${Math.round(dist)}m ahead)`);
        visibleObjects.push({
          id: 'CONFLICT-01',
          type: this.conflictEntity.type,
          label: this.conflictEntity.label,
          distanceMeters: Math.max(1, dz),
          laneOffset,
          relativeSpeedMph: -ego.speedMph,
          confidence: 0.98,
          screenBox: this.projectBox(this.conflictEntity.x, 1.5, this.conflictEntity.z, 2.6, 2.7),
          threatLevel: dist < 48 ? 'CRITICAL' : 'CAUTION',
        });
      }
    }

    const metersToFeet = (m: number) => Number((m * 3.28084).toFixed(1));
    const frontFt = metersToFeet(frontDistM);
    const rearFt = metersToFeet(rearDistM);
    const leftFt = metersToFeet(leftDistM);
    const rightFt = metersToFeet(rightDistM);

    const minFt = Math.min(frontFt, rearFt, leftFt, rightFt);
    const nearestZone: PerceptionFrame['proximity']['nearestZone'] =
      minFt > 18
        ? 'CLEAR'
        : minFt === frontFt
          ? 'FRONT'
          : minFt === rearFt
            ? 'REAR'
            : minFt === leftFt
              ? 'LEFT'
              : 'RIGHT';

    const healthyCameraCount = cameras.filter((c) => c.health === 'HEALTHY').length;

    const activeCameraId: PerceptionFrame['activeCameraId'] =
      this.viewMode.kind === 'VEHICLE_CAMERA' || this.viewMode.kind === 'PARKING_CAMERA'
        ? this.viewMode.cameraId
        : 'SURROUNDINGS';

    return {
      timestampMs: Date.now(),
      activeCameraId,
      visibleObjects,
      laneConfidence: healthyCameraCount >= 7 ? 0.98 : 0.85,
      egoLaneIndex: ego.laneIndex,
      laneCount: this.scenarioDef.laneCenters.length,
      leftLaneClear,
      rightLaneClear,
      roadCondition:
        this.conflictEntity?.active && !this.conflictEntity.resolved ? 'WORK_ZONE' : 'DRY_CLEAR',
      trafficSignalState: 'NONE',
      distanceToSignalMeters: null,
      hazards,
      proximity: {
        frontFt,
        rearFt,
        leftFt,
        rightFt,
        nearestZone,
      },
      healthyCameraCount,
      totalCameraCount: cameras.length,
    };
  }

  private clearWorldObjects(): void {
    if (this.worldGroup) {
      this.scene.remove(this.worldGroup);
      this.worldGroup = null;
    }
    for (const t of this.trafficActors) {
      this.scene.remove(t.mesh);
    }
    this.trafficActors = [];
    this.clearConflictEvent();
  }

  public dispose(): void {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.clearWorldObjects();
    this.textures.dispose();
    this.renderer.dispose();
  }
}
