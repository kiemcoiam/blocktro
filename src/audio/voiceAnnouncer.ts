import { evaluateSmartMovePraise, type PraiseCallout, type VoicePraiseKey } from '../render/scoreFxModel';
import type { EventBus, Unsubscribe } from '../shared/eventBus';
import { DEFAULT_LANGUAGE, type Language } from '../shared/i18n';
import type { DomainEventMap } from '../shared/types';
import type { AudioBufferLike, AudioBufferSourceNodeLike, SynthEngine } from './synthEngine';

export const ALL_VOICE_KEYS: readonly VoicePraiseKey[] = Object.freeze([
  'nice',
  'awesome',
  'brilliant',
  'combo',
  'unstoppable',
  'godlike',
  'perfection',
  'stage_clear',
]);

const VOICE_FALLBACK_SPEECH: Readonly<Record<Language, Readonly<Record<VoicePraiseKey, string>>>> = Object.freeze({
  en: Object.freeze({
    nice: 'Ooh, nice move!',
    awesome: 'Whoa! Awesome clear!',
    brilliant: 'Oh! Brilliant move!',
    combo: 'Whoa! Sweet combo!',
    unstoppable: 'Unbelievable! Unstoppable!',
    godlike: 'Oh my gosh! Incredible!',
    perfection: 'Whoa! Pure perfection!',
    stage_clear: 'Yes! Stage clear!',
  }),
  vi: Object.freeze({
    nice: 'Ồ! Hay quá!',
    awesome: 'Ôi trời ơi! Quá xuất sắc!',
    brilliant: 'Woa! Nước đi quá thông minh!',
    combo: 'Woa! Combo quá đẹp!',
    unstoppable: 'Đỉnh thật sự! Không thể cản phá!',
    godlike: 'Trời ơi! Quá đỉnh cao!',
    perfection: 'Woa! Hoàn hảo tuyệt đối!',
    stage_clear: 'Tuyệt vời! Qua màn quá đỉnh!',
  }),
});

const VOICE_COOLDOWN_MS = 4500;
const STAGE_CLEAR_MIN_GAP_MS = 1600;

export interface VoiceAnnouncerOptions {
  readonly engine: SynthEngine;
  readonly language?: Language;
  readonly muted?: boolean;
  readonly baseUrl?: string;
  readonly deferStageClearVoice?: boolean;
  readonly nowFn?: () => number;
}

/**
 * Bilingual EN/VI AI Human Voice Announcer:
 * - Pre-decodes studio AI voice MP3 clips (`public/audio/voice/{en,vi}/{key}.mp3`) into Web Audio buffers
 *   for 0ms offline playback on both PC and iPhone Safari/Capacitor.
 * - Falls back gracefully to Web Speech API if a clip is unavailable, and no-ops cleanly in Node/Vitest.
 */
export class VoiceAnnouncer {
  private readonly engine: SynthEngine;
  private readonly baseUrl: string;
  private readonly deferStageClearVoice: boolean;
  private readonly nowFn: () => number;
  private readonly bufferCache = new Map<string, AudioBufferLike | null>();
  private readonly inflightLoads = new Map<string, Promise<AudioBufferLike | null>>();

  private language: Language;
  private muted: boolean;
  private isSpeaking = false;
  private lastPlayedMs = -10_000;
  private activeSource: AudioBufferSourceNodeLike | null = null;
  private duckRestoreTimer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;

  constructor(options: VoiceAnnouncerOptions) {
    this.engine = options.engine;
    this.language = options.language ?? DEFAULT_LANGUAGE;
    this.muted = Boolean(options.muted);
    this.deferStageClearVoice = Boolean(options.deferStageClearVoice);
    const rawBase = options.baseUrl ?? (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL ? import.meta.env.BASE_URL : '/');
    this.baseUrl = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
    this.nowFn = options.nowFn ?? (() => Date.now());
  }

