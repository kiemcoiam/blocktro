import {
  BOARD_CELL_COUNT,
  BOARD_SIZE,
  TILE_COLORS,
  TRAY_SIZE,
  type PieceDefinition,
  type PieceInstance,
  type TileColorId,
} from '../shared/types';
import type { Board } from './board';
import { PIECE_CATALOG, pickRandomPieceDef } from './pieces';
import type { Rng } from './rng';

export interface SpawnerConfig {
  readonly earlyOccupancyMax: number;
  readonly midOccupancyMax: number;
  readonly highPressureOccupancyMax: number;
  readonly heavyPieceCellThreshold: number;
  readonly maxHeavyEarly: number;
  readonly maxHeavyMid: number;
  readonly lineClearAssistMultiplier: number;
  readonly duplicateDefPenalty: number;
  readonly smallPieceWeightMultiplier?: number;
  readonly heavyPieceWeightMultiplier?: number;
}

export const DEFAULT_SPAWNER_CONFIG: SpawnerConfig = {
  earlyOccupancyMax: 0.45,
  midOccupancyMax: 0.72,
  highPressureOccupancyMax: 0.82,
  heavyPieceCellThreshold: 5,
  maxHeavyEarly: 2,
  maxHeavyMid: 1,
  lineClearAssistMultiplier: 1.75,
  duplicateDefPenalty: 0.15,
};

interface TierPolicy { readonly guaranteedSlots: number; readonly maxHeavy: number; readonly assistLineClear: boolean; }
interface PieceProfile { readonly rowCounts: Uint8Array; readonly colCounts: Uint8Array; readonly maxRowCount: number; readonly maxColCount: number; }
interface BoardEmptyCounts { readonly rowEmpty: Uint8Array; readonly colEmpty: Uint8Array; readonly minRowEmpty: number; readonly minColEmpty: number; }

const PIECE_PROFILES: ReadonlyMap<string, PieceProfile> = new Map(
  PIECE_CATALOG.map((piece) => {
    const rowCounts = new Uint8Array(piece.height);
    const colCounts = new Uint8Array(piece.width);
    let maxRowCount = 0;
    let maxColCount = 0;
    for (const cell of piece.cells) {
      const r = (rowCounts[cell.row] ?? 0) + 1;
      const c = (colCounts[cell.col] ?? 0) + 1;
      rowCounts[cell.row] = r;
      colCounts[cell.col] = c;
      if (r > maxRowCount) maxRowCount = r;
      if (c > maxColCount) maxColCount = c;
    }
    return [piece.id, { rowCounts, colCounts, maxRowCount, maxColCount }];
  }),
);

function computeBoardEmptyCounts(board: Board): BoardEmptyCounts {
  const rowEmpty = new Uint8Array(BOARD_SIZE);
  const colEmpty = new Uint8Array(BOARD_SIZE);
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      if (board.getCell(r, c) === 0) {
        rowEmpty[r] = (rowEmpty[r] ?? 0) + 1;
        colEmpty[c] = (colEmpty[c] ?? 0) + 1;
      }
    }
  }
  let minRowEmpty = BOARD_SIZE + 1;
  let minColEmpty = BOARD_SIZE + 1;
  for (let i = 0; i < BOARD_SIZE; i += 1) {
    const re = rowEmpty[i]!;
    const ce = colEmpty[i]!;
    if (re > 0 && re < minRowEmpty) minRowEmpty = re;
    if (ce > 0 && ce < minColEmpty) minColEmpty = ce;
  }
  return { rowEmpty, colEmpty, minRowEmpty, minColEmpty };
}

function countClearedLinesAt(
  profile: PieceProfile,
  empty: BoardEmptyCounts,
  originRow: number,
  originCol: number,
): number {
  let lines = 0;
  for (let dr = 0; dr < profile.rowCounts.length; dr += 1) {
    const need = profile.rowCounts[dr]!;
    if (need > 0 && need === empty.rowEmpty[originRow + dr]) lines += 1;
  }
  for (let dc = 0; dc < profile.colCounts.length; dc += 1) {
    const need = profile.colCounts[dc]!;
    if (need > 0 && need === empty.colEmpty[originCol + dc]) lines += 1;
  }
  return lines;
}

