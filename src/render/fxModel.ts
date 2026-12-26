import type { Language } from '../shared/i18n';
import { BOARD_CELL_COUNT, BOARD_SIZE, CELL_CORE, CELL_EMPTY, CELL_GOLD, type CellCoord, type CellValue, type DomainEventMap, type TileColorId } from '../shared/types';
import { DEFAULT_THEME_ID, getThemeDefinition, type ThemeDefinition, type TileSwatch } from '../themes/themeRegistry';
import type { PortraitLayout } from './layout';
import { classifyScoreTier, evaluateSmartMovePraise, type ScoreTier } from './scoreFxModel';

export const MAX_PARTICLES = 220; export const MAX_CELL_FLASHES = 64; export const MAX_POPUPS = 16;
export const WHITE_CLEAR_FLASH_SECONDS = 0.05; export const SHAPE_SHARD = 0; export const SHAPE_SPARK = 1; export const SHAPE_STREAK = 2;
const PLACE_FLASH_SECONDS = 0.065; const POPUP_DURATION = 0.92; const POPUP_STAGGER_PX = 28; const SHAKE_DECAY_RATE = 11.5;

export interface PopupSlot { active: boolean; dirty: boolean; text: string; x: number; y: number; vy: number; color: number; baseScale: number; scale: number; alpha: number; life: number; maxLife: number; }
export interface BoardFlashState { active: boolean; color: number; peakAlpha: number; alpha: number; life: number; maxLife: number; }
export interface FxSimulationOptions { readonly theme?: ThemeDefinition; readonly language?: Language; readonly seed?: number; readonly getCellValue?: (row: number, col: number) => CellValue; }

/** Elastic spring-overshoot curve for Balatro floating score/combo popups. */
export function computePopupSpringScale(progress: number): number {
  const t = Math.min(Math.max(progress, 0), 1);
  if (t < 0.16) return 0.35 + (t / 0.16) * 0.95;
  if (t < 0.34) return 1.3 - ((t - 0.16) / 0.18) * 0.34;
  if (t < 0.48) return 0.96 + ((t - 0.34) / 0.14) * 0.06;
  return 1.02 - ((t - 0.48) / 0.52) * 0.06;
}

/** 100% Pure TypeScript Zero-GC FX simulation engine (typed-array pools + spring popups + shake). */
export class FxSimulation {
  readonly pActive = new Uint8Array(MAX_PARTICLES); readonly pShape = new Uint8Array(MAX_PARTICLES);
  readonly pX = new Float32Array(MAX_PARTICLES); readonly pY = new Float32Array(MAX_PARTICLES);
  readonly pVx = new Float32Array(MAX_PARTICLES); readonly pVy = new Float32Array(MAX_PARTICLES);
  readonly pGravity = new Float32Array(MAX_PARTICLES); readonly pScale = new Float32Array(MAX_PARTICLES);
  readonly pRot = new Float32Array(MAX_PARTICLES); readonly pVrot = new Float32Array(MAX_PARTICLES);
  readonly pLife = new Float32Array(MAX_PARTICLES); readonly pMaxLife = new Float32Array(MAX_PARTICLES);
  readonly pColor = new Uint32Array(MAX_PARTICLES);

  readonly fActive = new Uint8Array(MAX_CELL_FLASHES); readonly fLife = new Float32Array(MAX_CELL_FLASHES);
  readonly fMaxLife = new Float32Array(MAX_CELL_FLASHES); readonly fPeakAlpha = new Float32Array(MAX_CELL_FLASHES);
  readonly fColor = new Uint32Array(MAX_CELL_FLASHES);

  readonly boardFlash: BoardFlashState = { active: false, color: 0xffffff, peakAlpha: 0, alpha: 0, life: 0, maxLife: 0.1 };
  readonly popups: readonly PopupSlot[];
  shakeX = 0; shakeY = 0;

