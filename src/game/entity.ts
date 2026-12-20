import * as THREE from 'three';
import { TextureLibrary } from './textures';
import {
  buildAnatomicalHand,
  buildAnatomicalTorsoGeometry,
  buildHoodedEye,
  buildLayeredHair,
  buildOrganicLimbGeometry,
  buildSculptedEar,
  buildSculptedHeadGeometry,
  createHumanDetailTextures,
} from './humanAnatomy';

export type EntityAnimState = 'idle' | 'patrol' | 'stare' | 'chase' | 'jumpscare';

export interface EntityRig {
  root: THREE.Group;
  torsoPivot: THREE.Group;
  headPivot: THREE.Group;
  jawPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  leftForearmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  gownSkirt: THREE.Mesh;
  eyeGlints: THREE.Mesh[];
  updateAnimation: (dt: number, time: number, state: EntityAnimState, speedRatio: number) => void;
  dispose: () => void;
}

/**
 * Outlast Trials–inspired hyper-realistic stalking human entity ("Patient 409").
 * Features 512px cadaverous painted face albedo/normal/roughness maps (bruises, veins, surgical suture
 * scar, dried blood streaks), wide-open hooded eyelids over wet bloodshot eyes, sculpted ears,
 * mottled bruised body skin, alpha-tattered wet hospital gown with "409" stencil, greasy alpha-cutout
 * hair strands, articulated knees/elbows, and long clawed 3-phalanx hands.
 */
