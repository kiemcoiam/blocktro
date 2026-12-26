import type { ThemeId } from '../shared/types';
import { DEFAULT_THEME_ID, getThemeDefinition } from '../themes/themeRegistry';
import { getScaleMidi, midiToFreq, type ScaleKind, type SynthEngine, type SynthWaveform } from './synthEngine';

const LOOP_STEPS = 16;
const LOOKAHEAD_SEC = 0.12;
const MAX_CATCHUP_STEPS = 4;

export interface BgmThemeProfile {
  readonly themeId: ThemeId;
  readonly scale: ScaleKind;
  readonly waveform: SynthWaveform;
  readonly bpm: number;
  readonly rootMidi: number;
  readonly filterHz: number;
  readonly chordFilterHz: number;
  readonly bassPattern: readonly number[];  // scale degree, or -1 for rest
  readonly leadPattern: readonly number[];  // scale degree (+1 octave), or -1 for rest
  readonly chordPattern: readonly number[]; // root degree for 2-note warm pad, or -1 for rest
  readonly kickPattern: readonly number[];  // 0 = rest, 0.3..1.0 = soft retro kick level
  readonly hatPattern: readonly number[];   // 0 = rest, 0.3..1.0 = soft crisp hi-hat level
}

export interface BgmStepNotes {
  readonly bassMidi: number | null;
  readonly leadMidi: number | null;
  readonly chordMidis: readonly number[];
  readonly kickGain: number;
  readonly hatGain: number;
  readonly accent: number;
}

/**
 * 5 retro CRT musical palettes strictly aligned with `THEME_REGISTRY[id].audio`.
 * Layers soft retro kick/hi-hat groove + warm harmony chords under the theme bass/lead
 * while staying gentle and spacious so SFX always punches cleanly on top.
 */
export const BGM_PROFILES: Readonly<Record<ThemeId, BgmThemeProfile>> = {
  DEEP_SPACE: {
    themeId: 'DEEP_SPACE',
    scale: 'pentatonic_minor',
    waveform: 'triangle',
    bpm: 110,
    rootMidi: 57, // A3
    filterHz: 1700,
    chordFilterHz: 980,
    bassPattern: [0, -1, -1, 0, -1, -1, 3, -1, 2, -1, -1, 2, -1, -1, 4, -1],
    leadPattern: [-1, 2, -1, 4, -1, 5, -1, 4, -1, 3, -1, 2, -1, 4, -1, 1],
    chordPattern: [0, -1, -1, -1, -1, -1, -1, -1, 2, -1, -1, -1, -1, -1, -1, -1],
    kickPattern: [1, 0, 0, 0, 0.78, 0, 0, 0, 0.95, 0, 0, 0, 0.78, 0, 0.45, 0],
    hatPattern: [0, 0, 0.65, 0, 0, 0, 0.7, 0.35, 0, 0, 0.65, 0, 0, 0, 0.7, 0.4],
  },
  SOLAR_DESERT: {
    themeId: 'SOLAR_DESERT',
    scale: 'phrygian_warm',
    waveform: 'sawtooth',
    bpm: 116,
    rootMidi: 50, // D3
    filterHz: 960,
    chordFilterHz: 860,
    bassPattern: [0, -1, 0, -1, 1, -1, 0, -1, 4, -1, 3, -1, 1, -1, 0, -1],
    leadPattern: [-1, 4, -1, 5, 4, -1, 2, -1, -1, 1, -1, 2, 4, -1, 1, -1],
    chordPattern: [0, -1, -1, -1, -1, -1, 1, -1, 4, -1, -1, -1, 1, -1, -1, -1],
    kickPattern: [1, 0, 0, 0.55, 0, 0, 0.8, 0, 1, 0, 0, 0.55, 0, 0.45, 0.75, 0],
    hatPattern: [0, 0.45, 0.75, 0, 0, 0.45, 0.7, 0.35, 0, 0.45, 0.75, 0, 0, 0.5, 0.7, 0.4],
  },
  ABYSSAL_SEA: {
    themeId: 'ABYSSAL_SEA',
    scale: 'dorian_aqua',
    waveform: 'sine',
    bpm: 96,
    rootMidi: 48, // C3
    filterHz: 1480,
    chordFilterHz: 920,
    bassPattern: [0, -1, -1, -1, 3, -1, -1, -1, 4, -1, -1, -1, 2, -1, -1, -1],
    leadPattern: [-1, -1, 4, -1, -1, 6, -1, 5, -1, -1, 3, -1, -1, 5, -1, 2],
    chordPattern: [0, -1, -1, -1, 3, -1, -1, -1, 4, -1, -1, -1, 2, -1, -1, -1],
    kickPattern: [0.85, 0, 0, 0, 0, 0, 0.55, 0, 0.8, 0, 0, 0, 0, 0, 0.5, 0],
    hatPattern: [0, 0, 0.45, 0, 0, 0, 0.5, 0, 0, 0, 0.45, 0, 0, 0, 0.55, 0.3],
  },
  MIDNIGHT_SKY: {
    themeId: 'MIDNIGHT_SKY',
    scale: 'lydian_night',
    waveform: 'triangle',
    bpm: 102,
    rootMidi: 53, // F3
    filterHz: 1750,
    chordFilterHz: 1040,
    bassPattern: [0, -1, -1, 4, -1, -1, 2, -1, 3, -1, -1, 0, -1, -1, 4, -1],
    leadPattern: [-1, 3, -1, 6, -1, 4, -1, -1, -1, 5, -1, 3, -1, 2, -1, 4],
    chordPattern: [0, -1, -1, -1, -1, -1, -1, -1, 3, -1, -1, -1, -1, -1, 4, -1],
    kickPattern: [0.9, 0, 0, 0, 0, 0, 0.65, 0, 0.85, 0, 0, 0.45, 0, 0, 0.6, 0],
    hatPattern: [0, 0, 0.55, 0, 0.35, 0, 0.6, 0, 0, 0, 0.55, 0, 0.35, 0, 0.65, 0.35],
  },
  ALIEN_PLANET: {
    themeId: 'ALIEN_PLANET',
    scale: 'chromatic_sci',
    waveform: 'square',
    bpm: 122,
    rootMidi: 52, // E3
    filterHz: 1120,
    chordFilterHz: 940,
    bassPattern: [0, -1, 3, -1, 0, -1, 4, -1, 2, -1, 5, -1, 3, -1, 1, -1],
    leadPattern: [-1, 4, -1, 3, -1, 6, 4, -1, -1, 2, -1, 5, -1, 3, 1, -1],
    chordPattern: [0, -1, -1, -1, -1, -1, -1, -1, 2, -1, -1, -1, 3, -1, -1, -1],
    kickPattern: [1, 0, 0, 0, 0.85, 0, 0, 0.45, 1, 0, 0, 0, 0.85, 0, 0.5, 0],
    hatPattern: [0, 0.4, 0.75, 0.35, 0, 0.4, 0.75, 0.4, 0, 0.4, 0.75, 0.35, 0, 0.45, 0.8, 0.45],
  },
};

