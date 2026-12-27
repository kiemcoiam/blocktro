import { DEFAULT_LANGUAGE, getThemeDisplayName, getUiStrings, type Language } from '../shared/i18n';
import type { ThemeId, ThemePreference } from '../shared/types';
import {
  DEFAULT_THEME_MODE,
  DEFAULT_THEME_PREFERENCE,
  THEME_IDS,
  getThemeDefinition,
  toCssHex,
  type ThemeMode,
} from '../themes/themeRegistry';

export interface ThemeSelectorHandle {
  readonly root: HTMLDivElement;
  sync: (preference: ThemePreference, mode: ThemeMode, lang: Language) => void;
}

function createNode<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * Compact 3x2 CRT Theme Selector (`AUTO` + 5 CRT themes with live color swatches).
 * Rendered inside Pause/Settings overlay (zero DOM updates during active gameplay).
 */
export function createThemeSelectorView(
  onSelect: (pref: ThemePreference) => void,
  signal: AbortSignal,
): ThemeSelectorHandle {
  const root = createNode('div', 'crt-theme-box');
  const header = createNode('div', 'crt-theme-head');
  const titleEl = createNode('span', 'crt-theme-title');
  const activeTag = createNode('span', 'crt-theme-active');
  header.append(titleEl, activeTag);

  const grid = createNode('div', 'crt-theme-grid');
  const options: readonly ThemePreference[] = ['AUTO', ...THEME_IDS];

  interface ChipRef {
    readonly pref: ThemePreference;
    readonly btn: HTMLButtonElement;
    readonly dotA: HTMLSpanElement;
    readonly dotB: HTMLSpanElement;
    readonly label: HTMLSpanElement;
  }

  const chips: ChipRef[] = options.map((pref) => {
    const btn = createNode('button', 'crt-theme-chip');
    btn.type = 'button';
    btn.addEventListener('click', () => onSelect(pref), { signal });
    const dots = createNode('span', 'crt-theme-dots');
    const dotA = createNode('span', 'crt-theme-dot');
    const dotB = createNode('span', 'crt-theme-dot');
    dots.append(dotA, dotB);
    const label = createNode('span', 'crt-theme-name');
    btn.append(dots, label);
    grid.appendChild(btn);
    return { pref, btn, dotA, dotB, label };
  });

  root.append(header, grid);

  const sync = (
    preference: ThemePreference = DEFAULT_THEME_PREFERENCE,
    mode: ThemeMode = DEFAULT_THEME_MODE,
    lang: Language = DEFAULT_LANGUAGE,
  ): void => {
    const ui = getUiStrings(lang);
    titleEl.textContent = ui.settingThemeSelect;
    activeTag.textContent = preference === 'AUTO' ? ui.themeAuto : getThemeDisplayName(preference, lang);

    for (const chip of chips) {
      const selected = chip.pref === preference;
      chip.btn.className = selected ? 'crt-theme-chip crt-theme-chip--active' : 'crt-theme-chip';
      chip.btn.setAttribute('aria-pressed', String(selected));
      if (chip.pref === 'AUTO') {
        chip.label.textContent = ui.themeAuto;
        chip.dotA.style.background = mode === 'light' ? '#006bb3' : '#3bf0ff';
        chip.dotB.style.background = mode === 'light' ? '#c91c63' : '#ffc857';
      } else {
        const def = getThemeDefinition(chip.pref as ThemeId, mode);
        chip.label.textContent = getThemeDisplayName(chip.pref as ThemeId, lang);
        chip.dotA.style.background = toCssHex(def.ui.accentPrimary);
        chip.dotB.style.background = toCssHex(def.ui.accentSecondary);
      }
    }
  };

  sync();
  return { root, sync };
}
