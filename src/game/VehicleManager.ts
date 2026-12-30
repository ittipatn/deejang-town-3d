import * as THREE from 'three';
import { createCartoonCar } from './TrafficManager';
import { toonMat } from './ToonMaterials';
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
  flankSide: number;
}

interface SpikeStrip {
  mesh: THREE.Group;
  position: THREE.Vector3;
  life: number;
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
  carHp = 100;
  carMaxHp = 100;
  heroCarSavedHp = 145;
  heroCarRepairCooldown = 0;
  private collisionDmgCooldown = 0;
  private smokeTimer = 0;
  private rampCooldown = 0;
  private dustTimer = 0;
  private carSpinTimer = 0;

  // GTA Police Siren Chase Cars (★3=1, ★4=2+SpikeStrips, ★5=3+Helicopter!)
  policeCars: PoliceChaseCar[] = [];
  spikeStrips: SpikeStrip[] = [];
  private policeChopper: THREE.Group | null = null;
  private chopperPos = new THREE.Vector3(0, 20, -40);
  private chopperAngle = 0;
  private spikeDeployTimer = 5.5;
  private sirenTimer = 0;

  // GTA Taxi Side-Job
  taxiMission: TaxiMission | null = null;

  onTaxiCompleted?: (destName: string) => void;
  onPoliceCarCaughtPlayer?: (pos: THREE.Vector3) => void;
  onVehicleRampStunt?: (pos: THREE.Vector3) => void;
  onCarBroken?: (wasHeroCar: boolean) => void;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  enterCar(pos: THREE.Vector3, yaw: number, color: number, isStolen: boolean, player: PlayerController, audio: AudioManager): void {
    this.exitCar(player, false);
    this.isDriving = true;
    this.isStolenCar = isStolen;
    this.carMaxHp = isStolen ? 100 : 145;
    // Personal Hero Car remembers its wear/damage so re-summoning cannot free-heal!
    this.carHp = isStolen ? 100 : Math.max(10, Math.min(145, this.heroCarSavedHp));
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

  getDurabilityPct(): number {
    if (!this.isDriving || this.carMaxHp <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round((this.carHp / this.carMaxHp) * 100)));
  }

  damageCar(amount: number, player: PlayerController, particles: ParticleSystem, audio: AudioManager): void {
    if (!this.isDriving) return;
    this.carHp = Math.max(0, this.carHp - amount);
    if (this.carHp <= 0) {
      const wasHero = !this.isStolenCar;
      const breakPos = this.carPos.clone();
      if (wasHero) {
        this.heroCarSavedHp = 145;
        this.heroCarRepairCooldown = 35;
      }
      this.exitCar(player, true);
      particles.spawnHitBurst(breakPos.clone().add(new THREE.Vector3(0, 1.2, 0)), true);
      particles.spawnFloatingText(breakPos, '💥 รถพังควันโขมง!!', 'bad');
      audio.playBossSlam();
      this.onCarBroken?.(wasHero);
    }
  }

