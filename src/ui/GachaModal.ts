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
  private onEquipChanged: () => void;
  isOpen = false;

  constructor(
    save: SaveManager,
    onSpinResult: (entry: GachaEntry, isNew: boolean) => void,
    onEquipChanged: () => void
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
    const targetRarity = r < 0.1 ? 'legendary' : r < 0.32 ? 'epic' : r < 0.65 ? 'rare' : 'common';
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
      if (isNew) this.save.setEquippedPet(entry.id as PetId);
    }

    if (!isNew) {
      // Friendly duplicate refund!
      this.save.data.points += 40;
      this.save.save();
    }

    this.resultBox.classList.remove('hidden', 'rarity-common', 'rarity-rare', 'rarity-epic', 'rarity-legendary');
    this.resultBox.classList.add(`rarity-${entry.rarity}`);
    this.resultBox.innerHTML = `
      <div class="gacha-res-icon">${entry.icon}</div>
      <div class="gacha-res-info">
        <div class="gacha-res-badge">${entry.rarity.toUpperCase()} • ${isNew ? '✨ ใหม่! สวมใส่ให้ทันที!' : 'ซ้ำ! คืน +40 ⭐ & +15% เกจแปลงร่าง'}</div>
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
    this.countEl.textContent = `สะสมแล้ว ${unlockedCount} / ${GACHA_POOL.length}`;
    this.spinBtn.disabled = this.save.data.points < GACHA_COST;

    this.wardrobeGrid.innerHTML = '';

    // None / unequip buttons
    const makeCard = (
      icon: string,
      name: string,
      perk: string,
      rarity: string,
      unlocked: boolean,
      equipped: boolean,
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
        btn.textContent = equipped ? '✅ ใส่อยู่' : 'สวมใส่';
        btn.addEventListener('click', () => {
          onClick();
          this.onEquipChanged();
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
      () => this.save.setEquippedHat('none')
    );

    makeCard(
      '🐾',
      'พักสัตว์เลี้ยง',
      'เดินคนเดียว',
      'common',
      true,
      this.save.data.equippedPet === 'none',
      () => this.save.setEquippedPet('none')
    );

    for (const item of GACHA_POOL) {
      const unlocked =
        item.kind === 'hat'
          ? this.save.data.unlockedHats.includes(item.id as HatId)
          : this.save.data.unlockedPets.includes(item.id as PetId);
      const equipped =
        item.kind === 'hat'
          ? this.save.data.equippedHat === item.id
          : this.save.data.equippedPet === item.id;
      makeCard(item.icon, item.name, item.perkText, item.rarity, unlocked, equipped, () => {
        if (item.kind === 'hat') this.save.setEquippedHat(item.id as HatId);
        else this.save.setEquippedPet(item.id as PetId);
      });
    }
  }
}
