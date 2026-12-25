import { describe, expect, it } from 'vitest';
import { Board, isInBounds } from '../src/core/board';
import { getPieceById } from '../src/core/pieces';
import { createRng } from '../src/core/rng';
import { BOARD_SIZE, CELL_CORE, CELL_EMPTY, CELL_GOLD } from '../src/shared/types';

const DOT_1 = getPieceById('DOT_1');
const DOMINO_H = getPieceById('DOMINO_H');
const DOMINO_V = getPieceById('DOMINO_V');
const LINE_5H = getPieceById('LINE_5H');
const LINE_5V = getPieceById('LINE_5V');
const SQUARE_2 = getPieceById('SQUARE_2');
const SQUARE_3 = getPieceById('SQUARE_3');
const CORNER_2_TL = getPieceById('CORNER_2_TL');

describe('Board 8x8 boundaries and validation', () => {
  it('validates 4 corners, exact edge fits, and rejects out-of-bounds or non-integer coords', () => {
    const board = new Board();

    expect(isInBounds(0, 0)).toBe(true);
    expect(isInBounds(7, 7)).toBe(true);
    expect(isInBounds(-1, 0)).toBe(false);
    expect(isInBounds(0, 8)).toBe(false);
    expect(isInBounds(1.5, 0)).toBe(false);
    expect(isInBounds(Number.NaN, 0)).toBe(false);

    for (const [r, c] of [[0, 0], [0, 7], [7, 0], [7, 7]] as const) {
      expect(board.canPlacePiece(DOT_1, r, c)).toBe(true);
    }

    expect(board.canPlacePiece(LINE_5H, 7, 3)).toBe(true);
    expect(board.canPlacePiece(LINE_5H, 7, 4)).toBe(false);
    expect(board.canPlacePiece(LINE_5V, 3, 7)).toBe(true);
    expect(board.canPlacePiece(LINE_5V, 4, 7)).toBe(false);
    expect(board.canPlacePiece(SQUARE_3, 5, 5)).toBe(true);
    expect(board.canPlacePiece(SQUARE_3, 5, 6)).toBe(false);
    expect(board.canPlacePiece(SQUARE_3, 6, 5)).toBe(false);

    expect(board.canPlacePiece(DOT_1, -1, 0)).toBe(false);
    expect(board.canPlacePiece(DOT_1, 0, -1)).toBe(false);
    expect(board.canPlacePiece(DOT_1, 8, 0)).toBe(false);
    expect(board.canPlacePiece(DOT_1, 0, 8)).toBe(false);
    expect(board.canPlacePiece(DOT_1, 0.5, 0)).toBe(false);
    expect(board.canPlacePiece(DOT_1, Number.NaN, 2)).toBe(false);
  });

  it('rejects overlap with normal, CORE, and GOLD tiles without mutating board', () => {
    const board = new Board();
    board.setCell(2, 2, 3);
    board.setCell(4, 4, CELL_CORE);
    board.setCell(6, 6, CELL_GOLD);
    const snapshot = board.toArray();

    expect(board.placePiece(DOT_1, 2, 2, 1).placed).toBe(false);
    expect(board.placePiece(SQUARE_2, 3, 3, 2).placed).toBe(false);
    expect(board.placePiece(DOT_1, 6, 6, 4).placed).toBe(false);
    expect(board.placePiece(LINE_5H, 7, 4, 1).placed).toBe(false);
    expect(board.toArray()).toEqual(snapshot);
  });

  it('allows hollow bounding-box corner to overlap an occupied cell', () => {
    const board = new Board();
    board.setCell(1, 1, 5);
    expect(board.canPlacePiece(CORNER_2_TL, 0, 0)).toBe(true);

    const result = board.placePiece(CORNER_2_TL, 0, 0, 2);
    expect(result.placed).toBe(true);
    expect([board.getCell(0, 0), board.getCell(0, 1), board.getCell(1, 0), board.getCell(1, 1)]).toEqual([
      2, 2, 2, 5,
    ]);
  });
});

