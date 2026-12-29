import { Container, Graphics, Rectangle, Text, type FederatedPointerEvent } from 'pixi.js';
import type { Point2D, PortraitLayout } from '../render/layout';
import { UI_MONO_FONT } from '../shared/i18n';
import { DEFAULT_THEME_ID, getThemeDefinition, type ThemeDefinition, type ThemeUiPalette } from '../themes/themeRegistry';
import type { HudTone, HudViewModel } from './hudModel';

const DEFAULT_UI = getThemeDefinition(DEFAULT_THEME_ID).ui;
const HERO_SCORE_FONT = '"SF Pro Rounded", "SF Pro Display", -apple-system, BlinkMacSystemFont, "Segoe UI Black", "Arial Black", sans-serif';
const PAUSE_W = 36;
const PAUSE_H = 30;

export interface HudViewCallbacks {
  readonly onPauseTap: () => void;
  readonly onStageTap?: () => void;
}

interface MiniButton { readonly root: Container; readonly bg: Graphics; readonly label: Text; }

export function hudToneToColor(tone: HudTone, ui: ThemeUiPalette = DEFAULT_UI): number {
  return tone === 'gold' ? ui.accentGold : tone === 'magenta' ? ui.accentSecondary : tone === 'muted' ? ui.textMuted : ui.accentPrimary;
}
function formatNumber(n: number): string { return Math.max(0, Math.round(n)).toLocaleString('en-US'); }
function createMonoText(text: string, fontSize: number, fill: number, anchorX = 0.5, strokeWidth = 0): Text {
  const label = new Text({ text, style: { fontFamily: UI_MONO_FONT, fontSize, fontWeight: 'bold', letterSpacing: 0.6, padding: 4, fill, ...(strokeWidth > 0 ? { stroke: { color: 0x050814, width: strokeWidth, join: 'round' as const } } : {}) } });
  label.anchor.set(anchorX, 0.5); return label;
}
function createHeroScoreText(): Text {
  const label = new Text({
    text: '0',
    style: {
      fontFamily: HERO_SCORE_FONT, fontSize: 36, fontWeight: '900', letterSpacing: 1.2, padding: 6, fill: 0xffffff,
      stroke: { color: 0x050814, width: 4.5, join: 'round' as const },
      dropShadow: { color: 0x000000, alpha: 0.72, blur: 6, distance: 2, angle: Math.PI / 2 },
    },
  });
  label.anchor.set(0.5, 0.5); return label;
}
function createPauseButton(): MiniButton {
  const root = new Container({ eventMode: 'static', cursor: 'pointer' });
  const bg = new Graphics(); const label = createMonoText('II', 12.5, DEFAULT_UI.accentGold, 0.5);
  root.addChild(bg, label); return { root, bg, label };
}
function fitWidth(node: Text, maxWidth: number, baseScale = 1): void {
  node.scale.set(baseScale); if (node.width > maxWidth && node.width > 0) node.scale.set(baseScale * (maxWidth / node.width));
}

/**
 * Zero-GC PixiJS v8 Portrait HUD rendered inside `layout.hudRect`.
 * Uncluttered header with a prominent glowing Total Score centerpiece (rolling counter + spring pop),
 * 1 minimal Pause icon button at top-right, Objective Progress/Timer bar, and full-width Relic strip.
 */
export class HudView {
  readonly container = new Container({ label: 'HudView' });

  private readonly panelBg = new Graphics();
  private readonly scorePlate = new Graphics();
  private readonly scoreHalo = new Graphics();
  private readonly bannerBg = new Graphics();
  private readonly progressBar = new Graphics();
  private readonly timerBar = new Graphics();
  private readonly stageBadge = createMonoText('STAGE 1', 12.5, DEFAULT_UI.accentGold, 0);
  private readonly bestText = createMonoText('BEST 0', 10, DEFAULT_UI.textMuted, 0);
  private readonly totalScoreText = createHeroScoreText();
  private readonly objectiveText = createMonoText('', 11.5, DEFAULT_UI.accentPrimary, 0.5);
  private readonly hintText = createMonoText('', 10, DEFAULT_UI.textMuted, 0.5);
  private readonly pauseBtn = createPauseButton();
  private readonly callbacks: HudViewCallbacks;

  private ui: ThemeUiPalette = DEFAULT_UI;
  private isLight = false;
  private layout: PortraitLayout | null = null;
  private model: HudViewModel | null = null;
  private hasBuffBadges = false;
  private elapsedSeconds = 0;

  private scoreAnchorX = 180; private scoreAnchorY = 30; private scoreMaxW = 190; private scorePlateW = 196; private scorePlateH = 42;
  private leftColMaxW = 86;
  private bannerX = 0; private bannerY = 0; private bannerW = 0; private bannerH = 0;
  private pauseX = 0; private pauseY = 0; private hintMaxW = 240;

