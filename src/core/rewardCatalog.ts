import type {
  BuffId,
  MysteryCardId,
  MysteryOutcomeKind,
  PactId,
  RewardCardId,
  RewardCategory,
  StageBoostId,
} from '../shared/types';

export const MAX_BUFF_SLOTS = 5;
export const MAX_BUFF_LEVEL = 5;
export const REWARD_OFFER_COUNT = 4;
export const MIDAS_MOVE_INTERVAL = 5;
export const COMBO_AMPLIFIER_STEP = 0.5;
export const LINE_SHARPER_STEP = 0.4;
export const TIME_WARP_EXTRA_SECONDS = 15;
export const TIME_WARP_EXTRA_MOVES = 3;
export const POCKET_MAGNET_WEIGHT_STEP = 0.35;

export const ALL_BUFF_IDS: readonly BuffId[] = [
  'COMBO_AMPLIFIER', 'REROLL_TRAY', 'TIME_WARP', 'LINE_SHARPER',
  'SAFETY_BOMB', 'GOLDEN_TOUCH', 'AEGIS_SHIELD', 'POCKET_MAGNET',
];

export const ALL_STAGE_BOOST_IDS: readonly StageBoostId[] = [
  'BOOST_GOAL_CUT', 'BOOST_GOLD_RUSH', 'BOOST_TACTICAL_KIT', 'BOOST_CLEAR_PATH',
];

export const ALL_MYSTERY_CARD_IDS: readonly MysteryCardId[] = [
  'MYSTERY_CACHE', 'MYSTERY_PRISM',
];

export const ALL_PACT_IDS: readonly PactId[] = [
  'PACT_GLASS_CANNON', 'PACT_TITAN_FORGE', 'PACT_ALL_OR_NOTHING', 'PACT_GREED_TAX',
];

export const ALL_MYSTERY_OUTCOMES: readonly MysteryOutcomeKind[] = [
  'DOUBLE_RELIC', 'TACTICAL_ARSENAL', 'GOLD_JACKPOT', 'GOAL_SABOTAGE',
  'RARE_RELIC_BOMB', 'SCORE_SURGE', 'CHRONO_VAULT',
];

export const ALL_DEBUG_GRANTABLE_REWARDS: readonly RewardCardId[] = [
  ...ALL_BUFF_IDS,
  ...ALL_STAGE_BOOST_IDS,
  ...ALL_PACT_IDS,
];

export interface BuffDefinition {
  readonly id: BuffId;
  readonly name: string;
  readonly shortTag: string;
  readonly accentHex: string;
  readonly accentColor: number;
  readonly description: string;
  readonly stackHint: string;
}

export interface RewardCardMeta {
  readonly id: RewardCardId;
  readonly category: RewardCategory;
  readonly name: string;
  readonly shortTag: string;
  readonly accentHex: string;
  readonly accentColor: number;
}

export const BUFF_DEFINITIONS: Readonly<Record<BuffId, BuffDefinition>> = {
  COMBO_AMPLIFIER: {
    id: 'COMBO_AMPLIFIER', name: 'OVERDRIVE', shortTag: 'OVR', accentHex: '#ff3d8b', accentColor: 0xff3d8b,
    description: '+0.5x added to every Combo Multiplier step.', stackHint: '+0.5x per level',
  },
  REROLL_TRAY: {
    id: 'REROLL_TRAY', name: 'FRESH HAND', shortTag: 'RRL', accentHex: '#3bf0ff', accentColor: 0x3bf0ff,
    description: 'Unlocks REROLL (1 free tray swap per stage).', stackHint: '+1 charge / stage',
  },
  TIME_WARP: {
    id: 'TIME_WARP', name: 'CHRONO CHIP', shortTag: 'TIM', accentHex: '#9d4edd', accentColor: 0x9d4edd,
    description: '+15s on timed stages & +3 moves on move-limited stages.', stackHint: '+15s / +3 moves per level',
  },
  LINE_SHARPER: {
    id: 'LINE_SHARPER', name: 'PRISM EDGE', shortTag: 'PRS', accentHex: '#2ce68a', accentColor: 0x2ce68a,
    description: '+40% bonus points on 2+ simultaneous line clears.', stackHint: '+40% per level',
  },
  SAFETY_BOMB: {
    id: 'SAFETY_BOMB', name: 'NOVA BLAST', shortTag: 'BMB', accentHex: '#ff5a47', accentColor: 0xff5a47,
    description: 'Unlocks 3x3 BOMB (1 free blast per stage when stuck).', stackHint: '+1 charge / stage',
  },
  GOLDEN_TOUCH: {
    id: 'GOLDEN_TOUCH', name: 'MIDAS CIRCUIT', shortTag: 'MDS', accentHex: '#ffc857', accentColor: 0xffc857,
    description: 'Every 5 moves, turns a tile Gold (+150 pts when cleared).', stackHint: '+1 Gold tile per trigger',
  },
  AEGIS_SHIELD: {
    id: 'AEGIS_SHIELD', name: 'AEGIS SHIELD', shortTag: 'SHD', accentHex: '#4de6ff', accentColor: 0x4de6ff,
    description: 'Auto-saves 1 deadlock/stage with a 3×3 blast & fresh tray.', stackHint: '+1 save / stage',
  },
  POCKET_MAGNET: {
    id: 'POCKET_MAGNET', name: 'POCKET MAGNET', shortTag: 'MAG', accentHex: '#7ef9a4', accentColor: 0x7ef9a4,
    description: '+35% spawn rate for compact 1–3 cell pieces.', stackHint: '+35% small pieces / lv',
  },
};

