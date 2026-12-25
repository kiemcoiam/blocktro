import {
  BOARD_CELL_COUNT,
  BOARD_SIZE,
  CELL_CORE,
  CELL_EMPTY,
  CELL_GOLD,
  isValidCellValue,
  type CellCoord,
  type CellValue,
  type ClearPreview,
  type PieceDefinition,
  type PlaceResult,
  type TileColorId,
} from '../shared/types';
import type { Rng } from './rng';

const INVALID_PREVIEW: ClearPreview = {
  valid: false,
  fullRows: [],
  fullCols: [],
  clearedCellCount: 0,
  clearedCoreCount: 0,
  clearedGoldCount: 0,
};

export function isInBounds(row: number, col: number): boolean {
  return Number.isInteger(row) && Number.isInteger(col) && row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
}

export class Board {
  private readonly cells: Uint8Array;

  constructor(initialCells?: Uint8Array) {
    if (initialCells && initialCells.length !== BOARD_CELL_COUNT) {
      throw new RangeError(`Board expects ${BOARD_CELL_COUNT} cells, got ${initialCells.length}`);
    }
    this.cells = initialCells ? new Uint8Array(initialCells) : new Uint8Array(BOARD_CELL_COUNT);
  }

  private toIndex(row: number, col: number): number {
    if (!isInBounds(row, col)) throw new RangeError(`Board coordinate out of bounds: (${row}, ${col})`);
    return row * BOARD_SIZE + col;
  }

  getCell(row: number, col: number): CellValue {
    return this.cells[this.toIndex(row, col)] as CellValue;
  }

  setCell(row: number, col: number, value: CellValue): void {
    if (!isValidCellValue(value)) throw new RangeError(`Invalid cell value: ${value}`);
    this.cells[this.toIndex(row, col)] = value;
  }

  clear(): void {
    this.cells.fill(CELL_EMPTY);
  }

  clone(): Board {
    return new Board(this.cells);
  }

  getOccupiedCount(): number {
    let count = 0;
    for (let i = 0; i < BOARD_CELL_COUNT; i += 1) if (this.cells[i] !== CELL_EMPTY) count += 1;
    return count;
  }

  isEmpty(): boolean {
    return this.getOccupiedCount() === 0;
  }

  getCoreCount(): number {
    let count = 0;
    for (let i = 0; i < BOARD_CELL_COUNT; i += 1) if (this.cells[i] === CELL_CORE) count += 1;
    return count;
  }

  getCoreCoords(): CellCoord[] {
    const coords: CellCoord[] = [];
    for (let i = 0; i < BOARD_CELL_COUNT; i += 1) {
      if (this.cells[i] === CELL_CORE) coords.push({ row: Math.floor(i / BOARD_SIZE), col: i % BOARD_SIZE });
    }
    return coords;
  }

  /** Deterministically spawns CORE tiles on empty cells without completing any line. */
  spawnCoreTiles(count: number, rng: Rng): CellCoord[] {
    if (!Number.isInteger(count) || count < 0) {
      throw new RangeError(`Core tile count must be a non-negative integer, got ${count}`);
    }
    if (count === 0) return [];

    const emptyIndices: number[] = [];
    for (let i = 0; i < BOARD_CELL_COUNT; i += 1) if (this.cells[i] === CELL_EMPTY) emptyIndices.push(i);

    const placed: CellCoord[] = [];
    for (const index of rng.shuffle(emptyIndices)) {
      if (placed.length >= count) break;
      const row = Math.floor(index / BOARD_SIZE);
      const col = index % BOARD_SIZE;
      this.cells[index] = CELL_CORE;
      if (this.isRowFull(row) || this.isColFull(col)) {
        this.cells[index] = CELL_EMPTY;
        continue;
      }
      placed.push({ row, col });
    }
    return placed;
  }

