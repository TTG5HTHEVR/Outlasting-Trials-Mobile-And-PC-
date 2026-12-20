import * as THREE from 'three';
import { TextureLibrary } from './textures';

export interface BreakerHandle {
  group: THREE.Group;
  leverPivot: THREE.Group;
  pilotMat: THREE.MeshStandardMaterial;
  id: string;
  activated: boolean;
  progress: number; // 0..1 lever animation
  worldPos: THREE.Vector3;
}

export interface LockerHandle {
  group: THREE.Group;
  doorPivot: THREE.Group;
  id: string;
  openAmount: number; // 0..1
  insidePos: THREE.Vector3;
  exitPos: THREE.Vector3;
  lookYaw: number;
  worldPos: THREE.Vector3;
}

export interface ExitDoorHandle {
  group: THREE.Group;
  statusMats: THREE.MeshStandardMaterial[];
  leftDoor: THREE.Group;
  rightDoor: THREE.Group;
  signMat: THREE.MeshStandardMaterial;
  worldPos: THREE.Vector3;
  unlocked: boolean;
  openProgress: number;
}

export interface SharedMaterials {
  metalRust: THREE.MeshStandardMaterial;
  metalDark: THREE.MeshStandardMaterial;
  metalStainless: THREE.MeshStandardMaterial;
  woodDirty: THREE.MeshStandardMaterial;
  mattress: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  glassFoggy: THREE.MeshPhysicalMaterial;
  bloodDark: THREE.MeshStandardMaterial;
  paper: THREE.MeshStandardMaterial;
}

export function createSharedPropMaterials(tex: TextureLibrary): SharedMaterials {
  return {
    metalRust: new THREE.MeshStandardMaterial({
      map: tex.metalRust.map,
      normalMap: tex.metalRust.normalMap,
      roughnessMap: tex.metalRust.roughnessMap,
      metalness: 0.72,
      roughness: 0.78,
    }),
    metalDark: new THREE.MeshStandardMaterial({
      color: 0x222625,
      roughnessMap: tex.metalRust.roughnessMap,
      metalness: 0.8,
      roughness: 0.52,
    }),
    metalStainless: new THREE.MeshStandardMaterial({
      map: tex.metalStainless.map,
      normalMap: tex.metalStainless.normalMap,
      roughnessMap: tex.metalStainless.roughnessMap,
      metalness: 0.88,
      roughness: 0.34,
    }),
    woodDirty: new THREE.MeshStandardMaterial({
      map: tex.woodDirty.map,
      normalMap: tex.woodDirty.normalMap,
      roughnessMap: tex.woodDirty.roughnessMap,
      metalness: 0.05,
      roughness: 0.82,
    }),
    mattress: new THREE.MeshStandardMaterial({
      map: tex.fabricMattress.map,
      normalMap: tex.fabricMattress.normalMap,
      roughnessMap: tex.fabricMattress.roughnessMap,
      metalness: 0,
      roughness: 0.92,
    }),
    rubber: new THREE.MeshStandardMaterial({
      color: 0x161717,
      roughness: 0.88,
      metalness: 0.05,
    }),
    glassFoggy: new THREE.MeshPhysicalMaterial({
      color: 0xc2d4cf,
      roughness: 0.22,
      metalness: 0.05,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
    bloodDark: new THREE.MeshStandardMaterial({
      color: 0x3b110d,
      roughness: 0.25,
      metalness: 0.08,
    }),
    paper: new THREE.MeshStandardMaterial({
      color: 0xd0c6ad,
      roughness: 0.94,
      metalness: 0.0,
    }),
  };
}

/**
 * Composite Hospital Gurney (12+ parts, grounded at y = 0)
 */
export function buildGurney(mats: SharedMaterials, draped = true): THREE.Group {
  const g = new THREE.Group();

  // 4 caster wheels + forks
  const wheelGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.032, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const legGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.68, 8);
  const legCoords: Array<[number, number]> = [
    [-0.32, -0.82],
    [0.32, -0.82],
    [-0.32, 0.82],
    [0.32, 0.82],
  ];
  for (const [lx, lz] of legCoords) {
    const wheel = new THREE.Mesh(wheelGeo, mats.rubber);
    wheel.position.set(lx, 0.065, lz);
    wheel.castShadow = true;
    g.add(wheel);

    const leg = new THREE.Mesh(legGeo, mats.metalStainless);
    leg.position.set(lx, 0.44, lz);
    leg.castShadow = true;
    g.add(leg);
  }

  // Lower cross brace & tray
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.03, 1.56), mats.metalRust);
  tray.position.set(0, 0.26, 0);
  tray.receiveShadow = true;
  g.add(tray);

  // Upper deck frame
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 1.92), mats.metalStainless);
  deck.position.set(0, 0.78, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);

  // Stained mattress
  const matt = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.11, 1.84), mats.mattress);
  matt.position.set(0, 0.86, 0);
  matt.castShadow = true;
  matt.receiveShadow = true;
  g.add(matt);

  // Pillow
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.34), mats.mattress);
  pillow.position.set(0, 0.94, -0.68);
  pillow.rotation.x = 0.12;
  g.add(pillow);

  // Side guard rails
  const railGeo = new THREE.CylinderGeometry(0.015, 0.015, 1.26, 8);
  railGeo.rotateX(Math.PI / 2);
  for (const sx of [-0.39, 0.39]) {
    const railTop = new THREE.Mesh(railGeo, mats.metalStainless);
    railTop.position.set(sx, 1.06, 0.05);
    g.add(railTop);
    for (const sz of [-0.45, 0.55]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 6), mats.metalStainless);
      post.position.set(sx, 0.92, sz);
      g.add(post);
    }
  }

  // Draped soiled cloth sheet suggesting something beneath
  if (draped) {
    const lump = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.85, 6, 10), mats.mattress);
    lump.rotation.x = Math.PI / 2;
    lump.scale.set(1.15, 1.0, 0.68);
    lump.position.set(0.02, 0.97, 0.12);
    lump.castShadow = true;
    g.add(lump);
  }

  return g;
}

