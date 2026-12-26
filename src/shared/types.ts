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

export * from './runTypes';
