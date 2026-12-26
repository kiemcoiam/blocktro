import type { Language } from '../shared/i18n';
import { type CellCoord, type DomainEventMap } from '../shared/types';
import { DEFAULT_THEME_ID, getThemeDefinition, type ThemeDefinition } from '../themes/themeRegistry';
import type { PortraitLayout } from './layout';

export type ScoreTier = 1 | 2 | 3 | 4 | 5;
export type VoicePraiseKey =
  | 'nice'
  | 'awesome'
  | 'brilliant'
  | 'combo'
  | 'unstoppable'
  | 'godlike'
  | 'perfection'
  | 'stage_clear';

export interface PraiseCallout {
  readonly key: VoicePraiseKey;
  readonly text: string;
  readonly tone: 'cyan' | 'gold' | 'magenta';
  readonly scale: number;
  readonly priority: number;
}

export const MAX_SCORE_ORBS = 32;

const TIER_ORB_COUNTS: readonly [number, number, number, number, number] = [2, 4, 7, 12, 18];

/** Classifies any score-gain event into 5 escalating visual/audio intensity tiers. */
export function classifyScoreTier(payload: DomainEventMap['SCORE_GAINED']): ScoreTier {
  if (
    payload.isAllClear ||
    payload.source === 'STAGE_BONUS' ||
    payload.linesCleared >= 4 ||
    payload.comboCount >= 5 ||
    payload.points >= 1500
  ) {
    return 5;
  }
  if (
    payload.linesCleared === 3 ||
    payload.comboCount >= 3 ||
    (payload.clearedRowsCount >= 1 && payload.clearedColsCount >= 1) ||
    payload.points >= 800
  ) {
    return 4;
  }
  if (
    payload.linesCleared === 2 ||
    payload.comboCount === 2 ||
    payload.source === 'BOMB' ||
    payload.source === 'REWARD' ||
    payload.points >= 350
  ) {
    return 3;
  }
  if (payload.linesCleared === 1 || payload.clearedGoldCount > 0 || payload.points >= 100) {
    return 2;
  }
  return 1;
}

/** Evaluates whether a scoring event deserves a Smart-Move / Milestone Praise banner & voice line. */
export function evaluateSmartMovePraise(
  payload: DomainEventMap['SCORE_GAINED'],
  language: Language = 'en',
): PraiseCallout | null {
  const vi = language === 'vi';
  if (payload.isAllClear) {
    return { key: 'perfection', text: vi ? 'HOÀN HẢO!' : 'PERFECTION!', tone: 'gold', scale: 1.32, priority: 100 };
  }
  if (payload.source === 'STAGE_BONUS') {
    return { key: 'stage_clear', text: vi ? 'HOÀN THÀNH XUẤT SẮC!' : 'WELL PLAYED!', tone: 'gold', scale: 1.18, priority: 95 };
  }
  if (payload.linesCleared >= 4) {
    return { key: 'godlike', text: vi ? 'QUÁ ĐỈNH CAO!' : 'UNBELIEVABLE!', tone: 'gold', scale: 1.28, priority: 90 };
  }
  if (payload.clearedRowsCount >= 1 && payload.clearedColsCount >= 1) {
    return { key: 'brilliant', text: vi ? 'NƯỚC ĐI THÔNG MINH!' : 'BRILLIANT!', tone: 'gold', scale: 1.22, priority: 86 };
  }
  if (payload.comboCount >= 4) {
    return { key: 'unstoppable', text: vi ? 'KHÔNG THỂ CẢN PHÁ!' : 'UNSTOPPABLE!', tone: 'gold', scale: 1.24, priority: 82 };
  }
  if (payload.linesCleared === 3) {
    return { key: 'awesome', text: vi ? 'XUẤT SẮC!' : 'AWESOME!', tone: 'magenta', scale: 1.16, priority: 75 };
  }
  if (payload.comboCount >= 2) {
    return { key: 'combo', text: vi ? 'COMBO QUÁ ĐẸP!' : 'SWEET COMBO!', tone: 'cyan', scale: 1.1, priority: 66 };
  }
  if (payload.linesCleared === 2) {
    return { key: 'nice', text: vi ? 'TUYỆT VỜI!' : 'NICE MOVE!', tone: 'cyan', scale: 1.06, priority: 55 };
  }
  return null;
}

