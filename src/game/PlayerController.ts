import * as THREE from 'three';
import { BossRig, createBossRig } from './BossFactory';
import { createCompanionPet, createSDCharacter, SDCharacterRig } from './CharacterFactory';
import { InputManager } from './InputManager';
import { BOSS_FORM_DEFS, BOSS_TYPE_META, BossType, BoxCollider, PetId, POWER_UP_DEFS, PowerUpType, RampZone } from './types';
import { SaveManager } from './SaveManager';
import { AudioManager } from './AudioManager';
import { ParticleSystem } from './ParticleSystem';

export interface PunchHitPayload {
  hitOrigin: THREE.Vector3;
  radius: number;
  damage: number;
  isHeroGlove: boolean;
  comboStep: 1 | 2 | 3;
  isDash: boolean;
  activeForm: BossType | null;
}

export interface BossSkillHitPayload {
  origin: THREE.Vector3;
  radius: number;
  damage: number;
  label: string;
  launchUp: boolean;
  stunSec: number;
}

interface PlayerBossOrb {
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  life: number;
  damage: number;
  label: string;
}

interface PlayerBossMeteor {
  ringMesh: THREE.Mesh;
  cometMesh: THREE.Mesh;
  position: THREE.Vector3;
  timer: number;
  maxTimer: number;
  radius: number;
  damage: number;
  label: string;
}

interface PlayerShockwaveRing {
  mesh: THREE.Mesh;
  timer: number;
  maxTimer: number;
  maxRadius: number;
}

interface ActivePetUnit {
  id: PetId;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  yaw: number;
  attackCooldown: number;
  lungeTimer: number;
  lungeTarget: THREE.Vector3;
}

export class PlayerController {
  private scene: THREE.Scene;
  rig: SDCharacterRig;
  private shieldBubble: THREE.Mesh;
  position = new THREE.Vector3(0, 0, 14);
  velocity = new THREE.Vector3();
  facingYaw = Math.PI;
  stamina = 100;
  isGrounded = true;
  private airJumpsLeft = 0;

  // Dynamic Heart Health (5 base, up to 8 via max_hearts skill!) & 10-Second KO Countdown System
  maxHp = 5;
  hp = 5;
  koTimer = 0; // 10s countdown when hp hits 0!
  healPotionCooldown = 0;
  private damageInvulnTimer = 0;
  private regenTimer = 0;

  // 9-Boss Transformation System (Loot Boss Core on Defeat -> Morph into Boss & Use Its Moves!)
  feverGauge = 0;
  activeForm: BossType | null = null;
  formTimer = 0;
  formMaxDuration = 14;
  activeBossRig: BossRig | null = null;
  bossSkillCooldown = 0;
  private bossSpinTimer = 0;
  private bossSpinTickTimer = 0;
  private bossLungeTimer = 0;
  private bossLungeHitTick = 0;
  private bossOrbs: PlayerBossOrb[] = [];
  private bossMeteors: PlayerBossMeteor[] = [];
  private bossRings: PlayerShockwaveRing[] = [];

  // Temporary Map Power-Up Buffs!
  speedBuffTimer = 0;
  thunderBuffTimer = 0;
  shieldBuffTimer = 0;
  magnetBuffTimer = 0;

  // Up to 3 Active Combat Companion Pets!
  private activePets: ActivePetUnit[] = [];
  private syncedPetSignature = '';

  // 3-Hit Punch Combo
  punchTimer = 0;
  punchCooldown = 0;
  punchSeq = 0;
  comboStep: 1 | 2 | 3 = 1;
  private comboResetTimer = 0;
  private punchHitFired = false;

  // Dash Tackle
  dashTimer = 0;
  dashCooldown = 0;
  private dashHitFired = false;

  // Boss Slam / PvP / Car Knockback & Spider Web Slow
  dizzyTimer = 0;
  carHitCooldown = 0;
  webSlowTimer = 0;

  // Skateboard & Ramp Stunts
  onSkateboard = false;
  private rampCooldown = 0;
  private stuntBonusCooldown = 0;
  private airFlipAngle = 0;

  private dustTimer = 0;
  stopSignActiveTimer = 0;
  stopSignCooldown = 0;
  smokeBombCooldown = 0;
  adrenalineTimer = 0;
  cheerTimer = 0;

  onPunchHitFrame?: (payload: PunchHitPayload) => void;
  onBossSkillHit?: (payload: BossSkillHitPayload) => void;
  onPetAttack?: (petId: PetId, targetPos: THREE.Vector3, damage: number) => void;
  onRampStunt?: (pos: THREE.Vector3) => void;
  onTransformChanged?: (form: BossType | null) => void;
  onKnockedOut?: () => void;
  onRevived?: () => void;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.rig = createSDCharacter({ archetype: 'player' });
    this.rig.root.position.copy(this.position);
    scene.add(this.rig.root);

    // Detach 3D directional radar arrow into world scene so it works BOTH on foot AND while driving a car!
    if (this.rig.radarArrow) {
      this.rig.root.remove(this.rig.radarArrow);
      scene.add(this.rig.radarArrow);
    }

