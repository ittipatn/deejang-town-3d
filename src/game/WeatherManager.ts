import * as THREE from 'three';
import { WeatherType } from './types';

const WEATHER_ORDER: WeatherType[] = ['sunny', 'sakura', 'rain', 'rainbow'];

export class WeatherManager {
  current: WeatherType = 'sunny';
  private timer = 48;

  private rainGroup: THREE.Group;
  private rainDrops: THREE.Mesh[] = [];
  private sakuraGroup: THREE.Group;
  private sakuraPetals: { mesh: THREE.Mesh; speedY: number; sway: number; phase: number }[] = [];
  private rainbowGroup: THREE.Group;

  onWeatherChanged?: (weather: WeatherType) => void;

  constructor(scene: THREE.Scene) {
    // --- 3D Cartoon Rain Streaks ---
    this.rainGroup = new THREE.Group();
    const dropGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.3, 4);
    const dropMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.65,
    });
    for (let i = 0; i < 160; i++) {
      const m = new THREE.Mesh(dropGeo, dropMat);
      m.position.set((Math.random() - 0.5) * 60, Math.random() * 28, (Math.random() - 0.5) * 60);
      this.rainGroup.add(m);
      this.rainDrops.push(m);
    }
    this.rainGroup.visible = false;
    scene.add(this.rainGroup);

    // --- 3D Drifting Sakura Petals ---
    this.sakuraGroup = new THREE.Group();
    const petalGeo = new THREE.BoxGeometry(0.24, 0.04, 0.16);
    const petalColors = [0xf9a8d4, 0xfbcfe8, 0xf472b6];
    for (let i = 0; i < 95; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: petalColors[i % petalColors.length] });
      const m = new THREE.Mesh(petalGeo, mat);
      m.position.set((Math.random() - 0.5) * 64, 2 + Math.random() * 22, (Math.random() - 0.5) * 64);
      this.sakuraGroup.add(m);
      this.sakuraPetals.push({
        mesh: m,
        speedY: 1.5 + Math.random() * 1.4,
        sway: 1.6 + Math.random() * 2.0,
        phase: Math.random() * Math.PI * 2,
      });
    }
    this.sakuraGroup.visible = false;
    scene.add(this.sakuraGroup);

    // --- Giant Pastel 3D Rainbow Arch spanning the Sky! ---
    this.rainbowGroup = new THREE.Group();
    const bandColors = [0xef4444, 0xf97316, 0xfacc15, 0x22c55e, 0x38bdf8, 0x818cf8, 0xc084fc];
    bandColors.forEach((col, i) => {
      const radius = 58 - i * 1.25;
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.65, 8, 48, Math.PI),
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.62,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      this.rainbowGroup.add(arch);
    });
    this.rainbowGroup.position.set(0, -2, -48);
    this.rainbowGroup.visible = false;
    scene.add(this.rainbowGroup);
  }

  cycleWeather(): WeatherType {
    const idx = WEATHER_ORDER.indexOf(this.current);
    const next = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
    this.setWeather(next);
    return next;
  }

  setWeather(weather: WeatherType): void {
    this.current = weather;
    this.timer = weather === 'rainbow' ? 35 : 52;
    this.rainGroup.visible = weather === 'rain';
    this.sakuraGroup.visible = weather === 'sakura';
    this.rainbowGroup.visible = weather === 'rainbow';
    this.onWeatherChanged?.(weather);
  }

  update(dt: number, centerPos: THREE.Vector3): void {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.cycleWeather();
    }

    if (this.current === 'rain') {
      this.rainGroup.position.set(centerPos.x, 0, centerPos.z);
      for (const drop of this.rainDrops) {
        drop.position.y -= 28 * dt;
        if (drop.position.y < 0.2) {
          drop.position.y = 26 + Math.random() * 4;
          drop.position.x = (Math.random() - 0.5) * 60;
          drop.position.z = (Math.random() - 0.5) * 60;
        }
      }
    } else if (this.current === 'sakura') {
      this.sakuraGroup.position.set(centerPos.x, 0, centerPos.z);
      const t = performance.now() * 0.002;
      for (const p of this.sakuraPetals) {
        p.mesh.position.y -= p.speedY * dt;
        p.mesh.position.x += Math.sin(t + p.phase) * p.sway * dt;
        p.mesh.position.z += Math.cos(t * 0.8 + p.phase) * 0.8 * dt;
        p.mesh.rotation.x += dt * 2.5;
        p.mesh.rotation.y += dt * 1.9;
        if (p.mesh.position.y < 0.2) {
          p.mesh.position.y = 20 + Math.random() * 5;
          p.mesh.position.x = (Math.random() - 0.5) * 64;
          p.mesh.position.z = (Math.random() - 0.5) * 64;
        }
      }
    }
  }
}