/**
 * Composite Vintage Hospital Wheelchair (spoked wheels, handles, footrests)
 */
export function buildWheelchair(mats: SharedMaterials): THREE.Group {
  const g = new THREE.Group();

  // Rear spoked wheels
  const rimGeo = new THREE.TorusGeometry(0.32, 0.022, 8, 20);
  rimGeo.rotateY(Math.PI / 2);
  const spokeGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.62, 6);
  for (const sx of [-0.32, 0.32]) {
    const rim = new THREE.Mesh(rimGeo, mats.rubber);
    rim.position.set(sx, 0.34, -0.05);
    rim.castShadow = true;
    g.add(rim);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 10), mats.metalStainless);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(sx, 0.34, -0.05);
    g.add(hub);

    for (let s = 0; s < 4; s++) {
      const sp = new THREE.Mesh(spokeGeo, mats.metalStainless);
      sp.position.set(sx, 0.34, -0.05);
      sp.rotation.x = (s * Math.PI) / 4;
      g.add(sp);
    }

    // Front small caster
    const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 12), mats.rubber);
    caster.rotation.z = Math.PI / 2;
    caster.position.set(sx * 0.78, 0.09, 0.36);
    g.add(caster);

    // Side frame upright & push handle
    const upright = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.94, 8), mats.metalStainless);
    upright.position.set(sx * 0.85, 0.62, -0.22);
    g.add(upright);

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 8), mats.rubber);
    handle.rotation.x = Math.PI / 2;
    handle.position.set(sx * 0.85, 1.07, -0.3);
    g.add(handle);
  }

  // Seat & backrest canvas
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.04, 0.48), mats.rubber);
  seat.position.set(0, 0.52, 0.08);
  seat.castShadow = true;
  g.add(seat);

  const back = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.5, 0.035), mats.rubber);
  back.position.set(0, 0.8, -0.2);
  back.rotation.x = -0.1;
  back.castShadow = true;
  g.add(back);

  // Footrest plate
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.16), mats.metalRust);
  foot.position.set(0, 0.14, 0.44);
  g.add(foot);

  return g;
}

