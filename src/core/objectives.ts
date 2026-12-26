import type {
  ObjectiveConfig,
  ObjectiveModifiers,
  ObjectiveProgressState,
  ObjectiveType,
  RunFailReason,
} from '../shared/types';
import type { Rng } from './rng';

export const BOSS_STAGE_INTERVAL = 4;

export const ALL_OBJECTIVE_TYPES: readonly ObjectiveType[] = [
  'SCORE_TARGET', 'TIME_ATTACK', 'COMBO_STREAK', 'BIG_BLAST', 'LINE_HUNTER', 'CORE_BREAKER',
];

export const STANDARD_OBJECTIVE_TYPES: readonly ObjectiveType[] = [
  'SCORE_TARGET', 'TIME_ATTACK', 'COMBO_STREAK', 'BIG_BLAST', 'LINE_HUNTER',
];

export const OBJECTIVE_TITLES: Readonly<Record<ObjectiveType, string>> = {
  SCORE_TARGET: 'SCORE RUSH',
  TIME_ATTACK: 'BEAT THE CLOCK',
  COMBO_STREAK: 'COMBO FEVER',
  BIG_BLAST: 'ONE BIG SHOT',
  LINE_HUNTER: 'LINE HUNTER',
  CORE_BREAKER: 'CORE BREAKER',
};

export interface ObjectiveMoveInput {
  readonly stageScore: number;
  readonly moveScore: number;
  readonly linesCleared: number;
  readonly comboCount: number;
  readonly maxComboInStage: number;
  readonly clearedCoreCount: number;
  readonly remainingCoreCount: number;
}

export interface ObjectiveExternalInput {
  readonly stageScore: number;
  readonly clearedCoreCount: number;
  readonly remainingCoreCount: number;
}

export interface TimerAdvanceResult {
  readonly nextState: ObjectiveProgressState;
  readonly timedOut: boolean;
}

function assertStageNumber(stageNumber: number): void {
  if (!Number.isInteger(stageNumber) || stageNumber < 1) {
    throw new RangeError(`stageNumber must be a positive integer, got ${stageNumber}`);
  }
}

function makeConfig(
  type: ObjectiveType,
  target: number,
  extra: Partial<Pick<ObjectiveConfig, 'timeLimitSeconds' | 'moveLimit' | 'altLinesTarget' | 'coreCount'>> = {},
): ObjectiveConfig {
  return {
    type,
    title: OBJECTIVE_TITLES[type],
    target,
    timeLimitSeconds: extra.timeLimitSeconds ?? null,
    moveLimit: extra.moveLimit ?? null,
    altLinesTarget: extra.altLinesTarget ?? null,
    coreCount: extra.coreCount ?? null,
  };
}

export function isObjectiveType(value: unknown): value is ObjectiveType {
  return typeof value === 'string' && (ALL_OBJECTIVE_TYPES as readonly string[]).includes(value);
}

/**
 * Deterministically selects the next stage objective.
 * - Stage 1 defaults to SCORE_TARGET unless previousType is already SCORE_TARGET.
 * - Every 4th stage (4, 8, 12, ...) is CORE_BREAKER Boss Stage unless previousType was CORE_BREAKER.
 * - Strictly guarantees selected !== previousType when forcedType is omitted.
 */
export function selectObjectiveType(
  stageNumber: number,
  previousType: ObjectiveType | null,
  rng: Rng,
  forcedType?: ObjectiveType,
): ObjectiveType {
  assertStageNumber(stageNumber);
  if (forcedType !== undefined) return forcedType;
  if (stageNumber === 1 && previousType !== 'SCORE_TARGET') return 'SCORE_TARGET';
  if (stageNumber % BOSS_STAGE_INTERVAL === 0 && previousType !== 'CORE_BREAKER') return 'CORE_BREAKER';
  return rng.pick(STANDARD_OBJECTIVE_TYPES.filter((type) => type !== previousType));
}

