import type { ThemeId, ThemePreference, TileColorId } from '../shared/types';
import {
  DEFAULT_THEME_MODE, LIGHT_THEME_REGISTRY, SUPPORTED_THEME_MODES,
  getNextThemeMode, isThemeMode, resolveAccentForMode, syncDomThemeMode,
  type ThemeMode,
} from './lightThemes';

export {
  DEFAULT_THEME_MODE, LIGHT_THEME_REGISTRY, SUPPORTED_THEME_MODES,
  getNextThemeMode, isThemeMode, resolveAccentForMode, syncDomThemeMode,
  type ThemeMode,
};

export type TileTextureStyle = 'crystal' | 'carved_stone' | 'coral_jade' | 'astral_brass' | 'plasma_circuit';
export type BackgroundSceneKind = 'nebula' | 'retro_sun' | 'abyss_rays' | 'crescent_moon' | 'ringed_planet';
export type BackgroundMotionKind = 'stars' | 'dunes' | 'bubbles' | 'shooting_stars' | 'planet_spores';

export interface TileSwatch {
  readonly base: number; readonly light: number; readonly dark: number; readonly core: number; readonly border: number;
}

export interface TilePalette {
  readonly id: ThemeId; readonly mode: ThemeMode; readonly style: TileTextureStyle;
  readonly boardBg: number; readonly boardBorder: number; readonly boardPulse: number;
  readonly trayBg: number; readonly trayBorder: number; readonly slotBg: number; readonly slotBorder: number;
  readonly empty: TileSwatch; readonly colors: Readonly<Record<TileColorId, TileSwatch>>;
  readonly core: TileSwatch; readonly gold: TileSwatch; readonly highlightColor: number;
}

export interface ThemeUiPalette {
  readonly appBg: number; readonly cabinetBg: number; readonly cabinetBorder: number;
  readonly hudPanelBg: number; readonly hudPanelBorder: number; readonly hudBannerBg: number;
  readonly accentPrimary: number; readonly accentSecondary: number; readonly accentGold: number;
  readonly textPrimary: number; readonly textMuted: number;
}

export interface ThemeBackgroundConfig {
  readonly scene: BackgroundSceneKind; readonly motion: BackgroundMotionKind;
  readonly skyTop: number; readonly skyMid: number; readonly skyBottom: number; readonly horizonColor: number;
  readonly primaryGlow: number; readonly secondaryGlow: number;
  readonly particlePrimary: number; readonly particleSecondary: number;
}

export interface ThemeAudioHint {
  readonly scale: 'pentatonic_minor' | 'phrygian_warm' | 'dorian_aqua' | 'lydian_night' | 'chromatic_sci';
  readonly waveform: 'triangle' | 'sawtooth' | 'sine' | 'square';
}

export interface ThemeDefinition {
  readonly id: ThemeId; readonly mode: ThemeMode; readonly name: string; readonly subtitle: string; readonly tileStyle: TileTextureStyle;
  readonly palette: TilePalette; readonly ui: ThemeUiPalette;
  readonly background: ThemeBackgroundConfig; readonly audio: ThemeAudioHint;
}

export const THEME_IDS: readonly ThemeId[] = ['DEEP_SPACE', 'SOLAR_DESERT', 'ABYSSAL_SEA', 'MIDNIGHT_SKY', 'ALIEN_PLANET'];
export const DEFAULT_THEME_ID: ThemeId = 'DEEP_SPACE';
export const DEFAULT_THEME_PREFERENCE: ThemePreference = 'AUTO';
export const isThemeId = (value: unknown): value is ThemeId => typeof value === 'string' && THEME_IDS.includes(value as ThemeId);
export const isThemePreference = (value: unknown): value is ThemePreference => value === 'AUTO' || isThemeId(value);

const sw = (base: number, light: number, dark: number, core: number, border: number): TileSwatch => ({
  base, light, dark, core, border,
});

