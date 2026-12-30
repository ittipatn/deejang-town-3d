import * as THREE from 'three';
import {
  ActionPromptState,
  ActiveQuest,
  BOSS_FORM_DEFS,
  BOSS_TYPE_META,
  BOSS_TYPE_ORDER,
  BossType,
  getRankFromReputation,
  MinimapBlip,
  WeatherType,
  WorldLabel,
} from '../game/types';
import { ACHIEVEMENTS } from '../game/AchievementManager';
import { SaveManager } from '../game/SaveManager';
import { SHOP_ITEMS } from '../game/ShopSystem';
import { SpeechBubble } from '../game/NpcManager';
import { EventBannerInfo } from '../game/MissionManager';
import { LeaderboardEntry } from '../game/MultiplayerManager';

export class HudController {
  private pointsEl = document.getElementById('karma-points')!;
  private timePillEl = document.getElementById('time-pill')!;
  private weatherPillEl = document.getElementById('weather-pill')!;
  private achCountBtnEl = document.getElementById('btn-ach-count')!;
  private raceHudEl = document.getElementById('race-hud')!;
  private raceRingsEl = document.getElementById('race-rings')!;
  private raceTimerEl = document.getElementById('race-timer')!;
  private rankIconEl = document.getElementById('rank-icon')!;
  private rankNameEl = document.getElementById('rank-name')!;
  private repEl = document.getElementById('reputation-value')!;
  private heartsBarEl = document.getElementById('hearts-bar')!;
  private heartsTextEl = document.getElementById('hearts-text')!;
  private koOverlayEl = document.getElementById('ko-overlay')!;
  private koCountdownEl = document.getElementById('ko-countdown')!;
  private koPenaltyEl = document.getElementById('ko-penalty')!;
  private staminaFillEl = document.getElementById('stamina-fill')!;
  private streakWrapEl = document.getElementById('streak-wrap')!;
  private streakLabelEl = document.getElementById('streak-label')!;
  private streakCountEl = document.getElementById('streak-count')!;
  private streakFillEl = document.getElementById('streak-fill')!;
  private carryBannerEl = document.getElementById('carry-banner')!;
  private carryIconEl = document.getElementById('carry-icon')!;
  private carryTitleEl = document.getElementById('carry-title')!;
  private carrySubEl = document.getElementById('carry-sub')!;
  private wantedBannerEl = document.getElementById('wanted-banner')!;
  private wantedSubEl = document.getElementById('wanted-sub')!;
  private gtaStarsEl = document.getElementById('gta-stars')!;
  private bustedBannerEl = document.getElementById('busted-banner')!;
  private bustedSubEl = document.getElementById('busted-sub')!;
  private bustedTimeout: number | null = null;
  private crosshairEl = document.getElementById('gun-crosshair')!;
  private crosshairLabelEl = document.getElementById('crosshair-target-label')!;
  private crosshairAmmoEl = document.getElementById('crosshair-ammo')!;
  private touchPunchEl = document.getElementById('touch-punch');
  private recoilTimeout: number | null = null;
  private equippedBarEl = document.getElementById('equipped-bar')!;
  private eventBannerEl = document.getElementById('event-banner')!;
  private eventBannerIconEl = document.getElementById('event-banner-icon')!;
  private eventBannerTextEl = document.getElementById('event-banner-text')!;
  private bossHpPanelEl = document.getElementById('boss-hp-panel')!;
  private bossHpTitleEl = document.getElementById('boss-hp-title')!;
  private bossHpFillEl = document.getElementById('boss-hp-fill')!;
  private toastContainerEl = document.getElementById('toast-container')!;
  private thiefHpPanelEl = document.getElementById('thief-hp-panel')!;
  private thiefHpFillEl = document.getElementById('thief-hp-fill')!;
  private promptEl = document.getElementById('action-prompt')!;
  private promptKeyEl = document.getElementById('prompt-key')!;
  private promptTextEl = document.getElementById('prompt-text')!;
  private secondaryPromptEl = document.getElementById('secondary-prompt')!;
  private secondaryKeyEl = document.getElementById('secondary-key')!;
  private secondaryTextEl = document.getElementById('secondary-text')!;
  private minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
  private minimapCtx = this.minimapCanvas.getContext('2d')!;
  private worldOverlayEl = document.getElementById('world-overlay')!;
  private questListEl = document.getElementById('quest-list')!;
  private questDoneEl = document.getElementById('quest-done-count')!;
  private formDockEl = document.getElementById('hero-form-dock')!;
  private feverTitleEl = document.getElementById('fever-title')!;
  private feverPctEl = document.getElementById('fever-pct')!;
  private feverFillEl = document.getElementById('fever-fill')!;
  private formSelectorEl = document.getElementById('form-selector')!;
  private transformBtn = document.getElementById('btn-transform') as HTMLButtonElement;
  private mpStatusEl = document.getElementById('mp-status')!;
  private mpRoomPillEl = document.getElementById('mp-room-pill')!;
  private mpLeaderboardEl = document.getElementById('mp-leaderboard')!;

