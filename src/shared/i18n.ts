import {
  BUFF_TEXTS_I18N,
  DIFFICULTY_HINTS_I18N,
  DIFFICULTY_LABELS_I18N,
  FAIL_REASON_LABELS_I18N,
  GAME_MODE_HINTS_I18N,
  GAME_MODE_LABELS_I18N,
  OBJECTIVE_TITLES_I18N,
  STAGE_INTENSITY_LABELS_I18N,
  THEME_NAMES_I18N,
  UI_STRINGS,
  type BuffLocalizedText,
  type Language,
  type UiStrings,
} from './i18nCatalog';
import type { BuffId, DifficultyMode, GameMode, ObjectiveProgressState, ObjectiveType, RunFailReason, StageIntensity, ThemeId } from './types';

export * from './i18nCatalog';
export * from './rewardI18n';

export type MoveHintKind = 'gold' | 'allClear' | 'comboHit' | 'mega' | 'triple' | 'double' | 'line' | 'comboActive' | 'points';

const STATIC_HINT_LABELS: Readonly<Record<Language, Readonly<Record<'gold' | 'allClear' | 'triple' | 'double' | 'line', string>>>> = Object.freeze({
  en: Object.freeze({ gold: 'MIDAS GOLD!', allClear: 'ALL CLEAR!', triple: 'TRIPLE!', double: 'DOUBLE!', line: 'LINE!' }),
  vi: Object.freeze({ gold: 'VÀNG MIDAS!', allClear: 'DỌN SẠCH BÀN!', triple: 'ĂN BA!', double: 'ĂN ĐÔI!', line: 'ĂN HÀNG!' }),
});

export const isLanguage = (value: unknown): value is Language => value === 'en' || value === 'vi';
export const getNextLanguage = (lang: Language): Language => (lang === 'en' ? 'vi' : 'en');
export const getUiStrings = (lang: Language): UiStrings => UI_STRINGS[lang];
export const getBuffText = (id: BuffId, lang: Language): BuffLocalizedText => BUFF_TEXTS_I18N[lang][id];
export const getObjectiveTitle = (type: ObjectiveType, lang: Language): string => OBJECTIVE_TITLES_I18N[lang][type];
export const getThemeDisplayName = (id: ThemeId, lang: Language): string => THEME_NAMES_I18N[lang][id];
export const getGameModeLabel = (mode: GameMode, lang: Language): string => GAME_MODE_LABELS_I18N[lang][mode];
export const getGameModeHint = (mode: GameMode, lang: Language): string => GAME_MODE_HINTS_I18N[lang][mode];
export const getDifficultyLabel = (mode: DifficultyMode, lang: Language): string => DIFFICULTY_LABELS_I18N[lang][mode];
export const getDifficultyHint = (mode: DifficultyMode, lang: Language): string => DIFFICULTY_HINTS_I18N[lang][mode];
export const getStageIntensityLabel = (intensity: StageIntensity, lang: Language): string => STAGE_INTENSITY_LABELS_I18N[lang][intensity];
export const formatBestLabel = (bestScore: number, lang: Language): string => {
  const num = Math.max(0, Math.round(bestScore)).toLocaleString('en-US');
  return lang === 'vi' ? `KỶ LỤC ${num}` : `BEST ${num}`;
};
export const getFailReasonLabel = (reason: RunFailReason | null, lang: Language): string =>
  FAIL_REASON_LABELS_I18N[lang][reason ?? 'NO_VALID_MOVES'];

export const formatStageLabel = (
  stageNumber: number,
  lang: Language,
  isBoss = false,
  difficulty: DifficultyMode = 'NORMAL',
): string => {
  const base = lang === 'vi'
    ? (isBoss ? `MÀN BOSS ${stageNumber}` : `MÀN ${stageNumber}`)
    : (isBoss ? `BOSS STAGE ${stageNumber}` : `STAGE ${stageNumber}`);
  return difficulty === 'HARD' ? `${base} • ${DIFFICULTY_LABELS_I18N[lang].HARD}` : base;
};

export const formatHudScoreLine = (stageScore: number, runScore: number, bestScore: number, lang: Language): string =>
  lang === 'vi' ? `ĐIỂM ${stageScore}  TỔNG ${runScore}  KỶ LỤC ${bestScore}` : `SCR ${stageScore}  TOT ${runScore}  BEST ${bestScore}`;

