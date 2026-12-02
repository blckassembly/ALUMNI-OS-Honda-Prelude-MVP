import * as THREE from 'three';
import type { CameraId, PerceptionFrame, VirtualCameraSpec, VisibleObject } from '../cameras';
import type { VehicleTelemetryState } from '../vehicle-adapter';
import { getCorridorZoneAt, getScenarioDefinition, type ScenarioDefinition } from '../../scenarios/san-francisco';
import {
  createDefaultCorridorGeometry,
  distToSegment2DSquared,
  getSignalStateAtTime,
  projectLatLngToRouteDistance,
  sampleRouteAtDistance,
  type ActiveRouteGeometry,
  type CorridorHazardZone,
  type RouteControlPoint,
  type RouteSample,
} from '../road-memory/routeGeometry';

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
  zOffset: number; // signed meters ahead (+) or behind (-) ego along route
  speedMps: number;
}

interface PedestrianActor {
  id: string;
  zone: CorridorHazardZone;
  mesh: THREE.Group;
  phaseOffset: number;
  baseLaneSign: number;
}

interface SignalVisual {
  ctrl: RouteControlPoint;
  redMat: THREE.MeshBasicMaterial;
  yellowMat: THREE.MeshBasicMaterial;
  greenMat: THREE.MeshBasicMaterial;
}

const LANE_WIDTH = 3.6;
const ROAD_HALF_WIDTH = 4.4;

function laneCenterX(laneIndex: number): number {
  return laneIndex === 0 ? -LANE_WIDTH / 2 : LANE_WIDTH / 2;
}

function shortestAngleDiffRad(from: number, to: number): number {
  return ((to - from + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
}

function addWireframeEdges(
  mesh: THREE.Mesh,
  lineColor = 0x475569,
  thresholdAngle = 15
): void {
  const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
  const line = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: lineColor })
  );
  mesh.add(line);
}

function createCoupeGroup(bodyColor: number, isHero: boolean): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  tailMat?: THREE.MeshBasicMaterial;
  leftBlinker?: THREE.Mesh;
  rightBlinker?: THREE.Mesh;
} {
  const group = new THREE.Group();
  const wheels: THREE.Mesh[] = [];
  const edgeHex = isHero ? 0x0f172a : 0x475569;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: isHero ? 0.42 : 0.62,
    metalness: isHero ? 0.18 : 0.08,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: isHero ? 0x1e293b : 0x334155,
    roughness: 0.16,
    metalness: 0.45,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.85,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.3,
    metalness: 0.65,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.65,
  });

  // Grounded contact shadow so the car never floats on white pavement
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(isHero ? 2.45 : 2.15, isHero ? 4.85 : 4.4),
    new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: isHero ? 0.52 : 0.34,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, 0.032, 0);
  group.add(shadowPlane);

  if (isHero) {
    // Sculpted Honda Prelude fastback side profile extruded across width (local X = -0.94..+0.94)
    const profile = new THREE.Shape();
    profile.moveTo(-2.16, 0.28); // rear lower bumper
    profile.lineTo(2.14, 0.26);  // front splitter
    profile.lineTo(2.20, 0.56);  // front nose tip
    profile.lineTo(1.78, 0.72);  // hood leading edge
    profile.lineTo(0.84, 0.86);  // cowl / windshield base
    profile.lineTo(0.18, 1.32);  // windshield top
    profile.lineTo(-0.78, 1.30); // coupe roof peak
    profile.lineTo(-1.72, 0.90); // sloped fastback rear glass
    profile.lineTo(-2.14, 0.86); // trunk decklid & lip
    profile.lineTo(-2.18, 0.56); // rear fascia
    profile.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(profile, {
      depth: 1.78,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 2,
    });
    // Shape X -> local +Z (forward), Shape Y -> local +Y (up), Extrude Z -> centered on X
    bodyGeo.translate(0, 0, -0.89);
    bodyGeo.rotateY(-Math.PI / 2);

    const chassis = new THREE.Mesh(bodyGeo, bodyMat);
    addWireframeEdges(chassis, edgeHex, 18);
    group.add(chassis);

    // Grounded dark contact shadow directly under Honda Prelude
    const bodyTrimMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });

    // Physical dark outline ribs & rear panel creases (always sharp regardless of 1px WebGL line limit)
    const rearBumperLine = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.032, 0.03), bodyTrimMat);
    rearBumperLine.position.set(0, 0.56, -2.235);
    const trunkLidLine = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.024, 0.03), bodyTrimMat);
    trunkLidLine.position.set(0, 0.87, -2.205);
    const tailDivider = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.14, 0.04), bodyTrimMat);
    tailDivider.position.set(0, 0.72, -2.215);
    const cPillarL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 1.12), bodyTrimMat);
    cPillarL.position.set(0.76, 1.155, -1.25);
    cPillarL.rotation.x = -0.40;
    const cPillarR = cPillarL.clone();
    cPillarR.position.x = -0.76;
    group.add(rearBumperLine, trunkLidLine, tailDivider, cPillarL, cPillarR);

    // Smoked glass windshield + sloped fastback rear window + side greenhouse
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.05, 0.86), glassMat);
    frontGlass.position.set(0, 1.12, 0.51);
    frontGlass.rotation.x = 0.58;
    addWireframeEdges(frontGlass, 0x0f172a, 20);
    group.add(frontGlass);

    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.055, 1.06), glassMat);
    rearGlass.position.set(0, 1.16, -1.25);
    rearGlass.rotation.x = -0.40;
    addWireframeEdges(rearGlass, 0x0f172a, 20);
    group.add(rearGlass);

    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.93, 0.31, 1.38), glassMat);
    sideGlass.position.set(0, 1.04, -0.26);
    addWireframeEdges(sideGlass, 0x0f172a, 20);
    group.add(sideGlass);

    // Side wing mirrors (driver & passenger)
    const mirrorGeo = new THREE.BoxGeometry(0.20, 0.11, 0.14);
    for (const mx of [-1.04, 1.04]) {
      const mirror = new THREE.Mesh(mirrorGeo, bodyMat);
      mirror.position.set(mx, 0.90, 0.55);
      addWireframeEdges(mirror, edgeHex, 20);
      group.add(mirror);
    }

    // Sculpted rear wing lip spoiler
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.065, 0.25), bodyMat);
    spoiler.position.set(0, 0.96, -2.04);
    addWireframeEdges(spoiler, edgeHex, 15);
    group.add(spoiler);

    // Rear lower diffuser + license plate recess + Honda H badge + dual chrome exhaust tips (right side = -X)
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.18, 0.16), trimMat);
    diffuser.position.set(0, 0.29, -2.21);
    group.add(diffuser);

    const plateFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.24, 0.03),
      bodyTrimMat
    );
    plateFrame.position.set(0, 0.52, -2.235);
    group.add(plateFrame);

    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.19, 0.04),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    plate.position.set(0, 0.52, -2.245);
    group.add(plate);

    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.10, 0.04),
      bodyTrimMat
    );
    badge.position.set(0, 0.77, -2.238);
    group.add(badge);

    const pipeGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.18, 10);
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.75, roughness: 0.3 });
    for (const px of [-0.56, -0.69]) {
      const pipe = new THREE.Mesh(pipeGeo, pipeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(px, 0.25, -2.27);
      group.add(pipe);
    }
  } else {
    // Crisp traffic coupe
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.54, 4.2), bodyMat);
    lower.position.set(0, 0.5, 0);
    addWireframeEdges(lower, edgeHex, 15);
    group.add(lower);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.2, 1.38), bodyMat);
    hood.position.set(0, 0.76, 1.2);
    hood.rotation.x = 0.08;
    addWireframeEdges(hood, edgeHex, 15);
    group.add(hood);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.48, 1.95), glassMat);
    cabin.position.set(0, 1.0, -0.25);
    addWireframeEdges(cabin, edgeHex, 15);
    group.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.07, 1.48), bodyMat);
    roof.position.set(0, 1.26, -0.28);
    addWireframeEdges(roof, edgeHex, 15);
    group.add(roof);
  }

  // 4 wheels (wider stance & clear alloy hubs)
  const wheelOffsets: Array<[number, number, number]> = [
    [-0.94, 0.34, 1.36],
    [0.94, 0.34, 1.36],
    [-0.94, 0.34, -1.34],
    [0.94, 0.34, -1.34],
  ];
  const tireGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.27, 16);
  const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.28, 10);
  for (const [wx, wy, wz] of wheelOffsets) {
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.position.set(wx, wy, wz);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    tire.add(rim);
    group.add(tire);
    wheels.push(tire);
  }

  // Headlights & Taillights (split Prelude rear light cluster flush outside rear fascia)
  const headMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
  const headBar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.09, 0.06), headMat);
  headBar.position.set(0, 0.56, isHero ? 2.24 : 2.12);
  const tailBar = new THREE.Mesh(
    new THREE.BoxGeometry(isHero ? 1.66 : 1.56, 0.11, 0.07),
    tailMat
  );
  tailBar.position.set(0, 0.72, isHero ? -2.235 : -2.12);
  group.add(headBar, tailBar);

  if (!isHero) {
    return { group, wheels };
  }

  const leftBlinker = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.1, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x475569 })
  );
  leftBlinker.position.set(0.84, 0.68, -2.22);
  const rightBlinker = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.1, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x475569 })
  );
  rightBlinker.position.set(-0.84, 0.68, -2.22);
  group.add(leftBlinker, rightBlinker);

  return { group, wheels, tailMat, leftBlinker, rightBlinker };
}

function createCableCarMesh(): THREE.Group {
  const grp = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 2.6, 8.8),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 })
  );
  body.position.set(0, 1.55, 0);
  addWireframeEdges(body, 0x334155, 15);
  grp.add(body);

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.35, 8.2),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.75 })
  );
  roof.position.set(0, 2.95, 0);
  addWireframeEdges(roof, 0x334155, 15);
  grp.add(roof);
  return grp;
}

