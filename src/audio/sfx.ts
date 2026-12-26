import type { EventBus, Unsubscribe } from '../shared/eventBus';
import type { DomainEventMap, RunFailReason, ThemeId } from '../shared/types';
import { DEFAULT_THEME_ID, getThemeDefinition } from '../themes/themeRegistry';
import {
  buildBombRecipe, buildClearNotes, buildClearOverdriveRecipe, buildCoreBreakRecipe,
  buildPlaceSoundRecipe, computeAudioPieceWeight, MAX_COMBO_STEP, THEME_ROOT_MIDI,
  type BombSoundRecipe, type ClearHarmonyNote, type ClearNoteRecipe, type ClearOverdriveRecipe,
  type ClearShimmerRecipe, type ClearSubPunchRecipe, type CoreBreakRecipe, type DebrisCrackleRecipe,
  type PlaceSoundRecipe,
} from './sfxRecipes';
import { getScaleMidi, midiToFreq, type ScaleKind, type SynthEngine } from './synthEngine';

export {
  buildBombRecipe, buildClearNotes, buildClearOverdriveRecipe, buildCoreBreakRecipe,
  buildPlaceSoundRecipe, computeAudioPieceWeight,
  type BombSoundRecipe, type ClearHarmonyNote, type ClearNoteRecipe, type ClearOverdriveRecipe,
  type ClearShimmerRecipe, type ClearSubPunchRecipe, type CoreBreakRecipe, type DebrisCrackleRecipe,
  type PlaceSoundRecipe,
};

const COMBO_GRACE_MOVES = 1;
const clamp = (v: number, min: number, max: number): number => (v < min ? min : v > max ? max : v);

/**
 * Procedural retro SFX controller reacting to Domain Events and tactile interactions.
 * Delivers punchy sub-bass impacts, multi-layer Balatro combo chords, shimmer bursts,
 * and crackling Bomb/Core shatters while keeping `src/core/` completely untouched.
 */
export class SfxController {
  private readonly engine: SynthEngine;
  private scale: ScaleKind;
  private trackedCombo = 0;
  private movesSinceClear = 0;
  private clearPlayedInMove = false;
  private lastScoreTickTime = -1;
  private scoreTickStep = 0;

  constructor(engine: SynthEngine, themeId: ThemeId = DEFAULT_THEME_ID) {
    this.engine = engine;
    this.scale = getThemeDefinition(themeId).audio.scale;
  }

  setTheme(themeId: ThemeId): void { this.scale = getThemeDefinition(themeId).audio.scale; }
  getScale(): ScaleKind { return this.scale; }

