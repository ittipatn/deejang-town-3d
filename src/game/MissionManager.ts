import * as THREE from 'three';
import { createCuteKitten, createSDCharacter, SDCharacterRig } from './CharacterFactory';
import { toonMat } from './ToonMaterials';
import { WorldData } from './WorldBuilder';
import { ActionPromptState, ActiveQuest, BoxCollider, CrosswalkZone, MinimapBlip, WorldLabel } from './types';
import { collidesWithBoxes, lerpAngle, PlayerController, PunchHitPayload } from './PlayerController';
import { TrafficManager } from './TrafficManager';
import { SaveManager } from './SaveManager';
import { AudioManager } from './AudioManager';
import { ParticleSystem } from './ParticleSystem';
import { NpcManager } from './NpcManager';

interface LostWallet {
  id: string;
  mesh: THREE.Group;
  position: THREE.Vector3;
}

interface TrashItem {
  id: string;
  mesh: THREE.Group;
  position: THREE.Vector3;
}

interface ActiveThief {
  rig: SDCharacterRig;
  beacon: THREE.Mesh;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  velY: number;
  yaw: number;
  hp: number;
  maxHp: number;
  stunTimer: number;
  knockedOut: boolean;
  koTimer: number;
  hitCooldown: number;
  wanderTarget: THREE.Vector3;
}

interface ActiveBoss {
  rig: SDCharacterRig;
  beacon: THREE.Mesh;
  warningRing: THREE.Mesh;
  level: number;
  rewardBase: number;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  velY: number;
  yaw: number;
  hp: number;
  maxHp: number;
  stunTimer: number;
  knockedOut: boolean;
  koTimer: number;
  hitCooldown: number;
  slamCooldown: number;
  slamChargeTimer: number;
  slamRadius: number;
  damageAccumulator: number;
  lifeTimer: number;
}

interface CrosswalkQuest {
  id: string;
  rig: SDCharacterRig;
  beacon: THREE.Mesh;
  goalRing: THREE.Mesh;
  zone: CrosswalkZone;
  startPos: THREE.Vector3;
  goalPos: THREE.Vector3;
  position: THREE.Vector3;
  yaw: number;
  isElder: boolean;
  escorting: boolean;
  bumpCooldown: number;
}

interface KittenQuest {
  id: string;
  kittenMesh: THREE.Group;
  kittenBeacon: THREE.Mesh;
  ownerRig: SDCharacterRig;
  ownerRing: THREE.Mesh;
  kittenPos: THREE.Vector3;
  ownerPos: THREE.Vector3;
  pickedUp: boolean;
}

export interface EventBannerInfo {
  icon: string;
  text: string;
  mode: 'idle' | 'boss' | 'rush';
}

export interface MissionCallbacks {
  onScoreChanged: () => void;
  onToast: (msg: string, variant?: 'good' | 'bad' | 'alert' | 'normal') => void;
  onOpenShop: (tab?: 'items' | 'skills' | 'town' | 'blackmarket') => void;
  onOpenGacha: () => void;
  onCombatJuice: (shakeIntensity: number, hitStopSec: number) => void;
  onQuestEvent: (type: ActiveQuest['type'], amount?: number, absoluteValue?: number) => void;
  onBossDamaged?: (damage: number) => void;
  isNightTime: () => boolean;
}

export class MissionManager {
  private scene: THREE.Scene;
  private world: WorldData;
  private save: SaveManager;
  private audio: AudioManager;
  private particles: ParticleSystem;
  private npcs: NpcManager;
  private cb: MissionCallbacks;

  wallets: LostWallet[] = [];
  trashItems: TrashItem[] = [];
  thief: ActiveThief | null = null;
  boss: ActiveBoss | null = null;
  crosswalkQuests: CrosswalkQuest[] = [];
  kittenQuest: KittenQuest | null = null;

  carriedWallets = 0;
  carriedTrash = 0;
  carryingKitten = false;
  activeEscort: CrosswalkQuest | null = null;

  // Good-Deed Combo Streak!
  streakCount = 0;
  streakTimer = 0;

  private nextEventTimer = 35;
  private nextEventIsBoss = true;
  private rushBannerTimer = 0;
  private rushBannerText = '';
  private bossHitPlayerThisFight = false;

  private thiefRespawnTimer = 2.0;
  private walletRespawnTimer = 1.0;
  private crosswalkRespawnTimer = 1.0;
  private trashRespawnTimer = 1.0;
  private kittenRespawnTimer = 2.0;
  private idSeq = 1;

  constructor(
    scene: THREE.Scene,
    world: WorldData,
    save: SaveManager,
    audio: AudioManager,
    particles: ParticleSystem,
    npcs: NpcManager,
    cb: MissionCallbacks
  ) {
    this.scene = scene;
    this.world = world;
    this.save = save;
    this.audio = audio;
    this.particles = particles;
    this.npcs = npcs;
    this.cb = cb;

    this.spawnWallet();
    this.spawnWallet();
    this.spawnWallet();
    this.spawnTrash();
    this.spawnTrash();
    this.spawnTrash();
    this.spawnCrosswalkQuest();
    this.spawnCrosswalkQuest();
    this.spawnKittenQuest();
    this.spawnThief();
  }

  private nextId(prefix: string): string {
    return `${prefix}_${this.idSeq++}`;
  }

  getMaxStreakDuration(): number {
    return this.save.data.equippedPet === 'lucky_cat' ? 47 : 35;
  }

  getStreakMultiplier(): number {
    if (this.streakCount >= 5) return 3.0;
    if (this.streakCount === 4) return 2.5;
    if (this.streakCount === 3) return 2.0;
    if (this.streakCount === 2) return 1.5;
    return 1.0;
  }

  breakStreak(): void {
    if (this.streakCount >= 2) {
      this.cb.onToast('💔 คอมโบความดีขาดสะบั้น!', 'bad');
    }
    this.streakCount = 0;
    this.streakTimer = 0;
  }

  private rewardGoodDeed(basePoints: number, player: PlayerController, feverGain: number, petExtraMult = 1): number {
    this.streakCount += 1;
    this.streakTimer = this.getMaxStreakDuration();
    this.cb.onQuestEvent('reach_streak', 0, this.streakCount);

    const streakMult = this.getStreakMultiplier();
    const nightBonus = this.cb.isNightTime()
      ? this.save.data.equippedPet === 'owl'
        ? 1.35
        : 1.2
      : 1.0;
    const gravityMult = player.activeForm === 'gravity' ? 2.0 : 1.0;

    player.addFever(feverGain, this.save);
    return this.save.addGoodness(basePoints, streakMult * nightBonus * gravityMult * petExtraMult, true);
  }

  triggerBossEventNow(): void {
    if (this.boss) {
      this.cb.onToast('🎩 บอสจอมโจรอยู่ในเมืองแล้ว! รีบไปปราบเลย!', 'alert');
      return;
    }
    this.nextEventTimer = 75;
    this.nextEventIsBoss = false;
    this.spawnBoss();
  }

  getEventBannerInfo(): EventBannerInfo {
    if (this.boss) {
      return {
        icon: '🎩',
        text: this.boss.knockedOut
          ? `BOSS Lv.${this.boss.level} สลบแล้ว! กด [E] จับกุม (+${this.boss.rewardBase} ⭐)`
          : `BOSS Lv.${this.boss.level} บุกเมือง! เหลือเวลา ${Math.ceil(this.boss.lifeTimer)} วิ`,
        mode: 'boss',
      };
    }
    if (this.rushBannerTimer > 0) {
      return {
        icon: '💸',
        text: `${this.rushBannerText} (${Math.ceil(this.rushBannerTimer)} วิ)`,
        mode: 'rush',
      };
    }
    const label = this.nextEventIsBoss
      ? `อีเวนต์บอสจอมโจร Lv.${this.save.data.bossLevel}`
      : 'อีเวนต์ฝนเงินปลิว';
    return {
      icon: this.nextEventIsBoss ? '🎩' : '💸',
      text: `${label}ใน ${Math.ceil(this.nextEventTimer)} วิ (คลิกเรียกบอสทันที!)`,
      mode: 'idle',
    };
  }

