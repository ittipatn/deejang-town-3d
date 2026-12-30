import * as THREE from 'three';
import { createCartoonCar } from './TrafficManager';
import { InputManager } from './InputManager';
import { BoxCollider, MinimapBlip, RampZone, WorldLabel } from './types';
import { collidesWithBoxes, lerpAngle, PlayerController } from './PlayerController';
import { AudioManager } from './AudioManager';
import { ParticleSystem } from './ParticleSystem';
import { SaveManager } from './SaveManager';

interface PoliceChaseCar {
  mesh: THREE.Group;
  position: THREE.Vector3;
  yaw: number;
  speed: number;
  slipTimer: number;
  bumpCooldown: number;
}

export interface TaxiMission {
  destName: string;
  destPos: THREE.Vector3;
  goalRing: THREE.Mesh;
  timer: number;
}

const TAXI_DESTINATIONS: { name: string; pos: THREE.Vector3 }[] = [
  { name: '🏖️ หาดทรายดีจัง', pos: new THREE.Vector3(0, 0, 82) },
  { name: '🏯 ศาลเจ้าซากุระ', pos: new THREE.Vector3(0, 0, -82) },
  { name: '🏀 สนามกีฬา & สเก็ตพาร์ค', pos: new THREE.Vector3(82, 0, 0) },
  { name: '🌲 ป่าสนแคมป์ไฟ', pos: new THREE.Vector3(-82, 0, 0) },
  { name: '👮 ป้อมตำรวจกลางเมือง', pos: new THREE.Vector3(0, 0, -37) },
  { name: '🏪 ร้าน Hero Shop', pos: new THREE.Vector3(37, 0, 0) },
];

const REPAINT_COLORS = [0x38bdf8, 0xf43f5e, 0xfacc15, 0x22c55e, 0xa855f7, 0xf97316, 0xec4899, 0xffffff];

export class VehicleManager {
  private scene: THREE.Scene;

  // Player-Driven Car
  isDriving = false;
  carMesh: THREE.Group | null = null;
  carPos = new THREE.Vector3();
  carYaw = 0;
  carSpeed = 0;
  carVelY = 0;
  carColor = 0x38bdf8;
  isStolenCar = false;
  private rampCooldown = 0;
  private dustTimer = 0;

  // GTA Police Siren Chase Cars (Spawn at Wanted ★3–★5!)
  policeCars: PoliceChaseCar[] = [];
  private sirenTimer = 0;

  // GTA Taxi Side-Job
  taxiMission: TaxiMission | null = null;

  onTaxiCompleted?: (destName: string) => void;
  onPoliceCarCaughtPlayer?: (pos: THREE.Vector3) => void;
  onVehicleRampStunt?: (pos: THREE.Vector3) => void;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  enterCar(pos: THREE.Vector3, yaw: number, color: number, isStolen: boolean, player: PlayerController, audio: AudioManager): void {
    this.exitCar(player, false);
    this.isDriving = true;
    this.isStolenCar = isStolen;
    this.carColor = color;
    this.carPos.set(pos.x, 0.16, pos.z);
    this.carYaw = yaw;
    this.carSpeed = 0;
    this.carVelY = 0;

    this.carMesh = createCartoonCar(color, false);
    this.carMesh.position.copy(this.carPos);
    this.carMesh.rotation.y = yaw;
    this.scene.add(this.carMesh);

    player.rig.root.visible = false;
    player.onSkateboard = false;
    player.position.copy(this.carPos);
    audio.playCarHorn();
  }

  exitCar(player: PlayerController, keepParked = true): void {
    if (!this.isDriving) return;
    this.isDriving = false;
    if (this.carMesh) {
      this.scene.remove(this.carMesh);
      this.carMesh = null;
    }
    this.cancelTaxi();
    player.rig.root.visible = true;
    if (keepParked) {
      const sideX = Math.cos(this.carYaw) * 2.2;
      const sideZ = -Math.sin(this.carYaw) * 2.2;
      player.position.set(this.carPos.x + sideX, 0, this.carPos.z + sideZ);
      player.velocity.set(0, 0, 0);
    }
  }

  repaintCar(particles: ParticleSystem, audio: AudioManager): void {
    if (!this.isDriving || !this.carMesh) return;
    const nextColor = REPAINT_COLORS[Math.floor(Math.random() * REPAINT_COLORS.length)];
    this.carColor = nextColor;
    this.isStolenCar = false;
    this.scene.remove(this.carMesh);
    this.carMesh = createCartoonCar(nextColor, false);
    this.carMesh.position.copy(this.carPos);
    this.carMesh.rotation.y = this.carYaw;
    this.scene.add(this.carMesh);
    particles.spawnCelebration(this.carPos);
    audio.playBuy();
  }

  startTaxiJob(audio: AudioManager): string | null {
    if (!this.isDriving || this.taxiMission) return null;
    const far = TAXI_DESTINATIONS.filter((d) => d.pos.distanceTo(this.carPos) > 42);
    const pick = (far.length > 0 ? far : TAXI_DESTINATIONS)[
      Math.floor(Math.random() * (far.length > 0 ? far.length : TAXI_DESTINATIONS.length))
    ];
    const goalRing = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.6, 28),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.set(pick.pos.x, 0.22, pick.pos.z);
    this.scene.add(goalRing);

