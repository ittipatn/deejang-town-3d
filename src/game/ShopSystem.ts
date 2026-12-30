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
    id: 'heal_potion',
    icon: '🍰',
    name: 'ขนมฟื้นหัวใจ (ใช้แล้วหมด)',
    price: 110,
    description: 'ซื้อ 1 ชุดได้ 3 ชิ้น! กด [K] หรือแตะชิปเพื่อกินฟื้นพลัง +2 ❤️ ทันทีเวลาสู้บอสหรือหนีตำรวจ!',
    consumable: { packAmount: 3, maxStack: 12, unit: 'ชิ้น' },
  },
  {
    id: 'turbo_sneakers',
    icon: '👟',
    name: 'รองเท้าเทอร์โบ',
    price: 220,
    description: 'วิ่งเร็วขึ้น 25% และใช้พลังวิ่งน้อยลง ไล่จับโจรได้ไวขึ้น!',
  },
  {
    id: 'good_radar',
    icon: '📡',
    name: 'เรดาร์ความดี',
    price: 240,
    description: 'แสดงลูกศร 3D บนหัวชี้ทางไปภารกิจใกล้ที่สุด + ขยายระยะ Minimap',
  },
  {
    id: 'skateboard',
    icon: '🛹',
    name: 'สเก็ตบอร์ดฮีโร่',
    price: 260,
    description: 'กด [T] ขี่สเก็ตบอร์ดชมเมืองไม่เสียพลังวิ่ง! (ช้ากว่ารถยนต์ แต่เล่นท่าเนินกระโดดได้!)',
  },
  {
    id: 'stop_sign',
    icon: '🛑',
    name: 'ป้ายหยุดรถวิเศษ (ใช้แล้วหมด)',
    price: 95,
    description: 'ซื้อ 1 ชุดใช้ได้ 5 ครั้ง! กด [R] ชูป้ายหยุดรถทุกคันในเมือง 6 วิ (หมดแล้วซื้อเติมใหม่ได้)',
    consumable: { packAmount: 5, maxStack: 20, unit: 'ครั้ง' },
  },
  {
    id: 'cash_magnet',
    icon: '🧲',
    name: 'แม่เหล็กดูดของตก',
    price: 340,
    description: 'ดูดเงินตกและขยะที่อยู่ใกล้ๆ เข้าหาตัวอัตโนมัติในระยะ 8 เมตร',
  },
  {
    id: 'hero_gloves',
    icon: '🥊',
    name: 'นวมฮีโร่จอมพลัง',
    price: 420,
    description: 'ต่อยโจร มอนสเตอร์ และบอสแรงขึ้น +1 ดาเมจ ระยะต่อยกว้างขึ้น!',
  },
  {
    id: 'water_blaster',
    icon: '🔫',
    name: 'ปืนฉีดน้ำแรงดันสูง (เติมน้ำ)',
    price: 120,
    description: 'ซื้อ 1 ชุดได้กระสุนน้ำ 30 นัด! กด [U] เล็งเป้า Crosshair ยิงระยะไกล (กระสุนหมดซื้อเติมใหม่ได้)',
    consumable: { packAmount: 30, maxStack: 120, unit: 'นัด' },
  },
  {
    id: 'star_blaster',
    icon: '🌟',
    name: 'ปืนสตาร์บลาสเตอร์ (เติมพลังงาน)',
    price: 220,
    description: 'ซื้อ 1 ชุดได้พลังงานสตาร์ 40 นัด! ยิงรัวไวแรงมาก พร้อมเป้า Crosshair ล็อกเป้าอัตโนมัติ!',
    consumable: { packAmount: 40, maxStack: 160, unit: 'นัด' },
  },
  {
    id: 'hero_cape',
    icon: '🦸',
    name: 'ผ้าคลุมซูเปอร์ฮีโร่',
    price: 680,
    description: 'สวมผ้าคลุมสีแดงปลิวไสว + โบนัสคะแนนความดีทุกกิจกรรม +15%!',
  },
  {
    id: 'hero_car',
    icon: '🚙',
    name: 'รถฮีโร่ส่วนตัว',
    price: 850,
    description: 'กด [J] เรียกรถฮีโร่ทนทานพิเศษมาขับแบบไม่ติดดาว! (มีสภาพรถพังได้ ซ่อมได้ที่อู่ Pay \'n\' Spray)',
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
    description: 'ตัวขยายใหญ่! หมัดแรง x1.9 + ระยะกว้าง + กันกระแทกบอสได้ (Super Armor)!',
  },
  {
    id: 'quicksilver',
    key: '2',
    icon: '⚡',
    name: 'แฟลชแดช (สายความเร็ว)',
    role: 'เร็วแสงแบบ Quicksilver',
    color: '#38bdf8',
    description: 'วิ่งเร็ว x1.6 ไม่เสียพลังวิ่ง! Dash รัวๆ + รถทั้งเมืองเคลื่อนที่ช้าลง!',
  },
  {
    id: 'gravity',
    key: '3',
    icon: '🌟',
    name: 'กราวิตี้สตาร์ (สายฟาร์ม)',
    role: 'แม่เหล็กจักรวาล x1.4 แต้ม',
    color: '#facc15',
    description: 'ดูดเงินและขยะไกล 18 เมตร! แต้มความดีคูณ x1.4 + รถเบรกให้เอง!',
  },
  {
    id: 'ninja',
    key: '4',
    icon: '🦊',
    name: 'นินจาแฟนทอม (สายพริ้ว)',
    role: 'ต่อยรัว + กระโดด 2 ชั้น',
    color: '#ec4899',
    description: 'ต่อยคอมโบรัวเร็ว + กระโดดกลางอากาศ 2 ชั้น (Double Jump) + คริติคอล x1.45!',
  },
  {
    id: 'shadow',
    key: '5',
    icon: '🖤',
    name: 'เงาแอนตี้ฮีโร่ (สายมืด)',
    role: 'พลังเงาสไตล์ Venom (ตลาดมืด)',
    color: '#7c3aed',
    description: 'ปลดล็อกจากตลาดมืด! หมัดแรง x1.8 + วิ่งเร็ว x1.35 + ออร่ามืดสุดเท่!',
  },
];

