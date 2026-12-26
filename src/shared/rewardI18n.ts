import { BUFF_TEXTS_I18N, type Language } from './i18nCatalog';
import type {
  MysteryCardId,
  MysteryOutcomeKind,
  ObjectiveType,
  PactId,
  RewardCardId,
  RewardCategory,
  RewardResolutionSummary,
  StageBoostId,
} from './types';

export interface SimpleRewardLocalizedText {
  readonly name: string;
  readonly shortTag: string;
  readonly description: string;
  readonly footHint: string;
}

export interface PactLocalizedText {
  readonly name: string;
  readonly shortTag: string;
  readonly proText: string;
  readonly conText: string;
}

export const REWARD_CATEGORY_LABELS_I18N: Readonly<Record<Language, Readonly<Record<RewardCategory, string>>>> = Object.freeze({
  en: Object.freeze({
    RELIC: 'RELIC',
    STAGE_BOOST: 'NEXT STAGE',
    MYSTERY: 'MYSTERY ?',
    PACT: 'CURSED PACT',
  }),
  vi: Object.freeze({
    RELIC: 'VĨNH VIỄN',
    STAGE_BOOST: 'BỔ TRỢ MÀN SAU',
    MYSTERY: 'BÍ ẨN ?',
    PACT: 'ĐÁNH ĐỔI',
  }),
});

export const STAGE_BOOST_TEXTS_I18N: Readonly<Record<Language, Readonly<Record<StageBoostId, SimpleRewardLocalizedText>>>> = Object.freeze({
  en: Object.freeze({
    BOOST_GOAL_CUT: Object.freeze({
      name: 'TARGET HACK', shortTag: 'HACK',
      description: '-20% objective target on the next stage.', footHint: '1 stage boost',
    }),
    BOOST_GOLD_RUSH: Object.freeze({
      name: 'GOLD RAIN', shortTag: 'GOLD',
      description: 'Seeds 4 Gold tiles (+250 pts each) next stage.', footHint: '1 stage boost',
    }),
    BOOST_TACTICAL_KIT: Object.freeze({
      name: 'TACTICAL KIT', shortTag: 'KIT',
      description: '+2 Reroll & +1 Bomb 3×3 ready next stage.', footHint: '1 stage boost',
    }),
    BOOST_CLEAR_PATH: Object.freeze({
      name: 'BOARD SWEEP', shortTag: 'SWP',
      description: '0 starting obstacles, +25% pts & +1 Reroll.', footHint: '1 stage boost',
    }),
  }),
  vi: Object.freeze({
    BOOST_GOAL_CUT: Object.freeze({
      name: 'GIẢM CHỈ TIÊU', shortTag: 'GIẢM',
      description: 'Giảm -20% mục tiêu màn kế tiếp.', footHint: 'Hiệu lực 1 màn',
    }),
    BOOST_GOLD_RUSH: Object.freeze({
      name: 'MƯA Ô VÀNG', shortTag: 'VÀNG',
      description: 'Rải sẵn 4 ô Vàng (+250 điểm/ô) màn sau.', footHint: 'Hiệu lực 1 màn',
    }),
    BOOST_TACTICAL_KIT: Object.freeze({
      name: 'BỘ TIẾP TẾ', shortTag: 'TIẾP',
      description: 'Tặng +2 Đổi Khay & +1 Bom 3×3 màn sau.', footHint: 'Hiệu lực 1 màn',
    }),
    BOOST_CLEAR_PATH: Object.freeze({
      name: 'DỌN ĐƯỜNG', shortTag: 'DỌN',
      description: 'Xóa gạch cản đầu màn, +25% điểm & +1 Đổi.', footHint: 'Hiệu lực 1 màn',
    }),
  }),
});

