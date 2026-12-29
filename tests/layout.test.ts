import { describe, expect, it } from 'vitest';
import {
  GRID_SIZE,
  MAX_PIECE_SPAN,
  MAX_WEBGL_RESOLUTION,
  TRAY_SLOT_COUNT,
  boardCellToPoint,
  clampResolution,
  computePieceOffsetInSlot,
  computePieceTrayCellSize,
  computePortraitLayout,
  findTraySlotAtPoint,
  pointToBoardCell,
  type PortraitLayout,
  type SafeAreaInsets,
} from '../src/render/layout';

function assertLayoutInvariants(layout: PortraitLayout): void {
  const { safeRect, stageRect, hudRect, boardFrameRect, boardRect, trayRect, traySlotRects } =
    layout;

  // Board is an exact 8x8 square
  expect(boardRect.width).toBe(boardRect.height);
  expect(boardRect.width).toBe(layout.cellSize * GRID_SIZE);

  // Frame wraps board cleanly inside stage bounds
  expect(boardFrameRect.x).toBeLessThanOrEqual(boardRect.x);
  expect(boardFrameRect.y).toBeLessThanOrEqual(boardRect.y);
  expect(boardFrameRect.x + boardFrameRect.width).toBeGreaterThanOrEqual(
    boardRect.x + boardRect.width,
  );
  expect(boardFrameRect.y + boardFrameRect.height).toBeGreaterThanOrEqual(
    boardRect.y + boardRect.height,
  );
  expect(boardFrameRect.x).toBeGreaterThanOrEqual(stageRect.x);
  expect(boardFrameRect.x + boardFrameRect.width).toBeLessThanOrEqual(
    stageRect.x + stageRect.width,
  );

  // Vertical stack stays within Safe Area with no overlap
  expect(hudRect.y).toBeGreaterThanOrEqual(safeRect.y);
  expect(boardRect.y).toBeGreaterThan(hudRect.y + hudRect.height);
  expect(trayRect.y).toBeGreaterThan(boardRect.y + boardRect.height);
  expect(trayRect.y + trayRect.height).toBeLessThanOrEqual(safeRect.y + safeRect.height);

  // 3 equal, non-overlapping tray slots inside trayRect
  expect(traySlotRects).toHaveLength(TRAY_SLOT_COUNT);
  for (let i = 0; i < TRAY_SLOT_COUNT; i += 1) {
    const slot = traySlotRects[i]!;
    expect(slot.x).toBeGreaterThanOrEqual(trayRect.x);
    expect(slot.x + slot.width).toBeLessThanOrEqual(trayRect.x + trayRect.width);
    expect(slot.y).toBeGreaterThanOrEqual(trayRect.y);
    expect(slot.y + slot.height).toBeLessThanOrEqual(trayRect.y + trayRect.height);
    if (i > 0) {
      const prev = traySlotRects[i - 1]!;
      expect(slot.x).toBeGreaterThan(prev.x + prev.width);
      expect(slot.width).toBe(prev.width);
      expect(slot.height).toBe(prev.height);
    }
    // Even the longest 5-cell piece (LINE_5H / LINE_5V) fits cleanly inside every slot
    expect(layout.trayCellSize * MAX_PIECE_SPAN).toBeLessThanOrEqual(
      Math.min(slot.width, slot.height),
    );
  }
}

describe('clampResolution', () => {
  it('caps 3x iPhone DPR at MAX_WEBGL_RESOLUTION (2)', () => {
    expect(clampResolution(3)).toBe(MAX_WEBGL_RESOLUTION);
    expect(clampResolution(4)).toBe(2);
  });

  it('preserves valid DPR values between 1 and 2', () => {
    expect(clampResolution(1)).toBe(1);
    expect(clampResolution(1.5)).toBe(1.5);
    expect(clampResolution(2)).toBe(2);
  });

  it('falls back safely to 1 for invalid or low DPR values', () => {
    expect(clampResolution(0)).toBe(1);
    expect(clampResolution(-2)).toBe(1);
    expect(clampResolution(0.5)).toBe(1);
    expect(clampResolution(Number.NaN)).toBe(1);
    expect(clampResolution(Number.POSITIVE_INFINITY)).toBe(1);
  });
});

