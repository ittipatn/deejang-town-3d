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

export type BlackMarketItemId = 'smoke_bomb' | 'sneaky_boots' | 'banana_trap';

export type ConsumableId = 'water_blaster' | 'star_blaster' | 'stop_sign' | 'smoke_bomb' | 'banana_trap' | 'heal_potion';

export interface ConsumablePackDef {
  packAmount: number;
  maxStack: number;
  unit: string;
}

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

export interface BossFormDef {
  type: BossType;
  key: string;
  icon: string;
  name: string;
  skillName: string;
  skillDesc: string;
  passiveDesc: string;
  color: string;
  speedMult: number;
  damageMult: number;
  jumpPower: number;
  superArmor: boolean;
  doubleJump: boolean;
  farmMult: number;
  skillCooldown: number;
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

export type BossType = 'bandit' | 'snake' | 'spider' | 'bear' | 'mech' | 'dragon' | 'yeti' | 'shark' | 'phantom';

export interface BossTypeMeta {
  type: BossType;
  icon: string;
  name: string;
  dodgeHint: string;
  beaconColor: number;
}

export const BOSS_TYPE_ORDER: BossType[] = [
  'bandit',
  'snake',
  'spider',
  'bear',
  'mech',
  'dragon',
  'yeti',
  'shark',
  'phantom',
];

export const BOSS_TYPE_META: Record<BossType, BossTypeMeta> = {
  bandit: {
    type: 'bandit',
    icon: '🎩',
    name: 'หัวหน้าจอมโจรทักซิโด้',
    dodgeHint: 'กระโดดหลบทุบ 3 จังหวะ + หลบพุ่งและฝนระเบิด!',
    beaconColor: 0xa855f7,
  },
  snake: {
    type: 'snake',
    icon: '🐍',
    name: 'พญางูจงอางยักษ์',
    dodgeHint: 'หลบข้างพุ่งฉก 3 จังหวะ + ระวังลูกพิษและบ่อพิษ!',
    beaconColor: 0x22c55e,
  },
  spider: {
    type: 'spider',
    icon: '🕷️',
    name: 'ราชินีแมงมุมยักษ์',
    dodgeHint: 'เข้าวงใน→ออกวงนอกสลับจังหวะ + หลบใยและกระโดดตะครุบ!',
    beaconColor: 0x9333ea,
  },
  bear: {
    type: 'bear',
    icon: '🐻',
    name: 'หมีคลั่งจอมพลัง',
    dodgeHint: 'หนีพายุหมุน + กระโดดหลบกระทืบ 3 จังหวะขยายวง!',
    beaconColor: 0xf97316,
  },
  mech: {
    type: 'mech',
    icon: '🤖',
    name: 'หุ่นยนต์ยักษ์เมกะบอท',
    dodgeHint: 'หลบเลเซอร์ 3 จังหวะ + ฝนจรวด + ลูกพลาสม่า 8 ทิศ!',
    beaconColor: 0x38bdf8,
  },
  dragon: {
    type: 'dragon',
    icon: '🔥',
    name: 'ราชามังกรเพลิงยักษ์',
    dodgeHint: 'หลบโฉบไฟ 3 จังหวะ + ฝนอุกกาบาต + วงแหวนเพลิง!',
    beaconColor: 0xef4444,
  },
  yeti: {
    type: 'yeti',
    icon: '❄️',
    name: 'เยติหิมะคลั่ง',
    dodgeHint: 'กระโดดหลบทุบน้ำแข็ง 3 จังหวะ + พายุหิมะ + หอกน้ำแข็ง!',
    beaconColor: 0x06b6d4,
  },
  shark: {
    type: 'shark',
    icon: '🦈',
    name: 'ฉลามบกจอมเขมือบ',
    dodgeHint: 'หลบพุ่งงับ 3 จังหวะสุดไว + กระโดดงับ + พายุน้ำวน!',
    beaconColor: 0x2563eb,
  },
  phantom: {
    type: 'phantom',
    icon: '👻',
    name: 'จักรพรรดิวิญญาณเงา',
    dodgeHint: 'แหวนสลับ 2 จังหวะ + กระสุนวิญญาณ 10 ทิศ + ฝนคำสาป!',
    beaconColor: 0xec4899,
  },
};

export const BOSS_FORM_DEFS: Record<BossType, BossFormDef> = {
  bandit: {
    type: 'bandit',
    key: '1',
    icon: '🎩',
    name: 'จอมโจรทักซิโด้',
    skillName: 'ทุบคลื่น + ฝนระเบิด',
    skillDesc: 'ทุบคลื่นกระแทกวงกว้าง + ทิ้งระเบิด 4 ลูกรอบตัว!',
    passiveDesc: 'ดูดเงินไกล 18 ม. + แต้มความดี x1.35',
    color: '#a855f7',
    speedMult: 1.2,
    damageMult: 1.65,
    jumpPower: 12.2,
    superArmor: false,
    doubleJump: false,
    farmMult: 1.35,
    skillCooldown: 2.6,
  },
  snake: {
    type: 'snake',
    key: '2',
    icon: '🐍',
    name: 'พญางูจงอาง',
    skillName: 'พุ่งฉก + พ่นพิษ 8 ทิศ',
    skillDesc: 'พุ่งฉกสายฟ้าทะลวงศัตรู + พ่นลูกพิษ 8 ทิศ!',
    passiveDesc: 'วิ่งเร็ว +35% + กันใยหนืด',
    color: '#22c55e',
    speedMult: 1.35,
    damageMult: 1.6,
    jumpPower: 11.4,
    superArmor: false,
    doubleJump: false,
    farmMult: 1.0,
    skillCooldown: 2.3,
  },
  spider: {
    type: 'spider',
    key: '3',
    icon: '🕷️',
    name: 'ราชินีแมงมุม',
    skillName: 'แหวนใยสตั๊นยักษ์',
    skillDesc: 'ระเบิดแหวนใย 7.5 ม. สตั๊นศัตรูรอบทิศ + พุ่งตะครุบ!',
    passiveDesc: 'กระโดด 2 ชั้น (Double Jump) พริ้วสุดๆ',
    color: '#9333ea',
    speedMult: 1.25,
    damageMult: 1.6,
    jumpPower: 12.4,
    superArmor: false,
    doubleJump: true,
    farmMult: 1.0,
    skillCooldown: 2.5,
  },
  bear: {
    type: 'bear',
    key: '4',
    icon: '🐻',
    name: 'หมีคลั่งจอมพลัง',
    skillName: 'พายุหมุนหมีคลั่ง',
    skillDesc: 'ปั่นพายุหมุนซัดศัตรูปลิวต่อเนื่อง 2.4 วิ!',
    passiveDesc: 'Super Armor อมตะไม่กระเด็น + ตีแรง x2.0',
    color: '#f97316',
    speedMult: 1.12,
    damageMult: 2.0,
    jumpPower: 13.0,
    superArmor: true,
    doubleJump: false,
    farmMult: 1.0,
    skillCooldown: 3.2,
  },
  mech: {
    type: 'mech',
    key: '5',
    icon: '🤖',
    name: 'เมกะบอท',
    skillName: 'พลาสม่า 8 ทิศ + จรวด',
    skillDesc: 'ยิงลูกพลาสม่า 8 ทิศ + ปล่อยฝนจรวด 5 ลูกรอบตัว!',
    passiveDesc: 'เกราะเหล็ก Super Armor + ตีแรง x1.8',
    color: '#38bdf8',
    speedMult: 1.18,
    damageMult: 1.8,
    jumpPower: 12.4,
    superArmor: true,
    doubleJump: false,
    farmMult: 1.0,
    skillCooldown: 2.8,
  },
  dragon: {
    type: 'dragon',
    key: '6',
    icon: '🔥',
    name: 'ราชามังกรเพลิง',
    skillName: 'โฉบไฟ + ฝนอุกกาบาต',
    skillDesc: 'บินโฉบไฟพุ่งชน + เรียกอุกกาบาตเพลิง 6 ลูกถล่ม!',
    passiveDesc: 'วิ่งเร็ว +25% + บินกระโดด 2 ชั้น + ตีแรง x1.85',
    color: '#ef4444',
    speedMult: 1.25,
    damageMult: 1.85,
    jumpPower: 13.4,
    superArmor: false,
    doubleJump: true,
    farmMult: 1.1,
    skillCooldown: 2.8,
  },
  yeti: {
    type: 'yeti',
    key: '7',
    icon: '❄️',
    name: 'เยติหิมะคลั่ง',
    skillName: 'ทุบน้ำแข็ง + หอก 8 ทิศ',
    skillDesc: 'กระทืบแผ่นดินไหวแช่แข็ง + ยิงหอกน้ำแข็ง 8 ทิศ!',
    passiveDesc: 'เกราะน้ำแข็ง Super Armor + ตีแรง x1.85',
    color: '#06b6d4',
    speedMult: 1.15,
    damageMult: 1.85,
    jumpPower: 12.6,
    superArmor: true,
    doubleJump: false,
    farmMult: 1.0,
    skillCooldown: 2.6,
  },
  shark: {
    type: 'shark',
    key: '8',
    icon: '🦈',
    name: 'ฉลามบกจอมเขมือบ',
    skillName: 'พุ่งงับทะลวง + น้ำวน',
    skillDesc: 'พุ่งครีบความเร็วสูง 34 ม./วิ + ระเบิดน้ำวนรอบตัว!',
    passiveDesc: 'เร็วสุดในเกม +50% ไม่เสียพลังวิ่ง!',
    color: '#2563eb',
    speedMult: 1.5,
    damageMult: 1.75,
    jumpPower: 12.0,
    superArmor: false,
    doubleJump: false,
    farmMult: 1.0,
    skillCooldown: 2.1,
  },
  phantom: {
    type: 'phantom',
    key: '9',
    icon: '👻',
    name: 'วิญญาณเงา',
    skillName: 'กระสุน 10 ทิศ + คำสาป',
    skillDesc: 'ยิงกระสุนวิญญาณ 10 ทิศ + ระเบิดวงคำสาป 7 ม.!',
    passiveDesc: 'ล่องลอยไว +30% + Double Jump + ตีรัวคริติคอล',
    color: '#ec4899',
    speedMult: 1.3,
    damageMult: 1.75,
    jumpPower: 12.8,
    superArmor: false,
    doubleJump: true,
    farmMult: 1.2,
    skillCooldown: 2.5,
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
  unlockedBossForms: BossType[];
  selectedBossForm: BossType | null;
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
