import * as THREE from 'three';
import { BossRig, createBossRig } from './BossFactory';
import { createSDCharacter, SDCharacterRig } from './CharacterFactory';
import { createCartoonCar } from './TrafficManager';
import { lerpAngle, PlayerController, PunchHitPayload } from './PlayerController';
import { BOSS_TYPE_META, BossType, CharacterAppearance, HatId, MinimapBlip, PowerUpType, SkillUpgradeId, WorldLabel } from './types';
import { NetPowerUp } from './PowerUpManager';
import { SaveManager } from './SaveManager';
import { ParticleSystem } from './ParticleSystem';
import { AudioManager } from './AudioManager';
import { NpcManager } from './NpcManager';

export interface NetPlayerState {
  id: string;
  name: string;
  room: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  airborne: boolean;
  punchSeq: number;
  comboStep: number;
  dizzy: boolean;
  skateboard: boolean;
  carryingWallet: boolean;
  carryingKitten: boolean;
  hat: HatId;
  form: BossType | null;
  hasCape: boolean;
  hasGloves: boolean;
  hasTurbo: boolean;
  points: number;
  reputation: number;
  wanted: boolean;
  hp?: number;
  drivingCar?: boolean;
  carColor?: number;
  appearance?: CharacterAppearance;
  skillLevels?: Partial<Record<SkillUpgradeId, number>>;
}

interface RemotePlayer {
  id: string;
  state: NetPlayerState;
  rig: SDCharacterRig;
  bossRig: BossRig | null;
  carMesh: THREE.Group | null;
  carColor: number;
  pos: THREE.Vector3;
  yaw: number;
  lastPunchSeq: number;
  punchAnimTimer: number;
  hitCooldown: number;
  lastHat: HatId;
  lastForm: BossType | null;
  lastAppearanceSig: string;
  lastSkillSig: string;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  points: number;
  reputation: number;
  wanted: boolean;
  isSelf: boolean;
}

export interface NetBossState {
  bossId: string;
  bossType: BossType;
  level: number;
  hp: number;
  maxHp: number;
  rewardBase: number;
  knockedOut: boolean;
  hostId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  lifeTimer: number;
  attackPhase: string;
  attackX: number;
  attackZ: number;
  attackAngle: number;
  attackProgress: number;
}

export interface NetBossDefeatInfo {
  bossId: string;
  bossType: BossType;
  level: number;
  rewardBase: number;
  arrestedBy: string;
  mvpName: string;
  mvpDmg: number;
  nextBossLevel: number;
}

export interface MultiplayerCallbacks {
  onGotPunched: (fromName: string, fromX: number, fromZ: number, power: number, comboStep: number, canSnatch: boolean) => void;
  onGotArrested: (byName: string) => void;
  onSpawnDroppedWallet: (x: number, z: number, fromName: string) => void;
  onInnocentFriendPunched: (targetPos: THREE.Vector3, targetName: string) => void;
  onBountyArrested: (targetPos: THREE.Vector3, targetName: string) => void;
  onRoomBossSpawned: (boss: NetBossState, playerCount: number) => void;
  onRoomBossSync: (boss: NetBossState, hazards: { x: number; z: number; kind: 'web' | 'venom' }[] | null) => void;
  onRoomBossHp: (hp: number, maxHp: number, fromId: string, fromName: string, damage: number) => void;
  onRoomBossKo: (bossId: string) => void;
  onRoomBossDefeated: (info: NetBossDefeatInfo) => void;
  onRoomBossDespawned: (bossId: string) => void;
  onRoomBossHostChanged: (hostId: string) => void;
  onRoomPowerUpsSnapshot: (list: NetPowerUp[]) => void;
  onRoomPowerUpSpawned: (item: NetPowerUp) => void;
  onRoomPowerUpClaimed: (id: string, powerType: PowerUpType, byId: string, byName: string) => void;
  onServerReset?: (resetEpoch: number, powerUps: NetPowerUp[] | null, fromReconnect: boolean) => void;
  onToast: (msg: string, variant?: 'good' | 'bad' | 'alert' | 'normal') => void;
}

