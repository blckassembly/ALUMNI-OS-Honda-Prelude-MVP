import * as THREE from 'three';

export interface ProceduralTexturePack {
  asphaltSF: THREE.CanvasTexture;
  asphaltNYC: THREE.CanvasTexture;
  buildingGlass: THREE.CanvasTexture;
  buildingArtDeco: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  chevronSign: THREE.CanvasTexture;
  dispose: () => void;
}

function createAsphaltTexture(maxAnisotropy: number, isUrban: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Base dark asphalt
  ctx.fillStyle = isUrban ? '#1b222a' : '#202830';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle aggregate grain
  for (let i = 0; i < 4200; i++) {
    const x = (i * 73) % 512;
    const y = (i * 197 + Math.floor(i / 7) * 13) % 512;
    const shade = 24 + ((i * 29) % 24);
    ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 8})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle tire wear tracks on forward lanes (right half of 4-lane road)
  ctx.fillStyle = 'rgba(10, 14, 18, 0.24)';
  ctx.fillRect(285, 0, 74, 512);
  ctx.fillRect(395, 0, 74, 512);
  ctx.fillRect(42, 0, 74, 512);
  ctx.fillRect(152, 0, 74, 512);

  // Outer solid white edge lines
  ctx.fillStyle = '#d4e2ec';
  ctx.fillRect(14, 0, 6, 512);
  ctx.fillRect(492, 0, 6, 512);

  // Double yellow median line down center
  ctx.fillStyle = '#eab308';
  ctx.fillRect(247, 0, 6, 512);
  ctx.fillRect(259, 0, 6, 512);

  // Dashed white lane dividers (left opposing pair & right forward pair)
  ctx.fillStyle = '#e2eef7';
  for (let y = 16; y < 512; y += 96) {
    ctx.fillRect(131, y, 5, 48);
    ctx.fillRect(376, y, 5, 48);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, isUrban ? 80 : 110);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createBuildingTexture(maxAnisotropy: number, style: 'glass' | 'artdeco'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  if (style === 'glass') {
    ctx.fillStyle = '#142230';
    ctx.fillRect(0, 0, 256, 512);
  } else {
    ctx.fillStyle = '#2a2d36';
    ctx.fillRect(0, 0, 256, 512);
  }

  const cols = style === 'glass' ? 8 : 6;
  const rows = 20;
  const padX = style === 'glass' ? 5 : 9;
  const padY = 6;
  const cellW = 256 / cols;
  const cellH = 512 / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const hash = ((r * 37 + c * 17) ^ (r * 13)) % 19;
      let fill = style === 'glass' ? '#1c3447' : '#1b2029';
      if (hash < 4) {
        fill = '#7dd3fc'; // cool cyan-lit office
      } else if (hash < 7) {
        fill = '#fde68a'; // warm interior office
      } else if (hash < 10) {
        fill = '#38546b'; // twilight sky reflection
      }
      ctx.fillStyle = fill;
      ctx.fillRect(c * cellW + padX * 0.5, r * cellH + padY * 0.5, cellW - padX, cellH - padY);
    }
  }

  // Horizontal architectural spandrel bands
  ctx.fillStyle = style === 'glass' ? 'rgba(9, 17, 25, 0.7)' : 'rgba(56, 61, 74, 0.8)';
  for (let r = 0; r < rows; r += 4) {
    ctx.fillRect(0, r * cellH, 256, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.30)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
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
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 120);

  // Left-pointing amber chevrons (merge left around bridge hazard)
  ctx.fillStyle = '#fbbf24';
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
  const asphaltSF = createAsphaltTexture(maxAnisotropy, false);
  const asphaltNYC = createAsphaltTexture(maxAnisotropy, true);
  const buildingGlass = createBuildingTexture(maxAnisotropy, 'glass');
  const buildingArtDeco = createBuildingTexture(maxAnisotropy, 'artdeco');
  const contactShadow = createContactShadowTexture();
  const chevronSign = createChevronSignTexture(maxAnisotropy);

  return {
    asphaltSF,
    asphaltNYC,
    buildingGlass,
    buildingArtDeco,
    contactShadow,
    chevronSign,
    dispose: () => {
      asphaltSF.dispose();
      asphaltNYC.dispose();
      buildingGlass.dispose();
      buildingArtDeco.dispose();
      contactShadow.dispose();
      chevronSign.dispose();
    },
  };
}
