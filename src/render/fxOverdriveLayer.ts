import { Container, Graphics, Rectangle, Sprite, Texture, type RenderTexture, type Renderer } from 'pixi.js';
import type { ThemeMode } from '../themes/themeRegistry';
import {
  MAX_FLARES, MAX_LINE_BEAMS, MAX_SHOCKWAVES, type FxOverdriveSimulation,
} from './fxOverdriveModel';
import type { PortraitLayout } from './layout';

const SLOT_SIZE = 64;
const SLOT_GUTTER = 2;

interface OverdriveTextureSet {
  readonly baseTexture: RenderTexture;
  readonly beamGlow: Texture;
  readonly beamCore: Texture;
  readonly ring: Texture;
  readonly flare: Texture;
  destroy(): void;
}

function createOverdriveTextures(renderer: Renderer, resolution: number): OverdriveTextureSet {
  const stride = SLOT_SIZE + SLOT_GUTTER * 2;
  const g = new Graphics();

  // Slot 0: soft neon beam glow (horizontal)
  const b0x = SLOT_GUTTER;
  const b0y = SLOT_GUTTER;
  g.roundRect(b0x + 1, b0y + 6, SLOT_SIZE - 2, SLOT_SIZE - 12, 16).fill({ color: 0xffffff, alpha: 0.22 });
  g.roundRect(b0x + 2, b0y + 15, SLOT_SIZE - 4, SLOT_SIZE - 30, 12).fill({ color: 0xffffff, alpha: 0.52 });
  g.roundRect(b0x + 3, b0y + 23, SLOT_SIZE - 6, SLOT_SIZE - 46, 8).fill({ color: 0xffffff, alpha: 0.92 });

  // Slot 1: razor-bright white-hot beam core (horizontal)
  const b1x = stride + SLOT_GUTTER;
  const b1y = SLOT_GUTTER;
  g.roundRect(b1x + 2, b1y + 24, SLOT_SIZE - 4, SLOT_SIZE - 48, 6).fill({ color: 0xffffff, alpha: 0.55 });
  g.roundRect(b1x + 3, b1y + 28, SLOT_SIZE - 6, SLOT_SIZE - 56, 4).fill({ color: 0xffffff, alpha: 1 });

  // Slot 2: crisp concentric shockwave ring (outer sharp rim + inner soft trail)
  const rcx = stride * 2 + SLOT_GUTTER + SLOT_SIZE * 0.5;
  const rcy = SLOT_GUTTER + SLOT_SIZE * 0.5;
  g.circle(rcx, rcy, 25).stroke({ width: 7, color: 0xffffff, alpha: 0.24 });
  g.circle(rcx, rcy, 27).stroke({ width: 3.5, color: 0xffffff, alpha: 0.65 });
  g.circle(rcx, rcy, 28.5).stroke({ width: 1.8, color: 0xffffff, alpha: 1 });

  // Slot 3: cinematic 4-point star flare with glowing core orb
  const fcx = stride * 3 + SLOT_GUTTER + SLOT_SIZE * 0.5;
  const fcy = SLOT_GUTTER + SLOT_SIZE * 0.5;
  g.circle(fcx, fcy, 22).fill({ color: 0xffffff, alpha: 0.18 });
  g.circle(fcx, fcy, 12).fill({ color: 0xffffff, alpha: 0.52 });
  g.poly([fcx, fcy - 30, fcx + 4.5, fcy - 4.5, fcx + 30, fcy, fcx + 4.5, fcy + 4.5, fcx, fcy + 30, fcx - 4.5, fcy + 4.5, fcx - 30, fcy, fcx - 4.5, fcy - 4.5])
    .fill({ color: 0xffffff, alpha: 0.96 });
  g.poly([fcx - 16, fcy - 16, fcx + 2, fcy - 2, fcx + 16, fcy + 16, fcx - 2, fcy + 2])
    .fill({ color: 0xffffff, alpha: 0.55 });
  g.poly([fcx + 16, fcy - 16, fcx + 2, fcy + 2, fcx - 16, fcy + 16, fcx - 2, fcy - 2])
    .fill({ color: 0xffffff, alpha: 0.55 });
  g.circle(fcx, fcy, 6.5).fill({ color: 0xffffff, alpha: 1 });

  const baseTexture = renderer.textureGenerator.generateTexture({
    target: g,
    frame: new Rectangle(0, 0, stride * 4, stride),
    resolution,
    antialias: true,
  });
  g.destroy();

  const slice = (slot: number): Texture =>
    new Texture({
      source: baseTexture.source,
      frame: new Rectangle(slot * stride + SLOT_GUTTER, SLOT_GUTTER, SLOT_SIZE, SLOT_SIZE),
    });

  const beamGlow = slice(0);
  const beamCore = slice(1);
  const ring = slice(2);
  const flare = slice(3);

  return {
    baseTexture,
    beamGlow,
    beamCore,
    ring,
    flare,
    destroy(): void {
      beamGlow.destroy(false);
      beamCore.destroy(false);
      ring.destroy(false);
      flare.destroy(false);
      baseTexture.destroy(true);
    },
  };
}

