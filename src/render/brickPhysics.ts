import type { EventBus, Unsubscribe } from '../shared/eventBus';
import { BOARD_CELL_COUNT, BOARD_SIZE, type DomainEventMap } from '../shared/types';

export const MAX_DRAG_TILT_RAD = 0.24; export const MAX_CELL_RIPPLE_RATIO = 0.26;
export const HITSTOP_TRIPLE_SECONDS = 0.036; export const HITSTOP_QUAD_SECONDS = 0.042;
export const HITSTOP_ALL_CLEAR_SECONDS = 0.045; export const HITSTOP_BOMB_SECONDS = 0.04;
export const HITSTOP_MAX_SECONDS = 0.045;

const MAX_DT = 0.05; const SUBSTEP_LIMIT = 1 / 60;
const TILT_STIFFNESS = 240; const TILT_DAMPING = 17; const TILT_VEL_GAIN = 0.00038; const VEL_SMOOTH_RATE = 28;
const CELL_SQUASH_STIFFNESS = 380; const CELL_SQUASH_DAMPING = 21;
const CELL_RIPPLE_STIFFNESS = 300; const CELL_RIPPLE_DAMPING = 19;
const BOARD_THUD_STIFFNESS = 340; const BOARD_THUD_DAMPING = 21;
const BOARD_SQUASH_STIFFNESS = 360; const BOARD_SQUASH_DAMPING = 22;
const POS_EPS = 0.0008; const VEL_EPS = 0.004;

function clamp(v: number, min: number, max: number): number { return v < min ? min : v > max ? max : v; }

/** Monotonic piece weight in [0.25, 1.0]: 1-cell is light (0.25), 3x3 block is heavy (1.0). */
export function computePieceWeight(cellCount: number): number {
  if (!Number.isFinite(cellCount)) return 0.25;
  return 0.25 + 0.75 * ((clamp(cellCount, 1, 9) - 1) / 8);
}

/** Zero-GC drag inertia spring: tilts dragged bricks by horizontal speed and deepens shadow by lift height. */
export class DragPhysics {
  tiltRad = 0; tiltVel = 0; shadowOffsetX = 2; shadowOffsetY = 3; shadowAlpha = 0.22; shadowScale = 1;
  private smoothX = 0; private smoothY = 0; private smoothedVx = 0; private weight = 0.5; private initialized = false;

  reset(): void {
    this.tiltRad = 0; this.tiltVel = 0; this.smoothedVx = 0; this.initialized = false;
    this.updateShadow(0);
  }

  beginDrag(startX: number, startY: number, cellCount: number): void {
    this.smoothX = startX; this.smoothY = startY; this.smoothedVx = 0;
    this.tiltRad = 0; this.tiltVel = 0; this.weight = computePieceWeight(cellCount); this.initialized = true;
    this.updateShadow(0);
  }

  update(dtSeconds: number, targetX: number, targetY: number, lift: number, isReturning: boolean): void {
    if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) { this.updateShadow(lift); return; }
    const dt = Math.min(dtSeconds, MAX_DT);
    if (!this.initialized) { this.smoothX = targetX; this.smoothY = targetY; this.initialized = true; }

    const alpha = 1 - Math.exp(-VEL_SMOOTH_RATE * dt);
    const prevX = this.smoothX;
    this.smoothX += (targetX - this.smoothX) * alpha;
    this.smoothY += (targetY - this.smoothY) * alpha;
    this.smoothedVx += ((this.smoothX - prevX) / dt - this.smoothedVx) * Math.min(1, dt * 22);

    const targetTilt = isReturning ? 0 : clamp(this.smoothedVx * TILT_VEL_GAIN, -MAX_DRAG_TILT_RAD, MAX_DRAG_TILT_RAD);
    const massFactor = 0.88 + 0.24 * this.weight;
    const stiffness = TILT_STIFFNESS / massFactor; const damping = TILT_DAMPING / Math.sqrt(massFactor);
    const subSteps = dt > 0.018 ? Math.ceil(dt / SUBSTEP_LIMIT) : 1; const h = dt / subSteps;
    for (let s = 0; s < subSteps; s += 1) {
      this.tiltVel += ((targetTilt - this.tiltRad) * stiffness - this.tiltVel * damping) * h;
      this.tiltRad += this.tiltVel * h;
    }