export const MYSTERY_TEXTS_I18N: Readonly<Record<Language, Readonly<Record<MysteryCardId, SimpleRewardLocalizedText>>>> = Object.freeze({
  en: Object.freeze({
    MYSTERY_CACHE: Object.freeze({
      name: 'MYSTERY BOX', shortTag: '?',
      description: 'Unlocks a surprise: +2 Relic Lv, Arsenal, +500 Gold, or -25% Goal.',
      footHint: 'Seeded surprise',
    }),
    MYSTERY_PRISM: Object.freeze({
      name: 'WILD PRISM', shortTag: '?+',
      description: 'Unlocks a rare boon: Relic+Bomb, +40% Surge, or Chrono Vault.',
      footHint: 'High-roll boon',
    }),
  }),
  vi: Object.freeze({
    MYSTERY_CACHE: Object.freeze({
      name: 'HỘP BÍ ẨN', shortTag: '?',
      description: 'Mở thưởng bất ngờ: +2 cấp Vĩnh Viễn, Kho Kỹ Năng, +500 Vàng hoặc -25% Mục Tiêu.',
      footHint: 'Bốc theo Seed',
    }),
    MYSTERY_PRISM: Object.freeze({
      name: 'LĂNG KÍNH LẠ', shortTag: '?+',
      description: 'Mở phúc lợi hiếm: Vĩnh Viễn + Bom, +40% Điểm hoặc Kho Thời Gian.',
      footHint: 'Thưởng biến dị',
    }),
  }),
});

export const PACT_TEXTS_I18N: Readonly<Record<Language, Readonly<Record<PactId, PactLocalizedText>>>> = Object.freeze({
  en: Object.freeze({
    PACT_GLASS_CANNON: Object.freeze({
      name: 'GLASS CANNON', shortTag: 'GLS',
      proText: '×1.6 all pts & ×1.5 stage bonus',
      conText: '+4 extra obstacles at start',
    }),
    PACT_TITAN_FORGE: Object.freeze({
      name: 'TITAN FORGE', shortTag: 'TTN',
      proText: '+1.5x Combo step & +2 Bombs',
      conText: 'Heavier pieces spawn more often',
    }),
    PACT_ALL_OR_NOTHING: Object.freeze({
      name: 'ZERO GRACE', shortTag: 'ZRO',
      proText: '+75% multi-line pts & +450 pts now',
      conText: '0 combo grace (must clear back-to-back)',
    }),
    PACT_GREED_TAX: Object.freeze({
      name: 'CURSED GOLD', shortTag: 'TAX',
      proText: '+1 random Relic & 4 Gold tiles',
      conText: '+25% higher objective target',
    }),
  }),
  vi: Object.freeze({
    PACT_GLASS_CANNON: Object.freeze({
      name: 'PHÁO THỦY TINH', shortTag: 'PHÁO',
      proText: '×1.6 mọi điểm & ×1.5 thưởng qua màn',
      conText: '+4 gạch cản đặt sẵn đầu màn',
    }),
    PACT_TITAN_FORGE: Object.freeze({
      name: 'LÒ RÈN NẶNG', shortTag: 'RÈN',
      proText: '+1.5x bậc Combo & +2 Bom 3×3',
      conText: 'Gạch khối nặng ra nhiều hơn',
    }),
    PACT_ALL_OR_NOTHING: Object.freeze({
      name: 'KHÔNG KHOAN NHƯỢNG', shortTag: 'CĂNG',
      proText: '+75% điểm ăn kép & +450 điểm ngay',
      conText: 'Mất 1 nước ân hạn Combo (trượt là gãy)',
    }),
    PACT_GREED_TAX: Object.freeze({
      name: 'VÀNG NGUYỀN RỦA', shortTag: 'NGUYỀN',
      proText: '+1 thẻ Vĩnh Viễn ngẫu nhiên & 4 ô Vàng',
      conText: 'Tăng +25% chỉ tiêu màn kế tiếp',
    }),
  }),
});