function getTierPolicy(occupancy: number, config: SpawnerConfig): TierPolicy {
  if (occupancy < config.earlyOccupancyMax) return { guaranteedSlots: 2, maxHeavy: config.maxHeavyEarly, assistLineClear: false };
  if (occupancy < config.midOccupancyMax) return { guaranteedSlots: 2, maxHeavy: config.maxHeavyMid, assistLineClear: true };
  if (occupancy < config.highPressureOccupancyMax) return { guaranteedSlots: 1, maxHeavy: config.maxHeavyMid, assistLineClear: true };
  return { guaranteedSlots: 0, maxHeavy: TRAY_SIZE, assistLineClear: false };
}

function canPieceClearAnyLine(board: Board, piece: PieceDefinition, empty: BoardEmptyCounts): boolean {
  const profile = PIECE_PROFILES.get(piece.id);
  if (!profile || (profile.maxRowCount < empty.minRowEmpty && profile.maxColCount < empty.minColEmpty)) {
    return false;
  }
  for (let row = 0; row <= BOARD_SIZE - piece.height; row += 1) {
    for (let col = 0; col <= BOARD_SIZE - piece.width; col += 1) {
      if (countClearedLinesAt(profile, empty, row, col) > 0 && board.canPlacePiece(piece, row, col)) {
        return true;
      }
    }
  }
  return false;
}

function findRepresentativePlacement(
  board: Board,
  piece: PieceDefinition,
  empty: BoardEmptyCounts,
): { readonly row: number; readonly col: number } | null {
  const profile = PIECE_PROFILES.get(piece.id);
  const canClear =
    profile !== undefined &&
    (profile.maxRowCount >= empty.minRowEmpty || profile.maxColCount >= empty.minColEmpty);
  let bestRow = -1;
  let bestCol = -1;
  let bestLines = -1;

  for (let row = 0; row <= BOARD_SIZE - piece.height; row += 1) {
    for (let col = 0; col <= BOARD_SIZE - piece.width; col += 1) {
      const lines = canClear ? countClearedLinesAt(profile, empty, row, col) : 0;
      if (bestLines >= 0 && lines <= bestLines) continue;
      if (!board.canPlacePiece(piece, row, col)) continue;
      bestRow = row;
      bestCol = col;
      bestLines = lines;
      if (!canClear) return { row: bestRow, col: bestCol };
    }
  }
  return bestRow >= 0 ? { row: bestRow, col: bestCol } : null;
}

function pickWeightedCandidate(
  candidates: readonly PieceDefinition[],
  board: Board,
  empty: BoardEmptyCounts,
  chosenIds: ReadonlySet<string>,
  assistLineClear: boolean,
  config: SpawnerConfig,
  rng: Rng,
): PieceDefinition {
  const weighted = candidates.map((piece) => {
    let weight = piece.weight;
    if (piece.cellCount <= 3 && config.smallPieceWeightMultiplier) weight *= config.smallPieceWeightMultiplier;
    if (piece.cellCount >= config.heavyPieceCellThreshold && config.heavyPieceWeightMultiplier) weight *= config.heavyPieceWeightMultiplier;
    if (chosenIds.has(piece.id)) weight *= config.duplicateDefPenalty;
    if (assistLineClear && canPieceClearAnyLine(board, piece, empty)) {
      weight *= config.lineClearAssistMultiplier;
    }
    return { piece, weight };
  });
  return rng.pickWeighted(weighted, (entry) => entry.weight).piece;
}

function pickDistinctColors(rng: Rng, count: number): TileColorId[] {
  const palette = rng.shuffle(TILE_COLORS);
  return Array.from({ length: count }, (_, i) => palette[i % palette.length] as TileColorId);
}

/**
 * Stateless smart tray generator.
 * Uses 1-step sequential simulation to prevent unfair early/mid-game deadlocks
 * while preserving genuine endgame tension once the board is nearly full.
 */
