import * as THREE from 'three';
import { toonMat } from './ToonMaterials';

export interface CartoonCar {
  mesh: THREE.Group;
  lane: 'outer' | 'inner' | 'hw_outer' | 'hw_inner';
  progress: number;
  speed: number;
  currentSpeed: number;
  position: THREE.Vector3;
  yaw: number;
  bodyColor: number;
  hijackedRespawnTimer: number;
}

export class TrafficManager {
  cars: CartoonCar[] = [];
  private outerHalf = 30.2;
  private innerHalf = 25.8;
  private hwOuterHalf = 66.3;
  private hwInnerHalf = 62.7;

  constructor(scene: THREE.Scene) {
    const carColors = [0xfb7185, 0x38bdf8, 0xfacc15, 0x34d399, 0xa78bfa, 0xfb923c];

    // Inner Town Loop: 4 cars clockwise on outer lane, 3 cars counter-clockwise on inner lane
    for (let i = 0; i < 4; i++) {
      const col = carColors[i % carColors.length];
      const mesh = createCartoonCar(col);
      scene.add(mesh);
      this.cars.push({
        mesh,
        lane: 'outer',
        progress: i / 4,
        speed: 0.036 + (i % 2) * 0.004,
        currentSpeed: 0.036,
        position: new THREE.Vector3(),
        yaw: 0,
        bodyColor: col,
        hijackedRespawnTimer: 0,
      });
    }

    for (let i = 0; i < 3; i++) {
      const col = carColors[(i + 3) % carColors.length];
      const mesh = createCartoonCar(col);
      scene.add(mesh);
      this.cars.push({
        mesh,
        lane: 'inner',
        progress: i / 3 + 0.12,
        speed: 0.04,
        currentSpeed: 0.04,
        position: new THREE.Vector3(),
        yaw: 0,
        bodyColor: col,
        hijackedRespawnTimer: 0,
      });
    }

    // Outer Ring Highway (±64.5): 6 fast scenic cars cruising around the outer biomes!
    for (let i = 0; i < 3; i++) {
      const col = carColors[(i + 1) % carColors.length];
      const mesh = createCartoonCar(col);
      scene.add(mesh);
      this.cars.push({
        mesh,
        lane: 'hw_outer',
        progress: i / 3,
        speed: 0.021 + (i % 2) * 0.003,
        currentSpeed: 0.021,
        position: new THREE.Vector3(),
        yaw: 0,
        bodyColor: col,
        hijackedRespawnTimer: 0,
      });
    }
    for (let i = 0; i < 3; i++) {
      const col = carColors[(i + 4) % carColors.length];
      const mesh = createCartoonCar(col);
      scene.add(mesh);
      this.cars.push({
        mesh,
        lane: 'hw_inner',
        progress: i / 3 + 0.16,
        speed: 0.023,
        currentSpeed: 0.023,
        position: new THREE.Vector3(),
        yaw: 0,
        bodyColor: col,
        hijackedRespawnTimer: 0,
      });
    }

    this.update(0.016, false, null);
  }

  private sampleLoop(half: number, t: number, clockwise: boolean): { pos: THREE.Vector3; yaw: number } {
    const u = ((t % 1) + 1) % 1;
    const seg = u * 4;
    const idx = Math.floor(seg);
    const f = seg - idx;
    const span = half * 2;

    let x = 0;
    let z = 0;
    let yaw = 0;

    if (clockwise) {
      if (idx === 0) {
        // North edge: West -> East
        x = -half + f * span;
        z = -half;
        yaw = Math.PI / 2;
      } else if (idx === 1) {
        // East edge: North -> South
        x = half;
        z = -half + f * span;
        yaw = 0;
      } else if (idx === 2) {
        // South edge: East -> West
        x = half - f * span;
        z = half;
        yaw = -Math.PI / 2;
      } else {
        // West edge: South -> North
        x = -half;
        z = half - f * span;
        yaw = Math.PI;
      }
    } else {
      if (idx === 0) {
        // North edge: East -> West
        x = half - f * span;
        z = -half;
        yaw = -Math.PI / 2;
      } else if (idx === 1) {
        // West edge: North -> South
        x = -half;
        z = -half + f * span;
        yaw = 0;
      } else if (idx === 2) {
        // South edge: West -> East
        x = -half + f * span;
        z = half;
        yaw = Math.PI / 2;
      } else {
        // East edge: South -> North
        x = half;
        z = half - f * span;
        yaw = Math.PI;
      }
    }

    return { pos: new THREE.Vector3(x, 0.16, z), yaw };
  }

