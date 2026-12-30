import * as THREE from 'three';
import { FaceMood, getFaceTexture, toonMat } from './ToonMaterials';
import { CharacterAppearance, HatId, PetId, SkillUpgradeId } from './types';

export type CharacterArchetype = 'player' | 'civilian' | 'elder' | 'kid' | 'police' | 'thief' | 'boss';

export interface SDCharacterOptions {
  archetype: CharacterArchetype;
  shirtColor?: number;
  pantsColor?: number;
  hairColor?: number;
  skinColor?: number;
  scale?: number;
}

export interface SDCharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  faceMat: THREE.MeshBasicMaterial;
  dizzyHalo: THREE.Group;
  // Equippable player gear & status visuals
  cape?: THREE.Mesh;
  leftGlove?: THREE.Mesh;
  rightGlove?: THREE.Mesh;
  leftTurboShoe?: THREE.Mesh;
  rightTurboShoe?: THREE.Mesh;
  stopSignProp?: THREE.Group;
  gunProp?: THREE.Group;
  radarArrow?: THREE.Group;
  carryBag?: THREE.Group;
  skateboard?: THREE.Group;
  headKitten?: THREE.Group;
  streakAura?: THREE.Mesh;
  hatSlot?: THREE.Group;
  umbrella?: THREE.Group;
  setMood: (mood: FaceMood) => void;
  setDizzy: (active: boolean) => void;
  setHat?: (hat: HatId) => void;
  setHeldGun?: (kind: 'water' | 'star' | null) => void;
  setAppearance?: (app: CharacterAppearance) => void;
  setSkillVisuals?: (skills: Partial<Record<SkillUpgradeId, number>>) => void;
  animate: (
    dt: number,
    speedRatio: number,
    isAirborne: boolean,
    punchProgress: number,
    dizzy: boolean,
    comboStep?: number,
    onSkateboard?: boolean,
    isDashing?: boolean
  ) => void;
}

const CIVILIAN_SHIRTS = [0x60a5fa, 0xf472b6, 0x34d399, 0xfbbf24, 0xa78bfa, 0xfb923c, 0x2dd4bf];
const CIVILIAN_PANTS = [0x334155, 0x475569, 0x1e3a8a, 0x57534e, 0x7c2d12];
const HAIR_COLORS = [0x2b211e, 0x4a3222, 0x7c4a2d, 0x1f2937, 0x92400e, 0x5b21b6];

export function createCuteKitten(furColor = 0xfb923c): THREE.Group {
  const g = new THREE.Group();
  const furMat = toonMat(furColor);
  const creamMat = toonMat(0xfff7ed);
  const pinkMat = toonMat(0xf472b6);
  const darkMat = toonMat(0x1e293b);

  // Plump mini chibi body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), furMat);
  body.scale.set(0.95, 0.85, 1.25);
  body.position.set(0, 0.28, -0.05);
  body.castShadow = true;
  g.add(body);

  // Big cute kitten head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 12), furMat);
  head.position.set(0, 0.56, 0.16);
  head.castShadow = true;
  g.add(head);

  // Snout + pink nose
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), creamMat);
  muzzle.scale.set(1.2, 0.8, 0.8);
  muzzle.position.set(0, 0.5, 0.41);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), pinkMat);
  nose.position.set(0, 0.53, 0.48);
  g.add(muzzle, nose);

  // Sparkling eyes
  for (const sx of [-0.11, 0.11]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), darkMat);
    eye.position.set(sx, 0.6, 0.41);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.2, 4), furMat);
    ear.position.set(sx * 1.5, 0.84, 0.14);
    ear.rotation.z = sx > 0 ? -0.25 : 0.25;
    g.add(eye, ear);
  }

  // Cute upward tail
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.34, 5, 8), furMat);
  tail.position.set(0, 0.44, -0.4);
  tail.rotation.x = -0.6;
  tail.name = 'kitten_tail';
  g.add(tail);

  return g;
}

