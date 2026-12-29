import type { CellCoord } from '../shared/types';

export const MAX_WEBGL_RESOLUTION = 2;
export const GRID_SIZE = 8;
export const TRAY_SLOT_COUNT = 3;
export const MAX_PIECE_SPAN = 5;

const MAX_PORTRAIT_WIDTH = 440;
const FRAME_PADDING_X = 12;
const BOARD_FRAME_PAD = 5;
const VERTICAL_MARGIN = 8;
const SECTION_GAP = 8;
const MIN_HUD_HEIGHT = 96;
const MAX_HUD_HEIGHT = 136;
const EXPANDED_MAX_HUD_HEIGHT = 156;
const MIN_TRAY_HEIGHT = 110;
const MAX_TRAY_HEIGHT = 164;
const EXPANDED_MAX_TRAY_HEIGHT = 204;

export type SkillBarMode = 'none' | 'hint' | 'buttons';
export interface PortraitLayoutOptions {
  readonly skillBarMode?: SkillBarMode;
}

export interface SafeAreaInsets { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number; }
export interface ViewportSize { readonly width: number; readonly height: number; }
export interface Rect { readonly x: number; readonly y: number; readonly width: number; readonly height: number; }
export interface Point2D { readonly x: number; readonly y: number; }

export interface PortraitLayout {
  readonly viewport: ViewportSize;
  readonly safeInsets: SafeAreaInsets;
  readonly safeRect: Rect;
  readonly stageRect: Rect;
  readonly hudRect: Rect;
  readonly boardFrameRect: Rect;
  readonly boardRect: Rect;
  readonly trayRect: Rect;
  readonly skillBarRect: Rect;
  readonly traySlotRects: readonly [Rect, Rect, Rect];
  readonly cellSize: number;
  readonly trayCellSize: number;
}

export const ZERO_INSETS: SafeAreaInsets = { top: 0, right: 0, bottom: 0, left: 0 };

function clamp(value: number, min: number, max: number): number {
  return max < min ? min : Math.min(Math.max(value, min), max);
}

function sanitizeInset(value: number): number {
  return !Number.isFinite(value) || value < 0 ? 0 : Math.round(value);
}

/** Caps WebGL rendering resolution to <= 2 to protect 60fps fill-rate on 3x iPhones. */
export function clampResolution(devicePixelRatio: number): number {
  if (!Number.isFinite(devicePixelRatio) || devicePixelRatio <= 0) return 1;
  return Math.min(Math.max(devicePixelRatio, 1), MAX_WEBGL_RESOLUTION);
}

export function sanitizeSafeInsets(insets: SafeAreaInsets): SafeAreaInsets {
  return {
    top: sanitizeInset(insets.top),
    right: sanitizeInset(insets.right),
    bottom: sanitizeInset(insets.bottom),
    left: sanitizeInset(insets.left),
  };
}

function computeTraySubLayout(trayRect: Rect, cellSize: number, skillBarMode: SkillBarMode): {
  readonly skillBarRect: Rect; readonly traySlotRects: readonly [Rect, Rect, Rect]; readonly trayCellSize: number;
} {
  const padX = trayRect.width >= 160 ? 8 : 4;
  const padY = trayRect.height >= 80 ? 8 : 4;
  const slotGap = trayRect.width >= 200 ? 8 : 4;
  const skillBarHeight = skillBarMode === 'none' ? 0 : skillBarMode === 'hint' ? (trayRect.height >= 100 ? 20 : 0) : trayRect.height >= 132 ? 40 : trayRect.height >= 96 ? 30 : 0;
  const skillGap = skillBarHeight > 0 ? (trayRect.height >= 132 ? 6 : 4) : 0;
  const skillBarRect: Rect = { x: trayRect.x + padX, y: trayRect.y + padY, width: Math.max(1, trayRect.width - padX * 2), height: skillBarHeight };

  const slotsTop = trayRect.y + padY + skillBarHeight + skillGap;
  const slotHeight = Math.max(12, trayRect.y + trayRect.height - padY - slotsTop);
  const availableSlotsWidth = Math.max(TRAY_SLOT_COUNT * 12, trayRect.width - padX * 2 - slotGap * 2);
  const slotWidth = Math.max(12, Math.floor(availableSlotsWidth / TRAY_SLOT_COUNT));
  const totalSlotsWidth = slotWidth * TRAY_SLOT_COUNT + slotGap * (TRAY_SLOT_COUNT - 1);
  const slotsStartX = trayRect.x + Math.floor((trayRect.width - totalSlotsWidth) / 2);

  const slot0: Rect = { x: slotsStartX, y: slotsTop, width: slotWidth, height: slotHeight };
  const slot1: Rect = { x: slotsStartX + slotWidth + slotGap, y: slotsTop, width: slotWidth, height: slotHeight };
  const slot2: Rect = { x: slotsStartX + (slotWidth + slotGap) * 2, y: slotsTop, width: slotWidth, height: slotHeight };
  const minSlotAxis = Math.min(slotWidth, slotHeight);
  const trayCellSize = Math.max(2, Math.min(Math.floor((minSlotAxis * 0.9) / MAX_PIECE_SPAN), Math.max(2, Math.floor(cellSize * 0.62))));
  return { skillBarRect, traySlotRects: [slot0, slot1, slot2], trayCellSize };
}

