import {
  DEFAULT_ENTITLEMENT_STATE,
  createDefaultEntitlementState,
  sanitizeEntitlementState,
  type EntitlementState,
} from '../core/entitlements';
import { DEFAULT_GAME_MODE, isDailyDateKey, isGameMode } from '../core/gameModes';
import { DEFAULT_LANGUAGE, isLanguage, type Language } from '../shared/i18n';
import {
  DEFAULT_COUNTRY_CODE, DEFAULT_NICKNAME, MAX_FRIEND_IDS, MAX_PENDING_SUBMISSIONS,
  isLeaderboardBoard, normalizeCountryCode, normalizeNickname, normalizePlayerId,
  type PendingScoreSubmission, type PlayerProfile,
} from '../shared/leaderboardTypes';
import type { DifficultyMode, GameMode, ThemePreference } from '../shared/types';
import { DEFAULT_THEME_MODE, DEFAULT_THEME_PREFERENCE, isThemeMode, isThemePreference, type ThemeMode } from '../themes/themeRegistry';

export const BLOCKTRO_STORAGE_KEY = 'blocktro:v1:state';
export const STORAGE_SCHEMA_VERSION = 1;
export const MAX_STORED_DAILY_DAYS = 30;

export interface AppSettings {
  readonly crtEnabled: boolean; readonly sfxMuted: boolean; readonly bgmMuted: boolean; readonly voiceMuted: boolean;
  readonly language: Language; readonly difficulty: DifficultyMode; readonly gameMode: GameMode;
  readonly themeMode: ThemeMode; readonly themePreference: ThemePreference;
}
export interface ModeRecord { readonly bestScore: number; readonly bestStage: number; }
export interface ClassicRecord { readonly bestScore: number; readonly bestLines: number; readonly bestCombo: number; }
export interface DailyRecord {
  readonly dateKey: string; readonly officialScore: number | null; readonly officialStage: number | null;
  readonly bestScore: number; readonly bestStage: number; readonly attempts: number;
}
export type DifficultyRecords = Readonly<Record<DifficultyMode, ModeRecord>>;
export type DailyRecordsMap = Readonly<Record<string, DailyRecord>>;
export interface PersistedState {
  readonly version: typeof STORAGE_SCHEMA_VERSION; readonly bestScore: number; readonly bestStage: number;
  readonly records: DifficultyRecords; readonly classicRecord: ClassicRecord; readonly dailyRecords: DailyRecordsMap;
  readonly settings: AppSettings; readonly playerProfile: PlayerProfile;
  readonly pendingSubmissions: readonly PendingScoreSubmission[];
  readonly entitlement: EntitlementState;
}

const isDifficulty = (v: unknown): v is DifficultyMode => v === 'NORMAL' || v === 'HARD';
const nonNegInt = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;

export const EMPTY_MODE_RECORD: ModeRecord = Object.freeze({ bestScore: 0, bestStage: 0 });
export const DEFAULT_CLASSIC_RECORD: ClassicRecord = Object.freeze({ bestScore: 0, bestLines: 0, bestCombo: 0 });

export const DEFAULT_SETTINGS: AppSettings = Object.freeze({
  crtEnabled: true,
  sfxMuted: false,
  bgmMuted: false,
  voiceMuted: false,
  language: DEFAULT_LANGUAGE,
  difficulty: 'NORMAL',
  gameMode: DEFAULT_GAME_MODE,
  themeMode: DEFAULT_THEME_MODE,
  themePreference: DEFAULT_THEME_PREFERENCE,
});

export const DEFAULT_PLAYER_PROFILE: PlayerProfile = Object.freeze({
  playerId: 'BLK-PLAYER',
  nickname: DEFAULT_NICKNAME,
  countryCode: DEFAULT_COUNTRY_CODE,
  friendIds: Object.freeze([]),
});

