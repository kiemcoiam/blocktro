import type { BuffId, DifficultyMode, GameMode, ObjectiveType, RunFailReason, StageIntensity, ThemeId } from './types';

export type Language = 'en' | 'vi';

export const SUPPORTED_LANGUAGES: readonly Language[] = Object.freeze(['en', 'vi']);
export const DEFAULT_LANGUAGE: Language = 'en';

/** Monospace stack prioritizing Apple SF Mono / Menlo & Windows Consolas for crisp Vietnamese diacritics. */
export const UI_MONO_FONT =
  'ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", "Courier New", monospace';

export interface UiStrings {
  readonly titleTagline: string; readonly titleBestLabel: string; readonly titleBestStageLabel: string;
  readonly difficultyLabel: string;
  readonly seedLabel: string; readonly seedPlaceholder: string;
  readonly btnPlay: string; readonly btnSettings: string;
  readonly pauseHeading: string; readonly settingsHeading: string;
  readonly settingLanguage: string; readonly settingThemeMode: string; readonly themeDark: string; readonly themeLight: string;
  readonly settingThemeSelect: string; readonly themeAuto: string;
  readonly settingCrt: string;
  readonly settingSfx: string; readonly settingBgm: string; readonly settingVoice: string;
  readonly toggleOn: string; readonly toggleOff: string;
  readonly btnResume: string; readonly btnBack: string;
  readonly btnRestartRun: string; readonly btnTitleScreen: string;
  readonly introTapToPlay: string; readonly introStartBtn: string;
  readonly introReadyHint: string; readonly introModifiersLabel: string;
  readonly introProPrefix: string; readonly introConPrefix: string;
  readonly runOverHeading: string;
  readonly badgeNewBest: string; readonly badgeNewBestStage: string; readonly badgeDailyOfficial: string;
  readonly statFinal: string; readonly statStage: string; readonly statLines: string; readonly statBest: string;
  readonly classicBestLinesLabel: string; readonly classicBannerPrefix: string;
  readonly dailyOfficialLabel: string; readonly dailyTodayBestLabel: string;
  readonly dailyOfficialReady: string; readonly dailyPracticeBadge: string;
  readonly btnNewRun: string; readonly buffAriaLabel: string;
  readonly buffNewRelic: string; readonly buffSkip: string;
  readonly hudAudioOn: string; readonly hudAudioMuted: string;
  readonly hintDrag: string; readonly hintDebug: string;
  readonly hintChooseRelic: string; readonly hintTapBomb: string;
  readonly hintUseRescue: string; readonly hintTrayRerolled: string;
  readonly hintEmptyBombZone: string; readonly hintHazardDrop: string; readonly hintShieldSaved: string;
}

export interface BuffLocalizedText {
  readonly name: string; readonly shortTag: string;
  readonly description: string; readonly stackHint: string;
}

