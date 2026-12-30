import * as THREE from 'three';
import { createSignTexture, toonMat } from './ToonMaterials';
import { createCuteKitten } from './CharacterFactory';
import { BoxCollider, CrosswalkZone, MischiefProp, RampZone, TrashBin } from './types';

export interface WorldData {
  colliders: BoxCollider[];
  worldHalfSize: number;
  policeDropZone: THREE.Vector3;
  policeDropZones: THREE.Vector3[];
  shopZone: THREE.Vector3;
  gachaZone: THREE.Vector3;
  blackMarketZone: THREE.Vector3;
  payNSprayZone: THREE.Vector3;
  payNSprayZones: THREE.Vector3[];
  crosswalks: CrosswalkZone[];
  trashBins: TrashBin[];
  mischiefProps: MischiefProp[];
  ramps: RampZone[];
  clouds: THREE.Group[];
  fountainWater: THREE.Group;
  policeBeacon: THREE.Mesh;
  shopShowcase: THREE.Group;
  festivalGroup: THREE.Group;
  heroStatue: THREE.Group;
  ferrisWheel: THREE.Group;
  ferrisWheelRotor: THREE.Group;
  starHoops: THREE.Group;
  catParkGroup: THREE.Group;
  heroHqTower: THREE.Group;
  nightStars: THREE.Points;
  lampGlowMats: THREE.MeshToonMaterial[];
  safeWalkSpots: THREE.Vector3[];
  alleySpawns: THREE.Vector3[];
  powerUpSpots: THREE.Vector3[];
  kittenSpots: { perch: THREE.Vector3; ownerPos: THREE.Vector3 }[];
  bossSpawnZones: { name: string; pos: THREE.Vector3 }[];
  hiddenChestSpots: THREE.Vector3[];
}