export function createEntityRig(tex: TextureLibrary): EntityRig {
  const root = new THREE.Group();
  const detailTex = createHumanDetailTextures();

  // Painted cadaverous facial skin with scars, blood, under-eye necrosis & sweat map
  const faceMat = new THREE.MeshPhysicalMaterial({
    map: detailTex.entityFaceMap,
    normalMap: detailTex.entityFaceNormal,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: detailTex.entityFaceRoughness,
    roughness: 0.72,
    metalness: 0.0,
    sheen: 0.25,
    sheenColor: new THREE.Color(0x88786e),
    sheenRoughness: 0.72,
    clearcoat: 0.16,
    clearcoatRoughness: 0.36,
  });

  // Bruised, grimy, clammy body skin with rib shadowing & blood smudges
  const bodySkinMat = new THREE.MeshPhysicalMaterial({
    map: detailTex.entityBodyMap,
    normalMap: tex.skinPale.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: detailTex.entityBodyRoughness,
    roughness: 0.62,
    metalness: 0.01,
    sheen: 0.22,
    sheenColor: new THREE.Color(0x7c7066),
    sheenRoughness: 0.75,
    clearcoat: 0.14,
    clearcoatRoughness: 0.4,
  });

  // Wet, blood-stained, alpha-tattered hospital gown with "409" stencil
  const gownMat = new THREE.MeshPhysicalMaterial({
    map: detailTex.gownColor,
    alphaMap: detailTex.gownAlpha,
    alphaTest: 0.42,
    normalMap: detailTex.gownNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: detailTex.clothRoughness,
    roughness: 0.9,
    metalness: 0.0,
    sheen: 0.32,
    sheenRoughness: 0.85,
    side: THREE.DoubleSide,
  });

  // Wet bloodshot corneal eyes catching flashlight beams eerily
  const eyeMat = new THREE.MeshPhysicalMaterial({
    map: detailTex.eyeEntity,
    roughness: 0.04,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    emissive: 0x3b362d,
    emissiveMap: detailTex.eyeEntity,
    emissiveIntensity: 0.55,
  });

  const socketMat = new THREE.MeshStandardMaterial({
    color: 0x0b0505,
    roughness: 0.94,
  });

  const gumsMat = new THREE.MeshStandardMaterial({
    color: 0x451a19,
    roughness: 0.42,
  });

  const teethMat = new THREE.MeshStandardMaterial({
    color: 0xa49570,
    roughness: 0.35,
    metalness: 0.04,
  });

  const nailMat = new THREE.MeshStandardMaterial({
    color: 0x362a21,
    roughness: 0.34,
    metalness: 0.06,
  });

  // Organic gaunt limb profiles
  const thighGeo = buildOrganicLimbGeometry(
    [
      [0.044, -0.52],
      [0.052, -0.44],
      [0.066, -0.26],
      [0.08, -0.08],
      [0.074, 0.0],
    ],
    16,
    0.92,
    1.04,
  );
  const shinGeo = buildOrganicLimbGeometry(
    [
      [0.032, -0.5],
      [0.039, -0.34],
      [0.054, -0.17],
      [0.046, -0.04],
      [0.044, 0.0],
    ],
    16,
    0.88,
    1.06,
  );
  const upperArmGeo = buildOrganicLimbGeometry(
    [
      [0.032, -0.52],
      [0.038, -0.34],
      [0.048, -0.18],
      [0.058, -0.04],
      [0.048, 0.02],
    ],
    14,
  );
  const forearmGeo = buildOrganicLimbGeometry(
    [
      [0.022, -0.52],
      [0.028, -0.36],
      [0.04, -0.16],
      [0.034, 0.0],
    ],
    14,
  );

  // Legs with articulated knees & sculpted bare feet
  const makeLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.125, 1.06, 0);

    const thigh = new THREE.Mesh(thighGeo, bodySkinMat);
    thigh.castShadow = true;
    pivot.add(thigh);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.52, 0);
    pivot.add(kneePivot);

    const patella = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), bodySkinMat);
    patella.position.set(0, 0, 0.015);
    kneePivot.add(patella);

    const shin = new THREE.Mesh(shinGeo, bodySkinMat);
    shin.castShadow = true;
    kneePivot.add(shin);

    // Sculpted bare foot (rounded arch + toes instead of sharp box)
    const footGeo = new THREE.SphereGeometry(0.054, 14, 10);
    footGeo.scale(0.86, 0.56, 2.28);
    const foot = new THREE.Mesh(footGeo, bodySkinMat);
    foot.position.set(0, -0.515, 0.072);
    foot.castShadow = true;
    kneePivot.add(foot);

    for (let t = -2; t <= 2; t++) {
      const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.026, 4, 6), bodySkinMat);
      toe.rotation.x = Math.PI / 2;
      toe.position.set(t * 0.016, -0.528, 0.176 - Math.abs(t) * 0.007);
      kneePivot.add(toe);
    }

    return { pivot, kneePivot };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  root.add(leftLeg.pivot);
  root.add(rightLeg.pivot);

  // Torso Pivot & Anatomically Sculpted Gaunt Ribcage
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.06, 0);
  root.add(torsoPivot);

  const torsoGeo = buildAnatomicalTorsoGeometry(true);
  const torsoMesh = new THREE.Mesh(torsoGeo, bodySkinMat);
  torsoMesh.castShadow = true;
  torsoPivot.add(torsoMesh);

  // Prominent protruding clavicles
  for (const sx of [-1, 1]) {
    const clav = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.13, 4, 8), bodySkinMat);
    clav.rotation.z = Math.PI / 2 - sx * 0.14;
    clav.rotation.y = sx * 0.22;
    clav.position.set(sx * 0.1, 0.64, 0.112);
    torsoPivot.add(clav);
  }

  // Spine vertebrae ridge down hunched back
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const vert = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), bodySkinMat);
    vert.scale.set(0.75, 0.9, 1.25);
    vert.position.set(0, 0.18 + t * 0.48, -0.09 + Math.pow(t, 1.6) * 0.075);
    torsoPivot.add(vert);
  }

  // Draped soiled hospital gown bodice + alpha-tattered flowing skirt
  const bodiceGeo = buildAnatomicalTorsoGeometry(true);
  bodiceGeo.scale(1.065, 0.95, 1.085);
  const bodice = new THREE.Mesh(bodiceGeo, gownMat);
  bodice.position.y = 0.02;
  bodice.castShadow = true;
  torsoPivot.add(bodice);

  const skirtGeo = new THREE.CylinderGeometry(0.165, 0.34, 0.84, 28, 6, true);
  const sPos = skirtGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const y = sPos.getY(i);
    const a = Math.atan2(sPos.getZ(i), sPos.getX(i));
    const ripple = Math.sin(a * 7) * 0.024 + Math.cos(a * 13) * 0.014;
    const flare = 0.45 - y;
    sPos.setX(i, sPos.getX(i) + Math.cos(a) * ripple * flare);
    sPos.setZ(i, sPos.getZ(i) + Math.sin(a) * ripple * flare);
  }
  skirtGeo.computeVertexNormals();
  const gownSkirt = new THREE.Mesh(skirtGeo, gownMat);
  gownSkirt.scale.set(1.0, 1.0, 0.86);
  gownSkirt.position.set(0, -0.34, 0.0);
  gownSkirt.castShadow = true;
  torsoPivot.add(gownSkirt);

  // Crooked Neck & High-Res Sculpted Human Head with Painted Cadaverous Skin
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.71, 0.095);
  torsoPivot.add(headPivot);

  const neckGeo = buildOrganicLimbGeometry(
    [
      [0.068, -0.02],
      [0.054, 0.08],
      [0.05, 0.18],
      [0.058, 0.24],
    ],
    14,
    0.92,
    1.0,
  );
  const neck = new THREE.Mesh(neckGeo, bodySkinMat);
  neck.rotation.x = 0.24;
  headPivot.add(neck);

  // Prominent sternocleidomastoid neck tendons for stark emaciated realism
  for (const sx of [-1, 1]) {
    const tendon = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.19, 4, 7), bodySkinMat);
    tendon.position.set(sx * 0.036, 0.1, 0.056);
    tendon.rotation.x = 0.28;
    tendon.rotation.z = sx * -0.18;
    headPivot.add(tendon);
  }

  const skullGeo = buildSculptedHeadGeometry(true);
  const skull = new THREE.Mesh(skullGeo, faceMat);
  skull.position.set(0, 0.27, 0.068);
  skull.castShadow = true;
  headPivot.add(skull);

  // Flush tucked ears aligned to gaunt skull width (0.106 * 0.88 = 0.093m)
  for (const sx of [-1, 1]) {
    const ear = buildSculptedEar(bodySkinMat, sx as -1 | 1);
    ear.position.set(sx * 0.09, 0.264, 0.056);
    headPivot.add(ear);
  }

  // Wide-open staring glossy bloodshot eyes recessed neatly inside sockets
  const eyeGlints: THREE.Mesh[] = [];
  for (const sx of [-0.034, 0.034]) {
    const eye = buildHoodedEye(eyeMat, bodySkinMat, 0.0135, true);
    eye.group.position.set(sx, 0.278, 0.153);
    headPivot.add(eye.group);
    eyeGlints.push(eye.group.children[0] as THREE.Mesh);
  }

  // Fitted matted dark hair locks hugging skull & hanging along temples/nape
  const hairGroup = buildLayeredHair(detailTex.hairTexture, detailTex.hairAlpha, 0x1b1613, true);
  hairGroup.position.set(0, 0.275, 0.064);
  headPivot.add(hairGroup);

  // Upper gum & stained teeth anchored to the skull so the jaw unhinges authentically
  const upperGum = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), gumsMat);
  upperGum.scale.set(1.02, 0.4, 0.78);
  upperGum.position.set(0, 0.214, 0.132);
  headPivot.add(upperGum);

  for (let t = -3; t <= 3; t++) {
    const tooth = new THREE.Mesh(new THREE.CapsuleGeometry(0.004, 0.009, 4, 6), teethMat);
    tooth.position.set(t * 0.0095, 0.203, 0.152 - Math.abs(t) * 0.004);
    headPivot.add(tooth);
  }

  // Articulated unhinging lower mandible + recessed oral cavity + lower teeth
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 0.192, 0.088);

  const mandibleGeo = new THREE.SphereGeometry(0.05, 16, 12, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65);
  mandibleGeo.scale(0.84, 0.9, 1.12);
  const lowerJaw = new THREE.Mesh(mandibleGeo, bodySkinMat);
  lowerJaw.position.set(0, -0.015, 0.025);
  jawPivot.add(lowerJaw);

  const mouthCavity = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 10), socketMat);
  mouthCavity.scale.set(0.95, 0.72, 0.85);
  mouthCavity.position.set(0, 0.012, 0.038);
  jawPivot.add(mouthCavity);

  for (let t = -2; t <= 2; t++) {
    const lTooth = new THREE.Mesh(new THREE.CapsuleGeometry(0.0038, 0.008, 4, 6), teethMat);
    lTooth.position.set(t * 0.01, -0.002, 0.062 - Math.abs(t) * 0.004);
    jawPivot.add(lTooth);
  }

  headPivot.add(jawPivot);

  // Elongated gaunt muscular arms + elbows + clawed 3-phalanx hands
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.218, 0.65, 0.085);

    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 12), bodySkinMat);
    deltoid.scale.set(0.95, 1.15, 0.95);
    shoulder.add(deltoid);

    const upper = new THREE.Mesh(upperArmGeo, bodySkinMat);
    upper.castShadow = true;
    shoulder.add(upper);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.52, 0);
    shoulder.add(forearm);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), bodySkinMat);
    forearm.add(elbow);

    const lower = new THREE.Mesh(forearmGeo, bodySkinMat);
    lower.castShadow = true;
    forearm.add(lower);

    const hand = buildAnatomicalHand(bodySkinMat, nailMat, side, true);
    hand.position.set(0, -0.52, 0);
    forearm.add(hand);

    return { shoulder, forearm };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  torsoPivot.add(leftArm.shoulder);
  torsoPivot.add(rightArm.shoulder);

  let twitchTimer = 0;
  let headTwitchX = 0;
  let headTwitchZ = 0;

  const updateAnimation = (
    dt: number,
    time: number,
    state: EntityAnimState,
    speedRatio: number,
  ) => {
    twitchTimer -= dt;
    if (twitchTimer <= 0) {
      if (state === 'chase' || state === 'jumpscare') {
        twitchTimer = 0.06 + Math.random() * 0.1;
        headTwitchX = (Math.random() - 0.5) * 0.34;
        headTwitchZ = (Math.random() - 0.5) * 0.52;
      } else if (state === 'stare') {
        twitchTimer = 0.45 + Math.random() * 0.85;
        headTwitchX = (Math.random() - 0.5) * 0.14;
        headTwitchZ = (Math.random() > 0.5 ? 1 : -1) * (0.28 + Math.random() * 0.22);
      } else {
        twitchTimer = 0.9 + Math.random() * 1.4;
        headTwitchX = (Math.random() - 0.5) * 0.1;
        headTwitchZ = (Math.random() - 0.5) * 0.22;
      }
    }

    const damp = Math.min(1, dt * (state === 'chase' || state === 'jumpscare' ? 22 : 9));

    if (state === 'jumpscare') {
      torsoPivot.position.y = 1.08 + Math.sin(time * 48) * 0.05;
      torsoPivot.rotation.x = 0.28 + Math.sin(time * 36) * 0.08;
      headPivot.rotation.x += (headTwitchX - 0.14 - headPivot.rotation.x) * 0.4;
      headPivot.rotation.z += (headTwitchZ - headPivot.rotation.z) * 0.4;
      jawPivot.rotation.x = 0.62 + Math.sin(time * 52) * 0.12;
      leftArm.shoulder.rotation.x = -1.6 + Math.sin(time * 40) * 0.22;
      rightArm.shoulder.rotation.x = -1.72 - Math.sin(time * 42) * 0.22;
      leftArm.shoulder.rotation.z = -0.32;
      rightArm.shoulder.rotation.z = 0.32;
      leftArm.forearm.rotation.x = -0.45;
      rightArm.forearm.rotation.x = -0.45;
      return;
    }

    if (state === 'stare') {
      torsoPivot.position.y = 1.06 + Math.sin(time * 2.1) * 0.018;
      torsoPivot.rotation.x = THREE.MathUtils.lerp(torsoPivot.rotation.x, 0.14, damp);
      headPivot.rotation.x = THREE.MathUtils.lerp(headPivot.rotation.x, headTwitchX, damp);
      headPivot.rotation.z = THREE.MathUtils.lerp(headPivot.rotation.z, headTwitchZ, damp);
      jawPivot.rotation.x = THREE.MathUtils.lerp(jawPivot.rotation.x, 0.22, damp);
      leftArm.shoulder.rotation.x = THREE.MathUtils.lerp(leftArm.shoulder.rotation.x, 0.14, damp);
      rightArm.shoulder.rotation.x = THREE.MathUtils.lerp(rightArm.shoulder.rotation.x, 0.06, damp);
      leftArm.forearm.rotation.x = THREE.MathUtils.lerp(leftArm.forearm.rotation.x, -0.28, damp);
      rightArm.forearm.rotation.x = THREE.MathUtils.lerp(rightArm.forearm.rotation.x, -0.32, damp);
      leftLeg.pivot.rotation.x = THREE.MathUtils.lerp(leftLeg.pivot.rotation.x, 0, damp);
      rightLeg.pivot.rotation.x = THREE.MathUtils.lerp(rightLeg.pivot.rotation.x, 0, damp);
      leftLeg.kneePivot.rotation.x = THREE.MathUtils.lerp(leftLeg.kneePivot.rotation.x, 0.06, damp);
      rightLeg.kneePivot.rotation.x = THREE.MathUtils.lerp(rightLeg.kneePivot.rotation.x, 0.06, damp);
      return;
    }

    const freq = state === 'chase' ? 11.2 : 4.2 * Math.max(0.5, speedRatio);
    const amp = state === 'chase' ? 0.68 : 0.34 * Math.max(0.15, speedRatio);
    const cycle = time * freq;

    const lSwing = Math.sin(cycle) * amp;
    const rSwing = -Math.sin(cycle) * amp * 0.78 + (state === 'patrol' ? 0.12 : 0);

    leftLeg.pivot.rotation.x = lSwing;
    rightLeg.pivot.rotation.x = rSwing;
    leftLeg.kneePivot.rotation.x = Math.max(0.05, -Math.cos(cycle) * amp * 0.75);
    rightLeg.kneePivot.rotation.x = Math.max(0.08, Math.cos(cycle) * amp * 0.7);

    torsoPivot.position.y =
      1.06 + Math.abs(Math.cos(cycle)) * (state === 'chase' ? 0.07 : 0.03);
    torsoPivot.rotation.x = THREE.MathUtils.lerp(
      torsoPivot.rotation.x,
      state === 'chase' ? 0.38 : 0.15,
      damp,
    );
    torsoPivot.rotation.z = Math.sin(cycle) * (state === 'chase' ? 0.1 : 0.055);

    if (state === 'chase') {
      leftArm.shoulder.rotation.x = -1.05 + Math.sin(cycle) * 0.5;
      rightArm.shoulder.rotation.x = -1.12 - Math.sin(cycle) * 0.5;
      leftArm.forearm.rotation.x = -0.52 + Math.cos(cycle) * 0.2;
      rightArm.forearm.rotation.x = -0.52 - Math.cos(cycle) * 0.2;
      jawPivot.rotation.x = THREE.MathUtils.lerp(jawPivot.rotation.x, 0.5, damp);
    } else {
      leftArm.shoulder.rotation.x = -Math.sin(cycle) * amp * 0.6 + 0.12;
      rightArm.shoulder.rotation.x = Math.sin(cycle) * amp * 0.42 + 0.2;
      leftArm.forearm.rotation.x = -0.28 + Math.sin(cycle * 0.5) * 0.08;
      rightArm.forearm.rotation.x = -0.34;
      jawPivot.rotation.x = THREE.MathUtils.lerp(jawPivot.rotation.x, 0.08 + Math.sin(time * 1.8) * 0.04, damp);
    }

    headPivot.rotation.x = THREE.MathUtils.lerp(headPivot.rotation.x, headTwitchX - (state === 'chase' ? 0.22 : 0), damp);
    headPivot.rotation.z = THREE.MathUtils.lerp(headPivot.rotation.z, headTwitchZ, damp);
    gownSkirt.rotation.x = Math.abs(Math.sin(cycle)) * 0.09;
  };

  return {
    root,
    torsoPivot,
    headPivot,
    jawPivot,
    leftArmPivot: leftArm.shoulder,
    leftForearmPivot: leftArm.forearm,
    rightArmPivot: rightArm.shoulder,
    rightForearmPivot: rightArm.forearm,
    leftLegPivot: leftLeg.pivot,
    rightLegPivot: rightLeg.pivot,
    gownSkirt,
    eyeGlints,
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
      detailTex.dispose();
    },
  };
}