function createPedestrianMesh(): THREE.Group {
  const grp = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.75 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.24), whiteMat);
  torso.position.set(0, 1.1, 0);
  addWireframeEdges(torso, 0x1e293b, 15);
  grp.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), whiteMat);
  head.position.set(0, 1.62, 0);
  addWireframeEdges(head, 0x334155, 25);
  grp.add(head);

  const legGeo = new THREE.BoxGeometry(0.16, 0.72, 0.18);
  const legL = new THREE.Mesh(legGeo, whiteMat);
  legL.position.set(-0.11, 0.36, 0);
  addWireframeEdges(legL, 0x1e293b, 15);
  const legR = new THREE.Mesh(legGeo, whiteMat);
  legR.position.set(0.11, 0.36, 0);
  addWireframeEdges(legR, 0x1e293b, 15);
  grp.add(legL, legR);

  return grp;
}

function createConstructionBarricade(): THREE.Group {
  const grp = new THREE.Group();
  const coneGeo = new THREE.ConeGeometry(0.28, 0.78, 12);
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 });
  const coneOffsets: Array<[number, number]> = [
    [-1.1, -4.5],
    [-0.4, -2.0],
    [0.5, 0.5],
    [1.1, 3.0],
    [1.1, 6.2],
    [-0.9, 6.2],
  ];
  for (const [cx, cz] of coneOffsets) {
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(cx, 0.39, cz);
    addWireframeEdges(cone, 0x9a3412, 25);
    grp.add(cone);
  }

  // Sawhorse barricade + orange diamond construction sign
  const plank = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.36, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.6 })
  );
  plank.position.set(0.2, 0.88, 1.6);
  addWireframeEdges(plank, 0x9a3412, 15);
  grp.add(plank);

  const signPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 1.6, 8),
    new THREE.MeshStandardMaterial({ color: 0x64748b })
  );
  signPost.position.set(-0.2, 0.8, 0.3);
  grp.add(signPost);

  const diamond = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.85, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 })
  );
  diamond.position.set(-0.2, 1.55, 0.3);
  diamond.rotation.z = Math.PI / 4;
  addWireframeEdges(diamond, 0x7c2d12, 15);
  grp.add(diamond);

  return grp;
}

function createCityHallLandmark(): THREE.Group {
  const grp = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.88 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(28, 14, 34), stoneMat);
  base.position.set(0, 7, 0);
  addWireframeEdges(base, 0x475569, 15);
  grp.add(base);

  const portico = new THREE.Mesh(new THREE.BoxGeometry(6, 12, 18), stoneMat);
  portico.position.set(16, 6, 0);
  addWireframeEdges(portico, 0x475569, 15);
  grp.add(portico);

  const drum = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.6, 10, 16), stoneMat);
  drum.position.set(0, 18.5, 0);
  addWireframeEdges(drum, 0x475569, 18);
  grp.add(drum);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(7.2, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
    stoneMat
  );
  dome.position.set(0, 23.2, 0);
  addWireframeEdges(dome, 0x334155, 18);
  grp.add(dome);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.9, 6.5, 8), stoneMat);
  spire.position.set(0, 32.5, 0);
  addWireframeEdges(spire, 0x334155, 18);
  grp.add(spire);

  return grp;
}

function createDaviesSymphonyHall(): THREE.Group {
  const grp = new THREE.Group();
  const hallMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 });
  const rotunda = new THREE.Mesh(new THREE.CylinderGeometry(16, 17, 13, 20), hallMat);
  rotunda.position.set(0, 6.5, 0);
  addWireframeEdges(rotunda, 0x475569, 18);
  grp.add(rotunda);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(14, 15.8, 3.2, 20), hallMat);
  crown.position.set(0, 14.5, 0);
  addWireframeEdges(crown, 0x334155, 18);
  grp.add(crown);
  return grp;
}

function createBartCanopyGroup(): THREE.Group {
  const grp = new THREE.Group();
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.35, 11.5), roofMat);
  roof.position.set(0, 3.6, 0);
  roof.rotation.z = -0.14;
  addWireframeEdges(roof, 0x1e293b, 15);
  grp.add(roof);

  const postMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6 });
  for (const pz of [-4.6, 0, 4.6]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.5, 8), postMat);
    post.position.set(-1.3, 1.75, pz);
    grp.add(post);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.0, 9.2), new THREE.MeshStandardMaterial({ color: 0xf1f5f9 }));
  rail.position.set(0.2, 0.5, 0);
  addWireframeEdges(rail, 0x475569, 15);
  grp.add(rail);
  return grp;
}

function createSignBannerMesh(label: string, width = 5.4, height = 1.25): THREE.Mesh | null {
  if (typeof document === 'undefined') return null;
  const cvs = document.createElement('canvas');
  cvs.width = 512;
  cvs.height = 128;
  const ctx = cvs.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 120);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 48px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 66);
  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
}

function createStopStencilTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 6;
  ctx.font = 'bold 74px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText('STOP', 128, 68);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('STOP', 128, 68);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRibbonStripGeometry(
  samples: RouteSample[],
  offsetLeft: number,
  offsetRight: number,
  y: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    positions.push(
      s.x + s.rightX * offsetLeft,
      y,
      s.z + s.rightZ * offsetLeft,
      s.x + s.rightX * offsetRight,
      y,
      s.z + s.rightZ * offsetRight
    );
    if (i < samples.length - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildEdgeLineFromSamples(
  samples: RouteSample[],
  lateralOffset: number,
  y: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    positions.push(
      a.x + a.rightX * lateralOffset,
      y,
      a.z + a.rightZ * lateralOffset,
      b.x + b.rightX * lateralOffset,
      y,
      b.z + b.rightZ * lateralOffset
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geo;
}

function createStopSignGroup(stopTex: THREE.CanvasTexture | null): THREE.Group {
  const grp = new THREE.Group();
  // Note: With group.rotation.y = PI - headingRad, local -X maps to +right (passenger side)
  const rightLaneX = -laneCenterX(1);
  const rightCurbX = -(ROAD_HALF_WIDTH + 0.65);

  // Crisp pavement limit line in ego right lane
  const stopBar = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 0.025, 0.45),
    new THREE.MeshBasicMaterial({ color: 0x64748b })
  );
  stopBar.position.set(rightLaneX, 0.02, 0);
  grp.add(stopBar);

  if (stopTex) {
    const stencil = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 1.3),
      new THREE.MeshBasicMaterial({ map: stopTex, transparent: true, opacity: 0.95 })
    );
    stencil.rotation.x = -Math.PI / 2;
    stencil.rotation.z = Math.PI;
    stencil.position.set(rightLaneX, 0.022, -2.2);
    grp.add(stencil);
  }

  // White crosswalk bars just beyond the stop bar
  const barMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8 });
  for (let i = -3; i <= 3; i++) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.02, 2.2), barMat);
    stripe.position.set(i * 1.05, 0.018, 1.7);
    grp.add(stripe);
  }

  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 2.75, 10),
    new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.3, roughness: 0.5 })
  );
  post.position.set(rightCurbX, 1.375, 0.4);
  grp.add(post);

  const whiteRim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.48, 0.48, 0.05, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  whiteRim.rotation.x = Math.PI / 2;
  whiteRim.rotation.y = Math.PI / 8;
  whiteRim.position.set(rightCurbX, 2.55, 0.34);
  addWireframeEdges(whiteRim, 0x334155, 20);
  grp.add(whiteRim);

  const redOct = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.065, 8),
    new THREE.MeshBasicMaterial({ color: 0xdc2626 })
  );
  redOct.rotation.x = Math.PI / 2;
  redOct.rotation.y = Math.PI / 8;
  redOct.position.set(rightCurbX, 2.55, 0.33);
  grp.add(redOct);

  const glyph = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.14, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  glyph.position.set(rightCurbX, 2.55, 0.325);
  grp.add(glyph);

  return grp;
}

function createTrafficSignalGroup(ctrl: RouteControlPoint): {
  group: THREE.Group;
  visual: SignalVisual;
} {
  const grp = new THREE.Group();
  // Local -X maps to +right (passenger side), local +X maps to -right (driver left side)
  const rightLaneX = -laneCenterX(1);
  const rightCurbX = -(ROAD_HALF_WIDTH + 0.65);
  const leftCurbX = ROAD_HALF_WIDTH + 0.65;

  const stopBar = new THREE.Mesh(
    new THREE.BoxGeometry(7.6, 0.025, 0.42),
    new THREE.MeshBasicMaterial({ color: 0x64748b })
  );
  stopBar.position.set(0, 0.02, 0);
  grp.add(stopBar);

  // Crosswalk stripes across intersection
  const cwMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8 });
  for (let i = -3; i <= 3; i++) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.018, 2.3), cwMat);
    stripe.position.set(i * 1.08, 0.018, 1.8);
    grp.add(stripe);
  }

  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.55 });
  const mastR = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 5.1, 10), steelMat);
  mastR.position.set(rightCurbX, 2.55, 0.5);
  addWireframeEdges(mastR, 0x475569, 25);
  grp.add(mastR);

  const armR = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.13, 0.13), steelMat);
  armR.position.set(rightCurbX + 1.9, 4.95, 0.5);
  addWireframeEdges(armR, 0x475569, 25);
  grp.add(armR);

  // Opposite-side secondary mast for authentic SF two-sided intersection signal framing
  const mastL = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 4.8, 10), steelMat);
  mastL.position.set(leftCurbX, 2.4, 0.5);
  addWireframeEdges(mastL, 0x475569, 25);
  grp.add(mastL);

  const housing = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 1.28, 0.36),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 })
  );
  housing.position.set(rightLaneX, 4.55, 0.45);
  addWireframeEdges(housing, 0x1e293b, 15);
  grp.add(housing);

  const housingSide = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 1.12, 0.32),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 })
  );
  housingSide.position.set(leftCurbX - 0.18, 4.25, 0.45);
  addWireframeEdges(housingSide, 0x1e293b, 15);
  grp.add(housingSide);

  const redMat = new THREE.MeshBasicMaterial({ color: 0x991b1b });
  const yellowMat = new THREE.MeshBasicMaterial({ color: 0x92400e });
  const greenMat = new THREE.MeshBasicMaterial({ color: 0x166534 });

  const lensGeo = new THREE.SphereGeometry(0.14, 12, 12);
  const redLens = new THREE.Mesh(lensGeo, redMat);
  redLens.position.set(rightLaneX, 4.94, 0.27);
  const yellowLens = new THREE.Mesh(lensGeo, yellowMat);
  yellowLens.position.set(rightLaneX, 4.55, 0.27);
  const greenLens = new THREE.Mesh(lensGeo, greenMat);
  greenLens.position.set(rightLaneX, 4.16, 0.27);

  const lensSmallGeo = new THREE.SphereGeometry(0.11, 10, 10);
  const redLens2 = new THREE.Mesh(lensSmallGeo, redMat);
  redLens2.position.set(leftCurbX - 0.18, 4.58, 0.28);
  const yellowLens2 = new THREE.Mesh(lensSmallGeo, yellowMat);
  yellowLens2.position.set(leftCurbX - 0.18, 4.25, 0.28);
  const greenLens2 = new THREE.Mesh(lensSmallGeo, greenMat);
  greenLens2.position.set(leftCurbX - 0.18, 3.92, 0.28);

  grp.add(redLens, yellowLens, greenLens, redLens2, yellowLens2, greenLens2);

  return {
    group: grp,
    visual: { ctrl, redMat, yellowMat, greenMat },
  };
}

