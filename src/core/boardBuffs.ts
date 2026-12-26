import {
  BOARD_SIZE,
  CELL_CORE,
  CELL_EMPTY,
  CELL_GOLD,
  type BombResult,
  type CellCoord,
} from '../shared/types';
import { isInBounds, type Board } from './board';
import type { Rng } from './rng';
import { SCORING_CONFIG } from './scoring';

/** Returns clamped board cells inside a `(2*radius+1) x (2*radius+1)` square centered at `(centerRow, centerCol)`. */
export function getBombFootprint(centerRow: number, centerCol: number, radius = 1): CellCoord[] {
  if (!isInBounds(centerRow, centerCol)) return [];
  const cells: CellCoord[] = [];
  const minR = Math.max(0, centerRow - radius);
  const maxR = Math.min(BOARD_SIZE - 1, centerRow + radius);
  const minC = Math.max(0, centerCol - radius);
  const maxC = Math.min(BOARD_SIZE - 1, centerCol + radius);
  for (let r = minR; r <= maxR; r += 1) {
    for (let c = minC; c <= maxC; c += 1) cells.push({ row: r, col: c });
  }
  return cells;
}

/** Detonates a 3x3 area on the board. Rejects empty footprints so players never waste a charge on empty space. */
export function detonateBoardArea(
  board: Board,
  centerRow: number,
  centerCol: number,
  radius = 1,
  goldBonusExtra = 0,
): BombResult {
  const footprint = getBombFootprint(centerRow, centerCol, radius);
  if (footprint.length === 0) {
    return {
      detonated: false, centerRow, centerCol, destroyedCells: [],
      clearedCoreCount: 0, clearedGoldCount: 0, bonusPoints: 0,
      remainingCoreCount: board.getCoreCount(), isAllClear: board.isEmpty(),
    };
  }
  const destroyedCells: CellCoord[] = [];
  let clearedCoreCount = 0;
  let clearedGoldCount = 0;
  for (let i = 0; i < footprint.length; i += 1) {
    const cell = footprint[i]!;
    const value = board.getCell(cell.row, cell.col);
    if (value === CELL_EMPTY) continue;
    if (value === CELL_CORE) clearedCoreCount += 1;
    else if (value === CELL_GOLD) clearedGoldCount += 1;
    board.setCell(cell.row, cell.col, CELL_EMPTY);
    destroyedCells.push(cell);
  }
  return {
    detonated: destroyedCells.length > 0, centerRow, centerCol, destroyedCells,
    clearedCoreCount, clearedGoldCount,
    bonusPoints: clearedGoldCount * (SCORING_CONFIG.goldTileBonus + goldBonusExtra),
    remainingCoreCount: board.getCoreCount(), isAllClear: board.isEmpty(),
  };
}

/** Deterministically turns up to `count` normal color tiles (1..6) into CELL_GOLD without overwriting CORE or GOLD. */
export function gildRandomBoardCells(board: Board, count: number, rng: Rng): CellCoord[] {
  if (!Number.isInteger(count) || count <= 0) return [];
  const candidates: CellCoord[] = [];
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      const val = board.getCell(r, c);
      if (val >= 1 && val <= 6) candidates.push({ row: r, col: c });
    }
  }
  if (candidates.length === 0) return [];
  const chosen = rng.shuffle(candidates).slice(0, Math.min(count, candidates.length));
  for (let i = 0; i < chosen.length; i += 1) board.setCell(chosen[i]!.row, chosen[i]!.col, CELL_GOLD);
  return chosen;
}