export type ScoreOrbLandCallback = (pointsShare: number, tier: ScoreTier, x: number, y: number) => void;

/**
 * 100% Pure TypeScript Zero-GC simulation for glowing score orbs curving from cleared/placed tiles
 * straight into the HUD Total Score centerpiece.
 */
export class ScoreFlySimulation {
  readonly oActive = new Uint8Array(MAX_SCORE_ORBS);
  readonly oTier = new Uint8Array(MAX_SCORE_ORBS);
  readonly oX = new Float32Array(MAX_SCORE_ORBS);
  readonly oY = new Float32Array(MAX_SCORE_ORBS);
  readonly oStartX = new Float32Array(MAX_SCORE_ORBS);
  readonly oStartY = new Float32Array(MAX_SCORE_ORBS);
  readonly oCtrlX = new Float32Array(MAX_SCORE_ORBS);
  readonly oCtrlY = new Float32Array(MAX_SCORE_ORBS);
  readonly oTargetX = new Float32Array(MAX_SCORE_ORBS);
  readonly oTargetY = new Float32Array(MAX_SCORE_ORBS);
  readonly oElapsed = new Float32Array(MAX_SCORE_ORBS);
  readonly oDelay = new Float32Array(MAX_SCORE_ORBS);
  readonly oDuration = new Float32Array(MAX_SCORE_ORBS);
  readonly oScale = new Float32Array(MAX_SCORE_ORBS);
  readonly oValue = new Int32Array(MAX_SCORE_ORBS);
  readonly oColor = new Uint32Array(MAX_SCORE_ORBS);

  private theme: ThemeDefinition;
  private boardX = 16;
  private boardY = 120;
  private boardSize = 320;
  private cellSize = 40;
  private targetX = 190;
  private targetY = 34;
  private cursor = 0;
  private activeCount = 0;
  private rngState = 0x9e3779b9;

  constructor(theme: ThemeDefinition = getThemeDefinition(DEFAULT_THEME_ID)) {
    this.theme = theme;
  }

  applyLayout(layout: PortraitLayout): void {
    this.boardX = layout.boardRect.x;
    this.boardY = layout.boardRect.y;
    this.boardSize = layout.boardRect.width;
    this.cellSize = layout.cellSize;
    this.targetX = layout.hudRect.x + Math.floor(layout.hudRect.width * 0.53);
    this.targetY = layout.hudRect.y + Math.floor(layout.hudRect.height * 0.24);
  }

  setTarget(x: number, y: number): void {
    this.targetX = x;
    this.targetY = y;
  }

  setTheme(theme: ThemeDefinition): void {
    this.theme = theme;
  }

  getActiveCount(): number {
    return this.activeCount;
  }

  reset(): void {
    this.oActive.fill(0);
    this.activeCount = 0;
  }

