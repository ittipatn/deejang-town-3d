import {
  BlackMarketItemDef,
  BlackMarketItemId,
  GachaEntry,
  HeroFormDef,
  HeroFormId,
  ShopItemDef,
  ShopItemId,
  SkillUpgradeDef,
  SkillUpgradeId,
  TownUpgradeDef,
} from './types';

export const SHOP_ITEMS: ShopItemDef[] = [
  {
    id: 'turbo_sneakers',
    icon: '👟',
    name: 'รองเท้าเทอร์โบ',
    price: 120,
    description: 'วิ่งเร็วขึ้น 35% และใช้พลังวิ่งน้อยลง ไล่จับโจรได้สบายๆ!',
  },
  {
    id: 'skateboard',
    icon: '🛹',
    name: 'สเก็ตบอร์ดฮีโร่',
    price: 150,
    description: 'กด [T] ขี่สเก็ตบอร์ดซิ่งรอบเมืองไม่เสียพลังวิ่ง! เล่นท่ากระโดดบนเนินได้แต้มโบนัส!',
  },
  {
    id: 'good_radar',
    icon: '📡',
    name: 'เรดาร์ความดี',
    price: 150,
    description: 'แสดงลูกศร 3D บนหัวชี้ทางไปภารกิจใกล้ที่สุด + ขยายระยะ Minimap',
  },
  {
    id: 'stop_sign',
    icon: '🛑',
    name: 'ป้ายหยุดรถวิเศษ',
    price: 170,
    description: 'กด [R] ชูป้ายหยุดรถ รถทุกคันในเมืองจะหยุดนิ่ง 7 วินาที พาคนข้ามถนนชิลล์สุดๆ!',
  },
  {
    id: 'cash_magnet',
    icon: '🧲',
    name: 'แม่เหล็กดูดของตก',
    price: 190,
    description: 'ดูดเงินตกและขยะที่อยู่ใกล้ๆ เข้าหาตัวอัตโนมัติในระยะ 9 เมตร',
  },
  {
    id: 'hero_gloves',
    icon: '🥊',
    name: 'นวมฮีโร่จอมพลัง',
    price: 220,
    description: 'ต่อยโจรและบอสแรงขึ้น 2 เท่า ระยะต่อยกว้างขึ้น และสวมนวมแดงสุดเท่!',
  },
  {
    id: 'hero_cape',
    icon: '🦸',
    name: 'ผ้าคลุมซูเปอร์ฮีโร่',
    price: 350,
    description: 'สวมผ้าคลุมสีแดงปลิวไสว + โบนัสคะแนนความดีทุกกิจกรรม +25%!',
  },
  {
    id: 'water_blaster',
    icon: '🔫',
    name: 'ปืนฉีดน้ำแรงดันสูง',
    price: 240,
    description: 'กด [U] ยิงกระสุนน้ำแรงดันสูงระยะไกล! ซัดมอนสเตอร์ โจร บอส และเพื่อนกระเด็น!',
  },
  {
    id: 'hero_car',
    icon: '🚙',
    name: 'รถฮีโร่ส่วนตัว',
    price: 380,
    description: 'กด [J] เรียกรถฮีโร่มาขับซิ่งได้ทุกที่แบบถูกกฎหมาย (ไม่ติดดาว!) + รับจ๊อบขับแท็กซี่ได้!',
  },
];

export const HERO_FORMS: HeroFormDef[] = [
  {
    id: 'hulk',
    key: '1',
    icon: '💚',
    name: 'เมก้าสแมช (สายพลัง)',
    role: 'พลังยักษ์แบบ Hulk',
    color: '#22c55e',
    description: 'ตัวขยายใหญ่! หมัดแรง x3 + ระยะกว้างมาก + กันกระแทกบอสได้ (Super Armor)!',
  },
  {
    id: 'quicksilver',
    key: '2',
    icon: '⚡',
    name: 'แฟลชแดช (สายความเร็ว)',
    role: 'เร็วแสงแบบ Quicksilver',
    color: '#38bdf8',
    description: 'วิ่งเร็ว x2.2 ไม่เสียพลังวิ่ง! Dash รัวๆ + รถทั้งเมืองเคลื่อนที่ช้าแบบ Slow-Mo!',
  },
  {
    id: 'gravity',
    key: '3',
    icon: '🌟',
    name: 'กราวิตี้สตาร์ (สายฟาร์ม)',
    role: 'แม่เหล็กจักรวาล x2 แต้ม',
    color: '#facc15',
    description: 'ดูดเงินและขยะไกล 24 เมตร! แต้มความดีทุกอย่างคูณ x2 + รถเบรกให้เอง!',
  },
  {
    id: 'ninja',
    key: '4',
    icon: '🦊',
    name: 'นินจาแฟนทอม (สายพริ้ว)',
    role: 'ต่อยรัว + กระโดด 2 ชั้น',
    color: '#ec4899',
    description: 'ต่อยคอมโบรัวเร็ว x2 + กระโดดกลางอากาศ 2 ชั้น (Double Jump) + คริติคอล x2!',
  },
  {
    id: 'shadow',
    key: '5',
    icon: '🖤',
    name: 'เงาแอนตี้ฮีโร่ (สายมืด)',
    role: 'พลังเงาสไตล์ Venom (ตลาดมืด)',
    color: '#7c3aed',
    description: 'ปลดล็อกจากตลาดมืด! หมัดแรง x2.8 + วิ่งเร็ว x1.6 + โจมตีแรงโหดแบบแอนตี้ฮีโร่!',
  },
];