  private targetScore = 0; private displayedScore = 0; private renderedScoreInt = -1;
  private scorePopScale = 1; private scorePopVel = 0; private scoreGlowAlpha = 0;
  private scoreGlowColor = DEFAULT_UI.accentGold; private deferredCatchupTimer = 0;
  private lastBannerColor = -1; private lastProgressPx = -1; private lastProgressColor = -1;
  private lastTimerPx = -1; private lastTimerColor = -1;

  constructor(callbacks: HudViewCallbacks) {
    this.callbacks = callbacks;
    if (callbacks.onStageTap) {
      this.stageBadge.eventMode = 'static'; this.stageBadge.cursor = 'pointer';
      this.stageBadge.hitArea = new Rectangle(-8, -14, 96, 36); this.stageBadge.on('pointertap', this.handleStageTap);
    }
    this.pauseBtn.root.on('pointertap', this.handlePauseTap);
    this.container.addChild(this.panelBg, this.scorePlate, this.scoreHalo, this.bannerBg, this.progressBar, this.timerBar, this.stageBadge, this.bestText, this.totalScoreText, this.objectiveText, this.hintText, this.pauseBtn.root);
  }

  getTotalScoreAnchor(): Point2D { return { x: this.scoreAnchorX, y: this.scoreAnchorY }; }
  snapScore(score: number): void {
    const safe = Math.max(0, Math.round(score));
    this.targetScore = safe; this.displayedScore = safe; this.deferredCatchupTimer = 0;
    this.scorePopScale = 1; this.scorePopVel = 0; this.scoreGlowAlpha = 0; this.renderTotalScoreText();
  }

  /** Called when a flying score orb lands on the hero Total Score: pumps counter + elastic pop! */
  absorbScorePulse(pointsDelta: number, tier: number): void {
    if (pointsDelta > 0) {
      this.displayedScore = Math.min(this.targetScore, this.displayedScore + pointsDelta);
    }
    const clampedTier = Math.min(5, Math.max(1, tier));
    const impulse = 1.6 + clampedTier * 0.72;
    this.scorePopVel = Math.max(this.scorePopVel + impulse * 0.6, impulse);
    this.scorePopScale = Math.min(1.42, Math.max(this.scorePopScale, 1 + 0.055 * clampedTier));
    this.scoreGlowAlpha = Math.min(0.95, Math.max(this.scoreGlowAlpha, 0.28 + clampedTier * 0.13));
    this.scoreGlowColor = clampedTier >= 4 ? this.ui.accentGold : clampedTier >= 3 ? this.ui.accentSecondary : this.ui.accentPrimary;
    this.redrawScoreHalo();
    this.renderTotalScoreText();
  }

  applyLayout(layout: PortraitLayout): void {
    this.layout = layout;
    const { hudRect } = layout;
    const compact = hudRect.height < 118; const tall = hudRect.height >= 134;
    const heroCenterY = hudRect.y + Math.floor(hudRect.height * (tall ? 0.23 : 0.24));
    this.leftColMaxW = Math.max(72, Math.min(96, Math.floor(hudRect.width * 0.25)));
    this.stageBadge.position.set(hudRect.x + 10, heroCenterY - (compact ? 7 : 9));
    this.bestText.position.set(hudRect.x + 10, heroCenterY + (compact ? 8 : 10));
    this.pauseX = hudRect.x + hudRect.width - 10 - PAUSE_W; this.pauseY = heroCenterY - Math.floor(PAUSE_H / 2);
    const scoreZoneLeft = hudRect.x + 10 + this.leftColMaxW + 8; const scoreZoneRight = this.pauseX - 8;
    this.scorePlateW = Math.min(204, Math.max(112, scoreZoneRight - scoreZoneLeft));
    this.scoreAnchorX = Math.round((scoreZoneLeft + scoreZoneRight) / 2); this.scoreAnchorY = heroCenterY;
    this.scoreMaxW = Math.max(96, this.scorePlateW - 18); this.scorePlateH = compact ? 34 : tall ? 44 : 40;
    this.totalScoreText.style.fontSize = compact ? 30 : tall ? 38 : 35;
    this.totalScoreText.position.set(this.scoreAnchorX, this.scoreAnchorY);
    this.bannerX = hudRect.x + 10; this.bannerW = Math.max(40, hudRect.width - 20);
    this.bannerH = Math.max(22, Math.floor(hudRect.height * (tall ? 0.23 : 0.24)));
    this.bannerY = hudRect.y + Math.floor(hudRect.height * (tall ? 0.47 : 0.50));
    this.hintMaxW = Math.max(100, hudRect.width - 20);
    this.hintText.position.set(hudRect.x + hudRect.width / 2, hudRect.y + hudRect.height - (tall ? 17 : 13));
    this.redrawThemeChrome();
  }