export function formatObjectiveSummaryLocalized(state: ObjectiveProgressState, lang: Language): string {
  const { config, current } = state;
  const title = OBJECTIVE_TITLES_I18N[lang][config.type];
  switch (config.type) {
    case 'SCORE_TARGET':
      return lang === 'vi' ? `${title}  ${current}/${config.target}đ` : `${title}  ${current}/${config.target} PTS`;
    case 'TIME_ATTACK': {
      const rem = Math.max(0, state.remainingTimeSeconds ?? 0);
      return lang === 'vi'
        ? `${title}  ${current}/${config.target}đ • ${rem < 10 ? rem.toFixed(1) : Math.ceil(rem)}s`
        : `${title}  ${current}/${config.target} • ${rem < 10 ? rem.toFixed(1) : Math.ceil(rem)}s`;
    }
    case 'COMBO_STREAK':
      return `${title}  x${current}/x${config.target}`;
    case 'BIG_BLAST':
      return lang === 'vi'
        ? `${title}  ${current}/${config.target}đ (HOẶC ${config.altLinesTarget ?? 3} HÀNG)`
        : `${title}  ${current}/${config.target} (OR ${config.altLinesTarget ?? 3}L)`;
    case 'LINE_HUNTER':
      return lang === 'vi'
        ? `${title}  ${current}/${config.target} HÀNG • CÒN ${state.remainingMoves ?? 0} LƯỢT`
        : `${title}  ${current}/${config.target}L • ${state.remainingMoves ?? 0} MOVES`;
    case 'CORE_BREAKER':
      return lang === 'vi' ? `${title}  ${current}/${config.target} Ô LÕI` : `${title}  ${current}/${config.target} CORES`;
    case 'DOUBLE_TROUBLE':
      return lang === 'vi'
        ? `${title}  ${current}/${config.target} LẦN • CÒN ${state.remainingMoves ?? 0} LƯỢT`
        : `${title}  ${current}/${config.target} ×2L • ${state.remainingMoves ?? 0} MOVES`;
    case 'GOLD_RUSH':
      return lang === 'vi'
        ? `${title}  ${current}/${config.target} ★ • CÒN ${state.remainingMoves ?? 0} LƯỢT`
        : `${title}  ${current}/${config.target} ★ • ${state.remainingMoves ?? 0} MOVES`;
    case 'CROSS_BLITZ': {
      const axis = config.crossAxisTarget ?? Math.max(1, Math.floor(config.target / 2));
      const r = Math.min(axis, state.rowsClearedCount);
      const c = Math.min(axis, state.colsClearedCount);
      return lang === 'vi' ? `${title}  NGANG ${r}/${axis} • DỌC ${c}/${axis}` : `${title}  ROWS ${r}/${axis} • COLS ${c}/${axis}`;
    }
    case 'SURVIVAL_WAVE':
    case 'BOSS_STORM': {
      const interval = config.hazardIntervalMoves ?? 3;
      const inMoves = Math.max(1, interval - state.hazardMoveCounter);
      return lang === 'vi'
        ? `${title}  ${current}/${config.target} HÀNG • RƠI SAU ${inMoves} LƯỢT`
        : `${title}  ${current}/${config.target}L • DROP IN ${inMoves}`;
    }
    case 'BOSS_SCORE':
      return lang === 'vi'
        ? `${title}  ${current}/${config.target}đ • CÒN ${state.remainingMoves ?? 0} LƯỢT`
        : `${title}  ${current}/${config.target} • ${state.remainingMoves ?? 0} MOVES`;
  }
}

