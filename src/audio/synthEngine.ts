import type { ThemeAudioHint } from '../themes/themeRegistry';

export type SynthBus = 'sfx' | 'bgm';
export type SynthWaveform = ThemeAudioHint['waveform'];
export type ScaleKind = ThemeAudioHint['scale'];
export type SynthFilterType = 'lowpass' | 'highpass' | 'bandpass';

export const MASTER_GAIN = 0.9; export const SFX_BUS_GAIN = 0.85; export const BGM_BUS_GAIN = 0.26;
export const BGM_DUCK_FACTOR = 0.45; export const MAX_CONCURRENT_SFX_VOICES = 24;
export const COMPRESSOR_PRESET = Object.freeze({ threshold: -13, knee: 16, ratio: 6, attack: 0.003, release: 0.11 });
const GAIN_EPS = 0.0001; const MIN_RAMP_SEC = 0.003; const MUTE_RAMP_SEC = 0.022; const BG_FADE_SEC = 0.035;
export const SCALE_INTERVALS: Readonly<Record<ScaleKind, readonly number[]>> = {
  pentatonic_minor: [0, 3, 5, 7, 10], phrygian_warm: [0, 1, 4, 5, 7, 8, 10], dorian_aqua: [0, 2, 3, 5, 7, 9, 10],
  lydian_night: [0, 2, 4, 6, 7, 9, 11], chromatic_sci: [0, 2, 3, 6, 7, 10, 11],
};

export interface AudioParamLike {
  value: number;
  setValueAtTime(v: number, t: number): unknown;
  linearRampToValueAtTime(v: number, t: number): unknown;
  exponentialRampToValueAtTime(v: number, t: number): unknown;
  cancelScheduledValues?(t: number): unknown;
}
export interface AudioNodeLike { connect(dest: unknown): unknown; disconnect?(): void; }
export interface GainNodeLike extends AudioNodeLike { readonly gain: AudioParamLike; }
export interface OscillatorNodeLike extends AudioNodeLike {
  type: SynthWaveform; readonly frequency: AudioParamLike; onended: (() => void) | null;
  start(when?: number): void; stop(when?: number): void;
}
export interface BiquadFilterNodeLike extends AudioNodeLike {
  type: SynthFilterType; readonly frequency: AudioParamLike; readonly Q: AudioParamLike;
}
export interface DynamicsCompressorNodeLike extends AudioNodeLike {
  readonly threshold: AudioParamLike; readonly knee: AudioParamLike; readonly ratio: AudioParamLike;
  readonly attack: AudioParamLike; readonly release: AudioParamLike;
}
export interface AudioBufferLike { readonly length: number; getChannelData(ch: number): Float32Array; }
export interface AudioBufferSourceNodeLike extends AudioNodeLike {
  buffer: AudioBufferLike | null; onended: (() => void) | null;
  start(when?: number): void; stop(when?: number): void;
}
export interface AudioContextLike {
  readonly state: string; readonly currentTime: number; readonly sampleRate: number; readonly destination: AudioNodeLike;
  createGain(): GainNodeLike; createOscillator(): OscillatorNodeLike; createBiquadFilter(): BiquadFilterNodeLike;
  createDynamicsCompressor(): DynamicsCompressorNodeLike;
  createBuffer(ch: number, len: number, sr: number): AudioBufferLike; createBufferSource(): AudioBufferSourceNodeLike;
  decodeAudioData?(audioData: ArrayBuffer): Promise<AudioBufferLike>;
  resume(): Promise<void> | void; suspend(): Promise<void> | void; close(): Promise<void> | void;
}
export interface ToneVoiceSpec {
  readonly bus: SynthBus; readonly waveform: SynthWaveform; readonly startFreq: number; readonly endFreq?: number;
  readonly gain: number; readonly durationSec: number; readonly attackSec?: number; readonly delaySec?: number;
  readonly startTime?: number; readonly filterType?: SynthFilterType; readonly filterFreq?: number;
  readonly filterEndFreq?: number; readonly filterQ?: number;
}
export interface NoiseVoiceSpec {
  readonly bus?: SynthBus; readonly gain: number; readonly durationSec: number; readonly attackSec?: number;
  readonly delaySec?: number; readonly startTime?: number; readonly filterType?: SynthFilterType;
  readonly filterFreq?: number; readonly filterEndFreq?: number; readonly filterQ?: number;
}
export interface AudioBusState { readonly sfxMuted: boolean; readonly bgmMuted: boolean; readonly ducked: boolean; readonly backgrounded: boolean; }
export interface SynthEngineOptions {
  readonly sfxMuted?: boolean; readonly bgmMuted?: boolean;
  readonly contextFactory?: () => AudioContextLike | null; readonly autoBindLifecycle?: boolean;
}

