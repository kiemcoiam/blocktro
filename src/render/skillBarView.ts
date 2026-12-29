import { Container, Graphics, Rectangle, Text, type FederatedPointerEvent } from 'pixi.js';
import { getBuffDefinition } from '../core/buffs';
import {
  DEFAULT_LANGUAGE,
  UI_MONO_FONT,
  formatSkillBombLabel,
  formatSkillRerollLabel,
  type Language,
} from '../shared/i18n';
import type { BuffId, BuffSnapshot, BuffStack, RunPhase } from '../shared/types';
import { DEFAULT_THEME_ID, getThemeDefinition, resolveAccentForMode, type ThemeMode, type ThemeUiPalette } from '../themes/themeRegistry';
import { formatBadgePillLabel } from '../ui/relicTooltipModel';
import type { PortraitLayout } from './layout';

const MAX_BADGES = 6;
const DEFAULT_UI = getThemeDefinition(DEFAULT_THEME_ID).ui;

export interface SkillBarCallbacks {
  readonly onRerollTap: () => void;
  readonly onBombTap: () => void;
  readonly onBadgeTap?: (stack: BuffStack, anchorX: number, anchorY: number) => void;
}

interface PillNode {
  readonly root: Container;
  readonly bg: Graphics;
  readonly label: Text;
}

function createMonoLabel(fontSize: number, fill: number): Text {
  const t = new Text({
    text: '',
    style: { fontFamily: UI_MONO_FONT, fontSize, fontWeight: 'bold', letterSpacing: 0.5, padding: 4, fill },
  });
  t.anchor.set(0.5, 0.5);
  return t;
}

function fitWidth(node: Text, maxWidth: number): void {
  node.scale.set(1);
  if (node.width > maxWidth) node.scale.set(maxWidth / node.width);
}

function createPill(fontSize: number): PillNode {
  const root = new Container();
  const bg = new Graphics();
  const label = createMonoLabel(fontSize, 0xf0f6ff);
  root.addChild(bg, label);
  root.visible = false;
  return { root, bg, label };
}

/**
 * Zero-GC PixiJS v8 view for:
 * 1) Owned Buff/Relic badges in the bottom strip of `hudRect` (up to 6 compact pills).
 * 2) Active Skill buttons (`REROLL` & `BOMB`) in `skillBarRect` above the 3-piece tray.
 */
export class SkillBarView {
  readonly container = new Container({ label: 'SkillBarView' });

  private readonly badges: PillNode[] = [];
  private readonly rerollBtn: PillNode;
  private readonly bombBtn: PillNode;
  private readonly hintText: Text;
  private readonly callbacks: SkillBarCallbacks;

  private layout: PortraitLayout | null = null;
  private ui: ThemeUiPalette = DEFAULT_UI; private mode: ThemeMode = 'dark'; private language: Language = DEFAULT_LANGUAGE;
  private lastBuffs: BuffSnapshot | null = null; private lastPhase: RunPhase = 'PLAYING';
  private bombArmed = false; private needsRescue = false; private elapsedSeconds = 0;
  private selectedBuffId: BuffId | null = null;
  private readonly badgeHandlers: Array<(event: FederatedPointerEvent) => void> = [];

  constructor(callbacks: SkillBarCallbacks) {
    this.callbacks = callbacks;
    for (let i = 0; i < MAX_BADGES; i += 1) {
      const badge = createPill(12);
      badge.root.eventMode = 'static'; badge.root.cursor = 'pointer';
      const idx = i;
      const handler = (e: FederatedPointerEvent): void => { e.stopPropagation(); this.handleBadgeTap(idx); };
      badge.root.on('pointertap', handler); this.badgeHandlers.push(handler);
      this.badges.push(badge); this.container.addChild(badge.root);
    }
    this.rerollBtn = createPill(13); this.rerollBtn.root.eventMode = 'static'; this.rerollBtn.root.cursor = 'pointer';
    this.rerollBtn.root.on('pointertap', this.handleRerollTap);
    this.bombBtn = createPill(13); this.bombBtn.root.eventMode = 'static'; this.bombBtn.root.cursor = 'pointer';
    this.bombBtn.root.on('pointertap', this.handleBombTap);
    this.hintText = createMonoLabel(9.5, DEFAULT_UI.textMuted); this.hintText.visible = false;
    this.container.addChild(this.hintText, this.rerollBtn.root, this.bombBtn.root);
  }

  hasAnyBadge(): boolean { return (this.lastBuffs?.stacks.length ?? 0) > 0; }
  hasAnySkillButton(): boolean {
    if (!this.lastBuffs) return false;
    return this.getOwnedLevel('REROLL_TRAY') > 0 || this.lastBuffs.rerollCharges > 0 || this.getOwnedLevel('SAFETY_BOMB') > 0 || this.lastBuffs.bombCharges > 0;
  }