describe('computePortraitLayout', () => {
  it('respects iPhone 15 Pro safe area insets and hugs both edges (padding <= 16px)', () => {
    const insets: SafeAreaInsets = { top: 59, right: 0, bottom: 34, left: 0 };
    const layout = computePortraitLayout({ width: 393, height: 852 }, insets);

    expect(layout.safeRect).toEqual({ x: 0, y: 59, width: 393, height: 759 });
    assertLayoutInvariants(layout);

    // Edge-to-edge check: left and right margins around 8x8 board stay within ~12-16px
    const leftMargin = layout.boardRect.x - layout.stageRect.x;
    const rightMargin =
      layout.stageRect.x + layout.stageRect.width - (layout.boardRect.x + layout.boardRect.width);
    expect(leftMargin).toBeGreaterThanOrEqual(10);
    expect(leftMargin).toBeLessThanOrEqual(16);
    expect(rightMargin).toBeGreaterThanOrEqual(10);
    expect(rightMargin).toBeLessThanOrEqual(16);
  });

  it('fits iPhone 16 Pro Max, iPhone 15 Pro Safari, iPhone SE & SE Safari without overflow', () => {
    const viewports: Array<{ size: { width: number; height: number }; insets?: SafeAreaInsets }> = [
      { size: { width: 440, height: 956 }, insets: { top: 62, right: 0, bottom: 34, left: 0 } },
      { size: { width: 393, height: 659 } }, // iPhone 15 Pro Safari with bars
      { size: { width: 375, height: 667 } }, // iPhone SE full
      { size: { width: 375, height: 548 } }, // iPhone SE Safari with bars
    ];

    for (const entry of viewports) {
      const layout = computePortraitLayout(entry.size, entry.insets);
      expect(layout.cellSize).toBeGreaterThanOrEqual(38);
      assertLayoutInvariants(layout);
    }
  });

  it('centers a phone-width portrait stage on wide desktop screens', () => {
    const layout = computePortraitLayout({ width: 1920, height: 1080 });

    expect(layout.stageRect.width).toBeLessThanOrEqual(440);
    expect(layout.stageRect.x).toBeGreaterThan(0);
    assertLayoutInvariants(layout);
  });

  it('handles negative or NaN safe insets without breaking layout', () => {
    const layout = computePortraitLayout(
      { width: 390, height: 844 },
      { top: -10, right: Number.NaN, bottom: 20, left: -5 },
    );

    expect(layout.safeInsets).toEqual({ top: 0, right: 0, bottom: 20, left: 0 });
    assertLayoutInvariants(layout);
  });

  it('reclaims tall iPhone spare space and collapses empty skill bar without moving HUD or board', () => {
    const insets: SafeAreaInsets = { top: 59, right: 0, bottom: 34, left: 0 };
    const withButtons = computePortraitLayout({ width: 393, height: 852 }, insets, { skillBarMode: 'buttons' });
    const withHint = computePortraitLayout({ width: 393, height: 852 }, insets, { skillBarMode: 'hint' });
    const withNone = computePortraitLayout({ width: 393, height: 852 }, insets, { skillBarMode: 'none' });

    assertLayoutInvariants(withButtons);
    assertLayoutInvariants(withHint);
    assertLayoutInvariants(withNone);

    // Tall iPhone expands HUD & Tray instead of dumping void below tray
    expect(withButtons.hudRect.height).toBeGreaterThanOrEqual(146);
    expect(withButtons.trayRect.height).toBeGreaterThanOrEqual(186);
    expect(withButtons.skillBarRect.height).toBe(40);
    expect(withHint.skillBarRect.height).toBe(20);
    expect(withNone.skillBarRect.height).toBe(0);

    // HUD & Board stay pixel-locked across skillBarMode transitions
    expect(withNone.hudRect).toEqual(withButtons.hudRect);
    expect(withNone.boardRect).toEqual(withButtons.boardRect);
    expect(withHint.boardRect).toEqual(withButtons.boardRect);

    // Tray pieces are enlarged (>= 19px per cell on iPhone 15 Pro)
    expect(withNone.trayCellSize).toBeGreaterThanOrEqual(19);
    expect(withButtons.trayCellSize).toBeGreaterThanOrEqual(19);
  });
});