  private tagEls = new Map<string, HTMLDivElement>();
  private speechEls = new Map<string, HTMLDivElement>();
  private lastPoints = Number.NaN;
  private formButtons = new Map<BossType, HTMLButtonElement>();
  onGadgetClick?: (
    action: 'stop_sign' | 'skateboard' | 'hero_car' | 'water_blaster' | 'star_blaster' | 'smoke_bomb' | 'banana_trap' | 'heal_potion'
  ) => void;

  initHeroForms(onSelect: (id: BossType) => void, onActivate: () => void): void {
    this.formSelectorEl.innerHTML = '';
    for (const bossType of BOSS_TYPE_ORDER) {
      const f = BOSS_FORM_DEFS[bossType];
      const btn = document.createElement('button');
      btn.className = 'form-pill';
      btn.title = `${f.icon} บอส${f.name} [${f.key}]\nท่าไม้ตาย [C]/[V]: ${f.skillName} — ${f.skillDesc}\nติดตัว: ${f.passiveDesc}`;
      btn.innerHTML = `<span class="form-pill-icon">${f.icon}</span><span class="form-pill-key">[${f.key}]</span>`;
      btn.addEventListener('click', () => {
        btn.blur();
        onSelect(bossType);
      });
      this.formSelectorEl.appendChild(btn);
      this.formButtons.set(bossType, btn);
    }
    this.transformBtn.addEventListener('click', () => {
      this.transformBtn.blur();
      onActivate();
    });
  }

  updateHeroForms(
    unlockedBossForms: BossType[],
    selectedForm: BossType | null,
    activeForm: BossType | null,
    feverGauge: number,
    formTimer: number,
    formMaxDuration: number,
    bossSkillCooldown: number
  ): void {
    for (const [id, btn] of this.formButtons) {
      const locked = !unlockedBossForms.includes(id);
      btn.classList.toggle('locked', locked);
      btn.classList.toggle('selected', !locked && id === (activeForm ?? selectedForm));
    }

    const effectiveSelected = selectedForm ?? unlockedBossForms[0] ?? null;
    this.formDockEl.classList.toggle('ready', !activeForm && effectiveSelected !== null && feverGauge >= 100);
    this.formDockEl.classList.toggle('active', activeForm !== null);

    if (activeForm) {
      const actDef = BOSS_FORM_DEFS[activeForm];
      this.feverTitleEl.textContent = `${actDef.icon} ร่างบอส ${actDef.name}`;
      this.feverPctEl.textContent = `${Math.ceil(formTimer)} วิ`;
      this.feverFillEl.style.width = `${Math.max(0, (formTimer / formMaxDuration) * 100)}%`;
      if (bossSkillCooldown > 0.05) {
        this.transformBtn.textContent = `⏳ ท่าบอสพร้อมใน ${bossSkillCooldown.toFixed(1)} วิ`;
        this.transformBtn.disabled = true;
      } else {
        this.transformBtn.textContent = `💥 [C]/[V] ใช้ท่า: ${actDef.skillName}!`;
        this.transformBtn.disabled = false;
      }
    } else if (!effectiveSelected) {
      const pct = Math.floor(feverGauge);
      this.feverTitleEl.textContent = `👑 ไอเทมแปลงร่างบอส (${unlockedBossForms.length}/9)`;
      this.feverPctEl.textContent = `${pct}%`;
      this.feverFillEl.style.width = `${Math.min(100, pct)}%`;
      this.transformBtn.textContent = `🔒 ปราบบอสเพื่อรับไอเทมแปลงร่างบอส!`;
      this.transformBtn.disabled = true;
    } else {
      const selDef = BOSS_FORM_DEFS[effectiveSelected];
      const pct = Math.floor(feverGauge);
      this.feverTitleEl.textContent = `👑 ร่างบอส (${unlockedBossForms.length}/9): ${selDef.icon} ${selDef.name}`;
      this.feverPctEl.textContent = `${pct}%`;
      this.feverFillEl.style.width = `${Math.min(100, pct)}%`;
      if (feverGauge >= 100) {
        this.transformBtn.textContent = `👑 กด [V] แปลงร่าง ${selDef.icon} ${selDef.name}!`;
        this.transformBtn.disabled = false;
      } else {
        this.transformBtn.textContent = `สะสมเกจแปลงร่างบอส (${pct}%)`;
        this.transformBtn.disabled = true;
      }
    }
  }