export function buildTownWorld(scene: THREE.Scene): WorldData {
  const colliders: BoxCollider[] = [];
  const trashBins: TrashBin[] = [];
  const mischiefProps: MischiefProp[] = [];
  const ramps: RampZone[] = [];
  const clouds: THREE.Group[] = [];
  const lampGlowMats: THREE.MeshToonMaterial[] = [];
  const worldHalfSize = 112;

  // --- Lush Ground Base (Expanded 420x420!) ---
  const grassMat = toonMat(0x8be278);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), grassMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Subtle decorative grass patches for richness
  const patchColors = [0x7cd968, 0x99ea85];
  for (let i = 0; i < 24; i++) {
    const patch = new THREE.Mesh(
      new THREE.CircleGeometry(4 + (i % 4) * 2.2, 16),
      toonMat(patchColors[i % 2])
    );
    patch.rotation.x = -Math.PI / 2;
    const ang = (i / 24) * Math.PI * 2;
    const r = 10 + (i % 5) * 12;
    patch.position.set(Math.cos(ang) * r, 0.01, Math.sin(ang) * r);
    patch.receiveShadow = true;
    scene.add(patch);
  }

  // --- Scenic Square Loop Road (centerline at ±28, road width 9) ---
  const roadMat = toonMat(0x475569);
  const sidewalkMat = toonMat(0xf5ead8);
  const lineMat = toonMat(0xfef08a);
  const zebraMat = toonMat(0xffffff);

  // Sidewalk ring base
  const outerSidewalk = new THREE.Mesh(new THREE.BoxGeometry(72, 0.14, 72), sidewalkMat);
  outerSidewalk.position.y = 0.05;
  outerSidewalk.receiveShadow = true;
  scene.add(outerSidewalk);

  // Inner park grass cutout raised gently on top of sidewalk
  const parkGrass = new THREE.Mesh(new THREE.BoxGeometry(44, 0.18, 44), toonMat(0x7ee06c));
  parkGrass.position.y = 0.06;
  parkGrass.receiveShadow = true;
  scene.add(parkGrass);

  // Road strips (North, South, West, East) forming a crisp square loop
  const makeRoadStrip = (w: number, d: number, x: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), roadMat);
    mesh.position.set(x, 0.065, z);
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  makeRoadStrip(65, 9, 0, -28); // North
  makeRoadStrip(65, 9, 0, 28); // South
  makeRoadStrip(9, 65, -28, 0); // West
  makeRoadStrip(9, 65, 28, 0); // East

  // --- OUTER RING HIGHWAY (at ±64.5, width 8) + 4 Connector Avenues! ---
  makeRoadStrip(137, 8, 0, -64.5); // Outer North Highway
  makeRoadStrip(137, 8, 0, 64.5); // Outer South Highway (Beachside)
  makeRoadStrip(8, 137, -64.5, 0); // Outer West Highway (Forestside)
  makeRoadStrip(8, 137, 64.5, 0); // Outer East Highway (Arenaside)

  // 4 Clear Connector Avenues bridging Inner Ring (±28) <-> Outer Highway (±64.5)
  makeRoadStrip(6.5, 36, 31, -46.5); // NE connector
  makeRoadStrip(6.5, 36, -31, 46.5); // SW connector
  makeRoadStrip(36, 6.5, 46.5, 31); // SE connector
  makeRoadStrip(36, 6.5, -46.5, -33); // NW connector

  // Dashed lane markings along Outer Ring Highway
  for (let d = -58; d <= 58; d += 6.5) {
    if (Math.abs(d) < 5) continue;
    const oh1 = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.02, 0.28), lineMat);
    oh1.position.set(d, 0.155, -64.5);
    const oh2 = oh1.clone();
    oh2.position.set(d, 0.155, 64.5);
    const ov1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 2.8), lineMat);
    ov1.position.set(-64.5, 0.155, d);
    const ov2 = ov1.clone();
    ov2.position.set(64.5, 0.155, d);
    scene.add(oh1, oh2, ov1, ov2);
  }

  // Dashed yellow lane markings
  for (let d = -22; d <= 22; d += 4.5) {
    if (Math.abs(d) < 4) continue; // Leave room for crosswalks
    const hLine1 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.02, 0.28), lineMat);
    hLine1.position.set(d, 0.155, -28);
    const hLine2 = hLine1.clone();
    hLine2.position.set(d, 0.155, 28);
    const vLine1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 2.2), lineMat);
    vLine1.position.set(-28, 0.155, d);
    const vLine2 = vLine1.clone();
    vLine2.position.set(28, 0.155, d);
    scene.add(hLine1, hLine2, vLine1, vLine2);
  }

  // --- 4 Zebra Crosswalks (North, South, East, West) ---
  const crosswalks: CrosswalkZone[] = [
    {
      id: 'north',
      start: new THREE.Vector3(0, 0, -22.2),
      end: new THREE.Vector3(0, 0, -33.8),
      center: new THREE.Vector3(0, 0, -28),
      axis: 'z',
    },
    {
      id: 'south',
      start: new THREE.Vector3(0, 0, 22.2),
      end: new THREE.Vector3(0, 0, 33.8),
      center: new THREE.Vector3(0, 0, 28),
      axis: 'z',
    },
    {
      id: 'east',
      start: new THREE.Vector3(22.2, 0, 0),
      end: new THREE.Vector3(33.8, 0, 0),
      center: new THREE.Vector3(28, 0, 0),
      axis: 'x',
    },
    {
      id: 'west',
      start: new THREE.Vector3(-22.2, 0, 0),
      end: new THREE.Vector3(-33.8, 0, 0),
      center: new THREE.Vector3(-28, 0, 0),
      axis: 'x',
    },
    // 4 Outer Ring Crosswalks leading into Beach, Shrine, Arena & Pine Forest!
    {
      id: 'outer_south',
      start: new THREE.Vector3(0, 0, 59.0),
      end: new THREE.Vector3(0, 0, 70.0),
      center: new THREE.Vector3(0, 0, 64.5),
      axis: 'z',
    },
    {
      id: 'outer_north',
      start: new THREE.Vector3(0, 0, -59.0),
      end: new THREE.Vector3(0, 0, -70.0),
      center: new THREE.Vector3(0, 0, -64.5),
      axis: 'z',
    },
    {
      id: 'outer_east',
      start: new THREE.Vector3(59.0, 0, 0),
      end: new THREE.Vector3(70.0, 0, 0),
      center: new THREE.Vector3(64.5, 0, 0),
      axis: 'x',
    },
    {
      id: 'outer_west',
      start: new THREE.Vector3(-59.0, 0, 0),
      end: new THREE.Vector3(-70.0, 0, 0),
      center: new THREE.Vector3(-64.5, 0, 0),
      axis: 'x',
    },
  ];

  for (const cw of crosswalks) {
    for (let i = -3; i <= 3; i++) {
      const stripe = new THREE.Mesh(
        cw.axis === 'z' ? new THREE.BoxGeometry(0.75, 0.025, 7.8) : new THREE.BoxGeometry(7.8, 0.025, 0.75),
        zebraMat
      );
      if (cw.axis === 'z') {
        stripe.position.set(cw.center.x + i * 1.15, 0.16, cw.center.z);
      } else {
        stripe.position.set(cw.center.x, 0.16, cw.center.z + i * 1.15);
      }
      scene.add(stripe);
    }

    // Cute traffic light / crosswalk pole beside each crosswalk
    const poleX = cw.axis === 'z' ? 4.8 : cw.center.x + 5.2;
    const poleZ = cw.axis === 'z' ? cw.center.z + 5.2 : 4.8;
    const pole = createCrosswalkPole();
    pole.position.set(poleX, 0, poleZ);
    scene.add(pole);
  }

  // --- Central Park Plaza & Animated Fountain ---
  const plazaTile = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 11.8, 0.12, 32), toonMat(0xfff1d6));
  plazaTile.position.y = 0.12;
  plazaTile.receiveShadow = true;
  scene.add(plazaTile);

  // Connecting stone walkways from plaza to the 4 crosswalks
  const pathNS = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.08, 43), toonMat(0xf5e5c7));
  pathNS.position.y = 0.14;
  pathNS.receiveShadow = true;
  const pathEW = new THREE.Mesh(new THREE.BoxGeometry(43, 0.08, 4.4), toonMat(0xf5e5c7));
  pathEW.position.y = 0.14;
  pathEW.receiveShadow = true;
  scene.add(pathNS, pathEW);

  // Fountain in center
  const fountainGroup = new THREE.Group();
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 1.0, 20), toonMat(0xe2e8f0));
  basin.position.y = 0.55;
  basin.castShadow = true;
  basin.receiveShadow = true;
  const waterPool = new THREE.Mesh(
    new THREE.CylinderGeometry(3.0, 3.0, 0.85, 20),
    toonMat(0x38bdf8, { transparent: true, opacity: 0.86 })
  );
  waterPool.position.y = 0.62;
  const centerPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 2.3, 14), toonMat(0xf1f5f9));
  centerPillar.position.y = 1.3;
  centerPillar.castShadow = true;
  const topBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 0.5, 0.5, 16), toonMat(0xe2e8f0));
  topBowl.position.y = 2.45;
  topBowl.castShadow = true;
  fountainGroup.add(basin, waterPool, centerPillar, topBowl);

  const fountainWater = new THREE.Group();
  fountainWater.position.y = 2.8;
  const dropMat = toonMat(0x7dd3fc, { emissive: 0x38bdf8, emissiveIntensity: 0.25 });
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), dropMat);
    drop.position.set(Math.cos(ang) * 0.95, 0.25, Math.sin(ang) * 0.95);
    fountainWater.add(drop);
  }
  fountainGroup.add(fountainWater);
  scene.add(fountainGroup);
  colliders.push({ minX: -3.8, maxX: 3.8, minZ: -3.8, maxZ: 3.8, height: 3, label: 'fountain' });

  // Park benches around plaza
  const benchPositions: [number, number, number][] = [
    [7.5, 7.5, -Math.PI * 0.75],
    [-7.5, 7.5, Math.PI * 0.75],
    [7.5, -7.5, -Math.PI * 0.25],
    [-7.5, -7.5, Math.PI * 0.25],
  ];
  for (const [bx, bz, rot] of benchPositions) {
    const bench = createParkBench();
    bench.position.set(bx, 0.16, bz);
    bench.rotation.y = rot;
    scene.add(bench);
  }

  // --- LANDMARK 1 (NORTH): ป้อมตำรวจดีจัง (Police Box / Koban) ---
  const policePos = new THREE.Vector3(0, 0, -45);
  const { group: policeGroup, beacon: policeBeacon } = createPoliceStation();
  policeGroup.position.copy(policePos);
  scene.add(policeGroup);
  colliders.push({ minX: -6.2, maxX: 6.2, minZ: -50.2, maxZ: -40.2, height: 7, label: 'police' });

  const policeDropZone = new THREE.Vector3(0, 0, -37.8);
  const policeRing = createZoneRing(0x3b82f6, 2.5);
  policeRing.position.set(policeDropZone.x, 0.18, policeDropZone.z);
  scene.add(policeRing);

  // --- OUTER SUBSTATION: 👮 ป้อมตำรวจสาขาชายหาด (South Beach Police Box!) ---
  const beachPolice = createPoliceStation();
  beachPolice.group.position.set(34, 0, 80);
  beachPolice.group.rotation.y = Math.PI;
  beachPolice.group.scale.setScalar(0.82);
  scene.add(beachPolice.group);
  colliders.push({ minX: 28.8, maxX: 39.2, minZ: 75.8, maxZ: 84.2, height: 6, label: 'police_south' });

  const beachPoliceDropZone = new THREE.Vector3(34, 0, 72.4);
  const beachPoliceRing = createZoneRing(0x3b82f6, 2.5);
  beachPoliceRing.position.set(beachPoliceDropZone.x, 0.18, beachPoliceDropZone.z);
  scene.add(beachPoliceRing);
  const policeDropZones = [policeDropZone, beachPoliceDropZone];

  // --- LANDMARK 2 (EAST): ร้าน Hero Shop & ถนนร้านค้า ---
  const shopPos = new THREE.Vector3(46, 0, 0);
  const { group: shopGroup, showcase: shopShowcase } = createHeroShop();
  shopGroup.position.copy(shopPos);
  shopGroup.rotation.y = -Math.PI / 2;
  scene.add(shopGroup);
  colliders.push({ minX: 40.5, maxX: 52.5, minZ: -6.5, maxZ: 6.5, height: 8, label: 'hero_shop' });

  const shopZone = new THREE.Vector3(37.6, 0, 0);
  const shopRing = createZoneRing(0xec4899, 2.5);
  shopRing.position.set(shopZone.x, 0.18, shopZone.z);
  scene.add(shopRing);

  // Giant Gacha Capsule Machine right beside Hero Shop!
  const gachaMachine = createGachaMachine();
  gachaMachine.position.set(42.5, 0, -8.5);
  gachaMachine.rotation.y = -Math.PI / 2;
  scene.add(gachaMachine);
  colliders.push({ minX: 40.8, maxX: 44.2, minZ: -10.2, maxZ: -6.8, height: 6 });

  const gachaZone = new THREE.Vector3(38.0, 0, -8.5);
  const gachaRing = createZoneRing(0xfacc15, 2.2);
  gachaRing.position.set(gachaZone.x, 0.18, gachaZone.z);
  scene.add(gachaRing);

  // Extra cute pastel buildings along Shopping Street
  const cafe = createCuteBuilding(9, 6.2, 8, 0xffd6a5, 0xfb7185, 'คาเฟ่แมวเหมียว', 'COFFEE & CAKE');
  cafe.position.set(47, 0, -16);
  cafe.rotation.y = -Math.PI / 2;
  scene.add(cafe);
  colliders.push({ minX: 42.6, maxX: 51.4, minZ: -20.8, maxZ: -11.2, height: 7 });

  const bakery = createCuteBuilding(9, 5.8, 8, 0xcffafe, 0x38bdf8, 'เบเกอรี่อุ่นใจ', 'FRESH BREAD');
  bakery.position.set(47, 0, 16);
  bakery.rotation.y = -Math.PI / 2;
  scene.add(bakery);
  colliders.push({ minX: 42.6, maxX: 51.4, minZ: 11.2, maxZ: 20.8, height: 7 });

  // --- LANDMARK 3 (SOUTH): ย่านบ้านพักน่ารัก ---
  const houseColors: [number, number, number, number, number][] = [
    [-16, 47, 0xfef3c7, 0xf97316, Math.PI],
    [0, 48, 0xfce7f3, 0xec4899, Math.PI],
    [16, 47, 0xdcfce7, 0x10b981, Math.PI],
  ];
  for (const [hx, hz, wall, roof, rot] of houseColors) {
    const house = createCuteHouse(wall, roof);
    house.position.set(hx, 0, hz);
    house.rotation.y = rot;
    scene.add(house);
    colliders.push({ minX: hx - 4.8, maxX: hx + 4.8, minZ: hz - 4.5, maxZ: hz + 4.5, height: 7 });
  }

  // --- LANDMARK 4 (WEST): ตลาดและซอยหลังร้าน (Market & Alley) ---
  const stallColors = [0xef4444, 0xf59e0b, 0x10b981, 0x8b5cf6];
  for (let i = 0; i < 4; i++) {
    const sz = -18 + i * 12;
    const stall = createMarketStall(stallColors[i]);
    stall.position.set(-43, 0, sz);
    stall.rotation.y = Math.PI / 2;
    scene.add(stall);
    colliders.push({ minX: -45.5, maxX: -40.5, minZ: sz - 2.6, maxZ: sz + 2.6, height: 4 });
  }

  // Back-alley warehouse behind stalls
  const marketHall = createCuteBuilding(10, 6.5, 9, 0xede9fe, 0x7c3aed, 'ตลาดดีจัง', 'NIGHT MARKET');
  marketHall.position.set(-55, 0, 0);
  marketHall.rotation.y = Math.PI / 2;
  scene.add(marketHall);
  colliders.push({ minX: -60, maxX: -50, minZ: -5.5, maxZ: 5.5, height: 7 });

  // Mysterious Black Market Underground Stall in West Back Alley!
  const blackMarketStall = createBlackMarketStall();
  blackMarketStall.position.set(-52, 0, -22);
  blackMarketStall.rotation.y = Math.PI / 2;
  scene.add(blackMarketStall);
  colliders.push({ minX: -54.5, maxX: -49.5, minZ: -25.2, maxZ: -18.8, height: 5 });

  const blackMarketZone = new THREE.Vector3(-46.8, 0, -22);
  const bmRing = createZoneRing(0x9333ea, 2.3);
  bmRing.position.set(blackMarketZone.x, 0.18, blackMarketZone.z);
  scene.add(bmRing);

  // 🎨 GTA Pay 'n' Spray Paint Garage #1 (West Alley) + #2 (Northeast Highway!)
  const garage = createPayNSprayGarage();
  garage.position.set(-48, 0, 26);
  garage.rotation.y = Math.PI / 2;
  scene.add(garage);
  const payNSprayZone = new THREE.Vector3(-42, 0, 26);
  const pnsRing = createZoneRing(0x22c55e, 3.4);
  pnsRing.position.set(payNSprayZone.x, 0.19, payNSprayZone.z);
  scene.add(pnsRing);

  const garage2 = createPayNSprayGarage();
  garage2.position.set(50, 0, -78);
  scene.add(garage2);
  const payNSprayZone2 = new THREE.Vector3(50, 0, -72.2);
  const pnsRing2 = createZoneRing(0x22c55e, 3.4);
  pnsRing2.position.set(payNSprayZone2.x, 0.19, payNSprayZone2.z);
  scene.add(pnsRing2);
  const payNSprayZones = [payNSprayZone, payNSprayZone2];

  // Corner colorful houses in outer quadrants
  const cornerHouses: [number, number, number, number, number][] = [
    [-44, -44, 0xe0f2fe, 0x0284c7, Math.PI * 0.25],
    [44, -44, 0xfef9c3, 0xeab308, -Math.PI * 0.25],
    [-44, 44, 0xfde68a, 0xea580c, Math.PI * 0.75],
    [44, 44, 0xf3e8ff, 0x9333ea, -Math.PI * 0.75],
  ];
  for (const [cx, cz, wall, roof, rot] of cornerHouses) {
    const h = createCuteHouse(wall, roof);
    h.position.set(cx, 0, cz);
    h.rotation.y = rot;
    scene.add(h);
    colliders.push({ minX: cx - 4.6, maxX: cx + 4.6, minZ: cz - 4.6, maxZ: cz + 4.6, height: 7 });
  }

  // --- Trash Bins (Central Park + All 4 Outer Biomes!) ---
  const binCoords: [number, number][] = [
    [12, 12],
    [-12, 12],
    [12, -12],
    [-12, -12],
    [35, -10],
    [-35, 10],
    // Outer Biomes!
    [14, 78],
    [-14, 78],
    [74, -20],
    [-74, 18],
    [14, -76],
    [-54, -54],
  ];
  for (const [bx, bz] of binCoords) {
    const bin = createTrashBin();
    bin.position.set(bx, 0.14, bz);
    scene.add(bin);
    trashBins.push({ position: new THREE.Vector3(bx, 0, bz), mesh: bin });
  }

  // --- Trees (Lush Green + Pink Sakura Cartoon Trees) ---
  const treeCoords: [number, number, boolean][] = [
    // Park corners
    [-16, -16, true],
    [16, -16, false],
    [-16, 16, false],
    [16, 16, true],
    [-18, -6, false],
    [18, 6, true],
    [-6, 18, true],
    [6, -18, false],
    // Around police & shops & houses
    [-13, -43, true],
    [13, -43, true],
    [-25, -44, false],
    [25, -44, false],
    [38, -28, true],
    [38, 28, false],
    [-38, -28, false],
    [-38, 28, true],
    [-28, 44, true],
    [28, 44, true],
    [-58, -24, false],
    [-58, 24, true],
    [58, -26, false],
    [58, 26, true],
  ];

  for (const [tx, tz, isSakura] of treeCoords) {
    const tree = createCartoonTree(isSakura);
    tree.position.set(tx, 0, tz);
    tree.scale.setScalar(0.88 + Math.random() * 0.28);
    scene.add(tree);
    colliders.push({ minX: tx - 0.85, maxX: tx + 0.85, minZ: tz - 0.85, maxZ: tz + 0.85, height: 5 });
  }

  // --- Cute Flower Clusters in Park ---
  const flowerColors = [0xfb7185, 0xfacc15, 0x60a5fa, 0xf472b6, 0xffffff];
  for (let i = 0; i < 36; i++) {
    const ang = (i / 36) * Math.PI * 2;
    const rad = 13.5 + (i % 3) * 2.2;
    const fx = Math.cos(ang) * rad;
    const fz = Math.sin(ang) * rad;
    if (Math.abs(fx) < 3.2 || Math.abs(fz) < 3.2) continue;
    const fl = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.28, 0),
      toonMat(flowerColors[i % flowerColors.length])
    );
    fl.position.set(fx, 0.28, fz);
    scene.add(fl);
  }

  // --- Cozy Streetlamps around Loop Avenue ---
  const lampSpots: [number, number][] = [
    [-20, -21],
    [20, -21],
    [-20, 21],
    [20, 21],
    [-35, -20],
    [35, -20],
    [-35, 20],
    [35, 20],
  ];
  for (const [lx, lz] of lampSpots) {
    const { group: lamp, globeMat } = createStreetLamp();
    lamp.position.set(lx, 0.14, lz);
    scene.add(lamp);
    lampGlowMats.push(globeMat);
  }

  // --- 4 Colorful Skateboard Stunt Ramps ---
  const rampSpecs: [number, number, number][] = [
    [15, 0, Math.PI / 2],
    [-15, 0, -Math.PI / 2],
    [0, -15, Math.PI],
    [0, 15, 0],
  ];
  for (const [rx, rz, ry] of rampSpecs) {
    const rampMesh = createStuntRamp();
    rampMesh.position.set(rx, 0.16, rz);
    rampMesh.rotation.y = ry;
    scene.add(rampMesh);
    ramps.push({
      position: new THREE.Vector3(rx, 0, rz),
      direction: new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry)),
      radius: 2.1,
    });
  }

  // --- Town Progression 1: Festival Balloons & Banners (Unlocks at Rep >= 250) ---
  const festivalGroup = createFestivalDecorations();
  festivalGroup.visible = false;
  scene.add(festivalGroup);

  // --- Town Progression 2: Golden Hero Statue (Unlocks at Rep >= 600) ---
  const heroStatue = createGoldenHeroStatue();
  heroStatue.position.set(0, 0.16, 6.2);
  heroStatue.visible = false;
  scene.add(heroStatue);

  // --- Town Upgrade Lv.2: Pastel Rotating Ferris Wheel ---
  const { group: ferrisWheel, rotor: ferrisWheelRotor } = createFerrisWheel();
  ferrisWheel.position.set(-20, 0, -52);
  ferrisWheel.visible = false;
  scene.add(ferrisWheel);

  // --- Town Upgrade Lv.3: Glowing Skate Park Star Hoops above Ramps ---
  const starHoops = new THREE.Group();
  for (const r of ramps) {
    const hoop = new THREE.Mesh(
      new THREE.TorusGeometry(2.1, 0.16, 10, 24),
      toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.7 })
    );
    hoop.position.set(r.position.x, 4.4, r.position.z);
    if (Math.abs(r.direction.x) > 0.5) hoop.rotation.y = Math.PI / 2;
    starHoops.add(hoop);
  }
  starHoops.visible = false;
  scene.add(starHoops);

  // --- Town Upgrade Lv.4: Town Cat Park ---
  const catParkGroup = new THREE.Group();
  const parkCatColors = [0xfb923c, 0xffffff, 0x94a3b8, 0xfde68a, 0x334155];
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    const cat = createCuteKitten(parkCatColors[i]);
    cat.position.set(Math.cos(ang) * 9.5, 0.16, Math.sin(ang) * 9.5);
    cat.rotation.y = -ang;
    catParkGroup.add(cat);
  }
  catParkGroup.visible = false;
  scene.add(catParkGroup);

  // --- Town Upgrade Lv.5: Majestic Hero HQ Tower ---
  const heroHqTower = createHeroHqTower();
  heroHqTower.position.set(22, 0, -52);
  heroHqTower.visible = false;
  scene.add(heroHqTower);

  // --- Starry Night Sky Particles ---
  const nightStars = createNightStars();
  scene.add(nightStars);

  // --- Scenic Town Perimeter Fence & Rolling Background Hills ---
  buildPerimeterAndHills(scene, worldHalfSize);

  // --- 4 BRAND-NEW OUTER EXPANSION BIOMES! ---
  buildExpansionBiomes(scene, colliders, ramps);

  // --- Smashable Mischief Props (Fire Hydrants & Vending Machines!) ---
  const hydrantSpots: [number, number][] = [
    [22, 22],
    [-22, 22],
    [22, -22],
    [-22, -22],
    [35, 22],
    [-35, -22],
    [0, 68],
    [68, 0],
  ];
  hydrantSpots.forEach(([hx, hz], idx) => {
    const { group, geyser } = createFireHydrant();
    group.position.set(hx, 0.14, hz);
    scene.add(group);
    mischiefProps.push({
      id: `hydrant_${idx}`,
      kind: 'hydrant',
      mesh: group,
      position: new THREE.Vector3(hx, 0, hz),
      brokenTimer: 0,
      geyser,
    });
  });

  const vendingSpots: [number, number, number][] = [
    [39, -18, -Math.PI / 2],
    [39, 18, -Math.PI / 2],
    [-39, 20, Math.PI / 2],
    [76, -12, -Math.PI / 2],
    [-16, 72, Math.PI],
    [14, -70, 0],
  ];
  vendingSpots.forEach(([vx, vz, vrot], idx) => {
    const vm = createVendingMachine(idx % 2 === 0 ? 0xef4444 : 0x38bdf8);
    vm.position.set(vx, 0.14, vz);
    vm.rotation.y = vrot;
    scene.add(vm);
    colliders.push({ minX: vx - 0.9, maxX: vx + 0.9, minZ: vz - 0.9, maxZ: vz + 0.9, height: 3 });
    mischiefProps.push({
      id: `vending_${idx}`,
      kind: 'vending',
      mesh: vm,
      position: new THREE.Vector3(vx, 0, vz),
      brokenTimer: 0,
    });
  });

  // Register trash bins as smashable mischief props too!
  trashBins.forEach((tb, idx) => {
    mischiefProps.push({
      id: `bin_${idx}`,
      kind: 'bin',
      mesh: tb.mesh,
      position: tb.position.clone(),
      brokenTimer: 0,
    });
  });

  // --- Fluffy Floating Cartoon Clouds ---
  for (let i = 0; i < 20; i++) {
    const cloud = createCloud();
    cloud.position.set(
      (Math.random() - 0.5) * 280,
      34 + Math.random() * 14,
      (Math.random() - 0.5) * 280
    );
    cloud.scale.setScalar(1.3 + Math.random() * 1.3);
    scene.add(cloud);
    clouds.push(cloud);
  }

  // Curated safe spots across the expanded world for NPCs, wallets, and trash
  const safeWalkSpots: THREE.Vector3[] = [
    new THREE.Vector3(10, 0, 10),
    new THREE.Vector3(-10, 0, 10),
    new THREE.Vector3(10, 0, -10),
    new THREE.Vector3(-10, 0, -10),
    new THREE.Vector3(16, 0, 0),
    new THREE.Vector3(-16, 0, 0),
    new THREE.Vector3(0, 0, 16),
    new THREE.Vector3(0, 0, -16),
    new THREE.Vector3(36, 0, -14),
    new THREE.Vector3(36, 0, 14),
    new THREE.Vector3(-36, 0, -14),
    new THREE.Vector3(-36, 0, 14),
    new THREE.Vector3(-16, 0, -37),
    new THREE.Vector3(16, 0, -37),
    new THREE.Vector3(-16, 0, 37),
    new THREE.Vector3(16, 0, 37),
    // Outer Biome Spots!
    new THREE.Vector3(0, 0, 82),
    new THREE.Vector3(-24, 0, 84),
    new THREE.Vector3(24, 0, 84),
    new THREE.Vector3(56, 0, 82),
    new THREE.Vector3(-56, 0, 82),
    new THREE.Vector3(82, 0, 0),
    new THREE.Vector3(82, 0, 22),
    new THREE.Vector3(82, 0, -24),
    new THREE.Vector3(-82, 0, 0),
    new THREE.Vector3(-82, 0, -22),
    new THREE.Vector3(-82, 0, 24),
    new THREE.Vector3(0, 0, -82),
    new THREE.Vector3(-26, 0, -84),
    new THREE.Vector3(26, 0, -84),
    new THREE.Vector3(54, 0, 52),
    new THREE.Vector3(-54, 0, 52),
    new THREE.Vector3(54, 0, -52),
    new THREE.Vector3(-54, 0, -52),
  ];

  // 5 Dynamic Boss Arenas spread across the whole map!
  const bossSpawnZones: { name: string; pos: THREE.Vector3 }[] = [
    { name: '⛲ ลานน้ำพุกลางเมือง', pos: new THREE.Vector3(0, 0, -14) },
    { name: '🏖️ ชายหาดดีจัง (ทิศใต้)', pos: new THREE.Vector3(-12, 0, 84) },
    { name: '🏀 สนามกีฬา (ทิศตะวันออก)', pos: new THREE.Vector3(86, 0, 0) },
    { name: '🏯 ศาลเจ้าซากุระ (ทิศเหนือ)', pos: new THREE.Vector3(0, 0, -84) },
    { name: '🌲 ป่าสนแคมป์ไฟ (ทิศตะวันตก)', pos: new THREE.Vector3(-84, 0, 4) },
  ];

  // 6 Scenic Outer Exploration Hidden Treasure Chest spots!
  const hiddenChestSpots: THREE.Vector3[] = [
    new THREE.Vector3(-92, 0, 88),
    new THREE.Vector3(92, 0, 88),
    new THREE.Vector3(94, 0, -86),
    new THREE.Vector3(-94, 0, -86),
    new THREE.Vector3(0, 0, -104),
    new THREE.Vector3(-98, 0, 18),
  ];

  const alleySpawns: THREE.Vector3[] = [
    new THREE.Vector3(-37, 0, -12),
    new THREE.Vector3(-37, 0, 12),
    new THREE.Vector3(-48, 0, -18),
    new THREE.Vector3(36, 0, 18),
    new THREE.Vector3(18, 0, 37),
    new THREE.Vector3(-18, 0, 37),
    new THREE.Vector3(-76, 0, 16),
    new THREE.Vector3(76, 0, -16),
    new THREE.Vector3(26, 0, 76),
    new THREE.Vector3(-24, 0, -76),
  ];

  // Exciting Power-Up Item spawn spots (in town + all 4 outer biomes for MP races!)
  const powerUpSpots: THREE.Vector3[] = [
    new THREE.Vector3(0, 0, 10),
    new THREE.Vector3(14, 0, -14),
    new THREE.Vector3(-14, 0, 14),
    new THREE.Vector3(36, 0, -24),
    new THREE.Vector3(-36, 0, 24),
    new THREE.Vector3(0, 0, 86),      // Beach!
    new THREE.Vector3(86, 0, 0),      // Sports Arena!
    new THREE.Vector3(-86, 0, 0),     // Forest Camp!
    new THREE.Vector3(0, 0, -86),     // Sakura Shrine!
    new THREE.Vector3(62, 0, 62),
    new THREE.Vector3(-62, 0, 62),
    new THREE.Vector3(62, 0, -62),
    new THREE.Vector3(-62, 0, -62),
  ];

  // Curated elevated/cozy spots for Kitten Rescue mini-game
  const kittenSpots: { perch: THREE.Vector3; ownerPos: THREE.Vector3 }[] = [
    { perch: new THREE.Vector3(7.5, 0.95, 7.5), ownerPos: new THREE.Vector3(14, 0, 11) },
    { perch: new THREE.Vector3(-7.5, 0.95, 7.5), ownerPos: new THREE.Vector3(-14, 0, 11) },
    { perch: new THREE.Vector3(7.5, 0.95, -7.5), ownerPos: new THREE.Vector3(13, 0, -13) },
    { perch: new THREE.Vector3(-7.5, 0.95, -7.5), ownerPos: new THREE.Vector3(-13, 0, -13) },
    { perch: new THREE.Vector3(36.5, 0.95, -10), ownerPos: new THREE.Vector3(36, 0, -17) },
    { perch: new THREE.Vector3(-36.5, 0.95, 10), ownerPos: new THREE.Vector3(-36, 0, 17) },
    { perch: new THREE.Vector3(0, 0.95, 84), ownerPos: new THREE.Vector3(9, 0, 80) },
    { perch: new THREE.Vector3(84, 0.95, 14), ownerPos: new THREE.Vector3(76, 0, 10) },
  ];

  return {
    colliders,
    worldHalfSize,
    policeDropZone,
    policeDropZones,
    shopZone,
    gachaZone,
    blackMarketZone,
    payNSprayZone,
    payNSprayZones,
    crosswalks,
    trashBins,
    mischiefProps,
    ramps,
    clouds,
    fountainWater,
    policeBeacon,
    shopShowcase,
    festivalGroup,
    heroStatue,
    ferrisWheel,
    ferrisWheelRotor,
    starHoops,
    catParkGroup,
    heroHqTower,
    nightStars,
    lampGlowMats,
    safeWalkSpots,
    alleySpawns,
    powerUpSpots,
    kittenSpots,
    bossSpawnZones,
    hiddenChestSpots,
  };
}

