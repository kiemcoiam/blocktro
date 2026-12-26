import {
  Container, Graphics, Rectangle, Sprite, Text, Texture,
  type RenderTexture, type Renderer,
} from 'pixi.js';
import type { EventBus, Unsubscribe } from '../shared/eventBus';
import { UI_MONO_FONT, type Language } from '../shared/i18n';
import type { CellValue, DomainEventMap } from '../shared/types';
import type { ThemeDefinition } from '../themes/themeRegistry';
import {
  FxSimulation, MAX_CELL_FLASHES, MAX_PARTICLES, MAX_POPUPS, SHAPE_SPARK,
} from './fxModel';
import { boardCellToPoint, type PortraitLayout } from './layout';

const TEX_SLOT = 16;
const TEX_GUTTER = 2;

export interface FxPoolOptions {
  readonly renderer: Renderer;
  readonly eventBus: EventBus<DomainEventMap>;
  readonly theme: ThemeDefinition;
  readonly language: Language;
  readonly shakeTarget: Container;
  readonly getCellValue?: (row: number, col: number) => CellValue;
  readonly onChromaticFlash?: (intensity: number) => void;
  readonly resolution?: number;
}

interface FxTextureSet {
  readonly baseTexture: RenderTexture;
  readonly shard: Texture;
  readonly spark: Texture;
  readonly flash: Texture;
  destroy(): void;
}

function createFxTextures(renderer: Renderer, resolution: number): FxTextureSet {
  const stride = TEX_SLOT + TEX_GUTTER * 2;
  const g = new Graphics();

  // Slot 0: crisp retro square pixel shard (8x8 centered)
  const s0x = TEX_GUTTER + 4;
  const s0y = TEX_GUTTER + 4;
  g.rect(s0x, s0y, 8, 8).fill({ color: 0xffffff, alpha: 1 });
  g.rect(s0x + 1, s0y + 1, 3, 3).fill({ color: 0xffffff, alpha: 0.9 });

  // Slot 1: diamond spark (12x12 centered)
  const cx = stride + TEX_GUTTER + TEX_SLOT * 0.5;
  const cy = TEX_GUTTER + TEX_SLOT * 0.5;
  g.poly([cx, cy - 6, cx + 6, cy, cx, cy + 6, cx - 6, cy]).fill({ color: 0xffffff, alpha: 1 });

  // Slot 2: rounded white cell flash (14x14)
  const s2x = stride * 2 + TEX_GUTTER + 1;
  const s2y = TEX_GUTTER + 1;
  g.roundRect(s2x, s2y, 14, 14, 3).fill({ color: 0xffffff, alpha: 1 });

  const baseTexture = renderer.textureGenerator.generateTexture({
    target: g,
    frame: new Rectangle(0, 0, stride * 3, stride),
    resolution,
    antialias: true,
  });
  g.destroy();

  const slice = (slot: number): Texture =>
    new Texture({
      source: baseTexture.source,
      frame: new Rectangle(slot * stride + TEX_GUTTER, TEX_GUTTER, TEX_SLOT, TEX_SLOT),
    });

  const shard = slice(0);
  const spark = slice(1);
  const flash = slice(2);
  return {
    baseTexture,
    shard,
    spark,
    flash,
    destroy(): void {
      shard.destroy(false);
      spark.destroy(false);
      flash.destroy(false);
      baseTexture.destroy(true);
    },
  };
}

/**
 * 100% Zero-GC PixiJS v8 Balatro Juice FX Pool.
 * Pre-allocates 160 particle sprites, 64 cell flash sprites, 1 board flash sprite, and 16 spring Text popups.
 * Listens strictly to Domain Events on EventBus without mutating core state.
 */
export class FxPool {
  readonly container = new Container({ label: 'FxPool', eventMode: 'none' });

  private readonly flashLayer = new Container({ label: 'FxFlashLayer' });
  private readonly particleLayer = new Container({ label: 'FxParticleLayer' });
  private readonly popupLayer = new Container({ label: 'FxPopupLayer' });

