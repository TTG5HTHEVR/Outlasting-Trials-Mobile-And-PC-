import * as THREE from 'three';
import type { PlayerCustomization } from './types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeLinearNoise(seed: number, grid = 16) {
  const rnd = mulberry32(seed);
  const g = new Float32Array(grid * grid);
  for (let i = 0; i < g.length; i++) g[i] = rnd();
  return (u: number, v: number) => {
    const x = (((u % 1) + 1) % 1) * grid;
    const y = (((v % 1) + 1) % 1) * grid;
    const x0 = Math.floor(x) % grid;
    const y0 = Math.floor(y) % grid;
    const x1 = (x0 + 1) % grid;
    const y1 = (y0 + 1) % grid;
    const fx = x - Math.floor(x);
    const fy = y - Math.floor(y);
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const n00 = g[y0 * grid + x0];
    const n10 = g[y0 * grid + x1];
    const n01 = g[y1 * grid + x0];
    const n11 = g[y1 * grid + x1];
    return (n00 + (n10 - n00) * sx) * (1 - sy) + (n01 + (n11 - n01) * sx) * sy;
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function heightToNormal(
  height: Float32Array,
  size: number,
  strength: number,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const s = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx];
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (s(x + 1, y - 1) + 2 * s(x + 1, y) + s(x + 1, y + 1) - (s(x - 1, y - 1) + 2 * s(x - 1, y) + s(x - 1, y + 1))) * strength;
      const dy = (s(x - 1, y + 1) + 2 * s(x, y + 1) + s(x + 1, y + 1) - (s(x - 1, y - 1) + 2 * s(x, y - 1) + s(x + 1, y - 1))) * strength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const idx = (y * size + x) * 4;
      data[idx] = clampByte((-dx * inv * 0.5 + 0.5) * 255);
      data[idx + 1] = clampByte((-dy * inv * 0.5 + 0.5) * 255);
      data[idx + 2] = clampByte((inv * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export interface HumanDetailTextures {
  skinMicroNormal: THREE.CanvasTexture;
  clothRoughness: THREE.CanvasTexture;
  eyePlayer: THREE.CanvasTexture;
  eyeEntity: THREE.CanvasTexture;
  hairTexture: THREE.CanvasTexture;
  hairAlpha: THREE.CanvasTexture;
  gownColor: THREE.CanvasTexture;
  gownAlpha: THREE.CanvasTexture;
  gownNormal: THREE.DataTexture;
  entityFaceMap: THREE.CanvasTexture;
  entityFaceNormal: THREE.DataTexture;
  entityFaceRoughness: THREE.CanvasTexture;
  entityBodyMap: THREE.CanvasTexture;
  entityBodyRoughness: THREE.CanvasTexture;
  playerFaceMap: THREE.CanvasTexture;
  playerFaceNormal: THREE.DataTexture;
  playerFaceRoughness: THREE.CanvasTexture;
  updatePlayerSkinTone: (hex: string) => void;
  dispose: () => void;
}

/**
 * Subtle, photographic human face map aligned with buildSculptedHeadGeometry (u=0.5 straight +Z).
 * Soft natural transitions (no harsh black neck seam or cartoon outlines).
 */
function paintFaceCanvas(
  colorCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  height: Float32Array,
  size: number,
  baseHex: string,
  isEntity: boolean,
) {
  const [br, bg, bb] = hexToRgb(baseHex);
  const n1 = makeLinearNoise(isEntity ? 701 : 301, 12);
  const n2 = makeLinearNoise(isEntity ? 702 : 302, 28);
  const n3 = makeLinearNoise(isEntity ? 703 : 303, 64);
  const rnd = mulberry32(isEntity ? 999 : 444);

  const cImg = colorCtx.createImageData(size, size);
  const rImg = roughCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size; // 0 = crown, 0.5 = eye line, 1 = under chin
    for (let x = 0; x < size; x++) {
      const u = x / size; // 0.5 = centerline (+Z)
      const dx = (u - 0.5) / 0.25;

      const m1 = n1(u * 2, v * 2);
      const m2 = n2(u * 3, v * 3);
      const m3 = n3(u * 6, v * 6);
      const grain = (m1 * 0.5 + m2 * 0.3 + m3 * 0.2) - 0.5;

      let r = br + grain * (isEntity ? 28 : 12);
      let g = bg + grain * (isEntity ? 24 : 10);
      let b = bb + grain * (isEntity ? 22 : 9);
      let rough = isEntity ? 0.52 + m2 * 0.24 : 0.62 + m2 * 0.14;
      let h = 0.5 + (m3 - 0.5) * 0.12;

      // Subtle natural subsurface warmth on nose bridge & cheekbones
      const noseWarm = Math.exp(-dx * dx * 20) * Math.exp(-Math.pow((v - 0.53) / 0.09, 2));
      const cheekWarm =
        Math.exp(-Math.pow((Math.abs(dx) - 0.36) / 0.2, 2)) *
        Math.exp(-Math.pow((v - 0.55) / 0.09, 2));

      if (!isEntity) {
        r += noseWarm * 11 + cheekWarm * 10;
        g += noseWarm * 2 + cheekWarm * 2;
        b += noseWarm * 1;
        // Forehead/nose T-zone subtle natural oil sheen
        const tZone = Math.exp(-dx * dx * 5) * Math.exp(-Math.pow((v - 0.38) / 0.12, 2));
        rough -= tZone * 0.12 + noseWarm * 0.14;
      } else {
        const bruise = Math.max(0, m1 - 0.5) * 1.3;
        r -= bruise * 18;
        g -= bruise * 22;
        b -= bruise * 9;
        const sweat = Math.exp(-dx * dx * 4.5) * Math.exp(-Math.pow((v - 0.38) / 0.14, 2));
        rough -= sweat * 0.22;
      }

      // Soft orbital eye socket shading (sits RIGHT behind the recessed eyeball)
      const eyeU = Math.abs(Math.abs(u - 0.5) - 0.062);
      const eyeV = v - 0.472;
      const orbitalMask = Math.exp(-Math.pow(eyeU / 0.036, 2) - Math.pow(eyeV / 0.036, 2));
      const darkEye = isEntity ? 0.56 : 0.16;
      r *= 1 - orbitalMask * darkEye;
      g *= 1 - orbitalMask * (darkEye + 0.04);
      b *= 1 - orbitalMask * (darkEye * 0.85);
      h -= orbitalMask * 0.1;

      // Very subtle beard/jaw stubble shadow on player (NO harsh dark band on neck!)
      if (!isEntity && Math.abs(dx) < 0.5 && v > 0.62 && v < 0.8) {
        const jawCurve = 0.63 + Math.pow(Math.abs(dx) / 0.5, 2.2) * 0.06;
        const chinDist = Math.max(0, v - jawCurve);
        const mask = Math.min(1, chinDist * 14) * Math.exp(-Math.pow((v - 0.72) / 0.09, 2));
        const stub = n3(u * 18, v * 18) > 0.4 ? 1 : 0.25;
        const str = mask * stub * 0.14;
        r *= 1 - str;
        g *= 1 - str;
        b *= 1 - str * 0.9;
      }

      const idx = (y * size + x) * 4;
      cImg.data[idx] = clampByte(r);
      cImg.data[idx + 1] = clampByte(g);
      cImg.data[idx + 2] = clampByte(b);
      cImg.data[idx + 3] = 255;

      const rv = clampByte(Math.max(0.24, Math.min(0.92, rough)) * 255);
      rImg.data[idx] = rv;
      rImg.data[idx + 1] = rv;
      rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;

      height[y * size + x] = h;
    }
  }

  colorCtx.putImageData(cImg, 0, 0);
  roughCtx.putImageData(rImg, 0, 0);

  const cx = size * 0.5;

  // Natural feathered eyebrows positioned right along the sculpted brow ridge
  const browY = size * 0.425;
  colorCtx.save();
  for (const side of [-1, 1]) {
    const startX = cx + side * size * 0.024;
    const endX = cx + side * size * 0.092;
    colorCtx.strokeStyle = isEntity ? 'rgba(32, 26, 22, 0.72)' : 'rgba(38, 28, 22, 0.78)';
    for (let i = 0; i < (isEntity ? 20 : 32); i++) {
      const t = i / 31;
      const hx = THREE.MathUtils.lerp(startX, endX, t);
      const arch = Math.sin(t * Math.PI) * size * 0.0065;
      const hy = browY - arch;
      colorCtx.lineWidth = isEntity ? 0.9 : 1.05;
      colorCtx.beginPath();
      colorCtx.moveTo(hx, hy + 2.2);
      colorCtx.lineTo(hx + side * 3.8, hy - 2.6 + (rnd() - 0.5) * 1.8);
      colorCtx.stroke();
    }
  }
  colorCtx.restore();

  // Subtle nostril underside shadow
  const noseY = size * 0.578;
  for (const side of [-1, 1]) {
    const nx = cx + side * size * 0.015;
    const grad = colorCtx.createRadialGradient(nx, noseY, 0.5, nx, noseY, size * 0.011);
    grad.addColorStop(0, isEntity ? 'rgba(20, 8, 8, 0.85)' : 'rgba(48, 26, 20, 0.56)');
    grad.addColorStop(1, 'rgba(48, 26, 20, 0)');
    colorCtx.fillStyle = grad;
    colorCtx.beginPath();
    colorCtx.ellipse(nx, noseY, size * 0.011, size * 0.0065, side * 0.25, 0, Math.PI * 2);
    colorCtx.fill();
  }

  // Soft natural lips (no thick lipstick or dark outline!)
  const mouthY = size * 0.655;
  const mouthW = size * (isEntity ? 0.048 : 0.042);

  colorCtx.fillStyle = isEntity ? 'rgba(84, 58, 54, 0.62)' : 'rgba(136, 76, 68, 0.36)';
  colorCtx.beginPath();
  colorCtx.moveTo(cx - mouthW, mouthY);
  colorCtx.quadraticCurveTo(cx - mouthW * 0.35, mouthY - 7, cx, mouthY - 4.5);
  colorCtx.quadraticCurveTo(cx + mouthW * 0.35, mouthY - 7, cx + mouthW, mouthY);
  colorCtx.quadraticCurveTo(cx, mouthY + 9.5, cx - mouthW, mouthY);
  colorCtx.fill();

  colorCtx.strokeStyle = isEntity ? 'rgba(18, 5, 5, 0.88)' : 'rgba(66, 30, 26, 0.48)';
  colorCtx.lineWidth = isEntity ? 2.6 : 1.3;
  colorCtx.beginPath();
  colorCtx.moveTo(cx - mouthW * 0.94, mouthY + 0.5);
  colorCtx.quadraticCurveTo(cx, mouthY + 2, cx + mouthW * 0.94, mouthY + 0.5);
  colorCtx.stroke();

  if (isEntity) {
    // Dried blood dripping from mouth corners & nose
    colorCtx.strokeStyle = 'rgba(72, 10, 10, 0.82)';
    for (let d = 0; d < 5; d++) {
      const dx = cx + (d < 2 ? (d === 0 ? -1 : 1) * mouthW * 0.72 : (rnd() - 0.5) * mouthW * 1.3);
      const startY = d < 2 ? mouthY : noseY;
      const len = 26 + rnd() * 64;
      colorCtx.lineWidth = 2 + rnd() * 3;
      colorCtx.beginPath();
      colorCtx.moveTo(dx, startY);
      colorCtx.bezierCurveTo(dx + (rnd() - 0.5) * 5, startY + len * 0.4, dx + (rnd() - 0.5) * 7, startY + len * 0.8, dx, startY + len);
      colorCtx.stroke();
    }
    // Forehead suture scar
    colorCtx.strokeStyle = 'rgba(62, 20, 20, 0.8)';
    colorCtx.lineWidth = 2.0;
    colorCtx.beginPath();
    colorCtx.moveTo(cx - size * 0.08, size * 0.31);
    colorCtx.lineTo(cx - size * 0.018, size * 0.37);
    colorCtx.stroke();
  }
}

function paintEntityBodyTexture(
  colorCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  size: number,
) {
  const n1 = makeLinearNoise(811, 10);
  const n2 = makeLinearNoise(812, 28);
  const cImg = colorCtx.createImageData(size, size);
  const rImg = roughCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const m = n1(u * 2, v * 2) * 0.6 + n2(u * 4, v * 4) * 0.4;
      const bruise = Math.max(0, n1(u * 3 + 0.3, v * 3) - 0.58) * 2.0;
      const dirt = Math.pow(v, 1.8) * 0.38;

      let r = 166 + (m - 0.5) * 30 - bruise * 26 - dirt * 42;
      let g = 158 + (m - 0.5) * 28 - bruise * 36 - dirt * 44;
      let b = 148 + (m - 0.5) * 26 - bruise * 18 - dirt * 40;

      const idx = (y * size + x) * 4;
      cImg.data[idx] = clampByte(r);
      cImg.data[idx + 1] = clampByte(g);
      cImg.data[idx + 2] = clampByte(b);
      cImg.data[idx + 3] = 255;

      const rv = clampByte((0.48 + m * 0.28 + dirt * 0.14) * 255);
      rImg.data[idx] = rv;
      rImg.data[idx + 1] = rv;
      rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }
  colorCtx.putImageData(cImg, 0, 0);
  roughCtx.putImageData(rImg, 0, 0);
}

export interface GarmentTextureSet {
  torsoMap: THREE.CanvasTexture;
  plainMap: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates SEPARATE torsoMap (with subtle pocket/stencil/placket) and plainMap (clean woven cloth
 * with folds/grime ONLY — never stamping pockets or "049" onto sleeves or trousers!).
 */
export function createGarmentTextures(
  outfit: PlayerCustomization['outfit'],
  accentHex: string,
): GarmentTextureSet {
  const size = 256;
  const pCv = document.createElement('canvas');
  pCv.width = size;
  pCv.height = size;
  const pCtx = pCv.getContext('2d')!;

  const rCv = document.createElement('canvas');
  rCv.width = size;
  rCv.height = size;
  const rCtx = rCv.getContext('2d')!;

  const height = new Float32Array(size * size);
  const n1 = makeLinearNoise(outfit.length * 131 + 17, 10);
  const n2 = makeLinearNoise(outfit.length * 137 + 29, 28);

  let base: [number, number, number] = [68, 96, 92];
  let trim: [number, number, number] = [44, 60, 58];
  if (outfit === 'hazmat') {
    base = [172, 142, 38];
    trim = [58, 52, 36];
  } else if (outfit === 'tactical') {
    base = [66, 74, 60];
    trim = [38, 42, 36];
  } else if (outfit === 'striped') {
    base = [124, 128, 126];
    trim = [52, 56, 58];
  } else if (outfit === 'jumpsuit') {
    base = [142, 76, 44];
    trim = [56, 38, 28];
  }

  const pImg = pCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const weave = Math.sin(x * 2.0) * Math.sin(y * 2.0) * 0.06;
      const fold = Math.sin(v * Math.PI * 8 + n1(u * 2, v * 2) * 3.0) * 0.09;
      const grime = n1(u * 2, v * 2) * 0.55 + n2(u * 4, v * 4) * 0.45;
      const hemDirt = Math.pow(1 - v, 2.5) * 0.34;

      let [r, g, b] = base;
      if (outfit === 'striped' && Math.floor(u * 12) % 2 === 0) {
        r = trim[0];
        g = trim[1];
        b = trim[2];
      }

      const shade = 1 + fold * 0.65 - (grime - 0.45) * 0.2 - hemDirt;
      const idx = (y * size + x) * 4;
      pImg.data[idx] = clampByte(r * shade + weave * 16);
      pImg.data[idx + 1] = clampByte(g * shade + weave * 16);
      pImg.data[idx + 2] = clampByte(b * shade + weave * 14);
      pImg.data[idx + 3] = 255;

      const roughBase = outfit === 'hazmat' ? 0.56 : 0.88;
      const rv = clampByte((roughBase + weave * 0.3 + (grime - 0.5) * 0.1) * 255);
      rImg.data[idx] = rv;
      rImg.data[idx + 1] = rv;
      rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;

      height[y * size + x] = 0.5 + weave * 0.2 + fold * 0.45;
    }
  }
  pCtx.putImageData(pImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Clone clean fabric onto torso canvas and add centered front placket/pocket/stencil
  const tCv = document.createElement('canvas');
  tCv.width = size;
  tCv.height = size;
  const tCtx = tCv.getContext('2d')!;
  tCtx.drawImage(pCv, 0, 0);

  // On buildAnatomicalTorsoGeometry: theta=0 (+Z center front) is u=0 / u=1!
  // Subtle shirt seam at sides (u=0.25, u=0.75)
  tCtx.strokeStyle = 'rgba(18, 18, 16, 0.38)';
  tCtx.lineWidth = 1.5;
  tCtx.beginPath();
  tCtx.moveTo(size * 0.25, 0);
  tCtx.lineTo(size * 0.25, size);
  tCtx.moveTo(size * 0.75, 0);
  tCtx.lineTo(size * 0.75, size);
  tCtx.stroke();

  // Subtle Outlast-style small stencil patch on right chest (near u=0.92) & pocket left (u=0.06)
  tCtx.fillStyle = accentHex;
  tCtx.globalAlpha = 0.78;
  tCtx.font = 'bold 14px monospace';
  tCtx.fillText(outfit === 'hazmat' ? 'B4' : '49', size * 0.055, size * 0.31);
  tCtx.globalAlpha = 1;

  tCtx.strokeStyle = 'rgba(20, 20, 18, 0.48)';
  tCtx.lineWidth = 1.4;
  tCtx.strokeRect(size * 0.87, size * 0.24, 24, 26);

  const plainMap = new THREE.CanvasTexture(pCv);
  plainMap.colorSpace = THREE.SRGBColorSpace;
  plainMap.wrapS = THREE.RepeatWrapping;
  plainMap.wrapT = THREE.RepeatWrapping;

  const torsoMap = new THREE.CanvasTexture(tCv);
  torsoMap.colorSpace = THREE.SRGBColorSpace;
  torsoMap.wrapS = THREE.RepeatWrapping;
  torsoMap.wrapT = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(rCv);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  const normalMap = heightToNormal(height, size, 1.8);

  return {
    torsoMap,
    plainMap,
    normalMap,
    roughnessMap,
    dispose: () => {
      torsoMap.dispose();
      plainMap.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Generates shared procedural human skin, eye, hair, and tattered gown PBR maps.
 */
export function createHumanDetailTextures(): HumanDetailTextures {
  const skinCanvas = document.createElement('canvas');
  skinCanvas.width = 128;
  skinCanvas.height = 128;
  const sCtx = skinCanvas.getContext('2d')!;
  const sImg = sCtx.createImageData(128, 128);
  const rnd = mulberry32(1337);
  for (let i = 0; i < 128 * 128; i++) {
    const nx = (rnd() - 0.5) * 24;
    const ny = (rnd() - 0.5) * 24;
    const idx = i * 4;
    sImg.data[idx] = clampByte(128 + nx);
    sImg.data[idx + 1] = clampByte(128 + ny);
    sImg.data[idx + 2] = 250;
    sImg.data[idx + 3] = 255;
  }
  sCtx.putImageData(sImg, 0, 0);
  const skinMicroNormal = new THREE.CanvasTexture(skinCanvas);
  skinMicroNormal.wrapS = THREE.RepeatWrapping;
  skinMicroNormal.wrapT = THREE.RepeatWrapping;
  skinMicroNormal.repeat.set(3, 3);

  const clothCanvas = document.createElement('canvas');
  clothCanvas.width = 128;
  clothCanvas.height = 128;
  const cCtx = clothCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(128, 128);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const weave = Math.sin(x * 1.65) * Math.sin(y * 1.65);
      const fold = Math.sin(y * 0.25 + Math.sin(x * 0.12) * 1.3) * 14;
      const v = clampByte(Math.max(150, Math.min(248, 214 + weave * 18 + fold)));
      const idx = (y * 128 + x) * 4;
      cImg.data[idx] = v;
      cImg.data[idx + 1] = v;
      cImg.data[idx + 2] = v;
      cImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  const clothRoughness = new THREE.CanvasTexture(clothCanvas);
  clothRoughness.wrapS = THREE.RepeatWrapping;
  clothRoughness.wrapT = THREE.RepeatWrapping;
  clothRoughness.repeat.set(2, 2);

  // Realistic human eyeball textures (subtle natural iris, dark pupil, soft scleral shading)
  const makeEyeTex = (irisHex: string, innerHex: string, rimHex: string, bloodshot: boolean) => {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 256;
    const ctx = cv.getContext('2d')!;
    ctx.fillStyle = bloodshot ? '#bfb0a6' : '#dedcd6';
    ctx.fillRect(0, 0, 256, 256);

    const bg = ctx.createRadialGradient(128, 128, 30, 128, 128, 128);
    bg.addColorStop(0, 'rgba(255,255,255,0)');
    bg.addColorStop(1, bloodshot ? 'rgba(72,14,12,0.72)' : 'rgba(60,54,48,0.44)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 256);

    if (bloodshot) {
      ctx.strokeStyle = 'rgba(136, 24, 18, 0.5)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2 + rnd() * 0.25;
        ctx.beginPath();
        ctx.moveTo(128 + Math.cos(a) * 124, 128 + Math.sin(a) * 124);
        ctx.quadraticCurveTo(128 + Math.cos(a + 0.14) * 78, 128 + Math.sin(a + 0.14) * 78, 128 + Math.cos(a) * 44, 128 + Math.sin(a) * 44);
        ctx.stroke();
      }
    }

    ctx.fillStyle = rimHex;
    ctx.beginPath();
    ctx.arc(128, 128, 42, 0, Math.PI * 2);
    ctx.fill();

    const ig = ctx.createRadialGradient(128, 128, 12, 128, 128, 39);
    ig.addColorStop(0, innerHex);
    ig.addColorStop(0.55, irisHex);
    ig.addColorStop(1, rimHex);
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.arc(128, 128, 39, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,248,228,0.18)' : 'rgba(18,14,10,0.2)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a) * 14, 128 + Math.sin(a) * 14);
      ctx.lineTo(128 + Math.cos(a) * 37, 128 + Math.sin(a) * 37);
      ctx.stroke();
    }

    ctx.fillStyle = '#070809';
    ctx.beginPath();
    ctx.arc(128, 128, bloodshot ? 11 : 16, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const eyePlayer = makeEyeTex('#6a553d', '#947852', '#261c13', false);
  const eyeEntity = makeEyeTex('#9ea69c', '#cbd0c0', '#313630', true);

  // Stranded hair texture (used smoothly wrapped on fitted hair cap — zero billboard artifacts!)
  const hairCv = document.createElement('canvas');
  hairCv.width = 256;
  hairCv.height = 256;
  const hCtx = hairCv.getContext('2d')!;
  hCtx.fillStyle = '#1f1915';
  hCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = rnd() * 256;
    const tone = 24 + Math.floor(rnd() * 38);
    hCtx.strokeStyle = `rgb(${tone + 6}, ${tone + 2}, ${tone - 3})`;
    hCtx.lineWidth = 1.0 + rnd() * 1.4;
    hCtx.beginPath();
    hCtx.moveTo(x, 0);
    hCtx.bezierCurveTo(x + (rnd() - 0.5) * 14, 85, x + (rnd() - 0.5) * 14, 170, x + (rnd() - 0.5) * 10, 256);
    hCtx.stroke();
  }
  const hairTexture = new THREE.CanvasTexture(hairCv);
  hairTexture.colorSpace = THREE.SRGBColorSpace;
  hairTexture.wrapS = THREE.RepeatWrapping;
  hairTexture.wrapT = THREE.RepeatWrapping;

  const haCv = document.createElement('canvas');
  haCv.width = 128;
  haCv.height = 128;
  const haCtx = haCv.getContext('2d')!;
  haCtx.fillStyle = '#000';
  haCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 120; i++) {
    const x = rnd() * 128;
    const grad = haCtx.createLinearGradient(x, 0, x, 124);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.7, 'rgba(235,235,235,0.85)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    haCtx.strokeStyle = grad;
    haCtx.lineWidth = 2.5;
    haCtx.beginPath();
    haCtx.moveTo(x, 0);
    haCtx.lineTo(x + (rnd() - 0.5) * 6, 124);
    haCtx.stroke();
  }
  const hairAlpha = new THREE.CanvasTexture(haCv);

  // Tattered wet hospital gown ("409")
  const gSize = 256;
  const gCv = document.createElement('canvas');
  gCv.width = gSize;
  gCv.height = gSize;
  const gCtx = gCv.getContext('2d')!;
  const gaCv = document.createElement('canvas');
  gaCv.width = gSize;
  gaCv.height = gSize;
  const gaCtx = gaCv.getContext('2d')!;
  const gHeight = new Float32Array(gSize * gSize);
  const gn1 = makeLinearNoise(901, 10);
  const gn2 = makeLinearNoise(902, 26);

  const gImg = gCtx.createImageData(gSize, gSize);
  const gaImg = gaCtx.createImageData(gSize, gSize);
  for (let y = 0; y < gSize; y++) {
    const v = y / gSize;
    for (let x = 0; x < gSize; x++) {
      const u = x / gSize;
      const m = gn1(u * 2, v * 2) * 0.6 + gn2(u * 5, v * 5) * 0.4;
      const fold = Math.sin(u * Math.PI * 14 + gn1(u * 2, v) * 2.4) * 0.14;
      const wet = Math.pow(v, 1.5) * 0.35;

      const r = (132 + (m - 0.5) * 38 + fold * 48) * (1 - wet * 0.52);
      const g = (138 + (m - 0.5) * 34 + fold * 46) * (1 - wet * 0.5);
      const b = (128 + (m - 0.5) * 30 + fold * 42) * (1 - wet * 0.48);

      const idx = (y * gSize + x) * 4;
      gImg.data[idx] = clampByte(r);
      gImg.data[idx + 1] = clampByte(g);
      gImg.data[idx + 2] = clampByte(b);
      gImg.data[idx + 3] = 255;

      const tearWave = Math.sin(u * Math.PI * 9) * 0.08 + gn2(u * 6, 0.2) * 0.16;
      const alpha = v > 0.76 + tearWave ? 0 : 255;
      gaImg.data[idx] = alpha;
      gaImg.data[idx + 1] = alpha;
      gaImg.data[idx + 2] = alpha;
      gaImg.data[idx + 3] = 255;

      gHeight[y * gSize + x] = 0.5 + fold * 0.7 + (m - 0.5) * 0.14;
    }
  }
  gCtx.putImageData(gImg, 0, 0);
  gaCtx.putImageData(gaImg, 0, 0);
  for (let i = 0; i < 8; i++) {
    const sx = rnd() * gSize;
    const sy = gSize * (0.28 + rnd() * 0.62);
    const rad = 16 + rnd() * 34;
    const grad = gCtx.createRadialGradient(sx, sy, 2, sx, sy, rad);
    grad.addColorStop(0, i < 4 ? 'rgba(66, 12, 10, 0.52)' : 'rgba(28, 24, 18, 0.38)');
    grad.addColorStop(1, 'rgba(28, 24, 18, 0)');
    gCtx.fillStyle = grad;
    gCtx.beginPath();
    gCtx.arc(sx, sy, rad, 0, Math.PI * 2);
    gCtx.fill();
  }
  gCtx.fillStyle = 'rgba(26, 30, 28, 0.6)';
  gCtx.font = 'bold 26px monospace';
  gCtx.fillText('409', 96, 88);

  const gownColor = new THREE.CanvasTexture(gCv);
  gownColor.colorSpace = THREE.SRGBColorSpace;
  const gownAlpha = new THREE.CanvasTexture(gaCv);
  const gownNormal = heightToNormal(gHeight, gSize, 2.5);

  // Face maps (512x512)
  const fSize = 512;
  const pfCv = document.createElement('canvas');
  pfCv.width = fSize;
  pfCv.height = fSize;
  const pfCtx = pfCv.getContext('2d')!;
  const pfrCv = document.createElement('canvas');
  pfrCv.width = fSize;
  pfrCv.height = fSize;
  const pfrCtx = pfrCv.getContext('2d')!;
  const pfHeight = new Float32Array(fSize * fSize);

  paintFaceCanvas(pfCtx, pfrCtx, pfHeight, fSize, '#c89b7c', false);
  const playerFaceMap = new THREE.CanvasTexture(pfCv);
  playerFaceMap.colorSpace = THREE.SRGBColorSpace;
  const playerFaceRoughness = new THREE.CanvasTexture(pfrCv);
  const playerFaceNormal = heightToNormal(pfHeight, fSize, 1.4);

  const efCv = document.createElement('canvas');
  efCv.width = fSize;
  efCv.height = fSize;
  const efCtx = efCv.getContext('2d')!;
  const efrCv = document.createElement('canvas');
  efrCv.width = fSize;
  efrCv.height = fSize;
  const efrCtx = efrCv.getContext('2d')!;
  const efHeight = new Float32Array(fSize * fSize);
  paintFaceCanvas(efCtx, efrCtx, efHeight, fSize, '#a99e92', true);
  const entityFaceMap = new THREE.CanvasTexture(efCv);
  entityFaceMap.colorSpace = THREE.SRGBColorSpace;
  const entityFaceRoughness = new THREE.CanvasTexture(efrCv);
  const entityFaceNormal = heightToNormal(efHeight, fSize, 1.9);

  const ebCv = document.createElement('canvas');
  ebCv.width = 256;
  ebCv.height = 256;
  const ebCtx = ebCv.getContext('2d')!;
  const ebrCv = document.createElement('canvas');
  ebrCv.width = 256;
  ebrCv.height = 256;
  const ebrCtx = ebrCv.getContext('2d')!;
  paintEntityBodyTexture(ebCtx, ebrCtx, 256);
  const entityBodyMap = new THREE.CanvasTexture(ebCv);
  entityBodyMap.colorSpace = THREE.SRGBColorSpace;
  const entityBodyRoughness = new THREE.CanvasTexture(ebrCv);

  const updatePlayerSkinTone = (hex: string) => {
    paintFaceCanvas(pfCtx, pfrCtx, pfHeight, fSize, hex, false);
    playerFaceMap.needsUpdate = true;
    playerFaceRoughness.needsUpdate = true;
  };

  return {
    skinMicroNormal,
    clothRoughness,
    eyePlayer,
    eyeEntity,
    hairTexture,
    hairAlpha,
    gownColor,
    gownAlpha,
    gownNormal,
    entityFaceMap,
    entityFaceNormal,
    entityFaceRoughness,
    entityBodyMap,
    entityBodyRoughness,
    playerFaceMap,
    playerFaceNormal,
    playerFaceRoughness,
    updatePlayerSkinTone,
    dispose: () => {
      skinMicroNormal.dispose();
      clothRoughness.dispose();
      eyePlayer.dispose();
      eyeEntity.dispose();
      hairTexture.dispose();
      hairAlpha.dispose();
      gownColor.dispose();
      gownAlpha.dispose();
      gownNormal.dispose();
      entityFaceMap.dispose();
      entityFaceNormal.dispose();
      entityFaceRoughness.dispose();
      entityBodyMap.dispose();
      entityBodyRoughness.dispose();
      playerFaceMap.dispose();
      playerFaceRoughness.dispose();
      playerFaceNormal.dispose();
    },
  };
}

export function buildOrganicLimbGeometry(
  profile: Array<[number, number]>,
  radialSegments = 16,
  scaleX = 1.0,
  scaleZ = 1.0,
): THREE.BufferGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y));
  const geo = new THREE.LatheGeometry(pts, radialSegments);
  if (scaleX !== 1.0 || scaleZ !== 1.0) {
    geo.scale(scaleX, 1.0, scaleZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * True-proportion sculpted adult human head facing +Z.
 * When gaunt=false (player): ~0.228m tall × 0.156m wide × 0.193m deep (1:7.8 realistic body ratio!).
 * When gaunt=true (entity): elongated emaciated skull with sunken cheeks.
 */
export function buildSculptedHeadGeometry(gaunt = false): THREE.BufferGeometry {
  const r = gaunt ? 0.106 : 0.092;
  const sx = gaunt ? 0.88 : 0.85;
  const sy = gaunt ? 1.24 : 1.22;
  const sz = gaunt ? 1.06 : 1.04;

  const geo = new THREE.SphereGeometry(r, 44, 34);
  // Shift native UV seam from -X to -Z (back of head) so u=0.5 faces straight +Z cleanly!
  geo.rotateY(-Math.PI / 2);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const nx = x / r;
    const ny = y / r;
    const nz = z / r;

    x *= sx;
    y *= sy;
    z *= sz;

    // Slight occipital cranium curve at back of skull
    if (nz < 0 && ny > -0.1) {
      z *= 1.06;
    }

    // Smooth human jaw taper & defined chin
    if (ny < 0) {
      const jawT = Math.min(1, -ny);
      const narrow = gaunt ? 0.64 : 0.74;
      x *= 1.0 - Math.pow(jawT, 1.25) * (1 - narrow);

      if (nz > 0.2 && ny < -0.5) {
        const chin = Math.exp(-Math.pow(nx * 2.5, 2)) * Math.exp(-Math.pow((ny + 0.85) * 3.8, 2));
        z += r * (gaunt ? 0.16 : 0.14) * chin;
      }

      const cheekSide = Math.exp(-Math.pow((Math.abs(nx) - 0.56) * 4.4, 2));
      const cheekVert = Math.exp(-Math.pow((ny + 0.26) * 4.2, 2));
      if (nz > 0.1) {
        x -= Math.sign(x) * r * (gaunt ? 0.2 : 0.05) * cheekSide * cheekVert;
        z -= r * (gaunt ? 0.12 : 0.03) * cheekSide * cheekVert;
      }
    }

    // Subtle human facial planes (+Z)
    if (nz > 0.25) {
      // Natural brow ridge
      const brow = Math.exp(-Math.pow((ny - 0.23) * 6.0, 2)) * Math.exp(-Math.pow(nx * 1.35, 2));
      z += r * (gaunt ? 0.12 : 0.08) * brow;

      // Clean orbital eye sockets (deep enough so eyeballs sit flush inside!)
      const eyeX = Math.exp(-Math.pow((Math.abs(nx) - 0.36) * 5.8, 2));
      const eyeY = Math.exp(-Math.pow((ny - 0.08) * 6.2, 2));
      z -= r * (gaunt ? 0.22 : 0.16) * eyeX * eyeY;

      // Subtle zygomatic cheekbones
      const zygX = Math.exp(-Math.pow((Math.abs(nx) - 0.55) * 4.8, 2));
      const zygY = Math.exp(-Math.pow((ny + 0.06) * 6.0, 2));
      x += Math.sign(x) * r * 0.05 * zygX * zygY;
      z += r * 0.06 * zygX * zygY;

      // Refined human nose bridge & tip
      const noseBridge = Math.exp(-Math.pow(nx * 9.0, 2));
      const noseSlope = ny > -0.26 && ny < 0.2 ? Math.sin(((ny + 0.26) / 0.46) * Math.PI) : 0;
      const tipBoost = Math.exp(-Math.pow((ny + 0.16) * 10.0, 2)) * Math.exp(-Math.pow(nx * 7.8, 2));
      z += r * (noseBridge * noseSlope * 0.21 + tipBoost * 0.11);

      // Natural lip plane
      const mouthX = Math.exp(-Math.pow(nx * 3.8, 2));
      const upperLip = Math.exp(-Math.pow((ny + 0.42) * 14.0, 2));
      const lowerLip = Math.exp(-Math.pow((ny + 0.54) * 13.0, 2));
      if (!gaunt) {
        z += r * mouthX * (upperLip * 0.055 + lowerLip * 0.062);
      } else {
        const mouthHole = Math.exp(-Math.pow((ny + 0.47) * 10.0, 2));
        z -= r * mouthX * mouthHole * 0.11;
      }
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Flush tucked human ear (no bulbous protruding torus!).
 */
export function buildSculptedEar(skinMat: THREE.Material, side: -1 | 1): THREE.Group {
  const ear = new THREE.Group();
  const geo = new THREE.SphereGeometry(0.022, 12, 10);
  geo.scale(0.28, 1.25, 0.72);
  const mesh = new THREE.Mesh(geo, skinMat);
  ear.add(mesh);
  ear.rotation.y = side * -0.18;
  ear.rotation.z = side * -0.06;
  return ear;
}

/**
 * Natural recessed glossy human eyeball (NO giant bulging frog-eye plastic domes!).
 * An optional ultra-thin blink curtain sits right inside the socket for realistic player blinking.
 */
export function buildHoodedEye(
  eyeMat: THREE.Material,
  skinMat: THREE.Material,
  radius: number,
  wideOpen = false,
): { group: THREE.Group; upperLid: THREE.Mesh } {
  const group = new THREE.Group();

  const eyeball = new THREE.Mesh(new THREE.SphereGeometry(radius, 18, 16), eyeMat);
  eyeball.rotation.y = -Math.PI / 2;
  group.add(eyeball);

  // Subtle recessed lash shadow arc tucked snugly above the iris (never poking past the brow!)
  const lidGeo = new THREE.SphereGeometry(radius * 1.045, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.44);
  const upperLid = new THREE.Mesh(lidGeo, skinMat);
  upperLid.rotation.x = wideOpen ? -0.9 : -0.68;
  group.add(upperLid);

  return { group, upperLid };
}

/**
 * Fitted, sculpted close-cropped human haircut hugging the cranium tightly (ZERO stiff flat billboard fins!).
 * For the entity, adds natural draped curved locks clinging along the sides & back of the neck.
 */
export function buildLayeredHair(
  hairColorTex: THREE.Texture,
  _hairAlphaTex: THREE.Texture,
  tintHex: number,
  isEntity: boolean,
): THREE.Group {
  const hair = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    map: hairColorTex,
    color: tintHex,
    roughness: isEntity ? 0.56 : 0.76,
    metalness: 0.06,
  });

  if (!isEntity) {
    // Close-cropped natural adult haircut contoured tightly over top, temples, and tapered nape
    const capGeo = new THREE.SphereGeometry(0.095, 32, 22, 0, Math.PI * 2, 0, Math.PI * 0.57);
    capGeo.scale(0.87, 1.24, 1.06);
    const pos = capGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      // Natural slightly fuller textured top/front crown, tapered close at sides
      if (y > 0.03 && z > 0) {
        y += 0.008 * Math.exp(-Math.pow(x * 16, 2));
        z += 0.006 * Math.exp(-Math.pow(x * 14, 2));
      }
      // Subtle lower neckline taper on the back of the head (-Z)
      if (z < -0.02 && y < 0.02) {
        y -= 0.028 * Math.min(1, (-z - 0.02) * 14);
      }
      pos.setXYZ(i, x, y, z);
    }
    capGeo.computeVertexNormals();
    const cap = new THREE.Mesh(capGeo, mat);
    cap.rotation.x = -0.18;
    cap.position.set(0, 0.004, -0.003);
    hair.add(cap);
    return hair;
  }

  // Entity: tight scalp cap + organically curved hanging matted hair locks along temples & back
  const capGeo = new THREE.SphereGeometry(0.109, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.54);
  capGeo.scale(0.89, 1.25, 1.07);
  const cap = new THREE.Mesh(capGeo, mat);
  cap.rotation.x = -0.22;
  hair.add(cap);

  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const angle = Math.PI * 0.4 + t * Math.PI * 1.2; // temples & back only (keeps gaunt face visible!)
    const sx = Math.sin(angle) * 0.088;
    const sz = Math.cos(angle) * 0.098;
    const len = 0.16 + (i % 3) * 0.055;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 0.04, sz),
      new THREE.Vector3(sx * 1.08, -len * 0.42, sz * 1.05),
      new THREE.Vector3(sx * 1.02, -len, sz * 0.94),
    ]);
    const lock = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.007 + (i % 2) * 0.004, 6, false), mat);
    hair.add(lock);
  }
  return hair;
}

