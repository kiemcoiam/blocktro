import { describe, expect, it } from 'vitest';
import {
  ALL_BUFF_IDS, ALL_MYSTERY_CARD_IDS, ALL_PACT_IDS, ALL_STAGE_BOOST_IDS, getRewardCardMeta,
} from '../src/core/rewardCatalog';
import {
  DEFAULT_SETTINGS, createMemoryStorageAdapter, createStorageService, parsePersistedState, sanitizeSettings,
} from '../src/platform/storage';
import { CRT_DEFAULT_CONFIG, CRT_LIGHT_CONFIG, CrtFlashState, getCrtConfigForMode } from '../src/render/crtFilter';
import { FxSimulation, MAX_PARTICLES } from '../src/render/fxModel';
import { computePortraitLayout } from '../src/render/layout';
import { MAX_SCORE_ORBS, ScoreFlySimulation } from '../src/render/scoreFxModel';
import { getUiStrings } from '../src/shared/i18n';
import { TILE_COLORS, type RewardCardId, type ThemeId } from '../src/shared/types';
import {
  DEFAULT_THEME_MODE, LIGHT_THEME_REGISTRY, THEME_IDS, THEME_REGISTRY,
  getNextThemeMode, getThemeDefinition, isThemeMode, resolveAccentForMode, type ThemeMode,
} from '../src/themes/themeRegistry';
import { TileAtlasCache, type TileAtlasLike } from '../src/themes/tileTextures';
import { REWARD_ICON_SVGS, getRewardIconSvg } from '../src/ui/rewardIcons';