  canPlacePiece(piece: PieceDefinition, originRow: number, originCol: number): boolean {
    if (
      !Number.isInteger(originRow) ||
      !Number.isInteger(originCol) ||
      originRow < 0 ||
      originCol < 0 ||
      originRow + piece.height > BOARD_SIZE ||
      originCol + piece.width > BOARD_SIZE
    ) {
      return false;
    }
    for (let i = 0; i < piece.cells.length; i += 1) {
      const cell = piece.cells[i]!;
      if (this.cells[(originRow + cell.row) * BOARD_SIZE + (originCol + cell.col)] !== CELL_EMPTY) return false;
    }
    return true;
  }

  previewPlacement(piece: PieceDefinition, originRow: number, originCol: number): ClearPreview {
    if (!this.canPlacePiece(piece, originRow, originCol)) return INVALID_PREVIEW;

    const pieceRowMask = new Uint8Array(BOARD_SIZE);
    for (let i = 0; i < piece.cells.length; i += 1) {
      const cell = piece.cells[i]!;
      const r = originRow + cell.row;
      pieceRowMask[r] = (pieceRowMask[r] ?? 0) | (1 << (originCol + cell.col));
    }

    const { rows, cols, rowBits, colBits } = this.scanFullLines(pieceRowMask);
    const { clearedCellCount, clearedCoreCount, clearedGoldCount } = this.resolveClearedLines(rowBits, colBits, false);
    return { valid: true, fullRows: rows, fullCols: cols, clearedCellCount, clearedCoreCount, clearedGoldCount };
  }

  placePiece(piece: PieceDefinition, originRow: number, originCol: number, colorId: TileColorId = 1): PlaceResult {
    if (!this.canPlacePiece(piece, originRow, originCol)) {
      return {
        placed: false,
        placedCells: [],
        clearedRows: [],
        clearedCols: [],
        clearedCells: [],
        linesCleared: 0,
        clearedCoreCount: 0,
        clearedGoldCount: 0,
        remainingCoreCount: this.getCoreCount(),
        isAllClear: false,
      };
    }

    const placedCells: CellCoord[] = [];
    for (let i = 0; i < piece.cells.length; i += 1) {
      const cell = piece.cells[i]!;
      const row = originRow + cell.row;
      const col = originCol + cell.col;
      this.cells[row * BOARD_SIZE + col] = colorId;
      placedCells.push({ row, col });
    }

    // Detect all full rows and columns simultaneously BEFORE clearing any cell.
    const { rows, cols, rowBits, colBits } = this.scanFullLines();
    const { clearedCells, clearedCoreCount, clearedGoldCount } = this.resolveClearedLines(rowBits, colBits, true);

    return {
      placed: true,
      placedCells,
      clearedRows: rows,
      clearedCols: cols,
      clearedCells,
      linesCleared: rows.length + cols.length,
      clearedCoreCount,
      clearedGoldCount,
      remainingCoreCount: this.getCoreCount(),
      isAllClear: this.isEmpty(),
    };
  }

  getValidPlacements(piece: PieceDefinition): CellCoord[] {
    const valid: CellCoord[] = [];
    for (let row = 0; row <= BOARD_SIZE - piece.height; row += 1) {
      for (let col = 0; col <= BOARD_SIZE - piece.width; col += 1) {
        if (this.canPlacePiece(piece, row, col)) valid.push({ row, col });
      }
    }
    return valid;
  }

  canFitPiece(piece: PieceDefinition): boolean {
    for (let row = 0; row <= BOARD_SIZE - piece.height; row += 1) {
      for (let col = 0; col <= BOARD_SIZE - piece.width; col += 1) {
        if (this.canPlacePiece(piece, row, col)) return true;
      }
    }
    return false;
  }

  hasAnyValidMove(pieces: readonly (PieceDefinition | null | undefined)[]): boolean {
    for (let i = 0; i < pieces.length; i += 1) {
      const piece = pieces[i];
      if (piece && this.canFitPiece(piece)) return true;
    }
    return false;
  }

  toArray(): CellValue[] {
    return Array.from(this.cells) as CellValue[];
  }

