import { DEFAULT_SETTINGS, type AppSettings } from '../platform/storage';
import {
  DEFAULT_LANGUAGE, formatPauseMeta, formatSeedMeta, getBuffText,
  getNextLanguage, getUiStrings, type Language,
} from '../shared/i18n';
import { getLeaderboardStrings } from '../shared/leaderboardI18n';
import type { BuffStack, DifficultyMode, GameMode, ThemePreference } from '../shared/types';
import { getNextThemeMode, type ThemeMode } from '../themes/themeRegistry';
import type { RunOverModel, StageIntroModel } from './hudModel';
import { createStageIntroOverlay } from './stageIntroOverlay';
import { createThemeSelectorView } from './themeSelectorView';
import { createTitleModeView, type TitleOverlayPayload } from './titleModeView';
import './overlays.css';

export type { TitleOverlayPayload };
export type BooleanSettingKey = 'crtEnabled' | 'sfxMuted' | 'bgmMuted' | 'voiceMuted';

export interface PauseOverlayPayload {
  readonly stageNumber: number; readonly runScore: number; readonly seed: number;
  readonly gameMode?: GameMode; readonly difficulty?: DifficultyMode;
  readonly settings: AppSettings; readonly fromTitle: boolean;
  readonly ownedStacks?: readonly BuffStack[];
}
export interface GameOverlaysCallbacks {
  readonly onPlay: (rawSeed: string) => void; readonly onSelectGameMode?: (mode: GameMode) => void;
  readonly onSelectDifficulty?: (difficulty: DifficultyMode) => void; readonly onOpenSettingsFromTitle: () => void;
  readonly onOpenLeaderboard?: () => void; readonly onShareSeed?: () => Promise<string> | void;
  readonly onResume: () => void; readonly onRestartRun: () => void; readonly onReturnTitle: () => void; readonly onNewRun: () => void;
  readonly onToggleSetting: (key: BooleanSettingKey, nextValue: boolean) => void;
  readonly onChangeLanguage: (nextLanguage: Language) => void; readonly onChangeThemeMode?: (nextMode: ThemeMode) => void;
  readonly onChangeThemePreference?: (nextPref: ThemePreference) => void; readonly onStageIntroDone: () => void;
}
export interface GameOverlaysController {
  setLanguage: (lang: Language) => void; showTitle: (payload: TitleOverlayPayload) => void;
  showStageIntro: (model: StageIntroModel) => void; dismissStageIntro: () => void; isStageIntroVisible: () => boolean;
  showPause: (payload: PauseOverlayPayload) => void; updatePauseSettings: (settings: AppSettings) => void;
  showRunOver: (model: RunOverModel) => void; setRunOverSubmitStatus: (text: string | null, ok?: boolean) => void;
  hideModal: () => void; destroy: () => void;
}

interface ToggleRowHandle {
  readonly button: HTMLButtonElement;
  setLabel: (text: string) => void;
  setChecked: (checked: boolean, onText: string, offText: string) => void;
}