/**
 * Zero-GC PixiJS v8 GPU layer rendering additive neon line-clear sweep beams,
 * concentric shockwave rings, and cinematic 3x3 Bomb / All Clear core flares.
 */
export class FxOverdriveLayer {
  readonly container = new Container({ label: 'FxOverdriveLayer', eventMode: 'none' });

  private readonly textures: OverdriveTextureSet;
  private readonly beamGlowSprites = new Array<Sprite>(MAX_LINE_BEAMS);
  private readonly beamCoreSprites = new Array<Sprite>(MAX_LINE_BEAMS);
  private readonly ringSprites = new Array<Sprite>(MAX_SHOCKWAVES);
  private readonly flareSprites = new Array<Sprite>(MAX_FLARES);
  private lightMode = false;

  constructor(renderer: Renderer, resolution: number) {
    this.textures = createOverdriveTextures(renderer, resolution);

    for (let i = 0; i < MAX_LINE_BEAMS; i += 1) {
      const glow = new Sprite(this.textures.beamGlow);
      glow.anchor.set(0.5, 0.5);
      glow.blendMode = 'add';
      glow.visible = false;
      this.beamGlowSprites[i] = glow;

      const core = new Sprite(this.textures.beamCore);
      core.anchor.set(0.5, 0.5);
      core.blendMode = 'add';
      core.visible = false;
      this.beamCoreSprites[i] = core;

      this.container.addChild(glow, core);
    }

    for (let i = 0; i < MAX_SHOCKWAVES; i += 1) {
      const sp = new Sprite(this.textures.ring);
      sp.anchor.set(0.5, 0.5);
      sp.blendMode = 'add';
      sp.visible = false;
      this.ringSprites[i] = sp;
      this.container.addChild(sp);
    }

    for (let i = 0; i < MAX_FLARES; i += 1) {
      const sp = new Sprite(this.textures.flare);
      sp.anchor.set(0.5, 0.5);
      sp.blendMode = 'add';
      sp.visible = false;
      this.flareSprites[i] = sp;
      this.container.addChild(sp);
    }
  }

  setThemeMode(mode: ThemeMode): void {
    this.lightMode = mode === 'light';
    const blend = this.lightMode ? 'normal' : 'add';
    for (let i = 0; i < MAX_LINE_BEAMS; i += 1) {
      this.beamGlowSprites[i]!.blendMode = blend;
      this.beamCoreSprites[i]!.blendMode = blend;
    }
    for (let i = 0; i < MAX_SHOCKWAVES; i += 1) this.ringSprites[i]!.blendMode = blend;
    for (let i = 0; i < MAX_FLARES; i += 1) this.flareSprites[i]!.blendMode = blend;
  }

  hideAll(): void {
    for (let i = 0; i < MAX_LINE_BEAMS; i += 1) {
      this.beamGlowSprites[i]!.visible = false;
      this.beamCoreSprites[i]!.visible = false;
    }
    for (let i = 0; i < MAX_SHOCKWAVES; i += 1) this.ringSprites[i]!.visible = false;
    for (let i = 0; i < MAX_FLARES; i += 1) this.flareSprites[i]!.visible = false;
  }

