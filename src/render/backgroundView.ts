import { Container, Graphics, Sprite, type Renderer } from 'pixi.js';
import type { ThemeDefinition } from '../themes/themeRegistry';
import { createAmbientTextures, drawThemeBackdrop, type AmbientTextureSet } from './backgroundArt';
import type { PortraitLayout, Rect } from './layout';

const PARTICLE_COUNT = 32;
const TRANSITION_FLASH_SECONDS = 0.28;
const SHOOTING_STAR_COUNT = 3;

/**
 * Zero-GC PixiJS v8 animated retro CRT background.
 * Redraws static scenic art ONLY on theme change or resize; per-frame `update(dt)` mutates
 * 32 pre-allocated Sprites + typed numeric buffers with zero heap allocations.
 */
export class BackgroundView {
  readonly container = new Container({ label: 'BackgroundView', eventMode: 'none' });

  private readonly clippedLayer = new Container({ label: 'BackgroundClippedLayer' });
  private readonly stageMask = new Graphics();
  private readonly backdropGraphics = new Graphics();
  private readonly breathGlow = new Graphics();
  private readonly ambientLayer = new Container({ label: 'BackgroundAmbientLayer' });
  private readonly transitionVeil = new Graphics();
  private readonly cabinetFrame = new Graphics();

  private readonly textures: AmbientTextureSet;
  private readonly sprites = new Array<Sprite>(PARTICLE_COUNT);

  // Parallel Float32Arrays for 100% Zero-GC per-frame animation
  private readonly px = new Float32Array(PARTICLE_COUNT);
  private readonly py = new Float32Array(PARTICLE_COUNT);
  private readonly vx = new Float32Array(PARTICLE_COUNT);
  private readonly vy = new Float32Array(PARTICLE_COUNT);
  private readonly baseScale = new Float32Array(PARTICLE_COUNT);
  private readonly phase = new Float32Array(PARTICLE_COUNT);
  private readonly speed = new Float32Array(PARTICLE_COUNT);
  private readonly baseAlpha = new Float32Array(PARTICLE_COUNT);
  private readonly swayAmp = new Float32Array(PARTICLE_COUNT);

  private theme: ThemeDefinition;
  private stageRect: Rect | null = null;
  private elapsedSeconds = 0;
  private transitionTimer = 0;

  constructor(renderer: Renderer, initialTheme: ThemeDefinition, resolution?: number) {
    this.theme = initialTheme;
    this.textures = createAmbientTextures(renderer, resolution ?? renderer.resolution);

    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      const sprite = new Sprite(this.textures.dot);
      sprite.anchor.set(0.5, 0.5);
      sprite.visible = false;
      this.sprites[i] = sprite;
      this.ambientLayer.addChild(sprite);
    }

