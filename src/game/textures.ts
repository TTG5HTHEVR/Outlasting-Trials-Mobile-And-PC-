import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface TextureLibrary {
  wallPlaster: PbrTextureSet;
  wallTile: PbrTextureSet;
  wallConcrete: PbrTextureSet;
  floorWetTile: PbrTextureSet;
  floorConcrete: PbrTextureSet;
  ceilingDrop: PbrTextureSet;
  metalRust: PbrTextureSet;
  metalStainless: PbrTextureSet;
  woodDirty: PbrTextureSet;
  fabricMattress: PbrTextureSet;
  gownTattered: PbrTextureSet;
  skinPale: PbrTextureSet;
  exitSign: THREE.CanvasTexture;
  breakerDecal: THREE.CanvasTexture;
  crtScreen: THREE.CanvasTexture;
  wallTally: THREE.CanvasTexture;
  dustSprite: THREE.CanvasTexture;
  puddleMask: THREE.CanvasTexture;
  warningPlacard: THREE.CanvasTexture;
  dispose: () => void;
}

// Fast deterministic PRNG so textures look crisp & repeatable every load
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

// Tileable 2D value noise via integer grid wrapping
function createTileableNoise(gridSize: number, seed: number) {
  const rng = mulberry32(seed);
  const grid = new Float32Array(gridSize * gridSize);
  for (let i = 0; i < grid.length; i++) grid[i] = rng();
  return (u: number, v: number): number => {
    const x = (((u % 1) + 1) % 1) * gridSize;
    const y = (((v % 1) + 1) % 1) * gridSize;
    const x0 = Math.floor(x) % gridSize;
    const y0 = Math.floor(y) % gridSize;
    const x1 = (x0 + 1) % gridSize;
    const y1 = (y0 + 1) % gridSize;
    const fx = x - Math.floor(x);
    const fy = y - Math.floor(y);
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const n00 = grid[y0 * gridSize + x0];
    const n10 = grid[y0 * gridSize + x1];
    const n01 = grid[y1 * gridSize + x0];
    const n11 = grid[y1 * gridSize + x1];
    const nx0 = n00 + (n10 - n00) * sx;
    const nx1 = n01 + (n11 - n01) * sx;
    return nx0 + (nx1 - nx0) * sy;
  };
}

