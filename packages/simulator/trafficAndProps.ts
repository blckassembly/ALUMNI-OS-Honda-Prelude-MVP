import * as THREE from 'three';
import type { ProceduralTexturePack } from './proceduralTextures';

/**
 * Minimalist clay-like 3D semantic traffic vehicle (Sedan / SUV / Box Truck).
 * Matches clean FSD semantic rendering: matte clay gray silhouettes, crisp soft ground shadow,
 * and optional translucent ghost styling for peripheral/opposing vehicles.
 */
export function buildTrafficVehicle(params: {
  type: 'VEHICLE' | 'TAXI' | 'TRUCK' | 'EMERGENCY';
  colorHex: number;
  contactShadowTex: THREE.Texture;
  ghosted?: boolean;
}): { group: THREE.Group; lightbarRed?: THREE.MeshStandardMaterial; lightbarBlue?: THREE.MeshStandardMaterial } {
  const { type, colorHex, contactShadowTex, ghosted = false } = params;
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: ghosted ? 0xcbd2dc : colorHex,
    metalness: 0.06,
    roughness: 0.82,
    transparent: ghosted,
    opacity: ghosted ? 0.52 : 1.0,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: ghosted ? 0x9ca3af : 0x4b5563,
    metalness: 0.08,
    roughness: 0.35,
    transparent: ghosted,
    opacity: ghosted ? 0.48 : 1.0,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: ghosted ? 0x9ca3af : 0x374151,
    metalness: 0.05,
    roughness: 0.9,
    transparent: ghosted,
    opacity: ghosted ? 0.5 : 1.0,
  });

  const length = type === 'TRUCK' || type === 'EMERGENCY' ? 6.2 : 4.45;
  const width = type === 'TRUCK' || type === 'EMERGENCY' ? 2.2 : 1.86;

  // Soft clay contact shadow flush on road
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 0.75, length + 0.75),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: ghosted ? 0.35 : 0.75,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.022;
  group.add(shadow);

  if (type === 'TRUCK' || type === 'EMERGENCY') {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(width * 0.92, 1.55, 1.8), bodyMat);
    cab.position.set(0, 1.1, -1.95);
    cab.castShadow = !ghosted;

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(width * 0.82, 0.62, 0.08), glassMat);
    windshield.position.set(0, 1.42, -2.86);

    const cargo = new THREE.Mesh(new THREE.BoxGeometry(width, 2.35, 4.15), bodyMat);
    cargo.position.set(0, 1.52, 0.95);
    cargo.castShadow = !ghosted;

    group.add(cab, windshield, cargo);
  } else {
    // Sculpted clay sedan/SUV silhouette (beveled ExtrudeGeometry side profile)
    const hull = new THREE.Shape();
    hull.moveTo(-2.15, 0.28);
    hull.lineTo(2.12, 0.28);
    hull.lineTo(2.2, 0.52);
    hull.lineTo(2.05, 0.78);
    hull.lineTo(1.1, 0.88);
    hull.lineTo(-1.32, 0.92);
    hull.lineTo(-2.14, 0.82);
    hull.lineTo(-2.22, 0.48);
    hull.closePath();

    const hullGeo = new THREE.ExtrudeGeometry(hull, {
      depth: width - 0.16,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    hullGeo.center();
    hullGeo.rotateY(Math.PI / 2);

    const lowerMesh = new THREE.Mesh(hullGeo, bodyMat);
    lowerMesh.position.set(0, 0.58, 0);
    lowerMesh.castShadow = !ghosted;
    lowerMesh.receiveShadow = true;

    const cabin = new THREE.Shape();
    cabin.moveTo(-1.28, 0);
    cabin.lineTo(0.88, 0);
    cabin.lineTo(0.35, 0.52);
    cabin.lineTo(-0.68, 0.52);
    cabin.closePath();

    const cabinGeo = new THREE.ExtrudeGeometry(cabin, {
      depth: width * 0.76,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 2,
    });
    cabinGeo.center();
    cabinGeo.rotateY(Math.PI / 2);

    const cabinMesh = new THREE.Mesh(cabinGeo, glassMat);
    cabinMesh.position.set(0, 1.12, 0.12);
    cabinMesh.castShadow = !ghosted;

    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 0.06, 1.05), bodyMat);
    roofCap.position.set(0, 1.38, 0.14);

    group.add(lowerMesh, cabinMesh, roofCap);
  }

  // 4 matte clay wheels grounded flush at y = 0
  const wGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14);
  wGeo.rotateZ(Math.PI / 2);
  const wheelZ = length * 0.31;
  for (const x of [-width * 0.46, width * 0.46]) {
    for (const z of [-wheelZ, wheelZ]) {
      const wheel = new THREE.Mesh(wGeo, darkMat);
      wheel.position.set(x, 0.34, z);
      group.add(wheel);
    }
  }

  return { group };
}

/**
 * Semantic Bridge Maintenance Road-Conflict Assembly:
 * Matte clay work truck + vivid safety-orange semantic traffic cones tapering lane closure.
 */
