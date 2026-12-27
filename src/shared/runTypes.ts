import type {
  BuffId,
  MysteryOutcomeKind,
  PactId,
  RewardCardId,
  RewardOffer,
  RewardResolutionSummary,
  StageBoostId,
} from './rewardTypes';
import type { CellCoord, CellValue, PieceInstance, TileColorId } from './types';

export * from './rewardTypes';

export type GameMode = 'ROGUELITE' | 'CLASSIC' | 'DAILY';
export type DifficultyMode = 'NORMAL' | 'HARD';
export type StageIntensity = 'CHILL' | 'STANDARD' | 'SPICY';
export type ScoreGainSource = 'PLACE' | 'CLEAR' | 'BOMB' | 'STAGE_BONUS' | 'REWARD';

export type ObjectiveType =
  | 'SCORE_TARGET'
  | 'TIME_ATTACK'
  | 'COMBO_STREAK'
  | 'BIG_BLAST'
  | 'LINE_HUNTER'
  | 'CORE_BREAKER'
  | 'DOUBLE_TROUBLE'
  | 'GOLD_RUSH'
  | 'CROSS_BLITZ'
  | 'SURVIVAL_WAVE'
  | 'BOSS_SCORE'
  | 'BOSS_STORM';

export type ThemeId =
  | 'DEEP_SPACE'
  | 'SOLAR_DESERT'
  | 'ABYSSAL_SEA'
  | 'MIDNIGHT_SKY'
  | 'ALIEN_PLANET';

export type ThemePreference = 'AUTO' | ThemeId;

export type RunFailReason = 'NO_VALID_MOVES' | 'TIME_UP' | 'OUT_OF_MOVES';
export type RunPhase = 'PLAYING' | 'STAGE_CLEARED' | 'RUN_OVER';

export const RUN_SNAPSHOT_KIND = 'BLOCKTRO_RUN_SNAPSHOT';
export const RUN_SNAPSHOT_VERSION = 1;

export interface ScoreStateSnapshot {
  readonly stageScore: number;
  readonly runScore: number;
  readonly comboCount: number;
  readonly movesSinceLastClear: number;
  readonly maxComboInStage: number;
}

export interface BuffStack {
  readonly id: BuffId;
  readonly level: number;
}

export interface BuffSnapshot {
  readonly stacks: readonly BuffStack[];
  readonly rerollCharges: number;
  readonly bombCharges: number;
  readonly shieldCharges: number;
  readonly midasMoveCounter: number;
  readonly pendingChoices: readonly BuffId[];
  readonly pendingOffers: readonly RewardOffer[];
  readonly queuedStageBoosts: readonly StageBoostId[];
  readonly activeStageBoosts: readonly StageBoostId[];
  readonly queuedPacts: readonly PactId[];
  readonly activePacts: readonly PactId[];
  readonly queuedMysteryOutcome: MysteryOutcomeKind | null;
  readonly activeMysteryOutcome: MysteryOutcomeKind | null;
  readonly lastRewardSummary: RewardResolutionSummary | null;
}

export interface BombResult {
  readonly detonated: boolean;
  readonly centerRow: number;
  readonly centerCol: number;
  readonly destroyedCells: readonly CellCoord[];
  readonly clearedCoreCount: number;
  readonly clearedGoldCount: number;
  readonly bonusPoints: number;
  readonly remainingCoreCount: number;
  readonly isAllClear: boolean;
}

export interface ObjectiveModifiers {
  readonly extraTimeSeconds?: number;
  readonly extraMoves?: number;
  readonly targetScaleMultiplier?: number;
}

export interface ObjectiveConfig {
  readonly type: ObjectiveType;
  readonly title: string;
  readonly target: number;
  readonly timeLimitSeconds: number | null;
  readonly moveLimit: number | null;
  readonly altLinesTarget: number | null;
  readonly coreCount: number | null;
  readonly goldSeedCount: number | null;
  readonly crossAxisTarget: number | null;
  readonly hazardIntervalMoves: number | null;
  readonly hazardDropCount: number | null;
}

