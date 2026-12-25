import { Graphics, Rectangle, Texture, type RenderTexture, type Renderer } from 'pixi.js';
import {
  CELL_CORE,
  CELL_EMPTY,
  CELL_GOLD,
  TILE_COLORS,
  type CellValue,
  type TileColorId,
} from '../shared/types';

export interface TileSwatch {
  readonly base: number;
  readonly light: number;
  readonly dark: number;
  readonly core: number;
  readonly border: number;
}

export interface TilePalette {
  readonly id: string;
  readonly boardBg: number;
  readonly boardBorder: number;
  readonly boardPulse: number;
  readonly trayBg: number;
  readonly trayBorder: number;
  readonly slotBg: number;
  readonly slotBorder: number;
  readonly empty: TileSwatch;
  readonly colors: Readonly<Record<TileColorId, TileSwatch>>;
  readonly core: TileSwatch;
  readonly gold: TileSwatch;
  readonly highlightColor: number;
}

export interface TileTextureAtlas {
  readonly palette: TilePalette;
  readonly baseTexture: RenderTexture;
  readonly tileSize: number;
  readonly empty: Texture;
  readonly colors: Readonly<Record<TileColorId, Texture>>;
  readonly core: Texture;
  readonly gold: Texture;
  readonly highlight: Texture;
  getCellTexture(value: CellValue): Texture;
  destroy(): void;
}

export interface TileAtlasOptions {
  readonly tileSize?: number;
  readonly resolution?: number;
  readonly palette?: TilePalette;
}

const DEFAULT_TILE_SIZE = 64;
const ATLAS_GUTTER = 2;
const ATLAS_SLOT_COUNT = 10; // empty + 6 colors + core + gold + highlight

export const DEFAULT_DEEP_SPACE_PALETTE: TilePalette = {
  id: 'DEEP_SPACE',
  boardBg: 0x090e20,
  boardBorder: 0x3bf0ff,
  boardPulse: 0xff3d8b,
  trayBg: 0x111730,
  trayBorder: 0xff3d8b,
  slotBg: 0x0a0f22,
  slotBorder: 0x3bf0ff,
  empty: {
    base: 0x151f40,
    light: 0x26376a,
    dark: 0x0a1026,
    core: 0x1b2852,
    border: 0x070c1c,
  },
  colors: {
    1: { base: 0x14d4ff, light: 0x99f5ff, dark: 0x0776a6, core: 0x57e6ff, border: 0x05283d },
    2: { base: 0xff2e88, light: 0xff94c4, dark: 0xa11052, core: 0xff66ab, border: 0x3a0720 },
    3: { base: 0x9d4edd, light: 0xd6a3ff, dark: 0x5c1a9c, core: 0xbd7cf2, border: 0x230840 },
    4: { base: 0x2ce68a, light: 0x96ffc9, dark: 0x108a4f, core: 0x62f2aa, border: 0x062e1b },
    5: { base: 0xffb703, light: 0xffe484, dark: 0xb86e00, core: 0xffd046, border: 0x3d2200 },
    6: { base: 0xff5a47, light: 0xffa89c, dark: 0xb02619, core: 0xff8070, border: 0x3d0c08 },
  },
  core: {
    base: 0xd99b26,
    light: 0xffea9e,
    dark: 0x734507,
    core: 0xfff7cf,
    border: 0x2e1902,
  },
  gold: {
    base: 0xffd23f,
    light: 0xfff8c7,
    dark: 0xb57900,
    core: 0xffffff,
    border: 0x452b00,
  },
  highlightColor: 0xffffff,
};

function drawEmptyCell(g: Graphics, x: number, y: number, size: number, swatch: TileSwatch): void {
  const inset = Math.max(2, Math.round(size * 0.05));
  const inner = size - inset * 2;
  const radius = Math.max(4, Math.round(size * 0.14));

  g.roundRect(x + inset, y + inset, inner, inner, radius)
    .fill({ color: swatch.base, alpha: 0.85 })
    .stroke({ width: 2, color: swatch.dark, alpha: 0.95 });

  // Subtle top recessed bevel and inner slot highlight
  const wellPad = inset + Math.max(3, Math.round(size * 0.07));
  const wellSize = size - wellPad * 2;
  g.roundRect(x + wellPad, y + wellPad, wellSize, wellSize, Math.max(2, radius - 3))
    .fill({ color: swatch.core, alpha: 0.35 })
    .stroke({ width: 1, color: swatch.light, alpha: 0.22 });
}