  updateQuests(quests: ActiveQuest[], completedTotal: number): void {
    this.questDoneEl.textContent = `สำเร็จ ${completedTotal}`;
    this.questListEl.innerHTML = '';
    for (const q of quests) {
      const row = document.createElement('div');
      row.className = 'quest-row';
      row.innerHTML = `
        <span class="quest-row-icon">${q.icon}</span>
        <div class="quest-row-main">
          <div class="quest-row-text">${q.title}</div>
          <div class="quest-row-meta">รางวัล +${q.reward} ⭐</div>
        </div>
        <span class="quest-row-prog">${q.progress}/${q.target}</span>
      `;
      this.questListEl.appendChild(row);
    }
  }

  updateScore(save: SaveManager): void {
    const pts = save.data.points;
    this.pointsEl.textContent = pts.toLocaleString();
    this.pointsEl.classList.toggle('negative', pts < 0);
    if (this.lastPoints !== pts) {
      this.lastPoints = pts;
      this.pointsEl.classList.remove('bump');
      void this.pointsEl.offsetWidth;
      this.pointsEl.classList.add('bump');
      setTimeout(() => this.pointsEl.classList.remove('bump'), 160);
    }

    const rank = getRankFromReputation(save.data.reputation);
    this.rankIconEl.textContent = rank.icon;
    this.rankNameEl.textContent = rank.name;
    this.repEl.textContent = `ชื่อเสียง ${save.data.reputation >= 0 ? '+' : ''}${save.data.reputation}`;
    this.achCountBtnEl.textContent = `${save.data.unlockedAchievements.length}/${ACHIEVEMENTS.length}`;
  }

  updateWeather(weather: WeatherType): void {
    const labels: Record<WeatherType, string> = {
      sunny: '☀️ แดดใส',
      sakura: '🌸 ซากุระปลิว',
      rain: '🌧️ ฝนตก',
      rainbow: '🌈 สายรุ้ง!',
    };
    this.weatherPillEl.textContent = labels[weather];
  }

  updateRaceHud(active: boolean, currentRing: number, totalRings: number, elapsed: number): void {
    if (!active) {
      this.raceHudEl.classList.add('hidden');
      return;
    }
    this.raceHudEl.classList.remove('hidden');
    this.raceRingsEl.textContent = `🏁 ห่วง ${currentRing} / ${totalRings}`;
    this.raceTimerEl.textContent = `${elapsed.toFixed(2)} วิ`;
  }

  updateMultiplayerBoard(online: boolean, room: string, count: number, entries: LeaderboardEntry[]): void {
    this.mpStatusEl.textContent = online ? `🟢 ออนไลน์ (${count} คน)` : '⚪ ออฟไลน์';
    this.mpRoomPillEl.textContent = `ห้อง ${room}`;
    this.mpLeaderboardEl.innerHTML = '';
    entries.forEach((e, idx) => {
      const row = document.createElement('div');
      row.className = `mp-row ${e.isSelf ? 'self' : ''} ${e.wanted ? 'wanted' : ''}`;
      const crown = idx === 0 ? '👑 ' : e.wanted ? '🎯 ' : `${idx + 1}. `;
      row.innerHTML = `
        <span>${crown}${e.name}</span>
        <span class="mp-row-pts">⭐ ${e.points.toLocaleString()}</span>
      `;
      this.mpLeaderboardEl.appendChild(row);
    });
  }

