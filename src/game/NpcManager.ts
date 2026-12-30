import * as THREE from 'three';
import { createSDCharacter, SDCharacterRig } from './CharacterFactory';
import { BoxCollider, MinimapBlip } from './types';
import { collidesWithBoxes, lerpAngle } from './PlayerController';
import { ParticleSystem } from './ParticleSystem';
import { AudioManager } from './AudioManager';
import { TrafficManager } from './TrafficManager';

export interface SpeechBubble {
  id: string;
  position: THREE.Vector3;
  text: string;
  variant: 'normal' | 'danger' | 'good';
  timer: number;
}

interface CivilianNpc {
  id: string;
  rig: SDCharacterRig;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  velY: number;
  yaw: number;
  target: THREE.Vector3;
  waitTimer: number;
  dizzyTimer: number;
  fleeTimer: number;
  hitCooldown: number;
  homeSpots: THREE.Vector3[];
}

const ANGRY_LINES = [
  'โอ๊ย! ต่อยกันทำไมเนี่ย!',
  'ช่วยด้วย! มีคนแกล้ง!',
  'นิสัยไม่ดีเลยนะ!',
  'เจ็บนะ! จะฟ้องคุณตำรวจ!',
  'เหวอ! ฉันอยู่เฉยๆ นะ!',
];

export class NpcManager {
  civilians: CivilianNpc[] = [];
  chiefPoliceRig: SDCharacterRig;
  patrolPoliceRig: SDCharacterRig;
  patrolPos = new THREE.Vector3(-8, 0, -37);
  patrolYaw = 0;
  private patrolTackleTimer = 0;
  private patrolTackleCd = 0;

  // 2nd Smart Backup Officer (joins at ★2+ from flanking angle, guards South Beach Substation when calm!)
  patrolPoliceRig2: SDCharacterRig;
  patrolPos2 = new THREE.Vector3(31, 0, 72);
  patrolYaw2 = Math.PI;
  private patrol2TackleTimer = 0;
  private patrol2TackleCd = 0;

  wantedTimer = 0;
  wantedLevel = 0; // 0..5 GTA stars!
  maxWantedThisChase = 0;
  wantedForTheft = false;
  mischiefCount = 0;
  private mischiefDecay = 0;
  private fineCooldown = 0;

  speeches: SpeechBubble[] = [];

  onCivilianPunched?: (pos: THREE.Vector3, wantedTriggered: boolean) => void;
  onPoliceCaughtPlayer?: (pos: THREE.Vector3, forTheft: boolean) => void;
  onPoliceEscaped?: (wasTheft: boolean, escapedStars: number, method: 'escape' | 'smoke' | 'spray') => void;

  constructor(scene: THREE.Scene, safeSpots: THREE.Vector3[], policeDropZone: THREE.Vector3) {
    // 1. Friendly Chief Police Officer standing at Police Box
    this.chiefPoliceRig = createSDCharacter({ archetype: 'police' });
    this.chiefPoliceRig.root.position.set(policeDropZone.x + 2.6, 0, policeDropZone.z - 1.2);
    this.chiefPoliceRig.root.rotation.y = -0.35;
    scene.add(this.chiefPoliceRig.root);

    // 2. Patrolling Police Officer #1 (Central) & #2 (Backup / Beach Substation)
    this.patrolPoliceRig = createSDCharacter({ archetype: 'police' });
    this.patrolPoliceRig.root.position.copy(this.patrolPos);
    scene.add(this.patrolPoliceRig.root);

    this.patrolPoliceRig2 = createSDCharacter({ archetype: 'police' });
    this.patrolPoliceRig2.root.position.copy(this.patrolPos2);
    scene.add(this.patrolPoliceRig2.root);

    // 3. Spawn 22 lively SD Civilians spread across Central Town AND all 4 Outer Biomes!
    for (let i = 0; i < 22; i++) {
      const start = safeSpots[i % safeSpots.length].clone();
      start.x += (Math.random() - 0.5) * 6;
      start.z += (Math.random() - 0.5) * 6;
      const rig = createSDCharacter({ archetype: i % 5 === 0 ? 'kid' : 'civilian' });
      rig.root.position.copy(start);
      scene.add(rig.root);

      this.civilians.push({
        id: `civ_${i}`,
        rig,
        position: start,
        velocity: new THREE.Vector3(),
        velY: 0,
        yaw: Math.random() * Math.PI * 2,
        target: safeSpots[(i + 5) % safeSpots.length].clone(),
        waitTimer: Math.random() * 2,
        dizzyTimer: 0,
        fleeTimer: 0,
        hitCooldown: 0,
        homeSpots: safeSpots,
      });
    }
  }