  private readonly placedOverlay = new Uint8Array(BOARD_CELL_COUNT);
  private readonly placedIndices = new Uint8Array(BOARD_CELL_COUNT);
  private placedOverlayCount = 0;
  private theme: ThemeDefinition; private language: Language;
  private getCellValue?: (row: number, col: number) => CellValue;
  private boardX = 16; private boardY = 120; private boardSize = 320; private cellSize = 40;
  private rngState: number; private particleCursor = 0; private popupCursor = 0;
  private activeParticleCount = 0; private activeFlashCount = 0; private activePopupCount = 0;
  private shakeAmp = 0; private shakePhase = 0;
  private lastFocalX = 176; private lastFocalY = 280; private framePopupStack = 0;

  constructor(options: FxSimulationOptions = {}) {
    this.theme = options.theme ?? getThemeDefinition(DEFAULT_THEME_ID);
    this.language = options.language ?? 'en';
    this.getCellValue = options.getCellValue;
    this.rngState = ((options.seed ?? 0x51a7f3) >>> 0) || 1;
    const slots: PopupSlot[] = new Array<PopupSlot>(MAX_POPUPS);
    for (let i = 0; i < MAX_POPUPS; i += 1) {
      slots[i] = { active: false, dirty: false, text: '', x: 0, y: 0, vy: -44, color: 0xffffff, baseScale: 1, scale: 1, alpha: 0, life: 0, maxLife: POPUP_DURATION };
    }
    this.popups = slots;
  }

  applyLayout(layout: PortraitLayout): void {
    this.boardX = layout.boardRect.x; this.boardY = layout.boardRect.y;
    this.boardSize = layout.boardRect.width; this.cellSize = layout.cellSize;
    this.lastFocalX = this.boardX + this.boardSize * 0.5; this.lastFocalY = this.boardY + this.boardSize * 0.5;
  }
  setTheme(theme: ThemeDefinition): void { this.theme = theme; }
  setLanguage(language: Language): void { this.language = language; }
  getActiveParticleCount(): number { return this.activeParticleCount; }
  getActiveFlashCount(): number { return this.activeFlashCount + (this.boardFlash.active ? 1 : 0); }
  getActivePopupCount(): number { return this.activePopupCount; }
  getActiveCount(): number { return this.activeParticleCount + this.getActiveFlashCount() + this.activePopupCount; }
  reset(): void {
    this.pActive.fill(0); this.fActive.fill(0); this.boardFlash.active = false; this.boardFlash.alpha = 0;
    for (let i = 0; i < MAX_POPUPS; i += 1) { this.popups[i]!.active = false; this.popups[i]!.alpha = 0; }
    this.activeParticleCount = 0; this.activeFlashCount = 0; this.activePopupCount = 0;
    this.shakeAmp = 0; this.shakeX = 0; this.shakeY = 0; this.framePopupStack = 0; this.clearPlacedOverlay();
  }

  onPiecePlaced(payload: DomainEventMap['PIECE_PLACED']): number {
    this.framePopupStack = 0; this.clearPlacedOverlay();
    const light = this.theme.mode === 'light';
    const sw = this.theme.palette.colors[payload.colorId]; const col = light ? sw.base : sw.light;
    for (let i = 0; i < payload.placedCells.length; i += 1) {
      const c = payload.placedCells[i]!; const idx = c.row * BOARD_SIZE + c.col;
      if (idx >= 0 && idx < BOARD_CELL_COUNT) { this.placedOverlay[idx] = payload.colorId; this.placedIndices[this.placedOverlayCount++] = idx; }
      this.spawnCellFlash(c.row, c.col, col, PLACE_FLASH_SECONDS, light ? 0.32 : 0.42);
      const cx = this.cellCenterX(c.col); const cy = this.cellCenterY(c.row);
      for (let k = 0; k < 2; k += 1) {
        const ang = this.nextUnit() * Math.PI * 2; const spd = 28 + this.nextUnit() * 58;
        this.spawnParticle(cx, cy, Math.cos(ang) * spd, Math.sin(ang) * spd - 16, 95, 0.48 + this.nextUnit() * 0.36, 0.24 + this.nextUnit() * 0.14, col, k === 0 ? SHAPE_SPARK : SHAPE_STREAK);
      }
    }
    this.updateFocalFromCells(payload.placedCells); return 0;
  }