export const OBJECTIVE_RULES_I18N: Readonly<Record<Language, Readonly<Record<ObjectiveType, string>>>> = Object.freeze({
  en: Object.freeze({
    SCORE_TARGET: 'Place pieces & clear lines to hit the score goal.',
    TIME_ATTACK: 'Hit the score target before the countdown hits 0s.',
    COMBO_STREAK: 'Chain consecutive line clears (1 grace move allowed).',
    BIG_BLAST: 'Trigger one massive move score or clear multiple lines at once.',
    LINE_HUNTER: 'Clear the required lines before running out of moves.',
    CORE_BREAKER: 'BOSS: Shatter every glowing CORE tile via line clears or Bomb.',
    DOUBLE_TROUBLE: 'Clear 2+ lines in a single move within the move limit.',
    GOLD_RUSH: 'Clear the seeded Gold ★ tiles before moves run out.',
    CROSS_BLITZ: 'Clear both horizontal rows AND vertical columns equally.',
    SURVIVAL_WAVE: 'Hazard bricks drop periodically — clear enough lines to escape.',
    BOSS_SCORE: 'BOSS: Break a massive score wall within limited moves (×1.5 bonus).',
    BOSS_STORM: 'BOSS: Heavy brick storm drops every 2 moves — clear lines to win (×1.5 bonus).',
  }),
  vi: Object.freeze({
    SCORE_TARGET: 'Xếp gạch và ăn hàng/cột để ghi đủ điểm mục tiêu của màn.',
    TIME_ATTACK: 'Ghi đủ điểm mục tiêu trước khi đồng hồ đếm ngược về 0 giây!',
    COMBO_STREAK: 'Ăn hàng liên tục để tăng bậc Combo (được phép nghỉ tối đa 1 lượt giữa chừng).',
    BIG_BLAST: 'Chỉ trong 1 lần đặt: ghi đủ điểm mục tiêu HOẶC xóa liền nhiều hàng cùng lúc!',
    LINE_HUNTER: 'Xóa đủ số hàng/cột yêu cầu trước khi dùng hết lượt đặt gạch.',
    CORE_BREAKER: 'MÀN BOSS: Xóa hàng đi qua hoặc thả Bom 3×3 để phá hết mọi ô LÕI phát sáng (×1.5 thưởng).',
    DOUBLE_TROUBLE: 'Trong 1 lần đặt, xóa cùng lúc từ 2 hàng/cột trở lên đủ số lần yêu cầu.',
    GOLD_RUSH: 'Ăn hàng đi qua hoặc dùng Bom để xóa đủ số ô Vàng ★ trước khi hết lượt.',
    CROSS_BLITZ: 'Xóa đủ cả số hàng ngang lẫn số cột dọc yêu cầu (không cần xóa cùng 1 lượt).',
    SURVIVAL_WAVE: 'Cứ vài lượt sẽ có gạch cản rơi xuống — xóa đủ số hàng để vượt màn!',
    BOSS_SCORE: 'MÀN BOSS: Vượt mốc điểm lớn trong số lượt giới hạn — thử thách sức mạnh Combo (×1.5 thưởng).',
    BOSS_STORM: 'MÀN BOSS: Bão gạch cản rơi dày mỗi 2 lượt — xóa đủ hàng để hạ Boss (×1.5 thưởng).',
  }),
});

export const getRewardCategoryLabel = (cat: RewardCategory, lang: Language): string => REWARD_CATEGORY_LABELS_I18N[lang][cat];
export const getStageBoostText = (id: StageBoostId, lang: Language): SimpleRewardLocalizedText => STAGE_BOOST_TEXTS_I18N[lang][id];
export const getMysteryText = (id: MysteryCardId, lang: Language): SimpleRewardLocalizedText => MYSTERY_TEXTS_I18N[lang][id];
export const getPactText = (id: PactId, lang: Language): PactLocalizedText => PACT_TEXTS_I18N[lang][id];
export const getObjectiveRuleText = (type: ObjectiveType, lang: Language): string => OBJECTIVE_RULES_I18N[lang][type];

