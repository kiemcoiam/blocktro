export type BuffId =
  | 'COMBO_AMPLIFIER'
  | 'REROLL_TRAY'
  | 'TIME_WARP'
  | 'LINE_SHARPER'
  | 'SAFETY_BOMB'
  | 'GOLDEN_TOUCH'
  | 'AEGIS_SHIELD'
  | 'POCKET_MAGNET';

export type RewardCategory = 'RELIC' | 'STAGE_BOOST' | 'MYSTERY' | 'PACT';

export type StageBoostId =
  | 'BOOST_GOAL_CUT'
  | 'BOOST_GOLD_RUSH'
  | 'BOOST_TACTICAL_KIT'
  | 'BOOST_CLEAR_PATH';

export type MysteryCardId = 'MYSTERY_CACHE' | 'MYSTERY_PRISM';

export type PactId =
  | 'PACT_GLASS_CANNON'
  | 'PACT_TITAN_FORGE'
  | 'PACT_ALL_OR_NOTHING'
  | 'PACT_GREED_TAX';

export type RewardCardId = BuffId | StageBoostId | MysteryCardId | PactId;

export interface RewardOffer {
  readonly cardId: RewardCardId;
  readonly category: RewardCategory;
}

export type MysteryOutcomeKind =
  | 'DOUBLE_RELIC'
  | 'TACTICAL_ARSENAL'
  | 'GOLD_JACKPOT'
  | 'GOAL_SABOTAGE'
  | 'RARE_RELIC_BOMB'
  | 'SCORE_SURGE'
  | 'CHRONO_VAULT';

export interface RewardResolutionSummary {
  readonly cardId: RewardCardId;
  readonly category: RewardCategory;
  readonly mysteryOutcome: MysteryOutcomeKind | null;
  readonly grantedBuffId: BuffId | null;
  readonly grantedBuffLevel: number;
  readonly bonusScore: number;
  readonly extraGoldTiles: number;
  readonly extraRerolls: number;
  readonly extraBombs: number;
  readonly extraShields: number;
}

export interface SpawnerModifiers {
  readonly smallPieceWeightMultiplier?: number;
  readonly heavyPieceWeightMultiplier?: number;
}

export interface StageModifierEffects {
  readonly targetScaleMultiplier: number;
  readonly scoreMultiplier: number;
  readonly stageBonusMultiplier: number;
  readonly comboMultiplierBonus: number;
  readonly multiLineBonusRate: number;
  readonly goldTileBonusExtra: number;
  readonly comboGraceOverride: number | null;
  readonly extraTimeSeconds: number;
  readonly extraMoves: number;
  readonly extraGoldSeedCount: number;
  readonly obstacleCountDelta: number;
  readonly clearObstacles: boolean;
  readonly extraRerollCharges: number;
  readonly extraBombCharges: number;
  readonly extraShieldCharges: number;
  readonly spawnerModifiers: SpawnerModifiers;
}