function createZoneRing(color: number, radius: number): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius - 0.35, radius, 32),
    new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  return ring;
}

function createPoliceStation(): { group: THREE.Group; beacon: THREE.Mesh } {
  const group = new THREE.Group();

  // Main white building
  const body = new THREE.Mesh(new THREE.BoxGeometry(11, 6.2, 8.5), toonMat(0xf8fafc));
  body.position.y = 3.1;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Blue roof trim & overhang
  const roof = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.0, 9.6), toonMat(0x1d4ed8));
  roof.position.y = 6.5;
  roof.castShadow = true;
  group.add(roof);

  // Blue base stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(11.15, 1.2, 8.65), toonMat(0x2563eb));
  stripe.position.y = 0.65;
  group.add(stripe);

  // Door & Windows
  const door = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.4, 0.2), toonMat(0x93c5fd));
  door.position.set(0, 1.75, 4.26);
  group.add(door);

  const winL = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.0, 0.2), toonMat(0xbae6fd));
  winL.position.set(-3.4, 2.9, 4.26);
  const winR = winL.clone();
  winR.position.x = 3.4;
  group.add(winL, winR);

  // Thai Signboard
  const signTex = createSignTexture('ป้อมตำรวจดีจัง', 'POLICE BOX • ส่งเงินคืนที่นี่', '#1d4ed8', '#facc15');
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 2.5),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  sign.position.set(0, 5.2, 4.35);
  group.add(sign);

  // Red Spinning Siren Beacon on Roof
  const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 0.6, 14), toonMat(0xe2e8f0));
  beaconBase.position.y = 7.3;
  group.add(beaconBase);

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.85, 14, 12),
    toonMat(0xef4444, { emissive: 0xef4444, emissiveIntensity: 0.7 })
  );
  beacon.position.y = 8.05;
  group.add(beacon);

  return { group, beacon };
}