  updateTimeOfDay(phase: 'day' | 'sunset' | 'night'): void {
    this.timePillEl.classList.remove('sunset', 'night');
    if (phase === 'night') {
      this.timePillEl.classList.add('night');
      this.timePillEl.textContent = '🌙 กลางคืน (+20% ⭐)';
    } else if (phase === 'sunset') {
      this.timePillEl.classList.add('sunset');
      this.timePillEl.textContent = '🌇 ยามเย็น';
    } else {
      this.timePillEl.textContent = '☀️ กลางวัน';
    }
  }

  updateStreak(count: number, mult: number, ratio: number): void {
    if (count < 2 || ratio <= 0) {
      this.streakWrapEl.classList.add('hidden');
      return;
    }
    this.streakWrapEl.classList.remove('hidden');
    this.streakLabelEl.textContent = `🔥 คอมโบความดี x${mult.toFixed(1)}`;
    this.streakCountEl.textContent = `${count} ต่อเนื่อง`;
    this.streakFillEl.style.width = `${Math.max(0, Math.min(100, ratio * 100))}%`;
  }

  updateEventBanner(info: EventBannerInfo): void {
    this.eventBannerIconEl.textContent = info.icon;
    this.eventBannerTextEl.textContent = info.text;
    this.eventBannerEl.classList.remove('active-boss', 'active-rush');
    if (info.mode === 'boss') this.eventBannerEl.classList.add('active-boss');
    else if (info.mode === 'rush') this.eventBannerEl.classList.add('active-rush');
  }