  private createBeaconBeam(color: number, height = 7.5): THREE.Mesh {
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.58, height, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.position.y = height / 2;
    return beam;
  }

  private spawnWallet(customSpot?: THREE.Vector3): void {
    const spot = customSpot
      ? customSpot.clone()
      : this.world.safeWalkSpots[Math.floor(Math.random() * this.world.safeWalkSpots.length)].clone();
    if (!customSpot) {
      spot.x += (Math.random() - 0.5) * 6;
      spot.z += (Math.random() - 0.5) * 6;
    }
    if (collidesWithBoxes(spot.x, spot.z, 1.0, this.world.colliders)) return;

    const g = new THREE.Group();
    const walletBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.36, 0.26),
      toonMat(0xf59e0b, { emissive: 0xd97706, emissiveIntensity: 0.35 })
    );
    walletBody.position.y = 0.5;
    walletBody.castShadow = true;

    const bill = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.25, 0.06),
      toonMat(0x22c55e, { emissive: 0x16a34a, emissiveIntensity: 0.25 })
    );
    bill.position.set(0.1, 0.72, 0);
    bill.rotation.z = -0.25;

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.8, 18),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.16;

    const beam = this.createBeaconBeam(0xfacc15);
    g.add(walletBody, bill, ring, beam);
    g.position.copy(spot);
    this.scene.add(g);

    this.wallets.push({ id: this.nextId('wallet'), mesh: g, position: spot });
  }

  spawnRainbowBonusWallets(): void {
    for (let i = 0; i < 3; i++) {
      this.spawnWallet();
    }
  }

  spawnDroppedWalletAt(x: number, z: number): void {
    this.spawnWallet(new THREE.Vector3(x, 0, z));
  }

  dropCarriedWallet(player: PlayerController): THREE.Vector3 | null {
    if (this.carriedWallets <= 0) return null;
    this.carriedWallets -= 1;
    player.setCarryingWallet(this.carriedWallets > 0);
    const dropPos = player.position
      .clone()
      .add(new THREE.Vector3((Math.random() - 0.5) * 2.4, 0, (Math.random() - 0.5) * 2.4));
    this.spawnWallet(dropPos);
    return dropPos;
  }

  applyCoopBossDamage(damage: number, fromName: string): void {
    if (!this.boss || this.boss.knockedOut) return;
    this.boss.hp = Math.max(1, this.boss.hp - damage);
    this.particles.spawnHitBurst(this.boss.position.clone().add(new THREE.Vector3(0, 1.8, 0)), false);
    this.particles.spawnFloatingText(this.boss.position, `🤝 ${fromName} -${damage}`, 'pow');
  }

  private spawnCashWindRush(): void {
    this.rushBannerTimer = 25;
    this.rushBannerText = '💸 ลมพัดเงินปลิวทั่วสวน! รีบเก็บคืนตำรวจ!';
    this.audio.playAlert();
    this.cb.onToast('💸 อีเวนต์พิเศษ: ลมพัดเงินปลิว! กระเป๋าเงิน 6 ใบกระจายทั่วสวนสาธารณะ!', 'alert');
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.3;
      const rad = 7 + Math.random() * 9;
      this.spawnWallet(new THREE.Vector3(Math.cos(ang) * rad, 0, Math.sin(ang) * rad));
    }
  }

  private spawnTrash(): void {
    const ang = Math.random() * Math.PI * 2;
    const rad = 6 + Math.random() * 13;
    const spot = new THREE.Vector3(Math.cos(ang) * rad, 0, Math.sin(ang) * rad);
    if (collidesWithBoxes(spot.x, spot.z, 1.0, this.world.colliders)) return;

    const g = new THREE.Group();
    const can = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.42, 10),
      toonMat(Math.random() > 0.5 ? 0x38bdf8 : 0xfb7185)
    );
    can.position.y = 0.35;
    can.rotation.z = 0.7;
    can.castShadow = true;

    const glow = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.55, 16),
      new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.16;

    g.add(can, glow);
    g.position.copy(spot);
    this.scene.add(g);
    this.trashItems.push({ id: this.nextId('trash'), mesh: g, position: spot });
  }

  private spawnKittenQuest(): void {
    if (this.kittenQuest) return;
    const pick = this.world.kittenSpots[Math.floor(Math.random() * this.world.kittenSpots.length)];
    const furColors = [0xfb923c, 0xfef3c7, 0x94a3b8];
    const kittenMesh = createCuteKitten(furColors[Math.floor(Math.random() * furColors.length)]);
    kittenMesh.position.copy(pick.perch);
    this.scene.add(kittenMesh);

    const kittenBeacon = this.createBeaconBeam(0xfb923c, 6.5);
    kittenBeacon.position.set(pick.perch.x, 3.3, pick.perch.z);
    this.scene.add(kittenBeacon);

    const ownerRig = createSDCharacter({ archetype: 'civilian', shirtColor: 0xf472b6 });
    ownerRig.root.position.copy(pick.ownerPos);
    ownerRig.setMood('surprised');
    this.scene.add(ownerRig.root);

    const ownerRing = new THREE.Mesh(
      new THREE.RingGeometry(1.3, 1.85, 24),
      new THREE.MeshBasicMaterial({ color: 0xfb923c, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    );
    ownerRing.rotation.x = -Math.PI / 2;
    ownerRing.position.set(pick.ownerPos.x, 0.19, pick.ownerPos.z);
    ownerRing.visible = false;
    this.scene.add(ownerRing);

    this.kittenQuest = {
      id: this.nextId('kitten'),
      kittenMesh,
      kittenBeacon,
      ownerRig,
      ownerRing,
      kittenPos: pick.perch.clone(),
      ownerPos: pick.ownerPos.clone(),
      pickedUp: false,
    };
  }

  private spawnThief(): void {
    if (this.thief) return;
    const spawn = this.world.alleySpawns[Math.floor(Math.random() * this.world.alleySpawns.length)].clone();
    const rig = createSDCharacter({ archetype: 'thief' });
    rig.root.position.copy(spawn);
    const beacon = this.createBeaconBeam(0xef4444);
    rig.root.add(beacon);
    this.scene.add(rig.root);

    this.thief = {
      rig,
      beacon,
      position: spawn,
      velocity: new THREE.Vector3(),
      velY: 0,
      yaw: 0,
      hp: 6,
      maxHp: 6,
      stunTimer: 0,
      knockedOut: false,
      koTimer: 0,
      hitCooldown: 0,
      wanderTarget: this.world.safeWalkSpots[Math.floor(Math.random() * this.world.safeWalkSpots.length)].clone(),
    };

    this.npcs.addSpeech('thief_speech', this.thief.position, 'ฮ่าๆ จับให้ได้สิเจ้าหนู!', 'danger', 3.5);
    this.cb.onToast('🚨 มีโจรวิ่งราวโผล่ในเมือง! วิ่งไล่ต่อยคอมโบ 3 จังหวะให้สลบแล้วจับเลย!', 'alert');
    this.audio.playAlert();
  }

  private spawnBoss(): void {
    if (this.boss) return;
    const level = this.save.data.bossLevel;
    const maxHp = 12 + level * 5;
    const rewardBase = 300 + level * 120;

    const spawn = new THREE.Vector3(0, 0, -14);
    const rig = createSDCharacter({ archetype: 'boss', scale: Math.min(1.85, 1.42 + (level - 1) * 0.08) });
    rig.root.position.copy(spawn);
    const beacon = this.createBeaconBeam(0xa855f7, 13);
    rig.root.add(beacon);
    this.scene.add(rig.root);

    const slamRadius = Math.min(7.2, 5.2 + (level - 1) * 0.35);
    const warningRing = new THREE.Mesh(
      new THREE.RingGeometry(0.4, slamRadius, 36),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.48,
      })
    );
    warningRing.rotation.x = -Math.PI / 2;
    warningRing.position.set(spawn.x, 0.22, spawn.z);
    warningRing.visible = false;
    this.scene.add(warningRing);

    this.bossHitPlayerThisFight = false;
    this.boss = {
      rig,
      beacon,
      warningRing,
      level,
      rewardBase,
      position: spawn,
      velocity: new THREE.Vector3(),
      velY: 0,
      yaw: 0,
      hp: maxHp,
      maxHp,
      stunTimer: 0,
      knockedOut: false,
      koTimer: 0,
      hitCooldown: 0,
      slamCooldown: Math.max(2.2, 3.6 - level * 0.2),
      slamChargeTimer: 0,
      slamRadius,
      damageAccumulator: 0,
      lifeTimer: 80,
    };

    // Lv.2+ Boss calls in a regular thief sidekick too!
    if (level >= 2 && !this.thief) {
      this.spawnThief();
    }

    this.audio.playBossIntro();
    this.cb.onCombatJuice(0.45, 0);
    this.particles.spawnCelebration(spawn);
    this.npcs.addSpeech(
      'boss_speech',
      this.boss.position,
      `ฮ่าๆๆ จอมโจร Lv.${level} มาแล้ว! แปลงร่างมาสู้กันเลย!`,
      'danger',
      4.5
    );
    this.cb.onToast(`🎩 BOSS EVENT Lv.${level}! จอมโจรทักซิโด้บุกกลางเมือง! ปราบรับ +${rewardBase} ⭐!`, 'bad');
  }

  private spawnCrosswalkQuest(): void {
    const usedIds = new Set(this.crosswalkQuests.map((q) => q.zone.id));
    const freeZones = this.world.crosswalks.filter((z) => !usedIds.has(z.id));
    if (freeZones.length === 0) return;

    const zone = freeZones[Math.floor(Math.random() * freeZones.length)];
    const reverse = Math.random() > 0.5;
    const startPos = (reverse ? zone.end : zone.start).clone();
    const goalPos = (reverse ? zone.start : zone.end).clone();

    const isElder = Math.random() > 0.4;
    const rig = createSDCharacter({ archetype: isElder ? 'elder' : 'kid' });
    rig.root.position.copy(startPos);
    const dir = goalPos.clone().sub(startPos);
    const yaw = Math.atan2(dir.x, dir.z);
    rig.root.rotation.y = yaw;

    const beacon = this.createBeaconBeam(0x38bdf8);
    rig.root.add(beacon);
    this.scene.add(rig.root);

    const goalRing = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 2.0, 26),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.set(goalPos.x, 0.2, goalPos.z);
    goalRing.visible = false;
    this.scene.add(goalRing);

    this.crosswalkQuests.push({
      id: this.nextId('cross'),
      rig,
      beacon,
      goalRing,
      zone,
      startPos,
      goalPos,
      position: startPos.clone(),
      yaw,
      isElder,
      escorting: false,
      bumpCooldown: 0,
    });
  }

  handlePlayerPunch(payload: PunchHitPayload, player: PlayerController): boolean {
    const { hitOrigin, radius, damage, isHeroGlove, comboStep, isDash, activeForm } = payload;
    const playerPos = player.position;

    // 1. Check Boss Phantom Thief
    if (this.boss && !this.boss.knockedOut && this.boss.hitCooldown <= 0) {
      const dist = Math.hypot(this.boss.position.x - hitOrigin.x, this.boss.position.z - hitOrigin.z);
      if (dist <= radius + 1.0) {
        this.boss.hitCooldown = activeForm === 'ninja' ? 0.12 : 0.2;
        this.boss.hp = Math.max(0, this.boss.hp - damage);
        this.boss.damageAccumulator += damage;
        this.cb.onBossDamaged?.(damage);
        this.boss.stunTimer = activeForm === 'hulk' || comboStep === 3 || isDash ? 0.55 : 0.25;
        player.addFever(5, this.save);

        if (this.boss.slamChargeTimer > 0 && (comboStep === 3 || isDash || activeForm === 'hulk')) {
          this.boss.slamChargeTimer = 0;
          this.boss.warningRing.visible = false;
          this.boss.slamCooldown = 4.2;
          this.npcs.addSpeech('boss_speech', this.boss.position, 'เหวอ! โดนขัดท่าไม้ตาย!', 'good', 2.0);
        }

        const push = this.boss.position.clone().sub(playerPos).setY(0);
        if (push.lengthSq() < 0.01) push.set(1, 0, 0);
        push.normalize().multiplyScalar(activeForm === 'hulk' ? 15 : comboStep === 3 ? 11 : 6.5);
        this.boss.velocity.copy(push);
        if (comboStep === 3 || activeForm === 'hulk') {
          this.boss.velY = activeForm === 'hulk' ? 11.5 : 9.2;
        }

        if (this.boss.damageAccumulator >= 5) {
          this.boss.damageAccumulator -= 5;
          const dropSpot = this.boss.position
            .clone()
            .add(new THREE.Vector3((Math.random() - 0.5) * 4, 0, (Math.random() - 0.5) * 4));
          this.spawnWallet(dropSpot);
        }

        this.particles.spawnHitBurst(this.boss.position.clone().add(new THREE.Vector3(0, 1.8, 0)), true);
        const popLabel =
          activeForm === 'hulk'
            ? `MEGA SMASH! -${damage}`
            : activeForm === 'ninja'
              ? `CRIT! -${damage}`
              : comboStep === 3
                ? `UPPERCUT! -${damage}`
                : isDash
                  ? `DASH SMASH! -${damage}`
                  : `POW! -${damage}`;
        this.particles.spawnFloatingText(this.boss.position, popLabel, 'pow');
        this.audio.playPunchHit(isHeroGlove || activeForm === 'hulk', comboStep);
        this.cb.onCombatJuice(activeForm === 'hulk' ? 0.65 : comboStep === 3 ? 0.5 : 0.22, comboStep === 3 ? 0.05 : 0.02);

        if (this.boss.hp <= 0) {
          this.boss.knockedOut = true;
          this.boss.koTimer = 18;
          this.boss.slamChargeTimer = 0;
          this.boss.warningRing.visible = false;
          this.boss.rig.setMood('dizzy');
          this.boss.rig.setDizzy(true);
          this.npcs.addSpeech('boss_speech', this.boss.position, 'ม่ายยย! หมัดฮีโร่แรงเกินไปแล้ว!', 'good', 4.5);
          this.cb.onToast(`💥 บอส Lv.${this.boss.level} สลบแล้ว! รีบกด [E] จับกุมรับรางวัลใหญ่!`, 'good');
          this.audio.playWhistle();
        }
        return true;
      }
    }

    // 2. Check Regular Thief
    if (this.thief && !this.thief.knockedOut && this.thief.hitCooldown <= 0) {
      const dist = Math.hypot(this.thief.position.x - hitOrigin.x, this.thief.position.z - hitOrigin.z);
      if (dist <= radius + 0.65) {
        this.thief.hitCooldown = activeForm === 'ninja' ? 0.12 : 0.2;
        this.thief.hp = Math.max(0, this.thief.hp - damage);
        this.thief.stunTimer = comboStep === 3 || isDash || activeForm === 'hulk' ? 0.65 : 0.4;
        player.addFever(4, this.save);

        const push = this.thief.position.clone().sub(playerPos).setY(0);
        if (push.lengthSq() < 0.01) push.set(1, 0, 0);
        push.normalize().multiplyScalar(activeForm === 'hulk' ? 16 : comboStep === 3 || isHeroGlove ? 12.5 : 8.5);
        this.thief.velocity.copy(push);
        if (comboStep === 3 || activeForm === 'hulk') {
          this.thief.velY = activeForm === 'hulk' ? 12.0 : 9.5;
        }

        this.particles.spawnHitBurst(
          this.thief.position.clone().add(new THREE.Vector3(0, 1.3, 0)),
          isHeroGlove || comboStep === 3 || activeForm === 'hulk'
        );
        const popLabel =
          activeForm === 'hulk'
            ? `SMASH! -${damage}`
            : comboStep === 3
              ? 'UPPERCUT!!'
              : isDash
                ? 'TACKLE!'
                : `POW! -${damage}`;
        this.particles.spawnFloatingText(this.thief.position, popLabel, 'pow');
        this.audio.playPunchHit(isHeroGlove || activeForm === 'hulk', comboStep);
        this.cb.onCombatJuice(activeForm === 'hulk' ? 0.55 : comboStep === 3 ? 0.45 : 0.2, comboStep === 3 ? 0.045 : 0.02);

        if (this.thief.hp <= 0) {
          this.thief.knockedOut = true;
          this.thief.koTimer = 14;
          this.thief.rig.setMood('dizzy');
          this.thief.rig.setDizzy(true);
          this.npcs.addSpeech('thief_speech', this.thief.position, 'อ๊ากก มึนหัวจัง ยอมแล้วจ้า!', 'good', 4.0);
          this.cb.onToast('💥 โจรสลบแล้ว! รีบเดินเข้าไปกด [E] จับกุมเลย!', 'good');
          this.audio.playWhistle();
        } else {
          this.npcs.addSpeech('thief_speech', this.thief.position, 'โอ๊ย! หมัดหนักชะมัด!', 'danger', 1.6);
        }
        return true;
      }
    }

    return false;
  }

  getPromptForPlayer(playerPos: THREE.Vector3): ActionPromptState | null {
    if (this.boss && this.boss.knockedOut && playerPos.distanceTo(this.boss.position) < 4.0) {
      return { key: 'E', text: `จับกุมบอส Lv.${this.boss.level}! (+${this.boss.rewardBase} ⭐)` };
    }
    if (this.thief && this.thief.knockedOut && playerPos.distanceTo(this.thief.position) < 3.2) {
      return { key: 'E', text: 'จับกุมโจร (+150 ⭐)' };
    }
    if (this.kittenQuest && this.carryingKitten && playerPos.distanceTo(this.kittenQuest.ownerPos) < 3.2) {
      return { key: 'E', text: 'คืนลูกแมวให้เจ้าของ (+110 ⭐)' };
    }
    if (this.kittenQuest && !this.kittenQuest.pickedUp) {
      const horizDist = Math.hypot(
        playerPos.x - this.kittenQuest.kittenPos.x,
        playerPos.z - this.kittenQuest.kittenPos.z
      );
      if (horizDist < 2.6) {
        return { key: 'E', text: 'อุ้มลูกแมวหลงทาง 🐱' };
      }
    }
    const stealGain = this.save.hasBlackMarketItem('sneaky_boots') ? 150 : 110;
    if (this.carriedWallets > 0 && playerPos.distanceTo(this.world.policeDropZone) < 3.6) {
      return {
        key: 'E',
        text: `ส่งเงินคืนตำรวจ (${this.carriedWallets} ใบ) +${this.carriedWallets * 80} ⭐`,
        secondaryKey: 'Q',
        secondaryText: `แอบฮุบเงิน (+${stealGain} ⭐ ทันที | -100 ชื่อเสียง & ตำรวจไล่!)`,
      };
    }
    if (playerPos.distanceTo(this.world.blackMarketZone) < 3.4) {
      return { key: 'E', text: 'เข้าร้านตลาดมืดหลังร้าน 🕶️' };
    }
    if (playerPos.distanceTo(this.world.gachaZone) < 3.2) {
      return { key: 'E', text: 'หมุนตู้กาชาปอง & ตู้แต่งตัว (100 ⭐)' };
    }
    if (playerPos.distanceTo(this.world.shopZone) < 3.6) {
      return { key: 'E', text: 'เข้าร้าน Hero Shop & พัฒนาเมือง' };
    }
    if (!this.activeEscort) {
      for (const q of this.crosswalkQuests) {
        if (!q.escorting && playerPos.distanceTo(q.position) < 3.0) {
          return {
            key: 'E',
            text: q.isElder ? 'จูงมือคุณยายข้ามถนน (+100 ⭐)' : 'พาน้องข้ามถนน (+100 ⭐)',
          };
        }
      }
    }
    for (const w of this.wallets) {
      if (playerPos.distanceTo(w.position) < 2.6) {
        return { key: 'E', text: 'เก็บกระเป๋าเงินที่ตก' };
      }
    }
    if (this.carriedTrash > 0) {
      for (const bin of this.world.trashBins) {
        if (playerPos.distanceTo(bin.position) < 3.0) {
          return { key: 'E', text: `ทิ้งขยะลงถัง (${this.carriedTrash} ชิ้น) +${this.carriedTrash * 30} ⭐` };
        }
      }
    }
    for (const t of this.trashItems) {
      if (playerPos.distanceTo(t.position) < 2.5) {
        return { key: 'E', text: 'เก็บขยะไปทิ้งถัง' };
      }
    }
    if (this.carriedWallets > 0) {
      return {
        key: 'ป้อมตำรวจ',
        text: 'นำกระเป๋าเงินไปส่งที่ป้อมตำรวจ (ทิศเหนือ)',
        secondaryKey: 'Q',
        secondaryText: `แอบฮุบเงิน (+${stealGain} ⭐ ทันที | -100 ชื่อเสียง & ตำรวจไล่!)`,
      };
    }
    return null;
  }

  handleInteract(player: PlayerController): void {
    const p = player.position;

    // 1. Arrest knocked-out BOSS!
    if (this.boss && this.boss.knockedOut && p.distanceTo(this.boss.position) < 4.2) {
      const gained = this.rewardGoodDeed(this.boss.rewardBase, player, 45);
      this.save.data.stats.bossesDefeated += 1;
      if (!this.bossHitPlayerThisFight) {
        this.save.data.stats.bossNoHitWins += 1;
      }
      this.save.data.bossLevel += 1;
      this.save.save();
      this.particles.spawnCelebration(this.boss.position);
      this.particles.spawnCelebration(this.boss.position.clone().add(new THREE.Vector3(1.5, 1, 0)));
      this.particles.spawnCelebration(this.boss.position.clone().add(new THREE.Vector3(-1.5, 1, 0)));
      this.particles.spawnFloatingText(this.boss.position, `+${gained} ⭐ ปราบบอส Lv.${this.boss.level}!!`, 'good');
      this.audio.playGoodDeed(this.streakCount + 2);
      this.cb.onCombatJuice(0.5, 0);
      player.triggerCheer();
      this.cb.onToast(`🏆 ปราบบอส Lv.${this.boss.level} สำเร็จ! รับ +${gained} ⭐ (รอบหน้าบอส Lv.${this.save.data.bossLevel}!)`, 'good');
      this.cb.onQuestEvent('defeat_boss', 1);
      this.scene.remove(this.boss.rig.root);
      this.scene.remove(this.boss.warningRing);
      this.boss = null;
      this.cb.onScoreChanged();
      return;
    }

    // 2. Arrest knocked-out thief
    if (this.thief && this.thief.knockedOut && p.distanceTo(this.thief.position) < 3.4) {
      const gained = this.rewardGoodDeed(150, player, 28);
      this.save.data.stats.thievesCaught += 1;
      this.save.save();
      this.particles.spawnCelebration(this.thief.position);
      this.particles.spawnFloatingText(this.thief.position, `+${gained} ⭐ จับโจรสำเร็จ!`, 'good');
      this.audio.playGoodDeed(this.streakCount);
      player.triggerCheer();
      this.cb.onToast(`🦸 จับกุมโจรวิ่งราวสำเร็จ! ได้รับ +${gained} ⭐`, 'good');
      this.cb.onQuestEvent('catch_thief', 1);
      this.scene.remove(this.thief.rig.root);
      this.thief = null;
      this.thiefRespawnTimer = 14;
      this.cb.onScoreChanged();
      return;
    }

    // 3. Return kitten to owner
    if (this.kittenQuest && this.carryingKitten && p.distanceTo(this.kittenQuest.ownerPos) < 3.5) {
      const gained = this.rewardGoodDeed(110, player, 24);
      this.save.data.stats.kittensRescued += 1;
      this.save.save();
      this.carryingKitten = false;
      player.setCarryingKitten(false);
      this.particles.spawnCelebration(this.kittenQuest.ownerPos);
      this.particles.spawnFloatingText(this.kittenQuest.ownerPos, `+${gained} ⭐ ช่วยลูกแมว!`, 'good');
      this.audio.playMeow();
      this.audio.playGoodDeed(this.streakCount);
      player.triggerCheer();
      this.npcs.addSpeech(
        `owner_${this.kittenQuest.id}`,
        this.kittenQuest.ownerPos.clone(),
        'เย้! เจ้าเหมียวกลับมาแล้ว ขอบคุณมากนะ!',
        'good',
        3.5
      );
      this.cb.onToast(`🐱 คืนลูกแมวให้เจ้าของสำเร็จ! ได้รับ +${gained} ⭐`, 'good');
      this.cb.onQuestEvent('rescue_kitten', 1);
      this.scene.remove(this.kittenQuest.ownerRig.root);
      this.scene.remove(this.kittenQuest.ownerRing);
      this.kittenQuest = null;
      this.kittenRespawnTimer = 15;
      this.cb.onScoreChanged();
      return;
    }

    // 4. Pick up kitten
    if (this.kittenQuest && !this.kittenQuest.pickedUp) {
      const horizDist = Math.hypot(
        p.x - this.kittenQuest.kittenPos.x,
        p.z - this.kittenQuest.kittenPos.z
      );
      if (horizDist < 2.8) {
        this.kittenQuest.pickedUp = true;
        this.carryingKitten = true;
        player.setCarryingKitten(true);
        this.scene.remove(this.kittenQuest.kittenMesh);
        this.scene.remove(this.kittenQuest.kittenBeacon);
        this.kittenQuest.ownerRing.visible = true;
        this.audio.playMeow();
        this.particles.spawnFloatingText(p, '🐱 อุ้มเจ้าเหมียวขึ้นหัว!', 'good');
        this.cb.onToast('🐱 พาลูกแมวกลับไปคืนเจ้าของที่วงกลมสีส้มใกล้ๆ (+110 ⭐)', 'normal');
        return;
      }
    }

    // 5. Return carried wallets at Police Box
    if (this.carriedWallets > 0 && p.distanceTo(this.world.policeDropZone) < 3.8) {
      const count = this.carriedWallets;
      const shibaBonus = this.save.data.equippedPet === 'shiba' ? 1.25 : 1.0;
      const gained = this.rewardGoodDeed(count * 80, player, count * 18, shibaBonus);
      this.save.data.stats.moneyReturned += count;
      this.save.save();
      this.carriedWallets = 0;
      player.setCarryingWallet(false);
      this.particles.spawnCelebration(this.world.policeDropZone);
      this.particles.spawnFloatingText(p, `+${gained} ⭐ พลเมืองดี!`, 'good');
      this.audio.playGoodDeed(this.streakCount);
      player.triggerCheer();
      this.npcs.addSpeech(
        'chief_police',
        this.world.policeDropZone.clone().add(new THREE.Vector3(2.4, 0, -1)),
        'ยอดเยี่ยมมาก! ขอบใจนะพลเมืองดี!',
        'good',
        3.5
      );
      this.cb.onToast(`👮 คืนเงินให้ตำรวจ ${count} ใบ! ได้รับ +${gained} ⭐`, 'good');
      this.cb.onQuestEvent('return_money', count);
      this.cb.onScoreChanged();
      return;
    }

    // 6. Open Black Market
    if (p.distanceTo(this.world.blackMarketZone) < 3.6) {
      this.cb.onOpenShop('blackmarket');
      return;
    }

    // 7. Open Gacha Machine
    if (p.distanceTo(this.world.gachaZone) < 3.4) {
      this.cb.onOpenGacha();
      return;
    }

    // 8. Open Hero Shop
    if (p.distanceTo(this.world.shopZone) < 3.8) {
      this.cb.onOpenShop('items');
      return;
    }

    // 8. Start escorting crosswalk pedestrian
    if (!this.activeEscort) {
      for (const q of this.crosswalkQuests) {
        if (!q.escorting && p.distanceTo(q.position) < 3.2) {
          q.escorting = true;
          q.beacon.visible = false;
          q.goalRing.visible = true;
          this.activeEscort = q;
          this.audio.playPickup();
          this.npcs.addSpeech(
            q.id,
            q.position,
            q.isElder ? 'ขอบใจนะลูก พาข้ามไปฝั่งนู้นทีจ้า!' : 'เย้! พี่พาข้ามถนนหน่อยนะ!',
            'good',
            3.2
          );
          this.cb.onToast('🚦 เดินจูงมือไปที่วงกลมสีเขียวฝั่งตรงข้าม (ระวังรถด้วยนะ!)', 'normal');
          return;
        }
      }
    }

    // 9. Pickup wallet
    for (let i = 0; i < this.wallets.length; i++) {
      const w = this.wallets[i];
      if (p.distanceTo(w.position) < 2.8) {
        this.collectWallet(i, player);
        return;
      }
    }

    // 10. Dispose carried trash in bin
    if (this.carriedTrash > 0) {
      for (const bin of this.world.trashBins) {
        if (p.distanceTo(bin.position) < 3.2) {
          const count = this.carriedTrash;
          const gained = this.rewardGoodDeed(count * 30, player, count * 12);
          this.save.data.stats.trashCleaned += count;
          this.save.save();
          this.carriedTrash = 0;
          this.particles.spawnCelebration(bin.position);
          this.particles.spawnFloatingText(bin.position, `+${gained} ⭐ เมืองสะอาด!`, 'good');
          this.audio.playGoodDeed(this.streakCount);
          player.triggerCheer();
          this.cb.onToast(`♻️ ทิ้งขยะลงถัง ${count} ชิ้น! ได้รับ +${gained} ⭐`, 'good');
          this.cb.onQuestEvent('clean_trash', count);
          this.cb.onScoreChanged();
          return;
        }
      }
    }

    // 11. Pickup trash
    for (let i = 0; i < this.trashItems.length; i++) {
      const t = this.trashItems[i];
      if (p.distanceTo(t.position) < 2.7) {
        this.collectTrash(i);
        return;
      }
    }
  }

  handleSecondaryAction(player: PlayerController): void {
    if (this.carriedWallets <= 0) return;
    this.carriedWallets -= 1;
    player.setCarryingWallet(this.carriedWallets > 0);
    this.breakStreak();

    const hasSneaky = this.save.hasBlackMarketItem('sneaky_boots');
    const cashGain = hasSneaky ? 150 : 110;
    const { cash, repLoss } = this.save.addStolenCash(cashGain, 100);
    this.save.data.stats.moneyStolen += 1;
    this.save.save();

    // Instant Adrenaline Rush buff to outrun the police!
    player.triggerAdrenaline(hasSneaky ? 9.0 : 6.0);
    this.npcs.triggerTheftWanted(player.position, this.audio);

    this.audio.playPickup();
    this.audio.playBadDeed();
    this.particles.spawnFloatingText(player.position, `+${cash} ⭐ เงินร้อน! (${repLoss} ชื่อเสียง)`, 'pow');
    this.cb.onToast(
      `😈 แอบฮุบเงินสด +${cash} ⭐ ทันที! (ชื่อเสียง ${repLoss}) 🚨 รีบหนีตำรวจก่อนโดนยึด -160 ⭐!`,
      'bad'
    );
    this.cb.onScoreChanged();
  }

  private collectWallet(index: number, player: PlayerController): void {
    const w = this.wallets[index];
    this.scene.remove(w.mesh);
    this.wallets.splice(index, 1);
    this.carriedWallets += 1;
    player.setCarryingWallet(true);
    this.audio.playPickup();
    this.particles.spawnFloatingText(player.position, '💰 เก็บกระเป๋าเงิน!', 'good');
    this.cb.onToast('💰 เก็บเงินได้แล้ว! นำไปส่งที่ป้อมตำรวจ (ทิศเหนือ) หรือกด [Q] แอบฮุบเอง', 'normal');
  }

  private collectTrash(index: number): void {
    const t = this.trashItems[index];
    this.scene.remove(t.mesh);
    this.trashItems.splice(index, 1);
    this.carriedTrash += 1;
    this.audio.playPickup();
    this.cb.onToast('🗑️ เก็บขยะแล้ว! นำไปทิ้งถังขยะสีเขียวใกล้ๆ (+30 ⭐)', 'normal');
  }

  getNearestMissionTarget(playerPos: THREE.Vector3): THREE.Vector3 | null {
    if (this.boss) return this.boss.position;
    if (this.activeEscort) return this.activeEscort.goalPos;
    if (this.carryingKitten && this.kittenQuest) return this.kittenQuest.ownerPos;
    if (this.carriedWallets > 0) return this.world.policeDropZone;

    const candidates: THREE.Vector3[] = [];
    if (this.thief) candidates.push(this.thief.position);
    if (this.kittenQuest && !this.kittenQuest.pickedUp) candidates.push(this.kittenQuest.kittenPos);
    for (const q of this.crosswalkQuests) candidates.push(q.position);
    for (const w of this.wallets) candidates.push(w.position);

    let best: THREE.Vector3 | null = null;
    let bestDist = Infinity;
    for (const c of candidates) {
      const d = playerPos.distanceTo(c);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return best;
  }

  update(dt: number, player: PlayerController, traffic: TrafficManager, colliders: BoxCollider[]): void {
    const now = performance.now() * 0.003;
    const isGravityForm = player.activeForm === 'gravity';
    const hasMagnet = this.save.hasItem('cash_magnet') || isGravityForm;
    const magnetRange = isGravityForm ? 24.0 : 9.5;
    const magnetSpeed = isGravityForm ? 12.0 : 6.5;

    if (this.streakTimer > 0) {
      // Gravity Star pauses streak decay!
      if (!isGravityForm) {
        this.streakTimer = Math.max(0, this.streakTimer - dt);
      }
      if (this.streakTimer === 0) this.streakCount = 0;
    }
    player.setStreakAura(this.streakCount >= 3);

    if (this.rushBannerTimer > 0) {
      this.rushBannerTimer = Math.max(0, this.rushBannerTimer - dt);
    }
    if (!this.boss && this.rushBannerTimer <= 0) {
      this.nextEventTimer -= dt;
      if (this.nextEventTimer <= 0) {
        if (this.nextEventIsBoss) {
          this.spawnBoss();
          this.nextEventIsBoss = false;
          this.nextEventTimer = 65;
        } else {
          this.spawnCashWindRush();
          this.nextEventIsBoss = true;
          this.nextEventTimer = 60;
        }
      }
    }

    // Animate & magnetize wallets
    for (let i = this.wallets.length - 1; i >= 0; i--) {
      const w = this.wallets[i];
      w.mesh.children[0].rotation.y = now * 1.4;
      w.mesh.children[0].position.y = 0.55 + Math.sin(now * 2 + i) * 0.14;
      w.mesh.children[1].rotation.y = now * 1.4;
      w.mesh.children[1].position.y = 0.77 + Math.sin(now * 2 + i) * 0.14;

      if (hasMagnet) {
        const d = w.position.distanceTo(player.position);
        if (d < magnetRange) {
          w.position.lerp(player.position, Math.min(1, dt * magnetSpeed));
          w.mesh.position.copy(w.position);
          if (d < 1.55) this.collectWallet(i, player);
        }
      }
    }

    // Animate & magnetize trash
    for (let i = this.trashItems.length - 1; i >= 0; i--) {
      const t = this.trashItems[i];
      t.mesh.children[0].rotation.y = now;
      if (hasMagnet) {
        const d = t.position.distanceTo(player.position);
        if (d < magnetRange) {
          t.position.lerp(player.position, Math.min(1, dt * magnetSpeed));
          t.mesh.position.copy(t.position);
          if (d < 1.55) this.collectTrash(i);
        }
      }
    }

    if (this.kittenQuest) {
      this.kittenQuest.ownerRig.animate(dt, 0, false, 0, false);
      if (!this.kittenQuest.pickedUp) {
        this.kittenQuest.kittenMesh.rotation.y = Math.sin(now * 1.2) * 0.5;
        this.kittenQuest.kittenMesh.position.y = this.kittenQuest.kittenPos.y + Math.abs(Math.sin(now * 2.5)) * 0.14;
      } else {
        const pulse = 1 + Math.sin(now * 3) * 0.1;
        this.kittenQuest.ownerRing.scale.setScalar(pulse);
      }
    } else {
      this.kittenRespawnTimer -= dt;
      if (this.kittenRespawnTimer <= 0) this.spawnKittenQuest();
    }

    if (this.wallets.length < 3) {
      this.walletRespawnTimer -= dt;
      if (this.walletRespawnTimer <= 0) {
        this.walletRespawnTimer = 6.5;
        this.spawnWallet();
      }
    }
    if (this.trashItems.length < 3) {
      this.trashRespawnTimer -= dt;
      if (this.trashRespawnTimer <= 0) {
        this.trashRespawnTimer = 8.0;
        this.spawnTrash();
      }
    }
    if (this.crosswalkQuests.length < 2) {
      this.crosswalkRespawnTimer -= dt;
      if (this.crosswalkRespawnTimer <= 0) {
        this.crosswalkRespawnTimer = 7.0;
        this.spawnCrosswalkQuest();
      }
    }
    if (!this.thief) {
      this.thiefRespawnTimer -= dt;
      if (this.thiefRespawnTimer <= 0) this.spawnThief();
    }

    const dragonSlow = this.save.data.equippedPet === 'mini_dragon' ? 0.8 : 1.0;
    this.updateBoss(dt, player, colliders, dragonSlow);
    this.updateThief(dt, player, colliders, dragonSlow, traffic);
    this.updateCrosswalks(dt, player, traffic);
  }

  private updateBoss(dt: number, player: PlayerController, colliders: BoxCollider[], slowMult: number): void {
    const b = this.boss;
    if (!b) return;
    if (b.hitCooldown > 0) b.hitCooldown -= dt;

    if (b.position.y > 0 || b.velY > 0) {
      b.velY -= 24 * dt;
      b.position.y = Math.max(0, b.position.y + b.velY * dt);
      if (b.position.y === 0) b.velY = 0;
    }

    const limit = this.world.worldHalfSize - 3.0;

    if (b.knockedOut) {
      b.koTimer -= dt;
      b.rig.root.position.copy(b.position);
      b.rig.animate(dt, 0, false, 0, true);
      if (b.koTimer <= 0) {
        b.knockedOut = false;
        b.hp = Math.round(b.maxHp * 0.35);
        b.rig.setDizzy(false);
        b.rig.setMood('thief');
        this.npcs.addSpeech('boss_speech', b.position, 'ฟื้นแล้ว! ยังจับฉันไม่ได้หรอก!', 'danger', 2.4);
      }
      return;
    }

    b.lifeTimer -= dt;
    if (b.lifeTimer <= 0) {
      this.cb.onToast(`🎩 บอส Lv.${b.level} หนีหายไปในเงามืดแล้ว! รอรอบหน้ามาแก้มือนะ!`, 'alert');
      this.scene.remove(b.rig.root);
      this.scene.remove(b.warningRing);
      this.boss = null;
      return;
    }

    if (b.stunTimer > 0) {
      b.stunTimer -= dt;
      const nx = b.position.x + b.velocity.x * dt;
      const nz = b.position.z + b.velocity.z * dt;
      if (!collidesWithBoxes(nx, b.position.z, 0.8, colliders)) b.position.x = nx;
      if (!collidesWithBoxes(b.position.x, nz, 0.8, colliders)) b.position.z = nz;
      b.velocity.multiplyScalar(Math.max(0, 1 - dt * 5.5));
      b.position.x = Math.max(-limit, Math.min(limit, b.position.x));
      b.position.z = Math.max(-limit, Math.min(limit, b.position.z));
      b.rig.root.position.copy(b.position);
      b.rig.animate(dt, 0, b.position.y > 0.1, 0, true);
      return;
    }

    if (b.slamChargeTimer > 0) {
      b.slamChargeTimer -= dt;
      const progress = 1 - Math.max(0, b.slamChargeTimer / 1.15);
      b.warningRing.visible = true;
      b.warningRing.position.set(b.position.x, 0.22, b.position.z);
      b.warningRing.scale.setScalar(0.25 + progress * 0.75);
      b.rig.root.position.set(b.position.x, b.position.y + Math.sin(progress * Math.PI) * 2.2, b.position.z);
      b.rig.animate(dt, 0, true, 0, false);

      if (b.slamChargeTimer <= 0) {
        b.warningRing.visible = false;
        b.slamCooldown = Math.max(2.6, 4.6 - b.level * 0.25);
        this.audio.playBossSlam();
        this.cb.onCombatJuice(0.6, 0);
        this.particles.spawnHitBurst(b.position.clone().add(new THREE.Vector3(0, 0.5, 0)), true);
        this.particles.spawnHitBurst(b.position.clone().add(new THREE.Vector3(2.2, 0.4, 0)), true);
        this.particles.spawnHitBurst(b.position.clone().add(new THREE.Vector3(-2.2, 0.4, 0)), true);

        const distToPlayer = Math.hypot(player.position.x - b.position.x, player.position.z - b.position.z);
        if (distToPlayer <= b.slamRadius && player.position.y < 1.35) {
          if (player.activeForm !== 'hulk') {
            this.bossHitPlayerThisFight = true;
          }
          player.applyBossKnockback(b.position, this.particles, this.audio);
        }
      }
      return;
    }

    if (b.slamCooldown > 0) b.slamCooldown -= dt;

    const toPlayer = player.position.clone().sub(b.position).setY(0);
    const dist = toPlayer.length();

    if (dist < 6.4 && b.slamCooldown <= 0 && b.position.y <= 0.05) {
      b.slamChargeTimer = 1.15;
      this.npcs.addSpeech('boss_speech', b.position, 'รับคลื่นกระแทกไปซะ! (กระโดดหลบเร็ว!)', 'danger', 1.4);
      this.audio.playAlert();
      return;
    }

    let moveDir = new THREE.Vector3();
    let speed = 5.6 * slowMult;
    if (dist < 14 && dist > 4.2) {
      moveDir.copy(toPlayer).normalize();
      speed = 6.2 * slowMult;
    } else if (dist <= 4.2) {
      moveDir.set(-toPlayer.z, 0, toPlayer.x).normalize();
      speed = 4.8 * slowMult;
    } else {
      const t = performance.now() * 0.0005;
      const target = new THREE.Vector3(Math.cos(t) * 14, 0, Math.sin(t) * 14);
      moveDir.copy(target.sub(b.position).setY(0)).normalize();
    }

    const nx = b.position.x + moveDir.x * speed * dt;
    const nz = b.position.z + moveDir.z * speed * dt;
    if (!collidesWithBoxes(nx, b.position.z, 0.8, colliders)) b.position.x = nx;
    if (!collidesWithBoxes(b.position.x, nz, 0.8, colliders)) b.position.z = nz;
    b.position.x = Math.max(-limit, Math.min(limit, b.position.x));
    b.position.z = Math.max(-limit, Math.min(limit, b.position.z));
    b.yaw = lerpAngle(b.yaw, Math.atan2(moveDir.x, moveDir.z), Math.min(1, dt * 8));
    b.rig.root.position.copy(b.position);
    b.rig.root.rotation.y = b.yaw;
    b.rig.animate(dt, speed / 7.5, b.position.y > 0.1, 0, false);
  }

  private updateThief(
    dt: number,
    player: PlayerController,
    colliders: BoxCollider[],
    slowMult: number,
    traffic: TrafficManager
  ): void {
    const t = this.thief;
    if (!t) return;
    if (t.hitCooldown > 0) t.hitCooldown -= dt;

    if (t.position.y > 0 || t.velY > 0) {
      t.velY -= 24 * dt;
      t.position.y = Math.max(0, t.position.y + t.velY * dt);
      if (t.position.y === 0) t.velY = 0;
    }

    // Cartoon car collision for fleeing Thief!
    if (!t.knockedOut && t.hitCooldown <= 0 && t.position.y < 1.2) {
      const carBump = traffic.checkCarBump(t.position, 0.95);
      if (carBump) {
        t.hitCooldown = 1.6;
        t.stunTimer = 1.3;
        t.hp = Math.max(0, t.hp - 2);
        t.velocity.copy(carBump).multiplyScalar(14);
        t.velY = 9.0;
        this.particles.spawnHitBurst(t.position.clone().add(new THREE.Vector3(0, 1.3, 0)), true);
        this.particles.spawnFloatingText(t.position, '🚗 โครม! โจรโดนรถชน -2 HP', 'pow');
        this.audio.playCarHorn();
        if (t.hp <= 0) {
          t.knockedOut = true;
          t.koTimer = 14;
          t.rig.setMood('dizzy');
          t.rig.setDizzy(true);
          this.npcs.addSpeech('thief_speech', t.position, 'โอ๊ย! โดนรถชนสลบเลย!', 'good', 3.5);
          this.cb.onToast('🚗 ฮ่าๆ โจรวิ่งตัดหน้ารถโดนชนสลบ! รีบไปกด [E] จับเลย!', 'good');
        } else {
          this.npcs.addSpeech('thief_speech', t.position, 'อ๊าก! รถเบรกไม่ทัน!', 'danger', 2.0);
        }
      }
    }

    const limit = this.world.worldHalfSize - 2.5;

    if (t.knockedOut) {
      t.koTimer -= dt;
      t.rig.root.position.copy(t.position);
      t.rig.animate(dt, 0, false, 0, true);
      if (t.koTimer <= 0) {
        t.knockedOut = false;
        t.hp = 3;
        t.rig.setDizzy(false);
        t.rig.setMood('thief');
        this.npcs.addSpeech('thief_speech', t.position, 'ฟื้นแล้ว! หนีก่อนล่ะ!', 'danger', 2.4);
      }
      return;
    }

    if (t.stunTimer > 0) {
      t.stunTimer -= dt;
      const nx = t.position.x + t.velocity.x * dt;
      const nz = t.position.z + t.velocity.z * dt;
      if (!collidesWithBoxes(nx, t.position.z, 0.55, colliders)) t.position.x = nx;
      if (!collidesWithBoxes(t.position.x, nz, 0.55, colliders)) t.position.z = nz;
      t.velocity.multiplyScalar(Math.max(0, 1 - dt * 6));
      t.position.x = Math.max(-limit, Math.min(limit, t.position.x));
      t.position.z = Math.max(-limit, Math.min(limit, t.position.z));
      t.rig.root.position.copy(t.position);
      t.rig.animate(dt, 0, t.position.y > 0.1, 0, true);
      return;
    }

    const toPlayer = player.position.clone().sub(t.position);
    toPlayer.y = 0;
    const distToPlayer = toPlayer.length();

    let moveDir = new THREE.Vector3();
    let speed = 5.4 * slowMult;

    if (distToPlayer < 16) {
      speed = 6.9 * slowMult;
      const flee = t.position.clone().sub(player.position).setY(0).normalize();
      const towardCenter = t.position.clone().multiplyScalar(-1).setY(0).normalize();
      moveDir.copy(flee).addScaledVector(towardCenter, 0.35).normalize();
    } else {
      const toTarget = t.wanderTarget.clone().sub(t.position).setY(0);
      if (toTarget.length() < 2.2) {
        t.wanderTarget.copy(
          this.world.safeWalkSpots[Math.floor(Math.random() * this.world.safeWalkSpots.length)]
        );
      } else {
        moveDir.copy(toTarget.normalize());
      }
    }

    const nx = t.position.x + moveDir.x * speed * dt;
    const nz = t.position.z + moveDir.z * speed * dt;
    if (!collidesWithBoxes(nx, t.position.z, 0.55, colliders)) t.position.x = nx;
    else t.wanderTarget.set(0, 0, 0);
    if (!collidesWithBoxes(t.position.x, nz, 0.55, colliders)) t.position.z = nz;
    else t.wanderTarget.set(0, 0, 0);

    t.position.x = Math.max(-limit, Math.min(limit, t.position.x));
    t.position.z = Math.max(-limit, Math.min(limit, t.position.z));
    t.yaw = lerpAngle(t.yaw, Math.atan2(moveDir.x, moveDir.z), Math.min(1, dt * 10));
    t.rig.root.position.copy(t.position);
    t.rig.root.rotation.y = t.yaw;
    t.rig.animate(dt, speed / 7.5, t.position.y > 0.1, 0, false);
  }

  private updateCrosswalks(dt: number, player: PlayerController, traffic: TrafficManager): void {
    for (let i = this.crosswalkQuests.length - 1; i >= 0; i--) {
      const q = this.crosswalkQuests[i];
      if (q.bumpCooldown > 0) q.bumpCooldown -= dt;

      if (!q.escorting) {
        q.rig.root.position.copy(q.position);
        q.rig.animate(dt, 0, false, 0, false);
        continue;
      }

      const targetFollow = player.position
        .clone()
        .add(new THREE.Vector3(-Math.sin(player.facingYaw) * 1.15, 0, -Math.cos(player.facingYaw) * 1.15));
      const toFollow = targetFollow.sub(q.position).setY(0);
      const distFollow = toFollow.length();
      if (distFollow > 0.25) {
        const moveStep = Math.min(distFollow, 6.8 * dt);
        toFollow.normalize();
        q.position.x += toFollow.x * moveStep;
        q.position.z += toFollow.z * moveStep;
        q.yaw = lerpAngle(q.yaw, Math.atan2(toFollow.x, toFollow.z), Math.min(1, dt * 10));
        q.rig.animate(dt, 0.72, false, 0, false);
      } else {
        q.rig.animate(dt, 0, false, 0, false);
      }
      q.rig.root.position.copy(q.position);
      q.rig.root.rotation.y = q.yaw;

      const s = 1 + Math.sin(performance.now() * 0.008) * 0.1;
      q.goalRing.scale.setScalar(s);

      if (q.bumpCooldown <= 0 && player.activeForm !== 'gravity') {
        const bump = traffic.checkCarBump(q.position, 1.35) ?? traffic.checkCarBump(player.position, 1.35);
        if (bump) {
          q.bumpCooldown = 1.6;
          this.audio.playBadDeed();
          this.particles.spawnHitBurst(q.position.clone().add(new THREE.Vector3(0, 1.2, 0)), false);
          this.npcs.addSpeech(q.id, q.position, 'อุ๊ย! รถมาแล้ว ระวังหน่อยนะลูก!', 'danger', 2.4);
          q.position.copy(q.startPos);
          player.position.copy(q.startPos).add(new THREE.Vector3(1.1, 0, 0));
          this.cb.onToast('🚗 อุ๊ย! เฉี่ยวรถการ์ตูน! ลองรอจังหวะหรือใช้ป้ายหยุดรถ [R] ดูนะ', 'alert');
          continue;
        }
      }

      if (q.position.distanceTo(q.goalPos) < 2.6 || player.position.distanceTo(q.goalPos) < 2.4) {
        const gained = this.rewardGoodDeed(100, player, 24);
        this.save.data.stats.crosswalksHelped += 1;
        this.save.save();
        this.particles.spawnCelebration(q.goalPos);
        this.particles.spawnFloatingText(q.goalPos, `+${gained} ⭐ ข้ามถนนปลอดภัย!`, 'good');
        this.audio.playGoodDeed(this.streakCount);
        player.triggerCheer();
        this.npcs.addSpeech(
          `thanks_${q.id}`,
          q.goalPos.clone(),
          q.isElder ? 'ขอบใจมากนะลูก ขอให้เจริญๆ จ้า!' : 'ขอบคุณครับพี่ฮีโร่!',
          'good',
          3.4
        );
        this.cb.onToast(`🚦 พาข้ามถนนสำเร็จอย่างปลอดภัย! ได้รับ +${gained} ⭐`, 'good');
        this.cb.onQuestEvent('help_crosswalk', 1);

        this.scene.remove(q.rig.root);
        this.scene.remove(q.goalRing);
        this.crosswalkQuests.splice(i, 1);
        this.activeEscort = null;
        this.cb.onScoreChanged();
      }
    }
  }

  getMinimapBlips(): MinimapBlip[] {
    const blips: MinimapBlip[] = [
      { x: this.world.policeDropZone.x, z: this.world.policeDropZone.z, color: '#2563eb', radius: 5.5 },
      { x: this.world.shopZone.x, z: this.world.shopZone.z, color: '#ec4899', radius: 5.5 },
      { x: this.world.gachaZone.x, z: this.world.gachaZone.z, color: '#facc15', radius: 4.5 },
      { x: this.world.blackMarketZone.x, z: this.world.blackMarketZone.z, color: '#9333ea', radius: 5.0 },
    ];
    for (const w of this.wallets) {
      blips.push({ x: w.position.x, z: w.position.z, color: '#eab308', radius: 4, pulse: true });
    }
    for (const q of this.crosswalkQuests) {
      const target = q.escorting ? q.goalPos : q.position;
      blips.push({ x: target.x, z: target.z, color: q.escorting ? '#22c55e' : '#06b6d4', radius: 4.5, pulse: true });
    }
    if (this.kittenQuest) {
      const target = this.kittenQuest.pickedUp ? this.kittenQuest.ownerPos : this.kittenQuest.kittenPos;
      blips.push({ x: target.x, z: target.z, color: '#fb923c', radius: 4.5, pulse: true });
    }
    if (this.thief) {
      blips.push({ x: this.thief.position.x, z: this.thief.position.z, color: '#ef4444', radius: 5.2, pulse: true });
    }
    if (this.boss) {
      blips.push({ x: this.boss.position.x, z: this.boss.position.z, color: '#a855f7', radius: 7.2, pulse: true });
    }
    return blips;
  }

  getWorldLabels(): WorldLabel[] {
    const labels: WorldLabel[] = [
      {
        id: 'lbl_police',
        position: this.world.policeDropZone.clone().add(new THREE.Vector3(0, 3.4, -3)),
        text: '👮 ป้อมตำรวจ',
        className: 'mission-police',
      },
      {
        id: 'lbl_shop',
        position: this.world.shopZone.clone().add(new THREE.Vector3(3, 3.4, 0)),
        text: '🏪 ร้าน Hero Shop',
        className: 'mission-shop',
      },
      {
        id: 'lbl_gacha',
        position: this.world.gachaZone.clone().add(new THREE.Vector3(2.8, 3.2, 0)),
        text: '🎰 ตู้กาชาปอง [G]',
        className: 'mission-money',
      },
      {
        id: 'lbl_blackmarket',
        position: this.world.blackMarketZone.clone().add(new THREE.Vector3(-2.6, 3.5, 0)),
        text: '🕶️ ตลาดมืดหลังร้าน',
        className: 'mission-boss',
      },
    ];
    for (const w of this.wallets) {
      labels.push({
        id: w.id,
        position: w.position.clone().add(new THREE.Vector3(0, 1.8, 0)),
        text: '💰 เงินตก!',
        className: 'mission-money',
      });
    }
    if (this.kittenQuest) {
      if (!this.kittenQuest.pickedUp) {
        labels.push({
          id: this.kittenQuest.id,
          position: this.kittenQuest.kittenPos.clone().add(new THREE.Vector3(0, 1.5, 0)),
          text: '🐱 ลูกแมวหลงทาง!',
          className: 'mission-kitten',
        });
      } else {
        labels.push({
          id: `${this.kittenQuest.id}_owner`,
          position: this.kittenQuest.ownerPos.clone().add(new THREE.Vector3(0, 2.7, 0)),
          text: '🏠 เจ้าของลูกแมว!',
          className: 'mission-kitten',
        });
      }
    }
    for (const q of this.crosswalkQuests) {
      if (q.escorting) {
        labels.push({
          id: `${q.id}_goal`,
          position: q.goalPos.clone().add(new THREE.Vector3(0, 2.0, 0)),
          text: '🏁 พามาส่งตรงนี้!',
          className: 'mission-trash',
        });
      } else {
        labels.push({
          id: q.id,
          position: q.position.clone().add(new THREE.Vector3(0, 2.7, 0)),
          text: q.isElder ? '👵 ช่วยยายข้ามถนน' : '🧒 ช่วยน้องข้ามถนน',
          className: 'mission-cross',
        });
      }
    }
    if (this.thief) {
      labels.push({
        id: 'lbl_thief',
        position: this.thief.position.clone().add(new THREE.Vector3(0, 2.8, 0)),
        text: this.thief.knockedOut ? '💫 กด [E] จับโจร!' : `🦹‍♂️ โจร (${this.thief.hp}/${this.thief.maxHp})`,
        className: 'mission-thief',
      });
    }
    if (this.boss) {
      labels.push({
        id: 'lbl_boss',
        position: this.boss.position.clone().add(new THREE.Vector3(0, 4.6, 0)),
        text: this.boss.knockedOut
          ? `💫 กด [E] จับบอส Lv.${this.boss.level}!`
          : `🎩 BOSS Lv.${this.boss.level} (${this.boss.hp}/${this.boss.maxHp})`,
        className: 'mission-boss',
      });
    }
    return labels;
  }
}