function fbm(
  noises: Array<(u: number, v: number) => number>,
  u: number,
  v: number,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let i = 0; i < noises.length; i++) {
    sum += noises[i](u, v) * amp;
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

// Convert a grayscale height array into a crisp tangent-space normal map
function heightToNormalTexture(
  height: Float32Array,
  size: number,
  strength: number,
  anisotropy: number,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const sample = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx];
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);
      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + dz * dz);
      const idx = (y * size + x) * 4;
      data[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function finalizeColorTex(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeat = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function finalizeLinearTex(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeat = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function buildWallTileSet(size: number, anisotropy: number): PbrTextureSet {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const height = new Float32Array(size * size);
  const n1 = createTileableNoise(8, 101);
  const n2 = createTileableNoise(24, 102);
  const n3 = createTileableNoise(64, 103);
  const streak = createTileableNoise(32, 104);

  const tilesX = 8;
  const tilesY = 8;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const isLowerWall = v > 0.44;
    const isBorderStrip = v > 0.425 && v <= 0.448;
    const baseboard = v > 0.935;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const pIdx = idx * 4;
      const grime = fbm([n1, n2, n3], u, v);
      const dampRun = streak(u * 2.5, v * 0.35);
      const bottomDirt = Math.pow(Math.max(0, (v - 0.55) / 0.45), 1.8);
      const topDirt = Math.pow(Math.max(0, (0.28 - v) / 0.28), 2.0);

      let r = 0;
      let g = 0;
      let b = 0;
      let rough = 0.85;
      let h = 0.5;

      if (baseboard) {
        r = 32 + grime * 18;
        g = 34 + grime * 18;
        b = 33 + grime * 16;
        rough = 0.72 - bottomDirt * 0.2;
        h = 0.75 + grime * 0.08;
      } else if (isBorderStrip) {
        r = 46 + grime * 14;
        g = 56 + grime * 16;
        b = 52 + grime * 14;
        rough = 0.42 + grime * 0.18;
        h = 0.82;
      } else if (isLowerWall) {
        // Aged glazed seafoam/hospital-green ceramic subway tiles
        const ty = v * tilesY * 1.4;
        const row = Math.floor(ty);
        const tx = u * tilesX + (row % 2 === 0 ? 0 : 0.5);
        const fx = tx - Math.floor(tx);
        const fy = ty - Math.floor(ty);
        const grout = fx < 0.055 || fx > 0.945 || fy < 0.065 || fy > 0.935;
        const tileVar = Math.sin(Math.floor(tx) * 12.989 + row * 78.233) * 0.5 + 0.5;

        if (grout) {
          r = 30 + grime * 22;
          g = 33 + grime * 20;
          b = 29 + grime * 16;
          rough = 0.96;
          h = 0.15 + grime * 0.1;
        } else {
          const bevel = Math.min(fx - 0.055, 0.945 - fx, fy - 0.065, 0.935 - fy);
          const bevelH = Math.min(1, bevel * 14);
          const tint = (tileVar - 0.5) * 14;
          r = 96 + tint - grime * 26 - bottomDirt * 38;
          g = 112 + tint - grime * 24 - bottomDirt * 40;
          b = 104 + tint - grime * 24 - bottomDirt * 38;
          // Rust/water streaks down tiles
          const rustMask = Math.max(0, dampRun - 0.62) * 2.2 * Math.max(0, 1 - Math.abs(v - 0.62) * 2.4);
          r += rustMask * 42;
          g += rustMask * 8;
          b -= rustMask * 20;
          rough = 0.28 + grime * 0.32 + bottomDirt * 0.12 - rustMask * 0.08;
          h = 0.58 + bevelH * 0.24 + n3(u * 2, v * 2) * 0.03;
        }
      } else {
        // Peeling upper plaster paint over damp concrete
        const peelMask = fbm([n1, n2], u * 1.4, v * 1.4);
        const isExposed = peelMask > 0.68 && (topDirt > 0.15 || dampRun > 0.58);
        if (isExposed) {
          r = 72 + grime * 28;
          g = 71 + grime * 26;
          b = 64 + grime * 22;
          rough = 0.95;
          h = 0.28 + grime * 0.15;
        } else {
          const leak = Math.max(0, dampRun - 0.58) * (1.2 - v);
          r = 122 + (grime - 0.5) * 32 - topDirt * 46 - leak * 35;
          g = 124 + (grime - 0.5) * 30 - topDirt * 42 - leak * 32;
          b = 112 + (grime - 0.5) * 26 - topDirt * 44 - leak * 38;
          rough = 0.86 - leak * 0.25 + grime * 0.08;
          h = 0.62 + n3(u * 3, v * 3) * 0.12 + grime * 0.06;
        }
      }

      // Faint dark mold speckling along corners and base
      const mold = Math.max(0, fbm([n2, n3], u * 2.2, v * 2.2) - 0.64) * (bottomDirt + topDirt);
      r *= 1 - mold * 1.4;
      g *= 1 - mold * 1.25;
      b *= 1 - mold * 1.35;

      cImg.data[pIdx] = Math.max(0, Math.min(255, r));
      cImg.data[pIdx + 1] = Math.max(0, Math.min(255, g));
      cImg.data[pIdx + 2] = Math.max(0, Math.min(255, b));
      cImg.data[pIdx + 3] = 255;

      const rv = Math.max(15, Math.min(250, Math.round(rough * 255)));
      rImg.data[pIdx] = rv;
      rImg.data[pIdx + 1] = rv;
      rImg.data[pIdx + 2] = rv;
      rImg.data[pIdx + 3] = 255;

      height[idx] = h;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: finalizeColorTex(colorCanvas, anisotropy),
    normalMap: heightToNormalTexture(height, size, 2.2, anisotropy),
    roughnessMap: finalizeLinearTex(roughCanvas, anisotropy),
  };
}

function buildConcreteSet(
  size: number,
  anisotropy: number,
  seed: number,
  baseRGB: [number, number, number],
  wetness: number,
): PbrTextureSet {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const height = new Float32Array(size * size);
  const n1 = createTileableNoise(6, seed);
  const n2 = createTileableNoise(16, seed + 1);
  const n3 = createTileableNoise(48, seed + 2);
  const n4 = createTileableNoise(96, seed + 3);
  const crackN = createTileableNoise(12, seed + 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const pIdx = idx * 4;
      const macro = fbm([n1, n2], u, v);
      const micro = fbm([n3, n4], u, v);
      const seamX = Math.min(u, 1 - u);
      const seamY = Math.min(v, 1 - v);
      const seam = Math.max(0, 1 - Math.min(seamX, seamY) * 85);

      const crackVal = Math.abs(crackN(u * 1.5, v * 1.5) - 0.5);
      const crack = crackVal < 0.012 ? 1 - crackVal / 0.012 : 0;

      const damp = Math.max(0, Math.min(1, (macro - (1 - wetness * 0.65)) * 2.8));

      const tone = 0.72 + macro * 0.34 + (micro - 0.5) * 0.24 - seam * 0.28 - crack * 0.42;
      const dampDarken = 1 - damp * 0.38;

      cImg.data[pIdx] = Math.max(0, Math.min(255, baseRGB[0] * tone * dampDarken));
      cImg.data[pIdx + 1] = Math.max(0, Math.min(255, baseRGB[1] * tone * dampDarken));
      cImg.data[pIdx + 2] = Math.max(0, Math.min(255, baseRGB[2] * tone * dampDarken));
      cImg.data[pIdx + 3] = 255;

      const rough = Math.max(
        0.05,
        Math.min(0.98, 0.88 - damp * 0.74 + (micro - 0.5) * 0.14 + crack * 0.2),
      );
      const rv = Math.round(rough * 255);
      rImg.data[pIdx] = rv;
      rImg.data[pIdx + 1] = rv;
      rImg.data[pIdx + 2] = rv;
      rImg.data[pIdx + 3] = 255;

      height[idx] = 0.5 + (micro - 0.5) * 0.35 + (macro - 0.5) * 0.2 - seam * 0.3 - crack * 0.45;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: finalizeColorTex(colorCanvas, anisotropy),
    normalMap: heightToNormalTexture(height, size, 2.4, anisotropy),
    roughnessMap: finalizeLinearTex(roughCanvas, anisotropy),
  };
}

function buildWetFloorTileSet(size: number, anisotropy: number): PbrTextureSet {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const height = new Float32Array(size * size);
  const n1 = createTileableNoise(6, 201);
  const n2 = createTileableNoise(18, 202);
  const n3 = createTileableNoise(48, 203);
  const puddleN = createTileableNoise(4, 204);

  const grid = 4;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const pIdx = idx * 4;
      const gx = u * grid;
      const gy = v * grid;
      const tx = Math.floor(gx);
      const ty = Math.floor(gy);
      const fx = gx - tx;
      const fy = gy - ty;
      const grout = fx < 0.03 || fx > 0.97 || fy < 0.03 || fy > 0.97;
      const checker = (tx + ty) % 2 === 0;
      const scuff = fbm([n1, n2, n3], u, v);
      const puddle = fbm([puddleN, n2], u, v);
      const isWet = puddle > 0.56;
      const wetFactor = Math.max(0, Math.min(1, (puddle - 0.5) * 4.5));

      let r = checker ? 68 : 48;
      let g = checker ? 70 : 50;
      let b = checker ? 64 : 46;

      if (grout) {
        r = 22;
        g = 23;
        b = 20;
      } else {
        const mod = 0.72 + scuff * 0.45;
        r *= mod;
        g *= mod;
        b *= mod;
        // subtle mineral/rust ring around drying puddles
        if (!isWet && wetFactor > 0.05 && wetFactor < 0.45) {
          r += 10;
          g += 6;
          b += 2;
        }
      }

      // Darken under standing water
      const darken = 1 - wetFactor * 0.35;
      cImg.data[pIdx] = Math.max(0, Math.min(255, r * darken));
      cImg.data[pIdx + 1] = Math.max(0, Math.min(255, g * darken));
      cImg.data[pIdx + 2] = Math.max(0, Math.min(255, b * darken));
      cImg.data[pIdx + 3] = 255;

      // Mirror-like puddles vs scuffed dry linoleum
      const rough = isWet
        ? 0.045 + n3(u, v) * 0.03
        : grout
          ? 0.96
          : 0.46 + scuff * 0.34;
      const rv = Math.round(rough * 255);
      rImg.data[pIdx] = rv;
      rImg.data[pIdx + 1] = rv;
      rImg.data[pIdx + 2] = rv;
      rImg.data[pIdx + 3] = 255;

      height[idx] = isWet ? 0.55 : grout ? 0.12 : 0.48 + (scuff - 0.5) * 0.14;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: finalizeColorTex(colorCanvas, anisotropy),
    normalMap: heightToNormalTexture(height, size, 1.8, anisotropy),
    roughnessMap: finalizeLinearTex(roughCanvas, anisotropy),
  };
}

function buildCeilingDropSet(size: number, anisotropy: number): PbrTextureSet {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const height = new Float32Array(size * size);
  const n1 = createTileableNoise(6, 301);
  const n2 = createTileableNoise(24, 302);
  const n3 = createTileableNoise(80, 303);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const pIdx = idx * 4;
      const gx = (u * 2) % 1;
      const gy = (v * 2) % 1;
      const frame = gx < 0.032 || gx > 0.968 || gy < 0.032 || gy > 0.968;
      const stain = fbm([n1, n2], u, v);
      const acoustic = n3(u * 2, v * 2);

      let r = 0;
      let g = 0;
      let b = 0;
      let rough = 0.92;
      let h = 0.5;

      if (frame) {
        r = 72 + stain * 18;
        g = 74 + stain * 18;
        b = 70 + stain * 16;
        rough = 0.5;
        h = 0.85;
      } else {
        const ring = Math.max(0, stain - 0.58) * 1.9;
        r = 98 + acoustic * 18 - ring * 44;
        g = 96 + acoustic * 16 - ring * 48;
        b = 84 + acoustic * 14 - ring * 52;
        rough = 0.94;
        h = 0.45 + (acoustic > 0.72 ? -0.18 : 0.05);
      }

      cImg.data[pIdx] = Math.max(0, Math.min(255, r));
      cImg.data[pIdx + 1] = Math.max(0, Math.min(255, g));
      cImg.data[pIdx + 2] = Math.max(0, Math.min(255, b));
      cImg.data[pIdx + 3] = 255;

      const rv = Math.round(rough * 255);
      rImg.data[pIdx] = rv;
      rImg.data[pIdx + 1] = rv;
      rImg.data[pIdx + 2] = rv;
      rImg.data[pIdx + 3] = 255;
      height[idx] = h;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: finalizeColorTex(colorCanvas, anisotropy),
    normalMap: heightToNormalTexture(height, size, 1.8, anisotropy),
    roughnessMap: finalizeLinearTex(roughCanvas, anisotropy),
  };
}

