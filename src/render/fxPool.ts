import {
  Container, Graphics, Rectangle, Sprite, Text, Texture,
  type RenderTexture, type Renderer,
} from 'pixi.js';
import type { EventBus, Unsubscribe } from '../shared/eventBus';
import { UI_MONO_FONT, type Language } from '../shared/i18n';
import type { CellValue, DomainEventMap } from '../shared/types';
import type { ThemeDefinition, ThemeMode } from '../themes/themeRegistry';
import {
  FxSimulation, MAX_CELL_FLASHES, MAX_PARTICLES, MAX_POPUPS, SHAPE_SPARK, SHAPE_STREAK,
} from './fxModel';
import { FxOverdriveLayer } from './fxOverdriveLayer';
import { FxOverdriveSimulation } from './fxOverdriveModel';
import { boardCellToPoint, type PortraitLayout } from './layout';
import { MAX_SCORE_ORBS, ScoreFlySimulation, type ScoreOrbLandCallback } from './scoreFxModel';

const TEX_SLOT = 20;
const TEX_GUTTER = 2;

export interface FxPoolOptions {
  readonly renderer: Renderer; readonly eventBus: EventBus<DomainEventMap>; readonly theme: ThemeDefinition;
  readonly language: Language; readonly shakeTarget: Container; readonly getCellValue?: (row: number, col: number) => CellValue;
  readonly onChromaticFlash?: (intensity: number) => void; readonly onScoreOrbLand?: ScoreOrbLandCallback;
  readonly deferStageClearFx?: boolean; readonly resolution?: number;
}
interface FxTextureSet {
  readonly baseTexture: RenderTexture; readonly shard: Texture; readonly spark: Texture; readonly flash: Texture; readonly streak: Texture;
  destroy(): void;
}

function createFxTextures(renderer: Renderer, resolution: number): FxTextureSet {
  const stride = TEX_SLOT + TEX_GUTTER * 2;
  const g = new Graphics();

  // Slot 0: crisp beveled retro brick shard (10x10 centered with bright glint corner)
  const s0x = TEX_GUTTER + 5; const s0y = TEX_GUTTER + 5;
  g.roundRect(s0x, s0y, 10, 10, 1.5).fill({ color: 0xffffff, alpha: 1 });
  g.rect(s0x + 1, s0y + 1, 5, 2.5).fill({ color: 0xffffff, alpha: 0.95 });
  g.rect(s0x + 1, s0y + 1, 2.5, 5).fill({ color: 0xffffff, alpha: 0.9 });

  // Slot 1: razor-sharp 4-point star spark
  const cx = stride + TEX_GUTTER + TEX_SLOT * 0.5;
  const cy = TEX_GUTTER + TEX_SLOT * 0.5;
  g.poly([cx, cy - 9, cx + 2.6, cy - 2.6, cx + 9, cy, cx + 2.6, cy + 2.6, cx, cy + 9, cx - 2.6, cy + 2.6, cx - 9, cy, cx - 2.6, cy - 2.6])
    .fill({ color: 0xffffff, alpha: 1 });
  g.circle(cx, cy, 3.2).fill({ color: 0xffffff, alpha: 1 });

  // Slot 2: rounded white cell flash (18x18)
  const s2x = stride * 2 + TEX_GUTTER + 1; const s2y = TEX_GUTTER + 1;
  g.roundRect(s2x, s2y, 18, 18, 3.5).fill({ color: 0xffffff, alpha: 1 });

  // Slot 3: elongated horizontal spark streak (velocity-aligned)
  const s3x = stride * 3 + TEX_GUTTER + TEX_SLOT * 0.5;
  const s3y = TEX_GUTTER + TEX_SLOT * 0.5;
  g.poly([s3x - 9.5, s3y, s3x + 2, s3y - 2.6, s3x + 9.5, s3y, s3x + 2, s3y + 2.6]).fill({ color: 0xffffff, alpha: 0.95 });
  g.roundRect(s3x - 5, s3y - 1.1, 12, 2.2, 1).fill({ color: 0xffffff, alpha: 1 });

  const baseTexture = renderer.textureGenerator.generateTexture({ target: g, frame: new Rectangle(0, 0, stride * 4, stride), resolution, antialias: true });
  g.destroy();
  const slice = (slot: number): Texture => new Texture({ source: baseTexture.source, frame: new Rectangle(slot * stride + TEX_GUTTER, TEX_GUTTER, TEX_SLOT, TEX_SLOT) });
  const shard = slice(0); const spark = slice(1); const flash = slice(2); const streak = slice(3);
  return { baseTexture, shard, spark, flash, streak, destroy(): void { shard.destroy(false); spark.destroy(false); flash.destroy(false); streak.destroy(false); baseTexture.destroy(true); } };
}