const CORE_SWATCH = sw(0xd99b26, 0xffea9e, 0x734507, 0xfff7cf, 0x2e1902);
const GOLD_SWATCH = sw(0xffd23f, 0xfff8c7, 0xb57900, 0xffffff, 0x452b00);

export const THEME_REGISTRY: Readonly<Record<ThemeId, ThemeDefinition>> = {
  DEEP_SPACE: {
    id: 'DEEP_SPACE', mode: 'dark', name: 'DEEP SPACE', subtitle: 'NEON NEBULA', tileStyle: 'crystal',
    palette: {
      id: 'DEEP_SPACE', mode: 'dark', style: 'crystal',
      boardBg: 0x090e20, boardBorder: 0x3bf0ff, boardPulse: 0xff3d8b,
      trayBg: 0x111730, trayBorder: 0xff3d8b, slotBg: 0x0a0f22, slotBorder: 0x3bf0ff,
      empty: sw(0x151f40, 0x26376a, 0x0a1026, 0x1b2852, 0x070c1c),
      colors: {
        1: sw(0x14d4ff, 0x99f5ff, 0x0776a6, 0x57e6ff, 0x05283d),
        2: sw(0xff2e88, 0xff94c4, 0xa11052, 0xff66ab, 0x3a0720),
        3: sw(0x9d4edd, 0xd6a3ff, 0x5c1a9c, 0xbd7cf2, 0x230840),
        4: sw(0x2ce68a, 0x96ffc9, 0x108a4f, 0x62f2aa, 0x062e1b),
        5: sw(0xffb703, 0xffe484, 0xb86e00, 0xffd046, 0x3d2200),
        6: sw(0xff5a47, 0xffa89c, 0xb02619, 0xff8070, 0x3d0c08),
      },
      core: CORE_SWATCH, gold: GOLD_SWATCH, highlightColor: 0xffffff,
    },
    ui: {
      appBg: 0x070913, cabinetBg: 0x0c1124, cabinetBorder: 0x3bf0ff,
      hudPanelBg: 0x121933, hudPanelBorder: 0xffc857, hudBannerBg: 0x0a1024,
      accentPrimary: 0x3bf0ff, accentSecondary: 0xff3d8b, accentGold: 0xffc857,
      textPrimary: 0xf0f6ff, textMuted: 0x8ea4d2,
    },
    background: {
      scene: 'nebula', motion: 'stars',
      skyTop: 0x080b1c, skyMid: 0x131133, skyBottom: 0x0b152d, horizonColor: 0x1b1540,
      primaryGlow: 0x3bf0ff, secondaryGlow: 0xff3d8b, particlePrimary: 0xc2f8ff, particleSecondary: 0xff8ec4,
    },
    audio: { scale: 'pentatonic_minor', waveform: 'triangle' },
  },

  SOLAR_DESERT: {
    id: 'SOLAR_DESERT', mode: 'dark', name: 'SOLAR DESERT', subtitle: 'DUNE SUNSET', tileStyle: 'carved_stone',
    palette: {
      id: 'SOLAR_DESERT', mode: 'dark', style: 'carved_stone',
      boardBg: 0x1d0e0c, boardBorder: 0xff8c42, boardPulse: 0xffd166,
      trayBg: 0x291410, trayBorder: 0xff8c42, slotBg: 0x1a0c0a, slotBorder: 0xffd166,
      empty: sw(0x361d17, 0x573329, 0x1e0e0b, 0x42241d, 0x140907),
      colors: {
        1: sw(0xff6b2b, 0xffb38a, 0xa8360b, 0xff8f5c, 0x421304),
        2: sw(0xf4b942, 0xffe599, 0xa36e0d, 0xffd06b, 0x3d2603),
        3: sw(0xd9383a, 0xff8c8e, 0x821517, 0xf26365, 0x360708),
        4: sw(0x2ec4b6, 0x99f2ea, 0x11736a, 0x62ded2, 0x062b28),
        5: sw(0xe85d99, 0xffa6cc, 0x912254, 0xf584b4, 0x380a1f),
        6: sw(0x9ec924, 0xd8f582, 0x5d7a0a, 0xbde051, 0x222e03),
      },
      core: CORE_SWATCH, gold: GOLD_SWATCH, highlightColor: 0xfff0c2,
    },
    ui: {
      appBg: 0x120706, cabinetBg: 0x1e0e0c, cabinetBorder: 0xff8c42,
      hudPanelBg: 0x2c1612, hudPanelBorder: 0xffd166, hudBannerBg: 0x1a0c0a,
      accentPrimary: 0xff9f43, accentSecondary: 0xff4d6d, accentGold: 0xffd166,
      textPrimary: 0xfff4e6, textMuted: 0xd4a38a,
    },
    background: {
      scene: 'retro_sun', motion: 'dunes',
      skyTop: 0x240b16, skyMid: 0x5c1d18, skyBottom: 0x2e120d, horizonColor: 0x3f1b12,
      primaryGlow: 0xff7b29, secondaryGlow: 0xffd166, particlePrimary: 0xffd98a, particleSecondary: 0xff8f52,
    },
    audio: { scale: 'phrygian_warm', waveform: 'sawtooth' },
  },

  ABYSSAL_SEA: {
    id: 'ABYSSAL_SEA', mode: 'dark', name: 'ABYSSAL SEA', subtitle: 'CORAL TRENCH', tileStyle: 'coral_jade',
    palette: {
      id: 'ABYSSAL_SEA', mode: 'dark', style: 'coral_jade',
      boardBg: 0x041621, boardBorder: 0x1ce8b5, boardPulse: 0x38d6ff,
      trayBg: 0x072230, trayBorder: 0x1ce8b5, slotBg: 0x04141f, slotBorder: 0x38d6ff,
      empty: sw(0x0d2c3d, 0x1d4d66, 0x061924, 0x13394d, 0x030f17),
      colors: {
        1: sw(0x1ce8b5, 0x9effe6, 0x088c6c, 0x62f5cf, 0x033327),
        2: sw(0x22c7ff, 0x9ee8ff, 0x09739c, 0x66dbff, 0x042938),
        3: sw(0xff5d8f, 0xffadc7, 0xa8204d, 0xff85ab, 0x3d091a),
        4: sw(0xffc845, 0xffeaad, 0xa8780d, 0xffdb7a, 0x3d2a03),
        5: sw(0x8c6bff, 0xc9b8ff, 0x4b2ca8, 0xab94ff, 0x1b0f40),
        6: sw(0x52e06e, 0xa8ffb8, 0x1c8a32, 0x7ff095, 0x083010),
      },
      core: CORE_SWATCH, gold: GOLD_SWATCH, highlightColor: 0xd9fff8,
    },
    ui: {
      appBg: 0x030d14, cabinetBg: 0x051824, cabinetBorder: 0x1ce8b5,
      hudPanelBg: 0x082333, hudPanelBorder: 0x38d6ff, hudBannerBg: 0x041520,
      accentPrimary: 0x1ce8b5, accentSecondary: 0xff5d8f, accentGold: 0xffd166,
      textPrimary: 0xe8fbff, textMuted: 0x7cb7c9,
    },
    background: {
      scene: 'abyss_rays', motion: 'bubbles',
      skyTop: 0x042436, skyMid: 0x061b2b, skyBottom: 0x030e17, horizonColor: 0x072936,
      primaryGlow: 0x1ce8b5, secondaryGlow: 0x38d6ff, particlePrimary: 0x99fff0, particleSecondary: 0x66dbff,
    },
    audio: { scale: 'dorian_aqua', waveform: 'sine' },
  },

  MIDNIGHT_SKY: {
    id: 'MIDNIGHT_SKY', mode: 'dark', name: 'MIDNIGHT SKY', subtitle: 'ASTRAL CRESCENT', tileStyle: 'astral_brass',
    palette: {
      id: 'MIDNIGHT_SKY', mode: 'dark', style: 'astral_brass',
      boardBg: 0x0a0f24, boardBorder: 0xffe066, boardPulse: 0xb388ff,
      trayBg: 0x121938, trayBorder: 0xe6b35a, slotBg: 0x090e21, slotBorder: 0xb388ff,
      empty: sw(0x182147, 0x2c3b73, 0x0b1029, 0x202c5c, 0x06091a),
      colors: {
        1: sw(0xffd447, 0xfff0a8, 0xa87e0e, 0xffe178, 0x3d2c03),
        2: sw(0xb388ff, 0xdfd0ff, 0x6638b5, 0xcbaaff, 0x241145),
        3: sw(0x4cc9f0, 0xb0ecff, 0x197599, 0x80dcfa, 0x082a38),
        4: sw(0xf75c8e, 0xffadc8, 0x9e1d49, 0xff85ad, 0x380819),
        5: sw(0x43e8b0, 0xa8ffe0, 0x148c64, 0x7af2c9, 0x063022),
        6: sw(0xff7b54, 0xffbfa8, 0xa83818, 0xff9e80, 0x3d1206),
      },
      core: CORE_SWATCH, gold: GOLD_SWATCH, highlightColor: 0xfff9db,
    },
    ui: {
      appBg: 0x060917, cabinetBg: 0x0c122b, cabinetBorder: 0xffe066,
      hudPanelBg: 0x141c3d, hudPanelBorder: 0xe6b35a, hudBannerBg: 0x0a0f26,
      accentPrimary: 0xffe066, accentSecondary: 0xb388ff, accentGold: 0xffd447,
      textPrimary: 0xf4f2ff, textMuted: 0x9aa4cf,
    },
    background: {
      scene: 'crescent_moon', motion: 'shooting_stars',
      skyTop: 0x070a1d, skyMid: 0x12193d, skyBottom: 0x0d112b, horizonColor: 0x1b214a,
      primaryGlow: 0xffe066, secondaryGlow: 0xb388ff, particlePrimary: 0xfff2b2, particleSecondary: 0xcbb2ff,
    },
    audio: { scale: 'lydian_night', waveform: 'triangle' },
  },

  ALIEN_PLANET: {
    id: 'ALIEN_PLANET', mode: 'dark', name: 'ALIEN PLANET', subtitle: 'XENO ORBIT 1984', tileStyle: 'plasma_circuit',
    palette: {
      id: 'ALIEN_PLANET', mode: 'dark', style: 'plasma_circuit',
      boardBg: 0x130820, boardBorder: 0x76ff03, boardPulse: 0xff5722,
      trayBg: 0x1e0e30, trayBorder: 0x76ff03, slotBg: 0x12081e, slotBorder: 0xff5722,
      empty: sw(0x251238, 0x40215e, 0x12081f, 0x2f1847, 0x0a0412),
      colors: {
        1: sw(0x76ff03, 0xc7ff96, 0x378f00, 0x9eff4d, 0x123300),
        2: sw(0xff5722, 0xffaa8c, 0xa62600, 0xff7e54, 0x3d0d00),
        3: sw(0xff29c3, 0xff9be3, 0xa10878, 0xff66d4, 0x38022a),
        4: sw(0x00e5ff, 0x99f6ff, 0x008094, 0x5cefff, 0x002d36),
        5: sw(0xffee32, 0xfff799, 0xa89800, 0xfff366, 0x3b3500),
        6: sw(0x9d5cff, 0xd4b5ff, 0x5621ad, 0xb885ff, 0x1f0a42),
      },
      core: CORE_SWATCH, gold: GOLD_SWATCH, highlightColor: 0xe6ffcc,
    },
    ui: {
      appBg: 0x0b0514, cabinetBg: 0x160a24, cabinetBorder: 0x76ff03,
      hudPanelBg: 0x201033, hudPanelBorder: 0x76ff03, hudBannerBg: 0x12081f,
      accentPrimary: 0x76ff03, accentSecondary: 0xff5722, accentGold: 0xffee32,
      textPrimary: 0xf3ffe8, textMuted: 0xa98fc7,
    },
    background: {
      scene: 'ringed_planet', motion: 'planet_spores',
      skyTop: 0x10051f, skyMid: 0x250d3d, skyBottom: 0x140821, horizonColor: 0x33124d,
      primaryGlow: 0x76ff03, secondaryGlow: 0xff5722, particlePrimary: 0xb2ff59, particleSecondary: 0xff8a65,
    },
    audio: { scale: 'chromatic_sci', waveform: 'square' },
  },
};

