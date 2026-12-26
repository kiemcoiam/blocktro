import { describe, expect, it } from 'vitest';
import { Board } from '../src/core/board';
import {
  ALL_BUFF_IDS,
  ALL_MYSTERY_CARD_IDS,
  ALL_MYSTERY_OUTCOMES,
  ALL_PACT_IDS,
  ALL_STAGE_BOOST_IDS,
  BuffManager,
  MAX_BUFF_LEVEL,
  MAX_BUFF_SLOTS,
  getRewardCardCategory,
  getRewardCardMeta,
  isBuffId,
  isMysteryCardId,
  isPactId,
  isRewardCardId,
  isStageBoostId,
} from '../src/core/buffs';
import { getStageSpawnerConfig } from '../src/core/difficulty';
import { ALL_OBJECTIVE_TYPES } from '../src/core/objectives';
import { getPieceById } from '../src/core/pieces';
import { findDensestBombCenter, rollRewardOffers } from '../src/core/rewardEngine';
import { createRng } from '../src/core/rng';
import { RunController, parseRunSnapshotJson } from '../src/core/runController';
import { spawnSmartTray } from '../src/core/spawner';
import { createDomainEventBus } from '../src/shared/eventBus';
import {
  SUPPORTED_LANGUAGES,
  formatMysteryRevealText,
  formatRewardAcquiredHint,
  getObjectiveRuleText,
  getPactText,
  getRewardCategoryLabel,
  getStageBoostText,
  getMysteryText,
} from '../src/shared/i18n';
import { CELL_GOLD, type MysteryOutcomeKind, type PieceInstance, type RewardCategory } from '../src/shared/types';
import { buildStageIntroModel, canInteractWithBoard, shouldTickStageTimer } from '../src/ui/hudModel';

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

function patchRun(
  ctrl: RunController,
  overrides: {
    boardPattern?: readonly string[];
    trayDefIds?: readonly (string | null)[];
    target?: number;
  },
): void {
  let snap = ctrl.exportSnapshot();
  if (overrides.boardPattern) {
    snap = { ...snap, boardCells: Board.fromPattern(overrides.boardPattern).toArray() };
  }
  if (overrides.trayDefIds) {
    const tray: (PieceInstance | null)[] = overrides.trayDefIds.map((defId, idx) =>
      defId ? { instanceId: 500 + idx, defId, colorId: ((idx % 6) + 1) as PieceInstance['colorId'] } : null,
    );
    snap = { ...snap, tray };
  }
  if (overrides.target !== undefined) {
    snap = { ...snap, objective: { ...snap.objective, config: { ...snap.objective.config, target: overrides.target } } };
  }
  ctrl.importSnapshot(snap);
}