    this.transitionVeil.visible = false;
    this.clippedLayer.mask = this.stageMask;
    this.clippedLayer.addChild(this.backdropGraphics, this.breathGlow, this.ambientLayer, this.transitionVeil);
    this.container.addChild(this.stageMask, this.clippedLayer, this.cabinetFrame);
  }

  applyLayout(layout: PortraitLayout): void {
    this.stageRect = layout.stageRect;
    this.redrawStageGeometry(layout.stageRect);
    this.reseedParticles(layout.stageRect);
  }

  setTheme(theme: ThemeDefinition, animateTransition = true): void {
    const changed = this.theme.id !== theme.id || this.theme.mode !== theme.mode;
    this.theme = theme;
    if (this.stageRect) {
      this.redrawStageGeometry(this.stageRect);
      this.reseedParticles(this.stageRect);
      if (animateTransition && changed) {
        this.transitionTimer = TRANSITION_FLASH_SECONDS;
        this.transitionVeil.visible = true;
        this.transitionVeil.alpha = theme.mode === 'light' ? 0.16 : 0.24;
      }
    }
  }

  update(dtSeconds: number): void {
    if (!this.stageRect) return;
    this.elapsedSeconds += dtSeconds;

    // Gentle atmospheric breath on glow halo
    this.breathGlow.alpha = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(this.elapsedSeconds * 1.35));

    // Smooth non-allocating phosphor fade on theme transition
    if (this.transitionTimer > 0) {
      this.transitionTimer = Math.max(0, this.transitionTimer - dtSeconds);
      const ratio = this.transitionTimer / TRANSITION_FLASH_SECONDS;
      this.transitionVeil.alpha = ratio * ratio * 0.24;
      if (this.transitionTimer <= 0) this.transitionVeil.visible = false;
    }

    const { x: minX, y: minY, width, height } = this.stageRect;
    const maxX = minX + width;
    const maxY = minY + height;
    const pad = 18;
    const motion = this.theme.background.motion;

    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      let x = this.px[i]! + this.vx[i]! * dtSeconds;
      let y = this.py[i]! + this.vy[i]! * dtSeconds;

      const isMeteor = motion === 'shooting_stars' && i < SHOOTING_STAR_COUNT;
      if (isMeteor) {
        if (x > maxX + 90 || y > minY + height * 0.65) {
          x = minX - 40 - ((i * 57) % 90);
          y = minY + 24 + ((i * 41 + Math.floor(this.elapsedSeconds * 19)) % Math.max(40, Math.floor(height * 0.34)));
        }
      } else {
        if (x < minX - pad) x = maxX + pad;
        else if (x > maxX + pad) x = minX - pad;
        if (y < minY - pad) y = maxY + pad;
        else if (y > maxY + pad) y = minY - pad;
      }

      this.px[i] = x;
      this.py[i] = y;

      const sway = this.swayAmp[i]!;
      const drawX = sway > 0 ? x + Math.sin(this.elapsedSeconds * this.speed[i]! + this.phase[i]!) * sway : x;
      const sprite = this.sprites[i]!;
      sprite.position.set(drawX, y);

      if (isMeteor) {
        sprite.alpha = this.baseAlpha[i]!;
      } else {
        const twinkle = 0.5 + 0.5 * Math.sin(this.elapsedSeconds * this.speed[i]! + this.phase[i]!);
        sprite.alpha = this.baseAlpha[i]! * (0.42 + 0.58 * twinkle);
      }
    }
  }

  destroy(): void {
    this.textures.destroy();
    this.container.destroy({ children: true });
  }

  private redrawStageGeometry(rect: Rect): void {
    const { ui, background: bg } = this.theme;
    const light = this.theme.mode === 'light';
    this.stageMask.clear().roundRect(rect.x + 1, rect.y + 1, rect.width - 2, rect.height - 2, 16).fill({ color: 0xffffff });
    drawThemeBackdrop(this.backdropGraphics, rect, this.theme);

    this.breathGlow.clear()
      .ellipse(rect.x + rect.width * 0.5, rect.y + rect.height * 0.28, rect.width * 0.48, rect.height * 0.16)
      .fill({ color: bg.primaryGlow, alpha: light ? 0.06 : 0.08 })
      .ellipse(rect.x + rect.width * 0.5, rect.y + rect.height * 0.84, rect.width * 0.52, rect.height * 0.14)
      .fill({ color: bg.secondaryGlow, alpha: light ? 0.05 : 0.07 });

    this.transitionVeil.clear()
      .rect(rect.x, rect.y, rect.width, rect.height)
      .fill({ color: light ? ui.hudPanelBg : bg.primaryGlow, alpha: 1 });

    this.cabinetFrame.clear()
      .roundRect(rect.x + 1, rect.y + 1, rect.width - 2, rect.height - 2, 16)
      .stroke({ width: 1.5, color: ui.cabinetBorder, alpha: light ? 0.5 : 0.34 });
  }

  private reseedParticles(rect: Rect): void {
    const { background: bg } = this.theme;
    const motion = bg.motion;
    let seed = (this.theme.id.charCodeAt(0) * 7919 + this.theme.id.charCodeAt(5) * 104729) >>> 0;
    const nextUnit = (): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0x100000000;
    };

    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      const sprite = this.sprites[i]!;
      const u1 = nextUnit();
      const u2 = nextUnit();
      const u3 = nextUnit();
      const tint = i % 3 === 0 ? bg.particleSecondary : bg.particlePrimary;

      this.px[i] = rect.x + u1 * rect.width;
      this.py[i] = rect.y + u2 * rect.height;
      this.phase[i] = u3 * Math.PI * 2;
      this.swayAmp[i] = 0;
      sprite.tint = tint;
      sprite.rotation = 0;
      sprite.visible = true;

      if (motion === 'stars') {
        sprite.texture = this.textures.dot;
        this.vx[i] = (u3 - 0.5) * 4;
        this.vy[i] = -(4 + u3 * 9);
        this.baseScale[i] = 0.22 + u3 * 0.34;
        this.speed[i] = 1.4 + u3 * 2.4;
        this.baseAlpha[i] = 0.32 + u3 * 0.56;
      } else if (motion === 'dunes') {
        sprite.texture = i % 4 === 0 ? this.textures.streak : this.textures.dot;
        this.vx[i] = 12 + u3 * 24;
        this.vy[i] = -(1.5 + u3 * 4);
        this.baseScale[i] = i % 4 === 0 ? 0.35 + u3 * 0.25 : 0.2 + u3 * 0.25;
        this.speed[i] = 1.1 + u3 * 1.8;
        this.baseAlpha[i] = 0.22 + u3 * 0.38;
        this.swayAmp[i] = 2 + u3 * 3;
      } else if (motion === 'bubbles') {
        sprite.texture = i % 3 === 0 ? this.textures.dot : this.textures.ring;
        this.vx[i] = 0;
        this.vy[i] = -(10 + u3 * 18);
        this.baseScale[i] = 0.24 + u3 * 0.44;
        this.speed[i] = 1.2 + u3 * 1.9;
        this.baseAlpha[i] = 0.24 + u3 * 0.42;
        this.swayAmp[i] = 5 + u3 * 9;
      } else if (motion === 'shooting_stars') {
        if (i < SHOOTING_STAR_COUNT) {
          sprite.texture = this.textures.streak;
          this.px[i] = rect.x - i * 85;
          this.py[i] = rect.y + rect.height * (0.08 + i * 0.12);
          this.vx[i] = 110 + i * 32;
          this.vy[i] = 44 + i * 14;
          this.baseScale[i] = 0.85 + u3 * 0.4;
          this.speed[i] = 1;
          this.baseAlpha[i] = 0.62;
          sprite.rotation = Math.atan2(this.vy[i]!, this.vx[i]!);
        } else {
          sprite.texture = this.textures.dot;
          this.vx[i] = -2 - u3 * 3;
          this.vy[i] = 1 + u3 * 2;
          this.baseScale[i] = 0.18 + u3 * 0.32;
          this.speed[i] = 1.6 + u3 * 2.8;
          this.baseAlpha[i] = 0.3 + u3 * 0.56;
        }
      } else {
        // planet_spores
        sprite.texture = i % 5 === 0 ? this.textures.ring : this.textures.dot;
        this.vx[i] = (u3 - 0.5) * 10;
        this.vy[i] = -(6 + u3 * 11);
        this.baseScale[i] = 0.24 + u3 * 0.4;
        this.speed[i] = 1.5 + u3 * 2.2;
        this.baseAlpha[i] = 0.28 + u3 * 0.48;
        this.swayAmp[i] = 4 + u3 * 7;
      }

      sprite.scale.set(this.baseScale[i]!);
      sprite.position.set(this.px[i]!, this.py[i]!);
      sprite.alpha = this.baseAlpha[i]!;
    }
  }
}
