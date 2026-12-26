import { describe, expect, it } from 'vitest';
import { Board } from '../src/core/board';
import {
  ALL_BUFF_IDS,
  BUFF_DEFINITIONS,
  BuffManager,
  COMBO_AMPLIFIER_STEP,
  LINE_SHARPER_STEP,
  MAX_BUFF_LEVEL,
  MAX_BUFF_SLOTS,
  MIDAS_MOVE_INTERVAL,
  TIME_WARP_EXTRA_MOVES,
  TIME_WARP_EXTRA_SECONDS,
  detonateBoardArea,
  getBombFootprint,
  getBuffDefinition,
  gildRandomBoardCells,
  isBuffId,
} from '../src/core/buffs';
import { parseBuffSnapshot } from '../src/core/runSnapshot';
import { createRng } from '../src/core/rng';
import { CELL_CORE, CELL_EMPTY, CELL_GOLD } from '../src/shared/types';

describe('Buff catalog & validation', () => {
  it('defines all 8 Balatro Relic buffs with valid metadata and type guards', () => {
    expect(ALL_BUFF_IDS).toHaveLength(8);
    for (const id of ALL_BUFF_IDS) {
      expect(isBuffId(id)).toBe(true);
      const def = getBuffDefinition(id);
      expect(def).toEqual(BUFF_DEFINITIONS[id]);
      expect(def.name.length).toBeGreaterThan(2);
      expect(def.shortTag).toHaveLength(3);
      expect(def.accentHex).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(isBuffId('UNKNOWN_BUFF')).toBe(false);
    expect(isBuffId(42)).toBe(false);
  });

  it('parses valid buff snapshots and rejects malformed ones', () => {
    expect(parseBuffSnapshot(undefined).stacks).toEqual([]);
    const parsed = parseBuffSnapshot({
      stacks: [{ id: 'COMBO_AMPLIFIER', level: 2 }, { id: 'SAFETY_BOMB', level: 1 }],
      rerollCharges: 0,
      bombCharges: 1,
      midasMoveCounter: 3,
      pendingChoices: ['TIME_WARP', 'LINE_SHARPER'],
    });
    expect(parsed.stacks).toHaveLength(2);
    expect(parsed.bombCharges).toBe(1);
    expect(parsed.pendingChoices).toEqual(['TIME_WARP', 'LINE_SHARPER']);

    expect(() => parseBuffSnapshot({ stacks: [{ id: 'BAD', level: 1 }] })).toThrow(/Invalid buff stack/i);
    expect(() => parseBuffSnapshot({ stacks: [{ id: 'TIME_WARP', level: 99 }] })).toThrow(/Invalid or duplicate/i);
    expect(() => parseBuffSnapshot({ stacks: [], rerollCharges: -1 })).toThrow(/rerollCharges/i);
  });
});

describe('BuffManager — Stacking, Slot Cap, Modifiers & Deterministic Drafting', () => {
  it('stacks buff levels up to MAX_BUFF_LEVEL and computes exact scoring & objective modifiers', () => {
    const mgr = new BuffManager();

    for (let lvl = 1; lvl <= MAX_BUFF_LEVEL; lvl += 1) {
      const res = mgr.grantBuff('COMBO_AMPLIFIER');
      expect(res).toEqual({ granted: true, level: lvl });
    }
    expect(mgr.grantBuff('COMBO_AMPLIFIER')).toEqual({ granted: false, level: MAX_BUFF_LEVEL });

    mgr.grantBuff('LINE_SHARPER');
    mgr.grantBuff('LINE_SHARPER');
    mgr.grantBuff('TIME_WARP');
    mgr.grantBuff('TIME_WARP');
    mgr.grantBuff('TIME_WARP');

    expect(mgr.getScoringModifiers()).toEqual({
      comboMultiplierBonus: MAX_BUFF_LEVEL * COMBO_AMPLIFIER_STEP,
      multiLineBonusRate: 2 * LINE_SHARPER_STEP,
    });
    expect(mgr.getObjectiveModifiers()).toEqual({
      extraTimeSeconds: 3 * TIME_WARP_EXTRA_SECONDS,
      extraMoves: 3 * TIME_WARP_EXTRA_MOVES,
    });
  });

  it('enforces MAX_BUFF_SLOTS in normal runs and allows bypassSlotCap for Debug Cheat', () => {
    const mgr = new BuffManager();
    for (let i = 0; i < MAX_BUFF_SLOTS; i += 1) {
      expect(mgr.grantBuff(ALL_BUFF_IDS[i]!).granted).toBe(true);
    }
    const sixth = ALL_BUFF_IDS[MAX_BUFF_SLOTS]!;
    expect(mgr.grantBuff(sixth)).toEqual({ granted: false, level: 0 });
    expect(mgr.getOwnedCount()).toBe(MAX_BUFF_SLOTS);

    // Existing buff can still level up when at 5-slot cap
    expect(mgr.grantBuff(ALL_BUFF_IDS[0]!)).toEqual({ granted: true, level: 2 });

    // Debug bypass allows granting the 6th distinct buff
    expect(mgr.grantBuff(sixth, { bypassSlotCap: true })).toEqual({ granted: true, level: 1 });
    expect(mgr.getOwnedCount()).toBe(6);
  });

  it('rolls 3 distinct deterministic choices by Rng and restricts to owned upgrades once 5 slots are filled', () => {
    const mgrA = new BuffManager();
    const mgrB = new BuffManager();
    const choicesA = mgrA.rollChoices(createRng(12345), 3);
    const choicesB = mgrB.rollChoices(createRng(12345), 3);
    expect(choicesA).toEqual(choicesB);
    expect(choicesA).toHaveLength(3);
    expect(new Set(choicesA).size).toBe(3);

    // Fill 5 slots (leave GOLDEN_TOUCH unowned)
    const owned = ALL_BUFF_IDS.slice(0, MAX_BUFF_SLOTS);
    const fullMgr = new BuffManager();
    for (const id of owned) fullMgr.grantBuff(id);

    const rng = createRng(999);
    for (let round = 0; round < 10; round += 1) {
      const rolled = fullMgr.rollChoices(rng, 3);
      expect(rolled).toHaveLength(3);
      for (const id of rolled) expect(owned).toContain(id);
    }

    // Max out all 5 owned buffs -> no more choices
    for (const id of owned) {
      for (let i = 1; i < MAX_BUFF_LEVEL; i += 1) fullMgr.grantBuff(id);
    }
    expect(fullMgr.rollChoices(rng, 3)).toEqual([]);
  });

  it('tracks per-stage Reroll & Bomb charges, immediate debug charges, and Midas 5-move interval', () => {
    const mgr = new BuffManager();
    expect(mgr.hasRescueCharge()).toBe(false);

    mgr.grantBuff('REROLL_TRAY', { grantImmediateCharge: true });
    mgr.grantBuff('SAFETY_BOMB', { grantImmediateCharge: true });
    expect(mgr.getRerollCharges()).toBe(1);
    expect(mgr.getBombCharges()).toBe(1);
    expect(mgr.hasRescueCharge()).toBe(true);
    expect(mgr.consumeReroll()).toBe(true);
    expect(mgr.consumeReroll()).toBe(false);
    expect(mgr.consumeBomb()).toBe(true);
    expect(mgr.hasRescueCharge()).toBe(false);

    // Level up both and reset for new stage -> charges match levels
    mgr.grantBuff('REROLL_TRAY');
    mgr.grantBuff('SAFETY_BOMB');
    mgr.resetStageCharges();
    expect(mgr.getRerollCharges()).toBe(2);
    expect(mgr.getBombCharges()).toBe(2);

    // Midas Circuit triggers every 5 moves and gilds `level` normal cells
    mgr.grantBuff('GOLDEN_TOUCH');
    mgr.grantBuff('GOLDEN_TOUCH'); // Lv.2 -> 2 cells every 5 moves
    const board = Board.fromPattern([
      '123456..',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
    ]);
    const rng = createRng(77);
    for (let m = 1; m < MIDAS_MOVE_INTERVAL; m += 1) {
      expect(mgr.tickMidasAfterPlacement(board, rng)).toEqual([]);
    }
    const gilded = mgr.tickMidasAfterPlacement(board, rng);
    expect(gilded).toHaveLength(2);
    for (const c of gilded) expect(board.getCell(c.row, c.col)).toBe(CELL_GOLD);
    expect(mgr.getMidasMoveCounter()).toBe(0);
  });
});

describe('Board Buff Helpers — 3x3 Nova Blast & Midas Gilding', () => {
  it('computes clamped footprints for center (9), edge (6), corner (4), and out-of-bounds (0)', () => {
    expect(getBombFootprint(3, 3)).toHaveLength(9);
    expect(getBombFootprint(0, 3)).toHaveLength(6);
    expect(getBombFootprint(0, 0)).toHaveLength(4);
    expect(getBombFootprint(7, 7)).toHaveLength(4);
    expect(getBombFootprint(-1, 0)).toHaveLength(0);
    expect(getBombFootprint(8, 2)).toHaveLength(0);
  });

  it('detonates 3x3 area, counts CORE & GOLD tiles with +150 bonus, and rejects empty zones', () => {
    const board = Board.fromPattern([
      '1C2.....',
      '3G4.....',
      '561.....',
      '........',
      '........',
      '........',
      '........',
      '........',
    ]);

    // Empty zone rejected without mutating board
    const miss = detonateBoardArea(board, 6, 6);
    expect(miss.detonated).toBe(false);
    expect(miss.destroyedCells).toHaveLength(0);
    expect(board.getOccupiedCount()).toBe(9);

    // Direct 3x3 hit at (1, 1) wipes all 9 tiles (1 CORE + 1 GOLD + 7 normal) -> All Clear
    const hit = detonateBoardArea(board, 1, 1);
    expect(hit.detonated).toBe(true);
    expect(hit.destroyedCells).toHaveLength(9);
    expect(hit.clearedCoreCount).toBe(1);
    expect(hit.clearedGoldCount).toBe(1);
    expect(hit.bonusPoints).toBe(150);
    expect(hit.remainingCoreCount).toBe(0);
    expect(hit.isAllClear).toBe(true);
    expect(board.getCell(0, 1)).toBe(CELL_EMPTY);
  });

  it('gildRandomBoardCells only converts normal color tiles (1..6) and never overwrites CORE or GOLD', () => {
    const board = Board.fromPattern([
      'CG12....',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
    ]);
    const gildedA = gildRandomBoardCells(board.clone(), 5, createRng(42));
    const gildedB = gildRandomBoardCells(board, 5, createRng(42));
    expect(gildedA).toEqual(gildedB);
    expect(gildedB).toHaveLength(2); // Only the 2 normal cells (0,2) and (0,3)
    expect(board.getCell(0, 0)).toBe(CELL_CORE);
    expect(board.getCell(0, 1)).toBe(CELL_GOLD);
    expect(board.getCell(0, 2)).toBe(CELL_GOLD);
    expect(board.getCell(0, 3)).toBe(CELL_GOLD);
  });
});