export function getBgmProfile(themeId: ThemeId): BgmThemeProfile {
  return BGM_PROFILES[themeId];
}

export function getBgmStepDurationSec(bpm: number): number {
  const safeBpm = Number.isFinite(bpm) && bpm > 40 ? bpm : 100;
  return 60 / safeBpm / 2; // 8th-note grid
}

export function resolveBgmStepNotes(themeId: ThemeId, stepIndex: number): BgmStepNotes {
  const profile = BGM_PROFILES[themeId];
  const idx = ((Math.floor(stepIndex) % LOOP_STEPS) + LOOP_STEPS) % LOOP_STEPS;
  const bassDeg = profile.bassPattern[idx]!;
  const leadDeg = profile.leadPattern[idx]!;
  const chordDeg = profile.chordPattern[idx]!;
  const chordMidis = chordDeg >= 0
    ? [getScaleMidi(profile.scale, profile.rootMidi, chordDeg), getScaleMidi(profile.scale, profile.rootMidi, chordDeg + 2)]
    : [];
  return {
    bassMidi: bassDeg >= 0 ? getScaleMidi(profile.scale, profile.rootMidi - 12, bassDeg) : null,
    leadMidi: leadDeg >= 0 ? getScaleMidi(profile.scale, profile.rootMidi + 12, leadDeg) : null,
    chordMidis,
    kickGain: profile.kickPattern[idx]!,
    hatGain: profile.hatPattern[idx]!,
    accent: idx % 4 === 0 ? 1 : 0.78,
  };
}

/**
 * Zero-GC procedural retro synth BGM loop driven by the render tick.
 * Schedules strictly ahead on `AudioContext.currentTime` (no `setInterval`, no drift,
 * instant silent pause when muted or backgrounded, smooth theme transitions on next beat).
 */
export class BgmController {
  private readonly engine: SynthEngine;
  private themeId: ThemeId;
  private profile: BgmThemeProfile;
  private enabled = true;
  private stepIndex = 0;
  private nextStepTime = -1;

  constructor(engine: SynthEngine, initialThemeId: ThemeId = DEFAULT_THEME_ID) {
    this.engine = engine;
    this.themeId = initialThemeId;
    this.profile = BGM_PROFILES[initialThemeId];
  }