export const UI_STRINGS: Readonly<Record<Language, UiStrings>> = Object.freeze({
  en: Object.freeze({
    titleTagline: '8×8 ROGUELITE BLOCK PUZZLE', titleBestLabel: 'BEST SCORE', titleBestStageLabel: 'BEST STAGE',
    difficultyLabel: 'DIFFICULTY',
    seedLabel: 'SEED', seedPlaceholder: 'RANDOM SEED',
    btnPlay: 'PLAY', btnSettings: 'SETTINGS',
    pauseHeading: 'PAUSED', settingsHeading: 'SETTINGS',
    settingLanguage: 'LANGUAGE', settingThemeMode: 'THEME MODE', themeDark: 'DARK', themeLight: 'LIGHT',
    settingThemeSelect: 'CRT THEME', themeAuto: 'AUTO',
    settingCrt: 'CRT SHADER',
    settingSfx: 'SFX AUDIO', settingBgm: 'BGM MUSIC', settingVoice: 'AI VOICE PRAISE',
    toggleOn: 'ON', toggleOff: 'OFF',
    btnResume: 'RESUME', btnBack: 'BACK',
    btnRestartRun: 'RESTART RUN', btnTitleScreen: 'TITLE SCREEN',
    introTapToPlay: 'TAP OR PRESS SPACE / ENTER', introStartBtn: 'START STAGE',
    introReadyHint: 'TIMER PAUSED UNTIL YOU START', introModifiersLabel: 'ACTIVE THIS STAGE',
    introProPrefix: '+ PRO', introConPrefix: '- CON', runOverHeading: 'RUN OVER',
    badgeNewBest: 'NEW BEST!', badgeNewBestStage: 'NEW BEST STAGE!', badgeDailyOfficial: 'OFFICIAL DAILY RECORDED!',
    statFinal: 'FINAL', statStage: 'STAGE', statLines: 'LINES', statBest: 'BEST',
    classicBestLinesLabel: 'BEST LINES', classicBannerPrefix: 'CLASSIC ENDLESS',
    dailyOfficialLabel: 'OFFICIAL', dailyTodayBestLabel: 'TODAY BEST',
    dailyOfficialReady: '1ST RUN = OFFICIAL', dailyPracticeBadge: 'PRACTICE REPLAY',
    btnNewRun: 'NEW RUN', buffAriaLabel: 'Choose a Relic Buff',
    buffNewRelic: 'NEW RELIC', buffSkip: 'SKIP  →  NEXT STAGE',
    hudAudioOn: 'VOL', hudAudioMuted: 'MUTE',
    hintDrag: 'DRAG PIECES TO GRID', hintDebug: 'DEBUG [D] / 5×STAGE',
    hintChooseRelic: 'CHOOSE 1 RELIC TO ADVANCE', hintTapBomb: 'TAP BOARD 3×3',
    hintUseRescue: 'DEADLOCK! USE REROLL / BOMB!', hintTrayRerolled: 'TRAY REROLLED!',
    hintEmptyBombZone: 'EMPTY 3×3 ZONE', hintHazardDrop: 'HAZARD DROP!', hintShieldSaved: 'AEGIS SHIELD SAVED YOU!',
  }),
  vi: Object.freeze({
    titleTagline: 'XẾP HÌNH 8×8 ROGUELITE CRT', titleBestLabel: 'ĐIỂM KỶ LỤC', titleBestStageLabel: 'MÀN CAO NHẤT',
    difficultyLabel: 'ĐỘ KHÓ',
    seedLabel: 'MÃ SEED', seedPlaceholder: 'NGẪU NHIÊN',
    btnPlay: 'CHƠI NGAY', btnSettings: 'CÀI ĐẶT',
    pauseHeading: 'TẠM DỪNG', settingsHeading: 'CÀI ĐẶT',
    settingLanguage: 'NGÔN NGỮ', settingThemeMode: 'GIAO DIỆN', themeDark: 'TỐI', themeLight: 'SÁNG',
    settingThemeSelect: 'CHỦ ĐỀ CRT', themeAuto: 'TỰ XOAY',
    settingCrt: 'HIỆU ỨNG CRT',
    settingSfx: 'ÂM THANH SFX', settingBgm: 'NHẠC NỀN BGM', settingVoice: 'GIỌNG KHEN AI',
    toggleOn: 'BẬT', toggleOff: 'TẮT',
    btnResume: 'TIẾP TỤC', btnBack: 'QUAY LẠI',
    btnRestartRun: 'CHƠI LẠI LƯỢT', btnTitleScreen: 'MÀN HÌNH CHÍNH',
    introTapToPlay: 'CHẠM HOẶC NHẤN SPACE / ENTER', introStartBtn: 'BẮT ĐẦU',
    introReadyHint: 'ĐỒNG HỒ & BÀN CỜ TẠM DỪNG TỚI KHI BẮT ĐẦU', introModifiersLabel: 'HIỆU ỨNG ĐANG BẬT MÀN NÀY',
    introProPrefix: '+ LỢI', introConPrefix: '- GIÁ', runOverHeading: 'KẾT THÚC LƯỢT',
    badgeNewBest: 'KỶ LỤC ĐIỂM MỚI!', badgeNewBestStage: 'KỶ LỤC MÀN MỚI!', badgeDailyOfficial: 'ĐÃ GHI LƯỢT CHÍNH THỨC!',
    statFinal: 'ĐIỂM CUỐI', statStage: 'MÀN ĐẠT', statLines: 'HÀNG XÓA', statBest: 'KỶ LỤC',
    classicBestLinesLabel: 'HÀNG KỶ LỤC', classicBannerPrefix: 'CỔ ĐIỂN VÔ TẬN',
    dailyOfficialLabel: 'CHÍNH THỨC', dailyTodayBestLabel: 'KỶ LỤC NGÀY',
    dailyOfficialReady: 'LƯỢT ĐẦU = CHÍNH THỨC', dailyPracticeBadge: 'CHẾ ĐỘ LUYỆN LẠI',
    btnNewRun: 'LƯỢT MỚI', buffAriaLabel: 'Chọn Thẻ Buff',
    buffNewRelic: 'THẺ MỚI', buffSkip: 'BỎ QUA  →  MÀN TIẾP',
    hudAudioOn: 'LOA', hudAudioMuted: 'TẮT',
    hintDrag: 'KÉO GẠCH VÀO LƯỚI', hintDebug: 'DEBUG [D] / 5×MÀN',
    hintChooseRelic: 'CHỌN 1 THẺ ĐỂ QUA MÀN', hintTapBomb: 'CHẠM LƯỚI NỔ 3×3',
    hintUseRescue: 'BÍ ĐƯỜNG! DÙNG ĐỔI KHAY / BOM!', hintTrayRerolled: 'ĐÃ ĐỔI KHAY MỚI!',
    hintEmptyBombZone: 'VÙNG 3×3 TRỐNG', hintHazardDrop: 'GẠCH CẢN RƠI!', hintShieldSaved: 'KHIÊN CỨU NGUY ĐÃ KÍCH HOẠT!',
  }),
});