export function buildBridgeConflictHazard(textures: ProceduralTexturePack): THREE.Group {
  const group = new THREE.Group();
  const { group: truck } = buildTrafficVehicle({
    type: 'TRUCK',
    colorHex: 0x6b7280,
    contactShadowTex: textures.contactShadow,
  });
  truck.position.set(0, 0, -2.5);
  group.add(truck);

  // Clean directional merge-left board on rear of maintenance truck
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 1.05, 0.14),
    new THREE.MeshStandardMaterial({
      map: textures.chevronSign,
      roughness: 0.45,
      metalness: 0.1,
    })
  );
  board.position.set(0, 2.95, 1.15);
  group.add(board);

  // 7 bright safety-orange semantic traffic cones tapering the lane closure
  const coneGeo = new THREE.ConeGeometry(0.24, 0.78, 12);
  const coneBaseGeo = new THREE.BoxGeometry(0.48, 0.07, 0.48);
  const coneMat = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    roughness: 0.55,
    metalness: 0.05,
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0xc2410c,
    roughness: 0.75,
  });

  for (let i = 0; i < 7; i++) {
    const cGroup = new THREE.Group();
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.y = 0.42;
    cone.castShadow = true;
    const base = new THREE.Mesh(coneBaseGeo, baseMat);
    base.position.y = 0.035;
    cGroup.add(cone, base);
    cGroup.position.set(-1.35 + i * 0.32, 0, 4.5 + i * 4.2);
    group.add(cGroup);
  }

  return group;
}

/**
 * Three-Zone Minimalist Clay-Like World:
 * 1) Local Oakland Marathon Start (0m - 520m): sidewalks, city blocks, marathon start arch, local crosswalks
 * 2) Bridge Crossing (520m - 1620m): bridge deck barriers, towers & suspension cables
 * 3) Local San Francisco Embarcadero / Fisherman's Wharf (1620m - 2200m): local curbs, waterfront clay buildings & crosswalks
 */
