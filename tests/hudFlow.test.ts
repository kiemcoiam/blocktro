import { describe, expect, it } from 'vitest';
import { createObjectiveConfig, createObjectiveState, evaluateObjectiveMove } from '../src/core/objectives';
import { RunController } from '../src/core/runController';
import type { ObjectiveType } from '../src/shared/types';
import {
  buildHudViewModel,
  buildRunOverModel,
  buildStageIntroModel,
  canInteractWithBoard,
  computeObjectiveProgressRatio,
  computeTimerRatio,
  formatFailReasonLabel,
  formatMoveHint,
  formatStageIntroGoal,
  isNewBestScore,
  isObjectiveUrgent,
  resolveRunSeed,
  shouldTickStageTimer,
} from '../src/ui/hudModel';

describe('ui/hudModel', () => {
  it('computes progress ratio, timer ratio, and urgency across objectives', () => {
    const scoreObj = createObjectiveState(createObjectiveConfig('SCORE_TARGET', 1));
    expect(computeObjectiveProgressRatio(scoreObj)).toBe(0);
    expect(computeTimerRatio(scoreObj)).toBeNull();
    expect(isObjectiveUrgent(scoreObj)).toBe(false);

    const halfScore = evaluateObjectiveMove(scoreObj, {
      stageScore: 300,
      moveScore: 300,
      linesCleared: 1,
      comboCount: 1,
      maxComboInStage: 1,
      clearedCoreCount: 0,
      remainingCoreCount: 0,
    });
    expect(computeObjectiveProgressRatio(halfScore)).toBeCloseTo(0.5, 4);

    const timeObj = createObjectiveState(createObjectiveConfig('TIME_ATTACK', 1));
    expect(computeTimerRatio(timeObj)).toBe(1);
    expect(isObjectiveUrgent(timeObj)).toBe(false);

    const urgentTime = { ...timeObj, remainingTimeSeconds: 9.5 };
    expect(computeTimerRatio(urgentTime)).toBeCloseTo(9.5 / (timeObj.config.timeLimitSeconds ?? 60), 4);
    expect(isObjectiveUrgent(urgentTime)).toBe(true);

    const hunterObj = createObjectiveState(createObjectiveConfig('LINE_HUNTER', 1));
    expect(isObjectiveUrgent({ ...hunterObj, remainingMoves: 3 })).toBe(false);
    expect(isObjectiveUrgent({ ...hunterObj, remainingMoves: 2 })).toBe(true);
  });

  it('formats concise English Stage Intro goals for all 6 objective types', () => {
    const types: ObjectiveType[] = [
      'SCORE_TARGET',
      'TIME_ATTACK',
      'COMBO_STREAK',
      'BIG_BLAST',
      'LINE_HUNTER',
      'CORE_BREAKER',
    ];

    for (const type of types) {
      const ctrl = new RunController({ seed: 101, forcedObjective: type });
      const intro = buildStageIntroModel(ctrl.getState());
      expect(intro.objectiveTitle.length).toBeGreaterThan(0);
      expect(intro.objectiveGoal).toBe(formatStageIntroGoal(ctrl.getState().objective));
      expect(intro.isBossStage).toBe(type === 'CORE_BREAKER');
      if (type === 'CORE_BREAKER') {
        expect(intro.stageLabel).toContain('BOSS STAGE');
      } else {
        expect(intro.stageLabel).toBe('STAGE 1');
      }
    }
  });

  it('guards board interaction and timer ticking across UI screens & Stage Intro', () => {
    expect(canInteractWithBoard('PLAYING', false, false)).toBe(true);
    expect(canInteractWithBoard('PLAYING', true, false)).toBe(false);
    expect(canInteractWithBoard('PLAYING', false, true)).toBe(false);
    expect(canInteractWithBoard('TITLE', false, false)).toBe(false);
    expect(canInteractWithBoard('PAUSED', false, false)).toBe(false);
    expect(canInteractWithBoard('BUFF_PICKER', false, false)).toBe(false);
    expect(canInteractWithBoard('RUN_OVER', false, false)).toBe(false);

    expect(shouldTickStageTimer('PLAYING', false, 'PLAYING')).toBe(true);
    expect(shouldTickStageTimer('PLAYING', true, 'PLAYING')).toBe(false);
    expect(shouldTickStageTimer('PAUSED', false, 'PLAYING')).toBe(false);
    expect(shouldTickStageTimer('TITLE', false, 'PLAYING')).toBe(false);
    expect(shouldTickStageTimer('PLAYING', false, 'STAGE_CLEARED')).toBe(false);
    expect(shouldTickStageTimer('PLAYING', false, 'RUN_OVER')).toBe(false);
  });

  it('evaluates NEW BEST accurately even after mid-run persistence', () => {
    expect(isNewBestScore(0, 0)).toBe(false);
    expect(isNewBestScore(500, 0)).toBe(true);
    expect(isNewBestScore(500, 500)).toBe(false);
    expect(isNewBestScore(501, 500)).toBe(true);
    expect(isNewBestScore(499, 500)).toBe(false);
  });

  it('resolves optional seed input deterministically', () => {
    let generated = 777;
    const nextAuto = (): number => ++generated;

    expect(resolveRunSeed('', nextAuto)).toBe(778);
    expect(resolveRunSeed('   ', nextAuto)).toBe(779);
    expect(resolveRunSeed('20261225', nextAuto)).toBe(20261225);
    expect(resolveRunSeed('  BALATRO-77  ', nextAuto)).toBe('BALATRO-77');
  });

  it('builds consistent HUD and Run Over view models from RunController state', () => {
    const ctrl = new RunController({ seed: 42, forcedObjective: 'TIME_ATTACK' });
    const playingHud = buildHudViewModel({
      state: ctrl.getState(),
      bestScore: 1000,
      bestBeforeRun: 1000,
      bombArmed: false,
      audioMuted: false,
      debugEnabled: false,
    });
    expect(playingHud.stageLabel).toBe('STAGE 1');
    expect(playingHud.bestScore).toBe(1000);
    expect(playingHud.timerRatio).toBe(1);
    expect(playingHud.bannerTone).toBe('cyan');

    ctrl.debugTriggerFail('TIME_UP');
    const overModel = buildRunOverModel(ctrl.getState(), 1000, false);
    expect(overModel.failReasonLabel).toBe('TIME UP');
    expect(formatFailReasonLabel('OUT_OF_MOVES')).toBe('OUT OF MOVES');
    expect(formatFailReasonLabel('NO_VALID_MOVES')).toBe('NO VALID MOVES');
    expect(overModel.stageReached).toBe(1);
    expect(overModel.bestScore).toBe(1000);
    expect(overModel.isNewBest).toBe(false);
    expect(overModel.seed).toBe(ctrl.getState().seed);
  });

  it('formats move hints by priority (gold > all clear > combo > mega/triple > double/line)', () => {
    const baseResult = {
      placed: true, placedCells: [], clearedRows: [], clearedCols: [], clearedCells: [],
      linesCleared: 0, clearedCoreCount: 0, clearedGoldCount: 0, remainingCoreCount: 0, isAllClear: false,
    };
    const baseBreak = {
      placed: true, placementPoints: 40, lineClearBasePoints: 0, multiLineBonusPoints: 0, lineClearPoints: 0,
      allClearBonus: 0, goldBonus: 0, totalPoints: 40, comboCount: 0, comboMultiplier: 1,
      comboActive: false, comboBroken: false, didTriggerComboHit: false,
    };
    expect(formatMoveHint(baseResult, baseBreak, false)).toEqual({ text: '+40 PTS', tone: 'muted' });
    expect(formatMoveHint({ ...baseResult, linesCleared: 2 }, { ...baseBreak, totalPoints: 340 }, false)).toEqual({ text: 'DOUBLE!  +340', tone: 'cyan' });
    expect(formatMoveHint({ ...baseResult, linesCleared: 4 }, { ...baseBreak, totalPoints: 1200 }, false)).toEqual({ text: 'MEGA x4!  +1200', tone: 'magenta' });
    expect(formatMoveHint({ ...baseResult, isAllClear: true }, { ...baseBreak, totalPoints: 900 }, false)).toEqual({ text: 'ALL CLEAR!  +900', tone: 'gold' });
    expect(formatMoveHint(baseResult, { ...baseBreak, totalPoints: 150 }, true)).toEqual({ text: 'MIDAS GOLD!  +150', tone: 'gold' });
  });
});
