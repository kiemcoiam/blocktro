import { describe, expect, it } from 'vitest';
import { RunController } from '../src/core/runController';
import { resolveComboAuraVisual } from '../src/render/boardGlowView';
import { FxSimulation, MAX_PARTICLES, SHAPE_STREAK } from '../src/render/fxModel';
import {
  ComboAuraState, FxOverdriveSimulation, MAX_FLARES, MAX_LINE_BEAMS, MAX_SHOCKWAVES,
} from '../src/render/fxOverdriveModel';
import { computePortraitLayout } from '../src/render/layout';
import { createDomainEventBus } from '../src/shared/eventBus';
import type { CellCoord } from '../src/shared/types';
import { getThemeDefinition } from '../src/themes/themeRegistry';

const makeRowCells = (row: number): CellCoord[] => Array.from({ length: 8 }, (_, col) => ({ row, col }));

describe('M4.4 VFX Overdrive — neon sweep beams, shockwaves, bomb flares & Combo Hype Aura', () => {
  const layout = computePortraitLayout({ width: 390, height: 844 });
  const deepSpace = getThemeDefinition('DEEP_SPACE');

  it('spawns neon sweep beams per cleared row/col and scales shockwaves from Single -> Double -> Quad -> All Clear', () => {
    const sim = new FxOverdriveSimulation(deepSpace);
    sim.applyLayout(layout);

    // Single clear: 1 row beam, 0 shockwaves (keeps single clears crisp)
    sim.onLinesCleared({ rows: [3], cols: [], clearedCells: makeRowCells(3), linesCleared: 1, clearedCoreCount: 0, clearedGoldCount: 0, isAllClear: false });
    expect(sim.getActiveBeamCount()).toBe(1);
    expect(sim.getActiveShockwaveCount()).toBe(0);
    expect(sim.bIsRow[0]).toBe(1);
    expect(sim.bIndex[0]).toBe(3);
    const singleThick = sim.bThickness[0]!;

    sim.reset();
    // Double cross clear: 2 beams (1 row + 1 col) + 1 shockwave
    sim.onLinesCleared({ rows: [2], cols: [5], clearedCells: makeRowCells(2), linesCleared: 2, clearedCoreCount: 0, clearedGoldCount: 0, isAllClear: false });
    expect(sim.getActiveBeamCount()).toBe(2);
    expect(sim.getActiveShockwaveCount()).toBe(1);
    expect(sim.bThickness[0]!).toBeGreaterThan(singleThick);

    sim.reset();
    // All Clear: 4 beams + 2 concentric shockwaves + golden flare
    sim.onLinesCleared({ rows: [0, 1, 2, 3], cols: [], clearedCells: makeRowCells(0), linesCleared: 4, clearedCoreCount: 0, clearedGoldCount: 0, isAllClear: true });
    expect(sim.getActiveBeamCount()).toBe(4);
    expect(sim.getActiveShockwaveCount()).toBe(2);
    expect(sim.getActiveFlareCount()).toBe(1);
    expect(sim.bColor[0]).toBe(deepSpace.ui.accentGold);

    for (let i = 0; i < 40; i += 1) sim.update(0.02);
    expect(sim.getActiveCount()).toBe(0);
  });

  it('triggers cinematic dual shockwaves + core flare at Bomb 3x3 center, Core shatter & Stage Clear within Zero-GC caps', () => {
    const sim = new FxOverdriveSimulation(getThemeDefinition('SOLAR_DESERT'));
    sim.applyLayout(layout);

    sim.onBombDetonated({
      centerRow: 4, centerCol: 3, destroyedCells: [{ row: 4, col: 3 }],
      clearedCoreCount: 0, clearedGoldCount: 0, bonusPoints: 120, remainingCharges: 0,
    });
    expect(sim.getActiveShockwaveCount()).toBe(2);
    expect(sim.getActiveFlareCount()).toBe(1);
    expect(sim.flX[0]).toBeCloseTo(layout.boardRect.x + 3.5 * layout.cellSize, 4);
    expect(sim.flY[0]).toBeCloseTo(layout.boardRect.y + 4.5 * layout.cellSize, 4);

    sim.onCoreBroken({ clearedCount: 1, remainingCount: 0 });
    expect(sim.getActiveShockwaveCount()).toBe(3);
    expect(sim.getActiveFlareCount()).toBe(2);

    sim.onStageCleared();
    expect(sim.getActiveShockwaveCount()).toBe(4);

    // Flood beyond every pool cap and verify strict Zero-GC bounds + full drain
    for (let b = 0; b < 8; b += 1) {
      sim.onLinesCleared({ rows: [0, 1, 2, 3], cols: [4, 5], clearedCells: makeRowCells(0), linesCleared: 6, clearedCoreCount: 1, clearedGoldCount: 0, isAllClear: true });
      sim.onBombDetonated({ centerRow: 2, centerCol: 2, destroyedCells: [{ row: 2, col: 2 }], clearedCoreCount: 0, clearedGoldCount: 0, bonusPoints: 50, remainingCharges: 0 });
    }
    expect(sim.getActiveBeamCount()).toBeLessThanOrEqual(MAX_LINE_BEAMS);
    expect(sim.getActiveShockwaveCount()).toBeLessThanOrEqual(MAX_SHOCKWAVES);
    expect(sim.getActiveFlareCount()).toBeLessThanOrEqual(MAX_FLARES);
    expect(sim.getActiveCount()).toBe(sim.getActiveBeamCount() + sim.getActiveShockwaveCount() + sim.getActiveFlareCount());

    for (let i = 0; i < 60; i += 1) sim.update(0.02);
    expect(sim.getActiveCount()).toBe(0);
  });

  it('ramps Combo Hype Aura across combo x2 -> x3 -> x4+, preserves 1 grace move, and decays smoothly when broken', () => {
    const aura = new ComboAuraState();
    expect(aura.getTier()).toBe(0);
    expect(resolveComboAuraVisual(aura.read(), deepSpace.palette).innerAlpha).toBe(0);

    // Combo x2 -> tier 1 (primary boardBorder glow)
    aura.onComboHit(2);
    for (let i = 0; i < 20; i += 1) aura.update(0.03);
    const v2 = resolveComboAuraVisual(aura.read(), deepSpace.palette);
    expect(aura.getTier()).toBe(1);
    expect(v2.auraTint).toBe(deepSpace.palette.boardBorder);
    expect(v2.innerAlpha).toBeGreaterThan(0.2);

    // 1 non-clear move stays inside grace window
    aura.onPiecePlaced();
    expect(aura.getComboCount()).toBe(2);

    // Combo x3 -> tier 2 (secondary boardPulse glow, brighter)
    aura.onComboHit(3);
    for (let i = 0; i < 20; i += 1) aura.update(0.03);
    const v3 = resolveComboAuraVisual(aura.read(), deepSpace.palette);
    expect(aura.getTier()).toBe(2);
    expect(v3.auraTint).toBe(deepSpace.palette.boardPulse);
    expect(aura.getIntensity()).toBeGreaterThan(0.6);

    // Combo x5 -> tier 3 (Overdrive gold glow)
    aura.onComboHit(5);
    for (let i = 0; i < 25; i += 1) aura.update(0.03);
    const v5 = resolveComboAuraVisual(aura.read(), deepSpace.palette);
    expect(aura.getTier()).toBe(3);
    expect(v5.auraTint).toBe(deepSpace.palette.gold.base);
    expect(aura.getIntensity()).toBeGreaterThan(0.95);
    expect(v5.outerAlpha).toBeGreaterThan(0.35);

    // 2 consecutive non-clear moves break combo and decay intensity smoothly to 0
    aura.onPiecePlaced();
    expect(aura.getComboCount()).toBe(5);
    aura.onPiecePlaced();
    expect(aura.getComboCount()).toBe(0);
    for (let i = 0; i < 120; i += 1) aura.update(0.03);
    expect(aura.getIntensity()).toBe(0);
    expect(resolveComboAuraVisual(aura.read(), deepSpace.palette).innerAlpha).toBe(0);
  });

  it('emits sharper velocity-aligned SHAPE_STREAK sparks alongside color-matched shards under upgraded FX pool', () => {
    const sim = new FxSimulation({ theme: deepSpace, seed: 303 });
    sim.applyLayout(layout);
    sim.onLinesCleared({ rows: [1, 2], cols: [], clearedCells: [...makeRowCells(1), ...makeRowCells(2)], linesCleared: 2, clearedCoreCount: 0, clearedGoldCount: 0, isAllClear: false });

    let streakCount = 0;
    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      if (sim.pActive[i] && sim.pShape[i] === SHAPE_STREAK) streakCount += 1;
    }
    expect(streakCount).toBeGreaterThan(0);
    expect(sim.getActiveParticleCount()).toBeLessThanOrEqual(MAX_PARTICLES);
  });

  it('integrates FxOverdriveSimulation & ComboAuraState cleanly with RunController EventBus', () => {
    const bus = createDomainEventBus();
    const run = new RunController({ seed: 20261226, eventBus: bus, forcedObjective: 'SCORE_TARGET' });
    const overdrive = new FxOverdriveSimulation(deepSpace);
    const aura = new ComboAuraState();
    overdrive.applyLayout(layout);

    const unbindAura = aura.bindEvents(bus);
    const unsub1 = bus.on('LINES_CLEARED', (p) => overdrive.onLinesCleared(p));
    const unsub2 = bus.on('STAGE_CLEARED', () => overdrive.onStageCleared());

    bus.emit('COMBO_HIT', { comboCount: 4, multiplier: 2.5, pointsAwarded: 900 });
    aura.update(0.1);
    expect(aura.getTier()).toBe(3);
    expect(aura.getIntensity()).toBeGreaterThan(0.4);

    expect(run.debugWinStage()).toBe(true);
    expect(overdrive.getActiveShockwaveCount()).toBeGreaterThan(0);

    bus.emit('STAGE_STARTED', { stageNumber: 2, objectiveType: 'LINE_HUNTER', target: 8, coreCount: 0 });
    expect(aura.getComboCount()).toBe(0);

    unbindAura(); unsub1(); unsub2();
  });
});
