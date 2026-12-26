import { describe, expect, it, vi } from 'vitest';
import { BgmController, BGM_PROFILES, getBgmStepDurationSec, resolveBgmStepNotes } from '../src/audio/bgm';
import {
  buildBombRecipe, buildClearNotes, buildClearOverdriveRecipe, buildCoreBreakRecipe,
  buildPlaceSoundRecipe, SfxController,
} from '../src/audio/sfx';
import {
  BGM_BUS_GAIN, BGM_DUCK_FACTOR, COMPRESSOR_PRESET, MASTER_GAIN, MAX_CONCURRENT_SFX_VOICES,
  resolveBusGains, SFX_BUS_GAIN, SynthEngine,
  type AudioBufferLike, type AudioBufferSourceNodeLike, type AudioContextLike, type AudioParamLike,
  type BiquadFilterNodeLike, type DynamicsCompressorNodeLike, type GainNodeLike,
  type OscillatorNodeLike, type SynthFilterType, type SynthWaveform,
} from '../src/audio/synthEngine';
import { RunController } from '../src/core/runController';
import { createDomainEventBus } from '../src/shared/eventBus';
import { THEME_IDS, THEME_REGISTRY } from '../src/themes/themeRegistry';

interface RecordedOsc { type: SynthWaveform; startFreq: number; endFreq: number; startedAt: number; stoppedAt: number; finish: () => void; }
interface FakeAudioRig {
  ctx: AudioContextLike;
  readonly oscillators: RecordedOsc[];
  readonly bufferSources: Array<{ length: number; startedAt: number; finish: () => void }>;
  readonly compressors: DynamicsCompressorNodeLike[];
  state: string; currentTime: number; resumeCalls: number; suspendCalls: number; closeCalls: number;
}

function makeParam(initial = 0): AudioParamLike & { lastExpTarget: number } {
  const p = {
    value: initial, lastExpTarget: initial,
    setValueAtTime(v: number): void { p.value = v; },
    linearRampToValueAtTime(v: number): void { p.value = v; },
    exponentialRampToValueAtTime(v: number): void { p.value = v; p.lastExpTarget = v; },
    cancelScheduledValues(): void { /* noop */ },
  };
  return p;
}

function createFakeAudioRig(initialState = 'suspended'): FakeAudioRig {
  const rig: FakeAudioRig = {
    state: initialState, currentTime: 0, resumeCalls: 0, suspendCalls: 0, closeCalls: 0,
    oscillators: [], bufferSources: [], compressors: [], ctx: null as unknown as AudioContextLike,
  };
  rig.ctx = {
    get state() { return rig.state; },
    get currentTime() { return rig.currentTime; },
    sampleRate: 22050, destination: { connect: () => {} },
    createGain: (): GainNodeLike => ({ gain: makeParam(1), connect: () => {}, disconnect: () => {} }),
    createOscillator(): OscillatorNodeLike {
      const freq = makeParam(440);
      const rec: RecordedOsc = { type: 'sine', startFreq: 440, endFreq: 440, startedAt: 0, stoppedAt: 0, finish: () => {} };
      const osc: OscillatorNodeLike = {
        type: 'sine', frequency: freq, onended: null, connect: () => {}, disconnect: () => {},
        start(when = 0): void { rec.type = osc.type; rec.startFreq = freq.value; rec.startedAt = when; rig.oscillators.push(rec); },
        stop(when = 0): void { rec.stoppedAt = when; rec.endFreq = freq.value; rec.finish = () => { osc.onended?.(); }; },
      };
      return osc;
    },
    createBiquadFilter: (): BiquadFilterNodeLike => ({
      type: 'lowpass' as SynthFilterType, frequency: makeParam(1000), Q: makeParam(1), connect: () => {}, disconnect: () => {},
    }),
    createDynamicsCompressor(): DynamicsCompressorNodeLike {
      const c: DynamicsCompressorNodeLike = {
        threshold: makeParam(0), knee: makeParam(0), ratio: makeParam(1), attack: makeParam(0), release: makeParam(0),
        connect: () => {}, disconnect: () => {},
      };
      rig.compressors.push(c); return c;
    },
    createBuffer(_ch: number, length: number): AudioBufferLike {
      const data = new Float32Array(length); return { length, getChannelData: () => data };
    },
    createBufferSource(): AudioBufferSourceNodeLike {
      const src: AudioBufferSourceNodeLike = {
        buffer: null, onended: null, connect: () => {}, disconnect: () => {},
        start(when = 0): void { rig.bufferSources.push({ length: src.buffer?.length ?? 0, startedAt: when, finish: () => { src.onended?.(); } }); },
        stop(): void { /* noop */ },
      };
      return src;
    },
    resume(): void { rig.resumeCalls += 1; rig.state = 'running'; },
    suspend(): void { rig.suspendCalls += 1; rig.state = 'suspended'; },
    close(): void { rig.closeCalls += 1; rig.state = 'closed'; },
  };
  return rig;
}