export const STAGE_BOOST_DEFINITIONS: Readonly<Record<StageBoostId, RewardCardMeta>> = {
  BOOST_GOAL_CUT: {
    id: 'BOOST_GOAL_CUT', category: 'STAGE_BOOST', name: 'TARGET HACK', shortTag: 'HACK',
    accentHex: '#2ce68a', accentColor: 0x2ce68a,
  },
  BOOST_GOLD_RUSH: {
    id: 'BOOST_GOLD_RUSH', category: 'STAGE_BOOST', name: 'GOLD RAIN', shortTag: 'GOLD',
    accentHex: '#ffc857', accentColor: 0xffc857,
  },
  BOOST_TACTICAL_KIT: {
    id: 'BOOST_TACTICAL_KIT', category: 'STAGE_BOOST', name: 'TACTICAL KIT', shortTag: 'KIT',
    accentHex: '#3bf0ff', accentColor: 0x3bf0ff,
  },
  BOOST_CLEAR_PATH: {
    id: 'BOOST_CLEAR_PATH', category: 'STAGE_BOOST', name: 'BOARD SWEEP', shortTag: 'SWP',
    accentHex: '#66d9ff', accentColor: 0x66d9ff,
  },
};

export const MYSTERY_CARD_DEFINITIONS: Readonly<Record<MysteryCardId, RewardCardMeta>> = {
  MYSTERY_CACHE: {
    id: 'MYSTERY_CACHE', category: 'MYSTERY', name: 'MYSTERY BOX', shortTag: '?',
    accentHex: '#c77dff', accentColor: 0xc77dff,
  },
  MYSTERY_PRISM: {
    id: 'MYSTERY_PRISM', category: 'MYSTERY', name: 'WILD PRISM', shortTag: '?+',
    accentHex: '#ff79c6', accentColor: 0xff79c6,
  },
};

export const PACT_DEFINITIONS: Readonly<Record<PactId, RewardCardMeta>> = {
  PACT_GLASS_CANNON: {
    id: 'PACT_GLASS_CANNON', category: 'PACT', name: 'GLASS CANNON', shortTag: 'GLS',
    accentHex: '#ff4d6d', accentColor: 0xff4d6d,
  },
  PACT_TITAN_FORGE: {
    id: 'PACT_TITAN_FORGE', category: 'PACT', name: 'TITAN FORGE', shortTag: 'TTN',
    accentHex: '#ff6b4a', accentColor: 0xff6b4a,
  },
  PACT_ALL_OR_NOTHING: {
    id: 'PACT_ALL_OR_NOTHING', category: 'PACT', name: 'ZERO GRACE', shortTag: 'ZRO',
    accentHex: '#ff2e93', accentColor: 0xff2e93,
  },
  PACT_GREED_TAX: {
    id: 'PACT_GREED_TAX', category: 'PACT', name: 'CURSED GOLD', shortTag: 'TAX',
    accentHex: '#ff9f1c', accentColor: 0xff9f1c,
  },
};

export function isBuffId(value: unknown): value is BuffId {
  return typeof value === 'string' && (ALL_BUFF_IDS as readonly string[]).includes(value);
}

export function isStageBoostId(value: unknown): value is StageBoostId {
  return typeof value === 'string' && (ALL_STAGE_BOOST_IDS as readonly string[]).includes(value);
}

export function isMysteryCardId(value: unknown): value is MysteryCardId {
  return typeof value === 'string' && (ALL_MYSTERY_CARD_IDS as readonly string[]).includes(value);
}

export function isPactId(value: unknown): value is PactId {
  return typeof value === 'string' && (ALL_PACT_IDS as readonly string[]).includes(value);
}

export function isMysteryOutcomeKind(value: unknown): value is MysteryOutcomeKind {
  return typeof value === 'string' && (ALL_MYSTERY_OUTCOMES as readonly string[]).includes(value);
}

export function isRewardCardId(value: unknown): value is RewardCardId {
  return isBuffId(value) || isStageBoostId(value) || isMysteryCardId(value) || isPactId(value);
}

export function getBuffDefinition(id: BuffId): BuffDefinition {
  return BUFF_DEFINITIONS[id];
}

export function getRewardCardCategory(id: RewardCardId): RewardCategory {
  if (isBuffId(id)) return 'RELIC';
  if (isStageBoostId(id)) return 'STAGE_BOOST';
  if (isMysteryCardId(id)) return 'MYSTERY';
  return 'PACT';
}

export function getRewardCardMeta(id: RewardCardId): RewardCardMeta {
  if (isBuffId(id)) {
    const b = BUFF_DEFINITIONS[id];
    return { id: b.id, category: 'RELIC', name: b.name, shortTag: b.shortTag, accentHex: b.accentHex, accentColor: b.accentColor };
  }
  if (isStageBoostId(id)) return STAGE_BOOST_DEFINITIONS[id];
  if (isMysteryCardId(id)) return MYSTERY_CARD_DEFINITIONS[id];
  return PACT_DEFINITIONS[id];
}
