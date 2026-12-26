import {
  BOARD_SIZE,
  CELL_EMPTY,
  CELL_GOLD,
  TILE_COLORS,
  type CellCoord,
  type DifficultyMode,
  type ObjectiveType,
  type SpawnerModifiers,
  type StageIntensity,
  type TileColorId,
} from '../shared/types';
import type { Board } from './board';
import type { Rng } from './rng';
import { DEFAULT_SPAWNER_CONFIG, type SpawnerConfig } from './spawner';

export const DEFAULT_DIFFICULTY: DifficultyMode = 'NORMAL';
export const ALL_DIFFICULTY_MODES: readonly DifficultyMode[] = Object.freeze(['NORMAL', 'HARD']);
export const DEFAULT_STAGE_INTENSITY: StageIntensity = 'STANDARD';
export const ALL_STAGE_INTENSITIES: readonly StageIntensity[] = Object.freeze(['CHILL', 'STANDARD', 'SPICY']);
export const BOSS_STAGE_INTERVAL = 3;
export const BOSS_STAGE_BONUS_MULTIPLIER = 1.5;

export function getBossClearBonusMultiplier(isBoss: boolean): number {
  return isBoss ? BOSS_STAGE_BONUS_MULTIPLIER : 1;
}

export interface StageIntensityProfile {
  readonly intensity: StageIntensity;
  readonly targetScale: number;
  readonly timeDeltaSeconds: number;
  readonly moveDelta: number;
  readonly obstacleBase: number;
  readonly obstacleMax: number;
  readonly stageBonusMultiplier: number;
  readonly spawnerShift: number;
}

export const STAGE_INTENSITY_PROFILES: Readonly<Record<StageIntensity, StageIntensityProfile>> = Object.freeze({
  CHILL: Object.freeze({
    intensity: 'CHILL', targetScale: 0.85, timeDeltaSeconds: 6, moveDelta: 2,
    obstacleBase: 0, obstacleMax: 2, stageBonusMultiplier: 1.0, spawnerShift: -0.015,
  }),
  STANDARD: Object.freeze({
    intensity: 'STANDARD', targetScale: 1.0, timeDeltaSeconds: 0, moveDelta: 0,
    obstacleBase: 2, obstacleMax: 5, stageBonusMultiplier: 1.15, spawnerShift: 0.02,
  }),
  SPICY: Object.freeze({
    intensity: 'SPICY', targetScale: 1.2, timeDeltaSeconds: -5, moveDelta: -1,
    obstacleBase: 4, obstacleMax: 7, stageBonusMultiplier: 1.35, spawnerShift: 0.055,
  }),
});

export interface DifficultyProfile {
  readonly mode: DifficultyMode;
  readonly scoreMultiplier: number;
  readonly timeDeltaSeconds: number;
  readonly moveDelta: number;
  readonly obstacleStartStage: number;
  readonly stageBonusMultiplier: number;
  readonly spawnerTensionShift: number;
}

export const DIFFICULTY_PROFILES: Readonly<Record<DifficultyMode, DifficultyProfile>> = Object.freeze({
  NORMAL: Object.freeze({ mode: 'NORMAL', scoreMultiplier: 1.0, timeDeltaSeconds: 0, moveDelta: 0, obstacleStartStage: 4, stageBonusMultiplier: 1.0, spawnerTensionShift: 0 }),
  HARD: Object.freeze({ mode: 'HARD', scoreMultiplier: 1.25, timeDeltaSeconds: -8, moveDelta: -2, obstacleStartStage: 2, stageBonusMultiplier: 1.5, spawnerTensionShift: 0.08 }),
});

