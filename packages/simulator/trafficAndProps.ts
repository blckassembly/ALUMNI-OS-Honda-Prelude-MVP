import * as THREE from 'three';
import type { ProceduralTexturePack } from './proceduralTextures';

/** Composite 5-part traffic vehicle (Sedan / NYC Yellow Taxi / Box Truck / Flashing Ambulance) */
export function buildTrafficVehicle(params: {
  type: 'VEHICLE' | 'TAXI' | 'TRUCK' | 'EMERGENCY';
  colorHex: number;
  contactShadowTex: THREE.Texture;
}): { group: THREE.Group; lightbarRed?: THREE.MeshStandardMaterial; lightbarBlue?: THREE.MeshStandardMaterial } {
  const { type, colorHex, contactShadowTex } = params;
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    metalness: type === 'TRUCK' ? 0.25 : 0.55,
    roughness: type === 'TRUCK' ? 0.58 : 0.3,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f1d29,
    metalness: 0.2,
    roughness: 0.14,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x161b22,
    metalness: 0.1,
    roughness: 0.85,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfef08a,
    emissiveIntensity: 1.5,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 1.1,
  });

  const length = type === 'TRUCK' || type === 'EMERGENCY' ? 5.8 : 4.4;
  const width = type === 'TRUCK' || type === 'EMERGENCY' ? 2.15 : 1.84;

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 0.6, length + 0.6),
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false, opacity: 0.55 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.022;
  group.add(shadow);

  let lightbarRed: THREE.MeshStandardMaterial | undefined;
  let lightbarBlue: THREE.MeshStandardMaterial | undefined;

  if (type === 'TRUCK' || type === 'EMERGENCY') {
    // Cab + cargo/ambulance box
    const cab = new THREE.Mesh(new THREE.BoxGeometry(width * 0.94, 1.6, 1.85), bodyMat);
    cab.position.set(0, 1.12, -1.85);
    cab.castShadow = true;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(width * 0.84, 0.68, 0.1), glassMat);
    windshield.position.set(0, 1.44, -2.76);
    const cargo = new THREE.Mesh(
      new THREE.BoxGeometry(width, 2.25, 3.85),
      type === 'EMERGENCY'
        ? new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32, metalness: 0.2 })
        : bodyMat
    );
    cargo.position.set(0, 1.5, 0.95);
    cargo.castShadow = true;
    group.add(cab, windshield, cargo);

    if (type === 'EMERGENCY') {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.04, 0.34, 3.88),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 })
      );
      stripe.position.set(0, 1.38, 0.95);
      group.add(stripe);

      lightbarRed = new THREE.MeshStandardMaterial({
        color: 0xff2222,
        emissive: 0xff1111,
        emissiveIntensity: 3.0,
      });
      lightbarBlue = new THREE.MeshStandardMaterial({
        color: 0x3b82f6,
        emissive: 0x00d9ff,
        emissiveIntensity: 3.0,
      });
      const barL = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.28), lightbarRed);
      barL.position.set(-0.42, 2.72, -1.1);
      const barR = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.28), lightbarBlue);
      barR.position.set(0.42, 2.72, -1.1);
      group.add(barL, barR);
    }
  } else {
    // Lower body + sloped cabin greenhouse
    const lower = new THREE.Mesh(new THREE.BoxGeometry(width, 0.66, length), bodyMat);
    lower.position.set(0, 0.64, 0);
    lower.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(width * 0.84, 0.56, length * 0.5), glassMat);
    cabin.position.set(0, 1.18, 0.14);
    cabin.castShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(width * 0.8, 0.07, length * 0.42), bodyMat);
    roof.position.set(0, 1.47, 0.15);
    group.add(lower, cabin, roof);

    if (type === 'TAXI') {
      const medallion = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.18, 0.22),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.5 })
      );
      medallion.position.set(0, 1.58, 0.1);
      group.add(medallion);
    }
  }

  // Headlights & taillights
  const hl = new THREE.Mesh(new THREE.BoxGeometry(width * 0.82, 0.12, 0.08), headMat);
  hl.position.set(0, 0.66, -length / 2 - 0.02);
  const tl = new THREE.Mesh(new THREE.BoxGeometry(width * 0.82, 0.12, 0.08), tailMat);
  tl.position.set(0, 0.72, length / 2 + 0.02);
  group.add(hl, tl);

  // 4 Wheels flush at ground
  const wGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14);
  wGeo.rotateZ(Math.PI / 2);
  const wheelZ = length * 0.32;
  for (const x of [-width * 0.48, width * 0.48]) {
    for (const z of [-wheelZ, wheelZ]) {
      const wheel = new THREE.Mesh(wGeo, darkMat);
      wheel.position.set(x, 0.34, z);
      group.add(wheel);
    }
  }

  return { group, lightbarRed, lightbarBlue };
}

