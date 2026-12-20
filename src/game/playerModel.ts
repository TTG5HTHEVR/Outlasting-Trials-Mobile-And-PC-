import * as THREE from 'three';
import { DEFAULT_CUSTOMIZATION, PlayerCustomization } from './types';
import {
  buildAnatomicalHand,
  buildAnatomicalTorsoGeometry,
  buildCombatBoot,
  buildHoodedEye,
  buildLayeredHair,
  buildOrganicLimbGeometry,
  buildSculptedEar,
  buildSculptedHeadGeometry,
  createGarmentTextures,
  createHumanDetailTextures,
  GarmentTextureSet,
} from './humanAnatomy';

export interface PlayerModelRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  flashlightProp: THREE.Group;
  applyCustomization: (c: PlayerCustomization) => void;
  setFirstPersonMode: (fp: boolean) => void;
  updateAnimation: (
    dt: number,
    time: number,
    moveSpeed: number,
    crouching: boolean,
    flashlightOn: boolean,
    showcase: boolean,
  ) => void;
  dispose: () => void;
}

function getGloveMaterialProps(gloves: PlayerCustomization['gloves'], skinHex: string): {
  color: THREE.Color;
  roughness: number;
  metalness: number;
} {
  switch (gloves) {
    case 'rubber':
      return { color: new THREE.Color(0x7aa4a8), roughness: 0.24, metalness: 0.04 };
    case 'leather':
      return { color: new THREE.Color(0x28201b), roughness: 0.46, metalness: 0.1 };
    case 'wraps':
      return { color: new THREE.Color(0xbfb6a0), roughness: 0.94, metalness: 0.0 };
    case 'bare':
    default:
      return { color: new THREE.Color(skinHex), roughness: 0.56, metalness: 0.02 };
  }
}

/**
 * True-proportion 1.80m human player rig ("Reagent") with Outlast Trials–inspired customization.
 * Classical 1:7.9 head-to-body ratio, seamlessly merged pelvis/torso/trapezius/shoulders,
 * recessed glossy eyes, tucked ears, close-cropped contoured hair, clean sleeve/pants fabrics
 * (stencils & pocket on chest only), tightly fitted tactical rigs/headgear, and grounded boots.
 */