export const BLACK_MARKET_ITEMS: BlackMarketItemDef[] = [
  {
    id: 'smoke_bomb',
    icon: '💨',
    name: 'ระเบิดควันหนีตำรวจ',
    price: 140,
    description: 'กด [X] ปาระเบิดควันสีม่วง ยกเลิกสถานะตำรวจไล่จับทันที! (คูลดาวน์ 20 วิ)',
  },
  {
    id: 'sneaky_boots',
    icon: '🥾',
    name: 'รองเท้าตีนแมว',
    price: 190,
    description: 'แอบฮุบเงิน [Q] ได้เงินสดเพิ่มเป็น +150 ⭐ และบัฟอะดรีนาลีนวิ่งหนีนาน 9 วิ!',
  },
  {
    id: 'shadow_form',
    icon: '🖤',
    name: 'แก่นพลังเงาแอนตี้ฮีโร่',
    price: 320,
    description: 'ปลดล็อกร่างแปลงลับ [5] 🖤 เงาแอนตี้ฮีโร่ (แรง x2.8 + วิ่งเร็ว x1.6 + ออร่ามืดสุดเท่!)',
  },
  {
    id: 'banana_trap',
    icon: '🍌',
    name: 'กับดักเปลือกกล้วยลื่น',
    price: 160,
    description: 'กด [I] วางเปลือกกล้วยบนถนน! รถตำรวจ โจร และมอนสเตอร์เหยียบแล้วลื่นหมุนติ้ว!',
  },
];

export function getBlackMarketItem(id: BlackMarketItemId): BlackMarketItemDef | undefined {
  return BLACK_MARKET_ITEMS.find((i) => i.id === id);
}

export const SKILL_UPGRADES: SkillUpgradeDef[] = [
  {
    id: 'power',
    icon: '💪',
    name: 'ฝึกหมัดเหล็ก',
    basePrice: 120,
    maxLevel: 10,
    description: (lv) => `เพิ่มพลังโจมตี +${lv * 1} ดาเมจทุกหมัด (ปราบบอสไวขึ้น!)`,
  },
  {
    id: 'speed',
    icon: '💨',
    name: 'ฝีเท้าสายลม',
    basePrice: 110,
    maxLevel: 10,
    description: (lv) => `เพิ่มความเร็วเดิน/วิ่ง/สเก็ต +${lv * 5}%`,
  },
  {
    id: 'fever',
    icon: '⚡',
    name: 'เตาปฏิกรณ์ฮีโร่',
    basePrice: 130,
    maxLevel: 10,
    description: (lv) => `เก็บเกจแปลงร่างไวขึ้น +${lv * 12}% และแปลงร่างนานขึ้น +${lv * 1.5} วิ`,
  },
  {
    id: 'fortune',
    icon: '🍀',
    name: 'เสน่ห์คนดี',
    basePrice: 140,
    maxLevel: 10,
    description: (lv) => `รับแต้มความดีทุกกิจกรรมเพิ่มอีก +${lv * 10}%`,
  },
];