function relativeLuminance(hex: number): number {
  const srgb = [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * srgb[0]! + 0.7152 * srgb[1]! + 0.0722 * srgb[2]!;
}

function contrastRatio(a: number, b: number): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

describe('Light / Dark Theme Mode (feat/light-theme)', () => {
  it('defines all 5 warm Retro Poster LIGHT palettes with high outdoor readability and preserves DARK 100%', () => {
    expect(DEFAULT_THEME_MODE).toBe('dark');
    expect(isThemeMode('dark')).toBe(true);
    expect(isThemeMode('light')).toBe(true);
    expect(isThemeMode('sepia')).toBe(false);
    expect(getNextThemeMode('dark')).toBe('light');
    expect(getNextThemeMode('light')).toBe('dark');

    for (const id of THEME_IDS) {
      const dark = getThemeDefinition(id, 'dark');
      const light = getThemeDefinition(id, 'light');
      expect(dark).toBe(THEME_REGISTRY[id]);
      expect(light).toBe(LIGHT_THEME_REGISTRY[id]);
      expect(dark.mode).toBe('dark');
      expect(light.mode).toBe('light');
      expect(light.palette.mode).toBe('light');
      expect(light.tileStyle).toBe(dark.tileStyle);
      expect(light.background.scene).toBe(dark.background.scene);

      // Warm cream/pastel canvas: bright daylight tone, NEVER harsh pure white #FFFFFF
      expect(light.ui.appBg).not.toBe(0xffffff);
      expect(light.ui.hudPanelBg).not.toBe(0xffffff);
      expect(relativeLuminance(light.ui.appBg)).toBeGreaterThan(0.75);
      expect(relativeLuminance(light.palette.boardBg)).toBeGreaterThan(0.62);
      expect(relativeLuminance(light.ui.appBg)).toBeGreaterThan(relativeLuminance(dark.ui.appBg) + 0.6);

      // Crisp dark ink text readability (WCAG AAA >= 10:1 against HUD panel)
      expect(contrastRatio(light.ui.textPrimary, light.ui.hudPanelBg)).toBeGreaterThanOrEqual(10);
      expect(contrastRatio(light.ui.textMuted, light.ui.hudPanelBg)).toBeGreaterThanOrEqual(4.5);

      // 6 distinct saturated tile colors contrasting cleanly against light empty cells
      const bases = new Set<number>();
      for (const c of TILE_COLORS) {
        const sw = light.palette.colors[c];
        bases.add(sw.base);
        expect(relativeLuminance(sw.base)).toBeLessThan(0.45);
        expect(relativeLuminance(sw.border)).toBeLessThan(0.08);
      }
      expect(bases.size).toBe(TILE_COLORS.length);
    }

    // Verify DARK DEEP_SPACE core hex values remain 100% untouched
    expect(THEME_REGISTRY.DEEP_SPACE.ui.appBg).toBe(0x070913);
    expect(THEME_REGISTRY.DEEP_SPACE.palette.boardBg).toBe(0x090e20);
    expect(THEME_REGISTRY.DEEP_SPACE.palette.boardBorder).toBe(0x3bf0ff);
  });

  it('automatically removes dark scanlines in LIGHT CRT config while keeping DARK CRT untouched', () => {
    expect(getCrtConfigForMode('dark')).toBe(CRT_DEFAULT_CONFIG);
    expect(getCrtConfigForMode('light')).toBe(CRT_LIGHT_CONFIG);

    expect(CRT_DEFAULT_CONFIG.scanlineAlpha).toBe(0.13);
    expect(CRT_LIGHT_CONFIG.scanlineAlpha).toBe(0);
    expect(CRT_LIGHT_CONFIG.baseChromaticOffset).toBe(0);
    expect(CRT_LIGHT_CONFIG.vignetteStrength).toBeLessThanOrEqual(0.1);

    const flash = new CrtFlashState(CRT_LIGHT_CONFIG);
    expect(flash.getChromaticOffsetPx()).toBe(0);
    flash.trigger(0.8);
    expect(flash.getChromaticOffsetPx()).toBeGreaterThan(2);
    flash.setConfig(CRT_DEFAULT_CONFIG);
    expect(flash.config.scanlineAlpha).toBe(0.13);
  });

  it('keys TileAtlasCache independently by (themeId, mode) and destroys evicted atlases cleanly', () => {
    interface MockAtlas extends TileAtlasLike { readonly id: ThemeId; readonly mode: ThemeMode; destroyed: number; }
    const built: MockAtlas[] = [];
    const cache = new TileAtlasCache<MockAtlas>((id, mode) => {
      const a: MockAtlas = { id, mode, destroyed: 0, destroy() { a.destroyed += 1; } };
      built.push(a);
      return a;
    }, 2);

    const darkSpace = cache.getAtlas('DEEP_SPACE', 'dark');
    const lightSpace = cache.getAtlas('DEEP_SPACE', 'light');
    expect(darkSpace).not.toBe(lightSpace);
    expect(cache.has('DEEP_SPACE', 'dark')).toBe(true);
    expect(cache.has('DEEP_SPACE', 'light')).toBe(true);
    expect(cache.getAtlas('DEEP_SPACE', 'light')).toBe(lightSpace);
    expect(built.length).toBe(2);

    // Adding a 3rd entry evicts the least-recently-used (darkSpace)
    cache.getAtlas('SOLAR_DESERT', 'light');
    expect(darkSpace.destroyed).toBe(1);
    expect(lightSpace.destroyed).toBe(0);

    cache.destroy();
    expect(lightSpace.destroyed).toBe(1);
  });

  it('persists themeMode in storage and stays backward-compatible with legacy saves', async () => {
    expect(DEFAULT_SETTINGS.themeMode).toBe('dark');
    expect(sanitizeSettings({ themeMode: 'light' }).themeMode).toBe('light');
    expect(sanitizeSettings({ themeMode: 'invalid' }).themeMode).toBe('dark');

    // Legacy save missing `themeMode` defaults safely to 'dark'
    const legacy = parsePersistedState(JSON.stringify({ bestScore: 2200, settings: { language: 'vi', crtEnabled: true } }));
    expect(legacy.settings.themeMode).toBe('dark');
    expect(legacy.settings.language).toBe('vi');

    const adapter = createMemoryStorageAdapter();
    const svcA = createStorageService(adapter);
    await svcA.load();
    svcA.updateSettings({ themeMode: 'light' });
    await svcA.flush();

    const svcB = createStorageService(adapter);
    await svcB.load();
    expect(svcB.getSettings().themeMode).toBe('light');
  });

  it('uses high-contrast ink colors for LIGHT VFX popups, score orbs, Relic accents & bilingual UI strings', () => {
    const layout = computePortraitLayout({ width: 390, height: 844 });
    const lightTheme = getThemeDefinition('DEEP_SPACE', 'light');

    // Score orbs in LIGHT mode must never emit near-white 0xffffff / 0xd8f8ff
    const orbs = new ScoreFlySimulation(lightTheme);
    orbs.applyLayout(layout);
    orbs.launch({
      source: 'PLACE', points: 25, placementPoints: 25, lineClearPoints: 0, newRunScore: 25,
      originCells: [{ row: 4, col: 4 }], linesCleared: 0, clearedRowsCount: 0, clearedColsCount: 0,
      comboCount: 0, isAllClear: false, clearedGoldCount: 0,
    });
    orbs.launch({
      source: 'CLEAR', points: 1800, placementPoints: 20, lineClearPoints: 1780, newRunScore: 1825,
      originCells: [{ row: 2, col: 2 }], linesCleared: 4, clearedRowsCount: 4, clearedColsCount: 0,
      comboCount: 5, isAllClear: true, clearedGoldCount: 0,
    });
    for (let i = 0; i < MAX_SCORE_ORBS; i += 1) {
      if (orbs.oActive[i]) {
        expect(orbs.oColor[i]).not.toBe(0xffffff);
        expect(orbs.oColor[i]).not.toBe(0xd8f8ff);
        expect(relativeLuminance(orbs.oColor[i]!)).toBeLessThan(0.45);
      }
    }

    // FxSimulation place popup & sparks in LIGHT mode avoid washed-out white/pale-cyan
    const fx = new FxSimulation({ theme: lightTheme, language: 'vi', seed: 12 });
    fx.applyLayout(layout);
    fx.onScoreGained({
      source: 'PLACE', points: 12, placementPoints: 12, lineClearPoints: 0, newRunScore: 12,
      originCells: [{ row: 3, col: 3 }], linesCleared: 0, clearedRowsCount: 0, clearedColsCount: 0,
      comboCount: 0, isAllClear: false, clearedGoldCount: 0,
    });
    fx.onComboHit({ comboCount: 3, multiplier: 2.0, pointsAwarded: 500 });
    const activePopups = fx.popups.filter((p) => p.active);
    expect(activePopups.length).toBeGreaterThanOrEqual(2);
    for (const p of activePopups) expect(relativeLuminance(p.color)).toBeLessThan(0.42);
    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      if (fx.pActive[i]) expect(fx.pColor[i]).not.toBe(0xffffff);
    }

    // resolveAccentForMode keeps DARK untouched and darkens bright neon for LIGHT
    expect(resolveAccentForMode(0x3bf0ff, 'dark')).toBe(0x3bf0ff);
    expect(relativeLuminance(resolveAccentForMode(0x3bf0ff, 'light'))).toBeLessThan(0.32);

    // Bilingual EN / VI strings for Theme Mode toggle
    const en = getUiStrings('en');
    const vi = getUiStrings('vi');
    expect(en.settingThemeMode).toBe('THEME MODE');
    expect(en.themeDark).toBe('DARK');
    expect(en.themeLight).toBe('LIGHT');
    expect(vi.settingThemeMode).toBe('GIAO DIỆN');
    expect(vi.themeDark).toBe('TỐI');
    expect(vi.themeLight).toBe('SÁNG');
  });

  it('provides high-contrast Light Mode accents and Retro SVG icons for all 18 reward cards', () => {
    const allCardIds: readonly RewardCardId[] = [
      ...ALL_BUFF_IDS,
      ...ALL_STAGE_BOOST_IDS,
      ...ALL_MYSTERY_CARD_IDS,
      ...ALL_PACT_IDS,
    ];
    expect(allCardIds).toHaveLength(18);
    expect(Object.keys(REWARD_ICON_SVGS)).toHaveLength(18);

    const lightHudBg = getThemeDefinition('DEEP_SPACE', 'light').ui.hudPanelBg;
    for (const cardId of allCardIds) {
      const meta = getRewardCardMeta(cardId);
      const lightAccent = resolveAccentForMode(meta.accentColor, 'light');
      expect(relativeLuminance(lightAccent)).toBeLessThan(0.32);
      expect(contrastRatio(lightAccent, lightHudBg)).toBeGreaterThanOrEqual(3.2);

      const svg = getRewardIconSvg(cardId);
      expect(svg.startsWith('<svg ')).toBe(true);
      expect(svg.endsWith('</svg>')).toBe(true);
      expect(svg).toContain('viewBox="0 0 24 24"');
      expect(svg).toContain('currentColor');
    }
  });
});
