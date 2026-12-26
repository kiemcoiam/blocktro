import {
  BOARD_SIZE,
  CELL_CORE,
  CELL_EMPTY,
  CELL_GOLD,
  type BuffId,
  type CellCoord,
  type MysteryCardId,
  type MysteryOutcomeKind,
  type PactId,
  type RewardOffer,
  type RewardResolutionSummary,
  type StageBoostId,
  type StageModifierEffects,
} from '../shared/types';
import type { Board } from './board';
import {
  ALL_MYSTERY_CARD_IDS,
  ALL_PACT_IDS,
  ALL_STAGE_BOOST_IDS,
  POCKET_MAGNET_WEIGHT_STEP,
} from './rewardCatalog';
import type { Rng } from './rng';

const CACHE_OUTCOMES: readonly MysteryOutcomeKind[] = [
  'DOUBLE_RELIC', 'TACTICAL_ARSENAL', 'GOLD_JACKPOT', 'GOAL_SABOTAGE',
];

const PRISM_OUTCOMES: readonly MysteryOutcomeKind[] = [
  'RARE_RELIC_BOMB', 'SCORE_SURGE', 'CHRONO_VAULT',
];

export interface RelicGrantHook {
  readonly grantRandomRelic: (levels: number, rng: Rng) => { readonly buffId: BuffId; readonly level: number } | null;
}

/**
 * Deterministically rolls 4 distinct reward cards for the 2x2 post-stage grid:
 * [0] Relic (falls back to a 2nd distinct Next-Stage Boost if all Relics are maxed)
 * [1] Next-Stage Boost
 * [2] Mystery ?
 * [3] Cursed Pact (+PRO / -CON)
 */
export function rollRewardOffers(rng: Rng, eligibleRelics: readonly BuffId[]): RewardOffer[] {
  const boosts = rng.shuffle(ALL_STAGE_BOOST_IDS);
  const mysteries = rng.shuffle(ALL_MYSTERY_CARD_IDS);
  const pacts = rng.shuffle(ALL_PACT_IDS);

  const primaryBoost = boosts[0]!;
  const slot0: RewardOffer =
    eligibleRelics.length > 0
      ? { cardId: rng.pick(eligibleRelics), category: 'RELIC' }
      : { cardId: boosts[1] ?? primaryBoost, category: 'STAGE_BOOST' };

  return [
    slot0,
    { cardId: primaryBoost, category: 'STAGE_BOOST' },
    { cardId: mysteries[0]!, category: 'MYSTERY' },
    { cardId: pacts[0]!, category: 'PACT' },
  ];
}

/** Deterministically resolves a Mystery `?` card into concrete, always-beneficial rewards. */
export function resolveMysteryCard(
  cardId: MysteryCardId,
  rng: Rng,
  hook: RelicGrantHook,
): RewardResolutionSummary {
  const pool = cardId === 'MYSTERY_CACHE' ? CACHE_OUTCOMES : PRISM_OUTCOMES;
  const outcome = rng.pick(pool);

  switch (outcome) {
    case 'DOUBLE_RELIC': {
      const granted = hook.grantRandomRelic(2, rng);
      return {
        cardId, category: 'MYSTERY', mysteryOutcome: outcome,
        grantedBuffId: granted?.buffId ?? null, grantedBuffLevel: granted?.level ?? 0,
        bonusScore: granted ? 0 : 600, extraGoldTiles: 0, extraRerolls: 0, extraBombs: 0, extraShields: 0,
      };
    }
    case 'TACTICAL_ARSENAL':
      return {
        cardId, category: 'MYSTERY', mysteryOutcome: outcome,
        grantedBuffId: null, grantedBuffLevel: 0, bonusScore: 0, extraGoldTiles: 0,
        extraRerolls: 2, extraBombs: 2, extraShields: 0,
      };
    case 'GOLD_JACKPOT':
      return {
        cardId, category: 'MYSTERY', mysteryOutcome: outcome,
        grantedBuffId: null, grantedBuffLevel: 0, bonusScore: 500, extraGoldTiles: 3,
        extraRerolls: 0, extraBombs: 0, extraShields: 0,
      };
    case 'GOAL_SABOTAGE':
      return {
        cardId, category: 'MYSTERY', mysteryOutcome: outcome,
        grantedBuffId: null, grantedBuffLevel: 0, bonusScore: 0, extraGoldTiles: 0,
        extraRerolls: 0, extraBombs: 0, extraShields: 1,
      };
    case 'RARE_RELIC_BOMB': {
      const granted = hook.grantRandomRelic(1, rng);
      return {
        cardId, category: 'MYSTERY', mysteryOutcome: outcome,
        grantedBuffId: granted?.buffId ?? null, grantedBuffLevel: granted?.level ?? 0,
        bonusScore: granted ? 0 : 400, extraGoldTiles: 0, extraRerolls: 0,
        extraBombs: granted ? 1 : 2, extraShields: 0,
      };
    }
    case 'SCORE_SURGE':
      return {
        cardId, category: 'MYSTERY', mysteryOutcome: outcome,
        grantedBuffId: null, grantedBuffLevel: 0, bonusScore: 300, extraGoldTiles: 0,
        extraRerolls: 0, extraBombs: 0, extraShields: 0,
      };
    case 'CHRONO_VAULT':
      return {
        cardId, category: 'MYSTERY', mysteryOutcome: outcome,
        grantedBuffId: null, grantedBuffLevel: 0, bonusScore: 0, extraGoldTiles: 2,
        extraRerolls: 0, extraBombs: 0, extraShields: 0,
      };
  }
}

