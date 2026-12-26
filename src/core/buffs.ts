import {
  BOARD_SIZE,
  CELL_CORE,
  CELL_EMPTY,
  CELL_GOLD,
  type BombResult,
  type BuffId,
  type BuffSnapshot,
  type BuffStack,
  type CellCoord,
  type ObjectiveModifiers,
} from '../shared/types';
import { isInBounds, type Board } from './board';
import type { Rng } from './rng';
import { SCORING_CONFIG, type ScoringModifiers } from './scoring';

export const MAX_BUFF_SLOTS = 5;
export const MAX_BUFF_LEVEL = 5;
export const MIDAS_MOVE_INTERVAL = 5;
export const COMBO_AMPLIFIER_STEP = 0.5;
export const LINE_SHARPER_STEP = 0.4;
export const TIME_WARP_EXTRA_SECONDS = 15;
export const TIME_WARP_EXTRA_MOVES = 3;

export const ALL_BUFF_IDS: readonly BuffId[] = [
  'COMBO_AMPLIFIER', 'REROLL_TRAY', 'TIME_WARP', 'LINE_SHARPER', 'SAFETY_BOMB', 'GOLDEN_TOUCH',
];

export interface BuffDefinition {
  readonly id: BuffId;
  readonly name: string;
  readonly shortTag: string;
  readonly accentHex: string;
  readonly accentColor: number;
  readonly description: string;
  readonly stackHint: string;
}

export const BUFF_DEFINITIONS: Readonly<Record<BuffId, BuffDefinition>> = {
  COMBO_AMPLIFIER: {
    id: 'COMBO_AMPLIFIER', name: 'OVERDRIVE', shortTag: 'OVR', accentHex: '#ff3d8b', accentColor: 0xff3d8b,
    description: '+0.5x added to every Combo Multiplier step.', stackHint: '+0.5x per level',
  },
  REROLL_TRAY: {
    id: 'REROLL_TRAY', name: 'FRESH HAND', shortTag: 'RRL', accentHex: '#3bf0ff', accentColor: 0x3bf0ff,
    description: 'Unlocks REROLL (1 free tray swap per stage).', stackHint: '+1 charge / stage',
  },
  TIME_WARP: {
    id: 'TIME_WARP', name: 'CHRONO CHIP', shortTag: 'TIM', accentHex: '#9d4edd', accentColor: 0x9d4edd,
    description: '+15s on BEAT THE CLOCK & +3 moves on LINE HUNTER.', stackHint: '+15s / +3 moves per level',
  },
  LINE_SHARPER: {
    id: 'LINE_SHARPER', name: 'PRISM EDGE', shortTag: 'PRS', accentHex: '#2ce68a', accentColor: 0x2ce68a,
    description: '+40% bonus points on 2+ simultaneous line clears.', stackHint: '+40% per level',
  },
  SAFETY_BOMB: {
    id: 'SAFETY_BOMB', name: 'NOVA BLAST', shortTag: 'BMB', accentHex: '#ff5a47', accentColor: 0xff5a47,
    description: 'Unlocks 3x3 BOMB (1 free blast per stage when stuck).', stackHint: '+1 charge / stage',
  },
  GOLDEN_TOUCH: {
    id: 'GOLDEN_TOUCH', name: 'MIDAS CIRCUIT', shortTag: 'MDS', accentHex: '#ffc857', accentColor: 0xffc857,
    description: 'Every 5 moves, turns a tile Gold (+150 pts when cleared).', stackHint: '+1 Gold tile per trigger',
  },
};

export interface GrantBuffOptions {
  readonly bypassSlotCap?: boolean;
  readonly grantImmediateCharge?: boolean;
}

export interface GrantBuffResult {
  readonly granted: boolean;
  readonly level: number;
}

export function isBuffId(value: unknown): value is BuffId {
  return typeof value === 'string' && (ALL_BUFF_IDS as readonly string[]).includes(value);
}

export function getBuffDefinition(id: BuffId): BuffDefinition {
  return BUFF_DEFINITIONS[id];
}

