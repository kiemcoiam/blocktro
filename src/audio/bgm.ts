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
  readonly bassPattern: readonly number[]; // scale degree, or -1 for rest
  readonly leadPattern: readonly number[]; // scale degree (+1 octave), or -1 for rest
}

export interface BgmStepNotes {
  readonly bassMidi: number | null;
  readonly leadMidi: number | null;
  readonly accent: number;
}

/**
 * 5 retro CRT musical palettes strictly aligned with `THEME_REGISTRY[id].audio`.
 * Uses 8th-note steps (16 steps = 2 bars of 4/4) with generous rests for calm, Balatro-style warmth.
 */
export const BGM_PROFILES: Readonly<Record<ThemeId, BgmThemeProfile>> = {
  DEEP_SPACE: {
    themeId: 'DEEP_SPACE',
    scale: 'pentatonic_minor',
    waveform: 'triangle',
    bpm: 108,
    rootMidi: 57, // A3
    filterHz: 1650,
    bassPattern: [0, -1, -1, 0, -1, -1, 3, -1, 2, -1, -1, 2, -1, -1, 4, -1],
    leadPattern: [-1, 2, -1, 4, -1, 5, -1, 4, -1, 3, -1, 2, -1, 4, -1, 1],
  },
  SOLAR_DESERT: {
    themeId: 'SOLAR_DESERT',
    scale: 'phrygian_warm',
    waveform: 'sawtooth',
    bpm: 114,
    rootMidi: 50, // D3
    filterHz: 920,
    bassPattern: [0, -1, 0, -1, 1, -1, 0, -1, 4, -1, 3, -1, 1, -1, 0, -1],
    leadPattern: [-1, 4, -1, 5, 4, -1, 2, -1, -1, 1, -1, 2, 4, -1, 1, -1],
  },
  ABYSSAL_SEA: {
    themeId: 'ABYSSAL_SEA',
    scale: 'dorian_aqua',
    waveform: 'sine',
    bpm: 94,
    rootMidi: 48, // C3
    filterHz: 1450,
    bassPattern: [0, -1, -1, -1, 3, -1, -1, -1, 4, -1, -1, -1, 2, -1, -1, -1],
    leadPattern: [-1, -1, 4, -1, -1, 6, -1, 5, -1, -1, 3, -1, -1, 5, -1, 2],
  },
  MIDNIGHT_SKY: {
    themeId: 'MIDNIGHT_SKY',
    scale: 'lydian_night',
    waveform: 'triangle',
    bpm: 100,
    rootMidi: 53, // F3
    filterHz: 1700,
    bassPattern: [0, -1, -1, 4, -1, -1, 2, -1, 3, -1, -1, 0, -1, -1, 4, -1],
    leadPattern: [-1, 3, -1, 6, -1, 4, -1, -1, -1, 5, -1, 3, -1, 2, -1, 4],
  },
  ALIEN_PLANET: {
    themeId: 'ALIEN_PLANET',
    scale: 'chromatic_sci',
    waveform: 'square',
    bpm: 120,
    rootMidi: 52, // E3
    filterHz: 1080,
    bassPattern: [0, -1, 3, -1, 0, -1, 4, -1, 2, -1, 5, -1, 3, -1, 1, -1],
    leadPattern: [-1, 4, -1, 3, -1, 6, 4, -1, -1, 2, -1, 5, -1, 3, 1, -1],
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
  return {
    bassMidi: bassDeg >= 0 ? getScaleMidi(profile.scale, profile.rootMidi - 12, bassDeg) : null,
    leadMidi: leadDeg >= 0 ? getScaleMidi(profile.scale, profile.rootMidi + 12, leadDeg) : null,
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
    const bassDeg = p.bassPattern[idx]!;
    if (bassDeg >= 0) {
      const bassMidi = getScaleMidi(p.scale, p.rootMidi - 12, bassDeg);
      this.engine.playTone({
        bus: 'bgm',
        waveform: p.waveform === 'square' || p.waveform === 'sawtooth' ? 'triangle' : 'sine',
        startFreq: midiToFreq(bassMidi),
        gain: 0.44 * accent,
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
        gain: (p.waveform === 'sawtooth' || p.waveform === 'square' ? 0.2 : 0.28) * accent,
        durationSec: stepDur * 0.88,
        attackSec: 0.01,
        startTime: when,
        filterType: 'lowpass',
        filterFreq: p.filterHz,
      });
    }
  }
}
