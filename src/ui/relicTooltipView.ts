import { Container, Graphics, Rectangle, Text, type FederatedPointerEvent } from 'pixi.js';
import type { PortraitLayout } from '../render/layout';
import { UI_MONO_FONT } from '../shared/i18n';
import type { BuffId } from '../shared/types';
import {
  DEFAULT_THEME_ID,
  getThemeDefinition,
  resolveAccentForMode,
  type ThemeMode,
  type ThemeUiPalette,
} from '../themes/themeRegistry';
import type { RelicTooltipModel } from './relicTooltipModel';

const DEFAULT_UI = getThemeDefinition(DEFAULT_THEME_ID).ui;
const BODY_FONT = '"SF Pro Text", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
const AUTO_HIDE_SECONDS = 4.8;
const FADE_IN_SECONDS = 0.12;
const FADE_OUT_SECONDS = 0.2;

export interface RelicTooltipCallbacks {
  readonly onDismiss?: () => void;
}

/**
 * Zero-GC PixiJS v8 floating Relic inspector tooltip anchored directly under the tapped HUD badge.
 * Pre-allocates all Graphics and Text nodes once; never allocates per frame.
 */
export class RelicTooltipView {
  readonly container = new Container({ label: 'RelicTooltipView' });

  private readonly cardBg = new Graphics();
  private readonly titleText: Text;
  private readonly levelText: Text;
  private readonly descText: Text;
  private readonly effectText: Text;
  private readonly hintText: Text;
  private readonly callbacks: RelicTooltipCallbacks;

  private layout: PortraitLayout | null = null;
  private ui: ThemeUiPalette = DEFAULT_UI;
  private mode: ThemeMode = 'dark';
  private model: RelicTooltipModel | null = null;
  private anchorX = 180;
  private active = false;
  private elapsed = 0;

  constructor(callbacks: RelicTooltipCallbacks = {}) {
    this.callbacks = callbacks;
    this.container.visible = false;
    this.container.alpha = 0;
    this.container.eventMode = 'static';
    this.container.cursor = 'pointer';
    this.container.on('pointertap', this.handleCardTap);

    this.titleText = new Text({
      text: '',
      style: { fontFamily: UI_MONO_FONT, fontSize: 13, fontWeight: 'bold', letterSpacing: 0.4, fill: DEFAULT_UI.textPrimary, padding: 2 },
    });
    this.levelText = new Text({
      text: '',
      style: { fontFamily: UI_MONO_FONT, fontSize: 11, fontWeight: 'bold', letterSpacing: 0.5, fill: DEFAULT_UI.accentGold, padding: 2 },
    });
    this.levelText.anchor.set(1, 0);

    this.descText = new Text({
      text: '',
      style: {
        fontFamily: BODY_FONT,
        fontSize: 13,
        fontWeight: '600',
        lineHeight: 18,
        fill: DEFAULT_UI.textPrimary,
        wordWrap: true,
        wordWrapWidth: 260,
        padding: 2,
      },
    });

    this.effectText = new Text({
      text: '',
      style: { fontFamily: UI_MONO_FONT, fontSize: 11, fontWeight: 'bold', letterSpacing: 0.3, fill: DEFAULT_UI.accentPrimary, padding: 2 },
    });

    this.hintText = new Text({
      text: '',
      style: { fontFamily: UI_MONO_FONT, fontSize: 9, fontWeight: 'bold', letterSpacing: 0.6, fill: DEFAULT_UI.textMuted, padding: 2 },
    });
    this.hintText.anchor.set(1, 0);

    this.container.addChild(this.cardBg, this.titleText, this.levelText, this.descText, this.effectText, this.hintText);
  }

  isVisible(): boolean {
    return this.active;
  }

  getActiveBuffId(): BuffId | null {
    return this.active && this.model ? this.model.id : null;
  }

  applyLayout(layout: PortraitLayout): void {
    this.layout = layout;
    if (this.active && this.model) this.redraw();
  }

  setTheme(ui: ThemeUiPalette, mode: ThemeMode = 'dark'): void {
    this.ui = ui;
    this.mode = mode;
    if (this.active && this.model) this.redraw();
  }

  show(model: RelicTooltipModel, anchorX: number): void {
    this.model = model;
    this.anchorX = anchorX;
    this.active = true;
    this.elapsed = 0;
    this.container.visible = true;
    this.container.alpha = 0.01;
    this.redraw();
  }