  triggerTheftWanted(playerPos: THREE.Vector3, audio: AudioManager): void {
    this.addWantedHeat(1, playerPos, audio, true, 'เฮ้ย! ห้ามฮุบเงินคนอื่นนะ หยุดเดี๋ยวนี้!');
  }

  addWantedHeat(
    starsAdd: number,
    playerPos: THREE.Vector3,
    audio: AudioManager,
    forTheft = false,
    shout = 'หยุดเดี๋ยวนี้! ห้ามทำลายข้าวของเมือง!'
  ): void {
    this.wantedLevel = Math.min(5, Math.max(1, this.wantedLevel + starsAdd));
    this.maxWantedThisChase = Math.max(this.maxWantedThisChase, this.wantedLevel);
    this.wantedTimer = Math.max(this.wantedTimer, 14 + this.wantedLevel * 4);
    if (forTheft) this.wantedForTheft = true;

    if (this.patrolPos.distanceTo(playerPos) > 26) {
      const dir = this.patrolPos.clone().sub(playerPos).setY(0);
      if (dir.lengthSq() < 0.01) dir.set(0, 0, -1);
      dir.normalize();
      this.patrolPos.copy(playerPos).addScaledVector(dir, 18);
    }
    if (this.wantedLevel >= 2 && this.patrolPos2.distanceTo(playerPos) > 30) {
      const ang = Math.random() * Math.PI * 2;
      this.patrolPos2.set(playerPos.x + Math.cos(ang) * 20, 0, playerPos.z + Math.sin(ang) * 20);
    }
    audio.playWhistle();
    this.addSpeech('patrol_police', this.patrolPos, shout, 'danger', 3.4);
  }

  clearWanted(method: 'escape' | 'smoke' | 'spray' = 'escape'): boolean {
    if (this.wantedTimer <= 0) return false;
    const wasTheft = this.wantedForTheft;
    const stars = Math.max(1, this.maxWantedThisChase || this.wantedLevel);
    this.wantedTimer = 0;
    this.wantedLevel = 0;
    this.maxWantedThisChase = 0;
    this.wantedForTheft = false;
    this.mischiefCount = 0;
    this.patrolPoliceRig.setMood('police');
    this.patrolPoliceRig2.setMood('police');
    this.onPoliceEscaped?.(wasTheft, stars, method);
    return true;
  }

  getPoliceBlips(): MinimapBlip[] {
    if (this.wantedTimer <= 0) return [];
    const blips: MinimapBlip[] = [
      { x: this.patrolPos.x, z: this.patrolPos.z, color: '#3b82f6', radius: 4.8, pulse: true },
    ];
    if (this.wantedLevel >= 2) {
      blips.push({ x: this.patrolPos2.x, z: this.patrolPos2.z, color: '#3b82f6', radius: 4.8, pulse: true });
    }
    return blips;
  }

  setRainUmbrellas(raining: boolean): void {
    for (const civ of this.civilians) {
      if (civ.rig.umbrella) {
        civ.rig.umbrella.visible = raining && civ.dizzyTimer <= 0;
      }
    }
  }