describe('coordinate helpers', () => {
  const layout = computePortraitLayout(
    { width: 393, height: 852 },
    { top: 59, right: 0, bottom: 34, left: 0 },
  );

  it('round-trips every 8x8 board cell between grid coordinates and pixels', () => {
    for (let row = 0; row < GRID_SIZE; row += 1) {
      for (let col = 0; col < GRID_SIZE; col += 1) {
        const pt = boardCellToPoint(layout, row, col);
        expect(pointToBoardCell(layout, pt.x + 1, pt.y + 1)).toEqual({ row, col });
        expect(
          pointToBoardCell(layout, pt.x + layout.cellSize - 1, pt.y + layout.cellSize - 1),
        ).toEqual({ row, col });
      }
    }
  });

  it('returns null when querying points outside the 8x8 board', () => {
    const { boardRect } = layout;
    expect(pointToBoardCell(layout, boardRect.x - 1, boardRect.y)).toBeNull();
    expect(pointToBoardCell(layout, boardRect.x, boardRect.y - 1)).toBeNull();
    expect(pointToBoardCell(layout, boardRect.x + boardRect.width, boardRect.y)).toBeNull();
    expect(pointToBoardCell(layout, boardRect.x, boardRect.y + boardRect.height)).toBeNull();
    expect(pointToBoardCell(layout, Number.NaN, boardRect.y)).toBeNull();
  });

  it('hit-tests all 3 tray slots and rejects gaps or outside points', () => {
    for (let i = 0; i < TRAY_SLOT_COUNT; i += 1) {
      const slot = layout.traySlotRects[i]!;
      expect(findTraySlotAtPoint(layout, slot.x + slot.width / 2, slot.y + slot.height / 2)).toBe(i);
    }
    expect(findTraySlotAtPoint(layout, layout.boardRect.x, layout.boardRect.y)).toBe(-1);
    expect(findTraySlotAtPoint(layout, Number.NaN, 0)).toBe(-1);
  });

  it('centers pieces inside their tray slot without overflowing bounds', () => {
    const slot = layout.traySlotRects[1]!;
    const shapes = [
      { w: 1, h: 1 },
      { w: 5, h: 1 },
      { w: 1, h: 5 },
      { w: 3, h: 3 },
    ];
    for (const shape of shapes) {
      const offset = computePieceOffsetInSlot(slot, shape.w, shape.h, layout.trayCellSize);
      expect(offset.x).toBeGreaterThanOrEqual(slot.x);
      expect(offset.y).toBeGreaterThanOrEqual(slot.y);
      expect(offset.x + shape.w * layout.trayCellSize).toBeLessThanOrEqual(slot.x + slot.width);
      expect(offset.y + shape.h * layout.trayCellSize).toBeLessThanOrEqual(slot.y + slot.height);
    }
  });

  it('scales small 1-3 cell tray pieces up without overflowing while keeping 4-5 cell pieces unchanged', () => {
    const slot = layout.traySlotRects[0]!;
    const boardCap = Math.floor(layout.cellSize * 0.72);

    const smallShapes = [
      { w: 1, h: 1 },
      { w: 1, h: 2 },
      { w: 2, h: 2 },
      { w: 3, h: 1 },
      { w: 3, h: 3 },
    ];
    for (const s of smallShapes) {
      const scaled = computePieceTrayCellSize(slot, s.w, s.h, layout.trayCellSize, layout.cellSize);
      expect(scaled).toBeGreaterThan(layout.trayCellSize);
      expect(scaled).toBeLessThanOrEqual(boardCap);
      expect(scaled * s.w).toBeLessThanOrEqual(slot.width);
      expect(scaled * s.h).toBeLessThanOrEqual(slot.height);
    }

    const largeShapes = [
      { w: 4, h: 1 },
      { w: 1, h: 4 },
      { w: 5, h: 1 },
      { w: 1, h: 5 },
    ];
    for (const s of largeShapes) {
      const unchanged = computePieceTrayCellSize(slot, s.w, s.h, layout.trayCellSize, layout.cellSize);
      expect(unchanged).toBe(layout.trayCellSize);
    }
  });
});
