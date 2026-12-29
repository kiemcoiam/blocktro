import { describe, expect, it } from 'vitest';
import { createLeaderboardHttpHandler } from '../server/src/httpHandler';
import { MemoryLeaderboardStore } from '../server/src/store';
import { getDailyChallengeInfo } from '../src/core/gameModes';
import { getPieceById } from '../src/core/pieces';
import { RunController } from '../src/core/runController';
import { RunReplayRecorder, verifyRunReplay } from '../src/core/runReplay';
import {
  buildChallengeShareText,
  buildChallengeShareUrl,
  createLeaderboardClient,
  parseChallengeFromUrl,
  type FetchLike,
} from '../src/platform/leaderboardClient';
import { createMemoryStorageAdapter, createStorageService } from '../src/platform/storage';
import { getLeaderboardBoardLabel, getLeaderboardScopeLabel, getLeaderboardStrings } from '../src/shared/leaderboardI18n';
import { LEADERBOARD_BOARDS, LEADERBOARD_SCOPES, type LeaderboardResponse, type ScoreSubmitResult } from '../src/shared/leaderboardTypes';
import type { DifficultyMode, GameMode } from '../src/shared/types';

/** Plays a deterministic full game until RUN_OVER using valid moves and records every action. */
function playDeterministicRunToEnd(config: {
  seed: number;
  gameMode: GameMode;
  difficulty: DifficultyMode;
  dailyDateKey?: string | null;
  maxMoves?: number;
}) {
  const controller = new RunController({
    seed: config.seed,
    gameMode: config.gameMode,
    difficulty: config.difficulty,
    dailyDateKey: config.dailyDateKey ?? null,
  });
  const recorder = new RunReplayRecorder();
  const init = controller.getState();
  recorder.reset({
    gameMode: init.gameMode,
    difficulty: init.difficulty,
    seed: init.seed,
    dailyDateKey: init.dailyDateKey,
  });

  const maxMoves = config.maxMoves ?? 600;
  let moves = 0;

  while (controller.getPhase() !== 'RUN_OVER' && moves < maxMoves) {
    const state = controller.getState();
    if (state.phase === 'STAGE_CLEARED') {
      const offer = state.buffs.pendingOffers[0];
      if (offer && controller.pickReward(offer.cardId)) {
        recorder.recordPickReward(offer.cardId);
      } else if (controller.advanceToNextStage()) {
        recorder.recordSkipReward();
      }
      continue;
    }

    if (state.objective.config.type === 'TIME_ATTACK' && moves > 15) {
      const rem = controller.getRemainingTimeSeconds() ?? 1;
      const dt = rem + 0.5;
      const timedOut = controller.tickTimer(dt);
      recorder.recordTimerTick(dt, timedOut);
      break;
    }

    let placed = false;
    const board = controller.getBoard();
    for (let slot = 0; slot < 3 && !placed; slot += 1) {
      const piece = controller.getTraySlot(slot);
      if (!piece) continue;
      const def = getPieceById(piece.defId);
      for (let r = 0; r < 8 && !placed; r += 1) {
        for (let c = 0; c < 8 && !placed; c += 1) {
          if (board.canPlacePiece(def, r, c)) {
            const res = controller.placePiece(slot, r, c);
            if (res.ok) {
              recorder.recordPlace(slot, r, c);
              placed = true;
              moves += 1;
            }
          }
        }
      }
    }

    if (!placed) {
      if (controller.getState().buffs.rerollCharges > 0 && controller.useReroll()) {
        recorder.recordReroll();
        continue;
      }
      if (controller.getState().buffs.bombCharges > 0) {
        const res = controller.useBomb(3, 3);
        if (res.ok) {
          recorder.recordBomb(3, 3);
          continue;
        }
      }
      break;
    }
  }

  return { state: controller.getState(), replay: recorder.exportPayload() };
}

function createHandlerFetch(handler: ReturnType<typeof createLeaderboardHttpHandler>): FetchLike {
  return async (input: string, init?: RequestInit) => {
    const res = handler({
      method: init?.method ?? 'GET',
      url: input,
      body: typeof init?.body === 'string' ? init.body : '',
      clientIp: '127.0.0.1',
    });
    return {
      ok: res.status >= 200 && res.status < 300,
      status: res.status,
      json: async () => (res.body ? JSON.parse(res.body) : null),
    };
  };
}

