import type { BuffId, ObjectiveProgressState, ObjectiveType, RunFailReason, ThemeId } from './types';

export type Language = 'en' | 'vi';

export const SUPPORTED_LANGUAGES: readonly Language[] = Object.freeze(['en', 'vi']);
export const DEFAULT_LANGUAGE: Language = 'en';

/** Monospace stack prioritizing Apple SF Mono / Menlo & Windows Consolas for crisp Vietnamese diacritics. */
export const UI_MONO_FONT =
  'ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", "Courier New", monospace';

export interface UiStrings {
  readonly titleTagline: string; readonly titleBestLabel: string;
  readonly seedLabel: string; readonly seedPlaceholder: string;
  readonly btnPlay: string; readonly btnSettings: string;
  readonly pauseHeading: string; readonly settingsHeading: string;
  readonly settingLanguage: string; readonly settingCrt: string;
  readonly settingSfx: string; readonly settingBgm: string;
  readonly toggleOn: string; readonly toggleOff: string;
  readonly btnResume: string; readonly btnBack: string;
  readonly btnRestartRun: string; readonly btnTitleScreen: string;
  readonly introTapToPlay: string; readonly runOverHeading: string;
  readonly badgeNewBest: string; readonly statFinal: string;
  readonly statStage: string; readonly statBest: string;
  readonly btnNewRun: string; readonly buffAriaLabel: string;
  readonly buffNewRelic: string; readonly buffSkip: string;
  readonly hudAudioOn: string; readonly hudAudioMuted: string;
  readonly hintDrag: string; readonly hintDebug: string;
  readonly hintChooseRelic: string; readonly hintTapBomb: string;
  readonly hintUseRescue: string; readonly hintTrayRerolled: string;
  readonly hintEmptyBombZone: string;
}

export interface BuffLocalizedText {
  readonly name: string; readonly shortTag: string;
  readonly description: string; readonly stackHint: string;
}

export const UI_STRINGS: Readonly<Record<Language, UiStrings>> = Object.freeze({
  en: Object.freeze({
    titleTagline: '8×8 ROGUELITE BLOCK PUZZLE', titleBestLabel: 'BEST SCORE',
    seedLabel: 'SEED', seedPlaceholder: 'RANDOM SEED',
    btnPlay: 'PLAY', btnSettings: 'SETTINGS',
    pauseHeading: 'PAUSED', settingsHeading: 'SETTINGS',
    settingLanguage: 'LANGUAGE', settingCrt: 'CRT SCANLINES',
    settingSfx: 'SFX AUDIO', settingBgm: 'BGM MUSIC',
    toggleOn: 'ON', toggleOff: 'OFF',
    btnResume: 'RESUME', btnBack: 'BACK',
    btnRestartRun: 'RESTART RUN', btnTitleScreen: 'TITLE SCREEN',
    introTapToPlay: 'TAP TO PLAY', runOverHeading: 'RUN OVER',
    badgeNewBest: 'NEW BEST!', statFinal: 'FINAL',
    statStage: 'STAGE', statBest: 'BEST',
    btnNewRun: 'NEW RUN', buffAriaLabel: 'Choose a Relic Buff',
    buffNewRelic: 'NEW RELIC', buffSkip: 'SKIP  →  NEXT STAGE',
    hudAudioOn: 'VOL', hudAudioMuted: 'MUTE',
    hintDrag: 'DRAG PIECES TO GRID', hintDebug: 'DEBUG [D] / 5×STAGE',
    hintChooseRelic: 'CHOOSE 1 RELIC TO ADVANCE', hintTapBomb: 'TAP BOARD 3×3',
    hintUseRescue: 'USE REROLL / BOMB!', hintTrayRerolled: 'TRAY REROLLED!',
    hintEmptyBombZone: 'EMPTY 3×3 ZONE',
  }),
  vi: Object.freeze({
    titleTagline: 'XẾP HÌNH 8×8 ROGUELITE CRT', titleBestLabel: 'ĐIỂM KỶ LỤC',
    seedLabel: 'MÃ SEED', seedPlaceholder: 'NGẪU NHIÊN',
    btnPlay: 'CHƠI NGAY', btnSettings: 'CÀI ĐẶT',
    pauseHeading: 'TẠM DỪNG', settingsHeading: 'CÀI ĐẶT',
    settingLanguage: 'NGÔN NGỮ', settingCrt: 'HIỆU ỨNG CRT',
    settingSfx: 'ÂM THANH SFX', settingBgm: 'NHẠC NỀN BGM',
    toggleOn: 'BẬT', toggleOff: 'TẮT',
    btnResume: 'TIẾP TỤC', btnBack: 'QUAY LẠI',
    btnRestartRun: 'CHƠI LẠI LƯỢT', btnTitleScreen: 'MÀN HÌNH CHÍNH',
    introTapToPlay: 'CHẠM ĐỂ CHƠI', runOverHeading: 'KẾT THÚC LƯỢT',
    badgeNewBest: 'KỶ LỤC MỚI!', statFinal: 'ĐIỂM CUỐI',
    statStage: 'MÀN ĐẠT', statBest: 'KỶ LỤC',
    btnNewRun: 'LƯỢT MỚI', buffAriaLabel: 'Chọn Thẻ Buff',
    buffNewRelic: 'THẺ MỚI', buffSkip: 'BỎ QUA  →  MÀN TIẾP',
    hudAudioOn: 'LOA', hudAudioMuted: 'TẮT',
    hintDrag: 'KÉO GẠCH VÀO LƯỚI', hintDebug: 'DEBUG [D] / 5×MÀN',
    hintChooseRelic: 'CHỌN 1 THẺ ĐỂ QUA MÀN', hintTapBomb: 'CHẠM LƯỚI NỔ 3×3',
    hintUseRescue: 'DÙNG ĐỔI KHAY / BOM!', hintTrayRerolled: 'ĐÃ ĐỔI KHAY MỚI!',
    hintEmptyBombZone: 'VÙNG 3×3 TRỐNG',
  }),
});

