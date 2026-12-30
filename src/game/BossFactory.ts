import * as THREE from 'three';
import { createSDCharacter } from './CharacterFactory';
import { toonMat } from './ToonMaterials';
import { BossType } from './types';

export interface BossRig {
  root: THREE.Group;
  setDizzy: (active: boolean) => void;
  animate: (
    dt: number,
    speedRatio: number,
    isAirborne: boolean,
    dizzy: boolean,
    specialAnim: 'none' | 'charge' | 'spin' | 'lunge'
  ) => void;
}

function createDizzyHalo(yHeight: number, radius = 0.7): THREE.Group {
  const halo = new THREE.Group();
  halo.position.set(0, yHeight, 0);
  const starMat = toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.6 });
  for (let i = 0; i < 5; i++) {
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), starMat);
    const ang = (i / 5) * Math.PI * 2;
    star.position.set(Math.cos(ang) * radius, 0, Math.sin(ang) * radius);
    halo.add(star);
  }
  halo.visible = false;
  return halo;
}

function createShadowBlob(radius: number): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 24),
    new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.04;
  return m;
}

export function createBossRig(type: BossType, level: number): BossRig {
  const scaleMult = Math.min(1.38, 1 + (level - 1) * 0.07);

  if (type === 'bandit') {
    const sd = createSDCharacter({ archetype: 'boss', scale: 1.45 * scaleMult });
    return {
      root: sd.root,
      setDizzy: (active) => {
        sd.setDizzy(active);
        sd.setMood(active ? 'dizzy' : 'thief');
      },
      animate: (dt, speedRatio, isAirborne, dizzy) => {
        sd.animate(dt, speedRatio, isAirborne, 0, dizzy);
      },
    };
  }

  if (type === 'snake') {
    return createGiantSnakeBoss(scaleMult);
  }

  if (type === 'spider') {
    return createGiantSpiderBoss(scaleMult);
  }

  return createGiantBearBoss(scaleMult);
}