  getTheme(): ThemeId { return this.themeId; }
  getStepIndex(): number { return this.stepIndex; }
  isEnabled(): boolean { return this.enabled; }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.nextStepTime = -1;
  }

  setTheme(themeId: ThemeId): void {
    if (this.themeId === themeId) return;
    const def = getThemeDefinition(themeId);
    this.themeId = def.id;
    this.profile = BGM_PROFILES[def.id];
  }

  reset(): void {
    this.stepIndex = 0;
    this.nextStepTime = -1;
  }

  /** Zero-GC per-frame lookahead check; returns number of steps scheduled on this call. */
  update(): number {
    if (!this.enabled || this.engine.isBgmMuted() || !this.engine.isReady()) {
      this.nextStepTime = -1;
      return 0;
    }

    const now = this.engine.getCurrentTime();
    if (this.nextStepTime < 0 || this.nextStepTime < now - 0.25) {
      this.nextStepTime = now + 0.03;
    }

    let scheduled = 0;
    while (this.nextStepTime < now + LOOKAHEAD_SEC && scheduled < MAX_CATCHUP_STEPS) {
      const stepDur = getBgmStepDurationSec(this.profile.bpm);
      this.scheduleStep(this.stepIndex, this.nextStepTime, stepDur);
      this.stepIndex = (this.stepIndex + 1) & (LOOP_STEPS - 1);
      this.nextStepTime += stepDur;
      scheduled += 1;
    }
    return scheduled;
  }

  destroy(): void {
    this.enabled = false;
    this.nextStepTime = -1;
  }

  private scheduleStep(idx: number, when: number, stepDur: number): void {
    const p = this.profile;
    const accent = idx % 4 === 0 ? 1 : 0.78;

    const kick = p.kickPattern[idx]!;
    if (kick > 0) {
      this.engine.playTone({
        bus: 'bgm', waveform: 'sine', startFreq: 108, endFreq: 44,
        gain: 0.28 * kick, durationSec: 0.11, attackSec: 0.004, startTime: when,
        filterType: 'lowpass', filterFreq: 240,
      });
    }

    const hat = p.hatPattern[idx]!;
    if (hat > 0) {
      this.engine.playNoise({
        bus: 'bgm', gain: 0.078 * hat, durationSec: 0.022, attackSec: 0.003, startTime: when,
        filterType: 'highpass', filterFreq: 6800, filterQ: 0.9,
      });
    }

    const chordDeg = p.chordPattern[idx]!;
    if (chordDeg >= 0) {
      const m1 = getScaleMidi(p.scale, p.rootMidi, chordDeg);
      const m2 = getScaleMidi(p.scale, p.rootMidi, chordDeg + 2);
      const chordDur = stepDur * 3.4;
      this.engine.playTone({
        bus: 'bgm', waveform: 'triangle', startFreq: midiToFreq(m1),
        gain: 0.125, durationSec: chordDur, attackSec: 0.028, startTime: when,
        filterType: 'lowpass', filterFreq: p.chordFilterHz,
      });
      this.engine.playTone({
        bus: 'bgm', waveform: 'sine', startFreq: midiToFreq(m2),
        gain: 0.11, durationSec: chordDur, attackSec: 0.032, startTime: when,
        filterType: 'lowpass', filterFreq: p.chordFilterHz,
      });
    }

    const bassDeg = p.bassPattern[idx]!;
    if (bassDeg >= 0) {
      const bassMidi = getScaleMidi(p.scale, p.rootMidi - 12, bassDeg);
      this.engine.playTone({
        bus: 'bgm',
        waveform: p.waveform === 'square' || p.waveform === 'sawtooth' ? 'triangle' : 'sine',
        startFreq: midiToFreq(bassMidi),
        gain: 0.42 * accent,
        durationSec: stepDur * 1.45,
        attackSec: 0.012,
        startTime: when,
        filterType: 'lowpass',
        filterFreq: 480,
      });
    }

    const leadDeg = p.leadPattern[idx]!;
    if (leadDeg >= 0) {
      const leadMidi = getScaleMidi(p.scale, p.rootMidi + 12, leadDeg);
      this.engine.playTone({
        bus: 'bgm',
        waveform: p.waveform,
        startFreq: midiToFreq(leadMidi),
        gain: (p.waveform === 'sawtooth' || p.waveform === 'square' ? 0.19 : 0.27) * accent,
        durationSec: stepDur * 0.88,
        attackSec: 0.01,
        startTime: when,
        filterType: 'lowpass',
        filterFreq: p.filterHz,
      });
    }
  }
}
