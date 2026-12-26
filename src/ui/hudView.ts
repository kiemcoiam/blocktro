import { Container, Graphics, Rectangle, Text, type FederatedPointerEvent } from 'pixi.js';
import type { PortraitLayout } from '../render/layout';
import type { HudTone, HudViewModel } from './hudModel';

const MONO_FONT = '"Courier New", ui-monospace, SFMono-Regular, Menlo, monospace';
const COLORS = { panel: 0x121933, bannerBg: 0x0a1024, cyan: 0x3bf0ff, magenta: 0xff3d8b, gold: 0xffc857, muted: 0x8ea4d2, text: 0xf0f6ff } as const;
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

export function hudToneToColor(tone: HudTone): number {
  return tone === 'gold' ? COLORS.gold : tone === 'magenta' ? COLORS.magenta : tone === 'muted' ? COLORS.muted : COLORS.cyan;
}

function createMonoText(text: string, fontSize: number, fill: number, anchorX = 0.5): Text {
  const label = new Text({ text, style: { fontFamily: MONO_FONT, fontSize, fontWeight: 'bold', letterSpacing: 0.9, fill } });
  label.anchor.set(anchorX, 0.5);
  return label;
}

function createMiniButton(text: string): MiniButton {
  const root = new Container({ eventMode: 'static', cursor: 'pointer' });
  const bg = new Graphics();
  const label = createMonoText(text, 9, COLORS.text, 0.5);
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
  private readonly stageBadge = createMonoText('STAGE 1', 12, COLORS.gold, 0);
  private readonly scoreText = createMonoText('SCR 0  TOT 0  BEST 0', 10.5, COLORS.text, 1);
  private readonly objectiveText = createMonoText('', 10.5, COLORS.cyan, 0.5);
  private readonly hintText = createMonoText('', 9, COLORS.muted, 0);
  private readonly audioBtn = createMiniButton('VOL');
  private readonly pauseBtn = createMiniButton('II');
  private readonly callbacks: HudViewCallbacks;

  private layout: PortraitLayout | null = null;
  private model: HudViewModel | null = null;
  private hasBuffBadges = false;
  private elapsedSeconds = 0;

  private bannerX = 0; private bannerY = 0; private bannerW = 0; private bannerH = 0;
  private audioX = 0; private btnY = 0; private hintMaxW = 160;
  private lastBannerColor = -1; private lastProgressPx = -1; private lastProgressColor = -1;
  private lastTimerPx = -1; private lastTimerColor = -1; private lastAudioMuted: boolean | null = null;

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
    this.panelBg.clear().roundRect(hudRect.x, hudRect.y, hudRect.width, hudRect.height, 12)
      .fill({ color: COLORS.panel, alpha: 0.96 }).stroke({ width: 1.5, color: COLORS.gold, alpha: 0.42 });

    const topRowY = hudRect.y + Math.floor(hudRect.height * 0.17);
    this.stageBadge.position.set(hudRect.x + 10, topRowY);
    this.scoreText.position.set(hudRect.x + hudRect.width - 10, topRowY);

    this.bannerX = hudRect.x + 10;
    this.bannerW = Math.max(40, hudRect.width - 20);
    this.bannerH = Math.max(22, Math.floor(hudRect.height * 0.34));
    this.bannerY = hudRect.y + Math.floor(hudRect.height * 0.33);

    this.btnY = hudRect.y + hudRect.height - BTN_H - 4;
    const pauseX = hudRect.x + hudRect.width - 10 - PAUSE_W;
    this.audioX = pauseX - BTN_GAP - AUDIO_W;
    this.drawMiniButton(this.pauseBtn, pauseX, this.btnY, PAUSE_W, COLORS.gold);
    this.drawMiniButton(this.audioBtn, this.audioX, this.btnY, AUDIO_W, this.model?.audioMuted ? COLORS.magenta : COLORS.cyan);

    this.hintMaxW = Math.max(60, this.audioX - (hudRect.x + 10) - 6);
    this.hintText.position.set(hudRect.x + 10, this.btnY + BTN_H / 2);

    this.lastBannerColor = -1; this.lastProgressPx = -1; this.lastTimerPx = -1; this.lastAudioMuted = null;
    if (this.model) this.sync(this.model, this.hasBuffBadges);
    else this.redrawBannerChrome(COLORS.cyan);
  }

  sync(model: HudViewModel, hasBuffBadges: boolean): void {
    this.model = model;
    this.hasBuffBadges = hasBuffBadges;

    if (this.stageBadge.text !== model.stageLabel) this.stageBadge.text = model.stageLabel;
    const nextScore = `SCR ${model.stageScore}  TOT ${model.runScore}  BEST ${model.bestScore}`;
    if (this.scoreText.text !== nextScore) this.scoreText.text = nextScore;
    this.scoreText.style.fill = model.isBeatingBest ? COLORS.gold : COLORS.text;
    if (this.layout) fitWidth(this.scoreText, Math.max(80, this.layout.hudRect.width - 96));

    const bannerColor = hudToneToColor(model.bannerTone);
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
      this.hintText.style.fill = hudToneToColor(model.hintTone);
      fitWidth(this.hintText, this.hintMaxW);
    }

    if (this.lastAudioMuted !== model.audioMuted && this.layout) {
      this.lastAudioMuted = model.audioMuted;
      this.audioBtn.label.text = model.audioMuted ? 'MUTE' : 'VOL';
      this.drawMiniButton(this.audioBtn, this.audioX, this.btnY, AUDIO_W, model.audioMuted ? COLORS.magenta : COLORS.cyan);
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

  private drawMiniButton(btn: MiniButton, x: number, y: number, w: number, accent: number): void {
    btn.root.position.set(x, y);
    btn.root.hitArea = new Rectangle(-4, -6, w + 8, BTN_H + 12);
    btn.bg.clear().roundRect(0, 0, w, BTN_H, 4).fill({ color: COLORS.bannerBg, alpha: 0.95 }).stroke({ width: 1.2, color: accent, alpha: 0.85 });
    btn.label.style.fill = accent;
    btn.label.position.set(w / 2, BTN_H / 2);
  }

  private redrawBannerChrome(borderColor: number): void {
    if (this.lastBannerColor === borderColor) return;
    this.lastBannerColor = borderColor;
    this.bannerBg.clear().roundRect(this.bannerX, this.bannerY, this.bannerW, this.bannerH, 6)
      .fill({ color: COLORS.bannerBg, alpha: 0.92 }).stroke({ width: 1.1, color: borderColor, alpha: 0.48 });
  }

  private redrawProgressBar(ratio: number, color: number): void {
    const fillPx = Math.round(Math.max(0, this.bannerW - 4) * ratio);
    if (fillPx === this.lastProgressPx && color === this.lastProgressColor) return;
    this.lastProgressPx = fillPx; this.lastProgressColor = color;
    this.progressBar.clear();
    if (fillPx > 0) this.progressBar.roundRect(this.bannerX + 2, this.bannerY + 2, fillPx, this.bannerH - 4, 4).fill({ color, alpha: 0.22 });
  }

  private redrawTimerBar(timerRatio: number | null, urgent: boolean): void {
    if (timerRatio === null) { this.timerBar.visible = false; this.lastTimerPx = -1; return; }
    this.timerBar.visible = true;
    const timerPx = Math.round(Math.max(0, this.bannerW - 6) * timerRatio);
    const color = urgent || timerRatio <= 0.2 ? COLORS.magenta : timerRatio <= 0.45 ? COLORS.gold : COLORS.cyan;
    if (timerPx === this.lastTimerPx && color === this.lastTimerColor) return;
    this.lastTimerPx = timerPx; this.lastTimerColor = color;
    this.timerBar.clear();
    if (timerPx > 0) this.timerBar.roundRect(this.bannerX + 3, this.bannerY + this.bannerH - 4.5, timerPx, 2.5, 1.2).fill({ color, alpha: 0.95 });
  }
}
