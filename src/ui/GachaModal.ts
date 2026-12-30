import { GACHA_COST, GACHA_POOL } from '../game/ShopSystem';
import { SaveManager } from '../game/SaveManager';
import { GachaEntry, HatId, PetId } from '../game/types';

export class GachaModal {
  private modalEl = document.getElementById('gacha-modal')!;
  private pointsEl = document.getElementById('gacha-points')!;
  private countEl = document.getElementById('gacha-collection-count')!;
  private spinBtn = document.getElementById('btn-spin-gacha') as HTMLButtonElement;
  private resultBox = document.getElementById('gacha-result')!;
  private wardrobeGrid = document.getElementById('wardrobe-grid')!;
  private closeBtn = document.getElementById('btn-close-gacha')!;

  private save: SaveManager;
  private onSpinResult: (entry: GachaEntry, isNew: boolean) => void;
  private onEquipChanged: (msg?: string) => void;
  isOpen = false;

  constructor(
    save: SaveManager,
    onSpinResult: (entry: GachaEntry, isNew: boolean) => void,
    onEquipChanged: (msg?: string) => void
  ) {
    this.save = save;
    this.onSpinResult = onSpinResult;
    this.onEquipChanged = onEquipChanged;

    this.closeBtn.addEventListener('click', () => this.close());
    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.close();
    });
    this.spinBtn.addEventListener('click', () => this.spin());
  }

  open(): void {
    this.isOpen = true;
    this.render();
    this.modalEl.classList.remove('hidden');
  }

  close(): void {
    this.isOpen = false;
    this.modalEl.classList.add('hidden');
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  private rollWeightedEntry(): GachaEntry {
    const r = Math.random();
    const targetRarity = r < 0.12 ? 'legendary' : r < 0.36 ? 'epic' : r < 0.68 ? 'rare' : 'common';
    const bucket = GACHA_POOL.filter((e) => e.rarity === targetRarity);
    return bucket[Math.floor(Math.random() * bucket.length)] ?? GACHA_POOL[0];
  }

  private spin(): void {
    if (!this.save.spendPoints(GACHA_COST)) return;

    const entry = this.rollWeightedEntry();
    let isNew = false;
    if (entry.kind === 'hat') {
      isNew = this.save.unlockHat(entry.id as HatId);
      if (isNew) this.save.setEquippedHat(entry.id as HatId);
    } else {
      isNew = this.save.unlockPet(entry.id as PetId);
    }

    if (!isNew) {
      this.save.data.points += 35;
      this.save.save();
    }

    this.resultBox.classList.remove('hidden', 'rarity-common', 'rarity-rare', 'rarity-epic', 'rarity-legendary');
    this.resultBox.classList.add(`rarity-${entry.rarity}`);
    this.resultBox.innerHTML = `
      <div class="gacha-res-icon">${entry.icon}</div>
      <div class="gacha-res-info">
        <div class="gacha-res-badge">${entry.rarity.toUpperCase()} • ${isNew ? '✨ ใหม่! พร้อมลุย!' : 'ซ้ำ! คืน +35 ⭐ & +8% เกจแปลงร่าง'}</div>
        <div class="gacha-res-name">${entry.name}</div>
        <div class="gacha-res-perk">${entry.perkText}</div>
      </div>
    `;

    this.onSpinResult(entry, isNew);
    this.render();
  }

  render(): void {
    this.pointsEl.textContent = this.save.data.points.toLocaleString();
    const unlockedCount =
      this.save.data.unlockedHats.filter((h) => h !== 'none').length +
      this.save.data.unlockedPets.filter((p) => p !== 'none').length;
    const petSlots = this.save.data.equippedPets.length;
    this.countEl.textContent = `สะสมแล้ว ${unlockedCount} / ${GACHA_POOL.length} • ทีมสัตว์เลี้ยงช่วยสู้: ${petSlots}/3 ตัว`;
    this.spinBtn.disabled = this.save.data.points < GACHA_COST;

    this.wardrobeGrid.innerHTML = '';

    const makeCard = (
      icon: string,
      name: string,
      perk: string,
      rarity: string,
      unlocked: boolean,
      equipped: boolean,
      btnText: string,
      onClick: () => void
    ) => {
      const card = document.createElement('div');
      card.className = `wardrobe-item rarity-${rarity} ${equipped ? 'equipped' : ''} ${!unlocked ? 'locked' : ''}`;
      card.innerHTML = `
        <div class="w-icon">${unlocked ? icon : '❓'}</div>
        <div class="w-name">${unlocked ? name : 'ยังไม่ปลดล็อก'}</div>
        <div class="w-perk">${unlocked ? perk : 'หมุนกาชาเพื่อลุ้นรับ!'}</div>
      `;
      if (unlocked) {
        const btn = document.createElement('button');
        btn.className = `w-btn ${equipped ? 'active' : ''}`;
        btn.textContent = btnText;
        btn.addEventListener('click', () => {
          onClick();
          this.render();
        });
        card.appendChild(btn);
      }
      this.wardrobeGrid.appendChild(card);
    };

    makeCard(
      '🚫',
      'ไม่ใส่หมวก',
      'โชว์ทรงผมฮีโร่',
      'common',
      true,
      this.save.data.equippedHat === 'none',
      this.save.data.equippedHat === 'none' ? '✅ ใช้อยู่' : 'ถอดหมวก',
      () => {
        this.save.setEquippedHat('none');
        this.onEquipChanged();
      }
    );

    makeCard(
      '🐾',
      'พักสัตว์เลี้ยงทั้งหมด',
      `กำลังพาออกรบ ${petSlots}/3 ตัว`,
      'common',
      true,
      petSlots === 0,
      petSlots === 0 ? '✅ พักอยู่' : 'พักทุกตัว',
      () => {
        this.save.toggleEquippedPet('none');
        this.onEquipChanged();
      }
    );

    for (const item of GACHA_POOL) {
      const isPet = item.kind === 'pet';
      const unlocked = isPet
        ? this.save.data.unlockedPets.includes(item.id as PetId)
        : this.save.data.unlockedHats.includes(item.id as HatId);
      const equipped = isPet
        ? this.save.hasEquippedPet(item.id as PetId)
        : this.save.data.equippedHat === item.id;
      const perkLabel = isPet ? `⚔️ ช่วยตีมอนสเตอร์ & บอส (เริ่ม 1 DMG) • ${item.perkText}` : item.perkText;
      const btnLabel = isPet
        ? equipped
          ? '✅ ออกรบอยู่ (กดถอด)'
          : petSlots >= 3
            ? 'เต็ม 3/3 ตัว'
            : 'พาออกรบ (+1)'
        : equipped
          ? '✅ ใส่อยู่'
          : 'สวมใส่';

      makeCard(item.icon, item.name, perkLabel, item.rarity, unlocked, equipped, btnLabel, () => {
        if (isPet) {
          const res = this.save.toggleEquippedPet(item.id as PetId);
          if (res === 'full') {
            this.onEquipChanged('🐾 ทีมสัตว์เลี้ยงเต็ม 3 ตัวแล้ว! กดถอดตัวเก่าออกก่อนนะ');
          } else {
            this.onEquipChanged();
          }
        } else {
          this.save.setEquippedHat(item.id as HatId);
          this.onEquipChanged();
        }
      });
    }
  }
}