export function buildSanFranciscoWorld(textures: ProceduralTexturePack): THREE.Group {
  const world = new THREE.Group();
  const totalLen = 2600;

  // 1. High-contrast cool light-gray ground plane
  const groundGeo = new THREE.PlaneGeometry(900, totalLen + 600);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xe3e7ee,
    roughness: 0.96,
    metalness: 0.0,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.set(-4.1, -0.06, -totalLen / 2 + 160);
  world.add(ground);

  // 2. Clean high-contrast semantic road deck (width = 16.4m)
  const deckGeo = new THREE.PlaneGeometry(16.4, totalLen);
  deckGeo.rotateX(-Math.PI / 2);
  const deckMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltSF,
    roughness: 0.9,
    metalness: 0.0,
  });
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.set(-4.1, 0, -totalLen / 2 + 140);
  deck.receiveShadow = true;
  world.add(deck);

  const curbMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.88,
    metalness: 0.04,
  });
  const cityBuildingMat = new THREE.MeshStandardMaterial({
    color: 0xd1d7e0,
    roughness: 0.85,
    metalness: 0.05,
  });
  const cityAccentMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.78,
    metalness: 0.08,
  });
  const towerClayMat = new THREE.MeshStandardMaterial({
    color: 0xb8c2cf,
    roughness: 0.8,
    metalness: 0.1,
  });
  const cableClayMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.75,
    metalness: 0.12,
  });

  // Helper to create crosswalk stripes on local city streets
  const addLocalCrosswalk = (zPos: number) => {
    const cwGroup = new THREE.Group();
    const stripeGeo = new THREE.PlaneGeometry(0.65, 2.8);
    stripeGeo.rotateX(-Math.PI / 2);
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8 });
    for (let sx = -11.2; sx <= 3.2; sx += 1.45) {
      const stripe = new THREE.Mesh(stripeGeo, stripeMat);
      stripe.position.set(sx, 0.015, zPos);
      cwGroup.add(stripe);
    }
    world.add(cwGroup);
  };

  // =========================================================================
  // ZONE 1: LOCAL OAKLAND MARATHON START (z = +80 to -520)
  // =========================================================================
  for (const xSide of [-13.6, 5.4]) {
    const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 620), curbMat);
    sidewalk.position.set(xSide, 0.08, -220);
    sidewalk.receiveShadow = true;
    world.add(sidewalk);
  }

  // Marathon Start Gantry Arch at z = -22m
  const gantry = new THREE.Group();
  for (const px of [-12.6, 4.4]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.4, 0.45), cityAccentMat);
    pillar.position.set(px, 2.7, -22);
    gantry.add(pillar);
  }
  const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(17.8, 1.15, 0.5), cityAccentMat);
  crossBeam.position.set(-4.1, 5.2, -22);
  gantry.add(crossBeam);
  world.add(gantry);

  // Marathon course cones along Oakland start block
  const marathonConeGeo = new THREE.ConeGeometry(0.18, 0.56, 10);
  const marathonConeMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.55 });
  for (let i = 0; i < 8; i++) {
    const cone = new THREE.Mesh(marathonConeGeo, marathonConeMat);
    cone.position.set(3.85, 0.28, -10 - i * 16);
    world.add(cone);
  }

  // Minimalist clay Oakland city buildings flanking Zone 1
  const oaklandBuildings = [
    { x: -22, z: -55, w: 12, h: 14, d: 22 },
    { x: 14, z: -70, w: 13, h: 18, d: 26 },
    { x: -24, z: -140, w: 14, h: 24, d: 28 },
    { x: 15, z: -165, w: 11, h: 12, d: 20 },
    { x: -21, z: -245, w: 13, h: 20, d: 24 },
    { x: 16, z: -280, w: 14, h: 28, d: 30 },
    { x: -23, z: -365, w: 12, h: 16, d: 22 },
    { x: 14, z: -405, w: 13, h: 15, d: 24 },
  ];
  for (const b of oaklandBuildings) {
    const bMesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), cityBuildingMat);
    bMesh.position.set(b.x, b.h / 2, b.z);
    bMesh.castShadow = true;
    bMesh.receiveShadow = true;
    world.add(bMesh);
  }
  addLocalCrosswalk(-185);
  addLocalCrosswalk(-440);

  // =========================================================================
  // ZONE 2: BRIDGE CROSSING (z = -520 to -1620)
  // =========================================================================
  const bridgeLen = 1100;
  for (const xSide of [-12.6, 4.4]) {
    const barrier = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.92, bridgeLen), towerClayMat);
    barrier.position.set(xSide, 0.46, -520 - bridgeLen / 2);
    barrier.receiveShadow = true;
    world.add(barrier);
  }

  // Sculptural Bridge Towers (East SAS spire + West twin portal towers)
  const towerPositions = [
    { z: -740, singleEastTower: true },
    { z: -1140, singleEastTower: false },
    { z: -1480, singleEastTower: false },
  ];
  for (const tp of towerPositions) {
    const tower = new THREE.Group();
    if (tp.singleEastTower) {
      const spire = new THREE.Mesh(new THREE.BoxGeometry(2.6, 52, 2.8), towerClayMat);
      spire.position.set(-14.2, 26, 0);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.2, 3.4), cityAccentMat);
      cap.position.set(-14.2, 52.5, 0);
      tower.add(spire, cap);
    } else {
      for (const lx of [-13.4, 5.2]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(2.0, 44, 2.2), towerClayMat);
        leg.position.set(lx, 22, 0);
        tower.add(leg);
      }
      for (const cy of [15, 29, 41]) {
        const cross = new THREE.Mesh(new THREE.BoxGeometry(20.4, 1.8, 1.6), towerClayMat);
        cross.position.set(-4.1, cy, 0);
        tower.add(cross);
      }
    }
    tower.position.z = tp.z;
    world.add(tower);
  }

  // Catenary suspension cables over the bridge span only
  const cableStartZ = -960;
  const cableEndZ = -1610;
  for (const xCable of [-13.4, 5.2]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const z = THREE.MathUtils.lerp(cableStartZ, cableEndZ, t);
      const sag = Math.abs(Math.sin(t * Math.PI * 2));
      const y = 12 + (1 - sag) * 28;
      pts.push(new THREE.Vector3(xCable, y, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const cableMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.24, 6, false), cableClayMat);
    world.add(cableMesh);
  }

  // =========================================================================
  // ZONE 3: LOCAL SAN FRANCISCO EMBARCADERO & FISHERMAN'S WHARF (z = -1620 to -2350)
  // =========================================================================
  for (const xSide of [-13.6, 5.4]) {
    const sfSidewalk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 740), curbMat);
    sfSidewalk.position.set(xSide, 0.08, -1990);
    sfSidewalk.receiveShadow = true;
    world.add(sfSidewalk);
  }

  const sfBuildings = [
    { x: -22, z: -1690, w: 13, h: 16, d: 24 },
    { x: 15, z: -1720, w: 12, h: 10, d: 34 }, // Ferry terminal / waterfront pier massing
    { x: -23, z: -1830, w: 14, h: 22, d: 26 },
    { x: 15, z: -1870, w: 11, h: 9, d: 30 },
    { x: -21, z: -1980, w: 13, h: 18, d: 24 },
    { x: 15, z: -2030, w: 12, h: 11, d: 32 },
    { x: -22, z: -2140, w: 14, h: 15, d: 26 },
    { x: 14, z: -2185, w: 12, h: 12, d: 24 }, // Fisherman's Wharf pierfront
  ];
  for (const b of sfBuildings) {
    const bMesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), cityBuildingMat);
    bMesh.position.set(b.x, b.h / 2, b.z);
    bMesh.castShadow = true;
    bMesh.receiveShadow = true;
    world.add(bMesh);
  }
  addLocalCrosswalk(-1760);
  addLocalCrosswalk(-2040);

  // Minimalist distance marker posts along right edge (instanced)
  const postGeo = new THREE.BoxGeometry(0.14, 1.2, 0.14);
  const postCount = 24;
  const postInst = new THREE.InstancedMesh(postGeo, cableClayMat, postCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < postCount; i++) {
    dummy.position.set(5.1, 0.6, -i * 100);
    dummy.updateMatrix();
    postInst.setMatrixAt(i, dummy.matrix);
  }
  postInst.computeBoundingSphere();
  world.add(postInst);

  return world;
}