/** Computes the combined StageModifierEffects for the active stage from Relics, Boosts, Pacts, and Mystery outcomes. */
export function computeStageModifierEffects(
  activeBoosts: readonly StageBoostId[],
  activePacts: readonly PactId[],
  activeMysteryOutcome: MysteryOutcomeKind | null,
  pocketMagnetLevel: number,
): StageModifierEffects {
  let targetScaleMultiplier = 1;
  let scoreMultiplier = 1;
  let stageBonusMultiplier = 1;
  let comboMultiplierBonus = 0;
  let multiLineBonusRate = 0;
  let goldTileBonusExtra = 0;
  let comboGraceOverride: number | null = null;
  let extraTimeSeconds = 0;
  let extraMoves = 0;
  let extraGoldSeedCount = 0;
  let obstacleCountDelta = 0;
  let clearObstacles = false;
  let extraRerollCharges = 0;
  let extraBombCharges = 0;
  let extraShieldCharges = 0;
  let heavyPieceWeightMultiplier = 1;

  for (let i = 0; i < activeBoosts.length; i += 1) {
    switch (activeBoosts[i]!) {
      case 'BOOST_GOAL_CUT': targetScaleMultiplier *= 0.8; break;
      case 'BOOST_GOLD_RUSH': extraGoldSeedCount += 4; goldTileBonusExtra += 100; break;
      case 'BOOST_TACTICAL_KIT': extraRerollCharges += 2; extraBombCharges += 1; break;
      case 'BOOST_CLEAR_PATH': clearObstacles = true; scoreMultiplier *= 1.25; extraRerollCharges += 1; break;
    }
  }

  for (let i = 0; i < activePacts.length; i += 1) {
    switch (activePacts[i]!) {
      case 'PACT_GLASS_CANNON': scoreMultiplier *= 1.6; stageBonusMultiplier *= 1.5; obstacleCountDelta += 4; break;
      case 'PACT_TITAN_FORGE': comboMultiplierBonus += 1.5; extraBombCharges += 2; heavyPieceWeightMultiplier *= 1.8; break;
      case 'PACT_ALL_OR_NOTHING': multiLineBonusRate += 0.75; comboGraceOverride = 0; break;
      case 'PACT_GREED_TAX': extraGoldSeedCount += 4; targetScaleMultiplier *= 1.25; break;
    }
  }

  if (activeMysteryOutcome) {
    switch (activeMysteryOutcome) {
      case 'TACTICAL_ARSENAL': extraRerollCharges += 2; extraBombCharges += 2; break;
      case 'GOLD_JACKPOT': extraGoldSeedCount += 3; break;
      case 'GOAL_SABOTAGE': targetScaleMultiplier *= 0.75; extraShieldCharges += 1; break;
      case 'RARE_RELIC_BOMB': extraBombCharges += 1; break;
      case 'SCORE_SURGE': scoreMultiplier *= 1.4; break;
      case 'CHRONO_VAULT': extraTimeSeconds += 20; extraMoves += 5; clearObstacles = true; extraGoldSeedCount += 2; break;
      case 'DOUBLE_RELIC': break;
    }
  }

  const smallPieceWeightMultiplier =
    pocketMagnetLevel > 0 ? Number((1 + pocketMagnetLevel * POCKET_MAGNET_WEIGHT_STEP).toFixed(3)) : 1;

  return {
    targetScaleMultiplier: Number(targetScaleMultiplier.toFixed(3)),
    scoreMultiplier: Number(scoreMultiplier.toFixed(3)),
    stageBonusMultiplier: Number(stageBonusMultiplier.toFixed(3)),
    comboMultiplierBonus,
    multiLineBonusRate,
    goldTileBonusExtra,
    comboGraceOverride,
    extraTimeSeconds,
    extraMoves,
    extraGoldSeedCount,
    obstacleCountDelta,
    clearObstacles,
    extraRerollCharges,
    extraBombCharges,
    extraShieldCharges,
    spawnerModifiers: {
      smallPieceWeightMultiplier: smallPieceWeightMultiplier !== 1 ? smallPieceWeightMultiplier : undefined,
      heavyPieceWeightMultiplier: heavyPieceWeightMultiplier !== 1 ? Number(heavyPieceWeightMultiplier.toFixed(3)) : undefined,
    },
  };
}

/** Deterministically selects the 3x3 center with the highest impact score (occupied + CORE/GOLD priority, center tie-break). */
export function findDensestBombCenter(board: Board): CellCoord {
  let bestRow = 3;
  let bestCol = 3;
  let bestScore = -1;
  let bestCenterDist = Infinity;

  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      let score = 0;
      const minR = Math.max(0, r - 1);
      const maxR = Math.min(BOARD_SIZE - 1, r + 1);
      const minC = Math.max(0, c - 1);
      const maxC = Math.min(BOARD_SIZE - 1, c + 1);
      for (let rr = minR; rr <= maxR; rr += 1) {
        for (let cc = minC; cc <= maxC; cc += 1) {
          const val = board.getCell(rr, cc);
          if (val === CELL_EMPTY) continue;
          score += val === CELL_CORE ? 4 : val === CELL_GOLD ? 2 : 1;
        }
      }
      const dist = Math.abs(r - 3.5) + Math.abs(c - 3.5);
      if (score > bestScore || (score === bestScore && dist < bestCenterDist)) {
        bestScore = score;
        bestCenterDist = dist;
        bestRow = r;
        bestCol = c;
      }
    }
  }
  return { row: bestRow, col: bestCol };
}
