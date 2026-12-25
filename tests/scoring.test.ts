import { describe, expect, it } from 'vitest';
import { Board } from '../src/core/board';
import { getPieceById } from '../src/core/pieces';
import {
  INITIAL_COMBO_STATE,
  SCORING_CONFIG,
  ScoreTracker,
  calculateStageClearBonus,
  evaluateMoveScore,
  getComboMultiplier,
  getLineClearBasePoints,
} from '../src/core/scoring';
import type { PlaceResult } from '../src/shared/types';

function makePlaceResult(overrides: Partial<PlaceResult> & { cellCount?: number } = {}): PlaceResult {
  const cellCount = overrides.cellCount ?? 3;
  const placedCells =
    overrides.placedCells ??
    Array.from({ length: cellCount }, (_, idx) => ({ row: 0, col: idx }));
  return {
    placed: true,
    placedCells,
    clearedRows: [],
    clearedCols: [],
    clearedCells: [],
    linesCleared: 0,
    clearedCoreCount: 0,
    clearedGoldCount: 0,
    remainingCoreCount: 0,
    isAllClear: false,
    ...overrides,
  };
}

describe('Scoring helpers & base tables', () => {
  it('computes 0 to 6+ line clear base points accurately and rejects invalid counts', () => {
    expect(getLineClearBasePoints(0)).toBe(0);
    expect(getLineClearBasePoints(1)).toBe(100);
    expect(getLineClearBasePoints(2)).toBe(300);
    expect(getLineClearBasePoints(3)).toBe(600);
    expect(getLineClearBasePoints(4)).toBe(1000);
    expect(getLineClearBasePoints(5)).toBe(1500);
    expect(getLineClearBasePoints(6)).toBe(2000);

    expect(() => getLineClearBasePoints(-1)).toThrow(RangeError);
    expect(() => getLineClearBasePoints(1.5)).toThrow(RangeError);
  });

  it('computes combo multipliers with and without OVERDRIVE modifier', () => {
    expect(getComboMultiplier(0)).toBe(1);
    expect(getComboMultiplier(1)).toBe(1.0);
    expect(getComboMultiplier(2)).toBe(1.5);
    expect(getComboMultiplier(3)).toBe(2.0);
    expect(getComboMultiplier(4)).toBe(2.5);
    expect(getComboMultiplier(5)).toBe(3.0);

    expect(getComboMultiplier(1, { comboMultiplierBonus: 0.5 })).toBe(1.5);
    expect(getComboMultiplier(3, { comboMultiplierBonus: 0.5 })).toBe(2.5);
    expect(getComboMultiplier(2, { comboMultiplierBonus: 1.0 })).toBe(2.5);

    expect(() => getComboMultiplier(-1)).toThrow(RangeError);
  });

  it('computes Stage Clear Bonus as +250 * StageNumber', () => {
    expect(calculateStageClearBonus(1)).toBe(250);
    expect(calculateStageClearBonus(3)).toBe(750);
    expect(calculateStageClearBonus(10)).toBe(2500);

    expect(() => calculateStageClearBonus(0)).toThrow(RangeError);
    expect(() => calculateStageClearBonus(-2)).toThrow(RangeError);
    expect(() => calculateStageClearBonus(2.5)).toThrow(RangeError);
  });
});

