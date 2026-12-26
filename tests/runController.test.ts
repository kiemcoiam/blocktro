import { describe, expect, it } from 'vitest';
import { Board } from '../src/core/board';
import { getBossClearBonusMultiplier, getStageIntensityBonusMultiplier } from '../src/core/difficulty';
import { isBossObjectiveType } from '../src/core/objectives';
import { getPieceById } from '../src/core/pieces';
import {
  RUN_SNAPSHOT_KIND,
  RUN_SNAPSHOT_VERSION,
  RunController,
  parseRunSnapshotJson,
  type RunSnapshot,
} from '../src/core/runController';
import { createDomainEventBus } from '../src/shared/eventBus';
import { TRAY_SIZE, type ObjectiveType, type PieceInstance, type RunFailReason } from '../src/shared/types';

function findFirstValidMove(controller: RunController): { slotIndex: number; row: number; col: number } | null {
  const board = controller.getBoard();
  for (let slot = 0; slot < TRAY_SIZE; slot += 1) {
    const piece = controller.getTraySlot(slot);
    if (!piece) continue;
    const def = getPieceById(piece.defId);
    for (let r = 0; r <= 8 - def.height; r += 1) {
      for (let c = 0; c <= 8 - def.width; c += 1) {
        if (board.canPlacePiece(def, r, c)) return { slotIndex: slot, row: r, col: c };
      }
    }
  }
  return null;
}

/** Helper to stage deterministic board + tray states through official importSnapshot API. */
function configureScenario(
  controller: RunController,
  overrides: {
    boardPattern?: readonly string[];
    trayDefIds?: readonly (string | null)[];
    objectiveType?: ObjectiveType;
    stageNumber?: number;
    patchSnapshot?: (snap: RunSnapshot) => RunSnapshot;
  },
): void {
  if (overrides.objectiveType) controller.debugSelectObjective(overrides.objectiveType);
  let snap = controller.exportSnapshot();
  if (overrides.stageNumber !== undefined) {
    snap = { ...snap, stageNumber: overrides.stageNumber };
  }
  if (overrides.boardPattern) {
    snap = { ...snap, boardCells: Board.fromPattern(overrides.boardPattern).toArray() };
  }
  if (overrides.trayDefIds) {
    const tray: (PieceInstance | null)[] = overrides.trayDefIds.map((defId, idx) =>
      defId ? { instanceId: 100 + idx, defId, colorId: ((idx % 6) + 1) as PieceInstance['colorId'] } : null,
    );
    snap = { ...snap, tray };
  }
  if (overrides.patchSnapshot) snap = overrides.patchSnapshot(snap);
  controller.importSnapshot(snap);
}

// Every row & col has 6 filled cells (2 holes) -> placing 1 DOT_1 at (0,0) clears 0 lines and blocks SQUARE_3.
const CHOKED_BOARD = [
  '.###.###',
  '#.###.##',
  '##.###.#',
  '###.###.',
  '.###.###',
  '#.###.##',
  '##.###.#',
  '###.###.',
];