function createHeroShop(): { group: THREE.Group; showcase: THREE.Group } {
  const group = new THREE.Group();

  const body = new THREE.Mesh(new THREE.BoxGeometry(11.5, 6.4, 9.5), toonMat(0xfff1f2));
  body.position.y = 3.2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Cute pink awning stripes
  for (let i = -3; i <= 3; i++) {
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 0.35, 2.6),
      toonMat(i % 2 === 0 ? 0xec4899 : 0xffffff)
    );
    awning.position.set(i * 1.55, 4.1, 5.5);
    awning.rotation.x = 0.25;
    awning.castShadow = true;
    group.add(awning);
  }

  // Roof cap
  const roof = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.1, 10.2), toonMat(0xf43f5e));
  roof.position.y = 6.8;
  roof.castShadow = true;
  group.add(roof);

  // Shop windows & door
  const door = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.4, 0.2), toonMat(0xfde047));
  door.position.set(0, 1.75, 4.78);
  group.add(door);

  const winL = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.2, 0.2), toonMat(0xfbcfe8));
  winL.position.set(-3.6, 2.3, 4.78);
  const winR = winL.clone();
  winR.position.x = 3.6;
  group.add(winL, winR);

  // Signboard
  const signTex = createSignTexture('ร้าน HERO SHOP', 'ซื้ออุปกรณ์ทำความดี [B]', '#ec4899', '#fef08a');
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(7.6, 2.6),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  sign.position.set(0, 5.7, 4.92);
  group.add(sign);

  // Floating Golden Star Trophy on Roof
  const showcase = new THREE.Group();
  showcase.position.y = 8.8;
  const star = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.3, 0),
    toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.45 })
  );
  showcase.add(star);
  group.add(showcase);

  return { group, showcase };
}