function buildMetalRustSet(
  size: number,
  anisotropy: number,
  baseRGB: [number, number, number],
  rustAmount: number,
  seed: number,
): PbrTextureSet {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const height = new Float32Array(size * size);
  const n1 = createTileableNoise(8, seed);
  const n2 = createTileableNoise(24, seed + 1);
  const n3 = createTileableNoise(72, seed + 2);
  const brush = createTileableNoise(4, seed + 3);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const pIdx = idx * 4;
      const wear = fbm([n1, n2, n3], u, v);
      const streak = brush(u * 0.4, v * 14);
      const rustMask = Math.max(0, Math.min(1, (wear - (1 - rustAmount)) * 3.8));

      const mr = baseRGB[0] * (0.8 + streak * 0.25);
      const mg = baseRGB[1] * (0.8 + streak * 0.25);
      const mb = baseRGB[2] * (0.8 + streak * 0.25);

      const rr = 88 + n3(u, v) * 34;
      const rg = 42 + n3(u, v) * 18;
      const rb = 24 + n3(u, v) * 10;

      cImg.data[pIdx] = Math.round(mr + (rr - mr) * rustMask);
      cImg.data[pIdx + 1] = Math.round(mg + (rg - mg) * rustMask);
      cImg.data[pIdx + 2] = Math.round(mb + (rb - mb) * rustMask);
      cImg.data[pIdx + 3] = 255;

      const rough = 0.28 + rustMask * 0.62 + (streak - 0.5) * 0.12;
      const rv = Math.max(15, Math.min(250, Math.round(rough * 255)));
      rImg.data[pIdx] = rv;
      rImg.data[pIdx + 1] = rv;
      rImg.data[pIdx + 2] = rv;
      rImg.data[pIdx + 3] = 255;
      height[idx] = 0.5 + streak * 0.08 - rustMask * 0.22 + (n3(u, v) - 0.5) * 0.1;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: finalizeColorTex(colorCanvas, anisotropy),
    normalMap: heightToNormalTexture(height, size, 1.9, anisotropy),
    roughnessMap: finalizeLinearTex(roughCanvas, anisotropy),
  };
}