export function formatMysteryRevealText(summary: RewardResolutionSummary | null, lang: Language): string | null {
  if (!summary || summary.category !== 'MYSTERY' || !summary.mysteryOutcome) return null;
  const buffName = summary.grantedBuffId ? BUFF_TEXTS_I18N[lang][summary.grantedBuffId].name : null;
  const outcome: MysteryOutcomeKind = summary.mysteryOutcome;
  if (lang === 'vi') {
    switch (outcome) {
      case 'DOUBLE_RELIC':
        return buffName ? `MỞ BÍ ẨN: +2 CẤP ${buffName} (CẤP ${summary.grantedBuffLevel})` : `MỞ BÍ ẨN: +${summary.bonusScore} ĐIỂM THƯỞNG`;
      case 'TACTICAL_ARSENAL': return 'MỞ BÍ ẨN: KHO KỸ NĂNG (+2 ĐỔI KHAY & +2 BOM)';
      case 'GOLD_JACKPOT': return `MỞ BÍ ẨN: JACKPOT +${summary.bonusScore} ĐIỂM & ${summary.extraGoldTiles} Ô VÀNG`;
      case 'GOAL_SABOTAGE': return 'MỞ BÍ ẨN: -25% CHỈ TIÊU & +1 KHIÊN CỨU NGUY';
      case 'RARE_RELIC_BOMB':
        return buffName ? `MỞ BÍ ẨN: ${buffName} CẤP ${summary.grantedBuffLevel} & +1 BOM` : 'MỞ BÍ ẨN: +400 ĐIỂM & +2 BOM';
      case 'SCORE_SURGE': return `MỞ BÍ ẨN: +40% ĐIỂM MÀN NÀY & +${summary.bonusScore} ĐIỂM NGAY`;
      case 'CHRONO_VAULT': return 'MỞ BÍ ẨN: +20s/+5 LƯỢT, 0 GẠCH CẢN & 2 Ô VÀNG';
    }
  }
  switch (outcome) {
    case 'DOUBLE_RELIC':
      return buffName ? `MYSTERY: +2 LV ${buffName} (LV.${summary.grantedBuffLevel})` : `MYSTERY: +${summary.bonusScore} BONUS PTS`;
    case 'TACTICAL_ARSENAL': return 'MYSTERY: TACTICAL ARSENAL (+2 REROLL & +2 BOMB)';
    case 'GOLD_JACKPOT': return `MYSTERY: JACKPOT +${summary.bonusScore} PTS & ${summary.extraGoldTiles} GOLD TILES`;
    case 'GOAL_SABOTAGE': return 'MYSTERY: -25% GOAL TARGET & +1 AEGIS SHIELD';
    case 'RARE_RELIC_BOMB':
      return buffName ? `MYSTERY: ${buffName} LV.${summary.grantedBuffLevel} & +1 BOMB` : 'MYSTERY: +400 PTS & +2 BOMB';
    case 'SCORE_SURGE': return `MYSTERY: +40% STAGE PTS & +${summary.bonusScore} BONUS PTS`;
    case 'CHRONO_VAULT': return 'MYSTERY: +20s/+5 MOVES, 0 OBSTACLES & 2 GOLD';
  }
}

export function formatRewardAcquiredHint(summary: RewardResolutionSummary, lang: Language): string {
  if (summary.category === 'MYSTERY') return formatMysteryRevealText(summary, lang) ?? (lang === 'vi' ? 'ĐÃ MỞ THẺ BÍ ẨN!' : 'MYSTERY UNLOCKED!');
  if (summary.category === 'RELIC' && summary.grantedBuffId) {
    const name = BUFF_TEXTS_I18N[lang][summary.grantedBuffId].name;
    return lang === 'vi' ? `${name} CẤP ${summary.grantedBuffLevel}` : `${name} LV.${summary.grantedBuffLevel}`;
  }
  if (summary.category === 'STAGE_BOOST') {
    const text = STAGE_BOOST_TEXTS_I18N[lang][summary.cardId as StageBoostId];
    return lang === 'vi' ? `BỔ TRỢ: ${text.name}` : `BOOST: ${text.name}`;
  }
  const pact = PACT_TEXTS_I18N[lang][summary.cardId as PactId];
  return lang === 'vi' ? `ĐÁNH ĐỔI: ${pact.name}` : `PACT: ${pact.name}`;
}

export function getRewardCardDisplayName(cardId: RewardCardId, category: RewardCategory, lang: Language): string {
  if (category === 'RELIC') return BUFF_TEXTS_I18N[lang][cardId as keyof typeof BUFF_TEXTS_I18N.en].name;
  if (category === 'STAGE_BOOST') return STAGE_BOOST_TEXTS_I18N[lang][cardId as StageBoostId].name;
  if (category === 'MYSTERY') return MYSTERY_TEXTS_I18N[lang][cardId as MysteryCardId].name;
  return PACT_TEXTS_I18N[lang][cardId as PactId].name;
}