function drawCrystalTile(
  g: Graphics,
  x: number,
  y: number,
  size: number,
  swatch: TileSwatch,
  variant: 'normal' | 'core' | 'gold',
): void {
  const pad = Math.max(2, Math.round(size * 0.04));
  const box = size - pad * 2;
  const rx = x + pad;
  const ry = y + pad;
  const radius = Math.max(4, Math.round(size * 0.14));
  const bevel = Math.max(4, Math.round(size * 0.11));

  // Outer frame + main tile fill
  g.roundRect(rx, ry, box, box, radius)
    .fill({ color: swatch.base, alpha: 1 })
    .stroke({ width: 2, color: swatch.border, alpha: 0.95 });

  // Top & left bright CRT bevel
  g.poly([
    rx + 2, ry + 2,
    rx + box - 2, ry + 2,
    rx + box - bevel, ry + bevel,
    rx + bevel, ry + bevel,
    rx + bevel, ry + box - bevel,
    rx + 2, ry + box - 2,
  ]).fill({ color: swatch.light, alpha: 0.48 });

  // Bottom & right deep bevel shadow
  g.poly([
    rx + box - 2, ry + 2,
    rx + box - 2, ry + box - 2,
    rx + 2, ry + box - 2,
    rx + bevel, ry + box - bevel,
    rx + box - bevel, ry + box - bevel,
    rx + box - bevel, ry + bevel,
  ]).fill({ color: swatch.dark, alpha: 0.55 });

  // Inner faceted crystal plate
  const innerSize = box - bevel * 2;
  g.roundRect(rx + bevel, ry + bevel, innerSize, innerSize, Math.max(2, radius - 4))
    .fill({ color: swatch.core, alpha: 0.62 });

  // Crisp retro specular pixel glint at top-left
  const glint = Math.max(3, Math.round(size * 0.09));
  g.rect(rx + bevel + 2, ry + bevel + 2, glint * 1.6, glint * 0.75)
    .fill({ color: 0xffffff, alpha: 0.72 });

  if (variant === 'core') {
    // Armored golden core diamond emblem for CORE_BREAKER stages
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
    // Midas Circuit diagonal gleam + corner stars
    g.poly([
      rx + bevel + innerSize * 0.15, ry + bevel + innerSize * 0.85,
      rx + bevel + innerSize * 0.65, ry + bevel + innerSize * 0.12,
      rx + bevel + innerSize * 0.88, ry + bevel + innerSize * 0.12,
      rx + bevel + innerSize * 0.38, ry + bevel + innerSize * 0.85,
    ]).fill({ color: 0xffffff, alpha: 0.45 });
  }
}

function drawHighlightTile(g: Graphics, x: number, y: number, size: number, color: number): void {
  const pad = Math.max(2, Math.round(size * 0.04));
  const box = size - pad * 2;
  const radius = Math.max(4, Math.round(size * 0.14));
  g.roundRect(x + pad, y + pad, box, box, radius)
    .fill({ color, alpha: 0.82 })
    .stroke({ width: 3, color, alpha: 1 });
}

/**
 * Generates a single packed RenderTexture Atlas containing all 10 tile variants
 * (empty, 6 block colors, CORE, GOLD, highlight) so all board + tray sprites batch in 1 draw call.
 */
export function createTileTextureAtlas(
  renderer: Renderer,
  options: TileAtlasOptions = {},
): TileTextureAtlas {
  const tileSize = options.tileSize ?? DEFAULT_TILE_SIZE;
  const resolution = options.resolution ?? renderer.resolution;
  const palette = options.palette ?? DEFAULT_DEEP_SPACE_PALETTE;

  const stride = tileSize + ATLAS_GUTTER * 2;
  const atlasWidth = stride * ATLAS_SLOT_COUNT;
  const atlasHeight = stride;

  const g = new Graphics();
  const slotX = (index: number): number => index * stride + ATLAS_GUTTER;
  const slotY = ATLAS_GUTTER;

  drawEmptyCell(g, slotX(0), slotY, tileSize, palette.empty);
  for (let i = 0; i < TILE_COLORS.length; i += 1) {
    const colorId = TILE_COLORS[i]!;
    drawCrystalTile(g, slotX(1 + i), slotY, tileSize, palette.colors[colorId], 'normal');
  }
  drawCrystalTile(g, slotX(7), slotY, tileSize, palette.core, 'core');
  drawCrystalTile(g, slotX(8), slotY, tileSize, palette.gold, 'gold');
  drawHighlightTile(g, slotX(9), slotY, tileSize, palette.highlightColor);

  const baseTexture = renderer.textureGenerator.generateTexture({
    target: g,
    frame: new Rectangle(0, 0, atlasWidth, atlasHeight),
    resolution,
    antialias: true,
  });
  g.destroy();

  const slice = (index: number): Texture =>
    new Texture({
      source: baseTexture.source,
      frame: new Rectangle(slotX(index), slotY, tileSize, tileSize),
    });

  const empty = slice(0);
  const colors: Record<TileColorId, Texture> = {
    1: slice(1),
    2: slice(2),
    3: slice(3),
    4: slice(4),
    5: slice(5),
    6: slice(6),
  };
  const core = slice(7);
  const gold = slice(8);
  const highlight = slice(9);

  const allSlices: Texture[] = [
    empty,
    colors[1],
    colors[2],
    colors[3],
    colors[4],
    colors[5],
    colors[6],
    core,
    gold,
    highlight,
  ];

  const getCellTexture = (value: CellValue): Texture => {
    if (value === CELL_EMPTY) return empty;
    if (value === CELL_CORE) return core;
    if (value === CELL_GOLD) return gold;
    return colors[value];
  };

  const destroy = (): void => {
    for (let i = 0; i < allSlices.length; i += 1) {
      allSlices[i]!.destroy(false);
    }
    baseTexture.destroy(true);
  };

  return {
    palette,
    baseTexture,
    tileSize,
    empty,
    colors,
    core,
    gold,
    highlight,
    getCellTexture,
    destroy,
  };
}
