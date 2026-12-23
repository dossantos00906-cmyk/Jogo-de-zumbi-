import type { WeaponId } from './types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean;
  private masterGain: GainNode | null = null;
  private lastZombieHitTime = 0;
  private lastGrowlTime = 0;
  private lastStepTime = 0;
  private windSource: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;
  private ambienceActive = false;

  constructor(muted = false) {
    this.muted = muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.48;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 2.2);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.syncAmbience();
  }

  public setAmbienceActive(active: boolean): void {
    this.ambienceActive = active;
    this.syncAmbience();
  }

  private syncAmbience(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const shouldPlay = this.ambienceActive && !this.muted;
    if (shouldPlay && !this.windSource) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      filter.Q.value = 1.6;

      // Subtle breathing wind modulation
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 0.14;
      lfoGain.gain.value = 95;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();

      const gain = this.ctx.createGain();
      gain.gain.value = 0.001;
      gain.gain.setTargetAtTime(0.085, this.ctx.currentTime, 0.5);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start();
      this.windSource = src;
      this.windGain = gain;
    } else if (this.windGain) {
      this.windGain.gain.setTargetAtTime(shouldPlay ? 0.085 : 0.0001, this.ctx.currentTime, 0.25);
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.48, this.ctx.currentTime, 0.02);
    }
    this.syncAmbience();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public playShoot(weapon: WeaponId): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Noise crack
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    if (weapon === 'shotgun') {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, now);
      filter.frequency.exponentialRampToValueAtTime(180, now + 0.24);
      env.gain.setValueAtTime(0.85, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
      noise.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain);
      noise.start(now);
      noise.stop(now + 0.28);

      // Heavy low punch
      this.playTone(130, 38, 0.22, 'triangle', 0.65);
    } else if (weapon === 'pistol') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1850, now);
      filter.Q.value = 0.7;
      env.gain.setValueAtTime(0.45, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      noise.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain);
      noise.start(now);
      noise.stop(now + 0.12);
      this.playTone(230, 68, 0.09, 'square', 0.22);
    } else if (weapon === 'rifle') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1500 + (Math.random() - 0.5) * 180, now);
      filter.Q.value = 0.6;
      env.gain.setValueAtTime(0.42, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      noise.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain);
      noise.start(now);
      noise.stop(now + 0.11);
      this.playTone(195, 58, 0.08, 'sawtooth', 0.2);
    } else {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1250 + (Math.random() - 0.5) * 200, now);
      filter.Q.value = 0.55;
      env.gain.setValueAtTime(0.48, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      noise.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain);
      noise.start(now);
      noise.stop(now + 0.12);
      this.playTone(160, 48, 0.085, 'sawtooth', 0.26);
    }
  }

  public playFootstep(): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    if (now - this.lastStepTime < 0.21) return;
    this.lastStepTime = now;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(320 + Math.random() * 140, now);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.09, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    src.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.07);
  }

  public playZombieGrowl(kind: 'walker' | 'runner' | 'brute' | 'exploder' | 'spitter' | 'alpha'): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (now - this.lastGrowlTime < 0.65) return;
    this.lastGrowlTime = now;

    const baseFreq =
      kind === 'alpha'
        ? 58
        : kind === 'brute'
          ? 76
          : kind === 'runner'
            ? 175
            : kind === 'spitter'
              ? 210
              : kind === 'exploder'
                ? 135
                : 112;
    const jitter = (Math.random() - 0.5) * 18;
    const dur = kind === 'alpha' ? 0.48 : 0.28 + Math.random() * 0.14;
    const vol = kind === 'alpha' ? 0.24 : 0.095;
    this.playTone(baseFreq + jitter, (baseFreq + jitter) * 0.56, dur, 'sawtooth', vol);
  }

  public playSpitterWindup(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    this.playTone(220, 620, 0.22, 'triangle', 0.18);
  }

  public playAcidSplash(): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.25);
    filter.Q.value = 1.4;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.24, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    src.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.3);
  }

  public playExploderFuse(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    this.playTone(540, 880, 0.16, 'square', 0.13);
  }

  public playBossRoar(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    this.playTone(92, 34, 0.95, 'sawtooth', 0.36);
    window.setTimeout(() => {
      this.playTone(68, 28, 0.72, 'triangle', 0.28);
    }, 140);
  }

  public playShellClink(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    this.playTone(2800 + Math.random() * 650, 1900, 0.032, 'sine', 0.035);
  }

  public playTurretShot(): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.18, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    noise.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.06);
  }

  public playReload(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    this.playTone(540, 320, 0.05, 'triangle', 0.22);
    window.setTimeout(() => {
      this.playTone(420, 760, 0.06, 'triangle', 0.24);
    }, 140);
  }

  public playZombieHit(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (now - this.lastZombieHitTime < 0.045) return;
    this.lastZombieHitTime = now;
    this.playTone(160 + Math.random() * 50, 70, 0.055, 'sine', 0.14);
  }

  public playZombieDeath(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    this.playTone(145 + Math.random() * 40, 42, 0.22, 'sawtooth', 0.16);
  }

  public playPlayerHurt(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    this.playTone(190, 52, 0.24, 'sawtooth', 0.42);
  }

  public playExplosion(): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920, now);
    filter.frequency.exponentialRampToValueAtTime(75, now + 0.72);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(1.0, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.78);

    noise.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.8);

    this.playTone(105, 24, 0.52, 'sine', 0.85);
  }

  public playDash(): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(1400, now + 0.14);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.28, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    noise.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.2);
  }

  public playPickup(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    this.playTone(520, 780, 0.09, 'triangle', 0.25);
    window.setTimeout(() => {
      this.playTone(780, 1040, 0.12, 'triangle', 0.22);
    }, 65);
  }

  public playWaveStart(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    this.playTone(110, 98, 0.65, 'sawtooth', 0.24);
    window.setTimeout(() => {
      this.playTone(164, 146, 0.55, 'triangle', 0.2);
    }, 180);
  }

  public playPurchase(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    this.playTone(620, 930, 0.08, 'sine', 0.22);
  }

  public playEmptyClick(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    this.playTone(900, 420, 0.035, 'square', 0.12);
  }

  private playTone(
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    env.gain.setValueAtTime(volume, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public dispose(): void {
    if (this.windSource) {
      try {
        this.windSource.stop();
      } catch {
        // Already stopped
      }
      this.windSource = null;
      this.windGain = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.noiseBuffer = null;
    }
  }
}
