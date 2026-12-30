import {
  AchievementId,
  BlackMarketItemId,
  BOSS_TYPE_ORDER,
  BossType,
  CharacterAppearance,
  ConsumableId,
  HatId,
  PetId,
  SaveData,
  ShopItemId,
  SkillUpgradeId,
} from './types';

const CONSUMABLE_IDS: ConsumableId[] = ['water_blaster', 'star_blaster', 'stop_sign', 'smoke_bomb', 'banana_trap', 'heal_potion'];
const MIGRATION_PACKS: Record<ConsumableId, number> = {
  water_blaster: 30,
  star_blaster: 40,
  stop_sign: 5,
  smoke_bomb: 3,
  banana_trap: 5,
  heal_potion: 3,
};

const SAVE_KEY = 'deejang_town_save_v2';
const LEGACY_SAVE_KEY = 'deejang_town_save_v1';

export function createDefaultSave(): SaveData {
  return {
    points: 50,
    reputation: 0,
    ownedItems: [],
    ownedBlackMarketItems: [],
    consumables: {
      water_blaster: 0,
      star_blaster: 0,
      stop_sign: 0,
      smoke_bomb: 0,
      banana_trap: 0,
      heal_potion: 0,
    },
    skillLevels: {
      power: 0,
      speed: 0,
      fever: 0,
      fortune: 0,
      pet_attack: 0,
      max_hearts: 0,
    },
    townLevel: 1,
    bossLevel: 1,
    unlockedHats: ['none'],
    equippedHat: 'none',
    unlockedPets: ['none'],
    equippedPets: [],
    appearance: {
      gender: 'boy',
      hairStyle: 'spiky',
      hairColor: 0x3b2314,
      shirtColor: 0x38bdf8,
    },
    unlockedBossForms: [],
    selectedBossForm: null,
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
      const parsed = JSON.parse(raw) as Partial<SaveData> & { equippedPet?: PetId };
      const def = createDefaultSave();

      let equippedPets: PetId[] = [];
      if (Array.isArray(parsed.equippedPets)) {
        equippedPets = parsed.equippedPets.filter((p) => p !== 'none').slice(0, 3) as PetId[];
      } else if (parsed.equippedPet && parsed.equippedPet !== 'none') {
        equippedPets = [parsed.equippedPet];
      }

      const ownedItems = Array.isArray(parsed.ownedItems) ? (parsed.ownedItems as ShopItemId[]) : [];
      const ownedBlackMarketItems = Array.isArray(parsed.ownedBlackMarketItems)
        ? (parsed.ownedBlackMarketItems as BlackMarketItemId[])
        : [];
      const consumables: Record<ConsumableId, number> = {
        ...def.consumables,
        ...(parsed.consumables ?? {}),
      };
      // One-time migration: existing players who already bought old permanent consumables get 1 starter pack!
      if (!parsed.consumables) {
        for (const cid of CONSUMABLE_IDS) {
          if (
            ownedItems.includes(cid as ShopItemId) ||
            ownedBlackMarketItems.includes(cid as BlackMarketItemId)
          ) {
            consumables[cid] = MIGRATION_PACKS[cid];
          }
        }
      }

      const unlockedBossForms: BossType[] = Array.isArray(parsed.unlockedBossForms)
        ? (parsed.unlockedBossForms.filter((b) => BOSS_TYPE_ORDER.includes(b as BossType)) as BossType[])
        : [];
      const selectedBossForm: BossType | null =
        parsed.selectedBossForm && unlockedBossForms.includes(parsed.selectedBossForm as BossType)
          ? (parsed.selectedBossForm as BossType)
          : unlockedBossForms[0] ?? null;

      return {
        points: typeof parsed.points === 'number' ? parsed.points : def.points,
        reputation: typeof parsed.reputation === 'number' ? parsed.reputation : def.reputation,
        ownedItems,
        ownedBlackMarketItems: ownedBlackMarketItems.filter((id) => (id as string) !== 'shadow_form'),
        consumables,
        skillLevels: {
          ...def.skillLevels,
          ...(parsed.skillLevels ?? {}),
        },
        townLevel: typeof parsed.townLevel === 'number' ? Math.max(1, Math.min(5, parsed.townLevel)) : 1,
        bossLevel: typeof parsed.bossLevel === 'number' ? Math.max(1, parsed.bossLevel) : 1,
        unlockedHats: Array.isArray(parsed.unlockedHats) ? (parsed.unlockedHats as HatId[]) : ['none'],
        equippedHat: parsed.equippedHat ?? 'none',
        unlockedPets: Array.isArray(parsed.unlockedPets) ? (parsed.unlockedPets as PetId[]) : ['none'],
        equippedPets,
        appearance: {
          ...def.appearance,
          ...(parsed.appearance ?? {}),
        },
        unlockedBossForms,
        selectedBossForm,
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

  getAppliedResetEpoch(): number {
    try {
      return Number(localStorage.getItem('deejang_server_reset_epoch') ?? '0') || 0;
    } catch {
      return 0;
    }
  }

  setAppliedResetEpoch(epoch: number): void {
    try {
      localStorage.setItem('deejang_server_reset_epoch', String(epoch));
    } catch {
      // ignore
    }
  }

  applyServerResetIfNewer(epoch: number): boolean {
    if (!epoch || epoch <= this.getAppliedResetEpoch()) return false;
    this.reset();
    this.setAppliedResetEpoch(epoch);
    return true;
  }

  isConsumable(id: string): id is ConsumableId {
    return (CONSUMABLE_IDS as string[]).includes(id);
  }

  getCharges(id: ConsumableId): number {
    return Math.max(0, Math.floor(this.data.consumables[id] ?? 0));
  }

  addCharges(id: ConsumableId, amount: number, maxStack: number): number {
    const prev = this.getCharges(id);
    const next = Math.min(maxStack, prev + amount);
    this.data.consumables[id] = next;
    this.save();
    return next - prev;
  }

  consumeCharge(id: ConsumableId): boolean {
    const cur = this.getCharges(id);
    if (cur <= 0) return false;
    this.data.consumables[id] = cur - 1;
    this.save();
    return true;
  }

  hasItem(id: ShopItemId): boolean {
    if (this.isConsumable(id)) return this.getCharges(id) > 0;
    return this.data.ownedItems.includes(id);
  }

  hasBlackMarketItem(id: BlackMarketItemId): boolean {
    if (this.isConsumable(id)) return this.getCharges(id) > 0;
    return this.data.ownedBlackMarketItems.includes(id);
  }

  hasEquippedPet(id: PetId): boolean {
    return this.data.equippedPets.includes(id);
  }

  // Dynamic Difficulty Tier based on Player's Gear, Skills, Pets & Boss progress!
  getDifficultyTier(): number {
    const itemPts = this.data.ownedItems.length * 1.4 + this.data.ownedBlackMarketItems.length * 1.4;
    const skillPts =
      this.getSkillLevel('power') * 1.1 +
      this.getSkillLevel('speed') * 0.8 +
      this.getSkillLevel('fever') * 0.7;
    const petPts = this.data.equippedPets.length * 2.0;
    const bossPts = Math.max(0, this.data.bossLevel - 1) * 1.6;
    return Math.max(1, Math.min(10, 1 + Math.floor((itemPts + skillPts + petPts + bossPts) / 4.2)));
  }

  unlockBlackMarketItem(id: BlackMarketItemId): void {
    if (!this.data.ownedBlackMarketItems.includes(id)) {
      this.data.ownedBlackMarketItems.push(id);
      this.save();
    }
  }

  getHeroShopPriceMultiplier(): number {
    return this.data.reputation < 0 ? 1.2 : 1.0;
  }

  getBlackMarketPriceMultiplier(): number {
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
      if (this.hasItem('hero_cape')) mult *= 1.15;
      const fortuneLv = this.getSkillLevel('fortune');
      if (fortuneLv > 0) mult *= 1 + fortuneLv * 0.06;
      if (this.data.townLevel >= 2) mult *= 1.08;
    }
    const total = Math.round(basePoints * mult);
    this.data.points += total;
    this.data.reputation += total;
    this.save();
    return total;
  }

  halvePointsOnDeath(): number {
    if (this.data.points <= 0) return 0;
    const lost = Math.floor(this.data.points / 2);
    this.data.points -= lost;
    this.save();
    return lost;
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
    // Auto-equip if player has room in their 3-pet squad!
    if (id !== 'none' && this.data.equippedPets.length < 3 && !this.data.equippedPets.includes(id)) {
      this.data.equippedPets.push(id);
    }
    this.save();
    return true;
  }

  setEquippedHat(id: HatId): void {
    if (id === 'none' || this.data.unlockedHats.includes(id)) {
      this.data.equippedHat = id;
      this.save();
    }
  }

  toggleEquippedPet(id: PetId): 'equipped' | 'unequipped' | 'full' {
    if (id === 'none') {
      this.data.equippedPets = [];
      this.save();
      return 'unequipped';
    }
    if (!this.data.unlockedPets.includes(id)) return 'unequipped';
    const idx = this.data.equippedPets.indexOf(id);
    if (idx >= 0) {
      this.data.equippedPets.splice(idx, 1);
      this.save();
      return 'unequipped';
    }
    if (this.data.equippedPets.length >= 3) {
      return 'full';
    }
    this.data.equippedPets.push(id);
    this.save();
    return 'equipped';
  }

  hasBossForm(type: BossType): boolean {
    return this.data.unlockedBossForms.includes(type);
  }

  unlockBossForm(type: BossType): boolean {
    const isNew = !this.data.unlockedBossForms.includes(type);
    if (isNew) {
      this.data.unlockedBossForms.push(type);
    }
    if (!this.data.selectedBossForm || isNew) {
      this.data.selectedBossForm = type;
    }
    this.save();
    return isNew;
  }

  setSelectedBossForm(type: BossType): void {
    if (!this.data.unlockedBossForms.includes(type)) return;
    this.data.selectedBossForm = type;
    this.save();
  }

  setAppearance(app: CharacterAppearance): void {
    this.data.appearance = { ...app };
    this.save();
  }
}
