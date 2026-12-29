import * as THREE from 'three';
import { createCompanionPet, createSDCharacter, SDCharacterRig } from './CharacterFactory';
import { InputManager } from './InputManager';
import { BoxCollider, HeroFormId, PetId, RampZone } from './types';
import { SaveManager } from './SaveManager';
import { AudioManager } from './AudioManager';
import { ParticleSystem } from './ParticleSystem';
import { getHeroForm } from './ShopSystem';

export interface PunchHitPayload {
  hitOrigin: THREE.Vector3;
  radius: number;
  damage: number;
  isHeroGlove: boolean;
  comboStep: 1 | 2 | 3;
  isDash: boolean;
  activeForm: HeroFormId | null;
}

export class PlayerController {
  private scene: THREE.Scene;
  rig: SDCharacterRig;
  position = new THREE.Vector3(0, 0, 14);
  velocity = new THREE.Vector3();
  facingYaw = Math.PI;
  stamina = 100;
  isGrounded = true;
  private airJumpsLeft = 0;

  // 4-Form Hero Transformation System!
  feverGauge = 55; // Start half-charged so player can try transforming soon!
  activeForm: HeroFormId | null = null;
  formTimer = 0;
  formMaxDuration = 15;

  // Companion Pet Follower
  private petMesh: THREE.Group | null = null;
  private currentPetId: PetId = 'none';
  private petPos = new THREE.Vector3(1.5, 0, 15.5);
  private petYaw = Math.PI;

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