/**
 * Interactive Steel Locker (player can climb inside & peek through slats)
 */
export function buildInteractiveLocker(
  mats: SharedMaterials,
  x: number,
  z: number,
  rotY: number,
  id: string,
): LockerHandle {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const w = 0.84;
  const h = 2.15;
  const d = 0.68;
  const thick = 0.04;

  // Back, left, right, top, bottom panels forming a genuine hollow interior
  const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, thick), mats.metalRust);
  back.position.set(0, h / 2, -d / 2 + thick / 2);
  back.receiveShadow = true;
  back.castShadow = true;
  group.add(back);

  const left = new THREE.Mesh(new THREE.BoxGeometry(thick, h, d), mats.metalRust);
  left.position.set(-w / 2 + thick / 2, h / 2, 0);
  left.castShadow = true;
  group.add(left);

  const right = new THREE.Mesh(new THREE.BoxGeometry(thick, h, d), mats.metalRust);
  right.position.set(w / 2 - thick / 2, h / 2, 0);
  right.castShadow = true;
  group.add(right);

  const top = new THREE.Mesh(new THREE.BoxGeometry(w, thick, d), mats.metalRust);
  top.position.set(0, h - thick / 2, 0);
  group.add(top);

  const bottom = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), mats.metalDark);
  bottom.position.set(0, 0.04, 0);
  group.add(bottom);

  // Sloped dust cap
  const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.04, d + 0.02), mats.metalDark);
  cap.position.set(0, h + 0.03, 0);
  cap.rotation.x = 0.08;
  group.add(cap);

  // Hinged slatted front door pivoted on left edge
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-w / 2 + 0.03, 0, d / 2 - 0.02);

  // Solid lower & upper door frame + vertical slats allowing eerie peeks from inside!
  const doorH = h - 0.14;
  const lower = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.92, 0.035), mats.metalRust);
  lower.position.set((w - 0.06) / 2, 0.52, 0);
  lower.castShadow = true;
  doorPivot.add(lower);

  const upper = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.34, 0.035), mats.metalRust);
  upper.position.set((w - 0.06) / 2, doorH - 0.11, 0);
  upper.castShadow = true;
  doorPivot.add(upper);

  const stileL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.78, 0.035), mats.metalRust);
  stileL.position.set(0.055, 1.37, 0);
  doorPivot.add(stileL);

  const stileR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.78, 0.035), mats.metalRust);
  stileR.position.set(w - 0.115, 1.37, 0);
  doorPivot.add(stileR);

  // Horizontal louvered slats across eye-level window so player sees corridor bars when hiding
  for (let i = 0; i < 6; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(w - 0.28, 0.028, 0.04), mats.metalDark);
    slat.position.set((w - 0.06) / 2, 1.06 + i * 0.115, 0);
    slat.rotation.x = 0.28;
    doorPivot.add(slat);
  }

  // Handle
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.18, 0.06), mats.metalStainless);
  handle.position.set(w - 0.15, 1.15, 0.04);
  doorPivot.add(handle);

  group.add(doorPivot);

  const forward = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
  const insidePos = new THREE.Vector3(x, 0, z).addScaledVector(forward, 0.04);
  const exitPos = new THREE.Vector3(x, 0, z).addScaledVector(forward, 0.96);

  return {
    group,
    doorPivot,
    id,
    openAmount: 0,
    insidePos,
    exitPos,
    lookYaw: rotY,
    worldPos: new THREE.Vector3(x, 1.2, z),
  };
}

/**
 * Interactive Auxiliary Power Breaker Panel (objective!)
 */