  updateEquipped(
    save: SaveManager,
    stopSignActive: number,
    stopSignCooldown: number,
    onSkateboard: boolean,
    smokeBombCooldown = 0,
    powerUpTimers?: { speed: number; thunder: number; shield: number; magnet: number },
    heroCarRepairCooldown = 0,
    equippedGun: 'water' | 'star' | null = null
  ): void {
    this.equippedBarEl.innerHTML = '';

    // Show active temporary Power-Up countdown badges first!
    if (powerUpTimers) {
      const buffs: [number, string][] = [
        [powerUpTimers.speed, '🚀 สปีด'],
        [powerUpTimers.thunder, '💥 หมัดสายฟ้า'],
        [powerUpTimers.shield, '🛡️ บาเรีย'],
        [powerUpTimers.magnet, '🧲 ดูดทรัพย์ x2'],
      ];
      for (const [sec, label] of buffs) {
        if (sec <= 0) continue;
        const chip = document.createElement('div');
        chip.className = 'equip-chip';
        chip.style.background = 'linear-gradient(135deg, #fef08a, #f97316)';
        chip.style.color = '#451a03';
        chip.textContent = `${label} ${Math.ceil(sec)}s`;
        this.equippedBarEl.appendChild(chip);
      }
    }

    if (save.data.equippedPets.length > 0) {
      const chip = document.createElement('div');
      chip.className = 'equip-chip';
      chip.textContent = `🐾 ทีมสัตว์สู้ ${save.data.equippedPets.length}/3`;
      this.equippedBarEl.appendChild(chip);
    }

    const bindChipAction = (
      chip: HTMLDivElement,
      action: 'stop_sign' | 'skateboard' | 'hero_car' | 'water_blaster' | 'star_blaster' | 'smoke_bomb' | 'banana_trap' | 'heal_potion'
    ) => {
      chip.classList.add('clickable');
      chip.addEventListener('click', () => this.onGadgetClick?.(action));
    };

    for (const item of SHOP_ITEMS) {
      if (!save.hasItem(item.id)) continue;
      const chip = document.createElement('div');
      chip.className = 'equip-chip';
      if (item.id === 'heal_potion') {
        const left = save.getCharges('heal_potion');
        chip.textContent = `🍰 ยาหัวใจ (${left}) [K]`;
        bindChipAction(chip, 'heal_potion');
      } else if (item.id === 'stop_sign') {
        const left = save.getCharges('stop_sign');
        if (stopSignActive > 0) chip.textContent = `🛑 หยุดรถ ${Math.ceil(stopSignActive)}s`;
        else if (stopSignCooldown > 0) {
          chip.classList.add('cooldown');
          chip.textContent = `🛑 รอ ${Math.ceil(stopSignCooldown)}s (${left})`;
        } else {
          chip.textContent = `🛑 ป้ายหยุด (${left}) [R]`;
        }
        bindChipAction(chip, 'stop_sign');
      } else if (item.id === 'skateboard') {
        chip.textContent = onSkateboard ? '🛹 กำลังขี่ [T]' : '🛹 สเก็ตบอร์ด [T]';
        bindChipAction(chip, 'skateboard');
      } else if (item.id === 'hero_car') {
        if (heroCarRepairCooldown > 0) {
          chip.classList.add('cooldown');
          chip.textContent = `🔧 ซ่อมรถ ${Math.ceil(heroCarRepairCooldown)}s`;
        } else {
          chip.textContent = '🚙 รถฮีโร่ [J]';
        }
        bindChipAction(chip, 'hero_car');
      } else if (item.id === 'water_blaster') {
        const left = save.getCharges('water_blaster');
        if (equippedGun === 'water') chip.classList.add('active-gun');
        chip.textContent = equippedGun === 'water' ? `🎯 ปืนน้ำ (${left})` : `🔫 ปืนน้ำ (${left}) [U]`;
        bindChipAction(chip, 'water_blaster');
      } else if (item.id === 'star_blaster') {
        const left = save.getCharges('star_blaster');
        if (equippedGun === 'star') chip.classList.add('active-gun');
        chip.textContent = equippedGun === 'star' ? `🎯 สตาร์กัน (${left})` : `🌟 สตาร์กัน (${left}) [U]`;
        bindChipAction(chip, 'star_blaster');
      } else {
        chip.textContent = `${item.icon} ${item.name}`;
      }
      this.equippedBarEl.appendChild(chip);
    }

    if (save.hasBlackMarketItem('smoke_bomb')) {
      const left = save.getCharges('smoke_bomb');
      const chip = document.createElement('div');
      chip.className = `equip-chip ${smokeBombCooldown > 0 ? 'cooldown' : ''}`;
      chip.textContent =
        smokeBombCooldown > 0 ? `💨 รอ ${Math.ceil(smokeBombCooldown)}s (${left})` : `💨 ควัน (${left}) [X]`;
      bindChipAction(chip, 'smoke_bomb');
      this.equippedBarEl.appendChild(chip);
    }
    if (save.hasBlackMarketItem('banana_trap')) {
      const left = save.getCharges('banana_trap');
      const chip = document.createElement('div');
      chip.className = 'equip-chip';
      chip.textContent = `🍌 กล้วย (${left}) [I]`;
      bindChipAction(chip, 'banana_trap');
      this.equippedBarEl.appendChild(chip);
    }
    if (save.hasBlackMarketItem('sneaky_boots')) {
      const chip = document.createElement('div');
      chip.className = 'equip-chip';
      chip.textContent = '🥾 ตีนแมว (+150⭐)';
      this.equippedBarEl.appendChild(chip);
    }
  }

  setKoPenaltyText(lostPoints: number): void {
    this.koPenaltyEl.textContent =
      lostPoints > 0
        ? `💸 เสียแต้มความดีครึ่งหนึ่ง (-${lostPoints.toLocaleString()} ⭐)`
        : 'พักฟื้น 10 วินาที แล้วกลับมาลุยต่อ!';
  }

  updateHearts(hp: number, maxHp: number, koTimer: number): void {
    const filled = Math.max(0, Math.min(maxHp, Math.round(hp)));
    const empty = Math.max(0, maxHp - filled);
    this.heartsBarEl.textContent = '❤️'.repeat(filled) + '🤍'.repeat(empty);
    this.heartsTextEl.textContent = `${filled}/${maxHp}`;

    if (koTimer > 0) {
      this.koOverlayEl.classList.remove('hidden');
      this.koCountdownEl.textContent = `${Math.ceil(koTimer)}`;
    } else {
      this.koOverlayEl.classList.add('hidden');
    }
  }

