export const MAX_WEBGL_RESOLUTION = 2;
export const GRID_SIZE = 8;

const MAX_PORTRAIT_WIDTH = 440;
const FRAME_PADDING_X = 14;
const VERTICAL_MARGIN = 10;
const SECTION_GAP = 12;
const MIN_HUD_HEIGHT = 76;
const MAX_HUD_HEIGHT = 116;
const MIN_TRAY_HEIGHT = 108;
const MAX_TRAY_HEIGHT = 156;

export interface SafeAreaInsets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export interface ViewportSize {
  readonly width: number;
  readonly height: number;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface PortraitLayout {
  readonly viewport: ViewportSize;
  readonly safeInsets: SafeAreaInsets;
  readonly safeRect: Rect;
  readonly stageRect: Rect;
  readonly hudRect: Rect;
  readonly boardRect: Rect;
  readonly trayRect: Rect;
  readonly cellSize: number;
}

export const ZERO_INSETS: SafeAreaInsets = {
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
};

function clamp(value: number, min: number, max: number): number {
  if (max < min) {
    return min;
  }
  return Math.min(Math.max(value, min), max);
}

function sanitizeInset(value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.round(value);
}

/**
 * Caps WebGL rendering resolution to <= 2 to protect 60fps fill-rate on 3x iPhones.
 */
export function clampResolution(devicePixelRatio: number): number {
  if (!Number.isFinite(devicePixelRatio) || devicePixelRatio <= 0) {
    return 1;
  }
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

/**
 * Computes responsive portrait geometry inside the iOS Safe Area.
 * Pure math module: zero DOM or PixiJS dependencies.
 */
export function computePortraitLayout(
  viewport: ViewportSize,
  rawInsets: SafeAreaInsets = ZERO_INSETS,
): PortraitLayout {
  const width = Math.max(1, Math.floor(Number.isFinite(viewport.width) ? viewport.width : 1));
  const height = Math.max(1, Math.floor(Number.isFinite(viewport.height) ? viewport.height : 1));
  const safeInsets = sanitizeSafeInsets(rawInsets);

  const safeWidth = Math.max(1, width - safeInsets.left - safeInsets.right);
  const safeHeight = Math.max(1, height - safeInsets.top - safeInsets.bottom);

  const safeRect: Rect = {
    x: safeInsets.left,
    y: safeInsets.top,
    width: safeWidth,
    height: safeHeight,
  };

  const stageWidth = Math.min(safeWidth, MAX_PORTRAIT_WIDTH);
  const stageHeight = safeHeight;
  const stageX = safeRect.x + Math.floor((safeWidth - stageWidth) / 2);
  const stageY = safeRect.y;

  const stageRect: Rect = {
    x: stageX,
    y: stageY,
    width: stageWidth,
    height: stageHeight,
  };

  const horizontalPad = stageWidth > FRAME_PADDING_X * 3 ? FRAME_PADDING_X : 4;
  const verticalPad = stageHeight > VERTICAL_MARGIN * 4 ? VERTICAL_MARGIN : 4;
  const gap = stageHeight > 320 ? SECTION_GAP : 6;

  const innerWidth = Math.max(GRID_SIZE, stageWidth - horizontalPad * 2);
  const usableHeight = Math.max(GRID_SIZE, stageHeight - verticalPad * 2);

  let hudHeight = clamp(Math.round(usableHeight * 0.14), MIN_HUD_HEIGHT, MAX_HUD_HEIGHT);
  let trayHeight = clamp(Math.round(usableHeight * 0.2), MIN_TRAY_HEIGHT, MAX_TRAY_HEIGHT);

  const minBoardBudget = Math.min(innerWidth, Math.max(GRID_SIZE, Math.floor(usableHeight * 0.42)));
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

  const totalContentHeight = hudHeight + gap + boardSize + gap + trayHeight;
  const extraHeight = Math.max(0, usableHeight - totalContentHeight);
  const contentTop = stageRect.y + verticalPad + Math.floor(extraHeight * 0.35);

  const hudRect: Rect = {
    x: stageRect.x + horizontalPad,
    y: contentTop,
    width: innerWidth,
    height: hudHeight,
  };

  const boardRect: Rect = {
    x: stageRect.x + Math.floor((stageWidth - boardSize) / 2),
    y: hudRect.y + hudRect.height + gap,
    width: boardSize,
    height: boardSize,
  };

  const trayRect: Rect = {
    x: stageRect.x + horizontalPad,
    y: boardRect.y + boardRect.height + gap,
    width: innerWidth,
    height: trayHeight,
  };

  return {
    viewport: { width, height },
    safeInsets,
    safeRect,
    stageRect,
    hudRect,
    boardRect,
    trayRect,
    cellSize,
  };
}
