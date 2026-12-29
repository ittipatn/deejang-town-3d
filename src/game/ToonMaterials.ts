import * as THREE from 'three';

let sharedGradientMap: THREE.DataTexture | null = null;

export function getToonGradientMap(): THREE.DataTexture {
  if (sharedGradientMap) return sharedGradientMap;
  // 4-step smooth-ish cel-shading ramp for vibrant cartoon look
  const colors = new Uint8Array([
    155, 155, 165, 255,
    205, 205, 210, 255,
    240, 240, 240, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(colors, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  sharedGradientMap = tex;
  return tex;
}

export function toonMat(
  color: THREE.ColorRepresentation,
  options?: {
    emissive?: THREE.ColorRepresentation;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
    map?: THREE.Texture;
  }
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: getToonGradientMap(),
    emissive: options?.emissive ?? 0x000000,
    emissiveIntensity: options?.emissiveIntensity ?? 0,
    transparent: options?.transparent ?? false,
    opacity: options?.opacity ?? 1,
    side: options?.side ?? THREE.FrontSide,
    map: options?.map ?? null,
  });
}

export type FaceMood = 'happy' | 'cheer' | 'surprised' | 'angry' | 'dizzy' | 'thief' | 'elder' | 'police';

const faceTextureCache = new Map<string, THREE.CanvasTexture>();

export function getFaceTexture(mood: FaceMood, skinHex = '#ffe2c6'): THREE.CanvasTexture {
  const key = `${mood}_${skinHex}`;
  const cached = faceTextureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Transparent background so it sits seamlessly on the SD head
  ctx.clearRect(0, 0, 256, 256);

  // Subtle rosy cheeks
  if (mood !== 'thief') {
    ctx.fillStyle = 'rgba(255, 128, 150, 0.45)';
    ctx.beginPath();
    ctx.ellipse(66, 154, 22, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(190, 154, 22, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bandit eye mask for thief
  if (mood === 'thief') {
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.roundRect(28, 92, 200, 56, 26);
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  // Eyes
  const drawCuteEye = (cx: number, cy: number) => {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 18, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Big white sparkle
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 6, cy - 7, 7, 0, Math.PI * 2);
    ctx.fill();
    // Small secondary sparkle
    ctx.beginPath();
    ctx.arc(cx + 6, cy + 7, 3.5, 0, Math.PI * 2);
    ctx.fill();
  };

  if (mood === 'happy' || mood === 'police') {
    drawCuteEye(84, 120);
    drawCuteEye(172, 120);
    // Cute brows
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(84, 92, 14, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(172, 92, 14, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    if (mood === 'police') {
      // Friendly neat mustache
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.ellipse(115, 162, 16, 7, -0.2, 0, Math.PI * 2);
      ctx.ellipse(141, 162, 16, 7, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Smile
    ctx.strokeStyle = '#472525';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(128, 152, 22, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
  } else if (mood === 'cheer') {
    // Happy curved ^_^ eyes
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(84, 128, 20, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(172, 128, 20, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();

    // Big open D smile
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(128, 156, 24, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#472525';
    ctx.lineWidth = 5;
    ctx.stroke();
  } else if (mood === 'elder') {
    // Gentle smiling eyes with round glasses
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(84, 126, 15, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(172, 126, 15, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    // Round glasses
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(84, 122, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(172, 122, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(110, 122);
    ctx.lineTo(146, 122);
    ctx.stroke();

    // Warm smile
    ctx.strokeStyle = '#472525';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(128, 156, 18, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  } else if (mood === 'surprised') {
    // Wide shocked eyes
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(84, 120, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(172, 120, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(84, 120, 7, 0, Math.PI * 2);
    ctx.arc(172, 120, 7, 0, Math.PI * 2);
    ctx.fill();

    // O mouth
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.ellipse(128, 168, 14, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#472525';
    ctx.lineWidth = 5;
    ctx.stroke();
  } else if (mood === 'angry') {
    drawCuteEye(84, 124);
    drawCuteEye(172, 124);
    // Angry slanted brows
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(60, 94);
    ctx.lineTo(106, 108);
    ctx.moveTo(196, 94);
    ctx.lineTo(150, 108);
    ctx.stroke();

    // Frown
    ctx.strokeStyle = '#472525';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(128, 182, 20, Math.PI * 1.2, Math.PI * 1.8);
    ctx.stroke();
  } else if (mood === 'dizzy') {
    // > < / X X knocked-out eyes
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    const drawX = (cx: number, cy: number) => {
      ctx.beginPath();
      ctx.moveTo(cx - 15, cy - 15);
      ctx.lineTo(cx + 15, cy + 15);
      ctx.moveTo(cx + 15, cy - 15);
      ctx.lineTo(cx - 15, cy + 15);
      ctx.stroke();
    };
    drawX(84, 120);
    drawX(172, 120);

    // Wavy dizzy mouth
    ctx.strokeStyle = '#472525';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(100, 168);
    ctx.quadraticCurveTo(114, 154, 128, 168);
    ctx.quadraticCurveTo(142, 182, 156, 168);
    ctx.stroke();
  } else if (mood === 'thief') {
    // Sneaky white eyes inside black mask
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(84, 120, 17, 13, 0.15, 0, Math.PI * 2);
    ctx.ellipse(172, 120, 17, 13, -0.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(88, 121, 6, 0, Math.PI * 2);
    ctx.arc(168, 121, 6, 0, Math.PI * 2);
    ctx.fill();

    // Cheeky smirk
    ctx.strokeStyle = '#472525';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(104, 168);
    ctx.quadraticCurveTo(132, 180, 158, 158);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  faceTextureCache.set(key, tex);
  return tex;
}

export function createSignTexture(
  title: string,
  subtitle: string,
  bgColor: string,
  borderColor: string,
  textColor = '#ffffff'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(8, 8, 496, 176, 28);
  ctx.fill();

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 12;
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.font = 'bold 54px Kanit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 78);

  ctx.font = '600 30px Kanit, sans-serif';
  ctx.globalAlpha = 0.92;
  ctx.fillText(subtitle, 256, 138);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
