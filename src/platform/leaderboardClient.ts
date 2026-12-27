import { formatDailyDateKey } from '../core/gameModes';
import {
  MAX_PENDING_SUBMISSIONS, normalizePlayerId, type GameCenterBridge, type LeaderboardBoard, type LeaderboardEntry,
  type LeaderboardResponse, type LeaderboardScope, type PendingScoreSubmission, type PlayerProfile, type RunReplayPayload,
  type ScoreSubmitPayload, type ScoreSubmitResult,
} from '../shared/leaderboardTypes';
import type { StorageService } from './storage';

export { buildChallengeShareText, buildChallengeShareUrl, copyTextToClipboard, parseChallengeFromUrl, shareOrCopyChallenge, type ChallengeLinkParams } from './challengeShare';

export const LEADERBOARD_REQUEST_TIMEOUT_MS = 6000;
export interface FetchLikeResponse { readonly ok: boolean; readonly status: number; json(): Promise<unknown>; }
export type FetchLike = (input: string, init?: RequestInit) => Promise<FetchLikeResponse>;
export interface LeaderboardClientOptions {
  readonly storage: StorageService; readonly apiBaseUrl?: string | null;
  readonly fetchImpl?: FetchLike | null; readonly timeoutMs?: number; readonly gameCenterBridge?: GameCenterBridge | null;
}
export interface SubmitRunInput {
  readonly board: LeaderboardBoard; readonly dailyDateKey: string | null; readonly claimedScore: number;
  readonly stageReached: number; readonly linesCleared: number; readonly replay: RunReplayPayload;
}
export interface FetchBoardOptions {
  readonly board: LeaderboardBoard; readonly scope: LeaderboardScope; readonly countryCode?: string;
  readonly dailyDateKey?: string | null; readonly limit?: number;
}
export interface LeaderboardClient {
  isConfigured(): boolean; getApiBaseUrl(): string | null;
  fetchLeaderboard(options: FetchBoardOptions): Promise<LeaderboardResponse>;
  submitRun(input: SubmitRunInput): Promise<ScoreSubmitResult>;
  flushPendingSubmissions(): Promise<number>;
  syncProfile(profile: PlayerProfile): Promise<boolean>;
}

export function createNoopGameCenterBridge(): GameCenterBridge {
  return {
    isAvailable: () => false,
    submitScore: async () => false,
    openNativeLeaderboard: async () => false,
  };
}

export function resolveConfiguredApiUrl(override?: string | null): string | null {
  const raw = override !== undefined ? override : (import.meta.env?.VITE_LEADERBOARD_API_URL ?? '');
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
}

function buildOfflineLeaderboard(storage: StorageService, options: FetchBoardOptions): LeaderboardResponse {
  const profile = storage.getPlayerProfile();
  const dateKey = options.board === 'DAILY' ? (options.dailyDateKey ?? formatDailyDateKey()) : null;
  const entries: LeaderboardEntry[] = [];
  let myScore = 0;
  let myStage = 1;
  let myLines = 0;
  let mySeed = dateKey ? Number(dateKey) : 0;

  if (options.board === 'CLASSIC') {
    const rec = storage.getClassicRecord();
    myScore = rec.bestScore;
    myLines = rec.bestLines;
  } else if (options.board === 'DAILY' && dateKey) {
    const rec = storage.getDailyRecord(dateKey);
    myScore = rec?.officialScore ?? rec?.bestScore ?? 0;
    myStage = rec?.officialStage ?? rec?.bestStage ?? 1;
  } else if (options.board === 'NORMAL' || options.board === 'HARD') {
    const rec = storage.getModeRecord(options.board);
    myScore = rec.bestScore;
    myStage = Math.max(1, rec.bestStage);
  }

  for (const pending of storage.getPendingSubmissions()) {
    if (pending.board !== options.board) continue;
    if (options.board === 'DAILY' && pending.dailyDateKey !== dateKey) continue;
    if (pending.claimedScore >= myScore) {
      myScore = pending.claimedScore;
      myStage = pending.stageReached;
      myLines = pending.linesCleared;
      mySeed = pending.replay.seed;
    }
  }

  const targetCountry = options.scope === 'COUNTRY' ? (options.countryCode ?? profile.countryCode) : null;
  const includeSelf = myScore > 0 && (options.scope !== 'COUNTRY' || targetCountry === profile.countryCode);

  if (includeSelf) {
    entries.push({
      rank: 1,
      playerId: profile.playerId,
      nickname: profile.nickname,
      countryCode: profile.countryCode,
      score: myScore,
      stage: myStage,
      lines: myLines,
      seed: mySeed,
      verified: false,
      createdAt: new Date().toISOString(),
    });
  }

  return {
    board: options.board,
    scope: options.scope,
    countryCode: targetCountry,
    dailyDateKey: dateKey,
    entries,
    myEntry: entries[0] ?? null,
    totalPlayers: entries.length,
    source: 'offline',
    updatedAt: new Date().toISOString(),
  };
}