  bindEvents(eventBus: EventBus<DomainEventMap>, deferStageClear = false): Unsubscribe {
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
      eventBus.on('STAGE_CLEARED', (p) => { if (!deferStageClear) this.playStageClear(p.stageNumber); }),
      eventBus.on('BUFF_ACQUIRED', (p) => this.playBuffPick(p.level)),
      eventBus.on('REWARD_PICKED', (p) => { if (!p.summary.grantedBuffId) this.playBuffPick(p.summary.category === 'PACT' ? 3 : 2); }),
      eventBus.on('SHIELD_TRIGGERED', () => this.playComboAccent(4)),
      eventBus.on('RUN_FAILED', (p) => this.playRunOver(p.reason)),
      eventBus.on('REROLL_USED', () => this.playReroll()),
      eventBus.on('GOLD_TILES_SPAWNED', () => this.playGoldSpawn()),
    ];
    return () => { for (let i = 0; i < unsubs.length; i += 1) unsubs[i]!(); };
  }

  playPickup(cellCount = 3): void {
    const w = computeAudioPieceWeight(cellCount);
    const startFreq = 465 - 92 * w;
    this.engine.playTone({
      bus: 'sfx', waveform: 'triangle', startFreq, endFreq: startFreq * 1.44,
      gain: 0.15, durationSec: 0.048, attackSec: 0.003,
    });
  }

  playPlace(cellCount = 3): void {
    const r = buildPlaceSoundRecipe(cellCount);
    this.engine.playTone({
      bus: 'sfx', waveform: 'triangle', startFreq: r.startFreq, endFreq: r.endFreq,
      gain: r.gain, durationSec: r.durationSec, attackSec: 0.003,
      filterType: 'lowpass', filterFreq: 960,
    });
    if (r.subGain > 0) {
      this.engine.playTone({
        bus: 'sfx', waveform: 'sine', startFreq: r.subStartFreq, endFreq: r.subEndFreq,
        gain: r.subGain, durationSec: r.durationSec * 1.25, attackSec: 0.003,
      });
    }
    this.engine.playTone({
      bus: 'sfx', waveform: 'triangle', startFreq: r.snapFreq, endFreq: r.snapFreq * 0.48,
      gain: r.snapGain, durationSec: 0.02, attackSec: 0.002,
      filterType: 'bandpass', filterFreq: r.clickFreq, filterQ: 1.4,
    });
    this.engine.playNoise({
      bus: 'sfx', gain: 0.1 + 0.05 * r.weight, durationSec: 0.015,
      filterType: 'bandpass', filterFreq: r.clickFreq, filterQ: 1.8,
    });
  }

  playInvalid(): void {
    this.engine.playTone({
      bus: 'sfx', waveform: 'triangle', startFreq: 265, endFreq: 225,
      gain: 0.14, durationSec: 0.065, attackSec: 0.004, filterType: 'lowpass', filterFreq: 700,
    });
    this.engine.playTone({
      bus: 'sfx', waveform: 'triangle', startFreq: 210, endFreq: 165,
      gain: 0.14, durationSec: 0.085, delaySec: 0.055, attackSec: 0.004, filterType: 'lowpass', filterFreq: 600,
    });
  }

  playClear(linesCleared: number, comboCount = 1, isAllClear = false): void {
    const recipe = buildClearOverdriveRecipe(this.scale, comboCount, linesCleared, isAllClear);
    const sub = recipe.subPunch;
    this.engine.playTone({
      bus: 'sfx', waveform: 'sine', startFreq: sub.startFreq, endFreq: sub.endFreq,
      gain: sub.gain, durationSec: sub.durationSec, attackSec: 0.003,
    });

    for (let i = 0; i < recipe.harmony.length; i += 1) {
      const h = recipe.harmony[i]!;
      this.engine.playTone({
        bus: 'sfx', waveform: 'triangle', startFreq: h.freq,
        gain: h.gain, durationSec: h.durationSec, delaySec: h.delaySec, attackSec: 0.008,
        filterType: 'lowpass', filterFreq: 1450,
      });
    }

    for (let i = 0; i < recipe.melody.length; i += 1) {
      const n = recipe.melody[i]!;
      const isPeak = i === recipe.melody.length - 1;
      this.engine.playTone({
        bus: 'sfx', waveform: isPeak ? 'triangle' : 'sine',
        startFreq: n.freq, endFreq: n.freq * 1.007,
        gain: n.gain, durationSec: n.durationSec, delaySec: n.delaySec, attackSec: 0.004,
      });
    }

    for (let i = 0; i < recipe.shimmer.notes.length; i += 1) {
      const s = recipe.shimmer.notes[i]!;
      this.engine.playTone({
        bus: 'sfx', waveform: 'sine', startFreq: s.freq, endFreq: s.freq * 1.01,
        gain: s.gain, durationSec: s.durationSec, delaySec: s.delaySec, attackSec: 0.003,
      });
    }

    if (recipe.shimmer.sweepGain > 0) {
      this.engine.playNoise({
        bus: 'sfx', gain: recipe.shimmer.sweepGain, durationSec: recipe.shimmer.sweepDurationSec,
        delaySec: 0.035, filterType: 'bandpass',
        filterFreq: recipe.shimmer.sweepStartFreq, filterEndFreq: recipe.shimmer.sweepEndFreq, filterQ: 2.0,
      });
    }
  }

  playComboAccent(comboCount: number): void {
    const safeCombo = Math.max(1, Math.floor(comboCount));
    const degree = clamp(safeCombo + 2, 2, MAX_COMBO_STEP + 4);
    const root = THEME_ROOT_MIDI[this.scale] + 24;
    const midiA = Math.min(98, getScaleMidi(this.scale, root, degree));
    const midiB = Math.min(103, getScaleMidi(this.scale, root, degree + 2));
    const boost = clamp((safeCombo - 2) * 0.015, 0, 0.06);
    this.engine.playTone({
      bus: 'sfx', waveform: 'sine', startFreq: midiToFreq(midiA), endFreq: midiToFreq(midiA) * 1.012,
      gain: 0.17 + boost, durationSec: 0.19, delaySec: 0.05, attackSec: 0.003,
    });
    if (safeCombo >= 3) {
      this.engine.playTone({
        bus: 'sfx', waveform: 'triangle', startFreq: midiToFreq(midiB), endFreq: midiToFreq(midiB) * 1.015,
        gain: 0.13 + boost, durationSec: 0.22, delaySec: 0.085, attackSec: 0.003,
        filterType: 'lowpass', filterFreq: 4200,
      });
    }
  }

  playCoreBreak(clearedCount = 1, remainingCount = 1): void {
    const r = buildCoreBreakRecipe(this.scale, clearedCount, remainingCount);
    this.engine.playTone({
      bus: 'sfx', waveform: 'sine', startFreq: r.subStartFreq, endFreq: r.subEndFreq,
      gain: r.subGain, durationSec: 0.18, attackSec: 0.003,
    });
    this.engine.playTone({
      bus: 'sfx', waveform: 'triangle', startFreq: midiToFreq(r.baseMidi), endFreq: midiToFreq(r.baseMidi - 1),
      gain: 0.21, durationSec: 0.15, attackSec: 0.003,
    });
    this.engine.playTone({
      bus: 'sfx', waveform: 'sine', startFreq: midiToFreq(r.topMidi),
      gain: r.finishBoost ? 0.21 : 0.18, durationSec: r.finishBoost ? 0.32 : 0.18,
      delaySec: 0.042, attackSec: 0.003,
    });
    for (let i = 0; i < r.crackles.length; i += 1) {
      const c = r.crackles[i]!;
      this.engine.playNoise({
        bus: 'sfx', gain: c.gain, durationSec: c.durationSec, delaySec: c.delaySec,
        filterType: 'bandpass', filterFreq: c.filterFreq, filterEndFreq: c.filterFreq * 0.55, filterQ: 2.6,
      });
    }
  }

  playBombDetonate(destroyedCount = 5): void {
    const r = buildBombRecipe(destroyedCount);
    this.engine.playTone({
      bus: 'sfx', waveform: 'sine', startFreq: r.subStartFreq, endFreq: r.subEndFreq,
      gain: r.subGain, durationSec: r.subDurationSec, attackSec: 0.003,
    });
    this.engine.playTone({
      bus: 'sfx', waveform: 'sawtooth', startFreq: r.bodyStartFreq, endFreq: r.bodyEndFreq,
      gain: r.bodyGain, durationSec: r.bodyDurationSec, delaySec: 0.01, attackSec: 0.003,
      filterType: 'lowpass', filterFreq: 680, filterEndFreq: 115, filterQ: 1.4,
    });
    this.engine.playNoise({
      bus: 'sfx', gain: r.roarGain, durationSec: r.roarDurationSec,
      filterType: 'lowpass', filterFreq: 2300, filterEndFreq: 150, filterQ: 0.9,
    });
    for (let i = 0; i < r.debris.length; i += 1) {
      const d = r.debris[i]!;
      this.engine.playNoise({
        bus: 'sfx', gain: d.gain, durationSec: d.durationSec, delaySec: d.delaySec,
        filterType: 'bandpass', filterFreq: d.filterFreq, filterEndFreq: d.filterFreq * 0.6, filterQ: 2.4,
      });
    }
  }

  playStageClear(stageNumber = 1): void {
    const root = THEME_ROOT_MIDI[this.scale] + 12 + (stageNumber % 4 === 0 ? 2 : 0);
    const fanfare = [0, 2, 4, 7];
    this.engine.playTone({ bus: 'sfx', waveform: 'sine', startFreq: 120, endFreq: 46, gain: 0.24, durationSec: 0.2, attackSec: 0.004 });
    for (let i = 0; i < fanfare.length; i += 1) {
      const freq = midiToFreq(getScaleMidi(this.scale, root, fanfare[i]!));
      const isLast = i === fanfare.length - 1;
      this.engine.playTone({
        bus: 'sfx', waveform: isLast ? 'triangle' : 'sine', startFreq: freq,
        gain: isLast ? 0.25 : 0.19, durationSec: isLast ? 0.42 : 0.16, delaySec: i * 0.072, attackSec: 0.005,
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
        gain: 0.2, durationSec: i === 2 ? 0.28 : 0.12, delaySec: i * 0.046, attackSec: 0.004,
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
        gain: isLast ? 0.21 : 0.16, durationSec: isLast ? 0.42 : 0.16, delaySec: i * 0.105,
        attackSec: 0.008, filterType: 'lowpass', filterFreq: 950,
      });
    }
  }

  playReroll(): void {
    const freqs = [360, 450, 560];
    for (let i = 0; i < freqs.length; i += 1) this.engine.playTone({ bus: 'sfx', waveform: 'triangle', startFreq: freqs[i]!, gain: 0.13, durationSec: 0.055, delaySec: i * 0.03, attackSec: 0.003 });
  }
  playGoldSpawn(): void {
    this.engine.playTone({ bus: 'sfx', waveform: 'sine', startFreq: 1046, gain: 0.12, durationSec: 0.09, attackSec: 0.003 });
    this.engine.playTone({ bus: 'sfx', waveform: 'sine', startFreq: 1397, gain: 0.13, durationSec: 0.15, delaySec: 0.045, attackSec: 0.003 });
  }
  playScoreTick(tier = 1): void {
    const now = this.engine.getCurrentTime();
    if (now - this.lastScoreTickTime < 0.042) return;
    if (now - this.lastScoreTickTime > 0.35) this.scoreTickStep = 0;
    this.lastScoreTickTime = now;
    const freq = midiToFreq(Math.min(104, getScaleMidi(this.scale, THEME_ROOT_MIDI[this.scale] + 24, Math.min(8, this.scoreTickStep++) + Math.max(0, tier - 1))));
    this.engine.playTone({ bus: 'sfx', waveform: tier >= 4 ? 'triangle' : 'sine', startFreq: freq, endFreq: freq * 1.015, gain: 0.08 + Math.min(0.06, tier * 0.012), durationSec: 0.055, attackSec: 0.002 });
  }
  private resetComboTracking(): void { this.trackedCombo = 0; this.movesSinceClear = 0; this.clearPlayedInMove = false; this.scoreTickStep = 0; }
}