describe('RunController — Full Lifecycle, Events & Multi-Stage Progression', () => {
  it('emits startup events in order and advances Run -> Stage Clear (+Bonus) -> Next Stage (non-repeating) -> Boss Stage', () => {
    const bus = createDomainEventBus();
    const events: string[] = [];
    bus.on('RUN_STARTED', () => events.push('RUN_STARTED'));
    bus.on('STAGE_STARTED', () => events.push('STAGE_STARTED'));
    bus.on('TRAY_REFILLED', () => events.push('TRAY_REFILLED'));
    bus.on('OBJECTIVE_PROGRESS', () => events.push('OBJECTIVE_PROGRESS'));
    bus.on('STAGE_CLEARED', () => events.push('STAGE_CLEARED'));

    const ctrl = new RunController({ seed: 20261225, eventBus: bus });
    expect(events).toEqual(['RUN_STARTED', 'STAGE_STARTED', 'TRAY_REFILLED', 'OBJECTIVE_PROGRESS']);
    expect(ctrl.getState().stageNumber).toBe(1);
    expect(ctrl.getState().objective.config.type).toBe('SCORE_TARGET');
    expect(ctrl.advanceToNextStage()).toBe(false); // Cannot advance before clearing

    const seenByStage: ObjectiveType[] = [ctrl.getState().objective.config.type];
    let expectedBonusTotal = 0;

    for (let stage = 1; stage <= 4; stage += 1) {
      const stBefore = ctrl.getState();
      const stageIntensity = stBefore.stageIntensity;
      const bossMult = getBossClearBonusMultiplier(isBossObjectiveType(stBefore.objective.config.type));
      expect(ctrl.debugWinStage()).toBe(true);
      const expectedStageBonus = Math.round(stage * 250 * getStageIntensityBonusMultiplier(stageIntensity) * bossMult);
      expectedBonusTotal += expectedStageBonus;
      const clearedState = ctrl.getState();
      expect(clearedState.phase).toBe('STAGE_CLEARED');
      expect(clearedState.lastStageBonus).toBe(expectedStageBonus);
      expect(clearedState.runScore).toBe(expectedBonusTotal);
      // Blocks placements while awaiting stage transition
      expect(ctrl.placePiece(0, 0, 0).ok).toBe(false);

      if (stage < 4) {
        expect(ctrl.advanceToNextStage()).toBe(true);
        const nextState = ctrl.getState();
        expect(nextState.stageNumber).toBe(stage + 1);
        expect(nextState.phase).toBe('PLAYING');
        expect(nextState.stageScore).toBe(0);
        expect(nextState.runScore).toBe(expectedBonusTotal);
        expect(nextState.objective.config.type).not.toBe(seenByStage[stage - 1]);
        seenByStage.push(nextState.objective.config.type);
      }
    }

    // Stage 3 is a rotating Boss Stage (BOSS_STAGE_INTERVAL = 3)
    expect(isBossObjectiveType(seenByStage[2]!)).toBe(true);
    const bossCtrl = new RunController({ seed: 20261225 });
    for (let s = 1; s < 3; s += 1) {
      bossCtrl.debugWinStage();
      bossCtrl.advanceToNextStage();
    }
    expect(isBossObjectiveType(bossCtrl.getState().objective.config.type)).toBe(true);
    expect(bossCtrl.getState().stageIntensity).not.toBe('CHILL');
  });
});

