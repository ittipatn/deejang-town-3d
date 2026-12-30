import * as THREE from 'three';
import { InputManager } from './InputManager';
import { AudioManager } from './AudioManager';
import { SaveManager } from './SaveManager';
import { buildTownWorld, WorldData } from './WorldBuilder';
import { lerpAngle, PlayerController } from './PlayerController';
import { TrafficManager } from './TrafficManager';
import { NpcManager } from './NpcManager';
import { MissionManager } from './MissionManager';
import { QuestManager } from './QuestManager';
import { WeatherManager } from './WeatherManager';
import { RaceManager } from './RaceManager';
import { AchievementManager } from './AchievementManager';
import { MultiplayerManager } from './MultiplayerManager';
import { PowerUpManager } from './PowerUpManager';
import { VehicleManager } from './VehicleManager';
import { MonsterManager } from './MonsterManager';
import { GadgetManager, GunKind } from './GadgetManager';
import { ParticleSystem } from './ParticleSystem';
import {
  getBlackMarketItem,
  getShopItem,
  getSkillUpgradeDef,
  getSkillUpgradePrice,
  TOWN_UPGRADES,
} from './ShopSystem';
import { HudController } from '../ui/HudController';
import { ShopModal, ShopTab } from '../ui/ShopModal';
import { GachaModal } from '../ui/GachaModal';
import { AchievementModal } from '../ui/AchievementModal';
import {
  BlackMarketItemId,
  BOSS_FORM_DEFS,
  BOSS_TYPE_ORDER,
  BossType,
  CharacterAppearance,
  ConsumableId,
  GachaEntry,
  GenderId,
  HairStyleId,
  POWER_UP_DEFS,
  ShopItemId,
  SkillUpgradeId,
} from './types';

export class GameEngine {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private skyBgColor = new THREE.Color(0x8fd6ff);
  private fogColor = new THREE.Color(0xbbe7ff);

  private input: InputManager;
  private audio: AudioManager;
  private save: SaveManager;
  private particles: ParticleSystem;
  private world: WorldData;
  private player: PlayerController;
  private traffic: TrafficManager;
  private npcs: NpcManager;
  private quests: QuestManager;
  private weather: WeatherManager;
  private race: RaceManager;
  private achievements: AchievementManager;
  private mp: MultiplayerManager;
  private powerUps: PowerUpManager;
  private vehicles: VehicleManager;
  private monsters: MonsterManager;
  private gadgets: GadgetManager;
  private missions: MissionManager;
  private hud: HudController;
  private shopModal: ShopModal;
  private gachaModal: GachaModal;
  private achModal: AchievementModal;

  private started = false;
  private helpOpen = false;
  private clock = new THREE.Clock();
  private camLookTarget = new THREE.Vector3(0, 1.5, 14);
  private equipUiTimer = 0;

  private shakeIntensity = 0;
  private hitStopTimer = 0;
  private waveCooldown = 0;
  private dayCycleSec = 15;
  private isNight = false;

  // Crosshair Gun Aim Mode state
  private equippedGun: GunKind | null = null;
  private aimRaycaster = new THREE.Raycaster();
  private currentAimDir = new THREE.Vector3(0, 0, 1);
  private lockedTargetLabel: string | null = null;

  private festivalUnlocked = false;
  private statueUnlocked = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = this.skyBgColor;
    this.scene.fog = new THREE.FogExp2(this.fogColor.getHex(), 0.0042);

