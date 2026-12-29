import { ACHIEVEMENTS } from '../game/AchievementManager';
import { SaveManager } from '../game/SaveManager';

export class AchievementModal {
  private modalEl = document.getElementById('ach-modal')!;
  private countEl = document.getElementById('ach-count')!;
  private statsBarEl = document.getElementById('ach-stats-bar')!;
  private gridEl = document.getElementById('ach-grid')!;
  private closeBtn = document.getElementById('btn-close-ach')!;

  private save: SaveManager;
  isOpen = false;

  constructor(save: SaveManager) {
    this.save = save;
    this.closeBtn.addEventListener('click', () => this.close());
    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.close();
    });
  }

  open(): void {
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
    const d = this.save.data;
    this.countEl.textContent = `ปลดล็อกแล้ว ${d.unlockedAchievements.length} / ${ACHIEVEMENTS.length} ถ้วยรางวัล`;

    const bestStr = d.bestRaceTime !== null ? `${d.bestRaceTime.toFixed(2)} วิ` : 'ยังไม่เคยแข่ง';
    this.statsBarEl.innerHTML = `
      <div class="stat-pill">💰 คืนเงิน ${d.stats.moneyReturned}</div>
      <div class="stat-pill">🦹‍♂️ จับโจร ${d.stats.thievesCaught}</div>
      <div class="stat-pill">🎩 ปราบบอส ${d.stats.bossesDefeated}</div>
      <div class="stat-pill">🚦 ข้ามถนน ${d.stats.crosswalksHelped}</div>
      <div class="stat-pill">🐱 ช่วยแมว ${d.stats.kittensRescued}</div>
      <div class="stat-pill">🏁 สถิติแข่ง: ${bestStr}</div>
      <div class="stat-pill">😈 แอบฮุบ ${d.stats.moneyStolen}</div>
      <div class="stat-pill">😎 หนีตำรวจ ${d.stats.policeEscapes}</div>
    `;

    this.gridEl.innerHTML = '';
    for (const ach of ACHIEVEMENTS) {
      const unlocked = d.unlockedAchievements.includes(ach.id);
      const card = document.createElement('div');
      card.className = `ach-item ${unlocked ? 'unlocked' : 'locked'}`;
      card.innerHTML = `
        <div class="ach-icon">${unlocked ? ach.icon : '🔒'}</div>
        <div class="ach-info">
          <div class="ach-name">${ach.name}</div>
          <div class="ach-desc">${ach.description}</div>
        </div>
        <div class="ach-reward">${unlocked ? '✅ รับแล้ว' : `+${ach.reward} ⭐`}</div>
      `;
      this.gridEl.appendChild(card);
    }
  }
}