export class SimulatorEngine {
  private container: HTMLElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private resizeObserver: ResizeObserver | null = null;
  private mode: ViewportCameraMode = { kind: 'DRIVE_CHASE' };
  private scenario: ScenarioDefinition = getScenarioDefinition('san-francisco');
  private activeRoute: ActiveRouteGeometry = createDefaultCorridorGeometry();

  private groundMesh: THREE.Mesh;
  private routeWorldGroup: THREE.Group;
  private heroGroup: THREE.Group;
  private heroWheels: THREE.Mesh[] = [];
  private tailMat?: THREE.MeshBasicMaterial;
  private leftBlinker?: THREE.Mesh;
  private rightBlinker?: THREE.Mesh;
  private trajectoryMesh: THREE.Mesh;
  private hazardGroup: THREE.Group;
  private trafficActors: TrafficActor[] = [];
  private pedestrianActors: PedestrianActor[] = [];
  private cableCarMeshes: Array<{ zone: CorridorHazardZone; mesh: THREE.Group }> = [];
  private signalVisuals: SignalVisual[] = [];
  private stopStencilTex: THREE.CanvasTexture | null;

  private smoothedHeadingRad = 0;
  private hasSmoothedHeading = false;
  private routeBoundsCenter = { x: 0, z: 0, span: 400 };

  public readonly isSoftwareGl: boolean;
  private disposed = false;
  private fallbackCanvas: HTMLCanvasElement | null = null;

  constructor() {
    this.isSoftwareGl = this.detectSoftwareWebGL();
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf4f7fb);
    this.scene.fog = new THREE.Fog(0xf4f7fb, 85, 290);

