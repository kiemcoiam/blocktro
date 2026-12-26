import type { PlaceResult } from '../shared/types';

export interface ScoringConfig {
  readonly pointsPerPlacedCell: number;
  readonly lineClearBasePoints: readonly [number, number, number, number];
  readonly extraLineClearStep: number;
  readonly comboBaseMultiplier: number;
  readonly comboStepMultiplier: number;
  readonly comboGraceMoves: number;
  readonly allClearBonus: number;
  readonly goldTileBonus: number;
  readonly stageClearBonusPerStage: number;
}

export const SCORING_CONFIG: ScoringConfig = {
  pointsPerPlacedCell: 10,
  lineClearBasePoints: [100, 300, 600, 1000],
  extraLineClearStep: 500,
  comboBaseMultiplier: 1.0,
  comboStepMultiplier: 0.5,
  comboGraceMoves: 1,
  allClearBonus: 500,
  goldTileBonus: 150,
  stageClearBonusPerStage: 250,
};

export interface ScoringModifiers {
  readonly comboMultiplierBonus?: number;
  readonly multiLineBonusRate?: number;
  readonly scoreMultiplier?: number;
  readonly goldTileBonusExtra?: number;
  readonly comboGraceOverride?: number;
}

export interface ComboState {
  readonly comboCount: number;
  readonly movesSinceLastClear: number;
}

export interface ScoreBreakdown {
  readonly placed: boolean;
  readonly placementPoints: number;
  readonly lineClearBasePoints: number;
  readonly multiLineBonusPoints: number;
  readonly lineClearPoints: number;
  readonly allClearBonus: number;
  readonly goldBonus: number;
  readonly totalPoints: number;
  readonly comboCount: number;
  readonly comboMultiplier: number;
  readonly comboActive: boolean;
  readonly comboBroken: boolean;
  readonly didTriggerComboHit: boolean;
}

export interface ScoreTrackerState extends ComboState {
  readonly stageScore: number;
  readonly runScore: number;
  readonly maxComboInStage: number;
}

export interface StageCompletionSummary {
  readonly stageNumber: number;
  readonly stageScore: number;
  readonly stageBonus: number;
  readonly runScore: number;
}

export const INITIAL_COMBO_STATE: ComboState = {
  comboCount: 0,
  movesSinceLastClear: 0,
};

export function getLineClearBasePoints(
  linesCleared: number,
  config: ScoringConfig = SCORING_CONFIG,
): number {
  if (!Number.isInteger(linesCleared) || linesCleared < 0) {
    throw new RangeError(`linesCleared must be a non-negative integer, got ${linesCleared}`);
  }
  if (linesCleared === 0) {
    return 0;
  }
  if (linesCleared <= config.lineClearBasePoints.length) {
    return config.lineClearBasePoints[linesCleared - 1] ?? 0;
  }
  const fourLineBase = config.lineClearBasePoints[3];
  return fourLineBase + (linesCleared - 4) * config.extraLineClearStep;
}

export function getComboMultiplier(
  comboCount: number,
  modifiers?: ScoringModifiers,
  config: ScoringConfig = SCORING_CONFIG,
): number {
  if (!Number.isInteger(comboCount) || comboCount < 0) {
    throw new RangeError(`comboCount must be a non-negative integer, got ${comboCount}`);
  }
  if (comboCount === 0) {
    return 1;
  }
  const bonus = modifiers?.comboMultiplierBonus ?? 0;
  return config.comboBaseMultiplier + (comboCount - 1) * config.comboStepMultiplier + bonus;
}

export function calculateStageClearBonus(
  stageNumber: number,
  config: ScoringConfig = SCORING_CONFIG,
): number {
  if (!Number.isInteger(stageNumber) || stageNumber < 1) {
    throw new RangeError(`stageNumber must be a positive integer, got ${stageNumber}`);
  }
  return stageNumber * config.stageClearBonusPerStage;
}