// =========================================================================
// 🐍 GIANT COBRA KING BOSS (Slithering multi-segment 3D cartoon snake!)
// =========================================================================
function createGiantSnakeBoss(scaleMult: number): BossRig {
  const root = new THREE.Group();
  root.scale.setScalar(scaleMult);
  root.add(createShadowBlob(1.65));

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const greenMat = toonMat(0x16a34a);
  const darkGreenMat = toonMat(0x15803d);
  const bellyMat = toonMat(0xfef08a);
  const goldMat = toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.45 });
  const redMat = toonMat(0xef4444, { emissive: 0xdc2626, emissiveIntensity: 0.5 });

  // Multi-segment trailing tail that slithers smoothly!
  const segments: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const r = Math.max(0.28, 0.72 - i * 0.085);
    const seg = new THREE.Mesh(
      new THREE.SphereGeometry(r, 14, 12),
      i % 2 === 0 ? greenMat : darkGreenMat
    );
    seg.position.set(0, r * 0.85, -0.55 - i * 0.65);
    seg.castShadow = true;
    bodyGroup.add(seg);
    segments.push(seg);
  }

  // Raised cobra neck & flared hood!
  const neckGroup = new THREE.Group();
  neckGroup.position.set(0, 0.7, 0.25);
  bodyGroup.add(neckGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.64, 1.85, 14), greenMat);
  neck.position.y = 0.85;
  neck.rotation.x = 0.14;
  neck.castShadow = true;
  neckGroup.add(neck);

  const belly = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.5, 0.22), bellyMat);
  belly.position.set(0, 0.82, 0.45);
  neckGroup.add(belly);

  // Iconic wide Cobra Hood
  const hood = new THREE.Mesh(new THREE.SphereGeometry(1.05, 16, 12), darkGreenMat);
  hood.scale.set(1.25, 1.05, 0.32);
  hood.position.set(0, 1.68, -0.05);
  hood.castShadow = true;
  neckGroup.add(hood);

  // Cute menacing SD Cobra Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 14), greenMat);
  head.scale.set(1.12, 0.85, 1.25);
  head.position.set(0, 2.0, 0.38);
  head.castShadow = true;
  neckGroup.add(head);

  // Glowing yellow eyes & fangs + forked tongue!
  for (const sx of [-0.32, 0.32]) {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 8),
      toonMat(0xfef08a, { emissive: 0xfacc15, emissiveIntensity: 0.8 })
    );
    eye.position.set(sx, 2.15, 0.96);
    const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.08), toonMat(0x0f172a));
    pupil.position.set(sx, 2.15, 1.1);
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.26, 6), toonMat(0xffffff));
    fang.rotation.x = Math.PI;
    fang.position.set(sx * 0.65, 1.66, 1.0);
    neckGroup.add(eye, pupil, fang);
  }

  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.65), redMat);
  tongue.position.set(0, 1.72, 1.28);
  neckGroup.add(tongue);

  // Golden Cobra King Crown!
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.35, 6), goldMat);
  crown.position.set(0, 2.66, 0.32);
  neckGroup.add(crown);

  const dizzyHalo = createDizzyHalo(3.35, 0.85);
  neckGroup.add(dizzyHalo);

  let phase = 0;

  return {
    root,
    setDizzy: (active) => {
      dizzyHalo.visible = active;
    },
    animate: (dt, speedRatio, _isAirborne, dizzy, specialAnim) => {
      phase += dt * (specialAnim === 'lunge' ? 18 : 6 + speedRatio * 7);
      if (dizzy) {
        dizzyHalo.visible = true;
        dizzyHalo.rotation.y += dt * 5;
        neckGroup.rotation.z = Math.sin(phase * 1.4) * 0.28;
        neckGroup.rotation.x = 0.2;
        return;
      }
      neckGroup.rotation.z *= 0.85;
      // Slither tail segments smoothly side-to-side!
      segments.forEach((seg, i) => {
        seg.position.x = Math.sin(phase - i * 0.7) * (0.28 + i * 0.08);
      });
      tongue.position.z = 1.22 + Math.sin(phase * 2.5) * 0.16;

      if (specialAnim === 'charge') {
        // Coil back tightly before striking!
        neckGroup.rotation.x = -0.45;
        neckGroup.position.y = 0.95 + Math.sin(phase * 4) * 0.08;
      } else if (specialAnim === 'lunge') {
        // Strike forward flat!
        neckGroup.rotation.x = 0.65;
        neckGroup.position.y = 0.55;
      } else {
        neckGroup.rotation.x = 0.12 + Math.sin(phase * 0.8) * 0.08;
        neckGroup.position.y = 0.7 + Math.abs(Math.sin(phase)) * 0.12;
      }
    },
  };
}

