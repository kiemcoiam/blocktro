import type { EventBus, Unsubscribe } from '../shared/eventBus';
import type { DomainEventMap, RunFailReason, ThemeId } from '../shared/types';
import { DEFAULT_THEME_ID, getThemeDefinition } from '../themes/themeRegistry';
import { getScaleMidi, midiToFreq, type ScaleKind, type SynthEngine } from './synthEngine';

const COMBO_GRACE_MOVES = 1;
const MAX_COMBO_STEP = 10;

const THEME_ROOT_MIDI: Readonly<Record<ScaleKind, number>> = {
  pentatonic_minor: 57, // A3
  phrygian_warm: 50,    // D3
  dorian_aqua: 48,      // C3
  lydian_night: 53,     // F3
  chromatic_sci: 52,    // E3
};

export interface PlaceSoundRecipe {
  readonly weight: number; readonly startFreq: number; readonly endFreq: number;
  readonly durationSec: number; readonly gain: number; readonly clickFreq: number;
}
export interface ClearNoteRecipe {
  readonly midi: number; readonly freq: number; readonly delaySec: number;
  readonly durationSec: number; readonly gain: number;
}
const clamp = (v: number, min: number, max: number): number => (v < min ? min : v > max ? max : v);

/** Monotonic piece weight in [0.25, 1.0]: 1 cell is light (0.25), 3x3 block is heavy (1.0). */
export function computeAudioPieceWeight(cellCount: number): number {
  if (!Number.isFinite(cellCount)) return 0.25;
  return 0.25 + 0.75 * ((clamp(cellCount, 1, 9) - 1) / 8);
}

/** Deterministic bass-depth recipe for piece placement: heavier blocks sound deeper and fuller. */
export function buildPlaceSoundRecipe(cellCount: number): PlaceSoundRecipe {
  const weight = computeAudioPieceWeight(cellCount);
  return {
    weight,
    startFreq: Math.round(232 - 118 * weight),
    endFreq: Math.round(98 - 50 * weight),
    durationSec: 0.068 + 0.056 * weight,
    gain: 0.22 + 0.14 * weight,
    clickFreq: Math.round(2300 - 850 * weight),
  };
}

/** Deterministic Balatro-style rising combo pitch & chord recipe harmonized to the active theme scale. */
export function buildClearNotes(
  scale: ScaleKind,
  comboCount: number,
  linesCleared: number,
  isAllClear = false,
): readonly ClearNoteRecipe[] {
  const safeCombo = Math.max(1, Math.floor(comboCount));
  const safeLines = Math.max(1, Math.floor(linesCleared));
  const rootMidi = THEME_ROOT_MIDI[scale] + 12; // Bright arcade register
  const comboDegree = clamp(safeCombo - 1, 0, MAX_COMBO_STEP);
  const baseMidi = Math.min(84, getScaleMidi(scale, rootMidi, comboDegree));
  const noteCount = isAllClear ? 5 : clamp(safeLines + 1, 2, 5);
  const degreeOffsets = [0, 2, 4, 5, 7];

  const notes: ClearNoteRecipe[] = [];
  for (let i = 0; i < noteCount; i += 1) {
    const rawMidi = getScaleMidi(scale, rootMidi, comboDegree + degreeOffsets[i]!);
    const midi = Math.min(96, Math.max(baseMidi, rawMidi));
    notes.push({
      midi,
      freq: midiToFreq(midi),
      delaySec: i * 0.036,
      durationSec: i === noteCount - 1 ? 0.24 : 0.14,
      gain: i === noteCount - 1 ? 0.24 : 0.19,
    });
  }
  return notes;
}

/**
 * Procedural retro SFX controller reacting to Domain Events and tactile interactions.
 * Keeps `src/core/` untouched and mirrors theme scales + Balatro rising combo energy.
 */
export class SfxController {
  private readonly engine: SynthEngine;
  private scale: ScaleKind;
  private trackedCombo = 0;
  private movesSinceClear = 0;
  private clearPlayedInMove = false;

  constructor(engine: SynthEngine, themeId: ThemeId = DEFAULT_THEME_ID) {
    this.engine = engine;
    this.scale = getThemeDefinition(themeId).audio.scale;
  }

  setTheme(themeId: ThemeId): void { this.scale = getThemeDefinition(themeId).audio.scale; }
  getScale(): ScaleKind { return this.scale; }

