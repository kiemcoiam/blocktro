import { getDailyChallengeInfo, type DailyChallengeInfo } from '../core/gameModes';
import type { ClassicRecord, DailyRecord } from '../platform/storage';
import {
  DEFAULT_LANGUAGE,
  formatDailySeedLine,
  getDifficultyHint,
  getDifficultyLabel,
  getGameModeHint,
  getGameModeLabel,
  getUiStrings,
  type Language,
} from '../shared/i18n';
import { getLeaderboardStrings } from '../shared/leaderboardI18n';
import type { DifficultyMode, GameMode } from '../shared/types';

export interface TitleOverlayPayload {
  readonly bestScore: number;
  readonly bestStage?: number;
  readonly difficulty?: DifficultyMode;
  readonly gameMode?: GameMode;
  readonly classicRecord?: ClassicRecord;
  readonly dailyInfo?: DailyChallengeInfo;
  readonly dailyRecord?: DailyRecord | null;
  readonly seedValue?: string;
}

export interface TitleModeViewCallbacks {
  readonly onPlay: (rawSeed: string) => void;
  readonly onSelectGameMode?: (mode: GameMode) => void;
  readonly onSelectDifficulty?: (difficulty: DifficultyMode) => void;
  readonly onOpenSettings: () => void;
  readonly onOpenLeaderboard?: () => void;
}

export interface TitleModeViewHandle {
  readonly root: HTMLDivElement;
  show: (payload: TitleOverlayPayload) => void;
  setLanguage: (lang: Language) => void;
}

const formatNum = (n: number): string => Math.max(0, Math.round(n)).toLocaleString('en-US');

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

function makeStat(gold = false) {
  const box = el('div', 'crt-stat-box');
  const labelEl = el('div', 'crt-stat-label');
  const valueEl = el('div', gold ? 'crt-stat-value crt-stat-value--gold' : 'crt-stat-value', '0');
  box.append(labelEl, valueEl);
  return { box, labelEl, valueEl };
}

