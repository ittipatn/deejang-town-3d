import * as THREE from 'three';
import { toonMat } from './ToonMaterials';
import { MinimapBlip, POWER_UP_DEFS, PowerUpType, WorldLabel } from './types';

export interface NetPowerUp {
  id: string;
  type: PowerUpType;
  x: number;
  z: number;
}

interface PowerUpNode {
  id: string;
  type: PowerUpType;
  position: THREE.Vector3;
  mesh: THREE.Group;
}

const TYPES: PowerUpType[] = ['speed', 'thunder', 'shield', 'magnet', 'fever'];

export class PowerUpManager {
  private scene: THREE.Scene;
  private spots: THREE.Vector3[];
  private nodes = new Map<string, PowerUpNode>();
  private isOnlineMode = false;
  private localSeq = 1;
  private localRespawnTimer = 4;
  private claimPending = new Set<string>();

  onPickedUp?: (type: PowerUpType, pos: THREE.Vector3) => void;
  onRequestClaim?: (id: string) => boolean;

  constructor(scene: THREE.Scene, spots: THREE.Vector3[]) {
    this.scene = scene;
    this.spots = spots;
    // Seed 3 initial power-ups for solo mode (harder balance)
    for (let i = 0; i < 3; i++) {
      this.spawnLocalOne();
    }
  }

  private createOrbMesh(type: PowerUpType): THREE.Group {
    const def = POWER_UP_DEFS[type];
    const g = new THREE.Group();

    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.62, 0),
      toonMat(def.color, { emissive: def.color, emissiveIntensity: 0.65 })
    );
    core.position.y = 1.2;
    core.castShadow = true;

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.88, 0.08, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })
    );
    ring.position.y = 1.2;

    const floorRing = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1.15, 22),
      new THREE.MeshBasicMaterial({ color: def.color, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
    );
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = 0.18;

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.48, 8.5, 8, 1, true),
      new THREE.MeshBasicMaterial({
        color: def.color,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.position.y = 4.3;

    g.add(core, ring, floorRing, beam);
    return g;
  }

  private clearAll(): void {
    for (const n of this.nodes.values()) {
      this.scene.remove(n.mesh);
    }
    this.nodes.clear();
    this.claimPending.clear();
  }

  syncOnlineSnapshot(list: NetPowerUp[]): void {
    this.isOnlineMode = true;
    this.clearAll();
    for (const item of list) {
      this.addNode(item);
    }
  }

  addOnlinePowerUp(item: NetPowerUp): void {
    this.isOnlineMode = true;
    this.addNode(item);
  }

  removeOnlinePowerUp(id: string): PowerUpNode | null {
    const node = this.nodes.get(id) ?? null;
    if (node) {
      this.scene.remove(node.mesh);
      this.nodes.delete(id);
    }
    this.claimPending.delete(id);
    return node;
  }

  private addNode(item: NetPowerUp): void {
    if (this.nodes.has(item.id)) return;
    const mesh = this.createOrbMesh(item.type);
    const pos = new THREE.Vector3(item.x, 0, item.z);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.nodes.set(item.id, { id: item.id, type: item.type, position: pos, mesh });
  }

  private spawnLocalOne(): void {
    if (this.spots.length === 0) return;
    const used = Array.from(this.nodes.values()).map((n) => n.position);
    const free = this.spots.filter((s) => !used.some((u) => u.distanceTo(s) < 5));
    const spot = (free.length > 0 ? free : this.spots)[Math.floor(Math.random() * (free.length > 0 ? free.length : this.spots.length))];
    const type = TYPES[Math.floor(Math.random() * TYPES.length)];
    this.addNode({ id: `loc_pu_${this.localSeq++}`, type, x: spot.x, z: spot.z });
  }

  update(dt: number, playerPos: THREE.Vector3): void {
    const t = performance.now() * 0.003;

    if (!this.isOnlineMode && this.nodes.size < 3) {
      this.localRespawnTimer -= dt;
      if (this.localRespawnTimer <= 0) {
        this.localRespawnTimer = 18.0;
        this.spawnLocalOne();
      }
    }

    for (const [id, n] of this.nodes) {
      n.mesh.children[0].rotation.y = t * 1.8;
      n.mesh.children[0].position.y = 1.2 + Math.sin(t * 2.2) * 0.22;
      n.mesh.children[1].rotation.x = t * 1.4;
      n.mesh.children[1].rotation.y = -t * 1.2;
      n.mesh.children[1].position.y = n.mesh.children[0].position.y;

      const dist = Math.hypot(playerPos.x - n.position.x, playerPos.z - n.position.z);
      if (dist < 1.85 && !this.claimPending.has(id)) {
        if (this.isOnlineMode) {
          this.claimPending.add(id);
          if (!this.onRequestClaim?.(id)) {
            this.claimPending.delete(id);
          }
        } else {
          this.scene.remove(n.mesh);
          this.nodes.delete(id);
          this.onPickedUp?.(n.type, n.position.clone());
          break;
        }
      }
    }
  }

  getMinimapBlips(): MinimapBlip[] {
    const blips: MinimapBlip[] = [];
    for (const n of this.nodes.values()) {
      const hex = `#${POWER_UP_DEFS[n.type].color.toString(16).padStart(6, '0')}`;
      blips.push({ x: n.position.x, z: n.position.z, color: hex, radius: 4.4, pulse: true });
    }
    return blips;
  }

  getWorldLabels(): WorldLabel[] {
    const labels: WorldLabel[] = [];
    for (const n of this.nodes.values()) {
      const def = POWER_UP_DEFS[n.type];
      labels.push({
        id: `pu_${n.id}`,
        position: n.position.clone().add(new THREE.Vector3(0, 2.5, 0)),
        text: `${def.icon} ${def.name}!`,
        className: 'mission-money',
      });
    }
    return labels;
  }
}
