import * as THREE from 'three';
import { toonMat } from './ToonMaterials';
import { BoxCollider, HatId, MinimapBlip, PetId, PowerUpType, WorldLabel } from './types';
import { collidesWithBoxes, lerpAngle, PlayerController, PunchHitPayload } from './PlayerController';
import { SaveManager } from './SaveManager';
import { AudioManager } from './AudioManager';
import { ParticleSystem } from './ParticleSystem';
import { GACHA_POOL } from './ShopSystem';

export type MonsterType = 'slime' | 'goblin' | 'golem';
type MonsterAttackPhase = 'idle' | 'windup' | 'strike' | 'recover';

interface WildMonster {
  id: string;
  type: MonsterType;
  mesh: THREE.Group;
  warningRing: THREE.Mesh;
  warningLane: THREE.Mesh;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  velY: number;
  yaw: number;
  hp: number;
  maxHp: number;
  rewardBase: number;
  hitCooldown: number;
  attackCooldown: number;
  attackPhase: MonsterAttackPhase;
  attackTimer: number;
  attackMaxTimer: number;
  attackStartX: number;
  attackStartZ: number;
  attackTargetX: number;
  attackTargetZ: number;
  attackAngle: number;
  strikeHitFired: boolean;
  stunTimer: number;
  homePos: THREE.Vector3;
  wanderTarget: THREE.Vector3;
  phase: number;
}

interface RareLootChest {
  id: string;
  mesh: THREE.Group;
  position: THREE.Vector3;
  fromBoss: boolean;
  life: number;
}

export interface MonsterCallbacks {
  onMonsterDefeated: (reward: number, name: string, pos: THREE.Vector3) => void;
  onLootClaimed: (msg: string, powerUp?: PowerUpType, unlockedGacha?: boolean) => void;
  onCombatJuice: (shake: number, hitStop: number) => void;
  onMonsterRammedByCar?: () => void;
}

const MONSTER_META: Record<MonsterType, { icon: string; name: string; baseHp: number; reward: number; speed: number }> = {
  slime: { icon: '🟢', name: 'สไลม์ยักษ์', baseHp: 11, reward: 50, speed: 4.1 },
  goblin: { icon: '👺', name: 'ก็อบลินป่า', baseHp: 15, reward: 70, speed: 5.8 },
  golem: { icon: '🗿', name: 'โกเล็มหินคลั่ง', baseHp: 23, reward: 95, speed: 3.9 },
};

const MONSTER_SPAWN_ZONES: { pos: THREE.Vector3; type: MonsterType }[] = [
  { pos: new THREE.Vector3(-24, 0, 84), type: 'slime' },
  { pos: new THREE.Vector3(18, 0, 86), type: 'slime' },
  { pos: new THREE.Vector3(-82, 0, -18), type: 'goblin' },
  { pos: new THREE.Vector3(-80, 0, 18), type: 'goblin' },
  { pos: new THREE.Vector3(86, 0, -18), type: 'golem' },
  { pos: new THREE.Vector3(18, 0, -86), type: 'golem' },
  // 4 Scenic Outer Corners!
  { pos: new THREE.Vector3(-84, 0, 78), type: 'slime' },
  { pos: new THREE.Vector3(84, 0, 78), type: 'goblin' },
  { pos: new THREE.Vector3(84, 0, -80), type: 'golem' },
  { pos: new THREE.Vector3(-84, 0, -80), type: 'goblin' },
];

interface HiddenChest {
  id: string;
  mesh: THREE.Group;
  position: THREE.Vector3;
  respawnTimer: number;
}

export class MonsterManager {
  private scene: THREE.Scene;
  private save: SaveManager;
  private audio: AudioManager;
  private particles: ParticleSystem;
  private cb: MonsterCallbacks;

  monsters: WildMonster[] = [];
  lootChests: RareLootChest[] = [];
  hiddenChests: HiddenChest[] = [];
  private respawnTimer = 4;
  private seq = 1;

  constructor(
    scene: THREE.Scene,
    save: SaveManager,
    audio: AudioManager,
    particles: ParticleSystem,
    cb: MonsterCallbacks
  ) {
    this.scene = scene;
    this.save = save;
    this.audio = audio;
    this.particles = particles;
    this.cb = cb;

    for (const z of MONSTER_SPAWN_ZONES) {
      this.spawnMonster(z.type, z.pos);
    }
  }

