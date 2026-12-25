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

export interface DomainEventMap {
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
  TRAY_REFILLED: {
    readonly pieces: readonly PieceInstance[];
  };
}