/** Returns clamped board cells inside a `(2*radius+1) x (2*radius+1)` square centered at `(centerRow, centerCol)`. */
export function getBombFootprint(centerRow: number, centerCol: number, radius = 1): CellCoord[] {
  if (!isInBounds(centerRow, centerCol)) return [];
  const cells: CellCoord[] = [];
  const minR = Math.max(0, centerRow - radius);
  const maxR = Math.min(BOARD_SIZE - 1, centerRow + radius);
  const minC = Math.max(0, centerCol - radius);
  const maxC = Math.min(BOARD_SIZE - 1, centerCol + radius);
  for (let r = minR; r <= maxR; r += 1) {
    for (let c = minC; c <= maxC; c += 1) cells.push({ row: r, col: c });
  }
  return cells;
}

/** Detonates a 3x3 area on the board. Rejects empty footprints so players never waste a charge on empty space. */
export function detonateBoardArea(board: Board, centerRow: number, centerCol: number, radius = 1): BombResult {
  const footprint = getBombFootprint(centerRow, centerCol, radius);
  if (footprint.length === 0) {
    return {
      detonated: false, centerRow, centerCol, destroyedCells: [],
      clearedCoreCount: 0, clearedGoldCount: 0, bonusPoints: 0,
      remainingCoreCount: board.getCoreCount(), isAllClear: board.isEmpty(),
    };
  }
  const destroyedCells: CellCoord[] = [];
  let clearedCoreCount = 0;
  let clearedGoldCount = 0;
  for (let i = 0; i < footprint.length; i += 1) {
    const cell = footprint[i]!;
    const value = board.getCell(cell.row, cell.col);
    if (value === CELL_EMPTY) continue;
    if (value === CELL_CORE) clearedCoreCount += 1;
    else if (value === CELL_GOLD) clearedGoldCount += 1;
    board.setCell(cell.row, cell.col, CELL_EMPTY);
    destroyedCells.push(cell);
  }
  return {
    detonated: destroyedCells.length > 0, centerRow, centerCol, destroyedCells,
    clearedCoreCount, clearedGoldCount, bonusPoints: clearedGoldCount * SCORING_CONFIG.goldTileBonus,
    remainingCoreCount: board.getCoreCount(), isAllClear: board.isEmpty(),
  };
}

/** Deterministically turns up to `count` normal color tiles (1..6) into CELL_GOLD without overwriting CORE or GOLD. */
export function gildRandomBoardCells(board: Board, count: number, rng: Rng): CellCoord[] {
  if (!Number.isInteger(count) || count <= 0) return [];
  const candidates: CellCoord[] = [];
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      const val = board.getCell(r, c);
      if (val >= 1 && val <= 6) candidates.push({ row: r, col: c });
    }
  }
  if (candidates.length === 0) return [];
  const chosen = rng.shuffle(candidates).slice(0, Math.min(count, candidates.length));
  for (let i = 0; i < chosen.length; i += 1) board.setCell(chosen[i]!.row, chosen[i]!.col, CELL_GOLD);
  return chosen;
}

export class BuffManager {
  private readonly levels = new Map<BuffId, number>();
  private readonly order: BuffId[] = [];
  private rerollCharges = 0;
  private bombCharges = 0;
  private midasMoveCounter = 0;
  private pendingChoices: BuffId[] = [];

  reset(): void {
    this.levels.clear(); this.order.length = 0;
    this.rerollCharges = 0; this.bombCharges = 0; this.midasMoveCounter = 0; this.pendingChoices = [];
  }

  getLevel(id: BuffId): number { return this.levels.get(id) ?? 0; }
  getOwnedCount(): number { return this.order.length; }
  getRerollCharges(): number { return this.rerollCharges; }
  getBombCharges(): number { return this.bombCharges; }
  getMidasMoveCounter(): number { return this.midasMoveCounter; }
  getPendingChoices(): readonly BuffId[] { return this.pendingChoices; }
  hasRescueCharge(): boolean { return this.rerollCharges > 0 || this.bombCharges > 0; }
  getStacks(): BuffStack[] { return this.order.map((id) => ({ id, level: this.levels.get(id) ?? 1 })); }

