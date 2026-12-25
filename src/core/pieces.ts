import {
  BOARD_SIZE,
  TILE_COLORS,
  type CellCoord,
  type PieceCategory,
  type PieceDefinition,
  type TileColorId,
} from '../shared/types';
import type { Rng } from './rng';

function definePiece(
  id: string,
  pattern: readonly string[],
  weight: number,
  category: PieceCategory,
): PieceDefinition {
  if (weight <= 0 || !Number.isFinite(weight)) {
    throw new RangeError(`Piece "${id}" must have a positive finite weight`);
  }

  const rawCells: CellCoord[] = [];
  let minRow = Number.POSITIVE_INFINITY;
  let minCol = Number.POSITIVE_INFINITY;
  let maxRow = -1;
  let maxCol = -1;

  for (let row = 0; row < pattern.length; row += 1) {
    const line = pattern[row] ?? '';
    for (let col = 0; col < line.length; col += 1) {
      if (line[col] === '#') {
        rawCells.push({ row, col });
        if (row < minRow) minRow = row;
        if (col < minCol) minCol = col;
        if (row > maxRow) maxRow = row;
        if (col > maxCol) maxCol = col;
      }
    }
  }

  if (rawCells.length === 0) {
    throw new RangeError(`Piece "${id}" must contain at least one filled cell`);
  }

  const cells: CellCoord[] = rawCells.map((cell) => ({
    row: cell.row - minRow,
    col: cell.col - minCol,
  }));

  const width = maxCol - minCol + 1;
  const height = maxRow - minRow + 1;

  if (width > BOARD_SIZE || height > BOARD_SIZE) {
    throw new RangeError(`Piece "${id}" exceeds ${BOARD_SIZE}x${BOARD_SIZE} board bounds`);
  }

  return {
    id,
    cells,
    width,
    height,
    cellCount: cells.length,
    weight,
    category,
  };
}

export const PIECE_CATALOG: readonly PieceDefinition[] = [
  // Tiny (1-2 cells)
  definePiece('DOT_1', ['#'], 4, 'tiny'),
  definePiece('DOMINO_H', ['##'], 6, 'tiny'),
  definePiece('DOMINO_V', ['#', '#'], 6, 'tiny'),

  // Lines (3-5 cells)
  definePiece('LINE_3H', ['###'], 8, 'line'),
  definePiece('LINE_3V', ['#', '#', '#'], 8, 'line'),
  definePiece('LINE_4H', ['####'], 6, 'line'),
  definePiece('LINE_4V', ['#', '#', '#', '#'], 6, 'line'),
  definePiece('LINE_5H', ['#####'], 4, 'line'),
  definePiece('LINE_5V', ['#', '#', '#', '#', '#'], 4, 'line'),

  // Squares & Rectangles
  definePiece('SQUARE_2', ['##', '##'], 9, 'square'),
  definePiece('RECT_2x3', ['###', '###'], 5, 'square'),
  definePiece('RECT_3x2', ['##', '##', '##'], 5, 'square'),
  definePiece('SQUARE_3', ['###', '###', '###'], 4, 'square'),

  // Small Corners (3 cells, 2x2)
  definePiece('CORNER_2_TL', ['##', '#.'], 6, 'corner'),
  definePiece('CORNER_2_TR', ['##', '.#'], 6, 'corner'),
  definePiece('CORNER_2_BL', ['#.', '##'], 6, 'corner'),
  definePiece('CORNER_2_BR', ['.#', '##'], 6, 'corner'),

  // Big Corners (5 cells, 3x3)
  definePiece('CORNER_3_TL', ['###', '#..', '#..'], 3, 'corner'),
  definePiece('CORNER_3_TR', ['###', '..#', '..#'], 3, 'corner'),
  definePiece('CORNER_3_BL', ['#..', '#..', '###'], 3, 'corner'),
  definePiece('CORNER_3_BR', ['..#', '..#', '###'], 3, 'corner'),

  // L-Shapes (4 cells)
  definePiece('L_4_0', ['#.', '#.', '##'], 4, 'l_shape'),
  definePiece('L_4_90', ['###', '#..'], 4, 'l_shape'),
  definePiece('L_4_180', ['##', '.#', '.#'], 4, 'l_shape'),
  definePiece('L_4_270', ['..#', '###'], 4, 'l_shape'),

  // J-Shapes (4 cells)
  definePiece('J_4_0', ['.#', '.#', '##'], 4, 'l_shape'),
  definePiece('J_4_90', ['#..', '###'], 4, 'l_shape'),
  definePiece('J_4_180', ['##', '#.', '#.'], 4, 'l_shape'),
  definePiece('J_4_270', ['###', '..#'], 4, 'l_shape'),

  // T-Shapes (4 cells)
  definePiece('T_UP', ['.#.', '###'], 4, 't_shape'),
  definePiece('T_DOWN', ['###', '.#.'], 4, 't_shape'),
  definePiece('T_LEFT', ['.#', '##', '.#'], 4, 't_shape'),
  definePiece('T_RIGHT', ['#.', '##', '#.'], 4, 't_shape'),

  // Z & S Shapes (4 cells)
  definePiece('Z_H', ['##.', '.##'], 3, 'z_shape'),
  definePiece('Z_V', ['.#', '##', '#.'], 3, 'z_shape'),
  definePiece('S_H', ['.##', '##.'], 3, 'z_shape'),
  definePiece('S_V', ['#.', '##', '.#'], 3, 'z_shape'),
];

export const PIECE_BY_ID: ReadonlyMap<string, PieceDefinition> = new Map(
  PIECE_CATALOG.map((piece) => [piece.id, piece]),
);

export function getPieceById(id: string): PieceDefinition {
  const piece = PIECE_BY_ID.get(id);
  if (!piece) {
    throw new Error(`Unknown piece id: "${id}"`);
  }
  return piece;
}

export function pickRandomPieceDef(rng: Rng): PieceDefinition {
  return rng.pickWeighted(PIECE_CATALOG, (piece) => piece.weight);
}

export function pickRandomTileColor(rng: Rng): TileColorId {
  return rng.pick(TILE_COLORS);
}