  private readonly textures: FxTextureSet;
  private readonly sim: FxSimulation;
  private readonly shakeTarget: Container;
  private readonly onChromaticFlash?: (intensity: number) => void;
  private readonly unsubscribers: Unsubscribe[] = [];

  private readonly particleSprites = new Array<Sprite>(MAX_PARTICLES);
  private readonly cellFlashSprites = new Array<Sprite>(MAX_CELL_FLASHES);
  private readonly boardFlashSprite: Sprite;
  private readonly popupTexts = new Array<Text>(MAX_POPUPS);

  private layout: PortraitLayout | null = null;
  private wasShaking = false;

  constructor(options: FxPoolOptions) {
    this.shakeTarget = options.shakeTarget;
    this.onChromaticFlash = options.onChromaticFlash;
    this.textures = createFxTextures(options.renderer, options.resolution ?? options.renderer.resolution);
    this.sim = new FxSimulation({
      theme: options.theme,
      language: options.language,
      getCellValue: options.getCellValue,
    });

    this.boardFlashSprite = new Sprite(this.textures.flash);
    this.boardFlashSprite.visible = false;
    this.flashLayer.addChild(this.boardFlashSprite);

    for (let i = 0; i < MAX_CELL_FLASHES; i += 1) {
      const sp = new Sprite(this.textures.flash);
      sp.visible = false;
      this.cellFlashSprites[i] = sp;
      this.flashLayer.addChild(sp);
    }

    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      const sp = new Sprite(this.textures.shard);
      sp.anchor.set(0.5, 0.5);
      sp.visible = false;
      this.particleSprites[i] = sp;
      this.particleLayer.addChild(sp);
    }

    for (let i = 0; i < MAX_POPUPS; i += 1) {
      const txt = new Text({
        text: '',
        style: {
          fontFamily: UI_MONO_FONT,
          fontSize: 18,
          fontWeight: 'bold',
          letterSpacing: 0.8,
          padding: 4,
          fill: 0xffffff,
          stroke: { color: 0x050814, width: 4, join: 'round' },
        },
      });
      txt.anchor.set(0.5, 0.5);
      txt.visible = false;
      this.popupTexts[i] = txt;
      this.popupLayer.addChild(txt);
    }