  grantBuff(id: BuffId, options: GrantBuffOptions = {}): GrantBuffResult {
    const current = this.levels.get(id) ?? 0;
    if (current >= MAX_BUFF_LEVEL) return { granted: false, level: current };
    if (current === 0 && !options.bypassSlotCap && this.order.length >= MAX_BUFF_SLOTS) return { granted: false, level: 0 };
    const nextLevel = current + 1;
    if (current === 0) this.order.push(id);
    this.levels.set(id, nextLevel);
    if (options.grantImmediateCharge) {
      if (id === 'REROLL_TRAY') this.rerollCharges += 1;
      else if (id === 'SAFETY_BOMB') this.bombCharges += 1;
    }
    return { granted: true, level: nextLevel };
  }

  getScoringModifiers(base?: ScoringModifiers): ScoringModifiers {
    return {
      comboMultiplierBonus: (base?.comboMultiplierBonus ?? 0) + this.getLevel('COMBO_AMPLIFIER') * COMBO_AMPLIFIER_STEP,
      multiLineBonusRate: (base?.multiLineBonusRate ?? 0) + this.getLevel('LINE_SHARPER') * LINE_SHARPER_STEP,
    };
  }

  getObjectiveModifiers(base?: ObjectiveModifiers): ObjectiveModifiers {
    const warpLevel = this.getLevel('TIME_WARP');
    return {
      extraTimeSeconds: (base?.extraTimeSeconds ?? 0) + warpLevel * TIME_WARP_EXTRA_SECONDS,
      extraMoves: (base?.extraMoves ?? 0) + warpLevel * TIME_WARP_EXTRA_MOVES,
    };
  }

  resetStageCharges(): void {
    this.rerollCharges = this.getLevel('REROLL_TRAY');
    this.bombCharges = this.getLevel('SAFETY_BOMB');
    this.pendingChoices = [];
  }

  consumeReroll(): boolean {
    if (this.rerollCharges <= 0) return false;
    this.rerollCharges -= 1;
    return true;
  }

  consumeBomb(): boolean {
    if (this.bombCharges <= 0) return false;
    this.bombCharges -= 1;
    return true;
  }

  rollChoices(rng: Rng, count = 3): BuffId[] {
    const pool = this.order.length < MAX_BUFF_SLOTS ? ALL_BUFF_IDS : this.order;
    const eligible = pool.filter((id) => this.getLevel(id) < MAX_BUFF_LEVEL);
    this.pendingChoices = rng.shuffle(eligible).slice(0, Math.min(count, eligible.length));
    return [...this.pendingChoices];
  }

  clearPendingChoices(): void { this.pendingChoices = []; }

  tickMidasAfterPlacement(board: Board, rng: Rng): CellCoord[] {
    const level = this.getLevel('GOLDEN_TOUCH');
    if (level <= 0) return [];
    this.midasMoveCounter += 1;
    if (this.midasMoveCounter < MIDAS_MOVE_INTERVAL) return [];
    this.midasMoveCounter = 0;
    return gildRandomBoardCells(board, level, rng);
  }

  exportSnapshot(): BuffSnapshot {
    return {
      stacks: this.getStacks(), rerollCharges: this.rerollCharges, bombCharges: this.bombCharges,
      midasMoveCounter: this.midasMoveCounter, pendingChoices: [...this.pendingChoices],
    };
  }

  importSnapshot(snapshot: BuffSnapshot): void {
    this.reset();
    for (let i = 0; i < snapshot.stacks.length; i += 1) {
      const entry = snapshot.stacks[i]!;
      this.order.push(entry.id);
      this.levels.set(entry.id, entry.level);
    }
    this.rerollCharges = snapshot.rerollCharges;
    this.bombCharges = snapshot.bombCharges;
    this.midasMoveCounter = snapshot.midasMoveCounter;
    this.pendingChoices = [...snapshot.pendingChoices];
  }
}