// =========================================================================
// 🕷️ GIANT CARTOON SPIDER BOSS (8 animated scurrying legs + cute eyes!)
// =========================================================================
function createGiantSpiderBoss(scaleMult: number): BossRig {
  const root = new THREE.Group();
  root.scale.setScalar(scaleMult);
  root.add(createShadowBlob(1.9));

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 1.05;
  root.add(bodyGroup);

  const darkPurple = toonMat(0x3b0764);
  const brightPurple = toonMat(0x7e22ce);
  const accentPink = toonMat(0xf43f5e, { emissive: 0xe11d48, emissiveIntensity: 0.45 });
  const eyeGlow = toonMat(0xfef08a, { emissive: 0xfacc15, emissiveIntensity: 0.85 });

  // Big plump abdomen with neon hourglass stripe!
  const abdomen = new THREE.Mesh(new THREE.SphereGeometry(1.15, 18, 14), darkPurple);
  abdomen.scale.set(1.05, 0.92, 1.22);
  abdomen.position.set(0, 0.35, -0.95);
  abdomen.castShadow = true;
  bodyGroup.add(abdomen);

  const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.14, 8, 16), accentPink);
  stripe.position.set(0, 0.68, -1.05);
  stripe.rotation.x = Math.PI / 2;
  bodyGroup.add(stripe);

  // Cute round head / thorax
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.78, 16, 14), brightPurple);
  head.position.set(0, 0.05, 0.55);
  head.castShadow = true;
  bodyGroup.add(head);

  // 4 glowing cartoon spider eyes!
  const eyePos: [number, number, number, number][] = [
    [-0.24, 0.2, 1.22, 0.16],
    [0.24, 0.2, 1.22, 0.16],
    [-0.48, 0.08, 1.06, 0.11],
    [0.48, 0.08, 1.06, 0.11],
  ];
  for (const [ex, ey, ez, er] of eyePos) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(er, 10, 8), eyeGlow);
    e.position.set(ex, ey, ez);
    bodyGroup.add(e);
  }

  // 8 articulated cartoon spider legs (4 per side)
  const legs: { pivot: THREE.Group; side: number; idx: number }[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.65, 0.0, 0.5 - i * 0.42);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.95, 5, 8), darkPurple);
      upper.position.set(side * 0.52, 0.35, 0);
      upper.rotation.z = side * -1.1;
      upper.castShadow = true;
      const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 1.2, 5, 8), brightPurple);
      lower.position.set(side * 1.15, -0.32, 0);
      lower.rotation.z = side * 0.25;
      lower.castShadow = true;
      pivot.add(upper, lower);
      bodyGroup.add(pivot);
      legs.push({ pivot, side, idx: i });
    }
  }

  const dizzyHalo = createDizzyHalo(1.85, 0.9);
  bodyGroup.add(dizzyHalo);

  let phase = 0;
  return {
    root,
    setDizzy: (active) => {
      dizzyHalo.visible = active;
    },
    animate: (dt, speedRatio, _isAirborne, dizzy, specialAnim) => {
      phase += dt * (7 + speedRatio * 10);
      if (dizzy) {
        dizzyHalo.visible = true;
        dizzyHalo.rotation.y += dt * 5;
        bodyGroup.position.y = 0.85;
        bodyGroup.rotation.z = Math.sin(phase) * 0.16;
        return;
      }
      bodyGroup.rotation.z *= 0.85;
      bodyGroup.position.y =
        specialAnim === 'charge'
          ? 1.55 + Math.sin(phase * 3) * 0.15
          : 1.05 + Math.abs(Math.sin(phase)) * 0.16;

      for (const leg of legs) {
        const offset = (leg.idx % 2) * Math.PI + (leg.side > 0 ? 0.5 : 0);
        leg.pivot.rotation.y = Math.sin(phase + offset) * (0.22 + speedRatio * 0.25);
        leg.pivot.rotation.z = Math.cos(phase + offset) * 0.14;
      }
    },
  };
}