  initHiddenChests(spots: THREE.Vector3[]): void {
    for (const spot of spots) {
      const g = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(1.05, 0.72, 0.8),
        toonMat(0x0ea5e9, { emissive: 0x0284c7, emissiveIntensity: 0.45 })
      );
      box.position.y = 0.52;
      box.castShadow = true;
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.16, 0.85),
        toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.55 })
      );
      trim.position.y = 0.62;
      g.add(box, trim);
      g.position.set(spot.x, 0, spot.z);
      this.scene.add(g);
      this.hiddenChests.push({
        id: `hchest_${this.seq++}`,
        mesh: g,
        position: spot.clone(),
        respawnTimer: 0,
      });
    }
  }

  private createMonsterMesh(type: MonsterType): THREE.Group {
    const g = new THREE.Group();
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.85, 16),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.25, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.04;
    g.add(shadow);

    const body = new THREE.Group();
    body.name = 'm_body';
    g.add(body);

    if (type === 'slime') {
      const jelly = new THREE.Mesh(
        new THREE.SphereGeometry(0.92, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.68),
        toonMat(0x22d3ee, { emissive: 0x06b6d4, emissiveIntensity: 0.22, transparent: true, opacity: 0.88 })
      );
      jelly.position.y = 0.55;
      jelly.castShadow = true;
      body.add(jelly);
      for (const sx of [-0.3, 0.3]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), toonMat(0x0f172a));
        eye.position.set(sx, 0.85, 0.78);
        const glint = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), toonMat(0xffffff));
        glint.position.set(sx - 0.04, 0.9, 0.9);
        body.add(eye, glint);
      }
    } else if (type === 'goblin') {
      const green = toonMat(0x4ade80);
      const cloth = toonMat(0x92400e);
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.72, 12), cloth);
      torso.position.y = 0.78;
      torso.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 12), green);
      head.position.y = 1.52;
      head.castShadow = true;
      body.add(torso, head);
      for (const sx of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.55, 5), green);
        ear.position.set(sx * 0.6, 1.55, 0);
        ear.rotation.z = sx * -1.2;
        const eye = new THREE.Mesh(
          new THREE.SphereGeometry(0.1, 8, 8),
          toonMat(0xfef08a, { emissive: 0xfacc15, emissiveIntensity: 0.6 })
        );
        eye.position.set(sx * 0.2, 1.56, 0.44);
        body.add(ear, eye);
      }
      const club = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.07, 0.95, 8), toonMat(0x78350f));
      club.position.set(0.55, 1.0, 0.3);
      club.rotation.x = 0.6;
      club.name = 'm_club';
      body.add(club);
    } else {
      // Rock Golem!
      const stone = toonMat(0x64748b);
      const darkStone = toonMat(0x475569);
      const glow = toonMat(0xf97316, { emissive: 0xf97316, emissiveIntensity: 0.85 });
      const torso = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.35, 1.05), stone);
      torso.position.y = 1.35;
      torso.castShadow = true;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.72, 0.82), darkStone);
      head.position.y = 2.35;
      head.castShadow = true;
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.25, 0.5), darkStone);
      armL.position.set(-1.02, 1.25, 0.1);
      armL.castShadow = true;
      armL.name = 'm_arm_l';
      const armR = armL.clone();
      armR.position.x = 1.02;
      armR.name = 'm_arm_r';
      const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.1), glow);
      eyeL.position.set(-0.2, 2.38, 0.42);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.2;
      body.add(torso, head, armL, armR, eyeL, eyeR);
    }

    return g;
  }

  private spawnMonster(type: MonsterType, spot: THREE.Vector3): void {
    const meta = MONSTER_META[type];
    const tier = this.save.getDifficultyTier();
    const maxHp = meta.baseHp + (tier - 1) * 3;
    const rewardBase = meta.reward + (tier - 1) * 10;
    const mesh = this.createMonsterMesh(type);
    mesh.position.copy(spot);
    this.scene.add(mesh);

    const ringRadius = type === 'golem' ? 4.6 : 3.2;
    const warningRing = new THREE.Mesh(
      new THREE.RingGeometry(0.35, ringRadius, 30),
      new THREE.MeshBasicMaterial({
        color: type === 'golem' ? 0xef4444 : 0x06b6d4,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.5,
      })
    );
    warningRing.rotation.x = -Math.PI / 2;
    warningRing.position.set(spot.x, 0.22, spot.z);
    warningRing.visible = false;
    this.scene.add(warningRing);

    const laneGeo = new THREE.PlaneGeometry(2.2, 8.6);
    laneGeo.rotateX(-Math.PI / 2);
    laneGeo.translate(0, 0, 4.3);
    const warningLane = new THREE.Mesh(
      laneGeo,
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.48,
      })
    );
    warningLane.position.set(spot.x, 0.23, spot.z);
    warningLane.visible = false;
    this.scene.add(warningLane);

    this.monsters.push({
      id: `mon_${this.seq++}`,
      type,
      mesh,
      warningRing,
      warningLane,
      position: spot.clone(),
      velocity: new THREE.Vector3(),
      velY: 0,
      yaw: Math.random() * Math.PI * 2,
      hp: maxHp,
      maxHp,
      rewardBase,
      hitCooldown: 0,
      attackCooldown: 1.5,
      attackPhase: 'idle',
      attackTimer: 0,
      attackMaxTimer: 1,
      attackStartX: spot.x,
      attackStartZ: spot.z,
      attackTargetX: spot.x,
      attackTargetZ: spot.z,
      attackAngle: 0,
      strikeHitFired: false,
      stunTimer: 0,
      homePos: spot.clone(),
      wanderTarget: spot.clone(),
      phase: Math.random() * Math.PI * 2,
    });
  }

  spawnRareLootDrop(pos: THREE.Vector3, fromBoss: boolean): void {
    const g = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.72, 0.75),
      toonMat(fromBoss ? 0xa855f7 : 0xf59e0b, {
        emissive: fromBoss ? 0x7e22ce : 0xd97706,
        emissiveIntensity: 0.55,
      })
    );
    box.position.y = 0.65;
    box.castShadow = true;
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 0.18, 0.8),
      toonMat(0xfef08a, { emissive: 0xfacc15, emissiveIntensity: 0.6 })
    );
    band.position.y = 0.72;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.55, 10, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: fromBoss ? 0xc084fc : 0xfacc15,
        transparent: true,
        opacity: 0.3,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.position.y = 5.1;
    g.add(box, band, beam);
    g.position.set(pos.x, 0, pos.z);
    this.scene.add(g);

    this.lootChests.push({
      id: `loot_${this.seq++}`,
      mesh: g,
      position: new THREE.Vector3(pos.x, 0, pos.z),
      fromBoss,
      life: 45,
    });
  }

  getNearestMonsterForPets(playerPos: THREE.Vector3): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null;
    let bestD = 15.5;
    for (const m of this.monsters) {
      const d = playerPos.distanceTo(m.position);
      if (d < bestD) {
        bestD = d;
        best = m.position;
      }
    }
    return best;
  }

  damageMonsterAt(
    hitOrigin: THREE.Vector3,
    radius: number,
    damage: number,
    fromPos: THREE.Vector3,
    comboStep = 1,
    tagPrefix = 'POW!'
  ): boolean {
    let hitAny = false;
    for (let i = this.monsters.length - 1; i >= 0; i--) {
      const m = this.monsters[i];
      if (m.hitCooldown > 0) continue;
      const d = Math.hypot(m.position.x - hitOrigin.x, m.position.z - hitOrigin.z);
      if (d > radius + 1.0) continue;

      hitAny = true;
      m.hitCooldown = 0.22;
      m.hp = Math.max(0, m.hp - damage);
      if (comboStep === 3) {
        // Heavy Uppercut interrupts monster wind-up!
        m.attackPhase = 'idle';
        m.warningRing.visible = false;
        m.warningLane.visible = false;
        m.stunTimer = 0.65;
      } else if (m.attackPhase === 'idle' || m.attackPhase === 'recover') {
        m.stunTimer = 0.35;
      }

      const push = m.position.clone().sub(fromPos).setY(0);
      if (push.lengthSq() < 0.01) push.set(1, 0, 0);
      push.normalize().multiplyScalar(comboStep === 3 ? 13 : 8);
      m.velocity.copy(push);
      if (comboStep === 3) m.velY = 9.0;

      this.particles.spawnHitBurst(m.position.clone().add(new THREE.Vector3(0, 1.2, 0)), comboStep === 3);
      this.particles.spawnFloatingText(m.position, `${tagPrefix} -${damage}`, 'pow');
      this.audio.playPunchHit(comboStep === 3, comboStep);
      this.cb.onCombatJuice(comboStep === 3 ? 0.4 : 0.18, comboStep === 3 ? 0.035 : 0.015);

      if (m.hp <= 0) {
        this.defeatMonster(i);
      }
    }
    return hitAny;
  }

  handlePlayerPunch(payload: PunchHitPayload, playerPos: THREE.Vector3): boolean {
    const prefix = payload.comboStep === 3 ? 'UPPERCUT!' : payload.activeForm !== null ? 'BOSS SMASH!' : 'POW!';
    return this.damageMonsterAt(
      payload.hitOrigin,
      payload.radius,
      payload.damage,
      playerPos,
      payload.comboStep,
      prefix
    );
  }

  slipMonsterNear(pos: THREE.Vector3, radius: number): boolean {
    for (const m of this.monsters) {
      if (m.stunTimer <= 0 && m.position.distanceTo(pos) < radius + 1.0) {
        m.stunTimer = 2.4;
        m.velY = 6.5;
        this.particles.spawnFloatingText(m.position, '🍌 ลื่นเปลือกกล้วย!', 'pow');
        return true;
      }
    }
    return false;
  }

  private defeatMonster(index: number): void {
    const m = this.monsters[index];
    const meta = MONSTER_META[m.type];
    this.scene.remove(m.mesh);
    this.scene.remove(m.warningRing);
    this.scene.remove(m.warningLane);
    this.monsters.splice(index, 1);

    this.particles.spawnCelebration(m.position);
    this.audio.playGoodDeed(2);

    // Rare Drop Roll (~16–24% chance so rare loot feels genuinely exciting!)
    const dropChance = m.type === 'golem' ? 0.24 : 0.16;
    if (Math.random() < dropChance) {
      this.spawnRareLootDrop(m.position, false);
      this.particles.spawnFloatingText(m.position, '🎁 ดรอปกล่องสมบัติหายาก!', 'pow');
    }

    this.cb.onMonsterDefeated(m.rewardBase, `${meta.icon} ${meta.name}`, m.position.clone());
  }

  private openLootChest(chest: RareLootChest, player: PlayerController): void {
    this.particles.spawnCelebration(chest.position);
    this.audio.playGoodDeed(5);

    const roll = Math.random();
    const gachaChance = chest.fromBoss ? 0.38 : 0.18;

    if (roll < gachaChance) {
      // Unlock an unowned Gacha Hat or Pet for FREE!
      const unowned = GACHA_POOL.filter((item) =>
        item.kind === 'hat'
          ? !this.save.data.unlockedHats.includes(item.id as HatId)
          : !this.save.data.unlockedPets.includes(item.id as PetId)
      );
      if (unowned.length > 0) {
        const pick = unowned[Math.floor(Math.random() * unowned.length)];
        if (pick.kind === 'hat') {
          this.save.unlockHat(pick.id as HatId);
          this.save.setEquippedHat(pick.id as HatId);
        } else {
          this.save.unlockPet(pick.id as PetId);
        }
        player.syncEquipment(this.save);
        this.particles.spawnFloatingText(chest.position, `🎁 ปลดล็อก ${pick.icon} ${pick.name}!`, 'good');
        this.cb.onLootClaimed(
          `🎁 แจ็คพอตกล่องหายาก! ได้รับ ${pick.icon} ${pick.name} (${pick.rarity.toUpperCase()}) ฟรี!`,
          undefined,
          true
        );
        return;
      }
    }

    if (roll < 0.68) {
      // Free Temporary Super Power-Up!
      const puList: PowerUpType[] = ['thunder', 'shield', 'speed', 'magnet', 'fever'];
      const pu = puList[Math.floor(Math.random() * puList.length)];
      this.cb.onLootClaimed(`🎁 กล่องสมบัติหายากดรอปบัฟพิเศษ!`, pu, false);
    } else {
      // Jackpot Star Gems!
      const gems = chest.fromBoss ? 140 : 80;
      const gained = this.save.addGoodness(gems, 1, false);
      this.particles.spawnFloatingText(chest.position, `💎 +${gained} ⭐ แจ็คพอต!`, 'good');
      this.cb.onLootClaimed(`💎 เปิดกล่องสมบัติหายาก! รับถุงเพชรความดี +${gained} ⭐!`, undefined, false);
    }
  }

  update(
    dt: number,
    player: PlayerController,
    colliders: BoxCollider[],
    worldHalfSize: number,
    isDrivingCar: boolean,
    carSpeed: number
  ): void {
    const t = performance.now() * 0.004;

    // Respawn wild monsters slowly so outer biomes always stay exciting
    if (this.monsters.length < MONSTER_SPAWN_ZONES.length) {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) {
        this.respawnTimer = 11;
        const pick = MONSTER_SPAWN_ZONES[Math.floor(Math.random() * MONSTER_SPAWN_ZONES.length)];
        this.spawnMonster(pick.type, pick.pos);
      }
    }

    // Update Hidden Exploration Treasure Chests in Outer Corners!
    for (const hc of this.hiddenChests) {
      if (hc.respawnTimer > 0) {
        hc.respawnTimer = Math.max(0, hc.respawnTimer - dt);
        if (hc.respawnTimer === 0) hc.mesh.visible = true;
        continue;
      }
      hc.mesh.rotation.y = t * 0.9;
      hc.mesh.position.y = Math.sin(t * 2) * 0.12;
      if (Math.hypot(player.position.x - hc.position.x, player.position.z - hc.position.z) < 2.4) {
        hc.respawnTimer = 85;
        hc.mesh.visible = false;
        this.particles.spawnCelebration(hc.position);
        this.audio.playGoodDeed(4);
        const gained = this.save.addGoodness(45, 1, false);
        const bonusPu: PowerUpType | undefined =
          Math.random() < 0.25 ? (['speed', 'shield', 'thunder', 'magnet'] as PowerUpType[])[Math.floor(Math.random() * 4)] : undefined;
        this.particles.spawnFloatingText(hc.position, `🗺️ หีบสำรวจลับ +${gained} ⭐!`, 'good');
        this.cb.onLootClaimed(`🗺️ ค้นพบหีบสมบัติลับมุมแผนที่! รับ +${gained} ⭐`, bonusPu, false);
      }
    }

    // Update Rare Loot Chests
    for (let i = this.lootChests.length - 1; i >= 0; i--) {
      const c = this.lootChests[i];
      c.life -= dt;
      c.mesh.children[0].rotation.y = t * 1.4;
      c.mesh.children[1].rotation.y = t * 1.4;
      c.mesh.children[0].position.y = 0.65 + Math.sin(t * 2.2) * 0.16;
      c.mesh.children[1].position.y = 0.72 + Math.sin(t * 2.2) * 0.16;

      if (c.life <= 0) {
        this.scene.remove(c.mesh);
        this.lootChests.splice(i, 1);
        continue;
      }
      if (Math.hypot(player.position.x - c.position.x, player.position.z - c.position.z) < 2.2) {
        this.scene.remove(c.mesh);
        this.lootChests.splice(i, 1);
        this.openLootChest(c, player);
      }
    }

    // Update Wild Monsters
    const limit = worldHalfSize - 3;
    for (let i = this.monsters.length - 1; i >= 0; i--) {
      const m = this.monsters[i];
      const meta = MONSTER_META[m.type];
      if (m.hitCooldown > 0) m.hitCooldown -= dt;
      if (m.attackCooldown > 0) m.attackCooldown -= dt;

      if (m.position.y > 0 || m.velY > 0) {
        m.velY -= 24 * dt;
        m.position.y = Math.max(0, m.position.y + m.velY * dt);
        if (m.position.y === 0) m.velY = 0;
      }

      // Ramming a monster with your GTA car (damages car durability too so cars aren't OP!)
      if (isDrivingCar && Math.abs(carSpeed) > 10 && m.hitCooldown <= 0) {
        if (Math.hypot(player.position.x - m.position.x, player.position.z - m.position.z) < 2.6) {
          this.damageMonsterAt(m.position, 2.0, 4, player.position, 2, '🚗 ชนมอนสเตอร์!');
          this.cb.onMonsterRammedByCar?.();
          continue;
        }
      }

      const body = m.mesh.getObjectByName('m_body');
      const armL = m.mesh.getObjectByName('m_arm_l');
      const armR = m.mesh.getObjectByName('m_arm_r');
      const club = m.mesh.getObjectByName('m_club');

      if (m.stunTimer > 0) {
        m.stunTimer -= dt;
        m.warningRing.visible = false;
        m.warningLane.visible = false;
        if (body) body.scale.set(1, 1, 1);
        const nx = m.position.x + m.velocity.x * dt;
        const nz = m.position.z + m.velocity.z * dt;
        if (!collidesWithBoxes(nx, m.position.z, 0.8, colliders)) m.position.x = nx;
        if (!collidesWithBoxes(m.position.x, nz, 0.8, colliders)) m.position.z = nz;
        m.velocity.multiplyScalar(Math.max(0, 1 - dt * 5));
        m.position.x = Math.max(-limit, Math.min(limit, m.position.x));
        m.position.z = Math.max(-limit, Math.min(limit, m.position.z));
        m.mesh.position.copy(m.position);
        continue;
      }

      // =========================================================================
      // DISTINCT TELEGRAPHED DODGEABLE ATTACK STATE MACHINE PER MONSTER TYPE!
      // =========================================================================
      if (m.attackPhase === 'windup') {
        m.attackTimer -= dt;
        const prog = 1 - Math.max(0, m.attackTimer / Math.max(0.01, m.attackMaxTimer));
        m.mesh.rotation.y = m.attackAngle;
        m.mesh.position.copy(m.position);

        if (m.type === 'slime') {
          // 🟢 Slime squashes flat before leaping onto the marked landing circle!
          if (body) body.scale.set(1 + prog * 0.38, 1 - prog * 0.45, 1 + prog * 0.38);
          m.warningRing.visible = true;
          m.warningRing.position.set(m.attackTargetX, 0.22, m.attackTargetZ);
          m.warningRing.scale.setScalar(0.35 + prog * 0.65);
          (m.warningRing.material as THREE.MeshBasicMaterial).color.setHex(prog > 0.7 ? 0xef4444 : 0x06b6d4);
        } else if (m.type === 'goblin') {
          // 👺 Goblin leans back winding up club along a clear orange-red dash lane!
          if (body) body.rotation.x = -prog * 0.32;
          if (club) club.rotation.x = 0.6 - prog * 1.4;
          m.warningLane.visible = true;
          m.warningLane.position.set(m.position.x, 0.23, m.position.z);
          m.warningLane.rotation.y = m.attackAngle;
          (m.warningLane.material as THREE.MeshBasicMaterial).color.setHex(prog > 0.7 ? 0xef4444 : 0xf97316);
        } else {
          // 🗿 Golem raises both stone arms overhead + expanding ground shockwave circle!
          if (armL) armL.position.y = 1.25 + prog * 1.15;
          if (armR) armR.position.y = 1.25 + prog * 1.15;
          if (body) body.position.x = Math.sin(prog * 35) * 0.08;
          m.warningRing.visible = true;
          m.warningRing.position.set(m.position.x, 0.22, m.position.z);
          m.warningRing.scale.setScalar(0.3 + prog * 0.7);
          (m.warningRing.material as THREE.MeshBasicMaterial).color.setHex(prog > 0.72 ? 0xef4444 : 0xf97316);
        }

        if (m.attackTimer <= 0) {
          m.attackPhase = 'strike';
          m.strikeHitFired = false;
          m.attackStartX = m.position.x;
          m.attackStartZ = m.position.z;
          m.attackMaxTimer = m.type === 'slime' ? 0.48 : m.type === 'goblin' ? 0.36 : 0.22;
          m.attackTimer = m.attackMaxTimer;
          if (m.type === 'slime') this.audio.playJump();
          else if (m.type === 'goblin') this.audio.playDash();
          else this.audio.playBossSlam();
        }
        continue;
      }

      if (m.attackPhase === 'strike') {
        m.attackTimer -= dt;
        const prog = 1 - Math.max(0, m.attackTimer / Math.max(0.01, m.attackMaxTimer));

        if (m.type === 'slime') {
          const nx = THREE.MathUtils.lerp(m.attackStartX, m.attackTargetX, prog);
          const nz = THREE.MathUtils.lerp(m.attackStartZ, m.attackTargetZ, prog);
          if (!collidesWithBoxes(nx, nz, 0.8, colliders)) {
            m.position.x = Math.max(-limit, Math.min(limit, nx));
            m.position.z = Math.max(-limit, Math.min(limit, nz));
          }
          m.position.y = Math.sin(prog * Math.PI) * 3.8;
          if (body) body.scale.set(0.85, 1.25, 0.85);
          m.mesh.position.copy(m.position);

          if (m.attackTimer <= 0) {
            m.position.y = 0;
            m.warningRing.visible = false;
            this.particles.spawnHitBurst(m.position.clone().add(new THREE.Vector3(0, 0.4, 0)), true);
            const distLand = Math.hypot(player.position.x - m.attackTargetX, player.position.z - m.attackTargetZ);
            if (!isDrivingCar && distLand <= 3.2 && player.position.y < 1.2) {
              player.applyBossKnockback(m.position, this.particles, this.audio, '🟢 โดนสไลม์กระโดดทับ!');
            }
            m.attackPhase = 'recover';
            m.attackMaxTimer = 0.95;
            m.attackTimer = 0.95;
          }
        } else if (m.type === 'goblin') {
          m.warningLane.visible = false;
          const dashSpd = 23;
          const nx = m.position.x + Math.sin(m.attackAngle) * dashSpd * dt;
          const nz = m.position.z + Math.cos(m.attackAngle) * dashSpd * dt;
          if (!collidesWithBoxes(nx, m.position.z, 0.75, colliders)) m.position.x = nx;
          if (!collidesWithBoxes(m.position.x, nz, 0.75, colliders)) m.position.z = nz;
          m.position.x = Math.max(-limit, Math.min(limit, m.position.x));
          m.position.z = Math.max(-limit, Math.min(limit, m.position.z));
          m.mesh.position.copy(m.position);
          if (body) body.rotation.x = 0.28;
          if (club) club.rotation.x = 1.65;

          const distDash = Math.hypot(player.position.x - m.position.x, player.position.z - m.position.z);
          if (!m.strikeHitFired && !isDrivingCar && distDash < 1.85) {
            m.strikeHitFired = true;
            player.applyBossKnockback(m.position, this.particles, this.audio, '👺 โดนก็อบลินพุ่งฟาด!');
          }

          if (m.attackTimer <= 0) {
            m.attackPhase = 'recover';
            m.attackMaxTimer = 1.05;
            m.attackTimer = 1.05;
          }
        } else {
          if (armL) armL.position.y = 0.85;
          if (armR) armR.position.y = 0.85;
          if (body) body.position.x = 0;
          if (!m.strikeHitFired) {
            m.strikeHitFired = true;
            m.warningRing.visible = false;
            this.particles.spawnHitBurst(m.position.clone().add(new THREE.Vector3(0, 0.5, 0)), true);
            this.cb.onCombatJuice(0.35, 0);
            const distQuake = Math.hypot(player.position.x - m.position.x, player.position.z - m.position.z);
            if (!isDrivingCar && distQuake <= 4.6 && player.position.y < 1.15) {
              player.applyBossKnockback(m.position, this.particles, this.audio, '🗿 โดนคลื่นกระแทกโกเล็ม! (กระโดดหลบได้)');
            }
          }
          if (m.attackTimer <= 0) {
            m.attackPhase = 'recover';
            m.attackMaxTimer = 1.35;
            m.attackTimer = 1.35;
          }
        }
        continue;
      }

      if (m.attackPhase === 'recover') {
        m.attackTimer -= dt;
        m.warningRing.visible = false;
        m.warningLane.visible = false;
        if (body) {
          body.scale.set(1.08, 0.9, 1.08);
          body.rotation.x *= 0.85;
          body.position.x = 0;
        }
        if (armL) armL.position.y = THREE.MathUtils.lerp(armL.position.y, 1.25, Math.min(1, dt * 4));
        if (armR) armR.position.y = THREE.MathUtils.lerp(armR.position.y, 1.25, Math.min(1, dt * 4));
        if (club) club.rotation.x = THREE.MathUtils.lerp(club.rotation.x, 0.6, Math.min(1, dt * 5));
        m.mesh.position.copy(m.position);
        if (m.attackTimer <= 0) {
          m.attackPhase = 'idle';
          m.attackCooldown = m.type === 'golem' ? 2.4 : m.type === 'slime' ? 2.1 : 1.9;
          if (body) {
            body.scale.set(1, 1, 1);
            body.rotation.x = 0;
          }
        }
        continue;
      }

      // Reset idle visual pose
      m.warningRing.visible = false;
      m.warningLane.visible = false;
      if (body) {
        body.scale.set(1, 1, 1);
        body.rotation.x = 0;
        body.position.x = 0;
      }
      if (armL) armL.position.y = 1.25;
      if (armR) armR.position.y = 1.25;
      if (club) club.rotation.x = 0.6;

      const toP = player.position.clone().sub(m.position).setY(0);
      const distP = toP.length();
      const moveDir = new THREE.Vector3();

      // Trigger Telegraphed Signature Attack when in each monster's ideal range!
      const triggerRange = m.type === 'goblin' ? 7.8 : m.type === 'slime' ? 6.2 : 4.5;
      if (distP < triggerRange && m.attackCooldown <= 0 && !player.isKnockedOut() && !isDrivingCar) {
        m.attackPhase = 'windup';
        m.attackAngle = Math.atan2(toP.x, toP.z);
        m.attackTargetX = player.position.x;
        m.attackTargetZ = player.position.z;
        m.attackMaxTimer = m.type === 'golem' ? 1.15 : m.type === 'slime' ? 0.88 : 0.78;
        m.attackTimer = m.attackMaxTimer;
        m.yaw = m.attackAngle;
        m.mesh.rotation.y = m.yaw;
        this.audio.playAlert();
        continue;
      }

      if (distP < 19 && !player.isKnockedOut()) {
        moveDir.copy(toP).normalize();
      } else {
        const toW = m.wanderTarget.clone().sub(m.position).setY(0);
        if (toW.length() < 1.8) {
          m.wanderTarget.copy(m.homePos).add(new THREE.Vector3((Math.random() - 0.5) * 14, 0, (Math.random() - 0.5) * 14));
        } else {
          moveDir.copy(toW).normalize();
        }
      }

      const spd = distP < 19 ? meta.speed * 1.12 : meta.speed * 0.65;
      const nx = m.position.x + moveDir.x * spd * dt;
      const nz = m.position.z + moveDir.z * spd * dt;
      if (!collidesWithBoxes(nx, m.position.z, 0.8, colliders)) m.position.x = nx;
      if (!collidesWithBoxes(m.position.x, nz, 0.8, colliders)) m.position.z = nz;
      m.position.x = Math.max(-limit, Math.min(limit, m.position.x));
      m.position.z = Math.max(-limit, Math.min(limit, m.position.z));

      m.yaw = lerpAngle(m.yaw, Math.atan2(moveDir.x, moveDir.z), Math.min(1, dt * 8));
      m.mesh.position.copy(m.position);
      m.mesh.rotation.y = m.yaw;

      // Cute bouncy walk animation
      m.phase += dt * (m.type === 'slime' ? 7 : 8.5);
      if (body) {
        body.position.y = Math.abs(Math.sin(m.phase)) * (m.type === 'slime' ? 0.45 : 0.18);
      }
    }
  }

  getAimTargets(): { pos: THREE.Vector3; label: string }[] {
    return this.monsters.map((m) => {
      const meta = MONSTER_META[m.type];
      return {
        pos: m.position.clone().add(new THREE.Vector3(0, m.type === 'golem' ? 1.5 : 1.0, 0)),
        label: `${meta.icon} ${meta.name} (${m.hp}/${m.maxHp})`,
      };
    });
  }

  getMinimapBlips(): MinimapBlip[] {
    const blips: MinimapBlip[] = [];
    for (const m of this.monsters) {
      blips.push({ x: m.position.x, z: m.position.z, color: '#f97316', radius: 4.0 });
    }
    for (const c of this.lootChests) {
      blips.push({ x: c.position.x, z: c.position.z, color: '#c084fc', radius: 5.2, pulse: true });
    }
    for (const hc of this.hiddenChests) {
      if (hc.respawnTimer <= 0) {
        blips.push({ x: hc.position.x, z: hc.position.z, color: '#38bdf8', radius: 4.2 });
      }
    }
    return blips;
  }

  getWorldLabels(): WorldLabel[] {
    const labels: WorldLabel[] = [];
    for (const m of this.monsters) {
      const meta = MONSTER_META[m.type];
      let text = `${meta.icon} ${meta.name} (${m.hp}/${m.maxHp})`;
      let cls = 'mission-kitten';
      if (m.attackPhase === 'windup') {
        cls = 'mission-thief';
        text =
          m.type === 'slime'
            ? '⚠️ สไลม์กำลังกระโดดทับ! ออกจากวง!'
            : m.type === 'goblin'
              ? '⚠️ ก็อบลินเตรียมพุ่ง! หลบด้านข้าง!'
              : '⚠️ โกเล็มเตรียมทุบ! กระโดด/ออกวง!';
      } else if (m.attackPhase === 'recover') {
        cls = 'mission-trash';
        text = `💫 ${meta.name} พักเหนื่อย! รีบสวน! (${m.hp}/${m.maxHp})`;
      }
      labels.push({
        id: m.id,
        position: m.position.clone().add(new THREE.Vector3(0, m.type === 'golem' ? 3.2 : 2.3, 0)),
        text,
        className: cls,
      });
    }
    for (const c of this.lootChests) {
      labels.push({
        id: c.id,
        position: c.position.clone().add(new THREE.Vector3(0, 2.2, 0)),
        text: c.fromBoss ? '🎁 กล่องแรร์บอส!' : '🎁 กล่องสมบัติหายาก!',
        className: 'mission-boss',
      });
    }
    for (const hc of this.hiddenChests) {
      if (hc.respawnTimer <= 0) {
        labels.push({
          id: hc.id,
          position: hc.position.clone().add(new THREE.Vector3(0, 2.1, 0)),
          text: '🗺️ หีบสมบัติลับ!',
          className: 'mission-cross',
        });
      }
    }
    return labels;
  }
}