describe('Placement, Combo Grace Window, All Clear & Buff Modifiers', () => {
  it('scores piece placement (+10/cell) and ignores invalid placements without mutating state', () => {
    const r1 = evaluateMoveScore(makePlaceResult({ cellCount: 1 }), INITIAL_COMBO_STATE);
    expect(r1.breakdown.placementPoints).toBe(10);
    expect(r1.breakdown.totalPoints).toBe(10);

    const r9 = evaluateMoveScore(makePlaceResult({ cellCount: 9 }), INITIAL_COMBO_STATE);
    expect(r9.breakdown.placementPoints).toBe(90);
    expect(r9.breakdown.totalPoints).toBe(90);

    const activeState = { comboCount: 3, movesSinceLastClear: 1 };
    const invalid = evaluateMoveScore(
      makePlaceResult({ placed: false, placedCells: [], linesCleared: 0 }),
      activeState,
    );
    expect(invalid.breakdown.placed).toBe(false);
    expect(invalid.breakdown.totalPoints).toBe(0);
    expect(invalid.nextState).toEqual(activeState);
  });

  it('keeps combo alive across 1 non-clearing move and breaks it after 2 consecutive non-clearing moves', () => {
    let state = INITIAL_COMBO_STATE;

    // Move 1: Clear 1 line -> Combo 1 (x1.0)
    const m1 = evaluateMoveScore(makePlaceResult({ cellCount: 4, linesCleared: 1 }), state);
    state = m1.nextState;
    expect(m1.breakdown.comboCount).toBe(1);
    expect(m1.breakdown.comboMultiplier).toBe(1.0);
    expect(m1.breakdown.lineClearPoints).toBe(100);
    expect(m1.breakdown.totalPoints).toBe(140);
    expect(m1.breakdown.didTriggerComboHit).toBe(false);

    // Move 2: No clear (1st grace move) -> Combo stays warm at 1
    const m2 = evaluateMoveScore(makePlaceResult({ cellCount: 2, linesCleared: 0 }), state);
    state = m2.nextState;
    expect(m2.breakdown.comboCount).toBe(1);
    expect(m2.breakdown.comboActive).toBe(true);
    expect(m2.breakdown.comboBroken).toBe(false);
    expect(m2.breakdown.totalPoints).toBe(20);
    expect(state).toEqual({ comboCount: 1, movesSinceLastClear: 1 });

    // Move 3: Clear 2 lines -> Combo advances to 2 (x1.5) -> 300 * 1.5 = 450
    const m3 = evaluateMoveScore(makePlaceResult({ cellCount: 3, linesCleared: 2 }), state);
    state = m3.nextState;
    expect(m3.breakdown.comboCount).toBe(2);
    expect(m3.breakdown.comboMultiplier).toBe(1.5);
    expect(m3.breakdown.lineClearPoints).toBe(450);
    expect(m3.breakdown.totalPoints).toBe(480);
    expect(m3.breakdown.didTriggerComboHit).toBe(true);

    // Move 4: Clear 3 lines immediately -> Combo 3 (x2.0) -> 600 * 2.0 = 1200
    const m4 = evaluateMoveScore(makePlaceResult({ cellCount: 5, linesCleared: 3 }), state);
    state = m4.nextState;
    expect(m4.breakdown.comboCount).toBe(3);
    expect(m4.breakdown.comboMultiplier).toBe(2.0);
    expect(m4.breakdown.lineClearPoints).toBe(1200);
    expect(m4.breakdown.totalPoints).toBe(1250);

    // Move 5 & 6: Two consecutive non-clearing moves -> Combo breaks on Move 6
    const m5 = evaluateMoveScore(makePlaceResult({ cellCount: 1, linesCleared: 0 }), state);
    state = m5.nextState;
    expect(m5.breakdown.comboBroken).toBe(false);
    expect(m5.breakdown.comboCount).toBe(3);

    const m6 = evaluateMoveScore(makePlaceResult({ cellCount: 1, linesCleared: 0 }), state);
    state = m6.nextState;
    expect(m6.breakdown.comboBroken).toBe(true);
    expect(m6.breakdown.comboActive).toBe(false);
    expect(m6.breakdown.comboCount).toBe(0);

    // Move 7: Next clear starts fresh at Combo 1 (x1.0)
    const m7 = evaluateMoveScore(makePlaceResult({ cellCount: 2, linesCleared: 1 }), state);
    expect(m7.breakdown.comboCount).toBe(1);
    expect(m7.breakdown.comboMultiplier).toBe(1.0);
    expect(m7.breakdown.lineClearPoints).toBe(100);
  });

  it('supports custom SCORING_CONFIG (e.g. strict 0-grace combo)', () => {
    const strictConfig = { ...SCORING_CONFIG, comboGraceMoves: 0 };
    const first = evaluateMoveScore(
      makePlaceResult({ cellCount: 3, linesCleared: 1 }),
      INITIAL_COMBO_STATE,
      undefined,
      strictConfig,
    );
    const miss = evaluateMoveScore(
      makePlaceResult({ cellCount: 3, linesCleared: 0 }),
      first.nextState,
      undefined,
      strictConfig,
    );
    expect(miss.breakdown.comboBroken).toBe(true);
    expect(miss.nextState.comboCount).toBe(0);
  });

  it('applies OVERDRIVE, PRISM EDGE, All Clear (+500), and Gold Tile (+150/tile) bonuses accurately', () => {
    // PRISM EDGE (+40%) does NOT trigger on single line clear
    const singleWithPrism = evaluateMoveScore(
      makePlaceResult({ cellCount: 2, linesCleared: 1 }),
      INITIAL_COMBO_STATE,
      { multiLineBonusRate: 0.4 },
    );
    expect(singleWithPrism.breakdown.multiLineBonusPoints).toBe(0);
    expect(singleWithPrism.breakdown.lineClearPoints).toBe(100);

    // Combined: Combo 2 + OVERDRIVE (+0.5x -> x2.0) + PRISM EDGE (+40%) on Double (300) + All Clear + 2 Gold
    // lineClearPoints = round(300 * 1.4 * 2.0) = 840; baseMultiplied = 600; multiLineBonus = 240
    const combined = evaluateMoveScore(
      makePlaceResult({ cellCount: 4, linesCleared: 2, isAllClear: true, clearedGoldCount: 2 }),
      { comboCount: 1, movesSinceLastClear: 0 },
      { comboMultiplierBonus: 0.5, multiLineBonusRate: 0.4 },
    );
    expect(combined.breakdown.comboCount).toBe(2);
    expect(combined.breakdown.comboMultiplier).toBe(2.0);
    expect(combined.breakdown.lineClearBasePoints).toBe(300);
    expect(combined.breakdown.multiLineBonusPoints).toBe(240);
    expect(combined.breakdown.lineClearPoints).toBe(840);
    expect(combined.breakdown.allClearBonus).toBe(500);
    expect(combined.breakdown.goldBonus).toBe(300);
    expect(combined.breakdown.totalPoints).toBe(40 + 840 + 500 + 300);
  });
});

