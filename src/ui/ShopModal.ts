import {
  BLACK_MARKET_ITEMS,
  getSkillUpgradePrice,
  SHOP_ITEMS,
  SKILL_UPGRADES,
  TOWN_UPGRADES,
} from '../game/ShopSystem';
import { SaveManager } from '../game/SaveManager';
import { BlackMarketItemId, ConsumableId, ShopItemId, SkillUpgradeId } from '../game/types';

export type ShopTab = 'items' | 'skills' | 'town' | 'blackmarket';

export class ShopModal {
  private modalEl = document.getElementById('shop-modal')!;
  private gridEl = document.getElementById('shop-grid')!;
  private pointsEl = document.getElementById('shop-points')!;
  private priceNoteEl = document.getElementById('shop-price-note')!;
  private closeBtn = document.getElementById('btn-close-shop')!;
  private tabBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.shop-tab-btn'));

  private save: SaveManager;
  private onPurchaseItem: (id: ShopItemId) => void;
  private onUpgradeSkill: (id: SkillUpgradeId) => void;
  private onUpgradeTown: (level: number) => void;
  private onPurchaseBlackMarket: (id: BlackMarketItemId) => void;
  private activeTab: ShopTab = 'items';
  isOpen = false;

  constructor(
    save: SaveManager,
    onPurchaseItem: (id: ShopItemId) => void,
    onUpgradeSkill: (id: SkillUpgradeId) => void,
    onUpgradeTown: (level: number) => void,
    onPurchaseBlackMarket: (id: BlackMarketItemId) => void
  ) {
    this.save = save;
    this.onPurchaseItem = onPurchaseItem;
    this.onUpgradeSkill = onUpgradeSkill;
    this.onUpgradeTown = onUpgradeTown;
    this.onPurchaseBlackMarket = onPurchaseBlackMarket;

    this.closeBtn.addEventListener('click', () => this.close());
    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.close();
    });

    for (const btn of this.tabBtns) {
      btn.addEventListener('click', () => {
        this.activeTab = (btn.dataset.tab as ShopTab) ?? 'items';
        this.render();
      });
    }
  }

  open(tab?: ShopTab): void {
    if (tab) this.activeTab = tab;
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

  render(): void {
    this.pointsEl.textContent = this.save.data.points.toLocaleString();
    for (const btn of this.tabBtns) {
      btn.classList.toggle('active', btn.dataset.tab === this.activeTab);
    }

    const heroMult = this.save.getHeroShopPriceMultiplier();
    const bmMult = this.save.getBlackMarketPriceMultiplier();

    if (this.activeTab === 'blackmarket') {
      this.priceNoteEl.classList.remove('hidden', 'bad-tax');
      this.priceNoteEl.classList.add('bm-note');
      this.priceNoteEl.textContent =
        bmMult < 1
          ? '🕶️ ยินดีต้อนรับสายแสบ! ชื่อเสียงติดลบได้รับส่วนลดตลาดมืด -15% ทันที!'
          : '🕶️ ตลาดมืดหลังร้าน: ขายอุปกรณ์สายลัดและร่างแอนตี้ฮีโร่ (ถ้าชื่อเสียงติดลบจะได้ส่วนลด -15%)';
    } else if (heroMult > 1) {
      this.priceNoteEl.classList.remove('hidden', 'bm-note');
      this.priceNoteEl.classList.add('bad-tax');
      this.priceNoteEl.textContent =
        '⚠️ ชื่อเสียงติดลบ! เจ้าของร้าน Hero Shop ระแวงคุณและคิดราคาแพงขึ้น +20% (ทำความดีคืนชื่อเสียงเพื่อลดราคา!)';
    } else {
      this.priceNoteEl.classList.add('hidden');
    }

    this.gridEl.innerHTML = '';

    if (this.activeTab === 'items') {
      for (const item of SHOP_ITEMS) {
        const price = Math.round(item.price * heroMult);
        const canAfford = this.save.data.points >= price;

        if (item.consumable) {
          const cid = item.id as ConsumableId;
          const cur = this.save.getCharges(cid);
          const isFull = cur >= item.consumable.maxStack;

          const card = document.createElement('div');
          card.className = `shop-item ${cur > 0 ? 'owned' : ''}`;
          card.innerHTML = `
            <div class="shop-item-icon">${item.icon}</div>
            <div class="shop-item-name">${item.name} <span class="lv-pill">${cur}/${item.consumable.maxStack} ${item.consumable.unit}</span></div>
            <div class="shop-item-desc">${item.description}</div>
          `;
          const btn = document.createElement('button');
          btn.className = `shop-buy-btn ${isFull ? 'owned-btn' : ''}`;
          if (isFull) {
            btn.textContent = `📦 เต็มคลังแล้ว (${cur} ${item.consumable.unit})`;
            btn.disabled = true;
          } else {
            btn.textContent = canAfford
              ? `ซื้อเติม +${item.consumable.packAmount} ${item.consumable.unit} (${price} ⭐)`
              : `ต้องมี ${price} ⭐`;
            btn.disabled = !canAfford;
            btn.addEventListener('click', () => {
              this.onPurchaseItem(item.id);
              this.render();
            });
          }
          card.appendChild(btn);
          this.gridEl.appendChild(card);
          continue;
        }

        const owned = this.save.hasItem(item.id);
        const card = document.createElement('div');
        card.className = `shop-item ${owned ? 'owned' : ''}`;
        card.innerHTML = `
          <div class="shop-item-icon">${item.icon}</div>
          <div class="shop-item-name">${item.name}</div>
          <div class="shop-item-desc">${item.description}</div>
        `;
        const btn = document.createElement('button');
        btn.className = `shop-buy-btn ${owned ? 'owned-btn' : ''}`;
        if (owned) {
          btn.textContent = '✅ สวมใส่แล้ว (ถาวร)';
          btn.disabled = true;
        } else {
          btn.textContent = canAfford ? `ซื้อ ${price} ⭐` : `ต้องมี ${price} ⭐`;
          btn.disabled = !canAfford;
          btn.addEventListener('click', () => {
            this.onPurchaseItem(item.id);
            this.render();
          });
        }
        card.appendChild(btn);
        this.gridEl.appendChild(card);
      }
    } else if (this.activeTab === 'skills') {
      for (const sk of SKILL_UPGRADES) {
        const lv = this.save.getSkillLevel(sk.id);
        const isMax = lv >= sk.maxLevel;
        const price = Math.round(getSkillUpgradePrice(sk, lv) * heroMult);
        const canAfford = this.save.data.points >= price;

        const card = document.createElement('div');
        card.className = `shop-item ${isMax ? 'owned' : ''}`;
        card.innerHTML = `
          <div class="shop-item-icon">${sk.icon}</div>
          <div class="shop-item-name">${sk.name} <span class="lv-pill">Lv.${lv}/${sk.maxLevel}</span></div>
          <div class="shop-item-desc">${sk.description(lv + (isMax ? 0 : 1))}</div>
        `;
        const btn = document.createElement('button');
        btn.className = `shop-buy-btn ${isMax ? 'owned-btn' : ''}`;
        if (isMax) {
          btn.textContent = '🌟 เต็มระดับแล้ว!';
          btn.disabled = true;
        } else {
          btn.textContent = canAfford ? `อัปเกรด ${price} ⭐` : `ต้องมี ${price} ⭐`;
          btn.disabled = !canAfford;
          btn.addEventListener('click', () => {
            this.onUpgradeSkill(sk.id);
            this.render();
          });
        }
        card.appendChild(btn);
        this.gridEl.appendChild(card);
      }
    } else if (this.activeTab === 'town') {
      for (const tw of TOWN_UPGRADES) {
        const built = this.save.data.townLevel >= tw.level;
        const isNext = this.save.data.townLevel + 1 === tw.level;
        const canAfford = this.save.data.points >= tw.price;

        const card = document.createElement('div');
        card.className = `shop-item ${built ? 'owned' : ''}`;
        card.innerHTML = `
          <div class="shop-item-icon">${tw.icon}</div>
          <div class="shop-item-name">เมือง Lv.${tw.level}: ${tw.name}</div>
          <div class="shop-item-desc">${tw.description}</div>
        `;
        const btn = document.createElement('button');
        btn.className = `shop-buy-btn ${built ? 'owned-btn' : ''}`;
        if (built) {
          btn.textContent = '🏗️ สร้างเสร็จแล้ว!';
          btn.disabled = true;
        } else if (!isNext) {
          btn.textContent = `🔒 สร้างเมือง Lv.${tw.level - 1} ก่อน`;
          btn.disabled = true;
        } else {
          btn.textContent = canAfford ? `บริจาคสร้าง ${tw.price} ⭐` : `ต้องมี ${tw.price} ⭐`;
          btn.disabled = !canAfford;
          btn.addEventListener('click', () => {
            this.onUpgradeTown(tw.level);
            this.render();
          });
        }
        card.appendChild(btn);
        this.gridEl.appendChild(card);
      }
    } else if (this.activeTab === 'blackmarket') {
      for (const bm of BLACK_MARKET_ITEMS) {
        const price = Math.round(bm.price * bmMult);
        const canAfford = this.save.data.points >= price;

        if (bm.consumable) {
          const cid = bm.id as ConsumableId;
          const cur = this.save.getCharges(cid);
          const isFull = cur >= bm.consumable.maxStack;

          const card = document.createElement('div');
          card.className = `shop-item bm-item ${cur > 0 ? 'owned' : ''}`;
          card.innerHTML = `
            <div class="shop-item-icon">${bm.icon}</div>
            <div class="shop-item-name">${bm.name} <span class="lv-pill">${cur}/${bm.consumable.maxStack} ${bm.consumable.unit}</span></div>
            <div class="shop-item-desc">${bm.description}</div>
          `;
          const btn = document.createElement('button');
          btn.className = `shop-buy-btn ${isFull ? 'owned-btn' : ''}`;
          if (isFull) {
            btn.textContent = `📦 เต็มคลังแล้ว (${cur} ${bm.consumable.unit})`;
            btn.disabled = true;
          } else {
            btn.textContent = canAfford
              ? `ซื้อเติม +${bm.consumable.packAmount} ${bm.consumable.unit} (${price} ⭐)`
              : `ต้องมี ${price} ⭐`;
            btn.disabled = !canAfford;
            btn.addEventListener('click', () => {
              this.onPurchaseBlackMarket(bm.id);
              this.render();
            });
          }
          card.appendChild(btn);
          this.gridEl.appendChild(card);
          continue;
        }

        const owned = this.save.hasBlackMarketItem(bm.id);
        const card = document.createElement('div');
        card.className = `shop-item bm-item ${owned ? 'owned' : ''}`;
        card.innerHTML = `
          <div class="shop-item-icon">${bm.icon}</div>
          <div class="shop-item-name">${bm.name}</div>
          <div class="shop-item-desc">${bm.description}</div>
        `;
        const btn = document.createElement('button');
        btn.className = `shop-buy-btn ${owned ? 'owned-btn' : ''}`;
        if (owned) {
          btn.textContent = '✅ ปลดล็อกแล้ว (ถาวร)';
          btn.disabled = true;
        } else {
          btn.textContent = canAfford ? `ซื้อ ${price} ⭐` : `ต้องมี ${price} ⭐`;
          btn.disabled = !canAfford;
          btn.addEventListener('click', () => {
            this.onPurchaseBlackMarket(bm.id);
            this.render();
          });
        }
        card.appendChild(btn);
        this.gridEl.appendChild(card);
      }
    }
  }
}