export function formatStageIntroGoalLocalized(objective: ObjectiveProgressState, lang: Language): string {
  const { config } = objective;
  switch (config.type) {
    case 'SCORE_TARGET':
      return lang === 'vi' ? `GHI ĐỦ ${config.target} ĐIỂM` : `REACH ${config.target} PTS`;
    case 'TIME_ATTACK': {
      const sec = Math.ceil(config.timeLimitSeconds ?? 0);
      return lang === 'vi' ? `GHI ${config.target} ĐIỂM TRONG ${sec} GIÂY` : `SCORE ${config.target} PTS IN ${sec}s`;
    }
    case 'COMBO_STREAK':
      return lang === 'vi' ? `ĐẠT COMBO LIÊN TIẾP x${config.target}` : `HIT A x${config.target} COMBO STREAK`;
    case 'BIG_BLAST':
      return lang === 'vi'
        ? `1 NƯỚC GHI ${config.target}+ ĐIỂM HOẶC ĂN ${config.altLinesTarget ?? 3} HÀNG`
        : `1 MOVE: ${config.target}+ PTS OR ${config.altLinesTarget ?? 3} LINES`;
    case 'LINE_HUNTER':
      return lang === 'vi'
        ? `XÓA ${config.target} HÀNG TRONG ${config.moveLimit ?? 0} LƯỢT`
        : `CLEAR ${config.target} LINES IN ${config.moveLimit ?? 0} MOVES`;
    case 'CORE_BREAKER':
      return lang === 'vi' ? `PHÁ SẠCH ${config.target} Ô LÕI PHÁT SÁNG` : `SHATTER ALL ${config.target} CORE TILES`;
    case 'DOUBLE_TROUBLE':
      return lang === 'vi'
        ? `ĂN 2+ HÀNG/LƯỢT (${config.target} LẦN TRONG ${config.moveLimit ?? 0} LƯỢT)`
        : `CLEAR 2+ LINES AT ONCE ×${config.target} (${config.moveLimit ?? 0} MOVES)`;
    case 'GOLD_RUSH':
      return lang === 'vi'
        ? `XÓA ${config.target} Ô VÀNG ★ TRONG ${config.moveLimit ?? 0} LƯỢT`
        : `CLEAR ${config.target} GOLD ★ TILES IN ${config.moveLimit ?? 0} MOVES`;
    case 'CROSS_BLITZ': {
      const axis = config.crossAxisTarget ?? Math.max(1, Math.floor(config.target / 2));
      return lang === 'vi'
        ? `XÓA ${axis} HÀNG NGANG & ${axis} CỘT DỌC`
        : `CLEAR ${axis} ROWS & ${axis} COLUMNS`;
    }
    case 'SURVIVAL_WAVE':
    case 'BOSS_STORM': {
      const interval = config.hazardIntervalMoves ?? 3;
      const drop = config.hazardDropCount ?? 1;
      return lang === 'vi'
        ? `XÓA ${config.target} HÀNG • RƠI +${drop} GẠCH MỖI ${interval} LƯỢT`
        : `CLEAR ${config.target} LINES • +${drop} BRICKS EVERY ${interval} MOVES`;
    }
    case 'BOSS_SCORE':
      return lang === 'vi'
        ? `GHI ${config.target} ĐIỂM TRONG ${config.moveLimit ?? 0} LƯỢT`
        : `REACH ${config.target} PTS IN ${config.moveLimit ?? 0} MOVES`;
  }
}

export const formatStageClearBanner = (stage: number, bonus: number, lang: Language): string =>
  lang === 'vi' ? `QUA MÀN ${stage}!  +${bonus}` : `STAGE ${stage} CLEAR!  +${bonus}`;
export const formatRunOverBanner = (reason: RunFailReason | null, lang: Language): string =>
  lang === 'vi' ? `KẾT THÚC  •  ${getFailReasonLabel(reason, lang)}` : `RUN OVER  •  ${getFailReasonLabel(reason, lang)}`;
export const formatFinalScoreHint = (score: number, lang: Language): string =>
  lang === 'vi' ? `TỔNG ĐIỂM ${score}` : `FINAL SCORE ${score}`;
export const formatDailyStageLabel = (stageNumber: number, lang: Language, isBoss = false): string =>
  lang === 'vi'
    ? (isBoss ? `BOSS NGÀY M${stageNumber}` : `NGÀY M${stageNumber}`)
    : (isBoss ? `DAILY BOSS ${stageNumber}` : `DAILY S${stageNumber}`);

export const formatClassicHudBanner = (linesCleared: number, maxCombo: number, lang: Language): string => {
  const prefix = UI_STRINGS[lang].classicBannerPrefix;
  const linesStr = lang === 'vi' ? `${linesCleared} HÀNG` : `${linesCleared}L`;
  const comboStr = maxCombo > 0 ? `  •  MAX ×${maxCombo}` : '';
  return `${prefix}  •  ${linesStr}${comboStr}`;
};

export const formatDailySeedLine = (displayDate: string, seed: number, lang: Language): string =>
  lang === 'vi' ? `NGÀY ${displayDate}  •  SEED ${seed}` : `DAILY ${displayDate}  •  SEED ${seed}`;