describe('M4.8 Online Leaderboard & Replay Anti-Cheat', () => {
  it('verifies authentic CLASSIC, NORMAL, HARD and DAILY replays with exact authoritative score', () => {
    const daily = getDailyChallengeInfo(new Date(2026, 11, 27));
    const cases: Array<{ seed: number; gameMode: GameMode; difficulty: DifficultyMode; dailyDateKey: string | null }> = [
      { seed: 777123, gameMode: 'CLASSIC', difficulty: 'NORMAL', dailyDateKey: null },
      { seed: 424242, gameMode: 'ROGUELITE', difficulty: 'NORMAL', dailyDateKey: null },
      { seed: 999888, gameMode: 'ROGUELITE', difficulty: 'HARD', dailyDateKey: null },
      { seed: daily.seed, gameMode: 'DAILY', difficulty: 'NORMAL', dailyDateKey: daily.dateKey },
    ];

    for (const tc of cases) {
      const { state, replay } = playDeterministicRunToEnd(tc);
      expect(state.phase).toBe('RUN_OVER');
      expect(state.runScore).toBeGreaterThan(0);

      const verified = verifyRunReplay(replay, { claimedScore: state.runScore, requireRunOver: true });
      expect(verified.ok).toBe(true);
      expect(verified.verifiedScore).toBe(state.runScore);
      expect(verified.verifiedStage).toBe(state.stageNumber);
      expect(verified.phase).toBe('RUN_OVER');
    }
  });

  it('rejects cheated claimed scores, illegal moves, and tampered daily seeds', () => {
    const { state, replay } = playDeterministicRunToEnd({
      seed: 123456,
      gameMode: 'CLASSIC',
      difficulty: 'NORMAL',
    });

    const spoofedScore = verifyRunReplay(replay, { claimedScore: state.runScore + 99999, requireRunOver: true });
    expect(spoofedScore.ok).toBe(false);
    expect(spoofedScore.code).toBe('SCORE_MISMATCH');
    expect(spoofedScore.verifiedScore).toBe(state.runScore);

    const forgedAction = verifyRunReplay({
      ...replay,
      actions: [...replay.actions, { t: 'B', r: 3, c: 3 }],
    });
    expect(forgedAction.ok).toBe(false);
    expect(forgedAction.code).toBe('ILLEGAL_ACTION');

    const badDaily = verifyRunReplay({
      ...replay,
      gameMode: 'DAILY',
      dailyDateKey: '20261227',
      seed: 99999999,
    });
    expect(badDaily.ok).toBe(false);
    expect(badDaily.code).toBe('INVALID_DAILY_SEED');
  });

  it('serves Global, Country and Friends tabs, locks Daily first official run, and persists snapshots', () => {
    const store = new MemoryLeaderboardStore();
    const handler = createLeaderboardHttpHandler({ store });

    const runA = playDeterministicRunToEnd({ seed: 1001, gameMode: 'CLASSIC', difficulty: 'NORMAL' });
    const runB = playDeterministicRunToEnd({ seed: 1002, gameMode: 'CLASSIC', difficulty: 'NORMAL' });
    const runC = playDeterministicRunToEnd({ seed: 1003, gameMode: 'CLASSIC', difficulty: 'NORMAL' });

    const postScore = (playerId: string, nickname: string, countryCode: string, run: typeof runA) => {
      const res = handler({
        method: 'POST',
        url: '/api/v1/scores',
        body: JSON.stringify({
          playerId,
          nickname,
          countryCode,
          board: 'CLASSIC',
          dailyDateKey: null,
          claimedScore: run.state.runScore,
          replay: run.replay,
        }),
        clientIp: '10.0.0.1',
      });
      return { status: res.status, body: JSON.parse(res.body) as ScoreSubmitResult };
    };

    expect(postScore('BLK-ALICE1', 'Alice', 'VN', runA).body.ok).toBe(true);
    expect(postScore('BLK-BOB002', 'Bob', 'US', runB).body.ok).toBe(true);
    expect(postScore('BLK-MINH03', 'Minh', 'VN', runC).body.ok).toBe(true);

    // Global tab returns all 3 ranked descending
    const globalRes = JSON.parse(handler({ method: 'GET', url: '/api/v1/leaderboard?board=CLASSIC&scope=GLOBAL&playerId=BLK-ALICE1' }).body) as LeaderboardResponse;
    expect(globalRes.totalPlayers).toBe(3);
    expect(globalRes.entries[0]!.score).toBeGreaterThanOrEqual(globalRes.entries[1]!.score);
    expect(globalRes.myEntry?.playerId).toBe('BLK-ALICE1');

    // Country tab filters strictly to VN
    const vnRes = JSON.parse(handler({ method: 'GET', url: '/api/v1/leaderboard?board=CLASSIC&scope=COUNTRY&country=VN&playerId=BLK-ALICE1' }).body) as LeaderboardResponse;
    expect(vnRes.totalPlayers).toBe(2);
    expect(vnRes.entries.every((e) => e.countryCode === 'VN')).toBe(true);

    // Friends tab filters to playerId + friendIds
    const friendsRes = JSON.parse(handler({ method: 'GET', url: '/api/v1/leaderboard?board=CLASSIC&scope=FRIENDS&playerId=BLK-ALICE1&friends=BLK-BOB002' }).body) as LeaderboardResponse;
    expect(friendsRes.totalPlayers).toBe(2);
    expect(friendsRes.entries.map((e) => e.playerId).sort()).toEqual(['BLK-ALICE1', 'BLK-BOB002']);

    // Daily official run locks the first score of the day
    const daily = getDailyChallengeInfo(new Date(2026, 11, 27));
    const dailyRun = playDeterministicRunToEnd({ seed: daily.seed, gameMode: 'DAILY', difficulty: 'NORMAL', dailyDateKey: daily.dateKey });
    const firstDaily = handler({
      method: 'POST',
      url: '/api/v1/scores',
      body: JSON.stringify({
        playerId: 'BLK-ALICE1', nickname: 'Alice', countryCode: 'VN',
        board: 'DAILY', dailyDateKey: daily.dateKey, claimedScore: dailyRun.state.runScore, replay: dailyRun.replay,
      }),
    });
    expect(firstDaily.status).toBe(200);
    expect((JSON.parse(firstDaily.body) as ScoreSubmitResult).dailyLocked).toBe(false);

    const secondDaily = handler({
      method: 'POST',
      url: '/api/v1/scores',
      body: JSON.stringify({
        playerId: 'BLK-ALICE1', nickname: 'Alice', countryCode: 'VN',
        board: 'DAILY', dailyDateKey: daily.dateKey, claimedScore: dailyRun.state.runScore, replay: dailyRun.replay,
      }),
    });
    expect((JSON.parse(secondDaily.body) as ScoreSubmitResult).dailyLocked).toBe(true);

    // Snapshot round-trip preserves all verified records
    const restored = new MemoryLeaderboardStore();
    expect(restored.importSnapshot(store.exportSnapshot())).toBe(4);
    expect(restored.getTotalRecords()).toBe(4);
  });

  it('queues scores offline safely and auto-flushes when VPS API becomes reachable', async () => {
    const adapter = createMemoryStorageAdapter();
    const storage = createStorageService(adapter);
    await storage.load();
    storage.updatePlayerProfile({ nickname: 'RetroVN', countryCode: 'VN' });

    const run = playDeterministicRunToEnd({ seed: 555777, gameMode: 'CLASSIC', difficulty: 'NORMAL' });

    // Offline client (no API configured)
    const offlineClient = createLeaderboardClient({ storage, apiBaseUrl: '' });
    expect(offlineClient.isConfigured()).toBe(false);

    const queued = await offlineClient.submitRun({
      board: 'CLASSIC',
      dailyDateKey: null,
      claimedScore: run.state.runScore,
      stageReached: run.state.stageNumber,
      linesCleared: run.state.objective.linesClearedTotal,
      replay: run.replay,
    });
    expect(queued.status).toBe('queued_offline');
    expect(storage.getPendingSubmissions().length).toBe(1);

    const offlineBoard = await offlineClient.fetchLeaderboard({ board: 'CLASSIC', scope: 'GLOBAL' });
    expect(offlineBoard.source).toBe('offline');
    expect(offlineBoard.entries.length).toBe(1);
    expect(offlineBoard.entries[0]!.score).toBe(run.state.runScore);

    // Online client connects to live handler and auto-flushes pending queue
    const store = new MemoryLeaderboardStore();
    const handler = createLeaderboardHttpHandler({ store });
    const onlineClient = createLeaderboardClient({
      storage,
      apiBaseUrl: 'https://api.example.com',
      fetchImpl: createHandlerFetch(handler),
    });

    const board = await onlineClient.fetchLeaderboard({ board: 'CLASSIC', scope: 'GLOBAL' });
    expect(board.source).toBe('online');
    expect(storage.getPendingSubmissions().length).toBe(0);
    expect(board.entries.length).toBe(1);
    expect(board.entries[0]!.nickname).toBe('RetroVN');
    expect(board.entries[0]!.verified).toBe(true);
  });

  it('formats bilingual EN/VI leaderboard strings and challenge share URLs cleanly', () => {
    for (const lang of ['en', 'vi'] as const) {
      const ui = getLeaderboardStrings(lang);
      expect(ui.heading.length).toBeGreaterThan(0);
      for (const b of LEADERBOARD_BOARDS) expect(getLeaderboardBoardLabel(b, lang).length).toBeGreaterThan(0);
      for (const s of LEADERBOARD_SCOPES) expect(getLeaderboardScopeLabel(s, lang).length).toBeGreaterThan(0);
    }

    const url = buildChallengeShareUrl(20261227, 'HARD', 'https://blocktro.app/play?foo=1');
    expect(url).toBe('https://blocktro.app/play?seed=20261227&board=HARD');
    const parsed = parseChallengeFromUrl('?seed=20261227&board=HARD');
    expect(parsed).toEqual({ seed: '20261227', gameMode: 'ROGUELITE', difficulty: 'HARD' });

    const shareVi = buildChallengeShareText({ seed: 98765, score: 12345, board: 'CLASSIC', language: 'vi', shareUrl: url });
    expect(shareVi).toContain('98765');
    expect(shareVi).toContain('12,345');
  });
});
