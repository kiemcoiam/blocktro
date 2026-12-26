import { describe, expect, it } from 'vitest';
import {
  ALL_OBJECTIVE_TYPES,
  BOSS_OBJECTIVE_TYPES,
  BOSS_STAGE_INTERVAL,
  advanceObjectiveTimer,
  createObjectiveConfig,
  createObjectiveState,
  evaluateObjectiveMove,
  formatObjectiveSummary,
  getObjectiveFailReason,
  isBossObjectiveType,
  isObjectiveType,
  selectObjectiveType,
  type ObjectiveMoveInput,
} from '../src/core/objectives';
import { createRng } from '../src/core/rng';
import type { ObjectiveType } from '../src/shared/types';

function makeMove(overrides: Partial<ObjectiveMoveInput> = {}): ObjectiveMoveInput {
  return {
    stageScore: 0,
    moveScore: 0,
    linesCleared: 0,
    comboCount: 0,
    maxComboInStage: 0,
    clearedCoreCount: 0,
    remainingCoreCount: 0,
    ...overrides,
  };
}

describe('objectives.ts — Selection, Non-Repeating & Difficulty Scaling', () => {
  it('defaults Stage 1 to SCORE_TARGET and rotates across 3 Boss types on every 3rd Boss Stage', () => {
    const rng = createRng(20261225);
    expect(BOSS_STAGE_INTERVAL).toBe(3);
    expect(selectObjectiveType(1, null, rng)).toBe('SCORE_TARGET');
    const boss3 = selectObjectiveType(BOSS_STAGE_INTERVAL, 'LINE_HUNTER', rng, undefined, null);
    const boss6 = selectObjectiveType(BOSS_STAGE_INTERVAL * 2, 'BIG_BLAST', rng, undefined, boss3);
    expect(isBossObjectiveType(boss3)).toBe(true);
    expect(isBossObjectiveType(boss6)).toBe(true);
    expect(boss6).not.toBe(boss3);
    expect(BOSS_OBJECTIVE_TYPES).toHaveLength(3);
  });

  it('never repeats the previous stage objective across 100 stages and multiple seeds', () => {
    for (const seed of [1, 42, 20261225, 'BLOCKTRO-RUN']) {
      const rng = createRng(seed);
      let prev: ObjectiveType | null = null;
      let lastBoss: ObjectiveType | null = null;
      const seen = new Set<ObjectiveType>();

      for (let stage = 1; stage <= 100; stage += 1) {
        const next = selectObjectiveType(stage, prev, rng, undefined, lastBoss);
        expect(isObjectiveType(next)).toBe(true);
        expect(next).not.toBe(prev);
        if (stage % BOSS_STAGE_INTERVAL === 0) {
          expect(isBossObjectiveType(next)).toBe(true);
          expect(next).not.toBe(lastBoss);
          lastBoss = next;
        }
        seen.add(next);
        prev = next;
      }
      expect(seen.size).toBe(ALL_OBJECTIVE_TYPES.length);
    }
  });

  it('preserves non-repeating invariant even when previousType collides with Stage 1 or Boss Stage defaults', () => {
    const rng = createRng(777);
    expect(selectObjectiveType(1, 'SCORE_TARGET', rng)).not.toBe('SCORE_TARGET');
    expect(selectObjectiveType(4, 'CORE_BREAKER', rng)).not.toBe('CORE_BREAKER');
    expect(selectObjectiveType(2, 'TIME_ATTACK', rng, 'TIME_ATTACK')).toBe('TIME_ATTACK');
  });

  it('scales difficulty smoothly across stages and applies ObjectiveModifiers', () => {
    const score1 = createObjectiveConfig('SCORE_TARGET', 1);
    const score5 = createObjectiveConfig('SCORE_TARGET', 5);
    expect(score1.target).toBe(600);
    expect(score5.target).toBeGreaterThan(score1.target);

    const time1 = createObjectiveConfig('TIME_ATTACK', 1);
    const time10 = createObjectiveConfig('TIME_ATTACK', 10);
    const timeBuffed = createObjectiveConfig('TIME_ATTACK', 10, { extraTimeSeconds: 15 });
    expect(time1.timeLimitSeconds).toBe(60);
    expect(time10.target).toBeGreaterThan(time1.target);
    expect(time10.timeLimitSeconds!).toBeLessThan(time1.timeLimitSeconds!);
    expect(time10.timeLimitSeconds!).toBeGreaterThanOrEqual(40);
    expect(timeBuffed.timeLimitSeconds).toBe(time10.timeLimitSeconds! + 15);

    const combo1 = createObjectiveConfig('COMBO_STREAK', 1);
    const combo15 = createObjectiveConfig('COMBO_STREAK', 15);
    const comboSpicy = createObjectiveConfig('COMBO_STREAK', 5, undefined, 'NORMAL', 'SPICY');
    expect(combo1.target).toBe(3);
    expect(combo15.target).toBeGreaterThanOrEqual(5);
    expect(comboSpicy.target).toBeGreaterThan(combo1.target);

    const blast2 = createObjectiveConfig('BIG_BLAST', 2);
    const blastSpicy = createObjectiveConfig('BIG_BLAST', 5, undefined, 'NORMAL', 'SPICY');
    expect(blast2.altLinesTarget).toBe(3);
    expect(blastSpicy.altLinesTarget).toBe(4);
    expect(blastSpicy.target).toBeGreaterThan(blast2.target);

    const hunter1 = createObjectiveConfig('LINE_HUNTER', 1);
    const hunter6 = createObjectiveConfig('LINE_HUNTER', 6);
    const hunterBuffed = createObjectiveConfig('LINE_HUNTER', 6, { extraMoves: 3 });
    expect(hunter6.target).toBeGreaterThan(hunter1.target);
    expect(hunterBuffed.moveLimit).toBe(hunter6.moveLimit! + 3);

    const core4 = createObjectiveConfig('CORE_BREAKER', 4);
    const coreSpicy = createObjectiveConfig('CORE_BREAKER', 6, undefined, 'NORMAL', 'SPICY');
    expect(core4.coreCount).toBe(4);
    expect(coreSpicy.coreCount).toBeGreaterThan(core4.coreCount!);
  });

  it('rejects invalid stage numbers', () => {
    const rng = createRng(1);
    expect(() => selectObjectiveType(0, null, rng)).toThrow(RangeError);
    expect(() => createObjectiveConfig('SCORE_TARGET', -2)).toThrow(RangeError);
    expect(() => createObjectiveConfig('SCORE_TARGET', 1.5)).toThrow(RangeError);
  });
});

