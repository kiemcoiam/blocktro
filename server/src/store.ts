import {
  DEFAULT_COUNTRY_CODE,
  DEFAULT_NICKNAME,
  normalizeCountryCode,
  normalizeNickname,
  normalizePlayerId,
  type LeaderboardBoard,
  type LeaderboardEntry,
  type LeaderboardResponse,
  type LeaderboardScope,
} from '../../src/shared/leaderboardTypes';

export const LEADERBOARD_SNAPSHOT_VERSION = 1;
export const DEFAULT_LEADERBOARD_LIMIT = 100;
export const MAX_LEADERBOARD_LIMIT = 100;

export interface StoredLeaderboardRecord {
  readonly key: string;
  readonly board: LeaderboardBoard;
  readonly periodKey: string;
  readonly playerId: string;
  readonly nickname: string;
  readonly countryCode: string;
  readonly score: number;
  readonly stage: number;
  readonly lines: number;
  readonly seed: number;
  readonly verified: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface UpsertVerifiedScoreInput {
  readonly board: LeaderboardBoard;
  readonly dailyDateKey: string | null;
  readonly playerId: string;
  readonly nickname: string;
  readonly countryCode: string;
  readonly score: number;
  readonly stage: number;
  readonly lines: number;
  readonly seed: number;
  readonly nowIso?: string;
}

export interface UpsertScoreOutcome {
  readonly stored: StoredLeaderboardRecord;
  readonly isPersonalBest: boolean;
  readonly dailyLocked: boolean;
  readonly globalRank: number;
  readonly countryRank: number;
}

export interface LeaderboardQueryInput {
  readonly board: LeaderboardBoard;
  readonly scope: LeaderboardScope;
  readonly countryCode?: string | null;
  readonly dailyDateKey?: string | null;
  readonly friendIds?: readonly string[];
  readonly playerId?: string | null;
  readonly limit?: number;
  readonly nowIso?: string;
}

export interface LeaderboardStoreSnapshot {
  readonly version: typeof LEADERBOARD_SNAPSHOT_VERSION;
  readonly records: readonly StoredLeaderboardRecord[];
}

export interface LeaderboardStore {
  upsertVerifiedScore(input: UpsertVerifiedScoreInput): UpsertScoreOutcome;
  queryLeaderboard(input: LeaderboardQueryInput): LeaderboardResponse;
  updatePlayerProfile(playerId: string, nickname: string, countryCode: string, nowIso?: string): number;
  getTotalRecords(): number;
  exportSnapshot(): LeaderboardStoreSnapshot;
  importSnapshot(snapshot: unknown): number;
}

function resolvePeriodKey(board: LeaderboardBoard, dailyDateKey?: string | null): string {
  return board === 'DAILY' ? (dailyDateKey && /^\d{8}$/.test(dailyDateKey) ? dailyDateKey : '00000000') : 'ALL';
}

function makeRecordKey(board: LeaderboardBoard, periodKey: string, playerId: string): string {
  return `${board}:${periodKey}:${playerId}`;
}

function compareRecords(a: StoredLeaderboardRecord, b: StoredLeaderboardRecord): number {
  if (b.score !== a.score) return b.score - a.score;
  if (b.stage !== a.stage) return b.stage - a.stage;
  if (b.lines !== a.lines) return b.lines - a.lines;
  return a.createdAt.localeCompare(b.createdAt);
}

function toEntry(record: StoredLeaderboardRecord, rank: number): LeaderboardEntry {
  return {
    rank,
    playerId: record.playerId,
    nickname: record.nickname,
    countryCode: record.countryCode,
    score: record.score,
    stage: record.stage,
    lines: record.lines,
    seed: record.seed,
    verified: record.verified,
    createdAt: record.createdAt,
  };
}

/**
 * Deterministic in-memory leaderboard store with JSON snapshot export/import
 * for atomic disk persistence on VPS and fast unit/integration tests.
 */
export class MemoryLeaderboardStore implements LeaderboardStore {
  private readonly records = new Map<string, StoredLeaderboardRecord>();