    this.camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.2, 260);
    this.camera.position.set(0, 8, 26);
    this.applyResponsiveCamera();

    this.hemiLight = new THREE.HemisphereLight(0xfffbeb, 0x6ee7b7, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff7e6, 1.35);
    this.sunLight.position.set(36, 56, 28);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 150;
    const d = 48;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.audio = new AudioManager();
    this.save = new SaveManager();
    this.input = new InputManager(canvas);
    this.particles = new ParticleSystem(this.scene, document.getElementById('world-overlay')!);
    this.hud = new HudController();

    this.world = buildTownWorld(this.scene);
    this.player = new PlayerController(this.scene);
    this.player.syncEquipment(this.save);
    this.traffic = new TrafficManager(this.scene);
    this.npcs = new NpcManager(this.scene, this.world.safeWalkSpots, this.world.policeDropZone);
    this.weather = new WeatherManager(this.scene);
    this.race = new RaceManager(this.scene);
    this.achievements = new AchievementManager(this.save);
    this.achModal = new AchievementModal(this.save);
    this.powerUps = new PowerUpManager(this.scene, this.world.powerUpSpots);
    this.vehicles = new VehicleManager(this.scene);
    this.gadgets = new GadgetManager(this.scene);
    this.monsters = new MonsterManager(this.scene, this.save, this.audio, this.particles, {
      onMonsterDefeated: (reward, name, pos) => {
        const gained = this.missions.rewardExternalGoodDeed(reward, this.player, 18);
        this.particles.spawnFloatingText(pos, `+${gained} ⭐ ปราบ${name}!`, 'good');
        this.hud.showToast(`⚔️ ปราบ ${name} สำเร็จ (นับเป็นทำความดี)! รับ +${gained} ⭐`, 'good');
        this.onScoreUpdated();
      },
      onLootClaimed: (msg, powerUp) => {
        if (powerUp) {
          this.player.applyPowerUp(powerUp, this.save, this.audio, this.particles);
        }
        this.hud.showToast(msg, 'good');
        this.onScoreUpdated();
      },
      onCombatJuice: (shake, hitStop) => {
        this.shakeIntensity = Math.max(this.shakeIntensity, shake);
        this.hitStopTimer = Math.max(this.hitStopTimer, hitStop);
      },
      onMonsterRammedByCar: () => {
        this.vehicles.damageCar(18, this.player, this.particles, this.audio);
      },
    });
    this.monsters.initHiddenChests(this.world.hiddenChestSpots);

    this.vehicles.onTaxiCompleted = (destName) => {
      const gained = this.missions.rewardExternalGoodDeed(70, this.player, 16);
      this.particles.spawnCelebration(this.player.position);
      this.particles.spawnFloatingText(this.player.position, `🚕 +${gained} ⭐ แท็กซี่พลเมืองดี!`, 'good');
      this.audio.playGoodDeed(this.missions.streakCount);
      this.hud.showToast(`🚕 ส่งผู้โดยสารถึง ${destName} สำเร็จ! รับ +${gained} ⭐`, 'good');
      this.onScoreUpdated();
    };

    this.vehicles.onVehicleRampStunt = (pos) => {
      const gained = this.save.addGoodness(15, 1, false);
      this.player.addFever(6, this.save);
      this.particles.spawnFloatingText(pos, `🚗💨 INSANE CAR STUNT! +${gained} ⭐`, 'good');
      this.hud.showToast(`🚗💨 เหินเนินรถสุดมันส์! รับโบนัส +${gained} ⭐`, 'good');
      this.onScoreUpdated();
    };

    this.vehicles.onCarBroken = (wasHeroCar) => {
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.5);
      this.hud.showToast(
        wasHeroCar
          ? '💥 รถฮีโร่พังแล้ว! รอซ่อม 35 วินาที (คราวหน้าแวะอู่ Pay \'n\' Spray ซ่อมก่อนพังนะ!)'
          : '💥 รถพังควันโขมงแล้ว! ต้องเดินต่อหรือหาชิงรถคันใหม่ [E]',
        'bad'
      );
    };

    this.vehicles.onPoliceCarCaughtPlayer = (_pos) => {
      this.npcs.wantedTimer = 0;
      this.npcs.wantedLevel = 0;
      this.npcs.wantedForTheft = false;
      this.npcs.mischiefCount = 0;
      this.vehicles.damageCar(25, this.player, this.particles, this.audio);
      this.vehicles.exitCar(this.player, true);
      this.player.takeHeartDamage(2, this.particles, this.audio, {
        ignoreShield: true,
        label: '🚔 รถตำรวจรวบ! -2 ❤️',
      });
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.55);
      this.hud.showBustedBanner('🚔 โดนรถตำรวจไซเรนรวบ! หัวใจลด -2 ❤️');
      this.hud.showToast('🚔 โดนรถตำรวจไซเรนไล่จับได้! หัวใจลด -2 ❤️ (ล้างดาวตำรวจแล้ว)', 'bad');
      this.onScoreUpdated();
    };

    this.powerUps.onPickedUp = (type) => {
      this.player.applyPowerUp(type, this.save, this.audio, this.particles);
      const def = POWER_UP_DEFS[type];
      this.hud.showToast(`${def.icon} เก็บไอเทม "${def.name}"! ${def.description}`, 'good');
    };
    this.powerUps.onRequestClaim = (id) => this.mp.claimPowerUp(id);

    this.mp = new MultiplayerManager(this.scene, this.particles, this.audio, this.npcs, {
      onGotPunched: (fromName, fromX, fromZ, _power, comboStep) => {
        // PvP ONLY reduces Hearts — NO points, reputation, streak, or wallet loss!
        const fromPos = new THREE.Vector3(fromX, 0, fromZ);
        this.player.applyPvpKnockback(fromPos, comboStep, fromName, this.particles, this.audio);
        this.shakeIntensity = Math.max(this.shakeIntensity, comboStep === 3 ? 0.5 : 0.28);
        const dmg = comboStep === 3 ? 2 : 1;
        this.hud.showToast(`🥊 โดน "${fromName}" ต่อย! (-${dmg} ❤️ เท่านั้น ค่าอื่นไม่ลด)`, 'alert');
      },
      onGotArrested: (byName) => {
        this.npcs.wantedTimer = 0;
        this.npcs.wantedLevel = 0;
        this.npcs.wantedForTheft = false;
        this.npcs.mischiefCount = 0;
        this.audio.playWhistle();
        this.player.takeHeartDamage(2, this.particles, this.audio, {
          ignoreShield: true,
          label: `👮 โดน ${byName} จับ! -2 ❤️`,
        });
        this.hud.showToast(`🚔 โดนเพื่อน "${byName}" จับส่งตำรวจ! หัวใจลด -2 ❤️ (ล้างดาวให้แล้ว)`, 'bad');
        this.onScoreUpdated();
      },
      onSpawnDroppedWallet: (x, z, fromName) => {
        this.missions.spawnDroppedWalletAt(x, z);
        this.hud.showToast(`💰 กระเป๋าเงินจาก "${fromName}" ตกอยู่ใกล้ๆ!`, 'alert');
      },
      onInnocentFriendPunched: () => {
        // Friendly PvP sparring: only costs target's hearts, no karma/reputation penalty!
      },
      onBountyArrested: (targetPos, targetName) => {
        const gained = this.save.addGoodness(75, 1, true);
        this.player.addFever(16, this.save);
        this.audio.playGoodDeed(4);
        this.particles.spawnCelebration(targetPos);
        this.particles.spawnFloatingText(targetPos, `+${gained} ⭐ จับเพื่อนสายป่วน!`, 'good');
        this.hud.showToast(`🎯 จับเพื่อนสายป่วน "${targetName}" ส่งตำรวจสำเร็จ! รับค่าหัว +${gained} ⭐`, 'good');
        this.onScoreUpdated();
      },
      onRoomBossSpawned: (boss, playerCount) => {
        this.missions.spawnSharedBoss(boss, playerCount);
      },
      onRoomBossSync: (boss, hazards) => {
        this.missions.applyRemoteBossSync(boss, hazards);
      },
      onRoomBossHp: (hp, maxHp, fromId, fromName, damage) => {
        this.missions.applyRemoteBossHp(hp, maxHp, fromId, fromName, damage);
      },
      onRoomBossKo: (bossId) => {
        this.missions.applyRemoteBossKo(bossId, this.player);
      },
      onRoomBossDefeated: (info) => {
        this.missions.applyRemoteBossDefeated(info, this.player);
      },
      onRoomBossDespawned: (bossId) => {
        this.missions.applyRemoteBossDespawned(bossId);
      },
      onRoomBossHostChanged: (hostId) => {
        this.missions.setBossHost(hostId);
      },
      onRoomPowerUpsSnapshot: (list) => {
        this.powerUps.syncOnlineSnapshot(list);
      },
      onRoomPowerUpSpawned: (item) => {
        this.powerUps.addOnlinePowerUp(item);
      },
      onRoomPowerUpClaimed: (id, powerType, byId, byName) => {
        this.powerUps.removeOnlinePowerUp(id);
        const def = POWER_UP_DEFS[powerType];
        if (byId === this.mp.getMyId()) {
          this.player.applyPowerUp(powerType, this.save, this.audio, this.particles);
          this.hud.showToast(`${def.icon} แย่งเก็บ "${def.name}" สำเร็จ! ${def.description}`, 'good');
        } else {
          this.hud.showToast(`⚡ "${byName}" ชิงเก็บไอเทม ${def.icon} ${def.name} ไปแล้ว!`, 'alert');
        }
      },
      onServerReset: (resetEpoch, freshPowerUps, fromReconnect) => {
        const wiped = this.save.applyServerResetIfNewer(resetEpoch);
        if (!wiped && fromReconnect) return;
        this.applyFullLocalReset(freshPowerUps);
        this.hud.showToast(
          '🔑 Admin รีเซ็ททั้งเซิร์ฟเวอร์และตัวละครทุกคนใหม่หมดแล้ว! เริ่มผจญภัยใหม่พร้อมกันเลย!',
          'alert'
        );
      },
      onToast: (msg, variant) => this.hud.showToast(msg, variant),
    });

    this.achievements.onUnlocked = (def, bonus) => {
      this.audio.playGoodDeed(5);
      this.particles.spawnCelebration(this.player.position);
      this.hud.showToast(`🏆 ปลดล็อกถ้วยรางวัล "${def.icon} ${def.name}"! รับ +${bonus} ⭐`, 'good');
      this.hud.updateScore(this.save);
    };

    this.weather.onWeatherChanged = (w) => {
      this.hud.updateWeather(w);
      this.npcs.setRainUmbrellas(w === 'rain');
      if (w === 'rain') {
        this.hud.showToast('🌧️ ฝนตกลงมาแล้ว! ชาวเมืองกางร่มน่ารักกันใหญ่เลย', 'normal');
      } else if (w === 'sakura') {
        this.hud.showToast('🌸 ลมพัดกลีบซากุระปลิวทั่วเมืองดีจังทาวน์!', 'good');
      } else if (w === 'rainbow') {
        this.missions.spawnRainbowBonusWallets();
        this.hud.showToast('🌈 สายรุ้งขึ้นหลังฝน! กระเป๋าเงินโบนัสโผล่เพิ่มในเมือง!', 'good');
      }
    };

    this.race.onRaceFinished = (info) => {
      const medalText =
        info.medal === 'gold' ? '🥇 เหรียญทอง!' : info.medal === 'silver' ? '🥈 เหรียญเงิน!' : '🥉 เหรียญทองแดง!';
      const rec = info.isNewRecord ? ' 🎉 สถิติใหม่!' : '';
      this.particles.spawnFloatingText(this.player.position, `${medalText} +${info.reward} ⭐`, 'good');
      this.hud.showToast(
        `🏁 เข้าเส้นชัยใน ${info.elapsed.toFixed(2)} วิ! ${medalText}${rec} รับ +${info.reward} ⭐`,
        'good'
      );
      this.onScoreUpdated();
    };

    this.quests = new QuestManager(this.save);
    this.quests.onQuestCompleted = (q, bonus) => {
      this.audio.playGoodDeed(4);
      this.player.addFever(25, this.save);
      this.particles.spawnCelebration(this.player.position);
      this.particles.spawnFloatingText(this.player.position, `📋 ภารกิจสำเร็จ! +${bonus} ⭐`, 'good');
      this.hud.showToast(`📋 ภารกิจ "${q.title}" สำเร็จ! รับโบนัส +${bonus} ⭐ +25% เกจแปลงร่าง!`, 'good');
      this.onScoreUpdated();
    };

    this.shopModal = new ShopModal(
      this.save,
      (itemId) => this.purchaseItem(itemId),
      (skillId) => this.upgradeSkill(skillId),
      (level) => this.upgradeTown(level),
      (bmId) => this.purchaseBlackMarketItem(bmId)
    );

    this.gachaModal = new GachaModal(
      this.save,
      (entry, isNew) => this.handleGachaResult(entry, isNew),
      (msg) => {
        this.player.syncEquipment(this.save);
        this.audio.playPickup();
        if (msg) this.hud.showToast(msg, 'alert');
      }
    );

    this.missions = new MissionManager(
      this.scene,
      this.world,
      this.save,
      this.audio,
      this.particles,
      this.npcs,
      {
        onScoreChanged: () => this.onScoreUpdated(),
        onToast: (msg, variant) => this.hud.showToast(msg, variant),
        onOpenShop: (tab) => this.openShop(tab),
        onOpenGacha: () => this.openGacha(),
        onCombatJuice: (shake, hitStop) => {
          this.shakeIntensity = Math.max(this.shakeIntensity, shake);
          this.hitStopTimer = Math.max(this.hitStopTimer, hitStop);
        },
        onQuestEvent: (type, amount, abs) => {
          this.quests.recordEvent(type, amount, abs);
          this.hud.updateQuests(this.quests.quests, this.save.data.questsCompleted);
        },
        onBossDefeatedDrop: (pos, level) => {
          // Boss rare loot drop chance (60% on Lv.1, 85% on Lv.2+, plus 45% bonus 2nd chest on Lv.3+)
          if (Math.random() < (level >= 2 ? 0.85 : 0.6)) {
            this.monsters.spawnRareLootDrop(pos.clone().add(new THREE.Vector3(1.4, 0, 0)), true);
            this.hud.showToast('🎁 บอสดรอปกล่องสมบัติแรร์สีม่วง! รีบวิ่งไปเก็บเลย!', 'good');
          }
          if (level >= 3 && Math.random() < 0.45) {
            this.monsters.spawnRareLootDrop(pos.clone().add(new THREE.Vector3(-1.4, 0, 0.8)), true);
          }
        },
        requestSpawnRoomBoss: (level) => this.mp.requestSpawnRoomBoss(level),
        sendBossSync: (payload, hazards) => this.mp.sendBossSync(payload, hazards),
        sendBossHit: (damage, comboStep) => this.mp.sendBossHit(damage, comboStep),
        sendBossArrest: () => this.mp.sendBossArrest(),
        sendBossDespawn: () => this.mp.sendBossDespawn(),
        getAllPlayerPositions: () => this.mp.getAllPlayerPositions(this.player.position),
        getMyNetId: () => this.mp.getMyId(),
        isNightTime: () => this.isNight,
      }
    );

    this.hud.initHeroForms(
      (formId) => this.selectOrTransformForm(formId),
      () => this.activateSelectedForm()
    );

    this.hud.onGadgetClick = (action) => {
      if (!this.started || this.input.isModalOpen()) return;
      if (action === 'stop_sign') this.input.onUseStopSign?.();
      else if (action === 'skateboard') this.input.onToggleSkateboard?.();
      else if (action === 'hero_car') this.input.onSummonCar?.();
      else if (action === 'water_blaster') this.toggleGunMode('water');
      else if (action === 'star_blaster') this.toggleGunMode('star');
      else if (action === 'smoke_bomb') this.input.onUseSmokeBomb?.();
      else if (action === 'banana_trap') this.input.onDropBanana?.();
      else if (action === 'heal_potion') this.input.onUseHealPotion?.();
    };

    this.bindGameplayCallbacks();
    this.bindUiButtons();
    this.syncTownProgression(true);
    this.hud.updateScore(this.save);
    this.hud.updateQuests(this.quests.quests, this.save.data.questsCompleted);
    this.hud.updateEquipped(this.save, 0, 0, false);

    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.onResize(), 180));
    this.animate();
  }

  private applyFullLocalReset(freshPowerUps: { id: string; type: 'speed' | 'thunder' | 'shield' | 'magnet' | 'fever'; x: number; z: number }[] | null): void {
    this.missions.forceClearBoss();
    this.vehicles.exitCar(this.player, true);
    this.vehicles.heroCarSavedHp = 145;
    this.vehicles.heroCarRepairCooldown = 0;
    this.npcs.clearWanted();
    if (freshPowerUps) this.powerUps.syncOnlineSnapshot(freshPowerUps);

    this.equippedGun = null;
    this.player.rig.setHeldGun?.(null);
    if (this.player.activeForm) this.player.endHeroForm();
    this.player.hp = 5;
    this.player.maxHp = 5;
    this.player.koTimer = 0;
    this.player.feverGauge = 0;
    this.player.position.set(0, 0, 14);
    this.player.velocity.set(0, 0, 0);
    this.player.syncEquipment(this.save);
    this.syncTownProgression(true);
    this.onScoreUpdated();
    this.syncCharacterCreatorUi?.();
  }

  private syncCharacterCreatorUi?: () => void;

  private openShop(tab?: ShopTab): void {
    if (this.gachaModal.isOpen) this.gachaModal.close();
    if (this.achModal.isOpen) this.achModal.close();
    if (this.helpOpen) this.setHelpOpen(false);
    this.shopModal.open(tab);
  }

  private openGacha(): void {
    if (this.shopModal.isOpen) this.shopModal.close();
    if (this.achModal.isOpen) this.achModal.close();
    if (this.helpOpen) this.setHelpOpen(false);
    this.gachaModal.open();
  }

  private selectOrTransformForm(bossType: BossType): void {
    const def = BOSS_FORM_DEFS[bossType];
    if (!this.save.hasBossForm(bossType)) {
      this.hud.showToast(
        `🔒 ยังไม่มีไอเทมแปลงร่างบอส ${def.icon} ${def.name}! ปราบบอสตัวนี้ให้ได้ก่อนนะ (คลิกป้ายอีเวนต์ด้านบนเพื่อเรียกบอส)`,
        'alert'
      );
      return;
    }
    this.save.setSelectedBossForm(bossType);
    if (this.player.feverGauge >= 100 && !this.player.activeForm) {
      this.activateSelectedForm();
    } else {
      this.hud.showToast(`เลือกร่างบอส ${def.icon} ${def.name} — ท่าไม้ตาย: ${def.skillName}`, 'normal');
    }
  }

  private triggerActiveBossSkill(): void {
    if (!this.player.activeForm || this.vehicles.isDriving) return;
    if (this.player.triggerBossSkill(this.save, this.audio, this.particles)) {
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.52);
    }
  }

  private activateSelectedForm(): void {
    this.audio.unlock();
    // If already transformed into a Boss, clicking the button or pressing [V] fires the Boss's Signature Move!
    if (this.player.activeForm) {
      this.triggerActiveBossSkill();
      return;
    }
    if (this.vehicles.isDriving) {
      this.hud.showToast('🚗 ลงจากรถ [E] ก่อนแปลงร่างเป็นบอสนะ!', 'alert');
      return;
    }
    const formId = this.save.data.selectedBossForm ?? this.save.data.unlockedBossForms[0] ?? null;
    if (!formId) {
      this.hud.showToast('👑 ยังไม่มีไอเทมแปลงร่างบอส! ปราบบอสในเมืองเพื่อรับไอเทมแปลงร่างตัวนั้นก่อนนะ!', 'alert');
      return;
    }
    if (this.player.activateBossForm(formId, this.save, this.audio, this.particles)) {
      const def = BOSS_FORM_DEFS[formId];
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.6);
      this.hud.showToast(`${def.icon} แปลงร่างบอส ${def.name}! กด [C] หรือ [V] ใช้ท่า "${def.skillName}"!`, 'good');
      this.quests.recordEvent('transform_hero', 1);
      this.hud.updateQuests(this.quests.quests, this.save.data.questsCompleted);
    } else {
      this.hud.showToast(`⚡ เกจแปลงร่างบอสยังไม่เต็ม (${Math.floor(this.player.feverGauge)}%) ทำความดีหรือตีมอนเพิ่มเลย!`, 'alert');
    }
  }

  private onScoreUpdated(): void {
    this.achievements.checkAll();
    this.hud.updateScore(this.save);
    this.hud.updateQuests(this.quests.quests, this.save.data.questsCompleted);
    this.syncTownProgression(false);
  }

  private syncTownProgression(silent: boolean): void {
    const rep = this.save.data.reputation;
    if (rep >= 250) {
      this.world.festivalGroup.visible = true;
      if (!this.festivalUnlocked && !silent) {
        this.audio.playGoodDeed(3);
        this.hud.showToast('🎉 ชื่อเสียงครบ 250! ชาวเมืองจัดลูกโป่งและธงเทศกาลฉลองให้คุณกลางจัตุรัส!', 'good');
      }
      this.festivalUnlocked = true;
    } else {
      this.world.festivalGroup.visible = false;
      this.festivalUnlocked = false;
    }

    if (rep >= 600) {
      this.world.heroStatue.visible = true;
      if (!this.statueUnlocked && !silent) {
        this.audio.playGoodDeed(5);
        this.particles.spawnCelebration(this.world.heroStatue.position);
        this.hud.showToast('🏆 ชื่อเสียงครบ 600! ชาวเมืองสร้าง "รูปปั้นฮีโร่ทองคำ" ให้คุณกลางสวนสาธารณะ!', 'good');
      }
      this.statueUnlocked = true;
    } else {
      this.world.heroStatue.visible = false;
      this.statueUnlocked = false;
    }

    // Town Level Landmarks (Purchased in Town tab!)
    const tlv = this.save.data.townLevel;
    this.world.ferrisWheel.visible = tlv >= 2;
    this.world.starHoops.visible = tlv >= 3;
    this.world.catParkGroup.visible = tlv >= 4;
    this.world.heroHqTower.visible = tlv >= 5;
  }

  private toggleGunMode(specific?: GunKind): void {
    this.audio.unlock();
    const hasStar = this.save.hasItem('star_blaster');
    const hasWater = this.save.hasItem('water_blaster');
    if (!hasStar && !hasWater) {
      this.hud.showToast('🔫 กระสุนปืนหมดแล้ว! ซื้อเติมปืนฉีดน้ำ (120⭐) หรือสตาร์บลาสเตอร์ (220⭐) ที่ร้าน [B]', 'alert');
      return;
    }

    if (specific) {
      if (specific === 'star' && !hasStar) return;
      if (specific === 'water' && !hasWater) return;
      this.equippedGun = this.equippedGun === specific ? null : specific;
    } else {
      if (this.equippedGun) {
        this.equippedGun = null;
      } else {
        this.equippedGun = hasStar ? 'star' : 'water';
      }
    }

    this.player.rig.setHeldGun?.(this.equippedGun);
    this.audio.playPickup();
    if (this.equippedGun) {
      const gunName = this.equippedGun === 'star' ? '🌟 ปืนสตาร์บลาสเตอร์' : '🔫 ปืนฉีดน้ำแรงดันสูง';
      this.hud.showToast(`🎯 ถือ ${gunName} แล้ว! เล็งเป้า Crosshair กลางจอแล้วคลิกซ้าย / [F] ยิงรัวได้เลย!`, 'good');
    } else {
      this.hud.showToast('🥊 เก็บปืนแล้ว (กลับสู่โหมดต่อยหมัด)', 'normal');
    }
  }

  private computeCrosshairAim(): void {
    if (!this.equippedGun) {
      this.lockedTargetLabel = null;
      return;
    }
    const muzzle = this.player.position.clone().add(new THREE.Vector3(0, 1.35, 0));
    const xhairNdc = new THREE.Vector2(0, 0.08); // matches CSS top: 46%, left: 50%

    // 1. Magnetic Auto-Aim Assist: find closest shootable enemy inside Crosshair cone!
    const candidates = [
      ...this.missions.getAimTargets(),
      ...this.monsters.getAimTargets(),
      ...this.mp.getAimTargets(),
    ];
    let bestTarget: { pos: THREE.Vector3; label: string } | null = null;
    let bestScore = 0.16; // generous ~16% screen cone for super easy aiming!
    const proj = new THREE.Vector3();

    for (const c of candidates) {
      const worldDist = muzzle.distanceTo(c.pos);
      if (worldDist > 52 || worldDist < 0.8) continue;
      proj.copy(c.pos).project(this.camera);
      if (proj.z > 1 || proj.z < -1) continue;
      const ndcDist = Math.hypot(proj.x - xhairNdc.x, proj.y - xhairNdc.y);
      if (ndcDist < bestScore) {
        bestScore = ndcDist;
        bestTarget = c;
      }
    }

    if (bestTarget) {
      this.lockedTargetLabel = bestTarget.label;
      this.currentAimDir.copy(bestTarget.pos).sub(muzzle).normalize();
      return;
    }

    // 2. Free 3D Crosshair Raycast (shoots straight wherever the reticle points!)
    this.lockedTargetLabel = null;
    this.aimRaycaster.setFromCamera(xhairNdc, this.camera);
    const ray = this.aimRaycaster.ray;
    const aimPoint = new THREE.Vector3();
    if (ray.direction.y < -0.02) {
      const tFloor = (1.1 - ray.origin.y) / ray.direction.y;
      if (tFloor > 2 && tFloor < 65) {
        aimPoint.copy(ray.origin).addScaledVector(ray.direction, tFloor);
      } else {
        aimPoint.copy(ray.origin).addScaledVector(ray.direction, 45);
      }
    } else {
      aimPoint.copy(ray.origin).addScaledVector(ray.direction, 45);
    }
    this.currentAimDir.copy(aimPoint).sub(muzzle);
    if (this.currentAimDir.lengthSq() < 0.01) {
      this.currentAimDir.set(Math.sin(this.player.facingYaw), 0, Math.cos(this.player.facingYaw));
    } else {
      this.currentAimDir.normalize();
    }
  }

  private fireEquippedGun(): void {
    if (!this.equippedGun || this.player.isKnockedOut()) return;
    const gunId: ConsumableId = this.equippedGun === 'star' ? 'star_blaster' : 'water_blaster';
    if (this.save.getCharges(gunId) <= 0) {
      this.equippedGun = null;
      this.player.rig.setHeldGun?.(null);
      this.hud.showToast('🔫 กระสุนหมดแล้ว! แวะซื้อเติมได้ที่ร้าน Hero Shop [B]', 'alert');
      return;
    }
    this.computeCrosshairAim();
    // Face aim direction cleanly on foot when firing!
    if (!this.vehicles.isDriving) {
      this.player.facingYaw = Math.atan2(this.currentAimDir.x, this.currentAimDir.z);
    }
    const powerSkill = this.save.getSkillLevel('power');
    const baseDmg = this.equippedGun === 'star' ? 3 : 2;
    const dmg = baseDmg + Math.floor(powerSkill / 2);
    if (
      this.gadgets.fireGunBolt(
        this.player.position,
        this.currentAimDir,
        this.equippedGun,
        dmg,
        this.audio,
        this.particles
      )
    ) {
      this.save.consumeCharge(gunId);
      this.hud.triggerCrosshairRecoil();
      this.shakeIntensity = Math.max(this.shakeIntensity, this.equippedGun === 'star' ? 0.14 : 0.08);
      const remaining = this.save.getCharges(gunId);
      if (remaining <= 0) {
        const label = this.equippedGun === 'star' ? '🌟 พลังงานสตาร์บลาสเตอร์' : '🔫 น้ำในปืนฉีดน้ำ';
        this.equippedGun = null;
        this.player.rig.setHeldGun?.(null);
        this.hud.showToast(`${label}หมดแล้ว! ซื้อเติมได้ที่ร้าน Hero Shop [B]`, 'alert');
      }
    }
  }

  private bindGameplayCallbacks(): void {
    this.input.isModalOpen = () =>
      !this.started || this.shopModal.isOpen || this.gachaModal.isOpen || this.achModal.isOpen || this.helpOpen;

    this.input.onJumpEdge = () => {
      this.audio.unlock();
      if (this.vehicles.isDriving) {
        this.audio.playCarHorn();
        this.particles.spawnFloatingText(this.player.position, '📯 ปิ๊นๆ!', 'good');
        return;
      }
      this.player.triggerJump(this.audio, this.particles);
    };

    this.input.onPunch = () => {
      this.audio.unlock();
      if (this.equippedGun) {
        this.fireEquippedGun();
        return;
      }
      if (this.vehicles.isDriving) {
        this.audio.playCarHorn();
        return;
      }
      if (this.input.isSprinting() && this.player.dashCooldown <= 0 && (this.player.stamina >= 22 || this.player.activeForm === 'shark')) {
        this.player.triggerDash(this.audio, this.particles);
      } else {
        this.player.triggerPunch(this.audio);
      }
    };

    this.input.onDash = () => {
      this.audio.unlock();
      if (this.vehicles.isDriving) return;
      if (this.player.activeForm) {
        this.triggerActiveBossSkill();
        return;
      }
      this.player.triggerDash(this.audio, this.particles);
    };

    this.input.onInteract = () => {
      this.audio.unlock();
      // 0. GTA Vehicle Mode: Pay 'n' Spray repaint (ANY garage!) OR Exit Car!
      if (this.vehicles.isDriving) {
        const nearGarage = this.world.payNSprayZones.some((z) => this.player.position.distanceTo(z) < 6.6);
        if (nearGarage) {
          if (!this.save.spendPoints(50)) {
            this.hud.showToast("🎨 ต้องใช้ 50 ⭐ ในการพ่นสีซ่อมรถ+ล้างดาวที่อู่ Pay 'n' Spray!", 'alert');
            return;
          }
          this.vehicles.repaintCar(this.particles, this.audio);
          this.npcs.clearWanted('spray');
          this.hud.showToast("🎨 ซ่อมรถเต็ม 100% + พ่นสีใหม่ + ล้างดาวตำรวจเกลี้ยง (50 ⭐)", 'good');
          this.onScoreUpdated();
          return;
        }
        this.vehicles.exitCar(this.player, true);
        this.hud.showToast('🚶 ลงจากรถแล้ว!', 'normal');
        return;
      }

      // 1. Bounty Hunter Arrest of dizzy Wanted friend!
      if (this.mp.tryArrestWantedPeer(this.player.position)) {
        return;
      }
      // 2. Start Checkpoint Ring Race!
      if (!this.race.active && this.player.position.distanceTo(this.race.startPos) < 3.5) {
        this.race.startRace(this.audio);
        this.hud.showToast('🏁 เริ่มแข่งลอดห่วง 12 จุด! ขี่สเก็ต [T] หรือแปลงร่างแฟลชแดช [2] ซิ่งเลย!', 'good');
        return;
      }
      // 3. GTA Carjack passing Traffic Car (when no mission prompt & not escorting)!
      if (!this.missions.activeEscort && !this.missions.getPromptForPlayer(this.player.position)) {
        const targetCar = this.traffic.findCarjackTarget(this.player.position, 4.5);
        if (targetCar) {
          if (this.race.active) {
            this.race.cancelRace();
            this.hud.showToast('🏁 ยกเลิกการแข่งลอดห่วง (ห้ามใช้รถยนต์ในการแข่งวิ่ง/สเก็ต!)', 'alert');
          }
          const stolen = this.traffic.hijackCar(targetCar);
          this.vehicles.enterCar(stolen.pos, stolen.yaw, stolen.color, true, this.player, this.audio);
          this.input.manualLookTimer = 0;
          this.missions.breakStreak();
          this.save.data.reputation -= 45;
          this.save.save();
          this.npcs.addWantedHeat(2, this.player.position, this.audio, true, '🚨 เฮ้ย! ขโมยรถชาวบ้าน! ว.เรียกกำลังเสริม!');
          this.particles.spawnFloatingText(this.player.position, '🚗 ชิงรถซิ่ง! (+2 ★ ดาวตำรวจ)', 'bad');
          this.hud.showToast("🚗 ชิงรถซิ่งสไตล์ GTA! (-45 ชื่อเสียง & +2★) กด [Y] แท็กซี่ / ขับเข้าอู่ Pay 'n' Spray ล้างดาว!", 'bad');
          this.onScoreUpdated();
          return;
        }
      }
      this.missions.handleInteract(this.player);
    };

    this.input.onSummonCar = () => {
      this.audio.unlock();
      if (!this.save.hasItem('hero_car')) {
        this.hud.showToast('🚙 ยังไม่มีรถสปอร์ตฮีโร่! ซื้อได้ที่ร้าน Hero Shop [B] (850 ⭐)', 'alert');
        return;
      }
      if (this.vehicles.isDriving) {
        this.vehicles.exitCar(this.player, true);
        this.hud.showToast('🚙 เก็บรถสปอร์ตฮีโร่เข้าโรงรถแล้ว', 'normal');
        return;
      }
      if (this.missions.activeEscort) {
        this.hud.showToast('🚦 กำลังจูงมือพาข้ามถนนอยู่ ห้ามเรียกรถนะ!', 'alert');
        return;
      }
      if (this.vehicles.heroCarRepairCooldown > 0) {
        this.hud.showToast(`🔧 รถฮีโร่พังกำลังซ่อมอยู่! รออีก ${Math.ceil(this.vehicles.heroCarRepairCooldown)} วินาที`, 'alert');
        return;
      }
      if (this.race.active) {
        this.race.cancelRace();
        this.hud.showToast('🏁 ยกเลิกการแข่งลอดห่วง (ห้ามใช้รถยนต์ในการแข่งวิ่ง/สเก็ต!)', 'alert');
      }
      this.vehicles.enterCar(this.player.position, this.player.facingYaw, 0x38bdf8, false, this.player, this.audio);
      this.input.manualLookTimer = 0;
      this.particles.spawnCelebration(this.player.position);
      this.hud.showToast('🚙 เรียกรถสปอร์ตฮีโร่! (WASD ขับ • Shift ไนโตร • Y แท็กซี่ • ระวังรถพัง!)', 'good');
    };

    this.input.onStartTaxi = () => {
      this.audio.unlock();
      if (!this.vehicles.isDriving) {
        this.hud.showToast('🚕 ต้องนั่งอยู่ในรถก่อนถึงจะกด [Y] รับจ๊อบแท็กซี่ได้นะ! (ชิงรถ [E] หรือเรียกรถฮีโร่ [J])', 'alert');
        return;
      }
      const dest = this.vehicles.startTaxiJob(this.audio);
      if (dest) {
        this.hud.showToast(`🚕 รับผู้โดยสารแล้ว! ซิ่งไปส่งที่ ${dest} ภายใน 45 วิ (+70 ⭐)`, 'good');
      } else {
        this.hud.showToast('🚕 กำลังส่งผู้โดยสารอยู่แล้ว! ดูจุดสีเหลืองบนแผนที่เลย', 'normal');
      }
    };

    this.input.onFireWaterBlaster = () => {
      this.toggleGunMode();
    };

    this.input.onDropBanana = () => {
      this.audio.unlock();
      if (!this.save.hasBlackMarketItem('banana_trap')) {
        this.hud.showToast('🍌 เปลือกกล้วยหมดแล้ว! ซื้อเติมได้ที่แท็บ "🕶️ ตลาดมืด" ในร้าน [B] (85 ⭐)', 'alert');
        return;
      }
      if (this.gadgets.dropBananaPeel(this.player.position, this.audio, this.particles)) {
        this.save.consumeCharge('banana_trap');
        const left = this.save.getCharges('banana_trap');
        if (left === 0) {
          this.hud.showToast('🍌 เปลือกกล้วยหมดแล้ว! ซื้อเติมใหม่ได้ที่ตลาดมืด [B]', 'alert');
        }
      }
    };

    this.input.onUseHealPotion = () => {
      this.audio.unlock();
      const res = this.player.useHealPotion(this.save, this.audio, this.particles);
      if (res === 'healed') {
        const left = this.save.getCharges('heal_potion');
        this.hud.showToast(`🍰 กินขนมฟื้นหัวใจ +2 ❤️! (${this.player.hp}/${this.player.maxHp} ❤️ • เหลือ ${left} ชิ้น)`, 'good');
      } else if (res === 'full') {
        this.hud.showToast('💖 หัวใจเต็มอยู่แล้ว! เก็บขนมไว้กินตอนบาดเจ็บนะ', 'normal');
      } else if (res === 'empty') {
        this.hud.showToast('🍰 ไม่มีขนมฟื้นหัวใจ! ซื้อได้ที่ร้าน Hero Shop [B] (110 ⭐ ได้ 3 ชิ้น)', 'alert');
      }
    };

    this.input.onWave = () => {
      this.audio.unlock();
      this.player.triggerCheer();
      const greeted = this.npcs.greetNearbyCivilians(this.player.position);
      if (greeted > 0 && this.waveCooldown <= 0) {
        this.waveCooldown = 12.0;
        const bonus = this.save.addGoodness(Math.min(15, 5 * greeted), 1, false);
        this.player.addFever(Math.min(10, 4 * greeted), this.save);
        this.audio.playPickup();
        this.particles.spawnFloatingText(this.player.position, `👋 ทักทายชาวบ้าน +${bonus} ⭐`, 'good');
        this.onScoreUpdated();
      } else {
        this.particles.spawnFloatingText(this.player.position, '👋 สวัสดีดีจังทาวน์!', 'good');
      }
    };

    this.input.onSecondaryAction = () => {
      this.audio.unlock();
      this.missions.handleSecondaryAction(this.player);
    };

    this.input.onSelectForm = (idx) => {
      const bossType = BOSS_TYPE_ORDER[idx];
      if (bossType) this.selectOrTransformForm(bossType);
    };

    this.input.onActivateForm = () => this.activateSelectedForm();

    this.input.onUseStopSign = () => {
      this.audio.unlock();
      if (!this.save.hasItem('stop_sign')) {
        this.hud.showToast('🛑 ป้ายหยุดรถหมดแล้ว! ซื้อเติมได้ที่ร้าน Hero Shop [B] (95 ⭐)', 'alert');
        return;
      }
      if (this.player.triggerStopSign(this.save, this.audio)) {
        const left = this.save.getCharges('stop_sign');
        this.particles.spawnFloatingText(this.player.position, `🛑 หยุดรถทั้งเมือง! (เหลือ ${left})`, 'good');
        this.hud.showToast(`🛑 ชูป้ายหยุดรถวิเศษ! รถหยุด 6 วินาที (เหลือ ${left} ครั้ง)`, 'good');
      }
    };

    this.input.onUseSmokeBomb = () => {
      this.audio.unlock();
      if (!this.save.hasBlackMarketItem('smoke_bomb')) {
        this.hud.showToast('💨 ระเบิดควันหมดแล้ว! ซื้อเติมได้ที่แท็บ "🕶️ ตลาดมืด" ในร้าน [B] (110 ⭐)', 'alert');
        return;
      }
      if (this.player.triggerSmokeBomb(this.save, this.audio, this.particles)) {
        const left = this.save.getCharges('smoke_bomb');
        const cleared = this.npcs.clearWanted('smoke');
        if (!cleared) {
          this.hud.showToast(`💨 ปาระเบิดควันเท่ๆ! (เหลือ ${left} ลูก)`, 'good');
        }
      }
    };

    this.input.onToggleSkateboard = () => {
      this.audio.unlock();
      if (!this.save.hasItem('skateboard')) {
        this.hud.showToast('🛹 ยังไม่มีสเก็ตบอร์ด! ซื้อได้ที่ร้าน Hero Shop [B] (260 ⭐)', 'alert');
        return;
      }
      if (this.player.toggleSkateboard(this.save, this.audio)) {
        this.hud.showToast(
          this.player.onSkateboard ? '🛹 ขึ้นขี่สเก็ตบอร์ดซิ่ง! ลองวิ่งขึ้นเนินกระโดดดูสิ!' : '👟 ลงจากสเก็ตบอร์ดแล้ว',
          'normal'
        );
        this.hud.updateEquipped(
          this.save,
          this.player.stopSignActiveTimer,
          this.player.stopSignCooldown,
          this.player.onSkateboard
        );
      }
    };

    this.input.onToggleShop = () => {
      if (!this.started) return;
      if (this.gachaModal.isOpen) this.gachaModal.close();
      if (this.achModal.isOpen) this.achModal.close();
      if (this.helpOpen) this.setHelpOpen(false);
      this.shopModal.toggle();
    };

    this.input.onToggleGacha = () => {
      if (!this.started) return;
      if (this.shopModal.isOpen) this.shopModal.close();
      if (this.achModal.isOpen) this.achModal.close();
      if (this.helpOpen) this.setHelpOpen(false);
      this.gachaModal.toggle();
    };

    this.input.onToggleAchievements = () => {
      if (!this.started) return;
      if (this.shopModal.isOpen) this.shopModal.close();
      if (this.gachaModal.isOpen) this.gachaModal.close();
      if (this.helpOpen) this.setHelpOpen(false);
      this.achModal.toggle();
    };

    this.input.onToggleHelp = () => {
      if (this.shopModal.isOpen) this.shopModal.close();
      if (this.gachaModal.isOpen) this.gachaModal.close();
      if (this.achModal.isOpen) this.achModal.close();
      if (this.helpOpen) this.setHelpOpen(false);
    };

    this.player.onRampStunt = (pos) => {
      const base = this.save.data.townLevel >= 3 ? 15 : 8;
      const bonus = this.save.addGoodness(base, 1, false);
      this.player.addFever(5, this.save);
      this.quests.recordEvent('ramp_stunt', 1);
      this.onScoreUpdated();
      this.particles.spawnFloatingText(
        pos,
        this.save.data.townLevel >= 3 ? `⭐ +${bonus} ลอดห่วงดาวสุดเท่!` : `🛹 +${bonus} ⭐ ท่าผาดโผน!`,
        'good'
      );
    };

    this.player.onTransformChanged = (form) => {
      if (!form) {
        this.hud.showToast('✨ หมดเวลาร่างบอสแล้ว ทำความดีหรือตีมอนสะสมเกจใหม่นะ!', 'normal');
      }
    };

    this.player.onBossSkillHit = (payload) => {
      const hitMon = this.monsters.damageMonsterAt(
        payload.origin,
        payload.radius,
        payload.damage,
        this.player.position,
        3,
        payload.label
      );
      const hitMission = this.missions.damageEnemiesByBossSkill(payload, this.player);
      const hitPeer = this.mp.handlePlayerPunch({
        hitOrigin: payload.origin,
        radius: payload.radius,
        damage: payload.damage,
        isHeroGlove: true,
        comboStep: 3,
        isDash: false,
        activeForm: this.player.activeForm,
      });
      this.missions.handleMischiefPropPunch(payload.origin, payload.radius, this.player.position);
      if (hitMon || hitMission || hitPeer) {
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.35);
      }
    };

    this.player.onPetAttack = (petId, targetPos, damage) => {
      // Pets ONLY attack Bosses & Wild Monsters — NEVER Thieves, Civilians, or Players!
      const hitBoss = this.missions.applyPetAttack(petId, targetPos, damage, this.player);
      if (!hitBoss) {
        this.monsters.damageMonsterAt(targetPos, 2.2, damage, this.player.position, 1, '🐾 สัตว์ช่วยสู้!');
      }
    };

    this.player.onPunchHitFrame = (payload) => {
      const hitEnemy = this.missions.handlePlayerPunch(payload, this.player);
      const hitMonster = this.monsters.handlePlayerPunch(payload, this.player.position);
      const hitPeer = this.mp.handlePlayerPunch(payload);
      if (hitPeer) {
        this.shakeIntensity = Math.max(this.shakeIntensity, payload.comboStep === 3 ? 0.45 : 0.25);
      }
      if (!hitEnemy && !hitMonster && !hitPeer) {
        const hitCiv = this.npcs.handlePlayerPunch(
          payload.hitOrigin,
          payload.radius,
          this.player.position,
          payload.isHeroGlove || payload.activeForm !== null,
          this.particles,
          this.audio
        );
        if (hitCiv) {
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.24);
          return;
        }
        // Smash town props (Hydrants, Vending Machines, Trash Bins) for mischief!
        if (this.missions.handleMischiefPropPunch(payload.hitOrigin, payload.radius, this.player.position)) {
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.28);
          return;
        }
        // Punch passing cars for mischief coins!
        const carHitPos = this.traffic.checkCarPunched(payload.hitOrigin, payload.radius);
        if (carHitPos) {
          this.missions.breakStreak();
          this.save.addStolenCash(20, 35);
          this.npcs.addWantedHeat(1, this.player.position, this.audio, false, 'เฮ้ย! ห้ามทุบรถชาวบ้านนะ!');
          this.audio.playCarHorn();
          this.particles.spawnHitBurst(carHitPos.clone().add(new THREE.Vector3(0, 1.2, 0)), true);
          this.particles.spawnFloatingText(carHitPos, '🚗 ทุบรถ! +20 ⭐ (-35 ชื่อเสียง)', 'bad');
          this.hud.showToast('🚗 คุณต่อยรถชาวบ้าน! ได้เศษเหรียญ +20 ⭐ (-35 ชื่อเสียง & ติดดาวตำรวจ!)', 'bad');
          this.onScoreUpdated();
        }
      }
    };

    this.npcs.onCivilianPunched = (pos, wantedTriggered) => {
      this.missions.breakStreak();
      const delta = this.save.addBadDeed(40);
      this.save.data.stats.civiliansPunched += 1;
      this.save.save();
      this.onScoreUpdated();
      this.particles.spawnFloatingText(pos.clone().add(new THREE.Vector3(0, 0.7, 0)), `${delta} ⭐ นิสัยไม่ดี!`, 'bad');
      if (wantedTriggered) {
        this.hud.showToast('🚨 ตำรวจเห็นคุณแกล้งชาวบ้านแล้ว! วิ่งหนีเร็ว!', 'bad');
      } else {
        this.hud.showToast(`😈 ต่อยชาวบ้านธรรมดา! คะแนนความดี ${delta} ⭐`, 'bad');
      }
    };

    this.player.onKnockedOut = () => {
      const lost = this.save.halvePointsOnDeath();
      this.hud.setKoPenaltyText(lost);
      this.onScoreUpdated();
      this.hud.showToast(
        lost > 0
          ? `💫 หัวใจหมด! ถูกหักแต้มความดีครึ่งหนึ่ง (-${lost.toLocaleString()} ⭐) พักฟื้น 10 วินาที`
          : '💫 หัวใจหมดแล้ว! พักฟื้นตัว 10 วินาที แล้วกลับมาลุยต่อได้เลย!',
        'bad'
      );
    };

    this.player.onRevived = () => {
      this.hud.showToast(`💖 ฟื้นพลังเต็ม ${this.player.maxHp} หัวใจแล้ว! ออกลุยต่อได้เลย!`, 'good');
    };

    this.npcs.onPoliceCaughtPlayer = (pos, forTheft) => {
      // Police catch ALWAYS reduces -2 Hearts! (Plus light fine only if caught stealing hot cash)
      this.player.takeHeartDamage(2, this.particles, this.audio, {
        ignoreShield: true,
        label: '🚔 ตำรวจจับได้! -2 ❤️',
      });
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.45);
      this.hud.showBustedBanner('👮 โดนคุณตำรวจจับได้! หัวใจลด -2 ❤️');
      if (forTheft) {
        const delta = this.save.addBadDeed(80);
        this.onScoreUpdated();
        this.particles.spawnFloatingText(pos, `${delta} ⭐ ยึดเงินร้อน!`, 'bad');
        this.hud.showToast(`🚔 ตำรวจจับได้! หัวใจลด -2 ❤️ และยึดเงินร้อน ${delta} ⭐`, 'bad');
      } else {
        this.hud.showToast('👮 คุณตำรวจจับตักเตือนได้แล้ว! หัวใจลด -2 ❤️', 'bad');
      }
    };

    this.npcs.onPoliceEscaped = (wasTheft, escapedStars, method) => {
      this.save.data.stats.policeEscapes += 1;
      this.save.save();

      if (method === 'spray') {
        this.audio.playPickup();
        this.onScoreUpdated();
        return;
      }

      const starTable = [0, 35, 75, 140, 240, 400];
      const baseReward = starTable[Math.max(1, Math.min(5, escapedStars))] ?? 35;
      const mult = method === 'smoke' ? 0.5 : 1.0;
      const gained = Math.round(baseReward * mult);
      const feverGain = Math.round(escapedStars * (method === 'smoke' ? 4 : 7));

      this.save.data.points += gained;
      this.save.save();
      this.player.addFever(feverGain, this.save);
      this.audio.playGoodDeed(Math.min(5, escapedStars));
      if (escapedStars >= 3) this.particles.spawnCelebration(this.player.position);

      const starIcons = '★'.repeat(escapedStars);
      this.particles.spawnFloatingText(
        this.player.position,
        `😎 หนีตำรวจ ${starIcons} พ้น! +${gained} ⭐`,
        'good'
      );
      this.hud.showToast(
        method === 'smoke'
          ? `💨 ใช้ระเบิดควันหนีตำรวจ ${starIcons} สำเร็จ! รับโบนัส +${gained} ⭐`
          : wasTheft
            ? `🏆 หนีตำรวจ ${starIcons} พ้นด้วยฝีมือ! เงินร้อนปลอดภัย + รับโบนัสหนีรอด +${gained} ⭐!`
            : `🏆 สลัดตำรวจ ${starIcons} หลุดสำเร็จ! รับโบนัสหนีรอด +${gained} ⭐ +${feverGain}% เกจแปลงร่าง!`,
        'good'
      );
      this.onScoreUpdated();
    };
  }

  private bindUiButtons(): void {
    const startScreen = document.getElementById('start-screen')!;
    const hudEl = document.getElementById('hud')!;
    const startBtn = document.getElementById('btn-start-game')!;
    const shopBtn = document.getElementById('btn-shop')!;
    const gachaBtn = document.getElementById('btn-gacha')!;
    const achBtn = document.getElementById('btn-ach')!;
    const weatherBtn = document.getElementById('weather-pill')!;
    const cancelRaceBtn = document.getElementById('btn-cancel-race')!;
    const toggleTouchBtn = document.getElementById('btn-toggle-touch')!;
    const actionPromptEl = document.getElementById('action-prompt')!;
    const secondaryPromptEl = document.getElementById('secondary-prompt')!;
    const muteBtn = document.getElementById('btn-mute')!;
    const helpBtn = document.getElementById('btn-help')!;
    const startHelpBtn = document.getElementById('btn-start-help')!;
    const helpModalEl = document.getElementById('help-modal')!;
    const closeHelpBtn = document.getElementById('btn-close-help')!;
    const resumeHelpBtn = document.getElementById('btn-resume-help')!;
    const resetSaveBtn = document.getElementById('btn-reset-save')!;
    const eventBanner = document.getElementById('event-banner')!;
    const nameInput = document.getElementById('input-player-name') as HTMLInputElement;
    const roomInput = document.getElementById('input-room-code') as HTMLInputElement;
    const genderBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-cc-gender]'));
    const hairBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-cc-hair]'));
    const hairColorBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-cc-haircolor]'));
    const shirtColorBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-cc-shirtcolor]'));

    const syncCreatorUi = () => {
      const app: CharacterAppearance = this.save.data.appearance;
      genderBtns.forEach((b) => b.classList.toggle('active', b.dataset.ccGender === app.gender));
      hairBtns.forEach((b) => b.classList.toggle('active', b.dataset.ccHair === app.hairStyle));
      hairColorBtns.forEach((b) =>
        b.classList.toggle('active', Number(b.dataset.ccHaircolor) === app.hairColor)
      );
      shirtColorBtns.forEach((b) =>
        b.classList.toggle('active', Number(b.dataset.ccShirtcolor) === app.shirtColor)
      );
      this.player.rig.setAppearance?.(app);
    };
    this.syncCharacterCreatorUi = syncCreatorUi;

    genderBtns.forEach((b) =>
      b.addEventListener('click', () => {
        const g = (b.dataset.ccGender as GenderId) || 'boy';
        const nextHair: HairStyleId =
          g === 'girl' && this.save.data.appearance.hairStyle === 'spiky'
            ? 'twintails'
            : g === 'boy' && this.save.data.appearance.hairStyle === 'twintails'
              ? 'spiky'
              : this.save.data.appearance.hairStyle;
        this.save.setAppearance({ ...this.save.data.appearance, gender: g, hairStyle: nextHair });
        syncCreatorUi();
      })
    );
    hairBtns.forEach((b) =>
      b.addEventListener('click', () => {
        const hs = (b.dataset.ccHair as HairStyleId) || 'spiky';
        this.save.setAppearance({ ...this.save.data.appearance, hairStyle: hs });
        syncCreatorUi();
      })
    );
    hairColorBtns.forEach((b) =>
      b.addEventListener('click', () => {
        const hc = Number(b.dataset.ccHaircolor);
        if (Number.isFinite(hc)) {
          this.save.setAppearance({ ...this.save.data.appearance, hairColor: hc });
          syncCreatorUi();
        }
      })
    );
    shirtColorBtns.forEach((b) =>
      b.addEventListener('click', () => {
        const sc = Number(b.dataset.ccShirtcolor);
        if (Number.isFinite(sc)) {
          this.save.setAppearance({ ...this.save.data.appearance, shirtColor: sc });
          syncCreatorUi();
        }
      })
    );
    syncCreatorUi();
    const openAdminBtn = document.getElementById('btn-open-admin')!;
    const adminModal = document.getElementById('admin-modal')!;
    const closeAdminBtn = document.getElementById('btn-close-admin')!;
    const adminPassInput = document.getElementById('admin-pass-input') as HTMLInputElement;
    const adminResetBtn = document.getElementById('btn-admin-reset') as HTMLButtonElement;
    const adminStatusEl = document.getElementById('admin-status')!;
    const chatInput = document.getElementById('chat-input') as HTMLInputElement;

    openAdminBtn.addEventListener('click', () => {
      adminPassInput.value = '';
      adminStatusEl.textContent = '';
      adminStatusEl.className = 'admin-status';
      adminModal.classList.remove('hidden');
      setTimeout(() => adminPassInput.focus(), 40);
    });

    closeAdminBtn.addEventListener('click', () => adminModal.classList.add('hidden'));
    adminModal.addEventListener('click', (e) => {
      if (e.target === adminModal) adminModal.classList.add('hidden');
    });

    adminResetBtn.addEventListener('click', async () => {
      const password = adminPassInput.value;
      if (!password) {
        adminStatusEl.textContent = '⚠️ กรุณากรอกรหัสผ่าน Admin';
        adminStatusEl.className = 'admin-status err';
        return;
      }
      adminResetBtn.disabled = true;
      adminStatusEl.textContent = '⏳ กำลังรีเซ็ททั้งเซิร์ฟเวอร์และตัวละครทุกคน...';
      adminStatusEl.className = 'admin-status';
      try {
        const res = await fetch('/api/admin/reset-room', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          affectedPlayers?: number;
          resetEpoch?: number;
        };
        if (!res.ok || !data.ok) {
          adminStatusEl.textContent = `❌ ${data.error || 'รีเซ็ทเซิร์ฟเวอร์ไม่สำเร็จ'}`;
          adminStatusEl.className = 'admin-status err';
        } else {
          if (data.resetEpoch) {
            this.save.applyServerResetIfNewer(data.resetEpoch);
          } else {
            this.save.reset();
          }
          this.applyFullLocalReset(null);
          adminStatusEl.textContent = `✅ รีเซ็ททั้งเซิร์ฟเวอร์ & ตัวละครทุกคนเรียบร้อย! (ออนไลน์ที่รีเซ็ททันที ${data.affectedPlayers ?? 0} คน + คนออฟไลน์จะถูกรีเซ็ทเมื่อกลับเข้ามา)`;
          adminStatusEl.className = 'admin-status ok';
          adminPassInput.value = '';
        }
      } catch {
        adminStatusEl.textContent = '❌ เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ (ต้องรันผ่าน npm run dev หรือ npm start)';
        adminStatusEl.className = 'admin-status err';
      } finally {
        adminResetBtn.disabled = false;
      }
    });
    const chatSendBtn = document.getElementById('btn-chat-send')!;
    const quickChatBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.chat-chip'));

    const savedNick = localStorage.getItem('deejang_nick') ?? `ฮีโร่${Math.floor(10 + Math.random() * 89)}`;
    nameInput.value = savedNick;

    const sendChatFromInput = () => {
      const txt = chatInput.value.trim();
      if (txt) {
        this.audio.unlock();
        this.mp.sendChat(txt, this.player.position);
        chatInput.value = '';
      }
      chatInput.blur();
    };

    chatSendBtn.addEventListener('click', () => {
      chatSendBtn.blur();
      sendChatFromInput();
    });
    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        sendChatFromInput();
      } else if (e.key === 'Escape') {
        chatInput.blur();
      }
    });
    for (const qbtn of quickChatBtns) {
      qbtn.addEventListener('click', () => {
        qbtn.blur();
        this.audio.unlock();
        const msg = qbtn.dataset.msg ?? '';
        if (msg) this.mp.sendChat(msg, this.player.position);
      });
    }

    startBtn.addEventListener('click', () => {
      startBtn.blur();
      const nick = nameInput.value.trim() || savedNick;
      const room = roomInput.value.trim() || 'TOWN1';
      localStorage.setItem('deejang_nick', nick);
      this.audio.unlock();
      this.audio.playGoodDeed();
      this.started = true;
      startScreen.classList.add('hidden');
      hudEl.classList.remove('hidden');
      this.mp.connect(nick, room);
      this.hud.showToast('🌟 สะสมเกจแปลงร่าง 5 สาย [1-5/V] + ต่อยเพื่อน/แย่งเงิน/ล่าค่าหัวกันเลย!', 'good');
    });

    eventBanner.addEventListener('click', () => {
      eventBanner.blur();
      this.audio.unlock();
      if (!this.started || this.shopModal.isOpen || this.gachaModal.isOpen || this.achModal.isOpen || this.helpOpen) return;
      this.missions.triggerBossEventNow();
    });

    shopBtn.addEventListener('click', () => {
      shopBtn.blur();
      this.audio.unlock();
      if (this.gachaModal.isOpen) this.gachaModal.close();
      if (this.achModal.isOpen) this.achModal.close();
      if (this.helpOpen) this.setHelpOpen(false);
      this.shopModal.toggle();
    });

    gachaBtn.addEventListener('click', () => {
      gachaBtn.blur();
      this.audio.unlock();
      if (this.shopModal.isOpen) this.shopModal.close();
      if (this.achModal.isOpen) this.achModal.close();
      if (this.helpOpen) this.setHelpOpen(false);
      this.gachaModal.toggle();
    });

    achBtn.addEventListener('click', () => {
      achBtn.blur();
      this.audio.unlock();
      if (this.shopModal.isOpen) this.shopModal.close();
      if (this.gachaModal.isOpen) this.gachaModal.close();
      if (this.helpOpen) this.setHelpOpen(false);
      this.achModal.toggle();
    });

    weatherBtn.addEventListener('click', () => {
      weatherBtn.blur();
      this.audio.unlock();
      this.weather.cycleWeather();
    });

    cancelRaceBtn.addEventListener('click', () => {
      cancelRaceBtn.blur();
      this.race.cancelRace();
      this.hud.showToast('🏁 ยกเลิกการแข่งลอดห่วงแล้ว', 'normal');
    });

    toggleTouchBtn.addEventListener('click', () => {
      toggleTouchBtn.blur();
      document.getElementById('touch-controls')?.classList.toggle('hidden');
    });

    actionPromptEl.addEventListener('click', () => {
      if (!this.started || this.input.isModalOpen()) return;
      this.input.onInteract?.();
    });

    secondaryPromptEl.addEventListener('click', () => {
      if (!this.started || this.input.isModalOpen()) return;
      if (this.vehicles.isDriving) {
        this.input.onStartTaxi?.();
      } else {
        this.input.onSecondaryAction?.();
      }
    });

    muteBtn.addEventListener('click', () => {
      muteBtn.blur();
      this.audio.unlock();
      const muted = this.audio.toggleMute();
      muteBtn.textContent = muted ? '🔇 ปิดเสียง' : '🔊 เสียง';
    });

    helpBtn.addEventListener('click', () => {
      helpBtn.blur();
      if (this.shopModal.isOpen) this.shopModal.close();
      if (this.gachaModal.isOpen) this.gachaModal.close();
      if (this.achModal.isOpen) this.achModal.close();
      this.setHelpOpen(!this.helpOpen);
    });

    startHelpBtn.addEventListener('click', () => {
      startHelpBtn.blur();
      this.setHelpOpen(true);
    });

    helpModalEl.addEventListener('click', (e) => {
      if (e.target === helpModalEl) this.setHelpOpen(false);
    });

    closeHelpBtn.addEventListener('click', () => this.setHelpOpen(false));
    resumeHelpBtn.addEventListener('click', () => this.setHelpOpen(false));

    resetSaveBtn.addEventListener('click', () => {
      this.save.reset();
      this.equippedGun = null;
      this.player.rig.setHeldGun?.(null);
      this.player.syncEquipment(this.save);
      this.syncTownProgression(true);
      this.onScoreUpdated();
      this.hud.updateEquipped(this.save, 0, 0, false);
      this.hud.showToast('🔄 รีเซ็ตคะแนนและของสะสมเรียบร้อยแล้ว!', 'alert');
      this.setHelpOpen(false);
    });
  }

  private setHelpOpen(open: boolean): void {
    this.helpOpen = open;
    const modal = document.getElementById('help-modal')!;
    const resumeBtn = document.getElementById('btn-resume-help');
    if (resumeBtn) {
      resumeBtn.textContent = this.started ? 'ลุยต่อเลย!' : 'เข้าใจแล้ว!';
    }
    modal.classList.toggle('hidden', !open);
  }

  private handleGachaResult(entry: GachaEntry, isNew: boolean): void {
    this.audio.unlock();
    if (isNew) {
      this.audio.playGoodDeed(4);
      this.particles.spawnCelebration(this.player.position);
      this.hud.showToast(`🎰 ได้รับของใหม่! ${entry.icon} ${entry.name} (${entry.rarity.toUpperCase()})`, 'good');
    } else {
      this.audio.playPickup();
      this.player.addFever(8, this.save);
      this.hud.showToast(`🎰 ได้ซ้ำ ${entry.name}! คืน +35 ⭐ และ +8% เกจแปลงร่าง`, 'normal');
    }
    this.player.syncEquipment(this.save);
    this.onScoreUpdated();
  }

  private purchaseItem(id: ShopItemId): void {
    const def = getShopItem(id);
    if (!def) return;
    const price = Math.round(def.price * this.save.getHeroShopPriceMultiplier());

    if (def.consumable) {
      const cid = id as ConsumableId;
      if (this.save.getCharges(cid) >= def.consumable.maxStack) return;
      if (!this.save.spendPoints(price)) return;
      const added = this.save.addCharges(cid, def.consumable.packAmount, def.consumable.maxStack);
      const total = this.save.getCharges(cid);
      if (id === 'star_blaster') {
        this.equippedGun = 'star';
        this.player.rig.setHeldGun?.('star');
      } else if (id === 'water_blaster' && !this.equippedGun) {
        this.equippedGun = 'water';
        this.player.rig.setHeldGun?.('water');
      }
      this.audio.playBuy();
      this.particles.spawnCelebration(this.player.position);
      this.onScoreUpdated();
      this.hud.showToast(`🎉 ซื้อเติม "${def.name}" +${added} ${def.consumable.unit} (รวม ${total} ${def.consumable.unit})!`, 'good');
      return;
    }

    if (this.save.hasItem(id)) return;
    if (!this.save.spendPoints(price)) return;

    this.save.unlockItem(id);
    this.player.syncEquipment(this.save);
    if (id === 'skateboard') this.player.toggleSkateboard(this.save, this.audio);
    this.player.triggerCheer();
    this.audio.playBuy();
    this.particles.spawnCelebration(this.player.position);
    this.onScoreUpdated();
    this.hud.updateEquipped(
      this.save,
      this.player.stopSignActiveTimer,
      this.player.stopSignCooldown,
      this.player.onSkateboard,
      this.player.smokeBombCooldown,
      undefined,
      this.vehicles.heroCarRepairCooldown,
      this.equippedGun
    );
    this.hud.showToast(`🎉 ซื้อ "${def.name}" สำเร็จ! สวมใส่ให้ทันที!`, 'good');
  }

  private purchaseBlackMarketItem(id: BlackMarketItemId): void {
    const def = getBlackMarketItem(id);
    if (!def) return;
    const price = Math.round(def.price * this.save.getBlackMarketPriceMultiplier());

    if (def.consumable) {
      const cid = id as ConsumableId;
      if (this.save.getCharges(cid) >= def.consumable.maxStack) return;
      if (!this.save.spendPoints(price)) return;
      const added = this.save.addCharges(cid, def.consumable.packAmount, def.consumable.maxStack);
      const total = this.save.getCharges(cid);
      this.audio.playBuy();
      this.particles.spawnCelebration(this.player.position);
      this.onScoreUpdated();
      this.hud.showToast(`🕶️ ซื้อเติม "${def.name}" +${added} ${def.consumable.unit} (รวม ${total} ${def.consumable.unit})!`, 'good');
      return;
    }

    if (this.save.hasBlackMarketItem(id)) return;
    if (!this.save.spendPoints(price)) return;

    this.save.unlockBlackMarketItem(id);
    this.audio.playBuy();
    this.particles.spawnCelebration(this.player.position);
    this.onScoreUpdated();
    this.hud.updateEquipped(
      this.save,
      this.player.stopSignActiveTimer,
      this.player.stopSignCooldown,
      this.player.onSkateboard,
      this.player.smokeBombCooldown,
      undefined,
      this.vehicles.heroCarRepairCooldown,
      this.equippedGun
    );
    this.hud.showToast(`🕶️ ซื้อของตลาดมืด "${def.name}" สำเร็จ!`, 'good');
  }

  private upgradeSkill(id: SkillUpgradeId): void {
    const def = getSkillUpgradeDef(id);
    if (!def) return;
    const lv = this.save.getSkillLevel(id);
    if (lv >= def.maxLevel) return;
    const price = Math.round(getSkillUpgradePrice(def, lv) * this.save.getHeroShopPriceMultiplier());
    if (!this.save.spendPoints(price)) return;

    this.save.upgradeSkill(id);
    this.player.syncEquipment(this.save);
    this.audio.playBuy();
    this.particles.spawnCelebration(this.player.position);
    this.onScoreUpdated();
    const newLv = lv + 1;
    let evoNote = '';
    if (id === 'pet_attack' && (newLv === 2 || newLv === 4)) {
      evoNote = newLv === 4 ? ' 🌟 สัตว์เลี้ยงวิวัฒนาการขั้นเทพ (ร่างทอง+ออร่า)!' : ' ✨ สัตว์เลี้ยงวิวัฒนาการตัวใหญ่ขึ้น & เท่ขึ้น!';
    } else if (id === 'power') {
      evoNote = ' 💪 กล้ามแขนใหญ่ขึ้น!';
    } else if (id === 'speed') {
      evoNote = ' ⚡ สายฟ้าความเร็วรอบตัวแรงขึ้น!';
    } else if (id === 'fever') {
      evoNote = ' 🔋 แกนพลังงานหน้าอกสว่างขึ้น!';
    } else if (id === 'fortune') {
      evoNote = ' 🍀 ดาวนำโชคลอยรอบตัว!';
    } else if (id === 'max_hearts') {
      evoNote = ' 💖 เกราะหัวใจทองอัปเกรด!';
    }
    this.hud.showToast(`⬆️ อัปเกรด ${def.icon} ${def.name} เป็น Lv.${newLv} สำเร็จ!${evoNote}`, 'good');
  }

  private upgradeTown(targetLevel: number): void {
    const def = TOWN_UPGRADES.find((t) => t.level === targetLevel);
    if (!def || this.save.data.townLevel + 1 !== targetLevel) return;
    if (!this.save.spendPoints(def.price)) return;

    this.save.data.townLevel = targetLevel;
    this.save.save();
    this.syncTownProgression(false);
    this.audio.playGoodDeed(5);
    this.particles.spawnCelebration(this.player.position);
    this.onScoreUpdated();
    this.hud.showToast(`🏗️ พัฒนาเมือง Lv.${targetLevel}: ${def.name} สำเร็จแล้ว!`, 'good');
  }

  private updateDayNightCycle(dt: number): void {
    this.dayCycleSec = (this.dayCycleSec + dt) % 150;
    const u = this.dayCycleSec / 150;

    const daySky = new THREE.Color(0x8fd6ff);
    const sunsetSky = new THREE.Color(0xff9e7d);
    const nightSky = new THREE.Color(0x1b254b);

    const daySun = new THREE.Color(0xfff7e6);
    const sunsetSun = new THREE.Color(0xff944d);
    const nightSun = new THREE.Color(0x8ea8ff);

    let phase: 'day' | 'sunset' | 'night' = 'day';
    let starOpacity = 0;
    let lampGlow = 0.35;

    if (u < 0.48) {
      this.skyBgColor.copy(daySky);
      this.sunLight.color.copy(daySun);
      this.sunLight.intensity = 1.35;
      this.hemiLight.intensity = 0.95;
      phase = 'day';
    } else if (u < 0.66) {
      const f = (u - 0.48) / 0.18;
      this.skyBgColor.copy(daySky).lerp(sunsetSky, f);
      this.sunLight.color.copy(daySun).lerp(sunsetSun, f);
      this.sunLight.intensity = THREE.MathUtils.lerp(1.35, 1.05, f);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.95, 0.72, f);
      lampGlow = 0.4 + f * 0.9;
      phase = 'sunset';
    } else if (u < 0.9) {
      const f = Math.min(1, (u - 0.66) / 0.08);
      this.skyBgColor.copy(sunsetSky).lerp(nightSky, f);
      this.sunLight.color.copy(sunsetSun).lerp(nightSun, f);
      this.sunLight.intensity = THREE.MathUtils.lerp(1.05, 0.58, f);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.72, 0.52, f);
      starOpacity = f * 0.92;
      lampGlow = 1.5;
      phase = 'night';
    } else {
      const f = (u - 0.9) / 0.1;
      this.skyBgColor.copy(nightSky).lerp(daySky, f);
      this.sunLight.color.copy(nightSun).lerp(daySun, f);
      this.sunLight.intensity = THREE.MathUtils.lerp(0.58, 1.35, f);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.52, 0.95, f);
      starOpacity = (1 - f) * 0.92;
      lampGlow = 1.5 - f * 1.15;
      phase = f < 0.5 ? 'night' : 'day';
    }

    this.isNight = phase === 'night';
    this.fogColor.copy(this.skyBgColor).lerp(new THREE.Color(0xffffff), this.isNight ? 0.05 : 0.25);
    (this.scene.fog as THREE.FogExp2).color.copy(this.fogColor);
    (this.world.nightStars.material as THREE.PointsMaterial).opacity = starOpacity;
    for (const mat of this.world.lampGlowMats) {
      mat.emissiveIntensity = lampGlow;
    }

    this.hud.updateTimeOfDay(phase);
  }

  private applyResponsiveCamera(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const aspect = w / Math.max(1, h);
    this.camera.aspect = aspect;
    // Widen FOV cleanly on portrait phones so the SD character & town aren't cropped!
    this.camera.fov = aspect < 0.85 ? 68 : aspect < 1.15 ? 60 : 54;
    this.camera.updateProjectionMatrix();
  }

  private onResize(): void {
    this.applyResponsiveCamera();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const rawDt = Math.min(0.05, this.clock.getDelta());

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
      this.renderer.render(this.scene, this.camera);
      return;
    }
    const dt = rawDt;

    const t = performance.now() * 0.001;
    this.world.fountainWater.rotation.y += dt * 1.8;
    this.world.fountainWater.position.y = 2.8 + Math.sin(t * 5) * 0.08;
    this.world.shopShowcase.rotation.y += dt * 1.6;
    this.world.shopShowcase.position.y = 8.8 + Math.sin(t * 2.8) * 0.25;
    (this.world.policeBeacon.material as THREE.MeshToonMaterial).emissiveIntensity = 0.4 + Math.abs(Math.sin(t * 5)) * 0.9;

    if (this.world.festivalGroup.visible) {
      this.world.festivalGroup.position.y = Math.sin(t * 2.2) * 0.14;
    }
    if (this.world.ferrisWheel.visible) {
      this.world.ferrisWheelRotor.rotation.z += dt * 0.35;
    }
    if (this.world.catParkGroup.visible) {
      this.world.catParkGroup.children.forEach((cat, i) => {
        cat.position.y = 0.16 + Math.abs(Math.sin(t * 3.2 + i)) * 0.2;
      });
    }

    for (const cloud of this.world.clouds) {
      cloud.position.x += dt * 1.2;
      if (cloud.position.x > 100) cloud.position.x = -100;
    }

    if (!this.started) {
      // Live 3D Character Creator preview framing the player's SD avatar in front of town!
      this.player.rig.root.rotation.y = Math.sin(t * 0.7) * 0.75;
      this.player.rig.animate(dt, 0, false, 0, false);
      const p = this.player.position;
      this.camera.position.set(p.x - 1.6, 2.35, p.z + 5.2);
      this.camera.lookAt(p.x + 1.35, 1.35, p.z);
      this.traffic.update(dt, false, null, 1);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const paused = this.shopModal.isOpen || this.gachaModal.isOpen || this.achModal.isOpen || this.helpOpen;
    if (!paused) {
      if (this.waveCooldown > 0) this.waveCooldown = Math.max(0, this.waveCooldown - dt);
      this.input.pollGamepad(dt);
      this.updateDayNightCycle(dt);
      this.weather.update(dt, this.player.position);

      const escortSpeedCap = this.missions.activeEscort ? 6.6 : undefined;
      const petTarget =
        this.missions.getNearestEnemyForPets(this.player.position) ??
        this.monsters.getNearestMonsterForPets(this.player.position);
      this.player.update(
        dt,
        this.input,
        this.world.colliders,
        this.world.ramps,
        this.world.worldHalfSize,
        this.save,
        this.audio,
        this.particles,
        escortSpeedCap,
        petTarget,
        this.vehicles.isDriving
      );

      this.vehicles.update(
        dt,
        this.input,
        this.player,
        this.world.colliders,
        this.world.ramps,
        this.world.worldHalfSize,
        this.npcs.wantedLevel,
        this.npcs.wantedTimer,
        this.save,
        this.audio,
        this.particles
      );

      // Dynamic traffic speed scales gently with player's Difficulty Tier!
      const diffTrafficScale = 1 + (this.save.getDifficultyTier() - 1) * 0.06;
      const stopTraffic = this.player.stopSignActiveTimer > 0;
      this.traffic.update(dt, stopTraffic, this.player.position, diffTrafficScale);

      // Check car collision with player (only when on foot!)
      if (!this.vehicles.isDriving && !stopTraffic && !this.missions.activeEscort && this.player.carHitCooldown <= 0) {
        const carBump = this.traffic.checkCarBump(this.player.position, 1.0);
        if (carBump && this.player.applyCarHit(carBump, this.particles, this.audio)) {
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.5);
          this.hitStopTimer = Math.max(this.hitStopTimer, 0.04);
          this.hud.showToast('🚗 โดนรถชนกระเด็น! หัวใจลด -1 ❤️ & พลังวิ่งลด', 'bad');
        }
      }

      this.npcs.update(
        dt,
        this.player.position,
        this.world.colliders,
        this.world.worldHalfSize,
        this.audio,
        this.traffic,
        this.particles,
        this.player.velocity,
        this.vehicles.getNearestPoliceCarDist(this.player.position),
        this.vehicles.hasChopperActive()
      );
      this.missions.update(dt, this.player, this.traffic, this.world.colliders);
      this.monsters.update(
        dt,
        this.player,
        this.world.colliders,
        this.world.worldHalfSize,
        this.vehicles.isDriving,
        this.vehicles.carSpeed
      );
      this.gadgets.update(dt, this.world.colliders, this.particles, this.audio, {
        onGunBoltHit: (pos, damage, kind) => {
          const hitTag = kind === 'star' ? '🌟 ยิงสตาร์!' : '💦 ฉีดน้ำ!';
          const hitMon = this.monsters.damageMonsterAt(pos, 1.45, damage, this.player.position, kind === 'star' ? 2 : 1, hitTag);
          if (hitMon) return true;
          const hitEnemy = this.missions.damageEnemyByGadget(pos, damage, this.player);
          if (hitEnemy) return true;
          return this.mp.handlePlayerPunch({
            hitOrigin: pos,
            radius: 1.35,
            damage: 1,
            isHeroGlove: false,
            comboStep: 1,
            isDash: false,
            activeForm: null,
          });
        },
        onBananaCheck: (pos, radius) => {
          if (this.vehicles.slipPoliceCarNear(pos, radius)) return true;
          if (this.monsters.slipMonsterNear(pos, radius)) return true;
          if (this.missions.slipThiefNear(pos, radius)) return true;
          return false;
        },
      });
      if (this.equippedGun) {
        this.computeCrosshairAim();
        if (this.input.keys.has('KeyF')) {
          this.fireEquippedGun();
        }
      }
      this.powerUps.update(dt, this.player.position);
      this.race.update(dt, this.player.position, this.save, this.audio, this.particles);
      this.mp.update(
        dt,
        this.player,
        this.save,
        this.missions.carriedWallets > 0,
        this.missions.carryingKitten,
        this.npcs.wantedTimer > 0,
        this.vehicles.isDriving,
        this.vehicles.carColor
      );

      if (this.missions.boss && !this.missions.boss.knockedOut) {
        this.audio.setBgmMode('boss');
      } else if (
        this.race.active ||
        this.player.activeForm !== null ||
        this.npcs.wantedTimer > 0 ||
        (this.missions.thief && !this.missions.thief.knockedOut && this.player.position.distanceTo(this.missions.thief.position) < 18)
      ) {
        this.audio.setBgmMode('action');
      } else {
        this.audio.setBgmMode('chill');
      }

      const isCarryingKitten = this.missions.carryingKitten && this.missions.kittenQuest !== null;
      const nearestTarget = isCarryingKitten
        ? this.missions.kittenQuest!.ownerPos
        : this.race.getCurrentTarget() ?? this.missions.getNearestMissionTarget(this.player.position);
      this.player.updateRadarArrow(
        nearestTarget,
        isCarryingKitten || this.save.hasItem('good_radar'),
        isCarryingKitten ? 0xfb923c : 0x22c55e
      );

      this.sunLight.position.set(this.player.position.x + 32, 52, this.player.position.z + 24);
      this.sunLight.target.position.copy(this.player.position);
    }

    const isAimingGun = this.equippedGun !== null && !paused;
    if (this.input.manualLookTimer > 0) {
      this.input.manualLookTimer = Math.max(0, this.input.manualLookTimer - dt);
    }

    // Smooth Auto-Follow Camera for Driving AND Gun Aim Mode (yields immediately to manual mouse/touch drag!)
    if (!paused) {
      const manualLooking = this.input.isCameraDragging() || this.input.manualLookTimer > 0;
      if (this.vehicles.isDriving) {
        if (!manualLooking) {
          const desiredCamYaw = this.vehicles.carYaw + Math.PI;
          const followRate = Math.abs(this.vehicles.carSpeed) > 2 ? 5.6 : 3.2;
          this.input.cameraYaw = lerpAngle(this.input.cameraYaw, desiredCamYaw, Math.min(1, dt * followRate));
          this.input.cameraPitch = THREE.MathUtils.lerp(this.input.cameraPitch, 0.36, Math.min(1, dt * 2.5));
        }
      } else if (isAimingGun) {
        if (manualLooking) {
          // When player manually drags camera while holding gun, turn character to aim straight at Crosshair!
          const aimYaw = this.input.cameraYaw + Math.PI;
          this.player.facingYaw = lerpAngle(this.player.facingYaw, aimYaw, Math.min(1, dt * 12));
          this.player.rig.root.rotation.y = this.player.facingYaw;
        } else {
          // Auto-rotate camera behind character as they turn/move (except when backpedaling to kite enemies!)
          const axes = this.input.getMoveAxes();
          const isBackpedaling = axes.z > 0.35 && Math.abs(axes.x) < 0.4;
          const hasMoveInput = Math.hypot(axes.x, axes.z) > 0.1;
          if (hasMoveInput && !isBackpedaling) {
            const desiredCamYaw = this.player.facingYaw + Math.PI;
            this.input.cameraYaw = lerpAngle(this.input.cameraYaw, desiredCamYaw, Math.min(1, dt * 4.2));
            this.input.cameraPitch = THREE.MathUtils.lerp(this.input.cameraPitch, 0.34, Math.min(1, dt * 2.5));
          }
        }
      }
    }

    const desiredTarget = this.player.position.clone().add(new THREE.Vector3(0, isAimingGun ? 2.05 : 1.85, 0));
    if (isAimingGun) {
      // Shift camera gently over right shoulder so character head never blocks Crosshair!
      desiredTarget.x += Math.cos(this.input.cameraYaw) * 0.95;
      desiredTarget.z -= Math.sin(this.input.cameraYaw) * 0.95;
    }
    this.camLookTarget.lerp(desiredTarget, Math.min(1, dt * 11));

    const dist = isAimingGun ? Math.min(this.input.cameraDistance, 9.6) : this.input.cameraDistance;
    const horizDist = Math.cos(this.input.cameraPitch) * dist;
    const vertDist = Math.sin(this.input.cameraPitch) * dist;
    let camX = this.camLookTarget.x + Math.sin(this.input.cameraYaw) * horizDist;
    let camZ = this.camLookTarget.z + Math.cos(this.input.cameraYaw) * horizDist;
    let camY = Math.max(2.2, this.camLookTarget.y + vertDist);

    if (this.shakeIntensity > 0.005) {
      camX += (Math.random() - 0.5) * this.shakeIntensity * 1.4;
      camY += (Math.random() - 0.5) * this.shakeIntensity * 1.1;
      camZ += (Math.random() - 0.5) * this.shakeIntensity * 1.4;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.6);
    }

    this.camera.position.lerp(new THREE.Vector3(camX, camY, camZ), Math.min(1, dt * 14));
    this.camera.lookAt(this.camLookTarget);
    const gunAmmoText = this.equippedGun
      ? this.equippedGun === 'star'
        ? `🌟 ${this.save.getCharges('star_blaster')} นัด`
        : `🔫 ${this.save.getCharges('water_blaster')} นัด`
      : undefined;
    this.hud.updateCrosshair(isAimingGun, this.lockedTargetLabel, gunAmmoText);

    this.particles.update(dt, this.camera);

    const showThiefBar =
      this.missions.thief &&
      this.player.position.distanceTo(this.missions.thief.position) < 24
        ? {
            hp: this.missions.thief.hp,
            maxHp: this.missions.thief.maxHp,
            knockedOut: this.missions.thief.knockedOut,
          }
        : null;

    const showBossBar = this.missions.boss
      ? {
          hp: this.missions.boss.hp,
          maxHp: this.missions.boss.maxHp,
          knockedOut: this.missions.boss.knockedOut,
          bossType: this.missions.boss.bossType,
          level: this.missions.boss.level,
          rewardBase: this.missions.boss.rewardBase,
        }
      : null;

    this.hud.updateHearts(this.player.hp, this.player.maxHp, this.player.koTimer);

    this.hud.updateStatus(
      this.player.stamina,
      this.missions.carriedWallets,
      this.missions.carriedTrash,
      this.missions.carryingKitten,
      this.missions.activeEscort !== null,
      this.npcs.wantedTimer,
      this.npcs.wantedLevel,
      showThiefBar,
      showBossBar,
      this.vehicles.taxiMission?.destName ?? null,
      this.vehicles.isDriving,
      this.vehicles.getDurabilityPct(),
      this.missions.getKittenOwnerDistance(this.player.position)
    );

    this.hud.updateStreak(
      this.missions.streakCount,
      this.missions.getStreakMultiplier(),
      this.missions.streakTimer / this.missions.getMaxStreakDuration()
    );
    this.hud.updateEventBanner(this.missions.getEventBannerInfo());
    this.hud.updateHeroForms(
      this.save.data.unlockedBossForms,
      this.save.data.selectedBossForm,
      this.player.activeForm,
      this.player.feverGauge,
      this.player.formTimer,
      this.player.formMaxDuration,
      this.player.bossSkillCooldown
    );

    this.equipUiTimer -= dt;
    if (this.equipUiTimer <= 0) {
      this.equipUiTimer = 0.25;
      this.hud.updateEquipped(
        this.save,
        this.player.stopSignActiveTimer,
        this.player.stopSignCooldown,
        this.player.onSkateboard,
        this.player.smokeBombCooldown,
        {
          speed: this.player.speedBuffTimer,
          thunder: this.player.thunderBuffTimer,
          shield: this.player.shieldBuffTimer,
          magnet: this.player.magnetBuffTimer,
        },
        this.vehicles.heroCarRepairCooldown,
        this.equippedGun
      );
      this.hud.updateMultiplayerBoard(
        this.mp.isOnline(),
        this.mp.myRoom,
        this.mp.getPlayerCount(),
        this.mp.getLeaderboard(this.save, this.npcs.wantedTimer > 0)
      );
    }

    this.hud.updateRaceHud(
      this.race.active,
      this.race.currentIndex,
      this.race.checkpoints.length,
      this.race.elapsed
    );

    let drivingPrompt = null;
    if (this.vehicles.isDriving) {
      const nearGarage = this.world.payNSprayZones.some((z) => this.player.position.distanceTo(z) < 6.6);
      if (nearGarage) {
        drivingPrompt = { key: 'E', text: "🎨 พ่นสี+ซ่อมรถเต็ม 100% & ล้างดาว Pay 'n' Spray (50 ⭐)" };
      } else {
        drivingPrompt = {
          key: 'E',
          text: 'ลงจากรถ',
          secondaryKey: this.vehicles.taxiMission ? undefined : 'Y',
          secondaryText: this.vehicles.taxiMission ? undefined : 'รับจ๊อบแท็กซี่ (+70 ⭐)',
        };
      }
    }
    const arrestPeer = this.mp.getArrestableWantedPeer(this.player.position);
    const bountyPrompt = arrestPeer
      ? { key: 'E', text: `🎯 จับเพื่อนสายป่วน "${arrestPeer.state.name}" ส่งตำรวจ! (+75 ⭐)` }
      : null;
    const racePrompt =
      !this.race.active && !this.vehicles.isDriving && this.player.position.distanceTo(this.race.startPos) < 3.5
        ? { key: 'E', text: 'เริ่มแข่งลอดห่วง 12 จุด! (🥇 < 26 วิ รับ +150 ⭐)' }
        : null;
    const missionPrompt = this.missions.getPromptForPlayer(this.player.position);
    const carjackPrompt =
      !this.vehicles.isDriving &&
      !this.missions.activeEscort &&
      !missionPrompt &&
      this.traffic.findCarjackTarget(this.player.position, 4.5)
        ? { key: 'E', text: '🚗 ชิงรถซิ่งสไตล์ GTA! (-45 ชื่อเสียง & +2★ ดาวตำรวจ)' }
        : null;
    this.hud.updatePrompt(
      paused ? null : drivingPrompt ?? bountyPrompt ?? racePrompt ?? missionPrompt ?? carjackPrompt
    );
    this.hud.updateMinimap(
      this.player.position,
      this.player.facingYaw,
      [
        ...this.missions.getMinimapBlips(),
        ...this.npcs.getPoliceBlips(),
        ...this.vehicles.getMinimapBlips(),
        ...this.monsters.getMinimapBlips(),
        ...this.powerUps.getMinimapBlips(),
        ...this.race.getMinimapBlips(),
        ...this.mp.getMinimapBlips(),
      ],
      this.save.hasItem('good_radar')
    );
    this.hud.updateWorldOverlays(
      this.camera,
      this.player.position,
      [
        ...this.missions.getWorldLabels(),
        ...this.vehicles.getWorldLabels(),
        ...this.monsters.getWorldLabels(),
        ...this.powerUps.getWorldLabels(),
        ...this.race.getWorldLabels(),
        ...this.mp.getWorldLabels(),
      ],
      this.npcs.speeches
    );

    this.renderer.render(this.scene, this.camera);
  };
}
