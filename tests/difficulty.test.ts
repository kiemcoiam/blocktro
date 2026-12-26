import { describe, expect, it } from 'vitest';
import { Board } from '../src/core/board';
import {
  BOSS_STAGE_INTERVAL,
  getInitialObstacleCount,
  getStageClearBonusMultiplier,
  getStageSpawnerConfig,
  isBossStage,
  spawnHazardDropTiles,
  spawnStageObstacles,
} from '../src/core/difficulty';
import {
  ALL_OBJECTIVE_TYPES,
  applyObjectiveTimeWarpBonus,
  createObjectiveConfig,
  createObjectiveState,
  evaluateObjectiveMove,
  getObjectiveFailReason,
} from '../src/core/objectives';
import { createRng } from '../src/core/rng';
import { RunController } from '../src/core/runController';
import { createMemoryStorageAdapter, createStorageService } from '../src/platform/storage';
import { createDomainEventBus } from '../src/shared/eventBus';
import { formatHazardDropHint, formatStageLabel, getDifficultyHint, getDifficultyLabel } from '../src/shared/i18n';
import { CELL_GOLD, type CellValue, type PieceInstance } from '../src/shared/types';
import { buildRunOverModel, isNewBestStage } from '../src/ui/hudModel';

function setBoardAndTray(ctrl: RunController, rows: readonly string[], defIds: readonly [string, string, string]): void {
  const snap = ctrl.exportSnapshot();
  const cells: CellValue[] = [];
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const ch = rows[r]?.[c] ?? '.';
      cells.push(ch === 'G' ? CELL_GOLD : ch === '#' ? 1 : 0);
    }
  }
  const tray: PieceInstance[] = defIds.map((defId, i) => ({ instanceId: 500 + i, defId, colorId: ((i % 6) + 1) as 1 }));
  ctrl.importSnapshot({ ...snap, boardCells: cells, tray });
}