export function createObjectiveConfig(
  type: ObjectiveType,
  stageNumber: number,
  modifiers?: ObjectiveModifiers,
): ObjectiveConfig {
  assertStageNumber(stageNumber);
  const s = stageNumber - 1;

  switch (type) {
    case 'SCORE_TARGET':
      return makeConfig(type, 600 + s * 350);
    case 'TIME_ATTACK': {
      const baseTime = Math.max(40, 60 - Math.floor(s / 2) * 3);
      return makeConfig(type, 500 + s * 250, {
        timeLimitSeconds: baseTime + Math.max(0, modifiers?.extraTimeSeconds ?? 0),
      });
    }
    case 'COMBO_STREAK':
      return makeConfig(type, Math.min(7, 3 + Math.floor(s / 3)));
    case 'BIG_BLAST':
      return makeConfig(type, 450 + s * 150, { altLinesTarget: stageNumber >= 7 ? 4 : 3 });
    case 'LINE_HUNTER': {
      const target = 4 + Math.floor(s * 1.5);
      const moveLimit = Math.max(target + 6, Math.round(target * 2.2) + 4) + Math.max(0, modifiers?.extraMoves ?? 0);
      return makeConfig(type, target, { moveLimit });
    }
    case 'CORE_BREAKER': {
      const coreCount = Math.min(8, 3 + Math.floor(s / 2));
      return makeConfig(type, coreCount, { coreCount });
    }
  }
}

export function createObjectiveState(
  config: ObjectiveConfig,
  actualCoreCount?: number,
): ObjectiveProgressState {
  const syncedConfig: ObjectiveConfig =
    config.type === 'CORE_BREAKER' && actualCoreCount !== undefined
      ? { ...config, target: actualCoreCount, coreCount: actualCoreCount }
      : { ...config };

  return {
    config: syncedConfig,
    current: 0,
    completed: syncedConfig.type === 'CORE_BREAKER' && syncedConfig.target === 0,
    elapsedTimeSeconds: 0,
    remainingTimeSeconds: syncedConfig.timeLimitSeconds,
    movesUsed: 0,
    remainingMoves: syncedConfig.moveLimit,
    bestSingleMoveScore: 0,
    linesClearedTotal: 0,
    coresBroken: 0,
  };
}

export function evaluateObjectiveMove(
  state: ObjectiveProgressState,
  input: ObjectiveMoveInput,
): ObjectiveProgressState {
  const { config } = state;
  const movesUsed = state.movesUsed + 1;
  const remainingMoves = config.moveLimit !== null ? Math.max(0, config.moveLimit - movesUsed) : null;
  const bestSingleMoveScore = Math.max(state.bestSingleMoveScore, input.moveScore);
  const linesClearedTotal = state.linesClearedTotal + input.linesCleared;
  const coresBroken = state.coresBroken + input.clearedCoreCount;

  let current = state.current;
  let completed = state.completed;

  switch (config.type) {
    case 'SCORE_TARGET':
    case 'TIME_ATTACK':
      current = Math.min(config.target, input.stageScore);
      completed = completed || input.stageScore >= config.target;
      break;
    case 'COMBO_STREAK':
      current = Math.min(config.target, input.maxComboInStage);
      completed = completed || input.maxComboInStage >= config.target;
      break;
    case 'BIG_BLAST': {
      const hitAltLines = config.altLinesTarget !== null && input.linesCleared >= config.altLinesTarget;
      completed = completed || bestSingleMoveScore >= config.target || hitAltLines;
      current = completed ? config.target : Math.min(config.target, bestSingleMoveScore);
      break;
    }
    case 'LINE_HUNTER':
      current = Math.min(config.target, linesClearedTotal);
      completed = completed || linesClearedTotal >= config.target;
      break;
    case 'CORE_BREAKER':
      current = Math.min(config.target, coresBroken);
      completed = completed || (config.target > 0 ? coresBroken >= config.target : input.remainingCoreCount === 0);
      break;
  }

  return { ...state, current, completed, movesUsed, remainingMoves, bestSingleMoveScore, linesClearedTotal, coresBroken };
}

