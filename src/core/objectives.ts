import type {
  ObjectiveConfig,
  ObjectiveProgressState,
  RunFailReason,
} from '../shared/types';

export {
  ALL_OBJECTIVE_TYPES,
  BOSS_OBJECTIVE_TYPES,
  BOSS_STAGE_INTERVAL,
  OBJECTIVE_TITLES,
  STANDARD_OBJECTIVE_TYPES,
  createObjectiveConfig,
  isBossObjectiveType,
  isObjectiveType,
  selectObjectiveType,
} from './objectiveCatalog';

export interface ObjectiveMoveInput {
  readonly stageScore: number;
  readonly moveScore: number;
  readonly linesCleared: number;
  readonly clearedRowsCount?: number;
  readonly clearedColsCount?: number;
  readonly clearedGoldCount?: number;
  readonly comboCount: number;
  readonly maxComboInStage: number;
  readonly clearedCoreCount: number;
  readonly remainingCoreCount: number;
}

export interface ObjectiveExternalInput {
  readonly stageScore: number;
  readonly clearedCoreCount: number;
  readonly remainingCoreCount: number;
  readonly clearedGoldCount?: number;
}

export interface TimerAdvanceResult {
  readonly nextState: ObjectiveProgressState;
  readonly timedOut: boolean;
}

export function createObjectiveState(
  config: ObjectiveConfig,
  actualSpecialCount?: number,
): ObjectiveProgressState {
  let syncedConfig: ObjectiveConfig = { ...config };
  if (config.type === 'CORE_BREAKER' && actualSpecialCount !== undefined) {
    syncedConfig = { ...config, target: actualSpecialCount, coreCount: actualSpecialCount };
  } else if (config.type === 'GOLD_RUSH' && actualSpecialCount !== undefined) {
    syncedConfig = { ...config, target: actualSpecialCount, goldSeedCount: actualSpecialCount };
  }

  return {
    config: syncedConfig,
    current: 0,
    completed:
      (syncedConfig.type === 'CORE_BREAKER' || syncedConfig.type === 'GOLD_RUSH') &&
      syncedConfig.target === 0,
    elapsedTimeSeconds: 0,
    remainingTimeSeconds: syncedConfig.timeLimitSeconds,
    movesUsed: 0,
    remainingMoves: syncedConfig.moveLimit,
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
  const multiClearsCount = state.multiClearsCount + (input.linesCleared >= 2 ? 1 : 0);
  const goldClearedCount = state.goldClearedCount + (input.clearedGoldCount ?? 0);
  const rowsClearedCount = state.rowsClearedCount + (input.clearedRowsCount ?? 0);
  const colsClearedCount = state.colsClearedCount + (input.clearedColsCount ?? 0);

  let current = state.current;
  let completed = state.completed;

  switch (config.type) {
    case 'SCORE_TARGET':
    case 'TIME_ATTACK':
    case 'BOSS_SCORE':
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
    case 'SURVIVAL_WAVE':
    case 'BOSS_STORM':
      current = Math.min(config.target, linesClearedTotal);
      completed = completed || linesClearedTotal >= config.target;
      break;
    case 'CORE_BREAKER':
      current = Math.min(config.target, coresBroken);
      completed = completed || (config.target > 0 ? coresBroken >= config.target : input.remainingCoreCount === 0);
      break;
    case 'DOUBLE_TROUBLE':
      current = Math.min(config.target, multiClearsCount);
      completed = completed || multiClearsCount >= config.target;
      break;
    case 'GOLD_RUSH':
      current = Math.min(config.target, goldClearedCount);
      completed = completed || goldClearedCount >= config.target;
      break;
    case 'CROSS_BLITZ': {
      const axis = config.crossAxisTarget ?? Math.max(1, Math.floor(config.target / 2));
      current = Math.min(axis, rowsClearedCount) + Math.min(axis, colsClearedCount);
      completed = completed || (rowsClearedCount >= axis && colsClearedCount >= axis);
      break;
    }
  }

  return {
    ...state,
    current,
    completed,
    movesUsed,
    remainingMoves,
    bestSingleMoveScore,
    linesClearedTotal,
    coresBroken,
    multiClearsCount,
    goldClearedCount,
    rowsClearedCount,
    colsClearedCount,
  };
}

/** Evaluates non-placement progress (e.g., Nova Blast breaking CORE or GOLD tiles) without consuming a move. */
export function evaluateObjectiveExternalProgress(
  state: ObjectiveProgressState,
  input: ObjectiveExternalInput,
): ObjectiveProgressState {
  const { config } = state;
  const coresBroken = state.coresBroken + input.clearedCoreCount;
  const goldClearedCount = state.goldClearedCount + (input.clearedGoldCount ?? 0);
  let current = state.current;
  let completed = state.completed;

  if (config.type === 'SCORE_TARGET' || config.type === 'TIME_ATTACK' || config.type === 'BOSS_SCORE') {
    current = Math.min(config.target, input.stageScore);
    completed = completed || input.stageScore >= config.target;
  } else if (config.type === 'CORE_BREAKER') {
    current = Math.min(config.target, coresBroken);
    completed = completed || (config.target > 0 ? coresBroken >= config.target : input.remainingCoreCount === 0);
  } else if (config.type === 'GOLD_RUSH') {
    current = Math.min(config.target, goldClearedCount);
    completed = completed || goldClearedCount >= config.target;
  }

  return { ...state, current, completed, coresBroken, goldClearedCount };
}

/** Immediately applies Chrono Chip bonus to any active timed or move-limited stage. */
export function applyObjectiveTimeWarpBonus(
  state: ObjectiveProgressState,
  extraTimeSeconds: number,
  extraMoves: number,
): ObjectiveProgressState {
  if (state.config.timeLimitSeconds !== null && extraTimeSeconds > 0) {
    return {
      ...state,
      config: { ...state.config, timeLimitSeconds: state.config.timeLimitSeconds + extraTimeSeconds },
      remainingTimeSeconds: (state.remainingTimeSeconds ?? 0) + extraTimeSeconds,
    };
  }
  if (state.config.moveLimit !== null && extraMoves > 0) {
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
  if (state.config.timeLimitSeconds !== null && (state.remainingTimeSeconds ?? 0) <= 0) return 'TIME_UP';
  if (state.config.moveLimit !== null && (state.remainingMoves ?? 1) <= 0) return 'OUT_OF_MOVES';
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
    case 'DOUBLE_TROUBLE':
      return `${config.title}  ${current}/${config.target} ×2L  •  ${state.remainingMoves ?? 0} LEFT`;
    case 'GOLD_RUSH':
      return `${config.title}  ${current}/${config.target} ★  •  ${state.remainingMoves ?? 0} LEFT`;
    case 'CROSS_BLITZ': {
      const axis = config.crossAxisTarget ?? Math.max(1, Math.floor(config.target / 2));
      return `${config.title}  R${Math.min(axis, state.rowsClearedCount)}/${axis} • C${Math.min(axis, state.colsClearedCount)}/${axis}`;
    }
    case 'SURVIVAL_WAVE':
    case 'BOSS_STORM': {
      const interval = config.hazardIntervalMoves ?? 3;
      const inMoves = Math.max(1, interval - state.hazardMoveCounter);
      return `${config.title}  ${current}/${config.target}L  •  DROP ${inMoves}`;
    }
    case 'BOSS_SCORE':
      return `${config.title}  ${current}/${config.target}  •  ${state.remainingMoves ?? 0} LEFT`;
  }
}