export function buildBreakerPanel(
  mats: SharedMaterials,
  tex: TextureLibrary,
  x: number,
  z: number,
  rotY: number,
  id: string,
): BreakerHandle {
  const group = new THREE.Group();
  group.position.set(x, 1.38, z);
  group.rotation.y = rotY;

  // Heavy steel box
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.78, 0.22), mats.metalRust);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Front decal plate
  const decalMat = new THREE.MeshStandardMaterial({
    map: tex.breakerDecal,
    roughness: 0.6,
    metalness: 0.4,
  });
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.56), decalMat);
  decal.position.set(0, 0.02, 0.114);
  group.add(decal);

  // Conduit pipes climbing up into ceiling
  const pipeGeo = new THREE.CylinderGeometry(0.032, 0.032, 1.85, 8);
  for (const px of [-0.14, 0.14]) {
    const pipe = new THREE.Mesh(pipeGeo, mats.metalDark);
    pipe.position.set(px, 1.28, -0.02);
    group.add(pipe);
  }

  // Animated heavy throw lever on right side
  const leverPivot = new THREE.Group();
  leverPivot.position.set(0.31, -0.05, 0.04);
  leverPivot.rotation.x = 0.85; // Starts down (OFF)

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.26), mats.metalStainless);
  arm.position.set(0, 0, 0.13);
  leverPivot.add(arm);

  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.14, 8),
    new THREE.MeshStandardMaterial({ color: 0x9b2219, roughness: 0.5, metalness: 0.1 }),
  );
  grip.rotation.z = Math.PI / 2;
  grip.position.set(0, 0, 0.26);
  leverPivot.add(grip);

  group.add(leverPivot);

  // Diegetic status indicator bulb (red when offline -> green when thrown)
  const pilotMat = new THREE.MeshStandardMaterial({
    color: 0xcc2218,
    emissive: 0xff2818,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.04, 12), mats.metalDark);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, 0.31, 0.11);
  group.add(bezel);

  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 12), pilotMat);
  bulb.position.set(0, 0.31, 0.13);
  group.add(bulb);

  // Subtle local glow so breakers read clearly in the gloom
  const pilotLight = new THREE.PointLight(0xff3020, 1.3, 5.5, 2);
  pilotLight.position.set(0, 0.31, 0.38);
  pilotLight.name = 'pilotLight';
  group.add(pilotLight);

  return {
    group,
    leverPivot,
    pilotMat,
    id,
    activated: false,
    progress: 0,
    worldPos: new THREE.Vector3(x, 1.38, z),
  };
}

/**
 * Heavy Locked Double Fire Exit Door + Overhead Illuminated EXIT Sign + 3-Light Junction Box
 */
export function buildFireExitDoor(
  mats: SharedMaterials,
  tex: TextureLibrary,
  x: number,
  z: number,
): ExitDoorHandle {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = Math.PI; // Faces north into corridor

  // Heavy steel doorframe
  const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.65, 0.32), mats.metalDark);
  frameL.position.set(-1.32, 1.325, 0);
  group.add(frameL);

  const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.65, 0.32), mats.metalDark);
  frameR.position.set(1.32, 1.325, 0);
  group.add(frameR);

  const header = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.22, 0.32), mats.metalDark);
  header.position.set(0, 2.55, 0);
  group.add(header);

  const buildLeaf = (dir: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(dir * 1.22, 0, 0);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.42, 0.09), mats.metalRust);
    leaf.position.set(-dir * 0.59, 1.21, 0);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    pivot.add(leaf);

    // Wired observation window
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.58), mats.glassFoggy);
    win.position.set(-dir * 0.42, 1.66, 0.052);
    pivot.add(win);

    // Crash push bar
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.09), mats.metalStainless);
    bar.position.set(-dir * 0.58, 1.02, 0.085);
    pivot.add(bar);

    return pivot;
  };

  const leftDoor = buildLeaf(-1);
  const rightDoor = buildLeaf(1);
  group.add(leftDoor);
  group.add(rightDoor);

  // Illuminated overhead EXIT sign
  const signBox = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.34, 0.14), mats.metalDark);
  signBox.position.set(0, 2.86, 0.12);
  group.add(signBox);

  const signMat = new THREE.MeshStandardMaterial({
    map: tex.exitSign,
    emissive: 0xff3b29,
    emissiveMap: tex.exitSign,
    emissiveIntensity: 1.8,
    roughness: 0.3,
  });
  const signFace = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.28), signMat);
  signFace.position.set(0, 2.86, 0.195);
  group.add(signFace);

  // Diegetic 3-breaker interlock panel next to doors
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.64, 0.12), mats.metalDark);
  panel.position.set(1.62, 1.48, 0.12);
  group.add(panel);

  const statusMats: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.MeshStandardMaterial({
      color: 0xcc2218,
      emissive: 0xff2818,
      emissiveIntensity: 2.0,
      roughness: 0.25,
    });
    statusMats.push(m);
    const indicator = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), m);
    indicator.position.set(1.62, 1.66 - i * 0.18, 0.19);
    group.add(indicator);
  }

  return {
    group,
    statusMats,
    leftDoor,
    rightDoor,
    signMat,
    worldPos: new THREE.Vector3(x, 1.4, z),
    unlocked: false,
    openProgress: 0,
  };
}

