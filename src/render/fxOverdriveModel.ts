import type { EventBus, Unsubscribe } from '../shared/eventBus';
import { BOARD_SIZE, type CellCoord, type DomainEventMap } from '../shared/types';
import { DEFAULT_THEME_ID, getThemeDefinition, type ThemeDefinition } from '../themes/themeRegistry';
import type { PortraitLayout } from './layout';

export const MAX_LINE_BEAMS = 16; export const MAX_SHOCKWAVES = 8; export const MAX_FLARES = 4;
const COMBO_GRACE_MOVES = 1;
export type ComboAuraTier = 0 | 1 | 2 | 3;
export interface ComboAuraReadout {
  readonly comboCount: number; readonly tier: ComboAuraTier;
  readonly intensity: number; readonly pulseFlash: number; readonly phase: number;
}

/**
 * Pure TS Zero-GC state machine driving the board border's Combo Hype Aura.
 * Tracks combo streak strictly via Domain Events (mirrors core 1-move grace window).
 */
export class ComboAuraState {
  private comboCount = 0;
  private movesSinceClear = 0;
  private intensity = 0;
  private pulseFlash = 0;
  private phase = 0;

  getComboCount(): number { return this.comboCount; }
  getIntensity(): number { return this.intensity; }
  getPulseFlash(): number { return this.pulseFlash; }
  getPhase(): number { return this.phase; }

  getTier(): ComboAuraTier {
    if (this.comboCount >= 4) return 3;
    if (this.comboCount === 3) return 2;
    if (this.comboCount === 2) return 1;
    return 0;
  }

  getTargetIntensity(): number {
    if (this.comboCount >= 5) return 1.0;
    if (this.comboCount === 4) return 0.88;
    if (this.comboCount === 3) return 0.68;
    if (this.comboCount === 2) return 0.42;
    return 0;
  }

  read(): ComboAuraReadout {
    return { comboCount: this.comboCount, tier: this.getTier(), intensity: this.intensity, pulseFlash: this.pulseFlash, phase: this.phase };
  }
  reset(): void { this.comboCount = 0; this.movesSinceClear = 0; this.intensity = 0; this.pulseFlash = 0; this.phase = 0; }
  onStageReset(): void { this.comboCount = 0; this.movesSinceClear = 0; this.pulseFlash = 0; }
  onPiecePlaced(): void {
    if (this.comboCount <= 0) return;
    this.movesSinceClear += 1;
    if (this.movesSinceClear > COMBO_GRACE_MOVES) { this.comboCount = 0; this.movesSinceClear = 0; }
  }
  onLinesCleared(): void { if (this.comboCount === 0) this.comboCount = 1; this.movesSinceClear = 0; }
  onComboHit(comboCount: number): void {
    const safe = Math.max(0, Math.floor(comboCount));
    this.comboCount = safe; this.movesSinceClear = 0;
    if (safe >= 2) this.pulseFlash = Math.min(1, 0.55 + safe * 0.12);
  }

  bindEvents(eventBus: EventBus<DomainEventMap>): Unsubscribe {
    const unsubs: Unsubscribe[] = [
      eventBus.on('RUN_STARTED', () => this.reset()),
      eventBus.on('STAGE_STARTED', () => this.onStageReset()),
      eventBus.on('RUN_FAILED', () => this.onStageReset()),
      eventBus.on('PIECE_PLACED', () => this.onPiecePlaced()),
      eventBus.on('LINES_CLEARED', () => this.onLinesCleared()),
      eventBus.on('COMBO_HIT', (p) => this.onComboHit(p.comboCount)),
    ];
    return () => { for (let i = 0; i < unsubs.length; i += 1) unsubs[i]!(); };
  }