function createCuteBuilding(
  w: number,
  h: number,
  d: number,
  wallColor: number,
  roofColor: number,
  title: string,
  subtitle: string
): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toonMat(wallColor));
  body.position.y = h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.9, d + 0.8), toonMat(roofColor));
  roof.position.y = h + 0.45;
  roof.castShadow = true;
  g.add(roof);

  const door = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.9, 0.2), toonMat(0x78350f));
  door.position.set(0, 1.45, d / 2 + 0.05);
  g.add(door);

  const signTex = createSignTexture(title, subtitle, '#ffffff', '#334155', '#1e293b');
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 0.72, 1.9),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  sign.position.set(0, h - 1.35, d / 2 + 0.08);
  g.add(sign);

  return g;
}

function createCuteHouse(wallColor: number, roofColor: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(8.5, 4.8, 7.6), toonMat(wallColor));
  body.position.y = 2.4;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Pitched pyramid roof
  const roof = new THREE.Mesh(new THREE.ConeGeometry(6.9, 3.6, 4), toonMat(roofColor));
  roof.position.y = 6.55;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  g.add(roof);

  const door = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.6, 0.2), toonMat(0x92400e));
  door.position.set(0, 1.3, 3.85);
  g.add(door);

  const winMat = toonMat(0xbae6fd);
  const w1 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 0.2), winMat);
  w1.position.set(-2.5, 2.7, 3.85);
  const w2 = w1.clone();
  w2.position.x = 2.5;
  g.add(w1, w2);

  return g;
}