  onLinesCleared(payload: DomainEventMap['LINES_CLEARED']): number {
    const light = this.theme.mode === 'light'; const cells = payload.clearedCells;
    const perCell = cells.length <= 8 ? 6 : cells.length <= 16 ? 5 : 4;
    const speedBoost = payload.isAllClear ? 1.25 : payload.linesCleared >= 3 ? 1.14 : 1.0;
    const flashAlpha = payload.isAllClear ? 0.86 : payload.linesCleared >= 3 ? 0.76 : payload.linesCleared === 2 ? 0.6 : 0.42;
    for (let i = 0; i < cells.length; i += 1) {
      const c = cells[i]!; const sw = this.resolveCellSwatch(c.row, c.col);
      this.spawnCellFlash(c.row, c.col, light ? sw.core : 0xffffff, WHITE_CLEAR_FLASH_SECONDS, flashAlpha);
      const cx = this.cellCenterX(c.col); const cy = this.cellCenterY(c.row);
      for (let k = 0; k < perCell; k += 1) {
        const ang = this.nextUnit() * Math.PI * 2; const isStreak = k === 1;
        const spd = (isStreak ? 135 + this.nextUnit() * 205 : 75 + this.nextUnit() * 180) * speedBoost;
        const tint = light ? (k === 0 ? sw.dark : k === 1 ? sw.base : sw.core) : (k === 0 ? sw.light : k === 1 ? sw.core : k === perCell - 1 ? sw.light : sw.base);
        const shape = k === 0 ? SHAPE_SPARK : isStreak ? SHAPE_STREAK : SHAPE_SHARD;
        this.spawnParticle(cx + (this.nextUnit() - 0.5) * this.cellSize * 0.46, cy + (this.nextUnit() - 0.5) * this.cellSize * 0.46, Math.cos(ang) * spd, Math.sin(ang) * spd - (isStreak ? 32 : 58), isStreak ? 210 : 370, (isStreak ? 0.85 : 0.78) + this.nextUnit() * 0.65, (isStreak ? 0.34 : 0.44) + this.nextUnit() * 0.28, tint, shape);
      }
    }
    this.updateFocalFromCells(cells); const n = payload.linesCleared;
    this.addShake(payload.isAllClear ? 11.5 : n >= 4 ? 10.0 : n === 3 ? 7.2 : n === 2 ? 4.6 : 2.6);
    if (payload.isAllClear) {
      this.triggerBoardFlash(this.theme.ui.accentGold, 0.16, light ? 0.3 : 0.48);
      this.spawnPopup(this.language === 'vi' ? 'DỌN SẠCH BÀN!' : 'ALL CLEAR!', this.lastFocalX, this.lastFocalY, this.theme.ui.accentGold, 1.28);
    } else if (n >= 2) {
      const label = n >= 4 ? (this.language === 'vi' ? `SIÊU NỔ x${n}!` : `MEGA x${n}!`) : n === 3 ? (this.language === 'vi' ? 'ĂN BA!' : 'TRIPLE!') : (this.language === 'vi' ? 'ĂN ĐÔI!' : 'DOUBLE!');
      const tone = n >= 3 ? this.theme.ui.accentSecondary : this.theme.ui.accentPrimary;
      if (n >= 3) this.triggerBoardFlash(tone, 0.1, light ? 0.18 : 0.26);
      this.spawnPopup(label, this.lastFocalX, this.lastFocalY, tone, n >= 4 ? 1.24 : n === 3 ? 1.14 : 1.02);
    }
    return payload.isAllClear ? 1.0 : n >= 4 ? 0.85 : n === 3 ? 0.55 : n === 2 ? 0.28 : 0;
  }