/**
 * 100% Zero-GC PixiJS v8 Balatro Juice FX Pool.
 * Pre-allocates 220 particle sprites, 64 cell flash sprites, 1 board flash sprite,
 * 16 spring Text popups, plus additive neon sweep beams, shockwave rings & bomb flares.
 */
export class FxPool {
  readonly container = new Container({ label: 'FxPool', eventMode: 'none' });

  private readonly flashLayer = new Container({ label: 'FxFlashLayer' });
  private readonly overdriveLayer: FxOverdriveLayer;
  private readonly particleLayer = new Container({ label: 'FxParticleLayer' });
  private readonly popupLayer = new Container({ label: 'FxPopupLayer' });

  private readonly textures: FxTextureSet;
  private readonly sim: FxSimulation;
  private readonly overdriveSim: FxOverdriveSimulation;
  private readonly scoreFlySim: ScoreFlySimulation;
  private readonly shakeTarget: Container;
  private readonly onChromaticFlash?: (intensity: number) => void;
  private readonly onScoreOrbLand?: ScoreOrbLandCallback;
  private readonly deferStageClearFx: boolean;
  private readonly unsubscribers: Unsubscribe[] = [];

  private readonly particleSprites = new Array<Sprite>(MAX_PARTICLES);
  private readonly orbSprites = new Array<Sprite>(MAX_SCORE_ORBS);
  private readonly orbTrailSprites = new Array<Sprite>(MAX_SCORE_ORBS);
  private readonly cellFlashSprites = new Array<Sprite>(MAX_CELL_FLASHES);
  private readonly boardFlashSprite: Sprite;
  private readonly popupTexts = new Array<Text>(MAX_POPUPS);

  private layout: PortraitLayout | null = null;
  private wasShaking = false;
  private lightMode = false;

  constructor(options: FxPoolOptions) {
    this.shakeTarget = options.shakeTarget;
    this.onChromaticFlash = options.onChromaticFlash;
    this.onScoreOrbLand = options.onScoreOrbLand;
    this.deferStageClearFx = Boolean(options.deferStageClearFx);
    const res = options.resolution ?? options.renderer.resolution;
    this.textures = createFxTextures(options.renderer, res);
    this.sim = new FxSimulation({ theme: options.theme, language: options.language, getCellValue: options.getCellValue });
    this.overdriveSim = new FxOverdriveSimulation(options.theme);
    this.scoreFlySim = new ScoreFlySimulation(options.theme);
    this.overdriveLayer = new FxOverdriveLayer(options.renderer, res);

    this.boardFlashSprite = new Sprite(this.textures.flash);
    this.boardFlashSprite.visible = false;
    this.flashLayer.addChild(this.boardFlashSprite);

    for (let i = 0; i < MAX_CELL_FLASHES; i += 1) { const sp = new Sprite(this.textures.flash); sp.visible = false; this.cellFlashSprites[i] = sp; this.flashLayer.addChild(sp); }
    for (let i = 0; i < MAX_PARTICLES; i += 1) { const sp = new Sprite(this.textures.shard); sp.anchor.set(0.5, 0.5); sp.visible = false; this.particleSprites[i] = sp; this.particleLayer.addChild(sp); }
    for (let i = 0; i < MAX_SCORE_ORBS; i += 1) {
      const trail = new Sprite(this.textures.streak); trail.anchor.set(0.85, 0.5); trail.blendMode = 'add'; trail.visible = false; this.orbTrailSprites[i] = trail;
      const orb = new Sprite(this.textures.spark); orb.anchor.set(0.5, 0.5); orb.blendMode = 'add'; orb.visible = false; this.orbSprites[i] = orb;
      this.particleLayer.addChild(trail, orb);
    }

    for (let i = 0; i < MAX_POPUPS; i += 1) {
      const txt = new Text({
        text: '',
        style: {
          fontFamily: UI_MONO_FONT, fontSize: 18, fontWeight: 'bold', letterSpacing: 0.8, padding: 4,
          fill: 0xffffff, stroke: { color: 0x050814, width: 4, join: 'round' },
        },
      });
      txt.anchor.set(0.5, 0.5);
      txt.visible = false;
      this.popupTexts[i] = txt;
      this.popupLayer.addChild(txt);
    }

    this.container.addChild(this.flashLayer, this.overdriveLayer.container, this.particleLayer, this.popupLayer);
    this.applyModeStyles(options.theme.mode);
    this.bindEvents(options.eventBus);
  }

