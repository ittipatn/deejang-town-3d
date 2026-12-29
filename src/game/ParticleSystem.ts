import * as THREE from 'three';

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  spin: THREE.Vector3;
  gravity: number;
}

export interface FloatingPopup {
  el: HTMLDivElement;
  worldPos: THREE.Vector3;
  life: number;
  maxLife: number;
}

export class ParticleSystem {
  private scene: THREE.Scene;
  private overlayEl: HTMLElement;
  private particles: Particle[] = [];
  private popups: FloatingPopup[] = [];

  private starGeo = new THREE.OctahedronGeometry(0.16, 0);
  private confettiGeo = new THREE.BoxGeometry(0.18, 0.04, 0.18);
  private dustGeo = new THREE.SphereGeometry(0.14, 6, 6);

  constructor(scene: THREE.Scene, overlayEl: HTMLElement) {
    this.scene = scene;
    this.overlayEl = overlayEl;
  }

  spawnHitBurst(pos: THREE.Vector3, strong = false): void {
    const count = strong ? 14 : 9;
    const colors = strong ? [0xfacc15, 0xf97316, 0xef4444, 0xffffff] : [0xfde047, 0xfb923c, 0xffffff];
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.starGeo, mat);
      mesh.position.copy(pos);
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = (strong ? 5.5 : 3.8) + Math.random() * 2.5;
      const vel = new THREE.Vector3(Math.cos(ang) * spd, 2.5 + Math.random() * 3.5, Math.sin(ang) * spd);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel,
        life: 0.45 + Math.random() * 0.2,
        maxLife: 0.65,
        spin: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
        gravity: 11,
      });
    }
  }

  spawnCelebration(pos: THREE.Vector3): void {
    const colors = [0x22c55e, 0xfacc15, 0x38bdf8, 0xf472b6, 0xa855f7, 0xfb923c];
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(i % 2 === 0 ? this.confettiGeo : this.starGeo, mat);
      mesh.position.copy(pos).add(new THREE.Vector3(0, 1.2, 0));
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 4.5;
      const vel = new THREE.Vector3(Math.cos(ang) * spd, 4.5 + Math.random() * 5.0, Math.sin(ang) * spd);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel,
        life: 1.0 + Math.random() * 0.5,
        maxLife: 1.5,
        spin: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9),
        gravity: 8,
      });
    }
  }

  spawnDust(pos: THREE.Vector3): void {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.65,
    });
    const mesh = new THREE.Mesh(this.dustGeo, mat);
    mesh.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.15, (Math.random() - 0.5) * 0.4));
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 1.2, 1.1, (Math.random() - 0.5) * 1.2),
      life: 0.35,
      maxLife: 0.35,
      spin: new THREE.Vector3(0, 0, 0),
      gravity: 0,
    });
  }

  spawnFloatingText(worldPos: THREE.Vector3, text: string, variant: 'good' | 'bad' | 'pow'): void {
    const el = document.createElement('div');
    el.className = `world-float-score ${variant}`;
    el.textContent = text;
    this.overlayEl.appendChild(el);
    this.popups.push({
      el,
      worldPos: worldPos.clone().add(new THREE.Vector3(0, 2.2, 0)),
      life: 1.25,
      maxLife: 1.25,
    });
  }

  update(dt: number, camera: THREE.Camera): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.spin.x * dt;
      p.mesh.rotation.y += p.spin.y * dt;
      p.mesh.rotation.z += p.spin.z * dt;
      const ratio = Math.max(0, p.life / p.maxLife);
      p.mesh.scale.setScalar(0.35 + ratio * 0.85);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = ratio;
    }

    const width = window.innerWidth;
    const height = window.innerHeight;
    const proj = new THREE.Vector3();

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      if (pop.life <= 0) {
        pop.el.remove();
        this.popups.splice(i, 1);
        continue;
      }
      pop.worldPos.y += dt * 1.65;
      proj.copy(pop.worldPos).project(camera);
      if (proj.z > 1) {
        pop.el.style.display = 'none';
      } else {
        pop.el.style.display = 'block';
        const sx = (proj.x * 0.5 + 0.5) * width;
        const sy = (-proj.y * 0.5 + 0.5) * height;
        pop.el.style.left = `${sx}px`;
        pop.el.style.top = `${sy}px`;
        const alpha = Math.min(1, (pop.life / pop.maxLife) * 1.5);
        pop.el.style.opacity = `${alpha}`;
      }
    }
  }
}
