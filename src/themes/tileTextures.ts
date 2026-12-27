import { Graphics, Rectangle, Texture, type RenderTexture, type Renderer } from 'pixi.js';
import { CELL_CORE, CELL_EMPTY, CELL_GOLD, TILE_COLORS, type CellValue, type ThemeId, type TileColorId } from '../shared/types';
import {
  DEFAULT_THEME_ID, DEFAULT_THEME_MODE, THEME_IDS, getThemeDefinition,
  type ThemeMode, type TilePalette, type TileSwatch, type TileTextureStyle,
} from './themeRegistry';

export type { TilePalette, TileSwatch, TileTextureStyle };

export interface TileTextureAtlas {
  readonly palette: TilePalette; readonly baseTexture: RenderTexture; readonly tileSize: number;
  readonly empty: Texture; readonly colors: Readonly<Record<TileColorId, Texture>>;
  readonly core: Texture; readonly gold: Texture; readonly highlight: Texture;
  getCellTexture(value: CellValue): Texture; destroy(): void;
}

export interface TileAtlasOptions {
  readonly tileSize?: number; readonly resolution?: number; readonly themeId?: ThemeId;
  readonly themeMode?: ThemeMode; readonly palette?: TilePalette;
}
export interface TileAtlasLike { destroy(): void; }

const DEFAULT_TILE_SIZE = 64;
const ATLAS_GUTTER = 2;
const ATLAS_SLOT_COUNT = 10; // empty + 6 colors + core + gold + highlight

export const DEFAULT_DEEP_SPACE_PALETTE: TilePalette = getThemeDefinition(DEFAULT_THEME_ID).palette;

function drawEmptyCell(g: Graphics, x: number, y: number, size: number, swatch: TileSwatch, isLight: boolean): void {
  const inset = Math.max(2, Math.round(size * 0.05));
  const inner = size - inset * 2;
  const radius = Math.max(4, Math.round(size * 0.14));

  if (isLight) {
    g.roundRect(x + inset, y + inset, inner, inner, radius)
      .fill({ color: swatch.base, alpha: 0.74 })
      .stroke({ width: 2, color: swatch.dark, alpha: 0.86 });
    const wellPad = inset + Math.max(3, Math.round(size * 0.07));
    const wellSize = size - wellPad * 2;
    g.roundRect(x + wellPad, y + wellPad, wellSize, wellSize, Math.max(2, radius - 3))
      .fill({ color: swatch.core, alpha: 0.44 })
      .stroke({ width: 1, color: swatch.light, alpha: 0.62 });
    return;
  }

  g.roundRect(x + inset, y + inset, inner, inner, radius)
    .fill({ color: swatch.base, alpha: 0.68 })
    .stroke({ width: 2, color: swatch.dark, alpha: 0.92 });

  const wellPad = inset + Math.max(3, Math.round(size * 0.07));
  const wellSize = size - wellPad * 2;
  g.roundRect(x + wellPad, y + wellPad, wellSize, wellSize, Math.max(2, radius - 3))
    .fill({ color: swatch.core, alpha: 0.25 })
    .stroke({ width: 1, color: swatch.light, alpha: 0.22 });
}

