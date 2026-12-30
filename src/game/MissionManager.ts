import * as THREE from 'three';
import { createCuteKitten, createSDCharacter, SDCharacterRig } from './CharacterFactory';
import { BossRig, createBossRig } from './BossFactory';
import { toonMat } from './ToonMaterials';
import { WorldData } from './WorldBuilder';
import {
  ActionPromptState,
  ActiveQuest,
  BOSS_FORM_DEFS,
  BOSS_TYPE_META,
  BOSS_TYPE_ORDER,
  BossType,
  BoxCollider,
  CrosswalkZone,
  MinimapBlip,
  PetId,
  WorldLabel,
} from './types';
import { BossSkillHitPayload, collidesWithBoxes, lerpAngle, PlayerController, PunchHitPayload } from './PlayerController';
import { TrafficManager } from './TrafficManager';
import { SaveManager } from './SaveManager';
import { AudioManager } from './AudioManager';
import { ParticleSystem } from './ParticleSystem';
import { NpcManager } from './NpcManager';
import { NetBossDefeatInfo, NetBossState } from './MultiplayerManager';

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
  tier: number;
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
  wanderTarget: THREE.Vector3;
  fleeing: boolean;
  detourSign: number;
  smoothDir: THREE.Vector3;
}

interface BossHazard {
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  kind: 'web' | 'venom';
  life: number;
  radius: number;
}

interface BossProjectile {
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  life: number;
  radius: number;
  label: string;
}

interface BossMeteor {
  ringMesh: THREE.Mesh;
  cometMesh: THREE.Mesh;
  position: THREE.Vector3;
  timer: number;
  maxTimer: number;
  radius: number;
  label: string;
}

type BossMoveKind = 'triple_slam' | 'triple_lunge' | 'donut_combo' | 'spin_chase' | 'meteor_rain' | 'orb_volley';

type BossAttackPhase =
  | 'idle'
  | 'charge_slam'
  | 'charge_lane'
  | 'charge_donut'
  | 'charge_spin'
  | 'charge_meteor'
  | 'charge_volley'
  | 'lunge'
  | 'spin'
  | 'exhausted';

const BOSS_MOVE_SETS: Record<BossType, BossMoveKind[]> = {
  bandit: ['triple_slam', 'triple_lunge', 'meteor_rain'],
  snake: ['triple_lunge', 'orb_volley', 'triple_slam'],
  spider: ['donut_combo', 'meteor_rain', 'triple_lunge'],
  bear: ['spin_chase', 'triple_slam', 'triple_lunge'],
  mech: ['triple_lunge', 'meteor_rain', 'orb_volley'],
  dragon: ['triple_lunge', 'meteor_rain', 'orb_volley'],
  yeti: ['triple_slam', 'spin_chase', 'orb_volley'],
  shark: ['triple_lunge', 'triple_slam', 'spin_chase'],
  phantom: ['donut_combo', 'orb_volley', 'meteor_rain'],
};