/** Composite 5-part articulated pedestrian model (pivoted at bottom-center y = 0) */
export function buildPedestrianModel(coatColorHex: number): {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
} {
  const group = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: coatColorHex, roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.86 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xd6b49a, roughness: 0.62 });

  const legGeo = new THREE.CapsuleGeometry(0.08, 0.62, 4, 8);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.1, 0.42, 0);
  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.1, 0.42, 0);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.5, 4, 10), coatMat);
  torso.position.set(0, 1.12, 0);
  torso.castShadow = true;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), headMat);
  head.position.set(0, 1.62, 0);

  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.14), pantsMat);
  backpack.position.set(0, 1.16, 0.18);

  group.add(leftLeg, rightLeg, torso, head, backpack);
  return { group, leftLeg, rightLeg };
}

/** Bridge Construction Road-Conflict Assembly (Maintenance Truck + Chevron Board + Orange Cones) */
export function buildBridgeConflictHazard(textures: ProceduralTexturePack): THREE.Group {
  const group = new THREE.Group();
  const { group: truck } = buildTrafficVehicle({
    type: 'TRUCK',
    colorHex: 0xd97706,
    contactShadowTex: textures.contactShadow,
  });
  truck.position.set(0, 0, -2.5);
  group.add(truck);

  // Illuminated arrow board mounted on rear
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 1.15, 0.16),
    new THREE.MeshStandardMaterial({
      map: textures.chevronSign,
      emissiveMap: textures.chevronSign,
      emissive: 0xffb020,
      emissiveIntensity: 1.1,
      roughness: 0.3,
    })
  );
  board.position.set(0, 2.95, 1.1);
  group.add(board);

  // 5 reflective construction cones tapering lane closure
  const coneGeo = new THREE.ConeGeometry(0.22, 0.72, 10);
  const coneBaseGeo = new THREE.BoxGeometry(0.46, 0.06, 0.46);
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x7c2d12, emissiveIntensity: 0.5, roughness: 0.5 });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

  for (let i = 0; i < 5; i++) {
    const cGroup = new THREE.Group();
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.y = 0.38;
    const base = new THREE.Mesh(coneBaseGeo, baseMat);
    base.position.y = 0.03;
    cGroup.add(cone, base);
    cGroup.position.set(-1.0 + i * 0.38, 0, 5.5 + i * 3.8);
    group.add(cGroup);
  }

  return group;
}

