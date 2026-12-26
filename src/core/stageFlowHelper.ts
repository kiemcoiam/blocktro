import type { EventBus } from '../shared/eventBus';
import type {
  BuffId,
  CellCoord,
  DifficultyMode,
  DomainEventMap,
  MysteryCardId,
  ObjectiveConfig,
  ObjectiveProgressState,
  ObjectiveType,
  PactId,
  RewardCardId,
  RewardResolutionSummary,
  RunPhase,
  ScoreGainSource,
  StageBoostId,
  StageIntensity,
} from '../shared/types';
import type { Board } from './board';
import {
  type BuffManager,
  TIME_WARP_EXTRA_MOVES,
  TIME_WARP_EXTRA_SECONDS,
  isBuffId,
  isMysteryCardId,
  isPactId,
  isStageBoostId,
} from './buffs';
import { getInitialObstacleCount, spawnStageGoldTiles, spawnStageObstacles } from './difficulty';
import { applyObjectiveTimeWarpBonus, createObjectiveState } from './objectives';
import { resolveMysteryCard } from './rewardEngine';
import type { Rng } from './rng';
import type { ScoreTracker } from './scoring';

export interface RewardApplyContext {
  readonly buffs: BuffManager;
  readonly rng: Rng;
  readonly scoreTracker: ScoreTracker;
  readonly eventBus: EventBus<DomainEventMap>;
  readonly phase: RunPhase;
  readonly getObjective: () => ObjectiveProgressState;
  readonly setObjective: (next: ObjectiveProgressState) => void;
  readonly emitObjectiveProgress: () => void;
}

export function emitScoreGained(
  eventBus: EventBus<DomainEventMap>,
  points: number,
  source: ScoreGainSource,
  newRunScore: number,
  extra?: {
    readonly placementPoints?: number;
    readonly lineClearPoints?: number;
    readonly comboCount?: number;
    readonly linesCleared?: number;
    readonly clearedRowsCount?: number;
    readonly clearedColsCount?: number;
    readonly isAllClear?: boolean;
    readonly clearedGoldCount?: number;
    readonly originCells?: readonly CellCoord[];
  },
): void {
  if (points <= 0) return;
  eventBus.emit('SCORE_GAINED', {
    points,
    placementPoints: extra?.placementPoints ?? 0,
    lineClearPoints: extra?.lineClearPoints ?? 0,
    comboCount: extra?.comboCount ?? 0,
    linesCleared: extra?.linesCleared ?? 0,
    clearedRowsCount: extra?.clearedRowsCount ?? 0,
    clearedColsCount: extra?.clearedColsCount ?? 0,
    isAllClear: extra?.isAllClear ?? false,
    clearedGoldCount: extra?.clearedGoldCount ?? 0,
    source,
    originCells: extra?.originCells ?? [],
    newRunScore,
  });
}