  bindEvents(eventBus: EventBus<DomainEventMap>): Unsubscribe {
    const unsubs: Unsubscribe[] = [
      eventBus.on('RUN_STARTED', () => this.resetComboTracking()),
      eventBus.on('STAGE_STARTED', () => this.resetComboTracking()),
      eventBus.on('PIECE_PLACED', (p) => {
        this.clearPlayedInMove = false;
        if (this.trackedCombo > 0) this.movesSinceClear += 1;
        this.playPlace(p.placedCells.length);
      }),
      eventBus.on('LINES_CLEARED', (p) => {
        const nextCombo = this.trackedCombo > 0 && this.movesSinceClear <= COMBO_GRACE_MOVES + 1
          ? this.trackedCombo + 1
          : 1;
        this.trackedCombo = nextCombo;
        this.movesSinceClear = 0;
        this.clearPlayedInMove = true;
        this.playClear(p.linesCleared, nextCombo, p.isAllClear);
      }),
      eventBus.on('COMBO_HIT', (p) => {
        this.trackedCombo = p.comboCount;
        this.movesSinceClear = 0;
        if (this.clearPlayedInMove) this.playComboAccent(p.comboCount);
        else this.playClear(1, p.comboCount, false);
      }),
      eventBus.on('CORE_BROKEN', (p) => this.playCoreBreak(p.clearedCount, p.remainingCount)),
      eventBus.on('BOMB_DETONATED', (p) => this.playBombDetonate(p.destroyedCells.length)),
      eventBus.on('STAGE_CLEARED', (p) => this.playStageClear(p.stageNumber)),
      eventBus.on('BUFF_ACQUIRED', (p) => this.playBuffPick(p.level)),
      eventBus.on('RUN_FAILED', (p) => this.playRunOver(p.reason)),
      eventBus.on('REROLL_USED', () => this.playReroll()),
      eventBus.on('GOLD_TILES_SPAWNED', () => this.playGoldSpawn()),
    ];
    return () => { for (let i = 0; i < unsubs.length; i += 1) unsubs[i]!(); };
  }

  playPickup(cellCount = 3): void {
    const w = computeAudioPieceWeight(cellCount);
    const startFreq = 450 - 90 * w;
    this.engine.playTone({
      bus: 'sfx', waveform: 'triangle', startFreq, endFreq: startFreq * 1.42,
      gain: 0.14, durationSec: 0.048, attackSec: 0.004,
    });
  }

  playPlace(cellCount = 3): void {
    const r = buildPlaceSoundRecipe(cellCount);
    this.engine.playTone({
      bus: 'sfx', waveform: 'triangle', startFreq: r.startFreq, endFreq: r.endFreq,
      gain: r.gain, durationSec: r.durationSec, attackSec: 0.003,
      filterType: 'lowpass', filterFreq: 900,
    });
    this.engine.playNoise({
      bus: 'sfx', gain: 0.09 + 0.05 * r.weight, durationSec: 0.018,
      filterType: 'bandpass', filterFreq: r.clickFreq, filterQ: 1.6,
    });
  }

  playInvalid(): void {
    this.engine.playTone({
      bus: 'sfx', waveform: 'triangle', startFreq: 265, endFreq: 225,
      gain: 0.13, durationSec: 0.065, attackSec: 0.004, filterType: 'lowpass', filterFreq: 700,
    });
    this.engine.playTone({
      bus: 'sfx', waveform: 'triangle', startFreq: 210, endFreq: 165,
      gain: 0.13, durationSec: 0.085, delaySec: 0.055, attackSec: 0.004, filterType: 'lowpass', filterFreq: 600,
    });
  }

  playClear(linesCleared: number, comboCount = 1, isAllClear = false): void {
    const notes = buildClearNotes(this.scale, comboCount, linesCleared, isAllClear);
    for (let i = 0; i < notes.length; i += 1) {
      const n = notes[i]!;
      this.engine.playTone({
        bus: 'sfx', waveform: i === notes.length - 1 ? 'triangle' : 'sine',
        startFreq: n.freq, endFreq: n.freq * 1.006,
        gain: n.gain, durationSec: n.durationSec, delaySec: n.delaySec, attackSec: 0.004,
      });
    }
    if (linesCleared >= 3 || isAllClear) {
      this.engine.playNoise({
        bus: 'sfx', gain: isAllClear ? 0.14 : 0.09, durationSec: 0.14, delaySec: 0.04,
        filterType: 'bandpass', filterFreq: 2600, filterEndFreq: 4200, filterQ: 2.2,
      });
    }
  }

  playComboAccent(comboCount: number): void {
    const degree = clamp(Math.max(1, comboCount) + 2, 2, MAX_COMBO_STEP + 4);
    const midi = Math.min(98, getScaleMidi(this.scale, THEME_ROOT_MIDI[this.scale] + 24, degree));
    const freq = midiToFreq(midi);
    this.engine.playTone({
      bus: 'sfx', waveform: 'sine', startFreq: freq, endFreq: freq * 1.015,
      gain: 0.18, durationSec: 0.18, delaySec: 0.055, attackSec: 0.004,
    });
  }

