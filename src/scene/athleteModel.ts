import * as THREE from 'three';
import { Athlete } from '../types/game';
import { BLADE_PRESETS, RUBBER_PRESETS } from '../data/presets';

export interface PaddleRig {
  group: THREE.Group;
  updateAppearance: (bladeId: string, rubberId: string) => void;
}

/**
 * Builds a sleek, detailed 3D Table Tennis Paddle (wooden blade core, flared handle,
 * forehand & backhand colored ITTF rubbers) usable both for foreground FP view and athletes.
 */
export function createPaddleMesh(bladeId: string, rubberId: string): PaddleRig {
  const group = new THREE.Group();

  const bladePreset = BLADE_PRESETS.find((b) => b.id === bladeId) ?? BLADE_PRESETS[0];
  const rubberPreset = RUBBER_PRESETS.find((r) => r.id === rubberId) ?? RUBBER_PRESETS[0];

  const woodMat = new THREE.MeshStandardMaterial({
    color: bladePreset.woodColor,
    roughness: 0.55,
    metalness: 0.08,
  });
  const handleAccentMat = new THREE.MeshStandardMaterial({
    color: bladePreset.handleAccent,
    roughness: 0.35,
    metalness: 0.2,
  });
  const fhMat = new THREE.MeshStandardMaterial({
    color: rubberPreset.forehandColor,
    roughness: 0.42,
    metalness: 0.05,
  });
  const bhMat = new THREE.MeshStandardMaterial({
    color: rubberPreset.backhandColor,
    roughness: 0.48,
    metalness: 0.06,
  });

  // Oval blade head (15.7cm x 15.0cm standard)
  const headCore = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.007, 28), woodMat);
  headCore.rotation.x = Math.PI / 2;
  headCore.scale.set(0.95, 1, 1.04);
  headCore.position.y = 0.145;
  headCore.castShadow = true;
  group.add(headCore);

  // Forehand rubber sheet (+Z face)
  const fhRubber = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.003, 28), fhMat);
  fhRubber.rotation.x = Math.PI / 2;
  fhRubber.scale.set(0.95, 1, 1.04);
  fhRubber.position.set(0, 0.145, 0.0045);
  group.add(fhRubber);

  // Backhand rubber sheet (-Z face)
  const bhRubber = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.003, 28), bhMat);
  bhRubber.rotation.x = Math.PI / 2;
  bhRubber.scale.set(0.95, 1, 1.04);
  bhRubber.position.set(0, 0.145, -0.0045);
  group.add(bhRubber);

  // Flared wooden handle
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.019, 0.105, 14), woodMat);
  handle.scale.set(1.25, 1, 0.72);
  handle.position.y = 0.032;
  handle.castShadow = true;
  group.add(handle);

  // Handle stripe accent
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.088, 0.029), handleAccentMat);
  stripe.position.y = 0.034;
  group.add(stripe);

  return {
    group,
    updateAppearance: (newBladeId: string, newRubberId: string) => {
      const b = BLADE_PRESETS.find((x) => x.id === newBladeId) ?? BLADE_PRESETS[0];
      const r = RUBBER_PRESETS.find((x) => x.id === newRubberId) ?? RUBBER_PRESETS[0];
      woodMat.color.set(b.woodColor);
      handleAccentMat.color.set(b.handleAccent);
      fhMat.color.set(r.forehandColor);
      bhMat.color.set(r.backhandColor);
    },
  };
}

export interface AthleteRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  racketArmPivot: THREE.Group;
  freeArmPivot: THREE.Group;
  headGroup: THREE.Group;
  paddle: PaddleRig;
  triggerSwing: (isForehand: boolean, power?: number) => void;
  update: (dt: number, elapsed: number) => void;
  applyAthlete: (athlete: Athlete) => void;
}

/**
 * Stylized athletic 3D table tennis player model with articulated limbs,
 * grip orientation (Shakehand / Penhold), dominant hand (Left / Right),
 * hair presets, jersey colors, and fluid swing animation.
 */