function buildWoodDirtySet(size: number, anisotropy: number): PbrTextureSet {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const height = new Float32Array(size * size);
  const n1 = createTileableNoise(6, 501);
  const n2 = createTileableNoise(32, 502);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const pIdx = idx * 4;
      const warp = n1(u, v) * 0.18;
      const grain = Math.sin((u * 18 + warp * 8) * Math.PI * 2) * 0.5 + 0.5;
      const grime = fbm([n1, n2], u, v);
      const tone = 0.65 + grain * 0.35 - grime * 0.22;

      cImg.data[pIdx] = Math.max(0, Math.min(255, 86 * tone));
      cImg.data[pIdx + 1] = Math.max(0, Math.min(255, 62 * tone));
      cImg.data[pIdx + 2] = Math.max(0, Math.min(255, 42 * tone));
      cImg.data[pIdx + 3] = 255;

      const rv = Math.round((0.68 + (1 - grain) * 0.22) * 255);
      rImg.data[pIdx] = rv;
      rImg.data[pIdx + 1] = rv;
      rImg.data[pIdx + 2] = rv;
      rImg.data[pIdx + 3] = 255;
      height[idx] = 0.45 + grain * 0.2 + grime * 0.08;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: finalizeColorTex(colorCanvas, anisotropy),
    normalMap: heightToNormalTexture(height, size, 1.5, anisotropy),
    roughnessMap: finalizeLinearTex(roughCanvas, anisotropy),
  };
}