function drawStyleMotif(
  g: Graphics,
  style: TileTextureStyle,
  rx: number,
  ry: number,
  box: number,
  bevel: number,
  innerSize: number,
  radius: number,
  swatch: TileSwatch,
): void {
  const ix = rx + bevel;
  const iy = ry + bevel;
  const cx = rx + box / 2;
  const cy = ry + box / 2;

  if (style === 'crystal') {
    g.roundRect(ix, iy, innerSize, innerSize, Math.max(2, radius - 4)).fill({ color: swatch.core, alpha: 0.62 });
    const glint = Math.max(3, Math.round(box * 0.1));
    g.rect(ix + 2, iy + 2, glint * 1.6, glint * 0.75).fill({ color: 0xffffff, alpha: 0.74 });
    return;
  }

  if (style === 'carved_stone') {
    g.roundRect(ix, iy, innerSize, innerSize, 2)
      .fill({ color: swatch.core, alpha: 0.42 })
      .stroke({ width: 2, color: swatch.dark, alpha: 0.82 });
    const step = Math.max(5, Math.round(innerSize * 0.22));
    g.rect(ix + step, iy + step, innerSize - step * 2, innerSize - step * 2)
      .stroke({ width: 1.5, color: swatch.light, alpha: 0.55 });
    g.moveTo(rx + 4, cy).lineTo(ix + 2, cy)
      .moveTo(rx + box - 4, cy).lineTo(ix + innerSize - 2, cy)
      .stroke({ width: 2, color: swatch.dark, alpha: 0.72 });
    return;
  }

  if (style === 'coral_jade') {
    const softR = Math.max(4, Math.round(innerSize * 0.26));
    g.roundRect(ix, iy, innerSize, innerSize, softR)
      .fill({ color: swatch.core, alpha: 0.52 })
      .stroke({ width: 1.5, color: swatch.light, alpha: 0.48 });
    g.ellipse(ix + innerSize * 0.34, iy + innerSize * 0.28, innerSize * 0.22, innerSize * 0.11)
      .fill({ color: 0xffffff, alpha: 0.62 });
    g.circle(ix + innerSize * 0.72, iy + innerSize * 0.72, Math.max(2, innerSize * 0.08))
      .fill({ color: swatch.light, alpha: 0.45 });
    return;
  }

  if (style === 'astral_brass') {
    g.roundRect(ix, iy, innerSize, innerSize, Math.max(2, radius - 4))
      .fill({ color: swatch.dark, alpha: 0.34 })
      .stroke({ width: 1.5, color: 0xffe28a, alpha: 0.72 });
    const pin = Math.max(2, Math.round(box * 0.04));
    const pOff = bevel * 0.55;
    g.circle(rx + pOff, ry + pOff, pin)
      .circle(rx + box - pOff, ry + pOff, pin)
      .circle(rx + pOff, ry + box - pOff, pin)
      .circle(rx + box - pOff, ry + box - pOff, pin)
      .fill({ color: 0xffe28a, alpha: 0.85 });
    const arm = innerSize * 0.26;
    g.moveTo(cx - arm, cy).lineTo(cx + arm, cy)
      .moveTo(cx, cy - arm).lineTo(cx, cy + arm)
      .stroke({ width: 1.5, color: swatch.light, alpha: 0.75 });
    return;
  }

  // plasma_circuit
  g.roundRect(ix, iy, innerSize, innerSize, 3)
    .fill({ color: swatch.border, alpha: 0.52 })
    .stroke({ width: 1.5, color: swatch.light, alpha: 0.55 });
  g.moveTo(ix + 2, cy - innerSize * 0.2).lineTo(cx - 4, cy - innerSize * 0.2).lineTo(cx, cy)
    .moveTo(ix + innerSize - 2, cy + innerSize * 0.2).lineTo(cx + 4, cy + innerSize * 0.2).lineTo(cx, cy)
    .stroke({ width: 2, color: swatch.light, alpha: 0.85 });
  const node = Math.max(5, Math.round(innerSize * 0.24));
  g.roundRect(cx - node / 2, cy - node / 2, node, node, 2)
    .fill({ color: swatch.core, alpha: 0.95 })
    .stroke({ width: 1.2, color: 0xffffff, alpha: 0.8 });
}

function drawStyledTile(
  g: Graphics, x: number, y: number, size: number, swatch: TileSwatch,
  style: TileTextureStyle, variant: 'normal' | 'core' | 'gold', isLight: boolean,
): void {
  const pad = Math.max(2, Math.round(size * 0.04));
  const box = size - pad * 2;
  const rx = x + pad;
  const ry = y + pad;
  const radius = style === 'coral_jade' ? Math.max(6, Math.round(size * 0.22)) : Math.max(4, Math.round(size * 0.14));
  const bevel = Math.max(4, Math.round(size * 0.11));
  const innerSize = box - bevel * 2;

  g.roundRect(rx, ry, box, box, radius)
    .fill({ color: swatch.base, alpha: 1 })
    .stroke({ width: 2, color: swatch.border, alpha: isLight ? 0.98 : 0.95 });

  g.poly([
    rx + 2, ry + 2, rx + box - 2, ry + 2, rx + box - bevel, ry + bevel,
    rx + bevel, ry + bevel, rx + bevel, ry + box - bevel, rx + 2, ry + box - 2,
  ]).fill({ color: swatch.light, alpha: isLight ? 0.56 : 0.46 });

  g.poly([
    rx + box - 2, ry + 2, rx + box - 2, ry + box - 2, rx + 2, ry + box - 2,
    rx + bevel, ry + box - bevel, rx + box - bevel, ry + box - bevel, rx + box - bevel, ry + bevel,
  ]).fill({ color: swatch.dark, alpha: isLight ? 0.5 : 0.54 });

  drawStyleMotif(g, variant === 'normal' ? style : 'crystal', rx, ry, box, bevel, innerSize, radius, swatch);

  if (variant === 'core') {
    const cx = x + size / 2;
    const cy = y + size / 2;
    const rOuter = size * 0.24;
    const rInner = size * 0.12;
    g.poly([cx, cy - rOuter, cx + rOuter, cy, cx, cy + rOuter, cx - rOuter, cy])
      .fill({ color: swatch.dark, alpha: 0.95 })
      .stroke({ width: 2, color: swatch.light, alpha: 0.95 });
    g.poly([cx, cy - rInner, cx + rInner, cy, cx, cy + rInner, cx - rInner, cy])
      .fill({ color: 0xffffff, alpha: 0.95 });
  } else if (variant === 'gold') {
    g.poly([
      rx + bevel + innerSize * 0.15, ry + bevel + innerSize * 0.85,
      rx + bevel + innerSize * 0.65, ry + bevel + innerSize * 0.12,
      rx + bevel + innerSize * 0.88, ry + bevel + innerSize * 0.12,
      rx + bevel + innerSize * 0.38, ry + bevel + innerSize * 0.85,
    ]).fill({ color: 0xffffff, alpha: 0.48 });
  }
}