function createMarketStall(canopyColor: number): THREE.Group {
  const g = new THREE.Group();
  const counter = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.3, 2.2), toonMat(0xd97706));
  counter.position.y = 0.65;
  counter.castShadow = true;
  g.add(counter);

  const poleMat = toonMat(0x92400e);
  for (const px of [-2.0, 2.0]) {
    for (const pz of [-0.9, 0.9]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 6), poleMat);
      pole.position.set(px, 1.6, pz);
      g.add(pole);
    }
  }

  const roof = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.45, 2.9), toonMat(canopyColor));
  roof.position.y = 3.25;
  roof.rotation.x = 0.14;
  roof.castShadow = true;
  g.add(roof);

  // Cute fruit crates
  const fruitColors = [0xef4444, 0xfacc15, 0x22c55e];
  for (let i = -1; i <= 1; i++) {
    const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), toonMat(fruitColors[i + 1]));
    fruit.position.set(i * 1.1, 1.5, 0);
    g.add(fruit);
  }
  return g;
}

function createCartoonTree(isSakura: boolean): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.55, 2.6, 9), toonMat(0x92572e));
  trunk.position.y = 1.3;
  trunk.castShadow = true;
  g.add(trunk);

  const leafMat = toonMat(isSakura ? 0xf9a8d4 : 0x4ade80);
  const leafMat2 = toonMat(isSakura ? 0xfbcfe8 : 0x22c55e);

  const puffs: [number, number, number, number, THREE.MeshToonMaterial][] = [
    [0, 3.5, 0, 1.85, leafMat],
    [-1.1, 2.9, 0.5, 1.25, leafMat2],
    [1.1, 3.0, -0.4, 1.3, leafMat2],
    [0.2, 4.4, 0.2, 1.25, leafMat],
  ];
  for (const [x, y, z, r, m] of puffs) {
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), m);
    puff.position.set(x, y, z);
    puff.castShadow = true;
    puff.receiveShadow = true;
    g.add(puff);
  }
  return g;
}

function createParkBench(): THREE.Group {
  const g = new THREE.Group();
  const wood = toonMat(0xd97706);
  const iron = toonMat(0x334155);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.18, 0.85), wood);
  seat.position.y = 0.65;
  seat.castShadow = true;
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.7, 0.16), wood);
  back.position.set(0, 1.15, -0.36);
  back.rotation.x = -0.15;
  back.castShadow = true;
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.65, 0.75), iron);
  legL.position.set(-1.1, 0.32, 0);
  const legR = legL.clone();
  legR.position.x = 1.1;
  g.add(seat, back, legL, legR);
  return g;
}

function createTrashBin(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.38, 1.05, 12), toonMat(0x16a34a));
  body.position.y = 0.55;
  body.castShadow = true;
  const lid = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), toonMat(0x15803d));
  lid.position.y = 1.05;
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.43, 0.16, 12), toonMat(0xfef08a));
  stripe.position.y = 0.75;
  g.add(body, lid, stripe);
  return g;
}

function createCrosswalkPole(): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 4.4, 8), toonMat(0x475569));
  pole.position.y = 2.2;
  pole.castShadow = true;
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.3, 0.45), toonMat(0x1e293b));
  box.position.y = 3.9;
  const red = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 8), toonMat(0xef4444, { emissive: 0xef4444, emissiveIntensity: 0.4 }));
  red.position.set(0, 4.25, 0.22);
  const green = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 8), toonMat(0x22c55e, { emissive: 0x22c55e, emissiveIntensity: 0.6 }));
  green.position.set(0, 3.6, 0.22);
  g.add(pole, box, red, green);
  return g;
}

function createStreetLamp(): { group: THREE.Group; globeMat: THREE.MeshToonMaterial } {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 4.6, 8), toonMat(0x334155));
  pole.position.y = 2.3;
  pole.castShadow = true;
  const globeMat = toonMat(0xfef9c3, { emissive: 0xfde047, emissiveIntensity: 0.4 });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.44, 10, 10), globeMat);
  globe.position.y = 4.75;
  g.add(pole, globe);
  return { group: g, globeMat };
}

function createStuntRamp(): THREE.Group {
  const g = new THREE.Group();
  // Wedge ramp using a tilted deck + side chevrons
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 3.2), toonMat(0xf59e0b));
  deck.position.set(0, 0.52, 0);
  deck.rotation.x = -0.34;
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);

  // Bright cyan booster arrow stripe
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.2, 2.7),
    toonMat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.35 })
  );
  stripe.position.set(0, 0.54, 0);
  stripe.rotation.x = -0.34;
  g.add(stripe);

  // Back support
  const support = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.0, 0.4), toonMat(0xd97706));
  support.position.set(0, 0.5, 1.35);
  support.castShadow = true;
  g.add(support);

  return g;
}

function createFestivalDecorations(): THREE.Group {
  const g = new THREE.Group();
  const balloonColors = [0xf43f5e, 0xfacc15, 0x38bdf8, 0x4ade80, 0xc084fc, 0xfb923c];

  // Festive balloon poles circling Central Plaza
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const rad = 11.4;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    if (Math.abs(x) < 2.6 || Math.abs(z) < 2.6) continue;

    const stringPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.2, 6), toonMat(0xffffff));
    stringPole.position.set(x, 1.6, z);
    const balloon = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 12, 10),
      toonMat(balloonColors[i % balloonColors.length], { emissive: balloonColors[i % balloonColors.length], emissiveIntensity: 0.15 })
    );
    balloon.scale.set(0.95, 1.15, 0.95);
    balloon.position.set(x, 3.55, z);
    balloon.castShadow = true;
    g.add(stringPole, balloon);
  }

  // Overhead triangle pennant ring
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2;
    const rad = 10.6;
    const flag = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.65, 3),
      toonMat(balloonColors[i % balloonColors.length])
    );
    flag.rotation.x = Math.PI;
    flag.position.set(Math.cos(ang) * rad, 4.4, Math.sin(ang) * rad);
    g.add(flag);
  }
  return g;
}

function createGoldenHeroStatue(): THREE.Group {
  const g = new THREE.Group();
  const marble = toonMat(0xf8fafc);
  const gold = toonMat(0xfacc15, { emissive: 0xd97706, emissiveIntensity: 0.3 });

  const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 0.5, 16), marble);
  pedBase.position.y = 0.25;
  const pedCol = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, 1.1, 16), marble);
  pedCol.position.y = 1.05;
  pedCol.castShadow = true;

  // Mini Golden SD Hero Statue raising fist!
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.44, 0.85, 14), gold);
  torso.position.y = 2.15;
  torso.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 14), gold);
  head.position.y = 3.08;
  head.castShadow = true;
  const raisedArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.42, 6, 8), gold);
  raisedArm.position.set(0.48, 2.85, 0);
  raisedArm.rotation.z = -0.35;
  const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), gold);
  crown.position.y = 3.85;

  g.add(pedBase, pedCol, torso, head, raisedArm, crown);
  return g;
}

function createNightStars(): THREE.Points {
  const count = 260;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.42;
    const r = 135;
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = Math.max(26, r * Math.cos(phi));
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xfef9c3,
    size: 1.5,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  return new THREE.Points(geo, mat);
}