export const OBJECTIVE_TITLES_I18N: Readonly<Record<Language, Readonly<Record<ObjectiveType, string>>>> = Object.freeze({
  en: Object.freeze({
    SCORE_TARGET: 'SCORE RUSH', TIME_ATTACK: 'BEAT THE CLOCK', COMBO_STREAK: 'COMBO FEVER',
    BIG_BLAST: 'ONE BIG SHOT', LINE_HUNTER: 'LINE HUNTER', CORE_BREAKER: 'CORE BREAKER',
  }),
  vi: Object.freeze({
    SCORE_TARGET: 'ĐUA ĐIỂM', TIME_ATTACK: 'CHẠY ĐUA THỜI GIAN', COMBO_STREAK: 'CHUỖI COMBO',
    BIG_BLAST: 'MỘT PHÁT BÙNG NỔ', LINE_HUNTER: 'THỢ SĂN HÀNG', CORE_BREAKER: 'PHÁ LÕI VÀNG',
  }),
});

export const BUFF_TEXTS_I18N: Readonly<Record<Language, Readonly<Record<BuffId, BuffLocalizedText>>>> = Object.freeze({
  en: Object.freeze({
    COMBO_AMPLIFIER: Object.freeze({
      name: 'OVERDRIVE', shortTag: 'OVR',
      description: '+0.5x added to every Combo Multiplier step.', stackHint: '+0.5x per level',
    }),
    REROLL_TRAY: Object.freeze({
      name: 'FRESH HAND', shortTag: 'RRL',
      description: 'Unlocks REROLL (1 free tray swap per stage).', stackHint: '+1 charge / stage',
    }),
    TIME_WARP: Object.freeze({
      name: 'CHRONO CHIP', shortTag: 'TIM',
      description: '+15s on BEAT THE CLOCK & +3 moves on LINE HUNTER.', stackHint: '+15s / +3 moves per level',
    }),
    LINE_SHARPER: Object.freeze({
      name: 'PRISM EDGE', shortTag: 'PRS',
      description: '+40% bonus points on 2+ simultaneous line clears.', stackHint: '+40% per level',
    }),
    SAFETY_BOMB: Object.freeze({
      name: 'NOVA BLAST', shortTag: 'BMB',
      description: 'Unlocks 3x3 BOMB (1 free blast per stage when stuck).', stackHint: '+1 charge / stage',
    }),
    GOLDEN_TOUCH: Object.freeze({
      name: 'MIDAS CIRCUIT', shortTag: 'MDS',
      description: 'Every 5 moves, turns a tile Gold (+150 pts when cleared).', stackHint: '+1 Gold tile per trigger',
    }),
  }),
  vi: Object.freeze({
    COMBO_AMPLIFIER: Object.freeze({
      name: 'TĂNG ÁP COMBO', shortTag: 'CBO',
      description: 'Cộng thêm +0.5x vào mỗi bậc nhân Combo.', stackHint: '+0.5x mỗi cấp',
    }),
    REROLL_TRAY: Object.freeze({
      name: 'ĐỔI BÀI MỚI', shortTag: 'ĐỔI',
      description: 'Mở nút ĐỔI KHAY (1 lần đổi 3 mảnh miễn phí/màn).', stackHint: '+1 lượt / màn',
    }),
    TIME_WARP: Object.freeze({
      name: 'CHIP THỜI GIAN', shortTag: 'GIỜ',
      description: '+15s màn Thời Gian & +3 lượt màn Thợ Săn Hàng.', stackHint: '+15s / +3 lượt mỗi cấp',
    }),
    LINE_SHARPER: Object.freeze({
      name: 'LĂNG KÍNH SẮC', shortTag: 'SẮC',
      description: '+40% điểm thưởng khi ăn từ 2 hàng/cột cùng lúc.', stackHint: '+40% mỗi cấp',
    }),
    SAFETY_BOMB: Object.freeze({
      name: 'BOM HẠT NHÂN', shortTag: 'BOM',
      description: 'Mở nút BOM 3×3 (1 lần phá gạch mỗi màn khi bí).', stackHint: '+1 lượt / màn',
    }),
    GOLDEN_TOUCH: Object.freeze({
      name: 'MẠCH VÀNG MIDAS', shortTag: 'VÀNG',
      description: 'Mỗi 5 lượt đặt, hóa vàng 1 ô (+150 điểm khi xóa).', stackHint: '+1 ô vàng mỗi lần',
    }),
  }),
});