export function createCompanionPet(petId: PetId, level = 0): THREE.Group | null {
  if (petId === 'none') return null;
  const g = new THREE.Group();
  const lv = Math.max(0, Math.min(6, Math.floor(level)));
  const isEvo1 = lv >= 2; // Evolved Hero Beast!
  const isEvo2 = lv >= 4; // Mythic Alpha Beast!

  if (petId === 'shiba') {
    const fur = toonMat(isEvo2 ? 0xfbbf24 : 0xf59e0b, isEvo2 ? { emissive: 0xd97706, emissiveIntensity: 0.2 } : undefined);
    const cream = toonMat(0xfffbeb);
    const dark = toonMat(0x1e293b);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), fur);
    body.scale.set(0.95, 0.85, 1.35);
    body.position.set(0, 0.36, 0);
    body.castShadow = true;
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), cream);
    belly.position.set(0, 0.3, 0.08);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), fur);
    head.position.set(0, 0.68, 0.25);
    head.castShadow = true;
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), cream);
    snout.position.set(0, 0.61, 0.54);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), dark);
    nose.position.set(0, 0.65, 0.67);
    const bandana = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 14), toonMat(isEvo2 ? 0xfacc15 : 0xef4444));
    bandana.rotation.x = Math.PI / 2;
    bandana.position.set(0, 0.5, 0.16);
    g.add(body, belly, head, snout, nose, bandana);
    for (const sx of [-0.14, 0.14]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, isEvo1 ? 0.32 : 0.24, 4), fur);
      ear.position.set(sx * 1.3, isEvo1 ? 1.03 : 0.99, 0.22);
      ear.rotation.z = sx > 0 ? -0.25 : 0.25;
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.05, 8, 8),
        isEvo2 ? toonMat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.9 }) : dark
      );
      eye.position.set(sx, 0.72, 0.54);
      g.add(ear, eye);
    }
    const tail = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.06, 6, 10, Math.PI * 1.3), fur);
    tail.position.set(0, 0.56, -0.42);
    tail.rotation.y = Math.PI / 2;
    g.add(tail);

    if (isEvo1) {
      // Heroic flowing red/gold mini cape!
      const petCape = new THREE.Mesh(
        new THREE.PlaneGeometry(0.48, 0.52),
        toonMat(isEvo2 ? 0xfacc15 : 0xef4444, { side: THREE.DoubleSide })
      );
      petCape.position.set(0, 0.52, -0.35);
      petCape.rotation.x = 0.65;
      g.add(petCape);
    }
  } else if (petId === 'lucky_cat') {
    const cat = createCuteKitten(isEvo2 ? 0xfef08a : 0xffffff);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 8, 14), toonMat(isEvo1 ? 0xfacc15 : 0xef4444));
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.42, 0.12);
    const bell = new THREE.Mesh(
      new THREE.SphereGeometry(isEvo1 ? 0.1 : 0.075, 8, 8),
      toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: isEvo1 ? 0.75 : 0.4 })
    );
    bell.position.set(0, 0.38, 0.32);
    cat.scale.setScalar(1.15);
    g.add(cat, collar, bell);
    if (isEvo1) {
      // Floating Lucky Gold Coin Emblem above cat!
      const coin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.05, 14),
        toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.75 })
      );
      coin.rotation.x = Math.PI / 2;
      coin.position.set(0, 1.12, 0.05);
      g.add(coin);
    }
  } else if (petId === 'owl') {
    const brown = toonMat(isEvo2 ? 0x6366f1 : 0x92400e, isEvo2 ? { emissive: 0x4338ca, emissiveIntensity: 0.25 } : undefined);
    const cream = toonMat(0xfef3c7);
    const gold = toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: isEvo1 ? 0.5 : 0 });
    const dark = toonMat(0x1e293b);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.35, 14, 12), brown);
    body.scale.set(1, 1.15, 0.95);
    body.position.y = 1.1;
    body.castShadow = true;
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), cream);
    belly.position.set(0, 1.0, 0.18);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.16, 4), gold);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 1.18, 0.38);
    g.add(body, belly, beak);
    for (const sx of [-0.14, 0.14]) {
      const eyeRing = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), isEvo1 ? gold : cream);
      eyeRing.position.set(sx, 1.26, 0.28);
      const pupil = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 8, 8),
        isEvo2 ? toonMat(0x38bdf8, { emissive: 0x38bdf8, emissiveIntensity: 0.9 }) : dark
      );
      pupil.position.set(sx, 1.26, 0.37);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(isEvo1 ? 0.62 : 0.45, 0.1, 0.3), isEvo2 ? gold : brown);
      wing.position.set(sx * (isEvo1 ? 3.5 : 3.1), 1.14, -0.02);
      wing.name = sx < 0 ? 'wing_l' : 'wing_r';
      g.add(eyeRing, pupil, wing);
    }
  } else if (petId === 'mini_dragon') {
    const teal = toonMat(isEvo2 ? 0xf59e0b : 0x10b981, {
      emissive: isEvo2 ? 0xd97706 : 0x059669,
      emissiveIntensity: isEvo2 ? 0.4 : 0.2,
    });
    const gold = toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: isEvo1 ? 0.7 : 0.35 });
    const dark = toonMat(0x0f172a);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), teal);
    body.scale.set(0.95, 0.9, 1.35);
    body.position.set(0, 1.15, 0);
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), teal);
    head.position.set(0, 1.42, 0.3);
    const hornLen = isEvo2 ? 0.42 : isEvo1 ? 0.32 : 0.24;
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.07, hornLen, 6), gold);
    hornL.position.set(-0.15, 1.72 + (hornLen - 0.24) * 0.4, 0.24);
    hornL.rotation.z = 0.25;
    const hornR = hornL.clone();
    hornR.position.x = 0.15;
    hornR.rotation.z = -0.25;
    const flame = new THREE.Mesh(
      new THREE.OctahedronGeometry(isEvo2 ? 0.24 : isEvo1 ? 0.18 : 0.14, 0),
      toonMat(0xf97316, { emissive: 0xef4444, emissiveIntensity: 0.85 })
    );
    flame.position.set(0, 1.18, -0.62);
    g.add(body, head, hornL, hornR, flame);
    for (const sx of [-0.12, 0.12]) {
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 8, 8),
        isEvo2 ? toonMat(0x38bdf8, { emissive: 0x38bdf8, emissiveIntensity: 1.0 }) : dark
      );
      eye.position.set(sx, 1.46, 0.56);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(isEvo2 ? 0.82 : isEvo1 ? 0.68 : 0.55, 0.08, 0.36), gold);
      wing.position.set(sx * (isEvo1 ? 4.3 : 3.8), 1.28, -0.05);
      wing.name = sx < 0 ? 'wing_l' : 'wing_r';
      g.add(eye, wing);
    }
  }

  // Mythic Alpha Evolution (Lv.4–6): Golden Crown + Orbiting Energy Aura Ring!
  if (isEvo2) {
    const aura = new THREE.Group();
    aura.name = 'pet_aura';
    const isFlying = petId === 'owl' || petId === 'mini_dragon';
    aura.position.y = isFlying ? 1.15 : 0.45;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.04, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.75 })
    );
    ring.rotation.x = Math.PI / 2;
    aura.add(ring);
    const shardMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), shardMat);
      shard.position.set(Math.cos(ang) * 0.64, 0.08, Math.sin(ang) * 0.64);
      aura.add(shard);
    }
    g.add(aura);

    // Tiny gleaming Mythic Crown on top of head!
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.11, 0.14, 6),
      toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.75 })
    );
    crown.position.set(0, isFlying ? 1.78 : 1.08, petId === 'shiba' ? 0.25 : 0.15);
    g.add(crown);
  }

  // Grow bigger with every pet_attack level! (1.0x at Lv.0 -> 1.84x at Lv.6!)
  g.scale.setScalar(1 + lv * 0.14);
  return g;
}

function buildHatMesh(hat: HatId): THREE.Group | null {
  if (hat === 'none') return null;
  const g = new THREE.Group();

  if (hat === 'cat_ears') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.045, 8, 18, Math.PI), toonMat(0xec4899));
    band.position.y = 0.12;
    g.add(band);
    for (const sx of [-0.34, 0.34]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.36, 4), toonMat(0x1e293b));
      ear.position.set(sx, 0.66, 0.05);
      ear.rotation.z = sx > 0 ? -0.3 : 0.3;
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 4), toonMat(0xf472b6));
      inner.position.set(sx, 0.64, 0.12);
      inner.rotation.z = sx > 0 ? -0.3 : 0.3;
      g.add(ear, inner);
    }
  } else if (hat === 'frog_hat') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), toonMat(0x22c55e));
    cap.position.y = 0.1;
    g.add(cap);
    for (const sx of [-0.26, 0.26]) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), toonMat(0x22c55e));
      bulb.position.set(sx, 0.68, 0.18);
      const white = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), toonMat(0xffffff));
      white.position.set(sx, 0.7, 0.3);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), toonMat(0x0f172a));
      pupil.position.set(sx, 0.7, 0.39);
      g.add(bulb, white, pupil);
    }
  } else if (hat === 'crown') {
    const gold = toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.45 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.24, 12), gold);
    base.position.y = 0.64;
    g.add(base);
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.34, 4), gold);
      spike.position.set(Math.cos(ang) * 0.34, 0.88, Math.sin(ang) * 0.34);
      g.add(spike);
    }
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), toonMat(0xef4444, { emissive: 0xef4444, emissiveIntensity: 0.5 }));
    gem.position.set(0, 0.68, 0.42);
    g.add(gem);
  } else if (hat === 'sunglasses') {
    const dark = toonMat(0x0f172a);
    const frame = toonMat(0xfacc15);
    const lensL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), dark);
    lensL.position.set(-0.22, 0.06, 0.56);
    const lensR = lensL.clone();
    lensR.position.x = 0.22;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.08), frame);
    bridge.position.set(0, 0.08, 0.57);
    g.add(lensL, lensR, bridge);
  } else if (hat === 'angel_halo') {
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.075, 10, 24),
      toonMat(0xfef08a, { emissive: 0xfacc15, emissiveIntensity: 0.8 })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.88;
    g.add(halo);
  } else if (hat === 'chef_hat') {
    const white = toonMat(0xffffff);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.44, 0.26, 14), white);
    band.position.y = 0.64;
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 12), white);
    puff.scale.set(1.05, 0.85, 1.05);
    puff.position.y = 0.96;
    g.add(band, puff);
  } else if (hat === 'headphones') {
    const cyan = toonMat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.4 });
    const dark = toonMat(0x1e293b);
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.06, 8, 20, Math.PI), dark);
    arc.position.y = 0.06;
    g.add(arc);
    for (const sx of [-0.62, 0.62]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.14, 12), cyan);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(sx, 0.02, 0);
      g.add(cup);
    }
  } else if (hat === 'wizard_hat') {
    const purple = toonMat(0x7c3aed);
    const gold = toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.4 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.07, 18), purple);
    brim.position.y = 0.48;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.05, 14), purple);
    cone.position.set(0, 1.02, -0.05);
    cone.rotation.x = -0.15;
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), gold);
    star.position.set(0, 0.82, 0.36);
    g.add(brim, cone, star);
  }
  return g;
}