  update(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const target = this.getTargetIntensity();
    const rate = target > this.intensity ? 9.5 : 3.2;
    this.intensity += (target - this.intensity) * (1 - Math.exp(-rate * dt));
    if (target === 0 && this.intensity < 0.004) this.intensity = 0;

    if (this.pulseFlash > 0) {
      this.pulseFlash *= Math.exp(-6.5 * dt);
      if (this.pulseFlash < 0.004) this.pulseFlash = 0;
    }

    this.phase += dt * (2.2 + this.intensity * 5.8);
    if (this.phase > Math.PI * 200) this.phase -= Math.PI * 200;
  }
}

/**
 * 100% Pure TS Zero-GC simulation for neon line-clear sweep beams, concentric shockwave rings,
 * and cinematic Bomb 3x3 / All Clear core flares.
 */
export class FxOverdriveSimulation {
  readonly bActive = new Uint8Array(MAX_LINE_BEAMS); readonly bIsRow = new Uint8Array(MAX_LINE_BEAMS);
  readonly bIndex = new Uint8Array(MAX_LINE_BEAMS); readonly bLife = new Float32Array(MAX_LINE_BEAMS);
  readonly bMaxLife = new Float32Array(MAX_LINE_BEAMS); readonly bThickness = new Float32Array(MAX_LINE_BEAMS);
  readonly bColor = new Uint32Array(MAX_LINE_BEAMS);

  readonly rActive = new Uint8Array(MAX_SHOCKWAVES); readonly rX = new Float32Array(MAX_SHOCKWAVES);
  readonly rY = new Float32Array(MAX_SHOCKWAVES); readonly rStartRadius = new Float32Array(MAX_SHOCKWAVES);
  readonly rEndRadius = new Float32Array(MAX_SHOCKWAVES); readonly rLife = new Float32Array(MAX_SHOCKWAVES);
  readonly rMaxLife = new Float32Array(MAX_SHOCKWAVES); readonly rPeakAlpha = new Float32Array(MAX_SHOCKWAVES);
  readonly rColor = new Uint32Array(MAX_SHOCKWAVES);

  readonly flActive = new Uint8Array(MAX_FLARES); readonly flX = new Float32Array(MAX_FLARES);
  readonly flY = new Float32Array(MAX_FLARES); readonly flMaxRadius = new Float32Array(MAX_FLARES);
  readonly flLife = new Float32Array(MAX_FLARES); readonly flMaxLife = new Float32Array(MAX_FLARES);
  readonly flColor = new Uint32Array(MAX_FLARES);

  private theme: ThemeDefinition;
  private boardX = 16; private boardY = 120; private boardSize = 320; private cellSize = 40;
  private lastFocalX = 176; private lastFocalY = 280;
  private beamCursor = 0; private ringCursor = 0; private flareCursor = 0;
  private activeBeams = 0; private activeRings = 0; private activeFlares = 0;

  constructor(theme?: ThemeDefinition) {
    this.theme = theme ?? getThemeDefinition(DEFAULT_THEME_ID);
  }

  applyLayout(layout: PortraitLayout): void {
    this.boardX = layout.boardRect.x; this.boardY = layout.boardRect.y;
    this.boardSize = layout.boardRect.width; this.cellSize = layout.cellSize;
    this.lastFocalX = this.boardX + this.boardSize * 0.5; this.lastFocalY = this.boardY + this.boardSize * 0.5;
  }

  setTheme(theme: ThemeDefinition): void { this.theme = theme; }
  getActiveBeamCount(): number { return this.activeBeams; }
  getActiveShockwaveCount(): number { return this.activeRings; }
  getActiveFlareCount(): number { return this.activeFlares; }
  getActiveCount(): number { return this.activeBeams + this.activeRings + this.activeFlares; }

  reset(): void {
    this.bActive.fill(0); this.rActive.fill(0); this.flActive.fill(0);
    this.beamCursor = 0; this.ringCursor = 0; this.flareCursor = 0;
    this.activeBeams = 0; this.activeRings = 0; this.activeFlares = 0;
  }