export function createTitleModeView(callbacks: TitleModeViewCallbacks, signal: AbortSignal): TitleModeViewHandle {
  let lang: Language = DEFAULT_LANGUAGE;
  let gameMode: GameMode = 'ROGUELITE';
  let difficulty: DifficultyMode = 'NORMAL';
  let lastPayload: TitleOverlayPayload = { bestScore: 0, bestStage: 0, difficulty: 'NORMAL', gameMode: 'ROGUELITE' };

  const root = el('div', 'crt-view');
  root.hidden = true;
  const tagline = el('p', 'crt-tagline');

  const modeRow = el('div', 'crt-mode-row');
  const modeBtns: Record<GameMode, HTMLButtonElement> = {
    ROGUELITE: makeBtn('crt-mode-btn', 'ROGUELITE', () => selectMode('ROGUELITE'), signal),
    CLASSIC: makeBtn('crt-mode-btn', 'CLASSIC', () => selectMode('CLASSIC'), signal),
    DAILY: makeBtn('crt-mode-btn', 'DAILY', () => selectMode('DAILY'), signal),
  };
  modeRow.append(modeBtns.ROGUELITE, modeBtns.CLASSIC, modeBtns.DAILY);

  const statA = makeStat(true);
  const statB = makeStat(false);
  const statGrid = el('div', 'crt-stat-grid crt-stat-grid--two');
  statGrid.append(statA.box, statB.box);

  const diffBox = el('div', 'crt-diff-box');
  const diffRow = el('div', 'crt-diff-row');
  const diffNormalBtn = makeBtn('crt-diff-btn', 'NORMAL', () => {
    difficulty = 'NORMAL'; syncView(); callbacks.onSelectDifficulty?.('NORMAL');
  }, signal);
  const diffHardBtn = makeBtn('crt-diff-btn', 'HARD', () => {
    difficulty = 'HARD'; syncView(); callbacks.onSelectDifficulty?.('HARD');
  }, signal);
  const diffHintEl = el('p', 'crt-diff-hint');
  diffRow.append(diffNormalBtn, diffHardBtn);
  diffBox.append(diffRow, diffHintEl);

  const modeHintEl = el('p', 'crt-diff-hint');
  modeHintEl.hidden = true;

  const dailyCard = el('div', 'crt-daily-card');
  dailyCard.hidden = true;
  const dailySeedEl = el('div', 'crt-daily-seed');
  const dailyStatusEl = el('span', 'crt-daily-pill');
  dailyCard.append(dailySeedEl, dailyStatusEl);

  const seedRow = el('label', 'crt-seed-row');
  const seedLabelEl = el('span', 'crt-seed-label');
  const seedInput = el('input', 'crt-seed-input');
  seedInput.type = 'text'; seedInput.maxLength = 24; seedInput.autocomplete = 'off'; seedInput.spellcheck = false;
  seedInput.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.code === 'Enter') { e.preventDefault(); e.stopPropagation(); callbacks.onPlay(seedInput.value); }
  }, { signal });
  seedRow.append(seedLabelEl, seedInput);

  const playBtn = makeBtn('crt-btn crt-btn--primary', '', () => callbacks.onPlay(seedInput.value), signal);
  const leaderboardBtn = makeBtn('crt-btn crt-btn--secondary', '', () => callbacks.onOpenLeaderboard?.(), signal);
  const settingsBtn = makeBtn('crt-btn crt-btn--ghost', '', callbacks.onOpenSettings, signal);
  const secondaryRow = el('div', 'crt-actions-row');
  secondaryRow.append(leaderboardBtn, settingsBtn);
  const actions = el('div', 'crt-actions');
  actions.append(playBtn, secondaryRow);

  root.append(el('h1', 'crt-logo', 'BLOCKTRO'), tagline, modeRow, statGrid, diffBox, modeHintEl, dailyCard, seedRow, actions);

  function selectMode(next: GameMode): void {
    gameMode = next;
    syncView();
    callbacks.onSelectGameMode?.(next);
  }

  function syncView(): void {
    const ui = getUiStrings(lang);
    tagline.textContent = ui.titleTagline;
    seedLabelEl.textContent = ui.seedLabel;
    seedInput.placeholder = ui.seedPlaceholder;
    playBtn.textContent = ui.btnPlay;
    leaderboardBtn.textContent = getLeaderboardStrings(lang).btnOpenLeaderboard;
    settingsBtn.textContent = ui.btnSettings;

    (['ROGUELITE', 'CLASSIC', 'DAILY'] as const).forEach((m) => {
      modeBtns[m].textContent = getGameModeLabel(m, lang);
      modeBtns[m].className = m === gameMode ? `crt-mode-btn crt-mode-btn--active crt-mode-btn--${m.toLowerCase()}` : 'crt-mode-btn';
    });

    diffNormalBtn.textContent = getDifficultyLabel('NORMAL', lang);
    diffHardBtn.textContent = getDifficultyLabel('HARD', lang);
    diffNormalBtn.className = difficulty === 'NORMAL' ? 'crt-diff-btn crt-diff-btn--normal-active' : 'crt-diff-btn';
    diffHardBtn.className = difficulty === 'HARD' ? 'crt-diff-btn crt-diff-btn--hard-active' : 'crt-diff-btn';
    diffHintEl.textContent = getDifficultyHint(difficulty, lang);
    diffHintEl.className = difficulty === 'HARD' ? 'crt-diff-hint crt-diff-hint--hard' : 'crt-diff-hint';

    diffBox.hidden = gameMode !== 'ROGUELITE';
    modeHintEl.hidden = gameMode !== 'CLASSIC';
    dailyCard.hidden = gameMode !== 'DAILY';
    seedRow.hidden = gameMode === 'DAILY';

    if (gameMode === 'CLASSIC') {
      const rec = lastPayload.classicRecord ?? { bestScore: 0, bestLines: 0, bestCombo: 0 };
      statA.labelEl.textContent = ui.titleBestLabel;
      statA.valueEl.textContent = formatNum(rec.bestScore);
      statB.labelEl.textContent = ui.classicBestLinesLabel;
      statB.valueEl.textContent = rec.bestLines > 0 ? String(rec.bestLines) : '-';
      modeHintEl.textContent = getGameModeHint('CLASSIC', lang);
    } else if (gameMode === 'DAILY') {
      const info = lastPayload.dailyInfo ?? getDailyChallengeInfo();
      const rec = lastPayload.dailyRecord ?? null;
      const hasOfficial = rec !== null && rec.officialScore !== null;
      statA.labelEl.textContent = ui.dailyOfficialLabel;
      statA.valueEl.textContent = hasOfficial ? formatNum(rec.officialScore!) : '--';
      statB.labelEl.textContent = ui.dailyTodayBestLabel;
      statB.valueEl.textContent = rec && rec.bestScore > 0 ? formatNum(rec.bestScore) : '-';
      dailySeedEl.textContent = formatDailySeedLine(info.displayDate, info.seed, lang);
      dailyStatusEl.textContent = hasOfficial ? ui.dailyPracticeBadge : ui.dailyOfficialReady;
      dailyStatusEl.className = hasOfficial ? 'crt-daily-pill crt-daily-pill--done' : 'crt-daily-pill crt-daily-pill--ready';
    } else {
      statA.labelEl.textContent = ui.titleBestLabel;
      statA.valueEl.textContent = formatNum(lastPayload.bestScore);
      statB.labelEl.textContent = ui.titleBestStageLabel;
      statB.valueEl.textContent = lastPayload.bestStage && lastPayload.bestStage > 0 ? String(lastPayload.bestStage) : '-';
    }
  }

  syncView();
  return {
    root,
    show(payload: TitleOverlayPayload): void {
      lastPayload = payload;
      if (payload.gameMode) gameMode = payload.gameMode;
      if (payload.difficulty) difficulty = payload.difficulty;
      if (payload.seedValue !== undefined) seedInput.value = payload.seedValue;
      syncView();
    },
    setLanguage(nextLang: Language): void {
      lang = nextLang;
      syncView();
    },
  };
}