  setTheme(theme: ThemeDefinition): void {
    this.ui = theme.ui; this.isLight = theme.mode === 'light';
    this.stageBadge.style.fill = this.ui.accentGold;
    this.totalScoreText.style.stroke = this.isLight ? { color: 0xfffdf5, width: 1.5, join: 'round' as const } : { color: 0x050814, width: 4.5, join: 'round' as const };
    this.totalScoreText.style.dropShadow = this.isLight ? { color: 0x1a2033, alpha: 0.14, blur: 1, distance: 1, angle: Math.PI / 2 } : { color: 0x000000, alpha: 0.72, blur: 6, distance: 2, angle: Math.PI / 2 };
    this.redrawThemeChrome();
  }

  sync(model: HudViewModel, hasBuffBadges: boolean, deferScoreRoll = false): void {
    this.model = model;
    this.hasBuffBadges = hasBuffBadges;

    if (this.stageBadge.text !== model.stageLabel) this.stageBadge.text = model.stageLabel;
    fitWidth(this.stageBadge, this.leftColMaxW);
    if (this.bestText.text !== model.bestLabel) this.bestText.text = model.bestLabel;
    this.bestText.style.fill = model.isBeatingBest ? this.ui.accentGold : this.ui.textMuted;
    fitWidth(this.bestText, this.leftColMaxW);

    const prevTarget = this.targetScore;
    this.targetScore = model.runScore;
    if (model.runScore < this.displayedScore || (!deferScoreRoll && prevTarget === model.runScore)) {
      this.displayedScore = model.runScore;
      this.deferredCatchupTimer = 0;
    } else if (model.runScore > prevTarget) {
      this.deferredCatchupTimer = deferScoreRoll ? 0.95 : 0;
    }
    this.totalScoreText.style.fill = model.isBeatingBest ? this.ui.accentGold : (this.isLight ? this.ui.textPrimary : 0xffffff);
    this.renderTotalScoreText();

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
  }