  onComboHit(payload: DomainEventMap['COMBO_HIT']): number {
    const c = payload.comboCount; const altColor = this.theme.mode === 'light' ? this.theme.ui.accentGold : 0xffffff;
    const color = c >= 4 ? this.theme.ui.accentGold : c >= 3 ? this.theme.ui.accentSecondary : this.theme.ui.accentPrimary;
    this.spawnPopup(`COMBO x${c}!  +${payload.pointsAwarded}`, this.lastFocalX, this.lastFocalY, color, Math.min(1.42, 0.98 + c * 0.08));
    const rays = Math.min(16, 8 + c * 2);
    for (let i = 0; i < rays; i += 1) {
      const ang = (i / rays) * Math.PI * 2 + this.nextUnit() * 0.25; const spd = 110 + this.nextUnit() * 145;
      this.spawnParticle(this.lastFocalX, this.lastFocalY, Math.cos(ang) * spd, Math.sin(ang) * spd - 35, 180, 0.68 + this.nextUnit() * 0.5, 0.4 + this.nextUnit() * 0.2, i % 2 === 0 ? color : altColor, i % 2 === 0 ? SHAPE_STREAK : SHAPE_SPARK);
    }
    if (c >= 3) this.addShake(Math.min(8.5, 2.5 + c * 0.9));
    return c >= 5 ? 0.72 : c >= 3 ? 0.45 : c >= 2 ? 0.25 : 0;
  }

  onCoreBroken(payload: DomainEventMap['CORE_BROKEN']): number {
    const label = payload.clearedCount > 1 ? (this.language === 'vi' ? `PHÁ LÕI x${payload.clearedCount}!` : `CORE x${payload.clearedCount}!`) : (this.language === 'vi' ? 'PHÁ LÕI!' : 'CORE SHATTERED!');
    this.spawnPopup(label, this.lastFocalX, this.lastFocalY, this.theme.ui.accentGold, 1.12); this.addShake(4.2);
    const burst = Math.min(24, payload.clearedCount * 12); const coreSpark = this.theme.mode === 'light' ? this.theme.ui.accentGold : 0xfff7cf;
    for (let i = 0; i < burst; i += 1) {
      const ang = this.nextUnit() * Math.PI * 2; const spd = 115 + this.nextUnit() * 175;
      const shape = i % 3 === 0 ? SHAPE_STREAK : i % 3 === 1 ? SHAPE_SPARK : SHAPE_SHARD;
      this.spawnParticle(this.lastFocalX, this.lastFocalY, Math.cos(ang) * spd, Math.sin(ang) * spd - 52, 260, 0.8 + this.nextUnit() * 0.55, 0.44 + this.nextUnit() * 0.24, i % 2 === 0 ? coreSpark : this.theme.palette.core.base, shape);
    }
    return 0.46;
  }

  onBombDetonated(payload: DomainEventMap['BOMB_DETONATED']): number {
    this.framePopupStack = 0; const light = this.theme.mode === 'light';
    const ox = this.cellCenterX(payload.centerCol); const oy = this.cellCenterY(payload.centerRow);
    this.lastFocalX = ox; this.lastFocalY = oy;
    for (let i = 0; i < payload.destroyedCells.length; i += 1) {
      const c = payload.destroyedCells[i]!; const sw = this.resolveCellSwatch(c.row, c.col);
      this.spawnCellFlash(c.row, c.col, light ? this.theme.ui.accentSecondary : 0xffd1e6, WHITE_CLEAR_FLASH_SECONDS, light ? 0.72 : 0.98);
      const cx = this.cellCenterX(c.col); const cy = this.cellCenterY(c.row);
      const baseAng = cx === ox && cy === oy ? this.nextUnit() * Math.PI * 2 : Math.atan2(cy - oy, cx - ox);
      for (let k = 0; k < 7; k += 1) {
        const ang = baseAng + (this.nextUnit() - 0.5) * 1.05; const isStreak = k < 2;
        const spd = (isStreak ? 185 : 120) + this.nextUnit() * 215;
        const tint = light ? (k === 0 ? this.theme.ui.accentGold : k === 1 ? this.theme.ui.accentSecondary : k === 2 ? sw.dark : sw.base) : (k === 0 ? 0xffffff : k === 1 ? 0xff3d8b : k === 2 ? sw.light : sw.base);
        const shape = isStreak ? SHAPE_STREAK : k === 2 ? SHAPE_SPARK : SHAPE_SHARD;
        this.spawnParticle(cx, cy, Math.cos(ang) * spd, Math.sin(ang) * spd - 45, isStreak ? 200 : 350, 0.85 + this.nextUnit() * 0.72, 0.42 + this.nextUnit() * 0.28, tint, shape);
      }
    }
    this.triggerBoardFlash(this.theme.ui.accentSecondary, 0.13, light ? 0.26 : 0.4); this.addShake(10.0);
    const base = this.language === 'vi' ? 'BOM 3×3!' : 'NOVA BLAST!';
    this.spawnPopup(payload.bonusPoints > 0 ? `${base}  +${payload.bonusPoints}` : base, ox, oy, this.theme.ui.accentSecondary, 1.24);
    return 0.88;
  }