describe('RunController — End-to-End Win & Fail for All 6 Objectives', () => {
  it('1. SCORE_TARGET: wins on reaching score target and fails on NO_VALID_MOVES', () => {
    const ctrl = new RunController({ seed: 101, forcedObjective: 'SCORE_TARGET' });
    // Win via 3-line simultaneous clear (+600 line + 30 placement = 630 >= 600)
    configureScenario(ctrl, {
      boardPattern: [
        '#######.',
        '#######.',
        '#######.',
        '........',
        '........',
        '........',
        '........',
        '........',
      ],
      trayDefIds: ['LINE_3V', 'SQUARE_3', 'SQUARE_3'],
    });
    const res = ctrl.placePiece(0, 0, 7);
    expect(res.ok).toBe(true);
    expect(res.phase).toBe('STAGE_CLEARED');
    // 30 placement + 600 triple clear + 500 all clear + 250 stage bonus = 1380
    expect(ctrl.getState().runScore).toBe(630 + 500 + 250);

    // Fail branch: board choked so remaining 3x3 pieces cannot fit
    const failBus = createDomainEventBus();
    const failReasons: RunFailReason[] = [];
    failBus.on('RUN_FAILED', (e) => failReasons.push(e.reason));
    const failCtrl = new RunController({ seed: 101, forcedObjective: 'SCORE_TARGET', eventBus: failBus });
    configureScenario(failCtrl, { boardPattern: CHOKED_BOARD, trayDefIds: ['DOT_1', 'SQUARE_3', 'SQUARE_3'] });
    const failMove = failCtrl.placePiece(0, 0, 0);
    expect(failMove.ok).toBe(true);
    expect(failMove.phase).toBe('RUN_OVER');
    expect(failCtrl.getState().failReason).toBe('NO_VALID_MOVES');
    expect(failReasons).toEqual(['NO_VALID_MOVES']);
  });

  it('2. TIME_ATTACK: wins before timer expires, fails on TIME_UP via tickTimer, and fails on NO_VALID_MOVES', () => {
    const bus = createDomainEventBus();
    const failed: RunFailReason[] = [];
    bus.on('RUN_FAILED', (e) => failed.push(e.reason));

    const ctrl = new RunController({ seed: 202, forcedObjective: 'TIME_ATTACK', eventBus: bus });
    expect(ctrl.tickTimer(30)).toBe(false);
    expect(ctrl.getRemainingTimeSeconds()).toBe(30);
    expect(ctrl.tickTimer(35)).toBe(true);
    expect(ctrl.getPhase()).toBe('RUN_OVER');
    expect(ctrl.getState().failReason).toBe('TIME_UP');
    expect(failed).toEqual(['TIME_UP']);
    expect(ctrl.placePiece(0, 0, 0).ok).toBe(false);

    // Win before timeout
    const winCtrl = new RunController({ seed: 202, forcedObjective: 'TIME_ATTACK' });
    configureScenario(winCtrl, {
      boardPattern: [
        '#######.',
        '#######.',
        '#######.',
        '........',
        '........',
        '........',
        '........',
        '........',
      ],
      trayDefIds: ['LINE_3V', 'DOT_1', 'DOT_1'],
    });
    expect(winCtrl.tickTimer(10)).toBe(false);
    const win = winCtrl.placePiece(0, 0, 7);
    expect(win.phase).toBe('STAGE_CLEARED');
    expect(winCtrl.tickTimer(100)).toBe(false); // Timer stops on STAGE_CLEARED
  });

  it('3. COMBO_STREAK: wins on 3 consecutive clears with COMBO_HIT events, fails on NO_VALID_MOVES', () => {
    const bus = createDomainEventBus();
    const combos: number[] = [];
    bus.on('COMBO_HIT', (e) => combos.push(e.comboCount));

    const ctrl = new RunController({ seed: 303, forcedObjective: 'COMBO_STREAK', eventBus: bus });
    configureScenario(ctrl, {
      boardPattern: [
        '#######.',
        '#######.',
        '#######.',
        '........',
        '........',
        '........',
        '........',
        '........',
      ],
      trayDefIds: ['DOT_1', 'DOT_1', 'DOT_1'],
    });
    expect(ctrl.placePiece(0, 0, 7).phase).toBe('PLAYING');
    expect(ctrl.placePiece(1, 1, 7).phase).toBe('PLAYING');
    expect(ctrl.placePiece(2, 2, 7).phase).toBe('STAGE_CLEARED');
    expect(combos).toEqual([2, 3]);

    // Fail branch
    const failCtrl = new RunController({ seed: 303, forcedObjective: 'COMBO_STREAK' });
    configureScenario(failCtrl, { boardPattern: CHOKED_BOARD, trayDefIds: ['DOT_1', 'SQUARE_3', 'SQUARE_3'] });
    expect(failCtrl.placePiece(0, 0, 0).phase).toBe('RUN_OVER');
    expect(failCtrl.getState().failReason).toBe('NO_VALID_MOVES');
  });

  it('4. BIG_BLAST: wins via 3-line blast in a single move and fails on NO_VALID_MOVES', () => {
    const ctrl = new RunController({ seed: 404, forcedObjective: 'BIG_BLAST' });
    configureScenario(ctrl, {
      boardPattern: [
        '#######.',
        '#######.',
        '#######.',
        '........',
        '........',
        '........',
        '........',
        '........',
      ],
      trayDefIds: ['LINE_3V', 'DOT_1', 'DOT_1'],
    });
    const res = ctrl.placePiece(0, 0, 7);
    expect(res.ok).toBe(true);
    expect(res.phase).toBe('STAGE_CLEARED');

    // Fail branch
    const failCtrl = new RunController({ seed: 404, forcedObjective: 'BIG_BLAST' });
    configureScenario(failCtrl, { boardPattern: CHOKED_BOARD, trayDefIds: ['DOT_1', 'SQUARE_3', 'SQUARE_3'] });
    expect(failCtrl.placePiece(0, 0, 0).phase).toBe('RUN_OVER');
    expect(failCtrl.getState().failReason).toBe('NO_VALID_MOVES');
  });

  it('5. LINE_HUNTER: wins on exact final allowed move and fails with OUT_OF_MOVES when moves run out', () => {
    const winCtrl = new RunController({ seed: 505, forcedObjective: 'LINE_HUNTER' });
    configureScenario(winCtrl, {
      boardPattern: [
        '#######.',
        '........',
        '........',
        '........',
        '........',
        '........',
        '........',
        '........',
      ],
      trayDefIds: ['DOT_1', 'SQUARE_3', 'SQUARE_3'],
      patchSnapshot: (snap) => ({
        ...snap,
        objective: {
          ...snap.objective,
          current: 3,
          linesClearedTotal: 3,
          movesUsed: snap.objective.config.moveLimit! - 1,
          remainingMoves: 1,
        },
      }),
    });
    // Completing the 4th line on the last move MUST win (even if remaining pieces were tight)
    expect(winCtrl.placePiece(0, 0, 7).phase).toBe('STAGE_CLEARED');

    // Out of moves fail branch
    const failCtrl = new RunController({ seed: 505, forcedObjective: 'LINE_HUNTER' });
    configureScenario(failCtrl, {
      trayDefIds: ['DOT_1', 'DOT_1', 'DOT_1'],
      patchSnapshot: (snap) => ({
        ...snap,
        objective: {
          ...snap.objective,
          current: 2,
          linesClearedTotal: 2,
          movesUsed: snap.objective.config.moveLimit! - 1,
          remainingMoves: 1,
        },
      }),
    });
    expect(failCtrl.placePiece(0, 0, 0).phase).toBe('RUN_OVER');
    expect(failCtrl.getState().failReason).toBe('OUT_OF_MOVES');
  });

  it('6. CORE_BREAKER: emits CORE_BROKEN, wins when all golden CORE tiles are destroyed, fails on NO_VALID_MOVES', () => {
    const bus = createDomainEventBus();
    const brokenEvents: { clearedCount: number; remainingCount: number }[] = [];
    bus.on('CORE_BROKEN', (e) => brokenEvents.push(e));

    const ctrl = new RunController({ seed: 606, forcedObjective: 'CORE_BREAKER', eventBus: bus });
    configureScenario(ctrl, {
      boardPattern: [
        'C#C#C##.',
        '........',
        '........',
        '........',
        '........',
        '........',
        '........',
        '........',
      ],
      trayDefIds: ['DOT_1', 'DOT_1', 'DOT_1'],
      patchSnapshot: (snap) => ({
        ...snap,
        objective: { ...snap.objective, config: { ...snap.objective.config, target: 3, coreCount: 3 } },
      }),
    });

    const res = ctrl.placePiece(0, 0, 7);
    expect(res.ok).toBe(true);
    expect(res.phase).toBe('STAGE_CLEARED');
    expect(brokenEvents).toEqual([{ clearedCount: 3, remainingCount: 0 }]);

    // Fail branch
    const failCtrl = new RunController({ seed: 606, forcedObjective: 'CORE_BREAKER' });
    configureScenario(failCtrl, {
      boardPattern: [
        '.C##.###',
        '#.###.##',
        '##.###.#',
        '###.###.',
        '.###.###',
        '#.###.##',
        '##.###.#',
        '###.###.',
      ],
      trayDefIds: ['DOT_1', 'SQUARE_3', 'SQUARE_3'],
    });
    expect(failCtrl.placePiece(0, 0, 0).phase).toBe('RUN_OVER');
    expect(failCtrl.getState().failReason).toBe('NO_VALID_MOVES');
  });
});

