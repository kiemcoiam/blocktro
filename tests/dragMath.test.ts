import { describe, expect, it } from 'vitest';
import { Board } from '../src/core/board';
import { getPieceById } from '../src/core/pieces';
import {
  MAGNETIC_SNAP_RADIUS,
  SNAP_OUTSIDE_TOLERANCE,
  TOUCH_OFFSET_Y,
  computeDragAnchor,
  computePieceTopLeft,
  computeRawGridOrigin,
  easeOutCubic,
  findSnapOrigin,
  findTraySlotForPickup,
} from '../src/render/dragMath';
import {
  boardCellToPoint,
  computePortraitLayout,
  type Point2D,
  type PortraitLayout,
} from '../src/render/layout';
import type { PieceDefinition } from '../src/shared/types';

const IPHONE_15_PRO = computePortraitLayout(
  { width: 393, height: 852 },
  { top: 59, right: 0, bottom: 34, left: 0 },
);
const IPHONE_SE_SAFARI = computePortraitLayout({ width: 375, height: 548 });

/** Helper: returns the exact stage center of a piece placed at `(originRow, originCol)`. */
function pieceCenterAt(
  layout: PortraitLayout,
  piece: PieceDefinition,
  originRow: number,
  originCol: number,
): Point2D {
  const topLeft = boardCellToPoint(layout, originRow, originCol);
  return {
    x: topLeft.x + (piece.width * layout.cellSize) / 2,
    y: topLeft.y + (piece.height * layout.cellSize) / 2,
  };
}

describe('touch offset & anchor math', () => {
  it('applies +150px vertical lift on touch and 0px on mouse/pen', () => {
    expect(TOUCH_OFFSET_Y).toBe(150);
    expect(computeDragAnchor({ x: 200, y: 500 }, 'touch')).toEqual({ x: 200, y: 350 });
    expect(computeDragAnchor({ x: 200, y: 500 }, 'mouse')).toEqual({ x: 200, y: 500 });
    expect(computeDragAnchor({ x: 200, y: 500 }, 'pen')).toEqual({ x: 200, y: 500 });
  });

  it('supports custom baseOffset and falls back safely on invalid values', () => {
    expect(computeDragAnchor({ x: 100, y: 300 }, 'touch', 80)).toEqual({ x: 100, y: 220 });
    expect(computeDragAnchor({ x: 100, y: 300 }, 'touch', Number.NaN)).toEqual({
      x: 100,
      y: 300 - TOUCH_OFFSET_Y,
    });
    expect(computeDragAnchor({ x: 100, y: 300 }, 'touch', -10)).toEqual({
      x: 100,
      y: 300 - TOUCH_OFFSET_Y,
    });
  });

  it('centers piece top-left accurately around drag anchor', () => {
    const topLeft = computePieceTopLeft({ x: 190, y: 250 }, 3, 2, 40);
    expect(topLeft).toEqual({ x: 130, y: 210 });
  });
});