describe('ScoreTracker integration with Board 8x8', () => {
  it('tracks stageScore, runScore, maxCombo, All Clear, Stage Bonus, and serializable state', () => {
    const board = Board.fromPattern([
      '#######G',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
    ]);
    // Clear the single gold cell at (0,7) by putting empty at (0,6) and filling with DOT_1
    board.setCell(0, 6, 0);

    const tracker = new ScoreTracker();
    const res = board.placePiece(getPieceById('DOT_1'), 0, 6, 1);
    expect(res.placed).toBe(true);
    expect(res.linesCleared).toBe(1);
    expect(res.isAllClear).toBe(true);
    expect(res.clearedGoldCount).toBe(1);

    const breakdown = tracker.recordPlacement(res);
    // 10 (place) + 100 (1 line x1.0) + 500 (All Clear) + 150 (1 Gold) = 760
    expect(breakdown.totalPoints).toBe(760);
    expect(tracker.getState().stageScore).toBe(760);
    expect(tracker.getState().runScore).toBe(760);
    expect(tracker.getState().maxComboInStage).toBe(1);

    const summary = tracker.completeStage(2);
    expect(summary).toEqual({
      stageNumber: 2,
      stageScore: 760,
      stageBonus: 500,
      runScore: 1260,
    });

    const saved = tracker.getState();
    tracker.startNewStage();
    expect(tracker.getState()).toEqual({
      stageScore: 0,
      runScore: 1260,
      comboCount: 0,
      movesSinceLastClear: 0,
      maxComboInStage: 0,
    });

    const restored = new ScoreTracker();
    restored.setState(saved);
    expect(restored.getState()).toEqual(saved);
  });
});
