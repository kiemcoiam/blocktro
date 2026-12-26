import type { AppSettings } from '../platform/storage';
import type { RunOverModel, StageIntroModel } from './hudModel';
import './overlays.css';

const STAGE_INTRO_DURATION_MS = 1350;

export interface TitleOverlayPayload { readonly bestScore: number; readonly seedValue?: string; }
export interface PauseOverlayPayload {
  readonly stageNumber: number; readonly runScore: number; readonly seed: number;
  readonly settings: AppSettings; readonly fromTitle: boolean;
}
export interface GameOverlaysCallbacks {
  readonly onPlay: (rawSeed: string) => void;
  readonly onOpenSettingsFromTitle: () => void;
  readonly onResume: () => void;
  readonly onRestartRun: () => void;
  readonly onReturnTitle: () => void;
  readonly onNewRun: () => void;
  readonly onToggleSetting: (key: keyof AppSettings, nextValue: boolean) => void;
  readonly onStageIntroDone: () => void;
}
export interface GameOverlaysController {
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

function createToggle(label: string, onClick: () => void, signal: AbortSignal): { readonly button: HTMLButtonElement; setChecked: (v: boolean) => void } {
  const button = makeBtn('crt-toggle-row', undefined as unknown as string, onClick, signal);
  button.textContent = '';
  button.setAttribute('role', 'switch');
  const pill = el('span', 'crt-toggle-pill crt-toggle-pill--on', 'ON');
  button.append(el('span', undefined, label), pill);
  return {
    button,
    setChecked(checked: boolean): void {
      button.setAttribute('aria-checked', String(checked));
      pill.textContent = checked ? 'ON' : 'OFF';
      pill.className = checked ? 'crt-toggle-pill crt-toggle-pill--on' : 'crt-toggle-pill crt-toggle-pill--off';
    },
  };
}

function createStatBox(label: string, gold = false): { readonly box: HTMLDivElement; readonly value: HTMLDivElement } {
  const box = el('div', 'crt-stat-box');
  const value = el('div', gold ? 'crt-stat-value crt-stat-value--gold' : 'crt-stat-value', '0');
  box.append(el('div', 'crt-stat-label', label), value);
  return { box, value };
}

/** Lightweight English-only Retro CRT overlays kept `hidden` during active play for 60fps Zero-GC. */
export function createGameOverlays(callbacks: GameOverlaysCallbacks, mountParent: HTMLElement = document.body): GameOverlaysController {
  const abort = new AbortController();
  const { signal } = abort;

  const modalBackdrop = el('div', 'crt-overlay');
  modalBackdrop.hidden = true;
  modalBackdrop.setAttribute('role', 'dialog');
  modalBackdrop.setAttribute('aria-modal', 'true');
  const panel = el('section', 'crt-panel');
  modalBackdrop.append(panel);

  // 1. Title View
  const titleView = el('div', 'crt-view');
  titleView.hidden = true;
  const titleBestVal = el('div', 'crt-stat-value crt-stat-value--gold', '0');
  const titleBestCard = el('div', 'crt-stat-card');
  titleBestCard.append(el('div', 'crt-stat-label', 'BEST SCORE'), titleBestVal);
  const seedRow = el('label', 'crt-seed-row');
  const seedInput = el('input', 'crt-seed-input');
  seedInput.type = 'text'; seedInput.placeholder = 'RANDOM SEED'; seedInput.maxLength = 24;
  seedInput.autocomplete = 'off'; seedInput.spellcheck = false;
  seedInput.addEventListener('keydown', (e: KeyboardEvent) => { if (e.code === 'Enter') { e.preventDefault(); callbacks.onPlay(seedInput.value); } }, { signal });
  seedRow.append(el('span', 'crt-seed-label', 'SEED'), seedInput);
  const titleActions = el('div', 'crt-actions');
  titleActions.append(
    makeBtn('crt-btn crt-btn--primary', 'PLAY', () => callbacks.onPlay(seedInput.value), signal),
    makeBtn('crt-btn crt-btn--secondary', 'SETTINGS', callbacks.onOpenSettingsFromTitle, signal),
  );
  titleView.append(el('h1', 'crt-logo', 'BLOCKTRO'), el('p', 'crt-tagline', '8×8 ROGUELITE BLOCK PUZZLE'), titleBestCard, seedRow, titleActions);

  // 2. Pause / Settings View
  const pauseView = el('div', 'crt-view');
  pauseView.hidden = true;
  const pauseHeading = el('h2', 'crt-heading', 'PAUSED');
  const pauseMeta = el('p', 'crt-meta', '');
  let curSettings: AppSettings = { crtEnabled: true, sfxMuted: false, bgmMuted: false };
  const crtToggle = createToggle('CRT SCANLINES', () => callbacks.onToggleSetting('crtEnabled', !curSettings.crtEnabled), signal);
  const sfxToggle = createToggle('SFX AUDIO', () => callbacks.onToggleSetting('sfxMuted', !curSettings.sfxMuted), signal);
  const bgmToggle = createToggle('BGM MUSIC', () => callbacks.onToggleSetting('bgmMuted', !curSettings.bgmMuted), signal);
  const settingsBox = el('div', 'crt-settings');
  settingsBox.append(crtToggle.button, sfxToggle.button, bgmToggle.button);
  const resumeBtn = makeBtn('crt-btn crt-btn--primary', 'RESUME', callbacks.onResume, signal);
  const restartBtn = makeBtn('crt-btn crt-btn--secondary', 'RESTART RUN', callbacks.onRestartRun, signal);
  const pauseTitleBtn = makeBtn('crt-btn crt-btn--ghost', 'TITLE SCREEN', callbacks.onReturnTitle, signal);
  const pauseActions = el('div', 'crt-actions');
  pauseActions.append(resumeBtn, restartBtn, pauseTitleBtn);
  pauseView.append(pauseHeading, pauseMeta, settingsBox, pauseActions);

  // 3. Run Over View
  const runOverView = el('div', 'crt-view');
  runOverView.hidden = true;
  const failBadge = el('span', 'crt-badge crt-badge--reason', 'NO VALID MOVES');
  const newBestBadge = el('span', 'crt-badge crt-badge--best', 'NEW BEST!');
  newBestBadge.hidden = true;
  const finalScoreStat = createStatBox('FINAL', true);
  const stageReachedStat = createStatBox('STAGE');
  const bestScoreStat = createStatBox('BEST', true);
  const overGrid = el('div', 'crt-stat-grid');
  overGrid.append(finalScoreStat.box, stageReachedStat.box, bestScoreStat.box);
  const overSeedMeta = el('p', 'crt-meta', '');
  const overActions = el('div', 'crt-actions');
  overActions.append(
    makeBtn('crt-btn crt-btn--primary', 'NEW RUN', callbacks.onNewRun, signal),
    makeBtn('crt-btn crt-btn--ghost', 'TITLE SCREEN', callbacks.onReturnTitle, signal),
  );
  runOverView.append(el('h2', 'crt-heading crt-heading--danger', 'RUN OVER'), failBadge, newBestBadge, overGrid, overSeedMeta, overActions);
  panel.append(titleView, pauseView, runOverView);

  // 4. Stage Intro Banner
  const introBackdrop = el('div', 'stage-intro');
  introBackdrop.hidden = true;
  const introCard = el('div', 'stage-intro__card');
  const introStageEl = el('div', 'stage-intro__stage', 'STAGE 1');
  const introThemeEl = el('div', 'stage-intro__theme', 'DEEP SPACE');
  const introTitleEl = el('div', 'stage-intro__title', 'SCORE RUSH');
  const introGoalEl = el('div', 'stage-intro__goal', 'REACH 600 PTS');
  introCard.append(introStageEl, introThemeEl, introTitleEl, introGoalEl, el('div', 'stage-intro__skip', 'TAP TO PLAY'));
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
  const applySettings = (s: AppSettings): void => {
    curSettings = s;
    crtToggle.setChecked(s.crtEnabled); sfxToggle.setChecked(!s.sfxMuted); bgmToggle.setChecked(!s.bgmMuted);
  };
  introBackdrop.addEventListener('pointerdown', () => dismissIntro(true), { signal });

  return {
    showTitle(payload: TitleOverlayPayload): void {
      dismissIntro(false); hideAllViews();
      titleBestVal.textContent = String(payload.bestScore);
      if (payload.seedValue !== undefined) seedInput.value = payload.seedValue;
      titleView.hidden = false; modalBackdrop.hidden = false;
    },
    showStageIntro(model: StageIntroModel): void {
      clearIntroTimer();
      introStageEl.textContent = model.stageLabel;
      introThemeEl.textContent = model.themeName;
      introTitleEl.textContent = model.objectiveTitle;
      introGoalEl.textContent = model.objectiveGoal;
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
      pauseHeading.textContent = payload.fromTitle ? 'SETTINGS' : 'PAUSED';
      pauseMeta.hidden = payload.fromTitle;
      pauseMeta.textContent = `STAGE ${payload.stageNumber}  •  TOTAL ${payload.runScore}  •  SEED ${payload.seed}`;
      resumeBtn.textContent = payload.fromTitle ? 'BACK' : 'RESUME';
      restartBtn.hidden = payload.fromTitle; pauseTitleBtn.hidden = payload.fromTitle;
      applySettings(payload.settings);
      pauseView.hidden = false; modalBackdrop.hidden = false;
    },
    updatePauseSettings: applySettings,
    showRunOver(model: RunOverModel): void {
      dismissIntro(false); hideAllViews();
      panel.classList.add('crt-panel--danger');
      failBadge.textContent = model.failReasonLabel; newBestBadge.hidden = !model.isNewBest;
      finalScoreStat.value.textContent = String(model.finalScore);
      stageReachedStat.value.textContent = String(model.stageReached);
      bestScoreStat.value.textContent = String(model.bestScore);
      overSeedMeta.textContent = `SEED ${model.seed}`;
      runOverView.hidden = false; modalBackdrop.hidden = false;
    },
    hideModal(): void { modalBackdrop.hidden = true; hideAllViews(); },
    destroy(): void { clearIntroTimer(); abort.abort(); introBackdrop.remove(); modalBackdrop.remove(); },
  };
}