  launch(payload: DomainEventMap['SCORE_GAINED']): ScoreTier {
    const tier = classifyScoreTier(payload);
    if (payload.points <= 0) return tier;

    const count = Math.min(MAX_SCORE_ORBS, TIER_ORB_COUNTS[tier - 1] ?? 2);
    const baseShare = Math.floor(payload.points / count);
    let remainder = payload.points - baseShare * count;
    const cells = payload.originCells;
    const cx = this.boardX + this.boardSize * 0.5;
    const cy = this.boardY + this.boardSize * 0.48;
    const ui = this.theme.ui;

    for (let i = 0; i < count; i += 1) {
      const share = baseShare + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder -= 1;

      let sx = cx + (this.nextUnit() - 0.5) * this.boardSize * 0.45;
      let sy = cy + (this.nextUnit() - 0.5) * this.boardSize * 0.35;
      if (cells.length > 0) {
        const cell: CellCoord = cells[i % cells.length]!;
        sx = this.boardX + (cell.col + 0.5) * this.cellSize + (this.nextUnit() - 0.5) * this.cellSize * 0.4;
        sy = this.boardY + (cell.row + 0.5) * this.cellSize + (this.nextUnit() - 0.5) * this.cellSize * 0.4;
      }

      const side = (i % 2 === 0 ? -1 : 1) * (24 + this.nextUnit() * (28 + tier * 12));
      const ctrlX = (sx + this.targetX) * 0.5 + side;
      const ctrlY = Math.min(sy, this.targetY) + (sy - this.targetY) * 0.36 - 18;
      const color =
        tier >= 5
          ? (i % 3 === 0 ? ui.accentGold : i % 3 === 1 ? 0xffffff : ui.accentSecondary)
          : tier >= 4
            ? (i % 2 === 0 ? ui.accentGold : ui.accentSecondary)
            : tier >= 3
              ? (i % 2 === 0 ? ui.accentGold : ui.accentPrimary)
              : tier === 2
                ? ui.accentPrimary
                : 0xd8f8ff;

      this.spawnOrb(
        sx, sy, ctrlX, ctrlY, this.targetX, this.targetY,
        i * (tier >= 4 ? 0.022 : 0.03),
        0.34 + tier * 0.035 + this.nextUnit() * 0.08,
        0.55 + tier * 0.14,
        share,
        tier,
        color,
      );
    }
    return tier;
  }

  update(dt: number, onOrbLand?: ScoreOrbLandCallback): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    let active = 0;
    for (let i = 0; i < MAX_SCORE_ORBS; i += 1) {
      if (this.oActive[i] === 0) continue;
      if (this.oDelay[i]! > 0) {
        this.oDelay[i] = Math.max(0, this.oDelay[i]! - dt);
        active += 1;
        continue;
      }
      const nextElapsed = this.oElapsed[i]! + dt;
      const dur = this.oDuration[i]!;
      if (nextElapsed >= dur) {
        this.oActive[i] = 0;
        const val = this.oValue[i]!;
        const tier = this.oTier[i]! as ScoreTier;
        const tx = this.oTargetX[i]!;
        const ty = this.oTargetY[i]!;
        onOrbLand?.(val, tier, tx, ty);
        continue;
      }
      this.oElapsed[i] = nextElapsed;
      const t = nextElapsed / dur;
      // Smooth accelerate-into-target curve
      const u = t < 0.35 ? t * t * 1.4 : 0.1715 + (1 - 0.1715) * ((t - 0.35) / 0.65) * ((t - 0.35) / 0.65);
      const inv = 1 - u;
      this.oX[i] = inv * inv * this.oStartX[i]! + 2 * inv * u * this.oCtrlX[i]! + u * u * this.oTargetX[i]!;
      this.oY[i] = inv * inv * this.oStartY[i]! + 2 * inv * u * this.oCtrlY[i]! + u * u * this.oTargetY[i]!;
      active += 1;
    }
    this.activeCount = active;
  }

  private spawnOrb(
    sx: number, sy: number, cx: number, cy: number, tx: number, ty: number,
    delay: number, duration: number, scale: number, value: number, tier: ScoreTier, color: number,
  ): void {
    const idx = this.cursor;
    this.cursor = (idx + 1) % MAX_SCORE_ORBS;
    if (this.oActive[idx] === 0) this.activeCount += 1;
    this.oActive[idx] = 1;
    this.oTier[idx] = tier;
    this.oX[idx] = sx;
    this.oY[idx] = sy;
    this.oStartX[idx] = sx;
    this.oStartY[idx] = sy;
    this.oCtrlX[idx] = cx;
    this.oCtrlY[idx] = cy;
    this.oTargetX[idx] = tx;
    this.oTargetY[idx] = ty;
    this.oElapsed[idx] = 0;
    this.oDelay[idx] = delay;
    this.oDuration[idx] = duration;
    this.oScale[idx] = scale;
    this.oValue[idx] = value;
    this.oColor[idx] = color;
  }

  private nextUnit(): number {
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) >>> 0;
    return this.rngState / 0x100000000;
  }
}