  onPiecePlaced(payload: DomainEventMap['PIECE_PLACED']): void {
    this.updateFocalFromCells(payload.placedCells);
  }

  onLinesCleared(payload: DomainEventMap['LINES_CLEARED']): void {
    this.updateFocalFromCells(payload.clearedCells);
    const n = payload.linesCleared;
    const beamColor = payload.isAllClear || payload.clearedCoreCount > 0
      ? this.theme.ui.accentGold
      : n >= 3 ? this.theme.ui.accentSecondary : this.theme.ui.accentPrimary;
    const duration = payload.isAllClear ? 0.36 : n >= 4 ? 0.34 : n === 3 ? 0.3 : n === 2 ? 0.27 : 0.23;
    const thickness = payload.isAllClear ? 1.32 : n >= 4 ? 1.22 : n === 3 ? 1.06 : n === 2 ? 0.88 : 0.62;

    for (let i = 0; i < payload.rows.length; i += 1) {
      this.spawnBeam(true, payload.rows[i]!, beamColor, duration, thickness);
    }
    for (let i = 0; i < payload.cols.length; i += 1) {
      this.spawnBeam(false, payload.cols[i]!, beamColor, duration, thickness);
    }

    const light = this.theme.mode === 'light';
    if (payload.isAllClear) {
      const cx = this.boardX + this.boardSize * 0.5;
      const cy = this.boardY + this.boardSize * 0.5;
      this.spawnShockwave(cx, cy, this.cellSize * 0.6, this.boardSize * 0.88, 0.42, 0.95, this.theme.ui.accentGold);
      this.spawnShockwave(cx, cy, this.cellSize * 0.3, this.boardSize * 0.64, 0.32, 0.85, light ? this.theme.ui.accentPrimary : 0xffffff);
      this.spawnFlare(cx, cy, this.boardSize * 0.46, 0.32, this.theme.ui.accentGold);
    } else if (n >= 2) {
      const endR = this.boardSize * (n >= 4 ? 0.72 : n === 3 ? 0.58 : 0.42);
      const dur = n >= 4 ? 0.38 : n === 3 ? 0.33 : 0.27;
      this.spawnShockwave(this.lastFocalX, this.lastFocalY, this.cellSize * 0.35, endR, dur, n >= 3 ? 0.9 : 0.72, beamColor);
      if (n >= 4) {
        this.spawnShockwave(this.lastFocalX, this.lastFocalY, this.cellSize * 0.2, endR * 0.74, 0.28, 0.82, light ? this.theme.ui.accentGold : 0xffffff);
      }
    }
  }

  onCoreBroken(payload: DomainEventMap['CORE_BROKEN']): void {
    const scale = payload.clearedCount > 1 || payload.remainingCount === 0 ? 1.2 : 1.0;
    this.spawnShockwave(
      this.lastFocalX, this.lastFocalY,
      this.cellSize * 0.28, this.cellSize * 3.4 * scale, 0.34, 0.92, this.theme.ui.accentGold,
    );
    this.spawnFlare(this.lastFocalX, this.lastFocalY, this.cellSize * 2.1 * scale, 0.24, this.theme.mode === 'light' ? this.theme.ui.accentGold : 0xfff3b0);
  }

  onBombDetonated(payload: DomainEventMap['BOMB_DETONATED']): void {
    const light = this.theme.mode === 'light';
    const ox = this.boardX + (payload.centerCol + 0.5) * this.cellSize;
    const oy = this.boardY + (payload.centerRow + 0.5) * this.cellSize;
    this.lastFocalX = ox; this.lastFocalY = oy;
    this.spawnShockwave(ox, oy, this.cellSize * 0.4, this.cellSize * 4.8, 0.4, 0.98, light ? this.theme.ui.accentSecondary : 0xff3d8b);
    this.spawnShockwave(ox, oy, this.cellSize * 0.2, this.cellSize * 3.5, 0.29, 0.92, this.theme.ui.accentGold);
    this.spawnFlare(ox, oy, this.cellSize * 3.1, 0.3, light ? this.theme.ui.accentSecondary : 0xffe4f0);
  }