  update(dt: number, allStoppedBySign: boolean, _playerPos: THREE.Vector3 | null, timeScale = 1): void {
    const scaledDt = dt * timeScale;
    for (const car of this.cars) {
      if (car.hijackedRespawnTimer > 0) {
        car.hijackedRespawnTimer = Math.max(0, car.hijackedRespawnTimer - dt);
        car.mesh.visible = car.hijackedRespawnTimer === 0;
        if (car.hijackedRespawnTimer > 0) continue;
      }

      const half =
        car.lane === 'outer'
          ? this.outerHalf
          : car.lane === 'inner'
            ? this.innerHalf
            : car.lane === 'hw_outer'
              ? this.hwOuterHalf
              : this.hwInnerHalf;
      const cw = car.lane === 'outer' || car.lane === 'hw_outer';

      const targetSpeed = allStoppedBySign ? 0 : car.speed;

      car.currentSpeed = THREE.MathUtils.lerp(car.currentSpeed, targetSpeed, Math.min(1, dt * 6));
      car.progress = (car.progress + car.currentSpeed * scaledDt) % 1;

      const sample = this.sampleLoop(half, car.progress, cw);
      car.position.copy(sample.pos);
      car.yaw = sample.yaw;
      car.mesh.position.copy(sample.pos);
      car.mesh.rotation.y = sample.yaw;

      // Cute subtle engine bounce
      car.mesh.position.y = 0.16 + Math.abs(Math.sin(performance.now() * 0.014)) * (car.currentSpeed > 0.005 ? 0.05 : 0.015);
    }
  }

  checkCarBump(pos: THREE.Vector3, radius = 1.25): THREE.Vector3 | null {
    for (const car of this.cars) {
      if (car.hijackedRespawnTimer > 0 || car.currentSpeed < 0.01) continue;
      const dx = pos.x - car.position.x;
      const dz = pos.z - car.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < radius + 1.55) {
        const fwd = new THREE.Vector3(Math.sin(car.yaw), 0, Math.cos(car.yaw));
        const away = dist > 0.05 ? new THREE.Vector3(dx / dist, 0, dz / dist) : new THREE.Vector3(1, 0, 0);
        return away.multiplyScalar(1.3).addScaledVector(fwd, 0.7).normalize();
      }
    }
    return null;
  }

  findCarjackTarget(playerPos: THREE.Vector3, maxDist = 4.2): CartoonCar | null {
    let best: CartoonCar | null = null;
    let bestDist = maxDist;
    for (const car of this.cars) {
      if (car.hijackedRespawnTimer > 0) continue;
      const d = Math.hypot(car.position.x - playerPos.x, car.position.z - playerPos.z);
      if (d < bestDist) {
        bestDist = d;
        best = car;
      }
    }
    return best;
  }

  hijackCar(car: CartoonCar): { pos: THREE.Vector3; yaw: number; color: number } {
    car.hijackedRespawnTimer = 22;
    car.mesh.visible = false;
    return { pos: car.position.clone(), yaw: car.yaw, color: car.bodyColor };
  }

  checkCarPunched(hitOrigin: THREE.Vector3, radius: number): THREE.Vector3 | null {
    for (const car of this.cars) {
      if (car.hijackedRespawnTimer > 0) continue;
      const dist = Math.hypot(car.position.x - hitOrigin.x, car.position.z - hitOrigin.z);
      if (dist < radius + 2.0) {
        // Comical car bounce when punched!
        car.currentSpeed = 0.005;
        return car.position.clone();
      }
    }
    return null;
  }
}

export function createCartoonCar(bodyColor: number, isPolice = false): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = toonMat(bodyColor);
  const cabinMat = toonMat(0xe0f2fe);
  const wheelMat = toonMat(0x1e293b);
  const rimMat = toonMat(0xe2e8f0);

  // Cute chubby chassis
  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.85, 3.65), bodyMat);
  lower.position.y = 0.72;
  lower.castShadow = true;
  lower.receiveShadow = true;
  g.add(lower);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.78, 2.0), bodyMat);
  cabin.position.set(0, 1.42, -0.15);
  cabin.castShadow = true;
  g.add(cabin);

  // Windshield & rear window
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.56, 0.1), cabinMat);
  frontGlass.position.set(0, 1.44, 0.86);
  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.52, 1.55), cabinMat);
  sideGlass.position.set(0, 1.44, -0.15);
  g.add(frontGlass, sideGlass);

  // Headlights & Taillights
  const lightMat = toonMat(0xfef08a, { emissive: 0xfacc15, emissiveIntensity: 0.7 });
  const tailMat = toonMat(0xef4444, { emissive: 0xdc2626, emissiveIntensity: 0.5 });
  for (const sx of [-0.68, 0.68]) {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), lightMat);
    hl.position.set(sx, 0.75, 1.82);
    const tl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), tailMat);
    tl.position.set(sx, 0.75, -1.82);
    g.add(hl, tl);
  }

  // 4 chunky wheels
  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.32, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.35, 10);
  rimGeo.rotateZ(Math.PI / 2);

  for (const wx of [-1.06, 1.06]) {
    for (const wz of [-1.1, 1.1]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0.38, wz);
      const r = new THREE.Mesh(rimGeo, rimMat);
      r.position.set(wx, 0.38, wz);
      g.add(w, r);
    }
  }

  if (isPolice) {
    // Flashing Red & Blue Police Lightbar on Roof!
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.32), toonMat(0x1e293b));
    barBase.position.set(0, 1.88, -0.15);
    const redLight = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.22, 0.28),
      toonMat(0xef4444, { emissive: 0xef4444, emissiveIntensity: 0.9 })
    );
    redLight.position.set(-0.28, 1.98, -0.15);
    redLight.name = 'siren_red';
    const blueLight = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.22, 0.28),
      toonMat(0x3b82f6, { emissive: 0x3b82f6, emissiveIntensity: 0.9 })
    );
    blueLight.position.set(0.28, 1.98, -0.15);
    blueLight.name = 'siren_blue';
    g.add(barBase, redLight, blueLight);
  }

  return g;
}