  update(dtSeconds: number): void {
    if (this.model?.isUrgent && this.timerBar.visible) {
      this.elapsedSeconds += dtSeconds; this.timerBar.alpha = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(this.elapsedSeconds * 11));
    } else if (this.timerBar.alpha !== 1) this.timerBar.alpha = 1;
    if (this.deferredCatchupTimer > 0) this.deferredCatchupTimer = Math.max(0, this.deferredCatchupTimer - dtSeconds);
    if (this.displayedScore < this.targetScore && this.deferredCatchupTimer <= 0) {
      const gap = this.targetScore - this.displayedScore;
      this.displayedScore = Math.min(this.targetScore, this.displayedScore + Math.max(gap * Math.min(1, dtSeconds * 14), dtSeconds * 360));
      this.renderTotalScoreText();
    }
    if (this.scorePopScale !== 1 || Math.abs(this.scorePopVel) > 0.005) {
      this.scorePopVel += ((1 - this.scorePopScale) * 210 - this.scorePopVel * 14) * dtSeconds;
      this.scorePopScale += this.scorePopVel * dtSeconds;
      if (Math.abs(this.scorePopScale - 1) < 0.004 && Math.abs(this.scorePopVel) < 0.02) { this.scorePopScale = 1; this.scorePopVel = 0; }
      fitWidth(this.totalScoreText, this.scoreMaxW, this.scorePopScale);
    }
    if (this.scoreGlowAlpha > 0) {
      this.scoreGlowAlpha = Math.max(0, this.scoreGlowAlpha - dtSeconds * 2.2);
      this.scoreHalo.alpha = this.scoreGlowAlpha; this.scoreHalo.visible = this.scoreGlowAlpha > 0.01;
    }
  }

  destroy(): void {
    this.stageBadge.off('pointertap', this.handleStageTap);
    this.pauseBtn.root.off('pointertap', this.handlePauseTap);
    this.container.destroy({ children: true });
  }

  private readonly handleStageTap = (e: FederatedPointerEvent): void => { e.stopPropagation(); this.callbacks.onStageTap?.(); };
  private readonly handlePauseTap = (e: FederatedPointerEvent): void => { e.stopPropagation(); this.callbacks.onPauseTap(); };

  private renderTotalScoreText(): void {
    const val = Math.round(this.displayedScore);
    if (val !== this.renderedScoreInt) {
      this.renderedScoreInt = val;
      this.totalScoreText.text = formatNumber(val);
    }
    fitWidth(this.totalScoreText, this.scoreMaxW, this.scorePopScale);
  }

  private redrawScoreHalo(): void {
    const plateW = this.scorePlateW;
    this.scoreHalo.clear()
      .ellipse(this.scoreAnchorX, this.scoreAnchorY, Math.min(96, plateW * 0.46), this.scorePlateH * 0.58)
      .fill({ color: this.scoreGlowColor, alpha: this.isLight ? 0.22 : 0.36 })
      .roundRect(this.scoreAnchorX - plateW / 2 - 1, this.scoreAnchorY - this.scorePlateH / 2 - 1, plateW + 2, this.scorePlateH + 2, 7)
      .stroke({ width: 2.2, color: this.scoreGlowColor, alpha: 0.92 });
    this.scoreHalo.alpha = this.scoreGlowAlpha;
    this.scoreHalo.visible = this.scoreGlowAlpha > 0.01;
  }

  private redrawThemeChrome(): void {
    if (!this.layout) return;
    const { hudRect } = this.layout;
    this.panelBg.clear();
    if (this.isLight) this.panelBg.roundRect(hudRect.x + 3, hudRect.y + 3, hudRect.width, hudRect.height, 8).fill({ color: 0x2c2620, alpha: 0.16 });
    this.panelBg.roundRect(hudRect.x, hudRect.y, hudRect.width, hudRect.height, 8)
      .fill({ color: this.ui.hudPanelBg, alpha: this.isLight ? 0.62 : 0.52 }).stroke({ width: 2, color: this.ui.hudPanelBorder, alpha: this.isLight ? 0.92 : 0.68 });
    const plateW = this.scorePlateW;
    this.scorePlate.clear();
    if (this.isLight) this.scorePlate.roundRect(this.scoreAnchorX - plateW / 2 + 2, this.scoreAnchorY - this.scorePlateH / 2 + 2, plateW, this.scorePlateH, 7).fill({ color: 0x2c2620, alpha: 0.14 });
    this.scorePlate
      .roundRect(this.scoreAnchorX - plateW / 2, this.scoreAnchorY - this.scorePlateH / 2, plateW, this.scorePlateH, 7)
      .fill({ color: this.ui.hudBannerBg, alpha: this.isLight ? 0.78 : 0.7 }).stroke({ width: 2, color: this.ui.accentPrimary, alpha: this.isLight ? 0.85 : 0.58 });
    this.pauseBtn.root.position.set(this.pauseX, this.pauseY);
    this.pauseBtn.root.hitArea = new Rectangle(-8, -8, PAUSE_W + 16, PAUSE_H + 16);
    this.pauseBtn.bg.clear()
      .roundRect(0, 2.5, PAUSE_W, PAUSE_H, 6).fill({ color: this.isLight ? 0x2c2620 : 0x04060f, alpha: this.isLight ? 0.28 : 0.62 })
      .roundRect(0, 0, PAUSE_W, PAUSE_H, 6)
      .fill({ color: this.ui.hudBannerBg, alpha: this.isLight ? 0.86 : 0.72 }).stroke({ width: 2, color: this.ui.accentGold, alpha: 0.92 });
    this.pauseBtn.label.style.fill = this.ui.accentGold;
    this.pauseBtn.label.position.set(PAUSE_W / 2, PAUSE_H / 2);
    this.redrawScoreHalo();
    this.lastBannerColor = -1; this.lastProgressPx = -1; this.lastProgressColor = -1;
    this.lastTimerPx = -1; this.lastTimerColor = -1;
    if (this.model) this.sync(this.model, this.hasBuffBadges);
    else this.redrawBannerChrome(this.ui.accentPrimary);
  }

  private redrawBannerChrome(borderColor: number): void {
    if (this.lastBannerColor === borderColor) return;
    this.lastBannerColor = borderColor;
    this.bannerBg.clear().roundRect(this.bannerX, this.bannerY, this.bannerW, this.bannerH, 5)
      .fill({ color: this.ui.hudBannerBg, alpha: this.isLight ? 0.66 : 0.56 }).stroke({ width: 1.5, color: borderColor, alpha: this.isLight ? 0.82 : 0.68 });
  }

  private redrawProgressBar(ratio: number, color: number): void {
    const fillPx = Math.round(Math.max(0, this.bannerW - 4) * ratio);
    if (fillPx === this.lastProgressPx && color === this.lastProgressColor) return;
    this.lastProgressPx = fillPx; this.lastProgressColor = color;
    this.progressBar.clear();
    if (fillPx > 0) this.progressBar.roundRect(this.bannerX + 2, this.bannerY + 2, fillPx, this.bannerH - 4, 4).fill({ color, alpha: 0.25 });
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