describe('objectives.ts — Win & Fail Conditions for All 6 Objectives', () => {
  it('SCORE_TARGET: wins on reaching stageScore target, fails on NO_VALID_MOVES', () => {
    let state = createObjectiveState(createObjectiveConfig('SCORE_TARGET', 1));
    state = evaluateObjectiveMove(state, makeMove({ stageScore: 300, moveScore: 300 }));
    expect(state.completed).toBe(false);
    expect(state.current).toBe(300);
    expect(getObjectiveFailReason(state, true)).toBeNull();
    expect(getObjectiveFailReason(state, false)).toBe('NO_VALID_MOVES');

    state = evaluateObjectiveMove(state, makeMove({ stageScore: 650, moveScore: 350 }));
    expect(state.completed).toBe(true);
    expect(state.current).toBe(600);
    // Win takes priority over NO_VALID_MOVES
    expect(getObjectiveFailReason(state, false)).toBeNull();
  });

  it('TIME_ATTACK: wins before 0s, fails on TIME_UP or NO_VALID_MOVES, and freezes timer after win', () => {
    const cfg = createObjectiveConfig('TIME_ATTACK', 2); // 60s, 750 pts
    let state = createObjectiveState(cfg);

    const tick1 = advanceObjectiveTimer(state, 20);
    expect(tick1.timedOut).toBe(false);
    expect(tick1.nextState.remainingTimeSeconds).toBe(40);
    expect(getObjectiveFailReason(tick1.nextState, false)).toBe('NO_VALID_MOVES');

    const tickFail = advanceObjectiveTimer(tick1.nextState, 45);
    expect(tickFail.timedOut).toBe(true);
    expect(tickFail.nextState.remainingTimeSeconds).toBe(0);
    expect(getObjectiveFailReason(tickFail.nextState, true)).toBe('TIME_UP');

    // Win path
    state = evaluateObjectiveMove(tick1.nextState, makeMove({ stageScore: cfg.target, moveScore: cfg.target }));
    expect(state.completed).toBe(true);
    const afterWin = advanceObjectiveTimer(state, 100);
    expect(afterWin.timedOut).toBe(false);
    expect(afterWin.nextState.remainingTimeSeconds).toBe(40);
    expect(getObjectiveFailReason(afterWin.nextState, false)).toBeNull();
  });

  it('COMBO_STREAK: wins on reaching target combo streak, fails on NO_VALID_MOVES', () => {
    let state = createObjectiveState(createObjectiveConfig('COMBO_STREAK', 1)); // x3
    state = evaluateObjectiveMove(state, makeMove({ comboCount: 2, maxComboInStage: 2, linesCleared: 1 }));
    expect(state.completed).toBe(false);
    expect(state.current).toBe(2);
    expect(getObjectiveFailReason(state, false)).toBe('NO_VALID_MOVES');

    state = evaluateObjectiveMove(state, makeMove({ comboCount: 3, maxComboInStage: 3, linesCleared: 1 }));
    expect(state.completed).toBe(true);
    expect(state.current).toBe(3);
    expect(getObjectiveFailReason(state, false)).toBeNull();
  });

  it('BIG_BLAST: requires single-move score OR altLinesTarget, ignoring cumulative multi-move score', () => {
    const cfg = createObjectiveConfig('BIG_BLAST', 2); // 600 pts or 3 lines
    let state = createObjectiveState(cfg);
    state = evaluateObjectiveMove(state, makeMove({ stageScore: 350, moveScore: 350, linesCleared: 2 }));
    state = evaluateObjectiveMove(state, makeMove({ stageScore: 700, moveScore: 350, linesCleared: 2 }));
    expect(state.completed).toBe(false);
    expect(state.current).toBe(350);
    expect(getObjectiveFailReason(state, false)).toBe('NO_VALID_MOVES');

    // Win via single-move score
    const scoreWin = evaluateObjectiveMove(state, makeMove({ stageScore: 1350, moveScore: cfg.target, linesCleared: 2 }));
    expect(scoreWin.completed).toBe(true);
    expect(scoreWin.current).toBe(cfg.target);

    // Win via altLinesTarget even if score is below target
    const linesWin = evaluateObjectiveMove(state, makeMove({ stageScore: 1100, moveScore: 400, linesCleared: 3 }));
    expect(linesWin.completed).toBe(true);
    expect(linesWin.current).toBe(cfg.target);

    // SPICY intensity requires 4 lines for alt condition
    const spicyBlast = createObjectiveState(createObjectiveConfig('BIG_BLAST', 5, undefined, 'NORMAL', 'SPICY'));
    const spicyThreeLines = evaluateObjectiveMove(spicyBlast, makeMove({ stageScore: 400, moveScore: 400, linesCleared: 3 }));
    expect(spicyThreeLines.completed).toBe(false);
    const spicyFourLines = evaluateObjectiveMove(spicyThreeLines, makeMove({ stageScore: 800, moveScore: 400, linesCleared: 4 }));
    expect(spicyFourLines.completed).toBe(true);
  });

  it('LINE_HUNTER: wins within moveLimit (including exact final move), fails on OUT_OF_MOVES or NO_VALID_MOVES', () => {
    const cfg = createObjectiveConfig('LINE_HUNTER', 1); // 4 lines, 13 moves
    let state = createObjectiveState(cfg);

    // Use moveLimit - 1 moves with 3 lines cleared
    for (let i = 0; i < cfg.moveLimit! - 1; i += 1) {
      state = evaluateObjectiveMove(state, makeMove({ linesCleared: i < 3 ? 1 : 0 }));
    }
    expect(state.completed).toBe(false);
    expect(state.remainingMoves).toBe(1);
    expect(getObjectiveFailReason(state, true)).toBeNull();
    expect(getObjectiveFailReason(state, false)).toBe('NO_VALID_MOVES');

    // Fail branch: final move clears 0 lines -> OUT_OF_MOVES
    const failed = evaluateObjectiveMove(state, makeMove({ linesCleared: 0 }));
    expect(failed.completed).toBe(false);
    expect(failed.remainingMoves).toBe(0);
    expect(getObjectiveFailReason(failed, true)).toBe('OUT_OF_MOVES');

    // Win branch: final move clears the 4th line -> WIN takes priority over OUT_OF_MOVES & NO_VALID_MOVES
    const wonOnLastMove = evaluateObjectiveMove(state, makeMove({ linesCleared: 1 }));
    expect(wonOnLastMove.completed).toBe(true);
    expect(wonOnLastMove.remainingMoves).toBe(0);
    expect(getObjectiveFailReason(wonOnLastMove, false)).toBeNull();
  });

  it('CORE_BREAKER: wins when all spawned CORE tiles are broken, fails on NO_VALID_MOVES', () => {
    const cfg = createObjectiveConfig('CORE_BREAKER', 4); // 4 cores
    let state = createObjectiveState(cfg, 4);
    state = evaluateObjectiveMove(state, makeMove({ clearedCoreCount: 2, remainingCoreCount: 2, linesCleared: 1 }));
    expect(state.completed).toBe(false);
    expect(state.current).toBe(2);
    expect(getObjectiveFailReason(state, false)).toBe('NO_VALID_MOVES');

    state = evaluateObjectiveMove(state, makeMove({ clearedCoreCount: 2, remainingCoreCount: 0, linesCleared: 1 }));
    expect(state.completed).toBe(true);
    expect(state.current).toBe(4);
    expect(getObjectiveFailReason(state, false)).toBeNull();
  });

  it('formats concise English HUD summaries for all 10 objective types', () => {
    expect(formatObjectiveSummary(createObjectiveState(createObjectiveConfig('SCORE_TARGET', 1)))).toContain('SCORE RUSH');
    const timeUrgent = advanceObjectiveTimer(createObjectiveState(createObjectiveConfig('TIME_ATTACK', 1)), 54.6).nextState;
    expect(formatObjectiveSummary(timeUrgent)).toContain('5.4s');
    expect(formatObjectiveSummary(createObjectiveState(createObjectiveConfig('COMBO_STREAK', 1)))).toContain('COMBO FEVER');
    expect(formatObjectiveSummary(createObjectiveState(createObjectiveConfig('BIG_BLAST', 1)))).toContain('OR 3L');
    expect(formatObjectiveSummary(createObjectiveState(createObjectiveConfig('LINE_HUNTER', 1)))).toContain('LEFT');
    expect(formatObjectiveSummary(createObjectiveState(createObjectiveConfig('CORE_BREAKER', 3)))).toContain('CORES');
    expect(formatObjectiveSummary(createObjectiveState(createObjectiveConfig('DOUBLE_TROUBLE', 2)))).toContain('×2L');
    expect(formatObjectiveSummary(createObjectiveState(createObjectiveConfig('GOLD_RUSH', 2)))).toContain('★');
    expect(formatObjectiveSummary(createObjectiveState(createObjectiveConfig('CROSS_BLITZ', 2)))).toContain('R0/');
    expect(formatObjectiveSummary(createObjectiveState(createObjectiveConfig('SURVIVAL_WAVE', 2)))).toContain('DROP');
    expect(formatObjectiveSummary(createObjectiveState(createObjectiveConfig('BOSS_SCORE', 3)))).toContain('SCORE WALL');
    expect(formatObjectiveSummary(createObjectiveState(createObjectiveConfig('BOSS_STORM', 3)))).toContain('BRICK STORM');
  });
});
