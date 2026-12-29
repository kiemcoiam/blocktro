import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { mergeEntitlementStates, recordTrialRun, sanitizeEntitlementState, type EntitlementState } from '../core/entitlements';
import { isDailyDateKey } from '../core/gameModes';
import { generatePlayerId, type PendingScoreSubmission, type PlayerProfile } from '../shared/leaderboardTypes';
import type { DifficultyMode } from '../shared/types';
import {
  BLOCKTRO_STORAGE_KEY, DEFAULT_CLASSIC_RECORD, DEFAULT_PERSISTED_STATE, DEFAULT_PLAYER_PROFILE, DEFAULT_SETTINGS,
  MAX_STORED_DAILY_DAYS, STORAGE_SCHEMA_VERSION, createDefaultState, parsePersistedState, pruneDailyRecords,
  sanitizeBestScore, sanitizeBestStage, sanitizeClassicRecord, sanitizePendingSubmissions, sanitizePlayerProfile,
  sanitizeSettings, serializePersistedState, type AppSettings, type ClassicRecord, type DailyRecord,
  type DailyRecordsMap, type DifficultyRecords, type ModeRecord, type PersistedState,
} from './storageSchema';

export {
  BLOCKTRO_STORAGE_KEY, DEFAULT_CLASSIC_RECORD, DEFAULT_PERSISTED_STATE, DEFAULT_PLAYER_PROFILE, DEFAULT_SETTINGS,
  MAX_STORED_DAILY_DAYS, STORAGE_SCHEMA_VERSION, parsePersistedState, sanitizeBestScore, sanitizeBestStage,
  sanitizeClassicRecord, sanitizePendingSubmissions, sanitizePlayerProfile, sanitizeSettings, serializePersistedState,
  type AppSettings, type ClassicRecord, type DailyRecord, type DailyRecordsMap, type DifficultyRecords,
  type ModeRecord, type PendingScoreSubmission, type PersistedState, type PlayerProfile,
};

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

export interface RecordScoreResult { readonly bestScore: number; readonly isNewBest: boolean; }
export interface RecordProgressResult {
  readonly bestScore: number; readonly bestStage: number;
  readonly isNewBestScore: boolean; readonly isNewBestStage: boolean;
}
export interface RecordClassicResult {
  readonly record: ClassicRecord; readonly isNewBestScore: boolean;
}
export interface RecordDailyResult {
  readonly record: DailyRecord; readonly isOfficialRun: boolean;
  readonly isNewBestScore: boolean; readonly isNewBestStage: boolean;
}