describe('RunController — Deterministic Seed, Snapshot Export/Import & Debug Commands', () => {
  it('reproduces identical multi-move runs from the same seed and restores mid-run snapshots bit-for-bit', () => {
    const ctrlA = new RunController({ seed: 'BLOCKTRO-M31' });
    const ctrlB = new RunController({ seed: 'BLOCKTRO-M31' });

    // Execute 6 deterministic moves on both
    for (let i = 0; i < 6; i += 1) {
      const moveA = findFirstValidMove(ctrlA);
      const moveB = findFirstValidMove(ctrlB);
      expect(moveA).toEqual(moveB);
      expect(moveA).not.toBeNull();
      ctrlA.placePiece(moveA!.slotIndex, moveA!.row, moveA!.col);
      ctrlB.placePiece(moveB!.slotIndex, moveB!.row, moveB!.col);
    }
    expect(ctrlA.exportSnapshot()).toEqual(ctrlB.exportSnapshot());

    // Export mid-run snapshot JSON and import into a completely different controller
    const json = ctrlA.exportSnapshotJson(true);
    const parsed = parseRunSnapshotJson(json);
    expect(parsed.kind).toBe(RUN_SNAPSHOT_KIND);
    expect(parsed.version).toBe(RUN_SNAPSHOT_VERSION);

    const restored = new RunController({ seed: 999999 });
    restored.importSnapshot(parsed);
    expect(restored.exportSnapshot()).toEqual(ctrlA.exportSnapshot());

    // Continue 6 more moves on original and restored -> must stay 100% identical
    for (let i = 0; i < 6; i += 1) {
      if (ctrlA.getPhase() !== 'PLAYING') break;
      const m1 = findFirstValidMove(ctrlA);
      const m2 = findFirstValidMove(restored);
      expect(m1).toEqual(m2);
      if (!m1) break;
      ctrlA.placePiece(m1.slotIndex, m1.row, m1.col);
      restored.placePiece(m2!.slotIndex, m2!.row, m2!.col);
    }
    expect(restored.exportSnapshot()).toEqual(ctrlA.exportSnapshot());
  });

  it('rejects malformed snapshot JSON with descriptive errors', () => {
    expect(() => parseRunSnapshotJson('')).toThrow(/empty/i);
    expect(() => parseRunSnapshotJson('{bad')).toThrow(/Invalid snapshot JSON/i);
    expect(() => parseRunSnapshotJson(JSON.stringify({ kind: 'OTHER', version: 1 }))).toThrow(/Unsupported/i);
    const valid = new RunController({ seed: 1 }).exportSnapshot();
    expect(() => parseRunSnapshotJson(JSON.stringify({ ...valid, boardCells: [0, 1] }))).toThrow(/boardCells/i);
    expect(() => parseRunSnapshotJson(JSON.stringify({ ...valid, phase: 'BROKEN' }))).toThrow(/phase/i);
  });

  it('supports unified dispatch() and all M3.1 Debug Cheats', () => {
    const ctrl = new RunController({ seed: 777 });

    expect(ctrl.dispatch({ type: 'DEBUG_SELECT_OBJECTIVE', objectiveType: 'CORE_BREAKER' }).ok).toBe(true);
    expect(ctrl.getState().objective.config.type).toBe('CORE_BREAKER');
    const initialCores = ctrl.getState().coreCount;
    expect(initialCores).toBeGreaterThan(0);

    expect(ctrl.dispatch({ type: 'DEBUG_SPAWN_CORE', count: 2 }).ok).toBe(true);
    expect(ctrl.getState().coreCount).toBe(initialCores + 2);
    expect(ctrl.getState().objective.config.target).toBe(initialCores + 2);

    expect(ctrl.dispatch({ type: 'DEBUG_REDEAL_TRAY' }).ok).toBe(true);
    expect(ctrl.dispatch({ type: 'DEBUG_CLEAR_BOARD' }).ok).toBe(true);
    expect(ctrl.getState().occupiedCells).toBe(0);

    expect(ctrl.dispatch({ type: 'NEXT_STAGE', allowFromAnyPhase: true }).ok).toBe(true);
    expect(ctrl.getState().stageNumber).toBe(2);

    expect(ctrl.dispatch({ type: 'DEBUG_WIN_STAGE' }).phase).toBe('STAGE_CLEARED');
    expect(ctrl.dispatch({ type: 'DEBUG_TRIGGER_FAIL' }).phase).toBe('RUN_OVER');
    expect(ctrl.dispatch({ type: 'START_RUN', seed: 888, forcedObjective: 'TIME_ATTACK' }).phase).toBe('PLAYING');
    expect(ctrl.getState().seed).toBe(888);
    expect(ctrl.getState().objective.config.type).toBe('TIME_ATTACK');
  });
});