export function getThemeDefinition(id: ThemeId, mode: ThemeMode = DEFAULT_THEME_MODE): ThemeDefinition {
  return mode === 'light' ? LIGHT_THEME_REGISTRY[id] : THEME_REGISTRY[id];
}

export function getNextThemeId(current: ThemeId): ThemeId {
  const index = THEME_IDS.indexOf(current);
  return THEME_IDS[(index + 1) % THEME_IDS.length]!;
}

export function toCssHex(color: number): string {
  const clamped = (Math.floor(color) & 0xffffff) >>> 0;
  return `#${clamped.toString(16).padStart(6, '0')}`;
}

function mixUint32(value: number): number {
  let h = value >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0; return (h ^ (h >>> 16)) >>> 0;
}

function buildSeededCycle(cycleIndex: number, seed: number, forbiddenFirst: ThemeId | null): ThemeId[] {
  const bag: ThemeId[] = [...THEME_IDS];
  let state = mixUint32((seed >>> 0) ^ Math.imul(cycleIndex + 1, 0x9e3779b1));
  for (let i = bag.length - 1; i > 0; i -= 1) {
    state = mixUint32(state + i + 0x6d2b79f5); const j = state % (i + 1);
    const tmp = bag[i]!; bag[i] = bag[j]!; bag[j] = tmp;
  }
  if (forbiddenFirst !== null && bag[0] === forbiddenFirst) { const tmp = bag[0]!; bag[0] = bag[1]!; bag[1] = tmp; }
  return bag;
}

