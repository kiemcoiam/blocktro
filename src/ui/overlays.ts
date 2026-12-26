import { DEFAULT_SETTINGS, type AppSettings } from '../platform/storage';
import {
  DEFAULT_LANGUAGE, formatPauseMeta, formatSeedMeta, getDifficultyHint, getDifficultyLabel,
  getNextLanguage, getUiStrings, type Language,
} from '../shared/i18n';
import type { DifficultyMode } from '../shared/types';
import type { RunOverModel, StageIntroModel } from './hudModel';
import './overlays.css';

const STAGE_INTRO_DURATION_MS = 1350;

export type BooleanSettingKey = 'crtEnabled' | 'sfxMuted' | 'bgmMuted';
export interface TitleOverlayPayload {
  readonly bestScore: number;
  readonly bestStage?: number;
  readonly difficulty?: DifficultyMode;
  readonly seedValue?: string;
}
export interface PauseOverlayPayload {
  readonly stageNumber: number; readonly runScore: number; readonly seed: number;
  readonly difficulty?: DifficultyMode; readonly settings: AppSettings; readonly fromTitle: boolean;
}
export interface GameOverlaysCallbacks {
  readonly onPlay: (rawSeed: string) => void;
  readonly onSelectDifficulty?: (difficulty: DifficultyMode) => void;
  readonly onOpenSettingsFromTitle: () => void;
  readonly onResume: () => void;
  readonly onRestartRun: () => void;
  readonly onReturnTitle: () => void;
  readonly onNewRun: () => void;
  readonly onToggleSetting: (key: BooleanSettingKey, nextValue: boolean) => void;
  readonly onChangeLanguage: (nextLanguage: Language) => void;
  readonly onStageIntroDone: () => void;
}
export interface GameOverlaysController {
  setLanguage: (lang: Language) => void;
  showTitle: (payload: TitleOverlayPayload) => void;
  showStageIntro: (model: StageIntroModel) => void;
  dismissStageIntro: () => void;
  isStageIntroVisible: () => boolean;
  showPause: (payload: PauseOverlayPayload) => void;
  updatePauseSettings: (settings: AppSettings) => void;
  showRunOver: (model: RunOverModel) => void;
  hideModal: () => void;
  destroy: () => void;
}