  updateCrosshair(active: boolean, lockedLabel: string | null, ammoText?: string): void {
    this.crosshairEl.classList.toggle('hidden', !active);
    this.crosshairEl.classList.toggle('locked', active && lockedLabel !== null);
    if (active && lockedLabel) {
      this.crosshairLabelEl.textContent = `🎯 ${lockedLabel}`;
      this.crosshairLabelEl.classList.remove('hidden');
    } else {
      this.crosshairLabelEl.classList.add('hidden');
    }
    if (active && ammoText) {
      this.crosshairAmmoEl.textContent = ammoText;
      this.crosshairAmmoEl.classList.remove('hidden');
    } else {
      this.crosshairAmmoEl.classList.add('hidden');
    }
    if (this.touchPunchEl) {
      this.touchPunchEl.textContent = active ? '🔫' : '🥊';
    }
  }

  triggerCrosshairRecoil(): void {
    this.crosshairEl.classList.add('recoil');
    if (this.recoilTimeout !== null) window.clearTimeout(this.recoilTimeout);
    this.recoilTimeout = window.setTimeout(() => {
      this.crosshairEl.classList.remove('recoil');
      this.recoilTimeout = null;
    }, 90);
  }

  showBustedBanner(subText: string): void {
    this.bustedSubEl.textContent = subText;
    this.bustedBannerEl.classList.remove('hidden');
    if (this.bustedTimeout !== null) window.clearTimeout(this.bustedTimeout);
    this.bustedTimeout = window.setTimeout(() => {
      this.bustedBannerEl.classList.add('hidden');
      this.bustedTimeout = null;
    }, 2400);
  }

