import { describe, expect, it } from 'vitest';
import { Board } from '../src/core/board';
import { PIECE_CATALOG, getPieceById } from '../src/core/pieces';
import { createRng } from '../src/core/rng';
import { ScoreTracker } from '../src/core/scoring';
import { DEFAULT_SPAWNER_CONFIG, PieceSpawner, spawnSmartTray } from '../src/core/spawner';
import { BOARD_CELL_COUNT, BOARD_SIZE, TRAY_SIZE, type PieceDefinition } from '../src/shared/types';

const PIECE_PROFILES = new Map(
  PIECE_CATALOG.map((piece) => {
    const pRow = new Uint8Array(piece.height);
    const pCol = new Uint8Array(piece.width);
    for (const cell of piece.cells) {
      pRow[cell.row] = (pRow[cell.row] ?? 0) + 1;
      pCol[cell.col] = (pCol[cell.col] ?? 0) + 1;
    }
    return [piece.id, { pRow, pCol }];
  }),
);

function canFitAnyPairSequentially(board: Board, defs: readonly PieceDefinition[]): boolean {
  for (let i = 0; i < defs.length; i += 1) {
    const first = defs[i]!;
    for (const pos of board.getValidPlacements(first)) {
      const nextBoard = board.clone();
      nextBoard.placePiece(first, pos.row, pos.col, 1);
      for (let j = 0; j < defs.length; j += 1) {
        if (i !== j && nextBoard.canFitPiece(defs[j]!)) return true;
      }
    }
  }
  return false;
}

function pickCasualMove(
  board: Board,
  remaining: readonly (PieceDefinition | null)[],
  playerRng: ReturnType<typeof createRng>,
): { trayIndex: number; row: number; col: number } | null {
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

  for (let i = 0; i < remaining.length; i += 1) {
    const piece = remaining[i];
    if (!piece) continue;
    const { pRow, pCol } = PIECE_PROFILES.get(piece.id)!;
    for (let row = 0; row <= BOARD_SIZE - piece.height; row += 1) {
      for (let col = 0; col <= BOARD_SIZE - piece.width; col += 1) {
        let clears = false;
        for (let dr = 0; dr < piece.height && !clears; dr += 1) {
          if (pRow[dr]! > 0 && pRow[dr] === rowEmpty[row + dr]) clears = true;
        }
        for (let dc = 0; dc < piece.width && !clears; dc += 1) {
          if (pCol[dc]! > 0 && pCol[dc] === colEmpty[col + dc]) clears = true;
        }
        if (clears && board.canPlacePiece(piece, row, col)) return { trayIndex: i, row, col };
      }
    }
  }

  const startIdx = playerRng.nextInt(0, remaining.length - 1);
  for (let offset = 0; offset < remaining.length; offset += 1) {
    const i = (startIdx + offset) % remaining.length;
    const piece = remaining[i];
    if (!piece) continue;
    const rows = BOARD_SIZE - piece.height + 1;
    const cols = BOARD_SIZE - piece.width + 1;
    const total = rows * cols;
    const startCell = playerRng.nextInt(0, total - 1);
    for (let step = 0; step < total; step += 1) {
      const idx = (startCell + step) % total;
      const row = Math.floor(idx / cols);
      const col = idx % cols;
      if (board.canPlacePiece(piece, row, col)) return { trayIndex: i, row, col };
    }
  }
  return null;
}

interface SimSummary {
  readonly unfairDeadlockTrays: number;
  readonly earlyDeaths: number;
  readonly totalTrays: number;
  readonly totalMoves: number;
  readonly naturalGameOvers: number;
  readonly invariantFailures: number;
}

function runSimulationBatch(seedCount: number, mode: 'smart' | 'naive'): SimSummary {
  const MAX_TRAYS_PER_GAME = 50;
  const EARLY_DEATH_TRAY_LIMIT = 4;
  let unfairDeadlockTrays = 0;
  let earlyDeaths = 0;
  let totalTrays = 0;
  let totalMoves = 0;
  let naturalGameOvers = 0;
  let invariantFailures = 0;

  for (let seed = 1; seed <= seedCount; seed += 1) {
    const spawnerRng = createRng(`sim-spawn-${seed}`);
    const playerRng = createRng(`sim-play-${seed}`);
    const board = new Board();
    const spawner = new PieceSpawner();
    const scorer = new ScoreTracker();

    let traysSpawned = 0;
    let endedNaturally = false;

    while (traysSpawned < MAX_TRAYS_PER_GAME) {
      const occupancy = board.getOccupiedCount() / BOARD_CELL_COUNT;
      const tray =
        mode === 'smart' ? spawner.spawnTray(board, spawnerRng) : spawner.spawnNaive(spawnerRng);
      traysSpawned += 1;
      totalTrays += 1;

      const remaining: (PieceDefinition | null)[] = tray.map((inst) => getPieceById(inst.defId));
      if (
        occupancy < DEFAULT_SPAWNER_CONFIG.midOccupancyMax &&
        board.getOccupiedCount() < BOARD_CELL_COUNT &&
        !board.hasAnyValidMove(remaining)
      ) {
        unfairDeadlockTrays += 1;
      }

      let failed = false;
      for (let step = 0; step < TRAY_SIZE; step += 1) {
        const move = pickCasualMove(board, remaining, playerRng);
        if (!move) {
          failed = true;
          break;
        }
        const piece = remaining[move.trayIndex]!;
        const result = board.placePiece(piece, move.row, move.col, tray[move.trayIndex]!.colorId);
        const breakdown = scorer.recordPlacement(result);
        if (!result.placed || breakdown.totalPoints < piece.cellCount * 10) {
          invariantFailures += 1;
        }
        remaining[move.trayIndex] = null;
        totalMoves += 1;
      }

      if (failed) {
        endedNaturally = true;
        break;
      }
    }

    if (endedNaturally) {
      naturalGameOvers += 1;
      if (traysSpawned <= EARLY_DEATH_TRAY_LIMIT) earlyDeaths += 1;
    }
  }

  return {
    unfairDeadlockTrays,
    earlyDeaths,
    totalTrays,
    totalMoves,
    naturalGameOvers,
    invariantFailures,
  };
}