    this.taxiMission = {
      destName: pick.name,
      destPos: pick.pos.clone(),
      goalRing,
      timer: 45,
    };
    audio.playPickup();
    return pick.name;
  }

  cancelTaxi(): void {
    if (!this.taxiMission) return;
    this.scene.remove(this.taxiMission.goalRing);
    this.taxiMission = null;
  }

  slipPoliceCarNear(pos: THREE.Vector3, radius: number): boolean {
    for (const pc of this.policeCars) {
      if (pc.slipTimer <= 0 && pc.position.distanceTo(pos) < radius + 1.8) {
        pc.slipTimer = 2.6;
        return true;
      }
    }
    return false;
  }

  update(
    dt: number,
    input: InputManager,
    player: PlayerController,
    colliders: BoxCollider[],
    ramps: RampZone[],
    worldHalfSize: number,
    wantedLevel: number,
    wantedTimer: number,
    save: SaveManager,
    audio: AudioManager,
    particles: ParticleSystem
  ): void {
    if (this.rampCooldown > 0) this.rampCooldown = Math.max(0, this.rampCooldown - dt);

    // 1. Update Player-Driven Car!
    if (this.isDriving && this.carMesh) {
      if (player.isKnockedOut()) {
        this.exitCar(player, true);
      } else {
        const axes = input.getMoveAxes();
        const accelInput = -axes.z; // W = +1 forward, S = -1 reverse
        const steerInput = -axes.x; // A = left (+yaw), D = right (-yaw)
        const nitro = input.isSprinting() && player.stamina > 3;

        if (nitro && Math.abs(accelInput) > 0.1) {
          player.stamina = Math.max(0, player.stamina - 22 * dt);
        } else {
          player.stamina = Math.min(100, player.stamina + 20 * dt);
        }

        const speedSkill = 1 + save.getSkillLevel('speed') * 0.04;
        const maxFwd = (nitro ? 30 : 22) * speedSkill;
        const maxRev = -11;

        if (accelInput > 0.05) {
          this.carSpeed = Math.min(maxFwd, this.carSpeed + (nitro ? 34 : 24) * dt);
        } else if (accelInput < -0.05) {
          this.carSpeed = Math.max(maxRev, this.carSpeed - 26 * dt);
        } else {
          this.carSpeed *= Math.max(0, 1 - dt * 3.8);
        }

        if (Math.abs(this.carSpeed) > 0.8) {
          const turnSign = this.carSpeed >= 0 ? 1 : -1;
          this.carYaw += steerInput * turnSign * 2.55 * dt;
        }

        const vx = Math.sin(this.carYaw) * this.carSpeed;
        const vz = Math.cos(this.carYaw) * this.carSpeed;
        const nextX = this.carPos.x + vx * dt;
        const nextZ = this.carPos.z + vz * dt;

        const r = 1.45;
        if (!collidesWithBoxes(nextX, this.carPos.z, r, colliders)) this.carPos.x = nextX;
        else this.carSpeed *= -0.35;
        if (!collidesWithBoxes(this.carPos.x, nextZ, r, colliders)) this.carPos.z = nextZ;
        else this.carSpeed *= -0.35;

        const limit = worldHalfSize - 2.6;
        this.carPos.x = Math.max(-limit, Math.min(limit, this.carPos.x));
        this.carPos.z = Math.max(-limit, Math.min(limit, this.carPos.z));

        // Stunt Ramp Insane Jump in Car!
        if (this.carPos.y <= 0.22 && this.rampCooldown <= 0 && Math.abs(this.carSpeed) > 12) {
          for (const ramp of ramps) {
            if (Math.hypot(this.carPos.x - ramp.position.x, this.carPos.z - ramp.position.z) < ramp.radius + 0.8) {
              this.rampCooldown = 1.4;
              this.carVelY = 14.2;
              audio.playRampBoost();
              particles.spawnHitBurst(this.carPos.clone(), true);
              this.onVehicleRampStunt?.(this.carPos.clone());
              break;
            }
          }
        }

        this.carVelY -= 26 * dt;
        this.carPos.y = Math.max(0.16, this.carPos.y + this.carVelY * dt);
        if (this.carPos.y <= 0.16) this.carVelY = 0;

        this.carMesh.position.copy(this.carPos);
        this.carMesh.rotation.y = this.carYaw;
        this.carMesh.rotation.x = this.carPos.y > 0.3 ? -0.18 : 0;

        // Sync player position & camera target to the car!
        player.position.copy(this.carPos);
        player.facingYaw = this.carYaw;
        player.velocity.set(vx, 0, vz);
        player.rig.root.position.copy(this.carPos);

        if (Math.abs(this.carSpeed) > 10 && this.carPos.y <= 0.25) {
          this.dustTimer -= dt;
          if (this.dustTimer <= 0) {
            this.dustTimer = nitro ? 0.06 : 0.12;
            particles.spawnDust(this.carPos);
          }
        }

        // Taxi Mission Update
        if (this.taxiMission) {
          this.taxiMission.timer -= dt;
          const s = 1 + Math.sin(performance.now() * 0.008) * 0.12;
          this.taxiMission.goalRing.scale.setScalar(s);
          if (this.carPos.distanceTo(this.taxiMission.destPos) < 4.5) {
            const destName = this.taxiMission.destName;
            this.cancelTaxi();
            this.onTaxiCompleted?.(destName);
          } else if (this.taxiMission.timer <= 0) {
            this.cancelTaxi();
          }
        }
      }
    }

    // 2. GTA Police Siren Chase Cars (★3 = 1 Police Car, ★5 = 2 Police Cars!)
    const desiredPoliceCars = wantedTimer > 0 ? (wantedLevel >= 5 ? 2 : wantedLevel >= 3 ? 1 : 0) : 0;
    while (this.policeCars.length < desiredPoliceCars) {
      const mesh = createCartoonCar(0x1e3a8a, true);
      const ang = Math.random() * Math.PI * 2;
      const sp = new THREE.Vector3(
        Math.max(-worldHalfSize + 6, Math.min(worldHalfSize - 6, player.position.x + Math.cos(ang) * 30)),
        0.16,
        Math.max(-worldHalfSize + 6, Math.min(worldHalfSize - 6, player.position.z + Math.sin(ang) * 30))
      );
      mesh.position.copy(sp);
      this.scene.add(mesh);
      this.policeCars.push({ mesh, position: sp, yaw: 0, speed: 15.5, slipTimer: 0, bumpCooldown: 0 });
    }
    while (this.policeCars.length > desiredPoliceCars) {
      const removed = this.policeCars.pop()!;
      this.scene.remove(removed.mesh);
    }

    if (this.policeCars.length > 0) {
      this.sirenTimer -= dt;
      if (this.sirenTimer <= 0) {
        this.sirenTimer = 2.4;
        audio.playWhistle();
      }
    }

    const flash = Math.sin(performance.now() * 0.022) > 0;
    for (const pc of this.policeCars) {
      if (pc.bumpCooldown > 0) pc.bumpCooldown -= dt;
      const redL = pc.mesh.getObjectByName('siren_red') as THREE.Mesh | undefined;
      const blueL = pc.mesh.getObjectByName('siren_blue') as THREE.Mesh | undefined;
      if (redL) (redL.material as THREE.MeshToonMaterial).emissiveIntensity = flash ? 1.4 : 0.1;
      if (blueL) (blueL.material as THREE.MeshToonMaterial).emissiveIntensity = flash ? 0.1 : 1.4;

      if (pc.slipTimer > 0) {
        pc.slipTimer -= dt;
        pc.yaw += dt * 11;
        pc.mesh.rotation.y = pc.yaw;
        continue;
      }

      const toP = player.position.clone().sub(pc.position).setY(0);
      const dist = toP.length();
      if (dist > 0.5) {
        toP.normalize();
        const chaseSpd = wantedLevel >= 5 ? 18.2 : 15.2;
        const nx = pc.position.x + toP.x * chaseSpd * dt;
        const nz = pc.position.z + toP.z * chaseSpd * dt;
        if (!collidesWithBoxes(nx, pc.position.z, 1.4, colliders)) pc.position.x = nx;
        if (!collidesWithBoxes(pc.position.x, nz, 1.4, colliders)) pc.position.z = nz;
        pc.yaw = lerpAngle(pc.yaw, Math.atan2(toP.x, toP.z), Math.min(1, dt * 7));
        pc.mesh.position.copy(pc.position);
        pc.mesh.rotation.y = pc.yaw;
      }

      if (dist < 2.8 && pc.bumpCooldown <= 0 && !player.isKnockedOut()) {
        pc.bumpCooldown = 3.2;
        this.onPoliceCarCaughtPlayer?.(player.position.clone());
      }
    }
  }

  getMinimapBlips(): MinimapBlip[] {
    const blips: MinimapBlip[] = [];
    for (const pc of this.policeCars) {
      blips.push({ x: pc.position.x, z: pc.position.z, color: '#2563eb', radius: 6, pulse: true });
    }
    if (this.taxiMission) {
      blips.push({
        x: this.taxiMission.destPos.x,
        z: this.taxiMission.destPos.z,
        color: '#facc15',
        radius: 6.5,
        pulse: true,
      });
    }
    return blips;
  }

  getWorldLabels(): WorldLabel[] {
    const labels: WorldLabel[] = [];
    if (this.taxiMission) {
      labels.push({
        id: 'lbl_taxi_goal',
        position: this.taxiMission.destPos.clone().add(new THREE.Vector3(0, 3.0, 0)),
        text: `🚕 ส่งผู้โดยสาร: ${this.taxiMission.destName}`,
        className: 'mission-money',
      });
    }
    return labels;
  }
}