    this.tiltRad = clamp(this.tiltRad, -MAX_DRAG_TILT_RAD * 1.35, MAX_DRAG_TILT_RAD * 1.35);
    if (Math.abs(targetTilt) < 0.0005 && Math.abs(this.tiltRad) < 0.0006 && Math.abs(this.tiltVel) < 0.002) {
      this.tiltRad = 0; this.tiltVel = 0;
    }
    this.updateShadow(lift);
  }

  private updateShadow(lift: number): void {
    const cl = clamp(Number.isFinite(lift) ? lift : 0, 0, 1);
    const worldX = 2 + cl * 7 + this.tiltRad * 10 * cl; const worldY = 3 + cl * 14;
    const cos = Math.cos(-this.tiltRad); const sin = Math.sin(-this.tiltRad);
    this.shadowOffsetX = worldX * cos - worldY * sin;
    this.shadowOffsetY = worldX * sin + worldY * cos;
    this.shadowAlpha = 0.22 + cl * 0.18; this.shadowScale = 1 + cl * 0.045;
  }
}

/** Zero-GC TypedArray board spring physics: impact squash/rebound, neighbor ripples & weighted board thud. */
export class BoardPhysics {
  readonly cellSquash = new Float32Array(BOARD_CELL_COUNT);
  readonly cellOffX = new Float32Array(BOARD_CELL_COUNT);
  readonly cellOffY = new Float32Array(BOARD_CELL_COUNT);
  boardOffsetY = 0; boardScaleX = 1; boardScaleY = 1;

  private readonly cellSquashVel = new Float32Array(BOARD_CELL_COUNT);
  private readonly cellVelX = new Float32Array(BOARD_CELL_COUNT);
  private readonly cellVelY = new Float32Array(BOARD_CELL_COUNT);
  private readonly scratchMask = new Uint8Array(BOARD_CELL_COUNT);
  private boardVelY = 0; private boardSquash = 0; private boardSquashVel = 0; private active = false;

  isActive(): boolean { return this.active; }
  getCellScaleX(idx: number): number { return 1 + clamp(this.cellSquash[idx]!, -0.26, 0.34); }
  getCellScaleY(idx: number): number { return 1 - clamp(this.cellSquash[idx]!, -0.26, 0.34) * 0.85; }

  reset(): void {
    this.cellSquash.fill(0); this.cellSquashVel.fill(0);
    this.cellOffX.fill(0); this.cellOffY.fill(0); this.cellVelX.fill(0); this.cellVelY.fill(0);
    this.boardOffsetY = 0; this.boardVelY = 0; this.boardSquash = 0; this.boardSquashVel = 0;
    this.boardScaleX = 1; this.boardScaleY = 1; this.active = false;
  }

  bindEvents(eventBus: EventBus<DomainEventMap>): Unsubscribe {
    const u1 = eventBus.on('PIECE_PLACED', (p) => this.onPiecePlaced(p));
    const u2 = eventBus.on('LINES_CLEARED', (p) => this.onLinesCleared(p));
    const u3 = eventBus.on('BOMB_DETONATED', (p) => this.onBombDetonated(p));
    return () => { u1(); u2(); u3(); };
  }

  onPiecePlaced(payload: DomainEventMap['PIECE_PLACED']): void {
    const cells = payload.placedCells;
    if (cells.length === 0) return;

    const weight = computePieceWeight(cells.length);
    this.scratchMask.fill(0);
    let sumR = 0; let sumC = 0;
    for (let i = 0; i < cells.length; i += 1) {
      const c = cells[i]!; sumR += c.row; sumC += c.col;
      if (c.row < 0 || c.row >= BOARD_SIZE || c.col < 0 || c.col >= BOARD_SIZE) continue;
      const idx = c.row * BOARD_SIZE + c.col;
      this.scratchMask[idx] = 1;
      this.cellSquash[idx] = clamp(this.cellSquash[idx]! + 0.11 + 0.12 * weight, -0.26, 0.34);
      this.cellSquashVel[idx] = this.cellSquashVel[idx]! + 1.3 + 1.4 * weight;
      this.cellOffX[idx] = 0; this.cellOffY[idx] = 0; this.cellVelX[idx] = 0; this.cellVelY[idx] = 0;
    }

    this.addBoardThud(1.0 + 3.6 * weight, 28 + 85 * weight, 0.004 + 0.013 * weight, 0.08 + 0.22 * weight);
    this.applyRadialRipple(sumR / cells.length, sumC / cells.length, 2.65, 0.045 + 0.14 * weight, 16, true);
    this.active = true;
  }