export function midiToFreq(midi: number): number { return 440 * Math.pow(2, (midi - 69) / 12); }
export function clampGain(v: number): number { return !Number.isFinite(v) || v <= 0 ? 0 : v >= 1 ? 1 : v; }
export function getScaleMidi(scale: ScaleKind, rootMidi: number, degree: number): number {
  const iv = SCALE_INTERVALS[scale]; const len = iv.length;
  return rootMidi + Math.floor(degree / len) * 12 + iv[((degree % len) + len) % len]!;
}
export function resolveBusGains(s: AudioBusState): { readonly master: number; readonly sfx: number; readonly bgm: number } {
  return { master: s.backgrounded ? 0 : MASTER_GAIN, sfx: s.sfxMuted ? 0 : SFX_BUS_GAIN, bgm: s.bgmMuted ? 0 : BGM_BUS_GAIN * (s.ducked ? BGM_DUCK_FACTOR : 1) };
}

function createBrowserAudioContext(): AudioContextLike | null {
  if (typeof globalThis === 'undefined') return null;
  const host = globalThis as { AudioContext?: new () => unknown; webkitAudioContext?: new () => unknown };
  const Ctor = host.AudioContext ?? host.webkitAudioContext;
  if (!Ctor) return null;
  try { return new Ctor() as AudioContextLike; } catch { return null; }
}

function buildNoiseBuffer(ctx: AudioContextLike): AudioBufferLike | null {
  try {
    const sr = Math.max(8000, Math.min(48000, Math.round(ctx.sampleRate || 22050)));
    const len = Math.floor(sr * 0.5); const buffer = ctx.createBuffer(1, len, sr); const data = buffer.getChannelData(0);
    let state = 0x12345678;
    for (let i = 0; i < len; i += 1) { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; data[i] = (state / 0xffffffff) * 2 - 1; }
    return buffer;
  } catch { return null; }
}

