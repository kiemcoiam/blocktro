import type { ThemeId } from '../shared/types';
import type { ThemeDefinition, TileSwatch } from './themeRegistry';

export type ThemeMode = 'dark' | 'light';

export const DEFAULT_THEME_MODE: ThemeMode = 'dark';
export const SUPPORTED_THEME_MODES: readonly ThemeMode[] = Object.freeze(['dark', 'light']);

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'dark' || value === 'light';
}

export function getNextThemeMode(current: ThemeMode): ThemeMode {
  return current === 'dark' ? 'light' : 'dark';
}

const sw = (base: number, light: number, dark: number, core: number, border: number): TileSwatch => ({
  base, light, dark, core, border,
});

const LIGHT_CORE_SWATCH = sw(0xc47b0e, 0xffe082, 0x7a4704, 0xfff3c4, 0x3b2104);
const LIGHT_GOLD_SWATCH = sw(0xe39e00, 0xfff099, 0x996000, 0xfffbe0, 0x4a2c02);

/**
 * 5 Daylight Retro Poster / Handheld palettes for BLOCKTRO.
 * Warm cream/pastel paper tones (zero harsh #FFFFFF glare), recessed stone board grooves,
 * rich 3D ink tiles, and high-contrast dark typography for outdoor iPhone readability.
 */
