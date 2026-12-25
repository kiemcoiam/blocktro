import { describe, expect, it } from 'vitest';
import {
  GRID_SIZE,
  MAX_WEBGL_RESOLUTION,
  clampResolution,
  computePortraitLayout,
  type SafeAreaInsets,
} from '../src/render/layout';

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
  it('respects iPhone 15 Pro safe area insets and aligns an exact 8x8 square board', () => {
    const insets: SafeAreaInsets = { top: 59, right: 0, bottom: 34, left: 0 };
    const layout = computePortraitLayout({ width: 393, height: 852 }, insets);

    expect(layout.safeRect).toEqual({ x: 0, y: 59, width: 393, height: 759 });
    expect(layout.boardRect.width).toBe(layout.boardRect.height);
    expect(layout.boardRect.width).toBe(layout.cellSize * GRID_SIZE);
    expect(layout.hudRect.y).toBeGreaterThanOrEqual(layout.safeRect.y);
    expect(layout.boardRect.y).toBeGreaterThan(layout.hudRect.y + layout.hudRect.height);
    expect(layout.trayRect.y).toBeGreaterThan(layout.boardRect.y + layout.boardRect.height);
    expect(layout.trayRect.y + layout.trayRect.height).toBeLessThanOrEqual(
      layout.safeRect.y + layout.safeRect.height,
    );
  });

  it('fits compact iPhone SE viewport without overlap or overflow', () => {
    const layout = computePortraitLayout({ width: 375, height: 667 });

    expect(layout.cellSize).toBeGreaterThan(30);
    expect(layout.hudRect.height).toBeGreaterThan(0);
    expect(layout.trayRect.height).toBeGreaterThan(0);
    expect(layout.trayRect.y + layout.trayRect.height).toBeLessThanOrEqual(667);
  });

  it('centers a phone-width portrait stage on wide desktop screens', () => {
    const layout = computePortraitLayout({ width: 1920, height: 1080 });

    expect(layout.stageRect.width).toBeLessThanOrEqual(440);
    expect(layout.stageRect.x).toBeGreaterThan(0);
    expect(layout.boardRect.width).toBe(layout.cellSize * GRID_SIZE);
    expect(layout.trayRect.y + layout.trayRect.height).toBeLessThanOrEqual(1080);
  });

  it('handles negative or NaN safe insets without breaking layout', () => {
    const layout = computePortraitLayout(
      { width: 390, height: 844 },
      { top: -10, right: Number.NaN, bottom: 20, left: -5 },
    );

    expect(layout.safeInsets).toEqual({ top: 0, right: 0, bottom: 20, left: 0 });
    expect(layout.trayRect.y + layout.trayRect.height).toBeLessThanOrEqual(824);
  });
});
