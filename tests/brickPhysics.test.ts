import { describe, expect, it } from 'vitest';
import { RunController } from '../src/core/runController';
import {
  BoardPhysics,
  DragPhysics,
  HITSTOP_ALL_CLEAR_SECONDS,
  HITSTOP_BOMB_SECONDS,
  HITSTOP_MAX_SECONDS,
  HITSTOP_QUAD_SECONDS,
  HITSTOP_TRIPLE_SECONDS,
  HitStopController,
  MAX_CELL_RIPPLE_RATIO,
  MAX_DRAG_TILT_RAD,
  computePieceWeight,
} from '../src/render/brickPhysics';
import { createDomainEventBus } from '../src/shared/eventBus';
import { BOARD_SIZE, type CellCoord } from '../src/shared/types';

const idx = (row: number, col: number): number => row * BOARD_SIZE + col;

function stepFrames(fn: (dt: number) => void, frames: number, dt = 1 / 60): void {
  for (let i = 0; i < frames; i += 1) fn(dt);
}

describe('M4.2b Tactile Brick Physics & Weight', () => {
  it('computes monotonic piece weight from 1-cell (0.25) to 3x3 (1.0) with safe clamping', () => {
    expect(computePieceWeight(1)).toBeCloseTo(0.25, 5);
    expect(computePieceWeight(9)).toBeCloseTo(1.0, 5);
    expect(computePieceWeight(0)).toBeCloseTo(0.25, 5);
    expect(computePieceWeight(20)).toBeCloseTo(1.0, 5);
    expect(computePieceWeight(Number.NaN)).toBeCloseTo(0.25, 5);

    let prev = computePieceWeight(1);
    for (let n = 2; n <= 9; n += 1) {
      const next = computePieceWeight(n);
      expect(next).toBeGreaterThan(prev);
      prev = next;
    }
  });

  it('tilts dragged pieces by horizontal velocity, bounds angle, and springs back to upright on stop', () => {
    const drag = new DragPhysics();
    drag.beginDrag(100, 400, 4);

    // Drag swiftly to the right
    let x = 100;
    for (let i = 0; i < 12; i += 1) {
      x += 18;
      drag.update(1 / 60, x, 320, 1, false);
    }
    expect(drag.tiltRad).toBeGreaterThan(0.08);
    expect(Math.abs(drag.tiltRad)).toBeLessThanOrEqual(MAX_DRAG_TILT_RAD * 1.35 + 1e-6);

    // Hold pointer still -> spring settles cleanly back to 0
    stepFrames((dt) => drag.update(dt, x, 320, 1, false), 90);
    expect(drag.tiltRad).toBe(0);

    // Drag swiftly to the left -> negative tilt
    for (let i = 0; i < 12; i += 1) {
      x -= 18;
      drag.update(1 / 60, x, 320, 1, false);
    }
    expect(drag.tiltRad).toBeLessThan(-0.08);

    // Return to tray straightens and tightens shadow
    stepFrames((dt) => drag.update(dt, 100, 500, 0, true), 90);
    expect(drag.tiltRad).toBe(0);
    expect(drag.shadowAlpha).toBeCloseTo(0.22, 4);
  });

  it('deepens and scales drop shadow continuously as lift increases from 0 to 1', () => {
    const drag = new DragPhysics();
    drag.beginDrag(180, 500, 9);

    drag.update(0, 180, 500, 0, false);
    const lowDist = Math.hypot(drag.shadowOffsetX, drag.shadowOffsetY);
    const lowAlpha = drag.shadowAlpha;
    const lowScale = drag.shadowScale;

    drag.update(0, 180, 350, 1, false);
    const highDist = Math.hypot(drag.shadowOffsetX, drag.shadowOffsetY);
    expect(highDist).toBeGreaterThan(lowDist * 3);
    expect(drag.shadowAlpha).toBeGreaterThan(lowAlpha);
    expect(drag.shadowScale).toBeGreaterThan(lowScale);
  });

  it('squashes newly placed bricks, rebounds elastically, and scales board thud by piece weight', () => {
    const lightPhys = new BoardPhysics();
    lightPhys.onPiecePlaced({
      pieceId: 'SINGLE',
      originRow: 3,
      originCol: 3,
      colorId: 1,
      placedCells: [{ row: 3, col: 3 }],
    });

    const heavyCells: CellCoord[] = [];
    for (let r = 2; r <= 4; r += 1) {
      for (let c = 2; c <= 4; c += 1) heavyCells.push({ row: r, col: c });
    }
    const heavyPhys = new BoardPhysics();
    heavyPhys.onPiecePlaced({
      pieceId: 'SQUARE_3',
      originRow: 2,
      originCol: 2,
      colorId: 2,
      placedCells: heavyCells,
    });

    // At t = 0 (impact frame), placed bricks are squashed wide & flat, heavy piece thuds harder
    expect(heavyPhys.getCellScaleX(idx(3, 3))).toBeGreaterThan(1.1);
    expect(heavyPhys.getCellScaleY(idx(3, 3))).toBeLessThan(0.9);
    expect(heavyPhys.boardOffsetY).toBeGreaterThan(lightPhys.boardOffsetY * 2);

    // Track peak thud & verify rebound (scaleX swings < 1 at some point)
    let lightPeakY = lightPhys.boardOffsetY;
    let heavyPeakY = heavyPhys.boardOffsetY;
    let sawRebound = false;
    for (let i = 0; i < 90; i += 1) {
      lightPhys.update(1 / 60);
      heavyPhys.update(1 / 60);
      if (lightPhys.boardOffsetY > lightPeakY) lightPeakY = lightPhys.boardOffsetY;
      if (heavyPhys.boardOffsetY > heavyPeakY) heavyPeakY = heavyPhys.boardOffsetY;
      if (heavyPhys.getCellScaleX(idx(3, 3)) < 0.985) sawRebound = true;
    }

    expect(heavyPeakY).toBeGreaterThan(lightPeakY * 2);
    expect(sawRebound).toBe(true);
    expect(heavyPhys.isActive()).toBe(false);
    expect(heavyPhys.boardOffsetY).toBe(0);
    expect(heavyPhys.boardScaleX).toBe(1);
    expect(heavyPhys.boardScaleY).toBe(1);
    expect(heavyPhys.getCellScaleX(idx(3, 3))).toBe(1);
  });

  it('ripples neighboring tiles outward on heavy placement, line clear, and 3x3 bomb detonation', () => {
    const phys = new BoardPhysics();

    // 1. Heavy 3x3 placed at rows 2..4, cols 2..4 -> neighbors at (3,5), (3,1), (5,3), (1,3) pushed outward
    const sq3: CellCoord[] = [];
    for (let r = 2; r <= 4; r += 1) {
      for (let c = 2; c <= 4; c += 1) sq3.push({ row: r, col: c });
    }
    phys.onPiecePlaced({ pieceId: 'SQUARE_3', originRow: 2, originCol: 2, colorId: 3, placedCells: sq3 });
    expect(phys.cellOffX[idx(3, 5)]!).toBeGreaterThan(0);
    expect(phys.cellOffX[idx(3, 1)]!).toBeLessThan(0);
    expect(phys.cellOffY[idx(5, 3)]!).toBeGreaterThan(0);
    expect(phys.cellOffY[idx(1, 3)]!).toBeLessThan(0);
    expect(phys.cellOffX[idx(3, 3)]!).toBe(0); // placed cells stay centered on their slots

    // 2. Line clear on row 4 -> row 3 pushed up (< 0), row 5 pushed down (> 0), cleared cells reset
    phys.reset();
    const row4: CellCoord[] = Array.from({ length: 8 }, (_, col) => ({ row: 4, col }));
    phys.onLinesCleared({
      rows: [4], cols: [], clearedCells: row4, linesCleared: 1,
      clearedCoreCount: 0, clearedGoldCount: 0, isAllClear: false,
    });
    expect(phys.cellOffY[idx(3, 2)]!).toBeLessThan(0);
    expect(phys.cellOffY[idx(5, 2)]!).toBeGreaterThan(0);
    expect(phys.cellOffY[idx(4, 2)]!).toBe(0);

    // 3. Bomb 3x3 at (4, 4) -> radial outward push on surviving neighbors, clamped within safe ratio
    phys.reset();
    const blast: CellCoord[] = [];
    for (let r = 3; r <= 5; r += 1) {
      for (let c = 3; c <= 5; c += 1) blast.push({ row: r, col: c });
    }
    phys.onBombDetonated({
      centerRow: 4, centerCol: 4, destroyedCells: blast,
      clearedCoreCount: 0, clearedGoldCount: 0, bonusPoints: 90, remainingCharges: 0,
    });
    expect(phys.cellOffX[idx(4, 6)]!).toBeGreaterThan(0);
    expect(phys.cellOffX[idx(4, 2)]!).toBeLessThan(0);
    expect(phys.cellOffY[idx(6, 4)]!).toBeGreaterThan(0);
    expect(phys.cellOffY[idx(2, 4)]!).toBeLessThan(0);
    expect(Math.abs(phys.cellOffX[idx(4, 6)]!)).toBeLessThanOrEqual(MAX_CELL_RIPPLE_RATIO + 1e-6);

    // Settles cleanly back to 0 and sleeps
    stepFrames((dt) => phys.update(dt), 100);
    expect(phys.isActive()).toBe(false);
    expect(phys.cellOffX[idx(4, 6)]!).toBe(0);
    expect(phys.cellOffY[idx(6, 4)]!).toBe(0);
  });

  it('triggers micro Hit-Stop (36-45ms) only on major blasts, preserves leftover dt, and never freezes drag', () => {
    const hitStop = new HitStopController();

    // 1-line and 2-line clears do NOT trigger hit-stop
    expect(hitStop.onLinesCleared({
      rows: [0], cols: [], clearedCells: [], linesCleared: 1,
      clearedCoreCount: 0, clearedGoldCount: 0, isAllClear: false,
    })).toBe(0);
    expect(hitStop.onLinesCleared({
      rows: [0, 1], cols: [], clearedCells: [], linesCleared: 2,
      clearedCoreCount: 0, clearedGoldCount: 0, isAllClear: false,
    })).toBe(0);
    expect(hitStop.isFrozen()).toBe(false);
    expect(hitStop.consume(0.016)).toBeCloseTo(0.016, 6);

    // Triple / Quad / All Clear / Bomb trigger exact bounded durations
    expect(hitStop.onLinesCleared({
      rows: [0, 1, 2], cols: [], clearedCells: [], linesCleared: 3,
      clearedCoreCount: 0, clearedGoldCount: 0, isAllClear: false,
    })).toBe(HITSTOP_TRIPLE_SECONDS);
    expect(hitStop.getRemainingSeconds()).toBeCloseTo(HITSTOP_TRIPLE_SECONDS, 6);

    // Never exceeds hard cap (45ms)
    hitStop.trigger(0.25);
    expect(hitStop.getRemainingSeconds()).toBe(HITSTOP_MAX_SECONDS);
    hitStop.reset();

    expect(hitStop.onLinesCleared({
      rows: [0, 1, 2, 3], cols: [], clearedCells: [], linesCleared: 4,
      clearedCoreCount: 0, clearedGoldCount: 0, isAllClear: false,
    })).toBe(HITSTOP_QUAD_SECONDS);
    hitStop.reset();

    expect(hitStop.onLinesCleared({
      rows: [0], cols: [], clearedCells: [], linesCleared: 1,
      clearedCoreCount: 0, clearedGoldCount: 0, isAllClear: true,
    })).toBe(HITSTOP_ALL_CLEAR_SECONDS);
    hitStop.reset();

    expect(hitStop.onBombDetonated({
      centerRow: 4, centerCol: 4, destroyedCells: [{ row: 4, col: 4 }],
      clearedCoreCount: 0, clearedGoldCount: 0, bonusPoints: 10, remainingCharges: 0,
    })).toBe(HITSTOP_BOMB_SECONDS);

    // Consume 40ms across 16ms frames: frame 1 -> 0, frame 2 -> 0, frame 3 -> 8ms leftover
    const drag = new DragPhysics();
    drag.beginDrag(100, 300, 3);
    expect(hitStop.consume(0.016)).toBe(0);
    drag.update(0.016, 130, 300, 1, false); // drag keeps running on real dt during hit-stop!
    expect(drag.tiltRad).toBeGreaterThan(0);

    expect(hitStop.consume(0.016)).toBe(0);
    expect(hitStop.consume(0.016)).toBeCloseTo(0.008, 6);
    expect(hitStop.isFrozen()).toBe(false);
  });

  it('integrates cleanly with RunController via EventBus without modifying src/core/', () => {
    const eventBus = createDomainEventBus();
    const run = new RunController({ seed: 20261225, eventBus });
    const boardPhysics = new BoardPhysics();
    const hitStop = new HitStopController();
    const unbindBoard = boardPhysics.bindEvents(eventBus);
    const unbindHitStop = hitStop.bindEvents(eventBus);

    // Place first valid piece from tray
    const board = run.getBoard();
    let placed = false;
    for (let slot = 0; slot < 3 && !placed; slot += 1) {
      const piece = run.getTraySlot(slot);
      if (!piece) continue;
      for (let r = 0; r < BOARD_SIZE && !placed; r += 1) {
        for (let c = 0; c < BOARD_SIZE && !placed; c += 1) {
          if (run.placePiece(slot, r, c).ok) placed = true;
        }
      }
    }
    expect(placed).toBe(true);
    expect(boardPhysics.isActive()).toBe(true);
    expect(boardPhysics.boardOffsetY).toBeGreaterThan(0);

    // Grant Safety Bomb and detonate over an occupied cell -> triggers both board shockwave & hit-stop
    run.debugGrantBuff('SAFETY_BOMB');
    let bombRow = -1; let bombCol = -1;
    for (let r = 0; r < BOARD_SIZE && bombRow < 0; r += 1) {
      for (let c = 0; c < BOARD_SIZE && bombCol < 0; c += 1) {
        if (board.getCell(r, c) !== 0) { bombRow = r; bombCol = c; }
      }
    }
    expect(bombRow).toBeGreaterThanOrEqual(0);
    const bombRes = run.useBomb(bombRow, bombCol);
    expect(bombRes.ok).toBe(true);
    expect(hitStop.isFrozen()).toBe(true);
    expect(hitStop.getRemainingSeconds()).toBeCloseTo(HITSTOP_BOMB_SECONDS, 6);

    unbindBoard();
    unbindHitStop();
  });
});