  onScoreGained(payload: DomainEventMap['SCORE_GAINED']): number {
    if (payload.points <= 0) return 0;
    const tier = classifyScoreTier(payload); const light = this.theme.mode === 'light';
    if (payload.originCells.length > 0) this.updateFocalFromCells(payload.originCells);
    if (payload.source === 'PLACE') this.spawnPopup(`+${payload.points}`, this.lastFocalX, this.lastFocalY - 6, light ? this.theme.ui.accentPrimary : 0xdcf8ff, 0.78);
    else if (payload.source === 'CLEAR' && payload.linesCleared === 1 && payload.comboCount < 2) this.spawnPopup(`+${payload.points}`, this.lastFocalX, this.lastFocalY, this.theme.ui.accentPrimary, 0.98);
    else if (payload.source === 'REWARD') this.spawnPopup(`+${payload.points}`, this.boardX + this.boardSize * 0.5, this.boardY + this.boardSize * 0.42, this.theme.ui.accentGold, 1.15);
    const praise = evaluateSmartMovePraise(payload, this.language);
    if (praise && payload.source !== 'STAGE_BONUS' && !payload.isAllClear) {
      const col = praise.tone === 'gold' ? this.theme.ui.accentGold : praise.tone === 'magenta' ? this.theme.ui.accentSecondary : this.theme.ui.accentPrimary;
      this.spawnPopup(praise.text, this.lastFocalX, this.lastFocalY - 12, col, praise.scale);
    }
    return tier >= 4 ? 0.35 : 0;
  }
  spawnHudImpactSparks(x: number, y: number, tier: ScoreTier): void {
    const count = tier >= 4 ? 4 : tier >= 2 ? 2 : 1; const light = this.theme.mode === 'light';
    const col = tier >= 4 ? this.theme.ui.accentGold : tier >= 3 ? this.theme.ui.accentSecondary : this.theme.ui.accentPrimary;
    for (let i = 0; i < count; i += 1) {
      const ang = this.nextUnit() * Math.PI * 2; const spd = 45 + this.nextUnit() * (55 + tier * 18);
      this.spawnParticle(x, y, Math.cos(ang) * spd, Math.sin(ang) * spd - 10, 60, 0.45 + tier * 0.1, 0.22 + this.nextUnit() * 0.12, i === 0 ? (light ? this.theme.ui.accentGold : 0xffffff) : col, i % 2 === 0 ? SHAPE_SPARK : SHAPE_STREAK);
    }
  }
  onStageCleared(payload: DomainEventMap['STAGE_CLEARED']): number {
    const cx = this.boardX + this.boardSize * 0.5; const cy = this.boardY + this.boardSize * 0.44;
    this.triggerBoardFlash(this.theme.ui.accentGold, 0.16, 0.34); this.addShake(5.5);
    this.spawnPopup(this.language === 'vi' ? `QUA MÀN!  +${payload.stageBonus}` : `STAGE CLEAR!  +${payload.stageBonus}`, cx, cy, this.theme.ui.accentGold, 1.32);
    const { accentGold, accentPrimary, accentSecondary } = this.theme.ui;
    for (let i = 0; i < 42; i += 1) {
      const ang = -Math.PI * 0.85 + this.nextUnit() * Math.PI * 0.7; const spd = 130 + this.nextUnit() * 225;
      const tint = i % 3 === 0 ? accentGold : i % 3 === 1 ? accentPrimary : accentSecondary;
      const shape = i % 3 === 0 ? SHAPE_STREAK : i % 3 === 1 ? SHAPE_SPARK : SHAPE_SHARD;
      this.spawnParticle(cx + (this.nextUnit() - 0.5) * this.boardSize * 0.55, cy, Math.cos(ang) * spd, Math.sin(ang) * spd - 65, 285, 0.78 + this.nextUnit() * 0.65, 0.62 + this.nextUnit() * 0.38, tint, shape);
    }
    return 0.78;
  }