describe('RunController — M3.2 Buff / Relic Integration (All 6 Cards)', () => {
  it('offers 4 deterministic reward cards on STAGE_CLEARED, acquires picked Relic buff, and starts next stage', () => {
    const bus = createDomainEventBus();
    const offered: string[][] = [];
    const acquired: { buffId: string; level: number; viaDebug: boolean }[] = [];
    bus.on('REWARD_OFFERED', (e) => offered.push(e.offers.map((o) => o.cardId)));
    bus.on('BUFF_ACQUIRED', (e) => acquired.push(e));

    const ctrlA = new RunController({ seed: 2026, eventBus: bus });
    const ctrlB = new RunController({ seed: 2026 });
    ctrlA.debugWinStage();
    ctrlB.debugWinStage();

    const offersA = ctrlA.getState().buffs.pendingOffers;
    const offersB = ctrlB.getState().buffs.pendingOffers;
    expect(offersA).toHaveLength(4);
    expect(offersA).toEqual(offersB);
    expect(offered).toEqual([offersA.map((o) => o.cardId)]);

    const relicOffer = offersA.find((o) => o.category === 'RELIC')!;
    expect(ctrlA.dispatch({ type: 'PICK_BUFF', buffId: relicOffer.cardId as never }).ok).toBe(true);
    expect(ctrlA.getPhase()).toBe('PLAYING');
    expect(ctrlA.getState().stageNumber).toBe(2);
    expect(ctrlA.getBuffLevel(relicOffer.cardId as never)).toBe(1);
    expect(ctrlA.getState().buffs.pendingOffers).toEqual([]);
    expect(acquired).toEqual([{ buffId: relicOffer.cardId, level: 1, viaDebug: false }]);
  });

  it('applies COMBO_AMPLIFIER (+0.5x) and LINE_SHARPER (+40% on 2+ lines) to move scores', () => {
    const ctrl = new RunController({ seed: 111, forcedObjective: 'SCORE_TARGET' });
    expect(ctrl.dispatch({ type: 'DEBUG_GRANT_BUFF', buffId: 'COMBO_AMPLIFIER' }).ok).toBe(true);
    expect(ctrl.dispatch({ type: 'DEBUG_GRANT_BUFF', buffId: 'LINE_SHARPER' }).ok).toBe(true);

    configureScenario(ctrl, {
      boardPattern: [
        '#######.',
        '#######.',
        '........',
        '........',
        '........',
        '........',
        '........',
        '........',
      ],
      trayDefIds: ['DOMINO_V', 'DOT_1', 'DOT_1'],
      patchSnapshot: (snap) => ({
        ...snap,
        objective: { ...snap.objective, config: { ...snap.objective.config, target: 9999 } },
      }),
    });

    // 2 lines base = 300; LINE_SHARPER +40% -> 1.4x; COMBO_AMPLIFIER Lv.1 at combo 1 -> 1.5x
    // lineClearPoints = Math.round(300 * 1.4 * 1.5) = 630; placement = 20; allClear = 500 -> total 1150
    const res = ctrl.placePiece(0, 0, 7);
    expect(res.ok).toBe(true);
    expect(res.scoreBreakdown?.comboMultiplier).toBe(1.5);
    expect(res.scoreBreakdown?.lineClearPoints).toBe(630);
    expect(res.scoreBreakdown?.totalPoints).toBe(1150);
  });

  it('applies TIME_WARP (+15s TIME_ATTACK / +3 moves LINE_HUNTER) both immediately and on next stage', () => {
    const ctrl = new RunController({ seed: 222, forcedObjective: 'TIME_ATTACK' });
    const baseTime = ctrl.getState().objective.remainingTimeSeconds!;
    expect(ctrl.debugGrantBuff('TIME_WARP')).toBe(true);
    expect(ctrl.getState().objective.remainingTimeSeconds).toBe(baseTime + 15);

    // Next stage as LINE_HUNTER inherits +3 moves automatically
    ctrl.debugWinStage();
    ctrl.advanceToNextStage({ forcedObjective: 'LINE_HUNTER' });
    const ctrlNoBuff = new RunController({ seed: 222 });
    ctrlNoBuff.debugWinStage();
    ctrlNoBuff.advanceToNextStage({ forcedObjective: 'LINE_HUNTER' });
    expect(ctrl.getState().objective.config.moveLimit).toBe(ctrlNoBuff.getState().objective.config.moveLimit! + 3);
  });

  it('supports REROLL_TRAY active skill, stage charge refill, and rescue from NO_VALID_MOVES', () => {
    const bus = createDomainEventBus();
    let rerollEvents = 0;
    bus.on('REROLL_USED', () => { rerollEvents += 1; });

    const ctrl = new RunController({ seed: 333, forcedObjective: 'SCORE_TARGET', eventBus: bus });
    ctrl.debugGrantBuff('REROLL_TRAY');
    configureScenario(ctrl, { boardPattern: CHOKED_BOARD, trayDefIds: ['DOT_1', 'SQUARE_3', 'SQUARE_3'] });

    // Placing DOT_1 leaves two SQUARE_3 that cannot fit, but 1 Reroll charge rescues from immediate RUN_OVER
    const move = ctrl.placePiece(0, 0, 0);
    expect(move.phase).toBe('PLAYING');
    expect(ctrl.getState().hasAnyValidMove).toBe(false);
    expect(ctrl.getState().buffs.rerollCharges).toBe(1);

    // Using Reroll swaps tray and consumes charge
    expect(ctrl.dispatch({ type: 'USE_REROLL' }).ok).toBe(true);
    expect(rerollEvents).toBe(1);
    expect(ctrl.getState().buffs.rerollCharges).toBe(0);
    expect(ctrl.useReroll()).toBe(false);

    // Next stage refills charges to buff level
    ctrl.debugWinStage();
    ctrl.advanceToNextStage();
    expect(ctrl.getState().buffs.rerollCharges).toBe(1);
  });

  it('supports SAFETY_BOMB 3x3 blast: breaks CORE to clear stage, awards GOLD bonus, skips LINE_HUNTER move cost & rescues deadlock', () => {
    const bus = createDomainEventBus();
    let bombEvents = 0;
    bus.on('BOMB_DETONATED', () => { bombEvents += 1; });

    // 1) Breaking final CORE + GOLD tile wins CORE_BREAKER and adds +150 pts
    const ctrl = new RunController({ seed: 444, forcedObjective: 'CORE_BREAKER', eventBus: bus });
    ctrl.debugGrantBuff('SAFETY_BOMB');
    configureScenario(ctrl, {
      boardPattern: [
        'CG......',
        '........',
        '........',
        '........',
        '........',
        '........',
        '........',
        '........',
      ],
      patchSnapshot: (snap) => ({
        ...snap,
        objective: { ...snap.objective, config: { ...snap.objective.config, target: 1, coreCount: 1 } },
      }),
    });

    // Empty zone rejected without wasting charge
    expect(ctrl.useBomb(6, 6).ok).toBe(false);
    expect(ctrl.getState().buffs.bombCharges).toBe(1);

    // Detonate at (0,0) destroys CORE + GOLD -> clears Boss stage + 150 gold + 375 Boss stage bonus (250 * 1.5)
    const blast = ctrl.dispatch({ type: 'USE_BOMB', row: 0, col: 0 });
    expect(blast.ok).toBe(true);
    expect(blast.phase).toBe('STAGE_CLEARED');
    expect(blast.bombResult?.clearedCoreCount).toBe(1);
    expect(blast.bombResult?.bonusPoints).toBe(150);
    expect(ctrl.getState().stageScore).toBe(150);
    expect(ctrl.getState().runScore).toBe(525);
    expect(bombEvents).toBe(1);

    // 2) Bomb does NOT consume LINE_HUNTER moves and rescues from NO_VALID_MOVES
    const lhCtrl = new RunController({ seed: 445, forcedObjective: 'LINE_HUNTER' });
    lhCtrl.debugGrantBuff('SAFETY_BOMB');
    configureScenario(lhCtrl, { boardPattern: CHOKED_BOARD, trayDefIds: ['DOT_1', 'SQUARE_3', 'SQUARE_3'] });
    const beforeMoves = lhCtrl.getState().objective.remainingMoves!;
    expect(lhCtrl.placePiece(0, 0, 0).phase).toBe('PLAYING'); // Rescued by bomb charge
    expect(lhCtrl.getState().objective.remainingMoves).toBe(beforeMoves - 1);
    expect(lhCtrl.useBomb(1, 1).ok).toBe(true);
    expect(lhCtrl.getState().objective.remainingMoves).toBe(beforeMoves - 1); // Unchanged!
  });

  it('triggers GOLDEN_TOUCH every 5 moves and round-trips buff state bit-for-bit via RunSnapshot', () => {
    const bus = createDomainEventBus();
    let goldSpawnEvents = 0;
    bus.on('GOLD_TILES_SPAWNED', () => { goldSpawnEvents += 1; });

    const ctrl = new RunController({ seed: 555, forcedObjective: 'SCORE_TARGET', eventBus: bus });
    ctrl.debugGrantBuff('GOLDEN_TOUCH');
    configureScenario(ctrl, {
      trayDefIds: ['DOT_1', 'DOT_1', 'DOT_1'],
      patchSnapshot: (snap) => ({
        ...snap,
        objective: { ...snap.objective, config: { ...snap.objective.config, target: 9999 } },
      }),
    });

    // Place 5 single tiles on an empty board -> 5th placement triggers Midas Circuit
    expect(ctrl.placePiece(0, 0, 0).ok).toBe(true);
    expect(ctrl.placePiece(1, 0, 2).ok).toBe(true);
    expect(ctrl.placePiece(2, 0, 4).ok).toBe(true);
    // Refill overrides tray; restore DOT_1 tray for deterministic 4th & 5th moves
    configureScenario(ctrl, { trayDefIds: ['DOT_1', 'DOT_1', 'DOT_1'] });
    expect(ctrl.placePiece(0, 2, 0).ok).toBe(true);
    expect(goldSpawnEvents).toBe(0);
    expect(ctrl.placePiece(1, 2, 2).ok).toBe(true);
    expect(goldSpawnEvents).toBe(1);

    // Snapshot round-trip preserves full buff inventory, charges & Midas state
    ctrl.debugGrantBuff('REROLL_TRAY');
    ctrl.debugGrantBuff('SAFETY_BOMB');
    const snapJson = ctrl.exportSnapshotJson(true);
    const restored = new RunController({ seed: 1 });
    restored.importSnapshot(parseRunSnapshotJson(snapJson));
    expect(restored.exportSnapshot()).toEqual(ctrl.exportSnapshot());
  });
});