export interface ObjectiveProgressState {
  readonly config: ObjectiveConfig;
  readonly current: number;
  readonly completed: boolean;
  readonly elapsedTimeSeconds: number;
  readonly remainingTimeSeconds: number | null;
  readonly movesUsed: number;
  readonly remainingMoves: number | null;
  readonly bestSingleMoveScore: number;
  readonly linesClearedTotal: number;
  readonly coresBroken: number;
  readonly multiClearsCount: number;
  readonly goldClearedCount: number;
  readonly rowsClearedCount: number;
  readonly colsClearedCount: number;
  readonly hazardMoveCounter: number;
}

export interface RunSnapshot {
  readonly kind: typeof RUN_SNAPSHOT_KIND;
  readonly version: typeof RUN_SNAPSHOT_VERSION;
  readonly seed: number;
  readonly gameMode?: GameMode;
  readonly dailyDateKey?: string | null;
  readonly difficulty: DifficultyMode;
  readonly stageIntensity?: StageIntensity;
  readonly rngState: number;
  readonly nextPieceInstanceId: number;
  readonly stageNumber: number;
  readonly phase: RunPhase;
  readonly failReason: RunFailReason | null;
  readonly lastObjectiveType: ObjectiveType | null;
  readonly lastBossType?: ObjectiveType | null;
  readonly lastStageIntensity?: StageIntensity | null;
  readonly moveCount: number;
  readonly lastStageBonus: number;
  readonly boardCells: readonly CellValue[];
  readonly tray: readonly (PieceInstance | null)[];
  readonly scoreState: ScoreStateSnapshot;
  readonly objective: ObjectiveProgressState;
  readonly buffs: BuffSnapshot;
}

export interface RunStateView {
  readonly seed: number;
  readonly gameMode: GameMode;
  readonly dailyDateKey: string | null;
  readonly difficulty: DifficultyMode;
  readonly stageIntensity: StageIntensity;
  readonly stageNumber: number;
  readonly phase: RunPhase;
  readonly failReason: RunFailReason | null;
  readonly lastObjectiveType: ObjectiveType | null;
  readonly lastBossType?: ObjectiveType | null;
  readonly lastStageIntensity?: StageIntensity | null;
  readonly moveCount: number;
  readonly lastStageBonus: number;
  readonly stageScore: number;
  readonly runScore: number;
  readonly comboCount: number;
  readonly maxComboInStage: number;
  readonly occupiedCells: number;
  readonly coreCount: number;
  readonly hasAnyValidMove: boolean;
  readonly objective: ObjectiveProgressState;
  readonly tray: readonly (PieceInstance | null)[];
  readonly buffs: BuffSnapshot;
}

export type RunCommand =
  | { readonly type: 'START_RUN'; readonly seed: number | string; readonly forcedObjective?: ObjectiveType; readonly difficulty?: DifficultyMode; readonly gameMode?: GameMode; readonly dailyDateKey?: string | null }
  | { readonly type: 'PLACE_PIECE'; readonly slotIndex: number; readonly row: number; readonly col: number }
  | { readonly type: 'TICK_TIMER'; readonly dtSeconds: number }
  | { readonly type: 'NEXT_STAGE'; readonly forcedObjective?: ObjectiveType; readonly allowFromAnyPhase?: boolean }
  | { readonly type: 'PICK_BUFF'; readonly buffId: BuffId }
  | { readonly type: 'PICK_REWARD'; readonly cardId: RewardCardId }
  | { readonly type: 'USE_REROLL' }
  | { readonly type: 'USE_BOMB'; readonly row: number; readonly col: number }
  | { readonly type: 'DEBUG_GRANT_BUFF'; readonly buffId: BuffId }
  | { readonly type: 'DEBUG_GRANT_REWARD'; readonly cardId: RewardCardId }
  | { readonly type: 'DEBUG_WIN_STAGE' }
  | { readonly type: 'DEBUG_TRIGGER_FAIL'; readonly reason?: RunFailReason }
  | { readonly type: 'DEBUG_SELECT_OBJECTIVE'; readonly objectiveType: ObjectiveType }
  | { readonly type: 'DEBUG_REDEAL_TRAY' }
  | { readonly type: 'DEBUG_CLEAR_BOARD' }
  | { readonly type: 'DEBUG_SPAWN_CORE'; readonly count: number };