describe('M4.6 Reward Catalog, 4-Card 2x2 Rolling & Bilingual EN/VI Completeness', () => {
  it('defines 8 Relics, 4 Next-Stage Boosts, 2 Mystery cards, 4 Pacts & complete EN/VI strings + 10 objective rules', () => {
    expect(ALL_BUFF_IDS).toHaveLength(8);
    expect(ALL_STAGE_BOOST_IDS).toHaveLength(4);
    expect(ALL_MYSTERY_CARD_IDS).toHaveLength(2);
    expect(ALL_PACT_IDS).toHaveLength(4);

    const allCards = [...ALL_BUFF_IDS, ...ALL_STAGE_BOOST_IDS, ...ALL_MYSTERY_CARD_IDS, ...ALL_PACT_IDS];
    for (const id of allCards) {
      expect(isRewardCardId(id)).toBe(true);
      const meta = getRewardCardMeta(id);
      expect(meta.category).toBe(getRewardCardCategory(id));
      expect(meta.accentHex).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(isBuffId('AEGIS_SHIELD')).toBe(true);
    expect(isBuffId('POCKET_MAGNET')).toBe(true);
    expect(isStageBoostId('BOOST_GOAL_CUT')).toBe(true);
    expect(isMysteryCardId('MYSTERY_CACHE')).toBe(true);
    expect(isPactId('PACT_GLASS_CANNON')).toBe(true);

    const categories: readonly RewardCategory[] = ['RELIC', 'STAGE_BOOST', 'MYSTERY', 'PACT'];
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const cat of categories) expect(getRewardCategoryLabel(cat, lang).length).toBeGreaterThan(0);
      for (const b of ALL_STAGE_BOOST_IDS) {
        const t = getStageBoostText(b, lang);
        expect(t.name.length).toBeGreaterThan(0);
        expect(t.description.length).toBeGreaterThan(0);
      }
      for (const m of ALL_MYSTERY_CARD_IDS) {
        const t = getMysteryText(m, lang);
        expect(t.name.length).toBeGreaterThan(0);
        expect(t.description.length).toBeGreaterThan(0);
      }
      for (const p of ALL_PACT_IDS) {
        const t = getPactText(p, lang);
        expect(t.name.length).toBeGreaterThan(0);
        expect(t.proText.length).toBeGreaterThan(0);
        expect(t.conText.length).toBeGreaterThan(0);
      }
      for (const obj of ALL_OBJECTIVE_TYPES) {
        expect(getObjectiveRuleText(obj, lang).length).toBeGreaterThan(10);
      }
    }
  });

  it('always rolls 4 deterministic cards across [RELIC, STAGE_BOOST, MYSTERY, PACT] with fallback when Relics maxed', () => {
    const offersA = rollRewardOffers(createRng(4242), ALL_BUFF_IDS);
    const offersB = rollRewardOffers(createRng(4242), ALL_BUFF_IDS);
    expect(offersA).toEqual(offersB);
    expect(offersA).toHaveLength(4);
    expect(offersA.map((o) => o.category)).toEqual(['RELIC', 'STAGE_BOOST', 'MYSTERY', 'PACT']);
    expect(new Set(offersA.map((o) => o.cardId)).size).toBe(4);

    // Max out all 5 Relic slots -> slot 0 falls back cleanly to a 2nd distinct Next-Stage Boost
    const mgr = new BuffManager();
    for (let i = 0; i < MAX_BUFF_SLOTS; i += 1) {
      for (let lvl = 0; lvl < MAX_BUFF_LEVEL; lvl += 1) mgr.grantBuff(ALL_BUFF_IDS[i]!);
    }
    const maxedOffers = mgr.rollOffers(createRng(909));
    expect(maxedOffers).toHaveLength(4);
    expect(new Set(maxedOffers.map((o) => o.cardId)).size).toBe(4);
    expect(maxedOffers[0]!.category).toBe('STAGE_BOOST');
    expect(maxedOffers[1]!.category).toBe('STAGE_BOOST');
    expect(maxedOffers[2]!.category).toBe('MYSTERY');
    expect(maxedOffers[3]!.category).toBe('PACT');
  });
});

describe('M4.6 New Relics — AEGIS_SHIELD & POCKET_MAGNET', () => {
  it('AEGIS_SHIELD auto-saves a NO_VALID_MOVES deadlock by blasting the densest 3x3 cluster & dealing a fresh tray', () => {
    const bus = createDomainEventBus();
    let shieldEvents = 0;
    bus.on('SHIELD_TRIGGERED', () => { shieldEvents += 1; });

    const ctrl = new RunController({ seed: 707, forcedObjective: 'SCORE_TARGET', eventBus: bus });
    ctrl.debugGrantReward('AEGIS_SHIELD');
    expect(ctrl.getState().buffs.shieldCharges).toBe(1);

    patchRun(ctrl, { boardPattern: CHOKED_BOARD, trayDefIds: ['DOT_1', 'SQUARE_3', 'SQUARE_3'], target: 9999 });
    const occupiedBefore = ctrl.getState().occupiedCells;
    const res = ctrl.placePiece(0, 0, 0);

    expect(res.ok).toBe(true);
    expect(res.phase).toBe('PLAYING');
    expect(shieldEvents).toBe(1);
    expect(ctrl.getState().buffs.shieldCharges).toBe(0);
    expect(ctrl.getState().occupiedCells).toBeLessThan(occupiedBefore);
    expect(ctrl.hasAnyValidMove()).toBe(true);

    // Deterministic densest center picks CORE cluster over sparse area
    const coreBoard = Board.fromPattern([
      '........',
      '........',
      '.....C#.',
      '.....#C.',
      '........',
      '.#......',
      '........',
      '........',
    ]);
    const center = findDensestBombCenter(coreBoard);
    expect(center.row).toBeGreaterThanOrEqual(2);
    expect(center.row).toBeLessThanOrEqual(3);
    expect(center.col).toBeGreaterThanOrEqual(5);
    expect(center.col).toBeLessThanOrEqual(6);
  });

  it('POCKET_MAGNET noticeably boosts compact (1-3 cell) piece spawn share deterministically', () => {
    const board = new Board();
    const countCompact = (level: number): number => {
      const rng = createRng(1337);
      const cfg = getStageSpawnerConfig(1, 'NORMAL', level > 0 ? { smallPieceWeightMultiplier: 1 + level * 0.35 } : undefined);
      let compact = 0;
      for (let i = 0; i < 150; i += 1) {
        const tray = spawnSmartTray(board, rng, i * 3 + 1, cfg);
        for (const p of tray) if (getPieceById(p.defId).cellCount <= 3) compact += 1;
      }
      return compact;
    };

    const baseCompact = countCompact(0);
    const boostedCompact = countCompact(3);
    expect(boostedCompact).toBeGreaterThan(baseCompact + 30);
  });
});