  greetNearbyCivilians(playerPos: THREE.Vector3): number {
    const greetings = [
      'สวัสดีจ้าพี่ฮีโร่! 👋',
      'สู้ๆ นะคนดีของเมือง!',
      'วันนี้อากาศสดใสจัง!',
      'ขอบคุณที่ดูแลเมืองนะ! 💖',
    ];
    let greeted = 0;
    for (const civ of this.civilians) {
      if (civ.dizzyTimer > 0 || civ.fleeTimer > 0) continue;
      if (civ.position.distanceTo(playerPos) < 9.5) {
        civ.rig.setMood('cheer');
        const line = greetings[Math.floor(Math.random() * greetings.length)];
        this.addSpeech(civ.id, civ.position, line, 'good', 2.8);
        greeted += 1;
      }
    }
    return greeted;
  }

  addSpeech(id: string, position: THREE.Vector3, text: string, variant: 'normal' | 'danger' | 'good', duration = 2.6): void {
    const existing = this.speeches.find((s) => s.id === id);
    if (existing) {
      existing.position = position;
      existing.text = text;
      existing.variant = variant;
      existing.timer = duration;
    } else {
      this.speeches.push({ id, position, text, variant, timer: duration });
    }
  }

  handlePlayerPunch(
    hitOrigin: THREE.Vector3,
    radius: number,
    playerPos: THREE.Vector3,
    isHeroGlove: boolean,
    particles: ParticleSystem,
    audio: AudioManager
  ): boolean {
    let hitAny = false;
    for (const civ of this.civilians) {
      if (civ.hitCooldown > 0) continue;
      const dist = Math.hypot(civ.position.x - hitOrigin.x, civ.position.z - hitOrigin.z);
      if (dist <= radius + 0.55) {
        hitAny = true;
        civ.hitCooldown = 0.7;
        civ.dizzyTimer = 1.65;
        civ.fleeTimer = 5.5;
        civ.rig.setMood('dizzy');
        civ.rig.setDizzy(true);

        const push = civ.position.clone().sub(playerPos);
        push.y = 0;
        if (push.lengthSq() < 0.01) push.set(1, 0, 0);
        push.normalize().multiplyScalar(isHeroGlove ? 11.5 : 8.2);
        civ.velocity.copy(push);

        const line = ANGRY_LINES[Math.floor(Math.random() * ANGRY_LINES.length)];
        this.addSpeech(civ.id, civ.position, line, 'danger', 3.0);

        particles.spawnHitBurst(civ.position.clone().add(new THREE.Vector3(0, 1.3, 0)), isHeroGlove);
        particles.spawnFloatingText(civ.position, 'POW!', 'pow');
        audio.playPunchHit(isHeroGlove);
        audio.playBadDeed();

        this.mischiefCount += 1;
        this.mischiefDecay = 18;
        let wantedTriggered = false;
        if (this.mischiefCount >= 2) {
          const wasWanted = this.wantedTimer > 0;
          this.addWantedHeat(1, playerPos, audio, false, 'หยุดนะ! ห้ามแกล้งชาวบ้าน!');
          wantedTriggered = !wasWanted;
        }
        this.onCivilianPunched?.(civ.position.clone(), wantedTriggered);
      }
    }
    return hitAny;
  }

