import { AchievementDef, AchievementId } from './types';
import { SaveManager } from './SaveManager';
import { GACHA_POOL } from './ShopSystem';

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_deed',
    icon: '🌟',
    name: 'ก้าวแรกของคนดี',
    description: 'สะสมชื่อเสียงความดีครบ 100 แต้ม',
    reward: 80,
  },
  {
    id: 'money_10',
    icon: '💰',
    name: 'มือสะอาดประจำเมือง',
    description: 'เก็บกระเป๋าเงินคืนตำรวจสะสมครบ 10 ใบ',
    reward: 180,
  },
  {
    id: 'thief_5',
    icon: '🥊',
    name: 'นักล่าโจรวิ่งราว',
    description: 'จับกุมโจรวิ่งราวสะสมครบ 5 ตัว',
    reward: 200,
  },
  {
    id: 'boss_1',
    icon: '🎩',
    name: 'ผู้พิชิตจอมโจร',
    description: 'ปราบบอสจอมโจรหน้ากากทักซิโด้ครั้งแรก',
    reward: 220,
  },
  {
    id: 'boss_3',
    icon: '👑',
    name: 'ศัตรูตัวฉกาจของบอส',
    description: 'ปราบบอสจอมโจรสะสมครบ 3 ครั้ง',
    reward: 350,
  },
  {
    id: 'boss_nohit',
    icon: '🛡️',
    name: 'หลบพริ้วไร้รอยขีดข่วน',
    description: 'ปราบบอสจอมโจรโดยไม่โดนคลื่นกระแทกเลยสักครั้ง!',
    reward: 280,
  },
  {
    id: 'escape_3',
    icon: '😎',
    name: 'จอมซิ่งหนีตำรวจ',
    description: 'หนีตำรวจพ้น (หรือใช้ระเบิดควัน) ครบ 3 ครั้ง',
    reward: 180,
  },
  {
    id: 'kitten_3',
    icon: '🐱',
    name: 'ทาสแมวผู้ใจดี',
    description: 'ช่วยลูกแมวหลงทางคืนเจ้าของครบ 3 ตัว',
    reward: 180,
  },
  {
    id: 'crosswalk_5',
    icon: '🚦',
    name: 'เทพเจ้าทางม้าลาย',
    description: 'พาคุณยายหรือน้องข้ามถนนปลอดภัยครบ 5 ครั้ง',
    reward: 180,
  },
  {
    id: 'gacha_6',
    icon: '🎰',
    name: 'นักสะสมกาชาปอง',
    description: 'ปลดล็อกของสะสมจากตู้กาชาครบ 6 ชิ้น',
    reward: 200,
  },
  {
    id: 'all_pets',
    icon: '🐾',
    name: 'แก๊งสัตว์เลี้ยงครบทีม',
    description: 'ปลดล็อกสัตว์เลี้ยงคู่ใจครบทั้ง 4 ตัว!',
    reward: 350,
  },
  {
    id: 'town_max',
    icon: '🏰',
    name: 'นายกเทศมนตรีดีจังทาวน์',
    description: 'พัฒนาเมืองจนถึง Lv.5 (หอคอย Hero HQ)',
    reward: 400,
  },
  {
    id: 'race_gold',
    icon: '🥇',
    name: 'เจ้าความเร็วดีจังทาวน์',
    description: 'คว้าเหรียญทอง (< 28 วิ) ในการแข่งลอดห่วง 12 จุด',
    reward: 250,
  },
  {
    id: 'hero_legend',
    icon: '🌌',
    name: 'ตำนานแห่งความดี',
    description: 'สะสมชื่อเสียงความดีทะลุ 1,500 แต้ม!',
    reward: 450,
  },
];

export class AchievementManager {
  private save: SaveManager;
  onUnlocked?: (def: AchievementDef, bonus: number) => void;

  constructor(save: SaveManager) {
    this.save = save;
  }

  checkAll(): void {
    const d = this.save.data;
    const gachaUnlocked =
      d.unlockedHats.filter((h) => h !== 'none').length +
      d.unlockedPets.filter((p) => p !== 'none').length;
    const petCount = d.unlockedPets.filter((p) => p !== 'none').length;
    const totalPets = GACHA_POOL.filter((g) => g.kind === 'pet').length;

    const checks: Record<AchievementId, boolean> = {
      first_deed: d.reputation >= 100,
      money_10: d.stats.moneyReturned >= 10,
      thief_5: d.stats.thievesCaught >= 5,
      boss_1: d.stats.bossesDefeated >= 1,
      boss_3: d.stats.bossesDefeated >= 3,
      boss_nohit: d.stats.bossNoHitWins >= 1,
      escape_3: d.stats.policeEscapes >= 3,
      kitten_3: d.stats.kittensRescued >= 3,
      crosswalk_5: d.stats.crosswalksHelped >= 5,
      gacha_6: gachaUnlocked >= 6,
      all_pets: petCount >= totalPets,
      town_max: d.townLevel >= 5,
      race_gold: d.bestRaceTime !== null && d.bestRaceTime < 28,
      hero_legend: d.reputation >= 1500,
    };

    for (const def of ACHIEVEMENTS) {
      if (d.unlockedAchievements.includes(def.id)) continue;
      if (checks[def.id]) {
        d.unlockedAchievements.push(def.id);
        const bonus = this.save.addGoodness(def.reward, 1, false);
        this.onUnlocked?.(def, bonus);
      }
    }
  }
}