export function evaluateMoveScore(
  placeResult: PlaceResult,
  prevState: ComboState,
  modifiers?: ScoringModifiers,
  config: ScoringConfig = SCORING_CONFIG,
): { readonly nextState: ComboState; readonly breakdown: ScoreBreakdown } {
  if (!placeResult.placed) {
    return {
      nextState: {
        comboCount: prevState.comboCount,
        movesSinceLastClear: prevState.movesSinceLastClear,
      },
      breakdown: {
        placed: false,
        placementPoints: 0,
        lineClearBasePoints: 0,
        multiLineBonusPoints: 0,
        lineClearPoints: 0,
        allClearBonus: 0,
        goldBonus: 0,
        totalPoints: 0,
        comboCount: prevState.comboCount,
        comboMultiplier: 1,
        comboActive: prevState.comboCount > 0,
        comboBroken: false,
        didTriggerComboHit: false,
      },
    };
  }

  const placementPoints = placeResult.placedCells.length * config.pointsPerPlacedCell;
  const goldPerTile = config.goldTileBonus + (modifiers?.goldTileBonusExtra ?? 0);
  const goldBonus = placeResult.clearedGoldCount * goldPerTile;
  const scoreMult = modifiers?.scoreMultiplier && modifiers.scoreMultiplier > 0 ? modifiers.scoreMultiplier : 1;
  const graceMoves = modifiers?.comboGraceOverride !== undefined ? Math.max(0, modifiers.comboGraceOverride) : config.comboGraceMoves;

  if (placeResult.linesCleared > 0) {
    const canContinue = prevState.comboCount > 0 && prevState.movesSinceLastClear <= graceMoves;
    const comboCount = canContinue ? prevState.comboCount + 1 : 1;
    const comboMultiplier = getComboMultiplier(comboCount, modifiers, config);
    const lineClearBasePoints = getLineClearBasePoints(placeResult.linesCleared, config);
    const multiLineRate = placeResult.linesCleared >= 2 ? (modifiers?.multiLineBonusRate ?? 0) : 0;

    const baseMultiplied = Math.round(lineClearBasePoints * comboMultiplier);
    const lineClearPoints = Math.round(lineClearBasePoints * (1 + multiLineRate) * comboMultiplier);
    const multiLineBonusPoints = lineClearPoints - baseMultiplied;
    const allClearBonus = placeResult.isAllClear ? config.allClearBonus : 0;
    const rawTotal = placementPoints + lineClearPoints + allClearBonus + goldBonus;
    const totalPoints = scoreMult === 1 ? rawTotal : Math.round(rawTotal * scoreMult);

    return {
      nextState: { comboCount, movesSinceLastClear: 0 },
      breakdown: {
        placed: true, placementPoints, lineClearBasePoints, multiLineBonusPoints, lineClearPoints,
        allClearBonus, goldBonus, totalPoints, comboCount, comboMultiplier,
        comboActive: true, comboBroken: false, didTriggerComboHit: comboCount >= 2,
      },
    };
  }

  let comboCount = prevState.comboCount;
  let movesSinceLastClear = prevState.movesSinceLastClear;
  let comboBroken = false;

  if (comboCount > 0) {
    movesSinceLastClear += 1;
    if (movesSinceLastClear > graceMoves) {
      comboCount = 0;
      movesSinceLastClear = 0;
      comboBroken = true;
    }
  }

  const rawIdleTotal = placementPoints + goldBonus;
  const totalPoints = scoreMult === 1 ? rawIdleTotal : Math.round(rawIdleTotal * scoreMult);
  return {
    nextState: { comboCount, movesSinceLastClear },
    breakdown: {
      placed: true, placementPoints, lineClearBasePoints: 0, multiLineBonusPoints: 0, lineClearPoints: 0,
      allClearBonus: 0, goldBonus, totalPoints, comboCount, comboMultiplier: 1,
      comboActive: comboCount > 0, comboBroken, didTriggerComboHit: false,
    },
  };
}

export class ScoreTracker {
  private readonly config: ScoringConfig;
  private stageScore = 0;
  private runScore = 0;
  private comboCount = 0;
  private movesSinceLastClear = 0;
  private maxComboInStage = 0;

  constructor(config: ScoringConfig = SCORING_CONFIG) {
    this.config = config;
  }

  recordPlacement(placeResult: PlaceResult, modifiers?: ScoringModifiers): ScoreBreakdown {
    const { nextState, breakdown } = evaluateMoveScore(
      placeResult,
      { comboCount: this.comboCount, movesSinceLastClear: this.movesSinceLastClear },
      modifiers,
      this.config,
    );

    if (!breakdown.placed) {
      return breakdown;
    }

    this.comboCount = nextState.comboCount;
    this.movesSinceLastClear = nextState.movesSinceLastClear;
    if (this.comboCount > this.maxComboInStage) {
      this.maxComboInStage = this.comboCount;
    }
    this.stageScore += breakdown.totalPoints;
    this.runScore += breakdown.totalPoints;

    return breakdown;
  }

  addBonusPoints(points: number): number {
    if (!Number.isFinite(points) || points <= 0) return 0;
    const rounded = Math.round(points);
    this.stageScore += rounded;
    this.runScore += rounded;
    return rounded;
  }

  completeStage(stageNumber: number, bonusMultiplier = 1): StageCompletionSummary {
    const mult = Number.isFinite(bonusMultiplier) && bonusMultiplier > 0 ? bonusMultiplier : 1;
    const stageBonus = Math.round(calculateStageClearBonus(stageNumber, this.config) * mult);
    this.runScore += stageBonus;
    return {
      stageNumber,
      stageScore: this.stageScore,
      stageBonus,
      runScore: this.runScore,
    };
  }

  startNewStage(): void {
    this.stageScore = 0;
    this.comboCount = 0;
    this.movesSinceLastClear = 0;
    this.maxComboInStage = 0;
  }

  resetRun(): void {
    this.runScore = 0;
    this.startNewStage();
  }

  getState(): ScoreTrackerState {
    return {
      stageScore: this.stageScore,
      runScore: this.runScore,
      comboCount: this.comboCount,
      movesSinceLastClear: this.movesSinceLastClear,
      maxComboInStage: this.maxComboInStage,
    };
  }

  setState(state: ScoreTrackerState): void {
    this.stageScore = state.stageScore;
    this.runScore = state.runScore;
    this.comboCount = state.comboCount;
    this.movesSinceLastClear = state.movesSinceLastClear;
    this.maxComboInStage = state.maxComboInStage;
  }
}
