export const BOARD_SIZE = 8;
export const BOARD_CELL_COUNT = BOARD_SIZE * BOARD_SIZE;
export const TRAY_SIZE = 3;

export const CELL_EMPTY = 0;
export const CELL_CORE = 8;
export const CELL_GOLD = 9;

export type TileColorId = 1 | 2 | 3 | 4 | 5 | 6;

export type CellValue =
  | typeof CELL_EMPTY
  | TileColorId
  | typeof CELL_CORE
  | typeof CELL_GOLD;

export const TILE_COLORS: readonly TileColorId[] = [1, 2, 3, 4, 5, 6];

export function isOccupiedCell(value: number): boolean {
  return value !== CELL_EMPTY;
}

export function isCoreCell(value: number): boolean {
  return value === CELL_CORE;
}

export function isGoldCell(value: number): boolean {
  return value === CELL_GOLD;
}

export function isValidCellValue(value: number): value is CellValue {
  return (
    Number.isInteger(value) &&
    (value === CELL_EMPTY ||
      (value >= 1 && value <= 6) ||
      value === CELL_CORE ||
      value === CELL_GOLD)
  );
}

export interface CellCoord {
  readonly row: number;
  readonly col: number;
}

export type PieceCategory =
  | 'tiny'
  | 'line'
  | 'square'
  | 'corner'
  | 'l_shape'
  | 't_shape'
  | 'z_shape';

export interface PieceDefinition {
  readonly id: string;
  readonly cells: readonly CellCoord[];
  readonly width: number;
  readonly height: number;
  readonly cellCount: number;
  readonly weight: number;
  readonly category: PieceCategory;
}

export interface PieceInstance {
  readonly instanceId: number;
  readonly defId: string;
  readonly colorId: TileColorId;
}

export interface ClearPreview {
  readonly valid: boolean;
  readonly fullRows: readonly number[];
  readonly fullCols: readonly number[];
  readonly clearedCellCount: number;
  readonly clearedCoreCount: number;
  readonly clearedGoldCount: number;
}

export interface PlaceResult {
  readonly placed: boolean;
  readonly placedCells: readonly CellCoord[];
  readonly clearedRows: readonly number[];
  readonly clearedCols: readonly number[];
  readonly clearedCells: readonly CellCoord[];
  readonly linesCleared: number;
  readonly clearedCoreCount: number;
  readonly clearedGoldCount: number;
  readonly remainingCoreCount: number;
  readonly isAllClear: boolean;
}

export type ObjectiveType =
  | 'SCORE_TARGET'
  | 'TIME_ATTACK'
  | 'COMBO_STREAK'
  | 'BIG_BLAST'
  | 'LINE_HUNTER'
  | 'CORE_BREAKER';

export type BuffId =
  | 'COMBO_AMPLIFIER'
  | 'REROLL_TRAY'
  | 'TIME_WARP'
  | 'LINE_SHARPER'
  | 'SAFETY_BOMB'
  | 'GOLDEN_TOUCH';

export type ThemeId =
  | 'DEEP_SPACE'
  | 'SOLAR_DESERT'
  | 'ABYSSAL_SEA'
  | 'MIDNIGHT_SKY'
  | 'ALIEN_PLANET';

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

export interface BuffStack { readonly id: BuffId; readonly level: number; }
export interface BuffSnapshot {
  readonly stacks: readonly BuffStack[];
  readonly rerollCharges: number;
  readonly bombCharges: number;
  readonly midasMoveCounter: number;
  readonly pendingChoices: readonly BuffId[];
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

export interface RunSnapshot {
  readonly kind: typeof RUN_SNAPSHOT_KIND;
  readonly version: typeof RUN_SNAPSHOT_VERSION;
  readonly seed: number;
  readonly rngState: number;
  readonly nextPieceInstanceId: number;
  readonly stageNumber: number;
  readonly phase: RunPhase;
  readonly failReason: RunFailReason | null;
  readonly lastObjectiveType: ObjectiveType | null;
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
  readonly stageNumber: number;
  readonly phase: RunPhase;
  readonly failReason: RunFailReason | null;
  readonly lastObjectiveType: ObjectiveType | null;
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

export interface ObjectiveModifiers {
  readonly extraTimeSeconds?: number;
  readonly extraMoves?: number;
}

export interface ObjectiveConfig {
  readonly type: ObjectiveType;
  readonly title: string;
  readonly target: number;
  readonly timeLimitSeconds: number | null;
  readonly moveLimit: number | null;
  readonly altLinesTarget: number | null;
  readonly coreCount: number | null;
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
}

export type RunCommand =
  | { readonly type: 'START_RUN'; readonly seed: number | string; readonly forcedObjective?: ObjectiveType }
  | { readonly type: 'PLACE_PIECE'; readonly slotIndex: number; readonly row: number; readonly col: number }
  | { readonly type: 'TICK_TIMER'; readonly dtSeconds: number }
  | { readonly type: 'NEXT_STAGE'; readonly forcedObjective?: ObjectiveType; readonly allowFromAnyPhase?: boolean }
  | { readonly type: 'PICK_BUFF'; readonly buffId: BuffId }
  | { readonly type: 'USE_REROLL' }
  | { readonly type: 'USE_BOMB'; readonly row: number; readonly col: number }
  | { readonly type: 'DEBUG_GRANT_BUFF'; readonly buffId: BuffId }
  | { readonly type: 'DEBUG_WIN_STAGE' }
  | { readonly type: 'DEBUG_TRIGGER_FAIL'; readonly reason?: RunFailReason }
  | { readonly type: 'DEBUG_SELECT_OBJECTIVE'; readonly objectiveType: ObjectiveType }
  | { readonly type: 'DEBUG_REDEAL_TRAY' }
  | { readonly type: 'DEBUG_CLEAR_BOARD' }
  | { readonly type: 'DEBUG_SPAWN_CORE'; readonly count: number };

export interface DomainEventMap {
  RUN_STARTED: {
    readonly seed: number;
    readonly stageNumber: number;
    readonly objectiveType: ObjectiveType;
  };
  STAGE_STARTED: {
    readonly stageNumber: number;
    readonly objectiveType: ObjectiveType;
    readonly target: number;
    readonly coreCount: number;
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
  CORE_BROKEN: {
    readonly clearedCount: number;
    readonly remainingCount: number;
  };
  COMBO_HIT: {
    readonly comboCount: number;
    readonly multiplier: number;
    readonly pointsAwarded: number;
  };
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
    readonly runScore: number;
    readonly reason: RunFailReason;
  };
  TRAY_REFILLED: { readonly pieces: readonly PieceInstance[] };
  BUFF_OFFERED: { readonly stageNumber: number; readonly choices: readonly BuffId[] };
  BUFF_ACQUIRED: { readonly buffId: BuffId; readonly level: number; readonly viaDebug: boolean };
  REROLL_USED: { readonly remainingCharges: number; readonly pieces: readonly PieceInstance[] };
  BOMB_DETONATED: {
    readonly centerRow: number; readonly centerCol: number;
    readonly destroyedCells: readonly CellCoord[];
    readonly clearedCoreCount: number; readonly clearedGoldCount: number;
    readonly bonusPoints: number; readonly remainingCharges: number;
  };
  GOLD_TILES_SPAWNED: { readonly cells: readonly CellCoord[]; readonly triggerMoveCount: number };
}