export const GAME_MODE_LABELS_I18N: Readonly<Record<Language, Readonly<Record<GameMode, string>>>> = Object.freeze({
  en: Object.freeze({ ROGUELITE: 'ROGUELITE', CLASSIC: 'CLASSIC', DAILY: 'DAILY' }),
  vi: Object.freeze({ ROGUELITE: 'ROGUELITE', CLASSIC: 'CỔ ĐIỂN', DAILY: 'HẰNG NGÀY' }),
});

export const GAME_MODE_HINTS_I18N: Readonly<Record<Language, Readonly<Record<GameMode, string>>>> = Object.freeze({
  en: Object.freeze({
    ROGUELITE: 'STAGES • BOSSES • RELICS',
    CLASSIC: 'PURE 8×8 ENDLESS  •  NO TIMER  •  NO RELICS',
    DAILY: 'ONE SHARED SEED FOR EVERYONE TODAY',
  }),
  vi: Object.freeze({
    ROGUELITE: 'VƯỢT MÀN • BOSS • THẺ RELIC',
    CLASSIC: 'XẾP HÌNH 8×8 VÔ TẬN  •  KHÔNG GIỜ  •  KHÔNG THẺ',
    DAILY: 'CHUNG 1 MÃ SEED HẰNG NGÀY CHO MỌI NGƯỜI',
  }),
});

export const DIFFICULTY_LABELS_I18N: Readonly<Record<Language, Readonly<Record<DifficultyMode, string>>>> = Object.freeze({
  en: Object.freeze({ NORMAL: 'NORMAL', HARD: 'HARD' }),
  vi: Object.freeze({ NORMAL: 'THƯỜNG', HARD: 'KHÓ' }),
});

export const STAGE_INTENSITY_LABELS_I18N: Readonly<Record<Language, Readonly<Record<StageIntensity, string>>>> = Object.freeze({
  en: Object.freeze({ CHILL: 'CHILL', STANDARD: 'BALANCED', SPICY: 'SPICY' }),
  vi: Object.freeze({ CHILL: 'NHẸ NHÀNG', STANDARD: 'CÂN BẰNG', SPICY: 'GAY CẤN' }),
});

