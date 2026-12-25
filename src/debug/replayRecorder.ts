import { Board, isInBounds } from '../core/board';
import { getPieceById } from '../core/pieces';
import { createRng, normalizeSeed, type Rng } from '../core/rng';
import { ScoreTracker } from '../core/scoring';
import { PieceSpawner } from '../core/spawner';
import { BOARD_CELL_COUNT, TRAY_SIZE, type PieceDefinition, type PieceInstance } from '../shared/types';

export const REPLAY_FORMAT_VERSION = 1;

export type ReplaySlotIndex = 0 | 1 | 2;

export type ReplayCommand =
  | { readonly type: 'PLACE_PIECE'; readonly slotIndex: ReplaySlotIndex; readonly row: number; readonly col: number }
  | { readonly type: 'REDEAL_TRAY' }
  | { readonly type: 'CLEAR_BOARD' }
  | { readonly type: 'SPAWN_CORE'; readonly count: number };

export interface ReplayData {
  readonly version: typeof REPLAY_FORMAT_VERSION;
  readonly seed: number;
  readonly moves: readonly ReplayCommand[];
}

export interface ReplaySessionState {
  readonly seed: number;
  readonly board: Board;
  readonly rng: Rng;
  readonly spawner: PieceSpawner;
  readonly scoreTracker: ScoreTracker;
  readonly tray: (PieceInstance | null)[];
}

export interface ReplayExecutionResult extends ReplaySessionState {
  readonly appliedMoves: number;
  readonly failedAtStep: number | null;
  readonly hasAnyValidMove: boolean;
  readonly stateHash: string;
}

function isValidSlotIndex(value: unknown): value is ReplaySlotIndex {
  return value === 0 || value === 1 || value === 2;
}

function cloneCommand(command: ReplayCommand): ReplayCommand {
  switch (command.type) {
    case 'PLACE_PIECE':
      return { type: 'PLACE_PIECE', slotIndex: command.slotIndex, row: command.row, col: command.col };
    case 'SPAWN_CORE':
      return { type: 'SPAWN_CORE', count: command.count };
    case 'REDEAL_TRAY':
      return { type: 'REDEAL_TRAY' };
    case 'CLEAR_BOARD':
      return { type: 'CLEAR_BOARD' };
  }
}

function validateCommand(entry: unknown, index: number): ReplayCommand {
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
    throw new Error(`Invalid replay move at index ${index}: expected object`);
  }
  const raw = entry as Record<string, unknown>;
  switch (raw.type) {
    case 'PLACE_PIECE': {
      if (!isValidSlotIndex(raw.slotIndex)) throw new Error(`Invalid slotIndex at move #${index + 1}`);
      if (typeof raw.row !== 'number' || typeof raw.col !== 'number' || !isInBounds(raw.row, raw.col)) {
        throw new Error(`Out-of-bounds board coordinate at move #${index + 1}`);
      }
      return { type: 'PLACE_PIECE', slotIndex: raw.slotIndex, row: raw.row, col: raw.col };
    }
    case 'REDEAL_TRAY':
      return { type: 'REDEAL_TRAY' };
    case 'CLEAR_BOARD':
      return { type: 'CLEAR_BOARD' };
    case 'SPAWN_CORE': {
      if (typeof raw.count !== 'number' || !Number.isInteger(raw.count) || raw.count < 1 || raw.count > BOARD_CELL_COUNT) {
        throw new Error(`Invalid SPAWN_CORE count at move #${index + 1}`);
      }
      return { type: 'SPAWN_CORE', count: raw.count };
    }
    default:
      throw new Error(`Unknown replay command type "${String(raw.type)}" at move #${index + 1}`);
  }
}

export function parseReplayJson(rawJson: string): ReplayData {
  const trimmed = rawJson.trim();
  if (trimmed.length === 0) throw new Error('Replay JSON is empty');

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (error) {
    throw new Error(`Invalid JSON: ${error instanceof Error ? error.message : 'syntax error'}`);
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Replay payload must be a JSON object');
  }

  const record = parsed as Record<string, unknown>;
  if (record.version !== REPLAY_FORMAT_VERSION) {
    throw new Error(`Unsupported replay version: expected ${REPLAY_FORMAT_VERSION}, got ${String(record.version)}`);
  }

  const rawSeed = record.seed;
  const validNumberSeed = typeof rawSeed === 'number' && Number.isFinite(rawSeed);
  const validStringSeed = typeof rawSeed === 'string' && rawSeed.trim().length > 0;
  if (!validNumberSeed && !validStringSeed) {
    throw new Error('Replay seed must be a finite number or non-empty string');
  }

  if (!Array.isArray(record.moves)) throw new Error('Replay moves must be an array');

  const moves: ReplayCommand[] = new Array(record.moves.length);
  for (let i = 0; i < record.moves.length; i += 1) {
    moves[i] = validateCommand(record.moves[i], i);
  }

  return { version: REPLAY_FORMAT_VERSION, seed: normalizeSeed(rawSeed), moves };
}