  exitCar(player: PlayerController, keepParked = true): void {
    if (!this.isDriving) return;
    if (!this.isStolenCar && this.carHp > 0) {
      this.heroCarSavedHp = this.carHp;
    }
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
    this.carHp = this.carMaxHp;
    this.heroCarSavedHp = 145;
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

  getNearestPoliceCarDist(playerPos: THREE.Vector3): number {
    let best = Infinity;
    for (const pc of this.policeCars) {
      const d = Math.hypot(pc.position.x - playerPos.x, pc.position.z - playerPos.z);
      if (d < best) best = d;
    }
    return best;
  }

  hasChopperActive(): boolean {
    return this.policeChopper !== null;
  }

  private createSpikeStripMesh(yaw: number): THREE.Group {
    const g = new THREE.Group();
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.16, 0.65),
      toonMat(0x1e293b, { emissive: 0xf97316, emissiveIntensity: 0.35 })
    );
    bar.position.y = 0.22;
    g.add(bar);
    const spikeMat = toonMat(0xf97316, { emissive: 0xfacc15, emissiveIntensity: 0.55 });
    for (let i = -2.2; i <= 2.2; i += 0.55) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 4), spikeMat);
      sp.position.set(i, 0.42, 0);
      g.add(sp);
    }
    g.rotation.y = yaw;
    return g;
  }

  private createPoliceChopper(): THREE.Group {
    const g = new THREE.Group();
    const blue = toonMat(0x1e3a8a);
    const white = toonMat(0xf8fafc);
    const glass = toonMat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.3 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(1.85, 14, 12), blue);
    body.scale.set(0.95, 0.85, 1.45);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.35, 2.2), white);
    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(1.3, 12, 10), glass);
    cockpit.position.set(0, 0.15, 1.35);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.6, 4.4), blue);
    tail.position.set(0, 0.25, -3.2);
    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.4, 0.9), white);
    tailFin.position.set(0, 0.75, -5.2);

    const topRotor = new THREE.Group();
    topRotor.name = 'top_rotor';
    topRotor.position.y = 1.85;
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.12, 0.38), toonMat(0x0f172a));
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 8.5), toonMat(0x0f172a));
    topRotor.add(b1, b2);

    // Dramatic translucent spotlight cone shining down on the wanted player!
    const spotCone = new THREE.Mesh(
      new THREE.ConeGeometry(5.5, 20, 18, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    spotCone.position.set(0, -10.5, 0);

    g.add(body, stripe, cockpit, tail, tailFin, topRotor, spotCone);
    return g;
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
    if (this.collisionDmgCooldown > 0) this.collisionDmgCooldown = Math.max(0, this.collisionDmgCooldown - dt);
    if (this.heroCarRepairCooldown > 0) this.heroCarRepairCooldown = Math.max(0, this.heroCarRepairCooldown - dt);

    // 1. Update Player-Driven Car!
    if (this.isDriving && this.carMesh) {
      if (player.isKnockedOut()) {
        this.exitCar(player, true);
      } else {
        const axes = input.getMoveAxes();
        const accelInput = this.carSpinTimer > 0 ? 0 : -axes.z;
        const steerInput = this.carSpinTimer > 0 ? 2.4 : -axes.x;
        const nitro = this.carSpinTimer <= 0 && input.isSprinting() && player.stamina > 3;
        if (this.carSpinTimer > 0) {
          this.carSpinTimer = Math.max(0, this.carSpinTimer - dt);
          this.carYaw += dt * 7.5;
          this.carSpeed *= Math.max(0, 1 - dt * 3.2);
        }

        if (nitro && Math.abs(accelInput) > 0.1) {
          player.stamina = Math.max(0, player.stamina - 28 * dt);
        } else {
          player.stamina = Math.min(100, player.stamina + 16 * dt);
        }

        // Driving wear & tear: cars eventually wear out and break down if abused!
        if (Math.abs(this.carSpeed) > 1.5) {
          const wear = nitro ? 3.8 : 1.75;
          this.damageCar(wear * dt, player, particles, audio);
          if (!this.isDriving) return;
        }

        const speedSkill = 1 + save.getSkillLevel('speed') * 0.025;
        const maxFwd = (nitro ? 27 : 20.5) * speedSkill;
        const maxRev = -10;

        if (accelInput > 0.05) {
          this.carSpeed = Math.min(maxFwd, this.carSpeed + (nitro ? 30 : 21) * dt);
        } else if (accelInput < -0.05) {
          this.carSpeed = Math.max(maxRev, this.carSpeed - 24 * dt);
        } else {
          this.carSpeed *= Math.max(0, 1 - dt * 3.8);
        }

        if (Math.abs(this.carSpeed) > 0.8) {
          const turnSign = this.carSpeed >= 0 ? 1 : -1;
          this.carYaw += steerInput * turnSign * 2.45 * dt;
        }

        const vx = Math.sin(this.carYaw) * this.carSpeed;
        const vz = Math.cos(this.carYaw) * this.carSpeed;
        const nextX = this.carPos.x + vx * dt;
        const nextZ = this.carPos.z + vz * dt;

        const r = 1.45;
        let hitWall = false;
        if (!collidesWithBoxes(nextX, this.carPos.z, r, colliders)) this.carPos.x = nextX;
        else {
          if (Math.abs(this.carSpeed) > 6) hitWall = true;
          this.carSpeed *= -0.35;
        }
        if (!collidesWithBoxes(this.carPos.x, nextZ, r, colliders)) this.carPos.z = nextZ;
        else {
          if (Math.abs(this.carSpeed) > 6) hitWall = true;
          this.carSpeed *= -0.35;
        }

        if (hitWall && this.collisionDmgCooldown <= 0) {
          this.collisionDmgCooldown = 0.55;
          particles.spawnHitBurst(this.carPos.clone().add(new THREE.Vector3(0, 1.0, 0)), false);
          audio.playCarHorn();
          this.damageCar(14, player, particles, audio);
          if (!this.isDriving) return;
        }

        const limit = worldHalfSize - 2.6;
        this.carPos.x = Math.max(-limit, Math.min(limit, this.carPos.x));
        this.carPos.z = Math.max(-limit, Math.min(limit, this.carPos.z));

        // Stunt Ramp Insane Jump in Car!
        if (this.carPos.y <= 0.22 && this.rampCooldown <= 0 && Math.abs(this.carSpeed) > 12) {
          for (const ramp of ramps) {
            if (Math.hypot(this.carPos.x - ramp.position.x, this.carPos.z - ramp.position.z) < ramp.radius + 0.8) {
              this.rampCooldown = 1.4;
              this.carVelY = 13.8;
              audio.playRampBoost();
              particles.spawnHitBurst(this.carPos.clone(), true);
              this.damageCar(8, player, particles, audio);
              if (!this.isDriving) return;
              this.onVehicleRampStunt?.(this.carPos.clone());
              break;
            }
          }
        }

        // Damaged car engine smoke warning (< 40% durability)
        if (this.carHp / this.carMaxHp < 0.4) {
          this.smokeTimer -= dt;
          if (this.smokeTimer <= 0) {
            this.smokeTimer = 0.14;
            particles.spawnDust(this.carPos.clone().add(new THREE.Vector3(0, 1.1, 0)));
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

    // 2. Smart GTA Police Siren Chase Squad (★3=1, ★4=2+SpikeStrips, ★5=3+Helicopter!)
    const desiredPoliceCars =
      wantedTimer > 0 ? (wantedLevel >= 5 ? 3 : wantedLevel === 4 ? 2 : wantedLevel === 3 ? 1 : 0) : 0;
    while (this.policeCars.length < desiredPoliceCars) {
      const idx = this.policeCars.length;
      const mesh = createCartoonCar(0x1e3a8a, true);
      const fwdAng = Math.atan2(player.velocity.x, player.velocity.z);
      const ang = Number.isFinite(fwdAng) ? fwdAng + (idx - 1) * 0.7 : Math.random() * Math.PI * 2;
      const sp = new THREE.Vector3(
        Math.max(-worldHalfSize + 6, Math.min(worldHalfSize - 6, player.position.x + Math.sin(ang) * 32)),
        0.16,
        Math.max(-worldHalfSize + 6, Math.min(worldHalfSize - 6, player.position.z + Math.cos(ang) * 32))
      );
      mesh.position.copy(sp);
      this.scene.add(mesh);
      this.policeCars.push({
        mesh,
        position: sp,
        yaw: 0,
        speed: 17.0,
        slipTimer: 0,
        bumpCooldown: 0,
        flankSide: idx === 0 ? 0 : idx === 1 ? 1 : -1,
      });
    }
    while (this.policeCars.length > desiredPoliceCars) {
      const removed = this.policeCars.pop()!;
      this.scene.remove(removed.mesh);
    }

    // 3. ★4–★5 Road Spike Strips!
    if (wantedTimer > 0 && wantedLevel >= 4 && this.policeCars.length > 0) {
      this.spikeDeployTimer -= dt;
      if (this.spikeDeployTimer <= 0 && this.spikeStrips.length < 3) {
        this.spikeDeployTimer = wantedLevel >= 5 ? 6.0 : 8.0;
        const moveDir = player.velocity.clone().setY(0);
        if (moveDir.lengthSq() > 4) {
          moveDir.normalize();
          const dropPos = player.position.clone().addScaledVector(moveDir, 19);
          dropPos.x = Math.max(-worldHalfSize + 5, Math.min(worldHalfSize - 5, dropPos.x));
          dropPos.z = Math.max(-worldHalfSize + 5, Math.min(worldHalfSize - 5, dropPos.z));
          if (!collidesWithBoxes(dropPos.x, dropPos.z, 1.5, colliders)) {
            const yaw = Math.atan2(moveDir.x, moveDir.z);
            const sm = this.createSpikeStripMesh(yaw);
            sm.position.set(dropPos.x, 0.02, dropPos.z);
            this.scene.add(sm);
            this.spikeStrips.push({ mesh: sm, position: new THREE.Vector3(dropPos.x, 0, dropPos.z), life: 15 });
          }
        }
      }
    } else if (wantedTimer <= 0 && this.spikeStrips.length > 0) {
      for (const s of this.spikeStrips) this.scene.remove(s.mesh);
      this.spikeStrips = [];
    }

    for (let i = this.spikeStrips.length - 1; i >= 0; i--) {
      const s = this.spikeStrips[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.spikeStrips.splice(i, 1);
        continue;
      }
      if (this.isDriving && Math.hypot(this.carPos.x - s.position.x, this.carPos.z - s.position.z) < 2.6) {
        this.scene.remove(s.mesh);
        this.spikeStrips.splice(i, 1);
        this.carSpinTimer = 1.45;
        particles.spawnHitBurst(this.carPos.clone().add(new THREE.Vector3(0, 0.8, 0)), true);
        particles.spawnFloatingText(this.carPos, '🛞 เหยียบแถบหนามตำรวจ! ยางแตก!', 'bad');
        audio.playCarHorn();
        this.damageCar(32, player, particles, audio);
      }
    }

    // 4. ★5 Police Spotlight Helicopter!
    if (wantedTimer > 0 && wantedLevel >= 5) {
      if (!this.policeChopper) {
        this.policeChopper = this.createPoliceChopper();
        this.chopperPos.set(player.position.x, 20, player.position.z - 25);
        this.policeChopper.position.copy(this.chopperPos);
        this.scene.add(this.policeChopper);
      }
      this.chopperAngle += dt * 0.9;
      const desiredX = player.position.x + Math.cos(this.chopperAngle) * 7.5;
      const desiredZ = player.position.z + Math.sin(this.chopperAngle) * 7.5;
      this.chopperPos.x = THREE.MathUtils.lerp(this.chopperPos.x, desiredX, Math.min(1, dt * 2.2));
      this.chopperPos.z = THREE.MathUtils.lerp(this.chopperPos.z, desiredZ, Math.min(1, dt * 2.2));
      this.policeChopper.position.set(this.chopperPos.x, 20 + Math.sin(this.chopperAngle * 2) * 0.5, this.chopperPos.z);
      this.policeChopper.rotation.y = Math.atan2(player.position.x - this.chopperPos.x, player.position.z - this.chopperPos.z);
      const rotor = this.policeChopper.getObjectByName('top_rotor');
      if (rotor) rotor.rotation.y += dt * 28;
    } else if (this.policeChopper) {
      this.scene.remove(this.policeChopper);
      this.policeChopper = null;
    }

    if (this.policeCars.length > 0) {
      this.sirenTimer -= dt;
      if (this.sirenTimer <= 0) {
        this.sirenTimer = 2.2;
        audio.playWhistle();
      }
    }

    const flash = Math.sin(performance.now() * 0.022) > 0;
    const limitCar = worldHalfSize - 3.0;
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

      const rawDist = Math.hypot(player.position.x - pc.position.x, player.position.z - pc.position.z);

      // If left far behind (> 68m), intercept unit cuts ahead of the player like GTA!
      if (rawDist > 68) {
        const fwd = player.velocity.clone().setY(0);
        if (fwd.lengthSq() > 1) fwd.normalize();
        else fwd.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
        const side = new THREE.Vector3(-fwd.z * pc.flankSide * 10, 0, fwd.x * pc.flankSide * 10);
        const rx = Math.max(-limitCar, Math.min(limitCar, player.position.x + fwd.x * 38 + side.x));
        const rz = Math.max(-limitCar, Math.min(limitCar, player.position.z + fwd.z * 38 + side.z));
        if (!collidesWithBoxes(rx, rz, 1.5, colliders)) {
          pc.position.set(rx, 0.16, rz);
        }
      }

      // Smart Lead-Target Interception + Flanking PIT maneuver + Building Avoidance!
      const leadTime = rawDist < 9 ? 0.12 : 0.45 + Math.abs(pc.flankSide) * 0.25;
      const flankVec = new THREE.Vector3(-player.velocity.z, 0, player.velocity.x);
      if (flankVec.lengthSq() > 0.5 && rawDist > 8) {
        flankVec.normalize().multiplyScalar(pc.flankSide * 5.2);
      } else {
        flankVec.set(0, 0, 0);
      }
      const aimTarget = player.position.clone().addScaledVector(player.velocity, leadTime).add(flankVec);
      const toAim = aimTarget.sub(pc.position).setY(0);
      if (toAim.lengthSq() > 0.1) {
        toAim.normalize();
        const baseAng = Math.atan2(toAim.x, toAim.z);
        const chaseSpd = wantedLevel >= 5 ? 21.8 : wantedLevel === 4 ? 19.6 : 17.6;
        const steerTests = [0, 0.65, -0.65, 1.35, -1.35, 2.1, -2.1];
        for (const off of steerTests) {
          const ang = baseAng + off;
          const nx = pc.position.x + Math.sin(ang) * chaseSpd * dt;
          const nz = pc.position.z + Math.cos(ang) * chaseSpd * dt;
          if (!collidesWithBoxes(nx, nz, 1.4, colliders)) {
            pc.position.x = Math.max(-limitCar, Math.min(limitCar, nx));
            pc.position.z = Math.max(-limitCar, Math.min(limitCar, nz));
            pc.yaw = lerpAngle(pc.yaw, ang, Math.min(1, dt * 8.5));
            break;
          }
        }
        pc.mesh.position.copy(pc.position);
        pc.mesh.rotation.y = pc.yaw;
      }

      if (rawDist < 3.0 && pc.bumpCooldown <= 0 && !player.isKnockedOut()) {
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
    for (const s of this.spikeStrips) {
      blips.push({ x: s.position.x, z: s.position.z, color: '#f97316', radius: 4.5, pulse: true });
    }
    if (this.policeChopper) {
      blips.push({ x: this.chopperPos.x, z: this.chopperPos.z, color: '#ef4444', radius: 6.5, pulse: true });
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
    for (let i = 0; i < this.spikeStrips.length; i++) {
      labels.push({
        id: `lbl_spike_${i}`,
        position: this.spikeStrips[i].position.clone().add(new THREE.Vector3(0, 1.5, 0)),
        text: '⚠️ แถบหนามตำรวจ!',
        className: 'mission-thief',
      });
    }
    return labels;
  }
}
