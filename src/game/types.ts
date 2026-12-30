import * as THREE from 'three';

export type ShopItemId =
  | 'turbo_sneakers'
  | 'skateboard'
  | 'hero_gloves'
  | 'stop_sign'
  | 'good_radar'
  | 'cash_magnet'
  | 'hero_cape'
  | 'hero_car'
  | 'water_blaster'
  | 'star_blaster'
  | 'heal_potion';

export type BlackMarketItemId = 'smoke_bomb' | 'sneaky_boots' | 'shadow_form' | 'banana_trap';

export type ConsumableId = 'water_blaster' | 'star_blaster' | 'stop_sign' | 'smoke_bomb' | 'banana_trap' | 'heal_potion';

export interface ConsumablePackDef {
  packAmount: number;
  maxStack: number;
  unit: string;
}

export type HeroFormId = 'hulk' | 'quicksilver' | 'gravity' | 'ninja' | 'shadow';

export type SkillUpgradeId = 'power' | 'speed' | 'fever' | 'fortune' | 'pet_attack' | 'max_hearts';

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

export type GenderId = 'boy' | 'girl';
export type HairStyleId = 'spiky' | 'bob' | 'twintails' | 'ponytail' | 'curly';

export interface CharacterAppearance {
  gender: GenderId;
  hairStyle: HairStyleId;
  hairColor: number;
  shirtColor: number;
}

export type PowerUpType = 'speed' | 'thunder' | 'shield' | 'magnet' | 'fever';

export interface PowerUpDef {
  type: PowerUpType;
  icon: string;
  name: string;
  color: number;
  duration: number;
  description: string;
}

export const POWER_UP_DEFS: Record<PowerUpType, PowerUpDef> = {
  speed: {
    type: 'speed',
    icon: '🚀',
    name: 'ซูเปอร์สปีด',
    color: 0x38bdf8,
    duration: 8,
    description: 'วิ่งเร็วขึ้น +40% ไม่เสียพลังวิ่ง 8 วิ!',
  },
  thunder: {
    type: 'thunder',
    icon: '💥',
    name: 'หมัดสายฟ้า',
    color: 0xf97316,
    duration: 8,
    description: 'ต่อยแรง x1.6 กระเด็นไกล 8 วิ!',
  },
  shield: {
    type: 'shield',
    icon: '🛡️',
    name: 'บาเรียอมตะ',
    color: 0xfacc15,
    duration: 7,
    description: 'เกราะทองกันรถชน กันท่าบอส กันเพื่อนต่อย 7 วิ!',
  },
  magnet: {
    type: 'magnet',
    icon: '🧲',
    name: 'ดาวดูดทรัพย์',
    color: 0x22c55e,
    duration: 8,
    description: 'ดูดเงินไกล 22 ม. + แต้มความดีคูณ x1.4 นาน 8 วิ!',
  },
  fever: {
    type: 'fever',
    icon: '⚡',
    name: 'ลูกแก้วพลังแปลงร่าง',
    color: 0xa855f7,
    duration: 0,
    description: 'เติมเกจแปลงร่างฮีโร่ทันที +55%!',
  },
};

export interface MischiefProp {
  id: string;
  kind: 'hydrant' | 'vending' | 'bin';
  mesh: THREE.Group;
  position: THREE.Vector3;
  brokenTimer: number;
  geyser?: THREE.Mesh;
}

export type GachaRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface ShopItemDef {
  id: ShopItemId;
  icon: string;
  name: string;
  price: number;
  description: string;
  consumable?: ConsumablePackDef;
}

export interface BlackMarketItemDef {
  id: BlackMarketItemId;
  icon: string;
  name: string;
  price: number;
  description: string;
  consumable?: ConsumablePackDef;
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

export type BossType = 'bandit' | 'snake' | 'spider' | 'bear';

export interface BossTypeMeta {
  type: BossType;
  icon: string;
  name: string;
  dodgeHint: string;
  beaconColor: number;
}

export const BOSS_TYPE_ORDER: BossType[] = ['bandit', 'snake', 'spider', 'bear'];

export const BOSS_TYPE_META: Record<BossType, BossTypeMeta> = {
  bandit: {
    type: 'bandit',
    icon: '🎩',
    name: 'หัวหน้าจอมโจรทักซิโด้',
    dodgeHint: 'กระโดด [Space] หลบวงคลื่นสีแดง!',
    beaconColor: 0xa855f7,
  },
  snake: {
    type: 'snake',
    icon: '🐍',
    name: 'พญางูจงอางยักษ์',
    dodgeHint: 'หลบออกด้านข้าง! ระวังท่าพุ่งฉกเส้นตรง!',
    beaconColor: 0x22c55e,
  },
  spider: {
    type: 'spider',
    icon: '🕷️',
    name: 'ราชินีแมงมุมยักษ์',
    dodgeHint: 'อย่าเหยียบใยเหนียว + เข้าวงในหลบวงแหวน!',
    beaconColor: 0x9333ea,
  },
  bear: {
    type: 'bear',
    icon: '🐻',
    name: 'หมีคลั่งจอมพลัง',
    dodgeHint: 'วิ่งหนีพายุหมุน รอหมีมึนหัวแล้วค่อยสวน!',
    beaconColor: 0xf97316,
  },
};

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
  consumables: Record<ConsumableId, number>;
  skillLevels: Record<SkillUpgradeId, number>;
  townLevel: number; // 1..5
  bossLevel: number; // 1..∞
  unlockedHats: HatId[];
  equippedHat: HatId;
  unlockedPets: PetId[];
  equippedPets: PetId[];
  appearance: CharacterAppearance;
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
