import * as THREE from 'three';
import type { CameraId, PerceptionFrame, VirtualCameraSpec, VisibleObject } from '../cameras';
import type { VehicleTelemetryState } from '../vehicle-adapter';
import { getCorridorZoneAt, getScenarioDefinition, type ScenarioDefinition } from '../../scenarios/san-francisco';

export type ViewportCameraMode =
  | { kind: 'DRIVE_CHASE' }
  | { kind: 'SURROUNDINGS' }
  | { kind: 'VEHICLE_CAMERA'; cameraId: CameraId }
  | { kind: 'ROUTE_OVERVIEW' }
  | { kind: 'PARKING_360' }
  | { kind: 'PARKING_CAMERA'; cameraId: CameraId };

interface TrafficActor {
  id: string;
  mesh: THREE.Group;
  laneIndex: number; // 0 = left (-1.8m), 1 = right (+1.8m)
  zOffset: number;
  speedMps: number;
}

const LANE_WIDTH = 3.6;
const ROAD_HALF_WIDTH = 4.2;

function laneCenterX(laneIndex: number): number {
  return laneIndex === 0 ? -LANE_WIDTH / 2 : LANE_WIDTH / 2;
}

function createCoupeGroup(bodyColor: number, isHero: boolean): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  leftBlinker?: THREE.Mesh;
  rightBlinker?: THREE.Mesh;
} {
  const group = new THREE.Group();
  const wheels: THREE.Mesh[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: isHero ? 0.28 : 0.45,
    metalness: isHero ? 0.45 : 0.25,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.12,
    metalness: 0.65,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.85,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd4d4d8,
    roughness: 0.25,
    metalness: 0.85,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.65,
    metalness: 0.2,
  });

  // 1. Lower sculpted chassis
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.56, 4.35), bodyMat);
  lower.position.set(0, 0.52, 0);
  lower.castShadow = true;
  lower.receiveShadow = true;
  group.add(lower);

  // 2. Aerodynamic hood wedge
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.22, 1.45), bodyMat);
  hood.position.set(0, 0.78, 1.25);
  hood.rotation.x = 0.08;
  group.add(hood);

  // 3. Fastback cabin glasshouse
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.52, 2.05), glassMat);
  cabin.position.set(0, 1.02, -0.25);
  group.add(cabin);

  // 4. Painted roof cap
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 1.55), bodyMat);
  roof.position.set(0, 1.29, -0.28);
  group.add(roof);

  // 5. Rear splitter / bumper accent
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.14, 0.18), trimMat);
  splitter.position.set(0, 0.28, -2.14);
  group.add(splitter);

  // 6. 4 wheels (tire + alloy hub)
  const wheelOffsets: Array<[number, number, number]> = [
    [-0.9, 0.34, 1.38],
    [0.9, 0.34, 1.38],
    [-0.9, 0.34, -1.35],
    [0.9, 0.34, -1.35],
  ];
  const tireGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 18);
  const rimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.25, 12);
  for (const [wx, wy, wz] of wheelOffsets) {
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.position.set(wx, wy, wz);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    tire.add(rim);
    group.add(tire);
    wheels.push(tire);
  }

  // 7. Headlights & Taillights
  const headMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const headBar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.09, 0.06), headMat);
  headBar.position.set(0, 0.62, 2.18);
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.1, 0.06), tailMat);
  tailBar.position.set(0, 0.68, -2.18);
  group.add(headBar, tailBar);

  if (!isHero) {
    return { group, wheels };
  }

  // 8. Hero Prelude autonomy sensor bar + amber turn blinkers
  const sensorPod = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.06, 0.18),
    new THREE.MeshBasicMaterial({ color: 0x06b6d4 })
  );
  sensorPod.position.set(0, 1.35, 0.3);
  group.add(sensorPod);

  const leftBlinker = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.08, 0.12),
    new THREE.MeshBasicMaterial({ color: 0x334155 })
  );
  leftBlinker.position.set(-0.84, 0.62, -2.17);
  const rightBlinker = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.08, 0.12),
    new THREE.MeshBasicMaterial({ color: 0x334155 })
  );
  rightBlinker.position.set(0.84, 0.62, -2.17);
  group.add(leftBlinker, rightBlinker);

  return { group, wheels, leftBlinker, rightBlinker };
}