  sync(sim: FxOverdriveSimulation, layout: PortraitLayout | null): void {
    if (!layout) return;
    const { boardRect, cellSize } = layout;
    const boardMidX = boardRect.x + boardRect.width * 0.5;
    const boardMidY = boardRect.y + boardRect.height * 0.5;

    // 1. Sync neon line-clear sweep beams (fast longitudinal sweep + crisp vertical pinch)
    for (let i = 0; i < MAX_LINE_BEAMS; i += 1) {
      const glow = this.beamGlowSprites[i]!;
      const core = this.beamCoreSprites[i]!;
      if (sim.bActive[i] === 0) {
        if (glow.visible) { glow.visible = false; core.visible = false; }
        continue;
      }
      const remain = sim.bLife[i]! / sim.bMaxLife[i]!;
      const t = 1 - remain;
      const sweepLength = Math.min(1.06, 0.22 + t * 3.8) * (boardRect.width + cellSize * 0.45);
      const pinch = t < 0.16 ? 0.55 + (t / 0.16) * 0.45 : Math.pow(remain / 0.84, 0.72);
      const beamHeight = cellSize * 0.96 * sim.bThickness[i]! * pinch;
      const intensity = Math.min(1, sim.bThickness[i]! / 1.1);
      const isRow = sim.bIsRow[i] === 1;
      const idx = sim.bIndex[i]!;
      const cx = isRow ? boardMidX : boardRect.x + (idx + 0.5) * cellSize;
      const cy = isRow ? boardRect.y + (idx + 0.5) * cellSize : boardMidY;
      const rot = isRow ? 0 : Math.PI * 0.5;

      glow.position.set(cx, cy);
      glow.rotation = rot;
      glow.width = sweepLength;
      glow.height = beamHeight;
      glow.tint = sim.bColor[i]!;
      glow.alpha = Math.min(1, remain * 1.35) * (this.lightMode ? 0.56 + 0.34 * intensity : 0.4 + 0.42 * intensity);
      glow.visible = true;

      core.position.set(cx, cy);
      core.rotation = rot;
      core.width = sweepLength * 0.96;
      core.height = beamHeight * 0.46;
      core.tint = this.lightMode ? 0xfff8dc : 0xffffff;
      core.alpha = Math.min(1, remain * 1.45) * (this.lightMode ? 0.52 + 0.36 * intensity : 0.32 + 0.52 * intensity);
      core.visible = true;
    }

    // 2. Sync shockwave rings (cubic ease-out expansion)
    for (let i = 0; i < MAX_SHOCKWAVES; i += 1) {
      const sp = this.ringSprites[i]!;
      if (sim.rActive[i] === 0) {
        if (sp.visible) sp.visible = false;
        continue;
      }
      const remain = sim.rLife[i]! / sim.rMaxLife[i]!;
      const t = 1 - remain;
      const easeOut = 1 - (1 - t) * (1 - t) * (1 - t);
      const radius = sim.rStartRadius[i]! + (sim.rEndRadius[i]! - sim.rStartRadius[i]!) * easeOut;
      const diameter = radius * 2;
      sp.position.set(sim.rX[i]!, sim.rY[i]!);
      sp.width = diameter;
      sp.height = diameter;
      sp.tint = sim.rColor[i]!;
      sp.alpha = sim.rPeakAlpha[i]! * remain * remain;
      sp.visible = true;
    }

    // 3. Sync cinematic bomb/all-clear flares
    for (let i = 0; i < MAX_FLARES; i += 1) {
      const sp = this.flareSprites[i]!;
      if (sim.flActive[i] === 0) {
        if (sp.visible) sp.visible = false;
        continue;
      }
      const remain = sim.flLife[i]! / sim.flMaxLife[i]!;
      const t = 1 - remain;
      const scaleCurve = t < 0.2 ? 0.25 + (t / 0.2) * 0.9 : 1.15 * remain + 0.15;
      const size = sim.flMaxRadius[i]! * 2 * scaleCurve;
      sp.position.set(sim.flX[i]!, sim.flY[i]!);
      sp.width = size;
      sp.height = size;
      sp.rotation = t * 0.65;
      sp.tint = sim.flColor[i]!;
      sp.alpha = Math.min(1, remain * 1.7);
      sp.visible = true;
    }
  }

  destroy(): void {
    this.textures.destroy();
    this.container.destroy({ children: true });
  }
}
