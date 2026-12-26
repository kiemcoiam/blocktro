import type { DifficultyMode, ObjectiveConfig, ObjectiveModifiers, ObjectiveType } from '../shared/types';
import { BOSS_STAGE_INTERVAL, DEFAULT_DIFFICULTY, getDifficultyProfile } from './difficulty';
import type { Rng } from './rng';

export { BOSS_STAGE_INTERVAL };

export const ALL_OBJECTIVE_TYPES: readonly ObjectiveType[] = [
  'SCORE_TARGET',
  'TIME_ATTACK',
  'COMBO_STREAK',
  'BIG_BLAST',
  'LINE_HUNTER',
  'CORE_BREAKER',
  'DOUBLE_TROUBLE',
  'GOLD_RUSH',
  'CROSS_BLITZ',
  'SURVIVAL_WAVE',
];

export const STANDARD_OBJECTIVE_TYPES: readonly ObjectiveType[] = [
  'SCORE_TARGET',
  'TIME_ATTACK',
  'COMBO_STREAK',
  'BIG_BLAST',
  'LINE_HUNTER',
  'DOUBLE_TROUBLE',
  'GOLD_RUSH',
  'CROSS_BLITZ',
  'SURVIVAL_WAVE',
];

export const OBJECTIVE_TITLES: Readonly<Record<ObjectiveType, string>> = {
  SCORE_TARGET: 'SCORE RUSH',
  TIME_ATTACK: 'BEAT THE CLOCK',
  COMBO_STREAK: 'COMBO FEVER',
  BIG_BLAST: 'ONE BIG SHOT',
  LINE_HUNTER: 'LINE HUNTER',
  CORE_BREAKER: 'CORE BREAKER',
  DOUBLE_TROUBLE: 'DOUBLE TROUBLE',
  GOLD_RUSH: 'GOLD RUSH',
  CROSS_BLITZ: 'CROSS BLITZ',
  SURVIVAL_WAVE: 'SURVIVAL WAVE',
};

function assertStageNumber(stageNumber: number): void {
  if (!Number.isInteger(stageNumber) || stageNumber < 1) {
    throw new RangeError(`stageNumber must be a positive integer, got ${stageNumber}`);
  }
}

function roundTo50(value: number): number {
  return Math.max(50, Math.round(value / 50) * 50);
}

function makeConfig(
  type: ObjectiveType,
  target: number,
  extra: Partial<
    Pick<
      ObjectiveConfig,
      | 'timeLimitSeconds'
      | 'moveLimit'
      | 'altLinesTarget'
      | 'coreCount'
      | 'goldSeedCount'
      | 'crossAxisTarget'
      | 'hazardIntervalMoves'
      | 'hazardDropCount'
    >
  > = {},
): ObjectiveConfig {
  return {
    type,
    title: OBJECTIVE_TITLES[type],
    target,
    timeLimitSeconds: extra.timeLimitSeconds ?? null,
    moveLimit: extra.moveLimit ?? null,
    altLinesTarget: extra.altLinesTarget ?? null,
    coreCount: extra.coreCount ?? null,
    goldSeedCount: extra.goldSeedCount ?? null,
    crossAxisTarget: extra.crossAxisTarget ?? null,
    hazardIntervalMoves: extra.hazardIntervalMoves ?? null,
    hazardDropCount: extra.hazardDropCount ?? null,
  };
}

export function isObjectiveType(value: unknown): value is ObjectiveType {
  return typeof value === 'string' && (ALL_OBJECTIVE_TYPES as readonly string[]).includes(value);
}

/**
 * Deterministically selects the next stage objective across 10 varied types.
 * - Stage 1 defaults to SCORE_TARGET unless previousType is already SCORE_TARGET.
 * - Every 3rd stage (3, 6, 9, 12, ...) is CORE_BREAKER Boss Stage unless previousType was CORE_BREAKER.
 * - Strictly guarantees selected !== previousType when forcedType is omitted.
 */
