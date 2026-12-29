import type { RewardCardId } from '../shared/types';

function icon(body: string): string {
  return `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${body}</svg>`;
}

/**
 * 18 crisp 24x24 Retro handheld/arcade SVG icons (zero external dependencies)
 * covering every RewardCardId across Relics, Next-Stage Boosts, Mystery & Pacts.
 */
export const REWARD_ICON_SVGS: Readonly<Record<RewardCardId, string>> = Object.freeze({
  // 8 Permanent Relics
  COMBO_AMPLIFIER: icon('<path d="M13 2L5 13h6l-1 9 9-12h-6z" fill="currentColor" fill-opacity="0.22"/>'),
  REROLL_TRAY: icon('<rect x="4" y="4" width="16" height="16" rx="2" fill="currentColor" fill-opacity="0.16"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="9" cy="15" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/>'),
  TIME_WARP: icon('<path d="M6 3h12M6 21h12M7 3v4l5 5 5-5V3M7 21v-4l5-5 5 5v4" fill="currentColor" fill-opacity="0.14"/>'),
  LINE_SHARPER: icon('<path d="M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="currentColor" fill-opacity="0.22"/>'),
  SAFETY_BOMB: icon('<circle cx="11" cy="14" r="6.5" fill="currentColor" fill-opacity="0.22"/><path d="M15 8l3-3M19 3v2M21 5h-2M17 2l1 1"/>'),
  GOLDEN_TOUCH: icon('<path d="M12 3l2.6 5.5L20 9.4l-4 4 1 5.6L12 16.2 7 19l1-5.6-4-4 5.4-.9z" fill="currentColor" fill-opacity="0.24"/>'),
  AEGIS_SHIELD: icon('<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" fill="currentColor" fill-opacity="0.2"/><path d="M12 8v8M9 12h6"/>'),
  POCKET_MAGNET: icon('<path d="M6 4v9a6 6 0 0 0 12 0V4h-3.5v9a2.5 2.5 0 0 1-5 0V4z" fill="currentColor" fill-opacity="0.2"/><path d="M6 8h3.5M14.5 8H18"/>'),

  // 4 Next-Stage Boosts
  BOOST_GOAL_CUT: icon('<circle cx="12" cy="12" r="7" fill="currentColor" fill-opacity="0.14"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'),
  BOOST_GOLD_RUSH: icon('<rect x="4" y="13" width="16" height="6" fill="currentColor" fill-opacity="0.22"/><rect x="7" y="7" width="10" height="6" fill="currentColor" fill-opacity="0.16"/><path d="M12 2v3M6 4l1.5 1.5M18 4l-1.5 1.5"/>'),
  BOOST_TACTICAL_KIT: icon('<rect x="3" y="7" width="18" height="13" rx="1" fill="currentColor" fill-opacity="0.18"/><path d="M8 7V4h8v3M12 10v6M9 13h6"/>'),
  BOOST_CLEAR_PATH: icon('<path d="M4 7l5 5-5 5M11 7l5 5-5 5M18 6v12"/>'),

  // 2 Mystery Cards
  MYSTERY_CACHE: icon('<rect x="3" y="6" width="18" height="14" rx="1" fill="currentColor" fill-opacity="0.18"/><path d="M3 11h18M9.5 13.5a2.5 2.5 0 0 1 5 0c0 1.5-2.5 1.8-2.5 3M12 19h.01"/>'),
  MYSTERY_PRISM: icon('<polygon points="12,2 21,12 12,22 3,12" fill="currentColor" fill-opacity="0.2"/><path d="M12 2v20M3 12h18"/>'),

  // 4 Cursed Pacts
  PACT_GLASS_CANNON: icon('<path d="M19 5L5 19M13 5h6v6M8 12l4 4" /><polygon points="19,5 14,7 17,10" fill="currentColor"/>'),
  PACT_TITAN_FORGE: icon('<path d="M4 8h16v3l-4 3v5H8v-5l-4-3z" fill="currentColor" fill-opacity="0.2"/><path d="M6 19h12M9 4h6"/>'),
  PACT_ALL_OR_NOTHING: icon('<path d="M6 12a6 6 0 1 1 12 0v4H6z" fill="currentColor" fill-opacity="0.2"/><rect x="9" y="10" width="2" height="2" fill="currentColor"/><rect x="13" y="10" width="2" height="2" fill="currentColor"/><path d="M9 16v3M12 16v3M15 16v3"/>'),
  PACT_GREED_TAX: icon('<path d="M12 4v16M5 7h14M7 7l-3 6h6zM17 7l-3 6h6zM8 20h8" fill="currentColor" fill-opacity="0.16"/>'),
});

export function getRewardIconSvg(cardId: RewardCardId): string {
  return REWARD_ICON_SVGS[cardId];
}
