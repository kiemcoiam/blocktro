import type { DifficultyMode, ObjectiveConfig, ObjectiveModifiers, ObjectiveType, StageIntensity } from '../shared/types';
import { BOSS_STAGE_INTERVAL, DEFAULT_DIFFICULTY, DEFAULT_STAGE_INTENSITY, getDifficultyProfile, getStageIntensityProfile } from './difficulty';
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
  'BOSS_SCORE',
  'BOSS_STORM',
];

export const BOSS_OBJECTIVE_TYPES: readonly ObjectiveType[] = [
  'CORE_BREAKER',
  'BOSS_SCORE',
  'BOSS_STORM',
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
  BOSS_SCORE: 'SCORE WALL',
  BOSS_STORM: 'BRICK STORM',
};

function assertStageNumber(stageNumber: number): void {
  if (!Number.isInteger(stageNumber) || stageNumber < 1) {
    throw new RangeError(`stageNumber must be a positive integer, got ${stageNumber}`);
  }
}

function roundTo50(value: number): number {
  return Math.max(50, Math.round(value / 50) * 50);
}

function scaleCountTarget(base: number, scale: number, min = 1, max = 99): number {
  if (scale === 1) return base;
  let scaled = Math.round(base * scale);
  if (scale < 1 && scaled >= base && base > min) scaled = base - 1;
  else if (scale > 1 && scaled <= base && base < max) scaled = base + 1;
  return Math.max(min, Math.min(max, scaled));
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

export function isBossObjectiveType(type: ObjectiveType): boolean {
  return (BOSS_OBJECTIVE_TYPES as readonly string[]).includes(type);
}

/**
 * Deterministically selects the next stage objective across 9 standard + 3 rotating Boss types.
 * - Stage 1 defaults to SCORE_TARGET unless previousType is already SCORE_TARGET.
 * - Every 3rd stage (3, 6, 9, 12, ...) rotates across BOSS_OBJECTIVE_TYPES without repeating lastBossType.
 * - Strictly guarantees selected !== previousType when forcedType is omitted.
 */
export function selectObjectiveType(
  stageNumber: number,
  previousType: ObjectiveType | null,
  rng: Rng,
  forcedType?: ObjectiveType,
  lastBossType: ObjectiveType | null = null,
): ObjectiveType {
  assertStageNumber(stageNumber);
  if (forcedType !== undefined) return forcedType;
  if (stageNumber === 1 && previousType !== 'SCORE_TARGET') return 'SCORE_TARGET';
  if (stageNumber % BOSS_STAGE_INTERVAL === 0) {
    const bossPool = BOSS_OBJECTIVE_TYPES.filter((type) => type !== previousType && type !== lastBossType);
    const fallbackPool = BOSS_OBJECTIVE_TYPES.filter((type) => type !== previousType);
    return rng.pick(bossPool.length > 0 ? bossPool : fallbackPool);
  }
  return rng.pick(STANDARD_OBJECTIVE_TYPES.filter((type) => type !== previousType));
}

export function createObjectiveConfig(
  type: ObjectiveType,
  stageNumber: number,
  modifiers?: ObjectiveModifiers,
  difficulty: DifficultyMode = DEFAULT_DIFFICULTY,
  intensity: StageIntensity = DEFAULT_STAGE_INTENSITY,
  rng?: Rng,
): ObjectiveConfig {
  assertStageNumber(stageNumber);
  const hard = difficulty === 'HARD';
  const profile = getDifficultyProfile(difficulty);
  const intProfile = getStageIntensityProfile(intensity);
  // Early stages (1-5) ramp gently; Stage 6+ keeps climbing smoothly with no hard Stage 5 cap!
  const earlyS = Math.min(stageNumber, 5) - 1;
  const deepStages = Math.max(0, stageNumber - 5);
  const ramp = earlyS * 0.72;
  const deepScoreMult = 1 + deepStages * 0.11;
  const deepCountStep = Math.floor(deepStages / 3);
  const jitter = rng && stageNumber >= 2 ? 0.9 + rng.next() * 0.2 : 1;
  const intScale = stageNumber === 1 ? 1 : intProfile.targetScale;
  const intTime = stageNumber === 1 ? 0 : intProfile.timeDeltaSeconds;
  const intMoves = stageNumber === 1 ? 0 : intProfile.moveDelta;
  const extraTime = Math.max(0, modifiers?.extraTimeSeconds ?? 0);
  const extraMoves = Math.max(0, modifiers?.extraMoves ?? 0);
  const modScale = modifiers?.targetScaleMultiplier && modifiers.targetScaleMultiplier > 0 ? modifiers.targetScaleMultiplier : 1;
  const scale = intScale * modScale;

  switch (type) {
    case 'SCORE_TARGET':
      return makeConfig(type, roundTo50((600 + ramp * 340) * deepScoreMult * profile.scoreMultiplier * scale * jitter));
    case 'TIME_ATTACK': {
      const baseTime = Math.max(36, 60 - Math.floor((earlyS + Math.min(4, deepCountStep)) / 2) * 3 + profile.timeDeltaSeconds + intTime);
      return makeConfig(type, roundTo50((500 + ramp * 250) * deepScoreMult * profile.scoreMultiplier * scale * jitter), {
        timeLimitSeconds: baseTime + extraTime,
      });
    }
    case 'COMBO_STREAK': {
      const base = Math.min(7, 3 + Math.floor((earlyS + (hard ? 1 : 0)) / 2) + Math.floor(deepStages / 6));
      return makeConfig(type, scaleCountTarget(base, scale, 2, 8));
    }
    case 'BIG_BLAST':
      return makeConfig(type, roundTo50((450 + ramp * 170) * (1 + deepStages * 0.08) * profile.scoreMultiplier * scale * jitter), {
        altLinesTarget: intensity === 'SPICY' || hard ? 4 : 3,
      });
    case 'LINE_HUNTER': {
      const baseTarget = Math.min(14, 4 + Math.floor(ramp * 1.25) + deepCountStep + (hard ? 1 : 0));
      const target = scaleCountTarget(baseTarget, scale, 2, 16);
      const moveLimit = Math.max(target + 4, Math.round(target * 2.05) + 4 + profile.moveDelta + intMoves) + extraMoves;
      return makeConfig(type, target, { moveLimit });
    }
    case 'CORE_BREAKER': {
      const baseCore = Math.min(9, 3 + Math.floor(earlyS / 2) + deepCountStep + (hard ? 1 : 0));
      const coreCount = scaleCountTarget(baseCore, scale, 2, 10);
      const pressure = stageNumber >= 6 || (hard && stageNumber >= 3);
      return makeConfig(type, coreCount, {
        coreCount,
        hazardIntervalMoves: pressure ? 4 : null,
        hazardDropCount: pressure ? 1 : null,
      });
    }
    case 'DOUBLE_TROUBLE': {
      const baseTarget = Math.min(6, 2 + Math.floor((earlyS + (hard ? 1 : 0)) / 2) + Math.floor(deepStages / 5));
      const target = scaleCountTarget(baseTarget, scale, 1, 7);
      const moveLimit = Math.max(target * 3 + 3, target * 4 + 5 + profile.moveDelta + intMoves) + extraMoves;
      return makeConfig(type, target, { moveLimit });
    }
    case 'GOLD_RUSH': {
      const baseGold = Math.min(8, 3 + Math.floor((earlyS + (hard ? 1 : 0)) / 2) + Math.floor(deepStages / 4));
      const goldCount = scaleCountTarget(baseGold, scale, 2, 9);
      const moveLimit = Math.max(goldCount + 5, goldCount * 2 + 5 + profile.moveDelta + intMoves) + extraMoves;
      return makeConfig(type, goldCount, { moveLimit, goldSeedCount: goldCount });
    }
    case 'CROSS_BLITZ': {
      const baseAxis = Math.min(5, 2 + Math.floor((earlyS + (hard ? 1 : 0)) / 2) + Math.floor(deepStages / 5));
      const axis = scaleCountTarget(baseAxis, scale, 1, 6);
      return makeConfig(type, axis * 2, { crossAxisTarget: axis });
    }
    case 'SURVIVAL_WAVE': {
      const baseTarget = Math.min(12, 5 + Math.floor(ramp * 1.1) + deepCountStep + (hard ? 1 : 0));
      const target = scaleCountTarget(baseTarget, scale, 3, 14);
      return makeConfig(type, target, {
        hazardIntervalMoves: hard || intensity === 'SPICY' ? 2 : 3,
        hazardDropCount: intensity === 'SPICY' || hard ? 2 : 1,
      });
    }
    case 'BOSS_SCORE': {
      const baseGoal = (650 + ramp * 340) * 1.55 * deepScoreMult;
      const target = roundTo50(baseGoal * profile.scoreMultiplier * scale * jitter);
      const moveLimit = Math.max(12, 16 + Math.min(4, Math.floor(stageNumber / 6)) + profile.moveDelta + intMoves) + extraMoves;
      return makeConfig(type, target, { moveLimit });
    }
    case 'BOSS_STORM': {
      const baseTarget = Math.min(14, 6 + Math.floor(ramp * 1.15) + deepCountStep + (hard ? 1 : 0));
      const target = scaleCountTarget(baseTarget, scale, 4, 15);
      return makeConfig(type, target, {
        hazardIntervalMoves: 2,
        hazardDropCount: hard || stageNumber >= 9 ? 3 : 2,
      });
    }
  }
}