function createCloud(): THREE.Group {
  const g = new THREE.Group();
  const mat = toonMat(0xffffff, { emissive: 0xf8fafc, emissiveIntensity: 0.25 });
  const parts: [number, number, number, number][] = [
    [0, 0, 0, 2.4],
    [-2.0, -0.3, 0.2, 1.7],
    [2.1, -0.2, -0.1, 1.8],
    [0.5, 0.9, 0.2, 1.5],
  ];
  for (const [x, y, z, r] of parts) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
    m.position.set(x, y, z);
    g.add(m);
  }
  return g;
}

function buildPerimeterAndHills(scene: THREE.Scene, half: number): void {
  const fenceMat = toonMat(0xffffff);
  const railGeoH = new THREE.BoxGeometry(half * 2, 0.22, 0.22);
  const railGeoV = new THREE.BoxGeometry(0.22, 0.22, half * 2);

  for (const y of [0.55, 1.15]) {
    const n = new THREE.Mesh(railGeoH, fenceMat);
    n.position.set(0, y, -half);
    const s = new THREE.Mesh(railGeoH, fenceMat);
    s.position.set(0, y, half);
    const w = new THREE.Mesh(railGeoV, fenceMat);
    w.position.set(-half, y, 0);
    const e = new THREE.Mesh(railGeoV, fenceMat);
    e.position.set(half, y, 0);
    scene.add(n, s, w, e);
  }

  // Rolling pastel hills outside the town
  const hillColors = [0x65d46e, 0x4cc469, 0x86efac];
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2;
    const dist = half + 26 + (i % 3) * 14;
    const hill = new THREE.Mesh(
      new THREE.SphereGeometry(18 + (i % 4) * 5, 14, 10),
      toonMat(hillColors[i % hillColors.length])
    );
    hill.scale.set(1.4, 0.65, 1.2);
    hill.position.set(Math.cos(ang) * dist, -3, Math.sin(ang) * dist);
    scene.add(hill);
  }
}

function createGachaMachine(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 2.4), toonMat(0xec4899));
  base.position.y = 1.2;
  base.castShadow = true;
  g.add(base);

  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.2, 14), toonMat(0xfacc15));
  dial.rotation.x = Math.PI / 2;
  dial.position.set(0, 1.4, 1.25);
  g.add(dial);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1.35, 16, 14),
    toonMat(0xe0f2fe, { transparent: true, opacity: 0.62 })
  );
  dome.position.y = 3.4;
  g.add(dome);

  // Colorful gacha balls inside the dome!
  const ballColors = [0xf43f5e, 0xfacc15, 0x38bdf8, 0x4ade80, 0xa855f7, 0xfb923c];
  for (let i = 0; i < 10; i++) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), toonMat(ballColors[i % ballColors.length]));
    const ang = (i / 10) * Math.PI * 2;
    ball.position.set(Math.cos(ang) * 0.65, 2.8 + (i % 3) * 0.35, Math.sin(ang) * 0.65);
    g.add(ball);
  }

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.1, 0.55, 14), toonMat(0xfacc15));
  cap.position.y = 4.75;
  g.add(cap);

  return g;
}

function createFerrisWheel(): { group: THREE.Group; rotor: THREE.Group } {
  const group = new THREE.Group();
  const legMat = toonMat(0xf8fafc);
  for (const sx of [-3.2, 3.2]) {
    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 14, 8), legMat);
    legL.position.set(sx, 6.5, -1.5);
    legL.rotation.z = sx > 0 ? 0.22 : -0.22;
    const legR = legL.clone();
    legR.position.z = 1.5;
    group.add(legL, legR);
  }

  const rotor = new THREE.Group();
  rotor.position.set(0, 13.5, 0);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(9.5, 0.36, 10, 32), toonMat(0xf472b6));
  rotor.add(rim);

  const cabinColors = [0xf43f5e, 0xfacc15, 0x38bdf8, 0x4ade80, 0xa855f7, 0xfb923c, 0xec4899, 0x2dd4bf];
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 19, 6), toonMat(0xe2e8f0));
    spoke.rotation.z = ang;
    rotor.add(spoke);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 1.8, 1.6),
      toonMat(cabinColors[i % cabinColors.length])
    );
    cabin.position.set(Math.cos(ang) * 9.5, Math.sin(ang) * 9.5, 0);
    cabin.castShadow = true;
    rotor.add(cabin);
  }

  group.add(rotor);
  return { group, rotor };
}

function createHeroHqTower(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 6.8, 5, 10), toonMat(0xe0f2fe));
  base.position.y = 2.5;
  base.castShadow = true;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.4, 13, 10), toonMat(0x2563eb));
  shaft.position.y = 11;
  shaft.castShadow = true;
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 3.6, 3.2, 10), toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.35 }));
  crown.position.y = 18.5;
  const emblem = new THREE.Mesh(
    new THREE.OctahedronGeometry(2.6, 0),
    toonMat(0xfef08a, { emissive: 0xfacc15, emissiveIntensity: 0.8 })
  );
  emblem.position.y = 22.8;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.6, 2.2, 42, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })
  );
  beam.position.y = 40;
  g.add(base, shaft, crown, emblem, beam);
  return g;
}

function createBlackMarketStall(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.5, 2.6), toonMat(0x1e1b4b));
  base.position.y = 0.75;
  base.castShadow = true;
  g.add(base);

  for (const px of [-2.4, 2.4]) {
    for (const pz of [-1.0, 1.0]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.6, 6), toonMat(0x312e81));
      pole.position.set(px, 1.8, pz);
      g.add(pole);
    }
  }

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(6.2, 0.55, 3.3),
    toonMat(0x581c87, { emissive: 0x3b0764, emissiveIntensity: 0.35 })
  );
  roof.position.y = 3.7;
  roof.rotation.x = 0.14;
  roof.castShadow = true;
  g.add(roof);

  const signTex = createSignTexture('🕶️ ตลาดมืดหลังร้าน', 'BLACK MARKET • สายแสบลด 15%', '#1e1b4b', '#a855f7', '#f5d0fe');
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.5), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, 2.85, 1.55);
  g.add(sign);

  // Mysterious glowing purple crystal jar on counter
  const orb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.45, 0),
    toonMat(0xc084fc, { emissive: 0x9333ea, emissiveIntensity: 0.85 })
  );
  orb.position.set(0, 1.95, 0);
  g.add(orb);

  return g;
}

