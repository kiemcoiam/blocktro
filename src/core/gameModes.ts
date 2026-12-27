import type { DifficultyMode, GameMode, ObjectiveProgressState } from '../shared/types';
import { DEFAULT_DIFFICULTY } from './difficulty';
import { normalizeSeed } from './rng';

export const ALL_GAME_MODES: readonly GameMode[] = Object.freeze(['ROGUELITE', 'CLASSIC', 'DAILY']);
export const DEFAULT_GAME_MODE: GameMode = 'ROGUELITE';

export interface DailyChallengeInfo {
  readonly dateKey: string;
  readonly displayDate: string;
  readonly seed: number;
}

export interface ModeStartConfigInput {
  readonly gameMode?: GameMode;
  readonly seed: number | string;
  readonly difficulty?: DifficultyMode;
  readonly dailyDateKey?: string | null;
}

export interface ResolvedModeStartConfig {
  readonly gameMode: GameMode;
  readonly seed: number;
  readonly difficulty: DifficultyMode;
  readonly dailyDateKey: string | null;
}

export interface ClassicMoveInput {
  readonly stageScore: number;
  readonly moveScore: number;
  readonly linesCleared: number;
  readonly clearedRowsCount: number;
  readonly clearedColsCount: number;
}

export const isGameMode = (value: unknown): value is GameMode =>
  value === 'ROGUELITE' || value === 'CLASSIC' || value === 'DAILY';

export const isDailyDateKey = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{8}$/.test(value);

/** Formats a local calendar date into deterministic `YYYYMMDD` key for Daily Challenge. */
export function formatDailyDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

export function formatDailyDisplayDate(dateKey: string): string {
  if (!isDailyDateKey(dateKey)) return dateKey;
  return `${dateKey.slice(0, 4)}-${dateKey.slice(4, 6)}-${dateKey.slice(6, 8)}`;
}

/** Converts a `YYYYMMDD` key directly into the shared deterministic Daily seed (e.g. `20261227`). */
export function dailyDateKeyToSeed(dateKey: string): number {
  if (isDailyDateKey(dateKey)) {
    const parsed = Number(dateKey);
    if (Number.isSafeInteger(parsed) && parsed > 0) return parsed;
  }
  return normalizeSeed(dateKey);
}

export function getDailyChallengeInfo(date: Date = new Date()): DailyChallengeInfo {
  const dateKey = formatDailyDateKey(date);
  return {
    dateKey,
    displayDate: formatDailyDisplayDate(dateKey),
    seed: dailyDateKeyToSeed(dateKey),
  };
}

export function resolveModeStartConfig(input: ModeStartConfigInput): ResolvedModeStartConfig {
  const gameMode: GameMode = input.gameMode ?? DEFAULT_GAME_MODE;
  if (gameMode === 'DAILY') {
    const seedStr = typeof input.seed === 'string' ? input.seed.trim() : String(input.seed);
    const dateKey = isDailyDateKey(input.dailyDateKey)
      ? input.dailyDateKey
      : isDailyDateKey(seedStr)
        ? seedStr
        : formatDailyDateKey();
    return {
      gameMode: 'DAILY',
      seed: dailyDateKeyToSeed(dateKey),
      difficulty: 'NORMAL',
      dailyDateKey: dateKey,
    };
  }
  if (gameMode === 'CLASSIC') {
    return {
      gameMode: 'CLASSIC',
      seed: normalizeSeed(input.seed),
      difficulty: 'NORMAL',
      dailyDateKey: null,
    };
  }
  return {
    gameMode: 'ROGUELITE',
    seed: normalizeSeed(input.seed),
    difficulty: input.difficulty ?? DEFAULT_DIFFICULTY,
    dailyDateKey: null,
  };
}

/** Endless sentinel objective for Classic 8x8: no goal cap, no timer, no move limit. */
export function createClassicEndlessObjective(): ObjectiveProgressState {
  return {
    config: {
      type: 'SCORE_TARGET',
      title: 'CLASSIC ENDLESS',
      target: 0,
      timeLimitSeconds: null,
      moveLimit: null,
      altLinesTarget: null,
      coreCount: null,
      goldSeedCount: null,
      crossAxisTarget: null,
      hazardIntervalMoves: null,
      hazardDropCount: null,
    },
    current: 0,
    completed: false,
    elapsedTimeSeconds: 0,
    remainingTimeSeconds: null,
    movesUsed: 0,
    remainingMoves: null,
    bestSingleMoveScore: 0,
    linesClearedTotal: 0,
    coresBroken: 0,
    multiClearsCount: 0,
    goldClearedCount: 0,
    rowsClearedCount: 0,
    colsClearedCount: 0,
    hazardMoveCounter: 0,
  };
}

export function evaluateClassicMove(
  state: ObjectiveProgressState,
  input: ClassicMoveInput,
): ObjectiveProgressState {
  return {
    ...state,
    current: input.stageScore,
    completed: false,
    movesUsed: state.movesUsed + 1,
    remainingMoves: null,
    bestSingleMoveScore: Math.max(state.bestSingleMoveScore, input.moveScore),
    linesClearedTotal: state.linesClearedTotal + input.linesCleared,
    multiClearsCount: state.multiClearsCount + (input.linesCleared >= 2 ? 1 : 0),
    rowsClearedCount: state.rowsClearedCount + input.clearedRowsCount,
    colsClearedCount: state.colsClearedCount + input.clearedColsCount,
  };
}
