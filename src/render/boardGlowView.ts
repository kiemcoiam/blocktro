import { Container, Graphics } from 'pixi.js';
import type { EventBus, Unsubscribe } from '../shared/eventBus';
import { BOARD_SIZE, type DomainEventMap } from '../shared/types';
import type { TilePalette } from '../themes/themeRegistry';
import { ComboAuraState, type ComboAuraReadout } from './fxOverdriveModel';
import type { PortraitLayout } from './layout';

export interface ComboAuraVisual {
  readonly baseBorderAlpha: number;
  readonly auraTint: number;
  readonly innerAlpha: number;
  readonly outerAlpha: number;
}

/** Pure deterministic visual mapping from ComboAuraReadout + active theme palette to GPU tint/alphas. */
export function resolveComboAuraVisual(readout: ComboAuraReadout, palette: TilePalette): ComboAuraVisual {
  const wave = 0.5 + 0.5 * Math.sin(readout.phase);
  const baseBorderAlpha = 0.3 + 0.42 * wave;
  const intensity = readout.intensity;
  const flash = readout.pulseFlash;

  if (intensity <= 0.001 && flash <= 0.001) {
    return { baseBorderAlpha, auraTint: palette.boardBorder, innerAlpha: 0, outerAlpha: 0 };
  }

  const auraTint = readout.tier >= 3
    ? palette.gold.base
    : readout.tier === 2
      ? palette.boardPulse
      : palette.boardBorder;

  const pulse = 0.72 + 0.28 * wave;
  const innerAlpha = Math.min(1, intensity * 0.88 * pulse + flash * 0.48);
  const outerAlpha = Math.min(0.85, intensity * 0.52 * pulse + flash * 0.32);

  return { baseBorderAlpha, auraTint, innerAlpha, outerAlpha };
}

/**
 * 100% GPU Zero-GC board glow controller:
 * 1. Combo Hype Aura: dual additive neon border rings around the 8x8 frame scaling with combo streak.
 * 2. Clear-Line Preview Strips: crisp additive neon frames illuminating every row/col about to clear while dragging.
 */
export class BoardGlowView {
  readonly auraContainer = new Container({ label: 'BoardComboAuraLayer', eventMode: 'none' });
  readonly previewStripContainer = new Container({ label: 'BoardClearPreviewStrips', eventMode: 'none' });

  private readonly basePulseBorder = new Graphics();
  private readonly auraInnerBorder = new Graphics();
  private readonly auraOuterHalo = new Graphics();
  private readonly rowStrips = new Array<Graphics>(BOARD_SIZE);
  private readonly colStrips = new Array<Graphics>(BOARD_SIZE);

  private readonly comboState = new ComboAuraState();
  private unbindCombo: Unsubscribe | null = null;
  private palette: TilePalette;
  private hasPreviewStrips = false;
  private previewWaveTime = 0;

  constructor(palette: TilePalette, eventBus?: EventBus<DomainEventMap>) {
    this.palette = palette;
    this.auraInnerBorder.visible = false;
    this.auraOuterHalo.visible = false;
    this.auraContainer.addChild(this.auraOuterHalo, this.basePulseBorder, this.auraInnerBorder);

    for (let i = 0; i < BOARD_SIZE; i += 1) {
      const rowG = new Graphics();
      rowG.visible = false;
      this.rowStrips[i] = rowG;

      const colG = new Graphics();
      colG.visible = false;
      this.colStrips[i] = colG;

      this.previewStripContainer.addChild(rowG, colG);
    }

    this.syncBlendModes();
    if (eventBus) this.unbindCombo = this.comboState.bindEvents(eventBus);
  }

  applyLayout(layout: PortraitLayout): void {
    const { boardFrameRect: f, boardRect: b, cellSize } = layout;

    this.basePulseBorder
      .clear()
      .roundRect(f.x - 2, f.y - 2, f.width + 4, f.height + 4, 12)
      .stroke({ width: 1.75, color: 0xffffff, alpha: 0.85 });
    this.basePulseBorder.tint = this.palette.boardPulse;

    this.auraInnerBorder
      .clear()
      .roundRect(f.x - 3, f.y - 3, f.width + 6, f.height + 6, 13)
      .stroke({ width: 3.5, color: 0xffffff, alpha: 0.92 })
      .roundRect(f.x - 1, f.y - 1, f.width + 2, f.height + 2, 11)
      .stroke({ width: 1.4, color: 0xffffff, alpha: 0.85 });

    this.auraOuterHalo
      .clear()
      .roundRect(f.x - 7, f.y - 7, f.width + 14, f.height + 14, 16)
      .stroke({ width: 10, color: 0xffffff, alpha: 0.34 })
      .roundRect(f.x - 5, f.y - 5, f.width + 10, f.height + 10, 14)
      .stroke({ width: 5, color: 0xffffff, alpha: 0.56 });

    for (let i = 0; i < BOARD_SIZE; i += 1) {
      const ry = b.y + i * cellSize;
      this.rowStrips[i]!
        .clear()
        .roundRect(b.x - 2, ry + 1, b.width + 4, cellSize - 2, 6)
        .fill({ color: 0xffffff, alpha: 0.08 })
        .stroke({ width: 1.8, color: 0xffffff, alpha: 0.68 });

      const cx = b.x + i * cellSize;
      this.colStrips[i]!
        .clear()
        .roundRect(cx + 1, b.y - 2, cellSize - 2, b.height + 4, 6)
        .fill({ color: 0xffffff, alpha: 0.08 })
        .stroke({ width: 1.8, color: 0xffffff, alpha: 0.68 });
    }
  }