/** Deterministic stage-to-theme mapping: visits all 5 themes per cycle and never repeats stage N-1. */
export function resolveStageTheme(stageNumber: number, seed: number): ThemeId {
  const zeroBased = Math.max(1, Math.floor(stageNumber)) - 1;
  const targetCycle = Math.floor(zeroBased / THEME_IDS.length);
  const slotInCycle = zeroBased % THEME_IDS.length;
  let prevCycleLast: ThemeId | null = null; let cycle: ThemeId[] = [];
  for (let c = 0; c <= targetCycle; c += 1) { cycle = buildSeededCycle(c, seed, prevCycleLast); prevCycleLast = cycle[cycle.length - 1]!; }
  return cycle[slotInCycle]!;
}

/** Selects the theme for a stage while guarding against repeating `previousThemeId`. */
export function selectStageTheme(stageNumber: number, seed: number, previousThemeId?: ThemeId | null): ThemeId {
  const resolved = resolveStageTheme(stageNumber, seed);
  return previousThemeId && resolved === previousThemeId ? getNextThemeId(resolved) : resolved;
}

/** Resolves stage theme respecting user's Theme Selector preference (`AUTO` or pinned `ThemeId`). */
export function resolveThemeForStage(
  preference: ThemePreference, stageNumber: number, seed: number, previousThemeId?: ThemeId | null,
): ThemeId {
  return preference === 'AUTO' ? selectStageTheme(stageNumber, seed, previousThemeId) : preference;
}
