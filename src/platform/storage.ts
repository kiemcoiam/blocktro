import { DEFAULT_LANGUAGE, isLanguage, type Language } from '../shared/i18n';

export const BLOCKTRO_STORAGE_KEY = 'blocktro:v1:state';
export const STORAGE_SCHEMA_VERSION = 1;

export interface AppSettings {
  readonly crtEnabled: boolean;
  readonly sfxMuted: boolean;
  readonly bgmMuted: boolean;
  readonly language: Language;
}

export interface PersistedState {
  readonly version: typeof STORAGE_SCHEMA_VERSION;
  readonly bestScore: number;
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

export interface StorageService {
  load(): Promise<PersistedState>;
  getState(): PersistedState;
  getBestScore(): number;
  getSettings(): AppSettings;
  recordRunScore(score: number): RecordScoreResult;
  updateSettings(patch: Partial<AppSettings>): AppSettings;
  resetAll(): Promise<void>;
  flush(): Promise<void>;
}

export const DEFAULT_SETTINGS: AppSettings = Object.freeze({
  crtEnabled: true,
  sfxMuted: false,
  bgmMuted: false,
  language: DEFAULT_LANGUAGE,
});

export const DEFAULT_PERSISTED_STATE: PersistedState = Object.freeze({
  version: STORAGE_SCHEMA_VERSION,
  bestScore: 0,
  settings: DEFAULT_SETTINGS,
});

export function sanitizeBestScore(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.floor(value);
}

export function sanitizeSettings(raw: unknown, fallback: AppSettings = DEFAULT_SETTINGS): AppSettings {
  if (typeof raw !== 'object' || raw === null) {
    return { ...fallback };
  }
  const obj = raw as Record<string, unknown>;
  return {
    crtEnabled: typeof obj.crtEnabled === 'boolean' ? obj.crtEnabled : fallback.crtEnabled,
    sfxMuted: typeof obj.sfxMuted === 'boolean' ? obj.sfxMuted : fallback.sfxMuted,
    bgmMuted: typeof obj.bgmMuted === 'boolean' ? obj.bgmMuted : fallback.bgmMuted,
    language: isLanguage(obj.language) ? obj.language : fallback.language,
  };
}

export function parsePersistedState(rawJson: string | null | undefined): PersistedState {
  if (typeof rawJson !== 'string' || rawJson.trim().length === 0) {
    return { version: STORAGE_SCHEMA_VERSION, bestScore: 0, settings: { ...DEFAULT_SETTINGS } };
  }
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (typeof parsed !== 'object' || parsed === null) {
      return { version: STORAGE_SCHEMA_VERSION, bestScore: 0, settings: { ...DEFAULT_SETTINGS } };
    }
    const record = parsed as Record<string, unknown>;
    return {
      version: STORAGE_SCHEMA_VERSION,
      bestScore: sanitizeBestScore(record.bestScore),
      settings: sanitizeSettings(record.settings),
    };
  } catch {
    return { version: STORAGE_SCHEMA_VERSION, bestScore: 0, settings: { ...DEFAULT_SETTINGS } };
  }
}

export function serializePersistedState(state: PersistedState): string {
  return JSON.stringify({
    version: STORAGE_SCHEMA_VERSION,
    bestScore: sanitizeBestScore(state.bestScore),
    settings: sanitizeSettings(state.settings),
  });
}

export function createCapacitorPreferencesAdapter(plugin: CapacitorPreferencesPlugin): StorageAdapter {
  return {
    async getItem(key: string): Promise<string | null> {
      const result = await plugin.get({ key });
      return typeof result?.value === 'string' ? result.value : null;
    },
    async setItem(key: string, value: string): Promise<void> {
      await plugin.set({ key, value });
    },
    async removeItem(key: string): Promise<void> {
      await plugin.remove({ key });
    },
  };
}

export function createMemoryStorageAdapter(initial?: Readonly<Record<string, string>>): StorageAdapter {
  const map = new Map<string, string>(initial ? Object.entries(initial) : undefined);
  return {
    getItem(key: string): string | null {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      map.set(key, value);
    },
    removeItem(key: string): void {
      map.delete(key);
    },
  };
}