function buildFabricSet(
  size: number,
  anisotropy: number,
  baseRGB: [number, number, number],
  stainRGB: [number, number, number],
  seed: number,
): PbrTextureSet {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const height = new Float32Array(size * size);
  const n1 = createTileableNoise(6, seed);
  const n2 = createTileableNoise(18, seed + 1);
  const n3 = createTileableNoise(48, seed + 2);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const pIdx = idx * 4;
      const weave = (Math.sin(x * 1.6) * Math.sin(y * 1.6)) * 0.5 + 0.5;
      const blot = fbm([n1, n2, n3], u, v);
      const stain = Math.max(0, Math.min(1, (blot - 0.54) * 2.8));

      const r = baseRGB[0] * (0.88 + weave * 0.14) * (1 - stain * 0.5) + stainRGB[0] * stain * 0.6;
      const g = baseRGB[1] * (0.88 + weave * 0.14) * (1 - stain * 0.6) + stainRGB[1] * stain * 0.5;
      const b = baseRGB[2] * (0.88 + weave * 0.14) * (1 - stain * 0.65) + stainRGB[2] * stain * 0.45;

      cImg.data[pIdx] = Math.max(0, Math.min(255, r));
      cImg.data[pIdx + 1] = Math.max(0, Math.min(255, g));
      cImg.data[pIdx + 2] = Math.max(0, Math.min(255, b));
      cImg.data[pIdx + 3] = 255;

      const rv = Math.round((0.86 - stain * 0.2 + (1 - weave) * 0.08) * 255);
      rImg.data[pIdx] = rv;
      rImg.data[pIdx + 1] = rv;
      rImg.data[pIdx + 2] = rv;
      rImg.data[pIdx + 3] = 255;
      height[idx] = 0.5 + weave * 0.18 + blot * 0.08;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: finalizeColorTex(colorCanvas, anisotropy),
    normalMap: heightToNormalTexture(height, size, 1.4, anisotropy),
    roughnessMap: finalizeLinearTex(roughCanvas, anisotropy),
  };
}