function createSkateboardMesh(): THREE.Group {
  const g = new THREE.Group();
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.1, 1.85),
    toonMat(0x06b6d4, { emissive: 0x0891b2, emissiveIntensity: 0.2 })
  );
  deck.position.y = 0.2;
  deck.castShadow = true;
  g.add(deck);

  // Yellow racing stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 1.65), toonMat(0xfacc15));
  stripe.position.y = 0.205;
  g.add(stripe);

  // Curved nose & tail kicks
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.09, 0.26), toonMat(0xf43f5e));
  nose.position.set(0, 0.24, 0.96);
  nose.rotation.x = -0.35;
  const tail = nose.clone();
  tail.position.set(0, 0.24, -0.96);
  tail.rotation.x = 0.35;
  g.add(nose, tail);

  // 4 neon wheels
  const wheelGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.12, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.35 });
  for (const wx of [-0.28, 0.28]) {
    for (const wz of [-0.56, 0.56]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0.11, wz);
      g.add(w);
    }
  }
  return g;
}

export function createSDCharacter(opts: SDCharacterOptions): SDCharacterRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const scale =
    opts.scale ??
    (opts.archetype === 'boss'
      ? 1.45
      : opts.archetype === 'kid'
        ? 0.78
        : opts.archetype === 'elder'
          ? 0.92
          : 1.0);
  root.scale.setScalar(scale);

  const skinColor = opts.skinColor ?? 0xffe2c6;
  const shirtColor =
    opts.shirtColor ??
    (opts.archetype === 'player'
      ? 0x38bdf8
      : opts.archetype === 'police'
        ? 0x1d4ed8
        : opts.archetype === 'boss'
          ? 0x3b0764
          : opts.archetype === 'thief'
            ? 0x1f2937
            : opts.archetype === 'elder'
              ? 0xc084fc
              : CIVILIAN_SHIRTS[Math.floor(Math.random() * CIVILIAN_SHIRTS.length)]);

  const pantsColor =
    opts.pantsColor ??
    (opts.archetype === 'player'
      ? 0x1e3a8a
      : opts.archetype === 'police'
        ? 0x172554
        : opts.archetype === 'boss'
          ? 0x1e1b4b
          : opts.archetype === 'thief'
            ? 0x111827
            : CIVILIAN_PANTS[Math.floor(Math.random() * CIVILIAN_PANTS.length)]);

  const hairColor =
    opts.hairColor ??
    (opts.archetype === 'player'
      ? 0x3b2314
      : opts.archetype === 'elder'
        ? 0xe2e8f0
        : opts.archetype === 'boss'
          ? 0x0f172a
          : opts.archetype === 'thief'
            ? 0x111827
            : HAIR_COLORS[Math.floor(Math.random() * HAIR_COLORS.length)]);

  const skinMat = toonMat(skinColor);
  const shirtMat = toonMat(shirtColor);
  const pantsMat = toonMat(pantsColor);
  const hairMat = toonMat(hairColor);
  const shoeMat = toonMat(opts.archetype === 'player' ? 0xef4444 : opts.archetype === 'boss' ? 0xfacc15 : 0x334155);
  const whiteMat = toonMat(0xffffff);

  // --- Soft Ground Shadow Blob ---
  const shadowGeo = new THREE.CircleGeometry(0.62, 20);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x0f172a,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const shadowBlob = new THREE.Mesh(shadowGeo, shadowMat);
  shadowBlob.rotation.x = -Math.PI / 2;
  shadowBlob.position.y = 0.03;
  root.add(shadowBlob);

  // --- Golden Streak Aura (player only) ---
  let streakAura: THREE.Mesh | undefined;
  if (opts.archetype === 'player') {
    streakAura = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 1.05, 24),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      })
    );
    streakAura.rotation.x = -Math.PI / 2;
    streakAura.position.y = 0.08;
    streakAura.visible = false;
    root.add(streakAura);
  }

  // --- Skateboard (player only) ---
  let skateboard: THREE.Group | undefined;
  if (opts.archetype === 'player') {
    skateboard = createSkateboardMesh();
    skateboard.visible = false;
    root.add(skateboard);
  }

  // --- Legs ---
  const makeLeg = (x: number): { group: THREE.Group; turboShoe?: THREE.Mesh } => {
    const legGroup = new THREE.Group();
    legGroup.position.set(x, 0.56, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.22, 6, 12), pantsMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    legGroup.add(thigh);

    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.175, 12, 10), shoeMat);
    shoe.scale.set(0.95, 0.72, 1.32);
    shoe.position.set(0, -0.44, 0.06);
    shoe.castShadow = true;
    legGroup.add(shoe);

    let turboShoe: THREE.Mesh | undefined;
    if (opts.archetype === 'player') {
      const turboMat = toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.35 });
      turboShoe = new THREE.Mesh(new THREE.SphereGeometry(0.205, 12, 10), turboMat);
      turboShoe.scale.set(1.0, 0.78, 1.45);
      turboShoe.position.set(0, -0.44, 0.08);
      turboShoe.visible = false;
      legGroup.add(turboShoe);
    }

    bodyGroup.add(legGroup);
    return { group: legGroup, turboShoe };
  };

  const leftLegData = makeLeg(-0.2);
  const rightLegData = makeLeg(0.2);

  // --- Torso ---
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.72, 14), shirtMat);
  torso.position.y = 0.88;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  let cape: THREE.Mesh | undefined;

  if (opts.archetype === 'player') {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.07, 8, 16), toonMat(0xfef08a));
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.22;
    bodyGroup.add(collar);

    const starEmblem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.25 })
    );
    starEmblem.position.set(0, 0.96, 0.34);
    starEmblem.scale.set(1, 1, 0.4);
    bodyGroup.add(starEmblem);

    const capeGeo = new THREE.PlaneGeometry(0.76, 0.92, 4, 4);
    capeGeo.translate(0, -0.46, 0);
    cape = new THREE.Mesh(capeGeo, toonMat(0xef4444, { side: THREE.DoubleSide }));
    cape.position.set(0, 1.2, -0.32);
    cape.rotation.x = 0.25;
    cape.castShadow = true;
    cape.visible = false;
    bodyGroup.add(cape);
  } else if (opts.archetype === 'boss') {
    // Tuxedo white shirt V-front & golden bowtie + royal purple cape!
    const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.48, 0.08), whiteMat);
    shirtFront.position.set(0, 0.98, 0.34);
    const bowtie = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.13, 0),
      toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.35 })
    );
    bowtie.scale.set(1.5, 0.65, 0.5);
    bowtie.position.set(0, 1.15, 0.4);
    bodyGroup.add(shirtFront, bowtie);

    const capeGeo = new THREE.PlaneGeometry(0.95, 1.15, 4, 4);
    capeGeo.translate(0, -0.58, 0);
    cape = new THREE.Mesh(
      capeGeo,
      toonMat(0x9333ea, { emissive: 0x581c87, emissiveIntensity: 0.2, side: THREE.DoubleSide })
    );
    cape.position.set(0, 1.22, -0.34);
    cape.rotation.x = 0.3;
    cape.castShadow = true;
    bodyGroup.add(cape);
  } else if (opts.archetype === 'police') {
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 10), toonMat(0xfacc15));
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0.14, 1.0, 0.34);
    bodyGroup.add(badge);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.41, 0.1, 14), toonMat(0x111827));
    belt.position.y = 0.62;
    bodyGroup.add(belt);
  } else if (opts.archetype === 'thief') {
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.355, 0.375, 0.13, 14), whiteMat);
    stripe.position.y = 0.92;
    const stripe2 = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.395, 0.11, 14), whiteMat);
    stripe2.position.y = 0.72;
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), toonMat(0xd6b67c));
    sack.scale.set(1, 1.15, 0.9);
    sack.position.set(0, 0.95, -0.45);
    sack.castShadow = true;
    bodyGroup.add(stripe, stripe2, sack);
  } else {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.055, 8, 16), whiteMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.21;
    bodyGroup.add(collar);
  }

  // --- Arms ---
  const makeArm = (side: -1 | 1): { group: THREE.Group; glove?: THREE.Mesh } => {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.44, 1.14, 0);

    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.22, 6, 10), shirtMat);
    sleeve.position.y = -0.18;
    sleeve.castShadow = true;
    armGroup.add(sleeve);

    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.135, 10, 10),
      opts.archetype === 'boss' ? whiteMat : skinMat
    );
    hand.position.y = -0.38;
    hand.castShadow = true;
    armGroup.add(hand);

    let glove: THREE.Mesh | undefined;
    if (opts.archetype === 'player') {
      glove = new THREE.Mesh(
        new THREE.SphereGeometry(0.23, 12, 12),
        toonMat(0xef4444, { emissive: 0x991b1b, emissiveIntensity: 0.15 })
      );
      glove.position.set(0, -0.42, 0.04);
      glove.visible = false;
      glove.castShadow = true;
      armGroup.add(glove);
    }

    bodyGroup.add(armGroup);
    return { group: armGroup, glove };
  };

  const leftArmData = makeArm(-1);
  const rightArmData = makeArm(1);

  // Cute Colorful 3D Umbrella for Civilians during Rain!
  let umbrella: THREE.Group | undefined;
  if (opts.archetype === 'civilian' || opts.archetype === 'elder' || opts.archetype === 'kid') {
    umbrella = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.55, 6), toonMat(0x475569));
    stick.position.y = 0.72;
    const umbrellaColors = [0xf43f5e, 0x38bdf8, 0xfacc15, 0xa855f7, 0x34d399];
    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.45),
      toonMat(umbrellaColors[Math.floor(Math.random() * umbrellaColors.length)], { side: THREE.DoubleSide })
    );
    canopy.position.y = 1.1;
    canopy.castShadow = true;
    umbrella.add(stick, canopy);
    umbrella.position.set(0, -0.3, 0.16);
    umbrella.visible = false;
    rightArmData.group.add(umbrella);
  }

  let speedLightningGroup: THREE.Group | undefined;
  let feverCoreGroup: THREE.Group | undefined;
  let fortuneStarsGroup: THREE.Group | undefined;
  let heartArmorGroup: THREE.Group | undefined;
  let powerMuscleL: THREE.Group | undefined;
  let powerMuscleR: THREE.Group | undefined;

  if (opts.archetype === 'player') {
    // 💪 Power Skill Visual: Visible Shoulder/Bicep Muscles & Golden Wristbands on Arms!
    const buildArmMuscle = (side: -1 | 1) => {
      const mg = new THREE.Group();
      const delt = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 10), shirtMat);
      delt.position.set(side * 0.04, 0.02, 0);
      delt.castShadow = true;
      const bicep = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), shirtMat);
      bicep.position.set(side * 0.03, -0.16, 0.03);
      const wrist = new THREE.Mesh(
        new THREE.TorusGeometry(0.14, 0.038, 6, 12),
        toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.65 })
      );
      wrist.rotation.x = Math.PI / 2;
      wrist.position.set(0, -0.32, 0);
      wrist.name = 'power_wrist';
      wrist.visible = false;
      mg.add(delt, bicep, wrist);
      mg.visible = false;
      return mg;
    };
    powerMuscleL = buildArmMuscle(-1);
    powerMuscleR = buildArmMuscle(1);
    leftArmData.group.add(powerMuscleL);
    rightArmData.group.add(powerMuscleR);

    // 💨 Speed Skill Visual: Crackling Electric Blue Lightning Zig-Zag Bolts around body/feet!
    speedLightningGroup = new THREE.Group();
    const boltMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const boltCoreMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    for (let i = 0; i < 6; i++) {
      const bolt = new THREE.Group();
      const ang = (i / 6) * Math.PI * 2;
      const rad = 0.66 + (i % 2) * 0.14;
      const seg1 = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.36, 0.055), boltMat);
      seg1.rotation.z = 0.42;
      seg1.position.set(0, 0.16, 0);
      const seg2 = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.34, 0.055), boltCoreMat);
      seg2.rotation.z = -0.45;
      seg2.position.set(0.07, -0.06, 0);
      const seg3 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.28, 0.045), boltMat);
      seg3.rotation.z = 0.38;
      seg3.position.set(0.02, -0.26, 0);
      bolt.add(seg1, seg2, seg3);
      bolt.position.set(Math.cos(ang) * rad, 0.48 + (i % 3) * 0.34, Math.sin(ang) * rad);
      bolt.visible = false;
      speedLightningGroup.add(bolt);
    }
    speedLightningGroup.visible = false;
    root.add(speedLightningGroup);

    // ⚡ Fever Skill Visual: Glowing Arc Reactor Core on Hero Chest!
    feverCoreGroup = new THREE.Group();
    feverCoreGroup.position.set(0, 0.96, 0.36);
    const coreGem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12),
      toonMat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 1.1 })
    );
    coreGem.rotation.x = Math.PI / 2;
    const coreRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.026, 6, 16),
      toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.85 })
    );
    coreRing.name = 'fever_ring';
    coreRing.visible = false;
    feverCoreGroup.add(coreGem, coreRing);
    feverCoreGroup.visible = false;
    bodyGroup.add(feverCoreGroup);

    // 🍀 Fortune Skill Visual: Orbiting Golden Lucky Stars!
    fortuneStarsGroup = new THREE.Group();
    fortuneStarsGroup.position.y = 1.42;
    const luckMat = toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.85 });
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), luckMat);
      star.position.set(Math.cos(ang) * 0.92, (i % 2) * 0.15, Math.sin(ang) * 0.92);
      star.visible = false;
      fortuneStarsGroup.add(star);
    }
    fortuneStarsGroup.visible = false;
    root.add(fortuneStarsGroup);

    // 💖 Max Hearts Skill Visual: Golden Heart Armor Pauldrons & Radiant Halo!
    heartArmorGroup = new THREE.Group();
    const armorGold = toonMat(0xfacc15, { emissive: 0xd97706, emissiveIntensity: 0.45 });
    const armorRuby = toonMat(0xf43f5e, { emissive: 0xe11d48, emissiveIntensity: 0.75 });
    const chestHeart = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), armorRuby);
    chestHeart.position.set(0, 1.15, 0.36);
    chestHeart.scale.set(1.1, 1.1, 0.45);
    chestHeart.name = 'ha_lv1';
    const pauldronL = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), armorGold);
    pauldronL.position.set(-0.46, 1.24, 0);
    pauldronL.name = 'ha_lv2_l';
    const pauldronR = pauldronL.clone();
    pauldronR.position.x = 0.46;
    pauldronR.name = 'ha_lv2_r';
    const backHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.045, 8, 22),
      toonMat(0xf43f5e, { emissive: 0xfacc15, emissiveIntensity: 0.75 })
    );
    backHalo.position.set(0, 1.38, -0.36);
    backHalo.name = 'ha_lv3';
    heartArmorGroup.add(chestHeart, pauldronL, pauldronR, backHalo);
    heartArmorGroup.visible = false;
    bodyGroup.add(heartArmorGroup);
  }

  let stopSignProp: THREE.Group | undefined;
  let gunProp: THREE.Group | undefined;
  let gunBodyMat: THREE.MeshToonMaterial | undefined;
  let gunTipMat: THREE.MeshToonMaterial | undefined;
  let carryBag: THREE.Group | undefined;
  if (opts.archetype === 'player') {
    stopSignProp = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.05, 8), toonMat(0xe2e8f0));
    stick.position.y = 0.42;
    const oct = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.07, 8), toonMat(0xef4444));
    oct.rotation.x = Math.PI / 2;
    oct.position.y = 0.98;
    const octRim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.035, 6, 8), whiteMat);
    octRim.position.set(0, 0.98, 0.04);
    stopSignProp.add(stick, oct, octRim);
    stopSignProp.position.set(0, -0.35, 0.25);
    stopSignProp.visible = false;
    rightArmData.group.add(stopSignProp);

    // Cute 3D Cartoon Blaster held in right hand when Gun Aim Mode is active!
    gunProp = new THREE.Group();
    gunBodyMat = toonMat(0x38bdf8, { emissive: 0x0284c7, emissiveIntensity: 0.25 });
    gunTipMat = toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.65 });
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.16), toonMat(0x334155));
    grip.position.set(0, -0.1, 0);
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.68), gunBodyMat);
    barrel.position.set(0, 0.06, 0.22);
    barrel.castShadow = true;
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.18, 10), gunTipMat);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.06, 0.58);
    const tank = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), gunTipMat);
    tank.position.set(0, 0.21, 0.15);
    gunProp.add(grip, barrel, muzzle, tank);
    gunProp.position.set(0, -0.4, 0.12);
    gunProp.rotation.x = Math.PI / 2;
    gunProp.visible = false;
    rightArmData.group.add(gunProp);

    carryBag = new THREE.Group();
    const wallet = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.22, 0.12),
      toonMat(0xf59e0b, { emissive: 0xd97706, emissiveIntensity: 0.3 })
    );
    const bill = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.04), toonMat(0x22c55e));
    bill.position.set(0.04, 0.12, 0);
    bill.rotation.z = -0.2;
    carryBag.add(wallet, bill);
    carryBag.position.set(0, -0.36, 0.24);
    carryBag.visible = false;
    leftArmData.group.add(carryBag);
  }

  // --- Big Cute SD Head ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.72, 0);
  bodyGroup.add(headGroup);

  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.56, 22, 18), skinMat);
  headSphere.scale.set(1.04, 0.96, 1.0);
  headSphere.castShadow = true;
  headSphere.receiveShadow = true;
  headGroup.add(headSphere);

  const earGeo = new THREE.SphereGeometry(0.11, 10, 10);
  const leftEar = new THREE.Mesh(earGeo, skinMat);
  leftEar.position.set(-0.56, -0.02, 0.0);
  const rightEar = new THREE.Mesh(earGeo, skinMat);
  rightEar.position.set(0.56, -0.02, 0.0);
  headGroup.add(leftEar, rightEar);

  const defaultMood: FaceMood =
    opts.archetype === 'thief' || opts.archetype === 'boss'
      ? 'thief'
      : opts.archetype === 'elder'
        ? 'elder'
        : opts.archetype === 'police'
          ? 'police'
          : 'happy';

  const faceMat = new THREE.MeshBasicMaterial({
    map: getFaceTexture(defaultMood),
    transparent: true,
    depthWrite: false,
  });
  const faceGeo = new THREE.SphereGeometry(
    0.575,
    18,
    14,
    -Math.PI * 0.34,
    Math.PI * 0.68,
    Math.PI * 0.24,
    Math.PI * 0.56
  );
  const faceMesh = new THREE.Mesh(faceGeo, faceMat);
  faceMesh.rotation.y = Math.PI / 2;
  faceMesh.scale.set(1.04, 0.96, 1.0);
  headGroup.add(faceMesh);

  // Hair & Hats
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.59, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hairCap.scale.set(1.05, 0.98, 1.04);
  hairCap.position.y = 0.04;
  hairCap.castShadow = true;
  headGroup.add(hairCap);

  const backHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.56, 14, 12, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.48),
    hairMat
  );
  backHair.position.set(0, -0.04, -0.09);
  headGroup.add(backHair);

  let headKitten: THREE.Group | undefined;
  let playerHairSlot: THREE.Group | undefined;
  let skirtMesh: THREE.Mesh | undefined;
  let girlLashGroup: THREE.Group | undefined;

  if (opts.archetype === 'player') {
    // Cute pleated skirt flare toggled when gender === 'girl'
    skirtMesh = new THREE.Mesh(new THREE.ConeGeometry(0.49, 0.38, 16, 1, true), pantsMat);
    skirtMesh.position.set(0, 0.64, 0);
    skirtMesh.visible = false;
    bodyGroup.add(skirtMesh);

    // Subtle cute eyelashes + extra rosy cheeks for girl style
    girlLashGroup = new THREE.Group();
    const lashMat = toonMat(0x1e293b);
    const blushMat = toonMat(0xfb7185, { transparent: true, opacity: 0.55 });
    for (const sx of [-1, 1]) {
      const lash = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.03), lashMat);
      lash.position.set(sx * 0.25, 0.06, 0.55);
      lash.rotation.z = sx * 0.32;
      const blush = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), blushMat);
      blush.scale.set(1.2, 0.6, 0.3);
      blush.position.set(sx * 0.31, -0.1, 0.51);
      girlLashGroup.add(lash, blush);
    }
    girlLashGroup.visible = false;
    headGroup.add(girlLashGroup);

    playerHairSlot = new THREE.Group();
    headGroup.add(playerHairSlot);

    // Cute rescued kitten rides right on top of the player's head!
    headKitten = createCuteKitten(0xfb923c);
    headKitten.position.set(0, 0.56, 0.05);
    headKitten.scale.setScalar(0.88);
    headKitten.visible = false;
    headGroup.add(headKitten);
  } else if (opts.archetype === 'boss') {
    // Tall Phantom Thief Top Hat with gleaming gold ribbon!
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.08, 20), toonMat(0x111827));
    brim.position.y = 0.48;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.48, 0.78, 18), toonMat(0x1f2937));
    crown.position.y = 0.88;
    crown.castShadow = true;
    const goldBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.51, 0.5, 0.14, 18),
      toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.45 })
    );
    goldBand.position.y = 0.58;
    headGroup.add(brim, crown, goldBand);
  } else if (opts.archetype === 'police') {
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.46, 0.26, 16), toonMat(0x1e3a8a));
    capTop.position.y = 0.56;
    capTop.castShadow = true;
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.54, 0.06, 16, 1, false, -0.9, 1.8),
      toonMat(0x0f172a)
    );
    visor.position.set(0, 0.44, 0.18);
    const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), toonMat(0xfacc15));
    emblem.position.set(0, 0.57, 0.5);
    headGroup.add(capTop, visor, emblem);
  } else if (opts.archetype === 'thief') {
    const beanie = new THREE.Mesh(
      new THREE.SphereGeometry(0.61, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
      toonMat(0x111827)
    );
    beanie.position.y = 0.08;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.57, 0.075, 8, 20), toonMat(0x374151));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.26;
    headGroup.add(beanie, rim);
  } else if (opts.archetype === 'elder') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), hairMat);
    bun.position.set(0, 0.62, -0.18);
    headGroup.add(bun);
  } else if (opts.archetype === 'kid') {
    const kidCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.59, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.48),
      toonMat(0xfacc15)
    );
    kidCap.position.y = 0.12;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.05, 18), toonMat(0xeab308));
    brim.position.y = 0.34;
    headGroup.add(kidCap, brim);
  } else {
    for (let i = -1; i <= 1; i++) {
      const bang = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), hairMat);
      bang.position.set(i * 0.22, 0.38, 0.45);
      headGroup.add(bang);
    }
  }

  // --- Player Wearable Hat Slot ---
  let hatSlot: THREE.Group | undefined;
  let setHat: ((hat: HatId) => void) | undefined;

  if (opts.archetype === 'player') {
    hatSlot = new THREE.Group();
    headGroup.add(hatSlot);

    setHat = (hat: HatId) => {
      if (!hatSlot) return;
      while (hatSlot.children.length > 0) hatSlot.remove(hatSlot.children[0]);
      const mesh = buildHatMesh(hat);
      if (mesh) hatSlot.add(mesh);
    };
  }

  // --- Dizzy Star Halo ---
  const dizzyHalo = new THREE.Group();
  dizzyHalo.position.set(0, opts.archetype === 'boss' ? 1.32 : 0.82, 0);
  const starMat = toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.5 });
  for (let i = 0; i < 4; i++) {
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), starMat);
    const ang = (i / 4) * Math.PI * 2;
    star.position.set(Math.cos(ang) * 0.55, 0, Math.sin(ang) * 0.55);
    dizzyHalo.add(star);
  }
  dizzyHalo.visible = false;
  headGroup.add(dizzyHalo);

  // --- 3D Radar Guide Arrow (player only) ---
  let radarArrow: THREE.Group | undefined;
  if (opts.archetype === 'player') {
    radarArrow = new THREE.Group();
    radarArrow.position.set(0, 3.1, 0);
    const arrowMat = toonMat(0x22c55e, { emissive: 0x16a34a, emissiveIntensity: 0.45 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.48, 8), arrowMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.z = 0.28;
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.36, 8), arrowMat);
    tail.rotation.x = Math.PI / 2;
    tail.position.z = -0.1;
    radarArrow.add(cone, tail);
    radarArrow.visible = false;
    root.add(radarArrow);
  }

  let walkPhase = Math.random() * Math.PI * 2;
  let currentMood: FaceMood = defaultMood;

  const setMood = (mood: FaceMood) => {
    if (mood === currentMood) return;
    currentMood = mood;
    faceMat.map = getFaceTexture(mood);
    faceMat.needsUpdate = true;
  };

  const setDizzy = (active: boolean) => {
    dizzyHalo.visible = active;
  };

  const animate = (
    dt: number,
    speedRatio: number,
    isAirborne: boolean,
    punchProgress: number,
    dizzy: boolean,
    comboStep = 1,
    onSkateboard = false,
    isDashing = false
  ) => {
    const moving = speedRatio > 0.08;
    const freq = moving ? 8 + speedRatio * 6.5 : 2.6;
    walkPhase += dt * freq;

    if (streakAura && streakAura.visible) {
      streakAura.rotation.z += dt * 2.5;
      const pulse = 1 + Math.sin(walkPhase * 1.4) * 0.1;
      streakAura.scale.setScalar(pulse);
    }

    if (dizzy) {
      dizzyHalo.visible = true;
      dizzyHalo.rotation.y += dt * 5.2;
      headGroup.rotation.z = Math.sin(walkPhase * 1.4) * 0.18;
      bodyGroup.position.y = Math.abs(Math.sin(walkPhase)) * 0.04;
      leftArmData.group.rotation.x = -0.5;
      rightArmData.group.rotation.x = -0.5;
      return;
    }

    headGroup.rotation.z *= 0.85;

    if (onSkateboard) {
      // Cool skater stance standing on top of board!
      bodyGroup.position.y = 0.28 + Math.sin(walkPhase * 0.7) * 0.025;
      bodyGroup.rotation.y = 0.35;
      bodyGroup.rotation.x = Math.min(0.18, speedRatio * 0.1);
      leftLegData.group.rotation.x = -0.15;
      rightLegData.group.rotation.x = 0.15;
      leftArmData.group.rotation.x = -0.35;
      leftArmData.group.rotation.z = 0.55;
      rightArmData.group.rotation.x = -0.35;
      rightArmData.group.rotation.z = -0.55;
    } else if (isDashing) {
      // Hero flying lunge pose!
      bodyGroup.position.y = 0.25;
      bodyGroup.rotation.x = 0.45;
      leftArmData.group.rotation.x = -1.6;
      rightArmData.group.rotation.x = -1.6;
      leftLegData.group.rotation.x = 0.7;
      rightLegData.group.rotation.x = 0.7;
    } else if (isAirborne) {
      leftLegData.group.rotation.x = 0.55;
      rightLegData.group.rotation.x = -0.45;
      leftArmData.group.rotation.x = -1.2;
      rightArmData.group.rotation.x = -1.2;
      bodyGroup.position.y = 0;
      leftArmData.group.rotation.z *= 0.8;
      rightArmData.group.rotation.z *= 0.8;
    } else if (moving) {
      const swing = Math.sin(walkPhase) * Math.min(1.15, 0.5 + speedRatio * 0.55);
      leftLegData.group.rotation.x = swing;
      rightLegData.group.rotation.x = -swing;
      leftArmData.group.rotation.x = -swing * 0.85;
      rightArmData.group.rotation.x = swing * 0.85;
      leftArmData.group.rotation.z *= 0.8;
      rightArmData.group.rotation.z *= 0.8;
      bodyGroup.position.y = Math.abs(Math.sin(walkPhase)) * 0.14 * Math.min(1.2, speedRatio);
      bodyGroup.rotation.x = Math.min(0.22, speedRatio * 0.14);
      headGroup.rotation.y = Math.sin(walkPhase) * 0.06;
    } else {
      leftLegData.group.rotation.x *= 0.8;
      rightLegData.group.rotation.x *= 0.8;
      leftArmData.group.rotation.x = Math.sin(walkPhase) * 0.06;
      rightArmData.group.rotation.x = -Math.sin(walkPhase) * 0.06;
      leftArmData.group.rotation.z *= 0.8;
      rightArmData.group.rotation.z *= 0.8;
      bodyGroup.position.y = Math.sin(walkPhase) * 0.03;
      bodyGroup.rotation.x *= 0.85;
      headGroup.rotation.y *= 0.85;
    }

    // 3-Hit Punch Combo Animations!
    if (punchProgress > 0) {
      const p = Math.sin(punchProgress * Math.PI);
      if (comboStep === 1) {
        // Left Jab
        leftArmData.group.rotation.x = -1.65 * p;
        leftArmData.group.position.z = 0.36 * p;
        bodyGroup.rotation.y = 0.38 * p;
      } else if (comboStep === 2) {
        // Right Cross
        rightArmData.group.rotation.x = -1.75 * p;
        rightArmData.group.position.z = 0.42 * p;
        bodyGroup.rotation.y = -0.45 * p;
      } else {
        // Hit 3: SKY UPPERCUT!!
        rightArmData.group.rotation.x = -2.85 * p;
        rightArmData.group.position.z = 0.35 * p;
        leftArmData.group.rotation.x = 0.65 * p;
        bodyGroup.position.y += 0.38 * p;
        bodyGroup.rotation.y = -0.75 * p;
      }
    } else {
      leftArmData.group.position.z *= 0.75;
      rightArmData.group.position.z *= 0.75;
      if (!onSkateboard) bodyGroup.rotation.y *= 0.8;
    }

    // Raise right arm when holding Stop Sign, Gun Blaster, or Umbrella!
    if (stopSignProp && stopSignProp.visible) {
      rightArmData.group.rotation.x = -2.4;
      rightArmData.group.rotation.z = -0.2;
    } else if (gunProp && gunProp.visible) {
      rightArmData.group.rotation.x = -1.55;
      rightArmData.group.rotation.z = -0.06;
    } else if (umbrella && umbrella.visible) {
      rightArmData.group.rotation.x = -1.25;
      rightArmData.group.rotation.z = -0.15;
    }

    // Animate Visible Skill Progression Effects!
    if (speedLightningGroup && speedLightningGroup.visible) {
      speedLightningGroup.rotation.y += dt * (4.5 + speedRatio * 7.5);
      speedLightningGroup.children.forEach((bolt, i) => {
        if (!bolt.visible) return;
        bolt.position.y = 0.4 + Math.abs(Math.sin(walkPhase * 2.2 + i * 1.4)) * 0.95;
        bolt.scale.setScalar(0.85 + Math.abs(Math.sin(walkPhase * 4.5 + i)) * 0.45);
      });
    }
    if (fortuneStarsGroup && fortuneStarsGroup.visible) {
      fortuneStarsGroup.rotation.y += dt * 1.9;
      fortuneStarsGroup.children.forEach((st, i) => {
        if (!st.visible) return;
        st.rotation.y += dt * 4;
        st.position.y = Math.sin(walkPhase * 1.4 + i * 2.1) * 0.18;
      });
    }
    if (feverCoreGroup && feverCoreGroup.visible) {
      const fRing = feverCoreGroup.getObjectByName('fever_ring');
      if (fRing && fRing.visible) fRing.rotation.z += dt * 3.5;
    }

    // Wave Cape (player or boss!)
    if (cape && cape.visible) {
      cape.rotation.x = 0.25 + speedRatio * 0.65 + Math.sin(walkPhase * 1.6) * 0.14;
    }
  };

  const setSkillVisuals = (skills: Partial<Record<SkillUpgradeId, number>>) => {
    const powerLv = Math.max(0, skills.power ?? 0);
    const speedLv = Math.max(0, skills.speed ?? 0);
    const feverLv = Math.max(0, skills.fever ?? 0);
    const fortuneLv = Math.max(0, skills.fortune ?? 0);
    const heartLv = Math.max(0, skills.max_hearts ?? 0);

    // 💪 Power -> Bigger muscular arms, broader shoulders, and golden wristbands at Lv.5+!
    const armBulk = 1 + powerLv * 0.065;
    leftArmData.group.scale.set(armBulk, 1 + powerLv * 0.018, armBulk);
    rightArmData.group.scale.set(armBulk, 1 + powerLv * 0.018, armBulk);
    const chestBulk = 1 + powerLv * 0.032 + heartLv * 0.025;
    torso.scale.set(chestBulk, 1 + heartLv * 0.025, chestBulk);
    const armX = 0.44 + powerLv * 0.014;
    leftArmData.group.position.x = -armX;
    rightArmData.group.position.x = armX;

    for (const pm of [powerMuscleL, powerMuscleR]) {
      if (!pm) continue;
      pm.visible = powerLv >= 1;
      pm.scale.setScalar(0.82 + powerLv * 0.06);
      const wrist = pm.getObjectByName('power_wrist');
      if (wrist) wrist.visible = powerLv >= 5;
    }

    // 💨 Speed -> Crackling blue lightning bolts around body (more bolts as level increases!)
    if (speedLightningGroup) {
      speedLightningGroup.visible = speedLv >= 1;
      const boltCount = speedLv >= 7 ? 6 : speedLv >= 4 ? 4 : speedLv >= 1 ? 2 : 0;
      speedLightningGroup.children.forEach((b, i) => {
        b.visible = i < boltCount;
      });
    }

    // ⚡ Fever -> Glowing Arc Reactor on chest!
    if (feverCoreGroup) {
      feverCoreGroup.visible = feverLv >= 1;
      feverCoreGroup.scale.setScalar(0.82 + feverLv * 0.055);
      const fRing = feverCoreGroup.getObjectByName('fever_ring');
      if (fRing) fRing.visible = feverLv >= 5;
    }

    // 🍀 Fortune -> Orbiting Golden Lucky Stars!
    if (fortuneStarsGroup) {
      fortuneStarsGroup.visible = fortuneLv >= 1;
      const starCount = fortuneLv >= 7 ? 3 : fortuneLv >= 4 ? 2 : fortuneLv >= 1 ? 1 : 0;
      fortuneStarsGroup.children.forEach((st, i) => {
        st.visible = i < starCount;
      });
    }

    // 💖 Max Hearts -> Golden Heart Armor Pauldrons & Radiant Halo!
    if (heartArmorGroup) {
      heartArmorGroup.visible = heartLv >= 1;
      const lv1 = heartArmorGroup.getObjectByName('ha_lv1');
      const lv2l = heartArmorGroup.getObjectByName('ha_lv2_l');
      const lv2r = heartArmorGroup.getObjectByName('ha_lv2_r');
      const lv3 = heartArmorGroup.getObjectByName('ha_lv3');
      if (lv1) lv1.visible = heartLv >= 1;
      if (lv2l) lv2l.visible = heartLv >= 2;
      if (lv2r) lv2r.visible = heartLv >= 2;
      if (lv3) lv3.visible = heartLv >= 3;
    }
  };

  const setHeldGun = (kind: 'water' | 'star' | null) => {
    if (!gunProp || !gunBodyMat || !gunTipMat) return;
    gunProp.visible = kind !== null;
    if (kind === 'star') {
      gunBodyMat.color.setHex(0xec4899);
      gunBodyMat.emissive.setHex(0xbe185d);
      gunTipMat.color.setHex(0xfde047);
      gunTipMat.emissive.setHex(0xf59e0b);
    } else if (kind === 'water') {
      gunBodyMat.color.setHex(0x38bdf8);
      gunBodyMat.emissive.setHex(0x0284c7);
      gunTipMat.color.setHex(0x7dd3fc);
      gunTipMat.emissive.setHex(0x0ea5e9);
    }
  };

  const setAppearance = (app: CharacterAppearance) => {
    shirtMat.color.setHex(app.shirtColor);
    hairMat.color.setHex(app.hairColor);
    if (skirtMesh) skirtMesh.visible = app.gender === 'girl';
    if (girlLashGroup) girlLashGroup.visible = app.gender === 'girl';

    if (!playerHairSlot) return;
    while (playerHairSlot.children.length > 0) {
      playerHairSlot.remove(playerHairSlot.children[0]);
    }

    const accentMat = toonMat(app.gender === 'girl' ? 0xf472b6 : 0xef4444);

    if (app.hairStyle === 'spiky') {
      for (let i = -2; i <= 2; i++) {
        const bang = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.27, 7), hairMat);
        bang.position.set(i * 0.14, 0.34, 0.49 - Math.abs(i) * 0.05);
        bang.rotation.x = Math.PI + 0.25;
        bang.rotation.z = i * 0.12;
        playerHairSlot.add(bang);
      }
      const ahoge = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.32, 7), hairMat);
      ahoge.position.set(0.04, 0.68, 0.06);
      ahoge.rotation.z = -0.45;
      playerHairSlot.add(ahoge);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.57, 0.05, 8, 22), accentMat);
      band.rotation.x = Math.PI / 2 - 0.15;
      band.position.y = 0.26;
      playerHairSlot.add(band);
    } else if (app.hairStyle === 'bob') {
      for (let i = -2; i <= 2; i++) {
        const bang = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), hairMat);
        bang.position.set(i * 0.16, 0.36, 0.47 - Math.abs(i) * 0.04);
        playerHairSlot.add(bang);
      }
      for (const sx of [-1, 1]) {
        const sideLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.42, 6, 8), hairMat);
        sideLock.position.set(sx * 0.52, -0.1, 0.14);
        playerHairSlot.add(sideLock);
      }
      const clip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.06), accentMat);
      clip.position.set(0.34, 0.35, 0.5);
      clip.rotation.z = -0.25;
      playerHairSlot.add(clip);
    } else if (app.hairStyle === 'twintails') {
      for (let i = -1; i <= 1; i++) {
        const bang = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), hairMat);
        bang.position.set(i * 0.2, 0.36, 0.48);
        playerHairSlot.add(bang);
      }
      for (const sx of [-1, 1]) {
        const tie = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), accentMat);
        tie.position.set(sx * 0.62, 0.24, -0.08);
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.72, 10), hairMat);
        tail.position.set(sx * 0.76, -0.14, -0.12);
        tail.rotation.z = sx * 0.32;
        tail.rotation.x = Math.PI;
        tail.castShadow = true;
        playerHairSlot.add(tie, tail);
      }
    } else if (app.hairStyle === 'ponytail') {
      for (let i = -1; i <= 1; i++) {
        const bang = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.24, 7), hairMat);
        bang.position.set(i * 0.18, 0.35, 0.48);
        bang.rotation.x = Math.PI + 0.22;
        playerHairSlot.add(bang);
      }
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.05, 8, 12), accentMat);
      tie.position.set(0, 0.34, -0.56);
      const pony = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.85, 10), hairMat);
      pony.position.set(0, -0.06, -0.74);
      pony.rotation.x = Math.PI - 0.35;
      pony.castShadow = true;
      playerHairSlot.add(tie, pony);
    } else {
      // Fluffy curly hair puffs!
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), hairMat);
        puff.position.set(Math.cos(ang) * 0.52, 0.36 + (i % 2) * 0.14, Math.sin(ang) * 0.48);
        puff.castShadow = true;
        playerHairSlot.add(puff);
      }
      const topPuff = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), hairMat);
      topPuff.position.set(0, 0.62, 0);
      playerHairSlot.add(topPuff);
    }
  };

  if (opts.archetype === 'player') {
    setAppearance({
      gender: 'boy',
      hairStyle: 'spiky',
      hairColor,
      shirtColor,
    });
  }

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm: leftArmData.group,
    rightArm: rightArmData.group,
    leftLeg: leftLegData.group,
    rightLeg: rightLegData.group,
    faceMat,
    dizzyHalo,
    cape,
    leftGlove: leftArmData.glove,
    rightGlove: rightArmData.glove,
    leftTurboShoe: leftLegData.turboShoe,
    rightTurboShoe: rightLegData.turboShoe,
    stopSignProp,
    gunProp,
    radarArrow,
    carryBag,
    skateboard,
    headKitten,
    streakAura,
    hatSlot,
    umbrella,
    setMood,
    setDizzy,
    setHat,
    setHeldGun,
    setAppearance,
    setSkillVisuals,
    animate,
  };
}