export function createLocalStorageAdapter(storage?: WebStorageLike | null): StorageAdapter {
  const target = storage ?? (typeof globalThis !== 'undefined' && 'localStorage' in globalThis ? globalThis.localStorage : null);
  const fallback = createMemoryStorageAdapter();
  if (!target) return fallback;

  return {
    getItem(key: string): string | null {
      try {
        return target.getItem(key);
      } catch {
        return fallback.getItem(key) as string | null;
      }
    },
    setItem(key: string, value: string): void {
      try {
        target.setItem(key, value);
      } catch {
        fallback.setItem(key, value);
      }
    },
    removeItem(key: string): void {
      try {
        target.removeItem(key);
      } catch {
        fallback.removeItem(key);
      }
    },
  };
}

function detectCapacitorPreferences(): CapacitorPreferencesPlugin | null {
  if (typeof globalThis === 'undefined') return null;
  const cap = (globalThis as { Capacitor?: { Plugins?: { Preferences?: unknown } } }).Capacitor;
  const prefs = cap?.Plugins?.Preferences;
  if (
    typeof prefs === 'object' &&
    prefs !== null &&
    typeof (prefs as CapacitorPreferencesPlugin).get === 'function' &&
    typeof (prefs as CapacitorPreferencesPlugin).set === 'function' &&
    typeof (prefs as CapacitorPreferencesPlugin).remove === 'function'
  ) {
    return prefs as CapacitorPreferencesPlugin;
  }
  return null;
}

export function resolveDefaultStorageAdapter(): StorageAdapter {
  const nativePrefs = detectCapacitorPreferences();
  if (nativePrefs) return createCapacitorPreferencesAdapter(nativePrefs);
  return createLocalStorageAdapter();
}

export function createStorageService(
  adapter: StorageAdapter = resolveDefaultStorageAdapter(),
  storageKey: string = BLOCKTRO_STORAGE_KEY,
): StorageService {
  let state: PersistedState = {
    version: STORAGE_SCHEMA_VERSION,
    bestScore: 0,
    settings: { ...DEFAULT_SETTINGS },
  };
  let pendingWrite: Promise<void> = Promise.resolve();

  const enqueuePersist = (snapshot: PersistedState): void => {
    const serialized = serializePersistedState(snapshot);
    pendingWrite = pendingWrite.then(async () => {
      try {
        await adapter.setItem(storageKey, serialized);
      } catch {
        // Swallow storage quota/private-mode errors to keep gameplay uninterrupted.
      }
    });
  };

  return {
    async load(): Promise<PersistedState> {
      try {
        const raw = await adapter.getItem(storageKey);
        const loaded = parsePersistedState(raw);
        state = {
          version: STORAGE_SCHEMA_VERSION,
          bestScore: Math.max(loaded.bestScore, state.bestScore),
          settings: loaded.settings,
        };
      } catch {
        // Keep safe defaults if storage read fails.
      }
      return state;
    },

    getState(): PersistedState {
      return state;
    },

    getBestScore(): number {
      return state.bestScore;
    },

    getSettings(): AppSettings {
      return state.settings;
    },

    recordRunScore(score: number): RecordScoreResult {
      const clean = sanitizeBestScore(score);
      const isNewBest = clean > state.bestScore;
      if (isNewBest) {
        state = { ...state, bestScore: clean };
        enqueuePersist(state);
      }
      return { bestScore: state.bestScore, isNewBest };
    },

    updateSettings(patch: Partial<AppSettings>): AppSettings {
      const next = sanitizeSettings({ ...state.settings, ...patch }, state.settings);
      if (
        next.crtEnabled !== state.settings.crtEnabled ||
        next.sfxMuted !== state.settings.sfxMuted ||
        next.bgmMuted !== state.settings.bgmMuted ||
        next.language !== state.settings.language
      ) {
        state = { ...state, settings: next };
        enqueuePersist(state);
      }
      return state.settings;
    },

    async resetAll(): Promise<void> {
      state = { version: STORAGE_SCHEMA_VERSION, bestScore: 0, settings: { ...DEFAULT_SETTINGS } };
      pendingWrite = pendingWrite.then(async () => {
        try {
          await adapter.removeItem(storageKey);
        } catch {
          // Ignore remove failures.
        }
      });
      await pendingWrite;
    },

    flush(): Promise<void> {
      return pendingWrite;
    },
  };
}