describe('Board simultaneous line clear, preview, and All Clear', () => {
  it('clears a single edge row and a single edge column', () => {
    const board = Board.fromPattern([
      '#######.', '........', '........', '........',
      '........', '........', '........', '........',
    ]);

    const preview = board.previewPlacement(DOT_1, 0, 7);
    expect(preview).toEqual({
      valid: true,
      fullRows: [0],
      fullCols: [],
      clearedCellCount: 8,
      clearedCoreCount: 0,
      clearedGoldCount: 0,
    });
    expect(board.getCell(0, 7)).toBe(CELL_EMPTY);

    const res = board.placePiece(DOT_1, 0, 7, 4);
    expect(res.placed).toBe(true);
    expect(res.clearedRows).toEqual([0]);
    expect(res.clearedCols).toEqual([]);
    expect(res.linesCleared).toBe(1);
    expect(res.clearedCells).toHaveLength(8);
    expect(res.isAllClear).toBe(true);
    expect(board.isEmpty()).toBe(true);

    const colBoard = Board.fromPattern([
      '.......#', '.......#', '.......#', '.......#',
      '.......#', '.......#', '.......#', '........',
    ]);
    const colRes = colBoard.placePiece(DOT_1, 7, 7, 5);
    expect(colRes.clearedRows).toEqual([]);
    expect(colRes.clearedCols).toEqual([7]);
    expect(colRes.linesCleared).toBe(1);
    expect(colRes.clearedCells).toHaveLength(8);
    expect(colRes.isAllClear).toBe(true);
  });

  it('clears intersecting row + column simultaneously and deduplicates the intersection cell', () => {
    const board = Board.fromPattern([
      '...#....', '...#....', '...#....', '###.####',
      '...#....', '...#....', '...#....', '...#...1',
    ]);

    const preview = board.previewPlacement(DOT_1, 3, 3);
    expect(preview.valid).toBe(true);
    expect(preview.fullRows).toEqual([3]);
    expect(preview.fullCols).toEqual([3]);
    expect(preview.clearedCellCount).toBe(15);

    const res = board.placePiece(DOT_1, 3, 3, 2);
    expect(res.clearedRows).toEqual([3]);
    expect(res.clearedCols).toEqual([3]);
    expect(res.linesCleared).toBe(2);
    expect(res.clearedCells).toHaveLength(15);
    expect(res.isAllClear).toBe(false);
    expect(board.getCell(7, 7)).toBe(1);
    expect(board.getOccupiedCount()).toBe(1);
  });

  it('handles 2x2 quad cross clear (2 rows + 2 cols = 4 lines, 28 unique cells)', () => {
    const board = Board.fromPattern([
      '..##....', '..##....', '##..####', '##..####',
      '..##....', '..##....', '..##....', '..##....',
    ]);

    const res = board.placePiece(SQUARE_2, 2, 2, 6);
    expect(res.linesCleared).toBe(4);
    expect(res.clearedRows).toEqual([2, 3]);
    expect(res.clearedCols).toEqual([2, 3]);
    expect(res.clearedCells).toHaveLength(28);
    expect(res.isAllClear).toBe(true);
  });

  it('handles mega 6-line clear with SQUARE_3 (3 rows + 3 cols = 39 unique cells)', () => {
    const board = Board.fromPattern([
      '.....###', '.....###', '.....###', '.....###',
      '.....###', '#####...', '#####...', '#####...',
    ]);

    const res = board.placePiece(SQUARE_3, 5, 5, 3);
    expect(res.linesCleared).toBe(6);
    expect(res.clearedRows).toEqual([5, 6, 7]);
    expect(res.clearedCols).toEqual([5, 6, 7]);
    expect(res.clearedCells).toHaveLength(39);
    expect(res.isAllClear).toBe(true);
  });
});

