import * as THREE from 'three';
import { createSDCharacter, SDCharacterRig } from './CharacterFactory';
import { BoxCollider } from './types';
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

  wantedTimer = 0;
  wantedLevel = 0; // 0..5 GTA stars!
  wantedForTheft = false;
  mischiefCount = 0;
  private mischiefDecay = 0;
  private fineCooldown = 0;

  speeches: SpeechBubble[] = [];

  onCivilianPunched?: (pos: THREE.Vector3, wantedTriggered: boolean) => void;
  onPoliceCaughtPlayer?: (pos: THREE.Vector3, forTheft: boolean) => void;
  onPoliceEscaped?: (wasTheft: boolean) => void;

  constructor(scene: THREE.Scene, safeSpots: THREE.Vector3[], policeDropZone: THREE.Vector3) {
    // 1. Friendly Chief Police Officer standing at Police Box
    this.chiefPoliceRig = createSDCharacter({ archetype: 'police' });
    this.chiefPoliceRig.root.position.set(policeDropZone.x + 2.6, 0, policeDropZone.z - 1.2);
    this.chiefPoliceRig.root.rotation.y = -0.35;
    scene.add(this.chiefPoliceRig.root);

    // 2. Patrolling Police Officer (who chases player if player keeps punching civilians!)
    this.patrolPoliceRig = createSDCharacter({ archetype: 'police' });
    this.patrolPoliceRig.root.position.copy(this.patrolPos);
    scene.add(this.patrolPoliceRig.root);

    // 3. Spawn 12 lively SD Civilians strolling around the park & town
    for (let i = 0; i < 12; i++) {
      const start = safeSpots[i % safeSpots.length].clone();
      start.x += (Math.random() - 0.5) * 4;
      start.z += (Math.random() - 0.5) * 4;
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
        target: safeSpots[(i + 3) % safeSpots.length].clone(),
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
    this.wantedTimer = Math.max(this.wantedTimer, 14 + this.wantedLevel * 4);
    if (forTheft) this.wantedForTheft = true;

    if (this.patrolPos.distanceTo(playerPos) > 28) {
      const dir = this.patrolPos.clone().sub(playerPos).setY(0);
      if (dir.lengthSq() < 0.01) dir.set(0, 0, -1);
      dir.normalize();
      this.patrolPos.copy(playerPos).addScaledVector(dir, 20);
    }
    audio.playWhistle();
    this.addSpeech('patrol_police', this.patrolPos, shout, 'danger', 3.4);
  }

  clearWanted(): boolean {
    if (this.wantedTimer <= 0) return false;
    const wasTheft = this.wantedForTheft;
    this.wantedTimer = 0;
    this.wantedLevel = 0;
    this.wantedForTheft = false;
    this.mischiefCount = 0;
    this.patrolPoliceRig.setMood('police');
    this.onPoliceEscaped?.(wasTheft);
    return true;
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
        if (this.mischiefCount >= 2 && this.wantedTimer <= 0) {
          this.wantedTimer = 14;
          wantedTriggered = true;
          audio.playWhistle();
          this.addSpeech('patrol_police', this.patrolPos, 'หยุดนะ! ห้ามแกล้งชาวบ้าน!', 'danger', 3.2);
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
    particles?: ParticleSystem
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

    // Update patrolling police officer
    this.updatePatrolPolice(dt, playerPos, colliders, worldHalfSize, audio);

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

  private updatePatrolPolice(
    dt: number,
    playerPos: THREE.Vector3,
    colliders: BoxCollider[],
    worldHalfSize: number,
    audio: AudioManager
  ): void {
    const limit = worldHalfSize - 2.5;
    if (this.wantedTimer > 0) {
      const prevWanted = this.wantedTimer;
      this.wantedTimer = Math.max(0, this.wantedTimer - dt);
      this.patrolPoliceRig.setMood('angry');

      const toPlayer = playerPos.clone().sub(this.patrolPos);
      toPlayer.y = 0;
      const dist = toPlayer.length();

      if (dist > 34) {
        this.wantedTimer = Math.max(0, this.wantedTimer - dt * 2.5);
      }

      if (prevWanted > 0 && this.wantedTimer === 0) {
        const wasTheft = this.wantedForTheft;
        this.wantedLevel = 0;
        this.wantedForTheft = false;
        this.mischiefCount = 0;
        this.patrolPoliceRig.setMood('police');
        this.onPoliceEscaped?.(wasTheft);
        return;
      }

      if (dist < 1.9 && this.fineCooldown <= 0) {
        const wasTheft = this.wantedForTheft;
        this.fineCooldown = 4.0;
        this.wantedTimer = 0;
        this.wantedLevel = 0;
        this.wantedForTheft = false;
        this.mischiefCount = 0;
        this.patrolPoliceRig.setMood('police');
        audio.playWhistle();
        audio.playBadDeed();
        this.addSpeech(
          'patrol_police',
          this.patrolPos,
          wasTheft ? 'จับได้แล้ว! ยึดเงินร้อนคืนพร้อมค่าปรับ!' : 'ปรับแต้มนะ! ทีหลังอย่าก่อกวนเมือง!',
          'danger',
          3.5
        );
        this.onPoliceCaughtPlayer?.(playerPos.clone(), wasTheft);
      } else if (dist > 0.2) {
        toPlayer.normalize();
        const chaseSpeed =
          this.wantedLevel >= 5
            ? 14.2
            : this.wantedLevel === 4
              ? 13.4
              : this.wantedLevel === 3
                ? 12.4
                : this.wantedLevel === 2
                  ? 11.0
                  : 9.4;
        const nx = this.patrolPos.x + toPlayer.x * chaseSpeed * dt;
        const nz = this.patrolPos.z + toPlayer.z * chaseSpeed * dt;
        if (!collidesWithBoxes(nx, this.patrolPos.z, 0.55, colliders)) this.patrolPos.x = nx;
        if (!collidesWithBoxes(this.patrolPos.x, nz, 0.55, colliders)) this.patrolPos.z = nz;
        this.patrolPos.x = Math.max(-limit, Math.min(limit, this.patrolPos.x));
        this.patrolPos.z = Math.max(-limit, Math.min(limit, this.patrolPos.z));
        this.patrolYaw = lerpAngle(this.patrolYaw, Math.atan2(toPlayer.x, toPlayer.z), Math.min(1, dt * 10));
        this.patrolPoliceRig.root.position.copy(this.patrolPos);
        this.patrolPoliceRig.root.rotation.y = this.patrolYaw;
        this.patrolPoliceRig.animate(dt, 1.05, false, 0, false);
      }
    } else {
      // Friendly patrol around the north plaza / police box
      this.patrolPoliceRig.setMood('police');
      const t = performance.now() * 0.00028;
      const target = new THREE.Vector3(Math.cos(t) * 14, 0, -37 + Math.sin(t * 2) * 1.6);
      const dir = target.sub(this.patrolPos);
      dir.y = 0;
      const d = dir.length();
      if (d > 0.4) {
        dir.normalize();
        const spd = Math.min(3.5, d * 2);
        this.patrolPos.x += dir.x * spd * dt;
        this.patrolPos.z += dir.z * spd * dt;
        this.patrolYaw = lerpAngle(this.patrolYaw, Math.atan2(dir.x, dir.z), Math.min(1, dt * 6));
        this.patrolPoliceRig.root.position.copy(this.patrolPos);
        this.patrolPoliceRig.root.rotation.y = this.patrolYaw;
        this.patrolPoliceRig.animate(dt, spd / 7, false, 0, false);
      } else {
        this.patrolPoliceRig.animate(dt, 0, false, 0, false);
      }
    }
  }
}
