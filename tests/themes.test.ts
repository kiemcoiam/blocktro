import { describe, expect, it } from 'vitest';
import { RunController } from '../src/core/runController';
import { TILE_COLORS, type ThemeId } from '../src/shared/types';
import {
  DEFAULT_THEME_ID,
  THEME_IDS,
  THEME_REGISTRY,
  getNextThemeId,
  getThemeDefinition,
  resolveStageTheme,
  selectStageTheme,
  toCssHex,
} from '../src/themes/themeRegistry';
import { TileAtlasCache, type TileAtlasLike } from '../src/themes/tileTextures';
import { buildStageIntroModel } from '../src/ui/hudModel';
import { hudToneToColor } from '../src/ui/hudView';

function isValidHex24(color: number): boolean {
  return Number.isInteger(color) && color >= 0 && color <= 0xffffff;
}

describe('themes/themeRegistry & TileAtlasCache', () => {
  it('defines all 5 Retro CRT themes with unique styles, backgrounds, and valid high-contrast palettes', () => {
    expect(THEME_IDS).toEqual([
      'DEEP_SPACE',
      'SOLAR_DESERT',
      'ABYSSAL_SEA',
      'MIDNIGHT_SKY',
      'ALIEN_PLANET',
    ]);
    expect(DEFAULT_THEME_ID).toBe('DEEP_SPACE');

    const names = new Set<string>();
    const styles = new Set<string>();
    const scenes = new Set<string>();
    const motions = new Set<string>();

    for (const id of THEME_IDS) {
      const def = THEME_REGISTRY[id];
      expect(def.id).toBe(id);
      expect(getThemeDefinition(id)).toBe(def);
      names.add(def.name);
      styles.add(def.tileStyle);
      scenes.add(def.background.scene);
      motions.add(def.background.motion);

      expect(def.palette.id).toBe(id);
      expect(def.palette.style).toBe(def.tileStyle);

      // Every tile color 1..6 must have a distinct base hex and valid 24-bit swatches
      const baseColors = new Set<number>();
      for (const colorId of TILE_COLORS) {
        const swatch = def.palette.colors[colorId];
        expect(isValidHex24(swatch.base)).toBe(true);
        expect(isValidHex24(swatch.light)).toBe(true);
        expect(isValidHex24(swatch.dark)).toBe(true);
        expect(isValidHex24(swatch.core)).toBe(true);
        expect(isValidHex24(swatch.border)).toBe(true);
        baseColors.add(swatch.base);
      }
      expect(baseColors.size).toBe(TILE_COLORS.length);

      // UI & background colors are valid 24-bit hex values
      for (const color of Object.values(def.ui)) {
        expect(isValidHex24(color)).toBe(true);
      }
      expect(isValidHex24(def.background.skyTop)).toBe(true);
      expect(isValidHex24(def.background.skyMid)).toBe(true);
      expect(isValidHex24(def.background.skyBottom)).toBe(true);
      expect(isValidHex24(def.background.primaryGlow)).toBe(true);
      expect(isValidHex24(def.background.secondaryGlow)).toBe(true);
    }

    expect(names.size).toBe(5);
    expect(styles.size).toBe(5);
    expect(scenes.size).toBe(5);
    expect(motions.size).toBe(5);
  });

  it('rotates stage themes deterministically without consecutive repeats and visits all 5 per cycle', () => {
    const seeds = [1, 42, 20261225, 987654321];

    for (const seed of seeds) {
      let prev: ThemeId | null = null;
      for (let cycle = 0; cycle < 20; cycle += 1) {
        const seenInCycle = new Set<ThemeId>();
        for (let offset = 1; offset <= THEME_IDS.length; offset += 1) {
          const stageNumber = cycle * THEME_IDS.length + offset;
          const themeId = resolveStageTheme(stageNumber, seed);
          expect(themeId).not.toBe(prev);
          expect(resolveStageTheme(stageNumber, seed)).toBe(themeId);
          seenInCycle.add(themeId);
          prev = themeId;
        }
        expect(seenInCycle.size).toBe(THEME_IDS.length);
      }
    }
  });

  it('guards against repeating a manually overridden previous theme on stage advance', () => {
    const naturalStage2 = resolveStageTheme(2, 20261225);
    const guarded = selectStageTheme(2, 20261225, naturalStage2);
    expect(guarded).not.toBe(naturalStage2);
    expect(THEME_IDS).toContain(guarded);

    // When previousThemeId is already different, keeps deterministic choice
    const otherPrev = getNextThemeId(naturalStage2);
    expect(selectStageTheme(2, 20261225, otherPrev)).toBe(naturalStage2);
  });

  it('cycles cleanly through all 5 themes in order for the Debug THEME button', () => {
    let current: ThemeId = 'DEEP_SPACE';
    const visited: ThemeId[] = [current];
    for (let i = 0; i < THEME_IDS.length; i += 1) {
      current = getNextThemeId(current);
      visited.push(current);
    }
    expect(visited).toEqual([
      'DEEP_SPACE',
      'SOLAR_DESERT',
      'ABYSSAL_SEA',
      'MIDNIGHT_SKY',
      'ALIEN_PLANET',
      'DEEP_SPACE',
    ]);
  });

  it('formats CSS hex colors and synchronizes HUD tones & Stage Intro models with each theme', () => {
    expect(toCssHex(0x0000ff)).toBe('#0000ff');
    expect(toCssHex(0x3bf0ff)).toBe('#3bf0ff');
    expect(toCssHex(0x000000)).toBe('#000000');

    const ctrl = new RunController({ seed: 77, forcedObjective: 'SCORE_TARGET' });
    const state = ctrl.getState();

    for (const id of THEME_IDS) {
      const theme = getThemeDefinition(id);
      const intro = buildStageIntroModel(state, theme);
      expect(intro.themeName).toBe(theme.name);
      expect(intro.themeAccentHex).toBe(toCssHex(theme.ui.accentPrimary));
      expect(intro.themeSecondaryHex).toBe(toCssHex(theme.ui.accentSecondary));
      expect(intro.themeGoldHex).toBe(toCssHex(theme.ui.accentGold));
      expect(intro.themeBgTopHex).toBe(toCssHex(theme.ui.hudPanelBg));
      expect(intro.themeBgBottomHex).toBe(toCssHex(theme.ui.appBg));

      expect(hudToneToColor('cyan', theme.ui)).toBe(theme.ui.accentPrimary);
      expect(hudToneToColor('magenta', theme.ui)).toBe(theme.ui.accentSecondary);
      expect(hudToneToColor('gold', theme.ui)).toBe(theme.ui.accentGold);
      expect(hudToneToColor('muted', theme.ui)).toBe(theme.ui.textMuted);
    }
  });

  it('caches atlases without redundant builds and destroys evicted/cleared atlases cleanly', () => {
    interface MockAtlas extends TileAtlasLike {
      readonly themeId: ThemeId;
      destroyedCount: number;
    }

    const created: MockAtlas[] = [];
    const factory = (themeId: ThemeId): MockAtlas => {
      const item: MockAtlas = {
        themeId,
        destroyedCount: 0,
        destroy() {
          item.destroyedCount += 1;
        },
      };
      created.push(item);
      return item;
    };

    // Full 5-theme cache: hit returns same instance without rebuild
    const fullCache = new TileAtlasCache(factory);
    const space1 = fullCache.getAtlas('DEEP_SPACE');
    const space2 = fullCache.getAtlas('DEEP_SPACE');
    expect(space1).toBe(space2);
    expect(created.length).toBe(1);

    for (const id of THEME_IDS) fullCache.getAtlas(id);
    expect(fullCache.size()).toBe(5);
    expect(created.length).toBe(5);
    expect(created.every((a) => a.destroyedCount === 0)).toBe(true);

    fullCache.destroy();
    expect(fullCache.size()).toBe(0);
    expect(created.every((a) => a.destroyedCount === 1)).toBe(true);

    // Bounded LRU cache (maxCached = 2): evicts least-recently-used and destroys it
    const lruCreated: MockAtlas[] = [];
    const lruCache = new TileAtlasCache((themeId) => {
      const item: MockAtlas = {
        themeId,
        destroyedCount: 0,
        destroy() { item.destroyedCount += 1; },
      };
      lruCreated.push(item);
      return item;
    }, 2);

    const a = lruCache.getAtlas('DEEP_SPACE');
    const b = lruCache.getAtlas('SOLAR_DESERT');
    // Touch DEEP_SPACE so SOLAR_DESERT becomes oldest
    expect(lruCache.getAtlas('DEEP_SPACE')).toBe(a);
    const c = lruCache.getAtlas('ABYSSAL_SEA');

    expect(lruCache.size()).toBe(2);
    expect(lruCache.has('DEEP_SPACE')).toBe(true);
    expect(lruCache.has('ABYSSAL_SEA')).toBe(true);
    expect(lruCache.has('SOLAR_DESERT')).toBe(false);
    expect(b.destroyedCount).toBe(1);
    expect(a.destroyedCount).toBe(0);
    expect(c.destroyedCount).toBe(0);

    lruCache.destroy();
    expect(a.destroyedCount).toBe(1);
    expect(c.destroyedCount).toBe(1);
  });
});
