import * as THREE from 'three';
import { toonMat } from './ToonMaterials';
import { MinimapBlip, WorldLabel } from './types';
import { AudioManager } from './AudioManager';
import { ParticleSystem } from './ParticleSystem';
import { SaveManager } from './SaveManager';

export interface RaceFinishInfo {
  elapsed: number;
  medal: 'gold' | 'silver' | 'bronze';
  reward: number;
  isNewRecord: boolean;
}

export class RaceManager {
  readonly startPos = new THREE.Vector3(0, 0, 19.5);
  private startGate: THREE.Group;
  private activeRingMesh: THREE.Group;
  private activeRingBeacon: THREE.Mesh;

  active = false;
  elapsed = 0;
  currentIndex = 0;

  // 12-ring scenic speed loop around the sidewalks & plazas!
  readonly checkpoints: THREE.Vector3[] = [
    new THREE.Vector3(14, 1.5, 20),
    new THREE.Vector3(24, 1.5, 24),
    new THREE.Vector3(36, 1.5, 14),
    new THREE.Vector3(36, 1.5, -10),
    new THREE.Vector3(24, 1.5, -24),
    new THREE.Vector3(10, 1.5, -36),
    new THREE.Vector3(-12, 1.5, -36),
    new THREE.Vector3(-24, 1.5, -24),
    new THREE.Vector3(-36, 1.5, -10),
    new THREE.Vector3(-36, 1.5, 14),
    new THREE.Vector3(-20, 1.5, 22),
    new THREE.Vector3(0, 1.5, 19.5),
  ];

  onRaceFinished?: (info: RaceFinishInfo) => void;

  constructor(scene: THREE.Scene) {
    // --- Start Gate Arch ---
    this.startGate = new THREE.Group();
    const pillarMat = toonMat(0xf59e0b);
    const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 4.2, 10), pillarMat);
    pL.position.set(-2.3, 2.1, 0);
    pL.castShadow = true;
    const pR = pL.clone();
    pR.position.x = 2.3;
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.9, 0.35),
      toonMat(0x0ea5e9, { emissive: 0x0284c7, emissiveIntensity: 0.3 })
    );
    banner.position.y = 4.3;
    banner.castShadow = true;
    const ringFloor = new THREE.Mesh(
      new THREE.RingGeometry(1.7, 2.25, 26),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    );
    ringFloor.rotation.x = -Math.PI / 2;
    ringFloor.position.y = 0.19;
    this.startGate.add(pL, pR, banner, ringFloor);
    this.startGate.position.copy(this.startPos);
    scene.add(this.startGate);

    // --- Active Glowing Checkpoint Ring ---
    this.activeRingMesh = new THREE.Group();
    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.24, 12, 28),
      toonMat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.75 })
    );
    const inner = new THREE.Mesh(
      new THREE.TorusGeometry(1.9, 0.08, 8, 24),
      toonMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.75 })
    );
    this.activeRingMesh.add(torus, inner);

    this.activeRingBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.8, 12, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.activeRingBeacon.position.y = 6;
    this.activeRingMesh.add(this.activeRingBeacon);
    this.activeRingMesh.visible = false;
    scene.add(this.activeRingMesh);
  }

  startRace(audio: AudioManager): void {
    this.active = true;
    this.elapsed = 0;
    this.currentIndex = 0;
    this.placeRingAt(0);
    this.activeRingMesh.visible = true;
    audio.playAlert();
  }

  cancelRace(): void {
    this.active = false;
    this.activeRingMesh.visible = false;
  }

  private placeRingAt(index: number): void {
    const pt = this.checkpoints[index];
    this.activeRingMesh.position.copy(pt);
    const nextPt = this.checkpoints[(index + 1) % this.checkpoints.length];
    const dir = nextPt.clone().sub(pt);
    this.activeRingMesh.rotation.y = Math.atan2(dir.x, dir.z);
  }

  getCurrentTarget(): THREE.Vector3 | null {
    if (!this.active) return null;
    return this.checkpoints[this.currentIndex];
  }

  update(
    dt: number,
    playerPos: THREE.Vector3,
    save: SaveManager,
    audio: AudioManager,
    particles: ParticleSystem
  ): void {
    if (!this.active) return;
    this.elapsed += dt;
    const t = performance.now() * 0.005;
    this.activeRingMesh.children[0].rotation.z = t;
    this.activeRingMesh.children[1].rotation.z = -t * 1.4;

    const target = this.checkpoints[this.currentIndex];
    const dist = Math.hypot(playerPos.x - target.x, playerPos.z - target.z);
    if (dist < 3.1) {
      particles.spawnHitBurst(target, false);
      audio.playPickup();
      this.currentIndex += 1;

      if (this.currentIndex >= this.checkpoints.length) {
        // Finished all 12 rings!
        this.active = false;
        this.activeRingMesh.visible = false;
        const medal: 'gold' | 'silver' | 'bronze' =
          this.elapsed < 28 ? 'gold' : this.elapsed < 40 ? 'silver' : 'bronze';
        const baseReward = medal === 'gold' ? 260 : medal === 'silver' ? 160 : 90;
        const reward = save.addGoodness(baseReward, 1, true);
        const isNewRecord = save.data.bestRaceTime === null || this.elapsed < save.data.bestRaceTime;
        if (isNewRecord) {
          save.data.bestRaceTime = Number(this.elapsed.toFixed(2));
          save.save();
        }
        particles.spawnCelebration(playerPos);
        audio.playGoodDeed(5);
        this.onRaceFinished?.({ elapsed: this.elapsed, medal, reward, isNewRecord });
      } else {
        this.placeRingAt(this.currentIndex);
      }
    }
  }

  getMinimapBlips(): MinimapBlip[] {
    if (this.active) {
      const t = this.checkpoints[this.currentIndex];
      return [{ x: t.x, z: t.z, color: '#0ea5e9', radius: 6.5, pulse: true }];
    }
    return [{ x: this.startPos.x, z: this.startPos.z, color: '#0ea5e9', radius: 4.5 }];
  }

  getWorldLabels(): WorldLabel[] {
    if (this.active) {
      const t = this.checkpoints[this.currentIndex];
      return [
        {
          id: 'lbl_race_ring',
          position: t.clone().add(new THREE.Vector3(0, 2.8, 0)),
          text: `🏁 ห่วงที่ ${this.currentIndex + 1}/${this.checkpoints.length}`,
          className: 'mission-cross',
        },
      ];
    }
    return [
      {
        id: 'lbl_race_start',
        position: this.startPos.clone().add(new THREE.Vector3(0, 5.2, 0)),
        text: '🏁 แข่งวิ่ง/สเก็ตลอดห่วง',
        className: 'mission-cross',
      },
    ];
  }
}