/**
 * Reception Security Desk + Glowing CRT Monitor
 */
export function buildSecurityDesk(
  mats: SharedMaterials,
  tex: TextureLibrary,
  x: number,
  z: number,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const top = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 0.92), mats.woodDirty);
  top.position.set(0, 0.78, 0);
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  const bodyL = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.76, 0.84), mats.woodDirty);
  bodyL.position.set(-0.82, 0.38, 0);
  bodyL.castShadow = true;
  g.add(bodyL);

  const bodyR = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.76, 0.84), mats.woodDirty);
  bodyR.position.set(0.82, 0.38, 0);
  bodyR.castShadow = true;
  g.add(bodyR);

  const modesty = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.6, 0.05), mats.woodDirty);
  modesty.position.set(0, 0.44, -0.34);
  g.add(modesty);

  // Vintage CRT monitor
  const crtShell = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.42), mats.metalDark);
  crtShell.position.set(0.62, 1.01, -0.14);
  crtShell.rotation.y = -0.32;
  crtShell.castShadow = true;
  g.add(crtShell);

  const screenMat = new THREE.MeshStandardMaterial({
    map: tex.crtScreen,
    emissive: 0x3bc878,
    emissiveMap: tex.crtScreen,
    emissiveIntensity: 1.4,
    roughness: 0.15,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.28), screenMat);
  screen.position.set(0, 0.02, 0.214);
  crtShell.add(screen);

  // Soft green phosphor bounce light on desk surface
  const crtLight = new THREE.PointLight(0x3ec87a, 1.15, 4.5, 2);
  crtLight.position.set(0.55, 1.12, 0.28);
  g.add(crtLight);

  return g;
}

/**
 * Industrial Boiler Tank with Flanged Pipes & Pressure Gauge
 */
export function buildBoilerAssembly(mats: SharedMaterials, x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  // Concrete plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.2, 2.2), mats.metalDark);
  plinth.position.set(0, 0.1, 0);
  g.add(plinth);

  // Massive riveted tank
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 2.45, 20), mats.metalRust);
  tank.position.set(0, 1.4, 0);
  tank.castShadow = true;
  tank.receiveShadow = true;
  g.add(tank);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.88, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mats.metalRust);
  dome.position.set(0, 2.62, 0);
  g.add(dome);

  // Banded steel straps
  for (const ry of [0.7, 1.4, 2.1]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.032, 6, 24), mats.metalDark);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, ry, 0);
    g.add(band);
  }

  // Red hand valve wheel
  const valveWheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.025, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0x7c201a, roughness: 0.65, metalness: 0.4 }),
  );
  valveWheel.position.set(0.96, 1.38, 0.15);
  valveWheel.rotation.y = Math.PI / 2;
  g.add(valveWheel);

  // Vertical exhaust pipe rising to ceiling
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.4, 12), mats.metalDark);
  stack.position.set(-0.35, 3.0, -0.2);
  g.add(stack);

  return g;
}