export const TOWN_UPGRADES: TownUpgradeDef[] = [
  {
    level: 2,
    icon: '🎡',
    name: 'สร้างชิงช้าสวรรค์กลางเมือง',
    price: 350,
    description: 'ปลดล็อกชิงช้าสวรรค์สีพาสเทลหมุนได้จริงที่สวนสาธารณะ + รับแต้มความดีเมือง +10%',
  },
  {
    level: 3,
    icon: '⭐',
    name: 'สร้างห่วงดาวสเก็ตพาร์ค',
    price: 550,
    description: 'ตั้งห่วงดาวเรืองแสงเหนือเนินกระโดดทั้ง 4 จุด โดดลอดรับโบนัส +25 ⭐!',
  },
  {
    level: 4,
    icon: '🐱',
    name: 'สร้างสวนแมวเหมียวดีจัง',
    price: 800,
    description: 'ปล่อยน้องแมวน่ารักหลายตัวเดินเล่นในสวนสาธารณะ + เกจแปลงร่างเด้งไวขึ้น!',
  },
  {
    level: 5,
    icon: '🏰',
    name: 'สร้างหอคอย Hero HQ',
    price: 1200,
    description: 'สร้างหอคอยสำนักงานใหญ่ฮีโร่สุดอลังการพร้อมเสาแสงทองกลางเมือง!',
  },
];

export const GACHA_COST = 100;

export const GACHA_POOL: GachaEntry[] = [
  // Hats
  { kind: 'hat', id: 'cat_ears', icon: '🐱', name: 'ที่คาดผมหูแมว', rarity: 'common', perkText: 'หมวกแฟชั่นน่ารักสุดคิ้วท์' },
  { kind: 'hat', id: 'sunglasses', icon: '🕶️', name: 'แว่นกันแดดสุดเท่', rarity: 'common', perkText: 'ใส่แล้วเท่เกินต้าน!' },
  { kind: 'hat', id: 'chef_hat', icon: '👨‍🍳', name: 'หมวกเชฟตัวจิ๋ว', rarity: 'common', perkText: 'หมวกเชฟทรงสูงน่ารัก' },
  { kind: 'hat', id: 'frog_hat', icon: '🐸', name: 'หมวกน้องกบ', rarity: 'rare', perkText: 'หมวกกบตาโตสีเขียวสดใส' },
  { kind: 'hat', id: 'headphones', icon: '🎧', name: 'หูฟังเกมเมอร์', rarity: 'rare', perkText: 'หูฟังนีออนสีฟ้าสุดล้ำ' },
  { kind: 'hat', id: 'wizard_hat', icon: '🧙', name: 'หมวกพ่อมดดวงดาว', rarity: 'epic', perkText: 'หมวกพ่อมดประดับดาวทอง' },
  { kind: 'hat', id: 'angel_halo', icon: '😇', name: 'วงแหวนนางฟ้า', rarity: 'epic', perkText: 'วงแหวนทองลอยเหนือหัว!' },
  { kind: 'hat', id: 'crown', icon: '👑', name: 'มงกุฎราชาความดี', rarity: 'legendary', perkText: 'มงกุฎทองคำเปล่งประกาย!' },
  // Companion Pets (Follow player + Real Passive Perks!)
  { kind: 'pet', id: 'shiba', icon: '🐕', name: 'น้องชิบะฮีโร่', rarity: 'rare', perkText: 'เดินตาม + โบนัสคืนเงินตำรวจ +25%' },
  { kind: 'pet', id: 'lucky_cat', icon: '🐈', name: 'แมวกวักนำโชค', rarity: 'epic', perkText: 'เดินตาม + ยืดเวลาคอมโบ Streak +12 วิ' },
  { kind: 'pet', id: 'owl', icon: '🦉', name: 'นกฮูกผู้พิทักษ์', rarity: 'epic', perkText: 'บินตาม + โบนัสแต้มตอนกลางคืน +35%' },
  { kind: 'pet', id: 'mini_dragon', icon: '🐉', name: 'มังกรจิ๋วสายฟ้า', rarity: 'legendary', perkText: 'บินตาม + ลดความเร็วโจร & บอส -20%!' },
];

export function getShopItem(id: ShopItemId): ShopItemDef | undefined {
  return SHOP_ITEMS.find((item) => item.id === id);
}

export function getHeroForm(id: HeroFormId): HeroFormDef {
  return HERO_FORMS.find((f) => f.id === id) ?? HERO_FORMS[0];
}

export function getSkillUpgradePrice(def: SkillUpgradeDef, currentLevel: number): number {
  return Math.round(def.basePrice * Math.pow(1.42, currentLevel));
}

export function getSkillUpgradeDef(id: SkillUpgradeId): SkillUpgradeDef | undefined {
  return SKILL_UPGRADES.find((s) => s.id === id);
}
