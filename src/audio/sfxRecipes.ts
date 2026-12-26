import { getScaleMidi, midiToFreq, type ScaleKind } from './synthEngine';

export const MAX_COMBO_STEP = 10;

export const THEME_ROOT_MIDI: Readonly<Record<ScaleKind, number>> = {
  pentatonic_minor: 57, // A3
  phrygian_warm: 50,    // D3
  dorian_aqua: 48,      // C3
  lydian_night: 53,     // F3
  chromatic_sci: 52,    // E3
};

export interface PlaceSoundRecipe {
  readonly weight: number;
  readonly startFreq: number;
  readonly endFreq: number;
  readonly durationSec: number;
  readonly gain: number;
  readonly clickFreq: number;
  readonly subStartFreq: number;
  readonly subEndFreq: number;
  readonly subGain: number;
  readonly snapFreq: number;
  readonly snapGain: number;
}

export interface ClearNoteRecipe {
  readonly midi: number;
  readonly freq: number;
  readonly delaySec: number;
  readonly durationSec: number;
  readonly gain: number;
}

export interface ClearSubPunchRecipe {
  readonly startFreq: number;
  readonly endFreq: number;
  readonly durationSec: number;
  readonly gain: number;
}

export interface ClearHarmonyNote {
  readonly midi: number;
  readonly freq: number;
  readonly delaySec: number;
  readonly durationSec: number;
  readonly gain: number;
}

export interface ClearShimmerRecipe {
  readonly notes: readonly ClearNoteRecipe[];
  readonly sweepGain: number;
  readonly sweepDurationSec: number;
  readonly sweepStartFreq: number;
  readonly sweepEndFreq: number;
}

export interface ClearOverdriveRecipe {
  readonly intensity: number;
  readonly subPunch: ClearSubPunchRecipe;
  readonly melody: readonly ClearNoteRecipe[];
  readonly harmony: readonly ClearHarmonyNote[];
  readonly shimmer: ClearShimmerRecipe;
}

export interface DebrisCrackleRecipe {
  readonly delaySec: number;
  readonly durationSec: number;
  readonly filterFreq: number;
  readonly gain: number;
}

export interface BombSoundRecipe {
  readonly power: number;
  readonly subStartFreq: number;
  readonly subEndFreq: number;
  readonly subGain: number;
  readonly subDurationSec: number;
  readonly bodyStartFreq: number;
  readonly bodyEndFreq: number;
  readonly bodyGain: number;
  readonly bodyDurationSec: number;
  readonly roarGain: number;
  readonly roarDurationSec: number;
  readonly debris: readonly DebrisCrackleRecipe[];
}

export interface CoreBreakRecipe {
  readonly subStartFreq: number;
  readonly subEndFreq: number;
  readonly subGain: number;
  readonly baseMidi: number;
  readonly topMidi: number;
  readonly finishBoost: boolean;
  readonly crackles: readonly DebrisCrackleRecipe[];
}

const clamp = (v: number, min: number, max: number): number => (v < min ? min : v > max ? max : v);

/** Monotonic piece weight in [0.25, 1.0]: 1 cell is light (0.25), 3x3 block is heavy (1.0). */
export function computeAudioPieceWeight(cellCount: number): number {
  if (!Number.isFinite(cellCount)) return 0.25;
  return 0.25 + 0.75 * ((clamp(cellCount, 1, 9) - 1) / 8);
}

/** Tactile piece placement recipe: sharper wooden/CRT snap + deeper weighted bass thud. */
export function buildPlaceSoundRecipe(cellCount: number): PlaceSoundRecipe {
  const weight = computeAudioPieceWeight(cellCount);
  const heavyFactor = clamp((weight - 0.4) / 0.6, 0, 1);
  return {
    weight,
    startFreq: Math.round(238 - 122 * weight),
    endFreq: Math.round(96 - 50 * weight),
    durationSec: 0.072 + 0.058 * weight,
    gain: 0.25 + 0.15 * weight,
    clickFreq: Math.round(2550 - 850 * weight),
    subStartFreq: Math.round(112 - 34 * weight),
    subEndFreq: Math.round(52 - 14 * weight),
    subGain: heavyFactor > 0 ? 0.1 + 0.14 * heavyFactor : 0,
    snapFreq: Math.round(1880 - 540 * weight),
    snapGain: 0.095 + 0.045 * weight,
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
  const rootMidi = THEME_ROOT_MIDI[scale] + 12;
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
      delaySec: i * 0.032,
      durationSec: i === noteCount - 1 ? 0.28 : 0.155,
      gain: i === noteCount - 1 ? 0.25 : 0.2,
    });
  }
  return notes;
}