export interface StorageService {
  load(): Promise<PersistedState>;
  getState(): PersistedState;
  getBestScore(mode?: DifficultyMode): number;
  getBestStage(mode?: DifficultyMode): number;
  getModeRecord(mode: DifficultyMode): ModeRecord;
  getClassicRecord(): ClassicRecord;
  getDailyRecord(dateKey: string): DailyRecord | null;
  getSettings(): AppSettings;
  getPlayerProfile(): PlayerProfile;
  getPendingSubmissions(): readonly PendingScoreSubmission[];
  getEntitlement(): EntitlementState;
  recordRunScore(score: number, mode?: DifficultyMode): RecordScoreResult;
  recordRunProgress(score: number, stageReached: number, mode?: DifficultyMode): RecordProgressResult;
  recordClassicRun(score: number, linesCleared: number, maxCombo: number): RecordClassicResult;
  recordDailyRun(dateKey: string, score: number, stageReached: number): RecordDailyResult;
  updateSettings(patch: Partial<AppSettings>): AppSettings;
  updatePlayerProfile(patch: Partial<PlayerProfile>): PlayerProfile;
  setPendingSubmissions(items: readonly PendingScoreSubmission[]): readonly PendingScoreSubmission[];
  recordTrialRunUsed(): EntitlementState;
  setEntitlement(next: EntitlementState): EntitlementState;
  resetAll(): Promise<void>;
  flush(): Promise<void>;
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
  try {
    if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Preferences')) return Preferences;
  } catch { /* Fall through to global bridge check. */ }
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

const mergeModeRecord = (a: ModeRecord, b: ModeRecord): ModeRecord => ({
  bestScore: Math.max(a.bestScore, b.bestScore), bestStage: Math.max(a.bestStage, b.bestStage),
});
const mergeClassicRecord = (a: ClassicRecord, b: ClassicRecord): ClassicRecord => ({
  bestScore: Math.max(a.bestScore, b.bestScore),
  bestLines: Math.max(a.bestLines, b.bestLines),
  bestCombo: Math.max(a.bestCombo, b.bestCombo),
});
const mergeDailyMaps = (loaded: DailyRecordsMap, current: DailyRecordsMap): DailyRecordsMap => {
  const merged: Record<string, DailyRecord> = { ...loaded };
  for (const [key, cur] of Object.entries(current)) {
    const prev = merged[key];
    if (!prev) { merged[key] = cur; continue; }
    merged[key] = {
      dateKey: key,
      officialScore: prev.officialScore ?? cur.officialScore,
      officialStage: prev.officialStage ?? cur.officialStage,
      bestScore: Math.max(prev.bestScore, cur.bestScore),
      bestStage: Math.max(prev.bestStage, cur.bestStage),
      attempts: Math.max(prev.attempts, cur.attempts),
    };
  }
  return pruneDailyRecords(merged);
};

export function createStorageService(
  adapter: StorageAdapter = resolveDefaultStorageAdapter(),
  storageKey: string = BLOCKTRO_STORAGE_KEY,
): StorageService {
  let state: PersistedState = createDefaultState();
  let pendingWrite: Promise<void> = Promise.resolve();

  const enqueuePersist = (snapshot: PersistedState): void => {
    const serialized = serializePersistedState(snapshot);
    pendingWrite = pendingWrite.then(async () => {
      try { await adapter.setItem(storageKey, serialized); } catch { /* Ignore quota/private-mode errors. */ }
    });
  };

  const recordProgress = (score: number, stageReached: number, mode: DifficultyMode = 'NORMAL'): RecordProgressResult => {
    const cleanScore = sanitizeBestScore(score); const cleanStage = sanitizeBestStage(stageReached);
    const prev = state.records[mode];
    const isNewBestScore = cleanScore > prev.bestScore; const isNewBestStage = cleanStage > prev.bestStage;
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
        const normal = mergeModeRecord(loaded.records.NORMAL, state.records.NORMAL);
        const hard = mergeModeRecord(loaded.records.HARD, state.records.HARD);
        const rawProfile = loaded.playerProfile;
        const playerProfile = rawProfile.playerId === DEFAULT_PLAYER_PROFILE.playerId
          ? { ...rawProfile, playerId: generatePlayerId(Date.now()) }
          : rawProfile;
        state = {
          version: STORAGE_SCHEMA_VERSION, bestScore: normal.bestScore, bestStage: normal.bestStage,
          records: { NORMAL: normal, HARD: hard },
          classicRecord: mergeClassicRecord(loaded.classicRecord, state.classicRecord),
          dailyRecords: mergeDailyMaps(loaded.dailyRecords, state.dailyRecords),
          settings: loaded.settings,
          playerProfile,
          pendingSubmissions: loaded.pendingSubmissions.length > 0 ? loaded.pendingSubmissions : state.pendingSubmissions,
          entitlement: mergeEntitlementStates(loaded.entitlement, state.entitlement),
        };
      } catch { /* Keep safe defaults. */ }
      return state;
    },
    getState: () => state,
    getBestScore: (mode: DifficultyMode = 'NORMAL') => state.records[mode].bestScore,
    getBestStage: (mode: DifficultyMode = 'NORMAL') => state.records[mode].bestStage,
    getModeRecord: (mode: DifficultyMode) => state.records[mode],
    getClassicRecord: () => state.classicRecord,
    getDailyRecord: (dateKey: string) => (isDailyDateKey(dateKey) ? (state.dailyRecords[dateKey] ?? null) : null),
    getSettings: () => state.settings,
    getPlayerProfile: () => state.playerProfile,
    getPendingSubmissions: () => state.pendingSubmissions,
    getEntitlement: () => state.entitlement,
    recordRunScore(score: number, mode: DifficultyMode = 'NORMAL'): RecordScoreResult {
      const res = recordProgress(score, 0, mode);
      return { bestScore: res.bestScore, isNewBest: res.isNewBestScore };
    },
    recordRunProgress: recordProgress,
    recordClassicRun(score: number, linesCleared: number, maxCombo: number): RecordClassicResult {
      const cleanScore = sanitizeBestScore(score);
      const cleanLines = sanitizeBestStage(linesCleared);
      const cleanCombo = sanitizeBestStage(maxCombo);
      const prev = state.classicRecord;
      const isNewBestScore = cleanScore > prev.bestScore;
      const changed = isNewBestScore || cleanLines > prev.bestLines || cleanCombo > prev.bestCombo;
      if (changed) {
        const next: ClassicRecord = {
          bestScore: Math.max(prev.bestScore, cleanScore),
          bestLines: Math.max(prev.bestLines, cleanLines),
          bestCombo: Math.max(prev.bestCombo, cleanCombo),
        };
        state = { ...state, classicRecord: next };
        enqueuePersist(state);
      }
      return { record: state.classicRecord, isNewBestScore };
    },
    recordDailyRun(dateKey: string, score: number, stageReached: number): RecordDailyResult {
      const cleanScore = sanitizeBestScore(score);
      const cleanStage = Math.max(1, sanitizeBestStage(stageReached));
      const prev = isDailyDateKey(dateKey) ? state.dailyRecords[dateKey] : undefined;
      const isOfficialRun = !prev || prev.officialScore === null;
      const isNewBestScore = cleanScore > (prev?.bestScore ?? 0);
      const isNewBestStage = cleanStage > (prev?.bestStage ?? 0);
      const nextRec: DailyRecord = {
        dateKey,
        officialScore: isOfficialRun ? cleanScore : (prev?.officialScore ?? cleanScore),
        officialStage: isOfficialRun ? cleanStage : (prev?.officialStage ?? cleanStage),
        bestScore: Math.max(prev?.bestScore ?? 0, cleanScore),
        bestStage: Math.max(prev?.bestStage ?? 0, cleanStage),
        attempts: (prev?.attempts ?? 0) + 1,
      };
      if (isDailyDateKey(dateKey)) {
        state = { ...state, dailyRecords: pruneDailyRecords({ ...state.dailyRecords, [dateKey]: nextRec }) };
        enqueuePersist(state);
      }
      return { record: nextRec, isOfficialRun, isNewBestScore, isNewBestStage };
    },
    updateSettings(patch: Partial<AppSettings>): AppSettings {
      const next = sanitizeSettings({ ...state.settings, ...patch }, state.settings);
      const cur = state.settings;
      if (
        next.crtEnabled !== cur.crtEnabled || next.sfxMuted !== cur.sfxMuted || next.bgmMuted !== cur.bgmMuted ||
        next.voiceMuted !== cur.voiceMuted || next.language !== cur.language || next.difficulty !== cur.difficulty ||
        next.gameMode !== cur.gameMode || next.themeMode !== cur.themeMode || next.themePreference !== cur.themePreference
      ) { state = { ...state, settings: next }; enqueuePersist(state); }
      return state.settings;
    },
    updatePlayerProfile(patch: Partial<PlayerProfile>): PlayerProfile {
      const next = sanitizePlayerProfile({ ...state.playerProfile, ...patch }, state.playerProfile);
      state = { ...state, playerProfile: next };
      enqueuePersist(state);
      return state.playerProfile;
    },
    setPendingSubmissions(items: readonly PendingScoreSubmission[]): readonly PendingScoreSubmission[] {
      const next = sanitizePendingSubmissions(items);
      state = { ...state, pendingSubmissions: next };
      enqueuePersist(state);
      return state.pendingSubmissions;
    },
    recordTrialRunUsed(): EntitlementState {
      const next = recordTrialRun(state.entitlement);
      if (next !== state.entitlement) { state = { ...state, entitlement: next }; enqueuePersist(state); }
      return state.entitlement;
    },
    setEntitlement(next: EntitlementState): EntitlementState {
      state = { ...state, entitlement: sanitizeEntitlementState(next, state.entitlement) };
      enqueuePersist(state);
      return state.entitlement;
    },
    async resetAll(): Promise<void> {
      state = createDefaultState();
      pendingWrite = pendingWrite.then(async () => { try { await adapter.removeItem(storageKey); } catch { /* Ignore */ } });
      await pendingWrite;
    },
    flush: () => pendingWrite,
  };
}