  static fromArray(cells: readonly number[]): Board {
    if (cells.length !== BOARD_CELL_COUNT) throw new RangeError(`Expected ${BOARD_CELL_COUNT} cells`);
    const buffer = new Uint8Array(BOARD_CELL_COUNT);
    for (let i = 0; i < BOARD_CELL_COUNT; i += 1) {
      const value = cells[i]!;
      if (!isValidCellValue(value)) throw new RangeError(`Invalid cell value at ${i}: ${value}`);
      buffer[i] = value;
    }
    return new Board(buffer);
  }

  static fromPattern(rows: readonly string[]): Board {
    if (rows.length !== BOARD_SIZE) throw new RangeError(`Expected ${BOARD_SIZE} rows`);
    const board = new Board();
    for (let r = 0; r < BOARD_SIZE; r += 1) {
      const line = rows[r]!;
      if (line.length !== BOARD_SIZE) throw new RangeError(`Row ${r} must have length ${BOARD_SIZE}`);
      for (let c = 0; c < BOARD_SIZE; c += 1) {
        const ch = line[c]!;
        if (ch === '.') continue;
        if (ch === '#') board.setCell(r, c, 1);
        else if (ch >= '1' && ch <= '6') board.setCell(r, c, Number(ch) as TileColorId);
        else if (ch === 'C') board.setCell(r, c, CELL_CORE);
        else if (ch === 'G') board.setCell(r, c, CELL_GOLD);
        else throw new RangeError(`Unknown pattern character "${ch}" at (${r}, ${c})`);
      }
    }
    return board;
  }

  private scanFullLines(pieceRowMask?: Uint8Array) {
    const rows: number[] = [];
    const cols: number[] = [];
    let rowBits = 0;
    let colBits = 0;
    for (let i = 0; i < BOARD_SIZE; i += 1) {
      if (this.isRowFull(i, pieceRowMask)) { rows.push(i); rowBits |= 1 << i; }
      if (this.isColFull(i, pieceRowMask)) { cols.push(i); colBits |= 1 << i; }
    }
    return { rows, cols, rowBits, colBits };
  }

  private resolveClearedLines(rowBits: number, colBits: number, mutate: boolean) {
    const clearedCells: CellCoord[] = [];
    let clearedCellCount = 0;
    let clearedCoreCount = 0;
    let clearedGoldCount = 0;
    if (rowBits === 0 && colBits === 0) return { clearedCells, clearedCellCount, clearedCoreCount, clearedGoldCount };
    for (let r = 0; r < BOARD_SIZE; r += 1) {
      const rowCleared = (rowBits & (1 << r)) !== 0;
      const offset = r * BOARD_SIZE;
      for (let c = 0; c < BOARD_SIZE; c += 1) {
        if (!rowCleared && (colBits & (1 << c)) === 0) continue;
        const idx = offset + c;
        const value = this.cells[idx];
        clearedCellCount += 1;
        if (value === CELL_CORE) clearedCoreCount += 1;
        else if (value === CELL_GOLD) clearedGoldCount += 1;
        if (mutate) { this.cells[idx] = CELL_EMPTY; clearedCells.push({ row: r, col: c }); }
      }
    }
    return { clearedCells, clearedCellCount, clearedCoreCount, clearedGoldCount };
  }

  private isRowFull(row: number, pieceRowMask?: Uint8Array): boolean {
    const offset = row * BOARD_SIZE;
    const mask = pieceRowMask ? (pieceRowMask[row] ?? 0) : 0;
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      if (this.cells[offset + c] === CELL_EMPTY && (mask & (1 << c)) === 0) return false;
    }
    return true;
  }

  private isColFull(col: number, pieceRowMask?: Uint8Array): boolean {
    const colBit = 1 << col;
    for (let r = 0; r < BOARD_SIZE; r += 1) {
      const covered = pieceRowMask ? ((pieceRowMask[r] ?? 0) & colBit) !== 0 : false;
      if (this.cells[r * BOARD_SIZE + col] === CELL_EMPTY && !covered) return false;
    }
    return true;
  }
}