  isMuted(): boolean { return this.muted; }
  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.stopActive();
  }

  setLanguage(language: Language): void {
    if (this.language === language) return;
    this.language = language;
    if (!this.muted) this.preloadLanguage(language);
  }

  /** Lazily pre-decodes all 8 voice clips for the active language after audio unlock. */
  preloadLanguage(language: Language = this.language): void {
    if (this.destroyed || typeof fetch !== 'function') return;
    for (let i = 0; i < ALL_VOICE_KEYS.length; i += 1) {
      void this.loadClip(language, ALL_VOICE_KEYS[i]!);
    }
  }

  bindEvents(eventBus: EventBus<DomainEventMap>): Unsubscribe {
    return eventBus.on('SCORE_GAINED', (payload) => {
      if (this.deferStageClearVoice && payload.source === 'STAGE_BONUS') return;
      const praise = evaluateSmartMovePraise(payload, this.language);
      if (praise) this.announcePraise(praise);
    });
  }

  /** Plays Stage Clear voice cleanly at Beat 2 of choreography, never cutting off an active voice. */
  announceStageClear(): boolean {
    return this.announcePraise({ key: 'stage_clear', text: '', tone: 'gold', scale: 1.18, priority: 95 });
  }

  /** Strict non-overlapping gate: never cuts off active speech and prevents consecutive back-to-back praises. */
  announcePraise(praise: PraiseCallout): boolean {
    if (this.destroyed || this.muted || this.engine.isSfxMuted() || this.isSpeaking) return false;
    const now = this.nowFn();
    const elapsed = now - this.lastPlayedMs;
    const minGap = praise.key === 'stage_clear' ? STAGE_CLEAR_MIN_GAP_MS : VOICE_COOLDOWN_MS;
    if (elapsed < minGap) return false;

    this.lastPlayedMs = now;
    this.playKey(praise.key, this.language);
    return true;
  }

  stopActive(): void {
    this.isSpeaking = false;
    if (this.activeSource) {
      try { this.activeSource.stop(); } catch { /* noop */ }
      this.activeSource = null;
    }
    if (this.duckRestoreTimer !== null) {
      clearTimeout(this.duckRestoreTimer);
      this.duckRestoreTimer = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch { /* noop */ }
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.stopActive();
    this.bufferCache.clear();
    this.inflightLoads.clear();
  }

  private playKey(key: VoicePraiseKey, lang: Language): void {
    const cacheKey = `${lang}:${key}`;
    const cached = this.bufferCache.get(cacheKey);
    if (cached) {
      this.playDecodedBuffer(cached);
      return;
    }
    if (cached === null) {
      this.speakFallback(key, lang);
      return;
    }
    void this.loadClip(lang, key).then((buf) => {
      if (this.destroyed || this.muted) return;
      if (buf) this.playDecodedBuffer(buf);
      else this.speakFallback(key, lang);
    });
  }

  private playDecodedBuffer(buffer: AudioBufferLike): void {
    this.stopActive();
    this.isSpeaking = true;
    const wasDucked = this.engine.isDucked();
    if (!wasDucked) this.engine.setDucked(true);
    const finishSpeech = (): void => {
      this.isSpeaking = false;
      this.lastPlayedMs = this.nowFn();
      if (this.duckRestoreTimer !== null) { clearTimeout(this.duckRestoreTimer); this.duckRestoreTimer = null; }
      if (!wasDucked) this.engine.setDucked(false);
    };
    const src = this.engine.playBuffer(buffer, 0.96, () => {
      if (this.activeSource === src) this.activeSource = null;
      finishSpeech();
    });
    if (!src) {
      finishSpeech();
      return;
    }
    this.activeSource = src;
    this.duckRestoreTimer = setTimeout(finishSpeech, 1900);
  }

  private async loadClip(lang: Language, key: VoicePraiseKey): Promise<AudioBufferLike | null> {
    const cacheKey = `${lang}:${key}`;
    if (this.bufferCache.has(cacheKey)) return this.bufferCache.get(cacheKey) ?? null;
    const existing = this.inflightLoads.get(cacheKey);
    if (existing) return existing;
    if (typeof fetch !== 'function') return null;

    const promise = (async () => {
      try {
        const res = await fetch(`${this.baseUrl}audio/voice/${lang}/${key}.mp3`);
        if (!res.ok) { this.bufferCache.set(cacheKey, null); return null; }
        const buf = await this.engine.decodeAudio(await res.arrayBuffer());
        this.bufferCache.set(cacheKey, buf);
        return buf;
      } catch {
        this.bufferCache.set(cacheKey, null);
        return null;
      } finally {
        this.inflightLoads.delete(cacheKey);
      }
    })();
    this.inflightLoads.set(cacheKey, promise);
    return promise;
  }

  private speakFallback(key: VoicePraiseKey, lang: Language): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(VOICE_FALLBACK_SPEECH[lang][key]);
      utter.lang = lang === 'vi' ? 'vi-VN' : 'en-US';
      utter.rate = lang === 'vi' ? 1.12 : 1.08;
      utter.pitch = 1.08;
      utter.volume = 0.9;
      window.speechSynthesis.speak(utter);
    } catch { /* noop */ }
  }
}