  setPalette(palette: TilePalette): void {
    this.palette = palette;
    this.basePulseBorder.tint = palette.boardPulse;
    this.syncBlendModes();
  }

  private syncBlendModes(): void {
    const blend = this.palette.mode === 'light' ? 'normal' : 'add';
    this.auraInnerBorder.blendMode = blend;
    this.auraOuterHalo.blendMode = blend;
    for (let i = 0; i < BOARD_SIZE; i += 1) {
      this.rowStrips[i]!.blendMode = blend;
      this.colStrips[i]!.blendMode = blend;
    }
  }

  setClearLines(fullRows: readonly number[], fullCols: readonly number[], tint: number): void {
    this.clearPreviewStrips();
    let any = false;
    for (let i = 0; i < fullRows.length; i += 1) {
      const r = fullRows[i]!;
      if (r >= 0 && r < BOARD_SIZE) {
        const g = this.rowStrips[r]!;
        g.tint = tint;
        g.alpha = 0.4;
        g.visible = true;
        any = true;
      }
    }
    for (let i = 0; i < fullCols.length; i += 1) {
      const c = fullCols[i]!;
      if (c >= 0 && c < BOARD_SIZE) {
        const g = this.colStrips[c]!;
        g.tint = tint;
        g.alpha = 0.4;
        g.visible = true;
        any = true;
      }
    }
    this.hasPreviewStrips = any;
  }

  clearPreviewStrips(): void {
    if (!this.hasPreviewStrips) return;
    for (let i = 0; i < BOARD_SIZE; i += 1) {
      this.rowStrips[i]!.visible = false;
      this.colStrips[i]!.visible = false;
    }
    this.hasPreviewStrips = false;
  }

  reset(): void {
    this.comboState.reset();
    this.clearPreviewStrips();
    this.auraInnerBorder.visible = false;
    this.auraOuterHalo.visible = false;
  }

  update(dtSeconds: number): void {
    this.comboState.update(dtSeconds);
    const visual = resolveComboAuraVisual(this.comboState.read(), this.palette);
    this.basePulseBorder.alpha = visual.baseBorderAlpha;

    if (visual.innerAlpha > 0.005 || visual.outerAlpha > 0.005) {
      const light = this.palette.mode === 'light';
      this.auraInnerBorder.tint = visual.auraTint;
      this.auraInnerBorder.alpha = light ? visual.innerAlpha * 0.92 : visual.innerAlpha;
      this.auraInnerBorder.visible = true;
      this.auraOuterHalo.tint = visual.auraTint;
      this.auraOuterHalo.alpha = light ? visual.outerAlpha * 0.6 : visual.outerAlpha;
      this.auraOuterHalo.visible = true;
    } else if (this.auraInnerBorder.visible) {
      this.auraInnerBorder.visible = false;
      this.auraOuterHalo.visible = false;
    }

    if (this.hasPreviewStrips) {
      this.previewWaveTime += dtSeconds;
      const light = this.palette.mode === 'light';
      const stripAlpha = (light ? 0.42 : 0.26) + (light ? 0.24 : 0.2) * (0.5 + 0.5 * Math.sin(this.previewWaveTime * 9.5));
      for (let i = 0; i < BOARD_SIZE; i += 1) {
        const r = this.rowStrips[i]!;
        if (r.visible) r.alpha = stripAlpha;
        const c = this.colStrips[i]!;
        if (c.visible) c.alpha = stripAlpha;
      }
    }
  }

  destroy(): void {
    this.unbindCombo?.();
    this.unbindCombo = null;
    this.auraContainer.destroy({ children: true });
    this.previewStripContainer.destroy({ children: true });
  }
}