  update(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    let pCount = 0; let fCount = 0; let popCount = 0;
    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      if (this.pActive[i] === 0) continue;
      const life = this.pLife[i]! - dt;
      if (life <= 0) { this.pActive[i] = 0; continue; }
      this.pLife[i] = life;
      const vy = this.pVy[i]! + this.pGravity[i]! * dt;
      this.pVy[i] = vy; this.pX[i] = this.pX[i]! + this.pVx[i]! * dt; this.pY[i] = this.pY[i]! + vy * dt;
      this.pRot[i] = this.pRot[i]! + this.pVrot[i]! * dt; pCount += 1;
    }
    this.activeParticleCount = pCount;
    for (let i = 0; i < MAX_CELL_FLASHES; i += 1) {
      if (this.fActive[i] === 0) continue;
      const life = this.fLife[i]! - dt;
      if (life <= 0) { this.fActive[i] = 0; continue; }
      this.fLife[i] = life; fCount += 1;
    }
    this.activeFlashCount = fCount;
    if (this.boardFlash.active) {
      this.boardFlash.life -= dt;
      if (this.boardFlash.life <= 0) { this.boardFlash.active = false; this.boardFlash.alpha = 0; }
      else { const r = this.boardFlash.life / this.boardFlash.maxLife; this.boardFlash.alpha = this.boardFlash.peakAlpha * r * r; }
    }
    for (let i = 0; i < MAX_POPUPS; i += 1) {
      const s = this.popups[i]!; if (!s.active) continue;
      s.life -= dt; if (s.life <= 0) { s.active = false; s.alpha = 0; continue; }
      const t = 1 - s.life / s.maxLife; s.y += s.vy * dt; s.vy *= Math.exp(-2.4 * dt);
      s.scale = s.baseScale * computePopupSpringScale(t); s.alpha = t > 0.65 ? Math.max(0, 1 - (t - 0.65) / 0.35) : 1; popCount += 1;
    }
    this.activePopupCount = popCount;
    if (this.shakeAmp > 0) {
      this.shakePhase += dt * 62; this.shakeAmp *= Math.exp(-SHAKE_DECAY_RATE * dt);
      if (this.shakeAmp < 0.12) { this.shakeAmp = 0; this.shakeX = 0; this.shakeY = 0; }
      else { this.shakeX = Math.sin(this.shakePhase) * this.shakeAmp; this.shakeY = Math.cos(this.shakePhase * 1.37 + 0.9) * this.shakeAmp * 0.85; }
    }
  }

  private nextUnit(): number { this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) >>> 0; return this.rngState / 0x100000000; }
  private cellCenterX(col: number): number { return this.boardX + (col + 0.5) * this.cellSize; }
  private cellCenterY(row: number): number { return this.boardY + (row + 0.5) * this.cellSize; }
  private clearPlacedOverlay(): void { for (let i = 0; i < this.placedOverlayCount; i += 1) this.placedOverlay[this.placedIndices[i]!] = 0; this.placedOverlayCount = 0; }

  private resolveCellSwatch(row: number, col: number): TileSwatch {
    const idx = row * BOARD_SIZE + col;
    const placedVal = idx >= 0 && idx < BOARD_CELL_COUNT ? this.placedOverlay[idx]! : 0;
    const val: CellValue = placedVal !== 0 ? (placedVal as TileColorId) : (this.getCellValue?.(row, col) ?? CELL_EMPTY);
    const p = this.theme.palette;
    return val === CELL_CORE ? p.core : val === CELL_GOLD ? p.gold : val >= 1 && val <= 6 ? p.colors[val as TileColorId] : p.colors[1];
  }

  private updateFocalFromCells(cells: readonly CellCoord[]): void {
    if (cells.length === 0) return;
    let sumX = 0; let sumY = 0;
    for (let i = 0; i < cells.length; i += 1) { sumX += this.cellCenterX(cells[i]!.col); sumY += this.cellCenterY(cells[i]!.row); }
    const padX = this.boardSize * 0.22; const padY = this.boardSize * 0.18;
    this.lastFocalX = Math.min(Math.max(sumX / cells.length, this.boardX + padX), this.boardX + this.boardSize - padX);
    this.lastFocalY = Math.min(Math.max(sumY / cells.length, this.boardY + padY), this.boardY + this.boardSize - padY);
  }

  private spawnParticle(x: number, y: number, vx: number, vy: number, gravity: number, scale: number, life: number, color: number, shape: number): void {
    const idx = this.particleCursor; this.particleCursor = (idx + 1) % MAX_PARTICLES;
    if (this.pActive[idx] === 0) this.activeParticleCount += 1;
    this.pActive[idx] = 1; this.pShape[idx] = shape; this.pX[idx] = x; this.pY[idx] = y;
    this.pVx[idx] = vx; this.pVy[idx] = vy; this.pGravity[idx] = gravity; this.pScale[idx] = scale;
    this.pRot[idx] = this.nextUnit() * Math.PI * 2; this.pVrot[idx] = (this.nextUnit() - 0.5) * 14;
    this.pLife[idx] = life; this.pMaxLife[idx] = life; this.pColor[idx] = color;
  }

  private spawnCellFlash(row: number, col: number, color: number, duration: number, peakAlpha: number): void {
    const idx = row * BOARD_SIZE + col;
    if (idx < 0 || idx >= MAX_CELL_FLASHES) return;
    if (this.fActive[idx] === 0) this.activeFlashCount += 1;
    this.fActive[idx] = 1; this.fLife[idx] = duration; this.fMaxLife[idx] = duration; this.fPeakAlpha[idx] = peakAlpha; this.fColor[idx] = color;
  }
  private triggerBoardFlash(color: number, duration: number, peakAlpha: number): void { this.boardFlash.active = true; this.boardFlash.color = color; this.boardFlash.life = duration; this.boardFlash.maxLife = duration; this.boardFlash.peakAlpha = peakAlpha; this.boardFlash.alpha = peakAlpha; }
  private spawnPopup(text: string, x: number, y: number, color: number, baseScale: number): void {
    const idx = this.popupCursor; this.popupCursor = (idx + 1) % MAX_POPUPS; const slot = this.popups[idx]!;
    if (!slot.active) this.activePopupCount += 1;
    slot.active = true; slot.dirty = true; slot.text = text; slot.x = x; slot.y = Math.max(this.boardY + 18, y - this.framePopupStack++ * POPUP_STAGGER_PX);
    slot.vy = -52; slot.color = color; slot.baseScale = baseScale; slot.scale = baseScale * 0.35; slot.alpha = 1; slot.life = POPUP_DURATION; slot.maxLife = POPUP_DURATION;
  }
  private addShake(amplitude: number): void { this.shakeAmp = amplitude > this.shakeAmp ? amplitude : Math.min(13, this.shakeAmp + amplitude * 0.3); }
}