function drawHighlightTile(g: Graphics, x: number, y: number, size: number, color: number, isLight: boolean): void {
  const pad = Math.max(2, Math.round(size * 0.04));
  const box = size - pad * 2;
  const radius = Math.max(4, Math.round(size * 0.14));
  g.roundRect(x + pad, y + pad, box, box, radius)
    .fill({ color, alpha: isLight ? 0.68 : 0.82 })
    .stroke({ width: 3, color, alpha: 1 });
}

export function createTileTextureAtlas(renderer: Renderer, options: TileAtlasOptions = {}): TileTextureAtlas {
  const tileSize = options.tileSize ?? DEFAULT_TILE_SIZE;
  const resolution = options.resolution ?? renderer.resolution;
  const palette = options.palette ?? getThemeDefinition(options.themeId ?? DEFAULT_THEME_ID, options.themeMode ?? DEFAULT_THEME_MODE).palette;
  const isLight = palette.mode === 'light';

  const stride = tileSize + ATLAS_GUTTER * 2;
  const g = new Graphics();
  const slotX = (index: number): number => index * stride + ATLAS_GUTTER;
  const slotY = ATLAS_GUTTER;

  drawEmptyCell(g, slotX(0), slotY, tileSize, palette.empty, isLight);
  for (let i = 0; i < TILE_COLORS.length; i += 1) {
    const colorId = TILE_COLORS[i]!;
    drawStyledTile(g, slotX(1 + i), slotY, tileSize, palette.colors[colorId], palette.style, 'normal', isLight);
  }
  drawStyledTile(g, slotX(7), slotY, tileSize, palette.core, palette.style, 'core', isLight);
  drawStyledTile(g, slotX(8), slotY, tileSize, palette.gold, palette.style, 'gold', isLight);
  drawHighlightTile(g, slotX(9), slotY, tileSize, palette.highlightColor, isLight);

  const baseTexture = renderer.textureGenerator.generateTexture({
    target: g, frame: new Rectangle(0, 0, stride * ATLAS_SLOT_COUNT, stride), resolution, antialias: true,
  });
  g.destroy();

  const slice = (index: number): Texture =>
    new Texture({ source: baseTexture.source, frame: new Rectangle(slotX(index), slotY, tileSize, tileSize) });

  const empty = slice(0);
  const colors: Record<TileColorId, Texture> = { 1: slice(1), 2: slice(2), 3: slice(3), 4: slice(4), 5: slice(5), 6: slice(6) };
  const core = slice(7); const gold = slice(8); const highlight = slice(9);
  const allSlices: Texture[] = [empty, colors[1], colors[2], colors[3], colors[4], colors[5], colors[6], core, gold, highlight];

  return {
    palette, baseTexture, tileSize, empty, colors, core, gold, highlight,
    getCellTexture(value: CellValue): Texture {
      return value === CELL_EMPTY ? empty : value === CELL_CORE ? core : value === CELL_GOLD ? gold : colors[value];
    },
    destroy(): void {
      for (let i = 0; i < allSlices.length; i += 1) allSlices[i]!.destroy(false);
      baseTexture.destroy(true);
    },
  };
}

/** Bounded LRU cache keyed by (themeId, mode) keeping VRAM <= 5 atlases (~3.7 MB at 2x). */
export class TileAtlasCache<TAtlas extends TileAtlasLike = TileTextureAtlas> {
  private readonly factory: (themeId: ThemeId, mode: ThemeMode) => TAtlas;
  private readonly maxCached: number;
  private readonly entries = new Map<string, TAtlas>();

  constructor(factory: (themeId: ThemeId, mode: ThemeMode) => TAtlas, maxCached: number = THEME_IDS.length) {
    this.factory = factory;
    this.maxCached = Math.max(1, Math.floor(maxCached));
  }

  getAtlas(themeId: ThemeId, mode: ThemeMode = DEFAULT_THEME_MODE): TAtlas {
    const key = `${themeId}:${mode}`;
    const existing = this.entries.get(key);
    if (existing) {
      this.entries.delete(key);
      this.entries.set(key, existing);
      return existing;
    }

    const created = this.factory(themeId, mode);
    this.entries.set(key, created);
    while (this.entries.size > this.maxCached) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      const oldest = this.entries.get(oldestKey);
      this.entries.delete(oldestKey);
      oldest?.destroy();
    }
    return created;
  }

  has(themeId: ThemeId, mode: ThemeMode = DEFAULT_THEME_MODE): boolean { return this.entries.has(`${themeId}:${mode}`); }
  size(): number { return this.entries.size; }
  clear(): void { for (const atlas of this.entries.values()) atlas.destroy(); this.entries.clear(); }
  destroy(): void { this.clear(); }
}

export function createTileAtlasCache(
  renderer: Renderer,
  options: { readonly tileSize?: number; readonly resolution?: number; readonly maxCached?: number } = {},
): TileAtlasCache<TileTextureAtlas> {
  return new TileAtlasCache(
    (themeId, themeMode) => createTileTextureAtlas(renderer, { tileSize: options.tileSize, resolution: options.resolution, themeId, themeMode }),
    options.maxCached,
  );
}