describe('M4.6 Next-Stage Boosts, Mystery ? & Cursed Pacts (+PRO / -CON)', () => {
  it('applies all 4 Next-Stage Boosts directly to the next stage and expires them afterward', () => {
    // 1) BOOST_GOAL_CUT: -20% objective target
    const baseCtrl = new RunController({ seed: 1001 });
    baseCtrl.debugWinStage();
    baseCtrl.advanceToNextStage({ forcedObjective: 'SCORE_TARGET' });
    const baseTarget = baseCtrl.getState().objective.config.target;

    const cutCtrl = new RunController({ seed: 1001 });
    cutCtrl.debugWinStage();
    cutCtrl.debugGrantReward('BOOST_GOAL_CUT');
    cutCtrl.advanceToNextStage({ forcedObjective: 'SCORE_TARGET' });
    expect(cutCtrl.getState().objective.config.target).toBeLessThan(baseTarget);
    expect(cutCtrl.getState().buffs.activeStageBoosts).toEqual(['BOOST_GOAL_CUT']);

    // Expires on Stage 3
    cutCtrl.debugWinStage();
    cutCtrl.advanceToNextStage({ forcedObjective: 'SCORE_TARGET' });
    expect(cutCtrl.getState().buffs.activeStageBoosts).toEqual([]);

    // 2) BOOST_GOLD_RUSH: seeds 4 Gold tiles & +100 bonus per Gold tile (250 total)
    const goldCtrl = new RunController({ seed: 1002 });
    goldCtrl.debugWinStage();
    goldCtrl.debugGrantReward('BOOST_GOLD_RUSH');
    goldCtrl.advanceToNextStage({ forcedObjective: 'SCORE_TARGET' });
    const goldCount = goldCtrl.getBoard().toArray().filter((c) => c === CELL_GOLD).length;
    expect(goldCount).toBe(4);
    goldCtrl.debugGrantReward('SAFETY_BOMB');
    const goldIdx = goldCtrl.getBoard().toArray().indexOf(CELL_GOLD);
    const blast = goldCtrl.useBomb(Math.floor(goldIdx / 8), goldIdx % 8);
    expect(blast.ok).toBe(true);
    expect(blast.bombResult!.bonusPoints).toBe(blast.bombResult!.clearedGoldCount * 250);

    // 3) BOOST_TACTICAL_KIT: +2 Reroll & +1 Bomb even with 0 permanent Relics
    const kitCtrl = new RunController({ seed: 1003 });
    kitCtrl.debugWinStage();
    kitCtrl.debugGrantReward('BOOST_TACTICAL_KIT');
    kitCtrl.advanceToNextStage({ forcedObjective: 'SCORE_TARGET' });
    expect(kitCtrl.getState().buffs.stacks).toEqual([]);
    expect(kitCtrl.getState().buffs.rerollCharges).toBe(2);
    expect(kitCtrl.getState().buffs.bombCharges).toBe(1);
    expect(kitCtrl.useReroll()).toBe(true);
    expect(kitCtrl.getState().buffs.rerollCharges).toBe(1);

    // 4) BOOST_CLEAR_PATH: 0 obstacles on Stage 4 HARD + +1 Reroll + x1.25 move points
    const sweepCtrl = new RunController({ seed: 1004, difficulty: 'HARD' });
    for (let s = 1; s < 3; s += 1) { sweepCtrl.debugWinStage(); sweepCtrl.advanceToNextStage(); }
    sweepCtrl.debugWinStage();
    sweepCtrl.debugGrantReward('BOOST_CLEAR_PATH');
    sweepCtrl.advanceToNextStage({ forcedObjective: 'SCORE_TARGET' });
    expect(sweepCtrl.getState().occupiedCells).toBe(0);
    expect(sweepCtrl.getState().buffs.rerollCharges).toBe(1);
    patchRun(sweepCtrl, { trayDefIds: ['DOT_1', 'DOT_1', 'DOT_1'], target: 9999 });
    const move = sweepCtrl.placePiece(0, 0, 0);
    expect(move.scoreBreakdown?.totalPoints).toBe(13); // Math.round(10 * 1.25)
  });

  it('resolves both Mystery ? cards deterministically across seeds with full EN/VI reveal text', () => {
    const seenOutcomes = new Set<MysteryOutcomeKind>();

    for (let seed = 1; seed <= 60; seed += 1) {
      const ctrlA = new RunController({ seed });
      const ctrlB = new RunController({ seed });
      ctrlA.debugWinStage();
      ctrlB.debugWinStage();
      const mysteryA = ctrlA.getState().buffs.pendingOffers.find((o) => o.category === 'MYSTERY')!;
      const mysteryB = ctrlB.getState().buffs.pendingOffers.find((o) => o.category === 'MYSTERY')!;
      expect(mysteryA).toEqual(mysteryB);

      expect(ctrlA.dispatch({ type: 'PICK_REWARD', cardId: mysteryA.cardId }).ok).toBe(true);
      expect(ctrlB.dispatch({ type: 'PICK_REWARD', cardId: mysteryB.cardId }).ok).toBe(true);
      const sumA = ctrlA.getState().buffs.lastRewardSummary!;
      const sumB = ctrlB.getState().buffs.lastRewardSummary!;
      expect(sumA).toEqual(sumB);
      expect(sumA.mysteryOutcome).not.toBeNull();
      seenOutcomes.add(sumA.mysteryOutcome!);

      for (const lang of SUPPORTED_LANGUAGES) {
        const reveal = formatMysteryRevealText(sumA, lang);
        expect(reveal).not.toBeNull();
        expect(reveal!.length).toBeGreaterThan(8);
        expect(formatRewardAcquiredHint(sumA, lang)).toBe(reveal);
      }
    }

    for (const outcome of ALL_MYSTERY_OUTCOMES) expect(seenOutcomes.has(outcome)).toBe(true);
  });

  it('enforces both +PRO and -CON effects for all 4 Cursed Pacts', () => {
    // 1) PACT_GLASS_CANNON: +4 starting obstacles (-CON), x1.6 points & x1.5 stage bonus (+PRO)
    const gcCtrl = new RunController({ seed: 2001 });
    gcCtrl.debugWinStage();
    gcCtrl.debugGrantReward('PACT_GLASS_CANNON');
    gcCtrl.advanceToNextStage({ forcedObjective: 'SCORE_TARGET' });
    expect(gcCtrl.getState().occupiedCells).toBe(4);
    patchRun(gcCtrl, { boardPattern: Array(8).fill('........'), trayDefIds: ['DOT_1', 'DOT_1', 'DOT_1'], target: 9999 });
    expect(gcCtrl.placePiece(0, 0, 0).scoreBreakdown?.totalPoints).toBe(16); // 10 * 1.6
    gcCtrl.debugWinStage();
    expect(gcCtrl.getState().lastStageBonus).toBe(Math.round(2 * 250 * 1.5));

    // 2) PACT_TITAN_FORGE: +1.5x Combo step & +2 Bombs (+PRO)
    const tfCtrl = new RunController({ seed: 2002 });
    tfCtrl.debugWinStage();
    tfCtrl.debugGrantReward('PACT_TITAN_FORGE');
    tfCtrl.advanceToNextStage({ forcedObjective: 'SCORE_TARGET' });
    expect(tfCtrl.getState().buffs.bombCharges).toBe(2);
    patchRun(tfCtrl, {
      boardPattern: ['#######.', '........', '........', '........', '........', '........', '........', '........'],
      trayDefIds: ['DOT_1', 'DOT_1', 'DOT_1'],
      target: 9999,
    });
    expect(tfCtrl.placePiece(0, 0, 7).scoreBreakdown?.comboMultiplier).toBe(2.5); // 1.0 + 1.5

    // 3) PACT_ALL_OR_NOTHING: +450 instant pts & +75% multi-line (+PRO), 0 combo grace (-CON)
    const znCtrl = new RunController({ seed: 2003 });
    znCtrl.debugWinStage();
    const scoreBeforePact = znCtrl.getState().runScore;
    znCtrl.debugGrantReward('PACT_ALL_OR_NOTHING');
    expect(znCtrl.getState().runScore).toBe(scoreBeforePact + 450);
    znCtrl.advanceToNextStage({ forcedObjective: 'SCORE_TARGET' });
    patchRun(znCtrl, {
      boardPattern: ['#######.', '#######.', '........', '........', '........', '........', '........', '........'],
      trayDefIds: ['DOMINO_V', 'DOT_1', 'DOT_1'],
      target: 9999,
    });
    const m1 = znCtrl.placePiece(0, 0, 7);
    expect(m1.scoreBreakdown?.lineClearPoints).toBe(Math.round(300 * 1.75));
    expect(m1.scoreBreakdown?.comboCount).toBe(1);
    const m2 = znCtrl.placePiece(1, 5, 5); // Non-clear move -> breaks immediately with 0 grace!
    expect(m2.scoreBreakdown?.comboBroken).toBe(true);
    expect(m2.scoreBreakdown?.comboCount).toBe(0);

    // 4) PACT_GREED_TAX: +1 Relic & 4 Gold tiles (+PRO), +25% higher target (-CON)
    const baseGt = new RunController({ seed: 2004 });
    baseGt.debugWinStage();
    baseGt.advanceToNextStage({ forcedObjective: 'SCORE_TARGET' });
    const baseTarget = baseGt.getState().objective.config.target;

    const gtCtrl = new RunController({ seed: 2004 });
    gtCtrl.debugWinStage();
    gtCtrl.debugGrantReward('PACT_GREED_TAX');
    gtCtrl.advanceToNextStage({ forcedObjective: 'SCORE_TARGET' });
    expect(gtCtrl.getState().buffs.stacks.length).toBe(1);
    expect(gtCtrl.getBoard().toArray().filter((c) => c === CELL_GOLD).length).toBe(4);
    expect(gtCtrl.getState().objective.config.target).toBeGreaterThan(baseTarget);
  });
});