export const isDifficultyMode = (value: unknown): value is DifficultyMode => value === 'NORMAL' || value === 'HARD';
export const isStageIntensity = (value: unknown): value is StageIntensity => value === 'CHILL' || value === 'STANDARD' || value === 'SPICY';
export const getStageIntensityProfile = (intensity: StageIntensity): StageIntensityProfile => STAGE_INTENSITY_PROFILES[intensity];
export const getStageIntensityBonusMultiplier = (intensity: StageIntensity): number => STAGE_INTENSITY_PROFILES[intensity].stageBonusMultiplier;
export const getDifficultyProfile = (mode: DifficultyMode): DifficultyProfile => DIFFICULTY_PROFILES[mode];
export const isBossStage = (stageNumber: number): boolean => Number.isInteger(stageNumber) && stageNumber >= BOSS_STAGE_INTERVAL && stageNumber % BOSS_STAGE_INTERVAL === 0;
export const getStageClearBonusMultiplier = (mode: DifficultyMode): number => DIFFICULTY_PROFILES[mode].stageBonusMultiplier;

/** Wave-paced intensity across 3-stage cycles (Post-Boss breather -> Mid-cycle ramp -> Boss climax). */
export function rollStageIntensity(
  stageNumber: number,
  difficulty: DifficultyMode,
  rng: Rng,
  previousIntensity: StageIntensity | null = null,
): StageIntensity {
  const safeStage = Math.max(1, Math.floor(stageNumber));
  if (safeStage === 1) return 'CHILL';
  const r = rng.next();
  if (safeStage === 2) {
    return difficulty === 'HARD' ? (r < 0.3 ? 'CHILL' : r < 0.85 ? 'STANDARD' : 'SPICY') : (r < 0.65 ? 'CHILL' : 'STANDARD');
  }
  const cyclePos = safeStage % BOSS_STAGE_INTERVAL;
  let rolled: StageIntensity;
  if (cyclePos === 0) {
    rolled = difficulty === 'HARD' || safeStage >= 9 ? 'SPICY' : r < 0.45 ? 'STANDARD' : 'SPICY';
  } else if (cyclePos === 1) {
    rolled = difficulty === 'HARD' ? (r < 0.35 ? 'CHILL' : r < 0.9 ? 'STANDARD' : 'SPICY') : (r < 0.6 ? 'CHILL' : 'STANDARD');
  } else {
    rolled = difficulty === 'HARD' ? (r < 0.4 ? 'STANDARD' : 'SPICY') : (r < 0.15 ? 'CHILL' : r < 0.6 ? 'STANDARD' : 'SPICY');
  }
  if (safeStage >= 4 && previousIntensity === 'CHILL' && rolled === 'CHILL') rolled = 'STANDARD';
  else if (difficulty === 'NORMAL' && cyclePos !== 0 && previousIntensity === 'SPICY' && rolled === 'SPICY') rolled = 'STANDARD';
  return rolled;
}

/**
 * Computes Smart Spawner parameters from difficulty + randomly rolled StageIntensity.
 * Keeps Stage 1 NORMAL gentle while letting Stage 3+ vary naturally between CHILL and SPICY.
 */