  applyLayout(layout: PortraitLayout): void { this.layout = layout; this.redraw(); }
  setTheme(ui: ThemeUiPalette, mode: ThemeMode = 'dark'): void { this.ui = ui; this.mode = mode; this.redraw(); }
  setLanguage(language: Language): void { if (this.language !== language) { this.language = language; this.redraw(); } }
  setSelectedBuffId(id: BuffId | null): void {
    if (this.selectedBuffId !== id) { this.selectedBuffId = id; this.redraw(); }
  }
  sync(buffs: BuffSnapshot, phase: RunPhase, bombArmed: boolean, needsRescue = false): void {
    this.lastBuffs = buffs; this.lastPhase = phase; this.bombArmed = bombArmed; this.needsRescue = needsRescue; this.redraw();
  }

  syncHint(text: string, color: number, visible: boolean): void {
    if (!visible || !this.layout || this.layout.skillBarRect.height < 14) { this.hintText.visible = false; return; }
    const { skillBarRect } = this.layout;
    const showReroll = this.rerollBtn.root.visible;
    const showBomb = this.bombBtn.root.visible;
    const btnW = Math.min(136, Math.floor((skillBarRect.width - 10) / 2));
    let zoneX = skillBarRect.x + 4;
    let zoneW = skillBarRect.width - 8;
    if (showReroll && showBomb) {
      zoneX = skillBarRect.x + btnW + 6;
      zoneW = skillBarRect.width - btnW * 2 - 12;
      if (zoneW < 64) { this.hintText.visible = false; return; }
    } else if (showBomb) {
      zoneW = Math.max(48, skillBarRect.width - btnW - 12);
    } else if (showReroll) {
      zoneX = skillBarRect.x + btnW + 8;
      zoneW = Math.max(48, skillBarRect.width - btnW - 12);
    }
    this.hintText.visible = true;
    if (this.hintText.text !== text) this.hintText.text = text;
    this.hintText.style.fill = resolveAccentForMode(color, this.mode);
    this.hintText.position.set(zoneX + zoneW / 2, skillBarRect.y + skillBarRect.height / 2);
    fitWidth(this.hintText, Math.max(44, zoneW - 4));
  }

  update(dtSeconds: number): void {
    const pulseBomb = (this.bombArmed || (this.needsRescue && (this.lastBuffs?.bombCharges ?? 0) > 0)) && this.bombBtn.root.visible;
    const pulseReroll = this.needsRescue && (this.lastBuffs?.rerollCharges ?? 0) > 0 && this.rerollBtn.root.visible;
    if (!pulseBomb && !pulseReroll) return;
    this.elapsedSeconds += dtSeconds;
    const wave = 0.68 + 0.32 * (0.5 + 0.5 * Math.sin(this.elapsedSeconds * 10));
    if (pulseBomb) this.bombBtn.root.alpha = wave;
    if (pulseReroll) this.rerollBtn.root.alpha = wave;
  }

  destroy(): void {
    for (let i = 0; i < this.badges.length; i += 1) {
      this.badges[i]!.root.off('pointertap', this.badgeHandlers[i]!);
    }
    this.rerollBtn.root.off('pointertap', this.handleRerollTap);
    this.bombBtn.root.off('pointertap', this.handleBombTap);
    this.container.destroy({ children: true });
  }

  private handleBadgeTap(index: number): void {
    const stack = this.lastBuffs?.stacks[index];
    const node = this.badges[index];
    if (!stack || !node || !node.root.visible || !this.layout) return;
    const boundsW = node.bg.width || 72;
    this.callbacks.onBadgeTap?.(stack, node.root.x + boundsW / 2, node.root.y + (node.bg.height || 26));
  }

  private readonly handleRerollTap = (event: FederatedPointerEvent): void => {
    event.stopPropagation();
    this.callbacks.onRerollTap();
  };

  private readonly handleBombTap = (event: FederatedPointerEvent): void => {
    event.stopPropagation();
    this.callbacks.onBombTap();
  };

  private getOwnedLevel(id: 'REROLL_TRAY' | 'SAFETY_BOMB'): number {
    const stacks = this.lastBuffs?.stacks;
    if (!stacks) return 0;
    for (let i = 0; i < stacks.length; i += 1) {
      if (stacks[i]!.id === id) return stacks[i]!.level;
    }
    return 0;
  }

  private redraw(): void {
    if (!this.layout || !this.lastBuffs) return;
    this.redrawBadges(this.layout, this.lastBuffs);
    this.redrawSkillButtons(this.layout, this.lastBuffs);
  }