    this.container.addChild(this.flashLayer, this.particleLayer, this.popupLayer);
    this.bindEvents(options.eventBus);
  }

  applyLayout(layout: PortraitLayout): void {
    this.layout = layout;
    this.sim.applyLayout(layout);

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

  setTheme(theme: ThemeDefinition): void { this.sim.setTheme(theme); }
  setLanguage(language: Language): void { this.sim.setLanguage(language); }
  getActiveCount(): number { return this.sim.getActiveCount(); }

  reset(): void {
    this.sim.reset();
    this.boardFlashSprite.visible = false;
    for (let i = 0; i < MAX_CELL_FLASHES; i += 1) this.cellFlashSprites[i]!.visible = false;
    for (let i = 0; i < MAX_PARTICLES; i += 1) this.particleSprites[i]!.visible = false;
    for (let i = 0; i < MAX_POPUPS; i += 1) this.popupTexts[i]!.visible = false;
    if (this.wasShaking) {
      this.shakeTarget.position.set(0, 0);
      this.wasShaking = false;
    }
  }

  update(dtSeconds: number): void {
    this.sim.update(dtSeconds);

    // Sync cell flashes (50ms white clear & landing glint)
    for (let i = 0; i < MAX_CELL_FLASHES; i += 1) {
      const sp = this.cellFlashSprites[i]!;
      if (this.sim.fActive[i] === 0) {
        if (sp.visible) sp.visible = false;
        continue;
      }
      const ratio = this.sim.fLife[i]! / this.sim.fMaxLife[i]!;
      sp.tint = this.sim.fColor[i]!;
      sp.alpha = this.sim.fPeakAlpha[i]! * ratio;
      sp.visible = true;
    }

    // Sync board flash
    if (this.sim.boardFlash.active) {
      this.boardFlashSprite.tint = this.sim.boardFlash.color;
      this.boardFlashSprite.alpha = this.sim.boardFlash.alpha;
      this.boardFlashSprite.visible = true;
    } else if (this.boardFlashSprite.visible) {
      this.boardFlashSprite.visible = false;
    }

    // Sync particles
    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      const sp = this.particleSprites[i]!;
      if (this.sim.pActive[i] === 0) {
        if (sp.visible) sp.visible = false;
        continue;
      }
      const ratio = this.sim.pLife[i]! / this.sim.pMaxLife[i]!;
      sp.texture = this.sim.pShape[i] === SHAPE_SPARK ? this.textures.spark : this.textures.shard;
      sp.position.set(this.sim.pX[i]!, this.sim.pY[i]!);
      sp.rotation = this.sim.pRot[i]!;
      sp.tint = this.sim.pColor[i]!;
      const sc = this.sim.pScale[i]! * (0.35 + 0.65 * ratio);
      sp.scale.set(sc);
      sp.alpha = Math.min(1, ratio * 1.45);
      sp.visible = true;
    }

    // Sync spring popups (dirty-check text/color updates to avoid per-frame canvas texture re-uploads)
    const maxPopupWidth = this.layout ? this.layout.stageRect.width - 28 : 340;
    for (let i = 0; i < MAX_POPUPS; i += 1) {
      const slot = this.sim.popups[i]!;
      const txt = this.popupTexts[i]!;
      if (!slot.active) {
        if (txt.visible) txt.visible = false;
        continue;
      }
      if (slot.dirty) {
        txt.text = slot.text;
        txt.style.fill = slot.color;
        slot.dirty = false;
      }
      txt.position.set(slot.x, slot.y);
      txt.scale.set(slot.scale);
      if (txt.width > maxPopupWidth && txt.width > 0) {
        txt.scale.set(slot.scale * (maxPopupWidth / txt.width));
      }
      txt.alpha = slot.alpha;
      txt.visible = true;
    }

    // Apply screen shake cleanly, resetting exact (0, 0) once settled
    const shaking = this.sim.shakeX !== 0 || this.sim.shakeY !== 0;
    if (shaking) {
      this.shakeTarget.position.set(this.sim.shakeX, this.sim.shakeY);
      this.wasShaking = true;
    } else if (this.wasShaking) {
      this.shakeTarget.position.set(0, 0);
      this.wasShaking = false;
    }
  }

  destroy(): void {
    for (let i = 0; i < this.unsubscribers.length; i += 1) this.unsubscribers[i]!();
    this.unsubscribers.length = 0;
    if (this.wasShaking) this.shakeTarget.position.set(0, 0);
    this.textures.destroy();
    this.container.destroy({ children: true });
  }

  private bindEvents(eventBus: EventBus<DomainEventMap>): void {
    const emitFlash = (amp: number): void => {
      if (amp > 0) this.onChromaticFlash?.(amp);
    };
    this.unsubscribers.push(
      eventBus.on('PIECE_PLACED', (p) => emitFlash(this.sim.onPiecePlaced(p))),
      eventBus.on('LINES_CLEARED', (p) => emitFlash(this.sim.onLinesCleared(p))),
      eventBus.on('COMBO_HIT', (p) => emitFlash(this.sim.onComboHit(p))),
      eventBus.on('CORE_BROKEN', (p) => emitFlash(this.sim.onCoreBroken(p))),
      eventBus.on('BOMB_DETONATED', (p) => emitFlash(this.sim.onBombDetonated(p))),
      eventBus.on('STAGE_CLEARED', (p) => emitFlash(this.sim.onStageCleared(p))),
    );
  }
}
