import * as THREE from 'three';

export type ShopItemId =
  | 'turbo_sneakers'
  | 'skateboard'
  | 'hero_gloves'
  | 'stop_sign'
  | 'good_radar'
  | 'cash_magnet'
  | 'hero_cape';

export type BlackMarketItemId = 'smoke_bomb' | 'sneaky_boots' | 'shadow_form';

export type HeroFormId = 'hulk' | 'quicksilver' | 'gravity' | 'ninja' | 'shadow';

export type SkillUpgradeId = 'power' | 'speed' | 'fever' | 'fortune';

export type HatId =
  | 'none'
  | 'cat_ears'
  | 'frog_hat'
  | 'crown'
  | 'sunglasses'
  | 'angel_halo'
  | 'chef_hat'
  | 'headphones'
  | 'wizard_hat';

export type PetId = 'none' | 'shiba' | 'lucky_cat' | 'owl' | 'mini_dragon';

export type GachaRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface ShopItemDef {
  id: ShopItemId;
  icon: string;
  name: string;
  price: number;
  description: string;
}

export interface BlackMarketItemDef {
  id: BlackMarketItemId;
  icon: string;
  name: string;
  price: number;
  description: string;
}

export interface HeroFormDef {
  id: HeroFormId;
  key: string;
  icon: string;
  name: string;
  role: string;
  color: string;
  description: string;
}

export interface SkillUpgradeDef {
  id: SkillUpgradeId;
  icon: string;
  name: string;
  basePrice: number;
  maxLevel: number;
  description: (level: number) => string;
}

export interface TownUpgradeDef {
  level: number;
  icon: string;
  name: string;
  price: number;
  description: string;
}

export interface GachaEntry {
  kind: 'hat' | 'pet';
  id: HatId | PetId;
  icon: string;
  name: string;
  rarity: GachaRarity;
  perkText: string;
}

export interface ActiveQuest {
  id: string;
  type:
    | 'return_money'
    | 'catch_thief'
    | 'help_crosswalk'
    | 'rescue_kitten'
    | 'clean_trash'
    | 'defeat_boss'
    | 'reach_streak'
    | 'transform_hero'
    | 'ramp_stunt';
  title: string;
  icon: string;
  progress: number;
  target: number;
  reward: number;
}

export type WeatherType = 'sunny' | 'sakura' | 'rain' | 'rainbow';

export type AchievementId =
  | 'first_deed'
  | 'money_10'
  | 'thief_5'
  | 'boss_1'
  | 'boss_3'
  | 'boss_nohit'
  | 'escape_3'
  | 'kitten_3'
  | 'crosswalk_5'
  | 'gacha_6'
  | 'all_pets'
  | 'town_max'
  | 'race_gold'
  | 'hero_legend';

export interface AchievementDef {
  id: AchievementId;
  icon: string;
  name: string;
  description: string;
  reward: number;
}

export interface SaveData {
  points: number;
  reputation: number;
  ownedItems: ShopItemId[];
  ownedBlackMarketItems: BlackMarketItemId[];
  skillLevels: Record<SkillUpgradeId, number>;
  townLevel: number; // 1..5
  bossLevel: number; // 1..∞
  unlockedHats: HatId[];
  equippedHat: HatId;
  unlockedPets: PetId[];
  equippedPet: PetId;
  selectedForm: HeroFormId;
  questsCompleted: number;
  unlockedAchievements: AchievementId[];
  bestRaceTime: number | null;
  stats: {
    moneyReturned: number;
    moneyStolen: number;
    thievesCaught: number;
    bossesDefeated: number;
    bossNoHitWins: number;
    policeEscapes: number;
    crosswalksHelped: number;
    kittensRescued: number;
    trashCleaned: number;
    civiliansPunched: number;
  };
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height?: number;
  label?: string;
}

export interface RampZone {
  position: THREE.Vector3;
  direction: THREE.Vector3;
  radius: number;
}

export interface CrosswalkZone {
  id: string;
  start: THREE.Vector3;
  end: THREE.Vector3;
  center: THREE.Vector3;
  axis: 'x' | 'z';
}

export interface TrashBin {
  position: THREE.Vector3;
  mesh: THREE.Group;
}

export interface MinimapBlip {
  x: number;
  z: number;
  color: string;
  radius: number;
  pulse?: boolean;
}

export interface WorldLabel {
  id: string;
  position: THREE.Vector3;
  text: string;
  className: string;
}

export interface ActionPromptState {
  key: string;
  text: string;
  secondaryKey?: string;
  secondaryText?: string;
}

export interface RankInfo {
  icon: string;
  name: string;
}

export function getRankFromReputation(rep: number): RankInfo {
  if (rep <= -120) return { icon: '😈', name: 'จอมป่วนประจำซอย' };
  if (rep < 0) return { icon: '😜', name: 'เด็กซนตัวแสบ' };
  if (rep < 200) return { icon: '🙂', name: 'พลเมืองฝึกหัด' };
  if (rep < 500) return { icon: '😊', name: 'ผู้ช่วยใจดี' };
  if (rep < 900) return { icon: '🌟', name: 'คนดีศรีหมู่บ้าน' };
  if (rep < 1500) return { icon: '🦸', name: 'ฮีโร่ดีจังทาวน์' };
  if (rep < 2600) return { icon: '👑', name: 'เทพเจ้าแห่งความดี' };
  return { icon: '🌌', name: 'ตำนานซูเปอร์ฮีโร่จักรวาล' };
}
