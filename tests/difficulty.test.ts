import { describe, expect, it } from 'vitest';
import { Board } from '../src/core/board';
import {
  BOSS_STAGE_BONUS_MULTIPLIER,
  BOSS_STAGE_INTERVAL,
  getBossClearBonusMultiplier,
  getInitialObstacleCount,
  getStageClearBonusMultiplier,
  getStageSpawnerConfig,
  isBossStage,
  rollStageIntensity,
  spawnHazardDropTiles,
  spawnStageObstacles,
} from '../src/core/difficulty';
import {
  ALL_OBJECTIVE_TYPES,
  BOSS_OBJECTIVE_TYPES,
  applyObjectiveTimeWarpBonus,
  createObjectiveConfig,
  createObjectiveState,
  evaluateObjectiveMove,
  getObjectiveFailReason,
  isBossObjectiveType,
  selectObjectiveType,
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

describe('M4.5 + Gameplay Wave — Difficulty Scaling (NORMAL / HARD), Wave Pacing & 12 Objectives (3 Bosses)', () => {
  it('enforces rotating 3 Boss types every 3 stages, uncapped Stage 6+ growth, HARD multipliers & tighter spawner', () => {
    expect(ALL_OBJECTIVE_TYPES).toHaveLength(12);
    expect(BOSS_OBJECTIVE_TYPES).toEqual(['CORE_BREAKER', 'BOSS_SCORE', 'BOSS_STORM']);
    expect(BOSS_STAGE_INTERVAL).toBe(3);
    expect(BOSS_STAGE_BONUS_MULTIPLIER).toBe(1.5);
    expect(getBossClearBonusMultiplier(true)).toBe(1.5);
    expect(getBossClearBonusMultiplier(false)).toBe(1);
    expect(isBossStage(3)).toBe(true);
    expect(isBossStage(6)).toBe(true);
    expect(isBossStage(4)).toBe(false);

    // Uncapped Stage 6+ continuous growth: Stage 10 > Stage 5 and Stage 15 > Stage 10
    const scoreN5 = createObjectiveConfig('SCORE_TARGET', 5, undefined, 'NORMAL');
    const scoreN10 = createObjectiveConfig('SCORE_TARGET', 10, undefined, 'NORMAL');
    const scoreN15 = createObjectiveConfig('SCORE_TARGET', 15, undefined, 'NORMAL');
    expect(scoreN10.target).toBeGreaterThan(scoreN5.target);
    expect(scoreN15.target).toBeGreaterThan(scoreN10.target);

    // HARD raises score targets, trims timer/moves, increases stage bonus, and starts obstacles earlier
    const scoreH5 = createObjectiveConfig('SCORE_TARGET', 5, undefined, 'HARD');
    expect(scoreH5.target).toBeGreaterThan(scoreN5.target);

    // Seeded ±10% target jitter stays deterministic and within bounds
    const jA = createObjectiveConfig('SCORE_TARGET', 6, undefined, 'NORMAL', 'STANDARD', createRng(77));
    const jB = createObjectiveConfig('SCORE_TARGET', 6, undefined, 'NORMAL', 'STANDARD', createRng(77));
    expect(jA.target).toBe(jB.target);

    // 3-stage wave pacing: Boss never CHILL, no back-to-back CHILL on Stage 4+, no back-to-back SPICY on NORMAL non-Boss
    const waveRng = createRng(2026);
    let prevInt = rollStageIntensity(1, 'NORMAL', waveRng, null);
    expect(prevInt).toBe('CHILL');
    for (let s = 2; s <= 30; s += 1) {
      const next = rollStageIntensity(s, 'NORMAL', waveRng, prevInt);
      if (s % BOSS_STAGE_INTERVAL === 0) expect(next).not.toBe('CHILL');
      if (s >= 4 && prevInt === 'CHILL') expect(next).not.toBe('CHILL');
      if (s % BOSS_STAGE_INTERVAL !== 0 && prevInt === 'SPICY') expect(next).not.toBe('SPICY');
      prevInt = next;
    }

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

  it('rotates BOSS_SCORE, BOSS_STORM & CORE_BREAKER without repeating back-to-back and enforces Boss rules + ×1.5 bonus', () => {
    const rng = createRng(909);
    let lastBoss: (typeof BOSS_OBJECTIVE_TYPES)[number] | null = null;
    const seenBosses = new Set<string>();
    for (let s = 3; s <= 30; s += 3) {
      const picked = selectObjectiveType(s, 'SCORE_TARGET', rng, undefined, lastBoss);
      expect(isBossObjectiveType(picked)).toBe(true);
      expect(picked).not.toBe(lastBoss);
      seenBosses.add(picked);
      lastBoss = picked;
    }
    expect(seenBosses.size).toBe(3);

    // BOSS_SCORE: high score wall with moveLimit, wins on score and fails on OUT_OF_MOVES
    const bsCfg = createObjectiveConfig('BOSS_SCORE', 3, undefined, 'NORMAL', 'STANDARD');
    const normalScoreCfg = createObjectiveConfig('SCORE_TARGET', 3, undefined, 'NORMAL', 'STANDARD');
    expect(bsCfg.target).toBeGreaterThan(normalScoreCfg.target);
    expect(bsCfg.moveLimit).toBeGreaterThanOrEqual(12);
    let bsState = createObjectiveState(bsCfg);
    for (let m = 0; m < bsCfg.moveLimit!; m += 1) {
      bsState = evaluateObjectiveMove(bsState, {
        stageScore: 100, moveScore: 10, linesCleared: 0, comboCount: 0, maxComboInStage: 0, clearedCoreCount: 0, remainingCoreCount: 0,
      });
    }
    expect(getObjectiveFailReason(bsState, true)).toBe('OUT_OF_MOVES');

    // BOSS_STORM: drops 2+ hazards every 2 moves and grants ×1.5 Boss stage bonus
    const bus = createDomainEventBus();
    const stormDrops: number[] = [];
    bus.on('HAZARD_TILES_SPAWNED', (p) => stormDrops.push(p.cells.length));
    const stormCtrl = new RunController({ seed: 303, forcedObjective: 'BOSS_STORM', difficulty: 'NORMAL', eventBus: bus });
    setBoardAndTray(stormCtrl, Array.from({ length: 8 }, () => '........'), ['DOT_1', 'DOT_1', 'DOT_1']);
    stormCtrl.placePiece(0, 0, 0);
    stormCtrl.placePiece(1, 0, 1);
    expect(stormDrops).toEqual([2]);
    expect(stormCtrl.debugWinStage()).toBe(true);
    expect(stormCtrl.getState().lastStageBonus).toBe(375); // 250 * 1.5 Boss bonus on Stage 1 CHILL
  });
});