  onLinesCleared(payload: DomainEventMap['LINES_CLEARED']): void {
    if (payload.linesCleared <= 0 && !payload.isAllClear) return;
    this.markAndClearCells(payload.clearedCells);

    const power = payload.isAllClear ? 1 : Math.min(1, 0.35 + payload.linesCleared * 0.2);
    this.addBoardThud(2.2 + 4.4 * power, 55 + 115 * power, 0.008 + 0.016 * power, 0.14 + 0.26 * power);

    const rows = payload.rows; const cols = payload.cols; const kickBase = 0.065 + 0.095 * power;
    for (let r = 0; r < BOARD_SIZE; r += 1) {
      for (let c = 0; c < BOARD_SIZE; c += 1) {
        const idx = r * BOARD_SIZE + c;
        if (this.scratchMask[idx] !== 0) continue;
        let px = 0; let py = 0;
        for (let i = 0; i < rows.length; i += 1) {
          const d = r - rows[i]!; const ad = Math.abs(d);
          if (ad === 1) py += d > 0 ? 1 : -1; else if (ad === 2) py += d > 0 ? 0.42 : -0.42;
        }
        for (let i = 0; i < cols.length; i += 1) {
          const d = c - cols[i]!; const ad = Math.abs(d);
          if (ad === 1) px += d > 0 ? 1 : -1; else if (ad === 2) px += d > 0 ? 0.42 : -0.42;
        }
        if (px === 0 && py === 0) continue;
        const mag = Math.hypot(px, py);
        if (mag > 1) { px /= mag; py /= mag; }
        this.addCellRipple(idx, px, py, kickBase, kickBase * 18);
      }
    }
    this.active = true;
  }

  onBombDetonated(payload: DomainEventMap['BOMB_DETONATED']): void {
    if (payload.destroyedCells.length === 0) return;
    this.markAndClearCells(payload.destroyedCells);
    this.addBoardThud(5.5, 155, 0.022, 0.36);
    this.applyRadialRipple(payload.centerRow, payload.centerCol, 4.5, 0.21, 20, false);
    this.active = true;
  }

  update(dtSeconds: number): void {
    if (!this.active || !Number.isFinite(dtSeconds) || dtSeconds <= 0) return;
    const dt = Math.min(dtSeconds, MAX_DT);
    const subSteps = dt > 0.018 ? Math.ceil(dt / SUBSTEP_LIMIT) : 1; const h = dt / subSteps;

    for (let s = 0; s < subSteps; s += 1) {
      if (this.boardOffsetY !== 0 || this.boardVelY !== 0) {
        this.boardVelY += (-this.boardOffsetY * BOARD_THUD_STIFFNESS - this.boardVelY * BOARD_THUD_DAMPING) * h;
        this.boardOffsetY = clamp(this.boardOffsetY + this.boardVelY * h, -12, 12);
      }
      if (this.boardSquash !== 0 || this.boardSquashVel !== 0) {
        this.boardSquashVel += (-this.boardSquash * BOARD_SQUASH_STIFFNESS - this.boardSquashVel * BOARD_SQUASH_DAMPING) * h;
        this.boardSquash = clamp(this.boardSquash + this.boardSquashVel * h, -0.03, 0.035);
      }
      for (let i = 0; i < BOARD_CELL_COUNT; i += 1) {
        this.stepBuffer(this.cellSquash, this.cellSquashVel, i, CELL_SQUASH_STIFFNESS, CELL_SQUASH_DAMPING, -0.26, 0.34, h);
        this.stepBuffer(this.cellOffX, this.cellVelX, i, CELL_RIPPLE_STIFFNESS, CELL_RIPPLE_DAMPING, -MAX_CELL_RIPPLE_RATIO, MAX_CELL_RIPPLE_RATIO, h);
        this.stepBuffer(this.cellOffY, this.cellVelY, i, CELL_RIPPLE_STIFFNESS, CELL_RIPPLE_DAMPING, -MAX_CELL_RIPPLE_RATIO, MAX_CELL_RIPPLE_RATIO, h);
      }
    }

    let anyActive = false;
    if (Math.abs(this.boardOffsetY) < 0.03 && Math.abs(this.boardVelY) < 0.25) { this.boardOffsetY = 0; this.boardVelY = 0; }
    else anyActive = true;
    if (Math.abs(this.boardSquash) < 0.0004 && Math.abs(this.boardSquashVel) < 0.003) { this.boardSquash = 0; this.boardSquashVel = 0; }
    else anyActive = true;
    for (let i = 0; i < BOARD_CELL_COUNT; i += 1) {
      if (this.settleBuffer(this.cellSquash, this.cellSquashVel, i)) anyActive = true;
      if (this.settleBuffer(this.cellOffX, this.cellVelX, i)) anyActive = true;
      if (this.settleBuffer(this.cellOffY, this.cellVelY, i)) anyActive = true;
    }
    this.syncBoardScales();
    this.active = anyActive;
  }

  private stepBuffer(pos: Float32Array, vel: Float32Array, i: number, k: number, c: number, min: number, max: number, h: number): void {
    const p = pos[i]!; const v = vel[i]!;
    if (p === 0 && v === 0) return;
    const nv = v + (-p * k - v * c) * h;
    vel[i] = nv; pos[i] = clamp(p + nv * h, min, max);
  }

  private settleBuffer(pos: Float32Array, vel: Float32Array, i: number): boolean {
    if (Math.abs(pos[i]!) < POS_EPS && Math.abs(vel[i]!) < VEL_EPS) { pos[i] = 0; vel[i] = 0; return false; }
    return true;
  }

