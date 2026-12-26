import { describe, expect, it } from 'vitest';
import { RunController } from '../src/core/runController';
import { createDomainEventBus } from '../src/shared/eventBus';
import { CELL_CORE, CELL_EMPTY, CELL_GOLD, type CellCoord, type CellValue } from '../src/shared/types';
import { getThemeDefinition } from '../src/themes/themeRegistry';
import { CRT_DEFAULT_CONFIG, CRT_FRAGMENT_GLSL, CrtFlashState, normalizeCrtConfig } from '../src/render/crtFilter';
import {
  FxSimulation, MAX_CELL_FLASHES, MAX_PARTICLES, MAX_POPUPS, WHITE_CLEAR_FLASH_SECONDS, computePopupSpringScale,
} from '../src/render/fxModel';
import { computePortraitLayout } from '../src/render/layout';

const makeRowCells = (row: number): CellCoord[] => Array.from({ length: 8 }, (_, col) => ({ row, col }));

describe('render/crtFilter — config sanitization, GLSL contract & chromatic flash decay', () => {
  it('normalizes and clamps invalid CRT configuration inputs safely', () => {
    expect(normalizeCrtConfig()).toEqual(CRT_DEFAULT_CONFIG);
    const clamped = normalizeCrtConfig({
      scanlinePitch: -5, scanlineAlpha: 2.0, scanlineSpeed: Number.NaN, vignetteStrength: 9,
      vignetteRadius: 0.01, vignetteBoostOnFlash: -1, baseChromaticOffset: 3, maxChromaticOffset: 1, flashDecayRate: 0,
    });
    expect(clamped).toEqual({
      scanlinePitch: 1.5, scanlineAlpha: 0.5, scanlineSpeed: CRT_DEFAULT_CONFIG.scanlineSpeed,
      vignetteStrength: 0.85, vignetteRadius: 0.25, vignetteBoostOnFlash: 0,
      baseChromaticOffset: 3, maxChromaticOffset: 3, flashDecayRate: 0.5,
    });
  });

  it('declares required PixiJS v8 GLSL uniforms with matching highp precision and clamps chromatic reads', () => {
    for (const token of [
      'uTexture', 'uniform highp vec4 uInputSize;', 'uniform highp vec4 uInputClamp;', 'uniform highp vec4 uOutputFrame;',
      'uniform highp float uTime;', 'uScanlinePitch', 'uScanlineAlpha', 'uScanlineSpeed',
      'uVignetteStrength', 'uVignetteRadius', 'uChromaticOffset', 'uFlashBoost',
      'clamp(vTextureCoord + vec2(chromaUv, 0.0), uInputClamp.xy, uInputClamp.zw)',
      'clamp(vTextureCoord - vec2(chromaUv, 0.0), uInputClamp.xy, uInputClamp.zw)',
    ]) {
      expect(CRT_FRAGMENT_GLSL).toContain(token);
    }
  });

  it('decays chromatic aberration flash deterministically and preserves stronger peaks', () => {
    const state = new CrtFlashState();
    expect(state.getFlash()).toBe(0);
    expect(state.getChromaticOffsetPx()).toBe(CRT_DEFAULT_CONFIG.baseChromaticOffset);
    state.trigger(0.4);
    state.trigger(0.85);
    state.trigger(0.2); // weaker impulse must not downgrade ongoing peak
    expect(state.getFlash()).toBeCloseTo(0.85, 6);
    expect(state.getChromaticOffsetPx()).toBeGreaterThan(4.5);
    expect(state.getVignetteStrength()).toBeGreaterThan(CRT_DEFAULT_CONFIG.vignetteStrength);

    state.update(0.15);
    expect(state.getFlash()).toBeGreaterThan(0.1);
    expect(state.getFlash()).toBeLessThan(0.85);
    for (let i = 0; i < 60; i += 1) state.update(0.05);
    expect(state.getFlash()).toBe(0);
    expect(state.getChromaticOffsetPx()).toBe(CRT_DEFAULT_CONFIG.baseChromaticOffset);

    state.update(3599);
    expect(state.getTime()).toBeLessThan(3600);
    state.trigger(1.0); state.reset();
    expect(state.getFlash()).toBe(0);
  });
});