/**
 * Computes responsive portrait geometry inside the iOS Safe Area.
 * Pure math module: zero DOM or PixiJS dependencies.
 */
export function computePortraitLayout(
  viewport: ViewportSize,
  rawInsets: SafeAreaInsets = ZERO_INSETS,
  options: PortraitLayoutOptions = {},
): PortraitLayout {
  const skillBarMode: SkillBarMode = options.skillBarMode ?? 'buttons';
  const width = Math.max(1, Math.floor(Number.isFinite(viewport.width) ? viewport.width : 1));
  const height = Math.max(1, Math.floor(Number.isFinite(viewport.height) ? viewport.height : 1));
  const safeInsets = sanitizeSafeInsets(rawInsets);

  const safeWidth = Math.max(1, width - safeInsets.left - safeInsets.right);
  const safeHeight = Math.max(1, height - safeInsets.top - safeInsets.bottom);

  const safeRect: Rect = { x: safeInsets.left, y: safeInsets.top, width: safeWidth, height: safeHeight };
  const stageWidth = Math.min(safeWidth, MAX_PORTRAIT_WIDTH);
  const stageHeight = safeHeight;
  const stageRect: Rect = {
    x: safeRect.x + Math.floor((safeWidth - stageWidth) / 2),
    y: safeRect.y,
    width: stageWidth,
    height: stageHeight,
  };

  const horizontalPad = stageWidth > FRAME_PADDING_X * 3 ? FRAME_PADDING_X : 4;
  const verticalPad = stageHeight > VERTICAL_MARGIN * 4 ? VERTICAL_MARGIN : 4;
  const gap = stageHeight > 320 ? SECTION_GAP : 6;

  const innerWidth = Math.max(GRID_SIZE, stageWidth - horizontalPad * 2);
  const usableHeight = Math.max(GRID_SIZE, stageHeight - verticalPad * 2);

  let hudHeight = clamp(Math.round(usableHeight * 0.175), MIN_HUD_HEIGHT, MAX_HUD_HEIGHT);
  let trayHeight = clamp(Math.round(usableHeight * 0.21), MIN_TRAY_HEIGHT, MAX_TRAY_HEIGHT);

  const minBoardBudget = Math.min(innerWidth, Math.max(GRID_SIZE, Math.floor(usableHeight * 0.44)));
  const maxChromeHeight = Math.max(0, usableHeight - minBoardBudget - gap * 2);

  if (hudHeight + trayHeight > maxChromeHeight && hudHeight + trayHeight > 0) {
    const scale = maxChromeHeight / (hudHeight + trayHeight);
    hudHeight = Math.floor(hudHeight * scale);
    trayHeight = Math.floor(trayHeight * scale);
  }

  const maxBoardHeight = Math.max(GRID_SIZE, usableHeight - hudHeight - trayHeight - gap * 2);
  const rawBoardSize = Math.min(innerWidth, maxBoardHeight);
  const cellSize = Math.max(1, Math.floor(rawBoardSize / GRID_SIZE));
  const boardSize = cellSize * GRID_SIZE;

  const baseExtraHeight = Math.max(0, usableHeight - (hudHeight + gap + boardSize + gap + trayHeight));
  if (baseExtraHeight > 12) {
    const reclaimable = baseExtraHeight - 12;
    const hudRoom = Math.max(0, EXPANDED_MAX_HUD_HEIGHT - hudHeight);
    const trayRoom = Math.max(0, EXPANDED_MAX_TRAY_HEIGHT - trayHeight);
    const hudAdd = Math.min(hudRoom, Math.round(reclaimable * 0.34));
    const trayAdd = Math.min(trayRoom, reclaimable - hudAdd);
    const hudExtra = Math.min(hudRoom - hudAdd, Math.max(0, reclaimable - hudAdd - trayAdd));
    hudHeight += hudAdd + hudExtra;
    trayHeight += trayAdd;
  }

  const expandedTrayHeight = trayHeight;
  const totalContentHeight = hudHeight + gap + boardSize + gap + expandedTrayHeight;
  const extraHeight = Math.max(0, usableHeight - totalContentHeight);
  const contentTop = stageRect.y + verticalPad + Math.floor(extraHeight * 0.28);

  if (skillBarMode === 'none') {
    trayHeight = Math.min(expandedTrayHeight, Math.max(MIN_TRAY_HEIGHT, expandedTrayHeight - 40));
  } else if (skillBarMode === 'hint') {
    trayHeight = Math.min(expandedTrayHeight, Math.max(MIN_TRAY_HEIGHT, expandedTrayHeight - 20));
  }

  const hudRect: Rect = {
    x: stageRect.x + horizontalPad,
    y: contentTop,
    width: innerWidth,
    height: hudHeight,
  };

  const boardX = stageRect.x + Math.floor((stageWidth - boardSize) / 2);
  const boardY = hudRect.y + hudRect.height + gap;
  const boardRect: Rect = {
    x: boardX,
    y: boardY,
    width: boardSize,
    height: boardSize,
  };

  const framePadX = Math.min(BOARD_FRAME_PAD, Math.max(0, boardX - stageRect.x - 2));
  const framePadY = Math.min(BOARD_FRAME_PAD, Math.max(0, Math.floor(gap / 2)));
  const framePad = Math.min(framePadX, framePadY);
  const boardFrameRect: Rect = {
    x: boardRect.x - framePad,
    y: boardRect.y - framePad,
    width: boardRect.width + framePad * 2,
    height: boardRect.height + framePad * 2,
  };

  const trayRect: Rect = {
    x: stageRect.x + horizontalPad,
    y: boardRect.y + boardRect.height + gap,
    width: innerWidth,
    height: trayHeight,
  };

  const { skillBarRect, traySlotRects, trayCellSize } = computeTraySubLayout(trayRect, cellSize, skillBarMode);

  return {
    viewport: { width, height },
    safeInsets,
    safeRect,
    stageRect,
    hudRect,
    boardFrameRect,
    boardRect,
    trayRect,
    skillBarRect,
    traySlotRects,
    cellSize,
    trayCellSize,
  };
}

