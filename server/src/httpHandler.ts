import { formatDailyDateKey, isDailyDateKey } from '../../src/core/gameModes';
import { verifyRunReplay } from '../../src/core/runReplay';
import {
  DEFAULT_COUNTRY_CODE,
  DEFAULT_NICKNAME,
  isLeaderboardBoard,
  isLeaderboardScope,
  normalizeCountryCode,
  normalizeNickname,
  normalizePlayerId,
  type ScoreSubmitResult,
} from '../../src/shared/leaderboardTypes';
import type { LeaderboardStore } from './store';

export const MAX_REQUEST_BODY_BYTES = 256 * 1024;
const DEFAULT_RATE_WINDOW_MS = 60_000;
const DEFAULT_MAX_SUBMITS_PER_WINDOW = 20;

export interface ApiRequest {
  readonly method: string;
  readonly url: string;
  readonly body?: string;
  readonly clientIp?: string;
  readonly nowMs?: number;
}

export interface ApiResponse {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
}

export interface HttpHandlerOptions {
  readonly store: LeaderboardStore;
  readonly corsOrigin?: string;
  readonly maxSubmitsPerMinute?: number;
  readonly onMutate?: () => void;
}

function jsonResponse(status: number, payload: unknown, corsOrigin: string): ApiResponse {
  return {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': corsOrigin,
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'access-control-allow-headers': 'content-type',
      'cache-control': 'no-store',
    },
    body: JSON.stringify(payload),
  };
}

class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly maxHits: number;
  private readonly windowMs: number;

  constructor(maxHits = DEFAULT_MAX_SUBMITS_PER_WINDOW, windowMs = DEFAULT_RATE_WINDOW_MS) {
    this.maxHits = maxHits;
    this.windowMs = windowMs;
  }

  allow(key: string, nowMs: number): boolean {
    const cutoff = nowMs - this.windowMs;
    const prev = this.hits.get(key) ?? [];
    const recent = prev.filter((ts) => ts > cutoff);
    if (recent.length >= this.maxHits) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(nowMs);
    this.hits.set(key, recent);
    if (this.hits.size > 2000) this.hits.clear();
    return true;
  }
}

/**
 * Pure Web-standard HTTP router for BLOCKTRO Online Leaderboard + Replay Verification.
 * Runs identically in Node HTTP server (VPS Docker) and Vitest integration tests.
 */