describe('Board CORE and GOLD tiles', () => {
  it('spawns CORE tiles deterministically without pre-completing any row or column', () => {
    const b1 = new Board();
    const b2 = new Board();
    const c1 = b1.spawnCoreTiles(10, createRng('core-seed'));
    const c2 = b2.spawnCoreTiles(10, createRng('core-seed'));

    expect(c1).toEqual(c2);
    expect(c1).toHaveLength(10);
    expect(b1.getCoreCount()).toBe(10);
    expect(b1.getCoreCoords()).toHaveLength(10);

    const heavy = new Board();
    heavy.spawnCoreTiles(56, createRng(777));
    for (let r = 0; r < BOARD_SIZE; r += 1) {
      let rowCount = 0;
      let colCount = 0;
      for (let c = 0; c < BOARD_SIZE; c += 1) {
        if (heavy.getCell(r, c) !== CELL_EMPTY) rowCount += 1;
        if (heavy.getCell(c, r) !== CELL_EMPTY) colCount += 1;
      }
      expect(rowCount).toBeLessThan(BOARD_SIZE);
      expect(colCount).toBeLessThan(BOARD_SIZE);
    }
  });

  it('breaks CORE and GOLD tiles in cleared lines and counts intersection CORE once', () => {
    const board = Board.fromPattern([
      '..#.....', '........', '#.C###G#', '..#.....',
      '..C.....', '..#.....', '..#.....', '..#....C',
    ]);

    expect(board.getCoreCount()).toBe(3);

    const preview = board.previewPlacement(CORNER_2_TL, 1, 1);
    expect(preview.valid).toBe(true);
    expect(preview.fullRows).toEqual([2]);
    expect(preview.fullCols).toEqual([2]);
    expect(preview.clearedCellCount).toBe(15);
    expect(preview.clearedCoreCount).toBe(2); // (2,2) once + (4,2)
    expect(preview.clearedGoldCount).toBe(1); // (2,6)

    const res = board.placePiece(CORNER_2_TL, 1, 1, 1);
    expect(res.placed).toBe(true);
    expect(res.linesCleared).toBe(2);
    expect(res.clearedCells).toHaveLength(15);
    expect(res.clearedCoreCount).toBe(2);
    expect(res.clearedGoldCount).toBe(1);
    expect(res.remainingCoreCount).toBe(1);
    expect(board.getCoreCoords()).toEqual([{ row: 7, col: 7 }]);
  });
});

describe('Board move detection, deadlock, and serialization', () => {
  it('computes exact placement counts on an empty 8x8 board', () => {
    const board = new Board();
    expect(board.getValidPlacements(DOT_1)).toHaveLength(64);
    expect(board.getValidPlacements(SQUARE_3)).toHaveLength(36);
    expect(board.getValidPlacements(LINE_5H)).toHaveLength(32);
    expect(board.getValidPlacements(LINE_5V)).toHaveLength(32);
  });

  it('detects checkerboard deadlock for >=2-cell pieces while DOT_1 still fits', () => {
    const board = Board.fromPattern([
      '#.#.#.#.', '.#.#.#.#', '#.#.#.#.', '.#.#.#.#',
      '#.#.#.#.', '.#.#.#.#', '#.#.#.#.', '.#.#.#.#',
    ]);

    expect(board.hasAnyValidMove([DOMINO_H, DOMINO_V, SQUARE_2])).toBe(false);
    expect(board.hasAnyValidMove([null, undefined])).toBe(false);
    expect(board.hasAnyValidMove([SQUARE_3, null, DOT_1])).toBe(true);
  });

  it('detects tight corner fit when square pieces cannot fit', () => {
    const board = Board.fromPattern([
      '########', '########', '########', '########',
      '########', '########', '######..', '######.#',
    ]);

    expect(board.canFitPiece(SQUARE_2)).toBe(false);
    expect(board.canFitPiece(CORNER_2_TL)).toBe(true);
    expect(board.hasAnyValidMove([SQUARE_3, LINE_5H, CORNER_2_TL])).toBe(true);
  });

  it('round-trips toArray/fromArray and isolates clone() from mutations', () => {
    const board = new Board();
    board.setCell(0, 0, 1);
    board.setCell(3, 5, CELL_CORE);
    board.setCell(7, 7, CELL_GOLD);

    const restored = Board.fromArray(board.toArray());
    expect(restored.toArray()).toEqual(board.toArray());

    const cloned = board.clone();
    cloned.clear();
    expect(cloned.isEmpty()).toBe(true);
    expect(board.getOccupiedCount()).toBe(3);

    expect(() => Board.fromArray([0, 1, 2])).toThrow(RangeError);
    expect(() => Board.fromArray(new Array<number>(64).fill(99))).toThrow(RangeError);
    expect(() => board.getCell(-1, 0)).toThrow(RangeError);
  });
});