export const LIGHT_THEME_REGISTRY: Readonly<Record<ThemeId, ThemeDefinition>> = {
  DEEP_SPACE: {
    id: 'DEEP_SPACE',
    mode: 'light',
    name: 'DEEP SPACE',
    subtitle: 'STAR CHART PAPER',
    tileStyle: 'crystal',
    palette: {
      id: 'DEEP_SPACE', mode: 'light', style: 'crystal',
      boardBg: 0xe3ddd0, boardBorder: 0x1c5d99, boardPulse: 0xc91c63,
      trayBg: 0xebe4d7, trayBorder: 0x1c5d99, slotBg: 0xdfd7c7, slotBorder: 0x6b7c99,
      empty: sw(0xd5cdbc, 0xf2ece0, 0xb2a791, 0xcbc2b0, 0x8e836e),
      colors: {
        1: sw(0x0077c8, 0x6bc4ff, 0x004a82, 0x2699e6, 0x052847),
        2: sw(0xd91e6b, 0xff82b5, 0x8f0d42, 0xf2468d, 0x450620),
        3: sw(0x6f2dbd, 0xb88cff, 0x44167d, 0x8f52db, 0x220942),
        4: sw(0x0f9d58, 0x6ee6a8, 0x076336, 0x2bc278, 0x04331c),
        5: sw(0xd98200, 0xffcc66, 0x8f5000, 0xf2a324, 0x472600),
        6: sw(0xd93829, 0xff948a, 0x8f1a10, 0xf25b4d, 0x470b06),
      },
      core: LIGHT_CORE_SWATCH, gold: LIGHT_GOLD_SWATCH, highlightColor: 0x006bb3,
    },
    ui: {
      appBg: 0xf4efe4, cabinetBg: 0xf8f3e8, cabinetBorder: 0x1c5d99,
      hudPanelBg: 0xfaf6ec, hudPanelBorder: 0x1c5d99, hudBannerBg: 0xede6d6,
      accentPrimary: 0x006bb3, accentSecondary: 0xc91c63, accentGold: 0xb86d00,
      textPrimary: 0x171d2e, textMuted: 0x525e7a,
    },
    background: {
      scene: 'nebula', motion: 'stars',
      skyTop: 0xf4efe4, skyMid: 0xeae3f2, skyBottom: 0xdfd8ea, horizonColor: 0xcbc2dc,
      primaryGlow: 0x2c7ec9, secondaryGlow: 0xd93b82, particlePrimary: 0x2468a8, particleSecondary: 0xc22b6e,
    },
    audio: { scale: 'pentatonic_minor', waveform: 'triangle' },
  },

  SOLAR_DESERT: {
    id: 'SOLAR_DESERT',
    mode: 'light',
    name: 'SOLAR DESERT',
    subtitle: 'TERRACOTTA POSTER',
    tileStyle: 'carved_stone',
    palette: {
      id: 'SOLAR_DESERT', mode: 'light', style: 'carved_stone',
      boardBg: 0xead8c0, boardBorder: 0xb84a14, boardPulse: 0xb86d00,
      trayBg: 0xf0e1cc, trayBorder: 0xb84a14, slotBg: 0xe3ceae, slotBorder: 0x9c6638,
      empty: sw(0xdcc5a6, 0xf5e8d5, 0xb89b76, 0xd1b794, 0x8f7350),
      colors: {
        1: sw(0xd94e14, 0xff9e70, 0x8c2a06, 0xf06e35, 0x471302),
        2: sw(0xc7840a, 0xffcf6b, 0x804f03, 0xe3a127, 0x402601),
        3: sw(0xbf262a, 0xff8084, 0x781014, 0xd9484c, 0x3d0608),
        4: sw(0x0e8c80, 0x6ce0d5, 0x06574f, 0x27b0a3, 0x032e2a),
        5: sw(0xbf2e6d, 0xff85ba, 0x7a1641, 0xdb4f8c, 0x3d0920),
        6: sw(0x5c8c0a, 0xb4de62, 0x375704, 0x7cad24, 0x1c2e02),
      },
      core: LIGHT_CORE_SWATCH, gold: LIGHT_GOLD_SWATCH, highlightColor: 0xb84a14,
    },
    ui: {
      appBg: 0xf7ebd9, cabinetBg: 0xfaf1e2, cabinetBorder: 0xb84a14,
      hudPanelBg: 0xfcf4e6, hudPanelBorder: 0xb84a14, hudBannerBg: 0xf0dfc7,
      accentPrimary: 0xb84a14, accentSecondary: 0xbf1f56, accentGold: 0xa66300,
      textPrimary: 0x291810, textMuted: 0x735240,
    },
    background: {
      scene: 'retro_sun', motion: 'dunes',
      skyTop: 0xf7ebd9, skyMid: 0xf2d6b3, skyBottom: 0xe6bf94, horizonColor: 0xc98a57,
      primaryGlow: 0xe05d22, secondaryGlow: 0xe89b1e, particlePrimary: 0xb5531a, particleSecondary: 0x9e6312,
    },
    audio: { scale: 'phrygian_warm', waveform: 'sawtooth' },
  },

  ABYSSAL_SEA: {
    id: 'ABYSSAL_SEA',
    mode: 'light',
    name: 'ABYSSAL SEA',
    subtitle: 'COASTAL REEF PAPER',
    tileStyle: 'coral_jade',
    palette: {
      id: 'ABYSSAL_SEA', mode: 'light', style: 'coral_jade',
      boardBg: 0xd6e8e3, boardBorder: 0x0c7c69, boardPulse: 0x0d74b8,
      trayBg: 0xe1f0ec, trayBorder: 0x0c7c69, slotBg: 0xc9e0da, slotBorder: 0x4c8a80,
      empty: sw(0xc1dbd4, 0xe8f5f1, 0x92b5ac, 0xb5d2ca, 0x6b9187),
      colors: {
        1: sw(0x0b8f74, 0x69e3c9, 0x055947, 0x26b598, 0x022e24),
        2: sw(0x0d74b8, 0x6ec2fa, 0x064875, 0x2996de, 0x03243b),
        3: sw(0xd6336c, 0xff8fb5, 0x8c1841, 0xf0568c, 0x450a1f),
        4: sw(0xcc8400, 0xffcf6e, 0x855200, 0xe8a425, 0x422800),
        5: sw(0x593cc9, 0xa994ff, 0x341f85, 0x7b5ee8, 0x1a0e45),
        6: sw(0x1f8f3b, 0x7ee697, 0x105922, 0x3db55b, 0x072e11),
      },
      core: LIGHT_CORE_SWATCH, gold: LIGHT_GOLD_SWATCH, highlightColor: 0x0b7a67,
    },
    ui: {
      appBg: 0xe8f4f0, cabinetBg: 0xeff8f5, cabinetBorder: 0x0c7c69,
      hudPanelBg: 0xf4faf8, hudPanelBorder: 0x0c7c69, hudBannerBg: 0xdbeee9,
      accentPrimary: 0x0a7865, accentSecondary: 0xc7265e, accentGold: 0xad6b00,
      textPrimary: 0x0f252c, textMuted: 0x426670,
    },
    background: {
      scene: 'abyss_rays', motion: 'bubbles',
      skyTop: 0xe8f4f0, skyMid: 0xd4ece7, skyBottom: 0xbeded9, horizonColor: 0x8bbdb7,
      primaryGlow: 0x109c84, secondaryGlow: 0x1c84c7, particlePrimary: 0x0d7d6a, particleSecondary: 0x156fa8,
    },
    audio: { scale: 'dorian_aqua', waveform: 'sine' },
  },

  MIDNIGHT_SKY: {
    id: 'MIDNIGHT_SKY',
    mode: 'light',
    name: 'MIDNIGHT SKY',
    subtitle: 'ASTRAL PARCHMENT',
    tileStyle: 'astral_brass',
    palette: {
      id: 'MIDNIGHT_SKY', mode: 'light', style: 'astral_brass',
      boardBg: 0xe2dcf0, boardBorder: 0x52359c, boardPulse: 0xb87400,
      trayBg: 0xebe6f5, trayBorder: 0x52359c, slotBg: 0xd8d0e8, slotBorder: 0x7768a3,
      empty: sw(0xcfc7e2, 0xefebf8, 0xa397bf, 0xc3b9d9, 0x7e729c),
      colors: {
        1: sw(0xc48500, 0xffd266, 0x7d5200, 0xe0a224, 0x402900),
        2: sw(0x6b38b8, 0xb894ff, 0x411c7a, 0x8b5cd9, 0x200c40),
        3: sw(0x1577a8, 0x72c6f0, 0x0b4b6b, 0x3398cc, 0x052536),
        4: sw(0xc92a65, 0xff87b2, 0x82143d, 0xe34f85, 0x40081d),
        5: sw(0x0e8f66, 0x6be0ba, 0x07593f, 0x29b387, 0x032e20),
        6: sw(0xd44926, 0xff9b82, 0x8a2810, 0xeb6c4c, 0x451206),
      },
      core: LIGHT_CORE_SWATCH, gold: LIGHT_GOLD_SWATCH, highlightColor: 0x52359c,
    },
    ui: {
      appBg: 0xf2eef7, cabinetBg: 0xf7f4fb, cabinetBorder: 0x52359c,
      hudPanelBg: 0xfaf8fd, hudPanelBorder: 0x52359c, hudBannerBg: 0xe7e1f2,
      accentPrimary: 0x52359c, accentSecondary: 0xc22560, accentGold: 0xa66c00,
      textPrimary: 0x1b1730, textMuted: 0x5c557a,
    },
    background: {
      scene: 'crescent_moon', motion: 'shooting_stars',
      skyTop: 0xf2eef7, skyMid: 0xe4def0, skyBottom: 0xd6cfe6, horizonColor: 0xb1a4cc,
      primaryGlow: 0xc48500, secondaryGlow: 0x6b38b8, particlePrimary: 0x996600, particleSecondary: 0x5d32a3,
    },
    audio: { scale: 'lydian_night', waveform: 'triangle' },
  },

  ALIEN_PLANET: {
    id: 'ALIEN_PLANET',
    mode: 'light',
    name: 'ALIEN PLANET',
    subtitle: 'XENO ZINE 1984',
    tileStyle: 'plasma_circuit',
    palette: {
      id: 'ALIEN_PLANET', mode: 'light', style: 'plasma_circuit',
      boardBg: 0xdfe8d2, boardBorder: 0x2e7d14, boardPulse: 0xd94312,
      trayBg: 0xe8efe0, trayBorder: 0x2e7d14, slotBg: 0xd3dfc3, slotBorder: 0x6a8552,
      empty: sw(0xccd8bc, 0xedf4e4, 0x9bb086, 0xc0cfa9, 0x768c61),
      colors: {
        1: sw(0x328c0a, 0x8ee063, 0x1d5904, 0x4fb322, 0x0d2e02),
        2: sw(0xd94312, 0xff9470, 0x8f2405, 0xf26435, 0x471002),
        3: sw(0xc4148b, 0xff78d2, 0x7d0857, 0xde3aa8, 0x40032c),
        4: sw(0x007c99, 0x5ecceb, 0x004d61, 0x1fa0bf, 0x002733),
        5: sw(0xb88c00, 0xffdb66, 0x755700, 0xd4a924, 0x3b2b00),
        6: sw(0x682cc4, 0xb58cff, 0x3f1580, 0x874de0, 0x1f0942),
      },
      core: LIGHT_CORE_SWATCH, gold: LIGHT_GOLD_SWATCH, highlightColor: 0x2e7d14,
    },
    ui: {
      appBg: 0xeef3e2, cabinetBg: 0xf4f8ec, cabinetBorder: 0x2e7d14,
      hudPanelBg: 0xf7faf0, hudPanelBorder: 0x2e7d14, hudBannerBg: 0xe2ebd4,
      accentPrimary: 0x27730f, accentSecondary: 0xc93a0e, accentGold: 0x9e7100,
      textPrimary: 0x1a2414, textMuted: 0x516346,
    },
    background: {
      scene: 'ringed_planet', motion: 'planet_spores',
      skyTop: 0xeef3e2, skyMid: 0xe0ebd0, skyBottom: 0xd1dfc2, horizonColor: 0xa397bd,
      primaryGlow: 0x2f8512, secondaryGlow: 0xd94312, particlePrimary: 0x2b7a10, particleSecondary: 0xc43b0e,
    },
    audio: { scale: 'chromatic_sci', waveform: 'square' },
  },
};

/**
 * Keeps neon accents untouched in DARK mode; deepens overly bright neon colors
 * (e.g. Relic badge accents from core) so they stay crisp & readable on LIGHT surfaces.
 */
export function resolveAccentForMode(color: number, mode: ThemeMode): number {
  if (mode === 'dark') return color;
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum <= 0.46) return color;
  const factor = Math.max(0.42, 0.44 / lum);
  const dr = Math.round(r * factor);
  const dg = Math.round(g * factor);
  const db = Math.round(b * factor);
  return (dr << 16) | (dg << 8) | db;
}

/** Syncs DOM theme class (`html.theme-light`), root background, and iPhone Safari `theme-color` meta tag. */
export function syncDomThemeMode(mode: ThemeMode, appBgHex: string): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('theme-light', mode === 'light');
  root.dataset.themeMode = mode;
  root.style.backgroundColor = appBgHex;
  if (document.body) document.body.style.backgroundColor = appBgHex;
  const appEl = document.getElementById('app');
  if (appEl) appEl.style.backgroundColor = appBgHex;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = appBgHex;
}
