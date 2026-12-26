import { getBuffDefinition } from '../core/buffs';
import {
  DEFAULT_LANGUAGE,
  formatBuffLevelBadge,
  formatBuffPickerSubtitle,
  formatBuffPickerTitle,
  getBuffText,
  getUiStrings,
  type Language,
} from '../shared/i18n';
import type { BuffId, BuffStack } from '../shared/types';
import './buffPickerOverlay.css';

export interface BuffPickerShowPayload {
  readonly stageNumber: number;
  readonly stageBonus: number;
  readonly choices: readonly BuffId[];
  readonly ownedStacks: readonly BuffStack[];
  readonly language?: Language;
}

export interface BuffPickerCallbacks {
  readonly onPickBuff: (buffId: BuffId) => void;
  readonly onSkip: () => void;
}

export interface BuffPickerOverlayController {
  readonly isVisible: () => boolean;
  setLanguage: (lang: Language) => void;
  show: (payload: BuffPickerShowPayload) => void;
  hide: () => void;
  destroy: () => void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function findOwnedLevel(stacks: readonly BuffStack[], id: BuffId): number {
  for (let i = 0; i < stacks.length; i += 1) {
    if (stacks[i]!.id === id) return stacks[i]!.level;
  }
  return 0;
}

/**
 * Lightweight Balatro-style Retro CRT modal for picking 1 of 3 Buff / Relic cards between stages.
 * Hidden during active gameplay so zero DOM work happens in the 60fps hot loop.
 */
export function createBuffPickerOverlay(
  callbacks: BuffPickerCallbacks,
  mountParent: HTMLElement = document.body,
): BuffPickerOverlayController {
  const abort = new AbortController();
  const { signal } = abort;
  let currentLang: Language = DEFAULT_LANGUAGE;
  let lastPayload: BuffPickerShowPayload | null = null;

  const backdrop = el('div', 'buff-overlay');
  backdrop.hidden = true;
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', getUiStrings(currentLang).buffAriaLabel);

  const panel = el('section', 'buff-panel');
  const titleEl = el('h2', 'buff-title', '');
  const subtitleEl = el('p', 'buff-subtitle', '');
  const cardsGrid = el('div', 'buff-cards');
  const skipBtn = el('button', 'buff-skip-btn', getUiStrings(currentLang).buffSkip);
  skipBtn.type = 'button';

  panel.append(titleEl, subtitleEl, cardsGrid, skipBtn);
  backdrop.append(panel);
  mountParent.appendChild(backdrop);

  let visible = false;
  let activeChoices: readonly BuffId[] = [];
  let pickLocked = false;

  const hide = (): void => {
    if (!visible) return;
    visible = false;
    pickLocked = false;
    activeChoices = [];
    lastPayload = null;
    backdrop.hidden = true;
    cardsGrid.replaceChildren();
  };

  const commitPick = (buffId: BuffId): void => {
    if (!visible || pickLocked) return;
    pickLocked = true;
    hide();
    callbacks.onPickBuff(buffId);
  };

  skipBtn.addEventListener(
    'click',
    () => {
      if (!visible || pickLocked) return;
      pickLocked = true;
      hide();
      callbacks.onSkip();
    },
    { signal },
  );

  window.addEventListener(
    'keydown',
    (event: KeyboardEvent) => {
      if (!visible || pickLocked || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code === 'Digit1' && activeChoices[0]) {
        event.preventDefault();
        commitPick(activeChoices[0]);
      } else if (event.code === 'Digit2' && activeChoices[1]) {
        event.preventDefault();
        commitPick(activeChoices[1]);
      } else if (event.code === 'Digit3' && activeChoices[2]) {
        event.preventDefault();
        commitPick(activeChoices[2]);
      }
    },
    { signal },
  );

  const renderCards = (payload: BuffPickerShowPayload, lang: Language): void => {
    const ui = getUiStrings(lang);
    backdrop.setAttribute('aria-label', ui.buffAriaLabel);
    titleEl.textContent = formatBuffPickerTitle(payload.stageNumber, lang);
    subtitleEl.textContent = formatBuffPickerSubtitle(payload.stageBonus, lang);
    skipBtn.textContent = ui.buffSkip;

    const fragment = document.createDocumentFragment();
    for (let i = 0; i < payload.choices.length; i += 1) {
      const buffId = payload.choices[i]!;
      const def = getBuffDefinition(buffId);
      const text = getBuffText(buffId, lang);
      const currentLevel = findOwnedLevel(payload.ownedStacks, buffId);

      const card = el('button', 'buff-card');
      card.type = 'button';
      card.style.setProperty('--buff-accent', def.accentHex);
      card.style.setProperty('--card-index', String(i));
      card.dataset.buffId = buffId;

      const topRow = el('div', 'buff-card__top');
      topRow.append(
        el('span', 'buff-card__tag', text.shortTag),
        el('span', 'buff-card__level', formatBuffLevelBadge(currentLevel, lang)),
      );

      const nameEl = el('div', 'buff-card__name', text.name);
      const descEl = el('p', 'buff-card__desc', text.description);
      const footRow = el('div', 'buff-card__foot');
      footRow.append(
        el('span', 'buff-card__stack', text.stackHint),
        el('span', 'buff-card__hotkey', `[${i + 1}]`),
      );

      card.append(topRow, nameEl, descEl, footRow);
      card.addEventListener('click', () => commitPick(buffId), { signal });
      fragment.appendChild(card);
    }

    cardsGrid.replaceChildren(fragment);
  };

  const show = (payload: BuffPickerShowPayload): void => {
    currentLang = payload.language ?? currentLang;
    lastPayload = payload;
    activeChoices = payload.choices;
    pickLocked = false;
    renderCards(payload, currentLang);
    visible = true;
    backdrop.hidden = false;
  };

  const setLanguage = (lang: Language): void => {
    currentLang = lang;
    const ui = getUiStrings(lang);
    backdrop.setAttribute('aria-label', ui.buffAriaLabel);
    skipBtn.textContent = ui.buffSkip;
    if (visible && lastPayload) renderCards(lastPayload, lang);
  };

  return {
    isVisible: () => visible,
    setLanguage,
    show,
    hide,
    destroy: () => {
      hide();
      abort.abort();
      backdrop.remove();
    },
  };
}