  private redrawBadges(layout: PortraitLayout, buffs: BuffSnapshot): void {
    const count = Math.min(buffs.stacks.length, MAX_BADGES);
    const { hudRect } = layout;
    const availW = Math.max(40, hudRect.width - 18);
    const gap = 5;
    const pillW = count > 0 ? Math.min(86, Math.floor((availW - gap * (count - 1)) / count)) : 72;
    const pillH = hudRect.height >= 134 ? 28 : hudRect.height >= 112 ? 25 : 21;
    const totalW = count > 0 ? count * pillW + (count - 1) * gap : 0;
    const startX = hudRect.x + Math.floor((hudRect.width - totalW) / 2);
    const y = hudRect.y + hudRect.height - pillH - (hudRect.height >= 134 ? 5 : 3);
    const light = this.mode === 'light';

    for (let i = 0; i < MAX_BADGES; i += 1) {
      const node = this.badges[i]!;
      if (i >= count) {
        node.root.visible = false;
        continue;
      }
      const stack = buffs.stacks[i]!;
      const def = getBuffDefinition(stack.id);
      const accent = resolveAccentForMode(def.accentColor, this.mode);
      const selected = this.selectedBuffId === stack.id;
      const x = startX + i * (pillW + gap);
      node.root.position.set(x, y);
      node.root.visible = true;
      node.root.hitArea = new Rectangle(-3, -5, pillW + 6, pillH + 10);
      node.bg
        .clear()
        .roundRect(0, 2, pillW, pillH, 5)
        .fill({ color: light ? 0x2c2620 : 0x04060f, alpha: light ? 0.16 : 0.45 })
        .roundRect(0, 0, pillW, pillH, 5)
        .fill({ color: selected ? (light ? 0xffeef6 : 0x2b1640) : this.ui.hudBannerBg, alpha: 0.98 })
        .stroke({ width: selected ? 2.2 : 1.8, color: selected ? this.ui.accentGold : accent, alpha: 0.98 });
      node.label.text = formatBadgePillLabel(stack, this.language);
      node.label.style.fill = accent;
      node.label.position.set(pillW / 2, pillH / 2);
      fitWidth(node.label, Math.max(32, pillW - 8));
    }
  }

  private redrawSkillButtons(layout: PortraitLayout, buffs: BuffSnapshot): void {
    const { skillBarRect } = layout;
    const barVisible = skillBarRect.height >= 20; const playing = this.lastPhase === 'PLAYING';
    const btnH = Math.max(30, skillBarRect.height);
    const btnW = Math.min(136, Math.floor((skillBarRect.width - 10) / 2));

    const hasReroll = this.getOwnedLevel('REROLL_TRAY') > 0 || buffs.rerollCharges > 0;
    if (barVisible && hasReroll) {
      const usable = playing && buffs.rerollCharges > 0; const rescue = usable && this.needsRescue;
      this.drawSkillButton(this.rerollBtn, skillBarRect.x, skillBarRect.y, btnW, btnH, formatSkillRerollLabel(buffs.rerollCharges, this.language), rescue ? this.ui.accentGold : usable ? this.ui.accentPrimary : this.ui.textMuted, usable ? 1 : 0.45, rescue);
    } else this.rerollBtn.root.visible = false;

    const hasBomb = this.getOwnedLevel('SAFETY_BOMB') > 0 || buffs.bombCharges > 0;
    if (barVisible && hasBomb) {
      const usable = playing && buffs.bombCharges > 0; const rescue = usable && this.needsRescue;
      const accent = this.bombArmed || rescue ? this.ui.accentGold : usable ? this.ui.accentSecondary : this.ui.textMuted;
      this.drawSkillButton(this.bombBtn, skillBarRect.x + skillBarRect.width - btnW, skillBarRect.y, btnW, btnH, formatSkillBombLabel(buffs.bombCharges, this.bombArmed, this.language), accent, usable || this.bombArmed ? 1 : 0.45, this.bombArmed || rescue);
    } else this.bombBtn.root.visible = false;
  }

  private drawSkillButton(node: PillNode, x: number, y: number, w: number, h: number, text: string, accent: number, alpha: number, highlighted: boolean): void {
    node.root.position.set(x, y); node.root.visible = true; node.root.alpha = alpha;
    node.root.hitArea = new Rectangle(-6, -6, w + 12, h + 12);
    const light = this.mode === 'light';
    node.bg.clear()
      .roundRect(0, 3, w, h, 6).fill({ color: light ? 0x2c2620 : 0x04060f, alpha: light ? 0.34 : 0.72 })
      .roundRect(0, 0, w, h, 6).fill({ color: highlighted ? (light ? 0xffe2ec : 0x35123a) : this.ui.hudBannerBg, alpha: 0.98 })
      .stroke({ width: highlighted ? 2.4 : 2, color: accent, alpha: 0.98 });
    node.bg.rect(3, h - 3.5, Math.max(6, w - 6), 2.5).fill({ color: accent, alpha: highlighted ? 0.42 : 0.26 });
    node.label.text = text; node.label.style.fill = highlighted ? (light ? this.ui.accentSecondary : this.ui.accentGold) : accent;
    node.label.position.set(w / 2, h / 2 - 0.5); fitWidth(node.label, Math.max(48, w - 12));
  }
}
