import { Container, Graphics, Rectangle, Text, type FederatedPointerEvent } from 'pixi.js';
import type { PortraitLayout } from '../render/layout';
import { UI_MONO_FONT } from '../shared/i18n';
import { DEFAULT_THEME_ID, getThemeDefinition, type ThemeDefinition, type ThemeUiPalette } from '../themes/themeRegistry';
import type { HudTone, HudViewModel } from './hudModel';

const DEFAULT_UI = getThemeDefinition(DEFAULT_THEME_ID).ui;
const BTN_H = 16;
const PAUSE_W = 30;
const AUDIO_W = 38;
const BTN_GAP = 5;

export interface HudViewCallbacks {
  readonly onPauseTap: () => void;
  readonly onAudioToggleTap: () => void;
  readonly onStageTap?: () => void;
}

interface MiniButton { readonly root: Container; readonly bg: Graphics; readonly label: Text; }

export function hudToneToColor(tone: HudTone, ui: ThemeUiPalette = DEFAULT_UI): number {
  return tone === 'gold'
    ? ui.accentGold
    : tone === 'magenta'
      ? ui.accentSecondary
      : tone === 'muted'
        ? ui.textMuted
        : ui.accentPrimary;
}

function createMonoText(text: string, fontSize: number, fill: number, anchorX = 0.5): Text {
  const label = new Text({
    text,
    style: { fontFamily: UI_MONO_FONT, fontSize, fontWeight: 'bold', letterSpacing: 0.6, padding: 4, fill },
  });
  label.anchor.set(anchorX, 0.5);
  return label;
}

function createMiniButton(text: string): MiniButton {
  const root = new Container({ eventMode: 'static', cursor: 'pointer' });
  const bg = new Graphics();
  const label = createMonoText(text, 9, DEFAULT_UI.textPrimary, 0.5);
  root.addChild(bg, label);
  return { root, bg, label };
}

function fitWidth(node: Text, maxWidth: number): void {
  node.scale.set(1);
  if (node.width > maxWidth) node.scale.set(maxWidth / node.width);
}

/** Zero-GC PixiJS v8 Portrait HUD rendered inside `layout.hudRect`. */
export class HudView {
  readonly container = new Container({ label: 'HudView' });

  private readonly panelBg = new Graphics();
  private readonly bannerBg = new Graphics();
  private readonly progressBar = new Graphics();
  private readonly timerBar = new Graphics();
  private readonly stageBadge = createMonoText('STAGE 1', 12, DEFAULT_UI.accentGold, 0);
  private readonly scoreText = createMonoText('SCR 0  TOT 0  BEST 0', 10.5, DEFAULT_UI.textPrimary, 1);
  private readonly objectiveText = createMonoText('', 10.5, DEFAULT_UI.accentPrimary, 0.5);
  private readonly hintText = createMonoText('', 9, DEFAULT_UI.textMuted, 0);
  private readonly audioBtn = createMiniButton('VOL');
  private readonly pauseBtn = createMiniButton('II');
  private readonly callbacks: HudViewCallbacks;

  private ui: ThemeUiPalette = DEFAULT_UI;
  private layout: PortraitLayout | null = null;
  private model: HudViewModel | null = null;
  private hasBuffBadges = false;
  private elapsedSeconds = 0;

  private bannerX = 0; private bannerY = 0; private bannerW = 0; private bannerH = 0;
  private pauseX = 0; private audioX = 0; private btnY = 0; private hintMaxW = 160;
  private lastBannerColor = -1; private lastProgressPx = -1; private lastProgressColor = -1;
  private lastTimerPx = -1; private lastTimerColor = -1; private lastAudioMuted: boolean | null = null;
  private lastAudioLabel = '';

  constructor(callbacks: HudViewCallbacks) {
    this.callbacks = callbacks;
    if (callbacks.onStageTap) {
      this.stageBadge.eventMode = 'static';
      this.stageBadge.cursor = 'pointer';
      this.stageBadge.hitArea = new Rectangle(-8, -16, 92, 32);
      this.stageBadge.on('pointertap', this.handleStageTap);
    }
    this.audioBtn.root.on('pointertap', this.handleAudioTap);
    this.pauseBtn.root.on('pointertap', this.handlePauseTap);
    this.container.addChild(
      this.panelBg, this.bannerBg, this.progressBar, this.timerBar,
      this.stageBadge, this.scoreText, this.objectiveText, this.hintText,
      this.audioBtn.root, this.pauseBtn.root,
    );
  }

