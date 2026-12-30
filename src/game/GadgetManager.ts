import * as THREE from 'three';
import { toonMat } from './ToonMaterials';
import { AudioManager } from './AudioManager';
import { ParticleSystem } from './ParticleSystem';
import { BoxCollider } from './types';
import { collidesWithBoxes } from './PlayerController';

interface WaterBolt {
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  life: number;
  damage: number;
}

interface BananaPeel {
  mesh: THREE.Group;
  position: THREE.Vector3;
  life: number;
}

export interface GadgetHitCallbacks {
  onWaterBoltHit: (pos: THREE.Vector3, damage: number) => boolean;
  onBananaCheck: (pos: THREE.Vector3, radius: number) => boolean;
}

export class GadgetManager {
  private scene: THREE.Scene;
  private bolts: WaterBolt[] = [];
  private peels: BananaPeel[] = [];

  waterCooldown = 0;
  bananaCooldown = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  fireWaterBlaster(
    origin: THREE.Vector3,
    yaw: number,
    damage: number,
    audio: AudioManager,
    particles: ParticleSystem
  ): boolean {
    if (this.waterCooldown > 0) return false;
    this.waterCooldown = 0.36;

    const dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
    const spawnPos = origin.clone().addScaledVector(dir, 1.15);
    spawnPos.y = Math.max(1.1, origin.y + 1.15);

    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 10, 8),
      toonMat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.75 })
    );
    mesh.scale.set(0.85, 0.85, 1.7);
    mesh.position.copy(spawnPos);
    mesh.rotation.y = yaw;
    this.scene.add(mesh);

    this.bolts.push({
      mesh,
      position: spawnPos,
      velocity: dir.multiplyScalar(34),
      life: 1.1,
      damage,
    });

    audio.playDash();
    particles.spawnDust(spawnPos);
    return true;
  }

  dropBananaPeel(pos: THREE.Vector3, audio: AudioManager, particles: ParticleSystem): boolean {
    if (this.bananaCooldown > 0) return false;
    this.bananaCooldown = 3.0;

    // Limit to 5 active banana peels on the road at once
    if (this.peels.length >= 5) {
      const oldest = this.peels.shift()!;
      this.scene.remove(oldest.mesh);
    }

    const g = new THREE.Group();
    const yellowMat = toonMat(0xfacc15, { emissive: 0xeab308, emissiveIntensity: 0.25 });
    const tipMat = toonMat(0x78350f);
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const petal = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.56), yellowMat);
      petal.position.set(Math.sin(ang) * 0.26, 0.12, Math.cos(ang) * 0.26);
      petal.rotation.y = ang;
      petal.rotation.x = 0.28;
      g.add(petal);
    }
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.22, 6), tipMat);
    stem.position.y = 0.26;
    g.add(stem);

    const dropPos = new THREE.Vector3(pos.x, 0.04, pos.z);
    g.position.copy(dropPos);
    this.scene.add(g);

    this.peels.push({
      mesh: g,
      position: dropPos,
      life: 22,
    });

    audio.playPickup();
    particles.spawnFloatingText(dropPos, '🍌 วางเปลือกกล้วย!', 'pow');
    return true;
  }

  update(
    dt: number,
    colliders: BoxCollider[],
    particles: ParticleSystem,
    audio: AudioManager,
    cb: GadgetHitCallbacks
  ): void {
    if (this.waterCooldown > 0) this.waterCooldown = Math.max(0, this.waterCooldown - dt);
    if (this.bananaCooldown > 0) this.bananaCooldown = Math.max(0, this.bananaCooldown - dt);

    // Update Water Blaster Bolts
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      b.position.addScaledVector(b.velocity, dt);
      b.mesh.position.copy(b.position);

      const hitWall = collidesWithBoxes(b.position.x, b.position.z, 0.35, colliders);
      const hitTarget = !hitWall && cb.onWaterBoltHit(b.position, b.damage);

      if (b.life <= 0 || hitWall || hitTarget) {
        if (hitWall || hitTarget) {
          particles.spawnHitBurst(b.position, hitTarget);
        }
        this.scene.remove(b.mesh);
        this.bolts.splice(i, 1);
      }
    }

    // Update Banana Peels
    for (let i = this.peels.length - 1; i >= 0; i--) {
      const p = this.peels[i];
      p.life -= dt;
      p.mesh.rotation.y += dt * 1.4;

      const triggered = cb.onBananaCheck(p.position, 1.45);
      if (triggered) {
        audio.playCarHorn();
        particles.spawnHitBurst(p.position.clone().add(new THREE.Vector3(0, 0.6, 0)), true);
        particles.spawnFloatingText(p.position, '🍌 ลื่นหัวทิ่ม!!', 'pow');
        this.scene.remove(p.mesh);
        this.peels.splice(i, 1);
        continue;
      }

      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.peels.splice(i, 1);
      }
    }
  }
}