export const formatPauseMeta = (
  stage: number, runScore: number, seed: number, lang: Language, difficulty: DifficultyMode = 'NORMAL', gameMode: GameMode = 'ROGUELITE',
): string => {
  if (gameMode === 'CLASSIC') {
    return lang === 'vi'
      ? `${GAME_MODE_LABELS_I18N.vi.CLASSIC}  •  TỔNG ${runScore}  •  SEED ${seed}`
      : `${GAME_MODE_LABELS_I18N.en.CLASSIC}  •  TOTAL ${runScore}  •  SEED ${seed}`;
  }
  if (gameMode === 'DAILY') {
    return lang === 'vi'
      ? `${formatDailyStageLabel(stage, 'vi')}  •  TỔNG ${runScore}  •  SEED ${seed}`
      : `${formatDailyStageLabel(stage, 'en')}  •  TOTAL ${runScore}  •  SEED ${seed}`;
  }
  const diffSuffix = difficulty === 'HARD' ? `  •  ${DIFFICULTY_LABELS_I18N[lang].HARD}` : '';
  return lang === 'vi'
    ? `MÀN ${stage}${diffSuffix}  •  TỔNG ${runScore}  •  SEED ${seed}`
    : `STAGE ${stage}${diffSuffix}  •  TOTAL ${runScore}  •  SEED ${seed}`;
};
export const formatSeedMeta = (seed: number, lang: Language, difficulty?: DifficultyMode, gameMode?: GameMode): string => {
  if (gameMode === 'CLASSIC') {
    return lang === 'vi' ? `${GAME_MODE_LABELS_I18N.vi.CLASSIC}  •  SEED ${seed}` : `${GAME_MODE_LABELS_I18N.en.CLASSIC}  •  SEED ${seed}`;
  }
  if (gameMode === 'DAILY') {
    return lang === 'vi' ? `${GAME_MODE_LABELS_I18N.vi.DAILY}  •  SEED ${seed}` : `${GAME_MODE_LABELS_I18N.en.DAILY}  •  SEED ${seed}`;
  }
  const diffSuffix = difficulty ? `  •  ${DIFFICULTY_LABELS_I18N[lang][difficulty]}` : '';
  return lang === 'vi' ? `MÃ SEED ${seed}${diffSuffix}` : `SEED ${seed}${diffSuffix}`;
};
export const formatBuffPickerTitle = (stage: number, lang: Language): string =>
  lang === 'vi' ? `QUA MÀN ${stage}!` : `STAGE ${stage} CLEAR!`;
export const formatBuffPickerSubtitle = (bonus: number, lang: Language): string =>
  lang === 'vi' ? `+${bonus} ĐIỂM THƯỞNG  •  CHỌN 1 THẺ` : `+${bonus} PTS BONUS  •  CHOOSE 1 RELIC`;
export const formatBuffLevelBadge = (level: number, lang: Language): string =>
  level > 0 ? (lang === 'vi' ? `CẤP ${level} → CẤP ${level + 1}` : `LV.${level} → LV.${level + 1}`) : UI_STRINGS[lang].buffNewRelic;
export const formatBuffAcquiredHint = (id: BuffId, level: number, lang: Language): string =>
  lang === 'vi' ? `${BUFF_TEXTS_I18N.vi[id].name} CẤP ${level}` : `${BUFF_TEXTS_I18N.en[id].name} LV.${level}`;
export const formatBombBlastHint = (destroyed: number, bonusPoints: number, lang: Language): string =>
  lang === 'vi'
    ? (bonusPoints > 0 ? `NỔ -${destroyed} Ô (+${bonusPoints})` : `NỔ -${destroyed} Ô`)
    : (bonusPoints > 0 ? `BLAST -${destroyed} (+${bonusPoints})` : `BLAST -${destroyed}`);
export const formatHazardDropHint = (count: number, lang: Language): string =>
  lang === 'vi' ? `GẠCH CẢN RƠI +${count}!` : `HAZARD DROP +${count}!`;
export const formatSkillRerollLabel = (charges: number, lang: Language): string =>
  lang === 'vi' ? `ĐỔI KHAY (${charges})` : `REROLL (${charges})`;
export const formatSkillBombLabel = (charges: number, armed: boolean, lang: Language): string =>
  armed ? (lang === 'vi' ? 'HỦY BOM' : 'CANCEL BOMB') : (lang === 'vi' ? `BOM (${charges})` : `BOMB (${charges})`);

export function formatMoveHintText(kind: MoveHintKind, points: number, count: number, lang: Language): string {
  if (kind === 'points') return lang === 'vi' ? `+${points} ĐIỂM` : `+${points} PTS`;
  if (kind === 'comboHit') return `COMBO x${count}!  +${points}`;
  if (kind === 'comboActive') return `COMBO x${count}  +${points}`;
  if (kind === 'mega') return lang === 'vi' ? `SIÊU NỔ x${count}!  +${points}` : `MEGA x${count}!  +${points}`;
  return `${STATIC_HINT_LABELS[lang][kind]}  +${points}`;
}