/** Build Golden Gate Bridge Environment (2 Art Deco Towers, Catenary Suspension Cables, Suspenders, Bay, Marin Headlands) */
export function buildSanFranciscoWorld(textures: ProceduralTexturePack): THREE.Group {
  const world = new THREE.Group();
  const totalLen = 1900;

  // 1. Bridge asphalt deck (width = 16m covering opposing + forward lanes)
  const deckGeo = new THREE.PlaneGeometry(16.4, totalLen);
  deckGeo.rotateX(-Math.PI / 2);
  const deckMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltSF,
    roughness: 0.82,
    metalness: 0.06,
  });
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.set(-4.1, 0, -totalLen / 2 + 120);
  deck.receiveShadow = true;
  world.add(deck);

  // Bridge under-truss steel deck girder & walkways
  const orangeMat = new THREE.MeshStandardMaterial({
    color: 0xc0362c, // Golden Gate International Orange
    metalness: 0.35,
    roughness: 0.52,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.88,
    metalness: 0.05,
  });

  const girder = new THREE.Mesh(new THREE.BoxGeometry(19.2, 3.2, totalLen), orangeMat);
  girder.position.set(-4.1, -1.68, -totalLen / 2 + 120);
  world.add(girder);

  // Side barriers & railings
  for (const xSide of [-12.6, 4.4]) {
    const barrier = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.15, totalLen), orangeMat);
    barrier.position.set(xSide, 0.58, -totalLen / 2 + 120);
    world.add(barrier);
  }

  // 2. Two Iconic Art Deco Golden Gate Suspension Towers (multi-part portal frames)
  const towerZs = [-420, -1220];
  for (const tz of towerZs) {
    const tower = new THREE.Group();
    // Left & Right stepped Art Deco legs
    for (const lx of [-13.4, 5.2]) {
      const lowerLeg = new THREE.Mesh(new THREE.BoxGeometry(3.4, 62, 4.4), orangeMat);
      lowerLeg.position.set(lx, 12, 0);
      lowerLeg.castShadow = true;
      const upperLeg = new THREE.Mesh(new THREE.BoxGeometry(2.6, 48, 3.4), orangeMat);
      upperLeg.position.set(lx, 60, 0);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(3.1, 3.2, 3.9), orangeMat);
      cap.position.set(lx, 85, 0);
      const pier = new THREE.Mesh(new THREE.BoxGeometry(6.8, 22, 9.2), concreteMat);
      pier.position.set(lx, -26, 0);
      tower.add(lowerLeg, upperLeg, cap, pier);
    }
    // 4 Horizontal Art Deco portal cross-struts above roadway
    for (const sy of [18, 38, 58, 78]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(18.6, 3.4, 2.8), orangeMat);
      strut.position.set(-4.1, sy, 0);
      tower.add(strut);
    }
    tower.position.set(0, 0, tz);
    world.add(tower);
  }

  // 3. Main Catenary Suspension Cables (TubeGeometry) + Instanced Vertical Suspender Ropes
  const cableMat = new THREE.MeshStandardMaterial({ color: 0xc94235, metalness: 0.45, roughness: 0.42 });
  const suspenderGeo = new THREE.CylinderGeometry(0.08, 0.08, 1, 6);
  const suspenderMat = new THREE.MeshStandardMaterial({ color: 0xd65345, metalness: 0.5, roughness: 0.45 });
  const suspenderMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  const cableCurveHeight = (z: number): number => {
    if (z > -420) {
      const t = (z - -420) / 420; // 0 at south tower -> 1 at approach
      return 84 * (1 - t) * (1 - t) + 6;
    }
    if (z >= -1220) {
      const mid = -820;
      const norm = (z - mid) / 400; // -1..1
      return 12 + 72 * norm * norm;
    }
    const t = (-1220 - z) / 420;
    return 84 * (1 - t) * (1 - t) + 6;
  };

  for (const cx of [-13.4, 5.2]) {
    const pts: THREE.Vector3[] = [];
    for (let z = 0; z >= -1640; z -= 25) {
      pts.push(new THREE.Vector3(cx, cableCurveHeight(z), z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 90, 0.55, 8, false), cableMat);
    world.add(tube);

    for (let z = -20; z >= -1600; z -= 28) {
      const topY = cableCurveHeight(z);
      const len = Math.max(2, topY - 1.2);
      dummy.position.set(cx, 1.2 + len / 2, z);
      dummy.scale.set(1, len, 1);
      dummy.updateMatrix();
      suspenderMatrices.push(dummy.matrix.clone());
    }
  }

  const suspenders = new THREE.InstancedMesh(suspenderGeo, suspenderMat, suspenderMatrices.length);
  suspenderMatrices.forEach((m, i) => suspenders.setMatrixAt(i, m));
  suspenders.instanceMatrix.needsUpdate = true;
  suspenders.computeBoundingSphere();
  world.add(suspenders);

  // 4. San Francisco Bay water below deck (y = -24)
  const bayWater = new THREE.Mesh(
    new THREE.PlaneGeometry(1800, 2600),
    new THREE.MeshStandardMaterial({
      color: 0x0b2c3d,
      metalness: 0.65,
      roughness: 0.24,
    })
  );
  bayWater.rotation.x = -Math.PI / 2;
  bayWater.position.set(0, -24, -850);
  world.add(bayWater);

  // 5. Distant Marin Headlands coastal hills & Presidio cliffs (natural outdoor perimeter)
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x1b3338, roughness: 0.92, metalness: 0.04 });
  const hills: Array<[number, number, number, number, number]> = [
    [-190, -1720, 260, 120, 220],
    [180, -1780, 290, 145, 240],
    [-40, -1950, 380, 175, 260],
    [-340, -1100, 190, 90, 320],
    [390, -1450, 220, 110, 280],
    [-260, 180, 220, 85, 210],
    [240, 200, 240, 95, 210],
  ];
  for (const [hx, hz, rx, ry, rz] of hills) {
    const hill = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 7), hillMat);
    hill.scale.set(rx, ry, rz);
    hill.position.set(hx, -24 + ry * 0.45, hz);
    world.add(hill);
  }

  // 6. Bridge highway overhead light poles (InstancedMesh)
  const poleGeo = new THREE.CylinderGeometry(0.1, 0.14, 8.5, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.6, roughness: 0.4 });
  const lampGeo = new THREE.BoxGeometry(0.9, 0.22, 0.45);
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfde68a, emissiveIntensity: 1.6 });

  const poleCount = 44;
  const poles = new THREE.InstancedMesh(poleGeo, poleMat, poleCount);
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, poleCount);
  let idx = 0;
  for (let z = -30; z >= -1550 && idx < poleCount; z -= 72) {
    for (const side of [-12.1, 3.9]) {
      if (idx >= poleCount) break;
      dummy.position.set(side, 4.25, z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(side + (side < 0 ? 0.6 : -0.6), 8.45, z);
      dummy.updateMatrix();
      lamps.setMatrixAt(idx, dummy.matrix);
      idx++;
    }
  }
  poles.instanceMatrix.needsUpdate = true;
  lamps.instanceMatrix.needsUpdate = true;
  poles.computeBoundingSphere();
  lamps.computeBoundingSphere();
  world.add(poles, lamps);

  return world;
}