export function getStageSpawnerConfig(
  stageNumber: number,
  difficulty: DifficultyMode,
  modifiers?: SpawnerModifiers,
  intensity: StageIntensity = stageNumber <= 1 ? 'CHILL' : DEFAULT_STAGE_INTENSITY,
): SpawnerConfig {
  const safeStage = Math.max(1, Math.floor(stageNumber));
  const profile = DIFFICULTY_PROFILES[difficulty];
  const intProfile = STAGE_INTENSITY_PROFILES[intensity];
  const gentleShift = safeStage === 1 ? 0 : Math.min(0.11, (safeStage - 1) * 0.011);
  const shift = Math.max(0, profile.spawnerTensionShift + (safeStage === 1 ? 0 : intProfile.spawnerShift) + gentleShift);

  return {
    earlyOccupancyMax: Math.max(0.24, Number((DEFAULT_SPAWNER_CONFIG.earlyOccupancyMax - shift).toFixed(3))),
    midOccupancyMax: Math.max(0.5, Number((DEFAULT_SPAWNER_CONFIG.midOccupancyMax - shift).toFixed(3))),
    highPressureOccupancyMax: Math.max(0.64, Number((DEFAULT_SPAWNER_CONFIG.highPressureOccupancyMax - shift).toFixed(3))),
    heavyPieceCellThreshold: DEFAULT_SPAWNER_CONFIG.heavyPieceCellThreshold,
    maxHeavyEarly: difficulty === 'HARD' && intensity === 'SPICY' ? 3 : DEFAULT_SPAWNER_CONFIG.maxHeavyEarly,
    maxHeavyMid: intensity === 'SPICY' || (difficulty === 'HARD' && safeStage >= 3) ? 2 : DEFAULT_SPAWNER_CONFIG.maxHeavyMid,
    lineClearAssistMultiplier: Math.max(
      1.15,
      Number((DEFAULT_SPAWNER_CONFIG.lineClearAssistMultiplier - shift * 2.1 - (difficulty === 'HARD' ? 0.12 : 0)).toFixed(3)),
    ),
    duplicateDefPenalty: DEFAULT_SPAWNER_CONFIG.duplicateDefPenalty,
    smallPieceWeightMultiplier: modifiers?.smallPieceWeightMultiplier,
    heavyPieceWeightMultiplier: modifiers?.heavyPieceWeightMultiplier,
  };
}

export function getInitialObstacleCount(
  stageNumber: number,
  difficulty: DifficultyMode,
  objectiveType: ObjectiveType,
  intensity: StageIntensity = stageNumber <= 1 ? 'CHILL' : DEFAULT_STAGE_INTENSITY,
): number {
  const safeStage = Math.max(1, Math.floor(stageNumber));
  if (safeStage === 1) return 0;
  if (safeStage === 2 && difficulty === 'NORMAL') return 0;
  const intProfile = STAGE_INTENSITY_PROFILES[intensity];
  const depthBonus = intensity === 'CHILL' ? 0 : Math.min(3, Math.floor(safeStage / 4));
  let count = intProfile.obstacleBase + (difficulty === 'HARD' ? 2 : 0) + depthBonus;
  if (objectiveType === 'CORE_BREAKER') {
    count = Math.min(count, difficulty === 'HARD' ? 6 : 4);
  } else if (objectiveType === 'GOLD_RUSH' || objectiveType === 'SURVIVAL_WAVE' || objectiveType === 'BOSS_STORM') {
    count = Math.min(count, difficulty === 'HARD' ? 4 : 3);
  }
  return Math.min(intProfile.obstacleMax + (difficulty === 'HARD' ? 3 : 2), count);
}

function computeLineCounts(board: Board): { readonly rowCounts: Uint8Array; readonly colCounts: Uint8Array } {
  const rowCounts = new Uint8Array(BOARD_SIZE);
  const colCounts = new Uint8Array(BOARD_SIZE);
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      if (board.getCell(r, c) !== CELL_EMPTY) {
        rowCounts[r] = (rowCounts[r] ?? 0) + 1;
        colCounts[c] = (colCounts[c] ?? 0) + 1;
      }
    }
  }
  return { rowCounts, colCounts };
}

function collectSafeEmptyCells(
  board: Board,
  maxPerLine: number,
  avoidCenter2x2: boolean,
): CellCoord[] {
  const { rowCounts, colCounts } = computeLineCounts(board);
  const cells: CellCoord[] = [];
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    if ((rowCounts[r] ?? 0) >= maxPerLine) continue;
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      if ((colCounts[c] ?? 0) >= maxPerLine) continue;
      if (avoidCenter2x2 && (r === 3 || r === 4) && (c === 3 || c === 4)) continue;
      if (board.getCell(r, c) === CELL_EMPTY) cells.push({ row: r, col: c });
    }
  }
  return cells;
}

/**
 * Spawns deterministic pre-placed obstacle tiles in small fair clusters on higher stages.
 * Guarantees no row/column reaches >= 7 cells and preserves center breathing room.
 */