  applyLayout(layout: PortraitLayout): void {
    this.layout = layout;
    const { hudRect } = layout;

    const topRowY = hudRect.y + Math.floor(hudRect.height * 0.17);
    this.stageBadge.position.set(hudRect.x + 10, topRowY);
    this.scoreText.position.set(hudRect.x + hudRect.width - 10, topRowY);

    this.bannerX = hudRect.x + 10;
    this.bannerW = Math.max(40, hudRect.width - 20);
    this.bannerH = Math.max(22, Math.floor(hudRect.height * 0.34));
    this.bannerY = hudRect.y + Math.floor(hudRect.height * 0.33);

    this.btnY = hudRect.y + hudRect.height - BTN_H - 4;
    this.pauseX = hudRect.x + hudRect.width - 10 - PAUSE_W;
    this.audioX = this.pauseX - BTN_GAP - AUDIO_W;

    this.hintMaxW = Math.max(60, this.audioX - (hudRect.x + 10) - 6);
    this.hintText.position.set(hudRect.x + 10, this.btnY + BTN_H / 2);

    this.redrawThemeChrome();
  }

  setTheme(theme: ThemeDefinition): void {
    this.ui = theme.ui;
    this.stageBadge.style.fill = this.ui.accentGold;
    this.redrawThemeChrome();
  }

  sync(model: HudViewModel, hasBuffBadges: boolean): void {
    this.model = model;
    this.hasBuffBadges = hasBuffBadges;

    if (this.stageBadge.text !== model.stageLabel) this.stageBadge.text = model.stageLabel;
    fitWidth(this.stageBadge, 76);
    if (this.scoreText.text !== model.scoreLabel) this.scoreText.text = model.scoreLabel;
    this.scoreText.style.fill = model.isBeatingBest ? this.ui.accentGold : this.ui.textPrimary;
    if (this.layout) fitWidth(this.scoreText, Math.max(80, this.layout.hudRect.width - 96));

    const bannerColor = hudToneToColor(model.bannerTone, this.ui);
    if (this.layout) {
      this.redrawBannerChrome(bannerColor);
      this.redrawProgressBar(model.progressRatio, bannerColor);
      this.redrawTimerBar(model.timerRatio, model.isUrgent);
    }

    if (this.objectiveText.text !== model.objectiveText) this.objectiveText.text = model.objectiveText;
    this.objectiveText.style.fill = bannerColor;
    if (this.layout) {
      this.objectiveText.position.set(this.bannerX + this.bannerW / 2, this.bannerY + this.bannerH / 2 - (model.timerRatio !== null ? 1.5 : 0));
      fitWidth(this.objectiveText, Math.max(60, this.bannerW - 12));
    }

    this.hintText.visible = !hasBuffBadges;
    if (!hasBuffBadges) {
      if (this.hintText.text !== model.hintText) this.hintText.text = model.hintText;
      this.hintText.style.fill = hudToneToColor(model.hintTone, this.ui);
      fitWidth(this.hintText, this.hintMaxW);
    }

    if ((this.lastAudioMuted !== model.audioMuted || this.lastAudioLabel !== model.audioLabel) && this.layout) {
      this.lastAudioMuted = model.audioMuted;
      this.lastAudioLabel = model.audioLabel;
      this.audioBtn.label.text = model.audioLabel;
      this.drawMiniButton(this.audioBtn, this.audioX, this.btnY, AUDIO_W, model.audioMuted ? this.ui.accentSecondary : this.ui.accentPrimary);
    }
  }