describe('Smart Piece Spawner invariants & targeted board scenarios', () => {
  it('spawns 3 deterministic pieces with unique colors and monotonic instanceIds', () => {
    const board = new Board();
    const spawnerA = new PieceSpawner();
    const spawnerB = new PieceSpawner();
    const rngA = createRng('blocktro-tray-seed');
    const rngB = createRng('blocktro-tray-seed');

    const trayA1 = spawnerA.spawnTray(board, rngA);
    expect(trayA1).toEqual(spawnerB.spawnTray(board, rngB));
    expect(trayA1).toHaveLength(TRAY_SIZE);
    expect(trayA1.map((p) => p.instanceId)).toEqual([1, 2, 3]);
    expect(new Set(trayA1.map((p) => p.colorId)).size).toBe(TRAY_SIZE);

    const savedRng = rngA.getState();
    const savedId = spawnerA.getNextInstanceId();
    const trayA2 = spawnerA.spawnTray(board, rngA);

    rngA.setState(savedRng);
    spawnerA.setNextInstanceId(savedId);
    expect(spawnerA.spawnTray(board, rngA)).toEqual(trayA2);
    expect(trayA2.map((p) => p.instanceId)).toEqual([4, 5, 6]);
  });

  it('guarantees sequentially playable pieces on tight mid-game boards', () => {
    const checkerboard = Board.fromPattern([
      '#.#.#.#.', '.#.#.#.#', '#.#.#.#.', '.#.#.#.#',
      '#.#.#.#.', '.#.#.#.#', '#.#.#.#.', '.#.#.#.#',
    ]);

    for (let seed = 1; seed <= 30; seed += 1) {
      const tray = spawnSmartTray(checkerboard, createRng(seed));
      const defs = tray.map((p) => getPieceById(p.defId));
      expect(checkerboard.hasAnyValidMove(defs)).toBe(true);
      expect(canFitAnyPairSequentially(checkerboard, defs)).toBe(true);
    }
  });

  it('respects heavy piece cap during mid-game occupancy', () => {
    const midBoard = Board.fromPattern([
      '######..', '######..', '######..', '######..',
      '######..', '######..', '........', '........',
    ]);

    const rng = createRng('heavy-cap-check');
    for (let i = 0; i < 60; i += 1) {
      const tray = spawnSmartTray(midBoard, rng);
      const heavyCount = tray.filter(
        (p) => getPieceById(p.defId).cellCount >= DEFAULT_SPAWNER_CONFIG.heavyPieceCellThreshold,
      ).length;
      expect(heavyCount).toBeLessThanOrEqual(DEFAULT_SPAWNER_CONFIG.maxHeavyMid);
    }
  });

  it('handles full endgame boards cleanly without infinite loops', () => {
    const fullBoard = Board.fromPattern(Array.from({ length: BOARD_SIZE }, () => '########'));
    const tray = spawnSmartTray(fullBoard, createRng('full-board'));
    expect(tray).toHaveLength(TRAY_SIZE);
    expect(fullBoard.hasAnyValidMove(tray.map((p) => getPieceById(p.defId)))).toBe(false);
  });
});

describe('500-game deterministic simulation: Smart Spawner vs Naive Spawner', () => {
  it('eliminates unfair early/mid deadlocks and improves survivability over 500 games', () => {
    const GAMES = 500;
    const smart = runSimulationBatch(GAMES, 'smart');
    const naive = runSimulationBatch(GAMES, 'naive');

    expect(smart.invariantFailures).toBe(0);
    expect(naive.invariantFailures).toBe(0);
    expect(smart.unfairDeadlockTrays).toBe(0);
    expect(smart.earlyDeaths).toBeLessThan(naive.earlyDeaths);
    expect(smart.totalMoves).toBeGreaterThan(naive.totalMoves);
    expect(smart.totalTrays).toBeGreaterThan(naive.totalTrays);
    expect(smart.naturalGameOvers).toBeGreaterThan(GAMES * 0.5);
  }, 15_000);
});