function buildPaleSkinSet(size: number, anisotropy: number): PbrTextureSet {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const height = new Float32Array(size * size);
  const n1 = createTileableNoise(8, 701);
  const n2 = createTileableNoise(24, 702);
  const veinN = createTileableNoise(16, 703);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const pIdx = idx * 4;
      const mottle = fbm([n1, n2], u, v);
      const veinDist = Math.abs(veinN(u * 2, v * 2) - 0.5);
      const vein = veinDist < 0.03 ? 1 - veinDist / 0.03 : 0;

      const r = 138 + (mottle - 0.5) * 34 - vein * 42;
      const g = 132 + (mottle - 0.5) * 30 - vein * 34;
      const b = 122 + (mottle - 0.5) * 28 - vein * 18;

      cImg.data[pIdx] = Math.max(0, Math.min(255, r));
      cImg.data[pIdx + 1] = Math.max(0, Math.min(255, g));
      cImg.data[pIdx + 2] = Math.max(0, Math.min(255, b));
      cImg.data[pIdx + 3] = 255;

      // Slightly clammy sickly specular sheen
      const rv = Math.round((0.46 + mottle * 0.24 - vein * 0.1) * 255);
      rImg.data[pIdx] = rv;
      rImg.data[pIdx + 1] = rv;
      rImg.data[pIdx + 2] = rv;
      rImg.data[pIdx + 3] = 255;
      height[idx] = 0.5 + (mottle - 0.5) * 0.16 + vein * 0.12;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: finalizeColorTex(colorCanvas, anisotropy),
    normalMap: heightToNormalTexture(height, size, 1.3, anisotropy),
    roughnessMap: finalizeLinearTex(roughCanvas, anisotropy),
  };
}

function makeExitSignTex(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0e1312';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#333b38';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 176);

  ctx.fillStyle = '#d93829';
  ctx.shadowColor = '#ff4433';
  ctx.shadowBlur = 22;
  ctx.font = 'bold 126px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', 256, 102);

  // Grime overlay
  ctx.shadowBlur = 0;
  const rng = mulberry32(99);
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = `rgba(12, 10, 8, ${rng() * 0.28})`;
    ctx.fillRect(rng() * 512, rng() * 192, 2 + rng() * 6, 1 + rng() * 3);
  }
  return finalizeColorTex(canvas, anisotropy, false);
}

function makeBreakerDecalTex(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3d4240';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#c89b26';
  ctx.fillRect(28, 22, 200, 62);
  ctx.fillStyle = '#141414';
  ctx.font = 'bold 28px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HIGH VOLTAGE', 128, 52);
  ctx.font = 'bold 16px "IBM Plex Mono", monospace';
  ctx.fillText('480V AUXILIARY', 128, 74);

  ctx.strokeStyle = '#1f2220';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 102, 216, 130);

  ctx.fillStyle = '#b4b8b0';
  ctx.font = '14px "IBM Plex Mono", monospace';
  ctx.fillText('SUB-BASEMENT INTERLOCK', 128, 128);
  ctx.fillText('THROW LEVER UP', 128, 216);

  return finalizeColorTex(canvas, anisotropy, false);
}

function makeCrtTex(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#07140d';
  ctx.fillRect(0, 0, 256, 192);
  const rng = mulberry32(404);
  for (let y = 0; y < 192; y += 2) {
    ctx.fillStyle = `rgba(38, 92, 62, ${0.06 + rng() * 0.14})`;
    ctx.fillRect(0, y, 256, 1);
  }
  ctx.fillStyle = '#4ec47d';
  ctx.font = 'bold 16px "IBM Plex Mono", monospace';
  ctx.fillText('CAM 04  MAIN HALL', 18, 28);
  ctx.fillStyle = '#2d824f';
  ctx.font = '13px "IBM Plex Mono", monospace';
  ctx.fillText('NO SIGNAL - SYNC LOST', 18, 102);
  ctx.fillText('LOCK STATUS: ENGAGED', 18, 124);
  ctx.fillText('BREAKERS: 0 / 3', 18, 146);
  ctx.strokeStyle = '#3ca466';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, 236, 172);
  return finalizeColorTex(canvas, anisotropy, false);
}

function makeWallTallyTex(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(28, 12, 10, 0.72)';
  ctx.lineCap = 'round';
  const rng = mulberry32(666);
  for (let g = 0; g < 6; g++) {
    const gx = 28 + (g % 3) * 72;
    const gy = 38 + Math.floor(g / 3) * 98;
    for (let s = 0; s < 4; s++) {
      ctx.lineWidth = 2.5 + rng() * 2;
      ctx.beginPath();
      ctx.moveTo(gx + s * 11 + (rng() - 0.5) * 3, gy);
      ctx.lineTo(gx + s * 11 + (rng() - 0.5) * 5, gy + 48 + rng() * 12);
      ctx.stroke();
    }
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(gx - 6, gy + 38);
    ctx.lineTo(gx + 44, gy + 12);
    ctx.stroke();
  }
  return finalizeColorTex(canvas, anisotropy, false);
}

