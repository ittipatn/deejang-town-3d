export type BgmMode = 'chill' | 'action' | 'boss';

export class AudioManager {
  private ctx: AudioContext | null = null;
  muted = false;
  private bgmMode: BgmMode = 'chill';
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.startBgmLoop();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  setBgmMode(mode: BgmMode): void {
    this.bgmMode = mode;
  }

  private startBgmLoop(): void {
    if (this.bgmTimer !== null) return;
    // Cozy dynamic procedural chiptune/marimba sequencer
    const chillMelody = [523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 523.25, 392.0, 440.0, 523.25, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33];
    const chillBass = [261.63, 261.63, 196.0, 196.0, 220.0, 220.0, 174.61, 196.0];
    const actionMelody = [523.25, 622.25, 783.99, 622.25, 698.46, 783.99, 932.33, 783.99];
    const bossMelody = [440.0, 523.25, 659.25, 622.25, 440.0, 587.33, 659.25, 880.0, 783.99, 659.25, 587.33, 523.25, 493.88, 523.25, 659.25, 587.33];
    const bossBass = [110.0, 110.0, 130.81, 146.83, 110.0, 110.0, 164.81, 146.83];

    const tick = () => {
      const intervalMs = this.bgmMode === 'boss' ? 175 : this.bgmMode === 'action' ? 195 : 270;
      if (!this.muted && this.ctx && this.ctx.state === 'running') {
        const s = this.bgmStep++;
        if (this.bgmMode === 'boss') {
          const note = bossMelody[s % bossMelody.length];
          this.playTone(note, 0.14, 'square', 0.036);
          if (s % 2 === 0) {
            this.playTone(bossBass[(s / 2) % bossBass.length], 0.24, 'sawtooth', 0.04);
          }
        } else if (this.bgmMode === 'action') {
          const note = actionMelody[s % actionMelody.length];
          this.playTone(note, 0.14, 'triangle', 0.05);
          if (s % 2 === 0) {
            this.playTone(note * 0.5, 0.16, 'sine', 0.04);
          }
        } else {
          if (s % 2 === 0 || s % 4 === 3) {
            const note = chillMelody[s % chillMelody.length];
            this.playTone(note, 0.22, 'triangle', 0.04);
          }
          if (s % 4 === 0) {
            const bass = chillBass[(s / 4) % chillBass.length];
            this.playTone(bass, 0.36, 'sine', 0.038);
          }
        }
      }
      this.bgmTimer = window.setTimeout(tick, intervalMs);
    };

    this.bgmTimer = window.setTimeout(tick, 300);
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.14,
    slideTo?: number,
    delay = 0
  ): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playJump(): void {
    this.playTone(290, 0.16, 'triangle', 0.14, 580);
  }

  playRampBoost(): void {
    this.playTone(340, 0.22, 'triangle', 0.16, 980);
    this.playTone(540, 0.24, 'sine', 0.13, 1320, 0.06);
  }

  playDash(): void {
    this.playTone(420, 0.14, 'triangle', 0.13, 160);
  }

  playPunchSwing(comboStep = 1): void {
    const base = comboStep === 3 ? 340 : comboStep === 2 ? 270 : 220;
    this.playTone(base, 0.1, 'triangle', 0.11, comboStep === 3 ? 620 : 110);
  }

  playPunchHit(strong = false, comboStep = 1): void {
    if (comboStep === 3) {
      // Big cartoon uppercut boom!
      this.playTone(150, 0.2, 'sawtooth', 0.2, 48);
      this.playTone(520, 0.18, 'triangle', 0.14, 980, 0.02);
    } else {
      this.playTone(strong ? 160 : 210, 0.13, 'sawtooth', strong ? 0.18 : 0.13, 55);
      this.playTone(strong ? 460 : 380, 0.08, 'square', 0.07, 190, 0.01);
    }
  }

  playBossIntro(): void {
    const notes = [220, 261.63, 246.94, 329.63, 440];
    notes.forEach((n, i) => this.playTone(n, 0.22, 'sawtooth', 0.13, undefined, i * 0.09));
  }

  playBossSlam(): void {
    this.playTone(130, 0.34, 'sawtooth', 0.22, 38);
    this.playTone(210, 0.22, 'square', 0.11, 60, 0.02);
  }

  playMeow(): void {
    this.playTone(760, 0.13, 'sine', 0.13, 1080);
    this.playTone(1080, 0.18, 'sine', 0.12, 680, 0.12);
  }

  playGoodDeed(streak = 1): void {
    const pitchBoost = Math.min(1.35, 1 + (streak - 1) * 0.06);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n * pitchBoost, 0.22, 'triangle', 0.15, undefined, i * 0.065);
    });
  }

  playPickup(): void {
    this.playTone(620, 0.11, 'sine', 0.13, 930);
    this.playTone(930, 0.13, 'triangle', 0.12, 1240, 0.06);
  }

  playBadDeed(): void {
    this.playTone(260, 0.18, 'sawtooth', 0.13, 180);
    this.playTone(180, 0.24, 'sawtooth', 0.13, 110, 0.12);
  }

  playWhistle(): void {
    this.playTone(2200, 0.14, 'sine', 0.09, 2550);
    this.playTone(2550, 0.2, 'sine', 0.09, 2100, 0.15);
  }

  playBuy(): void {
    this.playTone(587.33, 0.12, 'triangle', 0.15);
    this.playTone(880, 0.2, 'triangle', 0.16, undefined, 0.08);
    this.playTone(1174.66, 0.26, 'sine', 0.15, undefined, 0.16);
  }

  playStopSign(): void {
    this.playTone(440, 0.1, 'square', 0.1, 660);
    this.playTone(660, 0.22, 'triangle', 0.14, 880, 0.08);
  }

  playAlert(): void {
    this.playTone(720, 0.1, 'triangle', 0.11);
    this.playTone(900, 0.12, 'triangle', 0.11, undefined, 0.11);
  }

  playCarHorn(): void {
    // Cartoon double car honk ("Beep-Beep!") + crash thud
    this.playTone(392, 0.11, 'sawtooth', 0.12);
    this.playTone(493.88, 0.11, 'sawtooth', 0.1);
    this.playTone(392, 0.16, 'sawtooth', 0.12, undefined, 0.13);
    this.playTone(493.88, 0.16, 'sawtooth', 0.1, undefined, 0.13);
    this.playTone(130, 0.2, 'triangle', 0.18, 50);
  }
}