describe('render/fxModel — Zero-GC FX Pool, colors, 50ms flash, bilingual popups & shake', () => {
  const layout = computePortraitLayout({ width: 390, height: 844 });
  const deepSpace = getThemeDefinition('DEEP_SPACE');

  it('tints shatter particles from both newly placed cells and pre-clear board cells (incl. CORE & GOLD)', () => {
    const boardCells = new Map<string, CellValue>([['2,0', 2], ['2,1', CELL_CORE], ['2,2', CELL_GOLD], ['2,3', 4]]);
    const sim = new FxSimulation({ theme: deepSpace, language: 'en', seed: 101, getCellValue: (r, c) => boardCells.get(`${r},${c}`) ?? CELL_EMPTY });
    sim.applyLayout(layout);

    sim.onPiecePlaced({ pieceId: 'dot_1', originRow: 2, originCol: 4, colorId: 1, placedCells: [{ row: 2, col: 4 }] });
    sim.onLinesCleared({
      rows: [2], cols: [], linesCleared: 1, clearedCoreCount: 1, clearedGoldCount: 1, isAllClear: false,
      clearedCells: [{ row: 2, col: 0 }, { row: 2, col: 1 }, { row: 2, col: 2 }, { row: 2, col: 3 }, { row: 2, col: 4 }],
    });

    const activeColors = new Set<number>();
    for (let i = 0; i < MAX_PARTICLES; i += 1) if (sim.pActive[i]) activeColors.add(sim.pColor[i]!);
    expect(activeColors.has(deepSpace.palette.colors[1].base)).toBe(true);
    expect(activeColors.has(deepSpace.palette.colors[2].base)).toBe(true);
    expect(activeColors.has(deepSpace.palette.core.base)).toBe(true);
    expect(activeColors.has(deepSpace.palette.gold.base)).toBe(true);
  });

  it('triggers exact 50ms white cell clear flashes that expire right after 0.05s', () => {
    const sim = new FxSimulation({ theme: deepSpace, seed: 7 });
    sim.applyLayout(layout);
    sim.onLinesCleared({ rows: [3], cols: [], clearedCells: makeRowCells(3), linesCleared: 1, clearedCoreCount: 0, clearedGoldCount: 0, isAllClear: false });

    expect(sim.getActiveFlashCount()).toBe(8);
    expect(sim.fColor[3 * 8]).toBe(0xffffff);
    expect(sim.fMaxLife[3 * 8]).toBeCloseTo(WHITE_CLEAR_FLASH_SECONDS, 6);
    sim.update(0.03); expect(sim.getActiveFlashCount()).toBe(8);
    sim.update(0.025); expect(sim.getActiveFlashCount()).toBe(0);
  });

  it('renders bilingual EN / VI spring popups without overlap and scales spring curve > 1.0', () => {
    expect(computePopupSpringScale(0)).toBeCloseTo(0.35, 3);
    expect(computePopupSpringScale(0.16)).toBeCloseTo(1.3, 3);

    const sim = new FxSimulation({ theme: deepSpace, language: 'vi', seed: 99 });
    sim.applyLayout(layout);
    sim.onPiecePlaced({ pieceId: 'line_3h', originRow: 4, originCol: 0, colorId: 3, placedCells: [{ row: 4, col: 0 }] });
    sim.onLinesCleared({ rows: [4, 5], cols: [], clearedCells: [...makeRowCells(4), ...makeRowCells(5)], linesCleared: 2, clearedCoreCount: 0, clearedGoldCount: 0, isAllClear: false });
    sim.onComboHit({ comboCount: 3, multiplier: 2.0, pointsAwarded: 640 });
    sim.onCoreBroken({ clearedCount: 2, remainingCount: 0 });
    sim.onBombDetonated({ centerRow: 2, centerCol: 2, destroyedCells: [{ row: 2, col: 2 }], clearedCoreCount: 0, clearedGoldCount: 1, bonusPoints: 150, remainingCharges: 0 });
    sim.onStageCleared({ stageNumber: 2, stageScore: 900, stageBonus: 500, runScore: 1400 });

    const active = sim.popups.filter((p) => p.active);
    const texts = active.map((p) => p.text);
    expect(texts).toEqual(expect.arrayContaining(['ĂN ĐÔI!', 'COMBO x3!  +640', 'PHÁ LÕI x2!', 'BOM 3×3!  +150', 'QUA MÀN!  +500']));
    expect(active.find((p) => p.text === 'COMBO x3!  +640')!.y).toBeLessThan(active.find((p) => p.text === 'ĂN ĐÔI!')!.y);

    sim.reset(); sim.setLanguage('en');
    sim.onLinesCleared({ rows: [0, 1, 2, 3], cols: [], clearedCells: makeRowCells(0), linesCleared: 4, clearedCoreCount: 0, clearedGoldCount: 0, isAllClear: true });
    expect(sim.popups.some((p) => p.active && p.text === 'ALL CLEAR!')).toBe(true);
  });

  it('scales screen shake & chromatic flash monotonically and settles back to exact (0, 0)', () => {
    const measurePeak = (trigger: (sim: FxSimulation) => number): { peakShake: number; chroma: number } => {
      const sim = new FxSimulation({ theme: deepSpace, seed: 55 }); sim.applyLayout(layout);
      const chroma = trigger(sim);
      let peakShake = 0;
      for (let i = 0; i < 40; i += 1) { sim.update(0.016); peakShake = Math.max(peakShake, Math.hypot(sim.shakeX, sim.shakeY)); }
      for (let i = 0; i < 100; i += 1) sim.update(0.016);
      expect(sim.shakeX).toBe(0); expect(sim.shakeY).toBe(0);
      return { peakShake, chroma };
    };

    const single = measurePeak((s) => s.onLinesCleared({ rows: [0], cols: [], clearedCells: makeRowCells(0), linesCleared: 1, clearedCoreCount: 0, clearedGoldCount: 0, isAllClear: false }));
    const triple = measurePeak((s) => s.onLinesCleared({ rows: [0, 1, 2], cols: [], clearedCells: makeRowCells(0), linesCleared: 3, clearedCoreCount: 0, clearedGoldCount: 0, isAllClear: false }));
    const bomb = measurePeak((s) => s.onBombDetonated({ centerRow: 4, centerCol: 4, destroyedCells: [{ row: 4, col: 4 }], clearedCoreCount: 0, clearedGoldCount: 0, bonusPoints: 0, remainingCharges: 0 }));
    const allClear = measurePeak((s) => s.onLinesCleared({ rows: [0, 1, 2, 3], cols: [], clearedCells: makeRowCells(0), linesCleared: 4, clearedCoreCount: 0, clearedGoldCount: 0, isAllClear: true }));

    expect(triple.peakShake).toBeGreaterThan(single.peakShake);
    expect(bomb.peakShake).toBeGreaterThan(triple.peakShake);
    expect(allClear.peakShake).toBeGreaterThanOrEqual(bomb.peakShake);
    expect(single.chroma).toBe(0);
    expect(triple.chroma).toBeGreaterThan(0.4);
    expect(bomb.chroma).toBeGreaterThan(triple.chroma);
    expect(allClear.chroma).toBe(1.0);
  });

  it('respects fixed Zero-GC pool caps under heavy bursts and drains cleanly to 0', () => {
    const sim = new FxSimulation({ theme: getThemeDefinition('ALIEN_PLANET'), seed: 2026 });
    sim.applyLayout(layout);
    for (let b = 0; b < 6; b += 1) {
      sim.onLinesCleared({ rows: [0, 1, 2, 3], cols: [], clearedCells: [...makeRowCells(0), ...makeRowCells(1), ...makeRowCells(2), ...makeRowCells(3)], linesCleared: 4, clearedCoreCount: 1, clearedGoldCount: 0, isAllClear: false });
      sim.onBombDetonated({ centerRow: 4, centerCol: 4, destroyedCells: makeRowCells(4), clearedCoreCount: 0, clearedGoldCount: 0, bonusPoints: 150, remainingCharges: 0 });
      sim.onStageCleared({ stageNumber: b + 1, stageScore: 1000, stageBonus: 500, runScore: 2000 });
    }
    expect(sim.getActiveParticleCount()).toBeLessThanOrEqual(MAX_PARTICLES);
    expect(sim.getActiveFlashCount()).toBeLessThanOrEqual(MAX_CELL_FLASHES + 1);
    expect(sim.getActivePopupCount()).toBeLessThanOrEqual(MAX_POPUPS);
    expect(sim.getActiveCount()).toBe(sim.getActiveParticleCount() + sim.getActiveFlashCount() + sim.getActivePopupCount());

    for (let i = 0; i < 160; i += 1) sim.update(0.02);
    expect(sim.getActiveCount()).toBe(0);
    expect(sim.shakeX).toBe(0); expect(sim.shakeY).toBe(0);
  });

  it('integrates end-to-end with RunController Domain Events without touching src/core/', () => {
    const bus = createDomainEventBus();
    const ctrl = new RunController({ seed: 4242, eventBus: bus, forcedObjective: 'SCORE_TARGET' });
    const sim = new FxSimulation({ theme: deepSpace, language: 'en', seed: 42 });
    const crt = new CrtFlashState();
    sim.applyLayout(layout);

    bus.on('PIECE_PLACED', (p) => crt.trigger(sim.onPiecePlaced(p)));
    bus.on('LINES_CLEARED', (p) => crt.trigger(sim.onLinesCleared(p)));
    bus.on('COMBO_HIT', (p) => crt.trigger(sim.onComboHit(p)));
    bus.on('CORE_BROKEN', (p) => crt.trigger(sim.onCoreBroken(p)));
    bus.on('BOMB_DETONATED', (p) => crt.trigger(sim.onBombDetonated(p)));
    bus.on('STAGE_CLEARED', (p) => crt.trigger(sim.onStageCleared(p)));

    let placed = false;
    for (let r = 0; r < 8 && !placed; r += 1) for (let c = 0; c < 8 && !placed; c += 1) if (ctrl.placePiece(0, r, c).ok) placed = true;
    expect(placed).toBe(true);
    expect(sim.getActiveCount()).toBeGreaterThan(0);

    expect(ctrl.debugWinStage()).toBe(true);
    expect(crt.getFlash()).toBeGreaterThan(0.5);
    expect(sim.popups.some((p) => p.active && p.text.startsWith('STAGE CLEAR!'))).toBe(true);
  });
});