describe('M4.3 Procedural Web Audio Engine, SFX & BGM', () => {
  it('unlocks Safari iOS suspended/interrupted audio, applies anti-clip compressor, and suspends on background', () => {
    vi.useFakeTimers();
    const rig = createFakeAudioRig('interrupted');
    const engine = new SynthEngine({ contextFactory: () => rig.ctx, autoBindLifecycle: false });

    expect(engine.isReady()).toBe(false);
    expect(engine.unlock()).toBe(true);
    expect(rig.resumeCalls).toBe(1);
    expect(engine.isReady()).toBe(true);
    expect(rig.bufferSources.some((b) => b.length === 1)).toBe(true);
    expect(rig.compressors).toHaveLength(1);
    expect(rig.compressors[0]!.threshold.value).toBe(COMPRESSOR_PRESET.threshold);
    expect(rig.compressors[0]!.ratio.value).toBe(COMPRESSOR_PRESET.ratio);

    engine.setBackgrounded(true);
    expect(engine.isReady()).toBe(false);
    vi.advanceTimersByTime(60);
    expect(rig.suspendCalls).toBe(1);

    engine.setBackgrounded(false);
    expect(rig.resumeCalls).toBe(2);
    expect(engine.isReady()).toBe(true);
    engine.destroy();
    expect(rig.closeCalls).toBe(1);
    vi.useRealTimers();
  });

  it('controls SFX and BGM mute independently, supports BGM ducking, and enforces SFX polyphony cap', () => {
    expect(resolveBusGains({ sfxMuted: false, bgmMuted: false, ducked: false, backgrounded: false })).toEqual({
      master: MASTER_GAIN, sfx: SFX_BUS_GAIN, bgm: BGM_BUS_GAIN,
    });
    expect(resolveBusGains({ sfxMuted: true, bgmMuted: false, ducked: true, backgrounded: false })).toEqual({
      master: MASTER_GAIN, sfx: 0, bgm: BGM_BUS_GAIN * BGM_DUCK_FACTOR,
    });
    expect(resolveBusGains({ sfxMuted: false, bgmMuted: false, ducked: false, backgrounded: true }).master).toBe(0);

    const rig = createFakeAudioRig('suspended');
    const engine = new SynthEngine({ contextFactory: () => rig.ctx, autoBindLifecycle: false });
    engine.unlock();

    engine.setSfxMuted(true);
    expect(engine.playTone({ bus: 'sfx', waveform: 'sine', startFreq: 440, gain: 0.2, durationSec: 0.1 })).toBe(false);
    expect(engine.playTone({ bus: 'bgm', waveform: 'triangle', startFreq: 220, gain: 0.2, durationSec: 0.2 })).toBe(true);

    engine.setSfxMuted(false); engine.setBgmMuted(true);
    expect(engine.playTone({ bus: 'bgm', waveform: 'triangle', startFreq: 220, gain: 0.2, durationSec: 0.2 })).toBe(false);

    for (let i = 0; i < MAX_CONCURRENT_SFX_VOICES + 4; i += 1) {
      engine.playTone({ bus: 'sfx', waveform: 'sine', startFreq: 300 + i * 10, gain: 0.1, durationSec: 0.1 });
    }
    expect(engine.getActiveSfxVoices()).toBe(MAX_CONCURRENT_SFX_VOICES);
    rig.oscillators[rig.oscillators.length - 1]!.finish();
    expect(engine.getActiveSfxVoices()).toBe(MAX_CONCURRENT_SFX_VOICES - 1);
    engine.destroy();
  });

  it('scales placement bass depth monotonically with piece weight (1 cell light -> 3x3 heavy)', () => {
    const tiny = buildPlaceSoundRecipe(1);
    const medium = buildPlaceSoundRecipe(4);
    const heavy = buildPlaceSoundRecipe(9);
    expect(tiny.startFreq).toBeGreaterThan(medium.startFreq);
    expect(medium.startFreq).toBeGreaterThan(heavy.startFreq);
    expect(tiny.endFreq).toBeGreaterThan(heavy.endFreq);
    expect(heavy.durationSec).toBeGreaterThan(tiny.durationSec);
    expect(heavy.gain).toBeGreaterThan(tiny.gain);
    expect(tiny.subGain).toBe(0);
    expect(heavy.subGain).toBeGreaterThan(medium.subGain);
    expect(tiny.snapGain).toBeGreaterThan(0);
  });

  it('scales clear sub-punch, multi-layer harmony & shimmer across Double/Triple/Quad/All Clear and Bomb/Core crackles', () => {
    const single = buildClearOverdriveRecipe('pentatonic_minor', 1, 1, false);
    const dbl = buildClearOverdriveRecipe('pentatonic_minor', 1, 2, false);
    const triple = buildClearOverdriveRecipe('pentatonic_minor', 1, 3, false);
    const quad = buildClearOverdriveRecipe('pentatonic_minor', 1, 4, false);
    const allClear = buildClearOverdriveRecipe('pentatonic_minor', 5, 4, true);

    expect(allClear.subPunch.gain).toBeGreaterThan(single.subPunch.gain);
    expect(allClear.subPunch.endFreq).toBeLessThan(single.subPunch.endFreq);
    expect(dbl.harmony.length).toBeGreaterThan(single.harmony.length);
    expect(triple.harmony.length).toBeGreaterThan(dbl.harmony.length);
    expect(quad.harmony.length).toBeGreaterThan(triple.harmony.length);
    expect(single.shimmer.notes).toHaveLength(0);
    expect(dbl.shimmer.notes.length).toBeGreaterThanOrEqual(2);
    expect(triple.shimmer.notes.length).toBeGreaterThan(dbl.shimmer.notes.length);
    expect(allClear.shimmer.notes.length).toBeGreaterThanOrEqual(5);
    expect(allClear.shimmer.sweepGain).toBeGreaterThan(dbl.shimmer.sweepGain);

    const bomb = buildBombRecipe(9);
    expect(bomb.subEndFreq).toBeLessThan(35);
    expect(bomb.debris.length).toBeGreaterThanOrEqual(4);
    const coreLast = buildCoreBreakRecipe('lydian_night', 2, 0);
    expect(coreLast.subGain).toBeGreaterThan(0.25);
    expect(coreLast.finishBoost).toBe(true);
    expect(coreLast.crackles.length).toBeGreaterThanOrEqual(3);
  });

  it('climbs Balatro combo clear pitch monotonically and expands chords for multi-line & All Clear', () => {
    const c1 = buildClearNotes('pentatonic_minor', 1, 1, false);
    const c2 = buildClearNotes('pentatonic_minor', 2, 1, false);
    const c4 = buildClearNotes('pentatonic_minor', 4, 1, false);
    const c8 = buildClearNotes('pentatonic_minor', 8, 1, false);
    const c20 = buildClearNotes('pentatonic_minor', 20, 4, true);
    expect(c1[0]!.freq).toBeLessThan(c2[0]!.freq);
    expect(c2[0]!.freq).toBeLessThan(c4[0]!.freq);
    expect(c4[0]!.freq).toBeLessThan(c8[0]!.freq);
    expect(c20[c20.length - 1]!.midi).toBeLessThanOrEqual(96);

    expect(buildClearNotes('dorian_aqua', 1, 1, false)).toHaveLength(2);
    expect(buildClearNotes('dorian_aqua', 1, 2, false)).toHaveLength(3);
    expect(buildClearNotes('dorian_aqua', 1, 3, false)).toHaveLength(4);
    expect(buildClearNotes('dorian_aqua', 1, 4, false)).toHaveLength(5);
    expect(buildClearNotes('dorian_aqua', 1, 1, true)).toHaveLength(5);
  });

  it('maps all 5 CRT themes to distinct BGM profiles, schedules smoothly, and pauses when muted', () => {
    for (const themeId of THEME_IDS) {
      const profile = BGM_PROFILES[themeId];
      expect(profile.scale).toBe(THEME_REGISTRY[themeId].audio.scale);
      expect(profile.waveform).toBe(THEME_REGISTRY[themeId].audio.waveform);
      expect(profile.bassPattern).toHaveLength(16);
      expect(profile.leadPattern).toHaveLength(16);
      expect(profile.chordPattern).toHaveLength(16);
      expect(profile.kickPattern).toHaveLength(16);
      expect(profile.hatPattern).toHaveLength(16);
      expect(profile.kickPattern.some((v) => v > 0)).toBe(true);
      expect(profile.hatPattern.some((v) => v > 0)).toBe(true);
      expect(getBgmStepDurationSec(profile.bpm)).toBeGreaterThan(0.2);
      const step0 = resolveBgmStepNotes(themeId, 0);
      expect(step0.bassMidi).not.toBeNull();
      expect(step0.chordMidis.length).toBe(2);
      expect(step0.kickGain).toBeGreaterThan(0);
    }
    expect(BGM_BUS_GAIN).toBeLessThan(SFX_BUS_GAIN * 0.4);

    const rig = createFakeAudioRig('suspended');
    const engine = new SynthEngine({ contextFactory: () => rig.ctx, autoBindLifecycle: false });
    const bgm = new BgmController(engine, 'DEEP_SPACE');
    expect(bgm.update()).toBe(0);
    engine.unlock();
    expect(bgm.update()).toBeGreaterThan(0);

    bgm.setTheme('ALIEN_PLANET');
    const before = rig.oscillators.length;
    rig.currentTime += 0.6;
    expect(bgm.update()).toBeGreaterThan(0);
    expect(rig.oscillators.slice(before).map((o) => o.type)).toContain('square');

    engine.setBgmMuted(true);
    rig.currentTime += 1.0;
    expect(bgm.update()).toBe(0);
    bgm.destroy(); engine.destroy();
  });

  it('reacts cleanly to EventBus + RunController domain events across the full gameplay loop', () => {
    const rig = createFakeAudioRig('suspended');
    const engine = new SynthEngine({ contextFactory: () => rig.ctx, autoBindLifecycle: false });
    engine.unlock();
    const sfx = new SfxController(engine, 'SOLAR_DESERT');
    const bus = createDomainEventBus();
    const unbind = sfx.bindEvents(bus);
    const run = new RunController({ seed: 20261225, eventBus: bus });

    const beforePlace = rig.oscillators.length;
    let placed = false;
    for (let s = 0; s < 3 && !placed; s += 1) {
      for (let r = 0; r < 8 && !placed; r += 1) {
        for (let c = 0; c < 8 && !placed; c += 1) { if (run.placePiece(s, r, c).ok) placed = true; }
      }
    }
    expect(placed).toBe(true);
    expect(rig.oscillators.length).toBeGreaterThan(beforePlace);

    const expectSound = (fn: () => void): void => {
      for (const o of rig.oscillators) o.finish();
      const prev = rig.oscillators.length + rig.bufferSources.length;
      fn();
      expect(rig.oscillators.length + rig.bufferSources.length).toBeGreaterThan(prev);
    };

    expectSound(() => sfx.playPickup(2));
    expectSound(() => sfx.playInvalid());
    expectSound(() => bus.emit('LINES_CLEARED', { rows: [0], cols: [], clearedCells: [], linesCleared: 2, clearedCoreCount: 0, clearedGoldCount: 0, isAllClear: false }));
    expectSound(() => bus.emit('COMBO_HIT', { comboCount: 3, multiplier: 2, pointsAwarded: 600 }));
    expectSound(() => bus.emit('CORE_BROKEN', { clearedCount: 1, remainingCount: 0 }));
    expectSound(() => bus.emit('BOMB_DETONATED', { centerRow: 3, centerCol: 3, destroyedCells: [{ row: 3, col: 3 }], clearedCoreCount: 0, clearedGoldCount: 0, bonusPoints: 50, remainingCharges: 0 }));
    expectSound(() => bus.emit('STAGE_CLEARED', { stageNumber: 1, stageScore: 500, stageBonus: 250, runScore: 750 }));
    expectSound(() => bus.emit('BUFF_ACQUIRED', { buffId: 'COMBO_AMPLIFIER', level: 2, viaDebug: false }));
    expectSound(() => bus.emit('RUN_FAILED', { stageNumber: 1, runScore: 750, reason: 'NO_VALID_MOVES' }));

    unbind(); engine.destroy();
  });
});
