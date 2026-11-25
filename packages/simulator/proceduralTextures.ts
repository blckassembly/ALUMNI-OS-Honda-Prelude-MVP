import * as THREE from 'three';

export interface ProceduralTexturePack {
  asphaltSF: THREE.CanvasTexture;
  trajectoryChevron: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  chevronSign: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Minimalist clay-like off-white / light-gray semantic road surface
 * with crisp neutral gray dashed lane lines and subtle yellow left median boundary.
 */
function createSemanticRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Clean off-white / light-gray semantic asphalt
  ctx.fillStyle = '#f7f8fa';
  ctx.fillRect(0, 0, 512, 512);

  // Very subtle light-gray lane surface shading so lanes read cleanly in clay rendering
  ctx.fillStyle = '#f1f3f6';
  ctx.fillRect(18, 0, 224, 512);
  ctx.fillStyle = '#f9fafb';
  ctx.fillRect(268, 0, 226, 512);

  // Subtle solid outer shoulder lines (clean neutral gray)
  ctx.fillStyle = '#d1d5db';
  ctx.fillRect(14, 0, 5, 512);
  ctx.fillRect(492, 0, 5, 512);

  // Clean yellow left highway boundary / median line (matching semantic FSD visualization)
  ctx.fillStyle = '#eab308';
  ctx.fillRect(250, 0, 5, 512);
  ctx.fillRect(260, 0, 5, 512);

  // Crisp light-gray dashed lane dividers
  ctx.fillStyle = '#bfc7d3';
  for (let y = 18; y < 512; y += 92) {
    ctx.fillRect(131, y, 5, 44);
    ctx.fillRect(378, y, 5, 44);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 145);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Navigation blue predicted driving trajectory ribbon with subtle forward chevrons.
 */
function createTrajectoryChevronTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Crisp navigation blue base
  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle side edge highlight lines
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(0, 0, 12, 256);
  ctx.fillRect(244, 0, 12, 256);

  // Soft forward-pointing chevrons
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const yOffset of [74, 202]) {
    ctx.beginPath();
    ctx.moveTo(52, yOffset + 34);
    ctx.lineTo(128, yOffset - 22);
    ctx.lineTo(204, yOffset + 34);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 12);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Soft ambient occlusion contact shadow calibrated for bright clay surfaces */
function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 12, 64, 64, 60);
  grad.addColorStop(0, 'rgba(17, 24, 39, 0.36)');
  grad.addColorStop(0.55, 'rgba(17, 24, 39, 0.16)');
  grad.addColorStop(1, 'rgba(17, 24, 39, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChevronSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#374151';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#ea580c';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 120);

  // Left-pointing safety-orange merge chevrons
  ctx.fillStyle = '#fb923c';
  for (let i = 0; i < 3; i++) {
    const x = 68 + i * 56;
    ctx.beginPath();
    ctx.moveTo(x - 24, 64);
    ctx.lineTo(x + 8, 28);
    ctx.lineTo(x + 22, 28);
    ctx.lineTo(x - 10, 64);
    ctx.lineTo(x + 22, 100);
    ctx.lineTo(x + 8, 100);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createProceduralTexturePack(maxAnisotropy: number): ProceduralTexturePack {
  const asphaltSF = createSemanticRoadTexture(maxAnisotropy);
  const trajectoryChevron = createTrajectoryChevronTexture(maxAnisotropy);
  const contactShadow = createContactShadowTexture();
  const chevronSign = createChevronSignTexture(maxAnisotropy);

  return {
    asphaltSF,
    trajectoryChevron,
    contactShadow,
    chevronSign,
    dispose: () => {
      asphaltSF.dispose();
      trajectoryChevron.dispose();
      contactShadow.dispose();
      chevronSign.dispose();
    },
  };
}