const formatScore = (n: number): string => Math.max(0, Math.round(n)).toLocaleString('en-US');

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
  let curSettings: AppSettings = { ...DEFAULT_SETTINGS };
  let lastPausePayload: PauseOverlayPayload | null = null;
  let lastRunOverModel: RunOverModel | null = null;

  const stageIntro = createStageIntroOverlay(callbacks.onStageIntroDone, mountParent);

  const modalBackdrop = el('div', 'crt-overlay');
  modalBackdrop.hidden = true;
  modalBackdrop.setAttribute('role', 'dialog'); modalBackdrop.setAttribute('aria-modal', 'true');
  const panel = el('section', 'crt-panel');
  modalBackdrop.append(panel);

  // 1. Title View
  const titleView = createTitleModeView({
    onPlay: callbacks.onPlay,
    onSelectGameMode: callbacks.onSelectGameMode,
    onSelectDifficulty: callbacks.onSelectDifficulty,
    onOpenSettings: callbacks.onOpenSettingsFromTitle,
    onOpenLeaderboard: callbacks.onOpenLeaderboard,
  }, signal);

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

  const themeBtn = makeBtn('crt-toggle-row', '', () => callbacks.onChangeThemeMode?.(getNextThemeMode(curSettings.themeMode)), signal);
  const themeLabelSpan = el('span');
  const themePill = el('span', 'crt-lang-pill');
  const themeDarkSeg = el('span', 'crt-lang-seg', 'DARK');
  const themeLightSeg = el('span', 'crt-lang-seg', 'LIGHT');
  themePill.append(themeDarkSeg, el('span', 'crt-lang-sep', '/'), themeLightSeg);
  themeBtn.append(themeLabelSpan, themePill);

  const themeSelector = createThemeSelectorView((pref) => callbacks.onChangeThemePreference?.(pref), signal);
  const crtToggle = createToggle(() => callbacks.onToggleSetting('crtEnabled', !curSettings.crtEnabled), signal);
  const sfxToggle = createToggle(() => callbacks.onToggleSetting('sfxMuted', !curSettings.sfxMuted), signal);
  const bgmToggle = createToggle(() => callbacks.onToggleSetting('bgmMuted', !curSettings.bgmMuted), signal);
  const voiceToggle = createToggle(() => callbacks.onToggleSetting('voiceMuted', !curSettings.voiceMuted), signal);
  const pauseRelicsBox = el('div', 'crt-relics'); pauseRelicsBox.hidden = true;
  const settingsBox = el('div', 'crt-settings');
  settingsBox.append(langBtn, themeBtn, themeSelector.root, crtToggle.button, sfxToggle.button, bgmToggle.button, voiceToggle.button);
  const resumeBtn = makeBtn('crt-btn crt-btn--primary', '', callbacks.onResume, signal);
  const restartBtn = makeBtn('crt-btn crt-btn--secondary', '', callbacks.onRestartRun, signal);
  const pauseTitleBtn = makeBtn('crt-btn crt-btn--ghost', '', callbacks.onReturnTitle, signal);
  const pauseActions = el('div', 'crt-actions'); pauseActions.append(resumeBtn, restartBtn, pauseTitleBtn);
  pauseView.append(pauseHeading, pauseMeta, pauseRelicsBox, settingsBox, pauseActions);

  // 3. Run Over View
  const runOverView = el('div', 'crt-view'); runOverView.hidden = true;
  const runOverHeading = el('h2', 'crt-heading crt-heading--danger');
  const failBadge = el('span', 'crt-badge crt-badge--reason');
  const newBestBadge = el('span', 'crt-badge crt-badge--best'); newBestBadge.hidden = true;
  const newBestStageBadge = el('span', 'crt-badge crt-badge--stage'); newBestStageBadge.hidden = true;
  const dailyOfficialBadge = el('span', 'crt-badge crt-badge--stage'); dailyOfficialBadge.hidden = true;
  const submitStatusBadge = el('span', 'crt-badge crt-badge--sync'); submitStatusBadge.hidden = true;
  const finalScoreStat = createStatBox(true);
  const midStat = createStatBox();
  const bestScoreStat = createStatBox(true);
  const overGrid = el('div', 'crt-stat-grid'); overGrid.append(finalScoreStat.box, midStat.box, bestScoreStat.box);
  const overSeedMeta = el('p', 'crt-meta');
  const newRunBtn = makeBtn('crt-btn crt-btn--primary', '', callbacks.onNewRun, signal);
  const overLeaderboardBtn = makeBtn('crt-btn crt-btn--secondary', '', () => callbacks.onOpenLeaderboard?.(), signal);
  const shareSeedBtn = makeBtn('crt-btn crt-btn--secondary', '', () => {
    const res = callbacks.onShareSeed?.();
    if (res && typeof (res as Promise<string>).then === 'function') {
      void (res as Promise<string>).then((toast) => {
        if (toast) {
          shareSeedBtn.textContent = toast;
          setTimeout(() => { shareSeedBtn.textContent = getLeaderboardStrings(currentLang).btnShareSeed; }, 1800);
        }
      });
    }
  }, signal);
  const overSocialRow = el('div', 'crt-actions-row'); overSocialRow.append(overLeaderboardBtn, shareSeedBtn);
  const overTitleBtn = makeBtn('crt-btn crt-btn--ghost', '', callbacks.onReturnTitle, signal);
  const overActions = el('div', 'crt-actions'); overActions.append(newRunBtn, overSocialRow, overTitleBtn);
  runOverView.append(runOverHeading, failBadge, newBestBadge, newBestStageBadge, dailyOfficialBadge, submitStatusBadge, overGrid, overSeedMeta, overActions);
  panel.append(titleView.root, pauseView, runOverView);
  mountParent.appendChild(modalBackdrop);

  const hideAllViews = (): void => {
    titleView.root.hidden = true; pauseView.hidden = true; runOverView.hidden = true;
    panel.classList.remove('crt-panel--danger');
  };
  const syncSettingsPills = (): void => {
    const ui = getUiStrings(currentLang);
    langEnSeg.className = curSettings.language === 'en' ? 'crt-lang-seg crt-lang-seg--active' : 'crt-lang-seg';
    langViSeg.className = curSettings.language === 'vi' ? 'crt-lang-seg crt-lang-seg--active' : 'crt-lang-seg';
    themeDarkSeg.className = curSettings.themeMode === 'dark' ? 'crt-lang-seg crt-lang-seg--active' : 'crt-lang-seg';
    themeLightSeg.className = curSettings.themeMode === 'light' ? 'crt-lang-seg crt-lang-seg--active' : 'crt-lang-seg';
    themeSelector.sync(curSettings.themePreference, curSettings.themeMode, currentLang);
    crtToggle.setChecked(curSettings.crtEnabled, ui.toggleOn, ui.toggleOff);
    sfxToggle.setChecked(!curSettings.sfxMuted, ui.toggleOn, ui.toggleOff);
    bgmToggle.setChecked(!curSettings.bgmMuted, ui.toggleOn, ui.toggleOff);
    voiceToggle.setChecked(!curSettings.voiceMuted, ui.toggleOn, ui.toggleOff);
  };
  const renderPauseRelics = (stacks: readonly BuffStack[] | undefined, fromTitle: boolean, lang: Language): void => {
    pauseRelicsBox.replaceChildren();
    if (fromTitle || !stacks || stacks.length === 0) { pauseRelicsBox.hidden = true; return; }
    for (const s of stacks) {
      const t = getBuffText(s.id, lang);
      const row = el('div', 'crt-relic-item');
      row.append(el('span', 'crt-relic-name', `${t.name} ${lang === 'vi' ? `Cấp ${s.level}` : `Lv.${s.level}`}`), el('span', 'crt-relic-desc', t.description));
      pauseRelicsBox.appendChild(row);
    }
    pauseRelicsBox.hidden = false;
  };
  const syncRunOverMeta = (model: RunOverModel, lang: Language): void => {
    const ui = getUiStrings(lang);
    midStat.labelEl.textContent = model.gameMode === 'CLASSIC' ? ui.statLines : ui.statStage;
    let meta = formatSeedMeta(model.seed, lang, model.difficulty, model.gameMode);
    if (model.gameMode === 'DAILY' && !model.isDailyOfficialRun && model.dailyOfficialScore !== null) {
      meta = `${meta}  •  ${ui.dailyOfficialLabel}: ${formatScore(model.dailyOfficialScore)}`;
    }
    overSeedMeta.textContent = meta;
  };
  const applyLanguage = (lang: Language): void => {
    currentLang = lang;
    titleView.setLanguage(lang); stageIntro.setLanguage(lang);
    const ui = getUiStrings(lang);
    langLabelSpan.textContent = ui.settingLanguage; themeLabelSpan.textContent = ui.settingThemeMode;
    themeDarkSeg.textContent = ui.themeDark; themeLightSeg.textContent = ui.themeLight;
    crtToggle.setLabel(ui.settingCrt); sfxToggle.setLabel(ui.settingSfx); bgmToggle.setLabel(ui.settingBgm); voiceToggle.setLabel(ui.settingVoice);
    restartBtn.textContent = ui.btnRestartRun; pauseTitleBtn.textContent = ui.btnTitleScreen;
    if (lastPausePayload) {
      pauseHeading.textContent = lastPausePayload.fromTitle ? ui.settingsHeading : ui.pauseHeading;
      pauseMeta.textContent = formatPauseMeta(lastPausePayload.stageNumber, lastPausePayload.runScore, lastPausePayload.seed, lang, lastPausePayload.difficulty, lastPausePayload.gameMode);
      resumeBtn.textContent = lastPausePayload.fromTitle ? ui.btnBack : ui.btnResume;
      renderPauseRelics(lastPausePayload.ownedStacks, lastPausePayload.fromTitle, lang);
    } else {
      pauseHeading.textContent = ui.pauseHeading; resumeBtn.textContent = ui.btnResume;
    }
    runOverHeading.textContent = ui.runOverHeading; newBestBadge.textContent = ui.badgeNewBest;
    newBestStageBadge.textContent = ui.badgeNewBestStage; dailyOfficialBadge.textContent = ui.badgeDailyOfficial;
    finalScoreStat.labelEl.textContent = ui.statFinal; midStat.labelEl.textContent = ui.statStage;
    bestScoreStat.labelEl.textContent = ui.statBest; newRunBtn.textContent = ui.btnNewRun;
    const lbUi = getLeaderboardStrings(lang);
    overLeaderboardBtn.textContent = lbUi.btnOpenLeaderboard; shareSeedBtn.textContent = lbUi.btnShareSeed;
    overTitleBtn.textContent = ui.btnTitleScreen;
    if (lastRunOverModel) syncRunOverMeta(lastRunOverModel, lang);
    syncSettingsPills();
  };
  const applySettings = (s: AppSettings): void => {
    curSettings = s;
    if (s.language !== currentLang) applyLanguage(s.language);
    else syncSettingsPills();
  };

  applyLanguage(DEFAULT_LANGUAGE);

  return {
    setLanguage: applyLanguage,
    showTitle(payload: TitleOverlayPayload): void {
      stageIntro.dismiss(); hideAllViews();
      titleView.show(payload); titleView.root.hidden = false; modalBackdrop.hidden = false;
    },
    showStageIntro(model: StageIntroModel): void { stageIntro.show(model, currentLang); },
    dismissStageIntro: () => stageIntro.dismiss(),
    isStageIntroVisible: () => stageIntro.isVisible(),
    showPause(payload: PauseOverlayPayload): void {
      stageIntro.dismiss(); hideAllViews();
      lastPausePayload = payload; curSettings = payload.settings;
      applyLanguage(payload.settings.language);
      pauseMeta.hidden = payload.fromTitle;
      restartBtn.hidden = payload.fromTitle; pauseTitleBtn.hidden = payload.fromTitle;
      pauseView.hidden = false; modalBackdrop.hidden = false;
    },
    updatePauseSettings: applySettings,
    showRunOver(model: RunOverModel): void {
      stageIntro.dismiss(); hideAllViews(); lastRunOverModel = model;
      panel.classList.add('crt-panel--danger');
      failBadge.textContent = model.failReasonLabel;
      newBestBadge.hidden = !model.isNewBest;
      newBestStageBadge.hidden = !model.isNewBestStage;
      dailyOfficialBadge.hidden = !(model.gameMode === 'DAILY' && model.isDailyOfficialRun);
      submitStatusBadge.hidden = true;
      finalScoreStat.value.textContent = formatScore(model.finalScore);
      midStat.value.textContent = model.gameMode === 'CLASSIC' ? String(model.linesCleared) : `${model.stageReached} / ${model.bestStage}`;
      bestScoreStat.value.textContent = formatScore(model.bestScore);
      syncRunOverMeta(model, currentLang);
      runOverView.hidden = false; modalBackdrop.hidden = false;
    },
    setRunOverSubmitStatus(text: string | null, ok = true): void {
      if (!text) { submitStatusBadge.hidden = true; return; }
      submitStatusBadge.textContent = text;
      submitStatusBadge.className = ok ? 'crt-badge crt-badge--sync-ok' : 'crt-badge crt-badge--sync';
      submitStatusBadge.hidden = false;
    },
    hideModal(): void { modalBackdrop.hidden = true; hideAllViews(); },
    destroy(): void { stageIntro.destroy(); abort.abort(); modalBackdrop.remove(); },
  };
}