  playCoreBreak(clearedCount = 1, remainingCount = 1): void {
    const boost = clearedCount > 1 ? 2 : 0;
    const root = THEME_ROOT_MIDI[this.scale] + 24;
    const baseMidi = Math.min(96, getScaleMidi(this.scale, root, 2 + boost));
    const topMidi = Math.min(100, remainingCount === 0 ? baseMidi + 12 : baseMidi + 7);
    this.engine.playNoise({
      bus: 'sfx', gain: 0.16, durationSec: 0.09,
      filterType: 'bandpass', filterFreq: 3400, filterEndFreq: 1400, filterQ: 2.5,
    });
    this.engine.playTone({
      bus: 'sfx', waveform: 'triangle', startFreq: midiToFreq(baseMidi), endFreq: midiToFreq(baseMidi - 1),
      gain: 0.19, durationSec: 0.13, attackSec: 0.003,
    });
    this.engine.playTone({
      bus: 'sfx', waveform: 'sine', startFreq: midiToFreq(topMidi),
      gain: 0.17, durationSec: remainingCount === 0 ? 0.28 : 0.16, delaySec: 0.045, attackSec: 0.003,
    });
  }

  playBombDetonate(destroyedCount = 5): void {
    const power = clamp(destroyedCount / 9, 0.35, 1);
    this.engine.playTone({
      bus: 'sfx', waveform: 'sine', startFreq: 160, endFreq: 34,
      gain: 0.34 + 0.08 * power, durationSec: 0.26, attackSec: 0.004,
    });
    this.engine.playTone({
      bus: 'sfx', waveform: 'triangle', startFreq: 110, endFreq: 42,
      gain: 0.22, durationSec: 0.18, delaySec: 0.015, attackSec: 0.003, filterType: 'lowpass', filterFreq: 420,
    });
    this.engine.playNoise({
      bus: 'sfx', gain: 0.26 + 0.08 * power, durationSec: 0.28,
      filterType: 'lowpass', filterFreq: 1800, filterEndFreq: 180, filterQ: 0.9,
    });
  }

  playStageClear(stageNumber = 1): void {
    const root = THEME_ROOT_MIDI[this.scale] + 12 + (stageNumber % 4 === 0 ? 2 : 0);
    const fanfare = [0, 2, 4, 7];
    for (let i = 0; i < fanfare.length; i += 1) {
      const freq = midiToFreq(getScaleMidi(this.scale, root, fanfare[i]!));
      const isLast = i === fanfare.length - 1;
      this.engine.playTone({
        bus: 'sfx', waveform: isLast ? 'triangle' : 'sine', startFreq: freq,
        gain: isLast ? 0.24 : 0.18, durationSec: isLast ? 0.38 : 0.15, delaySec: i * 0.075, attackSec: 0.005,
      });
    }
  }

  playBuffPick(level = 1): void {
    const root = THEME_ROOT_MIDI[this.scale] + 12 + clamp(level - 1, 0, 4);
    const arp = [0, 3, 5];
    for (let i = 0; i < arp.length; i += 1) {
      const freq = midiToFreq(getScaleMidi(this.scale, root, arp[i]!));
      this.engine.playTone({
        bus: 'sfx', waveform: 'triangle', startFreq: freq, endFreq: freq * 1.01,
        gain: 0.19, durationSec: i === 2 ? 0.26 : 0.11, delaySec: i * 0.048, attackSec: 0.004,
      });
    }
  }

  playRunOver(_reason?: RunFailReason): void {
    const root = THEME_ROOT_MIDI[this.scale];
    const descent = [4, 3, 1, 0];
    for (let i = 0; i < descent.length; i += 1) {
      const freq = midiToFreq(getScaleMidi(this.scale, root, descent[i]!));
      const isLast = i === descent.length - 1;
      this.engine.playTone({
        bus: 'sfx', waveform: 'triangle', startFreq: freq, endFreq: isLast ? freq * 0.96 : freq,
        gain: isLast ? 0.2 : 0.16, durationSec: isLast ? 0.42 : 0.16, delaySec: i * 0.105,
        attackSec: 0.008, filterType: 'lowpass', filterFreq: 950,
      });
    }
  }

  playReroll(): void {
    const freqs = [360, 440, 540];
    for (let i = 0; i < freqs.length; i += 1) {
      this.engine.playTone({
        bus: 'sfx', waveform: 'triangle', startFreq: freqs[i]!,
        gain: 0.12, durationSec: 0.055, delaySec: i * 0.032, attackSec: 0.003,
      });
    }
  }

  playGoldSpawn(): void {
    this.engine.playTone({ bus: 'sfx', waveform: 'sine', startFreq: 1046, gain: 0.11, durationSec: 0.09, attackSec: 0.003 });
    this.engine.playTone({ bus: 'sfx', waveform: 'sine', startFreq: 1397, gain: 0.12, durationSec: 0.14, delaySec: 0.045, attackSec: 0.003 });
  }

  private resetComboTracking(): void { this.trackedCombo = 0; this.movesSinceClear = 0; this.clearPlayedInMove = false; }
}
