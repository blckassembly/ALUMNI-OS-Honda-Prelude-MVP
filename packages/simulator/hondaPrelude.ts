import * as THREE from 'three';

export interface HondaPreludeRig {
  root: THREE.Group;
  wheelMeshes: THREE.Group[];
  frontWheelPivots: THREE.Group[];
  brakeLightMaterial: THREE.MeshStandardMaterial;
  leftIndicatorMaterial: THREE.MeshStandardMaterial;
  rightIndicatorMaterial: THREE.MeshStandardMaterial;
  sensorRingMaterial: THREE.MeshStandardMaterial;
  updateVisuals: (params: {
    wheelRotationRad: number;
    steeringAngleDeg: number;
    braking: boolean;
    turnSignal: 'OFF' | 'LEFT' | 'RIGHT';
    elapsedSec: number;
    autonomyActive: boolean;
  }) => void;
}

/**
 * Composite 14-part procedural Honda Prelude coupe model (bottom-center pivoted at y = 0).
 * Faces -Z in local space (+X right, +Y up, -Z forward).
 */
export function buildHondaPreludeModel(contactShadowTex: THREE.Texture): HondaPreludeRig {
  const root = new THREE.Group();
  root.name = 'HondaPreludeHero';

  // Materials calibrated for minimalist light-gray / white clay semantic scene
  const bodyPaintMat = new THREE.MeshPhysicalMaterial({
    color: 0xe8edf3, // Crisp Pearl Silver-White Honda Prelude
    metalness: 0.42,
    roughness: 0.24,
    clearcoat: 0.88,
    clearcoatRoughness: 0.12,
  });

  const darkCarbonTrimMat = new THREE.MeshStandardMaterial({
    color: 0x374151,
    metalness: 0.15,
    roughness: 0.78,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1f2937,
    metalness: 0.12,
    roughness: 0.1,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
  });

  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    metalness: 0.65,
    roughness: 0.28,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x262b33,
    metalness: 0.05,
    roughness: 0.9,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xeff6ff,
    emissiveIntensity: 0.9,
    roughness: 0.15,
    metalness: 0.1,
  });

  const brakeLightMaterial = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: 0xef4444,
    emissiveIntensity: 0.45,
    roughness: 0.24,
    metalness: 0.1,
  });

  const leftIndicatorMaterial = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.04,
    roughness: 0.2,
  });

  const rightIndicatorMaterial = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.04,
    roughness: 0.2,
  });

  const sensorRingMaterial = new THREE.MeshStandardMaterial({
    color: 0x2563eb,
    emissive: 0x2563eb,
    emissiveIntensity: 0.75,
    roughness: 0.3,
    metalness: 0.2,
  });

  // 1. Soft radial contact shadow flush on bright road (y = 0.025 prevents Z-fighting)
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 5.3),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  // 2. Primary sculpted lower coupe body (beveled ExtrudeGeometry side profile extruded along X)
  const hullProfile = new THREE.Shape();
  hullProfile.moveTo(-2.22, 0.26); // rear diffuser bottom
  hullProfile.lineTo(2.15, 0.24); // front chin splitter
  hullProfile.lineTo(2.26, 0.44); // sharp Prelude nose
  hullProfile.lineTo(2.12, 0.72); // hood lip
  hullProfile.lineTo(1.12, 0.86); // base of windshield
  hullProfile.lineTo(-1.35, 0.9); // rear shoulder deck
  hullProfile.lineTo(-2.16, 0.82); // rear tail deck
  hullProfile.lineTo(-2.26, 0.46); // rear bumper
  hullProfile.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullProfile, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.07,
    bevelSegments: 3,
  });
  hullGeo.center();
  hullGeo.rotateY(Math.PI / 2);
  const hullMesh = new THREE.Mesh(hullGeo, bodyPaintMat);
  hullMesh.position.set(0, 0.56, 0);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  root.add(hullMesh);

  // 3. Secondary fastback greenhouse / cabin canopy (ExtrudeGeometry)
  const cabinProfile = new THREE.Shape();
  cabinProfile.moveTo(-1.45, 0.0);
  cabinProfile.lineTo(0.95, 0.0);
  cabinProfile.lineTo(0.32, 0.48); // raked windshield
  cabinProfile.lineTo(-0.56, 0.5); // coupe roofline
  cabinProfile.lineTo(-1.42, 0.05); // fastback rear glass slope
  cabinProfile.closePath();

  const cabinGeo = new THREE.ExtrudeGeometry(cabinProfile, {
    depth: 1.32,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 3,
  });
  cabinGeo.center();
  cabinGeo.rotateY(Math.PI / 2);
  const cabinMesh = new THREE.Mesh(cabinGeo, glassMat);
  cabinMesh.position.set(0, 1.07, 0.16);
  cabinMesh.castShadow = true;
  root.add(cabinMesh);

  // 4. Painted roof cap strip over the fastback glass
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.05, 1.05), bodyPaintMat);
  roofCap.position.set(0, 1.34, 0.08);
  roofCap.castShadow = true;
  root.add(roofCap);

  // 5. Lower aero splitter & side skirts (matte carbon)
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.07, 4.46), darkCarbonTrimMat);
  splitter.position.set(0, 0.24, 0);
  root.add(splitter);

  // 6. Front signature full-width Prelude LED light bar + lower intake grille
  const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.2, 0.12), darkCarbonTrimMat);
  frontGrille.position.set(0, 0.44, -2.23);
  root.add(frontGrille);

  const frontDrlBar = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.055, 0.08), headlightMat);
  frontDrlBar.position.set(0, 0.68, -2.24);
  root.add(frontDrlBar);

  // 7. Rear full-width taillight bar + crisp wide amber turn indicators + ducktail spoiler + dual exhausts
  const rearLightBar = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.075, 0.08), brakeLightMaterial);
  rearLightBar.position.set(0, 0.78, 2.24);
  root.add(rearLightBar);

  const leftSignalMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.085, 0.11), leftIndicatorMaterial);
  leftSignalMesh.position.set(-0.68, 0.68, 2.25);
  root.add(leftSignalMesh);

  const rightSignalMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.085, 0.11), rightIndicatorMaterial);
  rightSignalMesh.position.set(0.68, 0.68, 2.25);
  root.add(rightSignalMesh);

  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.05, 0.2), darkCarbonTrimMat);
  spoiler.position.set(0, 0.92, 2.12);
  spoiler.rotation.x = 0.14;
  root.add(spoiler);

  const exhaustGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.16, 12);
  exhaustGeo.rotateX(Math.PI / 2);
  for (const xPos of [-0.56, 0.56]) {
    const tip = new THREE.Mesh(exhaustGeo, alloyMat);
    tip.position.set(xPos, 0.3, 2.25);
    root.add(tip);
  }

  // 8. Side wing mirrors with amber turn-signal repeaters visible from elevated camera
  for (const side of [-1, 1]) {
    const mirrorGroup = new THREE.Group();
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.06), darkCarbonTrimMat);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.14), bodyPaintMat);
    housing.position.set(side * 0.09, 0.03, 0);
    const repeater = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.035, 0.06),
      side < 0 ? leftIndicatorMaterial : rightIndicatorMaterial
    );
    repeater.position.set(side * 0.1, 0.04, 0.05);
    mirrorGroup.add(stalk, housing, repeater);
    mirrorGroup.position.set(side * 0.92, 0.96, -0.52);
    root.add(mirrorGroup);
  }

  // 9. Low-profile ALUMNI OS 8-camera roof telemetry bridge (accent detail)
  const sensorPod = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.065, 0.22), darkCarbonTrimMat);
  sensorPod.position.set(0, 1.39, -0.22);
  root.add(sensorPod);

  const sensorAccent = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.022, 0.23), sensorRingMaterial);
  sensorAccent.position.set(0, 1.4, -0.22);
  root.add(sensorAccent);

  // 10. Four composite wheels (tire + alloy hub + brake disc), front pair inside steering pivots
  const wheelMeshes: THREE.Group[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const wheelPositions: Array<{ x: number; z: number; isFront: boolean }> = [
    { x: -0.9, z: -1.36, isFront: true },
    { x: 0.9, z: -1.36, isFront: true },
    { x: -0.9, z: 1.34, isFront: false },
    { x: 0.9, z: 1.34, isFront: false },
  ];

  const tireGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.25, 22);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.23, 0.23, 0.26, 14);
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.275, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.27, 0.38, 0.045);

  for (const wp of wheelPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(wp.x, 0.34, wp.z);

    const spinGroup = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, alloyMat);
    const hub = new THREE.Mesh(hubGeo, darkCarbonTrimMat);
    const spokeA = new THREE.Mesh(spokeGeo, darkCarbonTrimMat);
    const spokeB = new THREE.Mesh(spokeGeo, darkCarbonTrimMat);
    spokeB.rotation.x = Math.PI / 2;

    spinGroup.add(tire, rim, hub, spokeA, spokeB);
    pivot.add(spinGroup);
    root.add(pivot);

    wheelMeshes.push(spinGroup);
    if (wp.isFront) {
      frontWheelPivots.push(pivot);
    }
  }

  return {
    root,
    wheelMeshes,
    frontWheelPivots,
    brakeLightMaterial,
    leftIndicatorMaterial,
    rightIndicatorMaterial,
    sensorRingMaterial,
    updateVisuals: ({ wheelRotationRad, steeringAngleDeg, braking, turnSignal, elapsedSec, autonomyActive }) => {
      for (const w of wheelMeshes) {
        w.rotation.x = -wheelRotationRad;
      }
      const steerRad = THREE.MathUtils.degToRad(-steeringAngleDeg);
      for (const p of frontWheelPivots) {
        p.rotation.y = steerRad;
      }
      brakeLightMaterial.emissiveIntensity = braking ? 2.8 : 0.75;
      const blinkOn = Math.floor(elapsedSec * 2.8) % 2 === 0;
      leftIndicatorMaterial.emissiveIntensity = turnSignal === 'LEFT' && blinkOn ? 5.5 : 0.04;
      rightIndicatorMaterial.emissiveIntensity = turnSignal === 'RIGHT' && blinkOn ? 5.5 : 0.04;
      sensorRingMaterial.emissiveIntensity = autonomyActive ? 1.65 : 0.35;
    },
  };
}