/**
 * Athletic, properly proportioned human torso facing +Z.
 * Broad shoulders flowing cleanly down through lats & ribs to a trim natural waist and hip.
 */
export function buildAnatomicalTorsoGeometry(gaunt = false): THREE.BufferGeometry {
  const heightSegs = 20;
  const radSegs = 28;
  const height = gaunt ? 0.72 : 0.6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= heightSegs; iy++) {
    const t = iy / heightSegs;
    const y = t * height;

    let rx = 0.16;
    if (t < 0.34) {
      // Natural hip -> trim waist
      rx = THREE.MathUtils.lerp(gaunt ? 0.14 : 0.168, gaunt ? 0.114 : 0.148, t / 0.34);
    } else if (t < 0.78) {
      // Trim waist -> broad athletic chest & shoulder girdle
      rx = THREE.MathUtils.lerp(gaunt ? 0.114 : 0.148, gaunt ? 0.198 : 0.228, (t - 0.34) / 0.44);
    } else {
      // Smooth trapezius slope into neck base
      rx = THREE.MathUtils.lerp(gaunt ? 0.198 : 0.228, gaunt ? 0.08 : 0.078, Math.pow((t - 0.78) / 0.22, 0.92));
    }

    let rz = 0.1;
    if (t < 0.34) {
      rz = THREE.MathUtils.lerp(gaunt ? 0.088 : 0.106, gaunt ? 0.072 : 0.096, t / 0.34);
    } else if (t < 0.76) {
      rz = THREE.MathUtils.lerp(gaunt ? 0.072 : 0.096, gaunt ? 0.104 : 0.126, (t - 0.34) / 0.42);
    } else {
      rz = THREE.MathUtils.lerp(gaunt ? 0.104 : 0.126, gaunt ? 0.068 : 0.072, (t - 0.76) / 0.24);
    }

    const spineZ = gaunt
      ? Math.pow(t, 1.8) * 0.098 - Math.sin(t * Math.PI) * 0.025
      : -Math.sin(t * Math.PI) * 0.012;

    for (let ir = 0; ir <= radSegs; ir++) {
      const u = ir / radSegs;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      let px = sinT * rx;
      let pz = cosT * rz + spineZ;

      if (cosT > 0.15 && t > 0.48 && t < 0.82) {
        const pec = Math.sin(((t - 0.48) / 0.34) * Math.PI);
        const sideLobe = Math.sin(Math.min(1, Math.abs(sinT)) * Math.PI);
        pz += (gaunt ? 0.008 : 0.018) * pec * sideLobe;
      }

      if (gaunt && t > 0.3 && t < 0.7 && Math.abs(sinT) > 0.2) {
        const ribWave = Math.sin(t * 50) * 0.009;
        px += Math.sign(px) * ribWave * 0.75;
        pz += Math.sign(cosT) * ribWave;
      }

      if (cosT < -0.5) {
        const groove = Math.exp(-Math.pow(sinT * 5.2, 2));
        pz += gaunt ? -0.016 * groove : 0.01 * groove;
      }

      positions.push(px, y, pz);
      uvs.push(u, t);
    }
  }

  const stride = radSegs + 1;
  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ir = 0; ir < radSegs; ir++) {
      const a = iy * stride + ir;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Natural anatomical human hand with rounded palm, thumb pad, and 3-phalanx curled fingers.
 */
export function buildAnatomicalHand(
  handMat: THREE.Material,
  nailMat: THREE.Material,
  side: -1 | 1,
  isClawed = false,
): THREE.Group {
  const hand = new THREE.Group();

  const palmGeo = new THREE.SphereGeometry(0.04, 14, 12);
  palmGeo.scale(0.4, 1.08, 0.88);
  const palm = new THREE.Mesh(palmGeo, handMat);
  palm.position.set(0, -0.042, 0);
  palm.castShadow = true;
  hand.add(palm);

  const thumb = new THREE.Group();
  thumb.position.set(-side * 0.008, -0.032, 0.032);
  thumb.rotation.set(0.46, 0, -side * 0.34);
  const tSeg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0088, 0.024, 4, 7), handMat);
  tSeg1.position.y = -0.018;
  thumb.add(tSeg1);
  const tSeg2 = new THREE.Mesh(
    new THREE.CapsuleGeometry(isClawed ? 0.0055 : 0.0072, isClawed ? 0.036 : 0.018, 4, 7),
    handMat,
  );
  tSeg2.position.set(-side * 0.004, isClawed ? -0.05 : -0.042, 0.007);
  tSeg2.rotation.x = -0.35;
  thumb.add(tSeg2);
  hand.add(thumb);

  const lengths = [0.029, 0.033, 0.031, 0.024];
  const zOffsets = [0.023, 0.008, -0.007, -0.022];
  for (let f = 0; f < 4; f++) {
    const baseLen = lengths[f] * (isClawed ? 1.5 : 1.0);
    const fGroup = new THREE.Group();
    fGroup.position.set(0, -0.076, zOffsets[f]);
    fGroup.rotation.z = -side * (isClawed ? 0.24 : 0.18);

    const seg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0075, baseLen * 0.65, 4, 7), handMat);
    seg1.position.y = -baseLen * 0.45;
    fGroup.add(seg1);

    const seg2Group = new THREE.Group();
    seg2Group.position.set(0, -baseLen * 0.9, 0);
    seg2Group.rotation.z = -side * (isClawed ? 0.4 : 0.3);

    const seg2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0062, baseLen * 0.48, 4, 7), handMat);
    seg2.position.y = -baseLen * 0.3;
    seg2Group.add(seg2);

    const seg3Group = new THREE.Group();
    seg3Group.position.set(0, -baseLen * 0.62, 0);
    seg3Group.rotation.z = -side * (isClawed ? 0.48 : 0.24);

    const seg3 = new THREE.Mesh(
      new THREE.CapsuleGeometry(isClawed ? 0.0034 : 0.0052, baseLen * 0.32, 4, 6),
      handMat,
    );
    seg3.position.y = -baseLen * 0.22;
    seg3Group.add(seg3);

    const nail = new THREE.Mesh(new THREE.SphereGeometry(isClawed ? 0.0055 : 0.0045, 6, 6), nailMat);
    nail.scale.set(0.45, isClawed ? 3.2 : 1.3, 0.85);
    nail.position.set(side * 0.004, -baseLen * (isClawed ? 0.56 : 0.35), 0);
    seg3Group.add(nail);

    seg2Group.add(seg3Group);
    fGroup.add(seg2Group);
    hand.add(fGroup);
  }

  return hand;
}