export const THEME_NAMES_I18N: Readonly<Record<Language, Readonly<Record<ThemeId, string>>>> = Object.freeze({
  en: Object.freeze({
    DEEP_SPACE: 'DEEP SPACE', SOLAR_DESERT: 'SOLAR DESERT', ABYSSAL_SEA: 'ABYSSAL SEA',
    MIDNIGHT_SKY: 'MIDNIGHT SKY', ALIEN_PLANET: 'ALIEN PLANET',
  }),
  vi: Object.freeze({
    DEEP_SPACE: 'VŨ TRỤ SÂU', SOLAR_DESERT: 'SA MẠC MẶT TRỜI', ABYSSAL_SEA: 'ĐÁY BIỂN SÂU',
    MIDNIGHT_SKY: 'BẦU TRỜI ĐÊM', ALIEN_PLANET: 'HÀNH TINH LẠ',
  }),
});

export const FAIL_REASON_LABELS_I18N: Readonly<Record<Language, Readonly<Record<RunFailReason, string>>>> = Object.freeze({
  en: Object.freeze({ TIME_UP: 'TIME UP', OUT_OF_MOVES: 'OUT OF MOVES', NO_VALID_MOVES: 'NO VALID MOVES' }),
  vi: Object.freeze({ TIME_UP: 'HẾT GIỜ', OUT_OF_MOVES: 'HẾT LƯỢT ĐẶT', NO_VALID_MOVES: 'HẾT NƯỚC ĐI' }),
});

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
export const getFailReasonLabel = (reason: RunFailReason | null, lang: Language): string =>
  FAIL_REASON_LABELS_I18N[lang][reason ?? 'NO_VALID_MOVES'];

export const formatStageLabel = (stageNumber: number, lang: Language, isBoss = false): string =>
  lang === 'vi' ? (isBoss ? `MÀN BOSS ${stageNumber}` : `MÀN ${stageNumber}`) : (isBoss ? `BOSS STAGE ${stageNumber}` : `STAGE ${stageNumber}`);

export const formatHudScoreLine = (stageScore: number, runScore: number, bestScore: number, lang: Language): string =>
  lang === 'vi' ? `ĐIỂM ${stageScore}  TỔNG ${runScore}  KỶ LỤC ${bestScore}` : `SCR ${stageScore}  TOT ${runScore}  BEST ${bestScore}`;