export const DEFAULT_PERSISTED_STATE: PersistedState = Object.freeze({
  version: STORAGE_SCHEMA_VERSION,
  bestScore: 0,
  bestStage: 0,
  records: Object.freeze({ NORMAL: EMPTY_MODE_RECORD, HARD: EMPTY_MODE_RECORD }),
  classicRecord: DEFAULT_CLASSIC_RECORD,
  dailyRecords: Object.freeze({}),
  settings: DEFAULT_SETTINGS,
  playerProfile: DEFAULT_PLAYER_PROFILE,
  pendingSubmissions: Object.freeze([]),
  entitlement: DEFAULT_ENTITLEMENT_STATE,
});

export const sanitizeBestScore = (value: unknown): number => nonNegInt(value);
export const sanitizeBestStage = (value: unknown): number => nonNegInt(value);

export function createDefaultState(): PersistedState {
  return {
    version: STORAGE_SCHEMA_VERSION,
    bestScore: 0,
    bestStage: 0,
    records: { NORMAL: { ...EMPTY_MODE_RECORD }, HARD: { ...EMPTY_MODE_RECORD } },
    classicRecord: { ...DEFAULT_CLASSIC_RECORD },
    dailyRecords: {},
    settings: { ...DEFAULT_SETTINGS },
    playerProfile: { ...DEFAULT_PLAYER_PROFILE, friendIds: [] },
    pendingSubmissions: [],
    entitlement: createDefaultEntitlementState(),
  };
}

export function sanitizePlayerProfile(raw: unknown, fallback: PlayerProfile = DEFAULT_PLAYER_PROFILE): PlayerProfile {
  const base = fallback;
  if (typeof raw !== 'object' || raw === null) return { ...base, friendIds: [...base.friendIds] };
  const obj = raw as Record<string, unknown>;
  const playerId = normalizePlayerId(obj.playerId) ?? base.playerId;
  const seen = new Set<string>();
  const friendIds: string[] = [];
  if (Array.isArray(obj.friendIds)) {
    for (const item of obj.friendIds) {
      const id = normalizePlayerId(item);
      if (id && id !== playerId && !seen.has(id) && friendIds.length < MAX_FRIEND_IDS) {
        seen.add(id);
        friendIds.push(id);
      }
    }
  }
  return {
    playerId,
    nickname: normalizeNickname(obj.nickname, base.nickname),
    countryCode: normalizeCountryCode(obj.countryCode, base.countryCode),
    friendIds,
  };
}

export function sanitizePendingSubmissions(raw: unknown): readonly PendingScoreSubmission[] {
  if (!Array.isArray(raw)) return [];
  const out: PendingScoreSubmission[] = [];
  for (const item of raw) {
    if (out.length >= MAX_PENDING_SUBMISSIONS || typeof item !== 'object' || item === null) continue;
    const obj = item as Record<string, unknown>;
    if (
      typeof obj.id === 'string' &&
      obj.id.length > 0 &&
      isLeaderboardBoard(obj.board) &&
      typeof obj.claimedScore === 'number' &&
      Number.isFinite(obj.claimedScore) &&
      typeof obj.replay === 'object' &&
      obj.replay !== null
    ) {
      out.push({
        id: obj.id.slice(0, 48),
        board: obj.board,
        dailyDateKey: typeof obj.dailyDateKey === 'string' && isDailyDateKey(obj.dailyDateKey) ? obj.dailyDateKey : null,
        claimedScore: nonNegInt(obj.claimedScore),
        stageReached: Math.max(1, nonNegInt(obj.stageReached)),
        linesCleared: nonNegInt(obj.linesCleared),
        createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
        replay: obj.replay as PendingScoreSubmission['replay'],
      });
    }
  }
  return out;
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
    gameMode: isGameMode(obj.gameMode) ? obj.gameMode : fallback.gameMode,
    themeMode: isThemeMode(obj.themeMode) ? obj.themeMode : fallback.themeMode,
    themePreference: isThemePreference(obj.themePreference) ? obj.themePreference : fallback.themePreference,
  };
}

export function sanitizeModeRecord(raw: unknown, fallbackScore = 0, fallbackStage = 0): ModeRecord {
  if (typeof raw !== 'object' || raw === null) {
    return { bestScore: nonNegInt(fallbackScore), bestStage: nonNegInt(fallbackStage) };
  }
  const obj = raw as Record<string, unknown>;
  return {
    bestScore: Math.max(nonNegInt(obj.bestScore), nonNegInt(fallbackScore)),
    bestStage: Math.max(nonNegInt(obj.bestStage), nonNegInt(fallbackStage)),
  };
}

