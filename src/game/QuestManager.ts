import { ActiveQuest } from './types';
import { SaveManager } from './SaveManager';

interface QuestTemplate {
  type: ActiveQuest['type'];
  icon: string;
  baseTarget: number;
  maxTarget: number;
  baseReward: number;
  formatTitle: (target: number) => string;
}

const TEMPLATES: QuestTemplate[] = [
  {
    type: 'return_money',
    icon: '💰',
    baseTarget: 2,
    maxTarget: 5,
    baseReward: 130,
    formatTitle: (t) => `คืนกระเป๋าเงินให้ตำรวจ ${t} ใบ`,
  },
  {
    type: 'catch_thief',
    icon: '🦹‍♂️',
    baseTarget: 1,
    maxTarget: 3,
    baseReward: 160,
    formatTitle: (t) => `จับกุมโจรวิ่งราว ${t} ตัว`,
  },
  {
    type: 'help_crosswalk',
    icon: '🚦',
    baseTarget: 1,
    maxTarget: 3,
    baseReward: 140,
    formatTitle: (t) => `พาคนข้ามถนนปลอดภัย ${t} ครั้ง`,
  },
  {
    type: 'rescue_kitten',
    icon: '🐱',
    baseTarget: 1,
    maxTarget: 2,
    baseReward: 150,
    formatTitle: (t) => `ช่วยลูกแมวหลงทาง ${t} ตัว`,
  },
  {
    type: 'clean_trash',
    icon: '🗑️',
    baseTarget: 2,
    maxTarget: 4,
    baseReward: 110,
    formatTitle: (t) => `เก็บขยะทิ้งลงถัง ${t} ชิ้น`,
  },
  {
    type: 'defeat_boss',
    icon: '🎩',
    baseTarget: 1,
    maxTarget: 1,
    baseReward: 260,
    formatTitle: () => 'ปราบบอสจอมโจร 1 ครั้ง',
  },
  {
    type: 'reach_streak',
    icon: '🔥',
    baseTarget: 3,
    maxTarget: 5,
    baseReward: 180,
    formatTitle: (t) => `ทำคอมโบความดีต่อเนื่อง ${t} ครั้ง`,
  },
  {
    type: 'transform_hero',
    icon: '⚡',
    baseTarget: 1,
    maxTarget: 2,
    baseReward: 150,
    formatTitle: (t) => `แปลงร่างซูเปอร์ฮีโร่ ${t} ครั้ง`,
  },
  {
    type: 'ramp_stunt',
    icon: '🛹',
    baseTarget: 2,
    maxTarget: 4,
    baseReward: 120,
    formatTitle: (t) => `กระโดดเนินผาดโผน ${t} ครั้ง`,
  },
];

export class QuestManager {
  quests: ActiveQuest[] = [];
  private seq = 1;
  private save: SaveManager;
  onQuestCompleted?: (quest: ActiveQuest, bonusEarned: number) => void;

  constructor(save: SaveManager) {
    this.save = save;
    this.fillQuests();
  }

  private fillQuests(): void {
    while (this.quests.length < 3) {
      const usedTypes = new Set(this.quests.map((q) => q.type));
      const pool = TEMPLATES.filter((t) => !usedTypes.has(t.type));
      const tpl = pool[Math.floor(Math.random() * pool.length)] ?? TEMPLATES[0];
      const tier = Math.floor(this.save.data.questsCompleted / 4);
      const target = Math.min(tpl.maxTarget, tpl.baseTarget + (tier > 0 && tpl.maxTarget > tpl.baseTarget ? Math.min(2, tier) : 0));
      const reward = Math.round(tpl.baseReward * (1 + tier * 0.12));

      this.quests.push({
        id: `q_${this.seq++}`,
        type: tpl.type,
        icon: tpl.icon,
        title: tpl.formatTitle(target),
        progress: 0,
        target,
        reward,
      });
    }
  }

  recordEvent(type: ActiveQuest['type'], amount = 1, absoluteValue?: number): void {
    let completedAny = false;
    for (let i = this.quests.length - 1; i >= 0; i--) {
      const q = this.quests[i];
      if (q.type !== type) continue;
      if (absoluteValue !== undefined) {
        q.progress = Math.max(q.progress, absoluteValue);
      } else {
        q.progress += amount;
      }

      if (q.progress >= q.target) {
        q.progress = q.target;
        this.save.data.questsCompleted += 1;
        const gained = this.save.addGoodness(q.reward, 1, false);
        this.quests.splice(i, 1);
        completedAny = true;
        this.onQuestCompleted?.(q, gained);
      }
    }
    if (completedAny) {
      this.fillQuests();
    }
  }
}