    // Translucent Golden Shield Bubble for Shield Power-Up!
    this.shieldBubble = new THREE.Mesh(
      new THREE.SphereGeometry(1.55, 20, 16),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.28,
        wireframe: false,
        depthWrite: false,
      })
    );
    this.shieldBubble.position.y = 1.25;
    this.shieldBubble.visible = false;
    this.rig.root.add(this.shieldBubble);
  }

  hasShield(): boolean {
    return this.shieldBuffTimer > 0 || (this.activeForm !== null && BOSS_FORM_DEFS[this.activeForm].superArmor);
  }

  isKnockedOut(): boolean {
    return this.koTimer > 0;
  }

  healHearts(amount: number): void {
    if (this.koTimer > 0) return;
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  takeHeartDamage(
    amount: number,
    particles: ParticleSystem,
    audio: AudioManager,
    options?: { ignoreShield?: boolean; label?: string }
  ): boolean {
    if (this.koTimer > 0) return false;
    if (!options?.ignoreShield && (this.damageInvulnTimer > 0 || this.hasShield())) {
      return false;
    }

    this.hp = Math.max(0, this.hp - amount);
    this.damageInvulnTimer = 0.75;
    this.regenTimer = 0;

    if (options?.label) {
      particles.spawnFloatingText(this.position, options.label, 'bad');
    } else {
      particles.spawnFloatingText(this.position, `-${amount} ❤️`, 'bad');
    }

    if (this.hp <= 0) {
      this.koTimer = 10.0;
      this.dizzyTimer = 10.0;
      this.velocity.set(0, 0, 0);
      this.rig.setMood('dizzy');
      this.rig.setDizzy(true);
      if (this.activeForm) this.endHeroForm();
      audio.playBadDeed();
      particles.spawnFloatingText(this.position, '💫 หมดแรงแล้ว! พัก 10 วิ!', 'bad');
      this.onKnockedOut?.();
    }
    return true;
  }

  applyPowerUp(type: PowerUpType, save: SaveManager, audio: AudioManager, particles: ParticleSystem): void {
    const def = POWER_UP_DEFS[type];
    if (type === 'speed') {
      this.speedBuffTimer = def.duration;
      this.stamina = 100;
    } else if (type === 'thunder') {
      this.thunderBuffTimer = def.duration;
    } else if (type === 'shield') {
      this.shieldBuffTimer = def.duration;
    } else if (type === 'magnet') {
      this.magnetBuffTimer = def.duration;
    } else if (type === 'fever') {
      this.feverGauge = Math.min(100, this.feverGauge + 55);
      this.addFever(5, save);
    }
    this.triggerCheer();
    audio.playGoodDeed(4);
    particles.spawnCelebration(this.position);
    particles.spawnFloatingText(this.position, `${def.icon} ${def.name}!`, 'pow');
  }

  syncEquipment(save: SaveManager): void {
    const newMax = 5 + save.getSkillLevel('max_hearts');
    if (newMax !== this.maxHp) {
      const gained = Math.max(0, newMax - this.maxHp);
      this.maxHp = newMax;
      if (this.hp > this.maxHp) this.hp = this.maxHp;
      else if (gained > 0 && this.koTimer <= 0) this.hp = Math.min(this.maxHp, this.hp + gained);
    }

    const hasGloves = save.hasItem('hero_gloves');
    const hasCape = save.hasItem('hero_cape');
    const hasTurbo = save.hasItem('turbo_sneakers');

    if (this.rig.leftGlove) this.rig.leftGlove.visible = hasGloves;
    if (this.rig.rightGlove) this.rig.rightGlove.visible = hasGloves;
    if (this.rig.cape) this.rig.cape.visible = hasCape;
    if (this.rig.leftTurboShoe) this.rig.leftTurboShoe.visible = hasTurbo;
    if (this.rig.rightTurboShoe) this.rig.rightTurboShoe.visible = hasTurbo;

    this.rig.setAppearance?.(save.data.appearance);
    this.rig.setSkillVisuals?.(save.data.skillLevels);
    this.rig.setHat?.(save.data.equippedHat);
    this.syncPets(save.data.equippedPets, save.getSkillLevel('pet_attack'));

    if (!save.hasItem('skateboard') && this.onSkateboard) {
      this.onSkateboard = false;
      if (this.rig.skateboard) this.rig.skateboard.visible = false;
    }
  }

  private syncPets(petIds: PetId[], petLevel = 0): void {
    const clean = petIds.filter((p) => p !== 'none').slice(0, 3);
    const sig = `${clean.join(',')}|lv${petLevel}`;
    if (sig === this.syncedPetSignature) return;
    this.syncedPetSignature = sig;

    for (const u of this.activePets) {
      this.scene.remove(u.mesh);
    }
    this.activePets = [];

    clean.forEach((pid, idx) => {
      const mesh = createCompanionPet(pid, petLevel);
      if (!mesh) return;
      const startPos = this.position.clone().add(new THREE.Vector3((idx - 1) * 1.5, 0, 1.8));
      mesh.position.copy(startPos);
      this.scene.add(mesh);
      this.activePets.push({
        id: pid,
        mesh,
        pos: startPos,
        yaw: this.facingYaw,
        attackCooldown: 1.0 + idx * 0.55,
        lungeTimer: 0,
        lungeTarget: startPos.clone(),
      });
    });
  }

  addFever(baseAmount: number, save: SaveManager): void {
    if (this.activeForm || this.koTimer > 0) return;
    const feverLv = save.getSkillLevel('fever');
    const catParkBonus = save.data.townLevel >= 4 ? 1.12 : 1.0;
    const gain = baseAmount * 0.55 * (1 + feverLv * 0.08) * catParkBonus;
    this.feverGauge = Math.min(100, this.feverGauge + gain);
  }

  activateBossForm(bossType: BossType, save: SaveManager, audio: AudioManager, particles: ParticleSystem): boolean {
    if (this.activeForm || this.koTimer > 0) return false;
    if (this.feverGauge < 100) return false;
    if (!save.hasBossForm(bossType)) return false;

    this.feverGauge = 0;
    this.activeForm = bossType;
    this.formMaxDuration = 14 + save.getSkillLevel('fever') * 1.2;
    this.formTimer = this.formMaxDuration;
    this.bossSkillCooldown = 0;
    this.bossSpinTimer = 0;
    this.bossLungeTimer = 0;
    this.stamina = 100;
    this.healHearts(1);
    this.dizzyTimer = 0;
    this.onSkateboard = false;
    if (this.rig.skateboard) this.rig.skateboard.visible = false;
    this.rig.setDizzy(false);
    this.rig.setMood('cheer');

    // Swap player visual to the ACTUAL 3D Boss Model!
    if (this.activeBossRig) {
      this.scene.remove(this.activeBossRig.root);
      this.activeBossRig = null;
    }
    const bossRig = createBossRig(bossType, 1);
    const scaleFix = bossType === 'bandit' ? 0.88 : bossType === 'spider' || bossType === 'dragon' ? 0.72 : 0.78;
    bossRig.root.scale.multiplyScalar(scaleFix);
    bossRig.root.position.copy(this.position);
    bossRig.root.rotation.y = this.facingYaw;
    this.scene.add(bossRig.root);
    this.activeBossRig = bossRig;
    this.rig.root.visible = false;

    const def = BOSS_FORM_DEFS[bossType];
    particles.spawnCelebration(this.position);
    particles.spawnHitBurst(this.position.clone().add(new THREE.Vector3(0, 1.6, 0)), true);
    particles.spawnFloatingText(this.position, `${def.icon} แปลงร่างบอส ${def.name}!`, 'pow');
    audio.playBossIntro();
    this.onTransformChanged?.(bossType);
    return true;
  }

  endHeroForm(): void {
    this.activeForm = null;
    this.formTimer = 0;
    this.bossSkillCooldown = 0;
    this.bossSpinTimer = 0;
    this.bossLungeTimer = 0;
    if (this.activeBossRig) {
      this.scene.remove(this.activeBossRig.root);
      this.activeBossRig = null;
    }
    this.rig.root.visible = true;
    this.rig.setMood('happy');
    this.onTransformChanged?.(null);
  }

  private spawnPlayerShockwave(pos: THREE.Vector3, maxRadius: number, color: number): void {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.3, 1.0, 32),
      new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.82,
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, 0.25, pos.z);
    this.scene.add(mesh);
    this.bossRings.push({ mesh, timer: 0.42, maxTimer: 0.42, maxRadius });
  }

  private spawnPlayerOrbs(count: number, speed: number, color: number, damage: number, label: string): void {
    for (let i = 0; i < count; i++) {
      const ang = this.facingYaw + (i / count) * Math.PI * 2;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.5, 10, 10),
        new THREE.MeshBasicMaterial({ color })
      );
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      orb.add(core);
      const startPos = new THREE.Vector3(
        this.position.x + Math.sin(ang) * 1.4,
        1.15,
        this.position.z + Math.cos(ang) * 1.4
      );
      orb.position.copy(startPos);
      this.scene.add(orb);
      this.bossOrbs.push({
        mesh: orb,
        position: startPos,
        velocity: new THREE.Vector3(Math.sin(ang) * speed, 0, Math.cos(ang) * speed),
        life: 1.65,
        damage,
        label,
      });
    }
  }

  private spawnPlayerMeteors(count: number, color: number, damage: number, label: string): void {
    const fx = Math.sin(this.facingYaw);
    const fz = Math.cos(this.facingYaw);
    for (let i = 0; i < count; i++) {
      const ang = this.facingYaw + (i / count) * Math.PI * 2;
      const rad = i === 0 ? 4.2 : 3.2 + (i % 3) * 2.1;
      const px = this.position.x + (i === 0 ? fx * 4.5 : Math.sin(ang) * rad);
      const pz = this.position.z + (i === 0 ? fz * 4.5 : Math.cos(ang) * rad);
      const ringMesh = new THREE.Mesh(
        new THREE.RingGeometry(0.2, 2.8, 24),
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
      );
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(px, 0.24, pz);
      this.scene.add(ringMesh);

      const cometMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.7, 10, 10),
        new THREE.MeshBasicMaterial({ color })
      );
      cometMesh.position.set(px, 16, pz);
      this.scene.add(cometMesh);

      const dur = 0.52 + (i % 3) * 0.14;
      this.bossMeteors.push({
        ringMesh,
        cometMesh,
        position: new THREE.Vector3(px, 0, pz),
        timer: dur,
        maxTimer: dur,
        radius: 3.1,
        damage,
        label,
      });
    }
  }

  triggerBossSkill(save: SaveManager, audio: AudioManager, particles: ParticleSystem): boolean {
    if (!this.activeForm || this.bossSkillCooldown > 0 || this.dizzyTimer > 0 || this.koTimer > 0) return false;
    const bossType = this.activeForm;
    const def = BOSS_FORM_DEFS[bossType];
    const meta = BOSS_TYPE_META[bossType];
    const color = meta.beaconColor;
    this.bossSkillCooldown = def.skillCooldown;

    const basePow = (save.hasItem('hero_gloves') ? 2 : 1) + save.getSkillLevel('power');
    const skillDmg = Math.max(5, Math.round(basePow * def.damageMult * 1.55));
    const fx = Math.sin(this.facingYaw);
    const fz = Math.cos(this.facingYaw);

    particles.spawnFloatingText(this.position, `${def.icon} ${def.skillName}!`, 'pow');

    if (bossType === 'bandit') {
      // 🎩 Huge Tuxedo Shockwave Slam + 4 Bombs!
      this.velocity.y = 8.5;
      this.isGrounded = false;
      this.spawnPlayerShockwave(this.position, 6.6, color);
      this.spawnPlayerMeteors(4, color, Math.max(4, Math.round(skillDmg * 0.8)), '🎩 ระเบิดจอมโจร!');
      this.onBossSkillHit?.({
        origin: this.position.clone(),
        radius: 6.6,
        damage: skillDmg,
        label: '🎩 ทุบคลื่นทักซิโด้!',
        launchUp: true,
        stunSec: 1.0,
      });
      particles.spawnHitBurst(this.position.clone().add(new THREE.Vector3(0, 0.8, 0)), true);
      audio.playBossSlam();
    } else if (bossType === 'snake') {
      // 🐍 High-speed Venom Lunge + 8-Way Venom Spit!
      this.bossLungeTimer = 0.46;
      this.bossLungeHitTick = 0;
      this.velocity.x = fx * 30;
      this.velocity.z = fz * 30;
      this.spawnPlayerOrbs(8, 22, color, Math.max(4, Math.round(skillDmg * 0.75)), '🐍 พิษงูจงอาง!');
      this.spawnPlayerShockwave(this.position, 4.2, color);
      audio.playDash();
    } else if (bossType === 'spider') {
      // 🕷️ Giant Web Stun Ring + Pounce!
      this.velocity.x = fx * 18;
      this.velocity.z = fz * 18;
      this.velocity.y = 7.2;
      this.isGrounded = false;
      this.spawnPlayerShockwave(this.position, 7.6, color);
      this.onBossSkillHit?.({
        origin: this.position.clone(),
        radius: 7.6,
        damage: skillDmg,
        label: '🕷️ แหวนใยสตั๊นยักษ์!',
        launchUp: false,
        stunSec: 2.2,
      });
      particles.spawnHitBurst(this.position.clone().add(new THREE.Vector3(0, 1.0, 0)), true);
      audio.playBossSlam();
    } else if (bossType === 'bear') {
      // 🐻 Spinning Bear Tornado for 2.4s!
      this.bossSpinTimer = 2.4;
      this.bossSpinTickTimer = 0;
      this.spawnPlayerShockwave(this.position, 4.6, color);
      audio.playBossIntro();
    } else if (bossType === 'mech') {
      // 🤖 8-Way Plasma Nova + 5 Missiles!
      this.spawnPlayerOrbs(8, 24, color, Math.max(4, Math.round(skillDmg * 0.78)), '🤖 พลาสม่าเมกะบอท!');
      this.spawnPlayerMeteors(5, color, Math.max(4, Math.round(skillDmg * 0.82)), '🚀 จรวดเมกะบอท!');
      this.spawnPlayerShockwave(this.position, 5.0, color);
      audio.playBossSlam();
    } else if (bossType === 'dragon') {
      // 🔥 Fire Swoop + 6 Flaming Meteors!
      this.bossLungeTimer = 0.45;
      this.bossLungeHitTick = 0;
      this.velocity.x = fx * 26;
      this.velocity.z = fz * 26;
      this.velocity.y = 7.5;
      this.isGrounded = false;
      this.spawnPlayerMeteors(6, color, Math.max(5, Math.round(skillDmg * 0.85)), '🔥 อุกกาบาตมังกรเพลิง!');
      this.spawnPlayerShockwave(this.position, 5.8, color);
      audio.playBossIntro();
    } else if (bossType === 'yeti') {
      // ❄️ Frost Quake + 8-Way Ice Shards!
      this.spawnPlayerShockwave(this.position, 7.0, color);
      this.spawnPlayerOrbs(8, 21, color, Math.max(4, Math.round(skillDmg * 0.75)), '❄️ หอกน้ำแข็งเยติ!');
      this.onBossSkillHit?.({
        origin: this.position.clone(),
        radius: 7.0,
        damage: skillDmg,
        label: '❄️ ทุบแผ่นดินไหวน้ำแข็ง!',
        launchUp: true,
        stunSec: 1.8,
      });
      particles.spawnHitBurst(this.position.clone().add(new THREE.Vector3(0, 0.9, 0)), true);
      audio.playBossSlam();
    } else if (bossType === 'shark') {
      // 🦈 Ultra-fast Shark Fin Charge + Whirlpool Burst!
      this.bossLungeTimer = 0.5;
      this.bossLungeHitTick = 0;
      this.velocity.x = fx * 34;
      this.velocity.z = fz * 34;
      this.spawnPlayerShockwave(this.position, 6.0, color);
      this.onBossSkillHit?.({
        origin: this.position.clone(),
        radius: 6.0,
        damage: Math.max(4, Math.round(skillDmg * 0.85)),
        label: '🦈 น้ำวนฉลามบก!',
        launchUp: true,
        stunSec: 1.1,
      });
      audio.playDash();
    } else if (bossType === 'phantom') {
      // 👻 10-Way Phantom Volley + Cursed Shadow Ring!
      this.spawnPlayerOrbs(10, 23, color, Math.max(4, Math.round(skillDmg * 0.72)), '👻 กระสุนวิญญาณเงา!');
      this.spawnPlayerShockwave(this.position, 7.2, color);
      this.onBossSkillHit?.({
        origin: this.position.clone(),
        radius: 7.2,
        damage: skillDmg,
        label: '👻 ระเบิดคำสาปวิญญาณ!',
        launchUp: true,
        stunSec: 1.4,
      });
      particles.spawnHitBurst(this.position.clone().add(new THREE.Vector3(0, 1.1, 0)), true);
      audio.playBossSlam();
    }
    return true;
  }

  setCarryingWallet(carrying: boolean): void {
    if (this.rig.carryBag) this.rig.carryBag.visible = carrying;
  }

  setCarryingKitten(carrying: boolean): void {
    if (this.rig.headKitten) this.rig.headKitten.visible = carrying;
  }

  setStreakAura(active: boolean): void {
    if (this.rig.streakAura) this.rig.streakAura.visible = active && !this.activeForm;
  }

  triggerCheer(): void {
    this.cheerTimer = 1.4;
    this.rig.setMood('cheer');
  }

  toggleSkateboard(save: SaveManager, audio: AudioManager): boolean {
    if (!save.hasItem('skateboard')) return false;
    this.onSkateboard = !this.onSkateboard;
    if (this.rig.skateboard) this.rig.skateboard.visible = this.onSkateboard;
    audio.playPickup();
    return true;
  }

  triggerJump(audio: AudioManager, particles: ParticleSystem): void {
    if (this.dizzyTimer > 0 || this.koTimer > 0) return;
    if (this.isGrounded) {
      let jumpPower = this.onSkateboard ? 11.4 : 9.8;
      if (this.activeForm) {
        jumpPower = BOSS_FORM_DEFS[this.activeForm].jumpPower;
      }

      this.velocity.y = jumpPower;
      this.isGrounded = false;
      this.airJumpsLeft = this.activeForm && BOSS_FORM_DEFS[this.activeForm].doubleJump ? 1 : 0;
      audio.playJump();
      particles.spawnDust(this.position);
    } else if (this.airJumpsLeft > 0) {
      this.airJumpsLeft -= 1;
      this.velocity.y = 11.5;
      this.airFlipAngle = Math.PI * 2;
      audio.playRampBoost();
      particles.spawnHitBurst(this.position.clone(), false);
    }
  }

  triggerPunch(audio: AudioManager): boolean {
    if (this.punchCooldown > 0 || this.dizzyTimer > 0 || this.koTimer > 0) return false;

    if (this.comboResetTimer > 0) {
      this.comboStep = this.comboStep === 1 ? 2 : this.comboStep === 2 ? 3 : 1;
    } else {
      this.comboStep = 1;
    }

    const isFastBoss = this.activeForm === 'phantom' || this.activeForm === 'shark' || this.activeForm === 'snake';
    const isHeavyBoss = this.activeForm === 'bear' || this.activeForm === 'yeti' || this.activeForm === 'mech' || this.activeForm === 'dragon';

    this.comboResetTimer = 0.75;
    this.punchSeq += 1;
    this.punchTimer = isFastBoss ? 0.17 : this.comboStep === 3 ? 0.34 : 0.25;
    this.punchCooldown = isFastBoss ? 0.16 : this.comboStep === 3 ? 0.4 : 0.25;
    this.punchHitFired = false;

    const stepBoost = isHeavyBoss ? 7.0 : this.comboStep === 3 ? 5.5 : 3.2;
    this.velocity.x += Math.sin(this.facingYaw) * stepBoost;
    this.velocity.z += Math.cos(this.facingYaw) * stepBoost;

    audio.playPunchSwing(this.comboStep);
    return true;
  }

  triggerDash(audio: AudioManager, particles: ParticleSystem): boolean {
    const isSpeedster = this.activeForm === 'shark' || this.speedBuffTimer > 0;
    const staminaCost = isSpeedster ? 0 : 20;
    if (this.dashCooldown > 0 || this.dizzyTimer > 0 || this.koTimer > 0 || this.stamina < staminaCost) return false;

    this.stamina = Math.max(0, this.stamina - staminaCost);
    this.dashTimer = isSpeedster ? 0.22 : 0.26;
    this.dashCooldown = isSpeedster ? 0.32 : 0.85;
    this.dashHitFired = false;

    const dashSpd = isSpeedster ? 33 : this.activeForm ? 26 : 22;
    const fx = Math.sin(this.facingYaw);
    const fz = Math.cos(this.facingYaw);
    this.velocity.x = fx * dashSpd;
    this.velocity.z = fz * dashSpd;
    this.velocity.y = Math.max(this.velocity.y, 3.2);
    audio.playDash();
    particles.spawnDust(this.position);
    particles.spawnDust(this.position);
    return true;
  }

  applyPvpKnockback(
    fromPos: THREE.Vector3,
    comboStep: number,
    fromName: string,
    particles: ParticleSystem,
    audio: AudioManager
  ): void {
    if (this.koTimer > 0) return;
    if (this.hasShield()) {
      particles.spawnFloatingText(
        this.position,
        this.shieldBuffTimer > 0 ? '🛡️ บาเรียอมตะกันหมัดได้!' : '💚 SUPER ARMOR! ต่อยไม่เข้า!',
        'good'
      );
      return;
    }
    const heartLoss = comboStep === 3 ? 2 : 1;
    const hurt = this.takeHeartDamage(heartLoss, particles, audio, {
      label: `🥊 ${fromName} -${heartLoss} ❤️`,
    });
    if (!hurt) return;

    if (this.koTimer <= 0) {
      this.dizzyTimer = Math.max(this.dizzyTimer, comboStep === 3 ? 1.5 : 0.9);
    }
    const dir = this.position.clone().sub(fromPos).setY(0);
    if (dir.lengthSq() < 0.01) dir.set(1, 0, 0);
    dir.normalize();
    const force = comboStep === 3 ? 14 : 9.5;
    this.velocity.x = dir.x * force;
    this.velocity.z = dir.z * force;
    this.velocity.y = comboStep === 3 ? 9.5 : 5.5;
    this.isGrounded = false;
    this.rig.setMood('dizzy');
    this.rig.setDizzy(true);
    particles.spawnHitBurst(this.position.clone().add(new THREE.Vector3(0, 1.3, 0)), comboStep === 3);
    audio.playPunchHit(comboStep === 3, comboStep);
  }

  applyCarHit(
    knockDir: THREE.Vector3,
    particles: ParticleSystem,
    audio: AudioManager
  ): boolean {
    if (this.carHitCooldown > 0 || this.koTimer > 0 || this.position.y > 1.55) return false;
    this.carHitCooldown = 2.4;

    if (this.hasShield()) {
      particles.spawnHitBurst(this.position.clone().add(new THREE.Vector3(0, 1.2, 0)), false);
      particles.spawnFloatingText(
        this.position,
        this.shieldBuffTimer > 0 ? '🛡️ บาเรียกันรถชน!' : '💚 เมก้าสแมชชนรถไม่สะทกสะท้าน!',
        'good'
      );
      audio.playCarHorn();
      return false;
    }

    this.takeHeartDamage(1, particles, audio, { label: '🚗 โดนรถชน! -1 ❤️' });
    if (this.koTimer <= 0) {
      this.dizzyTimer = Math.max(this.dizzyTimer, 1.15);
    }
    this.stamina = Math.max(0, this.stamina - 25);
    this.velocity.x = knockDir.x * 15.0;
    this.velocity.z = knockDir.z * 15.0;
    this.velocity.y = 9.8;
    this.isGrounded = false;
    this.airFlipAngle = Math.PI * 2;
    this.rig.setMood('dizzy');
    this.rig.setDizzy(true);
    particles.spawnHitBurst(this.position.clone().add(new THREE.Vector3(0, 1.3, 0)), true);
    audio.playCarHorn();
    return true;
  }

  applyWebSlow(duration: number, particles: ParticleSystem): void {
    if (this.hasShield() || this.activeForm === 'snake' || this.activeForm === 'shark' || this.speedBuffTimer > 0) return;
    if (this.webSlowTimer <= 0.2) {
      particles.spawnFloatingText(this.position, '🕸️ ติดใยเหนียว! เดินช้าลง!', 'bad');
    }
    this.webSlowTimer = Math.max(this.webSlowTimer, duration);
  }

  applyBossKnockback(
    fromPos: THREE.Vector3,
    particles: ParticleSystem,
    audio: AudioManager,
    label = 'อุ๊ย! โดนท่าไม้ตายบอส!'
  ): void {
    if (this.koTimer > 0) return;
    if (this.hasShield()) {
      particles.spawnFloatingText(
        this.position,
        this.shieldBuffTimer > 0 ? '🛡️ บาเรียอมตะกันท่าบอส!' : '💚 SUPER ARMOR! ไม่สะทกสะท้าน!',
        'good'
      );
      return;
    }
    if (this.dizzyTimer > 0) return;
    const hurt = this.takeHeartDamage(1, particles, audio, { label: `${label} (-1 ❤️)` });
    if (!hurt) return;
    if (this.koTimer <= 0) {
      this.dizzyTimer = 0.8;
    }
    this.stamina = Math.max(0, this.stamina - 15);
    const dir = this.position.clone().sub(fromPos).setY(0);
    if (dir.lengthSq() < 0.01) dir.set(0, 0, 1);
    dir.normalize();
    this.velocity.x = dir.x * 13;
    this.velocity.z = dir.z * 13;
    this.velocity.y = 7.5;
    this.isGrounded = false;
    this.rig.setMood('dizzy');
    this.rig.setDizzy(true);
    particles.spawnHitBurst(this.position.clone().add(new THREE.Vector3(0, 1.3, 0)), true);
    audio.playBadDeed();
  }

  triggerAdrenaline(duration: number): void {
    this.adrenalineTimer = Math.max(this.adrenalineTimer, duration);
    this.stamina = 100;
  }

  triggerSmokeBomb(save: SaveManager, audio: AudioManager, particles: ParticleSystem): boolean {
    if (!save.hasBlackMarketItem('smoke_bomb')) return false;
    if (this.smokeBombCooldown > 0) return false;
    if (!save.consumeCharge('smoke_bomb')) return false;
    this.smokeBombCooldown = 25.0;
    audio.playDash();
    for (let i = 0; i < 10; i++) {
      particles.spawnDust(
        this.position
          .clone()
          .add(new THREE.Vector3((Math.random() - 0.5) * 2.5, Math.random() * 1.2, (Math.random() - 0.5) * 2.5))
      );
    }
    particles.spawnFloatingText(this.position, '💨 ระเบิดควันหายตัว!', 'pow');
    return true;
  }

  useHealPotion(save: SaveManager, audio: AudioManager, particles: ParticleSystem): 'healed' | 'full' | 'empty' | 'cooldown' {
    if (this.koTimer > 0) return 'cooldown';
    if (this.healPotionCooldown > 0) return 'cooldown';
    if (!save.hasItem('heal_potion')) return 'empty';
    if (this.hp >= this.maxHp) return 'full';
    if (!save.consumeCharge('heal_potion')) return 'empty';

    this.healPotionCooldown = 2.5;
    this.healHearts(2);
    this.triggerCheer();
    audio.playGoodDeed(3);
    particles.spawnCelebration(this.position);
    particles.spawnFloatingText(this.position, '🍰 ฟื้นพลัง +2 ❤️!', 'good');
    return 'healed';
  }

  triggerStopSign(save: SaveManager, audio: AudioManager): boolean {
    if (!save.hasItem('stop_sign')) return false;
    if (this.stopSignCooldown > 0) return false;
    if (!save.consumeCharge('stop_sign')) return false;
    this.stopSignActiveTimer = 6.0;
    this.stopSignCooldown = 11.0;
    if (this.rig.stopSignProp) this.rig.stopSignProp.visible = true;
    audio.playStopSign();
    return true;
  }

  updateRadarArrow(targetPos: THREE.Vector3 | null, visible: boolean, colorHex = 0x22c55e): void {
    const arrow = this.rig.radarArrow;
    if (!arrow) return;
    if (!visible || !targetPos) {
      arrow.visible = false;
      return;
    }
    arrow.visible = true;
    const dx = targetPos.x - this.position.x;
    const dz = targetPos.z - this.position.z;
    const worldAngle = Math.atan2(dx, dz);
    arrow.position.set(
      this.position.x,
      this.position.y + 3.35 + Math.sin(performance.now() * 0.006) * 0.16,
      this.position.z
    );
    arrow.rotation.y = worldAngle;
    arrow.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mat = (obj as THREE.Mesh).material as THREE.MeshToonMaterial;
        if (mat?.color) mat.color.setHex(colorHex);
        if (mat?.emissive) mat.emissive.setHex(colorHex);
      }
    });
  }

  update(
    dt: number,
    input: InputManager,
    colliders: BoxCollider[],
    ramps: RampZone[],
    worldHalfSize: number,
    save: SaveManager,
    audio: AudioManager,
    particles: ParticleSystem,
    escortSpeedCap?: number,
    petCombatTarget?: THREE.Vector3 | null,
    isDrivingCar = false
  ): void {
    // 10-Second KO Recovery Countdown!
    if (this.koTimer > 0) {
      this.koTimer = Math.max(0, this.koTimer - dt);
      this.velocity.x *= Math.max(0, 1 - dt * 5);
      this.velocity.z *= Math.max(0, 1 - dt * 5);
      this.velocity.y -= 26 * dt;
      this.position.y = Math.max(0, this.position.y + this.velocity.y * dt);
      if (this.position.y === 0) {
        this.velocity.y = 0;
        this.isGrounded = true;
      }
      this.rig.root.position.copy(this.position);
      this.rig.animate(dt, 0, false, 0, true);
      if (this.koTimer === 0) {
        this.hp = this.maxHp;
        this.stamina = 100;
        this.dizzyTimer = 0;
        this.damageInvulnTimer = 3.0;
        this.rig.setDizzy(false);
        this.rig.setMood('cheer');
        this.cheerTimer = 1.5;
        particles.spawnCelebration(this.position);
        particles.spawnFloatingText(this.position, '💖 ฟื้นพลังเต็ม 5 หัวใจ!', 'good');
        audio.playGoodDeed(2);
        this.onRevived?.();
      }
      this.updateCompanionPets(dt, save, particles, null);
      return;
    }

    if (this.damageInvulnTimer > 0) this.damageInvulnTimer = Math.max(0, this.damageInvulnTimer - dt);

    // Gentle passive heart regeneration (+1 heart every 28s out of combat)
    if (this.hp < this.maxHp) {
      this.regenTimer += dt;
      if (this.regenTimer >= 28) {
        this.regenTimer = 0;
        this.hp = Math.min(this.maxHp, this.hp + 1);
        particles.spawnFloatingText(this.position, '+1 ❤️ ฟื้นฟูหัวใจ', 'good');
      }
    } else {
      this.regenTimer = 0;
    }

    // Active Boss Form & Temporary Power-Up Timers
    if (this.activeForm) {
      this.formTimer = Math.max(0, this.formTimer - dt);
      if (this.bossSkillCooldown > 0) this.bossSkillCooldown = Math.max(0, this.bossSkillCooldown - dt);
      if (this.formTimer === 0) this.endHeroForm();
    }
    this.updateBossSkillEffects(dt, save, particles, audio);
    if (this.speedBuffTimer > 0) this.speedBuffTimer = Math.max(0, this.speedBuffTimer - dt);
    if (this.thunderBuffTimer > 0) this.thunderBuffTimer = Math.max(0, this.thunderBuffTimer - dt);
    if (this.shieldBuffTimer > 0) this.shieldBuffTimer = Math.max(0, this.shieldBuffTimer - dt);
    if (this.magnetBuffTimer > 0) this.magnetBuffTimer = Math.max(0, this.magnetBuffTimer - dt);

    this.shieldBubble.visible = this.shieldBuffTimer > 0;
    if (this.shieldBubble.visible) {
      const s = 1 + Math.sin(performance.now() * 0.01) * 0.05;
      this.shieldBubble.scale.setScalar(s);
    }

    if (this.punchCooldown > 0) this.punchCooldown = Math.max(0, this.punchCooldown - dt);
    if (this.comboResetTimer > 0) this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.rampCooldown > 0) this.rampCooldown = Math.max(0, this.rampCooldown - dt);
    if (this.stuntBonusCooldown > 0) this.stuntBonusCooldown = Math.max(0, this.stuntBonusCooldown - dt);
    if (this.stopSignCooldown > 0) this.stopSignCooldown = Math.max(0, this.stopSignCooldown - dt);
    if (this.smokeBombCooldown > 0) this.smokeBombCooldown = Math.max(0, this.smokeBombCooldown - dt);
    if (this.healPotionCooldown > 0) this.healPotionCooldown = Math.max(0, this.healPotionCooldown - dt);
    if (this.adrenalineTimer > 0) this.adrenalineTimer = Math.max(0, this.adrenalineTimer - dt);
    if (this.carHitCooldown > 0) this.carHitCooldown = Math.max(0, this.carHitCooldown - dt);
    if (this.webSlowTimer > 0) this.webSlowTimer = Math.max(0, this.webSlowTimer - dt);
    if (this.stopSignActiveTimer > 0) {
      this.stopSignActiveTimer = Math.max(0, this.stopSignActiveTimer - dt);
      if (this.stopSignActiveTimer === 0 && this.rig.stopSignProp) {
        this.rig.stopSignProp.visible = false;
      }
    }

    if (this.dizzyTimer > 0) {
      this.dizzyTimer = Math.max(0, this.dizzyTimer - dt);
      if (this.dizzyTimer === 0) {
        this.rig.setDizzy(false);
        this.rig.setMood('happy');
      }
    } else if (this.cheerTimer > 0) {
      this.cheerTimer -= dt;
      if (this.cheerTimer <= 0 && !this.activeForm) this.rig.setMood('happy');
    }

    // When driving a GTA vehicle, VehicleManager controls position/velocity directly!
    if (isDrivingCar) {
      if (this.activeBossRig) this.activeBossRig.root.visible = false;
      this.updateCompanionPets(dt, save, particles, petCombatTarget ?? null);
      return;
    } else if (this.activeBossRig) {
      this.activeBossRig.root.visible = true;
    }

    const powerSkill = save.getSkillLevel('power');
    const speedSkillMult = 1 + save.getSkillLevel('speed') * 0.035;
    const thunderMult = this.thunderBuffTimer > 0 ? 1.6 : 1.0;
    const bossFormDef = this.activeForm ? BOSS_FORM_DEFS[this.activeForm] : null;
    const formMult = bossFormDef ? bossFormDef.damageMult : 1.0;

    // Dash active check
    const isDashing = this.dashTimer > 0 || this.bossLungeTimer > 0;
    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      if (!this.dashHitFired) {
        const hasGloves = save.hasItem('hero_gloves');
        const forward = new THREE.Vector3(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
        const hitOrigin = this.position.clone().addScaledVector(forward, 1.55);
        hitOrigin.y += 1.0;
        this.onPunchHitFrame?.({
          hitOrigin,
          radius: bossFormDef || this.thunderBuffTimer > 0 ? 2.8 : 1.85,
          damage: Math.max(1, Math.round(((hasGloves ? 2 : 1) + powerSkill) * formMult * thunderMult)),
          isHeroGlove: hasGloves,
          comboStep: 2,
          isDash: true,
          activeForm: this.activeForm,
        });
        this.dashHitFired = true;
      }
    }

    // Punch hit frame
    let punchProgress = 0;
    if (this.punchTimer > 0) {
      const isFastBoss = this.activeForm === 'phantom' || this.activeForm === 'shark' || this.activeForm === 'snake';
      const totalDur = isFastBoss ? 0.17 : this.comboStep === 3 ? 0.34 : 0.25;
      this.punchTimer = Math.max(0, this.punchTimer - dt);
      punchProgress = 1 - this.punchTimer / totalDur;
      if (!this.punchHitFired && punchProgress >= 0.4) {
        this.punchHitFired = true;
        const hasGloves = save.hasItem('hero_gloves');
        const forward = new THREE.Vector3(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
        const reach = bossFormDef ? 2.3 : hasGloves ? 1.65 : 1.3;
        const hitOrigin = this.position.clone().addScaledVector(forward, reach);
        hitOrigin.y += 1.0;

        let dmg = (hasGloves ? 2 : 1) + powerSkill;
        if (this.comboStep === 3) dmg = Math.round(dmg * 1.65);
        dmg = Math.max(1, Math.round(dmg * formMult * thunderMult));

        const hitRadius = bossFormDef
          ? 2.95
          : this.thunderBuffTimer > 0
            ? 2.45
            : hasGloves
              ? 2.1
              : 1.7;

        this.onPunchHitFrame?.({
          hitOrigin,
          radius: hitRadius,
          damage: dmg,
          isHeroGlove: hasGloves || this.thunderBuffTimer > 0 || bossFormDef !== null,
          comboStep: this.comboStep,
          isDash: false,
          activeForm: this.activeForm,
        });
      }
    }

    const axes = this.dizzyTimer > 0 ? { x: 0, z: 0 } : input.getMoveAxes();
    const hasTurbo = save.hasItem('turbo_sneakers');
    const riding = this.onSkateboard && escortSpeedCap === undefined && this.activeForm === null;
    if (this.rig.skateboard) this.rig.skateboard.visible = riding;

    const isSpeedster = this.activeForm === 'shark' || this.speedBuffTimer > 0;
    const wantsSprint = !riding && input.isSprinting() && (axes.x !== 0 || axes.z !== 0) && (this.stamina > 2 || isSpeedster);

    if (wantsSprint && !isSpeedster) {
      this.stamina = Math.max(0, this.stamina - (hasTurbo ? 20 : 30) * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + (isSpeedster ? 45 : 18) * dt);
    }

    let moveSpeed: number;
    if (riding) {
      // Skateboard is noticeably slower than Cars (20-28), meant for stamina-free cruising & ramp stunts!
      moveSpeed = hasTurbo ? 11.8 : 10.2;
    } else {
      const baseWalk = hasTurbo ? 8.6 : 7.0;
      const baseSprint = hasTurbo ? 13.4 : 10.8;
      moveSpeed = wantsSprint ? baseSprint : baseWalk;
    }

    moveSpeed *= speedSkillMult;
    if (this.adrenalineTimer > 0) moveSpeed *= 1.2;
    if (this.speedBuffTimer > 0) moveSpeed *= 1.4;
    if (this.webSlowTimer > 0) moveSpeed *= 0.42;
    if (bossFormDef) moveSpeed *= bossFormDef.speedMult;

    if (escortSpeedCap !== undefined) {
      moveSpeed = Math.min(moveSpeed, escortSpeedCap);
    }

    const forwardX = -Math.sin(input.cameraYaw);
    const forwardZ = -Math.cos(input.cameraYaw);
    const rightX = Math.cos(input.cameraYaw);
    const rightZ = -Math.sin(input.cameraYaw);

    const moveX = rightX * axes.x - forwardX * axes.z;
    const moveZ = rightZ * axes.x - forwardZ * axes.z;
    const moveLen = Math.hypot(moveX, moveZ);

    if (!isDashing && this.dizzyTimer <= 0) {
      if (moveLen > 0.01) {
        const nx = moveX / moveLen;
        const nz = moveZ / moveLen;
        const accel = riding ? 7.5 : 14;
        this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, nx * moveSpeed, Math.min(1, dt * accel));
        this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, nz * moveSpeed, Math.min(1, dt * accel));

        const targetYaw = Math.atan2(nx, nz);
        this.facingYaw = lerpAngle(this.facingYaw, targetYaw, Math.min(1, dt * (riding ? 10 : 14)));

        if ((wantsSprint || riding || isSpeedster) && this.isGrounded) {
          this.dustTimer -= dt;
          if (this.dustTimer <= 0) {
            this.dustTimer = isSpeedster ? 0.05 : riding ? 0.1 : 0.14;
            particles.spawnDust(this.position);
          }
        }
      } else {
        const decel = riding ? 4.2 : 14;
        this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, 0, Math.min(1, dt * decel));
        this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, 0, Math.min(1, dt * decel));
      }
    } else if (this.dizzyTimer > 0) {
      this.velocity.x *= Math.max(0, 1 - dt * 4);
      this.velocity.z *= Math.max(0, 1 - dt * 4);
    }

    // Stunt Ramp Boost Check!
    if (this.isGrounded && this.rampCooldown <= 0) {
      const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      if (horizSpeed > 6.0) {
        for (const ramp of ramps) {
          const dist = Math.hypot(this.position.x - ramp.position.x, this.position.z - ramp.position.z);
          if (dist < ramp.radius) {
            this.rampCooldown = 1.0;
            this.velocity.y = riding ? 15.2 : 12.8;
            this.velocity.x *= 1.25;
            this.velocity.z *= 1.25;
            this.isGrounded = false;
            this.airFlipAngle = Math.PI * 2;
            audio.playRampBoost();
            particles.spawnHitBurst(this.position.clone().add(new THREE.Vector3(0, 0.5, 0)), false);
            if (this.stuntBonusCooldown <= 0) {
              this.stuntBonusCooldown = 5.5;
              this.onRampStunt?.(this.position.clone());
            }
            break;
          }
        }
      }
    }

    this.velocity.y -= 26 * dt;

    const radius = this.activeForm ? 0.82 : 0.58;
    const nextX = this.position.x + this.velocity.x * dt;
    if (!collidesWithBoxes(nextX, this.position.z, radius, colliders)) this.position.x = nextX;
    else this.velocity.x = 0;

    const nextZ = this.position.z + this.velocity.z * dt;
    if (!collidesWithBoxes(this.position.x, nextZ, radius, colliders)) this.position.z = nextZ;
    else this.velocity.z = 0;

    const limit = worldHalfSize - 1.5;
    this.position.x = Math.max(-limit, Math.min(limit, this.position.x));
    this.position.z = Math.max(-limit, Math.min(limit, this.position.z));

    this.position.y += this.velocity.y * dt;
    if (this.position.y <= 0) {
      this.position.y = 0;
      this.velocity.y = 0;
      this.isGrounded = true;
      this.airFlipAngle = 0;
      this.airJumpsLeft = 0;
    }

    if (this.airFlipAngle > 0) {
      this.airFlipAngle = Math.max(0, this.airFlipAngle - dt * 8.5);
    }

    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.y = this.facingYaw + this.airFlipAngle;

    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.activeBossRig && this.activeForm) {
      this.activeBossRig.root.position.copy(this.position);
      this.activeBossRig.root.rotation.y = this.facingYaw + this.airFlipAngle;
      const special: 'none' | 'charge' | 'spin' | 'lunge' =
        this.bossSpinTimer > 0
          ? 'spin'
          : this.bossLungeTimer > 0 || isDashing
            ? 'lunge'
            : this.punchTimer > 0
              ? 'charge'
              : 'none';
      this.activeBossRig.animate(dt, horizSpeed / 9.5, !this.isGrounded, this.dizzyTimer > 0, special);
    } else {
      this.rig.animate(
        dt,
        horizSpeed / 9.5,
        !this.isGrounded,
        punchProgress,
        this.dizzyTimer > 0,
        this.comboStep,
        riding,
        isDashing
      );
    }

    this.updateCompanionPets(dt, save, particles, petCombatTarget ?? null);
  }

  private updateBossSkillEffects(
    dt: number,
    save: SaveManager,
    particles: ParticleSystem,
    audio: AudioManager
  ): void {
    const basePow = (save.hasItem('hero_gloves') ? 2 : 1) + save.getSkillLevel('power');

    // Continuous Bear Tornado Spin hits!
    if (this.bossSpinTimer > 0) {
      this.bossSpinTimer = Math.max(0, this.bossSpinTimer - dt);
      this.bossSpinTickTimer -= dt;
      if (this.bossSpinTickTimer <= 0) {
        this.bossSpinTickTimer = 0.34;
        const dmg = Math.max(3, Math.round(basePow * 1.35));
        this.onBossSkillHit?.({
          origin: this.position.clone(),
          radius: 4.5,
          damage: dmg,
          label: '🐻 พายุหมุนหมีคลั่ง!',
          launchUp: true,
          stunSec: 0.7,
        });
        particles.spawnDust(this.position);
      }
    }

    // Active Lunge (Snake / Dragon / Shark) continuous hit trail!
    if (this.bossLungeTimer > 0) {
      this.bossLungeTimer = Math.max(0, this.bossLungeTimer - dt);
      this.bossLungeHitTick -= dt;
      if (this.bossLungeHitTick <= 0 && this.activeForm) {
        this.bossLungeHitTick = 0.14;
        const def = BOSS_FORM_DEFS[this.activeForm];
        const dmg = Math.max(4, Math.round(basePow * def.damageMult * 1.25));
        this.onBossSkillHit?.({
          origin: this.position.clone(),
          radius: 3.1,
          damage: dmg,
          label: `${def.icon} ${def.skillName}!`,
          launchUp: true,
          stunSec: 0.8,
        });
        particles.spawnDust(this.position);
      }
    }

    // Player-fired Boss Energy Orbs!
    for (let i = this.bossOrbs.length - 1; i >= 0; i--) {
      const o = this.bossOrbs[i];
      o.life -= dt;
      o.position.addScaledVector(o.velocity, dt);
      o.mesh.position.copy(o.position);
      o.mesh.rotation.y += dt * 8;
      this.onBossSkillHit?.({
        origin: o.position.clone(),
        radius: 1.85,
        damage: o.damage,
        label: o.label,
        launchUp: false,
        stunSec: 0.45,
      });
      if (o.life <= 0) {
        this.scene.remove(o.mesh);
        this.bossOrbs.splice(i, 1);
      }
    }

    // Player-summoned Boss Meteors / Bombs / Missiles!
    for (let i = this.bossMeteors.length - 1; i >= 0; i--) {
      const m = this.bossMeteors[i];
      m.timer -= dt;
      const prog = 1 - Math.max(0, m.timer / m.maxTimer);
      m.ringMesh.scale.setScalar(0.35 + prog * 0.65);
      m.cometMesh.position.y = Math.max(0.5, 16 * (1 - prog * prog));
      m.cometMesh.rotation.x += dt * 7;
      if (m.timer <= 0) {
        particles.spawnHitBurst(new THREE.Vector3(m.position.x, 0.8, m.position.z), true);
        audio.playBossSlam();
        this.onBossSkillHit?.({
          origin: m.position.clone(),
          radius: m.radius,
          damage: m.damage,
          label: m.label,
          launchUp: true,
          stunSec: 0.9,
        });
        this.scene.remove(m.ringMesh);
        this.scene.remove(m.cometMesh);
        this.bossMeteors.splice(i, 1);
      }
    }

    // Expanding Visual Shockwave Rings!
    for (let i = this.bossRings.length - 1; i >= 0; i--) {
      const r = this.bossRings[i];
      r.timer -= dt;
      const prog = 1 - Math.max(0, r.timer / r.maxTimer);
      r.mesh.scale.setScalar(0.4 + prog * r.maxRadius);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - prog) * 0.82);
      if (r.timer <= 0) {
        this.scene.remove(r.mesh);
        this.bossRings.splice(i, 1);
      }
    }
  }

  private updateCompanionPets(
    dt: number,
    save: SaveManager,
    particles: ParticleSystem,
    enemyTarget: THREE.Vector3 | null
  ): void {
    const t = performance.now() * 0.008;
    const fx = Math.sin(this.facingYaw);
    const fz = Math.cos(this.facingYaw);
    const rx = Math.cos(this.facingYaw);
    const rz = -Math.sin(this.facingYaw);

    // 3-Pet Squad V-formation offsets behind the player!
    const slots: [number, number][] = [
      [-1.35, -1.65],
      [1.35, -1.65],
      [0.0, -2.55],
    ];

    // All companion pets START at exactly 1 DMG, upgradeable via expensive 'pet_attack' skill!
    const petDamage = 1 + save.getSkillLevel('pet_attack');

    this.activePets.forEach((pet, idx) => {
      if (pet.attackCooldown > 0) pet.attackCooldown -= dt;
      if (pet.lungeTimer > 0) pet.lungeTimer = Math.max(0, pet.lungeTimer - dt);

      // Active Pet Combat Attack ONLY against Monsters and Bosses (never players, civilians, or thieves)!
      if (enemyTarget && pet.attackCooldown <= 0 && this.position.distanceTo(enemyTarget) < 15.5) {
        pet.attackCooldown = 3.1;
        pet.lungeTimer = 0.42;
        pet.lungeTarget.copy(enemyTarget);
        particles.spawnHitBurst(enemyTarget.clone().add(new THREE.Vector3(0, 1.3, 0)), pet.id === 'mini_dragon');
        this.onPetAttack?.(pet.id, enemyTarget.clone(), petDamage);
      }

      const [sideOff, backOff] = slots[idx % slots.length];
      const followPos = new THREE.Vector3(
        this.position.x + fx * backOff + rx * sideOff,
        0,
        this.position.z + fz * backOff + rz * sideOff
      );

      const desired = pet.lungeTimer > 0 ? pet.lungeTarget : followPos;
      const toDesired = desired.clone().sub(pet.pos).setY(0);
      const dist = toDesired.length();
      if (dist > 0.25) {
        const spd = pet.lungeTimer > 0 ? 22 : Math.max(8.5, dist * 4.5);
        const step = Math.min(dist, spd * dt);
        toDesired.normalize();
        pet.pos.x += toDesired.x * step;
        pet.pos.z += toDesired.z * step;
        pet.yaw = lerpAngle(pet.yaw, Math.atan2(toDesired.x, toDesired.z), Math.min(1, dt * 12));
      }

      const isFlying = pet.id === 'owl' || pet.id === 'mini_dragon';
      const hopY =
        pet.lungeTimer > 0
          ? 0.65
          : isFlying
            ? Math.sin(t + idx) * 0.24
            : dist > 0.4
              ? Math.abs(Math.sin(t * 1.6 + idx)) * 0.24
              : 0;
      pet.mesh.position.set(pet.pos.x, hopY, pet.pos.z);
      pet.mesh.rotation.y = pet.yaw;

      if (isFlying) {
        const wl = pet.mesh.getObjectByName('wing_l');
        const wr = pet.mesh.getObjectByName('wing_r');
        if (wl) wl.rotation.z = Math.sin(t * 2.5 + idx) * 0.55;
        if (wr) wr.rotation.z = -Math.sin(t * 2.5 + idx) * 0.55;
      }
      const pAura = pet.mesh.getObjectByName('pet_aura');
      if (pAura) pAura.rotation.y += dt * 3.2;
    });
  }
}

export function collidesWithBoxes(x: number, z: number, radius: number, boxes: BoxCollider[]): boolean {
  for (const b of boxes) {
    if (x + radius > b.minX && x - radius < b.maxX && z + radius > b.minZ && z - radius < b.maxZ) {
      return true;
    }
  }
  return false;
}

export function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}
