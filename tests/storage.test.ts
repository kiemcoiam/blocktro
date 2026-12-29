import { describe, expect, it } from 'vitest';
import { DEFAULT_ENTITLEMENT_STATE } from '../src/core/entitlements';
import {
  BLOCKTRO_STORAGE_KEY,
  DEFAULT_PLAYER_PROFILE,
  DEFAULT_SETTINGS,
  STORAGE_SCHEMA_VERSION,
  createCapacitorPreferencesAdapter,
  createLocalStorageAdapter,
  createMemoryStorageAdapter,
  createStorageService,
  parsePersistedState,
  sanitizeBestScore,
  sanitizeSettings,
  type CapacitorPreferencesPlugin,
  type StorageAdapter,
  type WebStorageLike,
} from '../src/platform/storage';

describe('platform/storage', () => {
  it('sanitizes bestScore and settings against malformed inputs', () => {
    expect(sanitizeBestScore(-50)).toBe(0);
    expect(sanitizeBestScore(Number.NaN)).toBe(0);
    expect(sanitizeBestScore(Number.POSITIVE_INFINITY)).toBe(0);
    expect(sanitizeBestScore('999')).toBe(0);
    expect(sanitizeBestScore(1245.9)).toBe(1245);

    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings({ crtEnabled: false, sfxMuted: 'yes' })).toEqual({
      crtEnabled: false,
      sfxMuted: false,
      bgmMuted: false,
      voiceMuted: false,
      language: 'en',
      difficulty: 'NORMAL',
      gameMode: 'ROGUELITE',
      themeMode: 'dark',
      themePreference: 'AUTO',
    });
  });

  it('parses corrupt or partial JSON safely into valid defaults', () => {
    expect(parsePersistedState(null)).toEqual({
      version: STORAGE_SCHEMA_VERSION,
      bestScore: 0,
      bestStage: 0,
      records: { NORMAL: { bestScore: 0, bestStage: 0 }, HARD: { bestScore: 0, bestStage: 0 } },
      classicRecord: { bestScore: 0, bestLines: 0, bestCombo: 0 },
      dailyRecords: {},
      settings: DEFAULT_SETTINGS,
      playerProfile: DEFAULT_PLAYER_PROFILE,
      pendingSubmissions: [],
      entitlement: DEFAULT_ENTITLEMENT_STATE,
    });
    expect(parsePersistedState('{not-json')).toEqual({
      version: STORAGE_SCHEMA_VERSION,
      bestScore: 0,
      bestStage: 0,
      records: { NORMAL: { bestScore: 0, bestStage: 0 }, HARD: { bestScore: 0, bestStage: 0 } },
      classicRecord: { bestScore: 0, bestLines: 0, bestCombo: 0 },
      dailyRecords: {},
      settings: DEFAULT_SETTINGS,
      playerProfile: DEFAULT_PLAYER_PROFILE,
      pendingSubmissions: [],
      entitlement: DEFAULT_ENTITLEMENT_STATE,
    });
    expect(parsePersistedState(JSON.stringify({ bestScore: 3450, settings: { bgmMuted: true } }))).toEqual({
      version: STORAGE_SCHEMA_VERSION,
      bestScore: 3450,
      bestStage: 0,
      records: { NORMAL: { bestScore: 3450, bestStage: 0 }, HARD: { bestScore: 0, bestStage: 0 } },
      classicRecord: { bestScore: 0, bestLines: 0, bestCombo: 0 },
      dailyRecords: {},
      settings: {
        crtEnabled: true, sfxMuted: false, bgmMuted: true, voiceMuted: false,
        language: 'en', difficulty: 'NORMAL', gameMode: 'ROGUELITE', themeMode: 'dark', themePreference: 'AUTO',
      },
      playerProfile: DEFAULT_PLAYER_PROFILE,
      pendingSubmissions: [],
      entitlement: DEFAULT_ENTITLEMENT_STATE,
    });
  });

  it('persists bestScore and settings across reload using memory adapter', async () => {
    const adapter = createMemoryStorageAdapter();
    const serviceA = createStorageService(adapter);
    await serviceA.load();

    expect(serviceA.getBestScore()).toBe(0);
    expect(serviceA.getSettings()).toEqual(DEFAULT_SETTINGS);

    const first = serviceA.recordRunScore(1800);
    expect(first).toEqual({ bestScore: 1800, isNewBest: true });

    const lower = serviceA.recordRunScore(1200);
    expect(lower).toEqual({ bestScore: 1800, isNewBest: false });

    const equal = serviceA.recordRunScore(1800);
    expect(equal).toEqual({ bestScore: 1800, isNewBest: false });

    const updated = serviceA.updateSettings({ crtEnabled: false, sfxMuted: true });
    expect(updated).toEqual({
      crtEnabled: false, sfxMuted: true, bgmMuted: false, voiceMuted: false,
      language: 'en', difficulty: 'NORMAL', gameMode: 'ROGUELITE', themeMode: 'dark', themePreference: 'AUTO',
    });
    await serviceA.flush();

    // Simulate page reload with a fresh service instance over the same storage.
    const serviceB = createStorageService(adapter);
    const reloaded = await serviceB.load();
    expect(reloaded.bestScore).toBe(1800);
    expect(reloaded.settings).toEqual({
      crtEnabled: false, sfxMuted: true, bgmMuted: false, voiceMuted: false,
      language: 'en', difficulty: 'NORMAL', gameMode: 'ROGUELITE', themeMode: 'dark', themePreference: 'AUTO',
    });
  });

  it('works asynchronously with Capacitor Preferences adapter contract', async () => {
    const backing = new Map<string, string>();
    const mockPlugin: CapacitorPreferencesPlugin = {
      async get({ key }) {
        return { value: backing.get(key) ?? null };
      },
      async set({ key, value }) {
        backing.set(key, value);
      },
      async remove({ key }) {
        backing.delete(key);
      },
    };

    const adapter = createCapacitorPreferencesAdapter(mockPlugin);
    const service = createStorageService(adapter);
    await service.load();
    service.recordRunScore(5200);
    service.updateSettings({ bgmMuted: true });
    await service.flush();

    expect(backing.has(BLOCKTRO_STORAGE_KEY)).toBe(true);

    const serviceAfterRestart = createStorageService(adapter);
    await serviceAfterRestart.load();
    expect(serviceAfterRestart.getBestScore()).toBe(5200);
    expect(serviceAfterRestart.getSettings().bgmMuted).toBe(true);

    await serviceAfterRestart.resetAll();
    expect(backing.has(BLOCKTRO_STORAGE_KEY)).toBe(false);
    expect(serviceAfterRestart.getBestScore()).toBe(0);
    expect(serviceAfterRestart.getSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('falls back safely when localStorage throws (Safari Private Mode / quota)', async () => {
    const throwingWebStorage: WebStorageLike = {
      getItem() {
        throw new Error('SecurityError');
      },
      setItem() {
        throw new Error('QuotaExceededError');
      },
      removeItem() {
        throw new Error('SecurityError');
      },
    };

    const adapter = createLocalStorageAdapter(throwingWebStorage);
    const service = createStorageService(adapter);
    await service.load();
    expect(service.recordRunScore(900)).toEqual({ bestScore: 900, isNewBest: true });
    service.updateSettings({ crtEnabled: false });
    await service.flush();

    // Same adapter still preserves state in its internal memory fallback.
    const second = createStorageService(adapter);
    await second.load();
    expect(second.getBestScore()).toBe(900);
    expect(second.getSettings().crtEnabled).toBe(false);
  });

  it('never rejects or crashes when a custom adapter rejects promises', async () => {
    const failingAdapter: StorageAdapter = {
      async getItem() {
        throw new Error('Disk read failure');
      },
      async setItem() {
        throw new Error('Disk write failure');
      },
      async removeItem() {
        throw new Error('Disk remove failure');
      },
    };

    const service = createStorageService(failingAdapter);
    const loaded = await service.load();
    expect(loaded.bestScore).toBe(0);
    expect(service.recordRunScore(420)).toEqual({ bestScore: 420, isNewBest: true });
    await expect(service.flush()).resolves.toBeUndefined();
    await expect(service.resetAll()).resolves.toBeUndefined();
    expect(service.getBestScore()).toBe(0);
  });
});