  update(
    dt: number,
    playerPos: THREE.Vector3,
    colliders: BoxCollider[],
    worldHalfSize: number,
    audio: AudioManager,
    traffic?: TrafficManager,
    particles?: ParticleSystem,
    playerVel?: THREE.Vector3,
    nearestPoliceCarDist = Infinity,
    hasChopper = false
  ): void {
    // Decay speech bubbles
    for (let i = this.speeches.length - 1; i >= 0; i--) {
      this.speeches[i].timer -= dt;
      if (this.speeches[i].timer <= 0) {
        this.speeches.splice(i, 1);
      }
    }

    // Chief police gentle idle
    this.chiefPoliceRig.animate(dt, 0, false, 0, false);

    // Mischief decay
    if (this.mischiefDecay > 0) {
      this.mischiefDecay -= dt;
      if (this.mischiefDecay <= 0) this.mischiefCount = 0;
    }
    if (this.fineCooldown > 0) this.fineCooldown -= dt;

    // Update smart patrolling police squad (#1 + #2 backup!)
    this.updatePatrolPolice(
      dt,
      playerPos,
      playerVel ?? new THREE.Vector3(),
      colliders,
      worldHalfSize,
      audio,
      nearestPoliceCarDist,
      hasChopper
    );

    // Update civilians
    const limit = worldHalfSize - 2.5;
    for (const civ of this.civilians) {
      if (civ.hitCooldown > 0) civ.hitCooldown -= dt;

      // Vertical bounce physics (e.g. when launched by a car!)
      if (civ.position.y > 0 || civ.velY > 0) {
        civ.velY -= 24 * dt;
        civ.position.y = Math.max(0, civ.position.y + civ.velY * dt);
        if (civ.position.y === 0) civ.velY = 0;
      }

      // Check cartoon car collision for civilians!
      if (traffic && civ.hitCooldown <= 0 && civ.dizzyTimer <= 0) {
        const bump = traffic.checkCarBump(civ.position, 0.95);
        if (bump) {
          civ.hitCooldown = 1.8;
          civ.dizzyTimer = 1.9;
          civ.velocity.copy(bump).multiplyScalar(14);
          civ.velY = 8.4;
          civ.rig.setMood('dizzy');
          civ.rig.setDizzy(true);
          if (civ.rig.umbrella) civ.rig.umbrella.visible = false;
          this.addSpeech(civ.id, civ.position, 'อุ๊ย! โดนรถชน! ดาวขึ้นเลย!', 'danger', 2.6);
          particles?.spawnHitBurst(civ.position.clone().add(new THREE.Vector3(0, 1.3, 0)), true);
          if (civ.position.distanceTo(playerPos) < 28) {
            audio.playCarHorn();
          }
        }
      }

      if (civ.dizzyTimer > 0) {
        civ.dizzyTimer -= dt;
        const nx = civ.position.x + civ.velocity.x * dt;
        const nz = civ.position.z + civ.velocity.z * dt;
        if (!collidesWithBoxes(nx, civ.position.z, 0.5, colliders)) civ.position.x = nx;
        if (!collidesWithBoxes(civ.position.x, nz, 0.5, colliders)) civ.position.z = nz;
        civ.velocity.multiplyScalar(Math.max(0, 1 - dt * 5.2));
        civ.position.x = Math.max(-limit, Math.min(limit, civ.position.x));
        civ.position.z = Math.max(-limit, Math.min(limit, civ.position.z));
        civ.rig.root.position.copy(civ.position);
        civ.rig.animate(dt, 0, civ.position.y > 0.1, 0, true);
        if (civ.dizzyTimer <= 0) {
          civ.rig.setDizzy(false);
          civ.rig.setMood(civ.fleeTimer > 0 ? 'angry' : 'happy');
        }
        continue;
      }

      let moveSpeed = 2.6;
      let moveDir = new THREE.Vector3();

      if (civ.fleeTimer > 0) {
        civ.fleeTimer -= dt;
        moveSpeed = 6.2;
        moveDir.copy(civ.position).sub(playerPos);
        moveDir.y = 0;
        if (moveDir.lengthSq() < 0.01) moveDir.set(1, 0, 0);
        moveDir.normalize();
        if (civ.fleeTimer <= 0) {
          civ.rig.setMood('happy');
        }
      } else {
        if (civ.waitTimer > 0) {
          civ.waitTimer -= dt;
        } else {
          const toTarget = civ.target.clone().sub(civ.position);
          toTarget.y = 0;
          if (toTarget.length() < 1.5) {
            civ.waitTimer = 1.2 + Math.random() * 2.4;
            const nextSpot = civ.homeSpots[Math.floor(Math.random() * civ.homeSpots.length)];
            civ.target.copy(nextSpot).add(new THREE.Vector3((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 6));
          } else {
            moveDir.copy(toTarget.normalize());
          }
        }
      }

      if (moveDir.lengthSq() > 0.01) {
        const nx = civ.position.x + moveDir.x * moveSpeed * dt;
        const nz = civ.position.z + moveDir.z * moveSpeed * dt;
        let blocked = false;
        if (!collidesWithBoxes(nx, civ.position.z, 0.5, colliders)) {
          civ.position.x = nx;
        } else {
          blocked = true;
        }
        if (!collidesWithBoxes(civ.position.x, nz, 0.5, colliders)) {
          civ.position.z = nz;
        } else {
          blocked = true;
        }
        if (blocked && civ.fleeTimer <= 0) {
          const nextSpot = civ.homeSpots[Math.floor(Math.random() * civ.homeSpots.length)];
          civ.target.copy(nextSpot);
        }
        civ.position.x = Math.max(-limit, Math.min(limit, civ.position.x));
        civ.position.z = Math.max(-limit, Math.min(limit, civ.position.z));
        civ.yaw = lerpAngle(civ.yaw, Math.atan2(moveDir.x, moveDir.z), Math.min(1, dt * 8));
        civ.rig.root.position.copy(civ.position);
        civ.rig.root.rotation.y = civ.yaw;
        civ.rig.animate(dt, moveSpeed / 7, false, 0, false);
      } else {
        civ.rig.root.position.copy(civ.position);
        civ.rig.animate(dt, 0, false, 0, false);
      }
    }
  }

  private stepOfficerSmart(
    pos: THREE.Vector3,
    target: THREE.Vector3,
    speed: number,
    dt: number,
    colliders: BoxCollider[],
    limit: number
  ): number {
    const dir = target.clone().sub(pos).setY(0);
    if (dir.lengthSq() < 0.04) return Math.atan2(0, 1);
    dir.normalize();
    const baseAng = Math.atan2(dir.x, dir.z);

    // Try straight, then ±50°, ±100° detours around buildings so police never get stuck!
    const offsets = [0, 0.85, -0.85, 1.65, -1.65];
    for (const off of offsets) {
      const ang = baseAng + off;
      const nx = pos.x + Math.sin(ang) * speed * dt;
      const nz = pos.z + Math.cos(ang) * speed * dt;
      if (!collidesWithBoxes(nx, nz, 0.55, colliders)) {
        pos.x = Math.max(-limit, Math.min(limit, nx));
        pos.z = Math.max(-limit, Math.min(limit, nz));
        return ang;
      }
    }
    return baseAng;
  }

  private updatePatrolPolice(
    dt: number,
    playerPos: THREE.Vector3,
    playerVel: THREE.Vector3,
    colliders: BoxCollider[],
    worldHalfSize: number,
    audio: AudioManager,
    nearestPoliceCarDist: number,
    hasChopper: boolean
  ): void {
    const limit = worldHalfSize - 2.5;
    if (this.patrolTackleTimer > 0) this.patrolTackleTimer = Math.max(0, this.patrolTackleTimer - dt);
    if (this.patrolTackleCd > 0) this.patrolTackleCd = Math.max(0, this.patrolTackleCd - dt);
    if (this.patrol2TackleTimer > 0) this.patrol2TackleTimer = Math.max(0, this.patrol2TackleTimer - dt);
    if (this.patrol2TackleCd > 0) this.patrol2TackleCd = Math.max(0, this.patrol2TackleCd - dt);

    if (this.wantedTimer > 0) {
      const prevWanted = this.wantedTimer;
      const dist1 = Math.hypot(playerPos.x - this.patrolPos.x, playerPos.z - this.patrolPos.z);
      const dist2 =
        this.wantedLevel >= 2
          ? Math.hypot(playerPos.x - this.patrolPos2.x, playerPos.z - this.patrolPos2.z)
          : Infinity;
      const nearestLawDist = Math.min(dist1, dist2, nearestPoliceCarDist);

      // Smart GTA Wanted Cooldown: timer PAUSES while police are close (<22m) and slows under ★5 Helicopter!
      if (nearestLawDist > 22) {
        const escapeMult = hasChopper ? 0.38 : nearestLawDist > 42 ? 1.85 : 1.0;
        this.wantedTimer = Math.max(0, this.wantedTimer - dt * escapeMult);
      }

      if (prevWanted > 0 && this.wantedTimer === 0) {
        const wasTheft = this.wantedForTheft;
        const stars = Math.max(1, this.maxWantedThisChase || this.wantedLevel);
        this.wantedLevel = 0;
        this.maxWantedThisChase = 0;
        this.wantedForTheft = false;
        this.mischiefCount = 0;
        this.patrolPoliceRig.setMood('police');
        this.patrolPoliceRig2.setMood('police');
        this.onPoliceEscaped?.(wasTheft, stars, 'escape');
        return;
      }

      const catchTrigger = (caughtPos: THREE.Vector3) => {
        const wasTheft = this.wantedForTheft;
        this.fineCooldown = 4.0;
        this.wantedTimer = 0;
        this.wantedLevel = 0;
        this.maxWantedThisChase = 0;
        this.wantedForTheft = false;
        this.mischiefCount = 0;
        this.patrolPoliceRig.setMood('police');
        this.patrolPoliceRig2.setMood('police');
        audio.playWhistle();
        audio.playBadDeed();
        this.addSpeech(
          'patrol_police',
          caughtPos,
          wasTheft ? 'จับได้แล้ว! ยึดเงินร้อนคืนพร้อมค่าปรับ!' : 'จับได้แล้ว! ทีหลังอย่าก่อกวนเมือง!',
          'danger',
          3.5
        );
        this.onPoliceCaughtPlayer?.(playerPos.clone(), wasTheft);
      };

      const baseChase =
        this.wantedLevel >= 5
          ? 14.4
          : this.wantedLevel === 4
            ? 13.6
            : this.wantedLevel === 3
              ? 12.6
              : this.wantedLevel === 2
                ? 11.4
                : 9.8;

      // --- Officer #1: Direct Intercept + Tackle Lunge ---
      this.patrolPoliceRig.setMood('angry');
      if (dist1 < 2.0 && this.fineCooldown <= 0) {
        catchTrigger(this.patrolPos);
        return;
      }
      if (this.wantedLevel >= 2 && dist1 < 8.5 && dist1 > 2.6 && this.patrolTackleCd <= 0) {
        this.patrolTackleTimer = 0.6;
        this.patrolTackleCd = 4.4;
        audio.playDash();
        this.addSpeech('patrol_police', this.patrolPos, 'พุ่งรวบ!! หยุดเดี๋ยวนี้!', 'danger', 1.6);
      }
      // Reposition far-behind officer ahead along escape route if > 56m away
      if (dist1 > 56) {
        const fwd = playerVel.clone().setY(0);
        if (fwd.lengthSq() > 1) fwd.normalize();
        else fwd.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
        this.patrolPos.set(
          Math.max(-limit, Math.min(limit, playerPos.x + fwd.x * 26)),
          0,
          Math.max(-limit, Math.min(limit, playerPos.z + fwd.z * 26))
        );
      }
      const lead1 = playerPos.clone().addScaledVector(playerVel, dist1 < 8 ? 0.15 : 0.42);
      const spd1 = baseChase * (this.patrolTackleTimer > 0 ? 1.45 : 1.0);
      const moveAng1 = this.stepOfficerSmart(this.patrolPos, lead1, spd1, dt, colliders, limit);
      this.patrolYaw = lerpAngle(this.patrolYaw, moveAng1, Math.min(1, dt * 11));
      this.patrolPoliceRig.root.position.copy(this.patrolPos);
      this.patrolPoliceRig.root.rotation.y = this.patrolYaw;
      this.patrolPoliceRig.animate(dt, 1.15, false, 0, false);

      // --- Officer #2: Flanking Intercept Squad (Active at ★2–★5!) ---
      if (this.wantedLevel >= 2) {
        this.patrolPoliceRig2.setMood('angry');
        if (dist2 < 2.0 && this.fineCooldown <= 0) {
          catchTrigger(this.patrolPos2);
          return;
        }
        if (dist2 < 8.5 && dist2 > 2.6 && this.patrol2TackleCd <= 0) {
          this.patrol2TackleTimer = 0.6;
          this.patrol2TackleCd = 4.8;
        }
        if (dist2 > 58) {
          const ang = Math.atan2(playerVel.x, playerVel.z) + 0.9;
          this.patrolPos2.set(
            Math.max(-limit, Math.min(limit, playerPos.x + Math.sin(ang) * 28)),
            0,
            Math.max(-limit, Math.min(limit, playerPos.z + Math.cos(ang) * 28))
          );
        }
        // Flank to cut off the player's side!
        const flank = new THREE.Vector3(-playerVel.z, 0, playerVel.x);
        if (flank.lengthSq() > 0.2) flank.normalize().multiplyScalar(dist2 < 7 ? 0 : 4.5);
        const lead2 = playerPos.clone().addScaledVector(playerVel, 0.55).add(flank);
        const spd2 = baseChase * 1.03 * (this.patrol2TackleTimer > 0 ? 1.45 : 1.0);
        const moveAng2 = this.stepOfficerSmart(this.patrolPos2, lead2, spd2, dt, colliders, limit);
        this.patrolYaw2 = lerpAngle(this.patrolYaw2, moveAng2, Math.min(1, dt * 11));
        this.patrolPoliceRig2.root.position.copy(this.patrolPos2);
        this.patrolPoliceRig2.root.rotation.y = this.patrolYaw2;
        this.patrolPoliceRig2.animate(dt, 1.15, false, 0, false);
      } else {
        this.patrolPoliceRig2.setMood('police');
        this.patrolPoliceRig2.animate(dt, 0, false, 0, false);
      }
    } else {
      // Friendly patrol around Central North Police Box & South Beach Police Substation!
      this.patrolPoliceRig.setMood('police');
      this.patrolPoliceRig2.setMood('police');
      const t = performance.now() * 0.00028;
      const target1 = new THREE.Vector3(Math.cos(t) * 14, 0, -37 + Math.sin(t * 2) * 1.6);
      const d1 = target1.distanceTo(this.patrolPos);
      if (d1 > 0.5) {
        const ang = this.stepOfficerSmart(this.patrolPos, target1, Math.min(3.6, d1 * 2), dt, colliders, limit);
        this.patrolYaw = lerpAngle(this.patrolYaw, ang, Math.min(1, dt * 6));
        this.patrolPoliceRig.root.position.copy(this.patrolPos);
        this.patrolPoliceRig.root.rotation.y = this.patrolYaw;
        this.patrolPoliceRig.animate(dt, 0.5, false, 0, false);
      } else {
        this.patrolPoliceRig.animate(dt, 0, false, 0, false);
      }

      const target2 = new THREE.Vector3(31 + Math.cos(t * 1.1) * 8, 0, 72 + Math.sin(t * 1.7) * 1.5);
      const d2 = target2.distanceTo(this.patrolPos2);
      if (d2 > 0.5) {
        const ang2 = this.stepOfficerSmart(this.patrolPos2, target2, Math.min(3.5, d2 * 2), dt, colliders, limit);
        this.patrolYaw2 = lerpAngle(this.patrolYaw2, ang2, Math.min(1, dt * 6));
        this.patrolPoliceRig2.root.position.copy(this.patrolPos2);
        this.patrolPoliceRig2.root.rotation.y = this.patrolYaw2;
        this.patrolPoliceRig2.animate(dt, 0.5, false, 0, false);
      } else {
        this.patrolPoliceRig2.animate(dt, 0, false, 0, false);
      }
    }
  }
}