  updateStatus(
    stamina: number,
    carriedWallets: number,
    carriedTrash: number,
    carryingKitten: boolean,
    isEscorting: boolean,
    wantedTimer: number,
    wantedLevel: number,
    thiefHp: { hp: number; maxHp: number; knockedOut: boolean } | null,
    bossHp: { hp: number; maxHp: number; knockedOut: boolean; bossType: BossType; level: number; rewardBase: number } | null,
    taxiDest?: string | null,
    isDrivingCar = false,
    carDurabilityPct = 100,
    kittenDistMeters: number | null = null
  ): void {
    this.staminaFillEl.style.width = `${Math.max(0, Math.min(100, stamina))}%`;

    if (taxiDest) {
      this.carryBannerEl.classList.remove('hidden');
      this.carryIconEl.textContent = '🚕';
      this.carryTitleEl.textContent = `ส่งผู้โดยสารไป ${taxiDest} • สภาพรถ ${carDurabilityPct}%`;
      this.carrySubEl.textContent =
        carDurabilityPct < 35
          ? '⚠️ รถควันขึ้นใกล้พัง! แวะอู่ Pay \'n\' Spray ซ่อมได้ (+70 ⭐)'
          : 'ขับตามจุดสีเหลืองบนแผนที่ให้ทันเวลา (+70 ⭐)';
    } else if (isDrivingCar) {
      this.carryBannerEl.classList.remove('hidden');
      this.carryIconEl.textContent = carDurabilityPct < 35 ? '🔥' : '🚗';
      this.carryTitleEl.textContent = `กำลังขับรถซิ่ง • สภาพรถ ${carDurabilityPct}%`;
      this.carrySubEl.textContent =
        carDurabilityPct < 35
          ? '⚠️ รถใกล้พังแล้ว! รีบขับเข้าอู่ Pay \'n\' Spray ซ่อม (50 ⭐)'
          : 'WASD ขับ • Shift ไนโตร • Space แตร • Y แท็กซี่ • E ลงรถ';
    } else if (carryingKitten) {
      this.carryBannerEl.classList.remove('hidden');
      this.carryIconEl.textContent = '🐱';
      this.carryTitleEl.textContent =
        kittenDistMeters !== null
          ? `อุ้มลูกแมวอยู่บนหัว! (อีก ${kittenDistMeters} ม.)`
          : 'อุ้มลูกแมวอยู่บนหัว!';
      this.carrySubEl.textContent = 'เดินหรือขับรถตามลูกศรสีส้มบนหัวไปคืนเจ้าของ (+85 ⭐)';
    } else if (isEscorting) {
      this.carryBannerEl.classList.remove('hidden');
      this.carryIconEl.textContent = '🚦';
      this.carryTitleEl.textContent = 'กำลังจูงมือพาข้ามถนน!';
      this.carrySubEl.textContent = 'เดินไปที่วงกลมสีเขียวฝั่งตรงข้ามอย่างปลอดภัย';
    } else if (carriedWallets > 0) {
      this.carryBannerEl.classList.remove('hidden');
      this.carryIconEl.textContent = '💰';
      this.carryTitleEl.textContent = `ถือกระเป๋าเงินอยู่ ${carriedWallets} ใบ!`;
      this.carrySubEl.textContent = 'ไปส่งป้อมตำรวจ [E] (+45 ⭐) หรือแอบฮุบ [Q]';
    } else if (carriedTrash > 0) {
      this.carryBannerEl.classList.remove('hidden');
      this.carryIconEl.textContent = '🗑️';
      this.carryTitleEl.textContent = `ถือขยะอยู่ ${carriedTrash} ชิ้น`;
      this.carrySubEl.textContent = 'นำไปทิ้งถังขยะสีเขียวใกล้ๆ (+18 ⭐)';
    } else {
      this.carryBannerEl.classList.add('hidden');
    }

    if (wantedTimer > 0) {
      this.wantedBannerEl.classList.remove('hidden');
      const lv = Math.max(1, Math.min(5, wantedLevel));
      this.gtaStarsEl.textContent = '★'.repeat(lv) + '☆'.repeat(5 - lv);
      const policeCarHint =
        lv >= 5
          ? '🚁 ฮ.ตำรวจ+รถ 3 คัน! รีบเข้าอู่ Pay \'n\' Spray!'
          : lv === 4
            ? '⚠️ รถตำรวจ 2 คัน + แถบหนามดักถนน!'
            : lv === 3
              ? '🚔 รถตำรวจไซเรนออกไล่ดักหน้า!'
              : lv === 2
                ? '👮 ตำรวจ 2 นายพุ่งชาร์จไล่ล่า!'
                : 'วิ่งหนีให้พ้นระยะตำรวจ หรือเข้าอู่ล้างดาว';
      this.wantedSubEl.textContent = `${policeCarHint} (${Math.ceil(wantedTimer)} วิ)`;
    } else {
      this.wantedBannerEl.classList.add('hidden');
    }

    if (bossHp) {
      const meta = BOSS_TYPE_META[bossHp.bossType];
      this.bossHpPanelEl.classList.remove('hidden');
      this.bossHpTitleEl.textContent = bossHp.knockedOut
        ? `💫 ${meta.icon} ${meta.name} Lv.${bossHp.level} สลบแล้ว! กด [E] จับรับ +${bossHp.rewardBase} ⭐!`
        : `${meta.icon} ${meta.name} Lv.${bossHp.level} (${bossHp.hp}/${bossHp.maxHp}) — ${meta.dodgeHint}`;
      this.bossHpFillEl.style.width = `${(bossHp.hp / bossHp.maxHp) * 100}%`;
    } else {
      this.bossHpPanelEl.classList.add('hidden');
    }

    if (thiefHp && !bossHp) {
      this.thiefHpPanelEl.classList.remove('hidden');
      this.thiefHpFillEl.style.width = `${(thiefHp.hp / thiefHp.maxHp) * 100}%`;
    } else {
      this.thiefHpPanelEl.classList.add('hidden');
    }
  }

  updatePrompt(prompt: ActionPromptState | null): void {
    if (!prompt) {
      this.promptEl.classList.add('hidden');
      this.secondaryPromptEl.classList.add('hidden');
      return;
    }
    this.promptEl.classList.remove('hidden');
    this.promptKeyEl.textContent = prompt.key;
    this.promptTextEl.textContent = prompt.text;

    if (prompt.secondaryKey && prompt.secondaryText) {
      this.secondaryPromptEl.classList.remove('hidden');
      this.secondaryKeyEl.textContent = prompt.secondaryKey;
      this.secondaryTextEl.textContent = prompt.secondaryText;
    } else {
      this.secondaryPromptEl.classList.add('hidden');
    }
  }

  showToast(message: string, variant: 'good' | 'bad' | 'alert' | 'normal' = 'normal'): void {
    const el = document.createElement('div');
    el.className = `toast ${variant}`;
    el.textContent = message;
    this.toastContainerEl.appendChild(el);
    while (this.toastContainerEl.children.length > 3) {
      this.toastContainerEl.firstElementChild?.remove();
    }
    setTimeout(() => {
      el.style.transition = 'opacity 0.35s ease, transform 0.35s ease';
      el.style.opacity = '0';
      el.style.transform = 'translateY(-8px)';
      setTimeout(() => el.remove(), 360);
    }, 3400);
  }