/** Applies any of the 4 reward categories (Relic, Next-Stage Boost, Mystery ?, Pact) deterministically. */
export function applyRewardCardEffect(
  ctx: RewardApplyContext,
  cardId: RewardCardId,
  viaDebug: boolean,
): RewardResolutionSummary | null {
  const immediate = viaDebug && ctx.phase === 'PLAYING';
  if (isBuffId(cardId)) {
    const res = ctx.buffs.grantBuff(cardId, { bypassSlotCap: viaDebug, grantImmediateCharge: immediate });
    if (!res.granted) return null;
    if (cardId === 'TIME_WARP' && immediate) {
      ctx.setObjective(applyObjectiveTimeWarpBonus(ctx.getObjective(), TIME_WARP_EXTRA_SECONDS, TIME_WARP_EXTRA_MOVES));
      ctx.emitObjectiveProgress();
    }
    ctx.eventBus.emit('BUFF_ACQUIRED', { buffId: cardId, level: res.level, viaDebug });
    return {
      cardId, category: 'RELIC', mysteryOutcome: null, grantedBuffId: cardId, grantedBuffLevel: res.level,
      bonusScore: 0, extraGoldTiles: 0, extraRerolls: 0, extraBombs: 0, extraShields: 0,
    };
  }
  if (isStageBoostId(cardId)) {
    ctx.buffs.queueStageBoost(cardId as StageBoostId, immediate);
    return {
      cardId, category: 'STAGE_BOOST', mysteryOutcome: null, grantedBuffId: null, grantedBuffLevel: 0,
      bonusScore: 0,
      extraGoldTiles: cardId === 'BOOST_GOLD_RUSH' ? 4 : 0,
      extraRerolls: cardId === 'BOOST_TACTICAL_KIT' ? 2 : cardId === 'BOOST_CLEAR_PATH' ? 1 : 0,
      extraBombs: cardId === 'BOOST_TACTICAL_KIT' ? 1 : 0,
      extraShields: 0,
    };
  }
  if (isMysteryCardId(cardId)) {
    const summary = resolveMysteryCard(cardId as MysteryCardId, ctx.rng, {
      grantRandomRelic: (n, r) => ctx.buffs.grantRandomEligibleRelic(n, r),
    });
    if (summary.bonusScore > 0) {
      ctx.scoreTracker.addBonusPoints(summary.bonusScore);
      emitScoreGained(ctx.eventBus, summary.bonusScore, 'REWARD', ctx.scoreTracker.getState().runScore);
    }
    if (summary.grantedBuffId) {
      ctx.eventBus.emit('BUFF_ACQUIRED', { buffId: summary.grantedBuffId, level: summary.grantedBuffLevel, viaDebug });
    }
    ctx.buffs.queueMysteryOutcome(summary.mysteryOutcome);
    return summary;
  }
  if (isPactId(cardId)) {
    ctx.buffs.queuePact(cardId as PactId, immediate);
    let bonusScore = 0;
    let grantedBuffId: BuffId | null = null;
    let grantedBuffLevel = 0;
    if (cardId === 'PACT_ALL_OR_NOTHING') {
      bonusScore = ctx.scoreTracker.addBonusPoints(450);
      emitScoreGained(ctx.eventBus, bonusScore, 'REWARD', ctx.scoreTracker.getState().runScore);
    } else if (cardId === 'PACT_GREED_TAX') {
      const g = ctx.buffs.grantRandomEligibleRelic(1, ctx.rng);
      if (g) {
        grantedBuffId = g.buffId;
        grantedBuffLevel = g.level;
        ctx.eventBus.emit('BUFF_ACQUIRED', { buffId: g.buffId, level: g.level, viaDebug });
      }
    }
    return {
      cardId, category: 'PACT', mysteryOutcome: null, grantedBuffId, grantedBuffLevel, bonusScore,
      extraGoldTiles: cardId === 'PACT_GREED_TAX' ? 4 : 0,
      extraRerolls: 0,
      extraBombs: cardId === 'PACT_TITAN_FORGE' ? 2 : 0,
      extraShields: 0,
    };
  }
  return null;
}

export interface StageBoardSeedResult {
  readonly objective: ObjectiveProgressState;
  readonly coreCount: number;
  readonly obstacleCount: number;
  readonly goldCount: number;
}

/** Seeds stage CORE tiles, Gold tiles (objective + Boost/Pact/Mystery), and starting obstacles deterministically. */
export function populateStageBoard(
  board: Board,
  config: ObjectiveConfig,
  stageNumber: number,
  difficulty: DifficultyMode,
  objectiveType: ObjectiveType,
  buffs: BuffManager,
  rng: Rng,
  intensity?: StageIntensity,
): StageBoardSeedResult {
  const fx = buffs.getStageModifierEffects();
  const cores = config.coreCount ? board.spawnCoreTiles(config.coreCount, rng) : [];
  const gold = config.goldSeedCount ? spawnStageGoldTiles(board, config.goldSeedCount, rng) : [];
  const bonusGold = fx.extraGoldSeedCount > 0 ? spawnStageGoldTiles(board, fx.extraGoldSeedCount, rng) : [];
  const obsCount = fx.clearObstacles
    ? 0
    : Math.max(0, getInitialObstacleCount(stageNumber, difficulty, objectiveType, intensity) + fx.obstacleCountDelta);
  const obstacles = obsCount > 0 ? spawnStageObstacles(board, obsCount, rng) : [];
  const special = config.type === 'CORE_BREAKER' ? cores.length : config.type === 'GOLD_RUSH' ? gold.length : undefined;
  return {
    objective: createObjectiveState(config, special),
    coreCount: cores.length,
    obstacleCount: obstacles.length,
    goldCount: gold.length + bonusGold.length,
  };
}
