import { RunReplayRecorder } from '../core/runReplay';
import {
  createLeaderboardClient,
  parseChallengeFromUrl,
  shareOrCopyChallenge,
  type ChallengeLinkParams,
  type LeaderboardClient,
} from '../platform/leaderboardClient';
import type { StorageService } from '../platform/storage';
import type { Language } from '../shared/i18n';
import { formatSubmitRankBadge, getLeaderboardStrings } from '../shared/leaderboardI18n';
import { resolveLeaderboardBoard, type GameCenterBridge, type LeaderboardBoard, type ScoreSubmitResult } from '../shared/leaderboardTypes';
import type { DifficultyMode, GameMode, RewardCardId, RunStateView } from '../shared/types';

export interface LeaderboardSessionHandle {
  readonly client: LeaderboardClient;
  readonly recorder: RunReplayRecorder;
  readonly initialChallenge: ChallengeLinkParams | null;
  beginRun(state: RunStateView): void;
  recordPlace(slotIndex: number, row: number, col: number): void;
  recordReroll(): void;
  recordBomb(row: number, col: number): void;
  recordPickReward(cardId: RewardCardId): void;
  recordSkipReward(): void;
  recordTimerTick(dtSeconds: number, timedOut: boolean): void;
  markTainted(): void;
  submitFinishedRun(state: RunStateView, lang: Language, onStatus: (text: string, ok: boolean) => void): void;
  shareRunSeed(state: RunStateView, lang: Language): Promise<string>;
}

export function formatSubmitStatusText(
  res: ScoreSubmitResult,
  countryCode: string,
  lang: Language,
): { readonly text: string; readonly ok: boolean } {
  const s = getLeaderboardStrings(lang);
  if (res.status === 'verified') {
    if (res.dailyLocked) return { text: s.submitDailyLocked, ok: true };
    return {
      text: formatSubmitRankBadge(res.globalRank, res.countryRank, countryCode, lang),
      ok: true,
    };
  }
  if (res.status === 'queued_offline') return { text: s.submitQueuedOffline, ok: false };
  return { text: s.submitRejected, ok: false };
}

export function boardToModeDifficulty(board: LeaderboardBoard): { readonly gameMode: GameMode; readonly difficulty: DifficultyMode } {
  if (board === 'CLASSIC') return { gameMode: 'CLASSIC', difficulty: 'NORMAL' };
  if (board === 'DAILY') return { gameMode: 'DAILY', difficulty: 'NORMAL' };
  if (board === 'HARD') return { gameMode: 'ROGUELITE', difficulty: 'HARD' };
  return { gameMode: 'ROGUELITE', difficulty: 'NORMAL' };
}

export function createLeaderboardSession(
  storage: StorageService,
  gameCenterBridge?: GameCenterBridge | null,
): LeaderboardSessionHandle {
  const client = createLeaderboardClient({ storage, gameCenterBridge });
  const recorder = new RunReplayRecorder();
  const initialChallenge = parseChallengeFromUrl();
  let submitSeq = 0;

  return {
    client,
    recorder,
    initialChallenge,
    beginRun(state: RunStateView): void {
      submitSeq += 1;
      recorder.reset({
        gameMode: state.gameMode,
        difficulty: state.difficulty,
        seed: state.seed,
        dailyDateKey: state.dailyDateKey,
      });
    },
    recordPlace: (s, r, c) => recorder.recordPlace(s, r, c),
    recordReroll: () => recorder.recordReroll(),
    recordBomb: (r, c) => recorder.recordBomb(r, c),
    recordPickReward: (id) => recorder.recordPickReward(id),
    recordSkipReward: () => recorder.recordSkipReward(),
    recordTimerTick: (dt, timedOut) => recorder.recordTimerTick(dt, timedOut),
    markTainted: () => recorder.markTainted(),
    submitFinishedRun(state: RunStateView, lang: Language, onStatus: (text: string, ok: boolean) => void): void {
      const s = getLeaderboardStrings(lang);
      if (recorder.isTainted()) {
        onStatus(s.submitTainted, false);
        return;
      }
      if (state.runScore <= 0) return;
      const seq = ++submitSeq;
      const board = resolveLeaderboardBoard(state.gameMode, state.difficulty);
      const replay = recorder.exportPayload();
      const countryCode = storage.getPlayerProfile().countryCode;

      void client.submitRun({
        board,
        dailyDateKey: state.dailyDateKey,
        claimedScore: state.runScore,
        stageReached: state.stageNumber,
        linesCleared: state.objective.linesClearedTotal,
        replay,
      }).then((res) => {
        if (seq !== submitSeq) return;
        const formatted = formatSubmitStatusText(res, countryCode, lang);
        onStatus(formatted.text, formatted.ok);
      });
    },
    async shareRunSeed(state: RunStateView, lang: Language): Promise<string> {
      const s = getLeaderboardStrings(lang);
      const board = resolveLeaderboardBoard(state.gameMode, state.difficulty);
      const outcome = await shareOrCopyChallenge({
        seed: state.seed,
        score: state.runScore,
        board,
        language: lang,
      });
      if (outcome === 'shared') return s.sharedToast;
      if (outcome === 'copied') return s.copiedToast;
      return `SEED: ${state.seed}`;
    },
  };
}