export function selectObjectiveType(
  stageNumber: number,
  previousType: ObjectiveType | null,
  rng: Rng,
  forcedType?: ObjectiveType,
): ObjectiveType {
  assertStageNumber(stageNumber);
  if (forcedType !== undefined) return forcedType;
  if (stageNumber === 1 && previousType !== 'SCORE_TARGET') return 'SCORE_TARGET';
  if (stageNumber % BOSS_STAGE_INTERVAL === 0 && previousType !== 'CORE_BREAKER') return 'CORE_BREAKER';
  return rng.pick(STANDARD_OBJECTIVE_TYPES.filter((type) => type !== previousType));
}

export function createObjectiveConfig(
  type: ObjectiveType,
  stageNumber: number,
  modifiers?: ObjectiveModifiers,
  difficulty: DifficultyMode = DEFAULT_DIFFICULTY,
): ObjectiveConfig {
  assertStageNumber(stageNumber);
  const s = stageNumber - 1;
  const hard = difficulty === 'HARD';
  const profile = getDifficultyProfile(difficulty);
  // Smooth start on Stages 1-2, steeper ramp from Stage 3+ for escalating Roguelite tension.
  const ramp = s + Math.max(0, stageNumber - 2) * 0.45;
  const extraTime = Math.max(0, modifiers?.extraTimeSeconds ?? 0);
  const extraMoves = Math.max(0, modifiers?.extraMoves ?? 0);

  switch (type) {
    case 'SCORE_TARGET':
      return makeConfig(type, roundTo50((600 + ramp * 380) * profile.scoreMultiplier));
    case 'TIME_ATTACK': {
      const baseTime = Math.max(32, 60 - Math.floor(s / 2) * 3 + profile.timeDeltaSeconds);
      return makeConfig(type, roundTo50((500 + ramp * 280) * profile.scoreMultiplier), {
        timeLimitSeconds: baseTime + extraTime,
      });
    }
    case 'COMBO_STREAK':
      return makeConfig(type, Math.min(8, 3 + Math.floor((s + (hard ? 1 : 0)) / 3)));
    case 'BIG_BLAST':
      return makeConfig(type, roundTo50((450 + ramp * 180) * profile.scoreMultiplier), {
        altLinesTarget: stageNumber >= 6 || hard ? 4 : 3,
      });
    case 'LINE_HUNTER': {
      const target = 4 + Math.floor(ramp * 1.4) + (hard ? 1 : 0);
      const moveLimit = Math.max(target + 4, Math.round(target * 2.1) + 3 + profile.moveDelta) + extraMoves;
      return makeConfig(type, target, { moveLimit });
    }
    case 'CORE_BREAKER': {
      const coreCount = Math.min(9, 3 + Math.floor(s / 2) + (hard ? 1 : 0));
      return makeConfig(type, coreCount, { coreCount });
    }
    case 'DOUBLE_TROUBLE': {
      const target = Math.min(6, 2 + Math.floor((s + (hard ? 1 : 0)) / 3));
      const moveLimit = Math.max(target * 3 + 3, target * 4 + 5 + profile.moveDelta) + extraMoves;
      return makeConfig(type, target, { moveLimit });
    }
    case 'GOLD_RUSH': {
      const goldCount = Math.min(8, 3 + Math.floor((s + (hard ? 1 : 0)) / 2));
      const moveLimit = Math.max(goldCount + 5, goldCount * 2 + 5 + profile.moveDelta) + extraMoves;
      return makeConfig(type, goldCount, { moveLimit, goldSeedCount: goldCount });
    }
    case 'CROSS_BLITZ': {
      const axis = Math.min(5, 2 + Math.floor((s + (hard ? 1 : 0)) / 3));
      return makeConfig(type, axis * 2, { crossAxisTarget: axis });
    }
    case 'SURVIVAL_WAVE': {
      const target = Math.min(12, 5 + Math.floor(ramp * 1.2) + (hard ? 1 : 0));
      return makeConfig(type, target, {
        hazardIntervalMoves: hard ? 2 : 3,
        hazardDropCount: stageNumber >= 6 || hard ? 2 : 1,
      });
    }
  }
}