// =========================================================================
// 4 NEW OUTER EXPANSION BIOMES + SMASHABLE MISCHIEF PROPS
// =========================================================================
function buildExpansionBiomes(scene: THREE.Scene, colliders: BoxCollider[], ramps: RampZone[]): void {
  // 1. SOUTH: 🏖️ Sunny Beach & Turquoise Ocean (z = +72..+112)
  const sand = new THREE.Mesh(new THREE.BoxGeometry(190, 0.14, 34), toonMat(0xfde68a));
  sand.position.set(0, 0.05, 88);
  sand.receiveShadow = true;
  scene.add(sand);

  const sea = new THREE.Mesh(
    new THREE.BoxGeometry(220, 0.12, 24),
    toonMat(0x38bdf8, { emissive: 0x0284c7, emissiveIntensity: 0.18 })
  );
  sea.position.set(0, 0.04, 114);
  scene.add(sea);

  // Wooden beach pier
  const pier = new THREE.Mesh(new THREE.BoxGeometry(7, 0.35, 18), toonMat(0xb45309));
  pier.position.set(0, 0.25, 98);
  pier.receiveShadow = true;
  scene.add(pier);

  // Beach umbrellas & palm trees
  const umbColors = [0xf43f5e, 0x38bdf8, 0xfacc15, 0xa855f7];
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const ux = i * 16;
    const uz = 86 + (Math.abs(i) % 2) * 5;
    const umb = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.2, 6), toonMat(0xffffff));
    pole.position.y = 1.6;
    const top = new THREE.Mesh(
      new THREE.ConeGeometry(2.3, 1.1, 8),
      toonMat(umbColors[Math.abs(i) % umbColors.length])
    );
    top.position.y = 3.2;
    top.castShadow = true;
    umb.add(pole, top);
    umb.position.set(ux, 0.1, uz);
    scene.add(umb);
  }

  // 2. EAST: 🏀 Hero Sports & Skate Park Arena (x = +72..+105)
  const arenaFloor = new THREE.Mesh(new THREE.BoxGeometry(32, 0.16, 48), toonMat(0x93c5fd));
  arenaFloor.position.set(88, 0.06, 0);
  arenaFloor.receiveShadow = true;
  scene.add(arenaFloor);

  const arenaInner = new THREE.Mesh(new THREE.BoxGeometry(22, 0.18, 36), toonMat(0xfdba74));
  arenaInner.position.set(88, 0.07, 0);
  arenaInner.receiveShadow = true;
  scene.add(arenaInner);

  const arenaRamps: [number, number, number][] = [
    [80, -14, 0],
    [92, 14, Math.PI],
    [80, 14, Math.PI / 2],
    [92, -14, -Math.PI / 2],
  ];
  for (const [rx, rz, ry] of arenaRamps) {
    const rMesh = createStuntRamp();
    rMesh.position.set(rx, 0.16, rz);
    rMesh.rotation.y = ry;
    scene.add(rMesh);
    ramps.push({
      position: new THREE.Vector3(rx, 0, rz),
      direction: new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry)),
      radius: 2.2,
    });
  }

  // 3. NORTH: 🏯 Sakura Shrine Hill (z = -72..-105)
  const shrinePath = new THREE.Mesh(new THREE.BoxGeometry(7, 0.12, 34), toonMat(0xe2e8f0));
  shrinePath.position.set(0, 0.06, -82);
  shrinePath.receiveShadow = true;
  scene.add(shrinePath);

  // Iconic Red Torii Gate!
  const torii = new THREE.Group();
  const redMat = toonMat(0xdc2626);
  const darkMat = toonMat(0x1e293b);
  for (const sx of [-3.6, 3.6]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 7.6, 10), redMat);
    col.position.set(sx, 3.8, 0);
    col.castShadow = true;
    torii.add(col);
  }
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.65, 1.1), redMat);
  topBeam.position.y = 7.6;
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.35, 1.3), darkMat);
  topCap.position.y = 8.05;
  const subBeam = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.42, 0.65), redMat);
  subBeam.position.y = 6.2;
  torii.add(topBeam, topCap, subBeam);
  torii.position.set(0, 0, -76);
  scene.add(torii);

  // Cozy Shrine Altar at far north
  const shrineBody = new THREE.Mesh(new THREE.BoxGeometry(9, 4.8, 7), toonMat(0xfef3c7));
  shrineBody.position.set(0, 2.4, -98);
  shrineBody.castShadow = true;
  const shrineRoof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 3.4, 4), redMat);
  shrineRoof.position.set(0, 6.4, -98);
  shrineRoof.rotation.y = Math.PI / 4;
  scene.add(shrineBody, shrineRoof);
  colliders.push({ minX: -5, maxX: 5, minZ: -102, maxZ: -94, height: 7 });

  // Sakura Grove around Shrine
  for (const [sx, sz] of [
    [-14, -84],
    [14, -84],
    [-18, -96],
    [18, -96],
    [-32, -82],
    [32, -82],
  ]) {
    const t = createCartoonTree(true);
    t.position.set(sx, 0, sz);
    t.scale.setScalar(1.2);
    scene.add(t);
    colliders.push({ minX: sx - 1.0, maxX: sx + 1.0, minZ: sz - 1.0, maxZ: sz + 1.0, height: 5 });
  }

  // 4. WEST: 🌲 Pine Forest & Glowing Campsite (x = -72..-105)
  const campFloor = new THREE.Mesh(new THREE.CircleGeometry(14, 24), toonMat(0xd6b67c));
  campFloor.rotation.x = -Math.PI / 2;
  campFloor.position.set(-86, 0.06, 0);
  scene.add(campFloor);

  // Glowing Campfire in center of forest clearing!
  const fireBase = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.28, 8, 12), toonMat(0x64748b));
  fireBase.rotation.x = Math.PI / 2;
  fireBase.position.set(-86, 0.25, 0);
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.75, 1.8, 7),
    toonMat(0xf97316, { emissive: 0xef4444, emissiveIntensity: 0.85 })
  );
  flame.position.set(-86, 1.0, 0);
  scene.add(fireBase, flame);

  // Cozy Camping Tents
  for (const [tx, tz, col] of [
    [-94, -10, 0x38bdf8],
    [-94, 10, 0xfacc15],
  ] as [number, number, number][]) {
    const tent = new THREE.Mesh(new THREE.ConeGeometry(3.4, 3.2, 4), toonMat(col));
    tent.position.set(tx, 1.6, tz);
    tent.rotation.y = Math.PI / 4;
    tent.castShadow = true;
    scene.add(tent);
    colliders.push({ minX: tx - 2.6, maxX: tx + 2.6, minZ: tz - 2.6, maxZ: tz + 2.6, height: 4 });
  }

  // Pine Trees framing the Forest
  for (const [px, pz] of [
    [-76, -24],
    [-96, -26],
    [-76, 24],
    [-96, 26],
    [-102, 0],
    [-74, -48],
    [-74, 48],
    [74, -48],
    [74, 48],
  ]) {
    const pine = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 2.5, 8), toonMat(0x78350f));
    trunk.position.y = 1.25;
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(2.3, 3.4, 8), toonMat(0x15803d));
    c1.position.y = 3.4;
    c1.castShadow = true;
    const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.7, 2.8, 8), toonMat(0x16a34a));
    c2.position.y = 5.2;
    pine.add(trunk, c1, c2);
    pine.position.set(px, 0, pz);
    scene.add(pine);
    colliders.push({ minX: px - 0.9, maxX: px + 0.9, minZ: pz - 0.9, maxZ: pz + 0.9, height: 6 });
  }
}

function createFireHydrant(): { group: THREE.Group; geyser: THREE.Mesh } {
  const group = new THREE.Group();
  const red = toonMat(0xef4444);
  const silver = toonMat(0xe2e8f0);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.05, 10), red);
  body.position.y = 0.55;
  body.castShadow = true;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), red);
  cap.position.y = 1.08;
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.72, 8), silver);
  nozzle.rotation.z = Math.PI / 2;
  nozzle.position.y = 0.78;
  const geyser = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.55, 5.2, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    })
  );
  geyser.position.y = 3.4;
  geyser.visible = false;
  group.add(body, cap, nozzle, geyser);
  return { group, geyser };
}

function createVendingMachine(color: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.5, 1.1), toonMat(color));
  body.position.y = 1.25;
  body.castShadow = true;
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 1.35, 0.12),
    toonMat(0xe0f2fe, { emissive: 0xbae6fd, emissiveIntensity: 0.35 })
  );
  glass.position.set(0, 1.65, 0.54);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 0.12), toonMat(0x1e293b));
  slot.position.set(0, 0.55, 0.54);
  g.add(body, glass, slot);
  return g;
}

function createPayNSprayGarage(): THREE.Group {
  const g = new THREE.Group();
  const wallMat = toonMat(0xfef3c7);
  const roofMat = toonMat(0x16a34a);
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 5.2, 8.5), wallMat);
  sideL.position.set(-3.6, 2.6, 0);
  sideL.castShadow = true;
  const sideR = sideL.clone();
  sideR.position.x = 3.6;
  const back = new THREE.Mesh(new THREE.BoxGeometry(8.1, 5.2, 0.9), wallMat);
  back.position.set(0, 2.6, -3.8);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.9, 9.2), roofMat);
  roof.position.y = 5.5;
  roof.castShadow = true;

  const signTex = createSignTexture("🎨 อู่ PAY 'N' SPRAY", 'พ่นสีรถ & ล้างดาวตำรวจ (50 ⭐)', '#15803d', '#fde047');
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.2), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, 4.4, 4.55);

  g.add(sideL, sideR, back, roof, sign);
  return g;
}
