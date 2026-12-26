import { DEFAULT_LANGUAGE, getUiStrings, type Language } from '../shared/i18n';
import type { StageIntroModel } from './hudModel';

const BACKDROP_ARM_DELAY_MS = 180;
const KEY_ARM_DELAY_MS = 120;

export interface StageIntroOverlayController {
  readonly show: (model: StageIntroModel, lang?: Language) => void;
  readonly dismiss: () => void;
  readonly isVisible: () => boolean;
  readonly setLanguage: (lang: Language) => void;
  readonly destroy: () => void;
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

/**
 * Manual Stage Intro Ready overlay:
 * Displays stage/boss/difficulty, objective goal + rule, Mystery reveal & active Boost/Pact modifiers,
 * and keeps the board & timer paused until the player taps START STAGE, taps backdrop, or presses Space/Enter.
 */
export function createStageIntroOverlay(
  onStartStage: () => void,
  mountParent: HTMLElement = document.body,
): StageIntroOverlayController {
  const abort = new AbortController();
  const { signal } = abort;
  let currentLang: Language = DEFAULT_LANGUAGE;
  let visible = false;
  let openedAtMs = 0;

  const backdrop = el('div', 'stage-intro');
  backdrop.hidden = true;
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');

  const card = el('div', 'stage-intro__card');
  const badgeRow = el('div', 'stage-intro__badges');
  const stageEl = el('div', 'stage-intro__stage');
  const intensityEl = el('div', 'stage-intro__intensity');
  const themeEl = el('div', 'stage-intro__theme');
  badgeRow.append(stageEl, intensityEl, themeEl);

  const titleEl = el('div', 'stage-intro__title');
  const goalEl = el('div', 'stage-intro__goal');
  const ruleEl = el('p', 'stage-intro__rule');
  const noticesEl = el('div', 'stage-intro__notices');
  noticesEl.hidden = true;

  const mysteryEl = el('div', 'stage-intro__mystery');
  mysteryEl.hidden = true;

  const modsBox = el('div', 'stage-intro__mods');
  modsBox.hidden = true;
  const modsHeadingEl = el('div', 'stage-intro__mods-head');
  const modsListEl = el('div', 'stage-intro__mods-list');
  modsBox.append(modsHeadingEl, modsListEl);

  const startBtn = el('button', 'crt-btn crt-btn--primary stage-intro__start-btn');
  startBtn.type = 'button';
  const readyHintEl = el('div', 'stage-intro__ready-hint');
  const skipEl = el('div', 'stage-intro__skip');

  card.append(badgeRow, titleEl, goalEl, ruleEl, noticesEl, mysteryEl, modsBox, startBtn, readyHintEl, skipEl);
  backdrop.append(card);
  mountParent.appendChild(backdrop);

  const applyStaticLabels = (lang: Language): void => {
    currentLang = lang;
    const ui = getUiStrings(lang);
    modsHeadingEl.textContent = ui.introModifiersLabel;
    startBtn.textContent = ui.introStartBtn;
    readyHintEl.textContent = ui.introReadyHint;
    skipEl.textContent = ui.introTapToPlay;
  };

  const commitStart = (notify: boolean): void => {
    if (!visible) return;
    visible = false;
    backdrop.hidden = true;
    if (notify) onStartStage();
  };

  startBtn.addEventListener(
    'click',
    (event: MouseEvent) => {
      event.stopPropagation();
      commitStart(true);
    },
    { signal },
  );

  backdrop.addEventListener(
    'click',
    () => {
      if (!visible || performance.now() - openedAtMs < BACKDROP_ARM_DELAY_MS) return;
      commitStart(true);
    },
    { signal },
  );

  window.addEventListener(
    'keydown',
    (event: KeyboardEvent) => {
      if (!visible || event.ctrlKey || event.metaKey || event.altKey) return;
      if (performance.now() - openedAtMs < KEY_ARM_DELAY_MS) return;
      if (event.code === 'Space' || event.code === 'Enter') {
        event.preventDefault();
        event.stopImmediatePropagation();
        commitStart(true);
      }
    },
    { signal, capture: true },
  );

  applyStaticLabels(DEFAULT_LANGUAGE);

  return {
    show(model: StageIntroModel, lang?: Language): void {
      if (lang) applyStaticLabels(lang);
      const ui = getUiStrings(currentLang);
      stageEl.textContent = model.stageLabel;
      intensityEl.textContent = model.stageIntensityLabel;
      intensityEl.className = `stage-intro__intensity stage-intro__intensity--${model.stageIntensity.toLowerCase()}`;
      themeEl.textContent = model.themeName;
      titleEl.textContent = model.objectiveTitle;
      goalEl.textContent = model.objectiveGoal;
      ruleEl.textContent = model.objectiveRule;

      noticesEl.replaceChildren();
      if (model.boardNotices.length > 0) {
        for (const notice of model.boardNotices) {
          noticesEl.appendChild(el('span', 'stage-intro__notice-pill', notice));
        }
        noticesEl.hidden = false;
      } else {
        noticesEl.hidden = true;
      }

      if (model.mysteryRevealText) {
        mysteryEl.textContent = model.mysteryRevealText;
        mysteryEl.hidden = false;
      } else {
        mysteryEl.hidden = true;
      }

      modsListEl.replaceChildren();
      if (model.activeModifierChips.length > 0) {
        for (const chip of model.activeModifierChips) {
          const item = el('div', chip.kind === 'pact' ? 'stage-intro__mod-chip stage-intro__mod-chip--pact' : 'stage-intro__mod-chip stage-intro__mod-chip--boost');
          item.appendChild(el('div', 'stage-intro__mod-title', chip.title));
          item.appendChild(el('div', 'stage-intro__mod-pro', chip.kind === 'pact' ? `${ui.introProPrefix}: ${chip.proDetail}` : chip.proDetail));
          if (chip.conDetail) {
            item.appendChild(el('div', 'stage-intro__mod-con', `${ui.introConPrefix}: ${chip.conDetail}`));
          }
          modsListEl.appendChild(item);
        }
        modsBox.hidden = false;
      } else {
        modsBox.hidden = true;
      }

      card.style.setProperty('--intro-accent', model.themeAccentHex);
      card.style.setProperty('--intro-secondary', model.themeSecondaryHex);
      card.style.setProperty('--intro-gold', model.themeGoldHex);
      card.style.setProperty('--intro-bg-top', model.themeBgTopHex);
      card.style.setProperty('--intro-bg-bottom', model.themeBgBottomHex);
      card.className = model.isBossStage ? 'stage-intro__card stage-intro__card--boss' : 'stage-intro__card';

      openedAtMs = performance.now();
      visible = true;
      backdrop.hidden = false;
    },
    dismiss: () => commitStart(false),
    isVisible: () => visible,
    setLanguage: applyStaticLabels,
    destroy(): void {
      commitStart(false);
      abort.abort();
      backdrop.remove();
    },
  };
}