describe('M4.6 Manual Stage Intro Model & RunSnapshot Compatibility', () => {
  it('populates Stage Intro with rule, board notices, Mystery reveal, active Boost/Pact chips & pauses board/timer', () => {
    const ctrl = new RunController({ seed: 3001, difficulty: 'HARD' });
    ctrl.debugWinStage();
    ctrl.debugGrantReward('BOOST_GOLD_RUSH');
    ctrl.debugGrantReward('PACT_GLASS_CANNON');
    const mystery = ctrl.getState().buffs.pendingOffers.find((o) => o.category === 'MYSTERY')!;
    ctrl.pickReward(mystery.cardId);

    const enIntro = buildStageIntroModel(ctrl.getState(), undefined, 'en', { obstacleCount: 4, goldCount: 4 });
    expect(enIntro.difficultyLabel).toBe('HARD');
    expect(enIntro.objectiveRule.length).toBeGreaterThan(10);
    expect(enIntro.mysteryRevealText).not.toBeNull();
    expect(enIntro.activeModifierChips.some((c) => c.kind === 'boost')).toBe(true);
    const pactChip = enIntro.activeModifierChips.find((c) => c.kind === 'pact')!;
    expect(pactChip.proDetail.length).toBeGreaterThan(0);
    expect(pactChip.conDetail!.length).toBeGreaterThan(0);
    expect(enIntro.boardNotices.some((n) => n.includes('OBSTACLES'))).toBe(true);

    const viIntro = buildStageIntroModel(ctrl.getState(), undefined, 'vi', { obstacleCount: 4, goldCount: 4 });
    expect(viIntro.difficultyLabel).toBe('KHÓ');
    expect(viIntro.mysteryRevealText).toContain('MỞ BÍ ẨN');

    // Manual Stage Intro strictly pauses board interaction and countdown timer until dismissed
    expect(canInteractWithBoard('PLAYING', true, false)).toBe(false);
    expect(shouldTickStageTimer('PLAYING', true, 'PLAYING')).toBe(false);
    expect(canInteractWithBoard('PLAYING', false, false)).toBe(true);
    expect(shouldTickStageTimer('PLAYING', false, 'PLAYING')).toBe(true);

    // Snapshot round-trip preserves full M4.6 state bit-for-bit
    const json = ctrl.exportSnapshotJson(true);
    const restored = new RunController({ seed: 1 });
    restored.importSnapshot(parseRunSnapshotJson(json));
    expect(restored.exportSnapshot()).toEqual(ctrl.exportSnapshot());
  });
});