interface ToggleRowHandle {
  readonly button: HTMLButtonElement;
  setLabel: (text: string) => void;
  setChecked: (checked: boolean, onText: string, offText: string) => void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function makeBtn(className: string, text: string, onClick: () => void, signal: AbortSignal): HTMLButtonElement {
  const btn = el('button', className, text);
  btn.type = 'button';
  btn.addEventListener('click', onClick, { signal });
  return btn;
}

function createToggle(onClick: () => void, signal: AbortSignal): ToggleRowHandle {
  const button = makeBtn('crt-toggle-row', '', onClick, signal);
  button.setAttribute('role', 'switch');
  const labelSpan = el('span');
  const pill = el('span', 'crt-toggle-pill crt-toggle-pill--on', 'ON');
  button.append(labelSpan, pill);
  return {
    button,
    setLabel: (text: string) => { labelSpan.textContent = text; },
    setChecked(checked: boolean, onText: string, offText: string): void {
      button.setAttribute('aria-checked', String(checked));
      pill.textContent = checked ? onText : offText;
      pill.className = checked ? 'crt-toggle-pill crt-toggle-pill--on' : 'crt-toggle-pill--off crt-toggle-pill';
    },
  };
}

function createStatBox(gold = false): { readonly box: HTMLDivElement; readonly labelEl: HTMLDivElement; readonly value: HTMLDivElement } {
  const box = el('div', 'crt-stat-box');
  const labelEl = el('div', 'crt-stat-label');
  const value = el('div', gold ? 'crt-stat-value crt-stat-value--gold' : 'crt-stat-value', '0');
  box.append(labelEl, value);
  return { box, labelEl, value };
}

/** Lightweight bilingual EN/VI Retro CRT overlays kept `hidden` during active play for 60fps Zero-GC. */
export function createGameOverlays(callbacks: GameOverlaysCallbacks, mountParent: HTMLElement = document.body): GameOverlaysController {
  const abort = new AbortController();
  const { signal } = abort;
  let currentLang: Language = DEFAULT_LANGUAGE;
  let currentDiff: DifficultyMode = 'NORMAL';
  let curSettings: AppSettings = { ...DEFAULT_SETTINGS };
  let lastPausePayload: PauseOverlayPayload | null = null;
  let lastRunOverSeed: number | null = null;
  let lastRunOverDiff: DifficultyMode = 'NORMAL';

  const modalBackdrop = el('div', 'crt-overlay');
  modalBackdrop.hidden = true;
  modalBackdrop.setAttribute('role', 'dialog'); modalBackdrop.setAttribute('aria-modal', 'true');
  const panel = el('section', 'crt-panel');
  modalBackdrop.append(panel);

  // 1. Title View
  const titleView = el('div', 'crt-view'); titleView.hidden = true;
  const titleTagline = el('p', 'crt-tagline');
  const titleBestScoreStat = createStatBox(true);
  const titleBestStageStat = createStatBox(false);
  const titleStatGrid = el('div', 'crt-stat-grid crt-stat-grid--two');
  titleStatGrid.append(titleBestScoreStat.box, titleBestStageStat.box);
  const diffBox = el('div', 'crt-diff-box');
  const diffRow = el('div', 'crt-diff-row');
  const diffNormalBtn = makeBtn('crt-diff-btn', 'NORMAL', () => { currentDiff = 'NORMAL'; syncDiffUI(); callbacks.onSelectDifficulty?.('NORMAL'); }, signal);
  const diffHardBtn = makeBtn('crt-diff-btn', 'HARD', () => { currentDiff = 'HARD'; syncDiffUI(); callbacks.onSelectDifficulty?.('HARD'); }, signal);
  const diffHintEl = el('p', 'crt-diff-hint');
  diffRow.append(diffNormalBtn, diffHardBtn);
  diffBox.append(diffRow, diffHintEl);
  const seedRow = el('label', 'crt-seed-row');
  const seedLabelEl = el('span', 'crt-seed-label');
  const seedInput = el('input', 'crt-seed-input');
  seedInput.type = 'text'; seedInput.maxLength = 24; seedInput.autocomplete = 'off'; seedInput.spellcheck = false;
  seedInput.addEventListener('keydown', (e: KeyboardEvent) => { if (e.code === 'Enter') { e.preventDefault(); callbacks.onPlay(seedInput.value); } }, { signal });
  seedRow.append(seedLabelEl, seedInput);
  const playBtn = makeBtn('crt-btn crt-btn--primary', '', () => callbacks.onPlay(seedInput.value), signal);
  const settingsBtn = makeBtn('crt-btn crt-btn--secondary', '', callbacks.onOpenSettingsFromTitle, signal);
  const titleActions = el('div', 'crt-actions'); titleActions.append(playBtn, settingsBtn);
  titleView.append(el('h1', 'crt-logo', 'BLOCKTRO'), titleTagline, titleStatGrid, diffBox, seedRow, titleActions);

  // 2. Pause / Settings View
  const pauseView = el('div', 'crt-view'); pauseView.hidden = true;
  const pauseHeading = el('h2', 'crt-heading');
  const pauseMeta = el('p', 'crt-meta');
  const langBtn = makeBtn('crt-toggle-row', '', () => callbacks.onChangeLanguage(getNextLanguage(curSettings.language)), signal);
  const langLabelSpan = el('span');
  const langPill = el('span', 'crt-lang-pill');
  const langEnSeg = el('span', 'crt-lang-seg', 'EN');
  const langViSeg = el('span', 'crt-lang-seg', 'VI');
  langPill.append(langEnSeg, el('span', 'crt-lang-sep', '/'), langViSeg);
  langBtn.append(langLabelSpan, langPill);
  const crtToggle = createToggle(() => callbacks.onToggleSetting('crtEnabled', !curSettings.crtEnabled), signal);
  const sfxToggle = createToggle(() => callbacks.onToggleSetting('sfxMuted', !curSettings.sfxMuted), signal);
  const bgmToggle = createToggle(() => callbacks.onToggleSetting('bgmMuted', !curSettings.bgmMuted), signal);
  const settingsBox = el('div', 'crt-settings');
  settingsBox.append(langBtn, crtToggle.button, sfxToggle.button, bgmToggle.button);
  const resumeBtn = makeBtn('crt-btn crt-btn--primary', '', callbacks.onResume, signal);
  const restartBtn = makeBtn('crt-btn crt-btn--secondary', '', callbacks.onRestartRun, signal);
  const pauseTitleBtn = makeBtn('crt-btn crt-btn--ghost', '', callbacks.onReturnTitle, signal);
  const pauseActions = el('div', 'crt-actions'); pauseActions.append(resumeBtn, restartBtn, pauseTitleBtn);
  pauseView.append(pauseHeading, pauseMeta, settingsBox, pauseActions);

  // 3. Run Over View
  const runOverView = el('div', 'crt-view'); runOverView.hidden = true;
  const runOverHeading = el('h2', 'crt-heading crt-heading--danger');
  const failBadge = el('span', 'crt-badge crt-badge--reason');
  const newBestBadge = el('span', 'crt-badge crt-badge--best'); newBestBadge.hidden = true;
  const newBestStageBadge = el('span', 'crt-badge crt-badge--stage'); newBestStageBadge.hidden = true;
  const finalScoreStat = createStatBox(true);
  const stageReachedStat = createStatBox();
  const bestScoreStat = createStatBox(true);
  const overGrid = el('div', 'crt-stat-grid'); overGrid.append(finalScoreStat.box, stageReachedStat.box, bestScoreStat.box);
  const overSeedMeta = el('p', 'crt-meta');
  const newRunBtn = makeBtn('crt-btn crt-btn--primary', '', callbacks.onNewRun, signal);
  const overTitleBtn = makeBtn('crt-btn crt-btn--ghost', '', callbacks.onReturnTitle, signal);
  const overActions = el('div', 'crt-actions'); overActions.append(newRunBtn, overTitleBtn);
  runOverView.append(runOverHeading, failBadge, newBestBadge, newBestStageBadge, overGrid, overSeedMeta, overActions);
  panel.append(titleView, pauseView, runOverView);

  // 4. Stage Intro Banner
  const introBackdrop = el('div', 'stage-intro'); introBackdrop.hidden = true;
  const introCard = el('div', 'stage-intro__card');
  const introStageEl = el('div', 'stage-intro__stage');
  const introThemeEl = el('div', 'stage-intro__theme');
  const introTitleEl = el('div', 'stage-intro__title');
  const introGoalEl = el('div', 'stage-intro__goal');
  const introSkipEl = el('div', 'stage-intro__skip');
  introCard.append(introStageEl, introThemeEl, introTitleEl, introGoalEl, introSkipEl);
  introBackdrop.append(introCard);
  mountParent.append(introBackdrop, modalBackdrop);

  let introVisible = false;
  let introTimerId: number | null = null;
  const clearIntroTimer = (): void => { if (introTimerId !== null) { window.clearTimeout(introTimerId); introTimerId = null; } };
  const dismissIntro = (notify: boolean): void => {
    clearIntroTimer();
    if (!introVisible) return;
    introVisible = false; introBackdrop.hidden = true;
    if (notify) callbacks.onStageIntroDone();
  };
  const hideAllViews = (): void => {
    titleView.hidden = true; pauseView.hidden = true; runOverView.hidden = true;
    panel.classList.remove('crt-panel--danger');
  };
  const syncDiffUI = (): void => {
    diffNormalBtn.textContent = getDifficultyLabel('NORMAL', currentLang);
    diffHardBtn.textContent = getDifficultyLabel('HARD', currentLang);
    diffNormalBtn.className = currentDiff === 'NORMAL' ? 'crt-diff-btn crt-diff-btn--normal-active' : 'crt-diff-btn';
    diffHardBtn.className = currentDiff === 'HARD' ? 'crt-diff-btn crt-diff-btn--hard-active' : 'crt-diff-btn';
    diffHintEl.textContent = getDifficultyHint(currentDiff, currentLang);
    diffHintEl.className = currentDiff === 'HARD' ? 'crt-diff-hint crt-diff-hint--hard' : 'crt-diff-hint';
  };
  const syncSettingsPills = (): void => {
    const ui = getUiStrings(currentLang);
    langEnSeg.className = curSettings.language === 'en' ? 'crt-lang-seg crt-lang-seg--active' : 'crt-lang-seg';
    langViSeg.className = curSettings.language === 'vi' ? 'crt-lang-seg crt-lang-seg--active' : 'crt-lang-seg';
    crtToggle.setChecked(curSettings.crtEnabled, ui.toggleOn, ui.toggleOff);
    sfxToggle.setChecked(!curSettings.sfxMuted, ui.toggleOn, ui.toggleOff);
    bgmToggle.setChecked(!curSettings.bgmMuted, ui.toggleOn, ui.toggleOff);
  };
  const applyLanguage = (lang: Language): void => {
    currentLang = lang;
    const ui = getUiStrings(lang);
    titleTagline.textContent = ui.titleTagline;
    titleBestScoreStat.labelEl.textContent = ui.titleBestLabel;
    titleBestStageStat.labelEl.textContent = ui.titleBestStageLabel;
    seedLabelEl.textContent = ui.seedLabel; seedInput.placeholder = ui.seedPlaceholder;
    playBtn.textContent = ui.btnPlay; settingsBtn.textContent = ui.btnSettings;
    langLabelSpan.textContent = ui.settingLanguage;
    crtToggle.setLabel(ui.settingCrt); sfxToggle.setLabel(ui.settingSfx); bgmToggle.setLabel(ui.settingBgm);
    restartBtn.textContent = ui.btnRestartRun; pauseTitleBtn.textContent = ui.btnTitleScreen;
    if (lastPausePayload) {
      pauseHeading.textContent = lastPausePayload.fromTitle ? ui.settingsHeading : ui.pauseHeading;
      pauseMeta.textContent = formatPauseMeta(lastPausePayload.stageNumber, lastPausePayload.runScore, lastPausePayload.seed, lang, lastPausePayload.difficulty);
      resumeBtn.textContent = lastPausePayload.fromTitle ? ui.btnBack : ui.btnResume;
    } else {
      pauseHeading.textContent = ui.pauseHeading; resumeBtn.textContent = ui.btnResume;
    }
    runOverHeading.textContent = ui.runOverHeading; newBestBadge.textContent = ui.badgeNewBest;
    newBestStageBadge.textContent = ui.badgeNewBestStage;
    finalScoreStat.labelEl.textContent = ui.statFinal; stageReachedStat.labelEl.textContent = ui.statStage;
    bestScoreStat.labelEl.textContent = ui.statBest; newRunBtn.textContent = ui.btnNewRun;
    overTitleBtn.textContent = ui.btnTitleScreen; introSkipEl.textContent = ui.introTapToPlay;
    if (lastRunOverSeed !== null) overSeedMeta.textContent = formatSeedMeta(lastRunOverSeed, lang, lastRunOverDiff);
    syncDiffUI(); syncSettingsPills();
  };
  const applySettings = (s: AppSettings): void => {
    curSettings = s;
    if (s.language !== currentLang) applyLanguage(s.language);
    else syncSettingsPills();
  };

  applyLanguage(DEFAULT_LANGUAGE);
  introBackdrop.addEventListener('pointerdown', () => dismissIntro(true), { signal });

  return {
    setLanguage: applyLanguage,
    showTitle(payload: TitleOverlayPayload): void {
      dismissIntro(false); hideAllViews();
      if (payload.difficulty) currentDiff = payload.difficulty;
      titleBestScoreStat.value.textContent = String(payload.bestScore);
      titleBestStageStat.value.textContent = payload.bestStage && payload.bestStage > 0 ? String(payload.bestStage) : '-';
      if (payload.seedValue !== undefined) seedInput.value = payload.seedValue;
      syncDiffUI(); titleView.hidden = false; modalBackdrop.hidden = false;
    },
    showStageIntro(model: StageIntroModel): void {
      clearIntroTimer();
      introStageEl.textContent = model.stageLabel; introThemeEl.textContent = model.themeName;
      introTitleEl.textContent = model.objectiveTitle; introGoalEl.textContent = model.objectiveGoal;
      introCard.style.setProperty('--intro-accent', model.themeAccentHex);
      introCard.style.setProperty('--intro-secondary', model.themeSecondaryHex);
      introCard.style.setProperty('--intro-gold', model.themeGoldHex);
      introCard.style.setProperty('--intro-bg-top', model.themeBgTopHex);
      introCard.style.setProperty('--intro-bg-bottom', model.themeBgBottomHex);
      introCard.className = model.isBossStage ? 'stage-intro__card stage-intro__card--boss' : 'stage-intro__card';
      introVisible = true; introBackdrop.hidden = false;
      introTimerId = window.setTimeout(() => dismissIntro(true), STAGE_INTRO_DURATION_MS);
    },
    dismissStageIntro: () => dismissIntro(false),
    isStageIntroVisible: () => introVisible,
    showPause(payload: PauseOverlayPayload): void {
      dismissIntro(false); hideAllViews();
      lastPausePayload = payload; curSettings = payload.settings;
      applyLanguage(payload.settings.language);
      pauseMeta.hidden = payload.fromTitle;
      restartBtn.hidden = payload.fromTitle; pauseTitleBtn.hidden = payload.fromTitle;
      pauseView.hidden = false; modalBackdrop.hidden = false;
    },
    updatePauseSettings: applySettings,
    showRunOver(model: RunOverModel): void {
      dismissIntro(false); hideAllViews(); lastRunOverSeed = model.seed; lastRunOverDiff = model.difficulty;
      panel.classList.add('crt-panel--danger');
      failBadge.textContent = model.failReasonLabel; newBestBadge.hidden = !model.isNewBest;
      newBestStageBadge.hidden = !model.isNewBestStage;
      finalScoreStat.value.textContent = String(model.finalScore);
      stageReachedStat.value.textContent = `${model.stageReached} / ${model.bestStage}`;
      bestScoreStat.value.textContent = String(model.bestScore);
      overSeedMeta.textContent = formatSeedMeta(model.seed, currentLang, model.difficulty);
      runOverView.hidden = false; modalBackdrop.hidden = false;
    },
    hideModal(): void { modalBackdrop.hidden = true; hideAllViews(); },
    destroy(): void { clearIntroTimer(); abort.abort(); introBackdrop.remove(); modalBackdrop.remove(); },
  };
}
