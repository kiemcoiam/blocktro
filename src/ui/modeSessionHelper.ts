import { formatDailyDateKey, getDailyChallengeInfo } from '../core/gameModes';
import type { StorageService } from '../platform/storage';
import type { Language } from '../shared/i18n';
import type { DifficultyMode, GameMode, RunStateView } from '../shared/types';
import { buildRunOverModel, isNewBestScore, isNewBestStage, type RunOverModel } from './hudModel';
import type { TitleOverlayPayload } from './titleModeView';

export function buildTitlePayload(
  storage: StorageService,
  gameMode: GameMode,
  difficulty: DifficultyMode,
  now: Date = new Date(),
): TitleOverlayPayload {
  const rec = storage.getModeRecord(difficulty);
  const dailyInfo = getDailyChallengeInfo(now);
  return {
    bestScore: rec.bestScore,
    bestStage: rec.bestStage,
    difficulty,
    gameMode,
    classicRecord: storage.getClassicRecord(),
    dailyInfo,
    dailyRecord: storage.getDailyRecord(dailyInfo.dateKey),
  };
}

export function getActiveModeBaseline(
  storage: StorageService,
  gameMode: GameMode,
  difficulty: DifficultyMode,
  dailyDateKey?: string | null,
): { readonly bestScore: number; readonly bestStage: number } {
  if (gameMode === 'CLASSIC') {
    return { bestScore: storage.getClassicRecord().bestScore, bestStage: 0 };
  }
  if (gameMode === 'DAILY') {
    const key = dailyDateKey ?? formatDailyDateKey();
    const rec = storage.getDailyRecord(key);
    return { bestScore: rec?.bestScore ?? 0, bestStage: rec?.bestStage ?? 0 };
  }
  const rec = storage.getModeRecord(difficulty);
  return { bestScore: rec.bestScore, bestStage: rec.bestStage };
}

export function recordStageClearIfApplicable(storage: StorageService, state: RunStateView): void {
  if (state.gameMode === 'ROGUELITE') {
    storage.recordRunProgress(state.runScore, state.stageNumber, state.difficulty);
  }
}

export function finalizeRunOver(
  storage: StorageService,
  state: RunStateView,
  bestBeforeRun: number,
  bestStageBeforeRun: number,
  language: Language,
): RunOverModel {
  if (state.gameMode === 'CLASSIC') {
    const res = storage.recordClassicRun(state.runScore, state.objective.linesClearedTotal, state.maxComboInStage);
    return buildRunOverModel(
      state,
      res.record.bestScore,
      isNewBestScore(state.runScore, bestBeforeRun),
      language,
      0,
      false,
    );
  }
  if (state.gameMode === 'DAILY') {
    const dateKey = state.dailyDateKey ?? formatDailyDateKey();
    const res = storage.recordDailyRun(dateKey, state.runScore, state.stageNumber);
    return buildRunOverModel(
      state,
      res.record.bestScore,
      isNewBestScore(state.runScore, bestBeforeRun),
      language,
      res.record.bestStage,
      isNewBestStage(state.stageNumber, bestStageBeforeRun),
      { isOfficialRun: res.isOfficialRun, officialScore: res.record.officialScore },
    );
  }
  storage.recordRunProgress(state.runScore, state.stageNumber, state.difficulty);
  return buildRunOverModel(
    state,
    storage.getBestScore(state.difficulty),
    isNewBestScore(state.runScore, bestBeforeRun),
    language,
    storage.getBestStage(state.difficulty),
    isNewBestStage(state.stageNumber, bestStageBeforeRun),
  );
}