function rampParam(param: AudioParamLike, target: number, now: number, rampSec: number): void {
  param.cancelScheduledValues?.(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(target, now + Math.max(MIN_RAMP_SEC, rampSec));
}

/** 100% Procedural Web Audio Engine: iOS Safari unlock, anti-clip compressor, SFX/BGM buses, background auto-suspend. */
export class SynthEngine {
  private readonly contextFactory: () => AudioContextLike | null;
  private readonly lifecycleAbort = new AbortController();
  private ctx: AudioContextLike | null = null;
  private masterGain: GainNodeLike | null = null;
  private sfxBus: GainNodeLike | null = null;
  private bgmBus: GainNodeLike | null = null;
  private noiseBuffer: AudioBufferLike | null = null;
  private suspendTimer: ReturnType<typeof setTimeout> | null = null;
  private sfxMuted: boolean; private bgmMuted: boolean;
  private ducked = false; private backgrounded = false; private unlocked = false;
  private activeSfxVoices = 0; private destroyed = false;

  constructor(options: SynthEngineOptions = {}) {
    this.sfxMuted = Boolean(options.sfxMuted); this.bgmMuted = Boolean(options.bgmMuted);
    this.contextFactory = options.contextFactory ?? createBrowserAudioContext;
    if (options.autoBindLifecycle ?? true) this.bindLifecycle();
  }

  isSfxMuted(): boolean { return this.sfxMuted; }
  isBgmMuted(): boolean { return this.bgmMuted; }
  isDucked(): boolean { return this.ducked; }
  isBackgrounded(): boolean { return this.backgrounded; }
  getActiveSfxVoices(): number { return this.activeSfxVoices; }
  getCurrentTime(): number { return this.ctx ? this.ctx.currentTime : 0; }
  isReady(): boolean { return !this.destroyed && !this.backgrounded && this.ctx !== null && this.ctx.state === 'running'; }

  setSfxMuted(muted: boolean): void { if (this.sfxMuted !== muted) { this.sfxMuted = muted; this.syncBusGains(MUTE_RAMP_SEC); } }
  setBgmMuted(muted: boolean): void { if (this.bgmMuted !== muted) { this.bgmMuted = muted; this.syncBusGains(MUTE_RAMP_SEC); } }
  setDucked(ducked: boolean): void { if (this.ducked !== ducked) { this.ducked = ducked; this.syncBusGains(0.08); } }

  unlock(): boolean {
    if (this.destroyed) return false;
    if (!this.ctx && !this.initContext()) return false;
    const ctx = this.ctx!; this.unlocked = true;
    if (this.backgrounded) return false;
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
      try { void Promise.resolve(ctx.resume()).catch(() => {}); } catch { /* noop */ }
      try {
        const src = ctx.createBufferSource(); src.buffer = ctx.createBuffer(1, 1, 22050);
        src.connect(ctx.destination); src.start(0);
      } catch { /* noop */ }
    }
    this.syncBusGains(MUTE_RAMP_SEC);
    return ctx.state !== 'closed';
  }

  setBackgrounded(hidden: boolean): void {
    if (this.destroyed || this.backgrounded === hidden) return;
    this.backgrounded = hidden;
    if (this.suspendTimer !== null) { clearTimeout(this.suspendTimer); this.suspendTimer = null; }
    if (!this.ctx) return;
    const ctx = this.ctx;
    if (hidden) {
      this.syncBusGains(BG_FADE_SEC);
      this.suspendTimer = setTimeout(() => {
        this.suspendTimer = null;
        if (this.backgrounded && this.ctx && this.ctx.state === 'running') {
          try { void Promise.resolve(this.ctx.suspend()).catch(() => {}); } catch { /* noop */ }
        }
      }, 45);
      return;
    }
    if (this.unlocked && (ctx.state === 'suspended' || ctx.state === 'interrupted')) {
      try { void Promise.resolve(ctx.resume()).catch(() => {}); } catch { /* noop */ }
    }
    this.syncBusGains(BG_FADE_SEC);
  }

  playTone(spec: ToneVoiceSpec): boolean {
    const dest = this.resolveTargetBus(spec.bus);
    if (!dest || !this.ctx) return false;
    const ctx = this.ctx; const now = ctx.currentTime;
    const start = Math.max(now, spec.startTime ?? now + (spec.delaySec ?? 0));
    const dur = Math.max(0.015, spec.durationSec);
    const attack = Math.min(dur * 0.45, Math.max(MIN_RAMP_SEC, spec.attackSec ?? 0.005));
    const peak = Math.max(GAIN_EPS, clampGain(spec.gain));
    const startFreq = Math.max(24, spec.startFreq);
    const endFreq = spec.endFreq !== undefined ? Math.max(24, spec.endFreq) : startFreq;

    const osc = ctx.createOscillator(); const env = ctx.createGain();
    osc.type = spec.waveform; osc.frequency.setValueAtTime(startFreq, start);
    if (endFreq !== startFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
    env.gain.setValueAtTime(GAIN_EPS, start); env.gain.linearRampToValueAtTime(peak, start + attack);
    env.gain.exponentialRampToValueAtTime(GAIN_EPS, start + dur);

    let filter: BiquadFilterNodeLike | null = null;
    if (spec.filterFreq !== undefined) {
      filter = this.createFilter(ctx, spec.filterType ?? 'lowpass', spec.filterFreq, spec.filterEndFreq, spec.filterQ, start, dur);
      osc.connect(filter); filter.connect(env);
    } else osc.connect(env);
    env.connect(dest);
    this.trackVoiceCleanup(spec.bus, osc, env, filter);
    osc.start(start); osc.stop(start + dur + 0.012);
    return true;
  }

  playNoise(spec: NoiseVoiceSpec): boolean {
    const bus = spec.bus ?? 'sfx'; const dest = this.resolveTargetBus(bus);
    if (!dest || !this.ctx || !this.noiseBuffer) return false;
    const ctx = this.ctx; const now = ctx.currentTime;
    const start = Math.max(now, spec.startTime ?? now + (spec.delaySec ?? 0));
    const dur = Math.max(0.012, Math.min(0.48, spec.durationSec));
    const attack = Math.min(dur * 0.4, Math.max(MIN_RAMP_SEC, spec.attackSec ?? 0.003));
    const peak = Math.max(GAIN_EPS, clampGain(spec.gain));

    const src = ctx.createBufferSource(); src.buffer = this.noiseBuffer; const env = ctx.createGain();
    env.gain.setValueAtTime(GAIN_EPS, start); env.gain.linearRampToValueAtTime(peak, start + attack);
    env.gain.exponentialRampToValueAtTime(GAIN_EPS, start + dur);
    const filter = this.createFilter(ctx, spec.filterType ?? 'bandpass', spec.filterFreq ?? 1200, spec.filterEndFreq, spec.filterQ ?? 1.2, start, dur);
    src.connect(filter); filter.connect(env); env.connect(dest);
    this.trackVoiceCleanup(bus, src, env, filter);
    src.start(start); src.stop(start + dur + 0.012);
    return true;
  }

  async decodeAudio(data: ArrayBuffer): Promise<AudioBufferLike | null> {
    if (this.destroyed || !this.ctx?.decodeAudioData) return null;
    try { return await this.ctx.decodeAudioData(data); } catch { return null; }
  }
  playBuffer(buffer: AudioBufferLike, gain = 0.9, onEnded?: () => void): AudioBufferSourceNodeLike | null {
    const dest = this.resolveTargetBus('sfx'); if (!dest || !this.ctx) return null;
    const src = this.ctx.createBufferSource(); const env = this.ctx.createGain();
    src.buffer = buffer; env.gain.value = clampGain(gain); src.connect(env); env.connect(dest);
    this.activeSfxVoices += 1;
    src.onended = () => { this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1); src.disconnect?.(); env.disconnect?.(); onEnded?.(); };
    src.start(this.ctx.currentTime); return src;
  }
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true; this.lifecycleAbort.abort();
    if (this.suspendTimer !== null) { clearTimeout(this.suspendTimer); this.suspendTimer = null; }
    if (this.ctx) { try { void Promise.resolve(this.ctx.close()).catch(() => {}); } catch { /* noop */ } }
    this.ctx = null; this.masterGain = null; this.sfxBus = null; this.bgmBus = null;
    this.noiseBuffer = null; this.activeSfxVoices = 0;
  }

  private initContext(): boolean {
    const ctx = this.contextFactory();
    if (!ctx) return false;
    const sfxBus = ctx.createGain(); const bgmBus = ctx.createGain();
    const masterGain = ctx.createGain(); const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = COMPRESSOR_PRESET.threshold; comp.knee.value = COMPRESSOR_PRESET.knee;
    comp.ratio.value = COMPRESSOR_PRESET.ratio; comp.attack.value = COMPRESSOR_PRESET.attack; comp.release.value = COMPRESSOR_PRESET.release;
    sfxBus.connect(masterGain); bgmBus.connect(masterGain); masterGain.connect(comp); comp.connect(ctx.destination);
    this.ctx = ctx; this.sfxBus = sfxBus; this.bgmBus = bgmBus; this.masterGain = masterGain;
    this.noiseBuffer = buildNoiseBuffer(ctx);
    const g = resolveBusGains({ sfxMuted: this.sfxMuted, bgmMuted: this.bgmMuted, ducked: this.ducked, backgrounded: this.backgrounded });
    masterGain.gain.value = g.master; sfxBus.gain.value = g.sfx; bgmBus.gain.value = g.bgm;
    return true;
  }

  private resolveTargetBus(bus: SynthBus): GainNodeLike | null {
    if (this.destroyed || this.backgrounded || !this.ctx || this.ctx.state === 'closed') return null;
    if (bus === 'bgm') return !this.bgmMuted && this.ctx.state === 'running' ? this.bgmBus : null;
    if (this.sfxMuted || !this.unlocked || this.activeSfxVoices >= MAX_CONCURRENT_SFX_VOICES) return null;
    return this.sfxBus;
  }

  private createFilter(ctx: AudioContextLike, type: SynthFilterType, startF: number, endF: number | undefined, q: number | undefined, start: number, dur: number): BiquadFilterNodeLike {
    const filter = ctx.createBiquadFilter(); filter.type = type;
    filter.frequency.setValueAtTime(Math.max(40, startF), start);
    if (endF !== undefined && endF !== startF) filter.frequency.exponentialRampToValueAtTime(Math.max(40, endF), start + dur);
    if (q !== undefined) filter.Q.value = q;
    return filter;
  }

  private trackVoiceCleanup(bus: SynthBus, src: OscillatorNodeLike | AudioBufferSourceNodeLike, env: GainNodeLike, filter: BiquadFilterNodeLike | null): void {
    if (bus === 'sfx') this.activeSfxVoices += 1;
    src.onended = () => {
      if (bus === 'sfx') this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
      src.disconnect?.(); filter?.disconnect?.(); env.disconnect?.();
    };
  }

  private syncBusGains(rampSec: number): void {
    if (!this.ctx || !this.masterGain || !this.sfxBus || !this.bgmBus) return;
    const now = this.ctx.currentTime;
    const g = resolveBusGains({ sfxMuted: this.sfxMuted, bgmMuted: this.bgmMuted, ducked: this.ducked, backgrounded: this.backgrounded });
    rampParam(this.masterGain.gain, g.master, now, rampSec);
    rampParam(this.sfxBus.gain, g.sfx, now, rampSec);
    rampParam(this.bgmBus.gain, g.bgm, now, rampSec);
  }

  private bindLifecycle(): void {
    const signal = this.lifecycleAbort.signal;
    if (typeof window !== 'undefined') {
      const onGesture = (): void => { this.unlock(); };
      window.addEventListener('pointerdown', onGesture, { capture: true, passive: true, signal });
      window.addEventListener('touchstart', onGesture, { capture: true, passive: true, signal });
      window.addEventListener('keydown', onGesture, { capture: true, signal });
      window.addEventListener('pagehide', () => this.setBackgrounded(true), { signal });
      window.addEventListener('pageshow', () => this.setBackgrounded(false), { signal });
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => this.setBackgrounded(document.hidden), { signal });
    }
  }
}
