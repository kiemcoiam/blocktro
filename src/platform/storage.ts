import { DEFAULT_LANGUAGE, isLanguage, type Language } from '../shared/i18n';
import type { DifficultyMode } from '../shared/types';
import { DEFAULT_THEME_MODE, isThemeMode, type ThemeMode } from '../themes/themeRegistry';

export const BLOCKTRO_STORAGE_KEY = 'blocktro:v1:state';
export const STORAGE_SCHEMA_VERSION = 1;

export interface AppSettings {
  readonly crtEnabled: boolean;
  readonly sfxMuted: boolean;
  readonly bgmMuted: boolean;
  readonly voiceMuted: boolean;
  readonly language: Language;
  readonly difficulty: DifficultyMode;
  readonly themeMode: ThemeMode;
}

export interface ModeRecord {
  readonly bestScore: number;
  readonly bestStage: number;
}

export type DifficultyRecords = Readonly<Record<DifficultyMode, ModeRecord>>;

export interface PersistedState {
  readonly version: typeof STORAGE_SCHEMA_VERSION;
  readonly bestScore: number;
  readonly bestStage: number;
  readonly records: DifficultyRecords;
  readonly settings: AppSettings;
}

export interface StorageAdapter {
  getItem(key: string): Promise<string | null> | string | null;
  setItem(key: string, value: string): Promise<void> | void;
  removeItem(key: string): Promise<void> | void;
}

/** Matches `@capacitor/preferences` plugin contract without requiring a static npm import before M5.1. */
export interface CapacitorPreferencesPlugin {
  get(options: { readonly key: string }): Promise<{ readonly value: string | null }>;
  set(options: { readonly key: string; readonly value: string }): Promise<void>;
  remove(options: { readonly key: string }): Promise<void>;
}

export interface WebStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface RecordScoreResult {
  readonly bestScore: number;
  readonly isNewBest: boolean;
}

export interface RecordProgressResult {
  readonly bestScore: number;
  readonly bestStage: number;
  readonly isNewBestScore: boolean;
  readonly isNewBestStage: boolean;
}

export interface StorageService {
  load(): Promise<PersistedState>;
  getState(): PersistedState;
  getBestScore(mode?: DifficultyMode): number;
  getBestStage(mode?: DifficultyMode): number;
  getModeRecord(mode: DifficultyMode): ModeRecord;
  getSettings(): AppSettings;
  recordRunScore(score: number, mode?: DifficultyMode): RecordScoreResult;
  recordRunProgress(score: number, stageReached: number, mode?: DifficultyMode): RecordProgressResult;
  updateSettings(patch: Partial<AppSettings>): AppSettings;
  resetAll(): Promise<void>;
  flush(): Promise<void>;
}

const isDifficulty = (v: unknown): v is DifficultyMode => v === 'NORMAL' || v === 'HARD';
const EMPTY_RECORD: ModeRecord = Object.freeze({ bestScore: 0, bestStage: 0 });
const makeDefaultRecords = (): DifficultyRecords => ({ NORMAL: { ...EMPTY_RECORD }, HARD: { ...EMPTY_RECORD } });

export const DEFAULT_SETTINGS: AppSettings = Object.freeze({
  crtEnabled: true,
  sfxMuted: false,
  bgmMuted: false,
  voiceMuted: false,
  language: DEFAULT_LANGUAGE,
  difficulty: 'NORMAL',
  themeMode: DEFAULT_THEME_MODE,
});

export const DEFAULT_PERSISTED_STATE: PersistedState = Object.freeze({
  version: STORAGE_SCHEMA_VERSION,
  bestScore: 0,
  bestStage: 0,
  records: Object.freeze({ NORMAL: EMPTY_RECORD, HARD: EMPTY_RECORD }),
  settings: DEFAULT_SETTINGS,
});

