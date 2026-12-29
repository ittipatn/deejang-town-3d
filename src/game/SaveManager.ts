import {
  AchievementId,
  BlackMarketItemId,
  HatId,
  HeroFormId,
  PetId,
  SaveData,
  ShopItemId,
  SkillUpgradeId,
} from './types';

const SAVE_KEY = 'deejang_town_save_v2';
const LEGACY_SAVE_KEY = 'deejang_town_save_v1';

export function createDefaultSave(): SaveData {
  return {
    points: 100,
    reputation: 0,
    ownedItems: [],
    ownedBlackMarketItems: [],
    skillLevels: {
      power: 0,
      speed: 0,
      fever: 0,
      fortune: 0,
    },
    townLevel: 1,
    bossLevel: 1,
    unlockedHats: ['none'],
    equippedHat: 'none',
    unlockedPets: ['none'],
    equippedPet: 'none',
    selectedForm: 'hulk',
    questsCompleted: 0,
    unlockedAchievements: [],
    bestRaceTime: null,
    stats: {
      moneyReturned: 0,
      moneyStolen: 0,
      thievesCaught: 0,
      bossesDefeated: 0,
      bossNoHitWins: 0,
      policeEscapes: 0,
      crosswalksHelped: 0,
      kittensRescued: 0,
      trashCleaned: 0,
      civiliansPunched: 0,
    },
  };
}

export class SaveManager {
  data: SaveData;

  constructor() {
    this.data = this.load();
  }

  load(): SaveData {
    try {
      const raw = localStorage.getItem(SAVE_KEY) ?? localStorage.getItem(LEGACY_SAVE_KEY);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      const def = createDefaultSave();
      return {
        points: typeof parsed.points === 'number' ? parsed.points : def.points,
        reputation: typeof parsed.reputation === 'number' ? parsed.reputation : def.reputation,
        ownedItems: Array.isArray(parsed.ownedItems) ? (parsed.ownedItems as ShopItemId[]) : [],
        ownedBlackMarketItems: Array.isArray(parsed.ownedBlackMarketItems)
          ? (parsed.ownedBlackMarketItems as BlackMarketItemId[])
          : [],
        skillLevels: {
          ...def.skillLevels,
          ...(parsed.skillLevels ?? {}),
        },
        townLevel: typeof parsed.townLevel === 'number' ? Math.max(1, Math.min(5, parsed.townLevel)) : 1,
        bossLevel: typeof parsed.bossLevel === 'number' ? Math.max(1, parsed.bossLevel) : 1,
        unlockedHats: Array.isArray(parsed.unlockedHats) ? (parsed.unlockedHats as HatId[]) : ['none'],
        equippedHat: parsed.equippedHat ?? 'none',
        unlockedPets: Array.isArray(parsed.unlockedPets) ? (parsed.unlockedPets as PetId[]) : ['none'],
        equippedPet: parsed.equippedPet ?? 'none',
        selectedForm: parsed.selectedForm ?? 'hulk',
        questsCompleted: typeof parsed.questsCompleted === 'number' ? parsed.questsCompleted : 0,
        unlockedAchievements: Array.isArray(parsed.unlockedAchievements)
          ? (parsed.unlockedAchievements as AchievementId[])
          : [],
        bestRaceTime: typeof parsed.bestRaceTime === 'number' ? parsed.bestRaceTime : null,
        stats: {
          ...def.stats,
          ...(parsed.stats ?? {}),
        },
      };
    } catch {
      return createDefaultSave();
    }
  }

  save(): void {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota errors
    }
  }

  reset(): void {
    this.data = createDefaultSave();
    this.save();
  }

  hasItem(id: ShopItemId): boolean {
    return this.data.ownedItems.includes(id);
  }

  hasBlackMarketItem(id: BlackMarketItemId): boolean {
    return this.data.ownedBlackMarketItems.includes(id);
  }

  unlockBlackMarketItem(id: BlackMarketItemId): void {
    if (!this.data.ownedBlackMarketItems.includes(id)) {
      this.data.ownedBlackMarketItems.push(id);
      this.save();
    }
  }

  getHeroShopPriceMultiplier(): number {
    // Bad reputation (< 0) makes Hero Shop charge +20%!
    return this.data.reputation < 0 ? 1.2 : 1.0;
  }

  getBlackMarketPriceMultiplier(): number {
    // Bad reputation (< 0) earns a -15% underground discount!
    return this.data.reputation < 0 ? 0.85 : 1.0;
  }

  addStolenCash(cashGain: number, repPenalty: number): { cash: number; repLoss: number } {
    this.data.points += cashGain;
    this.data.reputation -= Math.abs(repPenalty);
    this.save();
    return { cash: cashGain, repLoss: -Math.abs(repPenalty) };
  }

  getSkillLevel(id: SkillUpgradeId): number {
    return this.data.skillLevels[id] ?? 0;
  }

  upgradeSkill(id: SkillUpgradeId): void {
    this.data.skillLevels[id] = (this.data.skillLevels[id] ?? 0) + 1;
    this.save();
  }

  addGoodness(basePoints: number, extraMultiplier = 1, applyPassiveBonuses = true): number {
    let mult = extraMultiplier;
    if (applyPassiveBonuses) {
      if (this.hasItem('hero_cape')) mult *= 1.25;
      const fortuneLv = this.getSkillLevel('fortune');
      if (fortuneLv > 0) mult *= 1 + fortuneLv * 0.1;
      if (this.data.townLevel >= 2) mult *= 1.1;
    }
    const total = Math.round(basePoints * mult);
    this.data.points += total;
    this.data.reputation += total;
    this.save();
    return total;
  }

  addBadDeed(penalty: number): number {
    const loss = Math.abs(Math.round(penalty));
    this.data.points -= loss;
    this.data.reputation -= loss;
    this.save();
    return -loss;
  }

  spendPoints(cost: number): boolean {
    if (this.data.points < cost) return false;
    this.data.points -= cost;
    this.save();
    return true;
  }

  unlockItem(id: ShopItemId): void {
    if (!this.data.ownedItems.includes(id)) {
      this.data.ownedItems.push(id);
      this.save();
    }
  }

  unlockHat(id: HatId): boolean {
    if (this.data.unlockedHats.includes(id)) return false;
    this.data.unlockedHats.push(id);
    this.save();
    return true;
  }

  unlockPet(id: PetId): boolean {
    if (this.data.unlockedPets.includes(id)) return false;
    this.data.unlockedPets.push(id);
    this.save();
    return true;
  }

  setEquippedHat(id: HatId): void {
    if (id === 'none' || this.data.unlockedHats.includes(id)) {
      this.data.equippedHat = id;
      this.save();
    }
  }

  setEquippedPet(id: PetId): void {
    if (id === 'none' || this.data.unlockedPets.includes(id)) {
      this.data.equippedPet = id;
      this.save();
    }
  }

  setSelectedForm(id: HeroFormId): void {
    this.data.selectedForm = id;
    this.save();
  }
}