export function createLeaderboardClient(options: LeaderboardClientOptions): LeaderboardClient {
  const baseUrl = resolveConfiguredApiUrl(options.apiBaseUrl);
  const fetchFn: FetchLike | null =
    options.fetchImpl !== undefined
      ? options.fetchImpl
      : (typeof globalThis.fetch === 'function' ? ((input, init) => globalThis.fetch(input, init)) : null);
  const timeoutMs = options.timeoutMs ?? LEADERBOARD_REQUEST_TIMEOUT_MS;
  const gameCenter = options.gameCenterBridge ?? createNoopGameCenterBridge();

  const requestJson = async (path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: unknown }> => {
    if (!baseUrl || !fetchFn) throw new Error('OFFLINE_UNCONFIGURED');
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetchFn(`${baseUrl}${path}`, { ...init, signal: controller?.signal });
      const data = await res.json().catch(() => null);
      return { ok: res.ok, status: res.status, data };
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  const enqueueOffline = (input: SubmitRunInput): void => {
    const prev = options.storage.getPendingSubmissions();
    const entry: PendingScoreSubmission = {
      id: `${input.board}-${Date.now()}-${Math.floor(input.claimedScore)}`,
      board: input.board,
      dailyDateKey: input.dailyDateKey,
      claimedScore: input.claimedScore,
      stageReached: input.stageReached,
      linesCleared: input.linesCleared,
      createdAt: new Date().toISOString(),
      replay: input.replay,
    };
    const next = [...prev, entry].slice(-MAX_PENDING_SUBMISSIONS);
    options.storage.setPendingSubmissions(next);
  };

  const postSubmission = async (payload: ScoreSubmitPayload): Promise<ScoreSubmitResult> => {
    const res = await requestJson('/api/v1/scores', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = res.data as Partial<ScoreSubmitResult> | null;
    if (res.ok && body && body.ok) {
      return {
        ok: true,
        status: 'verified',
        message: body.message ?? 'Verified',
        verifiedScore: body.verifiedScore,
        globalRank: body.globalRank ?? null,
        countryRank: body.countryRank ?? null,
        isPersonalBest: body.isPersonalBest,
        dailyLocked: body.dailyLocked,
      };
    }
    return {
      ok: false,
      status: 'rejected',
      message: body?.message ?? `HTTP ${res.status}`,
    };
  };

  const flushPendingSubmissions = async (): Promise<number> => {
    if (!baseUrl || !fetchFn) return 0;
    const queue = options.storage.getPendingSubmissions();
    if (queue.length === 0) return 0;
    const profile = options.storage.getPlayerProfile();
    const remaining: PendingScoreSubmission[] = [];
    let flushed = 0;

    for (const item of queue) {
      try {
        const res = await postSubmission({
          playerId: profile.playerId,
          nickname: profile.nickname,
          countryCode: profile.countryCode,
          board: item.board,
          dailyDateKey: item.dailyDateKey,
          claimedScore: item.claimedScore,
          replay: item.replay,
        });
        if (res.ok) flushed += 1;
        else if (res.status !== 'rejected') remaining.push(item);
      } catch {
        remaining.push(item);
      }
    }
    if (remaining.length !== queue.length) options.storage.setPendingSubmissions(remaining);
    return flushed;
  };

  return {
    isConfigured: () => baseUrl !== null,
    getApiBaseUrl: () => baseUrl,
    async fetchLeaderboard(opts: FetchBoardOptions): Promise<LeaderboardResponse> {
      if (!baseUrl || !fetchFn) return buildOfflineLeaderboard(options.storage, opts);
      try {
        await flushPendingSubmissions();
        const profile = options.storage.getPlayerProfile();
        const params = new URLSearchParams({
          board: opts.board,
          scope: opts.scope,
          playerId: profile.playerId,
          limit: String(opts.limit ?? 100),
        });
        if (opts.scope === 'COUNTRY') params.set('country', opts.countryCode ?? profile.countryCode);
        if (opts.scope === 'FRIENDS' && profile.friendIds.length > 0) {
          params.set('friends', profile.friendIds.map((id) => normalizePlayerId(id)).filter(Boolean).join(','));
        }
        if (opts.board === 'DAILY') params.set('date', opts.dailyDateKey ?? formatDailyDateKey());

        const res = await requestJson(`/api/v1/leaderboard?${params.toString()}`, { method: 'GET' });
        if (!res.ok || typeof res.data !== 'object' || res.data === null) {
          return buildOfflineLeaderboard(options.storage, opts);
        }
        return { ...(res.data as LeaderboardResponse), source: 'online' };
      } catch {
        return buildOfflineLeaderboard(options.storage, opts);
      }
    },
    async submitRun(input: SubmitRunInput): Promise<ScoreSubmitResult> {
      if (gameCenter.isAvailable()) void gameCenter.submitScore(input.board, input.claimedScore).catch(() => false);
      if (!baseUrl || !fetchFn) {
        enqueueOffline(input);
        return { ok: false, status: 'queued_offline', message: 'Offline fallback: queued locally' };
      }
      const profile = options.storage.getPlayerProfile();
      try {
        const res = await postSubmission({
          playerId: profile.playerId,
          nickname: profile.nickname,
          countryCode: profile.countryCode,
          board: input.board,
          dailyDateKey: input.dailyDateKey,
          claimedScore: input.claimedScore,
          replay: input.replay,
        });
        if (res.ok) void flushPendingSubmissions();
        return res;
      } catch {
        enqueueOffline(input);
        return { ok: false, status: 'queued_offline', message: 'Network error: queued locally' };
      }
    },
    flushPendingSubmissions,
    async syncProfile(profile: PlayerProfile): Promise<boolean> {
      if (!baseUrl || !fetchFn) return false;
      try {
        const res = await requestJson('/api/v1/profile', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            playerId: profile.playerId,
            nickname: profile.nickname,
            countryCode: profile.countryCode,
          }),
        });
        return res.ok;
      } catch {
        return false;
      }
    },
  };
}