export function sanitizeBestScore(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function sanitizeBestStage(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function sanitizeSettings(raw: unknown, fallback: AppSettings = DEFAULT_SETTINGS): AppSettings {
  if (typeof raw !== 'object' || raw === null) return { ...fallback };
  const obj = raw as Record<string, unknown>;
  return {
    crtEnabled: typeof obj.crtEnabled === 'boolean' ? obj.crtEnabled : fallback.crtEnabled,
    sfxMuted: typeof obj.sfxMuted === 'boolean' ? obj.sfxMuted : fallback.sfxMuted,
    bgmMuted: typeof obj.bgmMuted === 'boolean' ? obj.bgmMuted : fallback.bgmMuted,
    voiceMuted: typeof obj.voiceMuted === 'boolean' ? obj.voiceMuted : fallback.voiceMuted,
    language: isLanguage(obj.language) ? obj.language : fallback.language,
    difficulty: isDifficulty(obj.difficulty) ? obj.difficulty : fallback.difficulty,
    themeMode: isThemeMode(obj.themeMode) ? obj.themeMode : fallback.themeMode,
  };
}

function sanitizeModeRecord(raw: unknown, fallbackScore = 0, fallbackStage = 0): ModeRecord {
  if (typeof raw !== 'object' || raw === null) {
    return { bestScore: sanitizeBestScore(fallbackScore), bestStage: sanitizeBestStage(fallbackStage) };
  }
  const obj = raw as Record<string, unknown>;
  return {
    bestScore: Math.max(sanitizeBestScore(obj.bestScore), sanitizeBestScore(fallbackScore)),
    bestStage: Math.max(sanitizeBestStage(obj.bestStage), sanitizeBestStage(fallbackStage)),
  };
}

function defaultState(): PersistedState {
  return { version: STORAGE_SCHEMA_VERSION, bestScore: 0, bestStage: 0, records: makeDefaultRecords(), settings: { ...DEFAULT_SETTINGS } };
}

export function parsePersistedState(rawJson: string | null | undefined): PersistedState {
  if (typeof rawJson !== 'string' || rawJson.trim().length === 0) return defaultState();
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (typeof parsed !== 'object' || parsed === null) return defaultState();
    const r = parsed as Record<string, unknown>;
    const legacyBest = sanitizeBestScore(r.bestScore);
    const legacyStage = sanitizeBestStage(r.bestStage);
    const rawRec = typeof r.records === 'object' && r.records !== null ? (r.records as Record<string, unknown>) : null;
    const normal = sanitizeModeRecord(rawRec?.NORMAL, legacyBest, legacyStage);
    const hard = sanitizeModeRecord(rawRec?.HARD, 0, 0);
    return {
      version: STORAGE_SCHEMA_VERSION,
      bestScore: normal.bestScore,
      bestStage: normal.bestStage,
      records: { NORMAL: normal, HARD: hard },
      settings: sanitizeSettings(r.settings),
    };
  } catch {
    return defaultState();
  }
}

export function serializePersistedState(state: PersistedState): string {
  const normal = sanitizeModeRecord(state.records?.NORMAL, state.bestScore, state.bestStage);
  const hard = sanitizeModeRecord(state.records?.HARD, 0, 0);
  return JSON.stringify({
    version: STORAGE_SCHEMA_VERSION,
    bestScore: normal.bestScore,
    bestStage: normal.bestStage,
    records: { NORMAL: normal, HARD: hard },
    settings: sanitizeSettings(state.settings),
  });
}

export function createCapacitorPreferencesAdapter(plugin: CapacitorPreferencesPlugin): StorageAdapter {
  return {
    async getItem(key: string): Promise<string | null> {
      const result = await plugin.get({ key });
      return typeof result?.value === 'string' ? result.value : null;
    },
    async setItem(key: string, value: string): Promise<void> { await plugin.set({ key, value }); },
    async removeItem(key: string): Promise<void> { await plugin.remove({ key }); },
  };
}

export function createMemoryStorageAdapter(initial?: Readonly<Record<string, string>>): StorageAdapter {
  const map = new Map<string, string>(initial ? Object.entries(initial) : undefined);
  return {
    getItem: (key: string): string | null => map.get(key) ?? null,
    setItem: (key: string, value: string): void => { map.set(key, value); },
    removeItem: (key: string): void => { map.delete(key); },
  };
}

export function createLocalStorageAdapter(storage?: WebStorageLike | null): StorageAdapter {
  const target = storage ?? (typeof globalThis !== 'undefined' && 'localStorage' in globalThis ? globalThis.localStorage : null);
  const fallback = createMemoryStorageAdapter();
  if (!target) return fallback;
  return {
    getItem(key: string): string | null { try { return target.getItem(key); } catch { return fallback.getItem(key) as string | null; } },
    setItem(key: string, value: string): void { try { target.setItem(key, value); } catch { fallback.setItem(key, value); } },
    removeItem(key: string): void { try { target.removeItem(key); } catch { fallback.removeItem(key); } },
  };
}

function detectCapacitorPreferences(): CapacitorPreferencesPlugin | null {
  if (typeof globalThis === 'undefined') return null;
  const prefs = (globalThis as { Capacitor?: { Plugins?: { Preferences?: unknown } } }).Capacitor?.Plugins?.Preferences;
  if (
    typeof prefs === 'object' && prefs !== null &&
    typeof (prefs as CapacitorPreferencesPlugin).get === 'function' &&
    typeof (prefs as CapacitorPreferencesPlugin).set === 'function' &&
    typeof (prefs as CapacitorPreferencesPlugin).remove === 'function'
  ) return prefs as CapacitorPreferencesPlugin;
  return null;
}

export function resolveDefaultStorageAdapter(): StorageAdapter {
  const nativePrefs = detectCapacitorPreferences();
  return nativePrefs ? createCapacitorPreferencesAdapter(nativePrefs) : createLocalStorageAdapter();
}

export function createStorageService(
  adapter: StorageAdapter = resolveDefaultStorageAdapter(),
  storageKey: string = BLOCKTRO_STORAGE_KEY,
): StorageService {
  let state: PersistedState = defaultState();
  let pendingWrite: Promise<void> = Promise.resolve();

  const enqueuePersist = (snapshot: PersistedState): void => {
    const serialized = serializePersistedState(snapshot);
    pendingWrite = pendingWrite.then(async () => {
      try { await adapter.setItem(storageKey, serialized); } catch { /* Ignore quota/private-mode errors. */ }
    });
  };

  const mergeRecord = (a: ModeRecord, b: ModeRecord): ModeRecord => ({
    bestScore: Math.max(a.bestScore, b.bestScore),
    bestStage: Math.max(a.bestStage, b.bestStage),
  });

  const recordProgress = (score: number, stageReached: number, mode: DifficultyMode = 'NORMAL'): RecordProgressResult => {
    const cleanScore = sanitizeBestScore(score);
    const cleanStage = sanitizeBestStage(stageReached);
    const prev = state.records[mode];
    const isNewBestScore = cleanScore > prev.bestScore;
    const isNewBestStage = cleanStage > prev.bestStage;
    if (isNewBestScore || isNewBestStage) {
      const nextRec: ModeRecord = { bestScore: Math.max(prev.bestScore, cleanScore), bestStage: Math.max(prev.bestStage, cleanStage) };
      const nextRecords: DifficultyRecords = { ...state.records, [mode]: nextRec };
      state = { ...state, bestScore: nextRecords.NORMAL.bestScore, bestStage: nextRecords.NORMAL.bestStage, records: nextRecords };
      enqueuePersist(state);
    }
    const cur = state.records[mode];
    return { bestScore: cur.bestScore, bestStage: cur.bestStage, isNewBestScore, isNewBestStage };
  };

  return {
    async load(): Promise<PersistedState> {
      try {
        const loaded = parsePersistedState(await adapter.getItem(storageKey));
        const normal = mergeRecord(loaded.records.NORMAL, state.records.NORMAL);
        const hard = mergeRecord(loaded.records.HARD, state.records.HARD);
        state = { version: STORAGE_SCHEMA_VERSION, bestScore: normal.bestScore, bestStage: normal.bestStage, records: { NORMAL: normal, HARD: hard }, settings: loaded.settings };
      } catch { /* Keep safe defaults. */ }
      return state;
    },
    getState: () => state,
    getBestScore: (mode: DifficultyMode = 'NORMAL') => state.records[mode].bestScore,
    getBestStage: (mode: DifficultyMode = 'NORMAL') => state.records[mode].bestStage,
    getModeRecord: (mode: DifficultyMode) => state.records[mode],
    getSettings: () => state.settings,
    recordRunScore(score: number, mode: DifficultyMode = 'NORMAL'): RecordScoreResult {
      const res = recordProgress(score, 0, mode);
      return { bestScore: res.bestScore, isNewBest: res.isNewBestScore };
    },
    recordRunProgress: recordProgress,
    updateSettings(patch: Partial<AppSettings>): AppSettings {
      const next = sanitizeSettings({ ...state.settings, ...patch }, state.settings);
      if (
        next.crtEnabled !== state.settings.crtEnabled || next.sfxMuted !== state.settings.sfxMuted ||
        next.bgmMuted !== state.settings.bgmMuted || next.voiceMuted !== state.settings.voiceMuted ||
        next.language !== state.settings.language || next.difficulty !== state.settings.difficulty ||
        next.themeMode !== state.settings.themeMode
      ) { state = { ...state, settings: next }; enqueuePersist(state); }
      return state.settings;
    },
    async resetAll(): Promise<void> {
      state = defaultState();
      pendingWrite = pendingWrite.then(async () => { try { await adapter.removeItem(storageKey); } catch { /* Ignore */ } });
      await pendingWrite;
    },
    flush: () => pendingWrite,
  };
}