export function sanitizeClassicRecord(raw: unknown): ClassicRecord {
  if (typeof raw !== 'object' || raw === null) return { ...DEFAULT_CLASSIC_RECORD };
  const obj = raw as Record<string, unknown>;
  return {
    bestScore: nonNegInt(obj.bestScore),
    bestLines: nonNegInt(obj.bestLines),
    bestCombo: nonNegInt(obj.bestCombo),
  };
}

export function sanitizeDailyRecord(dateKey: string, raw: unknown): DailyRecord | null {
  if (!isDailyDateKey(dateKey) || typeof raw !== 'object' || raw === null) return null;
  const obj = raw as Record<string, unknown>;
  const hasOfficial = typeof obj.officialScore === 'number' && Number.isFinite(obj.officialScore) && obj.officialScore >= 0;
  const officialScore = hasOfficial ? Math.floor(obj.officialScore as number) : null;
  const officialStage = hasOfficial ? Math.max(1, nonNegInt(obj.officialStage)) : null;
  const bestScore = Math.max(nonNegInt(obj.bestScore), officialScore ?? 0);
  const bestStage = Math.max(nonNegInt(obj.bestStage), officialStage ?? 0);
  const attempts = Math.max(nonNegInt(obj.attempts), hasOfficial ? 1 : 0);
  return { dateKey, officialScore, officialStage, bestScore, bestStage, attempts };
}

export function pruneDailyRecords(map: DailyRecordsMap): DailyRecordsMap {
  const keys = Object.keys(map).filter(isDailyDateKey).sort((a, b) => b.localeCompare(a));
  const pruned: Record<string, DailyRecord> = {};
  for (let i = 0; i < Math.min(keys.length, MAX_STORED_DAILY_DAYS); i += 1) {
    const key = keys[i]!;
    const rec = map[key];
    if (rec) pruned[key] = rec;
  }
  return pruned;
}

export function sanitizeDailyRecordsMap(raw: unknown): DailyRecordsMap {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const entries: Record<string, DailyRecord> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const clean = sanitizeDailyRecord(key, val);
    if (clean) entries[key] = clean;
  }
  return pruneDailyRecords(entries);
}

export function parsePersistedState(rawJson: string | null | undefined): PersistedState {
  if (typeof rawJson !== 'string' || rawJson.trim().length === 0) return createDefaultState();
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (typeof parsed !== 'object' || parsed === null) return createDefaultState();
    const r = parsed as Record<string, unknown>;
    const legacyBest = nonNegInt(r.bestScore);
    const legacyStage = nonNegInt(r.bestStage);
    const rawRec = typeof r.records === 'object' && r.records !== null ? (r.records as Record<string, unknown>) : null;
    const normal = sanitizeModeRecord(rawRec?.NORMAL, legacyBest, legacyStage);
    const hard = sanitizeModeRecord(rawRec?.HARD, 0, 0);
    return {
      version: STORAGE_SCHEMA_VERSION,
      bestScore: normal.bestScore,
      bestStage: normal.bestStage,
      records: { NORMAL: normal, HARD: hard },
      classicRecord: sanitizeClassicRecord(r.classicRecord),
      dailyRecords: sanitizeDailyRecordsMap(r.dailyRecords),
      settings: sanitizeSettings(r.settings),
      playerProfile: sanitizePlayerProfile(r.playerProfile),
      pendingSubmissions: sanitizePendingSubmissions(r.pendingSubmissions),
      entitlement: sanitizeEntitlementState(r.entitlement),
    };
  } catch {
    return createDefaultState();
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
    classicRecord: sanitizeClassicRecord(state.classicRecord),
    dailyRecords: pruneDailyRecords(state.dailyRecords ?? {}),
    settings: sanitizeSettings(state.settings),
    playerProfile: sanitizePlayerProfile(state.playerProfile),
    pendingSubmissions: sanitizePendingSubmissions(state.pendingSubmissions),
    entitlement: sanitizeEntitlementState(state.entitlement),
  });
}