/**
 * Cold Storage Morgue Stainless Locker Bank
 */
export function buildMorgueBank(mats: SharedMaterials, x: number, z: number, rotY: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.35, 1.2), mats.metalDark);
  cabinet.position.set(0, 1.175, 0);
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;
  g.add(cabinet);

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.64, 0.06), mats.metalStainless);
      door.position.set(-0.88 + col * 0.88, 0.48 + row * 0.72, 0.61);
      g.add(door);

      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.06), mats.metalDark);
      latch.position.set(-0.88 + col * 0.88 + 0.22, 0.48 + row * 0.72, 0.65);
      g.add(latch);
    }
  }
  return g;
}

/**
 * IV Stand & Exam Cart
 */
export function buildIvStand(mats: SharedMaterials, x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.28, 0.14, 5), mats.metalStainless);
  base.position.y = 0.07;
  g.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 1.95, 8), mats.metalStainless);
  pole.position.y = 1.04;
  pole.castShadow = true;
  g.add(pole);

  const hook = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.02), mats.metalStainless);
  hook.position.y = 1.96;
  g.add(hook);

  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.22, 0.045), mats.glassFoggy);
  bag.position.set(0.12, 1.8, 0);
  g.add(bag);

  return g;
}

export function buildMedicalCart(mats: SharedMaterials, x: number, z: number, rotY: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  for (const [lx, lz] of [
    [-0.32, -0.22],
    [0.32, -0.22],
    [-0.32, 0.22],
    [0.32, 0.22],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.78, 8), mats.metalStainless);
    leg.position.set(lx, 0.39, lz);
    g.add(leg);
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.03, 0.52), mats.metalStainless);
  top.position.y = 0.78;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  const low = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.03, 0.52), mats.metalStainless);
  low.position.y = 0.24;
  g.add(low);

  return g;
}

/**
 * Overhead fluorescent fixture housing with twin tubes
 */
export function buildFluorescentFixture(
  mats: SharedMaterials,
  color: number,
  rotY = 0,
): { group: THREE.Group; tubeMat: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  g.rotation.y = rotY;

  const trough = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.09, 0.32), mats.metalDark);
  trough.position.y = -0.045;
  g.add(trough);

  const tubeMat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const tubeGeo = new THREE.CylinderGeometry(0.024, 0.024, 1.38, 8);
  tubeGeo.rotateZ(Math.PI / 2);
  for (const tz of [-0.075, 0.075]) {
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    tube.position.set(0, -0.095, tz);
    g.add(tube);
  }

  return { group: g, tubeMat };
}

/**
 * Interactive Battery Pickup (D-Cell / Lantern Pack)
 */
export function buildBatteryPickup(mats: SharedMaterials, x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, 0.13, 12),
    new THREE.MeshStandardMaterial({
      color: 0xd19c26,
      metalness: 0.45,
      roughness: 0.35,
      emissive: 0x3b2805,
      emissiveIntensity: 0.6,
    }),
  );
  body.rotation.z = Math.PI / 2;
  body.castShadow = true;
  g.add(body);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.032, 12), mats.metalDark);
  cap.rotation.z = Math.PI / 2;
  cap.position.x = -0.055;
  g.add(cap);

  const nub = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 10), mats.metalStainless);
  nub.rotation.z = Math.PI / 2;
  nub.position.x = 0.072;
  g.add(nub);

  return g;
}

/**
 * Interactive Archival Hospital Note Sheet
 */
export function buildNotePickup(mats: SharedMaterials, x: number, y: number, z: number, rotY: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y + 0.015, z);
  g.rotation.y = rotY;
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.008, 0.34), mats.paper);
  sheet.castShadow = false;
  sheet.receiveShadow = true;
  g.add(sheet);

  // Subtle folded second sheet
  const sheet2 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.006, 0.31), mats.paper);
  sheet2.position.set(0.02, 0.006, -0.01);
  sheet2.rotation.y = -0.14;
  g.add(sheet2);

  return g;
}