  applyLayout(layout: PortraitLayout): void {
    this.layout = layout;
    this.sim.applyLayout(layout);
    this.overdriveSim.applyLayout(layout);
    this.scoreFlySim.applyLayout(layout);

    const { boardRect, cellSize } = layout;
    this.boardFlashSprite.position.set(boardRect.x, boardRect.y);
    this.boardFlashSprite.width = boardRect.width;
    this.boardFlashSprite.height = boardRect.height;

    for (let row = 0; row < 8; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        const sp = this.cellFlashSprites[row * 8 + col]!;
        const pt = boardCellToPoint(layout, row, col);
        sp.position.set(pt.x, pt.y);
        sp.width = cellSize;
        sp.height = cellSize;
      }
    }
  }

  setScoreTarget(x: number, y: number): void { this.scoreFlySim.setTarget(x, y); }
  setTheme(theme: ThemeDefinition): void {
    this.sim.setTheme(theme); this.overdriveSim.setTheme(theme); this.scoreFlySim.setTheme(theme);
    this.applyModeStyles(theme.mode);
  }
  setLanguage(language: Language): void { this.sim.setLanguage(language); }
  getActiveCount(): number { return this.sim.getActiveCount() + this.overdriveSim.getActiveCount() + this.scoreFlySim.getActiveCount(); }

  reset(): void {
    this.sim.reset();
    this.overdriveSim.reset();
    this.scoreFlySim.reset();
    this.overdriveLayer.hideAll();
    this.boardFlashSprite.visible = false;
    for (let i = 0; i < MAX_CELL_FLASHES; i += 1) this.cellFlashSprites[i]!.visible = false;
    for (let i = 0; i < MAX_PARTICLES; i += 1) this.particleSprites[i]!.visible = false;
    for (let i = 0; i < MAX_SCORE_ORBS; i += 1) { this.orbSprites[i]!.visible = false; this.orbTrailSprites[i]!.visible = false; }
    for (let i = 0; i < MAX_POPUPS; i += 1) this.popupTexts[i]!.visible = false;
    if (this.wasShaking) { this.shakeTarget.position.set(0, 0); this.wasShaking = false; }
  }

  update(dtSeconds: number): void {
    this.scoreFlySim.update(dtSeconds, this.handleOrbLand);
    this.sim.update(dtSeconds);
    this.overdriveSim.update(dtSeconds);
    this.overdriveLayer.sync(this.overdriveSim, this.layout);

    for (let i = 0; i < MAX_CELL_FLASHES; i += 1) {
      const sp = this.cellFlashSprites[i]!;
      if (this.sim.fActive[i] === 0) { if (sp.visible) sp.visible = false; continue; }
      const ratio = this.sim.fLife[i]! / this.sim.fMaxLife[i]!;
      sp.tint = this.sim.fColor[i]!; sp.alpha = this.sim.fPeakAlpha[i]! * ratio; sp.visible = true;
    }

    if (this.sim.boardFlash.active) {
      this.boardFlashSprite.tint = this.sim.boardFlash.color;
      this.boardFlashSprite.alpha = this.sim.boardFlash.alpha;
      this.boardFlashSprite.visible = true;
    } else if (this.boardFlashSprite.visible) {
      this.boardFlashSprite.visible = false;
    }

    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      const sp = this.particleSprites[i]!;
      if (this.sim.pActive[i] === 0) { if (sp.visible) sp.visible = false; continue; }
      const ratio = this.sim.pLife[i]! / this.sim.pMaxLife[i]!;
      const shape = this.sim.pShape[i]!;
      sp.position.set(this.sim.pX[i]!, this.sim.pY[i]!);
      sp.tint = this.sim.pColor[i]!;
      const sc = this.sim.pScale[i]! * (0.35 + 0.65 * ratio);
      if (shape === SHAPE_STREAK) {
        const vx = this.sim.pVx[i]!; const vy = this.sim.pVy[i]!;
        sp.texture = this.textures.streak; sp.blendMode = this.lightMode ? 'normal' : 'add';
        sp.rotation = Math.atan2(vy, vx);
        const speedStretch = Math.min(2.15, 0.95 + Math.hypot(vx, vy) / 280);
        sp.scale.set(sc * speedStretch, sc * 0.72);
      } else if (shape === SHAPE_SPARK) {
        sp.texture = this.textures.spark; sp.blendMode = this.lightMode ? 'normal' : 'add';
        sp.rotation = this.sim.pRot[i]!; sp.scale.set(sc);
      } else {
        sp.texture = this.textures.shard; sp.blendMode = 'normal';
        sp.rotation = this.sim.pRot[i]!; sp.scale.set(sc);
      }
      sp.alpha = Math.min(1, ratio * 1.5); sp.visible = true;
    }

    for (let i = 0; i < MAX_SCORE_ORBS; i += 1) {
      const orb = this.orbSprites[i]!; const trail = this.orbTrailSprites[i]!;
      if (this.scoreFlySim.oActive[i] === 0 || this.scoreFlySim.oDelay[i]! > 0) { if (orb.visible) { orb.visible = false; trail.visible = false; } continue; }
      const prog = this.scoreFlySim.oElapsed[i]! / this.scoreFlySim.oDuration[i]!;
      const ox = this.scoreFlySim.oX[i]!; const oy = this.scoreFlySim.oY[i]!;
      const dx = ox - this.scoreFlySim.oPrevX[i]!; const dy = oy - this.scoreFlySim.oPrevY[i]!;
      const spd = Math.hypot(dx, dy); const sc = this.scoreFlySim.oScale[i]!;
      const suctionShrink = prog > 0.78 ? Math.max(0.52, 1 - (prog - 0.78) * 1.9) : 1 + 0.35 * Math.sin(prog * Math.PI);
      orb.position.set(ox, oy); orb.tint = this.scoreFlySim.oColor[i]!; orb.scale.set(sc * suctionShrink);
      orb.rotation = prog * 7.5; orb.alpha = Math.min(1, (this.lightMode ? 0.85 : 0.65) + prog * 0.6); orb.visible = true;
      if (spd > 0.6) {
        trail.position.set(ox, oy); trail.tint = this.scoreFlySim.oColor[i]!; trail.rotation = Math.atan2(dy, dx);
        trail.scale.set(Math.min(3.4, 0.7 + spd * 0.14) * sc, sc * 0.68); trail.alpha = Math.min(0.92, (this.lightMode ? 0.45 : 0.3) + prog * 0.7); trail.visible = true;
      } else trail.visible = false;
    }

    const maxPopupWidth = this.layout ? this.layout.stageRect.width - 28 : 340;
    for (let i = 0; i < MAX_POPUPS; i += 1) {
      const slot = this.sim.popups[i]!; const txt = this.popupTexts[i]!;
      if (!slot.active) { if (txt.visible) txt.visible = false; continue; }
      if (slot.dirty) { txt.text = slot.text; txt.style.fill = slot.color; slot.dirty = false; }
      txt.position.set(slot.x, slot.y); txt.scale.set(slot.scale);
      if (txt.width > maxPopupWidth && txt.width > 0) txt.scale.set(slot.scale * (maxPopupWidth / txt.width));
      txt.alpha = slot.alpha; txt.visible = true;
    }

    const shaking = this.sim.shakeX !== 0 || this.sim.shakeY !== 0;
    if (shaking) { this.shakeTarget.position.set(this.sim.shakeX, this.sim.shakeY); this.wasShaking = true; }
    else if (this.wasShaking) { this.shakeTarget.position.set(0, 0); this.wasShaking = false; }
  }

  destroy(): void {
    for (let i = 0; i < this.unsubscribers.length; i += 1) this.unsubscribers[i]!();
    this.unsubscribers.length = 0; if (this.wasShaking) this.shakeTarget.position.set(0, 0);
    this.overdriveLayer.destroy(); this.textures.destroy(); this.container.destroy({ children: true });
  }
  private readonly handleOrbLand: ScoreOrbLandCallback = (pts, tier, x, y) => { this.sim.spawnHudImpactSparks(x, y, tier); this.onScoreOrbLand?.(pts, tier, x, y); };
  triggerStageClearCelebration(stageClear: DomainEventMap['STAGE_CLEARED'], bonusEvent: DomainEventMap['SCORE_GAINED'] | null): void {
    this.overdriveSim.onStageCleared(); const amp = this.sim.onStageCleared(stageClear);
    if (amp > 0) this.onChromaticFlash?.(amp);
    if (bonusEvent) { this.scoreFlySim.launch(bonusEvent); this.sim.onScoreGained(bonusEvent); }
  }

  private applyModeStyles(mode: ThemeMode): void {
    this.lightMode = mode === 'light';
    this.overdriveLayer.setThemeMode(mode);
    const blend = this.lightMode ? 'normal' : 'add';
    for (let i = 0; i < MAX_SCORE_ORBS; i += 1) {
      this.orbSprites[i]!.blendMode = blend;
      this.orbTrailSprites[i]!.blendMode = blend;
    }
    const stroke = this.lightMode
      ? { color: 0xfffdf5, width: 4.5, join: 'round' as const }
      : { color: 0x050814, width: 4, join: 'round' as const };
    for (let i = 0; i < MAX_POPUPS; i += 1) this.popupTexts[i]!.style.stroke = stroke;
  }

  private bindEvents(eventBus: EventBus<DomainEventMap>): void {
    const emitFlash = (amp: number): void => { if (amp > 0) this.onChromaticFlash?.(amp); };
    this.unsubscribers.push(
      eventBus.on('RUN_STARTED', () => { this.overdriveSim.reset(); this.scoreFlySim.reset(); this.overdriveLayer.hideAll(); }),
      eventBus.on('PIECE_PLACED', (p) => { this.overdriveSim.onPiecePlaced(p); emitFlash(this.sim.onPiecePlaced(p)); }),
      eventBus.on('LINES_CLEARED', (p) => { this.overdriveSim.onLinesCleared(p); emitFlash(this.sim.onLinesCleared(p)); }),
      eventBus.on('COMBO_HIT', (p) => emitFlash(this.sim.onComboHit(p))),
      eventBus.on('SCORE_GAINED', (p) => { if (this.deferStageClearFx && p.source === 'STAGE_BONUS') return; this.scoreFlySim.launch(p); emitFlash(this.sim.onScoreGained(p)); }),
      eventBus.on('CORE_BROKEN', (p) => { this.overdriveSim.onCoreBroken(p); emitFlash(this.sim.onCoreBroken(p)); }),
      eventBus.on('BOMB_DETONATED', (p) => { this.overdriveSim.onBombDetonated(p); emitFlash(this.sim.onBombDetonated(p)); }),
      eventBus.on('STAGE_CLEARED', (p) => { if (this.deferStageClearFx) return; this.overdriveSim.onStageCleared(); emitFlash(this.sim.onStageCleared(p)); }),
    );
  }
}
