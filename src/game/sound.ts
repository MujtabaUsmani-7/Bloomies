import { isPlaygamaBuild } from './playgama';

import { cues } from './cues';
import type { Challenge } from '../beyond/interludes';

type Theme = 'classic' | 'daily' | 'wild' | Challenge;
type Cue = keyof typeof cues;
type Playing = { theme: Theme; source: AudioBufferSourceNode; gain: GainNode; start: number };
const entrance = { four: 'scatter', chase: 'burrow', pond: 'tide', glow: 'twilight' } as const;
const levels = {
  classic: 0.49,
  daily: 0.48,
  wild: 0.47,
  four: 0.46,
  chase: 0.52,
  glow: 0.39,
  pond: 0.49,
};
const files = { drop: 0.6, merge: 0.75, golden: 0.75, powerup: 0.7, gameover: 0.7, click: 0.45 };

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private enabled = true;
  private volume = 0.8;
  private adMuted = false;
  private hapticsEnabled = true;
  private platformAudioEnabled = true;
  private platformPaused = false;
  private documentHidden = false;
  private paused = new Set<string>();
  private unlocked = false;
  private buffers = new Map<string, AudioBuffer>();
  private pending = new Map<string, Promise<AudioBuffer | null>>();
  private playing?: Playing;
  private target: Theme = 'classic';
  private offsets = new Map<Theme, number>();
  private pressure = 1;
  private voices = new Set<AudioBufferSourceNode>();
  private lastPaddle = -Infinity;
  private warmed?: Theme;

  constructor() {
    if (typeof document === 'undefined') return;
    this.documentHidden = document.hidden;
    const unlock = () => this.startMusic();
    for (const event of ['pointerdown', 'keydown', 'touchend', 'click'])
      document.addEventListener(event, unlock, { passive: true });
    document.addEventListener('visibilitychange', () => {
      this.documentHidden = document.hidden;
      this.sync();
    });
  }
  private get audible() {
    return (
      this.enabled &&
      this.platformAudioEnabled &&
      !this.adMuted &&
      !this.platformPaused &&
      !this.documentHidden &&
      !this.paused.size
    );
  }
  public setSettings(enabled: boolean, haptics: boolean, volume = 80) {
    const change = enabled !== this.enabled || this.volume !== volume / 100;
    this.enabled = enabled;
    this.hapticsEnabled = haptics;
    this.volume = volume / 100;
    if (change) this.sync();
  }
  public setAdMuted(value: boolean) {
    this.adMuted = value;
    this.sync();
  }
  public setPlatformAudioEnabled(value: boolean) {
    this.platformAudioEnabled = value;
    this.sync();
  }
  public setPlatformPaused(value: boolean) {
    this.platformPaused = value;
    this.sync();
  }
  public setPause(owner: string, value: boolean) {
    if (value === this.paused.has(owner)) return;
    if (value) this.paused.add(owner);
    else this.paused.delete(owner);
    this.sync();
  }
  public startMusic() {
    if (this.unlocked && this.ctx?.state === 'running' && this.playing?.theme === this.target)
      return;
    this.unlocked = true;
    this.sync();
  }
  private ensureContext() {
    if (!this.audible || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        const ctx = new AudioCtx();
        this.master = ctx.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(ctx.destination);
        this.ctx = ctx;
      } catch {
        return null;
      }
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
    return this.ctx;
  }
  private sync() {
    if (!this.audible) {
      if (this.ctx) {
        this.master.gain.cancelScheduledValues(this.ctx.currentTime);
        this.master.gain.value = 0;
        for (const v of this.voices) v.stop();
        this.voices.clear();
        void this.ctx.suspend().catch(() => {});
      }
      return;
    }
    if (!this.unlocked) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.master.gain.setTargetAtTime(this.volume, ctx.currentTime, 0.013);
    void this.load('cues');
    if (this.warmed) void this.load(this.warmed);
    if (isPlaygamaBuild()) for (const k of Object.keys(files)) void this.load('sfx-' + k);
    this.switchTrack();
  }
  private load(key: string): Promise<AudioBuffer | null> {
    const ctx = this.ctx;
    if (!ctx) return Promise.resolve(null);
    const loaded = this.buffers.get(key);
    if (loaded) return Promise.resolve(loaded);
    const job = this.pending.get(key);
    if (job) return job;
    const path = key === 'classic' ? 'bgm' : key.startsWith('sfx-') ? key : 'beyond/' + key;
    const request = fetch(
      (key === 'classic' && document.querySelector('script[src*="/@vite/client"]')
        ? './playgama/audio/'
        : './audio/') +
        path +
        '.mp3',
    )
      .then((response) => {
        if (!response.ok) throw Error('Audio unavailable');
        return response.arrayBuffer();
      })
      .then((bytes) => ctx.decodeAudioData(bytes))
      .then((buffer) => {
        this.buffers.set(key, buffer);
        // Keep only the pot and the most recent two other music buffers.
        const tracks = [...this.buffers.keys()].filter((k) => k in levels && k !== 'classic');
        if (tracks.length > 2) {
          const old = tracks.find((k) => k !== this.target && k !== this.warmed && k !== key);
          if (old) this.buffers.delete(old);
        }
        return buffer;
      })
      .catch(() => null)
      .finally(() => this.pending.delete(key));
    this.pending.set(key, request);
    return request;
  }
  public warm(id: Challenge) {
    this.warmed = id;
    if (this.audible && this.ctx) void this.load(id);
  }
  public theme(theme: Theme) {
    if (this.target === theme) return;
    this.target = theme;
    this.warmed = undefined;
    if (this.unlocked && this.audible) this.switchTrack();
  }
  private switchTrack() {
    const ctx = this.ctx,
      theme = this.target;
    if (!ctx || this.playing?.theme === theme) return;
    void this.load(theme).then((buffer) => {
      if (!buffer || !this.audible || this.target !== theme || this.playing?.theme === theme)
        return;
      const prev = this.playing,
        t = ctx.currentTime;
      if (prev) {
        const old = prev.gain.gain;
        const currentLevel = old.value;
        old.cancelScheduledValues(t);
        old.setValueAtTime(currentLevel, t);
        old.linearRampToValueAtTime(0, t + 0.48);
        prev.source.stop(t + 0.52);
        if (prev.theme === 'classic' || prev.theme === 'daily' || prev.theme === 'wild') {
          this.offsets.set(
            prev.theme,
            ((t - prev.start) * prev.source.playbackRate.value) % prev.source.buffer!.duration,
          );
        }
      }
      const source = ctx.createBufferSource(),
        gain = ctx.createGain();
      source.buffer = buffer;
      source.loop = true;
      source.playbackRate.value = theme === 'classic' || theme === 'daily' ? this.pressure : 1;
      source.connect(gain).connect(this.master);
      const level = levels[theme];
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(level, t + (theme in entrance ? 1.24 : 0.65));
      const offset = this.offsets.get(theme) ?? 0;
      source.start(t, offset);
      this.playing = { theme, source, gain, start: t - offset / source.playbackRate.value };
    });
  }
  public setPressure(amount: number) {
    const rate = 1 + Math.round(amount * 6) * 0.02;
    if (rate === this.pressure) return;
    const prev = this.playing;
    if (prev && (prev.theme === 'classic' || prev.theme === 'daily') && this.ctx) {
      const now = this.ctx.currentTime;
      prev.start = now - ((now - prev.start) * this.pressure) / rate;
      prev.source.playbackRate.value = rate;
    }
    this.pressure = rate;
  }
  private sample(key: string, level: number, pitch: number, range?: readonly [number, number]) {
    const ctx = this.ctx,
      buffer = this.buffers.get(key);
    if (!this.audible || !ctx || !buffer || this.voices.size >= 12) return false;
    const voice = ctx.createBufferSource(),
      gain = ctx.createGain();
    voice.buffer = buffer;
    voice.playbackRate.value = pitch;
    gain.gain.value = level;
    voice.connect(gain).connect(this.master);
    this.voices.add(voice);
    voice.onended = () => {
      this.voices.delete(voice);
      voice.disconnect();
      gain.disconnect();
    };
    if (range) voice.start(0, range[0], range[1]);
    else voice.start();
    return true;
  }
  public cue(name: Cue, level = 0.55, pitch = 1) {
    return this.sample('cues', level, pitch, cues[name]);
  }
  // The first Play gesture can also be the browser's audio unlock.
  public startRound(id: 'classic' | 'daily' | 'wild') {
    if (!this.audible) return;
    this.startMusic();
    const t = performance.now();
    void this.load('cues').then(() => {
      if (performance.now() - t > 600 || !this.audible) return;
      if (id === 'daily') this.cue('bell', 0.32, 0.82);
      else this.cue('leaf', id === 'wild' ? 0.5 : 0.32, id === 'wild' ? 0.84 : 1.12);
    });
  }
  public enter(id: Challenge) {
    if (!this.cue(entrance[id], id === 'four' ? 0.84 : 0.72)) this.crackPot();
  }
  public paddle() {
    if (!this.ctx || this.ctx.currentTime - this.lastPaddle < 0.74) return;
    this.lastPaddle = this.ctx.currentTime;
    this.cue('splash', 0.37, 0.95);
  }
  private playFileSfx(name: keyof typeof files, pitch = 1) {
    return this.sample('sfx-' + name, files[name], pitch);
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

  public crackPot() {
    if (this.cue('clay', 0.48, 0.88)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    // A dry tap followed by two little ceramic fragments rattling loose.
    const start = ctx.currentTime;
    for (const [delay, frequency, volume] of [
      [0, 167, 0.13],
      [0.063, 965, 0.043],
      [0.088, 1463, 0.029],
    ]) {
      const at = start + delay;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(frequency, at);
      osc.frequency.exponentialRampToValueAtTime(frequency * (delay ? 0.91 : 0.29), at + 0.095);
      env.gain.setValueAtTime(volume, at);
      env.gain.exponentialRampToValueAtTime(0.0001, at + 0.14);
      osc.connect(env).connect(this.master);
      osc.start(at);
      osc.stop(at + 0.15);
    }
  }

  public playDrop() {
    if (isPlaygamaBuild() && this.playFileSfx('drop')) return;
    this.cue('wood', 0.18, 0.83);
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
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  private comboRoot = 392;

  public playMerge(stage: number, combo: number) {
    this.vibrate(combo >= 3 ? [14, 24, 18] : 12);
    if (
      isPlaygamaBuild() &&
      this.playFileSfx(stage === 10 ? 'golden' : 'merge', 2 ** ((combo - 1) / 12))
    )
      return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Warm pentatonic frequencies ascending with stage and combo
    const scale = [
      261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5,
    ];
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
    gain1.connect(this.master);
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
      gain2.connect(this.master);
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
        g.connect(this.master);
        o.start(t);
        o.stop(t + 0.48);
      });
    }
  }

  public playPowerUp(kind: 'rain' | 'bee' | 'sunshine') {
    this.vibrate(15);
    if (isPlaygamaBuild() && this.playFileSfx('powerup')) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (kind === 'rain') this.cue('splash', 0.32, 0.78);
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
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  public playGameOver() {
    this.vibrate([30, 40, 30]);
    if (isPlaygamaBuild() && this.playFileSfx('gameover')) return;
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
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }
}

export const soundEngine = new SoundEngine();