  upsertVerifiedScore(input: UpsertVerifiedScoreInput): UpsertScoreOutcome {
    const nowIso = input.nowIso ?? new Date().toISOString();
    const periodKey = resolvePeriodKey(input.board, input.dailyDateKey);
    const playerId = normalizePlayerId(input.playerId) ?? 'BLK-ANON01';
    const nickname = normalizeNickname(input.nickname, DEFAULT_NICKNAME);
    const countryCode = normalizeCountryCode(input.countryCode, DEFAULT_COUNTRY_CODE);
    const key = makeRecordKey(input.board, periodKey, playerId);
    const existing = this.records.get(key);

    let stored: StoredLeaderboardRecord;
    let isPersonalBest = false;
    let dailyLocked = false;

    if (input.board === 'DAILY' && existing) {
      // Official Daily leaderboard locks the first completed verified run per day.
      dailyLocked = true;
      stored = { ...existing, nickname, countryCode, updatedAt: nowIso };
      this.records.set(key, stored);
    } else if (!existing || input.score > existing.score || (input.score === existing.score && input.stage > existing.stage)) {
      isPersonalBest = true;
      stored = {
        key,
        board: input.board,
        periodKey,
        playerId,
        nickname,
        countryCode,
        score: Math.max(0, Math.floor(input.score)),
        stage: Math.max(1, Math.floor(input.stage)),
        lines: Math.max(0, Math.floor(input.lines)),
        seed: input.seed,
        verified: true,
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      this.records.set(key, stored);
    } else {
      stored = { ...existing, nickname, countryCode, updatedAt: nowIso };
      this.records.set(key, stored);
    }

    const globalSorted = this.getSortedBoardRecords(input.board, periodKey);
    const globalRank = globalSorted.findIndex((r) => r.playerId === playerId) + 1;
    const countrySorted = globalSorted.filter((r) => r.countryCode === countryCode);
    const countryRank = countrySorted.findIndex((r) => r.playerId === playerId) + 1;

    return { stored, isPersonalBest, dailyLocked, globalRank, countryRank };
  }

  queryLeaderboard(input: LeaderboardQueryInput): LeaderboardResponse {
    const periodKey = resolvePeriodKey(input.board, input.dailyDateKey);
    const limit = Math.max(1, Math.min(MAX_LEADERBOARD_LIMIT, Math.floor(input.limit ?? DEFAULT_LEADERBOARD_LIMIT)));
    const playerId = input.playerId ? normalizePlayerId(input.playerId) : null;
    const countryCode = input.scope === 'COUNTRY' ? normalizeCountryCode(input.countryCode, DEFAULT_COUNTRY_CODE) : null;

    let sorted = this.getSortedBoardRecords(input.board, periodKey);
    if (input.scope === 'COUNTRY' && countryCode) {
      sorted = sorted.filter((r) => r.countryCode === countryCode);
    } else if (input.scope === 'FRIENDS') {
      const allowed = new Set<string>();
      if (playerId) allowed.add(playerId);
      for (const rawId of input.friendIds ?? []) {
        const clean = normalizePlayerId(rawId);
        if (clean) allowed.add(clean);
      }
      sorted = sorted.filter((r) => allowed.has(r.playerId));
    }

    const entries: LeaderboardEntry[] = [];
    const maxCount = Math.min(sorted.length, limit);
    for (let i = 0; i < maxCount; i += 1) {
      entries.push(toEntry(sorted[i]!, i + 1));
    }

    let myEntry: LeaderboardEntry | null = null;
    if (playerId) {
      const idx = sorted.findIndex((r) => r.playerId === playerId);
      if (idx >= 0) myEntry = toEntry(sorted[idx]!, idx + 1);
    }

    return {
      board: input.board,
      scope: input.scope,
      countryCode,
      dailyDateKey: input.board === 'DAILY' ? periodKey : null,
      entries,
      myEntry,
      totalPlayers: sorted.length,
      source: 'online',
      updatedAt: input.nowIso ?? new Date().toISOString(),
    };
  }

  updatePlayerProfile(rawPlayerId: string, rawNickname: string, rawCountryCode: string, nowIso = new Date().toISOString()): number {
    const playerId = normalizePlayerId(rawPlayerId);
    if (!playerId) return 0;
    const nickname = normalizeNickname(rawNickname, DEFAULT_NICKNAME);
    const countryCode = normalizeCountryCode(rawCountryCode, DEFAULT_COUNTRY_CODE);
    let updated = 0;
    for (const [key, rec] of this.records.entries()) {
      if (rec.playerId !== playerId) continue;
      this.records.set(key, { ...rec, nickname, countryCode, updatedAt: nowIso });
      updated += 1;
    }
    return updated;
  }

  getTotalRecords(): number {
    return this.records.size;
  }

  exportSnapshot(): LeaderboardStoreSnapshot {
    return {
      version: LEADERBOARD_SNAPSHOT_VERSION,
      records: Array.from(this.records.values()),
    };
  }

  importSnapshot(raw: unknown): number {
    this.records.clear();
    if (typeof raw !== 'object' || raw === null) return 0;
    const obj = raw as Record<string, unknown>;
    if (obj.version !== LEADERBOARD_SNAPSHOT_VERSION || !Array.isArray(obj.records)) return 0;
    let count = 0;
    for (const entry of obj.records) {
      if (typeof entry !== 'object' || entry === null) continue;
      const r = entry as Record<string, unknown>;
      const playerId = normalizePlayerId(r.playerId);
      const board = r.board;
      if (
        !playerId ||
        (board !== 'DAILY' && board !== 'CLASSIC' && board !== 'NORMAL' && board !== 'HARD') ||
        typeof r.periodKey !== 'string' ||
        typeof r.score !== 'number' ||
        !Number.isFinite(r.score)
      ) continue;
      const key = makeRecordKey(board, r.periodKey, playerId);
      this.records.set(key, {
        key,
        board,
        periodKey: r.periodKey,
        playerId,
        nickname: normalizeNickname(r.nickname, DEFAULT_NICKNAME),
        countryCode: normalizeCountryCode(r.countryCode, DEFAULT_COUNTRY_CODE),
        score: Math.max(0, Math.floor(r.score)),
        stage: typeof r.stage === 'number' && Number.isFinite(r.stage) ? Math.max(1, Math.floor(r.stage)) : 1,
        lines: typeof r.lines === 'number' && Number.isFinite(r.lines) ? Math.max(0, Math.floor(r.lines)) : 0,
        seed: typeof r.seed === 'number' && Number.isFinite(r.seed) ? r.seed : 1,
        verified: r.verified !== false,
        createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
        updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : new Date().toISOString(),
      });
      count += 1;
    }
    return count;
  }

  private getSortedBoardRecords(board: LeaderboardBoard, periodKey: string): StoredLeaderboardRecord[] {
    const list: StoredLeaderboardRecord[] = [];
    for (const rec of this.records.values()) {
      if (rec.board === board && rec.periodKey === periodKey) list.push(rec);
    }
    list.sort(compareRecords);
    return list;
  }
}