const PEER_COLORS = [0xf472b6, 0x34d399, 0xfbbf24, 0xa78bfa, 0xfb923c, 0x2dd4bf, 0x60a5fa];

export class MultiplayerManager {
  private scene: THREE.Scene;
  private particles: ParticleSystem;
  private audio: AudioManager;
  private npcs: NpcManager;
  private cb: MultiplayerCallbacks;

  private ws: WebSocket | null = null;
  private connected = false;
  private myId = '';
  myName = 'ฮีโร่น้อย';
  myRoom = 'TOWN1';

  private peers = new Map<string, RemotePlayer>();
  private sendTimer = 0;
  private reconnectTimer = 0;
  private hasJoined = false;

  constructor(
    scene: THREE.Scene,
    particles: ParticleSystem,
    audio: AudioManager,
    npcs: NpcManager,
    cb: MultiplayerCallbacks
  ) {
    this.scene = scene;
    this.particles = particles;
    this.audio = audio;
    this.npcs = npcs;
    this.cb = cb;
  }

  isOnline(): boolean {
    return this.connected;
  }

  getMyId(): string {
    return this.myId;
  }

  getPlayerCount(): number {
    return this.connected ? this.peers.size + 1 : 1;
  }

  getAllPlayerPositions(selfPos: THREE.Vector3): THREE.Vector3[] {
    const list: THREE.Vector3[] = [selfPos];
    for (const p of this.peers.values()) {
      list.push(p.pos);
    }
    return list;
  }

  connect(name: string, room: string): void {
    this.myName = name.trim().slice(0, 16) || 'ฮีโร่น้อย';
    this.myRoom = room.trim().toUpperCase().slice(0, 12) || 'TOWN1';
    this.hasJoined = true;
    this.openSocket();
  }

  private openSocket(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.addEventListener('open', () => {
        this.connected = true;
        this.send({ type: 'join', name: this.myName, room: this.myRoom });
      });

      ws.addEventListener('message', (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
          this.handleMessage(msg);
        } catch {
          // ignore
        }
      });

      ws.addEventListener('close', () => {
        this.connected = false;
        this.clearPeers();
        this.reconnectTimer = 4.0;
      });

