import * as THREE from 'three';
import { Aabb2D } from './level';

export type TutorialInteractableId = 'breaker' | 'locker' | 'exit';

export interface TutorialInteractable {
  id: TutorialInteractableId;
  pos: THREE.Vector3;
  radius: number;
  key: string;
  label: string;
}

export interface TutorialRoomRig {
  group: THREE.Group;
  origin: THREE.Vector3;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  colliders: Aabb2D[];
  spawnPos: THREE.Vector3;
  interactables: TutorialInteractable[];
  breakerLever: THREE.Group;
  breakerPilotMat: THREE.MeshStandardMaterial;
  breakerLight: THREE.PointLight;
  lockerDoorPivot: THREE.Group;
  lockerInsidePos: THREE.Vector3;
  lockerExitPos: THREE.Vector3;
  exitDoorMat: THREE.MeshStandardMaterial;
  exitSignMat: THREE.MeshStandardMaterial;
  exitLight: THREE.PointLight;
  update: (time: number, dt: number, breakerOn: boolean, exitUnlocked: boolean, lockerOpen: number) => void;
  reset: () => void;
  dispose: () => void;
}

function makeFloorTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#262b2d';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle concrete grid & center caution stripe
  ctx.strokeStyle = 'rgba(10, 12, 14, 0.5)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  for (let i = 0; i < 600; i++) {
    const a = Math.random() * 0.1;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(200,200,190,${a * 0.4})` : `rgba(8,8,8,${a})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWallTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#363b3a');
  g.addColorStop(0.55, '#424744');
  g.addColorStop(0.58, '#232927');
  g.addColorStop(1, '#1c201f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#a3822c';
  ctx.fillRect(0, 144, 256, 7);

  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(12,12,10,${0.06 + Math.random() * 0.1})`;
    ctx.fillRect(Math.random() * 256, 0, 2 + Math.random() * 4, 60 + Math.random() * 190);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSignTex(text: string, color: string, bg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 244, 84);
  ctx.fillStyle = color;
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 49);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTutorialRoomRig(): TutorialRoomRig {
  const group = new THREE.Group();
  const origin = new THREE.Vector3(-60, 0, 0);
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

  const roomW = 5.0;
  const roomD = 16.0;
  const roomH = 3.2;
  const halfW = roomW / 2;
  const halfD = roomD / 2;

  const floorTex = trackTex(makeFloorTex());
  const wallTex = trackTex(makeWallTex());
  const orientSignTex = trackTex(makeSignTex('ORIENTATION', '#d9bf7a', '#1b1d19'));
  const breakerSignTex = trackTex(makeSignTex('BREAKER', '#f2b949', '#241a0d'));
  const lockerSignTex = trackTex(makeSignTex('HIDE HERE', '#9fc4d4', '#141e24'));
  const exitSignTex = trackTex(makeSignTex('BEGIN', '#7cf0a8', '#0c2015'));

  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.72, metalness: 0.1 }),
  );
  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.88, metalness: 0.05 }),
  );
  const ceilMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x262a2c, roughness: 0.94, metalness: 0.04 }),
  );
  const metalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x282d30, roughness: 0.5, metalness: 0.7 }),
  );
  const oliveMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x38413a, roughness: 0.55, metalness: 0.4 }),
  );
  const hazardMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc29832, roughness: 0.65, metalness: 0.15 }),
  );

  // Shell
  const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(roomW, roomD)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);

  const ceiling = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(roomW, roomD)), ceilMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = roomH;
  group.add(ceiling);

  const northWall = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(roomW, roomH)), wallMat);
  northWall.position.set(0, roomH / 2, -halfD);
  group.add(northWall);

  const southWall = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(roomW, roomH)), wallMat);
  southWall.rotation.y = Math.PI;
  southWall.position.set(0, roomH / 2, halfD);
  group.add(southWall);

  const westWall = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(roomD, roomH)), wallMat);
  westWall.rotation.y = Math.PI / 2;
  westWall.position.set(-halfW, roomH / 2, 0);
  group.add(westWall);

  const eastWall = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(roomD, roomH)), wallMat);
  eastWall.rotation.y = -Math.PI / 2;
  eastWall.position.set(halfW, roomH / 2, 0);
  group.add(eastWall);

  // Yellow center guide stripe on floor leading north toward Exit Gate
  const guide = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.14, roomD - 1.6)), hazardMat);
  guide.rotation.x = -Math.PI / 2;
  guide.position.set(0, 0.008, 0);
  group.add(guide);

  // Orientation banner on south wall behind player + north header
  const orientSign = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.5, 0.45)),
    trackMat(new THREE.MeshStandardMaterial({ map: orientSignTex, roughness: 0.6 })),
  );
  orientSign.position.set(0, 2.38, -halfD + 0.04);
  group.add(orientSign);

  // Overhead dim induction lights spaced along the hallway
  const lampMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6e2d4,
      emissive: 0xd9e0d2,
      emissiveIntensity: 1.35,
    }),
  );
  for (const lz of [4.8, 0.2, -4.4]) {
    const housing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.2, 0.07, 0.22)), metalMat);
    housing.position.set(0, roomH - 0.04, lz);
    const tube = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.06, 0.04, 0.08)), lampMat);
    tube.position.set(0, roomH - 0.085, lz);
    const pt = new THREE.PointLight(0xd2ddd6, 7.2, 10, 1.45);
    pt.position.set(0, roomH - 0.35, lz);
    group.add(housing, tube, pt);
  }

  // Visual crouch pipe arch around z = 1.6 (high enough to walk/crouch cleanly, cues crouching)
  const pipeBar = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.08, 0.08, roomW, 12)),
    hazardMat,
  );
  pipeBar.rotation.z = Math.PI / 2;
  pipeBar.position.set(0, 1.68, 1.8);
  group.add(pipeBar);

  // ---- PRACTICE BREAKER (west wall at z = -1.6) ----
  const breakerGroup = new THREE.Group();
  breakerGroup.position.set(-halfW + 0.14, 1.25, -1.6);
  group.add(breakerGroup);

  const bBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.72, 0.48)), metalMat);
  breakerGroup.add(bBox);

  const breakerPilotMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcc2218,
      emissive: 0xff2818,
      emissiveIntensity: 2.2,
    }),
  );
  const bPilot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.055, 10, 10)), breakerPilotMat);
  bPilot.position.set(0.14, 0.22, 0);
  breakerGroup.add(bPilot);

  const breakerLever = new THREE.Group();
  breakerLever.position.set(0.14, 0.0, 0);
  breakerLever.rotation.z = 0.7;
  const leverArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.24, 0.04)), metalMat);
  leverArm.position.y = 0.12;
  const leverGrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.06, 0.18)), hazardMat);
  leverGrip.position.y = 0.24;
  breakerLever.add(leverArm, leverGrip);
  breakerGroup.add(breakerLever);

  const breakerLight = new THREE.PointLight(0xff3020, 4.8, 5.5, 1.45);
  breakerLight.position.set(0.65, 0.2, 0);
  breakerGroup.add(breakerLight);

  const bSign = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.76, 0.26)),
    trackMat(new THREE.MeshStandardMaterial({ map: breakerSignTex, roughness: 0.6 })),
  );
  bSign.rotation.y = Math.PI / 2;
  bSign.position.set(-halfW + 0.04, 1.98, -1.6);
  group.add(bSign);

  // ---- PRACTICE STEEL LOCKER (east wall at z = -3.4) ----
  const lockerGroup = new THREE.Group();
  lockerGroup.position.set(halfW - 0.34, 0, -3.4);
  group.add(lockerGroup);

  const lBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 2.08, 0.96)), oliveMat);
  lBack.position.set(0.28, 1.04, 0);
  const lSide1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 2.08, 0.06)), oliveMat);
  lSide1.position.set(0, 1.04, -0.45);
  const lSide2 = lSide1.clone();
  lSide2.position.z = 0.45;
  const lTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 0.06, 0.96)), oliveMat);
  lTop.position.set(0, 2.05, 0);
  lockerGroup.add(lBack, lSide1, lSide2, lTop);

  const lockerDoorPivot = new THREE.Group();
  lockerDoorPivot.position.set(-0.29, 0, -0.44);
  const lDoor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 2.02, 0.88)), oliveMat);
  lDoor.position.set(0, 1.01, 0.44);
  const lHandle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.18, 0.04)), hazardMat);
  lHandle.position.set(-0.04, 1.05, 0.78);
  lockerDoorPivot.add(lDoor, lHandle);
  lockerGroup.add(lockerDoorPivot);

  const lSign = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.84, 0.28)),
    trackMat(new THREE.MeshStandardMaterial({ map: lockerSignTex, roughness: 0.6 })),
  );
  lSign.rotation.y = -Math.PI / 2;
  lSign.position.set(halfW - 0.04, 2.38, -3.4);
  group.add(lSign);

  // ---- ORIENTATION EXIT GATE (north wall z = -halfD) ----
  const exitFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.72, 2.48, 0.18)),
    metalMat,
  );
  exitFrame.position.set(0, 1.24, -halfD + 0.06);
  group.add(exitFrame);

  const exitDoorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3a2422,
      emissive: 0x6e1812,
      emissiveIntensity: 0.28,
      roughness: 0.52,
      metalness: 0.55,
    }),
  );
  const exitDoor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.48, 2.32, 0.08)), exitDoorMat);
  exitDoor.position.set(0, 1.16, -halfD + 0.09);
  group.add(exitDoor);

  const exitSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: exitSignTex,
      emissive: 0x20884c,
      emissiveMap: exitSignTex,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    }),
  );
  const exitSign = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.95, 0.34)), exitSignMat);
  exitSign.position.set(0, 2.75, -halfD + 0.09);
  group.add(exitSign);

  const exitLight = new THREE.PointLight(0xd93a2e, 5.2, 6.5, 1.45);
  exitLight.position.set(0, 1.9, -halfD + 0.7);
  group.add(exitLight);

  const ox = origin.x;
  const oz = origin.z;

  const colliders: Aabb2D[] = [
    // Breaker housing
    { minX: ox - halfW, maxX: ox - halfW + 0.42, minZ: oz - 1.95, maxZ: oz - 1.25 },
    // Locker footprint
    { minX: ox + halfW - 0.72, maxX: ox + halfW, minZ: oz - 3.92, maxZ: oz - 2.88 },
  ];

  const interactables: TutorialInteractable[] = [
    {
      id: 'breaker',
      pos: new THREE.Vector3(ox - halfW + 0.3, 1.25, oz - 1.6),
      radius: 2.3,
      key: 'E',
      label: 'Flip Practice Breaker',
    },
    {
      id: 'locker',
      pos: new THREE.Vector3(ox + halfW - 0.55, 1.1, oz - 3.4),
      radius: 2.35,
      key: 'E',
      label: 'Hide in Locker',
    },
    {
      id: 'exit',
      pos: new THREE.Vector3(ox, 1.2, oz - halfD + 0.3),
      radius: 2.45,
      key: 'E',
      label: 'Enter Sleep Room',
    },
  ];

  return {
    group,
    origin,
    bounds: {
      minX: ox - halfW + 0.4,
      maxX: ox + halfW - 0.4,
      minZ: oz - halfD + 0.45,
      maxZ: oz + halfD - 0.45,
    },
    colliders,
    spawnPos: new THREE.Vector3(ox, 0, oz + 5.8),
    interactables,
    breakerLever,
    breakerPilotMat,
    breakerLight,
    lockerDoorPivot,
    lockerInsidePos: new THREE.Vector3(ox + halfW - 0.55, 0, oz - 3.4),
    lockerExitPos: new THREE.Vector3(ox + halfW - 1.32, 0, oz - 3.4),
    exitDoorMat,
    exitSignMat,
    exitLight,
    update: (_time, dt, breakerOn, exitUnlocked, lockerOpen) => {
      const targetLever = breakerOn ? -0.68 : 0.7;
      breakerLever.rotation.z = THREE.MathUtils.damp(breakerLever.rotation.z, targetLever, 9, dt);
      lockerDoorPivot.rotation.y = THREE.MathUtils.damp(
        lockerDoorPivot.rotation.y,
        lockerOpen * 1.4,
        8,
        dt,
      );
      if (exitUnlocked) {
        exitDoorMat.color.setHex(0x1f3a29);
        exitDoorMat.emissive.setHex(0x28c76f);
        exitDoorMat.emissiveIntensity = 0.5;
        exitSignMat.emissiveIntensity = 1.6;
        exitLight.color.setHex(0x36ee88);
      } else {
        exitDoorMat.color.setHex(0x3a2422);
        exitDoorMat.emissive.setHex(0x6e1812);
        exitDoorMat.emissiveIntensity = 0.25;
        exitSignMat.emissiveIntensity = 0.35;
        exitLight.color.setHex(0xd93a2e);
      }
    },
    reset: () => {
      breakerLever.rotation.z = 0.7;
      breakerPilotMat.color.setHex(0xcc2218);
      breakerPilotMat.emissive.setHex(0xff2818);
      breakerLight.color.setHex(0xff3020);
      lockerDoorPivot.rotation.y = 0;
    },
    dispose: () => {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();
    },
  };
}