export interface ActiveBoss {
  bossId: string;
  bossType: BossType;
  rig: BossRig;
  beacon: THREE.Mesh;
  warningCircle: THREE.Mesh;
  warningLane: THREE.Mesh;
  warningDonut: THREE.Group;
  level: number;
  rewardBase: number;
  isShared: boolean;
  isHost: boolean;
  position: THREE.Vector3;
  targetNetPos: THREE.Vector3;
  targetNetYaw: number;
  velocity: THREE.Vector3;
  velY: number;
  yaw: number;
  hp: number;
  maxHp: number;
  enraged: boolean;
  stunTimer: number;
  knockedOut: boolean;
  koTimer: number;
  hitCooldown: number;
  attackCooldown: number;
  attackPhase: BossAttackPhase;
  activeMove: BossMoveKind;
  moveIndex: number;
  beatsRemaining: number;
  beatStep: number;
  attackTimer: number;
  attackMaxTimer: number;
  attackX: number;
  attackZ: number;
  attackAngle: number;
  attackProgress: number;
  attackImpactFired: boolean;
  slamRadius: number;
  damageAccumulator: number;
  lifeTimer: number;
  syncSendTimer: number;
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
  ownerBeacon: THREE.Mesh;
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
  onBossDefeatedDrop?: (pos: THREE.Vector3, level: number) => void;
  isNightTime: () => boolean;
  // Multiplayer Co-op Boss hooks
  requestSpawnRoomBoss?: (level: number) => boolean;
  sendBossSync?: (
    payload: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      lifeTimer: number;
      attackPhase: string;
      attackX: number;
      attackZ: number;
      attackAngle: number;
      attackProgress: number;
    },
    hazards?: { x: number; z: number; kind: 'web' | 'venom' }[]
  ) => void;
  sendBossHit?: (damage: number, comboStep: number) => boolean;
  sendBossArrest?: () => boolean;
  sendBossDespawn?: () => void;
  getAllPlayerPositions?: () => THREE.Vector3[];
  getMyNetId?: () => string;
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
  private bossHazards: BossHazard[] = [];
  private bossProjectiles: BossProjectile[] = [];
  private bossMeteors: BossMeteor[] = [];
  crosswalkQuests: CrosswalkQuest[] = [];
  kittenQuest: KittenQuest | null = null;

  carriedWallets = 0;
  carriedTrash = 0;
  carryingKitten = false;
  activeEscort: CrosswalkQuest | null = null;

  streakCount = 0;
  streakTimer = 0;

  private nextEventTimer = 35;
  private nextEventIsBoss = true;
  private rushBannerTimer = 0;
  private rushBannerText = '';
  private bossHitPlayerThisFight = false;
  private lastCoreGrantedBossId = '';
  private hazardHitCooldown = 0;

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

    for (let i = 0; i < 5; i++) this.spawnWallet();
    for (let i = 0; i < 5; i++) this.spawnTrash();
    this.spawnCrosswalkQuest();
    this.spawnCrosswalkQuest();
    this.spawnCrosswalkQuest();
    this.spawnKittenQuest();
    this.spawnThief();
  }

  private nextId(prefix: string): string {
    return `${prefix}_${this.idSeq++}`;
  }

  getMaxStreakDuration(): number {
    return this.save.hasEquippedPet('lucky_cat') ? 32 : 22;
  }

  getStreakMultiplier(): number {
    if (this.streakCount >= 6) return 2.0;
    if (this.streakCount === 5) return 1.8;
    if (this.streakCount === 4) return 1.6;
    if (this.streakCount === 3) return 1.4;
    if (this.streakCount === 2) return 1.2;
    return 1.0;
  }

  breakStreak(): void {
    if (this.streakCount >= 2) {
      this.cb.onToast('💔 คอมโบความดีขาดสะบั้น!', 'bad');
    }
    this.streakCount = 0;
    this.streakTimer = 0;
  }

  private rewardGoodDeed(
    basePoints: number,
    player: PlayerController,
    feverGain: number,
    petExtraMult = 1,
    healHeart = false
  ): number {
    this.streakCount += 1;
    this.streakTimer = this.getMaxStreakDuration();
    this.cb.onQuestEvent('reach_streak', 0, this.streakCount);

    const streakMult = this.getStreakMultiplier();
    const nightBonus = this.cb.isNightTime()
      ? this.save.hasEquippedPet('owl')
        ? 1.25
        : 1.15
      : 1.0;
    const formFarmMult = player.activeForm ? BOSS_FORM_DEFS[player.activeForm].farmMult : 1.0;
    const gravityMult = Math.max(formFarmMult, player.magnetBuffTimer > 0 ? 1.4 : 1.0);

    player.addFever(feverGain, this.save);
    if (healHeart) player.healHearts(1);
    return this.save.addGoodness(basePoints, streakMult * nightBonus * gravityMult * petExtraMult, true);
  }

  triggerBossEventNow(): void {
    if (this.boss) {
      const meta = BOSS_TYPE_META[this.boss.bossType];
      this.cb.onToast(`${meta.icon} บอส ${meta.name} อยู่ในเมืองแล้ว! รีบไปช่วยกันปราบเลย!`, 'alert');
      return;
    }
    this.nextEventTimer = 75;
    this.nextEventIsBoss = false;
    // Try shared room boss first; fall back to local boss if offline!
    if (!this.cb.requestSpawnRoomBoss?.(this.save.data.bossLevel)) {
      this.spawnLocalBoss();
    }
  }

  getEventBannerInfo(): EventBannerInfo {
    if (this.boss) {
      const meta = BOSS_TYPE_META[this.boss.bossType];
      return {
        icon: meta.icon,
        text: this.boss.knockedOut
          ? `${meta.name} Lv.${this.boss.level} สลบแล้ว! กด [E] จับ (+${this.boss.rewardBase} ⭐)`
          : `${this.boss.enraged ? '🔥 [โกรธ!] ' : ''}${meta.name} Lv.${this.boss.level} บุกเมือง! (${Math.ceil(this.boss.lifeTimer)} วิ)`,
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
    const nextLv = this.save.data.bossLevel;
    const nextMeta = BOSS_TYPE_META[BOSS_TYPE_ORDER[(nextLv - 1) % BOSS_TYPE_ORDER.length]];
    const label = this.nextEventIsBoss
      ? `บอส ${nextMeta.icon} ${nextMeta.name} Lv.${nextLv}`
      : 'อีเวนต์ฝนเงินปลิว';
    return {
      icon: this.nextEventIsBoss ? nextMeta.icon : '💸',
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
    for (let i = 0; i < 3; i++) this.spawnWallet();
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
    const base = this.world.safeWalkSpots[Math.floor(Math.random() * this.world.safeWalkSpots.length)].clone();
    base.x += (Math.random() - 0.5) * 10;
    base.z += (Math.random() - 0.5) * 10;
    const spot = base;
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

    // Pick a RANDOM far-away owner spot (45m–95m away) across the map so rescuing feels like an adventure!
    const farSpots = this.world.safeWalkSpots.filter((s) => {
      const d = Math.hypot(s.x - pick.perch.x, s.z - pick.perch.z);
      return d >= 45 && d <= 98;
    });
    const fallbackSpots = [...this.world.safeWalkSpots].sort(
      (a, b) =>
        Math.hypot(b.x - pick.perch.x, b.z - pick.perch.z) -
        Math.hypot(a.x - pick.perch.x, a.z - pick.perch.z)
    );
    const chosenOwner =
      farSpots.length > 0
        ? farSpots[Math.floor(Math.random() * farSpots.length)].clone()
        : (fallbackSpots[0]?.clone() ?? pick.ownerPos.clone());

    const ownerRig = createSDCharacter({ archetype: 'civilian', shirtColor: 0xf472b6 });
    ownerRig.root.position.copy(chosenOwner);
    ownerRig.setMood('surprised');
    this.scene.add(ownerRig.root);

    const ownerRing = new THREE.Mesh(
      new THREE.RingGeometry(1.5, 2.2, 24),
      new THREE.MeshBasicMaterial({ color: 0xfb923c, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    ownerRing.rotation.x = -Math.PI / 2;
    ownerRing.position.set(chosenOwner.x, 0.19, chosenOwner.z);
    ownerRing.visible = false;
    this.scene.add(ownerRing);

    const ownerBeacon = this.createBeaconBeam(0xfb923c, 16);
    ownerBeacon.position.set(chosenOwner.x, 8.0, chosenOwner.z);
    ownerBeacon.visible = false;
    this.scene.add(ownerBeacon);

    this.kittenQuest = {
      id: this.nextId('kitten'),
      kittenMesh,
      kittenBeacon,
      ownerRig,
      ownerRing,
      ownerBeacon,
      kittenPos: pick.perch.clone(),
      ownerPos: chosenOwner,
      pickedUp: false,
    };
  }

  getKittenOwnerDistance(playerPos: THREE.Vector3): number | null {
    if (!this.carryingKitten || !this.kittenQuest) return null;
    return Math.round(Math.hypot(playerPos.x - this.kittenQuest.ownerPos.x, playerPos.z - this.kittenQuest.ownerPos.z));
  }

  private spawnThief(): void {
    if (this.thief) return;
    const tier = this.save.getDifficultyTier();
    const maxHp = 9 + (tier - 1) * 3;
    const rewardBase = 85 + (tier - 1) * 20;
    const spawn = this.world.alleySpawns[Math.floor(Math.random() * this.world.alleySpawns.length)].clone();
    const rig = createSDCharacter({ archetype: 'thief', scale: Math.min(1.28, 1 + (tier - 1) * 0.04) });
    rig.root.position.copy(spawn);
    const beacon = this.createBeaconBeam(0xef4444);
    rig.root.add(beacon);
    this.scene.add(rig.root);

    this.thief = {
      rig,
      beacon,
      tier,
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
      wanderTarget: this.world.safeWalkSpots[Math.floor(Math.random() * this.world.safeWalkSpots.length)].clone(),
      fleeing: false,
      detourSign: Math.random() > 0.5 ? 1 : -1,
      smoothDir: new THREE.Vector3(0, 0, 1),
    };

    this.npcs.addSpeech('thief_speech', this.thief.position, `ฮ่าๆ โจร Lv.${tier} จับให้ได้สิ!`, 'danger', 3.5);
    this.cb.onToast(`🚨 มีโจรวิ่งราว Lv.${tier} โผล่ในเมือง! วิ่งไล่ต่อยให้สลบรับ +${rewardBase} ⭐!`, 'alert');
    this.audio.playAlert();
  }

  // =========================================================================
  // 9-TYPE CO-OP & SOLO BOSS SPAWNING, SYNC & CLEANUP
  // =========================================================================
  private clearBossHazards(): void {
    for (const h of this.bossHazards) {
      this.scene.remove(h.mesh);
    }
    this.bossHazards = [];
    for (const p of this.bossProjectiles) {
      this.scene.remove(p.mesh);
    }
    this.bossProjectiles = [];
    for (const m of this.bossMeteors) {
      this.scene.remove(m.ringMesh);
      this.scene.remove(m.cometMesh);
    }
    this.bossMeteors = [];
  }

  forceClearBoss(): void {
    this.clearActiveBossMeshes();
  }

  private clearActiveBossMeshes(): void {
    if (!this.boss) return;
    this.scene.remove(this.boss.rig.root);
    this.scene.remove(this.boss.warningCircle);
    this.scene.remove(this.boss.warningLane);
    this.scene.remove(this.boss.warningDonut);
    this.clearBossHazards();
    this.boss = null;
  }

  private createBossInstance(
    bossId: string,
    bossType: BossType,
    level: number,
    hp: number,
    maxHp: number,
    rewardBase: number,
    isShared: boolean,
    isHost: boolean,
    spawnPos: THREE.Vector3,
    lifeTimer = 105
  ): void {
    this.clearActiveBossMeshes();
    const meta = BOSS_TYPE_META[bossType];
    const rig = createBossRig(bossType, level);
    rig.root.position.copy(spawnPos);
    const beacon = this.createBeaconBeam(meta.beaconColor, 14);
    rig.root.add(beacon);
    this.scene.add(rig.root);

    const slamRadius = Math.min(7.0, 4.8 + (level - 1) * 0.25);

    // 1. Unit-radius Circle Warning (scaled dynamically to slamRadius / spin radius!)
    const warningCircle = new THREE.Mesh(
      new THREE.RingGeometry(0.1, 1.0, 36),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.48,
      })
    );
    warningCircle.rotation.x = -Math.PI / 2;
    warningCircle.position.set(spawnPos.x, 0.22, spawnPos.z);
    warningCircle.visible = false;
    this.scene.add(warningCircle);

    // 2. Rectangular Lunge Lane Warning (sidestep left/right!)
    const laneGeo = new THREE.PlaneGeometry(3.4, 15.5);
    laneGeo.rotateX(-Math.PI / 2);
    laneGeo.translate(0, 0, 7.75); // extends forward along +Z
    const warningLane = new THREE.Mesh(
      laneGeo,
      new THREE.MeshBasicMaterial({
        color: 0x22c55e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.46,
      })
    );
    warningLane.position.set(spawnPos.x, 0.23, spawnPos.z);
    warningLane.visible = false;
    this.scene.add(warningLane);

    // 3. Donut Ring Warning (run INSIDE safe green center!)
    const warningDonut = new THREE.Group();
    const outerDanger = new THREE.Mesh(
      new THREE.RingGeometry(3.3, 9.4, 40),
      new THREE.MeshBasicMaterial({
        color: meta.beaconColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.45,
      })
    );
    outerDanger.rotation.x = -Math.PI / 2;
    const innerSafe = new THREE.Mesh(
      new THREE.RingGeometry(0.25, 3.15, 32),
      new THREE.MeshBasicMaterial({
        color: 0x22c55e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.36,
      })
    );
    innerSafe.rotation.x = -Math.PI / 2;
    warningDonut.add(outerDanger, innerSafe);
    warningDonut.position.set(spawnPos.x, 0.23, spawnPos.z);
    warningDonut.visible = false;
    this.scene.add(warningDonut);

    const moves = BOSS_MOVE_SETS[bossType];
    this.bossHitPlayerThisFight = false;
    this.boss = {
      bossId,
      bossType,
      rig,
      beacon,
      warningCircle,
      warningLane,
      warningDonut,
      level,
      rewardBase,
      isShared,
      isHost,
      position: spawnPos.clone(),
      targetNetPos: spawnPos.clone(),
      targetNetYaw: 0,
      velocity: new THREE.Vector3(),
      velY: 0,
      yaw: 0,
      hp,
      maxHp,
      enraged: hp > 0 && hp <= maxHp * 0.5,
      stunTimer: 0,
      knockedOut: hp <= 0,
      koTimer: 18,
      hitCooldown: 0,
      attackCooldown: Math.max(1.5, 2.7 - level * 0.14),
      attackPhase: 'idle',
      activeMove: moves[0],
      moveIndex: 0,
      beatsRemaining: 0,
      beatStep: 0,
      attackTimer: 0,
      attackMaxTimer: 1,
      attackX: spawnPos.x,
      attackZ: spawnPos.z,
      attackAngle: 0,
      attackProgress: 0,
      attackImpactFired: false,
      slamRadius,
      damageAccumulator: 0,
      lifeTimer,
      syncSendTimer: 0,
    };

    if (level >= 3 && !this.thief) {
      this.spawnThief();
    }

    this.audio.playBossIntro();
    this.cb.onCombatJuice(0.45, 0);
    this.particles.spawnCelebration(spawnPos);
    this.npcs.addSpeech(
      'boss_speech',
      this.boss.position,
      `${meta.icon} ${meta.name} Lv.${level} บุกแล้ว! ${meta.dodgeHint}`,
      'danger',
      4.5
    );
  }

  private spawnLocalBoss(): void {
    if (this.boss) return;
    const level = this.save.data.bossLevel;
    const diffTier = this.save.getDifficultyTier();
    const bossType = BOSS_TYPE_ORDER[(level - 1) % BOSS_TYPE_ORDER.length];
    const maxHp = 30 + level * 15 + (diffTier - 1) * 10;
    const rewardBase = 230 + level * 95 + (diffTier - 1) * 30;
    const meta = BOSS_TYPE_META[bossType];
    const arena = this.world.bossSpawnZones[Math.floor(Math.random() * this.world.bossSpawnZones.length)];
    this.createBossInstance(
      this.nextId('local_boss'),
      bossType,
      level,
      maxHp,
      maxHp,
      rewardBase,
      false,
      true,
      arena.pos.clone(),
      105
    );
    this.cb.onToast(
      `${meta.icon} BOSS Lv.${level} ${meta.name} บุกที่ ${arena.name}! (${meta.dodgeHint}) รางวัล +${rewardBase} ⭐`,
      'bad'
    );
  }

  spawnSharedBoss(netBoss: NetBossState, playerCount: number): void {
    const myId = this.cb.getMyNetId?.() ?? '';
    const isHost = netBoss.hostId === myId;
    const meta = BOSS_TYPE_META[netBoss.bossType];
    this.createBossInstance(
      netBoss.bossId,
      netBoss.bossType,
      netBoss.level,
      netBoss.hp,
      netBoss.maxHp,
      netBoss.rewardBase,
      true,
      isHost,
      new THREE.Vector3(netBoss.x, netBoss.y, netBoss.z),
      netBoss.lifeTimer
    );
    if (netBoss.knockedOut && this.boss) {
      this.boss.knockedOut = true;
      this.boss.rig.setDizzy(true);
    }
    this.cb.onToast(
      `🤝 CO-OP BOSS (${playerCount} คน)! ${meta.icon} ${meta.name} Lv.${netBoss.level} — ${meta.dodgeHint}`,
      'bad'
    );
  }

  setBossHost(hostId: string): void {
    if (!this.boss || !this.boss.isShared) return;
    const myId = this.cb.getMyNetId?.() ?? '';
    this.boss.isHost = hostId === myId;
  }

  applyRemoteBossSync(netBoss: NetBossState, hazards: { x: number; z: number; kind: 'web' | 'venom' }[] | null): void {
    if (!this.boss || this.boss.bossId !== netBoss.bossId || this.boss.isHost) return;
    const prevPhase = this.boss.attackPhase;
    const prevProg = this.boss.attackProgress;
    this.boss.targetNetPos.set(netBoss.x, netBoss.y, netBoss.z);
    this.boss.targetNetYaw = netBoss.yaw;
    this.boss.lifeTimer = netBoss.lifeTimer;
    this.boss.attackPhase = (netBoss.attackPhase as BossAttackPhase) || 'idle';
    this.boss.attackX = netBoss.attackX;
    this.boss.attackZ = netBoss.attackZ;
    this.boss.attackAngle = netBoss.attackAngle;
    this.boss.attackProgress = netBoss.attackProgress;
    if (prevPhase !== this.boss.attackPhase || netBoss.attackProgress < prevProg - 0.35) {
      this.boss.attackImpactFired = false;
    }

    if (hazards && hazards.length > 0) {
      // Sync any newly spawned ground hazard pools from Host
      for (const hz of hazards) {
        const exists = this.bossHazards.some(
          (eh) => eh.kind === hz.kind && Math.hypot(eh.position.x - hz.x, eh.position.z - hz.z) < 1.2
        );
        if (!exists) {
          this.spawnBossHazard(new THREE.Vector3(hz.x, 0, hz.z), hz.kind);
        }
      }
    }
  }

  applyRemoteBossHp(hp: number, maxHp: number, fromId: string, fromName: string, damage: number): void {
    if (!this.boss) return;
    this.boss.hp = hp;
    this.boss.maxHp = maxHp;
    this.checkBossEnrage(this.boss);
    const myId = this.cb.getMyNetId?.() ?? '';
    if (fromId !== myId) {
      this.particles.spawnHitBurst(this.boss.position.clone().add(new THREE.Vector3(0, 1.8, 0)), false);
      this.particles.spawnFloatingText(this.boss.position, `🤝 ${fromName} -${damage}`, 'pow');
    }
  }

  private grantBossCoreOnDefeat(bossId: string, bossType: BossType, player?: PlayerController): void {
    if (this.lastCoreGrantedBossId === bossId) return;
    this.lastCoreGrantedBossId = bossId;
    const isNew = this.save.unlockBossForm(bossType);
    const fDef = BOSS_FORM_DEFS[bossType];
    if (player) {
      player.feverGauge = Math.min(100, player.feverGauge + 40);
      this.particles.spawnCelebration(player.position);
      this.particles.spawnFloatingText(
        player.position,
        isNew ? `👑 ได้ไอเทมแปลงร่าง ${fDef.icon} ${fDef.name}!` : `⚡ แก่นพลัง ${fDef.icon} +40% เกจแปลงร่าง!`,
        'pow'
      );
    }
    if (isNew) {
      this.cb.onToast(
        `👑 ปลดล็อกไอเทมแปลงร่างบอส ${fDef.icon} ${fDef.name} [${fDef.key}]! เก็บเกจเต็มแล้วกด [V] แปลงร่าง + กด [C] ใช้ท่า "${fDef.skillName}"!`,
        'good'
      );
    } else {
      this.cb.onToast(
        `⚡ ได้รับแก่นพลัง ${fDef.icon} ${fDef.name} (มีแล้ว → เติมเกจแปลงร่างบอส +40%!)`,
        'good'
      );
    }
  }

  applyRemoteBossKo(bossId: string, player?: PlayerController): void {
    if (!this.boss || this.boss.bossId !== bossId) return;
    this.boss.hp = 0;
    this.boss.knockedOut = true;
    this.boss.attackPhase = 'idle';
    this.hideBossTelegraphs(this.boss);
    this.boss.rig.setDizzy(true);
    const meta = BOSS_TYPE_META[this.boss.bossType];
    this.grantBossCoreOnDefeat(bossId, this.boss.bossType, player);
    this.npcs.addSpeech('boss_speech', this.boss.position, 'อ๊ากก มึนหัวจัง ยอมแล้ว!', 'good', 4.5);
    this.cb.onToast(`💥 ${meta.icon} บอส Lv.${this.boss.level} สลบแล้ว! ใครก็ได้กด [E] จับกุมรับรางวัลทั้งห้อง!`, 'good');
    this.audio.playWhistle();
  }

  applyRemoteBossDefeated(info: NetBossDefeatInfo, player: PlayerController): void {
    const pos = this.boss ? this.boss.position.clone() : player.position.clone();
    const meta = BOSS_TYPE_META[info.bossType];
    this.grantBossCoreOnDefeat(info.bossId, info.bossType, player);
    const gained = this.rewardGoodDeed(info.rewardBase, player, 32, 1, true);
    this.save.data.stats.bossesDefeated += 1;
    if (!this.bossHitPlayerThisFight) this.save.data.stats.bossNoHitWins += 1;
    this.save.data.bossLevel = Math.max(this.save.data.bossLevel + 1, info.nextBossLevel);
    this.save.save();

    this.particles.spawnCelebration(pos);
    this.particles.spawnCelebration(player.position);
    this.particles.spawnFloatingText(player.position, `+${gained} ⭐ ปราบบอส Lv.${info.level}!`, 'good');
    this.audio.playGoodDeed(this.streakCount + 2);
    this.cb.onCombatJuice(0.5, 0);
    player.triggerCheer();
    this.cb.onToast(
      `🏆 ปราบ ${meta.icon} ${meta.name} Lv.${info.level} สำเร็จ! รับ +${gained} ⭐ | 👑 MVP: ${info.mvpName} (${info.mvpDmg} DMG)`,
      'good'
    );
    this.cb.onQuestEvent('defeat_boss', 1);
    this.cb.onBossDefeatedDrop?.(pos, info.level);
    this.clearActiveBossMeshes();
    this.cb.onScoreChanged();
  }

  applyRemoteBossDespawned(bossId: string): void {
    if (!this.boss || this.boss.bossId !== bossId) return;
    const meta = BOSS_TYPE_META[this.boss.bossType];
    this.cb.onToast(`${meta.icon} บอส Lv.${this.boss.level} หนีหายไปแล้ว! รอรอบหน้ามาช่วยกันแก้มือนะ!`, 'alert');
    this.clearActiveBossMeshes();
  }

  private spawnBossHazard(pos: THREE.Vector3, kind: 'web' | 'venom'): void {
    const radius = kind === 'web' ? 2.3 : 2.1;
    const mat = new THREE.MeshBasicMaterial({
      color: kind === 'web' ? 0xf8fafc : 0x4ade80,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: kind === 'web' ? 0.72 : 0.62,
    });
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 18), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, 0.2, pos.z);
    this.scene.add(mesh);
    this.bossHazards.push({
      mesh,
      position: pos.clone(),
      kind,
      life: kind === 'web' ? 9.5 : 7.0,
      radius,
    });
  }

  private hideBossTelegraphs(b: ActiveBoss): void {
    b.warningCircle.visible = false;
    b.warningLane.visible = false;
    b.warningDonut.visible = false;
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
    const isBossForm = activeForm !== null;
    const isFastBoss = activeForm === 'phantom' || activeForm === 'shark' || activeForm === 'snake';
    const isHeavyBoss = activeForm !== null && BOSS_FORM_DEFS[activeForm].superArmor;

    // 1. Check Active Boss (Solo OR Co-op!)
    if (this.boss && !this.boss.knockedOut && this.boss.hitCooldown <= 0) {
      const dist = Math.hypot(this.boss.position.x - hitOrigin.x, this.boss.position.z - hitOrigin.z);
      if (dist <= radius + 1.25) {
        this.boss.hitCooldown = isFastBoss ? 0.13 : 0.2;
        player.addFever(5, this.save);

        if (this.boss.isShared) {
          this.cb.sendBossHit?.(damage, comboStep);
        } else {
          this.boss.hp = Math.max(0, this.boss.hp - damage);
        }

        // Local knockback & interrupt on Host or Solo
        if (this.boss.isHost) {
          this.boss.damageAccumulator += damage;
          if (this.boss.attackPhase !== 'spin') {
            this.boss.stunTimer = isHeavyBoss || comboStep === 3 || isDash ? 0.45 : 0.2;
          }
          const isCharging = this.boss.attackPhase.startsWith('charge_');
          const canInterrupt = this.boss.enraged
            ? isDash || isHeavyBoss
            : comboStep === 3 || isDash || isBossForm;
          if (isCharging && canInterrupt) {
            this.boss.attackPhase = 'idle';
            this.boss.beatsRemaining = 0;
            this.hideBossTelegraphs(this.boss);
            this.boss.attackCooldown = this.boss.enraged ? 2.4 : 3.2;
            this.npcs.addSpeech('boss_speech', this.boss.position, 'เหวอ! โดนขัดท่าไม้ตาย!', 'good', 2.0);
          }

          const push = this.boss.position.clone().sub(playerPos).setY(0);
          if (push.lengthSq() < 0.01) push.set(1, 0, 0);
          push.normalize().multiplyScalar(isHeavyBoss ? 12 : comboStep === 3 ? 9 : 5);
          this.boss.velocity.copy(push);
          if (comboStep === 3 || isHeavyBoss) {
            this.boss.velY = isHeavyBoss ? 9.5 : 7.5;
          }

          if (this.boss.damageAccumulator >= 6) {
            this.boss.damageAccumulator -= 6;
            const dropSpot = this.boss.position
              .clone()
              .add(new THREE.Vector3((Math.random() - 0.5) * 4, 0, (Math.random() - 0.5) * 4));
            this.spawnWallet(dropSpot);
          }
        }

        this.particles.spawnHitBurst(this.boss.position.clone().add(new THREE.Vector3(0, 1.8, 0)), true);
        const popLabel = isBossForm
          ? `${BOSS_FORM_DEFS[activeForm].icon} BOSS STRIKE! -${damage}`
          : comboStep === 3
            ? `UPPERCUT! -${damage}`
            : isDash
              ? `DASH SMASH! -${damage}`
              : `POW! -${damage}`;
        this.particles.spawnFloatingText(this.boss.position, popLabel, 'pow');
        this.audio.playPunchHit(isHeroGlove || isBossForm, comboStep);
        this.cb.onCombatJuice(isHeavyBoss ? 0.6 : comboStep === 3 ? 0.48 : 0.22, comboStep === 3 ? 0.045 : 0.02);

        if (!this.boss.isShared && this.boss.hp <= 0) {
          this.boss.knockedOut = true;
          this.boss.koTimer = 18;
          this.boss.attackPhase = 'idle';
          this.hideBossTelegraphs(this.boss);
          this.boss.rig.setDizzy(true);
          const meta = BOSS_TYPE_META[this.boss.bossType];
          this.grantBossCoreOnDefeat(this.boss.bossId, this.boss.bossType, player);
          this.npcs.addSpeech('boss_speech', this.boss.position, 'ม่ายยย! หมัดฮีโร่แรงเกินไปแล้ว!', 'good', 4.5);
          this.cb.onToast(`💥 ${meta.icon} บอส Lv.${this.boss.level} สลบแล้ว! กด [E] จับกุมรับ +${this.boss.rewardBase} ⭐!`, 'good');
          this.audio.playWhistle();
        }
        return true;
      }
    }

    // 2. Check Regular Thief
    if (this.thief && !this.thief.knockedOut && this.thief.hitCooldown <= 0) {
      const dist = Math.hypot(this.thief.position.x - hitOrigin.x, this.thief.position.z - hitOrigin.z);
      if (dist <= radius + 0.65) {
        this.thief.hitCooldown = isFastBoss ? 0.13 : 0.2;
        this.thief.hp = Math.max(0, this.thief.hp - damage);
        this.thief.stunTimer = comboStep === 3 || isDash || isBossForm ? 0.65 : 0.4;
        player.addFever(4, this.save);

        const push = this.thief.position.clone().sub(playerPos).setY(0);
        if (push.lengthSq() < 0.01) push.set(1, 0, 0);
        push.normalize().multiplyScalar(isHeavyBoss ? 16 : comboStep === 3 || isHeroGlove ? 12.5 : 8.5);
        this.thief.velocity.copy(push);
        if (comboStep === 3 || isHeavyBoss) {
          this.thief.velY = isHeavyBoss ? 12.0 : 9.5;
        }

        this.particles.spawnHitBurst(
          this.thief.position.clone().add(new THREE.Vector3(0, 1.3, 0)),
          isHeroGlove || comboStep === 3 || isBossForm
        );
        const popLabel = isBossForm
          ? `${BOSS_FORM_DEFS[activeForm].icon} SMASH! -${damage}`
          : comboStep === 3
            ? 'UPPERCUT!!'
            : isDash
              ? 'TACKLE!'
              : `POW! -${damage}`;
        this.particles.spawnFloatingText(this.thief.position, popLabel, 'pow');
        this.audio.playPunchHit(isHeroGlove || isBossForm, comboStep);
        this.cb.onCombatJuice(isHeavyBoss ? 0.55 : comboStep === 3 ? 0.45 : 0.2, comboStep === 3 ? 0.045 : 0.02);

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
    if (this.boss && this.boss.knockedOut && playerPos.distanceTo(this.boss.position) < 4.4) {
      const meta = BOSS_TYPE_META[this.boss.bossType];
      return { key: 'E', text: `จับกุม ${meta.icon} ${meta.name} Lv.${this.boss.level}! (+${this.boss.rewardBase} ⭐)` };
    }
    if (this.thief && this.thief.knockedOut && playerPos.distanceTo(this.thief.position) < 3.2) {
      return { key: 'E', text: `จับกุมโจร (+${this.thief.rewardBase} ⭐)` };
    }
    if (this.kittenQuest && this.carryingKitten && playerPos.distanceTo(this.kittenQuest.ownerPos) < 3.4) {
      return { key: 'E', text: 'คืนลูกแมวให้เจ้าของ (+85 ⭐)' };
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
    const stealGain = this.save.hasBlackMarketItem('sneaky_boots') ? 90 : 65;
    const nearPolice = this.world.policeDropZones.some((z) => playerPos.distanceTo(z) < 3.8);
    if (this.carriedWallets > 0 && nearPolice) {
      return {
        key: 'E',
        text: `ส่งเงินคืนตำรวจ (${this.carriedWallets} ใบ) +${this.carriedWallets * 45} ⭐`,
        secondaryKey: 'Q',
        secondaryText: `แอบฮุบเงิน (+${stealGain} ⭐ ทันที | -100 ชื่อเสียง & ตำรวจไล่!)`,
      };
    }
    if (playerPos.distanceTo(this.world.blackMarketZone) < 3.4) {
      return { key: 'E', text: 'เข้าร้านตลาดมืดหลังร้าน 🕶️' };
    }
    if (playerPos.distanceTo(this.world.gachaZone) < 3.2) {
      return { key: 'E', text: 'หมุนตู้กาชาปอง & ตู้แต่งตัว (150 ⭐)' };
    }
    if (playerPos.distanceTo(this.world.shopZone) < 3.6) {
      return { key: 'E', text: 'เข้าร้าน Hero Shop & พัฒนาเมือง' };
    }
    if (!this.activeEscort) {
      for (const q of this.crosswalkQuests) {
        if (!q.escorting && playerPos.distanceTo(q.position) < 3.0) {
          return {
            key: 'E',
            text: q.isElder ? 'จูงมือคุณยายข้ามถนน (+60 ⭐)' : 'พาน้องข้ามถนน (+60 ⭐)',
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
          return { key: 'E', text: `ทิ้งขยะลงถัง (${this.carriedTrash} ชิ้น) +${this.carriedTrash * 18} ⭐` };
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

    // 1. Arrest knocked-out BOSS (Solo or Co-op)!
    if (this.boss && this.boss.knockedOut && p.distanceTo(this.boss.position) < 4.5) {
      if (this.boss.isShared) {
        this.cb.sendBossArrest?.();
        return;
      }
      const meta = BOSS_TYPE_META[this.boss.bossType];
      this.grantBossCoreOnDefeat(this.boss.bossId, this.boss.bossType, player);
      const gained = this.rewardGoodDeed(this.boss.rewardBase, player, 32, 1, true);
      this.save.data.stats.bossesDefeated += 1;
      if (!this.bossHitPlayerThisFight) this.save.data.stats.bossNoHitWins += 1;
      this.save.data.bossLevel += 1;
      this.save.save();
      this.particles.spawnCelebration(this.boss.position);
      this.particles.spawnCelebration(this.boss.position.clone().add(new THREE.Vector3(1.5, 1, 0)));
      this.particles.spawnCelebration(this.boss.position.clone().add(new THREE.Vector3(-1.5, 1, 0)));
      this.particles.spawnFloatingText(this.boss.position, `+${gained} ⭐ ปราบบอส Lv.${this.boss.level}!!`, 'good');
      this.audio.playGoodDeed(this.streakCount + 2);
      this.cb.onCombatJuice(0.5, 0);
      player.triggerCheer();
      const nextMeta = BOSS_TYPE_META[BOSS_TYPE_ORDER[(this.save.data.bossLevel - 1) % BOSS_TYPE_ORDER.length]];
      this.cb.onToast(
        `🏆 ปราบ ${meta.icon} ${meta.name} Lv.${this.boss.level} สำเร็จ! รับ +${gained} ⭐ (รอบหน้า: ${nextMeta.icon} Lv.${this.save.data.bossLevel}!)`,
        'good'
      );
      this.cb.onQuestEvent('defeat_boss', 1);
      this.cb.onBossDefeatedDrop?.(this.boss.position.clone(), this.boss.level);
      this.clearActiveBossMeshes();
      this.cb.onScoreChanged();
      return;
    }

    // 2. Arrest knocked-out thief
    if (this.thief && this.thief.knockedOut && p.distanceTo(this.thief.position) < 3.4) {
      const gained = this.rewardGoodDeed(this.thief.rewardBase, player, 20);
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
    if (this.kittenQuest && this.carryingKitten && p.distanceTo(this.kittenQuest.ownerPos) < 3.6) {
      const gained = this.rewardGoodDeed(85, player, 22, 1, true);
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
      this.scene.remove(this.kittenQuest.ownerBeacon);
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
        this.kittenQuest.ownerBeacon.visible = true;
        const dist = Math.round(p.distanceTo(this.kittenQuest.ownerPos));
        this.audio.playMeow();
        this.particles.spawnFloatingText(p, '🐱 อุ้มเจ้าเหมียวขึ้นหัว!', 'good');
        this.cb.onToast(`🐱 พาลูกแมวไปคืนเจ้าของตามลูกศรสีส้มบนหัว! (ห่าง ${dist} ม. • รับ +85 ⭐)`, 'normal');
        return;
      }
    }

    // 5. Return carried wallets at ANY Police Box (Central North OR Beach Substation!)
    const hitPoliceZone = this.world.policeDropZones.find((z) => p.distanceTo(z) < 4.0);
    if (this.carriedWallets > 0 && hitPoliceZone) {
      const count = this.carriedWallets;
      const shibaBonus = this.save.hasEquippedPet('shiba') ? 1.2 : 1.0;
      const gained = this.rewardGoodDeed(count * 45, player, count * 12, shibaBonus);
      this.save.data.stats.moneyReturned += count;
      this.save.save();
      this.carriedWallets = 0;
      player.setCarryingWallet(false);
      this.particles.spawnCelebration(hitPoliceZone);
      this.particles.spawnFloatingText(p, `+${gained} ⭐ พลเมืองดี!`, 'good');
      this.audio.playGoodDeed(this.streakCount);
      player.triggerCheer();
      this.npcs.addSpeech(
        'chief_police',
        hitPoliceZone.clone().add(new THREE.Vector3(2.4, 0, -1)),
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

    // 9. Start escorting crosswalk pedestrian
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

    // 10. Pickup wallet
    for (let i = 0; i < this.wallets.length; i++) {
      const w = this.wallets[i];
      if (p.distanceTo(w.position) < 2.8) {
        this.collectWallet(i, player);
        return;
      }
    }

    // 11. Dispose carried trash in bin
    if (this.carriedTrash > 0) {
      for (const bin of this.world.trashBins) {
        if (p.distanceTo(bin.position) < 3.2) {
          const count = this.carriedTrash;
          const gained = this.rewardGoodDeed(count * 18, player, count * 8);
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

    // 12. Pickup trash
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
    const cashGain = hasSneaky ? 90 : 65;
    const { cash, repLoss } = this.save.addStolenCash(cashGain, 100);
    this.save.data.stats.moneyStolen += 1;
    this.save.save();

    player.triggerAdrenaline(hasSneaky ? 7.0 : 4.5);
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

  rewardExternalGoodDeed(basePoints: number, player: PlayerController, feverGain: number): number {
    return this.rewardGoodDeed(basePoints, player, feverGain);
  }

  slipThiefNear(pos: THREE.Vector3, radius: number): boolean {
    if (this.thief && !this.thief.knockedOut && this.thief.stunTimer <= 0) {
      if (this.thief.position.distanceTo(pos) < radius + 1.0) {
        this.thief.stunTimer = 2.5;
        this.thief.velY = 7.2;
        this.npcs.addSpeech('thief_speech', this.thief.position, 'เหวอ! ลื่นเปลือกกล้วย!!', 'good', 2.4);
        return true;
      }
    }
    return false;
  }

  damageEnemyByGadget(hitPos: THREE.Vector3, damage: number, player: PlayerController): boolean {
    return this.handlePlayerPunch(
      {
        hitOrigin: hitPos,
        radius: 1.5,
        damage,
        isHeroGlove: false,
        comboStep: 1,
        isDash: false,
        activeForm: player.activeForm,
      },
      player
    );
  }

  damageEnemiesByBossSkill(payload: BossSkillHitPayload, player: PlayerController): boolean {
    let hitAny = false;
    const { origin, radius, damage, label, launchUp, stunSec } = payload;

    // 1. Hit Active Boss
    if (this.boss && !this.boss.knockedOut && this.boss.hitCooldown <= 0) {
      const dist = Math.hypot(this.boss.position.x - origin.x, this.boss.position.z - origin.z);
      if (dist <= radius + 1.1) {
        hitAny = true;
        this.boss.hitCooldown = 0.18;
        if (this.boss.isShared) {
          this.cb.sendBossHit?.(damage, 3);
        } else {
          this.boss.hp = Math.max(0, this.boss.hp - damage);
        }
        if (this.boss.isHost) {
          this.boss.stunTimer = Math.max(this.boss.stunTimer, stunSec * 0.65);
          const push = this.boss.position.clone().sub(origin).setY(0);
          if (push.lengthSq() < 0.01) push.set(1, 0, 0);
          push.normalize().multiplyScalar(11);
          this.boss.velocity.copy(push);
          if (launchUp) this.boss.velY = Math.max(this.boss.velY, 8.5);
        }
        this.particles.spawnHitBurst(this.boss.position.clone().add(new THREE.Vector3(0, 1.8, 0)), true);
        this.particles.spawnFloatingText(this.boss.position, `${label} -${damage}`, 'pow');
        this.cb.onCombatJuice(0.45, 0.02);

        if (!this.boss.isShared && this.boss.hp <= 0) {
          this.boss.knockedOut = true;
          this.boss.koTimer = 18;
          this.boss.attackPhase = 'idle';
          this.hideBossTelegraphs(this.boss);
          this.boss.rig.setDizzy(true);
          const meta = BOSS_TYPE_META[this.boss.bossType];
          this.grantBossCoreOnDefeat(this.boss.bossId, this.boss.bossType, player);
          this.npcs.addSpeech('boss_speech', this.boss.position, 'ม่ายยย! โดนพลังบอสด้วยกันเอง!', 'good', 4.5);
          this.cb.onToast(`💥 ${meta.icon} บอส Lv.${this.boss.level} สลบแล้ว! กด [E] จับกุมรับ +${this.boss.rewardBase} ⭐!`, 'good');
          this.audio.playWhistle();
        }
      }
    }

    // 2. Hit Thief
    if (this.thief && !this.thief.knockedOut && this.thief.hitCooldown <= 0) {
      const dist = Math.hypot(this.thief.position.x - origin.x, this.thief.position.z - origin.z);
      if (dist <= radius + 0.7) {
        hitAny = true;
        this.thief.hitCooldown = 0.2;
        this.thief.hp = Math.max(0, this.thief.hp - damage);
        this.thief.stunTimer = Math.max(this.thief.stunTimer, stunSec);
        const push = this.thief.position.clone().sub(origin).setY(0);
        if (push.lengthSq() < 0.01) push.set(1, 0, 0);
        push.normalize().multiplyScalar(14);
        this.thief.velocity.copy(push);
        if (launchUp) this.thief.velY = Math.max(this.thief.velY, 10.5);
        this.particles.spawnHitBurst(this.thief.position.clone().add(new THREE.Vector3(0, 1.3, 0)), true);
        this.particles.spawnFloatingText(this.thief.position, `${label} -${damage}`, 'pow');
        if (this.thief.hp <= 0) {
          this.thief.knockedOut = true;
          this.thief.koTimer = 14;
          this.thief.rig.setMood('dizzy');
          this.thief.rig.setDizzy(true);
          this.npcs.addSpeech('thief_speech', this.thief.position, 'อ๊ากก โดนท่าบอสเต็มๆ ยอมแล้ว!', 'good', 4.0);
          this.cb.onToast('💥 โจรสลบแล้ว! รีบเดินเข้าไปกด [E] จับกุมเลย!', 'good');
          this.audio.playWhistle();
        }
      }
    }

    return hitAny;
  }

  getNearestEnemyForPets(playerPos: THREE.Vector3): THREE.Vector3 | null {
    // Pets ONLY attack Boss (and Wild Monsters via MonsterManager) — NEVER Thieves, Civilians, or Players!
    if (this.boss && !this.boss.knockedOut && playerPos.distanceTo(this.boss.position) < 16) {
      return this.boss.position;
    }
    return null;
  }

  applyPetAttack(petId: PetId, _targetPos: THREE.Vector3, damage: number, player: PlayerController): boolean {
    const petNames: Record<PetId, string> = {
      none: '',
      shiba: '🐕 โฮ่งกัด!',
      lucky_cat: '🐈 เมี้ยวข่วน!',
      owl: '🦉 ฮูกโฉบ!',
      mini_dragon: '🐉 มังกรพ่นไฟ!',
    };
    const tag = `${petNames[petId]} -${damage}`;

    if (this.boss && !this.boss.knockedOut && player.position.distanceTo(this.boss.position) < 17) {
      if (this.boss.isShared) {
        this.cb.sendBossHit?.(damage, 1);
      } else {
        this.boss.hp = Math.max(0, this.boss.hp - damage);
        if (this.boss.hp <= 0) {
          this.boss.knockedOut = true;
          this.boss.koTimer = 18;
          this.boss.attackPhase = 'idle';
          this.hideBossTelegraphs(this.boss);
          this.boss.rig.setDizzy(true);
          this.grantBossCoreOnDefeat(this.boss.bossId, this.boss.bossType, player);
          this.audio.playWhistle();
          this.cb.onToast(`💥 สัตว์เลี้ยงซัดบอส Lv.${this.boss.level} สลบแล้ว! กด [E] จับเลย!`, 'good');
        }
      }
      this.particles.spawnFloatingText(this.boss.position, tag, 'pow');
      this.audio.playPunchHit(petId === 'mini_dragon', 1);
      return true;
    }
    return false;
  }

  handleMischiefPropPunch(hitOrigin: THREE.Vector3, radius: number, playerPos: THREE.Vector3): boolean {
    for (const prop of this.world.mischiefProps) {
      if (prop.brokenTimer > 0) continue;
      const dist = Math.hypot(prop.position.x - hitOrigin.x, prop.position.z - hitOrigin.z);
      if (dist > radius + 1.15) continue;

      prop.brokenTimer = 14;
      this.breakStreak();
      this.particles.spawnHitBurst(prop.position.clone().add(new THREE.Vector3(0, 1.1, 0)), true);
      this.audio.playPunchHit(true, 2);

      if (prop.kind === 'hydrant') {
        if (prop.geyser) prop.geyser.visible = true;
        this.save.data.reputation -= 25;
        this.save.save();
        this.npcs.addWantedHeat(1, playerPos, this.audio, false, 'เฮ้ย! พังหัวดับเพลิงทำไมเนี่ย!');
        this.particles.spawnFloatingText(prop.position, '💦 พังหัวดับเพลิง! (-25 ชื่อเสียง)', 'bad');
        this.cb.onToast('💦 คุณต่อยหัวดับเพลิงจนน้ำพุ่งกระจาย! (-25 ชื่อเสียง & ติดดาวตำรวจ!)', 'bad');
      } else if (prop.kind === 'vending') {
        prop.mesh.rotation.z = 0.16;
        this.save.addStolenCash(45, 55);
        this.npcs.addWantedHeat(1, playerPos, this.audio, true, 'หยุดนะ! ทุบตู้กดน้ำขโมยเหรียญ!');
        this.particles.spawnFloatingText(prop.position, '+45 ⭐ ทุบตู้กดน้ำ! (-55 ชื่อเสียง)', 'pow');
        this.cb.onToast('🥤 ทุบตู้กดน้ำขโมยเหรียญ +45 ⭐! (-55 ชื่อเสียง & ตำรวจไล่!)', 'bad');
      } else if (prop.kind === 'bin') {
        prop.mesh.rotation.z = 1.15;
        this.save.data.reputation -= 20;
        this.save.save();
        this.particles.spawnFloatingText(prop.position, '🗑️ เตะถังขยะล้ม! (-20 ชื่อเสียง)', 'bad');
        this.cb.onToast('🗑️ คุณเตะถังขยะล้มกระจาย! (-20 ชื่อเสียง)', 'bad');
      }
      this.cb.onScoreChanged();
      return true;
    }
    return false;
  }

  getNearestMissionTarget(playerPos: THREE.Vector3): THREE.Vector3 | null {
    if (this.boss) return this.boss.position;
    if (this.activeEscort) return this.activeEscort.goalPos;
    if (this.carryingKitten && this.kittenQuest) return this.kittenQuest.ownerPos;
    if (this.carriedWallets > 0) {
      let bestP = this.world.policeDropZones[0];
      let bestD = Infinity;
      for (const pz of this.world.policeDropZones) {
        const d = playerPos.distanceTo(pz);
        if (d < bestD) {
          bestD = d;
          bestP = pz;
        }
      }
      return bestP;
    }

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
    const isBanditForm = player.activeForm === 'bandit';
    const hasMagnet = this.save.hasItem('cash_magnet') || isBanditForm || player.magnetBuffTimer > 0;
    const magnetRange = player.magnetBuffTimer > 0 ? 28.0 : isBanditForm ? 18.0 : 9.5;
    const magnetSpeed = isBanditForm || player.magnetBuffTimer > 0 ? 12.5 : 6.5;

    // Update broken mischief props recovery & geyser animations
    for (const prop of this.world.mischiefProps) {
      if (prop.brokenTimer > 0) {
        prop.brokenTimer = Math.max(0, prop.brokenTimer - dt);
        if (prop.geyser && prop.geyser.visible) {
          prop.geyser.rotation.y += dt * 8;
          prop.geyser.scale.y = 0.88 + Math.sin(now * 6) * 0.16;
        }
        if (prop.brokenTimer === 0) {
          prop.mesh.rotation.z = 0;
          if (prop.geyser) prop.geyser.visible = false;
        }
      }
    }

    if (this.hazardHitCooldown > 0) this.hazardHitCooldown -= dt;

    if (this.streakTimer > 0) {
      if (!isBanditForm) this.streakTimer = Math.max(0, this.streakTimer - dt);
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
          this.nextEventIsBoss = false;
          this.nextEventTimer = 65;
          if (!this.cb.requestSpawnRoomBoss?.(this.save.data.bossLevel)) {
            this.spawnLocalBoss();
          }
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

    if (this.wallets.length < 5) {
      this.walletRespawnTimer -= dt;
      if (this.walletRespawnTimer <= 0) {
        this.walletRespawnTimer = 6.5;
        this.spawnWallet();
      }
    }
    if (this.trashItems.length < 5) {
      this.trashRespawnTimer -= dt;
      if (this.trashRespawnTimer <= 0) {
        this.trashRespawnTimer = 8.0;
        this.spawnTrash();
      }
    }
    if (this.crosswalkQuests.length < 3) {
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

    const dragonSlow = this.save.hasEquippedPet('mini_dragon') ? 0.8 : 1.0;
    this.updateBossHazards(dt, player);
    this.updateBossProjectilesAndMeteors(dt, player);
    this.updateBoss(dt, player, colliders, dragonSlow);
    this.updateThief(dt, player, colliders, dragonSlow, traffic);
    this.updateCrosswalks(dt, player, traffic);
  }

  private checkBossEnrage(b: ActiveBoss): void {
    if (b.enraged || b.knockedOut || b.hp <= 0) return;
    if (b.hp <= b.maxHp * 0.5) {
      b.enraged = true;
      const meta = BOSS_TYPE_META[b.bossType];
      this.audio.playBossIntro();
      this.cb.onCombatJuice(0.42, 0);
      this.particles.spawnHitBurst(b.position.clone().add(new THREE.Vector3(0, 2.2, 0)), true);
      this.npcs.addSpeech(
        'boss_speech',
        b.position,
        `🔥 ${meta.icon} โกรธจัดแล้ว!! (ENRAGE — ท่าเร็วและโหดขึ้น!)`,
        'danger',
        3.5
      );
      this.cb.onToast(`🔥 ${meta.icon} ${meta.name} เข้าโหมดคลั่ง (HP < 50%)! ระวังคอมโบถี่ขึ้น!`, 'bad');
    }
  }

  private spawnBossOrbVolley(
    origin: THREE.Vector3,
    baseAngle: number,
    bossType: BossType,
    count: number,
    speed: number
  ): void {
    const meta = BOSS_TYPE_META[bossType];
    const orbColor = meta.beaconColor;
    for (let i = 0; i < count; i++) {
      const ang = baseAngle + (i / count) * Math.PI * 2;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 10, 10),
        new THREE.MeshBasicMaterial({ color: orbColor })
      );
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      orb.add(core);
      const startPos = new THREE.Vector3(
        origin.x + Math.sin(ang) * 1.4,
        1.05,
        origin.z + Math.cos(ang) * 1.4
      );
      orb.position.copy(startPos);
      this.scene.add(orb);
      this.bossProjectiles.push({
        mesh: orb,
        position: startPos,
        velocity: new THREE.Vector3(Math.sin(ang) * speed, 0, Math.cos(ang) * speed),
        life: 3.1,
        radius: 0.95,
        label: `${meta.icon} โดนลูกพลังบอสซัดเต็มๆ! (กระโดดหรือหลบช่องว่าง!)`,
      });
    }
  }

  private spawnBossMeteorWave(
    center: THREE.Vector3,
    targetPlayerPos: THREE.Vector3,
    bossType: BossType,
    baseAngle: number,
    count: number,
    enraged: boolean
  ): void {
    const meta = BOSS_TYPE_META[bossType];
    const limit = this.world.worldHalfSize - 3.5;
    const spots: THREE.Vector3[] = [];
    // First meteor locks onto player's current spot so they MUST move!
    spots.push(new THREE.Vector3(targetPlayerPos.x, 0, targetPlayerPos.z));
    for (let i = 1; i < count; i++) {
      const ang = baseAngle + ((i - 1) / Math.max(1, count - 1)) * Math.PI * 2 + (i % 2) * 0.35;
      const rad = 3.8 + (i % 3) * 3.1;
      spots.push(
        new THREE.Vector3(
          Math.max(-limit, Math.min(limit, center.x + Math.sin(ang) * rad)),
          0,
          Math.max(-limit, Math.min(limit, center.z + Math.cos(ang) * rad))
        )
      );
    }
    const radius = 2.65;
    const duration = enraged ? 0.98 : 1.18;
    for (const sp of spots) {
      const ringMesh = new THREE.Mesh(
        new THREE.RingGeometry(0.18, radius, 24),
        new THREE.MeshBasicMaterial({
          color: meta.beaconColor,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.55,
        })
      );
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(sp.x, 0.24, sp.z);
      this.scene.add(ringMesh);

      const cometMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.75, 10, 10),
        new THREE.MeshBasicMaterial({ color: meta.beaconColor })
      );
      cometMesh.position.set(sp.x, 18, sp.z);
      this.scene.add(cometMesh);

      this.bossMeteors.push({
        ringMesh,
        cometMesh,
        position: sp,
        timer: duration,
        maxTimer: duration,
        radius,
        label: `${meta.icon} ตูม! โดนฝนระเบิดบอส! (รีบวิ่งออกจากวงเตือน!)`,
      });
    }
  }

  private updateBossProjectilesAndMeteors(dt: number, player: PlayerController): void {
    // Update flying boss energy orbs
    for (let i = this.bossProjectiles.length - 1; i >= 0; i--) {
      const p = this.bossProjectiles[i];
      p.life -= dt;
      p.position.addScaledVector(p.velocity, dt);
      p.mesh.position.copy(p.position);
      p.mesh.rotation.y += dt * 7;
      const pulse = 1 + Math.sin(p.life * 22) * 0.14;
      p.mesh.scale.setScalar(pulse);

      const d = Math.hypot(player.position.x - p.position.x, player.position.z - p.position.z);
      if (d < p.radius + 0.55 && player.position.y < 1.65) {
        if (!player.hasShield()) this.bossHitPlayerThisFight = true;
        player.applyBossKnockback(p.position, this.particles, this.audio, p.label);
        this.scene.remove(p.mesh);
        this.bossProjectiles.splice(i, 1);
        continue;
      }
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.bossProjectiles.splice(i, 1);
      }
    }

    // Update falling boss meteors / bombs
    for (let i = this.bossMeteors.length - 1; i >= 0; i--) {
      const m = this.bossMeteors[i];
      m.timer -= dt;
      const prog = 1 - Math.max(0, m.timer / m.maxTimer);
      m.ringMesh.scale.setScalar(0.35 + prog * 0.65);
      (m.ringMesh.material as THREE.MeshBasicMaterial).opacity = 0.35 + prog * 0.45;
      m.cometMesh.position.y = Math.max(0.55, 18 * (1 - prog * prog));
      m.cometMesh.rotation.x += dt * 6;
      m.cometMesh.rotation.z += dt * 5;

      if (m.timer <= 0) {
        this.particles.spawnHitBurst(new THREE.Vector3(m.position.x, 0.7, m.position.z), true);
        const d = Math.hypot(player.position.x - m.position.x, player.position.z - m.position.z);
        if (d < m.radius && player.position.y < 1.65) {
          if (!player.hasShield()) this.bossHitPlayerThisFight = true;
          player.applyBossKnockback(m.position, this.particles, this.audio, m.label);
        }
        this.scene.remove(m.ringMesh);
        this.scene.remove(m.cometMesh);
        this.bossMeteors.splice(i, 1);
      }
    }
  }

  private updateBossHazards(dt: number, player: PlayerController): void {
    for (let i = this.bossHazards.length - 1; i >= 0; i--) {
      const h = this.bossHazards[i];
      h.life -= dt;
      if (h.life <= 0) {
        this.scene.remove(h.mesh);
        this.bossHazards.splice(i, 1);
        continue;
      }
      const dist = Math.hypot(player.position.x - h.position.x, player.position.z - h.position.z);
      if (dist < h.radius && player.position.y < 0.55) {
        if (h.kind === 'web') {
          player.applyWebSlow(1.8, this.particles);
        } else if (h.kind === 'venom' && this.hazardHitCooldown <= 0) {
          this.hazardHitCooldown = 1.4;
          if (!player.hasShield()) this.bossHitPlayerThisFight = true;
          player.applyBossKnockback(h.position, this.particles, this.audio, '☠️ โอ๊ย! เหยียบบ่อพิษ/ไฟบอส!');
        }
      }
    }
  }

  // =========================================================================
  // 9-BOSS MULTI-BEAT (3+ MOVES EACH) AI + ENRAGE + CO-OP SYNC LOOP!
  // =========================================================================
  private updateBoss(dt: number, player: PlayerController, colliders: BoxCollider[], slowMult: number): void {
    const b = this.boss;
    if (!b) return;
    if (b.hitCooldown > 0) b.hitCooldown -= dt;
    this.checkBossEnrage(b);

    // --- NON-HOST CLIENT (Smooth visual mirror + local dodge check!) ---
    if (b.isShared && !b.isHost) {
      b.position.lerp(b.targetNetPos, Math.min(1, dt * 14));
      b.yaw = lerpAngle(b.yaw, b.targetNetYaw, Math.min(1, dt * 14));
      b.rig.root.position.copy(b.position);
      b.rig.root.rotation.y = b.yaw;

      if (b.knockedOut) {
        this.hideBossTelegraphs(b);
        b.rig.animate(dt, 0, false, true, 'none');
        return;
      }

      this.renderBossTelegraph(b);
      this.checkLocalPlayerDodgeHit(b, player);

      const special: 'none' | 'charge' | 'spin' | 'lunge' = b.attackPhase.startsWith('charge_')
        ? 'charge'
        : b.attackPhase === 'spin'
          ? 'spin'
          : b.attackPhase === 'lunge'
            ? 'lunge'
            : 'none';
      b.rig.animate(dt, 0.7, b.position.y > 0.1, b.attackPhase === 'exhausted', special);
      return;
    }

    // --- HOST OR SOLO BOSS AI ---
    if (b.position.y > 0 || b.velY > 0) {
      b.velY -= 24 * dt;
      b.position.y = Math.max(0, b.position.y + b.velY * dt);
      if (b.position.y === 0) b.velY = 0;
    }

    const limit = this.world.worldHalfSize - 3.2;

    if (b.knockedOut) {
      this.hideBossTelegraphs(b);
      b.koTimer -= dt;
      b.rig.root.position.copy(b.position);
      b.rig.animate(dt, 0, false, true, 'none');
      if (!b.isShared && b.koTimer <= 0) {
        b.knockedOut = false;
        b.hp = Math.round(b.maxHp * 0.35);
        b.rig.setDizzy(false);
        this.npcs.addSpeech('boss_speech', b.position, 'ฟื้นแล้ว! ยังจับฉันไม่ได้หรอก!', 'danger', 2.4);
      }
      return;
    }

    b.lifeTimer -= dt;
    if (b.lifeTimer <= 0) {
      if (b.isShared) {
        this.cb.sendBossDespawn?.();
      } else {
        const meta = BOSS_TYPE_META[b.bossType];
        this.cb.onToast(`${meta.icon} บอส Lv.${b.level} หนีหายไปแล้ว! รอรอบหน้ามาแก้มือนะ!`, 'alert');
        this.clearActiveBossMeshes();
      }
      return;
    }

    // Pick nearest player among ALL friends in the room!
    const allPlayers = this.cb.getAllPlayerPositions?.() ?? [player.position];
    let targetPlayerPos = player.position;
    let nearestDist = Infinity;
    for (const pp of allPlayers) {
      const d = Math.hypot(pp.x - b.position.x, pp.z - b.position.z);
      if (d < nearestDist) {
        nearestDist = d;
        targetPlayerPos = pp;
      }
    }

    if (b.stunTimer > 0 && b.attackPhase === 'idle') {
      b.stunTimer -= dt;
      const nx = b.position.x + b.velocity.x * dt;
      const nz = b.position.z + b.velocity.z * dt;
      if (!collidesWithBoxes(nx, b.position.z, 0.9, colliders)) b.position.x = nx;
      if (!collidesWithBoxes(b.position.x, nz, 0.9, colliders)) b.position.z = nz;
      b.velocity.multiplyScalar(Math.max(0, 1 - dt * 5.5));
      b.position.x = Math.max(-limit, Math.min(limit, b.position.x));
      b.position.z = Math.max(-limit, Math.min(limit, b.position.z));
      b.rig.root.position.copy(b.position);
      b.rig.animate(dt, 0, b.position.y > 0.1, true, 'none');
      this.maybeSyncBoss(dt, b);
      return;
    }

    const newlySpawnedHazards: { x: number; z: number; kind: 'web' | 'venom' }[] = [];
    const enrageSpd = b.enraged ? 1.18 : 1.0;
    const speedBonus = Math.min(1.65, (1 + (b.level - 1) * 0.08) * enrageSpd) * slowMult;
    const meta = BOSS_TYPE_META[b.bossType];

    // --- ACTIVE SPECIAL ATTACK STATE MACHINE ---
    if (b.attackPhase.startsWith('charge_')) {
      b.attackTimer -= dt;
      b.attackProgress = 1 - Math.max(0, b.attackTimer / Math.max(0.01, b.attackMaxTimer));
      this.renderBossTelegraph(b);

      if (b.attackPhase === 'charge_slam') {
        const hopHeight = b.bossType === 'shark' || b.bossType === 'bandit' ? 2.6 : 1.8;
        b.rig.root.position.set(
          b.position.x,
          b.position.y + Math.sin(b.attackProgress * Math.PI) * hopHeight,
          b.position.z
        );
      } else {
        b.rig.root.position.copy(b.position);
      }
      b.rig.root.rotation.y = b.attackAngle;
      b.rig.animate(dt, 0, b.attackPhase === 'charge_slam', false, 'charge');

      if (b.attackTimer <= 0) {
        this.executeChargedBossAttack(b, player, targetPlayerPos, colliders, limit, newlySpawnedHazards);
      }
      this.maybeSyncBoss(dt, b, newlySpawnedHazards);
      return;
    }

    if (b.attackPhase === 'lunge') {
      // Multi-beat Lightning Lunge / Swoop / Laser Rush!
      b.attackTimer -= dt;
      b.attackProgress = 1 - Math.max(0, b.attackTimer / Math.max(0.01, b.attackMaxTimer));
      const baseLunge = b.bossType === 'shark' || b.bossType === 'mech' ? 27 : 24;
      const lungeSpeed = baseLunge * speedBonus;
      const nx = b.position.x + Math.sin(b.attackAngle) * lungeSpeed * dt;
      const nz = b.position.z + Math.cos(b.attackAngle) * lungeSpeed * dt;
      if (!collidesWithBoxes(nx, b.position.z, 0.9, colliders)) b.position.x = nx;
      if (!collidesWithBoxes(b.position.x, nz, 0.9, colliders)) b.position.z = nz;
      b.position.x = Math.max(-limit, Math.min(limit, b.position.x));
      b.position.z = Math.max(-limit, Math.min(limit, b.position.z));
      b.rig.root.position.copy(b.position);
      b.rig.root.rotation.y = b.attackAngle;
      b.rig.animate(dt, 1.6, b.bossType === 'dragon', false, 'lunge');

      const distP = Math.hypot(player.position.x - b.position.x, player.position.z - b.position.z);
      if (distP < 2.35) {
        if (!player.hasShield()) this.bossHitPlayerThisFight = true;
        player.applyBossKnockback(b.position, this.particles, this.audio, `${meta.icon} โอ๊ย! โดนบอสพุ่งชนเต็มแรง!`);
      }

      if (b.attackTimer <= 0) {
        // Leave elemental ground hazard for snake/dragon/spider/yeti
        if (b.bossType === 'snake' || b.bossType === 'dragon') {
          this.spawnBossHazard(b.position, 'venom');
          newlySpawnedHazards.push({ x: b.position.x, z: b.position.z, kind: 'venom' });
        } else if (b.bossType === 'spider' || b.bossType === 'yeti') {
          this.spawnBossHazard(b.position, 'web');
          newlySpawnedHazards.push({ x: b.position.x, z: b.position.z, kind: 'web' });
        }

        if (b.beatsRemaining > 0) {
          // Chain next lunge beat immediately with snappy re-aim!
          b.beatsRemaining -= 1;
          b.beatStep += 1;
          const reAim = targetPlayerPos.clone().sub(b.position).setY(0);
          b.attackAngle = Math.atan2(reAim.x, reAim.z);
          b.attackX = b.position.x;
          b.attackZ = b.position.z;
          b.attackPhase = 'charge_lane';
          b.attackMaxTimer = Math.max(0.45, (b.enraged ? 0.52 : 0.65) - (b.level - 1) * 0.02);
          b.attackTimer = b.attackMaxTimer;
          b.attackProgress = 0;
          b.attackImpactFired = false;
          this.audio.playAlert();
          this.npcs.addSpeech(
            'boss_speech',
            b.position,
            `${meta.icon} พุ่งต่อเนื่องจังหวะที่ ${b.beatStep + 1}! (หลบข้างเร็ว!)`,
            'danger',
            1.1
          );
        } else {
          this.enterBossExhausted(b, 1.75);
        }
      }
      this.maybeSyncBoss(dt, b, newlySpawnedHazards);
      return;
    }

    if (b.attackPhase === 'spin') {
      // Tornado / Blizzard / Whirlpool Spin Chase!
      b.attackTimer -= dt;
      b.attackProgress = 1 - Math.max(0, b.attackTimer / Math.max(0.01, b.attackMaxTimer));
      const toT = targetPlayerPos.clone().sub(b.position).setY(0);
      if (toT.length() > 0.3) {
        toT.normalize();
        const spinSpd = 8.0 * speedBonus;
        const nx = b.position.x + toT.x * spinSpd * dt;
        const nz = b.position.z + toT.z * spinSpd * dt;
        if (!collidesWithBoxes(nx, b.position.z, 1.0, colliders)) b.position.x = nx;
        if (!collidesWithBoxes(b.position.x, nz, 1.0, colliders)) b.position.z = nz;
        b.position.x = Math.max(-limit, Math.min(limit, b.position.x));
        b.position.z = Math.max(-limit, Math.min(limit, b.position.z));
      }
      b.attackX = b.position.x;
      b.attackZ = b.position.z;
      b.slamRadius = 3.7;
      this.renderBossTelegraph(b);
      b.rig.root.position.copy(b.position);
      b.rig.animate(dt, 1.4, false, false, 'spin');

      const distP = Math.hypot(player.position.x - b.position.x, player.position.z - b.position.z);
      if (distP < 3.55) {
        if (!player.hasShield()) this.bossHitPlayerThisFight = true;
        player.applyBossKnockback(b.position, this.particles, this.audio, `${meta.icon} โดนพายุหมุนซัดปลิว!`);
      }

      if (b.attackTimer <= 0) {
        if (b.bossType === 'yeti') {
          this.spawnBossHazard(b.position, 'web');
          newlySpawnedHazards.push({ x: b.position.x, z: b.position.z, kind: 'web' });
        }
        this.enterBossExhausted(b, b.enraged ? 1.8 : 2.2);
      }
      this.maybeSyncBoss(dt, b, newlySpawnedHazards);
      return;
    }

    if (b.attackPhase === 'exhausted') {
      b.attackTimer -= dt;
      b.rig.root.position.copy(b.position);
      b.rig.animate(dt, 0, false, true, 'none');
      if (b.attackTimer <= 0) {
        b.attackPhase = 'idle';
        b.rig.setDizzy(false);
        b.attackCooldown = Math.max(1.4, (b.enraged ? 2.2 : 3.0) - b.level * 0.14);
      }
      this.maybeSyncBoss(dt, b);
      return;
    }

    // --- IDLE CHASE & CYCLE THROUGH 3+ DISTINCT MULTI-BEAT MOVES ---
    this.hideBossTelegraphs(b);
    if (b.attackCooldown > 0) b.attackCooldown -= dt;

    const toTarget = targetPlayerPos.clone().sub(b.position).setY(0);
    const dist = toTarget.length();
    const moves = BOSS_MOVE_SETS[b.bossType];
    const nextMove = moves[b.moveIndex % moves.length];
    const triggerRange =
      nextMove === 'triple_lunge' || nextMove === 'meteor_rain' || nextMove === 'orb_volley'
        ? 16.5
        : nextMove === 'donut_combo'
          ? 12.5
          : 9.0;

    if (dist < triggerRange && b.attackCooldown <= 0 && b.position.y <= 0.05) {
      this.startNextBossMove(b, nextMove, toTarget, meta);
      this.maybeSyncBoss(dt, b);
      return;
    }

    // Chase nearest player
    let moveDir = new THREE.Vector3();
    let speed = 5.6 * speedBonus;
    if (dist < 22 && dist > 3.6) {
      moveDir.copy(toTarget).normalize();
      speed = 6.4 * speedBonus;
    } else if (dist <= 3.6) {
      moveDir.set(-toTarget.z, 0, toTarget.x).normalize();
      speed = 4.8 * speedBonus;
    } else {
      const t = performance.now() * 0.0005;
      const patrol = new THREE.Vector3(Math.cos(t) * 16, 0, Math.sin(t) * 16);
      moveDir.copy(patrol.sub(b.position).setY(0)).normalize();
    }

    const nx = b.position.x + moveDir.x * speed * dt;
    const nz = b.position.z + moveDir.z * speed * dt;
    if (!collidesWithBoxes(nx, b.position.z, 0.9, colliders)) b.position.x = nx;
    if (!collidesWithBoxes(b.position.x, nz, 0.9, colliders)) b.position.z = nz;
    b.position.x = Math.max(-limit, Math.min(limit, b.position.x));
    b.position.z = Math.max(-limit, Math.min(limit, b.position.z));
    b.yaw = lerpAngle(b.yaw, Math.atan2(moveDir.x, moveDir.z), Math.min(1, dt * 8));
    b.rig.root.position.copy(b.position);
    b.rig.root.rotation.y = b.yaw;
    b.rig.animate(dt, speed / 7.5, b.position.y > 0.1, false, 'none');

    this.maybeSyncBoss(dt, b);
  }

  private enterBossExhausted(b: ActiveBoss, duration: number): void {
    b.attackPhase = 'exhausted';
    b.beatsRemaining = 0;
    b.attackMaxTimer = duration;
    b.attackTimer = duration;
    this.hideBossTelegraphs(b);
    b.rig.setDizzy(true);
    this.npcs.addSpeech('boss_speech', b.position, 'แฮ่กๆ... หมดแรงแป๊บ! (รีบเข้าไปรุมตีเลย!)', 'good', duration);
  }

  private startNextBossMove(
    b: ActiveBoss,
    move: BossMoveKind,
    toTarget: THREE.Vector3,
    meta: { icon: string; name: string }
  ): void {
    b.activeMove = move;
    b.moveIndex = (b.moveIndex + 1) % BOSS_MOVE_SETS[b.bossType].length;
    b.beatStep = 0;
    b.attackX = b.position.x;
    b.attackZ = b.position.z;
    b.attackAngle = Math.atan2(toTarget.x, toTarget.z);
    b.attackImpactFired = false;
    b.attackProgress = 0;

    const lvCut = Math.min(0.24, (b.level - 1) * 0.035);
    const enrageScale = b.enraged ? 0.82 : 1.0;

    if (move === 'triple_slam') {
      b.attackPhase = 'charge_slam';
      b.beatsRemaining = 2; // Total 3 beats!
      b.slamRadius = 4.6;
      b.attackMaxTimer = Math.max(0.65, (1.02 - lvCut) * enrageScale);
      b.attackTimer = b.attackMaxTimer;
      this.npcs.addSpeech(
        'boss_speech',
        b.position,
        `${meta.icon} ทุบพื้นขยายวง 3 จังหวะ! (กระโดด [Space] หลบ 3 ที!)`,
        'danger',
        1.8
      );
    } else if (move === 'triple_lunge') {
      b.attackPhase = 'charge_lane';
      b.beatsRemaining = b.enraged ? 2 : 2; // Total 3 zig-zag lunges!
      b.attackMaxTimer = Math.max(0.62, (0.95 - lvCut) * enrageScale);
      b.attackTimer = b.attackMaxTimer;
      this.npcs.addSpeech(
        'boss_speech',
        b.position,
        `${meta.icon} พุ่งทะลวง 3 จังหวะ! (หลบออกด้านข้างเร็ว!)`,
        'danger',
        1.8
      );
    } else if (move === 'donut_combo') {
      b.attackPhase = 'charge_donut';
      b.beatsRemaining = 1; // Beat 1: Outer Donut (safe IN) -> Beat 2: Inner Slam (safe OUT!)
      b.attackMaxTimer = Math.max(0.72, (1.08 - lvCut) * enrageScale);
      b.attackTimer = b.attackMaxTimer;
      this.npcs.addSpeech(
        'boss_speech',
        b.position,
        `${meta.icon} แหวนสลับ 2 จังหวะ! (1: เข้าวงเขียวใน → 2: รีบหนีออกนอก!)`,
        'danger',
        2.0
      );
    } else if (move === 'spin_chase') {
      b.attackPhase = 'charge_spin';
      b.beatsRemaining = 0;
      b.slamRadius = 3.7;
      b.attackMaxTimer = Math.max(0.58, (0.82 - lvCut) * enrageScale);
      b.attackTimer = b.attackMaxTimer;
      this.npcs.addSpeech(
        'boss_speech',
        b.position,
        `${meta.icon} เตรียมพายุหมุนคลั่ง! (วิ่งหนีห่างๆ ก่อน!)`,
        'danger',
        1.6
      );
    } else if (move === 'meteor_rain') {
      b.attackPhase = 'charge_meteor';
      b.beatsRemaining = 1; // 2 waves of meteors!
      b.slamRadius = 3.5;
      b.attackMaxTimer = Math.max(0.58, (0.82 - lvCut) * enrageScale);
      b.attackTimer = b.attackMaxTimer;
      this.npcs.addSpeech(
        'boss_speech',
        b.position,
        `${meta.icon} เรียกฝนระเบิด 2 ระลอก! (ห้ามยืนแช่ในวงเตือน!)`,
        'danger',
        1.8
      );
    } else {
      // orb_volley
      b.attackPhase = 'charge_volley';
      b.beatsRemaining = 1; // 2 staggered radial waves!
      b.slamRadius = 3.2;
      b.attackMaxTimer = Math.max(0.55, (0.8 - lvCut) * enrageScale);
      b.attackTimer = b.attackMaxTimer;
      this.npcs.addSpeech(
        'boss_speech',
        b.position,
        `${meta.icon} ระดมลูกพลังรอบทิศ 2 ระลอก! (หลบช่องว่างหรือกระโดดข้าม!)`,
        'danger',
        1.8
      );
    }
    this.audio.playAlert();
  }

  private executeChargedBossAttack(
    b: ActiveBoss,
    player: PlayerController,
    targetPlayerPos: THREE.Vector3,
    colliders: BoxCollider[],
    limit: number,
    newlySpawnedHazards: { x: number; z: number; kind: 'web' | 'venom' }[]
  ): void {
    const meta = BOSS_TYPE_META[b.bossType];
    const enrageScale = b.enraged ? 0.82 : 1.0;

    if (b.attackPhase === 'charge_slam') {
      // Ground Shockwave Slam! (Jump [Space] or step out!)
      this.audio.playBossSlam();
      this.cb.onCombatJuice(0.55, 0);
      this.particles.spawnHitBurst(b.position.clone().add(new THREE.Vector3(0, 0.5, 0)), true);
      const distP = Math.hypot(player.position.x - b.attackX, player.position.z - b.attackZ);
      if (distP <= b.slamRadius && player.position.y < 1.35) {
        if (!player.hasShield()) this.bossHitPlayerThisFight = true;
        player.applyBossKnockback(b.position, this.particles, this.audio, `${meta.icon} โอ๊ย! ลืมกระโดดหลบคลื่นกระแทก!`);
      }

      if (b.beatsRemaining > 0) {
        // Chain next expanding slam beat (step slightly toward player & widen radius!)
        b.beatsRemaining -= 1;
        b.beatStep += 1;
        const stepVec = targetPlayerPos.clone().sub(b.position).setY(0);
        if (stepVec.length() > 1.2) {
          stepVec.normalize().multiplyScalar(2.4);
          const nx = Math.max(-limit, Math.min(limit, b.position.x + stepVec.x));
          const nz = Math.max(-limit, Math.min(limit, b.position.z + stepVec.z));
          if (!collidesWithBoxes(nx, b.position.z, 0.9, colliders)) b.position.x = nx;
          if (!collidesWithBoxes(b.position.x, nz, 0.9, colliders)) b.position.z = nz;
        }
        b.attackX = b.position.x;
        b.attackZ = b.position.z;
        b.attackAngle = Math.atan2(targetPlayerPos.x - b.position.x, targetPlayerPos.z - b.position.z);
        b.slamRadius = Math.min(7.5, 4.6 + b.beatStep * 1.15);
        b.attackMaxTimer = Math.max(0.52, 0.72 * enrageScale);
        b.attackTimer = b.attackMaxTimer;
        b.attackProgress = 0;
        b.attackImpactFired = false;
        this.audio.playAlert();
        this.npcs.addSpeech(
          'boss_speech',
          b.position,
          `${meta.icon} ทุบจังหวะที่ ${b.beatStep + 1} (วงกว้างขึ้น!) กระโดดเร็ว!`,
          'danger',
          1.0
        );
      } else {
        this.enterBossExhausted(b, b.enraged ? 1.55 : 1.9);
      }
    } else if (b.attackPhase === 'charge_lane') {
      // Launch fast forward Lunge!
      b.attackPhase = 'lunge';
      b.attackMaxTimer = b.bossType === 'shark' ? 0.5 : 0.58;
      b.attackTimer = b.attackMaxTimer;
      b.warningLane.visible = false;
      this.audio.playDash();
    } else if (b.attackPhase === 'charge_donut') {
      // Beat 1: Outer Donut Explosion (Safe INSIDE < 3.2m!) -> Immediately chains to Beat 2 Inner Slam (Safe OUTSIDE!)
      this.audio.playBossSlam();
      this.cb.onCombatJuice(0.52, 0);
      if (b.bossType === 'spider') {
        for (let i = 0; i < 3; i++) {
          const ang = b.attackAngle + (i - 1) * 1.1;
          const rad = 4.6 + Math.random() * 2.4;
          const wp = new THREE.Vector3(b.position.x + Math.sin(ang) * rad, 0, b.position.z + Math.cos(ang) * rad);
          this.spawnBossHazard(wp, 'web');
          newlySpawnedHazards.push({ x: wp.x, z: wp.z, kind: 'web' });
        }
      }
      const distP = Math.hypot(player.position.x - b.attackX, player.position.z - b.attackZ);
      if (distP > 3.2 && distP < 9.4) {
        if (!player.hasShield()) this.bossHitPlayerThisFight = true;
        player.applyBossKnockback(b.position, this.particles, this.audio, `${meta.icon} โอ๊ย! โดนแหวนนอก! ต้องเข้าวงเขียวใน!`);
      }

      if (b.beatsRemaining > 0) {
        // Beat 2: Reverse! Inner Danger Slam (must run OUT or jump!)
        b.beatsRemaining -= 1;
        b.beatStep += 1;
        b.attackPhase = 'charge_slam';
        b.attackX = b.position.x;
        b.attackZ = b.position.z;
        b.slamRadius = 5.2;
        b.attackMaxTimer = Math.max(0.62, 0.85 * enrageScale);
        b.attackTimer = b.attackMaxTimer;
        b.attackProgress = 0;
        b.attackImpactFired = false;
        this.audio.playAlert();
        this.npcs.addSpeech(
          'boss_speech',
          b.position,
          `${meta.icon} จังหวะที่ 2: ระเบิดวงใน! รีบวิ่งออกนอกหรือกระโดดเร็ว!`,
          'danger',
          1.2
        );
      } else {
        this.enterBossExhausted(b, 1.7);
      }
    } else if (b.attackPhase === 'charge_spin') {
      b.attackPhase = 'spin';
      b.attackMaxTimer = b.enraged ? 3.0 : 2.6;
      b.attackTimer = b.attackMaxTimer;
      this.audio.playBossIntro();
    } else if (b.attackPhase === 'charge_meteor') {
      const meteorCount = (b.enraged ? 8 : 6) + Math.min(2, Math.floor((b.level - 1) / 3));
      this.spawnBossMeteorWave(b.position, targetPlayerPos, b.bossType, b.attackAngle + b.beatStep * 0.55, meteorCount, b.enraged);
      this.audio.playBossSlam();
      this.cb.onCombatJuice(0.35, 0);

      if (b.beatsRemaining > 0) {
        b.beatsRemaining -= 1;
        b.beatStep += 1;
        b.attackX = b.position.x;
        b.attackZ = b.position.z;
        b.attackAngle += 0.55;
        b.attackMaxTimer = Math.max(0.6, 0.85 * enrageScale);
        b.attackTimer = b.attackMaxTimer;
        b.attackProgress = 0;
        b.attackImpactFired = false;
        this.npcs.addSpeech('boss_speech', b.position, `${meta.icon} ฝนระเบิดระลอกที่ 2!`, 'danger', 1.1);
      } else {
        this.enterBossExhausted(b, b.enraged ? 1.5 : 1.85);
      }
    } else if (b.attackPhase === 'charge_volley') {
      const baseCount = b.bossType === 'phantom' ? 10 : 8;
      const orbCount = baseCount + (b.enraged ? 2 : 0);
      const orbSpeed = (b.enraged ? 17.5 : 14.5) + Math.min(3, b.level * 0.35);
      const angleOffset = b.beatStep * (Math.PI / orbCount);
      this.spawnBossOrbVolley(b.position, b.attackAngle + angleOffset, b.bossType, orbCount, orbSpeed);
      this.audio.playDash();
      this.cb.onCombatJuice(0.3, 0);

      if (b.beatsRemaining > 0) {
        b.beatsRemaining -= 1;
        b.beatStep += 1;
        b.attackX = b.position.x;
        b.attackZ = b.position.z;
        b.attackAngle += Math.PI / orbCount;
        b.attackMaxTimer = Math.max(0.5, 0.68 * enrageScale);
        b.attackTimer = b.attackMaxTimer;
        b.attackProgress = 0;
        b.attackImpactFired = false;
        this.npcs.addSpeech('boss_speech', b.position, `${meta.icon} ลูกพลังระลอก 2 สลับมุม!`, 'danger', 1.0);
      } else {
        this.enterBossExhausted(b, b.enraged ? 1.5 : 1.85);
      }
    }
  }

  private renderBossTelegraph(b: ActiveBoss): void {
    this.hideBossTelegraphs(b);
    const circleMat = b.warningCircle.material as THREE.MeshBasicMaterial;
    if (b.attackPhase === 'charge_slam') {
      b.warningCircle.visible = true;
      b.warningCircle.position.set(b.attackX, 0.22, b.attackZ);
      circleMat.color.setHex(b.attackProgress > 0.72 ? 0xdc2626 : 0xef4444);
      b.warningCircle.scale.setScalar(b.slamRadius * (0.25 + b.attackProgress * 0.75));
    } else if (b.attackPhase === 'charge_lane') {
      b.warningLane.visible = true;
      b.warningLane.position.set(b.attackX, 0.23, b.attackZ);
      b.warningLane.rotation.y = b.attackAngle;
      (b.warningLane.material as THREE.MeshBasicMaterial).color.setHex(
        b.attackProgress > 0.7 ? 0xef4444 : 0x22c55e
      );
    } else if (b.attackPhase === 'charge_donut') {
      b.warningDonut.visible = true;
      b.warningDonut.position.set(b.attackX, 0.23, b.attackZ);
      b.warningDonut.scale.setScalar(0.85 + b.attackProgress * 0.15);
    } else if (b.attackPhase === 'charge_spin') {
      b.warningCircle.visible = true;
      b.warningCircle.position.set(b.position.x, 0.22, b.position.z);
      circleMat.color.setHex(0xf97316);
      b.warningCircle.scale.setScalar(3.7 * (0.4 + b.attackProgress * 0.6));
    } else if (b.attackPhase === 'spin') {
      b.warningCircle.visible = true;
      b.warningCircle.position.set(b.position.x, 0.22, b.position.z);
      circleMat.color.setHex(0xf97316);
      b.warningCircle.scale.setScalar(3.7);
    } else if (b.attackPhase === 'charge_meteor' || b.attackPhase === 'charge_volley') {
      b.warningCircle.visible = true;
      b.warningCircle.position.set(b.position.x, 0.22, b.position.z);
      circleMat.color.setHex(BOSS_TYPE_META[b.bossType].beaconColor);
      b.warningCircle.scale.setScalar(3.2 * (0.3 + b.attackProgress * 0.7));
    }
  }

  private checkLocalPlayerDodgeHit(b: ActiveBoss, player: PlayerController): void {
    // For Non-Host Co-op clients, evaluate synced telegraphs & spawn matching local orbs/meteors!
    const meta = BOSS_TYPE_META[b.bossType];
    if (b.attackPhase === 'lunge') {
      const d = Math.hypot(player.position.x - b.position.x, player.position.z - b.position.z);
      if (d < 2.35) {
        if (!player.hasShield()) this.bossHitPlayerThisFight = true;
        player.applyBossKnockback(b.position, this.particles, this.audio, `${meta.icon} โอ๊ย! โดนบอสพุ่งชนเต็มแรง!`);
      }
    } else if (b.attackPhase === 'spin') {
      const d = Math.hypot(player.position.x - b.position.x, player.position.z - b.position.z);
      if (d < 3.55) {
        if (!player.hasShield()) this.bossHitPlayerThisFight = true;
        player.applyBossKnockback(b.position, this.particles, this.audio, `${meta.icon} โดนพายุหมุนซัดปลิว!`);
      }
    } else if (b.attackPhase.startsWith('charge_') && b.attackProgress >= 0.9 && !b.attackImpactFired) {
      b.attackImpactFired = true;
      const d = Math.hypot(player.position.x - b.attackX, player.position.z - b.attackZ);
      if (b.attackPhase === 'charge_slam' && d <= b.slamRadius + 0.8 && player.position.y < 1.35) {
        if (!player.hasShield()) this.bossHitPlayerThisFight = true;
        player.applyBossKnockback(b.position, this.particles, this.audio, `${meta.icon} โอ๊ย! ลืมกระโดดหลบคลื่นกระแทก!`);
      } else if (b.attackPhase === 'charge_donut' && d > 3.2 && d < 9.4) {
        if (!player.hasShield()) this.bossHitPlayerThisFight = true;
        player.applyBossKnockback(b.position, this.particles, this.audio, `${meta.icon} โอ๊ย! โดนแหวนนอก! ต้องเข้าวงเขียวใน!`);
      } else if (b.attackPhase === 'charge_volley') {
        const orbCount = (b.bossType === 'phantom' ? 10 : 8) + (b.enraged ? 2 : 0);
        const orbSpeed = (b.enraged ? 17.5 : 14.5) + Math.min(3, b.level * 0.35);
        this.spawnBossOrbVolley(b.position, b.attackAngle, b.bossType, orbCount, orbSpeed);
        this.audio.playDash();
      } else if (b.attackPhase === 'charge_meteor') {
        const meteorCount = b.enraged ? 8 : 6;
        this.spawnBossMeteorWave(b.position, player.position, b.bossType, b.attackAngle, meteorCount, b.enraged);
        this.audio.playBossSlam();
      }
    }
  }

  private maybeSyncBoss(
    dt: number,
    b: ActiveBoss,
    hazards?: { x: number; z: number; kind: 'web' | 'venom' }[]
  ): void {
    if (!b.isShared || !b.isHost) return;
    b.syncSendTimer -= dt;
    if (b.syncSendTimer <= 0 || (hazards && hazards.length > 0)) {
      b.syncSendTimer = 0.065;
      this.cb.sendBossSync?.(
        {
          x: Number(b.position.x.toFixed(2)),
          y: Number(b.position.y.toFixed(2)),
          z: Number(b.position.z.toFixed(2)),
          yaw: Number(b.yaw.toFixed(3)),
          lifeTimer: Number(b.lifeTimer.toFixed(1)),
          attackPhase: b.attackPhase,
          attackX: Number(b.attackX.toFixed(2)),
          attackZ: Number(b.attackZ.toFixed(2)),
          attackAngle: Number(b.attackAngle.toFixed(3)),
          attackProgress: Number(b.attackProgress.toFixed(2)),
        },
        hazards && hazards.length > 0 ? hazards : undefined
      );
    }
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

    // Hysteresis prevents rapid 180° jitter at the flee distance boundary!
    if (distToPlayer < 15) t.fleeing = true;
    else if (distToPlayer > 22) t.fleeing = false;

    const desiredDir = new THREE.Vector3();
    const tierSpeedBoost = 1 + (t.tier - 1) * 0.06;
    let speed = 5.2 * slowMult * tierSpeedBoost;

    if (t.fleeing) {
      speed = 6.8 * slowMult * tierSpeedBoost;
      const flee = t.position.clone().sub(player.position).setY(0);
      if (flee.lengthSq() < 0.01) flee.set(1, 0, 0);
      flee.normalize();
      // Gently steer away from outer map border so thief loops around instead of hugging corners
      const edgePush = new THREE.Vector3();
      if (Math.abs(t.position.x) > limit - 12) edgePush.x = -Math.sign(t.position.x) * 0.65;
      if (Math.abs(t.position.z) > limit - 12) edgePush.z = -Math.sign(t.position.z) * 0.65;
      desiredDir.copy(flee).add(edgePush).normalize();
    } else {
      const toTarget = t.wanderTarget.clone().sub(t.position).setY(0);
      if (toTarget.length() < 2.6) {
        t.wanderTarget.copy(
          this.world.safeWalkSpots[Math.floor(Math.random() * this.world.safeWalkSpots.length)]
        );
      } else {
        desiredDir.copy(toTarget.normalize());
      }
    }

    // Smooth steering direction + obstacle detour (never reset target to fountain (0,0,0)!)
    if (desiredDir.lengthSq() > 0.01) {
      t.smoothDir.lerp(desiredDir, Math.min(1, dt * 6.5));
      if (t.smoothDir.lengthSq() > 0.001) t.smoothDir.normalize();
    }

    const prevX = t.position.x;
    const prevZ = t.position.z;
    const baseAng = Math.atan2(t.smoothDir.x, t.smoothDir.z);
    const s = t.detourSign;
    const steerTests = [0, s * 0.65, -s * 0.65, s * 1.35, -s * 1.35, s * 2.1, -s * 2.1];
    let moved = false;

    for (const off of steerTests) {
      const ang = baseAng + off;
      const nx = t.position.x + Math.sin(ang) * speed * dt;
      const nz = t.position.z + Math.cos(ang) * speed * dt;
      if (!collidesWithBoxes(nx, nz, 0.58, colliders)) {
        t.position.x = Math.max(-limit, Math.min(limit, nx));
        t.position.z = Math.max(-limit, Math.min(limit, nz));
        if (off !== 0) {
          t.smoothDir.set(Math.sin(ang), 0, Math.cos(ang));
          if (!t.fleeing) {
            t.wanderTarget.copy(
              this.world.safeWalkSpots[Math.floor(Math.random() * this.world.safeWalkSpots.length)]
            );
          }
        }
        moved = true;
        break;
      }
    }

    if (!moved) {
      t.detourSign *= -1;
      t.wanderTarget.copy(
        this.world.safeWalkSpots[Math.floor(Math.random() * this.world.safeWalkSpots.length)]
      );
    }

    const actualDist = Math.hypot(t.position.x - prevX, t.position.z - prevZ);
    const actualSpeed = dt > 0.0001 ? actualDist / dt : 0;
    if (actualDist > 0.002) {
      const actualAng = Math.atan2(t.position.x - prevX, t.position.z - prevZ);
      t.yaw = lerpAngle(t.yaw, actualAng, Math.min(1, dt * 8));
    }

    t.rig.root.position.copy(t.position);
    t.rig.root.rotation.y = t.yaw;
    t.rig.animate(dt, Math.min(1.2, actualSpeed / 7.5), t.position.y > 0.1, 0, false);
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

      if (q.bumpCooldown <= 0) {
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
        const gained = this.rewardGoodDeed(60, player, 18, 1, true);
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

  getAimTargets(): { pos: THREE.Vector3; label: string }[] {
    const out: { pos: THREE.Vector3; label: string }[] = [];
    if (this.boss && !this.boss.knockedOut) {
      const meta = BOSS_TYPE_META[this.boss.bossType];
      out.push({
        pos: this.boss.position.clone().add(new THREE.Vector3(0, 1.9, 0)),
        label: `${meta.icon} ${meta.name} (${this.boss.hp}/${this.boss.maxHp})`,
      });
    }
    if (this.thief && !this.thief.knockedOut) {
      out.push({
        pos: this.thief.position.clone().add(new THREE.Vector3(0, 1.2, 0)),
        label: `🦹‍♂️ โจร Lv.${this.thief.tier} (${this.thief.hp}/${this.thief.maxHp})`,
      });
    }
    return out;
  }

  getMinimapBlips(): MinimapBlip[] {
    const blips: MinimapBlip[] = [
      ...this.world.policeDropZones.map((z) => ({ x: z.x, z: z.z, color: '#2563eb', radius: 5.5 })),
      { x: this.world.shopZone.x, z: this.world.shopZone.z, color: '#ec4899', radius: 5.5 },
      { x: this.world.gachaZone.x, z: this.world.gachaZone.z, color: '#facc15', radius: 4.5 },
      { x: this.world.blackMarketZone.x, z: this.world.blackMarketZone.z, color: '#9333ea', radius: 5.0 },
      ...this.world.payNSprayZones.map((z) => ({ x: z.x, z: z.z, color: '#22c55e', radius: 5.0 })),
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
      blips.push({ x: this.boss.position.x, z: this.boss.position.z, color: '#a855f7', radius: 7.4, pulse: true });
    }
    return blips;
  }

  getWorldLabels(): WorldLabel[] {
    const labels: WorldLabel[] = [
      ...this.world.policeDropZones.map((z, i) => ({
        id: `lbl_police_${i}`,
        position: z.clone().add(new THREE.Vector3(0, 3.4, i === 0 ? -3 : 3)),
        text: i === 0 ? '👮 ป้อมตำรวจกลางเมือง' : '👮 ป้อมตำรวจชายหาด',
        className: 'mission-police',
      })),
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
      ...this.world.payNSprayZones.map((z, i) => ({
        id: `lbl_paynspray_${i}`,
        position: z.clone().add(new THREE.Vector3(0, 3.8, 0)),
        text: i === 0 ? "🎨 อู่ Pay 'n' Spray (ซอยตะวันตก)" : "🎨 อู่ Pay 'n' Spray (ไฮเวย์เหนือ)",
        className: 'mission-trash',
      })),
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
        text: this.thief.knockedOut
          ? `💫 กด [E] จับโจร Lv.${this.thief.tier}!`
          : `🦹‍♂️ โจร Lv.${this.thief.tier} (${this.thief.hp}/${this.thief.maxHp})`,
        className: 'mission-thief',
      });
    }
    if (this.boss) {
      const meta = BOSS_TYPE_META[this.boss.bossType];
      labels.push({
        id: 'lbl_boss',
        position: this.boss.position.clone().add(new THREE.Vector3(0, 4.7, 0)),
        text: this.boss.knockedOut
          ? `💫 กด [E] จับ ${meta.icon} Lv.${this.boss.level}!`
          : `${this.boss.enraged ? '🔥 ' : ''}${meta.icon} ${meta.name} Lv.${this.boss.level} (${this.boss.hp}/${this.boss.maxHp})`,
        className: 'mission-boss',
      });
    }
    return labels;
  }
}