  updateMinimap(
    playerPos: THREE.Vector3,
    playerYaw: number,
    blips: MinimapBlip[],
    hasRadar: boolean
  ): void {
    const ctx = this.minimapCtx;
    const size = this.minimapCanvas.width;
    const half = size / 2;
    const range = hasRadar ? 105 : 70;
    const scale = (half - 10) / range;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#c8f59d';
    ctx.fillRect(0, 0, size, size);

    const toMap = (wx: number, wz: number) => ({
      mx: half + (wx - playerPos.x) * scale,
      my: half + (wz - playerPos.z) * scale,
    });

    const nw = toMap(-28, -28);
    const se = toMap(28, 28);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = Math.max(4, 9 * scale);
    ctx.strokeRect(nw.mx, nw.my, se.mx - nw.mx, se.my - nw.my);

    // Outer Ring Highway (±64.5) on Minimap!
    const onw = toMap(-64.5, -64.5);
    const ose = toMap(64.5, 64.5);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = Math.max(3, 7 * scale);
    ctx.strokeRect(onw.mx, onw.my, ose.mx - onw.mx, ose.my - onw.my);

    const c = toMap(0, 0);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(c.mx, c.my, Math.max(3, 3.6 * scale), 0, Math.PI * 2);
    ctx.fill();

    const pulseWave = 1 + Math.sin(performance.now() * 0.009) * 0.25;
    for (const b of blips) {
      let mx = half + (b.x - playerPos.x) * scale;
      let my = half + (b.z - playerPos.z) * scale;
      const dx = mx - half;
      const dy = my - half;
      const dist = Math.hypot(dx, dy);
      const maxR = half - 8;
      if (dist > maxR) {
        mx = half + (dx / dist) * maxR;
        my = half + (dy / dist) * maxR;
      }
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(mx, my, b.radius * (b.pulse ? pulseWave : 1), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(-playerYaw + Math.PI);
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4, 5);
    ctx.lineTo(-4, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  updateWorldOverlays(
    camera: THREE.Camera,
    playerPos: THREE.Vector3,
    labels: WorldLabel[],
    speeches: SpeechBubble[]
  ): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const proj = new THREE.Vector3();

    const seenTags = new Set<string>();
    for (const lbl of labels) {
      const dist = playerPos.distanceTo(lbl.position);
      if (dist > 46 && lbl.id !== 'lbl_thief' && lbl.id !== 'lbl_boss') continue;
      proj.copy(lbl.position).project(camera);
      if (proj.z > 1) continue;

      seenTags.add(lbl.id);
      let el = this.tagEls.get(lbl.id);
      if (!el) {
        el = document.createElement('div');
        this.worldOverlayEl.appendChild(el);
        this.tagEls.set(lbl.id, el);
      }
      el.className = `world-tag ${lbl.className}`;
      el.textContent = lbl.text;
      el.style.left = `${(proj.x * 0.5 + 0.5) * w}px`;
      el.style.top = `${(-proj.y * 0.5 + 0.5) * h}px`;
    }
    for (const [id, el] of this.tagEls) {
      if (!seenTags.has(id)) {
        el.remove();
        this.tagEls.delete(id);
      }
    }

    const seenSpeech = new Set<string>();
    for (const sp of speeches) {
      proj.copy(sp.position).add(new THREE.Vector3(0, 2.6, 0)).project(camera);
      if (proj.z > 1) continue;

      seenSpeech.add(sp.id);
      let el = this.speechEls.get(sp.id);
      if (!el) {
        el = document.createElement('div');
        this.worldOverlayEl.appendChild(el);
        this.speechEls.set(sp.id, el);
      }
      el.className = `world-speech ${sp.variant}`;
      el.textContent = sp.text;
      el.style.left = `${(proj.x * 0.5 + 0.5) * w}px`;
      el.style.top = `${(-proj.y * 0.5 + 0.5) * h}px`;
    }
    for (const [id, el] of this.speechEls) {
      if (!seenSpeech.has(id)) {
        el.remove();
        this.speechEls.delete(id);
      }
    }
  }
}