// =========================================================================
// 🐻 GIANT RAMPAGING BEAR BOSS (Chubby fierce SD Bear with Tornado Spin!)
// =========================================================================
function createGiantBearBoss(scaleMult: number): BossRig {
  const root = new THREE.Group();
  root.scale.setScalar(scaleMult);
  root.add(createShadowBlob(1.7));

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const brownMat = toonMat(0x92400e);
  const darkBrown = toonMat(0x78350f);
  const creamMat = toonMat(0xfde68a);
  const bandMat = toonMat(0xef4444, { emissive: 0xdc2626, emissiveIntensity: 0.25 });
  const darkMat = toonMat(0x1e293b);

  // Chunky Bear Torso + Cream Belly
  const torso = new THREE.Mesh(new THREE.SphereGeometry(1.02, 18, 14), brownMat);
  torso.scale.set(1.08, 1.15, 0.96);
  torso.position.y = 1.45;
  torso.castShadow = true;
  bodyGroup.add(torso);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.75, 14, 12), creamMat);
  belly.scale.set(1, 1.1, 0.5);
  belly.position.set(0, 1.38, 0.72);
  bodyGroup.add(belly);

  // Big SD Bear Head + Round Ears + Snout + Angry Headband!
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.75, 0.1);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.84, 18, 16), brownMat);
  head.scale.set(1.1, 0.96, 1.0);
  head.castShadow = true;
  headGroup.add(head);

  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), creamMat);
  snout.scale.set(1.15, 0.85, 0.9);
  snout.position.set(0, -0.14, 0.72);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), darkMat);
  nose.position.set(0, -0.02, 1.02);
  headGroup.add(snout, nose);

  const headband = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.08, 8, 22), bandMat);
  headband.rotation.x = Math.PI / 2 - 0.12;
  headband.position.y = 0.25;
  headGroup.add(headband);

  for (const sx of [-0.62, 0.62]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), darkBrown);
    ear.position.set(sx, 0.68, 0);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), darkMat);
    eye.position.set(sx * 0.52, 0.1, 0.78);
    // Angry slanted brow!
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.1), darkMat);
    brow.position.set(sx * 0.52, 0.26, 0.82);
    brow.rotation.z = sx > 0 ? 0.35 : -0.35;
    headGroup.add(ear, eye, brow);
  }

  // Big Bear Arms & Legs
  const makePaw = (x: number, y: number, isArm: boolean): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(x, y, 0);
    const limb = new THREE.Mesh(
      new THREE.CapsuleGeometry(isArm ? 0.3 : 0.34, isArm ? 0.65 : 0.4, 6, 10),
      darkBrown
    );
    limb.position.y = isArm ? -0.45 : -0.35;
    limb.castShadow = true;
    g.add(limb);
    bodyGroup.add(g);
    return g;
  };

  const leftArm = makePaw(-1.12, 1.95, true);
  const rightArm = makePaw(1.12, 1.95, true);
  const leftLeg = makePaw(-0.48, 0.78, false);
  const rightLeg = makePaw(0.48, 0.78, false);

  const dizzyHalo = createDizzyHalo(1.18, 0.95);
  headGroup.add(dizzyHalo);

  let phase = 0;
  return {
    root,
    setDizzy: (active) => {
      dizzyHalo.visible = active;
    },
    animate: (dt, speedRatio, _isAirborne, dizzy, specialAnim) => {
      phase += dt * (6 + speedRatio * 7);
      if (dizzy) {
        dizzyHalo.visible = true;
        dizzyHalo.rotation.y += dt * 5.2;
        headGroup.rotation.z = Math.sin(phase * 1.4) * 0.22;
        bodyGroup.rotation.y *= 0.85;
        leftArm.rotation.z = 0.2;
        rightArm.rotation.z = -0.2;
        return;
      }
      headGroup.rotation.z *= 0.85;

      if (specialAnim === 'spin') {
        // Spinning Bear Tornado!!
        bodyGroup.rotation.y += dt * 16;
        leftArm.rotation.z = 1.4;
        rightArm.rotation.z = -1.4;
        leftArm.rotation.x = 0;
        rightArm.rotation.x = 0;
        bodyGroup.position.y = 0.22 + Math.abs(Math.sin(phase * 3)) * 0.16;
      } else if (specialAnim === 'charge') {
        bodyGroup.rotation.y *= 0.85;
        leftArm.rotation.x = -2.4;
        rightArm.rotation.x = -2.4;
        leftArm.rotation.z = 0.3;
        rightArm.rotation.z = -0.3;
        bodyGroup.position.y = Math.abs(Math.sin(phase * 4)) * 0.15;
      } else {
        bodyGroup.rotation.y *= 0.85;
        leftArm.rotation.z *= 0.85;
        rightArm.rotation.z *= 0.85;
        const swing = Math.sin(phase) * (0.2 + speedRatio * 0.65);
        leftLeg.rotation.x = swing;
        rightLeg.rotation.x = -swing;
        leftArm.rotation.x = -swing;
        rightArm.rotation.x = swing;
        bodyGroup.position.y = Math.abs(Math.sin(phase)) * 0.15 * Math.min(1, speedRatio);
      }
    },
  };
}