export function createAthleteModel(initialAthlete: Athlete): AthleteRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  let swingTimer = 0;
  let swingDuration = 0.34;
  let swingForehand = true;
  let swingPower = 1.0;
  let currentAthlete = initialAthlete;

  // Materials updated dynamically
  const skinMat = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.02 });
  const jerseyMat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.06 });
  const jerseyAccentMat = new THREE.MeshStandardMaterial({ color: '#FF7A3D', roughness: 0.45 });
  const shortsMat = new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0.04 });
  const hairMat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.05 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#E5E7EB', roughness: 0.5 });
  const soleMat = new THREE.MeshStandardMaterial({ color: '#FF7A3D', roughness: 0.6 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#141210' });

  // === LEGS ===
  const legGeo = new THREE.CylinderGeometry(0.062, 0.046, 0.48, 14);
  const thighGeo = new THREE.CylinderGeometry(0.088, 0.072, 0.34, 14);

  for (const side of [-1, 1]) {
    const legRoot = new THREE.Group();
    legRoot.position.set(side * 0.135, 0.84, 0);

    const thigh = new THREE.Mesh(thighGeo, shortsMat);
    thigh.position.y = -0.15;
    thigh.castShadow = true;
    legRoot.add(thigh);

    const calf = new THREE.Mesh(legGeo, skinMat);
    calf.position.y = -0.52;
    calf.castShadow = true;
    legRoot.add(calf);

    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.047, 0.14, 12), shoeMat);
    sock.position.y = -0.71;
    legRoot.add(sock);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.22), shoeMat);
    shoe.position.set(0, -0.79, 0.04);
    shoe.castShadow = true;
    legRoot.add(shoe);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.114, 0.022, 0.228), soleMat);
    sole.position.set(0, -0.822, 0.04);
    legRoot.add(sole);

    bodyGroup.add(legRoot);
  }

  // Pelvis / Shorts waist
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.22), shortsMat);
  pelvis.position.y = 0.86;
  pelvis.castShadow = true;
  bodyGroup.add(pelvis);

  // === TORSO / JERSEY ===
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.165, 0.5, 16), jerseyMat);
  torso.scale.set(1.08, 1, 0.66);
  torso.position.y = 1.17;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Athletic diagonal chest stripe
  const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.055, 0.27), jerseyAccentMat);
  chestStripe.position.set(0, 1.24, 0.005);
  chestStripe.rotation.z = -0.18;
  bodyGroup.add(chestStripe);

  // Collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 10, 20), jerseyAccentMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.42;
  bodyGroup.add(collar);

  // === HEAD ===
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54, 0.01);
  bodyGroup.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.12, 12), skinMat);
  neck.position.y = -0.09;
  headGroup.add(neck);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.125, 22, 18), skinMat);
  skull.scale.set(0.94, 1.06, 0.98);
  skull.position.y = 0.05;
  skull.castShadow = true;
  headGroup.add(skull);

  // Subtle athletic eyes & eyebrows
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 10), eyeMat);
    eye.position.set(s * 0.042, 0.048, 0.114);
    headGroup.add(eye);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.008, 0.01), hairMat);
    brow.position.set(s * 0.042, 0.074, 0.115);
    brow.rotation.z = s * -0.08;
    headGroup.add(brow);
  }

  // Hair group rebuilt on hairstyle changes
  const hairContainer = new THREE.Group();
  headGroup.add(hairContainer);

  const rebuildHair = (style: Athlete['appearance']['hairStyle']) => {
    while (hairContainer.children.length > 0) {
      hairContainer.remove(hairContainer.children[0]);
    }
    // Base hair cap
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.132, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.54),
      hairMat
    );
    cap.position.y = 0.076;
    cap.rotation.x = -0.22;
    hairContainer.add(cap);

    if (style === 'spiky') {
      for (let i = 0; i < 5; i++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.095, 6), hairMat);
        spike.position.set((i - 2) * 0.038, 0.185 - Math.abs(i - 2) * 0.012, 0.03);
        spike.rotation.x = 0.35;
        spike.rotation.z = -(i - 2) * 0.18;
        hairContainer.add(spike);
      }
    } else if (style === 'ponytail') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 12), hairMat);
      bun.position.set(0, 0.08, -0.13);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.22, 10), hairMat);
      tail.position.set(0, -0.02, -0.165);
      tail.rotation.x = -0.35;
      hairContainer.add(bun, tail);
    } else if (style === 'sleek') {
      const sweep = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.048, 0.16), hairMat);
      sweep.position.set(0.015, 0.162, 0.02);
      sweep.rotation.z = -0.12;
      hairContainer.add(sweep);
    }
  };

  // === ARMS + PADDLE ===
  const racketArmPivot = new THREE.Group();
  const freeArmPivot = new THREE.Group();
  bodyGroup.add(racketArmPivot, freeArmPivot);

  const buildArm = (pivot: THREE.Group, isRacketArm: boolean) => {
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.052, 0.18, 12), jerseyMat);
    sleeve.position.y = -0.08;
    sleeve.castShadow = true;
    pivot.add(sleeve);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.041, 0.22, 12), skinMat);
    upperArm.position.y = -0.22;
    pivot.add(upperArm);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.032, 0.26, 12), skinMat);
    forearm.position.set(0, -0.34, 0.11);
    forearm.rotation.x = -0.95;
    forearm.castShadow = true;
    pivot.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 12), skinMat);
    hand.position.set(0, -0.41, 0.22);
    pivot.add(hand);

    if (isRacketArm) {
      const wristBand = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.045, 12), jerseyAccentMat);
      wristBand.position.set(0, -0.39, 0.185);
      wristBand.rotation.x = -0.95;
      pivot.add(wristBand);
    }
  };

  buildArm(racketArmPivot, true);
  buildArm(freeArmPivot, false);

  const paddle = createPaddleMesh(initialAthlete.equipment.bladeId, initialAthlete.equipment.rubberId);
  paddle.group.position.set(0, -0.41, 0.235);
  racketArmPivot.add(paddle.group);

  const applyAthlete = (athlete: Athlete) => {
    currentAthlete = athlete;
    skinMat.color.set(athlete.appearance.skinTone);
    jerseyMat.color.set(athlete.appearance.jerseyColor);
    shortsMat.color.set(athlete.appearance.shortsColor);
    hairMat.color.set(athlete.appearance.hairColor);
    rebuildHair(athlete.appearance.hairStyle);
    paddle.updateAppearance(athlete.equipment.bladeId, athlete.equipment.rubberId);

    // Height scaling (base model ~178cm)
    const scaleY = THREE.MathUtils.clamp(athlete.heightCm / 178, 0.88, 1.12);
    const scaleX = athlete.gender === 'female' ? 0.91 : 1.0;
    root.scale.set(scaleX, scaleY, scaleX);

    // Dominant hand side (right hand = +X in character's local +Z facing frame -> wait: facing +Z, character's right is -X!)
    const handSign = athlete.dominantHand === 'right' ? -1 : 1;
    racketArmPivot.position.set(handSign * 0.24, 1.36, 0);
    freeArmPivot.position.set(-handSign * 0.24, 1.36, 0);

    // Grip angle: Shakehand vs Penhold
    if (athlete.grip === 'penhold') {
      paddle.group.rotation.set(0.35, handSign * 0.28, handSign * 2.55);
    } else {
      paddle.group.rotation.set(0.28, handSign * 0.22, handSign * 0.45);
    }
  };

  applyAthlete(initialAthlete);

  const triggerSwing = (isForehand: boolean, power = 1.0) => {
    swingForehand = isForehand;
    swingPower = THREE.MathUtils.clamp(power, 0.6, 1.4);
    swingDuration = 0.34;
    swingTimer = swingDuration;
  };

  const update = (dt: number, elapsed: number) => {
    const handSign = currentAthlete.dominantHand === 'right' ? -1 : 1;
    // Athletic ready bounce
    const bounce = Math.sin(elapsed * 3.2) * 0.015;
    bodyGroup.position.y = bounce;
    bodyGroup.rotation.x = 0.09; // slight athletic forward crouch

    // Free arm subtle balance
    freeArmPivot.rotation.set(0.25 + Math.sin(elapsed * 2.4) * 0.04, 0, -handSign * 0.22);

    if (swingTimer > 0) {
      swingTimer = Math.max(0, swingTimer - dt);
      const p = 1 - swingTimer / swingDuration; // 0 -> 1
      const arc = Math.sin(p * Math.PI);
      const dir = swingForehand ? 1 : -1;

      racketArmPivot.rotation.x = -0.35 - arc * 0.85 * swingPower;
      racketArmPivot.rotation.y = handSign * dir * (-0.45 + p * 1.35 * swingPower);
      racketArmPivot.rotation.z = handSign * (0.25 + arc * 0.35);
      bodyGroup.rotation.y = handSign * dir * (-0.15 + arc * 0.34 * swingPower);
    } else {
      racketArmPivot.rotation.x = THREE.MathUtils.lerp(racketArmPivot.rotation.x, -0.18 + Math.sin(elapsed * 3.2) * 0.03, dt * 8);
      racketArmPivot.rotation.y = THREE.MathUtils.lerp(racketArmPivot.rotation.y, handSign * 0.14, dt * 8);
      racketArmPivot.rotation.z = THREE.MathUtils.lerp(racketArmPivot.rotation.z, handSign * 0.16, dt * 8);
      bodyGroup.rotation.y = THREE.MathUtils.lerp(bodyGroup.rotation.y, 0, dt * 6);
    }
  };

  return {
    root,
    bodyGroup,
    racketArmPivot,
    freeArmPivot,
    headGroup,
    paddle,
    triggerSwing,
    update,
    applyAthlete,
  };
}