export function createLeaderboardHttpHandler(options: HttpHandlerOptions): (req: ApiRequest) => ApiResponse {
  const corsOrigin = options.corsOrigin ?? '*';
  const limiter = new SlidingWindowLimiter(options.maxSubmitsPerMinute ?? DEFAULT_MAX_SUBMITS_PER_WINDOW);
  const startedAtMs = Date.now();

  return (req: ApiRequest): ApiResponse => {
    const method = req.method.toUpperCase();
    const nowMs = req.nowMs ?? Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (method === 'OPTIONS') {
      return {
        status: 204,
        headers: {
          'access-control-allow-origin': corsOrigin,
          'access-control-allow-methods': 'GET,POST,OPTIONS',
          'access-control-allow-headers': 'content-type',
        },
        body: '',
      };
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(req.url, 'http://blocktro.local');
    } catch {
      return jsonResponse(400, { ok: false, error: 'Invalid request URL' }, corsOrigin);
    }

    const pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';

    if (method === 'GET' && (pathname === '/health' || pathname === '/api/v1/health')) {
      return jsonResponse(200, {
        ok: true,
        service: 'blocktro-leaderboard-api',
        totalRecords: options.store.getTotalRecords(),
        uptimeSeconds: Math.max(0, Math.floor((nowMs - startedAtMs) / 1000)),
        timestamp: nowIso,
      }, corsOrigin);
    }

    if (method === 'GET' && pathname === '/api/v1/leaderboard') {
      const rawBoard = (parsedUrl.searchParams.get('board') ?? 'DAILY').toUpperCase();
      const rawScope = (parsedUrl.searchParams.get('scope') ?? 'GLOBAL').toUpperCase();
      if (!isLeaderboardBoard(rawBoard)) {
        return jsonResponse(400, { ok: false, error: 'Invalid board parameter' }, corsOrigin);
      }
      if (!isLeaderboardScope(rawScope)) {
        return jsonResponse(400, { ok: false, error: 'Invalid scope parameter' }, corsOrigin);
      }

      const rawDate = parsedUrl.searchParams.get('date');
      const dailyDateKey = rawBoard === 'DAILY'
        ? (isDailyDateKey(rawDate) ? rawDate : formatDailyDateKey(new Date(nowMs)))
        : null;
      const rawFriends = parsedUrl.searchParams.get('friends') ?? '';
      const friendIds = rawFriends ? rawFriends.split(',').slice(0, 60) : [];
      const limit = Number(parsedUrl.searchParams.get('limit') ?? '100');

      const data = options.store.queryLeaderboard({
        board: rawBoard,
        scope: rawScope,
        countryCode: parsedUrl.searchParams.get('country'),
        dailyDateKey,
        friendIds,
        playerId: parsedUrl.searchParams.get('playerId'),
        limit: Number.isFinite(limit) ? limit : 100,
        nowIso,
      });
      return jsonResponse(200, data, corsOrigin);
    }

    if (method === 'POST' && pathname === '/api/v1/scores') {
      const rateKey = req.clientIp ?? 'unknown';
      if (!limiter.allow(rateKey, nowMs)) {
        return jsonResponse(429, { ok: false, status: 'rejected', message: 'Rate limit exceeded' } satisfies ScoreSubmitResult, corsOrigin);
      }

      const body = req.body ?? '';
      if (body.length > MAX_REQUEST_BODY_BYTES) {
        return jsonResponse(413, { ok: false, status: 'rejected', message: 'Payload too large' } satisfies ScoreSubmitResult, corsOrigin);
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(body);
      } catch {
        return jsonResponse(400, { ok: false, status: 'rejected', message: 'Invalid JSON body' } satisfies ScoreSubmitResult, corsOrigin);
      }
      if (typeof parsed !== 'object' || parsed === null) {
        return jsonResponse(400, { ok: false, status: 'rejected', message: 'Expected JSON object' } satisfies ScoreSubmitResult, corsOrigin);
      }

      const obj = parsed as Record<string, unknown>;
      const playerId = normalizePlayerId(obj.playerId);
      if (!playerId) {
        return jsonResponse(400, { ok: false, status: 'rejected', message: 'Invalid playerId' } satisfies ScoreSubmitResult, corsOrigin);
      }
      const nickname = normalizeNickname(obj.nickname, DEFAULT_NICKNAME);
      const countryCode = normalizeCountryCode(obj.countryCode, DEFAULT_COUNTRY_CODE);
      const claimedScore = typeof obj.claimedScore === 'number' && Number.isFinite(obj.claimedScore) ? obj.claimedScore : undefined;

      const verified = verifyRunReplay(obj.replay, { claimedScore, requireRunOver: true });
      if (!verified.ok || !verified.board || verified.verifiedScore === undefined || verified.seed === undefined) {
        return jsonResponse(422, {
          ok: false,
          status: 'rejected',
          message: verified.message,
        } satisfies ScoreSubmitResult, corsOrigin);
      }

      if (obj.board !== undefined && obj.board !== verified.board) {
        return jsonResponse(422, {
          ok: false,
          status: 'rejected',
          message: `Board mismatch: claimed ${String(obj.board)} vs replay ${verified.board}`,
        } satisfies ScoreSubmitResult, corsOrigin);
      }

      const outcome = options.store.upsertVerifiedScore({
        board: verified.board,
        dailyDateKey: verified.dailyDateKey ?? null,
        playerId,
        nickname,
        countryCode,
        score: verified.verifiedScore,
        stage: verified.verifiedStage ?? 1,
        lines: verified.verifiedLines ?? 0,
        seed: verified.seed,
        nowIso,
      });
      options.onMutate?.();

      const result: ScoreSubmitResult = {
        ok: true,
        status: 'verified',
        message: outcome.dailyLocked ? 'Daily official score already locked' : 'Score verified and ranked',
        verifiedScore: verified.verifiedScore,
        globalRank: outcome.globalRank,
        countryRank: outcome.countryRank,
        isPersonalBest: outcome.isPersonalBest,
        dailyLocked: outcome.dailyLocked,
      };
      return jsonResponse(200, result, corsOrigin);
    }

    if (method === 'POST' && pathname === '/api/v1/profile') {
      let parsed: unknown;
      try {
        parsed = JSON.parse(req.body ?? '');
      } catch {
        return jsonResponse(400, { ok: false, error: 'Invalid JSON body' }, corsOrigin);
      }
      if (typeof parsed !== 'object' || parsed === null) {
        return jsonResponse(400, { ok: false, error: 'Expected JSON object' }, corsOrigin);
      }
      const obj = parsed as Record<string, unknown>;
      const playerId = normalizePlayerId(obj.playerId);
      if (!playerId) return jsonResponse(400, { ok: false, error: 'Invalid playerId' }, corsOrigin);
      const updatedCount = options.store.updatePlayerProfile(
        playerId,
        normalizeNickname(obj.nickname, DEFAULT_NICKNAME),
        normalizeCountryCode(obj.countryCode, DEFAULT_COUNTRY_CODE),
        nowIso,
      );
      if (updatedCount > 0) options.onMutate?.();
      return jsonResponse(200, { ok: true, updatedCount }, corsOrigin);
    }

    return jsonResponse(404, { ok: false, error: 'Not found' }, corsOrigin);
  };
}