describe('findSnapOrigin', () => {
  it('snaps accurately with +150px touch offset across corners and shapes on iPhone layouts', () => {
    const board = new Board();
    const shapes = ['DOT_1', 'SQUARE_2', 'SQUARE_3', 'LINE_5H', 'LINE_5V', 'L_4_90'];

    for (const layout of [IPHONE_15_PRO, IPHONE_SE_SAFARI]) {
      for (const id of shapes) {
        const piece = getPieceById(id);
        const maxRow = 8 - piece.height;
        const maxCol = 8 - piece.width;
        const targets = [
          { row: 0, col: 0 },
          { row: 0, col: maxCol },
          { row: maxRow, col: 0 },
          { row: maxRow, col: maxCol },
          { row: Math.floor(maxRow / 2), col: Math.floor(maxCol / 2) },
        ];

        for (const target of targets) {
          const desiredCenter = pieceCenterAt(layout, piece, target.row, target.col);
          // Finger sits TOUCH_OFFSET_Y (150px) BELOW the desired piece center on touch screens
          const fingerPoint = { x: desiredCenter.x, y: desiredCenter.y + TOUCH_OFFSET_Y };
          const anchor = computeDragAnchor(fingerPoint, 'touch');
          const snap = findSnapOrigin(anchor, piece, layout, (r, c) =>
            board.canPlacePiece(piece, r, c),
          );
          expect(snap).toEqual(target);
        }
      }
    }
  });

  it('allows slight edge overhang (<= SNAP_OUTSIDE_TOLERANCE) and rejects far outside points', () => {
    const board = new Board();
    const piece = getPieceById('SQUARE_2');
    const cell = IPHONE_15_PRO.cellSize;

    // 0.6 cells past the top-left edge still snaps cleanly to (0, 0)
    const center00 = pieceCenterAt(IPHONE_15_PRO, piece, 0, 0);
    const slightlyLeftTop = { x: center00.x - cell * 0.6, y: center00.y - cell * 0.6 };
    expect(computeRawGridOrigin(slightlyLeftTop, piece, IPHONE_15_PRO).col).toBeCloseTo(-0.6, 5);
    expect(
      findSnapOrigin(slightlyLeftTop, piece, IPHONE_15_PRO, (r, c) =>
        board.canPlacePiece(piece, r, c),
      ),
    ).toEqual({ row: 0, col: 0 });

    // Beyond SNAP_OUTSIDE_TOLERANCE (e.g. dragged down into tray) returns null
    const inTray = {
      x: center00.x,
      y: IPHONE_15_PRO.trayRect.y + IPHONE_15_PRO.trayRect.height / 2,
    };
    expect(
      findSnapOrigin(inTray, piece, IPHONE_15_PRO, (r, c) => board.canPlacePiece(piece, r, c)),
    ).toBeNull();

    const tooFarLeft = { x: center00.x - cell * (SNAP_OUTSIDE_TOLERANCE + 0.1), y: center00.y };
    expect(
      findSnapOrigin(tooFarLeft, piece, IPHONE_15_PRO, (r, c) => board.canPlacePiece(piece, r, c)),
    ).toBeNull();
  });

  it('magnetically snaps to adjacent valid cell when primary cell is occupied within radius', () => {
    const board = new Board();
    board.setCell(3, 3, 1); // Occupy (3, 3)
    const dot = getPieceById('DOT_1');
    const cell = IPHONE_15_PRO.cellSize;

    // Anchor sits slightly right of (3,3) -> rounds to blocked (3,3), distance to (3,4) is 0.65 <= 0.85
    const blockedCenter = pieceCenterAt(IPHONE_15_PRO, dot, 3, 3);
    const nudgedRight = { x: blockedCenter.x + cell * 0.35, y: blockedCenter.y };
    const snap = findSnapOrigin(nudgedRight, dot, IPHONE_15_PRO, (r, c) =>
      board.canPlacePiece(dot, r, c),
    );
    expect(snap).toEqual({ row: 3, col: 4 });

    // Exactly centered on occupied (3,3): nearest neighbor is distance 1.0 > MAGNETIC_SNAP_RADIUS (0.85)
    expect(MAGNETIC_SNAP_RADIUS).toBeLessThan(1);
    const deadCenterBlocked = findSnapOrigin(blockedCenter, dot, IPHONE_15_PRO, (r, c) =>
      board.canPlacePiece(dot, r, c),
    );
    expect(deadCenterBlocked).toBeNull();
  });

  it('returns null safely on NaN or non-finite coordinates', () => {
    const board = new Board();
    const dot = getPieceById('DOT_1');
    expect(
      findSnapOrigin({ x: Number.NaN, y: 200 }, dot, IPHONE_15_PRO, (r, c) =>
        board.canPlacePiece(dot, r, c),
      ),
    ).toBeNull();
  });

  it('integrates with Board.previewPlacement to highlight completing rows & columns before release', () => {
    // Row 2 is missing only (2, 6) and (2, 7); Col 6 is missing only (2, 6)
    const board = Board.fromPattern([
      '......1.',
      '......1.',
      '111111..',
      '......1.',
      '......1.',
      '......1.',
      '......1.',
      '......1.',
    ]);
    const domino = getPieceById('DOMINO_H');
    const desiredCenter = pieceCenterAt(IPHONE_15_PRO, domino, 2, 6);
    const fingerPoint = { x: desiredCenter.x, y: desiredCenter.y + TOUCH_OFFSET_Y };
    const anchor = computeDragAnchor(fingerPoint, 'touch');

    const snap = findSnapOrigin(anchor, domino, IPHONE_15_PRO, (r, c) =>
      board.canPlacePiece(domino, r, c),
    );
    expect(snap).toEqual({ row: 2, col: 6 });

    const preview = board.previewPlacement(domino, snap!.row, snap!.col);
    expect(preview.valid).toBe(true);
    expect(preview.fullRows).toEqual([2]);
    expect(preview.fullCols).toEqual([6]);
  });
});

describe('findTraySlotForPickup', () => {
  const allFilled = (): boolean => true;

  it('detects direct taps on all 3 tray slots and respects empty slots', () => {
    for (let i = 0; i < 3; i += 1) {
      const rect = IPHONE_15_PRO.traySlotRects[i]!;
      const cx = rect.x + rect.width / 2;
      const cy = rect.y + rect.height / 2;
      expect(findTraySlotForPickup(IPHONE_15_PRO, cx, cy, allFilled)).toBe(i);
      expect(findTraySlotForPickup(IPHONE_15_PRO, cx, cy, (idx) => idx !== i)).toBe(-1);
    }
  });

  it('forgives slight thumb taps in slot gaps or tray edges without stealing board touches', () => {
    const slot0 = IPHONE_15_PRO.traySlotRects[0]!;
    const slot1 = IPHONE_15_PRO.traySlotRects[1]!;

    // Midpoint of gap between slot 0 and slot 1: if only slot 1 has a piece, picks slot 1
    const gapX = slot0.x + slot0.width + (slot1.x - (slot0.x + slot0.width)) / 2;
    const midY = slot0.y + slot0.height / 2;
    expect(findTraySlotForPickup(IPHONE_15_PRO, gapX, midY, (idx) => idx === 1)).toBe(1);

    // Slightly below slot 0 bottom border still picks slot 0
    expect(
      findTraySlotForPickup(IPHONE_15_PRO, slot0.x + slot0.width / 2, slot0.y + slot0.height + 5, allFilled),
    ).toBe(0);

    // Touch on bottom row of the 8x8 board must never trigger tray pickup
    const boardBottom = boardCellToPoint(IPHONE_15_PRO, 7, 3);
    expect(
      findTraySlotForPickup(
        IPHONE_15_PRO,
        boardBottom.x + 10,
        boardBottom.y + IPHONE_15_PRO.cellSize - 2,
        allFilled,
      ),
    ).toBe(-1);
  });
});

describe('easeOutCubic', () => {
  it('clamps boundaries and progresses monotonically fast-to-slow', () => {
    expect(easeOutCubic(-1)).toBe(0);
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(0.5)).toBeCloseTo(0.875, 5);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(2)).toBe(1);
  });
});