export interface DomainEventMap {
  RUN_STARTED: {
    readonly seed: number;
    readonly gameMode?: GameMode;
    readonly dailyDateKey?: string | null;
    readonly difficulty: DifficultyMode;
    readonly stageNumber: number;
    readonly objectiveType: ObjectiveType;
  };
  STAGE_STARTED: {
    readonly stageNumber: number;
    readonly difficulty?: DifficultyMode;
    readonly stageIntensity?: StageIntensity;
    readonly objectiveType: ObjectiveType;
    readonly target: number;
    readonly coreCount: number;
    readonly obstacleCount?: number;
    readonly goldCount?: number;
  };
  SCORE_GAINED: {
    readonly points: number;
    readonly placementPoints: number;
    readonly lineClearPoints: number;
    readonly comboCount: number;
    readonly linesCleared: number;
    readonly clearedRowsCount: number;
    readonly clearedColsCount: number;
    readonly isAllClear: boolean;
    readonly clearedGoldCount: number;
    readonly source: ScoreGainSource;
    readonly originCells: readonly CellCoord[];
    readonly newRunScore: number;
  };
  PIECE_PLACED: {
    readonly pieceId: string;
    readonly originRow: number;
    readonly originCol: number;
    readonly colorId: TileColorId;
    readonly placedCells: readonly CellCoord[];
  };
  LINES_CLEARED: {
    readonly rows: readonly number[];
    readonly cols: readonly number[];
    readonly clearedCells: readonly CellCoord[];
    readonly linesCleared: number;
    readonly clearedCoreCount: number;
    readonly clearedGoldCount: number;
    readonly isAllClear: boolean;
  };
  CORE_BROKEN: { readonly clearedCount: number; readonly remainingCount: number };
  COMBO_HIT: { readonly comboCount: number; readonly multiplier: number; readonly pointsAwarded: number };
  OBJECTIVE_PROGRESS: {
    readonly objectiveType: ObjectiveType;
    readonly current: number;
    readonly target: number;
    readonly completed: boolean;
  };
  STAGE_CLEARED: {
    readonly stageNumber: number;
    readonly stageScore: number;
    readonly stageBonus: number;
    readonly runScore: number;
  };
  RUN_FAILED: {
    readonly stageNumber: number;
    readonly gameMode?: GameMode;
    readonly dailyDateKey?: string | null;
    readonly difficulty?: DifficultyMode;
    readonly runScore: number;
    readonly reason: RunFailReason;
  };
  TRAY_REFILLED: { readonly pieces: readonly PieceInstance[] };
  BUFF_OFFERED: { readonly stageNumber: number; readonly choices: readonly BuffId[] };
  REWARD_OFFERED: { readonly stageNumber: number; readonly offers: readonly RewardOffer[] };
  BUFF_ACQUIRED: { readonly buffId: BuffId; readonly level: number; readonly viaDebug: boolean };
  REWARD_PICKED: { readonly summary: RewardResolutionSummary; readonly viaDebug: boolean };
  SHIELD_TRIGGERED: {
    readonly centerRow: number;
    readonly centerCol: number;
    readonly destroyedCells: readonly CellCoord[];
    readonly remainingCharges: number;
  };
  REROLL_USED: { readonly remainingCharges: number; readonly pieces: readonly PieceInstance[] };
  BOMB_DETONATED: {
    readonly centerRow: number; readonly centerCol: number;
    readonly destroyedCells: readonly CellCoord[];
    readonly clearedCoreCount: number; readonly clearedGoldCount: number;
    readonly bonusPoints: number; readonly remainingCharges: number;
  };
  GOLD_TILES_SPAWNED: { readonly cells: readonly CellCoord[]; readonly triggerMoveCount: number };
  HAZARD_TILES_SPAWNED: { readonly cells: readonly CellCoord[]; readonly triggerMoveCount: number };
}