export interface TrafficSignalRig {
  id: string;
  label: string;
  zMeters: number;
  cycleOffsetSec: number;
  redMat: THREE.MeshStandardMaterial;
  yellowMat: THREE.MeshStandardMaterial;
  greenMat: THREE.MeshStandardMaterial;
  state: 'GREEN' | 'YELLOW' | 'RED';
}

/** Build New York City Midtown Manhattan Avenue World with Skyscrapers, Crosswalks, Trees & Dynamic Traffic Signals */
export function buildNewYorkWorld(
  textures: ProceduralTexturePack,
  intersections: Array<{ id: string; label: string; zMeters: number; cycleOffsetSec: number }>
): { world: THREE.Group; signals: TrafficSignalRig[] } {
  const world = new THREE.Group();
  const totalLen = 1480;

  // 1. Main Manhattan avenue asphalt
  const roadGeo = new THREE.PlaneGeometry(15.2, totalLen);
  roadGeo.rotateX(-Math.PI / 2);
  const road = new THREE.Mesh(
    roadGeo,
    new THREE.MeshStandardMaterial({ map: textures.asphaltNYC, roughness: 0.85, metalness: 0.05 })
  );
  road.position.set(-3.8, 0, -totalLen / 2 + 120);
  road.receiveShadow = true;
  world.add(road);

  // Concrete sidewalks flanking avenue
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9, metalness: 0.04 });
  for (const sx of [-16.4, 8.8]) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(10, 0.22, totalLen), sidewalkMat);
    sw.position.set(sx, 0.11, -totalLen / 2 + 120);
    sw.receiveShadow = true;
    world.add(sw);
  }

  // City ground plane extending to horizon
  const cityGround = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 2200),
    new THREE.MeshStandardMaterial({ color: 0x0c151d, roughness: 0.95 })
  );
  cityGround.rotation.x = -Math.PI / 2;
  cityGround.position.set(0, -0.05, -620);
  world.add(cityGround);

  // 2. Cross-street intersections, crosswalk zebra bars, and live Traffic Signal gantries
  const signals: TrafficSignalRig[] = [];
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.78,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const gantryMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.35 });
  const housingMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45, metalness: 0.2 }); // Iconic NYC yellow signal housing

  for (const inter of intersections) {
    const z = -inter.zMeters;
    // Cross street asphalt strip
    const crossRoad = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 14),
      new THREE.MeshStandardMaterial({ color: 0x1c242c, roughness: 0.86 })
    );
    crossRoad.rotation.x = -Math.PI / 2;
    crossRoad.position.set(-3.8, 0.015, z);
    world.add(crossRoad);

    // Crosswalk zebra stripes (near & far edge of intersection)
    for (const cz of [z + 7.5, z - 7.5]) {
      for (let sx = -10.2; sx <= 2.6; sx += 1.45) {
        const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 2.8), stripeMat);
        bar.rotation.x = -Math.PI / 2;
        bar.position.set(sx, 0.03, cz);
        world.add(bar);
      }
    }

    // Overhead signal gantry
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 7.2, 8), gantryMat);
    pole.position.set(4.5, 3.6, z - 8.2);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.22, 0.22), gantryMat);
    arm.position.set(0.2, 6.9, z - 8.2);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.55, 0.44), housingMat);
    housing.position.set(0.1, 6.2, z - 8.2);

    const redMat = new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xff2222, emissiveIntensity: 0.1 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0x451a03, emissive: 0xfbbf24, emissiveIntensity: 0.1 });
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 2.5 });

    const lensGeo = new THREE.CircleGeometry(0.16, 12);
    const redLens = new THREE.Mesh(lensGeo, redMat);
    redLens.position.set(0.1, 6.62, z - 7.97);
    const yellowLens = new THREE.Mesh(lensGeo, yellowMat);
    yellowLens.position.set(0.1, 6.2, z - 7.97);
    const greenLens = new THREE.Mesh(lensGeo, greenMat);
    greenLens.position.set(0.1, 5.78, z - 7.97);

    world.add(pole, arm, housing, redLens, yellowLens, greenLens);

    signals.push({
      id: inter.id,
      label: inter.label,
      zMeters: inter.zMeters,
      cycleOffsetSec: inter.cycleOffsetSec,
      redMat,
      yellowMat,
      greenMat,
      state: 'GREEN',
    });
  }

  // 3. Manhattan Midtown Skyscrapers & Art Deco Setback Towers (composite multi-tier buildings)
  const glassMat = new THREE.MeshStandardMaterial({
    map: textures.buildingGlass,
    metalness: 0.62,
    roughness: 0.26,
  });
  const decoMat = new THREE.MeshStandardMaterial({
    map: textures.buildingArtDeco,
    metalness: 0.22,
    roughness: 0.65,
  });
  const awningMat = new THREE.MeshStandardMaterial({ color: 0x0e7490, roughness: 0.6 });

  const intersectionZs = intersections.map((i) => -i.zMeters);
  let seed = 1;
  for (let z = 60; z >= -1300; z -= 34) {
    // Keep cross-street sightlines open
    if (intersectionZs.some((iz) => Math.abs(z - iz) < 16)) continue;

    for (const side of [-1, 1]) {
      seed = (seed * 16807) % 2147483647;
      const height = 28 + (seed % 58);
      const width = 18 + (seed % 10);
      const depth = 24 + (seed % 8);
      const isGlass = seed % 2 === 0;
      const mat = isGlass ? glassMat : decoMat;

      const bx = side === 1 ? 14.2 + width * 0.5 : -21.8 - width * 0.5;
      const bldg = new THREE.Group();

      // Main podium + tower shaft
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat);
      shaft.position.set(0, height / 2, 0);
      bldg.add(shaft);

      // Art Deco upper setback crown
      const crownH = 8 + (seed % 14);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(width * 0.68, crownH, depth * 0.68), mat);
      crown.position.set(0, height + crownH / 2, 0);
      bldg.add(crown);

      // Street-level storefront awning
      const awning = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.35, depth * 0.72), awningMat);
      awning.position.set(side === 1 ? -width / 2 - 0.9 : width / 2 + 0.9, 3.8, 0);
      bldg.add(awning);

      bldg.position.set(bx, 0, z);
      world.add(bldg);
    }
  }

  // 4. Instanced urban sidewalk trees (composite trunk + canopy)
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.24, 2.8, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x453226, roughness: 0.92 });
  const canopyGeo = new THREE.DodecahedronGeometry(1.55, 0);
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x1c4532, roughness: 0.84 });

  const treePositions: Array<[number, number]> = [];
  for (let z = 10; z >= -1240; z -= 42) {
    if (intersectionZs.some((iz) => Math.abs(z - iz) < 16)) continue;
    treePositions.push([-12.4, z], [4.8, z]);
  }
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treePositions.length);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  treePositions.forEach(([tx, tz], i) => {
    const scale = 0.88 + ((i * 19) % 24) * 0.01;
    dummy.position.set(tx, 1.4 * scale, tz);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 3.4 * scale, tz);
    dummy.scale.set(scale, scale * 1.15, scale);
    dummy.updateMatrix();
    canopies.setMatrixAt(i, dummy.matrix);
    tint.setHSL(0.39 + ((i % 5) - 2) * 0.015, 0.35, 0.24 + (i % 3) * 0.03);
    canopies.setColorAt(i, tint);
  });
  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  canopies.computeBoundingSphere();
  world.add(trunks, canopies);

  return { world, signals };
}