  update(dtSeconds: number): void {
    if (!this.model?.isUrgent || !this.timerBar.visible) {
      if (this.timerBar.alpha !== 1) this.timerBar.alpha = 1;
      return;
    }
    this.elapsedSeconds += dtSeconds;
    this.timerBar.alpha = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(this.elapsedSeconds * 11));
  }

  destroy(): void {
    this.stageBadge.off('pointertap', this.handleStageTap);
    this.audioBtn.root.off('pointertap', this.handleAudioTap);
    this.pauseBtn.root.off('pointertap', this.handlePauseTap);
    this.container.destroy({ children: true });
  }

  private readonly handleStageTap = (e: FederatedPointerEvent): void => { e.stopPropagation(); this.callbacks.onStageTap?.(); };
  private readonly handleAudioTap = (e: FederatedPointerEvent): void => { e.stopPropagation(); this.callbacks.onAudioToggleTap(); };
  private readonly handlePauseTap = (e: FederatedPointerEvent): void => { e.stopPropagation(); this.callbacks.onPauseTap(); };

  private redrawThemeChrome(): void {
    if (!this.layout) return;
    const { hudRect } = this.layout;
    this.panelBg.clear().roundRect(hudRect.x, hudRect.y, hudRect.width, hudRect.height, 12)
      .fill({ color: this.ui.hudPanelBg, alpha: 0.91 }).stroke({ width: 1.5, color: this.ui.hudPanelBorder, alpha: 0.48 });
    this.drawMiniButton(this.pauseBtn, this.pauseX, this.btnY, PAUSE_W, this.ui.accentGold);
    this.drawMiniButton(this.audioBtn, this.audioX, this.btnY, AUDIO_W, this.model?.audioMuted ? this.ui.accentSecondary : this.ui.accentPrimary);
    this.lastBannerColor = -1; this.lastProgressPx = -1; this.lastProgressColor = -1;
    this.lastTimerPx = -1; this.lastTimerColor = -1; this.lastAudioMuted = null; this.lastAudioLabel = '';
    if (this.model) this.sync(this.model, this.hasBuffBadges);
    else this.redrawBannerChrome(this.ui.accentPrimary);
  }

  private drawMiniButton(btn: MiniButton, x: number, y: number, w: number, accent: number): void {
    btn.root.position.set(x, y);
    btn.root.hitArea = new Rectangle(-4, -6, w + 8, BTN_H + 12);
    btn.bg.clear().roundRect(0, 0, w, BTN_H, 4).fill({ color: this.ui.hudBannerBg, alpha: 0.95 }).stroke({ width: 1.2, color: accent, alpha: 0.85 });
    btn.label.style.fill = accent;
    btn.label.position.set(w / 2, BTN_H / 2);
    fitWidth(btn.label, Math.max(16, w - 6));
  }

  private redrawBannerChrome(borderColor: number): void {
    if (this.lastBannerColor === borderColor) return;
    this.lastBannerColor = borderColor;
    this.bannerBg.clear().roundRect(this.bannerX, this.bannerY, this.bannerW, this.bannerH, 6)
      .fill({ color: this.ui.hudBannerBg, alpha: 0.9 }).stroke({ width: 1.1, color: borderColor, alpha: 0.52 });
  }

  private redrawProgressBar(ratio: number, color: number): void {
    const fillPx = Math.round(Math.max(0, this.bannerW - 4) * ratio);
    if (fillPx === this.lastProgressPx && color === this.lastProgressColor) return;
    this.lastProgressPx = fillPx; this.lastProgressColor = color;
    this.progressBar.clear();
    if (fillPx > 0) this.progressBar.roundRect(this.bannerX + 2, this.bannerY + 2, fillPx, this.bannerH - 4, 4).fill({ color, alpha: 0.24 });
  }

  private redrawTimerBar(timerRatio: number | null, urgent: boolean): void {
    if (timerRatio === null) { this.timerBar.visible = false; this.lastTimerPx = -1; return; }
    this.timerBar.visible = true;
    const timerPx = Math.round(Math.max(0, this.bannerW - 6) * timerRatio);
    const color = urgent || timerRatio <= 0.2 ? this.ui.accentSecondary : timerRatio <= 0.45 ? this.ui.accentGold : this.ui.accentPrimary;
    if (timerPx === this.lastTimerPx && color === this.lastTimerColor) return;
    this.lastTimerPx = timerPx; this.lastTimerColor = color;
    this.timerBar.clear();
    if (timerPx > 0) this.timerBar.roundRect(this.bannerX + 3, this.bannerY + this.bannerH - 4.5, timerPx, 2.5, 1.2).fill({ color, alpha: 0.95 });
  }
}