export function createPlayerModelRig(): PlayerModelRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const detailTex = createHumanDetailTextures();
  let garmentTex: GarmentTextureSet = createGarmentTextures(
    DEFAULT_CUSTOMIZATION.outfit,
    DEFAULT_CUSTOMIZATION.accentColor,
  );
  let lastOutfit = DEFAULT_CUSTOMIZATION.outfit;
  let lastAccent = DEFAULT_CUSTOMIZATION.accentColor;

  // Seamless PBR skin materials
  const faceMat = new THREE.MeshPhysicalMaterial({
    map: detailTex.playerFaceMap,
    normalMap: detailTex.playerFaceNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: detailTex.playerFaceRoughness,
    roughness: 0.85,
    metalness: 0.0,
    sheen: 0.34,
    sheenColor: new THREE.Color(0xe6aa8f),
    sheenRoughness: 0.68,
  });

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: DEFAULT_CUSTOMIZATION.skinTone,
    normalMap: detailTex.skinMicroNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.58,
    metalness: 0.0,
    sheen: 0.32,
    sheenColor: new THREE.Color(0xe8af94),
    sheenRoughness: 0.7,
  });

  // Torso uses stenciled/pocketed shirt map; sleeves & pants use clean plain cloth map!
  const torsoMat = new THREE.MeshPhysicalMaterial({
    map: garmentTex.torsoMap,
    normalMap: garmentTex.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: garmentTex.roughnessMap,
    roughness: 0.92,
    metalness: 0.02,
    sheen: 0.36,
    sheenRoughness: 0.88,
  });

  const sleeveMat = new THREE.MeshPhysicalMaterial({
    map: garmentTex.plainMap,
    normalMap: garmentTex.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: garmentTex.roughnessMap,
    roughness: 0.92,
    metalness: 0.02,
    sheen: 0.34,
    sheenRoughness: 0.88,
  });

  const trimMat = new THREE.MeshPhysicalMaterial({
    color: 0x2c3c38,
    roughnessMap: detailTex.clothRoughness,
    roughness: 0.86,
    metalness: 0.04,
  });

  const pantsMat = new THREE.MeshPhysicalMaterial({
    color: 0x354742,
    normalMap: garmentTex.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: detailTex.clothRoughness,
    roughness: 0.92,
    metalness: 0.02,
    sheen: 0.28,
  });

  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x28201b,
    roughness: 0.46,
    metalness: 0.1,
  });

  const nailMat = new THREE.MeshStandardMaterial({ color: 0xc2aa96, roughness: 0.36 });
  const rigMat = new THREE.MeshStandardMaterial({ color: 0x212324, roughness: 0.58, metalness: 0.32 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x191b1c, roughness: 0.72, metalness: 0.08 });
  const accentMat = new THREE.MeshStandardMaterial({ color: DEFAULT_CUSTOMIZATION.accentColor, roughness: 0.5, metalness: 0.18 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x676e6c, roughness: 0.28, metalness: 0.85 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1c1713, roughness: 0.56, metalness: 0.08 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x101010, roughness: 0.92, metalness: 0.04 });
  const laceMat = new THREE.MeshStandardMaterial({ color: 0x453c34, roughness: 0.9 });

  const eyeMat = new THREE.MeshPhysicalMaterial({
    map: detailTex.eyePlayer,
    roughness: 0.04,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
  });

  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d1f16,
    emissive: 0x2fc96e,
    emissiveIntensity: 1.3,
    roughness: 0.06,
    metalness: 0.55,
    clearcoat: 1.0,
  });

  const opticGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x151e21,
    roughness: 0.05,
    metalness: 0.65,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
  });

  const bandageMat = new THREE.MeshStandardMaterial({
    color: 0xbcb39f,
    roughnessMap: detailTex.clothRoughness,
    roughness: 0.94,
  });

  // Grounding contact shadow disc
  const shadowCv = document.createElement('canvas');
  shadowCv.width = 128;
  shadowCv.height = 128;
  const scCtx = shadowCv.getContext('2d')!;
  const scGrad = scCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  scGrad.addColorStop(0, 'rgba(0,0,0,0.68)');
  scGrad.addColorStop(1, 'rgba(0,0,0,0)');
  scCtx.fillStyle = scGrad;
  scCtx.fillRect(0, 0, 128, 128);
  const contactShadowTex = new THREE.CanvasTexture(shadowCv);
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.9),
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.014;
  root.add(contactShadow);

  // 1. Sculpted Pelvis joining torso seamlessly into thighs (eliminates "floating leg sticks"!)
  const pelvisGeo = new THREE.SphereGeometry(0.168, 22, 16);
  pelvisGeo.scale(1.04, 0.72, 0.68);
  const pelvis = new THREE.Mesh(pelvisGeo, pantsMat);
  pelvis.position.set(0, 0.87, 0);
  pelvis.castShadow = true;
  bodyGroup.add(pelvis);

  // 2. Athletic Human Torso (y = 0.88 to 1.48)
  const torsoGeo = buildAnatomicalTorsoGeometry(false);
  const torso = new THREE.Mesh(torsoGeo, torsoMat);
  torso.position.set(0, 0.88, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Neat shirt collar framing neck base
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.018, 10, 24), trimMat);
  collar.rotation.x = Math.PI / 2 + 0.14;
  collar.position.set(0, 1.466, 0.002);
  bodyGroup.add(collar);

  // Fitted utility belt + buckle sitting flush on waist
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.021, 10, 28), rubberMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.09, 0.68, 1.0);
  belt.position.set(0, 0.915, 0);
  bodyGroup.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.044, 0.018), metalMat);
  buckle.position.set(0, 0.915, 0.116);
  bodyGroup.add(buckle);

  // 3. Fitted Outlast Trials Chest Rigs (NO floating blobs or squished spheres!)
  const rigLight = new THREE.Group();
  for (const sx of [-0.095, 0.095]) {
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 0.92, 0.11),
      new THREE.Vector3(sx * 1.12, 1.24, 0.132),
      new THREE.Vector3(sx * 0.95, 1.455, 0.02),
      new THREE.Vector3(sx * 1.08, 1.22, -0.125),
      new THREE.Vector3(sx, 0.92, -0.105),
    ]);
    const strap = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 24, 0.012, 6, false), rigMat);
    rigLight.add(strap);
  }
  const chestBand = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.013, 8, 28), accentMat);
  chestBand.rotation.x = Math.PI / 2;
  chestBand.scale.set(1.12, 0.72, 1.0);
  chestBand.position.set(0, 1.18, 0);
  rigLight.add(chestBand);
  bodyGroup.add(rigLight);

  // ESOP-style Chest & Rear Battery Pack Rig
  const rigBattery = new THREE.Group();
  for (const sx of [-0.088, 0.088]) {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.19, 16), metalMat);
    cyl.position.set(sx, 1.215, 0.146);
    rigBattery.add(cyl);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.026, 16), accentMat);
    cap.position.set(sx, 1.31, 0.146);
    rigBattery.add(cap);
    const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.022, 16), rubberMat);
    botCap.position.set(sx, 1.12, 0.146);
    rigBattery.add(botCap);

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 1.32, 0.142),
      new THREE.Vector3(sx * 1.18, 1.485, 0.02),
      new THREE.Vector3(sx, 1.33, -0.155),
    ]);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.009, 7, false), rubberMat);
    rigBattery.add(cable);
  }
  const coreBox = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.048), rigMat);
  coreBox.position.set(0, 1.22, 0.146);
  rigBattery.add(coreBox);
  const gaugeRing = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 8, 16), metalMat);
  gaugeRing.position.set(0, 1.22, 0.172);
  rigBattery.add(gaugeRing);
  const coreLed = new THREE.Mesh(new THREE.CircleGeometry(0.018, 14), lensMat);
  coreLed.position.set(0, 1.22, 0.173);
  rigBattery.add(coreLed);

  const backPack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.088), rigMat);
  backPack.position.set(0, 1.21, -0.158);
  rigBattery.add(backPack);
  const backAccent = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.018), accentMat);
  backAccent.position.set(0, 1.29, -0.205);
  rigBattery.add(backAccent);
  bodyGroup.add(rigBattery);

  // Heavy flat-paneled tactical plate carrier (realistic, zero pufferfish spheres!)
  const rigHeavy = new THREE.Group();
  const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.29, 0.042), rigMat);
  frontPanel.position.set(0, 1.24, 0.13);
  rigHeavy.add(frontPanel);
  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.29, 0.042), rigMat);
  backPanel.position.set(0, 1.24, -0.125);
  rigHeavy.add(backPanel);
  for (const sx of [-0.145, 0.145]) {
    const cummer = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.18, 0.23), rigMat);
    cummer.position.set(sx, 1.16, 0.002);
    rigHeavy.add(cummer);
  }
  for (const sx of [-0.075, 0, 0.075]) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.105, 0.036), accentMat);
    pouch.position.set(sx, 1.12, 0.156);
    rigHeavy.add(pouch);
  }
  for (const sx of [-0.115, 0.115]) {
    const shoulderTab = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.028, 0.24), accentMat);
    shoulderTab.position.set(sx, 1.435, 0.004);
    rigHeavy.add(shoulderTab);
  }
  bodyGroup.add(rigHeavy);

  // 4. True-Proportion Sculpted Adult Head (y=1.65m center, ~0.224m tall × 0.156m wide!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.545, 0);
  bodyGroup.add(headGroup);

  const neckGeo = buildOrganicLimbGeometry(
    [
      [0.062, -0.09],
      [0.053, -0.02],
      [0.054, 0.055],
    ],
    16,
    0.95,
    1.0,
  );
  const neck = new THREE.Mesh(neckGeo, skinMat);
  headGroup.add(neck);

  const headGeo = buildSculptedHeadGeometry(false);
  const head = new THREE.Mesh(headGeo, faceMat);
  head.position.set(0, 0.108, 0.004);
  head.castShadow = true;
  headGroup.add(head);

  // Flush tucked ears aligned to natural adult head width (0.078m radius X)
  for (const sx of [-1, 1]) {
    const ear = buildSculptedEar(skinMat, sx as -1 | 1);
    ear.position.set(sx * 0.076, 0.102, -0.008);
    headGroup.add(ear);
  }

  // Natural recessed glossy human eyes (never bulging past brow/nose!)
  const eyelids: THREE.Mesh[] = [];
  for (const sx of [-0.029, 0.029]) {
    const eye = buildHoodedEye(eyeMat, skinMat, 0.0112, false);
    eye.group.position.set(sx, 0.114, 0.079);
    headGroup.add(eye.group);
    eyelids.push(eye.upperLid);
  }

  // Close-cropped natural sculpted human hair hugging the skull cleanly
  const hairGroup = buildLayeredHair(detailTex.hairTexture, detailTex.hairAlpha, 0x2a2119, false);
  hairGroup.position.set(0, 0.112, 0.001);
  headGroup.add(hairGroup);

  // Headgear tightly fitted to true-scale 0.156m-wide head!
  const hgNvg = new THREE.Group();
  const nvgStrap = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.01, 8, 28), rubberMat);
  nvgStrap.rotation.x = Math.PI / 2;
  nvgStrap.scale.set(0.92, 1.15, 1.0);
  nvgStrap.position.set(0, 0.145, 0.0);
  hgNvg.add(nvgStrap);
  const nvgTopStrap = new THREE.Mesh(new THREE.TorusGeometry(0.089, 0.009, 6, 20, Math.PI), rubberMat);
  nvgTopStrap.scale.set(0.9, 1.15, 1.0);
  nvgTopStrap.position.set(0, 0.146, 0.0);
  hgNvg.add(nvgTopStrap);
  const nvgMount = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.052, 0.04), metalMat);
  nvgMount.position.set(0, 0.132, 0.098);
  hgNvg.add(nvgMount);
  for (const sx of [-0.03, 0.03]) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.019, 0.078, 16), rigMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(sx, 0.116, 0.125);
    hgNvg.add(tube);
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0038, 8, 16), metalMat);
    bezel.position.set(sx, 0.116, 0.164);
    hgNvg.add(bezel);
    const optic = new THREE.Mesh(new THREE.CircleGeometry(0.017, 14), lensMat);
    optic.position.set(sx, 0.116, 0.165);
    hgNvg.add(optic);
  }
  const nvgAccent = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.016, 0.026), accentMat);
  nvgAccent.position.set(0, 0.162, 0.1);
  hgNvg.add(nvgAccent);
  headGroup.add(hgNvg);

  // Industrial Gas Mask fitted cleanly over nose/jaw
  const hgGas = new THREE.Group();
  const maskShell = new THREE.Mesh(new THREE.SphereGeometry(0.094, 22, 16), rubberMat);
  maskShell.scale.set(0.88, 1.08, 0.94);
  maskShell.position.set(0, 0.092, 0.026);
  hgGas.add(maskShell);
  for (const sx of [-0.032, 0.032]) {
    const eyeRing = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.022, 16), metalMat);
    eyeRing.rotation.x = Math.PI / 2;
    eyeRing.position.set(sx, 0.118, 0.098);
    hgGas.add(eyeRing);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.019, 14), opticGlassMat);
    glass.position.set(sx, 0.118, 0.11);
    hgGas.add(glass);
  }
  const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.062, 16), accentMat);
  canister.rotation.x = Math.PI / 2.25;
  canister.position.set(0, 0.048, 0.118);
  hgGas.add(canister);
  headGroup.add(hgGas);

  // Curved Welder Face Shield
  const hgWelder = new THREE.Group();
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.106, 0.094, 0.195, 20, 1, false, -0.95, 1.9), metalMat);
  shield.position.set(0, 0.108, 0.014);
  hgWelder.add(shield);
  const visorSlot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 0.02), opticGlassMat);
  visorSlot.position.set(0, 0.122, 0.114);
  hgWelder.add(visorSlot);
  const wBand = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.012, 8, 22), accentMat);
  wBand.rotation.x = Math.PI / 2;
  wBand.scale.set(0.92, 1.15, 1.0);
  wBand.position.set(0, 0.165, 0.0);
  hgWelder.add(wBand);
  headGroup.add(hgWelder);

  // Tight Surgical Gauze Head Bandages
  const hgBand = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.089, 0.016, 8, 24), bandageMat);
    wrap.rotation.x = Math.PI / 2 + (i % 2 === 0 ? 0.12 : -0.12);
    wrap.scale.set(0.92, 1.14, 1.0);
    wrap.position.set(0, 0.072 + i * 0.036, 0.002);
    hgBand.add(wrap);
  }
  const bStain = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), accentMat);
  bStain.scale.set(1.2, 0.85, 0.35);
  bStain.position.set(0.03, 0.116, 0.104);
  hgBand.add(bStain);
  headGroup.add(hgBand);

  // 5. Seamlessly Joined Arms with Clean Sleeves (NO chest pockets/stencils!)
  const upperArmGeo = buildOrganicLimbGeometry(
    [
      [0.052, -0.29],
      [0.056, -0.15],
      [0.068, -0.04],
      [0.056, 0.025],
    ],
    16,
  );
  const forearmGeo = buildOrganicLimbGeometry(
    [
      [0.036, -0.26],
      [0.044, -0.14],
      [0.052, -0.04],
      [0.046, 0.015],
    ],
    16,
  );

  const makeArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.215, 1.385, 0);

    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.066, 14, 12), sleeveMat);
    deltoid.scale.set(0.95, 1.08, 0.95);
    pivot.add(deltoid);

    const upper = new THREE.Mesh(upperArmGeo, sleeveMat);
    upper.castShadow = true;
    pivot.add(upper);

    const forearm = new THREE.Mesh(forearmGeo, sleeveMat);
    forearm.position.set(0, -0.285, 0);
    forearm.castShadow = true;
    pivot.add(forearm);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.0085, 8, 16), accentMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, -0.538, 0);
    pivot.add(cuff);

    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.027, 0.03, 12), skinMat);
    wrist.position.set(0, -0.554, 0);
    pivot.add(wrist);

    const hand = buildAnatomicalHand(gloveMat, nailMat, side, false);
    hand.position.set(0, -0.562, 0);
    pivot.add(hand);

    return pivot;
  };

  const leftArmPivot = makeArm(-1);
  const rightArmPivot = makeArm(1);
  bodyGroup.add(leftArmPivot);
  bodyGroup.add(rightArmPivot);

  // Tactical flashlight held neatly inside right fist
  const flashlightProp = new THREE.Group();
  flashlightProp.position.set(0.0, -0.625, 0.024);
  flashlightProp.rotation.x = Math.PI / 2;

  const flLensMat = new THREE.MeshStandardMaterial({
    color: 0xfff3de,
    emissive: 0xffe8bd,
    emissiveIntensity: 2.0,
  });

  const flBody = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.017, 0.21, 16), rubberMat);
  flashlightProp.add(flBody);
  const flHead = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.02, 0.056, 16), metalMat);
  flHead.position.y = 0.128;
  flashlightProp.add(flHead);
  const flLens = new THREE.Mesh(new THREE.CircleGeometry(0.027, 16), flLensMat);
  flLens.rotation.x = -Math.PI / 2;
  flLens.position.y = 0.158;
  flashlightProp.add(flLens);
  rightArmPivot.add(flashlightProp);

  // 6. Proportioned Athletic Trousers & Grounded Combat Boots (soles flush on y = 0!)
  const thighGeo = buildOrganicLimbGeometry(
    [
      [0.068, -0.43],
      [0.082, -0.24],
      [0.098, -0.08],
      [0.092, 0.025],
    ],
    16,
  );
  const shinGeo = buildOrganicLimbGeometry(
    [
      [0.052, -0.35],
      [0.066, -0.18],
      [0.072, -0.06],
      [0.064, 0.0],
    ],
    16,
  );

  const makeLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.105, 0.87, 0);

    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.castShadow = true;
    pivot.add(thigh);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.43, 0);
    pivot.add(kneePivot);

    const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.076, 0.024), rubberMat);
    kneePad.position.set(0, 0, 0.062);
    kneePivot.add(kneePad);

    const shin = new THREE.Mesh(shinGeo, pantsMat);
    shin.castShadow = true;
    kneePivot.add(shin);

    const boot = buildCombatBoot(bootMat, soleMat, laceMat);
    boot.position.set(0, -0.44, 0); // 0.87 - 0.43 - 0.44 = EXACTLY y = 0.00!
    kneePivot.add(boot);

    return { pivot, kneePivot };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyGroup.add(leftLeg.pivot);
  bodyGroup.add(rightLeg.pivot);

  const applyCustomization = (c: PlayerCustomization) => {
    skinMat.color.set(c.skinTone);
    accentMat.color.set(c.accentColor);
    detailTex.updatePlayerSkinTone(c.skinTone);

    if (c.outfit !== lastOutfit || c.accentColor !== lastAccent) {
      const nextGarment = createGarmentTextures(c.outfit, c.accentColor);
      torsoMat.map = nextGarment.torsoMap;
      torsoMat.normalMap = nextGarment.normalMap;
      torsoMat.roughnessMap = nextGarment.roughnessMap;
      torsoMat.needsUpdate = true;

      sleeveMat.map = nextGarment.plainMap;
      sleeveMat.normalMap = nextGarment.normalMap;
      sleeveMat.roughnessMap = nextGarment.roughnessMap;
      sleeveMat.needsUpdate = true;

      pantsMat.normalMap = nextGarment.normalMap;
      pantsMat.needsUpdate = true;

      garmentTex.dispose();
      garmentTex = nextGarment;
      lastOutfit = c.outfit;
      lastAccent = c.accentColor;
    }

    const trimHex =
      c.outfit === 'hazmat'
        ? 0x3f3926
        : c.outfit === 'tactical'
          ? 0x2a2e27
          : c.outfit === 'striped'
            ? 0x383d3f
            : c.outfit === 'jumpsuit'
              ? 0x3e2820
              : 0x2c3c38;
    const pantsHex =
      c.outfit === 'hazmat'
        ? 0x9b8222
        : c.outfit === 'tactical'
          ? 0x383d34
          : c.outfit === 'striped'
            ? 0x5c6062
            : c.outfit === 'jumpsuit'
              ? 0x764125
              : 0x354742;
    trimMat.color.setHex(trimHex);
    pantsMat.color.setHex(pantsHex);

    const gc = getGloveMaterialProps(c.gloves, c.skinTone);
    gloveMat.color.copy(gc.color);
    gloveMat.roughness = gc.roughness;
    gloveMat.metalness = gc.metalness;

    hgNvg.visible = c.headgear === 'nvg';
    hgGas.visible = c.headgear === 'gasmask';
    hgWelder.visible = c.headgear === 'welder';
    hgBand.visible = c.headgear === 'bandages';
    hairGroup.visible = c.headgear === 'bare' || c.headgear === 'nvg';

    rigLight.visible = c.rig === 'light' || c.rig === 'battery';
    rigBattery.visible = c.rig === 'battery';
    rigHeavy.visible = c.rig === 'heavy';
  };

  let isFirstPerson = false;

  const setFirstPersonMode = (fp: boolean) => {
    isFirstPerson = fp;
    headGroup.visible = !fp;
    collar.visible = !fp;
    contactShadow.visible = !fp;
  };

  applyCustomization(DEFAULT_CUSTOMIZATION);

  let nextBlink = 2.6;
  let blinkPhase = 0;
  let walkPhase = 0;

  // Paranoid idle look-around state (used when standing still or in showcase)
  let paranoidTimer = 2.8 + Math.random() * 2.6;
  let paranoidPhase = 0; // 0 = calm, 1 = snap side A, 2 = snap side B (double-check)
  let paranoidHold = 0;
  let paranoidDir = 1;
  let paranoidYawGoal = 0;
  let paranoidPitchGoal = 0;
  let paranoidBodyTwist = 0;
  let currentHeadY = 0;
  let currentHeadX = 0;

  const updateAnimation = (
    dt: number,
    time: number,
    moveSpeed: number,
    crouching: boolean,
    flashlightOn: boolean,
    showcase: boolean,
  ) => {
    const damp = Math.min(1, dt * 11);
    const snapDamp = Math.min(1, dt * 19);
    flLensMat.emissiveIntensity = flashlightOn ? 2.1 : 0.05;

    nextBlink -= dt;
    if (nextBlink <= 0) {
      blinkPhase = 1.0;
      nextBlink = 2.8 + Math.random() * 3.4;
    }
    if (blinkPhase > 0) {
      blinkPhase = Math.max(0, blinkPhase - dt * 8.0);
    }
    const blinkAmt = Math.sin(blinkPhase * Math.PI);
    const lidRot = -0.68 + blinkAmt * 1.85;
    for (const lid of eyelids) {
      lid.rotation.x = lidRot;
    }

    const moving = !showcase && moveSpeed > 0.12;

    // Update paranoid quick-look timer when standing still
    if (!moving) {
      if (paranoidPhase === 0) {
        paranoidTimer -= dt;
        if (paranoidTimer <= 0) {
          paranoidDir = Math.random() < 0.5 ? -1 : 1;
          paranoidPhase = 1;
          paranoidHold = 0.42 + Math.random() * 0.36;
          const amp = showcase ? 0.36 + Math.random() * 0.18 : 0.58 + Math.random() * 0.28;
          paranoidYawGoal = paranoidDir * amp;
          paranoidPitchGoal = (Math.random() - 0.42) * (showcase ? 0.08 : 0.16);
          paranoidBodyTwist = paranoidDir * (showcase ? 0.07 : 0.14);
        }
      } else if (paranoidPhase === 1) {
        paranoidHold -= dt;
        if (paranoidHold <= 0) {
          if (Math.random() < 0.45) {
            // Fast double-check across the other shoulder
            paranoidDir *= -1;
            paranoidPhase = 2;
            paranoidHold = 0.36 + Math.random() * 0.32;
            const amp = showcase ? 0.34 + Math.random() * 0.16 : 0.56 + Math.random() * 0.26;
            paranoidYawGoal = paranoidDir * amp;
            paranoidPitchGoal = (Math.random() - 0.4) * (showcase ? 0.08 : 0.15);
            paranoidBodyTwist = paranoidDir * (showcase ? 0.06 : 0.12);
          } else {
            paranoidPhase = 0;
            paranoidYawGoal = 0;
            paranoidPitchGoal = 0;
            paranoidBodyTwist = 0;
            paranoidTimer = 3.2 + Math.random() * 3.8;
          }
        }
      } else {
        paranoidHold -= dt;
        if (paranoidHold <= 0) {
          paranoidPhase = 0;
          paranoidYawGoal = 0;
          paranoidPitchGoal = 0;
          paranoidBodyTwist = 0;
          paranoidTimer = 3.8 + Math.random() * 4.2;
        }
      }
    } else {
      paranoidPhase = 0;
      paranoidYawGoal = 0;
      paranoidPitchGoal = 0;
      paranoidBodyTwist = 0;
      paranoidTimer = 2.6 + Math.random() * 2.8;
    }

    if (showcase) {
      const breath = Math.sin(time * 2.1);
      const shift = Math.sin(time * 0.85);
      bodyGroup.position.y = THREE.MathUtils.lerp(bodyGroup.position.y, breath * 0.011, damp);
      bodyGroup.position.z = THREE.MathUtils.lerp(bodyGroup.position.z, 0, damp);
      bodyGroup.rotation.x = THREE.MathUtils.lerp(bodyGroup.rotation.x, breath * 0.016, damp);
      bodyGroup.rotation.y = THREE.MathUtils.lerp(bodyGroup.rotation.y, shift * 0.045 + paranoidBodyTwist, snapDamp);
      bodyGroup.rotation.z = THREE.MathUtils.lerp(bodyGroup.rotation.z, shift * 0.018, damp);
      leftLeg.pivot.rotation.x = THREE.MathUtils.lerp(leftLeg.pivot.rotation.x, -0.02 + Math.max(0, shift) * 0.03, damp);
      rightLeg.pivot.rotation.x = THREE.MathUtils.lerp(rightLeg.pivot.rotation.x, 0.02 + Math.max(0, -shift) * 0.03, damp);
      leftLeg.kneePivot.rotation.x = THREE.MathUtils.lerp(leftLeg.kneePivot.rotation.x, 0.04 + Math.max(0, shift) * 0.04, damp);
      rightLeg.kneePivot.rotation.x = THREE.MathUtils.lerp(rightLeg.kneePivot.rotation.x, 0.04 + Math.max(0, -shift) * 0.04, damp);
      leftArmPivot.rotation.x = THREE.MathUtils.lerp(leftArmPivot.rotation.x, breath * 0.035 + Math.sin(time * 1.15) * 0.025, damp);
      leftArmPivot.rotation.z = THREE.MathUtils.lerp(leftArmPivot.rotation.z, 0.08 + Math.abs(breath) * 0.015, damp);
      rightArmPivot.rotation.x = THREE.MathUtils.lerp(rightArmPivot.rotation.x, -0.78 + breath * 0.03, damp);
      rightArmPivot.rotation.z = THREE.MathUtils.lerp(rightArmPivot.rotation.z, -0.055, damp);
      flashlightProp.rotation.x = Math.PI / 2 - rightArmPivot.rotation.x;
      const idleHeadY = Math.sin(time * 0.65) * 0.12 + paranoidYawGoal;
      const idleHeadX = Math.sin(time * 0.42) * 0.04 + paranoidPitchGoal;
      currentHeadY = THREE.MathUtils.lerp(currentHeadY, idleHeadY, paranoidPhase > 0 ? snapDamp : damp);
      currentHeadX = THREE.MathUtils.lerp(currentHeadX, idleHeadX, paranoidPhase > 0 ? snapDamp : damp);
      headGroup.rotation.y = currentHeadY;
      headGroup.rotation.x = currentHeadX;
      return;
    }

    const speedNorm = Math.min(1.0, moveSpeed / 4.8);
    const freq = crouching ? 5.6 : moveSpeed > 3.6 ? 11.4 : 7.6;
    if (moving) {
      walkPhase += dt * freq;
    }

    // Nervous idle breathing & subtle stance weight-shift when standing still
    const idleBreath = Math.sin(time * 2.15);
    const idleShift = Math.sin(time * 0.78);
    const idleTwitch = Math.sin(time * 3.7) * 0.008;

    // Natural stride swing (full hip swing + lifted swing-phase knee bend)
    const strideAmp = moving ? (crouching ? 0.38 : 0.24 + speedNorm * 0.44) : 0;
    const s = moving ? Math.sin(walkPhase) : 0;
    const c = moving ? Math.cos(walkPhase) : 0;

    // Double-frequency hip bounce: highest on passing stance, lowest on foot strike
    const hipBounce = moving
      ? Math.abs(Math.sin(walkPhase)) * (crouching ? 0.022 : 0.028 + speedNorm * 0.036)
      : idleBreath * 0.012 + Math.abs(idleShift) * 0.005;
    const targetDrop = (crouching ? -0.34 : 0) + hipBounce;
    bodyGroup.position.y = THREE.MathUtils.lerp(bodyGroup.position.y, targetDrop, damp);

    // Subtle organic body posture: keep lean gentle & Z-compensated in first-person
    // so the upper chest NEVER tilts forward into the camera near plane.
    const rawLeanX = crouching ? 0.18 : moving ? 0.04 + speedNorm * 0.12 : idleBreath * 0.018;
    const targetLeanX = isFirstPerson ? Math.min(0.055, rawLeanX * 0.32) : rawLeanX;
    const targetTwistY = moving
      ? -s * (0.04 + speedNorm * 0.05)
      : idleShift * 0.055 + paranoidBodyTwist;
    const targetSwayZ = moving ? s * 0.018 : idleShift * 0.016;
    bodyGroup.rotation.x = THREE.MathUtils.lerp(bodyGroup.rotation.x, targetLeanX, damp);
    bodyGroup.rotation.y = THREE.MathUtils.lerp(
      bodyGroup.rotation.y,
      targetTwistY,
      !moving && paranoidPhase > 0 ? snapDamp : damp,
    );
    bodyGroup.rotation.z = THREE.MathUtils.lerp(bodyGroup.rotation.z, targetSwayZ, damp);

    // Compensate bodyGroup.position.z so tilting from the floor never lunges the chest into the camera
    const leanZComp = isFirstPerson ? -Math.sin(bodyGroup.rotation.x) * 1.48 : 0;
    bodyGroup.position.z = THREE.MathUtils.lerp(bodyGroup.position.z, leanZComp, damp);

    // Legs with distinct heel-strike extension and swing-phase knee flexion (or subtle weight shift when idle)
    const leftThigh = moving
      ? s * strideAmp - (crouching ? 0.42 : 0)
      : (crouching ? -0.42 : -0.02 + Math.max(0, idleShift) * 0.04);
    const rightThigh = moving
      ? -s * strideAmp - (crouching ? 0.42 : 0)
      : (crouching ? -0.42 : 0.02 + Math.max(0, -idleShift) * 0.04);
    const leftKnee = crouching
      ? 0.68 + (moving ? Math.max(0, -c) * 0.22 : Math.max(0, idleShift) * 0.05)
      : moving
        ? Math.max(0.05, Math.max(0, -c) * strideAmp * 1.15 + Math.max(0, s) * 0.18)
        : 0.04 + Math.max(0, idleShift) * 0.06;
    const rightKnee = crouching
      ? 0.68 + (moving ? Math.max(0, c) * 0.22 : Math.max(0, -idleShift) * 0.05)
      : moving
        ? Math.max(0.05, Math.max(0, c) * strideAmp * 1.15 + Math.max(0, -s) * 0.18)
        : 0.04 + Math.max(0, -idleShift) * 0.06;

    leftLeg.pivot.rotation.x = THREE.MathUtils.lerp(leftLeg.pivot.rotation.x, leftThigh, damp);
    rightLeg.pivot.rotation.x = THREE.MathUtils.lerp(rightLeg.pivot.rotation.x, rightThigh, damp);
    leftLeg.kneePivot.rotation.x = THREE.MathUtils.lerp(leftLeg.kneePivot.rotation.x, leftKnee, damp);
    rightLeg.kneePivot.rotation.x = THREE.MathUtils.lerp(rightLeg.kneePivot.rotation.x, rightKnee, damp);

    // Opposing natural arm swing + steady flashlight arm balance + nervous idle fidget
    const leftArmSwing = moving
      ? -s * strideAmp * 0.92 + 0.06
      : 0.05 + idleBreath * 0.04 + Math.sin(time * 1.15) * 0.03 + idleTwitch;
    leftArmPivot.rotation.x = THREE.MathUtils.lerp(leftArmPivot.rotation.x, leftArmSwing, damp);
    leftArmPivot.rotation.z = THREE.MathUtils.lerp(
      leftArmPivot.rotation.z,
      0.09 + (moving ? 0.03 : Math.abs(idleBreath) * 0.018),
      damp,
    );

    const flRaise = flashlightOn ? -1.16 : -0.35;
    const rightArmSwing = flashlightOn
      ? flRaise + (moving ? s * 0.09 : idleBreath * 0.025 + idleTwitch) + Math.sin(time * 1.8) * 0.014
      : moving
        ? -0.06 + s * strideAmp * 0.85
        : -0.03 + idleBreath * 0.035 + Math.sin(time * 1.3 + 1.0) * 0.025;
    rightArmPivot.rotation.x = THREE.MathUtils.lerp(rightArmPivot.rotation.x, rightArmSwing, damp);
    rightArmPivot.rotation.z = THREE.MathUtils.lerp(
      rightArmPivot.rotation.z,
      -0.11 + (!moving && paranoidPhase > 0 ? paranoidDir * -0.04 : 0),
      snapDamp,
    );
    flashlightProp.rotation.x = Math.PI / 2 - rightArmPivot.rotation.x;

    // Counter-stabilized head during stride; sharp paranoid snaps when standing still!
    const targetHeadY = moving ? -targetTwistY * 0.85 : idleShift * 0.1 + paranoidYawGoal;
    const targetHeadX = moving ? -targetLeanX * 0.5 : idleBreath * 0.025 + paranoidPitchGoal;
    const headRate = !moving && paranoidPhase > 0 ? snapDamp : damp;
    currentHeadY = THREE.MathUtils.lerp(currentHeadY, targetHeadY, headRate);
    currentHeadX = THREE.MathUtils.lerp(currentHeadX, targetHeadX, headRate);
    headGroup.rotation.y = currentHeadY;
    headGroup.rotation.x = currentHeadX;
  };

  return {
    root,
    bodyGroup,
    headGroup,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot: leftLeg.pivot,
    rightLegPivot: rightLeg.pivot,
    flashlightProp,
    applyCustomization,
    setFirstPersonMode,
    updateAnimation,
    dispose: () => {
      const disposedGeos = new Set<THREE.BufferGeometry>();
      const disposedMats = new Set<THREE.Material>();
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          if (!disposedGeos.has(m.geometry)) {
            disposedGeos.add(m.geometry);
            m.geometry.dispose();
          }
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) {
            if (!disposedMats.has(mat)) {
              disposedMats.add(mat);
              mat.dispose();
            }
          }
        }
      });
      garmentTex.dispose();
      detailTex.dispose();
      contactShadowTex.dispose();
    },
  };
}
