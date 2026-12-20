import * as THREE from 'three';
import { Aabb2D } from './level';

export type RoomInteractableId = 'terminal' | 'wardrobe' | 'door';

export interface RoomInteractable {
  id: RoomInteractableId;
  pos: THREE.Vector3;
  radius: number;
  key: string;
  label: string;
}

export interface SleepRoomRig {
  group: THREE.Group;
  origin: THREE.Vector3;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  colliders: Aabb2D[];
  interactables: RoomInteractable[];
  cotPillowPos: THREE.Vector3;
  roomSpawnPos: THREE.Vector3;
  update: (time: number, dt: number) => void;
  dispose: () => void;
}

function makeRoomFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#333638';
  ctx.fillRect(0, 0, 256, 256);

  const tiles = 4;
  const sz = 256 / tiles;
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      const tone = ((x + y) % 2 === 0 ? 48 : 42) + Math.floor(Math.random() * 8 - 4);
      ctx.fillStyle = `rgb(${tone}, ${tone + 2}, ${tone + 1})`;
      ctx.fillRect(x * sz + 2, y * sz + 2, sz - 4, sz - 4);
    }
  }
  // Subtle grime speckles
  for (let i = 0; i < 650; i++) {
    const a = Math.random() * 0.14;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(14,14,12,${a})` : `rgba(110,108,98,${a * 0.5})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 4, 2 + Math.random() * 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRoomWallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  // Upper aged plaster
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#444643');
  grad.addColorStop(0.56, '#50524c');
  grad.addColorStop(0.58, '#2b312f');
  grad.addColorStop(1, '#222624');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Thin painted dado stripe
  ctx.fillStyle = '#5a503a';
  ctx.fillRect(0, 146, 256, 5);

  // Vertical concrete streaks and grime
  for (let i = 0; i < 48; i++) {
    const x = Math.random() * 256;
    const w = 1 + Math.random() * 5;
    const h = 40 + Math.random() * 190;
    ctx.fillStyle = `rgba(18,18,16,${0.06 + Math.random() * 0.12})`;
    ctx.fillRect(x, 0, w, h);
  }
  for (let i = 0; i < 500; i++) {
    const a = Math.random() * 0.08;
    ctx.fillStyle = `rgba(200,196,184,${a})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTerminalScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#071510';
  ctx.fillRect(0, 0, 512, 384);

  // Inner CRT glow frame
  const glow = ctx.createRadialGradient(256, 192, 40, 256, 192, 280);
  glow.addColorStop(0, 'rgba(72, 214, 138, 0.22)');
  glow.addColorStop(1, 'rgba(6, 20, 14, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 512, 384);

  ctx.strokeStyle = '#4ad189';
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 22, 468, 340);

  ctx.fillStyle = '#6cf0a8';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('ST. JUDE ANNEX  //  ROOM 04', 44, 68);

  ctx.fillStyle = 'rgba(108, 240, 168, 0.45)';
  ctx.fillRect(44, 84, 424, 2);

  ctx.fillStyle = '#9ef7c4';
  ctx.font = 'bold 34px monospace';
  ctx.fillText('TRIAL TERMINAL', 44, 142);

  ctx.fillStyle = '#d9bf7a';
  ctx.font = '19px monospace';
  ctx.fillText('> T-01  SILENT RECOVERY', 44, 198);
  ctx.fillStyle = '#6cf0a8';
  ctx.fillText('> T-02  KILL THE POWER', 44, 234);
  ctx.fillText('> T-03  BLACKOUT PROTOCOL', 44, 270);

  ctx.fillStyle = 'rgba(108, 240, 168, 0.16)';
  ctx.fillRect(42, 300, 428, 42);
  ctx.strokeStyle = '#6cf0a8';
  ctx.lineWidth = 2;
  ctx.strokeRect(42, 300, 428, 42);
  ctx.fillStyle = '#d8ffea';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('PRESS [E] TO SELECT TRIAL', 64, 328);

  // Scanlines
  ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
  for (let y = 0; y < 384; y += 4) {
    ctx.fillRect(0, y, 512, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRoomNumberTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1d2220';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#686458';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 244, 84);
  ctx.fillStyle = '#d8d2c2';
  ctx.font = 'bold 46px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ROOM 04', 128, 50);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBlanketTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3b453c';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(20, 24, 20, 0.24)';
  for (let y = 0; y < 128; y += 4) ctx.fillRect(0, y, 128, 1);
  for (let x = 0; x < 128; x += 6) ctx.fillRect(x, 0, 1, 128);
  ctx.fillStyle = '#5c4d3a';
  ctx.fillRect(0, 18, 128, 6);
  ctx.fillRect(0, 102, 128, 6);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSleepRoomRig(): SleepRoomRig {
  const group = new THREE.Group();
  const origin = new THREE.Vector3(60, 0, 0);
  group.position.copy(origin);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    texs.push(t);
    return t;
  };

  const roomW = 6.2;
  const roomD = 6.0;
  const roomH = 3.15;
  const halfW = roomW / 2;
  const halfD = roomD / 2;

  const floorTex = trackTex(makeRoomFloorTexture());
  const wallTex = trackTex(makeRoomWallTexture());
  const termScreenTex = trackTex(makeTerminalScreenTexture());
  const roomNumTex = trackTex(makeRoomNumberTexture());
  const blanketTex = trackTex(makeBlanketTexture());

  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.72, metalness: 0.08 }),
  );
  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.88, metalness: 0.04 }),
  );
  const ceilMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x313434, roughness: 0.94, metalness: 0.04 }),
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x262b2e, roughness: 0.48, metalness: 0.72 }),
  );
  const oliveMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x353c34, roughness: 0.56, metalness: 0.45 }),
  );
  const trimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1b1e20, roughness: 0.75, metalness: 0.25 }),
  );
  const mattressMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7e7a6d, roughness: 0.95, metalness: 0.0 }),
  );
  const pillowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9b9585, roughness: 0.94, metalness: 0.0 }),
  );
  const blanketMat = trackMat(
    new THREE.MeshStandardMaterial({ map: blanketTex, roughness: 0.92, metalness: 0.0 }),
  );

  // Room shell
  const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(roomW, roomD)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const ceiling = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(roomW, roomD)), ceilMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = roomH;
  group.add(ceiling);

  const wallGeoFB = trackGeo(new THREE.PlaneGeometry(roomW, roomH));
  const northWall = new THREE.Mesh(wallGeoFB, wallMat);
  northWall.position.set(0, roomH / 2, -halfD);
  group.add(northWall);

  const southWall = new THREE.Mesh(wallGeoFB, wallMat);
  southWall.rotation.y = Math.PI;
  southWall.position.set(0, roomH / 2, halfD);
  group.add(southWall);

  const wallGeoLR = trackGeo(new THREE.PlaneGeometry(roomD, roomH));
  const westWall = new THREE.Mesh(wallGeoLR, wallMat);
  westWall.rotation.y = Math.PI / 2;
  westWall.position.set(-halfW, roomH / 2, 0);
  group.add(westWall);

  const eastWall = new THREE.Mesh(wallGeoLR, wallMat);
  eastWall.rotation.y = -Math.PI / 2;
  eastWall.position.set(halfW, roomH / 2, 0);
  group.add(eastWall);

  // Baseboards
  const bbFB = trackGeo(new THREE.BoxGeometry(roomW, 0.14, 0.05));
  const bbLR = trackGeo(new THREE.BoxGeometry(0.05, 0.14, roomD));
  const bbN = new THREE.Mesh(bbFB, trimMat);
  bbN.position.set(0, 0.07, -halfD + 0.025);
  const bbS = new THREE.Mesh(bbFB, trimMat);
  bbS.position.set(0, 0.07, halfD - 0.025);
  const bbW = new THREE.Mesh(bbLR, trimMat);
  bbW.position.set(-halfW + 0.025, 0.07, 0);
  const bbE = new THREE.Mesh(bbLR, trimMat);
  bbE.position.set(halfW - 0.025, 0.07, 0);
  group.add(bbN, bbS, bbW, bbE);

  // Overhead conduit pipe
  const pipe = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.032, 0.032, roomW - 0.1, 10)),
    darkMetalMat,
  );
  pipe.rotation.z = Math.PI / 2;
  pipe.position.set(0, roomH - 0.12, -1.65);
  group.add(pipe);

  // Flickering caged fluorescent ceiling light
  const fixtureHousing = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.5, 0.08, 0.24)),
    darkMetalMat,
  );
  fixtureHousing.position.set(0, roomH - 0.04, -0.2);
  group.add(fixtureHousing);

  const bulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6e4d6,
      emissive: 0xdbe6dc,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  );
  const bulb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.36, 0.04, 0.09)), bulbMat);
  bulb.position.set(0, roomH - 0.09, -0.2);
  group.add(bulb);

  const ceilLight = new THREE.PointLight(0xd9e4db, 11.5, 13, 1.35);
  ceilLight.position.set(0, roomH - 0.35, -0.2);
  group.add(ceilLight);

  // Gentle fill light so corners & Reagent stay crisp and readable on mobile
  const fillLight = new THREE.PointLight(0x9fb0ba, 3.6, 12, 1.2);
  fillLight.position.set(0.6, 1.9, 1.6);
  group.add(fillLight);

  // ---- METAL COT / BED (west wall, player wakes up here) ----
  const cotGroup = new THREE.Group();
  cotGroup.position.set(-2.35, 0, -0.35);
  group.add(cotGroup);

  const legGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 8));
  for (const lx of [-0.46, 0.46]) {
    for (const lz of [-0.95, 0.95]) {
      const leg = new THREE.Mesh(legGeo, darkMetalMat);
      leg.position.set(lx, 0.21, lz);
      cotGroup.add(leg);
    }
  }
  const bedFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.98, 0.06, 2.0)),
    darkMetalMat,
  );
  bedFrame.position.set(0, 0.42, 0);
  cotGroup.add(bedFrame);

  // Headboard & footboard bars
  const headboard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.98, 0.46, 0.04)),
    darkMetalMat,
  );
  headboard.position.set(0, 0.66, -0.99);
  cotGroup.add(headboard);
  const footboard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.98, 0.3, 0.04)),
    darkMetalMat,
  );
  footboard.position.set(0, 0.56, 0.99);
  cotGroup.add(footboard);

  const mattress = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.92, 0.16, 1.92)),
    mattressMat,
  );
  mattress.position.set(0, 0.53, 0);
  cotGroup.add(mattress);

  const pillow = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.68, 0.12, 0.36)),
    pillowMat,
  );
  pillow.position.set(0, 0.65, -0.72);
  pillow.rotation.x = 0.08;
  cotGroup.add(pillow);

  const blanket = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.96, 0.09, 1.12)),
    blanketMat,
  );
  blanket.position.set(0, 0.64, 0.36);
  cotGroup.add(blanket);

  // Nightstand with metal mug next to cot head
  const stand = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.48, 0.58, 0.46)),
    oliveMetalMat,
  );
  stand.position.set(-2.55, 0.29, -1.78);
  group.add(stand);

  const mug = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.04, 0.036, 0.09, 12)),
    darkMetalMat,
  );
  mug.position.set(-2.52, 0.625, -1.74);
  group.add(mug);

  // ---- TRIAL TERMINAL (north wall centerpiece) ----
  const termGroup = new THREE.Group();
  termGroup.position.set(0, 0, -2.42);
  group.add(termGroup);

  const deskTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.65, 0.07, 0.82)),
    darkMetalMat,
  );
  deskTop.position.set(0, 0.86, 0);
  termGroup.add(deskTop);

  for (const dx of [-0.74, 0.74]) {
    for (const dz of [-0.34, 0.34]) {
      const leg = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.07, 0.86, 0.07)),
        darkMetalMat,
      );
      leg.position.set(dx, 0.43, dz);
      termGroup.add(leg);
    }
  }

  // Heavy CRT console housing
  const crtBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.96, 0.66, 0.52)),
    oliveMetalMat,
  );
  crtBody.position.set(0, 1.24, -0.06);
  termGroup.add(crtBody);

  const crtBezel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.86, 0.56, 0.06)),
    trimMat,
  );
  crtBezel.position.set(0, 1.25, 0.2);
  termGroup.add(crtBezel);

  const crtScreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: termScreenTex,
      emissive: 0x3bd884,
      emissiveMap: termScreenTex,
      emissiveIntensity: 1.25,
      roughness: 0.25,
    }),
  );
  const crtScreen = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.76, 0.48)),
    crtScreenMat,
  );
  crtScreen.position.set(0, 1.25, 0.233);
  termGroup.add(crtScreen);

  // Keyboard deck & small amber status LED
  const keyboard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.62, 0.04, 0.22)),
    trimMat,
  );
  keyboard.position.set(0, 0.915, 0.24);
  keyboard.rotation.x = 0.14;
  termGroup.add(keyboard);

  const termLedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4c45d,
      emissive: 0xf2b949,
      emissiveIntensity: 2.0,
    }),
  );
  const termLed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.025, 0.02)), termLedMat);
  termLed.position.set(0.32, 0.99, 0.22);
  termGroup.add(termLed);

  // Terminal phosphor glow casting light onto desk and floor
  const termLight = new THREE.PointLight(0x52e096, 6.2, 7.5, 1.45);
  termLight.position.set(0, 1.32, 0.68);
  termGroup.add(termLight);

  // Bolted steel stool slightly off-center so you can walk straight up to terminal
  const stool = new THREE.Group();
  stool.position.set(0.66, 0, -1.62);
  const seat = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.2, 0.2, 0.045, 14)),
    oliveMetalMat,
  );
  seat.position.y = 0.52;
  const stoolPost = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.5, 10)),
    darkMetalMat,
  );
  stoolPost.position.y = 0.25;
  const stoolBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.22, 0.24, 0.03, 12)),
    darkMetalMat,
  );
  stoolBase.position.y = 0.015;
  stool.add(seat, stoolPost, stoolBase);
  group.add(stool);

  // ---- WARDROBE / CUSTOMIZE LOCKER & MIRROR (east wall) ----
  const wardGroup = new THREE.Group();
  wardGroup.position.set(2.68, 0, -0.2);
  group.add(wardGroup);

  const lockerBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.64, 2.02, 1.24)),
    oliveMetalMat,
  );
  lockerBody.position.set(0, 1.01, 0);
  wardGroup.add(lockerBody);

  // Recessed locker door seam & handle
  const seam = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.02, 1.9, 0.02)),
    trimMat,
  );
  seam.position.set(-0.322, 1.01, 0);
  wardGroup.add(seam);

  const handleL = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.04, 0.16, 0.03)),
    darkMetalMat,
  );
  handleL.position.set(-0.34, 1.08, -0.08);
  const handleR = handleL.clone();
  handleR.position.z = 0.08;
  wardGroup.add(handleL, handleR);

  // Side illuminated mirror plate above wardrobe shelf
  const mirrorFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.04, 0.86, 0.62)),
    darkMetalMat,
  );
  mirrorFrame.position.set(0.39, 1.48, 1.18);
  wardGroup.add(mirrorFrame);

  const mirrorGlass = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.54, 0.78)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x7a8a92,
        roughness: 0.16,
        metalness: 0.88,
      }),
    ),
  );
  mirrorGlass.rotation.y = -Math.PI / 2;
  mirrorGlass.position.set(0.365, 1.48, 1.18);
  wardGroup.add(mirrorGlass);

  // Subtle bulkhead accent above mirror/wardrobe
  const wardLamp = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.08, 0.08, 0.36)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffd7a3,
        emissive: 0xffc680,
        emissiveIntensity: 1.4,
      }),
    ),
  );
  wardLamp.position.set(0.38, 2.22, 0.0);
  wardGroup.add(wardLamp);

  const wardLight = new THREE.PointLight(0xffcb8c, 3.8, 5.2, 1.5);
  wardLight.position.set(-0.55, 2.1, 0.0);
  wardGroup.add(wardLight);

  // ---- SEALED CELL DOOR (south wall) ----
  const doorFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.36, 2.38, 0.12)),
    trimMat,
  );
  doorFrame.position.set(0, 1.19, halfD - 0.04);
  group.add(doorFrame);

  const doorLeaf = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.16, 2.28, 0.06)),
    oliveMetalMat,
  );
  doorLeaf.position.set(0, 1.14, halfD - 0.07);
  group.add(doorLeaf);

  // Faint hallway glow through observation slot
  const slotMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9fb8c2,
      emissive: 0x7098a8,
      emissiveIntensity: 0.75,
    }),
  );
  const doorSlot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.14, 0.03)), slotMat);
  doorSlot.position.set(0, 1.62, halfD - 0.095);
  group.add(doorSlot);

  const doorSign = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.68, 0.25)),
    trackMat(new THREE.MeshStandardMaterial({ map: roomNumTex, roughness: 0.65 })),
  );
  doorSign.rotation.y = Math.PI;
  doorSign.position.set(0, 2.02, halfD - 0.105);
  group.add(doorSign);

  // Colliders in WORLD coordinates (offset by origin.x = 60, origin.z = 0)
  const ox = origin.x;
  const oz = origin.z;
  const colliders: Aabb2D[] = [
    // Cot
    { minX: ox - 2.95, maxX: ox - 1.78, minZ: oz - 1.42, maxZ: oz + 0.72 },
    // Nightstand
    { minX: ox - 2.86, maxX: ox - 2.24, minZ: oz - 2.08, maxZ: oz - 1.48 },
    // Terminal desk
    { minX: ox - 0.92, maxX: ox + 0.92, minZ: oz - 2.9, maxZ: oz - 1.94 },
    // Stool
    { minX: ox + 0.4, maxX: ox + 0.92, minZ: oz - 1.88, maxZ: oz - 1.36 },
    // Wardrobe
    { minX: ox + 2.26, maxX: ox + 3.06, minZ: oz - 0.9, maxZ: oz + 0.52 },
  ];

  const interactables: RoomInteractable[] = [
    {
      id: 'terminal',
      pos: new THREE.Vector3(ox, 1.2, oz - 2.18),
      radius: 2.35,
      key: 'E',
      label: 'Open Trial Terminal',
    },
    {
      id: 'wardrobe',
      pos: new THREE.Vector3(ox + 2.35, 1.2, oz - 0.1),
      radius: 2.25,
      key: 'E',
      label: 'Customize Reagent',
    },
    {
      id: 'door',
      pos: new THREE.Vector3(ox, 1.2, oz + 2.75),
      radius: 2.15,
      key: 'E',
      label: 'Check Room Door',
    },
  ];

  return {
    group,
    origin,
    bounds: {
      minX: ox - halfW + 0.38,
      maxX: ox + halfW - 0.38,
      minZ: oz - halfD + 0.38,
      maxZ: oz + halfD - 0.38,
    },
    colliders,
    interactables,
    cotPillowPos: new THREE.Vector3(ox - 2.35, 0.78, oz - 1.04),
    roomSpawnPos: new THREE.Vector3(ox - 0.65, 0, oz + 0.15),
    update: (time: number) => {
      // Gentle fluorescent buzz & CRT phosphor pulse
      const buzz =
        Math.sin(time * 31) > 0.96 ? 0.62 : 0.95 + Math.sin(time * 2.4) * 0.04;
      ceilLight.intensity = 11.5 * buzz;
      bulbMat.emissiveIntensity = 1.45 * buzz;

      const crtPulse = 0.94 + Math.sin(time * 5.2) * 0.04 + Math.sin(time * 23) * 0.015;
      crtScreenMat.emissiveIntensity = 1.25 * crtPulse;
      termLight.intensity = 6.2 * crtPulse;
    },
    dispose: () => {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();
    },
  };
}
