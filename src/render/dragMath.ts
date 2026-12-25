import type { CellCoord, PieceDefinition } from '../shared/types';
import {
  GRID_SIZE,
  TRAY_SLOT_COUNT,
  findTraySlotAtPoint,
  type Point2D,
  type PortraitLayout,
} from './layout';

/** Vertical lift in CSS logical pixels above the fingertip on touch devices (tuned on real iPhone). */
export const TOUCH_OFFSET_Y = 115;

/** Maximum cell overhang past board edges still eligible for edge snapping. */
export const SNAP_OUTSIDE_TOLERANCE = 0.75;

/** Maximum Euclidean distance (in cells) for magnetic fallback onto an adjacent valid slot. */
export const MAGNETIC_SNAP_RADIUS = 0.85;

/** Forgiveness margins around tray slots for comfortable one-handed thumb pickup. */
export const TRAY_PICKUP_MARGIN_X = 12;
export const TRAY_PICKUP_MARGIN_Y = 10;

export type PointerKind = 'touch' | 'mouse' | 'pen';

export interface FractionalGridCoord {
  readonly row: number;
  readonly col: number;
}

/** Returns vertical touch lift (+115px for touch input, 0 for mouse/pen). */
export function getTouchOffsetY(pointerType: string, baseOffset = TOUCH_OFFSET_Y): number {
  if (pointerType !== 'touch') {
    return 0;
  }
  return Number.isFinite(baseOffset) && baseOffset >= 0 ? baseOffset : TOUCH_OFFSET_Y;
}

/** Computes the visual center anchor of a dragged piece in stage coordinates. */
export function computeDragAnchor(
  pointer: Point2D,
  pointerType: string,
  baseOffset = TOUCH_OFFSET_Y,
): Point2D {
  return {
    x: pointer.x,
    y: pointer.y - getTouchOffsetY(pointerType, baseOffset),
  };
}

/** Computes the top-left pixel corner of a piece centered at `anchor` at board `cellSize`. */
export function computePieceTopLeft(
  anchor: Point2D,
  pieceWidth: number,
  pieceHeight: number,
  cellSize: number,
): Point2D {
  return {
    x: anchor.x - (pieceWidth * cellSize) / 2,
    y: anchor.y - (pieceHeight * cellSize) / 2,
  };
}

/** Maps a visual drag anchor to continuous fractional `(row, col)` coordinates on the 8x8 board. */
export function computeRawGridOrigin(
  anchor: Point2D,
  piece: PieceDefinition,
  layout: PortraitLayout,
): FractionalGridCoord {
  const topLeft = computePieceTopLeft(anchor, piece.width, piece.height, layout.cellSize);
  return {
    row: (topLeft.y - layout.boardRect.y) / layout.cellSize,
    col: (topLeft.x - layout.boardRect.x) / layout.cellSize,
  };
}

/**
 * Resolves the best valid 8x8 board origin for a dragged piece.
 * Prefers the exact rounded cell; if blocked or slightly overhanging an edge,
 * falls back to the nearest valid neighbor within `MAGNETIC_SNAP_RADIUS`.
 */
export function findSnapOrigin(
  anchor: Point2D,
  piece: PieceDefinition,
  layout: PortraitLayout,
  canPlace: (originRow: number, originCol: number) => boolean,
): CellCoord | null {
  if (!Number.isFinite(anchor.x) || !Number.isFinite(anchor.y) || layout.cellSize <= 0) {
    return null;
  }

  const raw = computeRawGridOrigin(anchor, piece, layout);
  const maxRow = GRID_SIZE - piece.height;
  const maxCol = GRID_SIZE - piece.width;

  if (
    raw.row < -SNAP_OUTSIDE_TOLERANCE ||
    raw.row > maxRow + SNAP_OUTSIDE_TOLERANCE ||
    raw.col < -SNAP_OUTSIDE_TOLERANCE ||
    raw.col > maxCol + SNAP_OUTSIDE_TOLERANCE
  ) {
    return null;
  }

  const baseRow = Math.round(raw.row);
  const baseCol = Math.round(raw.col);
  if (
    baseRow >= 0 &&
    baseRow <= maxRow &&
    baseCol >= 0 &&
    baseCol <= maxCol &&
    canPlace(baseRow, baseCol)
  ) {
    return { row: baseRow, col: baseCol };
  }

  let bestRow = -1;
  let bestCol = -1;
  let bestDist = MAGNETIC_SNAP_RADIUS + 1e-9;

  for (let dr = -1; dr <= 1; dr += 1) {
    const r = baseRow + dr;
    if (r < 0 || r > maxRow) continue;

    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const c = baseCol + dc;
      if (c < 0 || c > maxCol) continue;

      const dist = Math.hypot(r - raw.row, c - raw.col);
      if (dist < bestDist - 1e-9 && canPlace(r, c)) {
        bestDist = dist;
        bestRow = r;
        bestCol = c;
      }
    }
  }

  return bestRow >= 0 ? { row: bestRow, col: bestCol } : null;
}

/**
 * Finds the tray slot to pick up from a pointer coordinate.
 * Uses direct slot hit-test first, then forgives slight touches in slot gaps or tray borders
 * without stealing touches from the 8x8 board or jumping across an empty slot.
 */
export function findTraySlotForPickup(
  layout: PortraitLayout,
  x: number,
  y: number,
  hasPieceAt: (slotIndex: number) => boolean,
): number {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return -1;
  }

  const direct = findTraySlotAtPoint(layout, x, y);
  if (direct !== -1) {
    return hasPieceAt(direct) ? direct : -1;
  }

  const firstSlot = layout.traySlotRects[0];
  const minY = Math.max(
    layout.boardRect.y + layout.boardRect.height + 2,
    firstSlot.y - TRAY_PICKUP_MARGIN_Y,
  );
  const maxY = layout.trayRect.y + layout.trayRect.height + TRAY_PICKUP_MARGIN_Y;
  const minX = layout.trayRect.x - TRAY_PICKUP_MARGIN_X;
  const maxX = layout.trayRect.x + layout.trayRect.width + TRAY_PICKUP_MARGIN_X;

  if (x < minX || x > maxX || y < minY || y > maxY) {
    return -1;
  }

  let bestSlot = -1;
  let bestDistX = Number.POSITIVE_INFINITY;

  for (let i = 0; i < TRAY_SLOT_COUNT; i += 1) {
    if (!hasPieceAt(i)) continue;
    const slot = layout.traySlotRects[i]!;
    if (x < slot.x - TRAY_PICKUP_MARGIN_X || x > slot.x + slot.width + TRAY_PICKUP_MARGIN_X) {
      continue;
    }
    const centerX = slot.x + slot.width / 2;
    const distX = Math.abs(x - centerX);
    if (distX < bestDistX) {
      bestDistX = distX;
      bestSlot = i;
    }
  }

  return bestSlot;
}

export function easeOutCubic(t: number): number {
  const c = t <= 0 ? 0 : t >= 1 ? 1 : t;
  const u = 1 - c;
  return 1 - u * u * u;
}