  onStageCleared(): void {
    const cx = this.boardX + this.boardSize * 0.5;
    const cy = this.boardY + this.boardSize * 0.48;
    this.spawnShockwave(cx, cy, this.cellSize * 0.5, this.boardSize * 0.82, 0.46, 0.9, this.theme.ui.accentGold);
  }

  update(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    let bCount = 0; let rCount = 0; let flCount = 0;

    for (let i = 0; i < MAX_LINE_BEAMS; i += 1) {
      if (this.bActive[i] === 0) continue;
      const life = this.bLife[i]! - dt;
      if (life <= 0) { this.bActive[i] = 0; continue; }
      this.bLife[i] = life; bCount += 1;
    }
    this.activeBeams = bCount;

    for (let i = 0; i < MAX_SHOCKWAVES; i += 1) {
      if (this.rActive[i] === 0) continue;
      const life = this.rLife[i]! - dt;
      if (life <= 0) { this.rActive[i] = 0; continue; }
      this.rLife[i] = life; rCount += 1;
    }
    this.activeRings = rCount;

    for (let i = 0; i < MAX_FLARES; i += 1) {
      if (this.flActive[i] === 0) continue;
      const life = this.flLife[i]! - dt;
      if (life <= 0) { this.flActive[i] = 0; continue; }
      this.flLife[i] = life; flCount += 1;
    }
    this.activeFlares = flCount;
  }

  private updateFocalFromCells(cells: readonly CellCoord[]): void {
    if (cells.length === 0) return;
    let sx = 0; let sy = 0;
    for (let i = 0; i < cells.length; i += 1) {
      sx += this.boardX + (cells[i]!.col + 0.5) * this.cellSize;
      sy += this.boardY + (cells[i]!.row + 0.5) * this.cellSize;
    }
    this.lastFocalX = sx / cells.length;
    this.lastFocalY = sy / cells.length;
  }

  private spawnBeam(isRow: boolean, index: number, color: number, duration: number, thickness: number): void {
    if (index < 0 || index >= BOARD_SIZE) return;
    const slot = this.beamCursor; this.beamCursor = (slot + 1) % MAX_LINE_BEAMS;
    if (this.bActive[slot] === 0) this.activeBeams += 1;
    this.bActive[slot] = 1; this.bIsRow[slot] = isRow ? 1 : 0; this.bIndex[slot] = index;
    this.bLife[slot] = duration; this.bMaxLife[slot] = duration;
    this.bThickness[slot] = thickness; this.bColor[slot] = color;
  }

  private spawnShockwave(x: number, y: number, startR: number, endR: number, duration: number, peakAlpha: number, color: number): void {
    const slot = this.ringCursor; this.ringCursor = (slot + 1) % MAX_SHOCKWAVES;
    if (this.rActive[slot] === 0) this.activeRings += 1;
    this.rActive[slot] = 1; this.rX[slot] = x; this.rY[slot] = y;
    this.rStartRadius[slot] = startR; this.rEndRadius[slot] = endR;
    this.rLife[slot] = duration; this.rMaxLife[slot] = duration;
    this.rPeakAlpha[slot] = peakAlpha; this.rColor[slot] = color;
  }

  private spawnFlare(x: number, y: number, maxRadius: number, duration: number, color: number): void {
    const slot = this.flareCursor; this.flareCursor = (slot + 1) % MAX_FLARES;
    if (this.flActive[slot] === 0) this.activeFlares += 1;
    this.flActive[slot] = 1; this.flX[slot] = x; this.flY[slot] = y;
    this.flMaxRadius[slot] = maxRadius; this.flLife[slot] = duration; this.flMaxLife[slot] = duration;
    this.flColor[slot] = color;
  }
}