  hide(): void {
    if (!this.active && !this.container.visible) return;
    this.active = false;
    this.model = null;
    this.container.visible = false;
    this.container.alpha = 0;
    this.callbacks.onDismiss?.();
  }

  update(dtSeconds: number): void {
    if (!this.active) return;
    this.elapsed += dtSeconds;
    if (this.elapsed < FADE_IN_SECONDS) {
      this.container.alpha = Math.min(1, this.elapsed / FADE_IN_SECONDS);
    } else if (this.elapsed < AUTO_HIDE_SECONDS) {
      this.container.alpha = 1;
    } else if (this.elapsed < AUTO_HIDE_SECONDS + FADE_OUT_SECONDS) {
      this.container.alpha = Math.max(0, 1 - (this.elapsed - AUTO_HIDE_SECONDS) / FADE_OUT_SECONDS);
    } else {
      this.hide();
    }
  }

  destroy(): void {
    this.container.off('pointertap', this.handleCardTap);
    this.container.destroy({ children: true });
  }

  private readonly handleCardTap = (event: FederatedPointerEvent): void => {
    event.stopPropagation();
    this.hide();
  };

  private redraw(): void {
    if (!this.layout || !this.model) return;
    const { hudRect } = this.layout;
    const light = this.mode === 'light';
    const accent = resolveAccentForMode(this.model.accentColor, this.mode);

    const cardW = Math.min(324, Math.max(220, hudRect.width - 12));
    const padX = 14;
    const padY = 11;
    const innerW = cardW - padX * 2;

    this.titleText.text = this.model.title;
    this.titleText.style.fill = accent;
    this.levelText.text = this.model.levelLabel;
    this.levelText.style.fill = this.ui.accentGold;

    this.descText.style.wordWrapWidth = innerW;
    this.descText.style.fill = this.ui.textPrimary;
    this.descText.text = this.model.description;

    this.effectText.text = this.model.effectLine;
    this.effectText.style.fill = accent;
    this.effectText.scale.set(1);
    const maxEffectW = Math.max(80, innerW - 76);
    if (this.effectText.width > maxEffectW && this.effectText.width > 0) {
      this.effectText.scale.set(maxEffectW / this.effectText.width);
    }

    this.hintText.text = this.model.tapHint;
    this.hintText.style.fill = this.ui.textMuted;

    const headerH = 20;
    const descH = Math.max(20, Math.ceil(this.descText.height));
    const footerH = 18;
    const cardH = padY + headerH + 6 + descH + 9 + footerH + padY;

    const minX = hudRect.x + 6;
    const maxX = hudRect.x + hudRect.width - cardW - 6;
    const cardX = Math.max(minX, Math.min(maxX, Math.round(this.anchorX - cardW / 2)));
    const cardY = hudRect.y + hudRect.height + 10;
    const arrowTipX = Math.max(cardX + 18, Math.min(cardX + cardW - 18, Math.round(this.anchorX)));

    this.container.position.set(cardX, cardY);
    this.container.hitArea = new Rectangle(-4, -10, cardW + 8, cardH + 14);

    const relArrowX = arrowTipX - cardX;
    this.cardBg
      .clear()
      .roundRect(0, 4, cardW, cardH, 11)
      .fill({ color: light ? 0x161b2e : 0x02040a, alpha: light ? 0.2 : 0.62 })
      .poly([relArrowX - 8, 1, relArrowX, -8, relArrowX + 8, 1])
      .fill({ color: this.ui.hudPanelBg, alpha: 0.99 })
      .stroke({ width: 1.8, color: accent, alpha: 0.96 })
      .roundRect(0, 0, cardW, cardH, 11)
      .fill({ color: this.ui.hudPanelBg, alpha: 0.99 })
      .stroke({ width: 1.8, color: accent, alpha: 0.96 })
      .roundRect(3, 3, cardW - 6, 26, 8)
      .fill({ color: accent, alpha: light ? 0.11 : 0.16 })
      .moveTo(padX, padY + headerH + 6 + descH + 4)
      .lineTo(cardW - padX, padY + headerH + 6 + descH + 4)
      .stroke({ width: 1, color: this.ui.hudPanelBorder, alpha: light ? 0.35 : 0.3 });

    this.titleText.position.set(padX, padY - 1);
    this.levelText.position.set(cardW - padX, padY + 1);
    this.descText.position.set(padX, padY + headerH + 6);
    const footerY = padY + headerH + 6 + descH + 10;
    this.effectText.position.set(padX, footerY);
    this.hintText.position.set(cardW - padX, footerY + 2);
  }
}
