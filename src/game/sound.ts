import { isPlaygamaBuild } from './playgama';

type FileSfxName = 'drop' | 'merge' | 'golden' | 'powerup' | 'gameover' | 'click';

interface FileSfxDef {
  file: string;
  volume: number;
  voices: number;
}

const FILE_SFX: Record<FileSfxName, FileSfxDef> = {
  drop: { file: 'sfx-drop.mp3', volume: 0.6, voices: 3 },
  merge: { file: 'sfx-merge.mp3', volume: 0.75, voices: 4 },
  golden: { file: 'sfx-golden.mp3', volume: 0.75, voices: 2 },
  powerup: { file: 'sfx-powerup.mp3', volume: 0.7, voices: 2 },
  gameover: { file: 'sfx-gameover.mp3', volume: 0.7, voices: 1 },
  click: { file: 'sfx-click.mp3', volume: 0.45, voices: 2 },
};

interface SfxPool {
  els: HTMLAudioElement[];
  next: number;
  volume: number;
}

export function hasGardenMusic() {
  return typeof document !== 'undefined' && document.documentElement?.dataset?.music === 'garden';
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private adMuted = false;
  private hapticsEnabled = true;

  // Shared music loop; only Playgama uses recorded effects.
  private fileAudioReady = false;
  private bgm: HTMLAudioElement | null = null;
  private sfxPools: Partial<Record<FileSfxName, SfxPool>> = {};
  private musicStarted = false;
  private platformAudioEnabled = true;
  private platformPaused = false;
  private documentHidden = false;

  constructor() {
    // iOS Safari can interrupt the AudioContext (phone call, backgrounding, app switch).
    // Resuming from a user gesture (touchend/click) restores sound on the next interaction.
    if (typeof document !== 'undefined') {
      this.documentHidden = document.visibilityState === 'hidden';
      const resumeOnGesture = () => {
        if (hasGardenMusic()) this.startMusic();
        const ctx = this.ctx;
        if (!ctx || this.adMuted || !this.enabled) return;
        const state = ctx.state as string;
        if (state === 'suspended' || state === 'interrupted') {
          ctx.resume().catch(() => {});
        }
      };
      document.addEventListener('keydown', resumeOnGesture);
      document.addEventListener('touchend', resumeOnGesture, { passive: true });
      document.addEventListener('click', resumeOnGesture, { passive: true });
      document.addEventListener('visibilitychange', () => {
        this.documentHidden = document.visibilityState === 'hidden';
        this.syncMusic();
      });
    }
  }

  public setSettings(soundEnabled: boolean, hapticsEnabled: boolean) {
    this.enabled = soundEnabled;
    this.hapticsEnabled = hapticsEnabled;
    this.syncMusic();
  }

  public setAdMuted(muted: boolean) {
    this.adMuted = muted;
    if (muted) this.pauseAllFileSfx();
    if (this.ctx) {
      if (muted && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      } else if (!muted && this.enabled && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }
    this.syncMusic();
  }

  // ---- Playgama platform audio / pause integration -------------------------

  public setPlatformAudioEnabled(enabled: boolean) {
    this.platformAudioEnabled = enabled;
    this.syncMusic();
  }

  public setPlatformPaused(paused: boolean) {
    this.platformPaused = paused;
    this.syncMusic();
  }

  /** Begin/lazily resume the shared garden music. */
  public startMusic() {
    if (!isPlaygamaBuild() && !hasGardenMusic()) return;
    this.musicStarted = true;
    this.ensureFileAudio();
    this.syncMusic();
  }

  private canPlayAudio(): boolean {
    return this.enabled && this.platformAudioEnabled && !this.adMuted;
  }

  private ensureFileAudio(): void {
    if (this.fileAudioReady) return;
    if ((!isPlaygamaBuild() && !hasGardenMusic()) || typeof window === 'undefined' || typeof Audio === 'undefined') return;
    this.fileAudioReady = true;
    const base = './audio/';

    const bgm = new Audio(`${base}bgm.mp3`);
    bgm.loop = true;
    bgm.preload = 'auto';
    bgm.volume = 0.5;
    this.bgm = bgm;
    if (!isPlaygamaBuild()) return;

    (Object.keys(FILE_SFX) as FileSfxName[]).forEach((name) => {
      const def = FILE_SFX[name];
      const els: HTMLAudioElement[] = [];
      for (let i = 0; i < def.voices; i++) {
        const el = new Audio(`${base}${def.file}`);
        el.preload = 'auto';
        el.volume = def.volume;
        els.push(el);
      }
      this.sfxPools[name] = { els, next: 0, volume: def.volume };
    });
  }

  public setPressure(amount:number) {
    if(!this.bgm)return;
    const rate=1+Math.round(amount*6)*.02;
    if(this.bgm.playbackRate!==rate)this.bgm.playbackRate=rate;
  }

  private syncMusic(): void {
    const bgm = this.bgm;
    if (!bgm) return;
    const shouldPlay =
      this.musicStarted && this.canPlayAudio() && !this.platformPaused && !this.documentHidden;
    if (shouldPlay) {
      if (bgm.paused) {
        try {
          const p = bgm.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {
          // Autoplay policies may require a user gesture; the next gesture retries.
        }
      }
    } else if (!bgm.paused) {
      bgm.pause();
    }
  }

  private pauseAllFileSfx(): void {
    if (!this.fileAudioReady) return;
    Object.values(this.sfxPools).forEach((pool) => {
      pool?.els.forEach((el) => {
        if (!el.paused) el.pause();
      });
    });
  }

  private playFileSfx(name: FileSfxName, pitch=1): void {
    if (!isPlaygamaBuild()) return;
    this.ensureFileAudio();
    if (!this.canPlayAudio() || this.platformPaused || this.documentHidden) return;
    const pool = this.sfxPools[name];
    if (!pool || pool.els.length === 0) return;
    const el = pool.els[pool.next % pool.els.length];
    pool.next = (pool.next + 1) % pool.els.length;
    try {
      el.currentTime = 0;
      el.preservesPitch=false;
      el.playbackRate=pitch;
      el.volume = pool.volume;
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // Missing file or blocked playback never breaks gameplay.
    }
  }

  // ---- Procedural audio (non-Playgama builds, unchanged) -------------------

  private ensureContext(): AudioContext | null {
    if (!this.enabled || this.adMuted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx) {
      const state = this.ctx.state as string;
      if ((state === 'suspended' || state === 'interrupted') && !this.adMuted && this.enabled) {
        this.ctx.resume().catch(() => {});
      }
    }
    return this.ctx;
  }

  public vibrate(ms: number | number[]) {
    if (!this.hapticsEnabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(ms);
      } catch {
        // Ignore unsupported vibration environments
      }
    }
  }

  /** Soft interface click (Playgama build only; real compressed SFX file). */
  public playUiClick() {
    if (!isPlaygamaBuild()) return;
    this.playFileSfx('click');
  }

  public playDrop() {
    if (isPlaygamaBuild()) {
      this.playFileSfx('drop');
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.09);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  private comboRoot = 392;

  public playMerge(stage: number, combo: number) {
    this.vibrate(combo >= 3 ? [14, 24, 18] : 12);
    if (isPlaygamaBuild()) {
      this.playFileSfx(stage === 10 ? 'golden' : 'merge',2**((combo-1)/12));
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Warm pentatonic frequencies ascending with stage and combo
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    if (combo <= 1) this.comboRoot = scale[Math.min(stage, scale.length - 1)];
    const baseFreq = this.comboRoot * 2 ** (Math.min(combo - 1, 5) / 12);

    const now = ctx.currentTime;

    // Soft squishy pop fundamental
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(baseFreq * 0.8, now);
    osc1.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, now + 0.07);
    osc1.frequency.exponentialRampToValueAtTime(baseFreq, now + 0.18);

    gain1.gain.setValueAtTime(0.001, now);
    gain1.gain.linearRampToValueAtTime(0.16, now + 0.015);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.25);

    // Harmonic sparkle overtone on combos or higher blooms
    if (combo >= 2 || stage >= 5) {
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(baseFreq * 1.5, now + 0.03);
      gain2.gain.setValueAtTime(0.001, now + 0.03);
      gain2.gain.linearRampToValueAtTime(0.09, now + 0.05);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.03);
      osc2.stop(now + 0.32);
    }

    // Golden Lotus celebratory arpeggio
    if (stage === 10) {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        const t = now + idx * 0.075;
        o.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.12, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
        o.connect(g);
        g.connect(ctx.destination);
        o.start(t);
        o.stop(t + 0.48);
      });
    }
  }

  public playPowerUp(kind: 'rain' | 'bee' | 'sunshine') {
    this.vibrate(15);
    if (isPlaygamaBuild()) {
      this.playFileSfx('powerup');
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes =
      kind === 'rain'
        ? [783.99, 659.25, 587.33, 523.25]
        : kind === 'bee'
          ? [440, 523.25, 440, 587.33]
          : [523.25, 659.25, 783.99];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'bee' ? 'triangle' : 'sine';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.1, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  public playGameOver() {
    this.vibrate([30, 40, 30]);
    if (isPlaygamaBuild()) {
      this.playFileSfx('gameover');
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [392.0, 349.23, 329.63, 261.63].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.11;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }
}

export const soundEngine = new SoundEngine();