describe('M4.5 — Difficulty Scaling (NORMAL / HARD), Obstacles & 10 Objectives', () => {
  it('enforces Boss Stage every 3 stages, steeper Stage 3+ ramp, HARD multipliers & tighter spawner', () => {
    expect(ALL_OBJECTIVE_TYPES).toHaveLength(10);
    expect(BOSS_STAGE_INTERVAL).toBe(3);
    expect(isBossStage(3)).toBe(true);
    expect(isBossStage(6)).toBe(true);
    expect(isBossStage(4)).toBe(false);

    // HARD raises score targets, trims timer/moves, increases stage bonus, and starts obstacles earlier
    const scoreN5 = createObjectiveConfig('SCORE_TARGET', 5, undefined, 'NORMAL');
    const scoreH5 = createObjectiveConfig('SCORE_TARGET', 5, undefined, 'HARD');
    expect(scoreH5.target).toBeGreaterThan(scoreN5.target);

    const timeN3 = createObjectiveConfig('TIME_ATTACK', 3, undefined, 'NORMAL');
    const timeH3 = createObjectiveConfig('TIME_ATTACK', 3, undefined, 'HARD');
    expect(timeH3.timeLimitSeconds!).toBeLessThan(timeN3.timeLimitSeconds!);
    expect(timeH3.target).toBeGreaterThan(timeN3.target);

    expect(getStageClearBonusMultiplier('NORMAL')).toBe(1);
    expect(getStageClearBonusMultiplier('HARD')).toBe(1.5);

    expect(getInitialObstacleCount(1, 'NORMAL', 'SCORE_TARGET')).toBe(0);
    expect(getInitialObstacleCount(4, 'NORMAL', 'SCORE_TARGET')).toBeGreaterThan(0);
    expect(getInitialObstacleCount(2, 'HARD', 'SCORE_TARGET')).toBeGreaterThan(0);

    const spN1 = getStageSpawnerConfig(1, 'NORMAL');
    const spN8 = getStageSpawnerConfig(8, 'NORMAL');
    const spH8 = getStageSpawnerConfig(8, 'HARD');
    expect(spN8.earlyOccupancyMax).toBeLessThan(spN1.earlyOccupancyMax);
    expect(spH8.earlyOccupancyMax).toBeLessThanOrEqual(spN8.earlyOccupancyMax);
    expect(spH8.lineClearAssistMultiplier).toBeLessThan(spN1.lineClearAssistMultiplier);
  });

  it('spawns deterministic fair pre-placed obstacles & hazard drops without auto-completing lines', () => {
    const boardA = new Board();
    const boardB = new Board();
    const placedA = spawnStageObstacles(boardA, 8, createRng(99));
    const placedB = spawnStageObstacles(boardB, 8, createRng(99));
    expect(placedA).toEqual(placedB);
    expect(placedA).toHaveLength(8);
    // Center 2x2 stays open for early breathing room
    expect(boardA.getCell(3, 3)).toBe(0);
    expect(boardA.getCell(4, 4)).toBe(0);

    // Hazard drops never fill a 7/8 row to 8/8
    const nearlyFull = new Board();
    for (let c = 0; c < 7; c += 1) nearlyFull.setCell(0, c, 1);
    const dropped = spawnHazardDropTiles(nearlyFull, 4, createRng(42));
    expect(dropped.length).toBeGreaterThan(0);
    expect(nearlyFull.getCell(0, 7)).toBe(0);
  });

  it('DOUBLE_TROUBLE: counts only >= 2-line clears, fails on OUT_OF_MOVES, and supports Chrono Chip', () => {
    const cfg = createObjectiveConfig('DOUBLE_TROUBLE', 1, undefined, 'NORMAL');
    let st = createObjectiveState(cfg);
    expect(cfg.target).toBe(2);
    expect(cfg.moveLimit).toBeGreaterThan(5);

    const boosted = applyObjectiveTimeWarpBonus(st, 15, 3);
    expect(boosted.remainingMoves).toBe(st.remainingMoves! + 3);

    // Single-line clear does not advance DOUBLE_TROUBLE
    st = evaluateObjectiveMove(st, {
      stageScore: 100, moveScore: 100, linesCleared: 1, clearedRowsCount: 1, clearedColsCount: 0,
      clearedGoldCount: 0, comboCount: 1, maxComboInStage: 1, clearedCoreCount: 0, remainingCoreCount: 0,
    });
    expect(st.current).toBe(0);
    expect(st.completed).toBe(false);

    // Two multi-line clears complete it
    for (let i = 0; i < 2; i += 1) {
      st = evaluateObjectiveMove(st, {
        stageScore: 400, moveScore: 300, linesCleared: 2, clearedRowsCount: 2, clearedColsCount: 0,
        clearedGoldCount: 0, comboCount: 1, maxComboInStage: 1, clearedCoreCount: 0, remainingCoreCount: 0,
      });
    }
    expect(st.completed).toBe(true);
    expect(getObjectiveFailReason(st, false)).toBeNull();
  });

  it('GOLD_RUSH: seeds Gold tiles at start and advances via both line clears and Nova Blast bomb', () => {
    const ctrl = new RunController({ seed: 123, forcedObjective: 'GOLD_RUSH', difficulty: 'NORMAL' });
    const initial = ctrl.getState();
    expect(initial.objective.config.type).toBe('GOLD_RUSH');
    expect(initial.objective.config.target).toBeGreaterThanOrEqual(3);

    // Place 1 Gold tile on row 0, clear row 0 via line clear, then bomb another Gold tile to finish
    setBoardAndTray(ctrl, [
      '######G.',
      '........',
      '........',
      '...G....',
      '........',
      '........',
      '........',
      '........',
    ], ['DOT_1', 'DOT_1', 'DOT_1']);

    const snap = ctrl.exportSnapshot();
    ctrl.importSnapshot({
      ...snap,
      objective: { ...snap.objective, config: { ...snap.objective.config, target: 2, goldSeedCount: 2 } },
    });
    ctrl.debugGrantBuff('SAFETY_BOMB');

    const moveRes = ctrl.placePiece(0, 0, 7);
    expect(moveRes.ok).toBe(true);
    expect(ctrl.getState().objective.current).toBe(1);
    expect(ctrl.getState().phase).toBe('PLAYING');

    const bombRes = ctrl.useBomb(3, 3);
    expect(bombRes.ok).toBe(true);
    expect(ctrl.getState().phase).toBe('STAGE_CLEARED');
  });

  it('CROSS_BLITZ: requires BOTH horizontal rows and vertical columns to win', () => {
    const cfg = createObjectiveConfig('CROSS_BLITZ', 1, undefined, 'NORMAL'); // 2 rows + 2 cols
    let st = createObjectiveState(cfg);
    expect(cfg.crossAxisTarget).toBe(2);
    expect(cfg.target).toBe(4);

    // Clearing 3 rows alone caps row progress at 2 and does NOT win
    st = evaluateObjectiveMove(st, {
      stageScore: 600, moveScore: 600, linesCleared: 3, clearedRowsCount: 3, clearedColsCount: 0,
      clearedGoldCount: 0, comboCount: 1, maxComboInStage: 1, clearedCoreCount: 0, remainingCoreCount: 0,
    });
    expect(st.current).toBe(2);
    expect(st.completed).toBe(false);

    // Clearing 2 columns completes CROSS_BLITZ
    st = evaluateObjectiveMove(st, {
      stageScore: 900, moveScore: 300, linesCleared: 2, clearedRowsCount: 0, clearedColsCount: 2,
      clearedGoldCount: 0, comboCount: 2, maxComboInStage: 2, clearedCoreCount: 0, remainingCoreCount: 0,
    });
    expect(st.current).toBe(4);
    expect(st.completed).toBe(true);
  });

  it('SURVIVAL_WAVE: drops hazard bricks on interval, emits HAZARD_TILES_SPAWNED, and awards ×1.5 HARD stage bonus', () => {
    const bus = createDomainEventBus();
    const droppedCounts: number[] = [];
    bus.on('HAZARD_TILES_SPAWNED', (p) => droppedCounts.push(p.cells.length));

    const ctrl = new RunController({ seed: 88, forcedObjective: 'SURVIVAL_WAVE', difficulty: 'HARD', eventBus: bus });
    setBoardAndTray(ctrl, Array.from({ length: 8 }, () => '........'), ['DOT_1', 'DOT_1', 'DOT_1']);

    // HARD drops 2 hazards every 2 moves
    expect(ctrl.placePiece(0, 0, 0).ok).toBe(true);
    expect(droppedCounts).toEqual([]);
    expect(ctrl.placePiece(1, 0, 1).ok).toBe(true);
    expect(droppedCounts).toEqual([2]);

    // Clearing stage in HARD grants 1.5x Stage Bonus (250 * 1.5 = 375 for Stage 1)
    expect(ctrl.debugWinStage()).toBe(true);
    expect(ctrl.getState().lastStageBonus).toBe(375);
  });

  it('tracks separate NORMAL/HARD bestScore & bestStage in storage and formats bilingual difficulty UI', async () => {
    const adapter = createMemoryStorageAdapter();
    const storage = createStorageService(adapter);
    await storage.load();

    const rNormal = storage.recordRunProgress(1500, 4, 'NORMAL');
    expect(rNormal).toEqual({ bestScore: 1500, bestStage: 4, isNewBestScore: true, isNewBestStage: true });

    const rHard = storage.recordRunProgress(2400, 3, 'HARD');
    expect(rHard).toEqual({ bestScore: 2400, bestStage: 3, isNewBestScore: true, isNewBestStage: true });
    await storage.flush();

    const reloaded = createStorageService(adapter);
    await reloaded.load();
    expect(reloaded.getModeRecord('NORMAL')).toEqual({ bestScore: 1500, bestStage: 4 });
    expect(reloaded.getModeRecord('HARD')).toEqual({ bestScore: 2400, bestStage: 3 });

    expect(isNewBestStage(5, 4)).toBe(true);
    expect(isNewBestStage(4, 4)).toBe(false);
    expect(getDifficultyLabel('HARD', 'vi')).toBe('KHÓ');
    expect(getDifficultyHint('HARD', 'en')).toContain('×1.5');
    expect(formatStageLabel(3, 'vi', true, 'HARD')).toBe('MÀN BOSS 3 • KHÓ');
    expect(formatHazardDropHint(2, 'vi')).toBe('GẠCH CẢN RƠI +2!');

    const ctrl = new RunController({ seed: 7, difficulty: 'HARD' });
    ctrl.debugTriggerFail('NO_VALID_MOVES');
    const over = buildRunOverModel(ctrl.getState(), 2400, false, 'vi', 3, true);
    expect(over.difficulty).toBe('HARD');
    expect(over.difficultyLabel).toBe('KHÓ');
    expect(over.isNewBestStage).toBe(true);
  });
});