export function formatObjectiveSummaryLocalized(state: ObjectiveProgressState, lang: Language): string {
  const { config, current } = state;
  const title = OBJECTIVE_TITLES_I18N[lang][config.type];
  switch (config.type) {
    case 'SCORE_TARGET':
      return lang === 'vi' ? `${title}  ${current}/${config.target} ĐIỂM` : `${title}  ${current}/${config.target} PTS`;
    case 'TIME_ATTACK': {
      const rem = Math.max(0, state.remainingTimeSeconds ?? 0);
      return `${title}  ${current}/${config.target}  •  ${rem < 10 ? rem.toFixed(1) : Math.ceil(rem)}s`;
    }
    case 'COMBO_STREAK':
      return `${title}  x${current}/x${config.target}`;
    case 'BIG_BLAST':
      return lang === 'vi'
        ? `${title}  ${current}/${config.target} (HOẶC ${config.altLinesTarget ?? 3} HÀNG)`
        : `${title}  ${current}/${config.target} (OR ${config.altLinesTarget ?? 3}L)`;
    case 'LINE_HUNTER':
      return lang === 'vi'
        ? `${title}  ${current}/${config.target} HÀNG  •  CÒN ${state.remainingMoves ?? 0}`
        : `${title}  ${current}/${config.target}L  •  ${state.remainingMoves ?? 0} LEFT`;
    case 'CORE_BREAKER':
      return lang === 'vi' ? `${title}  ${current}/${config.target} LÕI` : `${title}  ${current}/${config.target} CORES`;
  }
}

export function formatStageIntroGoalLocalized(objective: ObjectiveProgressState, lang: Language): string {
  const { config } = objective;
  switch (config.type) {
    case 'SCORE_TARGET':
      return lang === 'vi' ? `ĐẠT ${config.target} ĐIỂM` : `REACH ${config.target} PTS`;
    case 'TIME_ATTACK': {
      const sec = Math.ceil(config.timeLimitSeconds ?? 0);
      return lang === 'vi' ? `ĐẠT ${config.target} ĐIỂM TRONG ${sec} GIÂY` : `SCORE ${config.target} PTS IN ${sec}s`;
    }
    case 'COMBO_STREAK':
      return lang === 'vi' ? `ĐẠT CHUỖI COMBO x${config.target}` : `HIT A x${config.target} COMBO STREAK`;
    case 'BIG_BLAST':
      return lang === 'vi'
        ? `GHI ${config.target}+ ĐIỂM HOẶC ĂN ${config.altLinesTarget ?? 3} HÀNG`
        : `SCORE ${config.target}+ OR CLEAR ${config.altLinesTarget ?? 3} LINES`;
    case 'LINE_HUNTER':
      return lang === 'vi'
        ? `XÓA ${config.target} HÀNG TRONG ${config.moveLimit ?? 0} LƯỢT`
        : `CLEAR ${config.target} LINES IN ${config.moveLimit ?? 0} MOVES`;
    case 'CORE_BREAKER':
      return lang === 'vi' ? `PHÁ SẠCH ${config.target} GẠCH LÕI VÀNG` : `SHATTER ALL ${config.target} CORE TILES`;
  }
}

export const formatStageClearBanner = (stage: number, bonus: number, lang: Language): string =>
  lang === 'vi' ? `QUA MÀN ${stage}!  +${bonus}` : `STAGE ${stage} CLEAR!  +${bonus}`;
export const formatRunOverBanner = (reason: RunFailReason | null, lang: Language): string =>
  lang === 'vi' ? `KẾT THÚC  •  ${getFailReasonLabel(reason, lang)}` : `RUN OVER  •  ${getFailReasonLabel(reason, lang)}`;
export const formatFinalScoreHint = (score: number, lang: Language): string =>
  lang === 'vi' ? `TỔNG ĐIỂM ${score}` : `FINAL SCORE ${score}`;
export const formatPauseMeta = (stage: number, runScore: number, seed: number, lang: Language): string =>
  lang === 'vi' ? `MÀN ${stage}  •  TỔNG ${runScore}  •  SEED ${seed}` : `STAGE ${stage}  •  TOTAL ${runScore}  •  SEED ${seed}`;
export const formatSeedMeta = (seed: number, lang: Language): string =>
  lang === 'vi' ? `MÃ SEED ${seed}` : `SEED ${seed}`;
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