    this.camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.2, 420);
    this.camera.position.set(0, 2.55, -7.0);

    // Balanced architectural studio lighting so bright road & cool-silver Prelude never blow out to flat white
    const hemi = new THREE.HemisphereLight(0xffffff, 0x64748b, 0.62);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffffff, 0.56);
    sun.position.set(-32, 48, -26);
    this.scene.add(sun);

    const fill = new THREE.DirectionalLight(0x93c5fd, 0.24);
    fill.position.set(36, 20, 24);
    this.scene.add(fill);

    this.stopStencilTex = createStopStencilTexture();

    // Cool architectural blueprint ground plane so white pavement & buildings pop cleanly
    this.groundMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(900, 900),
      new THREE.MeshStandardMaterial({ color: 0xdce4ef, roughness: 0.96, metalness: 0 })
    );
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.set(0, -0.05, 0);
    this.scene.add(this.groundMesh);

    this.routeWorldGroup = new THREE.Group();
    this.scene.add(this.routeWorldGroup);

    // Hero Honda Prelude in crisp sculpted slate-silver wireframe with dark ink trim
    const hero = createCoupeGroup(0xcfd9e6, true);
    this.heroGroup = hero.group;
    this.heroWheels = hero.wheels;
    this.tailMat = hero.tailMat;
    this.leftBlinker = hero.leftBlinker;
    this.rightBlinker = hero.rightBlinker;
    this.scene.add(this.heroGroup);

    // Dynamic glowing cyan trajectory ribbon projected ahead of the Prelude
    this.trajectoryMesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.68,
        side: THREE.DoubleSide,
      })
    );
    this.trajectoryMesh.frustumCulled = false;
    this.scene.add(this.trajectoryMesh);

    // Surrounding SF traffic cars rendered in crisp contrasting wireframe tones
    const trafficPalette = [0xcbd5e1, 0xe2e8f0, 0xbec9d6];
    const initialTraffic = [
      { id: 'TRK_01', laneIndex: 1, zOffset: 32, speedMps: 8.8 },
      { id: 'TRK_02', laneIndex: 0, zOffset: 58, speedMps: 10.6 },
      { id: 'TRK_03', laneIndex: 1, zOffset: 94, speedMps: 9.8 },
      { id: 'TRK_04', laneIndex: 0, zOffset: -18, speedMps: 9.5 },
    ];
    initialTraffic.forEach((cfg, idx) => {
      const actor = createCoupeGroup(trafficPalette[idx % trafficPalette.length], false);
      this.scene.add(actor.group);
      this.trafficActors.push({
        id: cfg.id,
        mesh: actor.group,
        laneIndex: cfg.laneIndex,
        zOffset: cfg.zOffset,
        speedMps: cfg.speedMps,
      });
    });

    // Dynamic work-zone hazard cone barrier (visible when conflictActive manually triggered)
    this.hazardGroup = createConstructionBarricade();
    this.hazardGroup.visible = false;
    this.scene.add(this.hazardGroup);

    this.rebuildRouteCorridor();
  }

  private detectSoftwareWebGL(): boolean {
    if (typeof document === 'undefined') return true;
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      const isSoftware = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return isSoftware;
    } catch {
      return true;
    }
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  public getScenarioDefinition(): ScenarioDefinition {
    return this.scenario;
  }

  public setRouteGeometry(route: ActiveRouteGeometry): void {
    this.activeRoute = route;
    this.hasSmoothedHeading = false;
    this.rebuildRouteCorridor();
  }

  private clearRouteWorldGroup(): void {
    this.signalVisuals = [];
    this.pedestrianActors = [];
    this.cableCarMeshes = [];
    this.routeWorldGroup.traverse((obj) => {
      if (
        obj instanceof THREE.Mesh ||
        obj instanceof THREE.InstancedMesh ||
        obj instanceof THREE.LineSegments
      ) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    while (this.routeWorldGroup.children.length > 0) {
      this.routeWorldGroup.remove(this.routeWorldGroup.children[0]);
    }
  }

  private minDistToRoute(px: number, pz: number): number {
    const pts = this.activeRoute.localPoints;
    let bestSq = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dSq = distToSegment2DSquared(px, pz, a.x, a.z, b.x, b.z);
      if (dSq < bestSq) bestSq = dSq;
    }
    return Math.sqrt(bestSq);
  }

  private isBoxClearOfRoad(
    cx: number,
    cz: number,
    halfW: number,
    halfD: number,
    rotY: number,
    minClearance: number
  ): boolean {
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const testOffsets: Array<[number, number]> = [
      [0, 0],
      [-halfW, -halfD],
      [halfW, -halfD],
      [halfW, halfD],
      [-halfW, halfD],
      [-halfW, 0],
      [halfW, 0],
      [0, -halfD],
      [0, halfD],
    ];
    for (const [lx, lz] of testOffsets) {
      const wx = cx + lx * cos + lz * sin;
      const wz = cz - lx * sin + lz * cos;
      if (this.minDistToRoute(wx, wz) < minClearance) {
        return false;
      }
    }
    return true;
  }

  private rebuildRouteCorridor(): void {
    this.clearRouteWorldGroup();

    const totalLen = Math.max(20, this.activeRoute.totalDistanceMeters);
    const baseStep = Math.max(6, Math.min(12, totalLen / 420));
    const sampleDistances = new Set<number>([0, totalLen]);
    for (let d = 0; d < totalLen; d += baseStep) {
      sampleDistances.add(Number(d.toFixed(2)));
    }
    // Densify around polyline corners so road & sidewalk ribbons turn smoothly without faceting
    const cum = this.activeRoute.cumulativeMeters;
    const pts = this.activeRoute.localPoints;
    for (let i = 1; i < pts.length - 1; i++) {
      const hIn = Math.atan2(pts[i].x - pts[i - 1].x, -(pts[i].z - pts[i - 1].z));
      const hOut = Math.atan2(pts[i + 1].x - pts[i].x, -(pts[i + 1].z - pts[i].z));
      if (Math.abs(shortestAngleDiffRad(hIn, hOut)) > 0.14) {
        const cornerD = cum[i] ?? 0;
        for (let off = -20; off <= 20; off += 3) {
          const cd = Math.max(0, Math.min(totalLen, cornerD + off));
          sampleDistances.add(Number(cd.toFixed(2)));
        }
      }
    }
    const sortedDistances = Array.from(sampleDistances).sort((a, b) => a - b);
    const samples: RouteSample[] = sortedDistances.map((d) => sampleRouteAtDistance(this.activeRoute, d));

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const s of samples) {
      if (s.x < minX) minX = s.x;
      if (s.x > maxX) maxX = s.x;
      if (s.z < minZ) minZ = s.z;
      if (s.z > maxZ) maxZ = s.z;
    }
    this.routeBoundsCenter = {
      x: (minX + maxX) / 2,
      z: (minZ + maxZ) / 2,
      span: Math.max(120, maxX - minX, maxZ - minZ),
    };

    // 1. Clean white architectural road ribbon following exact map polyline
    const roadGeo = buildRibbonStripGeometry(samples, -ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, 0);
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    this.routeWorldGroup.add(new THREE.Mesh(roadGeo, roadMat));

    // 1B. Cross-street pavement ribbons at signalized & stop intersections
    const crossRoadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    const crossCurbMat = new THREE.LineBasicMaterial({ color: 0x475569 });
    for (const ctrl of this.activeRoute.controls) {
      const sBefore = sampleRouteAtDistance(this.activeRoute, Math.max(0, ctrl.zMeters - 12));
      const sAfter = sampleRouteAtDistance(this.activeRoute, Math.min(totalLen, ctrl.zMeters + 16));
      if (Math.abs(shortestAngleDiffRad(sBefore.headingRad, sAfter.headingRad)) > 0.35) continue;

      const crossRoad = new THREE.Mesh(new THREE.PlaneGeometry(54, 9.2), crossRoadMat);
      crossRoad.rotation.x = -Math.PI / 2;
      crossRoad.rotation.z = ctrl.headingRad;
      crossRoad.position.set(ctrl.x, -0.004, ctrl.z);
      this.routeWorldGroup.add(crossRoad);

      const edges = new THREE.EdgesGeometry(new THREE.PlaneGeometry(54, 9.2));
      const edgeLine = new THREE.LineSegments(edges, crossCurbMat);
      edgeLine.rotation.x = -Math.PI / 2;
      edgeLine.rotation.z = ctrl.headingRad;
      edgeLine.position.set(ctrl.x, 0.012, ctrl.z);
      this.routeWorldGroup.add(edgeLine);
    }

    // 2. Wireframe sidewalks, curbs & crisp dark roadway edge lines
    const sidewalkMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.92,
      side: THREE.DoubleSide,
    });
    const leftCurbGeo = buildRibbonStripGeometry(samples, -ROAD_HALF_WIDTH - 3.2, -ROAD_HALF_WIDTH, 0.035);
    const rightCurbGeo = buildRibbonStripGeometry(samples, ROAD_HALF_WIDTH, ROAD_HALF_WIDTH + 3.2, 0.035);
    this.routeWorldGroup.add(
      new THREE.Mesh(leftCurbGeo, sidewalkMat),
      new THREE.Mesh(rightCurbGeo, sidewalkMat)
    );

    const lineMat = new THREE.LineBasicMaterial({ color: 0x334155 });
    const faintLineMat = new THREE.LineBasicMaterial({ color: 0x64748b });
    this.routeWorldGroup.add(
      new THREE.LineSegments(buildEdgeLineFromSamples(samples, -ROAD_HALF_WIDTH, 0.04), lineMat),
      new THREE.LineSegments(buildEdgeLineFromSamples(samples, ROAD_HALF_WIDTH, 0.04), lineMat),
      new THREE.LineSegments(buildEdgeLineFromSamples(samples, -ROAD_HALF_WIDTH - 3.2, 0.04), faintLineMat),
      new THREE.LineSegments(buildEdgeLineFromSamples(samples, ROAD_HALF_WIDTH + 3.2, 0.04), faintLineMat)
    );

    // 3. Instanced centerline lane divider dashes along route (skipping intersection crosswalks)
    const dashStep = 10;
    const rawDashPositions: RouteSample[] = [];
    for (let d = 4; d < totalLen - 8; d += dashStep) {
      const inIntersection = this.activeRoute.controls.some((c) => Math.abs(c.zMeters - d) < 11);
      if (inIntersection) continue;
      rawDashPositions.push(sampleRouteAtDistance(this.activeRoute, d));
    }
    if (rawDashPositions.length > 0) {
      const dashGeo = new THREE.BoxGeometry(0.14, 0.015, 3.0);
      const dashMat = new THREE.MeshBasicMaterial({ color: 0x64748b });
      const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, rawDashPositions.length);
      dashInst.frustumCulled = false;
      const dummy = new THREE.Object3D();
      for (let i = 0; i < rawDashPositions.length; i++) {
        const s = rawDashPositions[i];
        dummy.position.set(s.x, 0.02, s.z);
        dummy.rotation.set(0, Math.PI - s.headingRad, 0);
        dummy.updateMatrix();
        dashInst.setMatrixAt(i, dummy.matrix);
      }
      dashInst.instanceMatrix.needsUpdate = true;
      this.routeWorldGroup.add(dashInst);
    }

    // 4. Multi-story SF buildings + architectural window grids + wireframe outlines (strictly road-cleared!)
    const bldgStep = 14;
    const bldgPairs = Math.min(360, Math.floor(totalLen / bldgStep));
    if (bldgPairs > 0) {
      const bldgGeo = new THREE.BoxGeometry(8.4, 1, 10.6);
      const bldgMat = new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.9,
        metalness: 0,
      });
      const bldgInst = new THREE.InstancedMesh(bldgGeo, bldgMat, bldgPairs * 2);
      bldgInst.frustumCulled = false;
      const dummy = new THREE.Object3D();
      const tintWhite = new THREE.Color(0xf8fafc);
      const tintOffWhite = new THREE.Color(0xeef2f7);
      const edgePositions: number[] = [];
      let idx = 0;

      const pushSeg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
        edgePositions.push(ax, ay, az, bx, by, bz);
      };

      const pushBoxEdgesAndWindows = (
        cx: number,
        cy: number,
        cz: number,
        sx: number,
        sy: number,
        sz: number,
        rotY: number,
        sideSign: number
      ) => {
        const hx = sx / 2;
        const hy = sy / 2;
        const hz = sz / 2;
        const cos = Math.cos(rotY);
        const sin = Math.sin(rotY);
        const rotPt = (lx: number, ly: number, lz: number): [number, number, number] => [
          cx + lx * cos + lz * sin,
          cy + ly,
          cz - lx * sin + lz * cos,
        ];
        const corners = [
          rotPt(-hx, -hy, -hz), // 0
          rotPt(hx, -hy, -hz),  // 1
          rotPt(hx, -hy, hz),   // 2
          rotPt(-hx, -hy, hz),  // 3
          rotPt(-hx, hy, -hz),  // 4
          rotPt(hx, hy, -hz),   // 5
          rotPt(hx, hy, hz),    // 6
          rotPt(-hx, hy, hz),   // 7
        ];
        const pairs = [
          [0, 1], [1, 2], [2, 3], [3, 0],
          [4, 5], [5, 6], [6, 7], [7, 4],
          [0, 4], [1, 5], [2, 6], [3, 7],
        ];
        for (const [a, b] of pairs) {
          edgePositions.push(...corners[a], ...corners[b]);
        }

        // Local +X = -right (left side), Local -X = +right (right side): put windows on the STREET-FACING side!
        const faceX = sideSign < 0 ? -hx - 0.03 : hx + 0.03;
        const floors = Math.min(9, Math.max(2, Math.floor(sy / 3.4)));
        for (let f = 1; f < floors; f++) {
          const fy = -hy + f * 3.4;
          const pA = rotPt(faceX, fy, -hz + 0.4);
          const pB = rotPt(faceX, fy, hz - 0.4);
          pushSeg(pA[0], pA[1], pA[2], pB[0], pB[1], pB[2]);
        }
        for (const wz of [-3.2, -1.1, 1.1, 3.2]) {
          const pBot = rotPt(faceX, -hy + 2.8, wz);
          const pTop = rotPt(faceX, hy - 0.8, wz);
          pushSeg(pBot[0], pBot[1], pBot[2], pTop[0], pTop[1], pTop[2]);
        }
      };

      const minBldgRoadClearance = ROAD_HALF_WIDTH + 3.8;
      for (let i = 0; i < bldgPairs; i++) {
        const d = i * bldgStep + 5;
        const s = sampleRouteAtDistance(this.activeRoute, d);
        const sPrev = sampleRouteAtDistance(this.activeRoute, Math.max(0, d - 14));
        const sAhead = sampleRouteAtDistance(this.activeRoute, Math.min(totalLen, d + 14));
        const turnDelta =
          Math.abs(shortestAngleDiffRad(s.headingRad, sAhead.headingRad)) +
          Math.abs(shortestAngleDiffRad(sPrev.headingRad, s.headingRad));
        const nearIntersection =
          turnDelta > 0.20 ||
          this.activeRoute.controls.some((c) => Math.abs(c.zMeters - d) < 15.5) ||
          this.activeRoute.hazardZones.some(
            (h) => h.kind !== 'CONSTRUCTION_ZONE' && Math.abs(h.zMeters - d) < 13.5
          );

        const isSkyscraperZone = d < 360 || (d > 1400 && d < 1850);
        const hL = (isSkyscraperZone ? 16 : 10) + ((i * 7) % 20);
        const hR = (isSkyscraperZone ? 18 : 11) + ((i * 11) % 24);
        const rotY = Math.PI - s.headingRad;

        const lx = s.x - s.rightX * 13.6;
        const lz = s.z - s.rightZ * 13.6;
        const leftClear = !nearIntersection && this.isBoxClearOfRoad(lx, lz, 4.2, 5.3, rotY, minBldgRoadClearance);
        if (leftClear) {
          dummy.position.set(lx, hL / 2, lz);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(1, hL, 1);
          dummy.updateMatrix();
          bldgInst.setMatrixAt(idx, dummy.matrix);
          bldgInst.setColorAt(idx, i % 2 === 0 ? tintWhite : tintOffWhite);
          pushBoxEdgesAndWindows(lx, hL / 2, lz, 8.4, hL, 10.6, rotY, -1);
          idx++;
        }

        const rx = s.x + s.rightX * 13.6;
        const rz = s.z + s.rightZ * 13.6;
        const rightClear = !nearIntersection && this.isBoxClearOfRoad(rx, rz, 4.2, 5.3, rotY, minBldgRoadClearance);
        if (rightClear) {
          dummy.position.set(rx, hR / 2, rz);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(1, hR, 1);
          dummy.updateMatrix();
          bldgInst.setMatrixAt(idx, dummy.matrix);
          bldgInst.setColorAt(idx, i % 2 === 0 ? tintOffWhite : tintWhite);
          pushBoxEdgesAndWindows(rx, hR / 2, rz, 8.4, hR, 10.6, rotY, 1);
          idx++;
        }
      }
      bldgInst.count = idx;
      bldgInst.instanceMatrix.needsUpdate = true;
      if (bldgInst.instanceColor) bldgInst.instanceColor.needsUpdate = true;
      this.routeWorldGroup.add(bldgInst);

      if (edgePositions.length > 0) {
        const edgeGeo = new THREE.BufferGeometry();
        edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePositions, 3));
        const edgeLines = new THREE.LineSegments(
          edgeGeo,
          new THREE.LineBasicMaterial({ color: 0x475569 })
        );
        edgeLines.frustumCulled = false;
        this.routeWorldGroup.add(edgeLines);
      }
    }

    // 4B. Curved-arm SF Streetlights along left & right sidewalks (cleared of intersections & corners)
    const lampStep = 28;
    const lampPairs = Math.min(180, Math.floor(totalLen / lampStep));
    if (lampPairs > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.07, 0.10, 6.2, 8);
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.65 });
      const armGeo = new THREE.BoxGeometry(2.1, 0.09, 0.09);
      const headGeo = new THREE.BoxGeometry(0.52, 0.12, 0.24);
      const headMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

      const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampPairs * 2);
      const armInst = new THREE.InstancedMesh(armGeo, poleMat, lampPairs * 2);
      const headInst = new THREE.InstancedMesh(headGeo, headMat, lampPairs * 2);
      poleInst.frustumCulled = false;
      armInst.frustumCulled = false;
      headInst.frustumCulled = false;

      const dummy = new THREE.Object3D();
      let lIdx = 0;
      for (let i = 0; i < lampPairs; i++) {
        const d = i * lampStep + 14;
        if (this.activeRoute.controls.some((c) => Math.abs(c.zMeters - d) < 11)) continue;
        const s = sampleRouteAtDistance(this.activeRoute, d);
        const rotY = Math.PI - s.headingRad;

        for (const side of [-1, 1]) {
          const px = s.x + s.rightX * (side * (ROAD_HALF_WIDTH + 0.65));
          const pz = s.z + s.rightZ * (side * (ROAD_HALF_WIDTH + 0.65));
          if (this.minDistToRoute(px, pz) < ROAD_HALF_WIDTH + 0.35) continue;

          dummy.position.set(px, 3.1, pz);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          poleInst.setMatrixAt(lIdx, dummy.matrix);

          const ax = s.x + s.rightX * (side * (ROAD_HALF_WIDTH - 0.35));
          const az = s.z + s.rightZ * (side * (ROAD_HALF_WIDTH - 0.35));
          dummy.position.set(ax, 6.1, az);
          dummy.updateMatrix();
          armInst.setMatrixAt(lIdx, dummy.matrix);

          const hx = s.x + s.rightX * (side * (ROAD_HALF_WIDTH - 1.25));
          const hz = s.z + s.rightZ * (side * (ROAD_HALF_WIDTH - 1.25));
          dummy.position.set(hx, 6.02, hz);
          dummy.updateMatrix();
          headInst.setMatrixAt(lIdx, dummy.matrix);
          lIdx++;
        }
      }
      poleInst.count = lIdx;
      armInst.count = lIdx;
      headInst.count = lIdx;
      poleInst.instanceMatrix.needsUpdate = true;
      armInst.instanceMatrix.needsUpdate = true;
      headInst.instanceMatrix.needsUpdate = true;
      this.routeWorldGroup.add(poleInst, armInst, headInst);
    }

    // 4C. Wireframe Parked Sedans tucked cleanly onto sidewalk parking bays (never in turns or lanes!)
    const parkStep = 36;
    const parkCount = Math.min(110, Math.floor(totalLen / parkStep));
    if (parkCount > 0) {
      const pBodyGeo = new THREE.BoxGeometry(1.72, 0.72, 4.1);
      const pBodyMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.75 });
      const pCabinGeo = new THREE.BoxGeometry(1.46, 0.48, 2.0);
      const pCabinMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.3 });

      const pBodyInst = new THREE.InstancedMesh(pBodyGeo, pBodyMat, parkCount);
      const pCabinInst = new THREE.InstancedMesh(pCabinGeo, pCabinMat, parkCount);
      pBodyInst.frustumCulled = false;
      pCabinInst.frustumCulled = false;
      const dummy = new THREE.Object3D();
      let pIdx = 0;

      for (let i = 0; i < parkCount; i++) {
        const d = i * parkStep + 24;
        const nearControlOrHazard =
          this.activeRoute.controls.some((c) => Math.abs(c.zMeters - d) < 22) ||
          this.activeRoute.hazardZones.some((h) => Math.abs(h.zMeters - d) < 20);
        if (nearControlOrHazard) continue;

        const s = sampleRouteAtDistance(this.activeRoute, d);
        const sAhead = sampleRouteAtDistance(this.activeRoute, Math.min(totalLen, d + 14));
        if (Math.abs(shortestAngleDiffRad(s.headingRad, sAhead.headingRad)) > 0.16) continue;

        const side = i % 3 === 0 ? -1 : 1;
        const rotY = Math.PI - s.headingRad;
        const px = s.x + s.rightX * (side * (ROAD_HALF_WIDTH + 1.35));
        const pz = s.z + s.rightZ * (side * (ROAD_HALF_WIDTH + 1.35));
        if (!this.isBoxClearOfRoad(px, pz, 0.86, 2.05, rotY, ROAD_HALF_WIDTH + 0.3)) continue;

        dummy.position.set(px, 0.45, pz);
        dummy.rotation.set(0, rotY, 0);
        dummy.updateMatrix();
        pBodyInst.setMatrixAt(pIdx, dummy.matrix);

        dummy.position.set(px, 1.0, pz);
        dummy.updateMatrix();
        pCabinInst.setMatrixAt(pIdx, dummy.matrix);
        pIdx++;
      }
      pBodyInst.count = pIdx;
      pCabinInst.count = pIdx;
      pBodyInst.instanceMatrix.needsUpdate = true;
      pCabinInst.instanceMatrix.needsUpdate = true;
      this.routeWorldGroup.add(pBodyInst, pCabinInst);
    }

    // 4D. Van Ness BRT Bus Shelters tucked along left curb bay (never inside driving lane!)
    const brtLatLngs: Array<[number, number]> = [
      [37.7815, -122.4202],
      [37.7866, -122.4213],
      [37.7892, -122.4218],
      [37.7945, -122.4228],
    ];
    if (totalLen > 2800) {
      for (const [blat, blng] of brtLatLngs) {
        const shelterZ = projectLatLngToRouteDistance(this.activeRoute, blat, blng);
        if (shelterZ < 40 || shelterZ >= totalLen - 40) continue;
        if (this.activeRoute.controls.some((c) => Math.abs(c.zMeters - shelterZ) < 22)) continue;
        const bs = sampleRouteAtDistance(this.activeRoute, shelterZ);
        const sx = bs.x - bs.rightX * (ROAD_HALF_WIDTH + 1.5);
        const sz = bs.z - bs.rightZ * (ROAD_HALF_WIDTH + 1.5);
        if (this.minDistToRoute(sx, sz) < ROAD_HALF_WIDTH + 0.9) continue;

        const shelter = new THREE.Group();
        const plat = new THREE.Mesh(
          new THREE.BoxGeometry(1.6, 0.25, 11.0),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 })
        );
        plat.position.set(0, 0.125, 0);
        addWireframeEdges(plat, 0x334155, 15);
        const canopy = new THREE.Mesh(
          new THREE.BoxGeometry(1.75, 0.14, 7.2),
          new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 })
        );
        canopy.position.set(0, 2.75, 0);
        addWireframeEdges(canopy, 0x1e293b, 15);
        shelter.add(plat, canopy);
        shelter.position.set(sx, 0, sz);
        shelter.rotation.y = Math.PI - bs.headingRad;
        this.routeWorldGroup.add(shelter);
      }
    }

    // 5. Signature SF Corridor Landmarks & Storefront Signs snapped to exact GPS positions
    const signPlacements: Array<{ z: number; lat: number; label: string; w?: number }> = [
      { z: 18, lat: ROAD_HALF_WIDTH + 3.6, label: '1455 MARKET ST', w: 5.2 },
      { z: 36, lat: ROAD_HALF_WIDTH + 3.6, label: 'STARBUCKS', w: 4.4 },
      {
        z: projectLatLngToRouteDistance(this.activeRoute, 37.7817, -122.4203),
        lat: -(ROAD_HALF_WIDTH + 3.8),
        label: "MAX'S OPERA CAFE",
        w: 5.4,
      },
      {
        z: projectLatLngToRouteDistance(this.activeRoute, 37.7820, -122.4203),
        lat: ROAD_HALF_WIDTH + 3.8,
        label: "SALTY'S",
        w: 4.0,
      },
      {
        z: projectLatLngToRouteDistance(this.activeRoute, 37.7852, -122.4210),
        lat: -(ROAD_HALF_WIDTH + 3.8),
        label: 'CPMC HOSPITAL',
        w: 5.6,
      },
      {
        z: projectLatLngToRouteDistance(this.activeRoute, 37.7854, -122.4210),
        lat: ROAD_HALF_WIDTH + 3.8,
        label: "TOMMY'S JOYNT",
        w: 5.0,
      },
      {
        z: projectLatLngToRouteDistance(this.activeRoute, 37.7875, -122.4214),
        lat: ROAD_HALF_WIDTH + 3.8,
        label: 'THE REGENCY',
        w: 5.0,
      },
      { z: totalLen - 35, lat: ROAD_HALF_WIDTH + 3.6, label: '505 BEACH ST', w: 4.8 },
    ];
    for (const sp of signPlacements) {
      if (sp.z < 0 || sp.z > totalLen - 5) continue;
      const ss = sampleRouteAtDistance(this.activeRoute, sp.z);
      const sx = ss.x + ss.rightX * sp.lat;
      const sz = ss.z + ss.rightZ * sp.lat;
      if (this.minDistToRoute(sx, sz) < ROAD_HALF_WIDTH + 2.4) continue;
      const banner = createSignBannerMesh(sp.label, sp.w ?? 5.0, 1.25);
      if (banner) {
        banner.position.set(sx, 3.4, sz);
        banner.rotation.y = -ss.headingRad + (sp.lat > 0 ? -Math.PI * 0.36 : Math.PI * 0.36);
        this.routeWorldGroup.add(banner);
      }
    }

    // BART/Muni canopy near Market & Van Ness (UX-002)
    if (totalLen > 200) {
      const bartZ = Math.max(40, projectLatLngToRouteDistance(this.activeRoute, 37.7750, -122.4191) - 34);
      const bartS = sampleRouteAtDistance(this.activeRoute, bartZ);
      const bx = bartS.x + bartS.rightX * (ROAD_HALF_WIDTH + 2.2);
      const bz = bartS.z + bartS.rightZ * (ROAD_HALF_WIDTH + 2.2);
      if (this.minDistToRoute(bx, bz) >= ROAD_HALF_WIDTH + 1.0) {
        const canopy = createBartCanopyGroup();
        canopy.position.set(bx, 0, bz);
        canopy.rotation.y = Math.PI - bartS.headingRad;
        this.routeWorldGroup.add(canopy);
      }
    }

    // SF City Hall Dome + Davies Symphony Hall at Van Ness & Grove (UX-005)
    if (totalLen > 700) {
      const chZ = projectLatLngToRouteDistance(this.activeRoute, 37.7791, -122.4198);
      const chSample = sampleRouteAtDistance(this.activeRoute, chZ);
      const chX = chSample.x + chSample.rightX * 30;
      const chPosZ = chSample.z + chSample.rightZ * 30;
      if (this.minDistToRoute(chX, chPosZ) >= 16) {
        const cityHall = createCityHallLandmark();
        cityHall.position.set(chX, 0, chPosZ);
        cityHall.rotation.y = Math.PI - chSample.headingRad;
        this.routeWorldGroup.add(cityHall);
      }

      const dX = chSample.x - chSample.rightX * 29;
      const dZ = chSample.z - chSample.rightZ * 29;
      if (this.minDistToRoute(dX, dZ) >= 16) {
        const davies = createDaviesSymphonyHall();
        davies.position.set(dX, 0, dZ);
        this.routeWorldGroup.add(davies);
      }
    }

    // 6. Synchronized 3D Stop Signs and Traffic Signals placed at exact map coordinates
    for (const ctrl of this.activeRoute.controls) {
      if (ctrl.kind === 'STOP_SIGN') {
        const stopGrp = createStopSignGroup(this.stopStencilTex);
        stopGrp.position.set(ctrl.x, 0, ctrl.z);
        stopGrp.rotation.y = Math.PI - ctrl.headingRad;
        this.routeWorldGroup.add(stopGrp);
      } else {
        const { group, visual } = createTrafficSignalGroup(ctrl);
        group.position.set(ctrl.x, 0, ctrl.z);
        group.rotation.y = Math.PI - ctrl.headingRad;
        this.routeWorldGroup.add(group);
        this.signalVisuals.push(visual);
      }
    }

    // 7. Scenario-synced Pedestrians, Cable Cars & 2850 Van Ness Construction Zone
    for (const haz of this.activeRoute.hazardZones) {
      if (haz.kind === 'CONSTRUCTION_ZONE') {
        const cz = createConstructionBarricade();
        cz.position.set(
          haz.x + haz.rightX * laneCenterX(1),
          0,
          haz.z + haz.rightZ * laneCenterX(1)
        );
        cz.rotation.y = Math.PI - haz.headingRad;
        this.routeWorldGroup.add(cz);
      } else if (haz.kind === 'CABLE_CAR_CROSSING') {
        const tram = createCableCarMesh();
        tram.position.set(
          haz.x - haz.rightX * 4.5,
          0,
          haz.z - haz.rightZ * 4.5
        );
        tram.rotation.y = Math.PI - haz.headingRad + Math.PI / 2;
        this.routeWorldGroup.add(tram);
        this.cableCarMeshes.push({ zone: haz, mesh: tram });
      } else if (haz.kind === 'PEDESTRIAN_CROSSWALK') {
        const cwGroup = new THREE.Group();
        const cwMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8 });
        for (let sIdx = -3; sIdx <= 3; sIdx++) {
          const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.018, 2.5), cwMat);
          stripe.position.set(sIdx * 1.1, 0.018, 0);
          cwGroup.add(stripe);
        }
        cwGroup.position.set(haz.x, 0, haz.z);
        cwGroup.rotation.y = Math.PI - haz.headingRad;
        this.routeWorldGroup.add(cwGroup);

        for (let p = 0; p < 2; p++) {
          const ped = createPedestrianMesh();
          ped.position.set(haz.x, 0, haz.z);
          ped.rotation.y = Math.PI - haz.headingRad;
          this.routeWorldGroup.add(ped);
          this.pedestrianActors.push({
            id: `${haz.id}_P${p}`,
            zone: haz,
            mesh: ped,
            phaseOffset: p * Math.PI * 0.85,
            baseLaneSign: p === 0 ? -1 : 1,
          });
        }
      }
    }

    // 8. Destination arrival beacon + 505 Beach St glowing blue pin at route end (UX-018/019)
    const endSample = sampleRouteAtDistance(this.activeRoute, totalLen);
    const destRing = new THREE.Mesh(
      new THREE.RingGeometry(2.0, 3.1, 28),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
    );
    destRing.rotation.x = -Math.PI / 2;
    destRing.position.set(endSample.x + endSample.rightX * laneCenterX(1), 0.04, endSample.z + endSample.rightZ * laneCenterX(1));
    this.routeWorldGroup.add(destRing);

    const pinGroup = new THREE.Group();
    const pinHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0x2563eb })
    );
    pinHead.position.set(0, 3.6, 0);
    const pinCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.68, 1.8, 14),
      new THREE.MeshBasicMaterial({ color: 0x2563eb })
    );
    pinCone.rotation.x = Math.PI;
    pinCone.position.set(0, 2.4, 0);
    pinGroup.add(pinHead, pinCone);
    pinGroup.position.set(
      endSample.x + endSample.rightX * (ROAD_HALF_WIDTH + 2.2),
      0,
      endSample.z + endSample.rightZ * (ROAD_HALF_WIDTH + 2.2)
    );
    this.routeWorldGroup.add(pinGroup);
  }

  private updateTrajectoryRibbon(
    egoDist: number,
    currentLatOffset: number,
    targetLatOffset: number
  ): void {
    const totalLen = Math.max(20, this.activeRoute.totalDistanceMeters);
    const lookAheadMeters = Math.min(18, Math.max(2.5, totalLen - egoDist));
    const segments = 14;
    const halfW = 0.62;
    const positions: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= segments; i++) {
      const frac = i / segments;
      const d = Math.min(totalLen, egoDist + 2.3 + frac * lookAheadMeters);
      const s = sampleRouteAtDistance(this.activeRoute, d);
      const ease = frac < 0.2 ? 0 : (frac - 0.2) / 0.8;
      const latOff = currentLatOffset + (targetLatOffset - currentLatOffset) * ease;
      const cx = s.x + s.rightX * latOff;
      const cz = s.z + s.rightZ * latOff;

      positions.push(
        cx - s.rightX * halfW,
        0.045,
        cz - s.rightZ * halfW,
        cx + s.rightX * halfW,
        0.045,
        cz + s.rightZ * halfW
      );
      if (i < segments) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const dIdx = a + 3;
        indices.push(a, c, b, b, c, dIdx);
      }
    }

    const oldGeo = this.trajectoryMesh.geometry;
    const nextGeo = new THREE.BufferGeometry();
    nextGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    nextGeo.setIndex(indices);
    this.trajectoryMesh.geometry = nextGeo;
    oldGeo.dispose();
  }

  public attachViewport(el: HTMLElement | null, mode: ViewportCameraMode): void {
    this.mode = mode;
    if (this.container === el && (this.renderer || this.fallbackCanvas)) {
      return;
    }

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    if (this.renderer && this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
    }
    if (this.fallbackCanvas && this.fallbackCanvas.parentElement) {
      this.fallbackCanvas.parentElement.removeChild(this.fallbackCanvas);
    }

    this.container = el;
    if (!el) return;

    const w = Math.max(1, el.clientWidth || 640);
    const h = Math.max(1, el.clientHeight || 480);

    const enableFallbackCanvas = (host: HTMLElement) => {
      if (this.renderer) {
        if (this.renderer.domElement.parentElement) {
          this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
        }
        try {
          this.renderer.dispose();
        } catch {
          // ignore
        }
        this.renderer = null;
      }
      if (!this.fallbackCanvas) {
        const cvs = document.createElement('canvas');
        cvs.style.position = 'absolute';
        cvs.style.inset = '0';
        cvs.style.display = 'block';
        cvs.style.width = '100%';
        cvs.style.height = '100%';
        this.fallbackCanvas = cvs;
      }
      this.fallbackCanvas.width = Math.max(1, host.clientWidth || 640);
      this.fallbackCanvas.height = Math.max(1, host.clientHeight || 480);
      if (this.fallbackCanvas.parentElement !== host) {
        host.appendChild(this.fallbackCanvas);
      }
    };

    if (!this.renderer && !this.fallbackCanvas) {
      try {
        this.renderer = new THREE.WebGLRenderer({
          antialias: !this.isSoftwareGl,
          powerPreference: 'high-performance',
        });
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.domElement.addEventListener('webglcontextlost', (ev) => {
          ev.preventDefault();
          if (this.container) enableFallbackCanvas(this.container);
        });
      } catch {
        enableFallbackCanvas(el);
      }
    }

    if (this.renderer) {
      this.renderer.domElement.style.position = 'absolute';
      this.renderer.domElement.style.inset = '0';
      this.renderer.domElement.style.display = 'block';
      this.renderer.domElement.style.width = '100%';
      this.renderer.domElement.style.height = '100%';
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      el.appendChild(this.renderer.domElement);
    } else if (this.fallbackCanvas) {
      this.fallbackCanvas.width = w;
      this.fallbackCanvas.height = h;
      el.appendChild(this.fallbackCanvas);
    }

    const syncSize = (rw: number, rh: number) => {
      const safeW = Math.max(1, Math.floor(rw));
      const safeH = Math.max(1, Math.floor(rh));
      if (this.renderer) {
        this.renderer.setSize(safeW, safeH, false);
        this.camera.aspect = safeW / safeH;
        this.camera.updateProjectionMatrix();
      } else if (this.fallbackCanvas) {
        this.fallbackCanvas.width = safeW;
        this.fallbackCanvas.height = safeH;
      }
    };

    this.resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        syncSize(entry.contentRect.width, entry.contentRect.height);
      }
    });
    this.resizeObserver.observe(el);
    if (typeof requestAnimationFrame !== 'undefined') {
      requestAnimationFrame(() => {
        if (this.container === el && !this.disposed) {
          syncSize(el.clientWidth || w, el.clientHeight || h);
        }
      });
    }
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

    const egoDist = vehicle.distanceTraveledMeters;
    const egoSample = sampleRouteAtDistance(this.activeRoute, egoDist);

    if (!this.hasSmoothedHeading) {
      this.smoothedHeadingRad = egoSample.headingRad;
      this.hasSmoothedHeading = true;
    } else {
      const diff = shortestAngleDiffRad(this.smoothedHeadingRad, egoSample.headingRad);
      const blend = 1 - Math.exp(-Math.min(1, dtSec * 8.5));
      this.smoothedHeadingRad += diff * blend;
    }

    this.groundMesh.position.set(egoSample.x, -0.05, egoSample.z);

    // Move hero Prelude along exact map polyline + lane offset
    const lateralOffset = laneCenterX(1) + vehicle.laneOffsetMeters;
    const heroWorldX = egoSample.x + egoSample.rightX * lateralOffset;
    const heroWorldZ = egoSample.z + egoSample.rightZ * lateralOffset;
    this.heroGroup.position.set(heroWorldX, 0, heroWorldZ);
    this.heroGroup.rotation.y = Math.PI - egoSample.headingRad - vehicle.steerAngleRad * 0.45;

    // Update forward cyan trajectory ribbon (curving left around construction cones if active)
    const nearConstr = this.activeRoute.hazardZones.some(
      (h) =>
        h.kind === 'CONSTRUCTION_ZONE' &&
        h.zMeters - egoDist > -12 &&
        h.zMeters - egoDist < 42
    );
    const desiredTargetLat =
      conflictActive || nearConstr ? laneCenterX(0) : laneCenterX(1);
    this.updateTrajectoryRibbon(egoDist, lateralOffset, desiredTargetLat);

    // Spin wheels proportionally to speed
    const speedMps = vehicle.speedMph * 0.44704;
    const wheelDelta = (speedMps * dtSec) / 0.34;
    for (const w of this.heroWheels) {
      w.rotation.x += wheelDelta;
    }

    // Brake lights brighten when decelerating or holding at a stop
    if (this.tailMat) {
      this.tailMat.color.setHex(
        vehicle.braking || (running && vehicle.speedMph < 0.8) ? 0xef4444 : 0x991b1b
      );
    }

    // Blinkers
    const blinkOn = Math.floor(timeMs / 350) % 2 === 0;
    if (this.leftBlinker) {
      (this.leftBlinker.material as THREE.MeshBasicMaterial).color.setHex(
        vehicle.turnSignal === 'LEFT' && blinkOn ? 0xf59e0b : 0x64748b
      );
    }
    if (this.rightBlinker) {
      (this.rightBlinker.material as THREE.MeshBasicMaterial).color.setHex(
        vehicle.turnSignal === 'RIGHT' && blinkOn ? 0xf59e0b : 0x64748b
      );
    }

    // Sync 3D traffic light bulbs to exact clock phase shown on the map
    for (const sv of this.signalVisuals) {
      const st = getSignalStateAtTime(sv.ctrl, timeMs);
      sv.redMat.color.setHex(st === 'RED' ? 0xef4444 : 0x7f1d1d);
      sv.yellowMat.color.setHex(st === 'YELLOW' ? 0xfacc15 : 0x78350f);
      sv.greenMat.color.setHex(st === 'GREEN' ? 0x22c55e : 0x14532d);
    }

    // Animate crosswalk pedestrians gently walking across street at Grove, North Point & Beach
    for (const ped of this.pedestrianActors) {
      const sway = Math.sin(timeMs * 0.0014 + ped.phaseOffset) * 3.4 * ped.baseLaneSign;
      ped.mesh.position.set(
        ped.zone.x + ped.zone.rightX * sway,
        0,
        ped.zone.z + ped.zone.rightZ * sway
      );
      ped.mesh.rotation.y = Math.PI - ped.zone.headingRad + (ped.baseLaneSign > 0 ? Math.PI / 2 : -Math.PI / 2);
    }

    // Animate cable car sliding slowly along cross street
    for (const cc of this.cableCarMeshes) {
      const slide = Math.sin(timeMs * 0.00045) * 9.5;
      cc.mesh.position.set(
        cc.zone.x + cc.zone.rightX * slide,
        0,
        cc.zone.z + cc.zone.rightZ * slide
      );
    }

    // Update surrounding traffic along map polyline relative to ego (respecting gaps & red lights)
    const egoLaneIdx = vehicle.laneOffsetMeters < -1.6 ? 0 : 1;
    for (const actor of this.trafficActors) {
      const approxActorDist = Math.max(0, Math.min(this.activeRoute.totalDistanceMeters, egoDist + actor.zOffset));
      const actorRedAhead = this.activeRoute.controls.some(
        (c) =>
          c.kind === 'TRAFFIC_SIGNAL' &&
          c.zMeters - approxActorDist > 1 &&
          c.zMeters - approxActorDist < 22 &&
          getSignalStateAtTime(c, timeMs) === 'RED'
      );
      const actorEffSpeed = running && !actorRedAhead ? actor.speedMps : actorRedAhead ? 0 : 2.0;
      const relSpeed = running ? actorEffSpeed - speedMps : 2.0;
      actor.zOffset += relSpeed * dtSec;
      if (actor.zOffset < -34) actor.zOffset = 115;
      if (actor.zOffset > 125) actor.zOffset = -26;
      if (actor.laneIndex === egoLaneIdx && actor.zOffset >= -10 && actor.zOffset < 10) {
        actor.zOffset = actor.zOffset >= 0 ? 10.5 : -11.5;
      }
      const actorDist = Math.max(0, Math.min(this.activeRoute.totalDistanceMeters, egoDist + actor.zOffset));
      const aSample = sampleRouteAtDistance(this.activeRoute, actorDist);
      const ax = aSample.x + aSample.rightX * laneCenterX(actor.laneIndex);
      const az = aSample.z + aSample.rightZ * laneCenterX(actor.laneIndex);
      actor.mesh.position.set(ax, 0, az);
      actor.mesh.rotation.y = Math.PI - aSample.headingRad;
    }

    // Position manual hazard barrier ahead along map route if triggered manually
    this.hazardGroup.visible = conflictActive && !nearConstr;
    if (this.hazardGroup.visible) {
      const hSample = sampleRouteAtDistance(
        this.activeRoute,
        Math.min(this.activeRoute.totalDistanceMeters, egoDist + 23)
      );
      this.hazardGroup.position.set(
        hSample.x + hSample.rightX * laneCenterX(1),
        0,
        hSample.z + hSample.rightZ * laneCenterX(1)
      );
      this.hazardGroup.rotation.y = Math.PI - hSample.headingRad;
    }

    this.applyCameraMode(cameras, egoSample, heroWorldX, heroWorldZ, timeMs);

    if (this.renderer && !this.disposed) {
      this.renderer.render(this.scene, this.camera);
    } else if (this.fallbackCanvas && !this.disposed) {
      this.renderFallback2D(this.fallbackCanvas, vehicle, nearConstr || conflictActive);
    }

    return this.buildPerceptionFrame({
      vehicle,
      egoSample,
      cameras,
      selectedCameraId,
      conflictActive: conflictActive || nearConstr,
      timeMs,
    });
  }

  private renderFallback2D(
    cvs: HTMLCanvasElement,
    vehicle: VehicleTelemetryState,
    detourLeft: boolean
  ): void {
    const ctx = cvs.getContext('2d');
    if (!ctx) return;
    const w = cvs.width || 640;
    const h = cvs.height || 480;
    ctx.fillStyle = '#f4f7fb';
    ctx.fillRect(0, 0, w, h);

    const hy = h * 0.42;
    ctx.fillStyle = '#dce4ef';
    ctx.fillRect(0, hy, w, h - hy);

    // Wireframe SF skyline & side buildings
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.4;
    const blocks = [
      [0.02, 0.14, 0.16, 0.44],
      [0.19, 0.22, 0.12, 0.30],
      [0.32, 0.28, 0.08, 0.18],
      [0.62, 0.27, 0.08, 0.19],
      [0.71, 0.18, 0.12, 0.34],
      [0.84, 0.10, 0.15, 0.48],
    ];
    for (const [bx, by, bw, bh] of blocks) {
      ctx.fillRect(w * bx, h * by, w * bw, h * bh);
      ctx.strokeRect(w * bx, h * by, w * bw, h * bh);
    }

    // Horizon line & perspective white road + sidewalks
    ctx.strokeStyle = '#64748b';
    ctx.beginPath();
    ctx.moveTo(0, hy);
    ctx.lineTo(w, hy);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(w * 0.44, hy);
    ctx.lineTo(w * 0.56, hy);
    ctx.lineTo(w * 0.90, h);
    ctx.lineTo(w * 0.10, h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.stroke();

    // Dashed lane divider
    ctx.strokeStyle = '#94a3b8';
    ctx.setLineDash([12, 12]);
    ctx.beginPath();
    ctx.moveTo(w * 0.5, hy + 8);
    ctx.lineTo(w * 0.5, h);
    ctx.stroke();
    ctx.setLineDash([]);

    // Cyan trajectory ribbon
    ctx.fillStyle = 'rgba(14, 165, 233, 0.62)';
    ctx.beginPath();
    ctx.moveTo(w * 0.465, h * 0.59);
    ctx.lineTo(w * 0.535, h * 0.59);
    ctx.lineTo(w * (detourLeft ? 0.43 : 0.515), h * 0.44);
    ctx.lineTo(w * (detourLeft ? 0.40 : 0.485), h * 0.44);
    ctx.closePath();
    ctx.fill();

    // Sculpted wireframe Honda Prelude rear chase silhouette centered above bottom dock
    const cx = w * 0.5 + (vehicle.laneOffsetMeters / 3.6) * (w * 0.12);
    const cy = h * 0.65;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 36, 76, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tires
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(cx - 68, cy + 16, 20, 22);
    ctx.fillRect(cx + 48, cy + 16, 20, 22);

    // Lower chassis
    ctx.fillStyle = '#cfd9e6';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.fillRect(cx - 66, cy - 12, 132, 38);
    ctx.strokeRect(cx - 66, cy - 12, 132, 38);

    // Fastback greenhouse
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(cx - 50, cy - 12);
    ctx.lineTo(cx - 35, cy - 40);
    ctx.lineTo(cx + 35, cy - 40);
    ctx.lineTo(cx + 50, cy - 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Rear lip spoiler & tail lights & license plate & dual right exhaust
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(cx - 58, cy - 15, 116, 6);
    ctx.strokeRect(cx - 58, cy - 15, 116, 6);

    ctx.fillStyle = '#dc2626';
    ctx.fillRect(cx - 58, cy - 5, 34, 8);
    ctx.fillRect(cx + 24, cy - 5, 34, 8);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 14, cy + 4, 28, 13);
    ctx.strokeRect(cx - 14, cy + 4, 28, 13);

    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.arc(cx + 34, cy + 28, 4, 0, Math.PI * 2);
    ctx.arc(cx + 44, cy + 28, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  private applyCameraMode(
    cameras: VirtualCameraSpec[],
    egoSample: RouteSample,
    heroWorldX: number,
    heroWorldZ: number,
    timeMs: number
  ): void {
    const camHeading = this.hasSmoothedHeading ? this.smoothedHeadingRad : egoSample.headingRad;
    const camFwdX = Math.sin(camHeading);
    const camFwdZ = -Math.cos(camHeading);
    const camRightX = Math.cos(camHeading);
    const camRightZ = Math.sin(camHeading);

    const m = this.mode;
    if (m.kind === 'DRIVE_CHASE') {
      // Frame Honda Prelude prominently in center-lower view above bottom dock
      this.camera.fov = 48;
      this.camera.position.set(
        heroWorldX - camFwdX * 7.0,
        2.55,
        heroWorldZ - camFwdZ * 7.0
      );
      this.camera.lookAt(
        heroWorldX + camFwdX * 4.2,
        0.42,
        heroWorldZ + camFwdZ * 4.2
      );
    } else if (m.kind === 'SURROUNDINGS') {
      this.camera.fov = 52;
      this.camera.position.set(
        heroWorldX - camFwdX * 10.5 - camRightX * 4.8,
        6.2,
        heroWorldZ - camFwdZ * 10.5 - camRightZ * 4.8
      );
      this.camera.lookAt(
        heroWorldX + camFwdX * 12,
        0.8,
        heroWorldZ + camFwdZ * 12
      );
    } else if (m.kind === 'ROUTE_OVERVIEW') {
      this.camera.fov = 50;
      const height = Math.max(85, Math.min(340, this.routeBoundsCenter.span * 0.42));
      this.camera.position.set(
        this.routeBoundsCenter.x,
        height,
        this.routeBoundsCenter.z + height * 0.45
      );
      this.camera.lookAt(this.routeBoundsCenter.x, 0, this.routeBoundsCenter.z);
    } else if (m.kind === 'PARKING_360') {
      this.camera.fov = 44;
      const angle = (timeMs * 0.0002) % (Math.PI * 2);
      this.camera.position.set(
        heroWorldX + Math.sin(angle) * 2.5,
        13.5,
        heroWorldZ + Math.cos(angle) * 2.5
      );
      this.camera.lookAt(heroWorldX, 0.5, heroWorldZ);
    } else if (m.kind === 'VEHICLE_CAMERA' || m.kind === 'PARKING_CAMERA') {
      const spec = cameras.find((c) => c.id === m.cameraId) ?? cameras[0];
      const [px, py, pz] = spec.position;
      const [lx, ly, lz] = spec.lookOffset;
      this.camera.fov = Math.max(32, Math.min(82, spec.fovDeg * 0.78));
      this.camera.position.set(
        heroWorldX + egoSample.rightX * px + egoSample.forwardX * pz,
        py,
        heroWorldZ + egoSample.rightZ * px + egoSample.forwardZ * pz
      );
      this.camera.lookAt(
        heroWorldX + egoSample.rightX * lx + egoSample.forwardX * lz,
        ly,
        heroWorldZ + egoSample.rightZ * lx + egoSample.forwardZ * lz
      );
    }
    this.camera.updateProjectionMatrix();
  }

  private buildPerceptionFrame(params: {
    vehicle: VehicleTelemetryState;
    egoSample: RouteSample;
    cameras: VirtualCameraSpec[];
    selectedCameraId: CameraId | 'SURROUNDINGS';
    conflictActive: boolean;
    timeMs: number;
  }): PerceptionFrame {
    const { vehicle, egoSample, cameras, selectedCameraId, conflictActive, timeMs } = params;
    const egoDist = vehicle.distanceTraveledMeters;
    const zone = getCorridorZoneAt('san-francisco', egoDist);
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

    // Nearest pedestrians in crosswalk ahead
    for (const ped of this.pedestrianActors) {
      const dist = ped.zone.zMeters - egoDist;
      if (dist >= -2 && dist <= 48) {
        const proj = ped.mesh.position.clone().add(new THREE.Vector3(0, 1.0, 0)).project(this.camera);
        visibleObjects.push({
          id: ped.id,
          type: 'PEDESTRIAN',
          distanceMeters: Math.max(0, dist),
          laneIndex: 1,
          threatLevel: dist < 24 ? 'HIGH' : 'MEDIUM',
          confidence: 0.97,
          screenBox: {
            visible: proj.z > -1 && proj.z < 1 && Math.abs(proj.x) < 1.05,
            x: (proj.x + 1) * 0.5,
            y: (1 - proj.y) * 0.5,
            w: 0.07,
            h: 0.14,
          },
        });
      }
    }

    // Nearest stop sign & traffic signal from activeRoute.controls (1:1 synced with map)
    const nextStopCtrl = this.activeRoute.controls.find(
      (c) => c.kind === 'STOP_SIGN' && c.zMeters - egoDist >= -1.5 && c.zMeters - egoDist <= 95
    );
    const stopSignDistanceMeters = nextStopCtrl
      ? Math.max(0, Math.round(nextStopCtrl.zMeters - egoDist))
      : null;

    if (nextStopCtrl && stopSignDistanceMeters !== null && stopSignDistanceMeters < 75) {
      const signWorld = new THREE.Vector3(
        nextStopCtrl.x + nextStopCtrl.rightX * (ROAD_HALF_WIDTH + 0.6),
        2.3,
        nextStopCtrl.z + nextStopCtrl.rightZ * (ROAD_HALF_WIDTH + 0.6)
      );
      const proj = signWorld.project(this.camera);
      const sizeScale = Math.max(0.04, Math.min(0.16, 2.2 / Math.max(5, stopSignDistanceMeters)));
      visibleObjects.push({
        id: nextStopCtrl.id,
        type: 'STOP_SIGN',
        distanceMeters: stopSignDistanceMeters,
        laneIndex: 1,
        threatLevel: stopSignDistanceMeters < 28 ? 'HIGH' : 'MEDIUM',
        confidence: 0.99,
        screenBox: {
          visible: proj.z > -1 && proj.z < 1 && Math.abs(proj.x) < 1.1 && Math.abs(proj.y) < 1.1,
          x: (proj.x + 1) * 0.5,
          y: (1 - proj.y) * 0.5,
          w: sizeScale,
          h: sizeScale,
        },
      });
    }

    const nextSignalCtrl = this.activeRoute.controls.find(
      (c) => c.kind === 'TRAFFIC_SIGNAL' && c.zMeters - egoDist >= 0 && c.zMeters - egoDist <= 95
    );
    const distanceToSignalMeters = nextSignalCtrl
      ? Math.max(0, Math.round(nextSignalCtrl.zMeters - egoDist))
      : null;
    const trafficSignalState = nextSignalCtrl
      ? getSignalStateAtTime(nextSignalCtrl, timeMs)
      : 'NONE';

    if (conflictActive) {
      const hPos = this.hazardGroup.position.clone().add(new THREE.Vector3(0, 0.5, 0));
      const proj = hPos.project(this.camera);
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

    const healthyCameraCount = cameras.filter((c) => c.health === 'HEALTHY').length;
    const hazards: string[] = [];
    if (conflictActive) hazards.push(this.scenario.conflictName);
    if (healthyCameraCount < 8) hazards.push(`${8 - healthyCameraCount} camera feed degraded/offline`);
    if (nextStopCtrl && stopSignDistanceMeters !== null && stopSignDistanceMeters < 55) {
      hazards.push(`${nextStopCtrl.label} (${stopSignDistanceMeters}m)`);
    }
    if (nextSignalCtrl && (trafficSignalState === 'RED' || trafficSignalState === 'YELLOW') && (distanceToSignalMeters ?? 999) < 60) {
      hazards.push(`${trafficSignalState} light at ${nextSignalCtrl.label} (${distanceToSignalMeters}m)`);
    }
    const nearPed = this.pedestrianActors.find((p) => p.zone.zMeters - egoDist >= -1 && p.zone.zMeters - egoDist < 38);
    if (nearPed) {
      hazards.push(`Pedestrian crosswalk at ${nearPed.zone.label}`);
    }
    if (egoSample.upcomingTurn !== 'OFF') {
      hazards.push(`Approaching map turn (${egoSample.upcomingTurn})`);
    }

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
      trafficSignalState,
      distanceToSignalMeters,
      stopSignDistanceMeters,
      activeStopControlLabel: nextStopCtrl?.label ?? nextSignalCtrl?.label ?? null,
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
    this.clearRouteWorldGroup();
    this.trajectoryMesh.geometry.dispose();
    (this.trajectoryMesh.material as THREE.Material).dispose();
    if (this.stopStencilTex) {
      this.stopStencilTex.dispose();
      this.stopStencilTex = null;
    }
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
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