export class ReplayRecorder {
  private seed: number;
  private moves: ReplayCommand[] = [];

  constructor(seed: number | string) {
    this.seed = normalizeSeed(seed);
  }

  reset(seed: number | string): void {
    this.seed = normalizeSeed(seed);
    this.moves = [];
  }

  getSeed(): number {
    return this.seed;
  }

  getMoveCount(): number {
    return this.moves.length;
  }

  getMoves(): readonly ReplayCommand[] {
    return this.moves;
  }

  recordPlacement(slotIndex: number, row: number, col: number): void {
    if (!isValidSlotIndex(slotIndex) || !isInBounds(row, col)) {
      throw new RangeError(`Invalid placement command: slot=${slotIndex}, (${row}, ${col})`);
    }
    this.moves.push({ type: 'PLACE_PIECE', slotIndex, row, col });
  }

  recordCommand(command: ReplayCommand): void {
    this.moves.push(cloneCommand(command));
  }

  toReplayData(): ReplayData {
    return { version: REPLAY_FORMAT_VERSION, seed: this.seed, moves: this.moves.map(cloneCommand) };
  }

  exportJson(pretty = false): string {
    return JSON.stringify(this.toReplayData(), null, pretty ? 2 : undefined);
  }

  loadReplayData(data: ReplayData): void {
    this.seed = normalizeSeed(data.seed);
    this.moves = data.moves.map(cloneCommand);
  }
}

function dealTrayInto(state: ReplaySessionState): void {
  const pieces = state.spawner.spawnTray(state.board, state.rng);
  for (let i = 0; i < TRAY_SIZE; i += 1) state.tray[i] = pieces[i] ?? null;
}

export function createReplaySession(seed: number | string): ReplaySessionState {
  const normalizedSeed = normalizeSeed(seed);
  const state: ReplaySessionState = {
    seed: normalizedSeed,
    board: new Board(),
    rng: createRng(normalizedSeed),
    spawner: new PieceSpawner(),
    scoreTracker: new ScoreTracker(),
    tray: [null, null, null],
  };
  dealTrayInto(state);
  return state;
}

export function applyReplayCommand(state: ReplaySessionState, command: ReplayCommand): boolean {
  switch (command.type) {
    case 'PLACE_PIECE': {
      const piece = state.tray[command.slotIndex];
      if (!piece) return false;
      const def = getPieceById(piece.defId);
      const result = state.board.placePiece(def, command.row, command.col, piece.colorId);
      if (!result.placed) return false;
      state.scoreTracker.recordPlacement(result);
      state.tray[command.slotIndex] = null;
      if (state.tray[0] === null && state.tray[1] === null && state.tray[2] === null) dealTrayInto(state);
      return true;
    }
    case 'REDEAL_TRAY':
      dealTrayInto(state);
      return true;
    case 'CLEAR_BOARD':
      state.board.clear();
      return true;
    case 'SPAWN_CORE':
      state.board.spawnCoreTiles(command.count, state.rng);
      return true;
  }
}

function hashInt(hash: number, value: number): number {
  return Math.imul(hash ^ (value >>> 0), 0x01000193) >>> 0;
}

export function computeSessionHash(state: ReplaySessionState): string {
  const score = state.scoreTracker.getState();
  let hash = 0x811c9dc5;
  for (const num of [
    state.seed, state.rng.getState(), state.spawner.getNextInstanceId(),
    score.stageScore, score.runScore, score.comboCount, score.movesSinceLastClear, score.maxComboInStage,
  ]) {
    hash = hashInt(hash, num);
  }

  const cells = state.board.toArray();
  for (let i = 0; i < cells.length; i += 1) hash = hashInt(hash, cells[i] ?? 0);

  for (let i = 0; i < TRAY_SIZE; i += 1) {
    const piece = state.tray[i];
    if (!piece) { hash = hashInt(hash, 0); continue; }
    hash = hashInt(hashInt(hash, piece.instanceId), piece.colorId);
    for (let j = 0; j < piece.defId.length; j += 1) hash = hashInt(hash, piece.defId.charCodeAt(j));
  }
  return hash.toString(16).padStart(8, '0');
}

export function executeReplay(replay: ReplayData): ReplayExecutionResult {
  const state = createReplaySession(replay.seed);
  let appliedMoves = 0;
  let failedAtStep: number | null = null;

  for (let i = 0; i < replay.moves.length; i += 1) {
    if (!applyReplayCommand(state, replay.moves[i]!)) { failedAtStep = i; break; }
    appliedMoves += 1;
  }

  const remainingDefs: (PieceDefinition | null)[] = state.tray.map((p) => (p ? getPieceById(p.defId) : null));
  return {
    ...state,
    appliedMoves,
    failedAtStep,
    hasAnyValidMove: state.board.hasAnyValidMove(remainingDefs),
    stateHash: computeSessionHash(state),
  };
}