/** Returns top-left stage coordinates for a board cell `(row, col)`. */
export function boardCellToPoint(layout: PortraitLayout, row: number, col: number): Point2D {
  return {
    x: layout.boardRect.x + col * layout.cellSize,
    y: layout.boardRect.y + row * layout.cellSize,
  };
}

/** Converts a stage point into a valid 8x8 board coordinate, or `null` if outside. */
export function pointToBoardCell(layout: PortraitLayout, x: number, y: number): CellCoord | null {
  const { boardRect, cellSize } = layout;
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    x < boardRect.x ||
    y < boardRect.y ||
    x >= boardRect.x + boardRect.width ||
    y >= boardRect.y + boardRect.height
  ) {
    return null;
  }

  const col = Math.floor((x - boardRect.x) / cellSize);
  const row = Math.floor((y - boardRect.y) / cellSize);
  if (row < 0 || row >= GRID_SIZE || col < 0 || col >= GRID_SIZE) {
    return null;
  }
  return { row, col };
}

/** Returns the tray slot index (`0 | 1 | 2`) containing `(x, y)`, or `-1` if outside all slots. */
export function findTraySlotAtPoint(layout: PortraitLayout, x: number, y: number): number {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return -1;
  }
  for (let i = 0; i < layout.traySlotRects.length; i += 1) {
    const slot = layout.traySlotRects[i]!;
    if (x >= slot.x && x < slot.x + slot.width && y >= slot.y && y < slot.y + slot.height) {
      return i;
    }
  }
  return -1;
}

/** Computes integer-snapped top-left origin to center a piece inside its tray slot. */
export function computePieceOffsetInSlot(
  slotRect: Rect,
  pieceWidth: number,
  pieceHeight: number,
  trayCellSize: number,
): Point2D {
  const pixelWidth = pieceWidth * trayCellSize;
  const pixelHeight = pieceHeight * trayCellSize;
  return {
    x: slotRect.x + Math.floor((slotRect.width - pixelWidth) / 2),
    y: slotRect.y + Math.floor((slotRect.height - pixelHeight) / 2),
  };
}

/**
 * Pure Zero-GC helper that scales small pieces (max span <= 3) up inside their tray slot
 * while keeping 4-5 cell pieces at baseTrayCellSize so nothing overflows.
 */
export function computePieceTrayCellSize(
  slotRect: Rect,
  pieceWidth: number,
  pieceHeight: number,
  baseTrayCellSize: number,
  boardCellSize: number,
): number {
  const maxSpan = Math.max(1, pieceWidth, pieceHeight);
  if (maxSpan > 3) return baseTrayCellSize;
  const boost = maxSpan === 1 ? 1.32 : maxSpan === 2 ? 1.26 : 1.18;
  const minSlotAxis = Math.min(slotRect.width, slotRect.height);
  const slotCap = Math.floor((minSlotAxis * 0.82) / maxSpan);
  const boardCap = Math.floor(boardCellSize * 0.72);
  return Math.max(baseTrayCellSize, Math.min(Math.round(baseTrayCellSize * boost), slotCap, boardCap));
}