/**
 * Clean sculpted combat boot grounded solidly at local y = 0.
 */
export function buildCombatBoot(
  bootMat: THREE.Material,
  soleMat: THREE.Material,
  laceMat: THREE.Material,
): THREE.Group {
  const boot = new THREE.Group();

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.058, 0.145, 16), bootMat);
  shaft.position.set(0, 0.088, 0);
  boot.add(shaft);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.009, 8, 18), bootMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, 0.158, 0);
  boot.add(rim);

  const vampGeo = new THREE.SphereGeometry(0.062, 18, 12);
  vampGeo.scale(0.9, 0.68, 1.9);
  const vamp = new THREE.Mesh(vampGeo, bootMat);
  vamp.position.set(0, 0.036, 0.052);
  vamp.castShadow = true;
  boot.add(vamp);

  const heel = new THREE.Mesh(new THREE.SphereGeometry(0.054, 14, 10), bootMat);
  heel.scale.set(0.92, 0.88, 0.96);
  heel.position.set(0, 0.044, -0.015);
  boot.add(heel);

  const soleGeo = new THREE.CapsuleGeometry(0.054, 0.14, 6, 14);
  soleGeo.rotateX(Math.PI / 2);
  soleGeo.scale(1.04, 0.34, 1.0);
  const sole = new THREE.Mesh(soleGeo, soleMat);
  sole.position.set(0, 0.012, 0.052);
  boot.add(sole);

  for (let i = 0; i < 4; i++) {
    const lace = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.005, 0.007), laceMat);
    lace.position.set(0, 0.06 + i * 0.022, 0.082 - i * 0.014);
    lace.rotation.z = i % 2 === 0 ? 0.2 : -0.2;
    boot.add(lace);
  }

  return boot;
}