export function spawnSmartTray(
  board: Board,
  rng: Rng,
  startInstanceId = 1,
  config: SpawnerConfig = DEFAULT_SPAWNER_CONFIG,
): PieceInstance[] {
  const policy = getTierPolicy(board.getOccupiedCount() / BOARD_CELL_COUNT, config);
  const simBoard = board.clone();
  const origEmpty = computeBoardEmptyCounts(board);
  let simEmpty = origEmpty;

  const chosenDefs: PieceDefinition[] = [];
  const chosenIds = new Set<string>();
  let heavyCount = 0;

  for (let slot = 0; slot < TRAY_SIZE; slot += 1) {
    let candidates: readonly PieceDefinition[] = PIECE_CATALOG;
    let evalBoard = simBoard;
    let evalEmpty = simEmpty;

    if (slot < policy.guaranteedSlots) {
      const simFitting = PIECE_CATALOG.filter((piece) => simBoard.canFitPiece(piece));
      if (simFitting.length > 0) {
        candidates = simFitting;
      } else {
        const origFitting = PIECE_CATALOG.filter((piece) => board.canFitPiece(piece));
        candidates = origFitting.length > 0 ? origFitting : PIECE_CATALOG;
        evalBoard = board;
        evalEmpty = origEmpty;
      }
    }

    if (heavyCount >= policy.maxHeavy) {
      const lighter = candidates.filter((piece) => piece.cellCount < config.heavyPieceCellThreshold);
      if (lighter.length > 0) candidates = lighter;
    }

    const picked = pickWeightedCandidate(
      candidates,
      evalBoard,
      evalEmpty,
      chosenIds,
      policy.assistLineClear && slot < policy.guaranteedSlots,
      config,
      rng,
    );

    chosenDefs.push(picked);
    chosenIds.add(picked.id);
    if (picked.cellCount >= config.heavyPieceCellThreshold) heavyCount += 1;

    if (slot + 1 < policy.guaranteedSlots) {
      const placement = findRepresentativePlacement(simBoard, picked, simEmpty);
      if (placement) {
        simBoard.placePiece(picked, placement.row, placement.col, 1);
        simEmpty = computeBoardEmptyCounts(simBoard);
      }
    }
  }

  const orderedDefs = rng.shuffle(chosenDefs);
  const colors = pickDistinctColors(rng, TRAY_SIZE);
  return orderedDefs.map((def, index) => ({
    instanceId: startInstanceId + index,
    defId: def.id,
    colorId: colors[index] as TileColorId,
  }));
}

/** Unassisted weighted random tray generator (baseline for simulation benchmarks). */
export function spawnNaiveTray(rng: Rng, startInstanceId = 1): PieceInstance[] {
  const colors = pickDistinctColors(rng, TRAY_SIZE);
  return Array.from({ length: TRAY_SIZE }, (_, i) => ({
    instanceId: startInstanceId + i,
    defId: pickRandomPieceDef(rng).id,
    colorId: colors[i] as TileColorId,
  }));
}

export class PieceSpawner {
  private readonly config: SpawnerConfig;
  private nextInstanceId: number;

  constructor(config: SpawnerConfig = DEFAULT_SPAWNER_CONFIG, startInstanceId = 1) {
    if (!Number.isInteger(startInstanceId) || startInstanceId < 1) {
      throw new RangeError(`startInstanceId must be a positive integer, got ${startInstanceId}`);
    }
    this.config = config;
    this.nextInstanceId = startInstanceId;
  }

  getNextInstanceId(): number { return this.nextInstanceId; }

  setNextInstanceId(id: number): void {
    if (!Number.isInteger(id) || id < 1) throw new RangeError(`nextInstanceId must be a positive integer, got ${id}`);
    this.nextInstanceId = id;
  }

  spawnTray(board: Board, rng: Rng): PieceInstance[] {
    const tray = spawnSmartTray(board, rng, this.nextInstanceId, this.config);
    this.nextInstanceId += tray.length;
    return tray;
  }

  spawnNaive(rng: Rng): PieceInstance[] {
    const tray = spawnNaiveTray(rng, this.nextInstanceId);
    this.nextInstanceId += tray.length;
    return tray;
  }
}
