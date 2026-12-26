import { Graphics, Rectangle, Texture, type RenderTexture, type Renderer } from 'pixi.js';
import type { ThemeDefinition } from '../themes/themeRegistry';
import type { Rect } from './layout';

export interface AmbientTextureSet {
  readonly baseTexture: RenderTexture;
  readonly dot: Texture;
  readonly ring: Texture;
  readonly streak: Texture;
  destroy(): void;
}

const SLOT_SIZE = 32;
const GUTTER = 2;

function lerpColor(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

function drawSkyBands(g: Graphics, rect: Rect, top: number, mid: number, bottom: number, bands = 16): void {
  const bandH = Math.ceil(rect.height / bands) + 1;
  for (let i = 0; i < bands; i += 1) {
    const t = i / (bands - 1);
    const color = t < 0.55 ? lerpColor(top, mid, t / 0.55) : lerpColor(mid, bottom, (t - 0.55) / 0.45);
    g.rect(rect.x, rect.y + Math.floor((i * rect.height) / bands), rect.width, bandH).fill({ color, alpha: 1 });
  }
}

function drawNebulaScene(g: Graphics, rect: Rect, theme: ThemeDefinition): void {
  const { background: bg } = theme;
  const light = theme.mode === 'light';
  const cx1 = rect.x + rect.width * 0.24;
  const cy1 = rect.y + rect.height * 0.26;
  const cx2 = rect.x + rect.width * 0.78;
  const cy2 = rect.y + rect.height * 0.64;

  g.ellipse(cx1, cy1, rect.width * 0.44, rect.height * 0.16).fill({ color: bg.primaryGlow, alpha: light ? 0.13 : 0.08 });
  g.ellipse(cx1 + 14, cy1 - 8, rect.width * 0.24, rect.height * 0.09).fill({ color: bg.primaryGlow, alpha: light ? 0.12 : 0.09 });
  g.ellipse(cx2, cy2, rect.width * 0.46, rect.height * 0.18).fill({ color: bg.secondaryGlow, alpha: light ? 0.12 : 0.09 });
  g.ellipse(cx2 - 16, cy2 + 10, rect.width * 0.24, rect.height * 0.09).fill({ color: bg.secondaryGlow, alpha: light ? 0.1 : 0.08 });

  // Diagonal cosmic dust band
  g.poly([
    rect.x, rect.y + rect.height * 0.72,
    rect.x + rect.width, rect.y + rect.height * 0.34,
    rect.x + rect.width, rect.y + rect.height * 0.46,
    rect.x, rect.y + rect.height * 0.84,
  ]).fill({ color: bg.horizonColor, alpha: light ? 0.42 : 0.28 });
}

function drawRetroSunScene(g: Graphics, rect: Rect, theme: ThemeDefinition): void {
  const { background: bg } = theme;
  const sunX = rect.x + rect.width * 0.5;
  const sunY = rect.y + rect.height * 0.33;
  const sunR = Math.min(rect.width * 0.27, 94);

  g.circle(sunX, sunY, sunR * 1.48).fill({ color: bg.primaryGlow, alpha: 0.14 });
  g.circle(sunX, sunY, sunR * 1.18).fill({ color: bg.secondaryGlow, alpha: 0.16 });
  g.circle(sunX, sunY, sunR).fill({ color: bg.secondaryGlow, alpha: 0.85 });
  g.circle(sunX, sunY + sunR * 0.14, sunR * 0.92).fill({ color: bg.primaryGlow, alpha: 0.52 });

  // Classic 80s horizontal cutout stripes across the lower half of the sun
  for (let i = 0; i < 6; i += 1) {
    const sy = sunY + sunR * (0.14 + i * 0.145);
    const sh = Math.max(2, Math.round(2 + i * 1.35));
    g.rect(sunX - sunR - 2, sy, sunR * 2 + 4, sh).fill({ color: bg.skyMid, alpha: 0.96 });
  }

  // Three layered sunset desert dunes
  const baseY = rect.y + rect.height;
  const dune1Y = rect.y + rect.height * 0.72;
  const dune2Y = rect.y + rect.height * 0.8;
  const dune3Y = rect.y + rect.height * 0.88;

  g.moveTo(rect.x, baseY).lineTo(rect.x, dune1Y + 18)
    .quadraticCurveTo(rect.x + rect.width * 0.28, dune1Y - 26, rect.x + rect.width * 0.62, dune1Y + 8)
    .quadraticCurveTo(rect.x + rect.width * 0.84, dune1Y + 26, rect.x + rect.width, dune1Y - 4)
    .lineTo(rect.x + rect.width, baseY).closePath()
    .fill({ color: lerpColor(bg.horizonColor, bg.primaryGlow, 0.22), alpha: 0.82 });

  g.moveTo(rect.x, baseY).lineTo(rect.x, dune2Y - 6)
    .quadraticCurveTo(rect.x + rect.width * 0.42, dune2Y + 26, rect.x + rect.width * 0.76, dune2Y - 18)
    .quadraticCurveTo(rect.x + rect.width * 0.9, dune2Y - 28, rect.x + rect.width, dune2Y - 12)
    .lineTo(rect.x + rect.width, baseY).closePath()
    .fill({ color: bg.horizonColor, alpha: 0.92 })
    .stroke({ width: 1.5, color: bg.secondaryGlow, alpha: 0.3 });

  g.moveTo(rect.x, baseY).lineTo(rect.x, dune3Y + 4)
    .quadraticCurveTo(rect.x + rect.width * 0.36, dune3Y - 22, rect.x + rect.width, dune3Y + 14)
    .lineTo(rect.x + rect.width, baseY).closePath()
    .fill({ color: bg.skyBottom, alpha: 0.96 });
}

function drawAbyssRaysScene(g: Graphics, rect: Rect, theme: ThemeDefinition): void {
  const { background: bg } = theme;
  const light = theme.mode === 'light';
  const rayMul = light ? 1.45 : 1;
  const rays = [
    { topX: 0.14, topW: 0.12, botX: 0.02, botW: 0.26, alpha: 0.09 },
    { topX: 0.42, topW: 0.15, botX: 0.28, botW: 0.3, alpha: 0.11 },
    { topX: 0.72, topW: 0.12, botX: 0.62, botW: 0.28, alpha: 0.08 },
  ];
  for (let i = 0; i < rays.length; i += 1) {
    const r = rays[i]!;
    g.poly([
      rect.x + rect.width * r.topX, rect.y,
      rect.x + rect.width * (r.topX + r.topW), rect.y,
      rect.x + rect.width * (r.botX + r.botW), rect.y + rect.height * 0.78,
      rect.x + rect.width * r.botX, rect.y + rect.height * 0.78,
    ]).fill({ color: i === 1 ? bg.primaryGlow : bg.secondaryGlow, alpha: r.alpha * rayMul });
  }

  // Abyssal reef ridge silhouettes
  const baseY = rect.y + rect.height;
  const floorY = rect.y + rect.height * 0.84;
  g.moveTo(rect.x, baseY).lineTo(rect.x, floorY + 8)
    .quadraticCurveTo(rect.x + rect.width * 0.2, floorY - 22, rect.x + rect.width * 0.44, floorY + 10)
    .quadraticCurveTo(rect.x + rect.width * 0.75, floorY + 28, rect.x + rect.width, floorY - 12)
    .lineTo(rect.x + rect.width, baseY).closePath()
    .fill({ color: bg.horizonColor, alpha: light ? 0.64 : 0.72 })
    .stroke({ width: 1.5, color: bg.primaryGlow, alpha: light ? 0.36 : 0.22 });
}

function drawCrescentMoonScene(g: Graphics, rect: Rect, theme: ThemeDefinition): void {
  const { background: bg } = theme;
  const light = theme.mode === 'light';
  const mx = rect.x + rect.width * 0.76;
  const my = rect.y + rect.height * 0.2;
  const mr = Math.min(rect.width * 0.11, 36);

  g.circle(mx, my, mr * 2.1).fill({ color: bg.primaryGlow, alpha: light ? 0.14 : 0.08 });
  g.circle(mx, my, mr * 1.45).fill({ color: bg.primaryGlow, alpha: light ? 0.22 : 0.14 });
  g.circle(mx, my, mr).fill({ color: bg.primaryGlow, alpha: 0.94 });
  g.circle(mx - mr * 0.36, my - mr * 0.14, mr * 0.86).fill({ color: lerpColor(bg.skyTop, bg.skyMid, 0.35), alpha: 1 });

  // Delicate constellation segments
  const pts = [
    [0.14, 0.16], [0.26, 0.21], [0.38, 0.17], [0.47, 0.24],
    [0.18, 0.66], [0.31, 0.62], [0.44, 0.68],
  ] as const;
  g.moveTo(rect.x + rect.width * pts[0][0], rect.y + rect.height * pts[0][1])
    .lineTo(rect.x + rect.width * pts[1][0], rect.y + rect.height * pts[1][1])
    .lineTo(rect.x + rect.width * pts[2][0], rect.y + rect.height * pts[2][1])
    .lineTo(rect.x + rect.width * pts[3][0], rect.y + rect.height * pts[3][1])
    .moveTo(rect.x + rect.width * pts[4][0], rect.y + rect.height * pts[4][1])
    .lineTo(rect.x + rect.width * pts[5][0], rect.y + rect.height * pts[5][1])
    .lineTo(rect.x + rect.width * pts[6][0], rect.y + rect.height * pts[6][1])
    .stroke({ width: light ? 1.3 : 1, color: bg.secondaryGlow, alpha: light ? 0.38 : 0.22 });

  // Midnight mountain horizon
  const baseY = rect.y + rect.height;
  const hy = rect.y + rect.height * 0.85;
  g.poly([
    rect.x, baseY, rect.x, hy + 12,
    rect.x + rect.width * 0.18, hy - 20,
    rect.x + rect.width * 0.36, hy + 6,
    rect.x + rect.width * 0.58, hy - 26,
    rect.x + rect.width * 0.82, hy + 2,
    rect.x + rect.width, hy - 14,
    rect.x + rect.width, baseY,
  ]).fill({ color: bg.horizonColor, alpha: 0.82 });
}

function drawRingedPlanetScene(g: Graphics, rect: Rect, theme: ThemeDefinition): void {
  const { background: bg } = theme;
  const light = theme.mode === 'light';
  const px = rect.x + rect.width * 0.68;
  const py = rect.y + rect.height * 0.24;
  const pr = Math.min(rect.width * 0.16, 54);

  // Back ring aura + planet body + shadow + front ring band
  g.circle(px, py, pr * 1.65).fill({ color: bg.primaryGlow, alpha: light ? 0.12 : 0.08 });
  g.ellipse(px, py, pr * 1.95, pr * 0.42).stroke({ width: 4, color: bg.secondaryGlow, alpha: light ? 0.48 : 0.35 });
  g.circle(px, py, pr).fill({ color: bg.horizonColor, alpha: 0.96 }).stroke({ width: 2, color: bg.primaryGlow, alpha: light ? 0.78 : 0.65 });
  g.circle(px + pr * 0.26, py + pr * 0.18, pr * 0.84).fill({ color: light ? 0x563f78 : bg.skyTop, alpha: light ? 0.28 : 0.55 });
  g.ellipse(px, py + pr * 0.06, pr * 1.85, pr * 0.32).stroke({ width: 2.2, color: bg.primaryGlow, alpha: light ? 0.78 : 0.62 });
  g.circle(px - pr * 1.45, py - pr * 0.65, Math.max(5, pr * 0.18)).fill({ color: bg.secondaryGlow, alpha: 0.82 });

  // 80s Sci-Fi perspective horizon grid at bottom
  const horizonY = rect.y + rect.height * 0.76;
  const bottomY = rect.y + rect.height;
  g.rect(rect.x, horizonY, rect.width, bottomY - horizonY).fill({ color: bg.skyBottom, alpha: 0.78 });
  g.moveTo(rect.x, horizonY).lineTo(rect.x + rect.width, horizonY).stroke({ width: 1.5, color: bg.primaryGlow, alpha: light ? 0.58 : 0.45 });

  for (let i = 1; i <= 5; i += 1) {
    const t = (i / 5) * (i / 5);
    const y = horizonY + t * (bottomY - horizonY);
    g.moveTo(rect.x, y).lineTo(rect.x + rect.width, y).stroke({ width: 1, color: bg.primaryGlow, alpha: (light ? 0.26 : 0.16) + t * 0.16 });
  }
  const vanishX = rect.x + rect.width * 0.5;
  for (let i = -4; i <= 4; i += 1) {
    const topX = vanishX + i * (rect.width * 0.08);
    const botX = vanishX + i * (rect.width * 0.24);
    g.moveTo(topX, horizonY).lineTo(botX, bottomY).stroke({ width: 1, color: bg.secondaryGlow, alpha: light ? 0.28 : 0.18 });
  }
}

export function drawThemeBackdrop(g: Graphics, rect: Rect, theme: ThemeDefinition): void {
  g.clear();
  const { background: bg } = theme;
  drawSkyBands(g, rect, bg.skyTop, bg.skyMid, bg.skyBottom);

  if (bg.scene === 'nebula') drawNebulaScene(g, rect, theme);
  else if (bg.scene === 'retro_sun') drawRetroSunScene(g, rect, theme);
  else if (bg.scene === 'abyss_rays') drawAbyssRaysScene(g, rect, theme);
  else if (bg.scene === 'crescent_moon') drawCrescentMoonScene(g, rect, theme);
  else drawRingedPlanetScene(g, rect, theme);
}

/** Generates 1 tiny shared RenderTexture atlas (dot, bubble ring, shooting streak) for Zero-GC ambient sprites. */
export function createAmbientTextures(renderer: Renderer, resolution: number): AmbientTextureSet {
  const stride = SLOT_SIZE + GUTTER * 2;
  const g = new Graphics();
  const x0 = GUTTER;
  const x1 = stride + GUTTER;
  const x2 = stride * 2 + GUTTER;
  const cy = GUTTER + SLOT_SIZE / 2;

  // Slot 0: glowing star / spore dot
  g.circle(x0 + SLOT_SIZE / 2, cy, 11).fill({ color: 0xffffff, alpha: 0.22 });
  g.circle(x0 + SLOT_SIZE / 2, cy, 5.5).fill({ color: 0xffffff, alpha: 0.95 });

  // Slot 1: hollow underwater bubble ring
  g.circle(x1 + SLOT_SIZE / 2, cy, 11).fill({ color: 0xffffff, alpha: 0.1 }).stroke({ width: 2.2, color: 0xffffff, alpha: 0.85 });
  g.circle(x1 + SLOT_SIZE / 2 - 4, cy - 4, 2.6).fill({ color: 0xffffff, alpha: 0.92 });

  // Slot 2: sleek horizontal shooting-star streak (rotated via sprite.rotation)
  g.roundRect(x2 + 2, cy - 2, SLOT_SIZE - 4, 4, 2).fill({ color: 0xffffff, alpha: 0.72 });
  g.circle(x2 + SLOT_SIZE - 5, cy, 3.5).fill({ color: 0xffffff, alpha: 1 });

  const baseTexture = renderer.textureGenerator.generateTexture({
    target: g,
    frame: new Rectangle(0, 0, stride * 3, stride),
    resolution,
    antialias: true,
  });
  g.destroy();

  const slice = (index: number): Texture =>
    new Texture({
      source: baseTexture.source,
      frame: new Rectangle(index * stride + GUTTER, GUTTER, SLOT_SIZE, SLOT_SIZE),
    });

  const dot = slice(0);
  const ring = slice(1);
  const streak = slice(2);

  return {
    baseTexture,
    dot,
    ring,
    streak,
    destroy(): void {
      dot.destroy(false);
      ring.destroy(false);
      streak.destroy(false);
      baseTexture.destroy(true);
    },
  };
}