  // Boss Slam / PvP / Car Knockback
  dizzyTimer = 0;
  carHitCooldown = 0;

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
  onRampStunt?: (pos: THREE.Vector3) => void;
  onTransformChanged?: (form: HeroFormId | null) => void;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.rig = createSDCharacter({ archetype: 'player' });
    this.rig.root.position.copy(this.position);
    scene.add(this.rig.root);
  }

  syncEquipment(save: SaveManager): void {
    const hasGloves = save.hasItem('hero_gloves');
    const hasCape = save.hasItem('hero_cape');
    const hasTurbo = save.hasItem('turbo_sneakers');

    if (this.rig.leftGlove) this.rig.leftGlove.visible = hasGloves;
    if (this.rig.rightGlove) this.rig.rightGlove.visible = hasGloves;
    if (this.rig.cape) this.rig.cape.visible = hasCape;
    if (this.rig.leftTurboShoe) this.rig.leftTurboShoe.visible = hasTurbo;
    if (this.rig.rightTurboShoe) this.rig.rightTurboShoe.visible = hasTurbo;

    this.rig.setHat?.(save.data.equippedHat);
    this.syncPet(save.data.equippedPet);

    if (!save.hasItem('skateboard') && this.onSkateboard) {
      this.onSkateboard = false;
      if (this.rig.skateboard) this.rig.skateboard.visible = false;
    }
  }

  private syncPet(petId: PetId): void {
    if (petId === this.currentPetId) return;
    if (this.petMesh) {
      this.scene.remove(this.petMesh);
      this.petMesh = null;
    }
    this.currentPetId = petId;
    const mesh = createCompanionPet(petId);
    if (mesh) {
      this.petMesh = mesh;
      this.petPos.copy(this.position).add(new THREE.Vector3(1.5, 0, 1.5));
      this.petMesh.position.copy(this.petPos);
      this.scene.add(this.petMesh);
    }
  }

  addFever(baseAmount: number, save: SaveManager): void {
    if (this.activeForm) return;
    const feverLv = save.getSkillLevel('fever');
    const catParkBonus = save.data.townLevel >= 4 ? 1.2 : 1.0;
    const gain = baseAmount * (1 + feverLv * 0.12) * catParkBonus;
    this.feverGauge = Math.min(100, this.feverGauge + gain);
  }

  activateHeroForm(formId: HeroFormId, save: SaveManager, audio: AudioManager, particles: ParticleSystem): boolean {
    if (this.activeForm) return false;
    if (this.feverGauge < 100) return false;

    this.feverGauge = 0;
    this.activeForm = formId;
    this.formMaxDuration = 15 + save.getSkillLevel('fever') * 1.5;
    this.formTimer = this.formMaxDuration;
    this.stamina = 100;
    this.dizzyTimer = 0;
    this.rig.setDizzy(false);
    this.rig.setMood('cheer');
    this.rig.setHeroFormVisual?.(formId);

    const def = getHeroForm(formId);
    particles.spawnCelebration(this.position);
    particles.spawnHitBurst(this.position.clone().add(new THREE.Vector3(0, 1.4, 0)), true);
    particles.spawnFloatingText(this.position, `${def.icon} แปลงร่าง ${def.name}!`, 'pow');
    audio.playGoodDeed(5);
    this.onTransformChanged?.(formId);
    return true;
  }

  private endHeroForm(): void {
    this.activeForm = null;
    this.formTimer = 0;
    this.rig.setHeroFormVisual?.(null);
    this.rig.setMood('happy');
    this.onTransformChanged?.(null);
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
    if (this.dizzyTimer > 0) return;
    if (this.isGrounded) {
      let jumpPower = this.onSkateboard ? 11.4 : 9.8;
      if (this.activeForm === 'hulk') jumpPower = 13.8;
      else if (this.activeForm === 'shadow') jumpPower = 12.6;
      else if (this.activeForm === 'ninja') jumpPower = 11.6;
      else if (this.activeForm === 'quicksilver') jumpPower = 11.2;

      this.velocity.y = jumpPower;
      this.isGrounded = false;
      this.airJumpsLeft = this.activeForm === 'ninja' ? 1 : 0;
      audio.playJump();
      particles.spawnDust(this.position);
    } else if (this.airJumpsLeft > 0) {
      // Ninja Phantom Double Jump!
      this.airJumpsLeft -= 1;
      this.velocity.y = 11.2;
      this.airFlipAngle = Math.PI * 2;
      audio.playRampBoost();
      particles.spawnHitBurst(this.position.clone(), false);
    }
  }

  triggerPunch(audio: AudioManager): boolean {
    if (this.punchCooldown > 0 || this.dizzyTimer > 0) return false;

    if (this.comboResetTimer > 0) {
      this.comboStep = this.comboStep === 1 ? 2 : this.comboStep === 2 ? 3 : 1;
    } else {
      this.comboStep = 1;
    }

    const isNinja = this.activeForm === 'ninja';
    const isHulk = this.activeForm === 'hulk';

    this.comboResetTimer = 0.75;
    this.punchSeq += 1;
    this.punchTimer = isNinja ? 0.16 : this.comboStep === 3 ? 0.34 : 0.25;
    this.punchCooldown = isNinja ? 0.15 : this.comboStep === 3 ? 0.4 : 0.25;
    this.punchHitFired = false;

    const stepBoost = isHulk ? 7.2 : this.comboStep === 3 ? 5.5 : 3.2;
    this.velocity.x += Math.sin(this.facingYaw) * stepBoost;
    this.velocity.z += Math.cos(this.facingYaw) * stepBoost;

    audio.playPunchSwing(this.comboStep);
    return true;
  }

  triggerDash(audio: AudioManager, particles: ParticleSystem): boolean {
    const isSpeedster = this.activeForm === 'quicksilver';
    const staminaCost = isSpeedster ? 0 : 20;
    if (this.dashCooldown > 0 || this.dizzyTimer > 0 || this.stamina < staminaCost) return false;

    this.stamina = Math.max(0, this.stamina - staminaCost);
    this.dashTimer = isSpeedster ? 0.22 : 0.26;
    this.dashCooldown = isSpeedster ? 0.28 : 0.85;
    this.dashHitFired = false;

    const dashSpd = isSpeedster ? 34 : this.activeForm === 'hulk' ? 25 : 22;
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
    particles: ParticleSystem,
    audio: AudioManager
  ): void {
    if (this.activeForm === 'hulk') {
      particles.spawnFloatingText(this.position, '💚 SUPER ARMOR! ต่อยไม่เข้า!', 'good');
      return;
    }
    this.dizzyTimer = Math.max(this.dizzyTimer, comboStep === 3 ? 2.1 : 1.35);
    const dir = this.position.clone().sub(fromPos).setY(0);
    if (dir.lengthSq() < 0.01) dir.set(1, 0, 0);
    dir.normalize();
    const force = comboStep === 3 ? 15 : 10;
    this.velocity.x = dir.x * force;
    this.velocity.z = dir.z * force;
    this.velocity.y = comboStep === 3 ? 10.5 : 5.8;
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
    if (this.carHitCooldown > 0 || this.position.y > 1.55) return false;
    this.carHitCooldown = 2.2;

    if (this.activeForm === 'hulk') {
      particles.spawnHitBurst(this.position.clone().add(new THREE.Vector3(0, 1.2, 0)), false);
      particles.spawnFloatingText(this.position, '💚 เมก้าสแมชชนรถไม่สะทกสะท้าน!', 'good');
      audio.playCarHorn();
      return false;
    }

    this.dizzyTimer = Math.max(this.dizzyTimer, 1.25);
    this.stamina = Math.max(0, this.stamina - 35);
    this.velocity.x = knockDir.x * 15.5;
    this.velocity.z = knockDir.z * 15.5;
    this.velocity.y = 10.2;
    this.isGrounded = false;
    this.airFlipAngle = Math.PI * 2;
    this.rig.setMood('dizzy');
    this.rig.setDizzy(true);
    particles.spawnHitBurst(this.position.clone().add(new THREE.Vector3(0, 1.3, 0)), true);
    audio.playCarHorn();
    return true;
  }

  applyBossKnockback(fromPos: THREE.Vector3, particles: ParticleSystem, audio: AudioManager): void {
    // Mega Smash (Hulk) has SUPER ARMOR — immune to boss knockback!
    if (this.activeForm === 'hulk') {
      particles.spawnFloatingText(this.position, '💚 SUPER ARMOR! ไม่สะทกสะท้าน!', 'good');
      return;
    }
    if (this.dizzyTimer > 0) return;
    this.dizzyTimer = 0.85;
    this.stamina = Math.max(0, this.stamina - 18);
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
    particles.spawnFloatingText(this.position, 'อุ๊ย! โดนคลื่นกระแทก!', 'bad');
    audio.playBadDeed();
  }

  triggerAdrenaline(duration: number): void {
    this.adrenalineTimer = Math.max(this.adrenalineTimer, duration);
    this.stamina = 100;
  }

  triggerSmokeBomb(save: SaveManager, audio: AudioManager, particles: ParticleSystem): boolean {
    if (!save.hasBlackMarketItem('smoke_bomb')) return false;
    if (this.smokeBombCooldown > 0) return false;
    this.smokeBombCooldown = 20.0;
    audio.playDash();
    for (let i = 0; i < 10; i++) {
      particles.spawnDust(this.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.5, Math.random() * 1.2, (Math.random() - 0.5) * 2.5)));
    }
    particles.spawnFloatingText(this.position, '💨 ระเบิดควันหายตัว!', 'pow');
    return true;
  }

  triggerStopSign(save: SaveManager, audio: AudioManager): boolean {
    if (!save.hasItem('stop_sign')) return false;
    if (this.stopSignCooldown > 0) return false;
    this.stopSignActiveTimer = 7.0;
    this.stopSignCooldown = 10.0;
    if (this.rig.stopSignProp) this.rig.stopSignProp.visible = true;
    audio.playStopSign();
    return true;
  }

  updateRadarArrow(targetPos: THREE.Vector3 | null, hasRadar: boolean): void {
    if (!this.rig.radarArrow) return;
    if (!hasRadar || !targetPos) {
      this.rig.radarArrow.visible = false;
      return;
    }
    this.rig.radarArrow.visible = true;
    const dx = targetPos.x - this.position.x;
    const dz = targetPos.z - this.position.z;
    const worldAngle = Math.atan2(dx, dz);
    this.rig.radarArrow.rotation.y = worldAngle - this.facingYaw;
    this.rig.radarArrow.position.y = 3.15 + Math.sin(performance.now() * 0.006) * 0.14;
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
    escortSpeedCap?: number
  ): void {
    // Active Hero Form Timer
    if (this.activeForm) {
      this.formTimer = Math.max(0, this.formTimer - dt);
      if (this.formTimer === 0) {
        this.endHeroForm();
      }
    }

    if (this.punchCooldown > 0) this.punchCooldown = Math.max(0, this.punchCooldown - dt);
    if (this.comboResetTimer > 0) this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.rampCooldown > 0) this.rampCooldown = Math.max(0, this.rampCooldown - dt);
    if (this.stuntBonusCooldown > 0) this.stuntBonusCooldown = Math.max(0, this.stuntBonusCooldown - dt);
    if (this.stopSignCooldown > 0) this.stopSignCooldown = Math.max(0, this.stopSignCooldown - dt);
    if (this.smokeBombCooldown > 0) this.smokeBombCooldown = Math.max(0, this.smokeBombCooldown - dt);
    if (this.adrenalineTimer > 0) this.adrenalineTimer = Math.max(0, this.adrenalineTimer - dt);
    if (this.carHitCooldown > 0) this.carHitCooldown = Math.max(0, this.carHitCooldown - dt);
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

    const powerSkill = save.getSkillLevel('power');
    const speedSkillMult = 1 + save.getSkillLevel('speed') * 0.05;

    // Dash active check
    const isDashing = this.dashTimer > 0;
    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      if (!this.dashHitFired) {
        const hasGloves = save.hasItem('hero_gloves');
        const forward = new THREE.Vector3(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
        const hitOrigin = this.position.clone().addScaledVector(forward, 1.45);
        hitOrigin.y += 1.0;
        const formMult = this.activeForm === 'hulk' ? 3 : this.activeForm === 'ninja' ? 2 : 1;
        this.onPunchHitFrame?.({
          hitOrigin,
          radius: this.activeForm === 'hulk' ? 3.2 : 1.95,
          damage: ((hasGloves ? 3 : 2) + powerSkill) * formMult,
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
      const totalDur = this.activeForm === 'ninja' ? 0.16 : this.comboStep === 3 ? 0.34 : 0.25;
      this.punchTimer = Math.max(0, this.punchTimer - dt);
      punchProgress = 1 - this.punchTimer / totalDur;
      if (!this.punchHitFired && punchProgress >= 0.4) {
        this.punchHitFired = true;
        const hasGloves = save.hasItem('hero_gloves');
        const forward = new THREE.Vector3(Math.sin(this.facingYaw), 0, Math.cos(this.facingYaw));
        const reach = this.activeForm === 'hulk' ? 2.1 : hasGloves ? 1.65 : 1.3;
        const hitOrigin = this.position.clone().addScaledVector(forward, reach);
        hitOrigin.y += 1.0;

        let dmg = (hasGloves ? 2 : 1) + powerSkill;
        if (this.comboStep === 3) dmg *= 2;
        if (this.activeForm === 'hulk') dmg = Math.round(dmg * 3);
        else if (this.activeForm === 'shadow') dmg = Math.round(dmg * 2.8);
        else if (this.activeForm === 'ninja') dmg = Math.round(dmg * 2);

        const hitRadius =
          this.activeForm === 'hulk' ? 3.4 : this.activeForm === 'shadow' ? 2.75 : hasGloves ? 2.25 : 1.75;

        this.onPunchHitFrame?.({
          hitOrigin,
          radius: hitRadius,
          damage: dmg,
          isHeroGlove: hasGloves,
          comboStep: this.comboStep,
          isDash: false,
          activeForm: this.activeForm,
        });
      }
    }

    const axes = this.dizzyTimer > 0 ? { x: 0, z: 0 } : input.getMoveAxes();
    const hasTurbo = save.hasItem('turbo_sneakers');
    const riding = this.onSkateboard && escortSpeedCap === undefined && this.activeForm !== 'hulk';
    if (this.rig.skateboard) this.rig.skateboard.visible = riding;

    const isSpeedster = this.activeForm === 'quicksilver';
    const wantsSprint = !riding && input.isSprinting() && (axes.x !== 0 || axes.z !== 0) && (this.stamina > 2 || isSpeedster);

    if (wantsSprint && !isSpeedster) {
      this.stamina = Math.max(0, this.stamina - (hasTurbo ? 16 : 26) * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + (isSpeedster ? 60 : 25) * dt);
    }

    let moveSpeed: number;
    if (riding) {
      moveSpeed = hasTurbo ? 17.5 : 14.4;
    } else {
      const baseWalk = hasTurbo ? 9.6 : 7.6;
      const baseSprint = hasTurbo ? 15.8 : 11.8;
      moveSpeed = wantsSprint ? baseSprint : baseWalk;
    }

    moveSpeed *= speedSkillMult;
    if (this.adrenalineTimer > 0) moveSpeed *= 1.28;
    if (isSpeedster) moveSpeed *= 2.05;
    else if (this.activeForm === 'shadow') moveSpeed *= 1.6;
    else if (this.activeForm === 'ninja') moveSpeed *= 1.35;
    else if (this.activeForm === 'gravity') moveSpeed *= 1.2;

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

    // Horizontal collision
    const radius = this.activeForm === 'hulk' ? 0.75 : 0.58;
    const nextX = this.position.x + this.velocity.x * dt;
    if (!collidesWithBoxes(nextX, this.position.z, radius, colliders)) {
      this.position.x = nextX;
    } else {
      this.velocity.x = 0;
    }

    const nextZ = this.position.z + this.velocity.z * dt;
    if (!collidesWithBoxes(this.position.x, nextZ, radius, colliders)) {
      this.position.z = nextZ;
    } else {
      this.velocity.z = 0;
    }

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

    // Update Companion Pet Follower!
    this.updateCompanionPet(dt);
  }

  private updateCompanionPet(dt: number): void {
    if (!this.petMesh) return;
    const offset = new THREE.Vector3(-Math.sin(this.facingYaw) * 1.65 + Math.cos(this.facingYaw) * 1.0, 0, -Math.cos(this.facingYaw) * 1.65 - Math.sin(this.facingYaw) * 1.0);
    const desired = this.position.clone().add(offset);
    const toDesired = desired.sub(this.petPos).setY(0);
    const dist = toDesired.length();
    if (dist > 0.25) {
      const step = Math.min(dist, Math.max(8, dist * 4.5) * dt);
      toDesired.normalize();
      this.petPos.x += toDesired.x * step;
      this.petPos.z += toDesired.z * step;
      this.petYaw = lerpAngle(this.petYaw, Math.atan2(toDesired.x, toDesired.z), Math.min(1, dt * 10));
    }

    const t = performance.now() * 0.008;
    const isFlying = this.currentPetId === 'owl' || this.currentPetId === 'mini_dragon';
    const hopY = isFlying ? Math.sin(t) * 0.22 : dist > 0.4 ? Math.abs(Math.sin(t * 1.6)) * 0.22 : 0;
    this.petMesh.position.set(this.petPos.x, hopY, this.petPos.z);
    this.petMesh.rotation.y = this.petYaw;

    if (isFlying) {
      const wl = this.petMesh.getObjectByName('wing_l');
      const wr = this.petMesh.getObjectByName('wing_r');
      if (wl) wl.rotation.z = Math.sin(t * 2.5) * 0.55;
      if (wr) wr.rotation.z = -Math.sin(t * 2.5) * 0.55;
    }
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