export const BLACK_MARKET_ITEMS: BlackMarketItemDef[] = [
  {
    id: 'smoke_bomb',
    icon: '💨',
    name: 'ระเบิดควันหนีตำรวจ (ใช้แล้วหมด)',
    price: 110,
    description: 'ซื้อ 1 ชุดได้ 3 ลูก! กด [X] ปาระเบิดควันล้างดาวตำรวจทันที (หมดแล้วซื้อเติมใหม่ได้)',
    consumable: { packAmount: 3, maxStack: 15, unit: 'ลูก' },
  },
  {
    id: 'banana_trap',
    icon: '🍌',
    name: 'กับดักเปลือกกล้วย (ใช้แล้วหมด)',
    price: 85,
    description: 'ซื้อ 1 ชุดได้ 5 ชิ้น! กด [I] วางดักถนนทำให้รถตำรวจ โจร และมอนสเตอร์ลื่นหมุนติ้ว!',
    consumable: { packAmount: 5, maxStack: 20, unit: 'ชิ้น' },
  },
  {
    id: 'sneaky_boots',
    icon: '🥾',
    name: 'รองเท้าตีนแมว',
    price: 360,
    description: 'แอบฮุบเงิน [Q] ได้เงินสดเพิ่มเป็น +90 ⭐ และบัฟอะดรีนาลีนวิ่งหนีนาน 7 วิ!',
  },
  {
    id: 'shadow_form',
    icon: '🖤',
    name: 'แก่นพลังเงาแอนตี้ฮีโร่',
    price: 720,
    description: 'ปลดล็อกร่างแปลงลับ [5] 🖤 เงาแอนตี้ฮีโร่ (แรง x1.8 + วิ่งเร็ว x1.35!)',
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
    basePrice: 200,
    maxLevel: 10,
    description: (lv) => `เพิ่มพลังโจมตี +${lv * 1} ดาเมจทุกหมัด (ปราบบอสและมอนสเตอร์ไวขึ้น!)`,
  },
  {
    id: 'pet_attack',
    icon: '🐾',
    name: 'ฝึกเขี้ยวเล็บสัตว์เลี้ยง',
    basePrice: 380,
    maxLevel: 6,
    description: (lv) =>
      `อัพดาเมจสัตว์เลี้ยงทุกตัว (เริ่ม 1 DMG → ปัจจุบัน ${1 + lv} ดาเมจ/ครั้ง | โจมตีเฉพาะมอนสเตอร์ & บอส)`,
  },
  {
    id: 'max_hearts',
    icon: '💖',
    name: 'กายาเหล็กเพิ่มหัวใจสูงสุด',
    basePrice: 450,
    maxLevel: 3,
    description: (lv) =>
      `เพิ่มจำนวนหัวใจสูงสุดถาวร! (เริ่ม 5 ดวง → อัพเป็น ${5 + lv} ❤️ สูงสุด 8 ดวง!)`,
  },
  {
    id: 'speed',
    icon: '💨',
    name: 'ฝีเท้าสายลม',
    basePrice: 190,
    maxLevel: 10,
    description: (lv) => `เพิ่มความเร็วเดิน/วิ่ง/สเก็ต +${lv * 3.5}%`,
  },
  {
    id: 'fever',
    icon: '⚡',
    name: 'เตาปฏิกรณ์ฮีโร่',
    basePrice: 220,
    maxLevel: 10,
    description: (lv) => `เก็บเกจแปลงร่างไวขึ้น +${lv * 8}% และแปลงร่างนานขึ้น +${lv * 1.0} วิ`,
  },
  {
    id: 'fortune',
    icon: '🍀',
    name: 'เสน่ห์คนดี',
    basePrice: 250,
    maxLevel: 10,
    description: (lv) => `รับแต้มความดีทุกกิจกรรมเพิ่มอีก +${lv * 6}%`,
  },
];