      ws.addEventListener('error', () => {
        // Silently fall back to offline solo mode if no WS server is attached
        this.connected = false;
      });
    } catch {
      this.connected = false;
    }
  }

  private send(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private clearPeers(): void {
    for (const p of this.peers.values()) {
      this.scene.remove(p.rig.root);
      if (p.carMesh) this.scene.remove(p.carMesh);
      if (p.bossRig) this.scene.remove(p.bossRig.root);
    }
    this.peers.clear();
  }

  private upsertPeer(state: NetPlayerState): void {
    if (state.id === this.myId) return;
    let peer = this.peers.get(state.id);
    if (!peer) {
      const colorIdx = Math.abs(state.id.charCodeAt(state.id.length - 1)) % PEER_COLORS.length;
      const rig = createSDCharacter({ archetype: 'player', shirtColor: PEER_COLORS[colorIdx] });
      rig.root.position.set(state.x, state.y, state.z);
      this.scene.add(rig.root);
      peer = {
        id: state.id,
        state,
        rig,
        bossRig: null,
        carMesh: null,
        carColor: 0x38bdf8,
        pos: new THREE.Vector3(state.x, state.y, state.z),
        yaw: state.yaw,
        lastPunchSeq: state.punchSeq,
        punchAnimTimer: 0,
        hitCooldown: 0,
        lastHat: 'none',
        lastForm: null,
        lastAppearanceSig: '',
        lastSkillSig: '',
      };
      this.peers.set(state.id, peer);
    } else {
      if (state.punchSeq !== peer.lastPunchSeq) {
        peer.lastPunchSeq = state.punchSeq;
        peer.punchAnimTimer = 0.28;
      }
      peer.state = state;
    }

    // Sync peer Boss Transformation 3D rig so friends see each other morph into REAL Bosses!
    const activeBossForm = state.form ?? null;
    if (activeBossForm !== peer.lastForm) {
      peer.lastForm = activeBossForm;
      if (peer.bossRig) {
        this.scene.remove(peer.bossRig.root);
        peer.bossRig = null;
      }
      if (activeBossForm) {
        const bRig = createBossRig(activeBossForm, 1);
        const scaleFix = activeBossForm === 'bandit' ? 0.88 : activeBossForm === 'spider' || activeBossForm === 'dragon' ? 0.72 : 0.78;
        bRig.root.scale.multiplyScalar(scaleFix);
        bRig.root.position.copy(peer.pos);
        bRig.root.rotation.y = peer.yaw;
        this.scene.add(bRig.root);
        peer.bossRig = bRig;
      }
    }

    // Sync peer GTA driven vehicle mesh so friends see each other's cars!
    const isDriving = Boolean(state.drivingCar);
    const desiredCarColor = typeof state.carColor === 'number' ? state.carColor : 0x38bdf8;
    peer.rig.root.visible = !isDriving && !peer.bossRig;
    if (peer.bossRig) peer.bossRig.root.visible = !isDriving;
    if (isDriving) {
      if (!peer.carMesh || peer.carColor !== desiredCarColor) {
        if (peer.carMesh) this.scene.remove(peer.carMesh);
        peer.carColor = desiredCarColor;
        peer.carMesh = createCartoonCar(desiredCarColor, false);
        peer.carMesh.position.copy(peer.pos);
        peer.carMesh.rotation.y = peer.yaw;
        this.scene.add(peer.carMesh);
      }
      peer.carMesh.visible = true;
    } else if (peer.carMesh) {
      peer.carMesh.visible = false;
    }

    // Sync peer visual accessories
    if (peer.rig.cape) peer.rig.cape.visible = state.hasCape;
    if (peer.rig.leftGlove) peer.rig.leftGlove.visible = state.hasGloves;
    if (peer.rig.rightGlove) peer.rig.rightGlove.visible = state.hasGloves;
    if (peer.rig.leftTurboShoe) peer.rig.leftTurboShoe.visible = state.hasTurbo;
    if (peer.rig.rightTurboShoe) peer.rig.rightTurboShoe.visible = state.hasTurbo;
    if (peer.rig.skateboard) peer.rig.skateboard.visible = state.skateboard;
    if (peer.rig.carryBag) peer.rig.carryBag.visible = state.carryingWallet;
    if (peer.rig.headKitten) peer.rig.headKitten.visible = state.carryingKitten;

    if (state.appearance) {
      const sig = `${state.appearance.gender}_${state.appearance.hairStyle}_${state.appearance.hairColor}_${state.appearance.shirtColor}`;
      if (sig !== peer.lastAppearanceSig) {
        peer.lastAppearanceSig = sig;
        peer.rig.setAppearance?.(state.appearance);
      }
    }
    if (state.skillLevels) {
      const sk = state.skillLevels;
      const ssig = `${sk.power ?? 0}_${sk.speed ?? 0}_${sk.fever ?? 0}_${sk.fortune ?? 0}_${sk.max_hearts ?? 0}`;
      if (ssig !== peer.lastSkillSig) {
        peer.lastSkillSig = ssig;
        peer.rig.setSkillVisuals?.(sk);
      }
    }
    if (state.hat !== peer.lastHat) {
      peer.lastHat = state.hat;
      peer.rig.setHat?.(state.hat);
    }
    peer.rig.setDizzy(state.dizzy);
    if (state.dizzy) peer.rig.setMood('dizzy');
    else peer.rig.setMood('happy');
  }

  private handleMessage(msg: Record<string, unknown>): void {
    const type = msg.type;
    if (type === 'welcome') {
      this.myId = String(msg.id ?? '');
      const epoch = Number(msg.resetEpoch ?? 0);
      if (epoch > 0) this.cb.onServerReset?.(epoch, null, true);
    } else if (type === 'room_snapshot') {
      const epoch = Number(msg.resetEpoch ?? 0);
      if (epoch > 0) this.cb.onServerReset?.(epoch, null, true);
      const list = Array.isArray(msg.players) ? (msg.players as NetPlayerState[]) : [];
      this.clearPeers();
      for (const p of list) this.upsertPeer(p);
      this.cb.onToast(
        list.length > 0
          ? `🌐 เชื่อมต่อห้อง "${this.myRoom}" แล้ว! มีเพื่อนออนไลน์ ${list.length + 1} คน`
          : `🌐 เข้าห้อง "${this.myRoom}" แล้ว! (เปิดแท็บใหม่หรือชวนเพื่อนเข้าห้องเดียวกันได้เลย!)`,
        'good'
      );
      if (msg.activeBoss) {
        this.cb.onRoomBossSpawned(msg.activeBoss as NetBossState, list.length + 1);
      }
      if (Array.isArray(msg.powerUps)) {
        this.cb.onRoomPowerUpsSnapshot(msg.powerUps as NetPowerUp[]);
      }
    } else if (type === 'player_joined') {
      const p = msg.player as NetPlayerState;
      if (p) {
        this.upsertPeer(p);
        this.cb.onToast(`👋 ${p.name} เข้ามาในเมืองดีจังทาวน์แล้ว!`, 'good');
      }
    } else if (type === 'player_left') {
      const id = String(msg.id ?? '');
      const existing = this.peers.get(id);
      if (existing) {
        this.scene.remove(existing.rig.root);
        if (existing.carMesh) this.scene.remove(existing.carMesh);
        if (existing.bossRig) this.scene.remove(existing.bossRig.root);
        this.peers.delete(id);
        this.cb.onToast(`🚪 ${existing.state.name} ออกจากห้องแล้ว`, 'normal');
      }
    } else if (type === 'player_state') {
      const p = msg.player as NetPlayerState;
      if (p) this.upsertPeer(p);
    } else if (type === 'got_punched') {
      this.cb.onGotPunched(
        String(msg.fromName ?? 'เพื่อน'),
        Number(msg.fromX ?? 0),
        Number(msg.fromZ ?? 0),
        Number(msg.power ?? 1),
        Number(msg.comboStep ?? 1),
        Boolean(msg.canSnatch)
      );
    } else if (type === 'pvp_fx') {
      const targetId = String(msg.targetId ?? '');
      const peer = this.peers.get(targetId);
      if (peer) {
        this.particles.spawnHitBurst(peer.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), Number(msg.comboStep) === 3);
      }
    } else if (type === 'spawn_dropped_wallet') {
      this.cb.onSpawnDroppedWallet(
        Number(msg.x ?? 0),
        Number(msg.z ?? 0),
        String(msg.fromName ?? 'เพื่อน')
      );
    } else if (type === 'got_arrested') {
      this.cb.onGotArrested(String(msg.byName ?? 'เพื่อน'));
    } else if (type === 'room_notice') {
      this.cb.onToast(String(msg.text ?? ''), 'alert');
    } else if (type === 'player_chat') {
      const id = String(msg.id ?? '');
      const text = String(msg.text ?? '');
      const name = String(msg.name ?? '');
      const peer = this.peers.get(id);
      if (peer) {
        this.npcs.addSpeech(`chat_${id}`, peer.pos, `💬 ${text}`, 'normal', 4.0);
      } else {
        this.cb.onToast(`💬 ${name}: ${text}`, 'normal');
      }
    } else if (type === 'room_boss_spawned' && msg.boss) {
      this.cb.onRoomBossSpawned(msg.boss as NetBossState, Number(msg.playerCount ?? 1));
    } else if (type === 'room_boss_sync' && msg.boss) {
      this.cb.onRoomBossSync(
        msg.boss as NetBossState,
        Array.isArray(msg.hazards) ? (msg.hazards as { x: number; z: number; kind: 'web' | 'venom' }[]) : null
      );
    } else if (type === 'room_boss_hp') {
      this.cb.onRoomBossHp(
        Number(msg.hp ?? 0),
        Number(msg.maxHp ?? 1),
        String(msg.fromId ?? ''),
        String(msg.fromName ?? 'เพื่อน'),
        Number(msg.damage ?? 1)
      );
    } else if (type === 'room_boss_ko') {
      this.cb.onRoomBossKo(String(msg.bossId ?? ''));
    } else if (type === 'room_boss_defeated') {
      this.cb.onRoomBossDefeated(msg as unknown as NetBossDefeatInfo);
    } else if (type === 'room_boss_despawned') {
      this.cb.onRoomBossDespawned(String(msg.bossId ?? ''));
    } else if (type === 'room_boss_host') {
      this.cb.onRoomBossHostChanged(String(msg.hostId ?? ''));
    } else if (type === 'room_powerup_spawned' && msg.powerUp) {
      this.cb.onRoomPowerUpSpawned(msg.powerUp as NetPowerUp);
    } else if (type === 'room_powerup_claimed') {
      this.cb.onRoomPowerUpClaimed(
        String(msg.id ?? ''),
        String(msg.powerType ?? 'speed') as PowerUpType,
        String(msg.byId ?? ''),
        String(msg.byName ?? 'เพื่อน')
      );
    } else if (type === 'server_reset') {
      const epoch = Number(msg.resetEpoch ?? Date.now());
      const list = Array.isArray(msg.powerUps) ? (msg.powerUps as NetPowerUp[]) : [];
      this.cb.onServerReset?.(epoch, list, false);
    }
  }

  claimPowerUp(id: string): boolean {
    if (!this.connected) return false;
    this.send({ type: 'claim_powerup', id });
    return true;
  }

  sendChat(text: string, playerPos: THREE.Vector3): void {
    const clean = text.trim().slice(0, 60);
    if (!clean) return;
    this.npcs.addSpeech('chat_self', playerPos, `💬 ${clean}`, 'good', 3.8);
    this.send({ type: 'chat', text: clean });
  }

  broadcastWalletDropped(pos: THREE.Vector3): void {
    this.send({ type: 'wallet_dropped', x: pos.x, z: pos.z });
  }

  requestSpawnRoomBoss(level: number): boolean {
    if (!this.connected) return false;
    this.send({ type: 'spawn_room_boss', level });
    return true;
  }

  sendBossSync(
    payload: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      lifeTimer: number;
      attackPhase: string;
      attackX: number;
      attackZ: number;
      attackAngle: number;
      attackProgress: number;
    },
    hazards?: { x: number; z: number; kind: 'web' | 'venom' }[]
  ): void {
    if (!this.connected) return;
    this.send({ type: 'boss_sync', ...payload, hazards });
  }

  sendBossHit(damage: number, comboStep: number): boolean {
    if (!this.connected) return false;
    this.send({ type: 'boss_hit', damage, comboStep });
    return true;
  }

  sendBossArrest(): boolean {
    if (!this.connected) return false;
    this.send({ type: 'boss_arrest' });
    return true;
  }

  sendBossDespawn(): void {
    if (!this.connected) return;
    this.send({ type: 'boss_despawn' });
  }

  handlePlayerPunch(payload: PunchHitPayload): boolean {
    if (!this.connected) return false;
    let hitAny = false;
    const canSnatch =
      payload.comboStep === 3 ||
      payload.isDash ||
      payload.activeForm !== null;

    for (const peer of this.peers.values()) {
      if (peer.hitCooldown > 0) continue;
      const dist = Math.hypot(peer.pos.x - payload.hitOrigin.x, peer.pos.z - payload.hitOrigin.z);
      if (dist <= payload.radius + 0.7) {
        hitAny = true;
        peer.hitCooldown = 0.45;
        this.send({
          type: 'punch_player',
          targetId: peer.id,
          power: payload.damage,
          comboStep: payload.comboStep,
          canSnatch,
        });

        this.particles.spawnHitBurst(peer.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), canSnatch);
        const pvpDmg = payload.comboStep === 3 ? 2 : 1;
        this.particles.spawnFloatingText(
          peer.pos,
          payload.comboStep === 3 ? `💥 UPPERCUT! -${pvpDmg} ❤️` : `🥊 POW! -${pvpDmg} ❤️`,
          'pow'
        );
        this.audio.playPunchHit(payload.isHeroGlove || canSnatch, payload.comboStep);

        if (peer.state.wanted) {
          this.cb.onToast(`🎯 ซัดเพื่อนติดค่าหัว "${peer.state.name}"! กด [E] จับส่งตำรวจเลย!`, 'good');
        }
      }
    }
    return hitAny;
  }

  getArrestableWantedPeer(playerPos: THREE.Vector3): RemotePlayer | null {
    for (const peer of this.peers.values()) {
      if (peer.state.wanted && peer.state.dizzy && playerPos.distanceTo(peer.pos) < 3.6) {
        return peer;
      }
    }
    return null;
  }

  tryArrestWantedPeer(playerPos: THREE.Vector3): boolean {
    const target = this.getArrestableWantedPeer(playerPos);
    if (!target) return false;
    target.state.wanted = false;
    target.state.dizzy = false;
    this.send({ type: 'arrest_player', targetId: target.id });
    this.cb.onBountyArrested(target.pos.clone(), target.state.name);
    return true;
  }

  update(
    dt: number,
    player: PlayerController,
    save: SaveManager,
    carryingWallet: boolean,
    carryingKitten: boolean,
    isWanted: boolean,
    drivingCar = false,
    carColor = 0x38bdf8
  ): void {
    // Reconnect gently if disconnected after joining
    if (this.hasJoined && !this.connected) {
      this.reconnectTimer -= dt;
      if (this.reconnectTimer <= 0) {
        this.reconnectTimer = 5.0;
        this.openSocket();
      }
    }

    // Send our own snapshot at 20 Hz
    if (this.connected) {
      this.sendTimer -= dt;
      if (this.sendTimer <= 0) {
        this.sendTimer = 0.05;
        const horizSpeed = Math.hypot(player.velocity.x, player.velocity.z);
        this.send({
          type: 'state',
          state: {
            x: Number(player.position.x.toFixed(2)),
            y: Number(player.position.y.toFixed(2)),
            z: Number(player.position.z.toFixed(2)),
            yaw: Number(player.facingYaw.toFixed(3)),
            speed: Number((horizSpeed / 9.5).toFixed(2)),
            airborne: !player.isGrounded,
            punchSeq: player.punchSeq,
            comboStep: player.comboStep,
            dizzy: player.dizzyTimer > 0,
            skateboard: player.onSkateboard,
            carryingWallet,
            carryingKitten,
            hat: save.data.equippedHat,
            form: player.activeForm,
            hasCape: save.hasItem('hero_cape'),
            hasGloves: save.hasItem('hero_gloves'),
            hasTurbo: save.hasItem('turbo_sneakers'),
            points: save.data.points,
            reputation: save.data.reputation,
            wanted: isWanted,
            hp: player.hp,
            drivingCar,
            carColor,
            appearance: save.data.appearance,
            skillLevels: save.data.skillLevels,
          },
        });
      }
    }

    // Smoothly interpolate all remote SD players at 60 FPS!
    for (const peer of this.peers.values()) {
      if (peer.hitCooldown > 0) peer.hitCooldown -= dt;
      if (peer.punchAnimTimer > 0) peer.punchAnimTimer = Math.max(0, peer.punchAnimTimer - dt);

      const targetPos = new THREE.Vector3(peer.state.x, peer.state.y, peer.state.z);
      peer.pos.lerp(targetPos, Math.min(1, dt * 14));
      peer.yaw = lerpAngle(peer.yaw, peer.state.yaw, Math.min(1, dt * 14));

      peer.rig.root.position.copy(peer.pos);
      peer.rig.root.rotation.y = peer.yaw;
      if (peer.carMesh && peer.carMesh.visible) {
        peer.carMesh.position.set(peer.pos.x, Math.max(0.16, peer.pos.y), peer.pos.z);
        peer.carMesh.rotation.y = peer.yaw;
      }

      if (peer.bossRig && peer.bossRig.root.visible) {
        peer.bossRig.root.position.copy(peer.pos);
        peer.bossRig.root.rotation.y = peer.yaw;
        peer.bossRig.animate(
          dt,
          peer.state.speed,
          peer.state.airborne,
          peer.state.dizzy,
          peer.punchAnimTimer > 0 ? 'charge' : 'none'
        );
      } else {
        const punchProgress = peer.punchAnimTimer > 0 ? 1 - peer.punchAnimTimer / 0.28 : 0;
        peer.rig.animate(
          dt,
          peer.state.speed,
          peer.state.airborne,
          punchProgress,
          peer.state.dizzy,
          peer.state.comboStep,
          peer.state.skateboard,
          false
        );
      }
    }
  }

  getLeaderboard(save: SaveManager, isWanted: boolean): LeaderboardEntry[] {
    const entries: LeaderboardEntry[] = [
      {
        id: this.myId || 'self',
        name: this.myName,
        points: save.data.points,
        reputation: save.data.reputation,
        wanted: isWanted,
        isSelf: true,
      },
    ];
    for (const p of this.peers.values()) {
      entries.push({
        id: p.id,
        name: p.state.name,
        points: p.state.points,
        reputation: p.state.reputation,
        wanted: p.state.wanted,
        isSelf: false,
      });
    }
    entries.sort((a, b) => b.points - a.points);
    return entries.slice(0, 6);
  }

  getAimTargets(): { pos: THREE.Vector3; label: string }[] {
    const out: { pos: THREE.Vector3; label: string }[] = [];
    for (const p of this.peers.values()) {
      out.push({
        pos: p.pos.clone().add(new THREE.Vector3(0, 1.2, 0)),
        label: `👤 ${p.state.name}`,
      });
    }
    return out;
  }

  getMinimapBlips(): MinimapBlip[] {
    const blips: MinimapBlip[] = [];
    for (const p of this.peers.values()) {
      blips.push({
        x: p.pos.x,
        z: p.pos.z,
        color: p.state.wanted ? '#ef4444' : '#22c55e',
        radius: 5.0,
        pulse: p.state.wanted,
      });
    }
    return blips;
  }

  getWorldLabels(): WorldLabel[] {
    const labels: WorldLabel[] = [];
    for (const p of this.peers.values()) {
      const yOffset = p.state.form ? 4.3 : 2.95;
      const peerHp = typeof p.state.hp === 'number' ? Math.max(0, Math.min(8, p.state.hp)) : 5;
      const hearts = peerHp > 0 ? ' ' + '❤️'.repeat(peerHp) : ' 💫KO';
      const formIcon = p.state.form ? BOSS_TYPE_META[p.state.form]?.icon ?? '👑' : null;
      const badge = p.state.wanted
        ? p.state.dizzy
          ? `🎯 [E] จับ ${p.state.name} (+75⭐)!`
          : `🎯 ค่าหัว ${p.state.name}${hearts}`
        : `${p.state.drivingCar ? '🚗' : formIcon ?? '👤'} ${p.state.name}${hearts}`;
      labels.push({
        id: `peer_${p.id}`,
        position: p.pos.clone().add(new THREE.Vector3(0, yOffset, 0)),
        text: badge,
        className: p.state.wanted ? 'mission-thief' : 'mission-peer',
      });
    }
    return labels;
  }
}