  private markAndClearCells(cells: readonly { readonly row: number; readonly col: number }[]): void {
    this.scratchMask.fill(0);
    for (let i = 0; i < cells.length; i += 1) {
      const c = cells[i]!;
      if (c.row < 0 || c.row >= BOARD_SIZE || c.col < 0 || c.col >= BOARD_SIZE) continue;
      const idx = c.row * BOARD_SIZE + c.col;
      this.scratchMask[idx] = 1;
      this.cellSquash[idx] = 0; this.cellSquashVel[idx] = 0;
      this.cellOffX[idx] = 0; this.cellOffY[idx] = 0; this.cellVelX[idx] = 0; this.cellVelY[idx] = 0;
    }
  }

  private applyRadialRipple(centerR: number, centerC: number, maxRadius: number, maxKick: number, velMul: number, quadratic: boolean): void {
    for (let r = 0; r < BOARD_SIZE; r += 1) {
      for (let c = 0; c < BOARD_SIZE; c += 1) {
        const idx = r * BOARD_SIZE + c;
        if (this.scratchMask[idx] !== 0) continue;
        const dx = c - centerC; const dy = r - centerR; const dist = Math.hypot(dx, dy);
        if (dist <= 0.001 || dist > maxRadius) continue;
        const lin = 1 - dist / maxRadius;
        const kick = maxKick * (quadratic ? lin * lin : lin * (0.35 + 0.65 * lin));
        this.addCellRipple(idx, dx / dist, dy / dist, kick, kick * velMul);
      }
    }
  }

  private addBoardThud(offY: number, velY: number, squash: number, squashVel: number): void {
    this.boardOffsetY = clamp(this.boardOffsetY + offY, -12, 12); this.boardVelY += velY;
    this.boardSquash = clamp(this.boardSquash + squash, -0.03, 0.035); this.boardSquashVel += squashVel;
    this.syncBoardScales();
  }

  private syncBoardScales(): void { this.boardScaleX = 1 + this.boardSquash * 0.45; this.boardScaleY = 1 - this.boardSquash * 0.55; }

  private addCellRipple(idx: number, nx: number, ny: number, posKick: number, velKick: number): void {
    this.cellOffX[idx] = clamp(this.cellOffX[idx]! + nx * posKick, -MAX_CELL_RIPPLE_RATIO, MAX_CELL_RIPPLE_RATIO);
    this.cellOffY[idx] = clamp(this.cellOffY[idx]! + ny * posKick, -MAX_CELL_RIPPLE_RATIO, MAX_CELL_RIPPLE_RATIO);
    this.cellVelX[idx] = this.cellVelX[idx]! + nx * velKick; this.cellVelY[idx] = this.cellVelY[idx]! + ny * velKick;
  }
}

/** Zero-GC micro Hit-Stop (36-45ms) for major blasts while leaving drag/touch input unfrozen. */
export class HitStopController {
  private remainingSeconds = 0;
  isFrozen(): boolean { return this.remainingSeconds > 0; }
  getRemainingSeconds(): number { return this.remainingSeconds; }
  reset(): void { this.remainingSeconds = 0; }

  trigger(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    const clamped = Math.min(seconds, HITSTOP_MAX_SECONDS);
    if (clamped > this.remainingSeconds) this.remainingSeconds = clamped;
  }

  onLinesCleared(payload: DomainEventMap['LINES_CLEARED']): number {
    const duration = payload.isAllClear ? HITSTOP_ALL_CLEAR_SECONDS
      : payload.linesCleared >= 4 ? HITSTOP_QUAD_SECONDS
        : payload.linesCleared === 3 ? HITSTOP_TRIPLE_SECONDS : 0;
    if (duration > 0) this.trigger(duration);
    return duration;
  }

  onBombDetonated(payload: DomainEventMap['BOMB_DETONATED']): number {
    if (payload.destroyedCells.length === 0) return 0;
    this.trigger(HITSTOP_BOMB_SECONDS);
    return HITSTOP_BOMB_SECONDS;
  }

  bindEvents(eventBus: EventBus<DomainEventMap>): Unsubscribe {
    const u1 = eventBus.on('LINES_CLEARED', (p) => { this.onLinesCleared(p); });
    const u2 = eventBus.on('BOMB_DETONATED', (p) => { this.onBombDetonated(p); });
    return () => { u1(); u2(); };
  }

  /** Consumes real dt and returns worldDt (0 while frozen, exact leftover on release frame). */
  consume(dtSeconds: number): number {
    if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) return 0;
    if (this.remainingSeconds <= 0) return dtSeconds;
    if (dtSeconds < this.remainingSeconds) { this.remainingSeconds -= dtSeconds; return 0; }
    const leftover = dtSeconds - this.remainingSeconds; this.remainingSeconds = 0;
    return leftover;
  }
}