function makeWarningPlacardTex(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#c8c0a8';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#1c1917';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 120);
  ctx.fillStyle = '#7c2119';
  ctx.fillRect(10, 10, 236, 36);
  ctx.fillStyle = '#e8e0cf';
  ctx.font = 'bold 26px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RESTRICTED AREA', 128, 37);
  ctx.fillStyle = '#1c1917';
  ctx.font = 'bold 24px "Barlow Condensed", sans-serif';
  ctx.fillText('WARD FOUR ANNEX', 128, 76);
  ctx.font = '14px "IBM Plex Mono", monospace';
  ctx.fillText('AUTHORIZED STAFF ONLY', 128, 104);
  return finalizeColorTex(canvas, anisotropy, false);
}

function makeDustSprite(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,252,240,0.85)');
  grad.addColorStop(0.35, 'rgba(220,224,220,0.3)');
  grad.addColorStop(1, 'rgba(220,224,220,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePuddleMask(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const n1 = createTileableNoise(6, 808);
  const n2 = createTileableNoise(14, 809);
  const img = ctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const dx = (x / 256 - 0.5) * 2;
      const dy = (y / 256 - 0.5) * 2;
      const rad = Math.sqrt(dx * dx + dy * dy);
      const noise = fbm([n1, n2], x / 256, y / 256);
      const a = Math.max(0, Math.min(1, (0.78 - rad + (noise - 0.5) * 0.45) * 3.8));
      const idx = (y * 256 + x) * 4;
      img.data[idx] = 28;
      img.data[idx + 1] = 36;
      img.data[idx + 2] = 38;
      img.data[idx + 3] = Math.round(a * 175);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTextureLibrary(renderer: THREE.WebGLRenderer, texSize = 256): TextureLibrary {
  const anisotropy = Math.min(texSize <= 128 ? 2 : 8, renderer.capabilities.getMaxAnisotropy());

  const wallTile = buildWallTileSet(texSize, anisotropy);
  const wallPlaster = buildConcreteSet(texSize, anisotropy, 111, [118, 116, 106], 0.45);
  const wallConcrete = buildConcreteSet(texSize, anisotropy, 122, [82, 84, 82], 0.65);
  const floorWetTile = buildWetFloorTileSet(texSize, anisotropy);
  const floorConcrete = buildConcreteSet(texSize, anisotropy, 144, [66, 68, 66], 0.85);
  const ceilingDrop = buildCeilingDropSet(texSize, anisotropy);
  const metalRust = buildMetalRustSet(texSize, anisotropy, [82, 88, 84], 0.58, 401);
  const metalStainless = buildMetalRustSet(texSize, anisotropy, [162, 168, 166], 0.16, 411);
  const woodDirty = buildWoodDirtySet(texSize, anisotropy);
  const fabricMattress = buildFabricSet(texSize, anisotropy, [142, 138, 122], [68, 36, 26], 601);
  const gownTattered = buildFabricSet(texSize, anisotropy, [132, 128, 116], [58, 22, 18], 611);
  const skinPale = buildPaleSkinSet(texSize, anisotropy);

  const exitSign = makeExitSignTex(anisotropy);
  const breakerDecal = makeBreakerDecalTex(anisotropy);
  const crtScreen = makeCrtTex(anisotropy);
  const wallTally = makeWallTallyTex(anisotropy);
  const warningPlacard = makeWarningPlacardTex(anisotropy);
  const dustSprite = makeDustSprite();
  const puddleMask = makePuddleMask();

  const sets = [
    wallTile,
    wallPlaster,
    wallConcrete,
    floorWetTile,
    floorConcrete,
    ceilingDrop,
    metalRust,
    metalStainless,
    woodDirty,
    fabricMattress,
    gownTattered,
    skinPale,
  ];
  const singles = [
    exitSign,
    breakerDecal,
    crtScreen,
    wallTally,
    warningPlacard,
    dustSprite,
    puddleMask,
  ];

  return {
    wallPlaster,
    wallTile,
    wallConcrete,
    floorWetTile,
    floorConcrete,
    ceilingDrop,
    metalRust,
    metalStainless,
    woodDirty,
    fabricMattress,
    gownTattered,
    skinPale,
    exitSign,
    breakerDecal,
    crtScreen,
    wallTally,
    dustSprite,
    puddleMask,
    warningPlacard,
    dispose: () => {
      for (const s of sets) {
        s.map.dispose();
        s.normalMap.dispose();
        s.roughnessMap.dispose();
      }
      for (const t of singles) t.dispose();
    },
  };
}
