import type { AudioPreset } from '../types';

/**
 * Lightweight procedural Web Audio synthesizer that produces warm, musical
 * chord progressions and subtle percussion loops for Studio Song Reels.
 * Zero external audio assets needed, instant startup, clean stop/mute handling.
 */

const PRESET_SCALES: Record<
  Exclude<AudioPreset, 'none'>,
  {
    chords: number[][];
    bass: number[];
    waveform: OscillatorType;
    filterFreq: number;
    hasBeat: boolean;
    beatStyle: 'soft' | 'lofi' | 'pulse';
    gain: number;
  }
> = {
  synth: {
    // Warm analog minor 9th progression (Fmaj9 - Em7 - Dm9 - Cmaj7)
    chords: [
      [174.61, 220.0, 261.63, 329.63, 392.0],
      [164.81, 196.0, 246.94, 293.66],
      [146.83, 174.61, 220.0, 261.63, 329.63],
      [130.81, 196.0, 246.94, 329.63],
    ],
    bass: [87.31, 82.41, 73.42, 65.41],
    waveform: 'sawtooth',
    filterFreq: 720,
    hasBeat: true,
    beatStyle: 'pulse',
    gain: 0.045,
  },
  guitar: {
    // Open acoustic dusk arpeggio (G - Em - Cadd9 - Dsus4)
    chords: [
      [196.0, 246.94, 293.66, 392.0],
      [164.81, 246.94, 293.66, 329.63],
      [130.81, 196.0, 293.66, 329.63],
      [146.83, 220.0, 293.66, 392.0],
    ],
    bass: [98.0, 82.41, 65.41, 73.42],
    waveform: 'triangle',
    filterFreq: 1300,
    hasBeat: false,
    beatStyle: 'soft',
    gain: 0.075,
  },
  vinyl: {
    // Warm dusty Rhodes jazz progression (Ebmaj7 - Cm9 - Fm9 - Bb13)
    chords: [
      [155.56, 196.0, 233.08, 293.66],
      [130.81, 155.56, 196.0, 233.08, 293.66],
      [174.61, 207.65, 261.63, 311.13],
      [116.54, 174.61, 207.65, 261.63, 293.66],
    ],
    bass: [77.78, 65.41, 87.31, 58.27],
    waveform: 'sine',
    filterFreq: 950,
    hasBeat: true,
    beatStyle: 'lofi',
    gain: 0.085,
  },
  vocals: {
    // Intimate airy choir pad (Am9 - Fmaj7 - Cmaj9 - G6)
    chords: [
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [130.81, 196.0, 246.94, 293.66],
      [196.0, 246.94, 293.66, 329.63],
    ],
    bass: [110.0, 87.31, 65.41, 98.0],
    waveform: 'triangle',
    filterFreq: 680,
    hasBeat: false,
    beatStyle: 'soft',
    gain: 0.055,
  },
  piano: {
    // Midnight reflective piano voicing (Db - Bbm - Gb - Ab)
    chords: [
      [138.59, 207.65, 261.63, 311.13],
      [116.54, 174.61, 207.65, 261.63],
      [185.0, 233.08, 277.18, 349.23],
      [207.65, 261.63, 311.13, 369.99],
    ],
    bass: [69.3, 58.27, 92.5, 103.83],
    waveform: 'sine',
    filterFreq: 1650,
    hasBeat: false,
    beatStyle: 'soft',
    gain: 0.09,
  },
  beats: {
    // Crisp dark hip-hop groove (Cm - Ab - Fm - G7)
    chords: [
      [130.81, 155.56, 196.0, 233.08],
      [103.83, 155.56, 196.0, 261.63],
      [174.61, 207.65, 261.63, 311.13],
      [196.0, 233.08, 293.66, 349.23],
    ],
    bass: [65.41, 51.91, 87.31, 98.0],
    waveform: 'triangle',
    filterFreq: 860,
    hasBeat: true,
    beatStyle: 'lofi',
    gain: 0.065,
  },
};

class VibeyyAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timer: number | null = null;
  private step = 0;
  private currentPreset: AudioPreset = 'none';
  private active = false;
  private muted = true;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  public start(preset: AudioPreset, bpm: number, muted: boolean): void {
    this.muted = muted;
    if (preset === 'none') {
      this.stop();
      return;
    }

    const samePreset = this.active && this.currentPreset === preset;
    this.currentPreset = preset;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (ctx.state === 'suspended' && !muted) {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, now, 0.06);

    if (samePreset) return;

    this.stopTimer();
    this.active = true;
    this.step = 0;

    const config = PRESET_SCALES[preset];
    const safeBpm = Math.max(52, Math.min(180, bpm || 88));
    const eighthMs = (60 / safeBpm / 2) * 1000;

    const tick = () => {
      if (!this.active || !this.ctx || !this.masterGain) return;
      if (this.muted || this.ctx.state !== 'running') {
        this.step = (this.step + 1) % 32;
        return;
      }

      const t = this.ctx.currentTime;
      const bar = Math.floor(this.step / 8) % config.chords.length;
      const beatInBar = this.step % 8;

      if (beatInBar === 0) {
        const chord = config.chords[bar];
        const barDur = (eighthMs * 8) / 1000;

        if (preset === 'guitar') {
          // Plucked arpeggio
          chord.forEach((freq, idx) => {
            this.playNote(freq, config.waveform, config.filterFreq, t + idx * 0.14, barDur * 0.8, config.gain);
          });
        } else if (preset === 'piano') {
          // Gentle staggered piano chords
          chord.forEach((freq, idx) => {
            this.playNote(freq, 'sine', config.filterFreq, t + idx * 0.04, barDur * 0.95, config.gain * 0.8);
            this.playNote(freq * 2, 'triangle', 1200, t + idx * 0.04, barDur * 0.55, config.gain * 0.18);
          });
        } else {
          // Warm sustained pad chord
          chord.forEach((freq) => {
            this.playNote(freq, config.waveform, config.filterFreq, t, barDur * 1.05, config.gain * 0.72);
          });
        }

        // Sub bass foundation
        this.playNote(config.bass[bar], 'sine', 240, t, barDur * 0.92, config.gain * 1.45);
      }

      // Soft melodic shimmer note halfway through bar
      if (beatInBar === 4 && (preset === 'piano' || preset === 'guitar' || preset === 'vinyl')) {
        const top = config.chords[bar][config.chords[bar].length - 1] * 2;
        this.playNote(top, 'sine', 1800, t, 1.1, config.gain * 0.35);
      }

      // Subtle drum groove
      if (config.hasBeat) {
        if (config.beatStyle === 'pulse') {
          if (beatInBar === 0 || beatInBar === 4) this.playKick(t, 0.16);
          if (beatInBar === 2 || beatInBar === 6) this.playHat(t, 0.025);
        } else {
          if (beatInBar === 0 || beatInBar === 5) this.playKick(t, 0.15);
          if (beatInBar === 2 || beatInBar === 6) this.playSnare(t, 0.04);
          if (beatInBar % 2 === 1) this.playHat(t, 0.018);
        }
      }

      this.step = (this.step + 1) % 32;
    };

    tick();
    this.timer = window.setInterval(tick, eighthMs);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (!this.ctx || !this.masterGain) return;
    if (!muted && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, now, 0.05);
  }

  public stop(): void {
    this.active = false;
    this.currentPreset = 'none';
    this.stopTimer();
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0, now, 0.05);
    }
  }

  private stopTimer(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  private playNote(
    freq: number,
    type: OscillatorType,
    cutoff: number,
    startTime: number,
    duration: number,
    peakGain: number
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, startTime);
    filter.Q.value = 0.9;

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.05);
  }

  private playKick(startTime: number, level: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, startTime);
    osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.14);
    gain.gain.setValueAtTime(level, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.22);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + 0.24);
  }

  private playSnare(startTime: number, level: number): void {
    if (!this.ctx || !this.masterGain) return;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.09);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(level, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.09);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(startTime);
  }

  private playHat(startTime: number, level: number): void {
    if (!this.ctx || !this.masterGain) return;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.035);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6200;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(level, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.035);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(startTime);
  }
}

export const audioEngine = new VibeyyAudioEngine();