export class SimulatorEngine {
  private container: HTMLElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private resizeObserver: ResizeObserver | null = null;
  private mode: ViewportCameraMode = { kind: 'DRIVE_CHASE' };
  private scenario: ScenarioDefinition = getScenarioDefinition('san-francisco');

  private heroGroup: THREE.Group;
  private heroWheels: THREE.Mesh[] = [];
  private leftBlinker?: THREE.Mesh;
  private rightBlinker?: THREE.Mesh;

  private worldScrollGroup: THREE.Group;
  private hazardGroup: THREE.Group;
  private trafficActors: TrafficActor[] = [];
  private buildingSegments: THREE.Mesh[] = [];
  private dashStrips: THREE.Mesh[] = [];

  public readonly isSoftwareGl: boolean;
  private disposed = false;

  constructor() {
    this.isSoftwareGl = this.detectSoftwareWebGL();
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe6eaf0);
    this.scene.fog = new THREE.Fog(0xe6eaf0, 48, 165);

    this.camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.2, 240);
    this.camera.position.set(0, 4.2, -9.5);

    // Clean architectural studio lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.35);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffffff, 1.25);
    sun.position.set(18, 32, 16);
    this.scene.add(sun);

    const fill = new THREE.DirectionalLight(0xbae6fd, 0.45);
    fill.position.set(-16, 12, -14);
    this.scene.add(fill);

    // Static ground & road ribbon
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 320),
      new THREE.MeshStandardMaterial({ color: 0xdce2ea, roughness: 0.96, metalness: 0 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.02, 70);
    this.scene.add(ground);

    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, 320),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88, metalness: 0.05 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, 70);
    this.scene.add(road);

    // Curbs
    const curbGeo = new THREE.BoxGeometry(0.35, 0.14, 320);
    const curbMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 });
    const leftCurb = new THREE.Mesh(curbGeo, curbMat);
    leftCurb.position.set(-ROAD_HALF_WIDTH - 0.18, 0.07, 70);
    const rightCurb = new THREE.Mesh(curbGeo, curbMat);
    rightCurb.position.set(ROAD_HALF_WIDTH + 0.18, 0.07, 70);
    this.scene.add(leftCurb, rightCurb);

    // Scrolling world group (lane dashes + architectural blocks)
    this.worldScrollGroup = new THREE.Group();
    this.scene.add(this.worldScrollGroup);

    const dashGeo = new THREE.PlaneGeometry(0.16, 3.2);
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    for (let z = -30; z < 170; z += 9) {
      const dash = new THREE.Mesh(dashGeo, dashMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(0, 0.015, z);
      this.worldScrollGroup.add(dash);
      this.dashStrips.push(dash);
    }

    // Clay architectural SF corridor buildings along both sides
    const bldgMatA = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.9, metalness: 0.02 });
    const bldgMatB = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.92, metalness: 0.02 });
    for (let i = 0; i < 24; i++) {
      const z = -20 + i * 8.5;
      const hL = 8 + ((i * 7) % 18);
      const hR = 10 + ((i * 11) % 22);
      const leftB = new THREE.Mesh(
        new THREE.BoxGeometry(7.2, hL, 6.8),
        i % 2 === 0 ? bldgMatA : bldgMatB
      );
      leftB.position.set(-10.5, hL / 2, z);
      const rightB = new THREE.Mesh(
        new THREE.BoxGeometry(7.2, hR, 6.8),
        i % 2 === 0 ? bldgMatB : bldgMatA
      );
      rightB.position.set(10.5, hR / 2, z);
      this.worldScrollGroup.add(leftB, rightB);
      this.buildingSegments.push(leftB, rightB);
    }

    // Hero Honda Prelude
    const hero = createCoupeGroup(0xf8fafc, true);
    this.heroGroup = hero.group;
    this.heroWheels = hero.wheels;
    this.leftBlinker = hero.leftBlinker;
    this.rightBlinker = hero.rightBlinker;
    this.scene.add(this.heroGroup);

    // Surrounding SF traffic cars
    const trafficPalette = [0x94a3b8, 0x64748b, 0x475569];
    const initialTraffic = [
      { id: 'TRK_01', laneIndex: 1, zOffset: 28, speedMps: 9.5 },
      { id: 'TRK_02', laneIndex: 0, zOffset: 54, speedMps: 11.2 },
      { id: 'TRK_03', laneIndex: 1, zOffset: 88, speedMps: 10.4 },
      { id: 'TRK_04', laneIndex: 0, zOffset: -18, speedMps: 10.1 },
    ];
    initialTraffic.forEach((cfg, idx) => {
      const actor = createCoupeGroup(trafficPalette[idx % trafficPalette.length], false);
      actor.group.position.set(laneCenterX(cfg.laneIndex), 0, cfg.zOffset);
      this.scene.add(actor.group);
      this.trafficActors.push({
        id: cfg.id,
        mesh: actor.group,
        laneIndex: cfg.laneIndex,
        zOffset: cfg.zOffset,
        speedMps: cfg.speedMps,
      });
    });

    // Dynamic work-zone hazard cone barrier (visible when conflictActive)
    this.hazardGroup = new THREE.Group();
    const coneGeo = new THREE.ConeGeometry(0.26, 0.72, 12);
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 });
    for (let i = 0; i < 4; i++) {
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(laneCenterX(1) + (i - 1.5) * 0.65, 0.36, 22 + i * 2.2);
      this.hazardGroup.add(cone);
    }
    this.hazardGroup.visible = false;
    this.scene.add(this.hazardGroup);
  }

  private detectSoftwareWebGL(): boolean {
    if (typeof document === 'undefined') return true;
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  public getScenarioDefinition(): ScenarioDefinition {
    return this.scenario;
  }

  public attachViewport(el: HTMLElement | null, mode: ViewportCameraMode): void {
    this.mode = mode;
    if (this.container === el && this.renderer) {
      return;
    }

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    if (this.renderer && this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
    }

    this.container = el;
    if (!el) return;

    if (!this.renderer) {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    }

    const w = Math.max(1, el.clientWidth || 640);
    const h = Math.max(1, el.clientHeight || 480);
    this.renderer.setSize(w, h, true);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    el.appendChild(this.renderer.domElement);

    this.resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const rw = Math.max(1, Math.floor(entry.contentRect.width));
        const rh = Math.max(1, Math.floor(entry.contentRect.height));
        if (this.renderer) {
          this.renderer.setSize(rw, rh, true);
          this.camera.aspect = rw / rh;
          this.camera.updateProjectionMatrix();
        }
      }
    });
    this.resizeObserver.observe(el);
  }

  public updateViewportMode(mode: ViewportCameraMode): void {
    this.mode = mode;
  }

  public stepAndRender(params: {
    dtSec: number;
    vehicle: VehicleTelemetryState;
    cameras: VirtualCameraSpec[];
    selectedCameraId: CameraId | 'SURROUNDINGS';
    conflictActive: boolean;
    running: boolean;
    timeMs: number;
  }): PerceptionFrame {
    const { dtSec, vehicle, cameras, selectedCameraId, conflictActive, running, timeMs } = params;

    // Move hero laterally according to adapter
    const heroX = laneCenterX(1) + vehicle.laneOffsetMeters;
    this.heroGroup.position.set(heroX, 0, 0);
    this.heroGroup.rotation.y = -vehicle.steerAngleRad * 0.5;

    // Spin wheels proportionally to speed
    const speedMps = vehicle.speedMph * 0.44704;
    const wheelDelta = (speedMps * dtSec) / 0.34;
    for (const w of this.heroWheels) {
      w.rotation.x += wheelDelta;
    }

    // Blinkers
    const blinkOn = Math.floor(timeMs / 350) % 2 === 0;
    if (this.leftBlinker) {
      (this.leftBlinker.material as THREE.MeshBasicMaterial).color.setHex(
        vehicle.turnSignal === 'LEFT' && blinkOn ? 0xf59e0b : 0x334155
      );
    }
    if (this.rightBlinker) {
      (this.rightBlinker.material as THREE.MeshBasicMaterial).color.setHex(
        vehicle.turnSignal === 'RIGHT' && blinkOn ? 0xf59e0b : 0x334155
      );
    }

    // Scroll world dashes and buildings relative to distance traveled
    const modDash = vehicle.distanceTraveledMeters % 9;
    this.dashStrips.forEach((d, idx) => {
      d.position.z = -30 + idx * 9 - modDash;
    });
    const modBldg = vehicle.distanceTraveledMeters % 8.5;
    this.buildingSegments.forEach((b, idx) => {
      const pairIdx = Math.floor(idx / 2);
      b.position.z = -20 + pairIdx * 8.5 - modBldg;
    });

    // Update surrounding traffic smoothly
    for (const actor of this.trafficActors) {
      const relSpeed = running ? actor.speedMps - speedMps : 2.5;
      actor.zOffset += relSpeed * dtSec;
      if (actor.zOffset < -34) actor.zOffset = 115;
      if (actor.zOffset > 125) actor.zOffset = -26;
      actor.mesh.position.set(laneCenterX(actor.laneIndex), 0, actor.zOffset);
    }

    this.hazardGroup.visible = conflictActive;

    // Position camera based on active ViewportCameraMode
    this.applyCameraMode(cameras, heroX, timeMs);

    if (this.renderer && !this.disposed) {
      this.renderer.render(this.scene, this.camera);
    }

    return this.buildPerceptionFrame({
      vehicle,
      cameras,
      selectedCameraId,
      conflictActive,
      timeMs,
    });
  }

  private applyCameraMode(cameras: VirtualCameraSpec[], heroX: number, timeMs: number): void {
    const m = this.mode;
    if (m.kind === 'DRIVE_CHASE') {
      this.camera.fov = 48;
      this.camera.position.set(heroX * 0.7, 3.9, -9.2);
      this.camera.lookAt(heroX * 0.6, 1.15, 16);
    } else if (m.kind === 'SURROUNDINGS') {
      this.camera.fov = 52;
      this.camera.position.set(heroX - 4.8, 6.2, -10.5);
      this.camera.lookAt(heroX, 0.8, 12);
    } else if (m.kind === 'ROUTE_OVERVIEW') {
      this.camera.fov = 50;
      this.camera.position.set(0, 26, -18);
      this.camera.lookAt(0, 0, 26);
    } else if (m.kind === 'PARKING_360') {
      this.camera.fov = 44;
      const angle = (timeMs * 0.0002) % (Math.PI * 2);
      this.camera.position.set(heroX + Math.sin(angle) * 2.5, 13.5, Math.cos(angle) * 2.5);
      this.camera.lookAt(heroX, 0.5, 0);
    } else if (m.kind === 'VEHICLE_CAMERA' || m.kind === 'PARKING_CAMERA') {
      const spec = cameras.find((c) => c.id === m.cameraId) ?? cameras[0];
      this.camera.fov = Math.max(32, Math.min(82, spec.fovDeg * 0.78));
      this.camera.position.set(
        heroX + spec.position[0],
        spec.position[1],
        spec.position[2]
      );
      this.camera.lookAt(
        heroX + spec.lookOffset[0],
        spec.lookOffset[1],
        spec.lookOffset[2]
      );
    }
    this.camera.updateProjectionMatrix();
  }

  private buildPerceptionFrame(params: {
    vehicle: VehicleTelemetryState;
    cameras: VirtualCameraSpec[];
    selectedCameraId: CameraId | 'SURROUNDINGS';
    conflictActive: boolean;
    timeMs: number;
  }): PerceptionFrame {
    const { vehicle, cameras, selectedCameraId, conflictActive, timeMs } = params;
    const zone = getCorridorZoneAt('san-francisco', vehicle.distanceTraveledMeters);
    const egoLaneIndex = vehicle.laneOffsetMeters < -1.6 ? 0 : 1;

    const visibleObjects: VisibleObject[] = this.trafficActors
      .filter((a) => a.zOffset > 3 && a.zOffset < 75)
      .map((a) => {
        const proj = a.mesh.position.clone().add(new THREE.Vector3(0, 0.7, 0)).project(this.camera);
        const visible = proj.z > -1 && proj.z < 1 && Math.abs(proj.x) < 1.1 && Math.abs(proj.y) < 1.1;
        const sizeScale = Math.max(0.05, Math.min(0.24, 2.8 / Math.max(5, a.zOffset)));
        return {
          id: a.id,
          type: 'VEHICLE',
          distanceMeters: a.zOffset,
          laneIndex: a.laneIndex,
          threatLevel: a.zOffset < 16 && a.laneIndex === egoLaneIndex ? 'HIGH' : a.zOffset < 28 ? 'MEDIUM' : 'LOW',
          confidence: 0.96,
          screenBox: {
            visible,
            x: (proj.x + 1) * 0.5,
            y: (1 - proj.y) * 0.5,
            w: sizeScale,
            h: sizeScale * 0.9,
          },
        };
      });

    if (conflictActive) {
      const proj = new THREE.Vector3(laneCenterX(1), 0.5, 23).project(this.camera);
      visibleObjects.push({
        id: 'HAZARD_WORK_ZONE',
        type: 'WORK_CONE',
        distanceMeters: 22,
        laneIndex: 1,
        threatLevel: 'HIGH',
        confidence: 0.98,
        screenBox: {
          visible: proj.z > -1 && proj.z < 1,
          x: (proj.x + 1) * 0.5,
          y: (1 - proj.y) * 0.5,
          w: 0.14,
          h: 0.11,
        },
      });
    }

    const leftOccupied = this.trafficActors.some(
      (a) => a.laneIndex === 0 && a.zOffset > -8 && a.zOffset < 16
    );
    const rightOccupied =
      conflictActive ||
      this.trafficActors.some((a) => a.laneIndex === 1 && a.zOffset > -8 && a.zOffset < 16);

    const frontCar = this.trafficActors
      .filter((a) => a.laneIndex === egoLaneIndex && a.zOffset > 0)
      .sort((a, b) => a.zOffset - b.zOffset)[0];
    const rearCar = this.trafficActors
      .filter((a) => a.laneIndex === egoLaneIndex && a.zOffset < 0)
      .sort((a, b) => b.zOffset - a.zOffset)[0];

    const frontFt = Number(
      ((conflictActive && egoLaneIndex === 1 ? 22 : frontCar?.zOffset ?? 30) * 3.28084).toFixed(1)
    );
    const rearFt = Number((Math.abs(rearCar?.zOffset ?? -24) * 3.28084).toFixed(1));
    const leftFt = leftOccupied ? 5.2 : 18.0;
    const rightFt = rightOccupied ? 6.4 : 14.5;
    const minFt = Math.min(frontFt, rearFt, leftFt, rightFt);
    const nearestZone =
      minFt > 25
        ? 'CLEAR'
        : minFt === frontFt
          ? 'FRONT'
          : minFt === rearFt
            ? 'REAR'
            : minFt === leftFt
              ? 'LEFT'
              : 'RIGHT';

    // Periodic corridor traffic signal simulation
    const cycleSec = (timeMs / 1000) % 24;
    const trafficSignalState =
      cycleSec < 14 ? 'GREEN' : cycleSec < 17 ? 'YELLOW' : 'RED';
    const signalModDist = 320 - (vehicle.distanceTraveledMeters % 320);

    const healthyCameraCount = cameras.filter((c) => c.health === 'HEALTHY').length;
    const hazards: string[] = [];
    if (conflictActive) hazards.push(this.scenario.conflictName);
    if (healthyCameraCount < 8) hazards.push(`${8 - healthyCameraCount} camera feed degraded/offline`);

    return {
      timestampMs: Date.now(),
      activeCameraId: selectedCameraId,
      visibleObjects,
      laneConfidence: healthyCameraCount >= 6 ? 0.97 : 0.62,
      egoLaneIndex,
      laneCount: 2,
      leftLaneClear: !leftOccupied,
      rightLaneClear: !rightOccupied,
      roadCondition: zone.roadCondition,
      trafficSignalState: signalModDist < 95 ? trafficSignalState : 'NONE',
      distanceToSignalMeters: signalModDist < 95 ? Math.round(signalModDist) : null,
      stopSignDistanceMeters:
        vehicle.distanceTraveledMeters > 880 && vehicle.distanceTraveledMeters < 950
          ? Math.round(950 - vehicle.distanceTraveledMeters)
          : null,
      activeStopControlLabel: null,
      trafficCongestionLevel: conflictActive ? 'HEAVY' : 'MODERATE',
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

  public dispose(): void {
    this.disposed = true;
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
  }
}
