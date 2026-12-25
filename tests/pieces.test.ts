import { describe, expect, it } from 'vitest';
import {
  PIECE_BY_ID,
  PIECE_CATALOG,
  getPieceById,
  pickRandomPieceDef,
  pickRandomTileColor,
} from '../src/core/pieces';
import { createRng } from '../src/core/rng';
import { BOARD_SIZE, TILE_COLORS } from '../src/shared/types';

describe('PIECE_CATALOG', () => {
  it('contains unique, normalized, non-overlapping pieces within 8x8 bounds', () => {
    expect(PIECE_CATALOG.length).toBeGreaterThanOrEqual(30);

    const seenIds = new Set<string>();
    const seenShapes = new Set<string>();

    for (const piece of PIECE_CATALOG) {
      expect(seenIds.has(piece.id)).toBe(false);
      seenIds.add(piece.id);

      expect(piece.weight).toBeGreaterThan(0);
      expect(piece.cellCount).toBe(piece.cells.length);
      expect(piece.cellCount).toBeGreaterThanOrEqual(1);
      expect(piece.width).toBeGreaterThanOrEqual(1);
      expect(piece.height).toBeGreaterThanOrEqual(1);
      expect(piece.width).toBeLessThanOrEqual(BOARD_SIZE);
      expect(piece.height).toBeLessThanOrEqual(BOARD_SIZE);

      let minRow = Number.POSITIVE_INFINITY;
      let minCol = Number.POSITIVE_INFINITY;
      let maxRow = -1;
      let maxCol = -1;
      const cellKeys = new Set<string>();

      for (const cell of piece.cells) {
        expect(Number.isInteger(cell.row)).toBe(true);
        expect(Number.isInteger(cell.col)).toBe(true);
        const key = `${cell.row},${cell.col}`;
        expect(cellKeys.has(key)).toBe(false);
        cellKeys.add(key);

        if (cell.row < minRow) minRow = cell.row;
        if (cell.col < minCol) minCol = cell.col;
        if (cell.row > maxRow) maxRow = cell.row;
        if (cell.col > maxCol) maxCol = cell.col;
      }

      expect(minRow).toBe(0);
      expect(minCol).toBe(0);
      expect(maxRow + 1).toBe(piece.height);
      expect(maxCol + 1).toBe(piece.width);

      const signature = [...cellKeys].sort().join('|');
      expect(seenShapes.has(signature)).toBe(false);
      seenShapes.add(signature);
    }

    expect(PIECE_BY_ID.size).toBe(PIECE_CATALOG.length);
  });

  it('resolves known piece IDs and throws on unknown IDs', () => {
    const square3 = getPieceById('SQUARE_3');
    expect(square3.width).toBe(3);
    expect(square3.height).toBe(3);
    expect(square3.cellCount).toBe(9);

    expect(() => getPieceById('NON_EXISTENT_PIECE')).toThrow();
  });

  it('picks pieces and tile colors deterministically with Rng', () => {
    const rngA = createRng('pieces-seed');
    const rngB = createRng('pieces-seed');

    for (let i = 0; i < 50; i += 1) {
      const pieceA = pickRandomPieceDef(rngA);
      const pieceB = pickRandomPieceDef(rngB);
      expect(pieceA.id).toBe(pieceB.id);

      const colorA = pickRandomTileColor(rngA);
      const colorB = pickRandomTileColor(rngB);
      expect(colorA).toBe(colorB);
      expect(TILE_COLORS).toContain(colorA);
    }
  });
});
