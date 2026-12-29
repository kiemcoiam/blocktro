import { getRewardCardMeta } from '../core/buffs';
import {
  DEFAULT_LANGUAGE,
  formatBuffLevelBadge,
  formatBuffPickerSubtitle,
  formatBuffPickerTitle,
  getBuffText,
  getMysteryText,
  getPactText,
  getRewardCategoryLabel,
  getStageBoostText,
  getUiStrings,
  type Language,
} from '../shared/i18n';
import type { BuffId, BuffStack, MysteryCardId, PactId, RewardCardId, RewardOffer, StageBoostId } from '../shared/types';
import { getRewardIconSvg } from './rewardIcons';
import './buffPickerOverlay.css';

export interface BuffPickerShowPayload {
  readonly stageNumber: number;
  readonly stageBonus: number;
  readonly offers: readonly RewardOffer[];
  readonly ownedStacks: readonly BuffStack[];
  readonly language?: Language;
}

export interface BuffPickerCallbacks {
  readonly onPickReward: (cardId: RewardCardId) => void;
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

const CATEGORY_CLASS: Readonly<Record<RewardOffer['category'], string>> = {
  RELIC: 'buff-card--relic',
  STAGE_BOOST: 'buff-card--boost',
  MYSTERY: 'buff-card--mystery',
  PACT: 'buff-card--pact',
};

/**
 * Balatro-style 2x2 Reward Card Picker supporting 4 distinct categories:
 * Relic (permanent), Next-Stage Boost, Mystery (?), and Cursed Pact (+PRO / -CON).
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
  let activeOffers: readonly RewardOffer[] = [];
  let pickLocked = false;

  const hide = (): void => {
    if (!visible) return;
    visible = false;
    pickLocked = false;
    activeOffers = [];
    lastPayload = null;
    backdrop.hidden = true;
    cardsGrid.replaceChildren();
  };

  const commitPick = (cardId: RewardCardId): void => {
    if (!visible || pickLocked) return;
    pickLocked = true;
    hide();
    callbacks.onPickReward(cardId);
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
      const idx =
        event.code === 'Digit1' ? 0 : event.code === 'Digit2' ? 1 : event.code === 'Digit3' ? 2 : event.code === 'Digit4' ? 3 : -1;
      if (idx >= 0 && activeOffers[idx]) {
        event.preventDefault();
        commitPick(activeOffers[idx]!.cardId);
      }
    },
    { signal },
  );

  const buildCardNode = (offer: RewardOffer, index: number, payload: BuffPickerShowPayload, lang: Language): HTMLButtonElement => {
    const ui = getUiStrings(lang);
    const meta = getRewardCardMeta(offer.cardId);
    const card = el('button', `buff-card ${CATEGORY_CLASS[offer.category]}`);
    card.type = 'button';
    card.style.setProperty('--buff-accent', meta.accentHex);
    card.style.setProperty('--card-index', String(index));
    card.dataset.cardId = offer.cardId;
    card.dataset.category = offer.category;

    const topRow = el('div', 'buff-card__top');
    const catPill = el('span', 'buff-card__cat', getRewardCategoryLabel(offer.category, lang));
    topRow.appendChild(catPill);

    const makeIconBadge = (compact = false): HTMLDivElement => {
      const box = el('div', compact ? 'buff-card__icon buff-card__icon--sm' : 'buff-card__icon');
      box.innerHTML = getRewardIconSvg(offer.cardId);
      return box;
    };

    if (offer.category === 'RELIC') {
      const buffId = offer.cardId as BuffId;
      const text = getBuffText(buffId, lang);
      const lvl = findOwnedLevel(payload.ownedStacks, buffId);
      topRow.appendChild(el('span', 'buff-card__level', formatBuffLevelBadge(lvl, lang)));
      const footRow = el('div', 'buff-card__foot');
      footRow.append(el('span', 'buff-card__stack', text.stackHint), el('span', 'buff-card__hotkey', `[${index + 1}]`));
      card.append(topRow, makeIconBadge(), el('div', 'buff-card__name', text.name), el('p', 'buff-card__desc', text.description), footRow);
    } else if (offer.category === 'STAGE_BOOST') {
      const text = getStageBoostText(offer.cardId as StageBoostId, lang);
      topRow.appendChild(el('span', 'buff-card__tag', text.shortTag));
      const footRow = el('div', 'buff-card__foot');
      footRow.append(el('span', 'buff-card__stack', text.footHint), el('span', 'buff-card__hotkey', `[${index + 1}]`));
      card.append(topRow, makeIconBadge(), el('div', 'buff-card__name', text.name), el('p', 'buff-card__desc', text.description), footRow);
    } else if (offer.category === 'MYSTERY') {
      const text = getMysteryText(offer.cardId as MysteryCardId, lang);
      topRow.appendChild(el('span', 'buff-card__tag', text.shortTag));
      const emblem = makeIconBadge();
      emblem.classList.add('buff-card__icon--mystery');
      const footRow = el('div', 'buff-card__foot');
      footRow.append(el('span', 'buff-card__stack', text.footHint), el('span', 'buff-card__hotkey', `[${index + 1}]`));
      card.append(topRow, emblem, el('div', 'buff-card__name', text.name), el('p', 'buff-card__desc', text.description), footRow);
    } else {
      const text = getPactText(offer.cardId as PactId, lang);
      topRow.appendChild(el('span', 'buff-card__tag', text.shortTag));
      const pactHead = el('div', 'buff-card__pact-head');
      pactHead.append(makeIconBadge(true), el('div', 'buff-card__name', text.name));
      const pactBody = el('div', 'buff-card__pact-body');
      const proRow = el('div', 'buff-card__pro');
      proRow.append(el('span', 'buff-card__pact-prefix', ui.introProPrefix), el('span', '', text.proText));
      const conRow = el('div', 'buff-card__con');
      conRow.append(el('span', 'buff-card__pact-prefix', ui.introConPrefix), el('span', '', text.conText));
      pactBody.append(proRow, conRow);
      const footRow = el('div', 'buff-card__foot');
      footRow.append(el('span', 'buff-card__stack', lang === 'vi' ? 'Rủi ro cao' : 'High stakes'), el('span', 'buff-card__hotkey', `[${index + 1}]`));
      card.append(topRow, pactHead, pactBody, footRow);
    }

    card.addEventListener('click', () => commitPick(offer.cardId), { signal });
    return card;
  };

  const renderCards = (payload: BuffPickerShowPayload, lang: Language): void => {
    const ui = getUiStrings(lang);
    backdrop.setAttribute('aria-label', ui.buffAriaLabel);
    titleEl.textContent = formatBuffPickerTitle(payload.stageNumber, lang);
    subtitleEl.textContent = formatBuffPickerSubtitle(payload.stageBonus, lang);
    skipBtn.textContent = ui.buffSkip;

    const fragment = document.createDocumentFragment();
    for (let i = 0; i < payload.offers.length; i += 1) {
      fragment.appendChild(buildCardNode(payload.offers[i]!, i, payload, lang));
    }
    cardsGrid.replaceChildren(fragment);
  };

  const show = (payload: BuffPickerShowPayload): void => {
    currentLang = payload.language ?? currentLang;
    lastPayload = payload;
    activeOffers = payload.offers;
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
