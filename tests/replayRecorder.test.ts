import { describe, expect, it } from 'vitest';
import { getPieceById } from '../src/core/pieces';
import { StageTapDetector } from '../src/debug/debugOverlay';
import {
  REPLAY_FORMAT_VERSION,
  ReplayRecorder,
  applyReplayCommand,
  computeSessionHash,
  createReplaySession,
  executeReplay,
  parseReplayJson,
} from '../src/debug/replayRecorder';
import { TRAY_SIZE, type PieceInstance } from '../src/shared/types';

function findFirstValidMove(
  tray: readonly (PieceInstance | null)[],
  canPlace: (defId: string, row: number, col: number) => boolean,
): { slotIndex: 0 | 1 | 2; row: number; col: number } | null {
  for (let slot = 0; slot < TRAY_SIZE; slot += 1) {
    const piece = tray[slot];
    if (!piece) continue;
    const def = getPieceById(piece.defId);
    for (let r = 0; r <= 8 - def.height; r += 1) {
      for (let c = 0; c <= 8 - def.width; c += 1) {
        if (canPlace(piece.defId, r, c)) {
          return { slotIndex: slot as 0 | 1 | 2, row: r, col: c };
        }
      }
    }
  }
  return null;
}

describe('ReplayRecorder & Deterministic Replay', () => {
  it('reproduces 100% identical board, tray, score, combo, and RNG state from seed + Replay JSON', () => {
    const seed = 20261225;
    const live = createReplaySession(seed);
    const recorder = new ReplayRecorder(seed);

    // Play 12 valid moves (triggers multiple tray refills & line clears)
    for (let step = 0; step < 12; step += 1) {
      const move = findFirstValidMove(live.tray, (defId, row, col) =>
        live.board.canPlacePiece(getPieceById(defId), row, col),
      );
      expect(move).not.toBeNull();
      const placed = applyReplayCommand(live, { type: 'PLACE_PIECE', ...move! });
      expect(placed).toBe(true);
      recorder.recordPlacement(move!.slotIndex, move!.row, move!.col);
    }

    const json = recorder.exportJson(true);
    const parsed = parseReplayJson(json);
    expect(parsed.version).toBe(REPLAY_FORMAT_VERSION);
    expect(parsed.seed).toBe(seed);
    expect(parsed.moves).toHaveLength(12);

    const replayed = executeReplay(parsed);
    expect(replayed.failedAtStep).toBeNull();
    expect(replayed.appliedMoves).toBe(12);
    expect(replayed.board.toArray()).toEqual(live.board.toArray());
    expect(replayed.tray).toEqual(live.tray);
    expect(replayed.scoreTracker.getState()).toEqual(live.scoreTracker.getState());
    expect(replayed.rng.getState()).toBe(live.rng.getState());
    expect(replayed.spawner.getNextInstanceId()).toBe(live.spawner.getNextInstanceId());
    expect(replayed.stateHash).toBe(computeSessionHash(live));
  });

  it('produces identical initial trays for matching numeric or string seeds and diverges on different seeds', () => {
    const sessionA = createReplaySession('BLOCKTRO-BUG-42');
    const sessionB = createReplaySession('BLOCKTRO-BUG-42');
    const sessionC = createReplaySession('BLOCKTRO-BUG-43');

    expect(sessionA.seed).toBe(sessionB.seed);
    expect(sessionA.tray).toEqual(sessionB.tray);
    expect(computeSessionHash(sessionA)).toBe(computeSessionHash(sessionB));
    expect(computeSessionHash(sessionA)).not.toBe(computeSessionHash(sessionC));
  });

  it('deterministically replays mixed gameplay and debug cheat commands (REDEAL, SPAWN_CORE, CLEAR_BOARD)', () => {
    const seed = 777123;
    const live = createReplaySession(seed);
    const recorder = new ReplayRecorder(seed);

    const run = (cmd: Parameters<typeof applyReplayCommand>[1]): void => {
      expect(applyReplayCommand(live, cmd)).toBe(true);
      recorder.recordCommand(cmd);
    };

    run({ type: 'SPAWN_CORE', count: 3 });
    expect(live.board.getCoreCount()).toBe(3);

    const move1 = findFirstValidMove(live.tray, (defId, r, c) => live.board.canPlacePiece(getPieceById(defId), r, c));
    expect(move1).not.toBeNull();
    run({ type: 'PLACE_PIECE', ...move1! });

    run({ type: 'REDEAL_TRAY' });
    run({ type: 'CLEAR_BOARD' });
    expect(live.board.isEmpty()).toBe(true);

    run({ type: 'SPAWN_CORE', count: 2 });
    const move2 = findFirstValidMove(live.tray, (defId, r, c) => live.board.canPlacePiece(getPieceById(defId), r, c));
    expect(move2).not.toBeNull();
    run({ type: 'PLACE_PIECE', ...move2! });

    const replayed = executeReplay(parseReplayJson(recorder.exportJson()));
    expect(replayed.failedAtStep).toBeNull();
    expect(replayed.appliedMoves).toBe(6);
    expect(replayed.board.toArray()).toEqual(live.board.toArray());
    expect(replayed.board.getCoreCoords()).toEqual(live.board.getCoreCoords());
    expect(replayed.tray).toEqual(live.tray);
    expect(replayed.rng.getState()).toBe(live.rng.getState());
    expect(replayed.stateHash).toBe(computeSessionHash(live));
  });

  it('supports resetting and loading replay data into ReplayRecorder without mutating external copies', () => {
    const recorder = new ReplayRecorder(100);
    recorder.recordPlacement(0, 0, 0);
    const snapshot = recorder.toReplayData();

    recorder.reset(200);
    expect(recorder.getSeed()).toBe(200);
    expect(recorder.getMoveCount()).toBe(0);
    expect(snapshot.moves).toHaveLength(1);

    recorder.loadReplayData(snapshot);
    expect(recorder.getSeed()).toBe(100);
    expect(recorder.getMoveCount()).toBe(1);
  });

  it('rejects malformed or out-of-range Replay JSON with descriptive errors', () => {
    expect(() => parseReplayJson('')).toThrow(/empty/i);
    expect(() => parseReplayJson('{broken')).toThrow(/Invalid JSON/i);
    expect(() => parseReplayJson('[]')).toThrow(/JSON object/i);
    expect(() => parseReplayJson(JSON.stringify({ version: 99, seed: 1, moves: [] }))).toThrow(/Unsupported replay version/i);
    expect(() => parseReplayJson(JSON.stringify({ version: 1, seed: '', moves: [] }))).toThrow(/seed/i);
    expect(() => parseReplayJson(JSON.stringify({ version: 1, seed: 1, moves: 'bad' }))).toThrow(/moves/i);
    expect(() =>
      parseReplayJson(JSON.stringify({ version: 1, seed: 1, moves: [{ type: 'PLACE_PIECE', slotIndex: 3, row: 0, col: 0 }] })),
    ).toThrow(/slotIndex/i);
    expect(() =>
      parseReplayJson(JSON.stringify({ version: 1, seed: 1, moves: [{ type: 'PLACE_PIECE', slotIndex: 0, row: 8, col: 0 }] })),
    ).toThrow(/Out-of-bounds/i);
    expect(() =>
      parseReplayJson(JSON.stringify({ version: 1, seed: 1, moves: [{ type: 'SPAWN_CORE', count: 0 }] })),
    ).toThrow(/SPAWN_CORE/i);
    expect(() =>
      parseReplayJson(JSON.stringify({ version: 1, seed: 1, moves: [{ type: 'HACK_SCORE' }] })),
    ).toThrow(/Unknown replay command/i);
  });

  it('stops gracefully and reports failedAtStep when a replay attempts an illegal placement', () => {
    const seed = 4242;
    const session = createReplaySession(seed);
    const valid = findFirstValidMove(session.tray, (defId, r, c) => session.board.canPlacePiece(getPieceById(defId), r, c));
    expect(valid).not.toBeNull();

    // Place the same slot twice -> second placement must fail cleanly at step index 1
    const result = executeReplay({
      version: REPLAY_FORMAT_VERSION,
      seed,
      moves: [
        { type: 'PLACE_PIECE', ...valid! },
        { type: 'PLACE_PIECE', ...valid! },
      ],
    });

    expect(result.appliedMoves).toBe(1);
    expect(result.failedAtStep).toBe(1);
  });
});

describe('StageTapDetector (5 rapid taps trigger)', () => {
  it('triggers on the 5th rapid tap and resets cleanly afterward', () => {
    const detector = new StageTapDetector(5, 600);
    expect(detector.recordTap(1000)).toBe(false);
    expect(detector.recordTap(1200)).toBe(false);
    expect(detector.recordTap(1450)).toBe(false);
    expect(detector.recordTap(1700)).toBe(false);
    expect(detector.recordTap(2000)).toBe(true);
    // Next tap starts a fresh sequence
    expect(detector.recordTap(2100)).toBe(false);
  });

  it('resets the streak when the gap between taps exceeds maxGapMs', () => {
    const detector = new StageTapDetector(5, 500);
    detector.recordTap(100);
    detector.recordTap(300);
    detector.recordTap(500);
    // Pause longer than 500ms -> resets to tap #1
    expect(detector.recordTap(1200)).toBe(false);
    expect(detector.recordTap(1400)).toBe(false);
    expect(detector.recordTap(1600)).toBe(false);
    expect(detector.recordTap(1800)).toBe(false);
    expect(detector.recordTap(2000)).toBe(true);
  });
});