export const DIFFICULTY_HINTS_I18N: Readonly<Record<Language, Readonly<Record<DifficultyMode, string>>>> = Object.freeze({
  en: Object.freeze({
    NORMAL: 'WAVE PACING  •  3 ROTATING BOSSES',
    HARD: '+25% GOALS • EARLY OBSTACLES • ×1.5 STAGE BONUS',
  }),
  vi: Object.freeze({
    NORMAL: 'ĐỘ KHÓ LƯỢN SÓNG  •  XOAY 3 LOẠI BOSS',
    HARD: '+25% CHỈ TIÊU • GẠCH CẢN SỚM • ×1.5 THƯỞNG MÀN',
  }),
});

export const OBJECTIVE_TITLES_I18N: Readonly<Record<Language, Readonly<Record<ObjectiveType, string>>>> = Object.freeze({
  en: Object.freeze({
    SCORE_TARGET: 'SCORE RUSH', TIME_ATTACK: 'BEAT THE CLOCK', COMBO_STREAK: 'COMBO FEVER',
    BIG_BLAST: 'ONE BIG SHOT', LINE_HUNTER: 'LINE HUNTER', CORE_BREAKER: 'CORE BREAKER',
    DOUBLE_TROUBLE: 'DOUBLE TROUBLE', GOLD_RUSH: 'GOLD RUSH', CROSS_BLITZ: 'CROSS BLITZ',
    SURVIVAL_WAVE: 'SURVIVAL WAVE', BOSS_SCORE: 'SCORE WALL', BOSS_STORM: 'BRICK STORM',
  }),
  vi: Object.freeze({
    SCORE_TARGET: 'ĐẠT ĐIỂM', TIME_ATTACK: 'ĐUA GIỜ', COMBO_STREAK: 'CHUỖI COMBO',
    BIG_BLAST: 'CÚ NỔ LỚN', LINE_HUNTER: 'XÓA HÀNG NHANH', CORE_BREAKER: 'PHÁ Ô LÕI',
    DOUBLE_TROUBLE: 'ĂN ĐÔI LIÊN HOÀN', GOLD_RUSH: 'XÓA Ô VÀNG', CROSS_BLITZ: 'NGANG & DỌC',
    SURVIVAL_WAVE: 'VƯỢT GẠCH RƠI', BOSS_SCORE: 'BỨC TƯỜNG ĐIỂM', BOSS_STORM: 'BÃO GẠCH RƠI',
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
      description: '+15s on timed stages & +3 moves on move-limited stages.', stackHint: '+15s / +3 moves per level',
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
    AEGIS_SHIELD: Object.freeze({
      name: 'AEGIS SHIELD', shortTag: 'SHD',
      description: 'Auto-saves 1 deadlock/stage with a 3×3 blast & fresh tray.', stackHint: '+1 save / stage',
    }),
    POCKET_MAGNET: Object.freeze({
      name: 'POCKET MAGNET', shortTag: 'MAG',
      description: '+35% spawn rate for compact 1–3 cell pieces.', stackHint: '+35% small pieces / lv',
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
      description: '+15s màn Thời Gian & +3 lượt màn giới hạn lượt.', stackHint: '+15s / +3 lượt mỗi cấp',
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
    AEGIS_SHIELD: Object.freeze({
      name: 'KHIÊN CỨU NGUY', shortTag: 'KHIÊN',
      description: 'Tự nổ 3×3 & đổi khay cứu bàn hết nước đi (1 lần/màn).', stackHint: '+1 lần cứu / màn',
    }),
    POCKET_MAGNET: Object.freeze({
      name: 'NAM CHÂM NHỎ', shortTag: 'HÚT',
      description: '+35% tỉ lệ ra mảnh gạch nhỏ 1–3 ô dễ xoay xở.', stackHint: '+35% mảnh nhỏ mỗi cấp',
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