export function spawnStageObstacles(board: Board, count: number, rng: Rng): CellCoord[] {
  if (!Number.isInteger(count) || count <= 0) return [];
  const { rowCounts, colCounts } = computeLineCounts(board);
  const maxPerLine = 5;
  const placed: CellCoord[] = [];

  for (let i = 0; i < count; i += 1) {
    let candidates: CellCoord[] = [];
    if (placed.length > 0 && i % 2 === 1) {
      const anchor = placed[placed.length - 1]!;
      const neighbors: readonly CellCoord[] = [
        { row: anchor.row - 1, col: anchor.col },
        { row: anchor.row + 1, col: anchor.col },
        { row: anchor.row, col: anchor.col - 1 },
        { row: anchor.row, col: anchor.col + 1 },
      ];
      candidates = neighbors.filter(
        (n) =>
          n.row >= 0 && n.row < BOARD_SIZE && n.col >= 0 && n.col < BOARD_SIZE &&
          !((n.row === 3 || n.row === 4) && (n.col === 3 || n.col === 4)) &&
          board.getCell(n.row, n.col) === CELL_EMPTY &&
          (rowCounts[n.row] ?? 0) < maxPerLine &&
          (colCounts[n.col] ?? 0) < maxPerLine,
      );
    }
    if (candidates.length === 0) {
      candidates = collectSafeEmptyCells(board, maxPerLine, true);
    }
    if (candidates.length === 0) break;

    const chosen = rng.pick(candidates);
    const color = rng.pick(TILE_COLORS) as TileColorId;
    board.setCell(chosen.row, chosen.col, color);
    rowCounts[chosen.row] = (rowCounts[chosen.row] ?? 0) + 1;
    colCounts[chosen.col] = (colCounts[chosen.col] ?? 0) + 1;
    placed.push(chosen);
  }
  return placed;
}

/** Deterministically seeds Gold tiles onto empty board cells for GOLD_RUSH stages. */
export function spawnStageGoldTiles(board: Board, count: number, rng: Rng): CellCoord[] {
  if (!Number.isInteger(count) || count <= 0) return [];
  const { rowCounts, colCounts } = computeLineCounts(board);
  const candidates = rng.shuffle(collectSafeEmptyCells(board, 6, false));
  const placed: CellCoord[] = [];

  for (let i = 0; i < candidates.length && placed.length < count; i += 1) {
    const cell = candidates[i]!;
    if ((rowCounts[cell.row] ?? 0) >= 6 || (colCounts[cell.col] ?? 0) >= 6) continue;
    board.setCell(cell.row, cell.col, CELL_GOLD);
    rowCounts[cell.row] = (rowCounts[cell.row] ?? 0) + 1;
    colCounts[cell.col] = (colCounts[cell.col] ?? 0) + 1;
    placed.push(cell);
  }
  return placed;
}

/**
 * Drops hazard bricks during SURVIVAL_WAVE stages.
 * Never fills a row/column to 8/8 so hazard drops create genuine tension instead of free auto-clears.
 */
export function spawnHazardDropTiles(board: Board, count: number, rng: Rng): CellCoord[] {
  if (!Number.isInteger(count) || count <= 0) return [];
  const { rowCounts, colCounts } = computeLineCounts(board);
  const candidates = rng.shuffle(collectSafeEmptyCells(board, BOARD_SIZE - 1, false));
  const placed: CellCoord[] = [];

  for (let i = 0; i < candidates.length && placed.length < count; i += 1) {
    const cell = candidates[i]!;
    if ((rowCounts[cell.row] ?? 0) >= BOARD_SIZE - 1 || (colCounts[cell.col] ?? 0) >= BOARD_SIZE - 1) continue;
    const color = rng.pick(TILE_COLORS) as TileColorId;
    board.setCell(cell.row, cell.col, color);
    rowCounts[cell.row] = (rowCounts[cell.row] ?? 0) + 1;
    colCounts[cell.col] = (colCounts[cell.col] ?? 0) + 1;
    placed.push(cell);
  }
  return placed;
}