/** Multi-layer Balatro clear recipe: sub-punch, rising melody, warm harmony bed & tiered shimmer. */
export function buildClearOverdriveRecipe(
  scale: ScaleKind,
  comboCount: number,
  linesCleared: number,
  isAllClear = false,
): ClearOverdriveRecipe {
  const safeCombo = Math.max(1, Math.floor(comboCount));
  const safeLines = Math.max(1, Math.floor(linesCleared));
  const melody = buildClearNotes(scale, safeCombo, safeLines, isAllClear);
  const lineTier = isAllClear ? 5 : clamp(safeLines, 1, 4);
  const comboTier = safeCombo >= 6 ? 4 : safeCombo >= 4 ? 3 : safeCombo >= 2 ? 2 : 1;
  const intensity = Math.max(lineTier, comboTier);
  const norm = (intensity - 1) / 4; // 0..1

  const subPunch: ClearSubPunchRecipe = {
    startFreq: Math.round(122 + 28 * norm),
    endFreq: Math.round(48 - 14 * norm),
    durationSec: 0.115 + 0.125 * norm,
    gain: 0.21 + 0.18 * norm,
  };

  const rootMidi = THEME_ROOT_MIDI[scale];
  const comboDegree = clamp(safeCombo - 1, 0, MAX_COMBO_STEP);
  const harmonyCount = intensity >= 4 ? 4 : intensity === 3 ? 3 : intensity === 2 ? 2 : 1;
  const harmonyOffsets = [0, 2, 4, 7];
  const harmony: ClearHarmonyNote[] = [];
  for (let i = 0; i < harmonyCount; i += 1) {
    const midi = Math.min(82, getScaleMidi(scale, rootMidi, comboDegree + harmonyOffsets[i]!));
    harmony.push({
      midi,
      freq: midiToFreq(midi),
      delaySec: 0.01 + i * 0.014,
      durationSec: 0.24 + 0.16 * norm,
      gain: 0.11 + 0.045 * norm,
    });
  }

  const shimmerCount = isAllClear ? 5 : intensity >= 4 ? 4 : intensity === 3 ? 3 : intensity === 2 ? 2 : 0;
  const shimmerOffsets = [4, 7, 9, 11, 14];
  const shimmerNotes: ClearNoteRecipe[] = [];
  for (let i = 0; i < shimmerCount; i += 1) {
    const midi = Math.min(103, getScaleMidi(scale, rootMidi + 24, comboDegree + shimmerOffsets[i]!));
    shimmerNotes.push({
      midi,
      freq: midiToFreq(midi),
      delaySec: 0.055 + i * 0.028,
      durationSec: 0.19 + i * 0.03,
      gain: 0.095 + 0.04 * norm,
    });
  }

  const shimmer: ClearShimmerRecipe = {
    notes: shimmerNotes,
    sweepGain: intensity === 1 ? 0 : intensity === 2 ? 0.055 : intensity === 3 ? 0.105 : isAllClear ? 0.175 : 0.14,
    sweepDurationSec: 0.11 + 0.12 * norm,
    sweepStartFreq: Math.round(2400 + 400 * norm),
    sweepEndFreq: Math.round(4400 + 1800 * norm),
  };

  return { intensity, subPunch, melody, harmony, shimmer };
}

/** Cinematic 3x3 Nova Blast recipe: deep sub boom, filtered growl, roar & crackling debris. */
export function buildBombRecipe(destroyedCount = 5): BombSoundRecipe {
  const power = clamp(destroyedCount / 9, 0.35, 1);
  return {
    power,
    subStartFreq: 156,
    subEndFreq: 28,
    subGain: 0.38 + 0.08 * power,
    subDurationSec: 0.34,
    bodyStartFreq: 128,
    bodyEndFreq: 38,
    bodyGain: 0.24 + 0.06 * power,
    bodyDurationSec: 0.24,
    roarGain: 0.28 + 0.08 * power,
    roarDurationSec: 0.31,
    debris: [
      { delaySec: 0.032, durationSec: 0.032, filterFreq: 3800, gain: 0.14 + 0.04 * power },
      { delaySec: 0.068, durationSec: 0.036, filterFreq: 2550, gain: 0.13 + 0.04 * power },
      { delaySec: 0.108, durationSec: 0.03, filterFreq: 4500, gain: 0.11 + 0.03 * power },
      { delaySec: 0.152, durationSec: 0.04, filterFreq: 1950, gain: 0.1 + 0.03 * power },
    ],
  };
}

/** Heavy crystalline Core Shatter recipe: sub punch, bright chime & crackling shard bursts. */
export function buildCoreBreakRecipe(scale: ScaleKind, clearedCount = 1, remainingCount = 1): CoreBreakRecipe {
  const boost = clearedCount > 1 ? 2 : 0;
  const root = THEME_ROOT_MIDI[scale] + 24;
  const baseMidi = Math.min(96, getScaleMidi(scale, root, 2 + boost));
  const finishBoost = remainingCount === 0;
  const topMidi = Math.min(102, finishBoost ? baseMidi + 12 : baseMidi + 7);
  return {
    subStartFreq: 138,
    subEndFreq: 46,
    subGain: finishBoost ? 0.31 : 0.25,
    baseMidi,
    topMidi,
    finishBoost,
    crackles: [
      { delaySec: 0, durationSec: 0.038, filterFreq: 4400, gain: 0.17 },
      { delaySec: 0.034, durationSec: 0.034, filterFreq: 3100, gain: 0.14 },
      { delaySec: 0.072, durationSec: 0.042, filterFreq: 5100, gain: finishBoost ? 0.14 : 0.1 },
    ],
  };
}