export const TOWN_UPGRADES: TownUpgradeDef[] = [
  {
    level: 2,
    icon: '🎡',
    name: 'สร้างชิงช้าสวรรค์กลางเมือง',
    price: 650,
    description: 'ปลดล็อกชิงช้าสวรรค์สีพาสเทลหมุนได้จริงที่สวนสาธารณะ + รับแต้มความดีเมือง +8%',
  },
  {
    level: 3,
    icon: '⭐',
    name: 'สร้างห่วงดาวสเก็ตพาร์ค',
    price: 1100,
    description: 'ตั้งห่วงดาวเรืองแสงเหนือเนินกระโดดทั้ง 4 จุด โดดลอดรับโบนัส +15 ⭐!',
  },
  {
    level: 4,
    icon: '🐱',
    name: 'สร้างสวนแมวเหมียวดีจัง',
    price: 1700,
    description: 'ปล่อยน้องแมวน่ารักหลายตัวเดินเล่นในสวนสาธารณะ + เกจแปลงร่างเด้งไวขึ้น +12%!',
  },
  {
    level: 5,
    icon: '🏰',
    name: 'สร้างหอคอย Hero HQ',
    price: 2600,
    description: 'สร้างหอคอยสำนักงานใหญ่ฮีโร่สุดอลังการพร้อมเสาแสงทองกลางเมือง!',
  },
];

export const GACHA_COST = 150;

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
  const mult = def.id === 'max_hearts' ? 1.65 : def.id === 'pet_attack' ? 1.58 : 1.5;
  return Math.round(def.basePrice * Math.pow(mult, currentLevel));
}

export function getSkillUpgradeDef(id: SkillUpgradeId): SkillUpgradeDef | undefined {
  return SKILL_UPGRADES.find((s) => s.id === id);
}