/** Evaluates non-placement progress (e.g., Nova Blast breaking CORE or GOLD tiles) without consuming a move. */
export function evaluateObjectiveExternalProgress(
  state: ObjectiveProgressState,
  input: ObjectiveExternalInput,
): ObjectiveProgressState {
  const { config } = state;
  const coresBroken = state.coresBroken + input.clearedCoreCount;
  let current = state.current;
  let completed = state.completed;

  if (config.type === 'SCORE_TARGET' || config.type === 'TIME_ATTACK') {
    current = Math.min(config.target, input.stageScore);
    completed = completed || input.stageScore >= config.target;
  } else if (config.type === 'CORE_BREAKER') {
    current = Math.min(config.target, coresBroken);
    completed = completed || (config.target > 0 ? coresBroken >= config.target : input.remainingCoreCount === 0);
  }

  return { ...state, current, completed, coresBroken };
}

/** Immediately applies Chrono Chip bonus to an active TIME_ATTACK or LINE_HUNTER stage (e.g., Debug Grant). */
export function applyObjectiveTimeWarpBonus(
  state: ObjectiveProgressState,
  extraTimeSeconds: number,
  extraMoves: number,
): ObjectiveProgressState {
  if (state.config.type === 'TIME_ATTACK' && extraTimeSeconds > 0 && state.config.timeLimitSeconds !== null) {
    return {
      ...state,
      config: { ...state.config, timeLimitSeconds: state.config.timeLimitSeconds + extraTimeSeconds },
      remainingTimeSeconds: (state.remainingTimeSeconds ?? 0) + extraTimeSeconds,
    };
  }
  if (state.config.type === 'LINE_HUNTER' && extraMoves > 0 && state.config.moveLimit !== null) {
    return {
      ...state,
      config: { ...state.config, moveLimit: state.config.moveLimit + extraMoves },
      remainingMoves: (state.remainingMoves ?? 0) + extraMoves,
    };
  }
  return state;
}

export function advanceObjectiveTimer(state: ObjectiveProgressState, dtSeconds: number): TimerAdvanceResult {
  if (state.config.type !== 'TIME_ATTACK' || state.completed || !Number.isFinite(dtSeconds) || dtSeconds <= 0) {
    return { nextState: state, timedOut: false };
  }
  const prevRemaining = state.remainingTimeSeconds ?? state.config.timeLimitSeconds ?? 0;
  const remainingTimeSeconds = Math.max(0, prevRemaining - dtSeconds);
  return {
    nextState: { ...state, elapsedTimeSeconds: state.elapsedTimeSeconds + dtSeconds, remainingTimeSeconds },
    timedOut: remainingTimeSeconds <= 0,
  };
}

/** Evaluates stage failure. Win ALWAYS takes priority over loss. */
export function getObjectiveFailReason(state: ObjectiveProgressState, hasAnyValidMove: boolean): RunFailReason | null {
  if (state.completed) return null;
  if (state.config.type === 'TIME_ATTACK' && (state.remainingTimeSeconds ?? 0) <= 0) return 'TIME_UP';
  if (state.config.type === 'LINE_HUNTER' && (state.remainingMoves ?? 1) <= 0) return 'OUT_OF_MOVES';
  return hasAnyValidMove ? null : 'NO_VALID_MOVES';
}

export function formatObjectiveSummary(state: ObjectiveProgressState): string {
  const { config, current } = state;
  switch (config.type) {
    case 'SCORE_TARGET':
      return `${config.title}  ${current}/${config.target} PTS`;
    case 'TIME_ATTACK': {
      const rem = Math.max(0, state.remainingTimeSeconds ?? 0);
      return `${config.title}  ${current}/${config.target}  •  ${rem < 10 ? rem.toFixed(1) : Math.ceil(rem)}s`;
    }
    case 'COMBO_STREAK':
      return `${config.title}  x${current}/x${config.target}`;
    case 'BIG_BLAST':
      return `${config.title}  ${current}/${config.target} (OR ${config.altLinesTarget ?? 3}L)`;
    case 'LINE_HUNTER':
      return `${config.title}  ${current}/${config.target}L  •  ${state.remainingMoves ?? 0} LEFT`;
    case 'CORE_BREAKER':
      return `${config.title}  ${current}/${config.target} CORES`;
  }
}
