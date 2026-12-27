import {
  COMBO_AMPLIFIER_STEP,
  LINE_SHARPER_STEP,
  MIDAS_MOVE_INTERVAL,
  POCKET_MAGNET_WEIGHT_STEP,
  TIME_WARP_EXTRA_MOVES,
  TIME_WARP_EXTRA_SECONDS,
  getBuffDefinition,
} from '../core/rewardCatalog';
import { getBuffText, type Language } from '../shared/i18n';
import type { BuffId, BuffSnapshot, BuffStack } from '../shared/types';

export const BUFF_ICONS: Readonly<Record<BuffId, string>> = Object.freeze({
  COMBO_AMPLIFIER: '🔥',
  REROLL_TRAY: '🎲',
  TIME_WARP: '⏱',
  LINE_SHARPER: '⚡',
  SAFETY_BOMB: '💣',
  GOLDEN_TOUCH: '★',
  AEGIS_SHIELD: '🛡',
  POCKET_MAGNET: '🧲',
});

export interface RelicTooltipModel {
  readonly id: BuffId;
  readonly icon: string;
  readonly title: string;
  readonly levelLabel: string;
  readonly description: string;
  readonly effectLine: string;
  readonly tapHint: string;
  readonly accentColor: number;
}

export function getBuffIcon(id: BuffId): string {
  return BUFF_ICONS[id];
}

export function formatBadgePillLabel(stack: BuffStack, lang: Language): string {
  const shortTag = getBuffText(stack.id, lang).shortTag;
  return `${BUFF_ICONS[stack.id]} ${shortTag}×${stack.level}`;
}

export function formatRelicLiveEffect(stack: BuffStack, buffs: BuffSnapshot, lang: Language): string {
  const lv = Math.max(1, stack.level);
  const vi = lang === 'vi';
  switch (stack.id) {
    case 'COMBO_AMPLIFIER': {
      const bonus = (lv * COMBO_AMPLIFIER_STEP).toFixed(1);
      return vi ? `HIỆU LỰC: +${bonus}x mỗi bậc Combo` : `ACTIVE: +${bonus}x per Combo step`;
    }
    case 'REROLL_TRAY':
      return vi
        ? `CÒN ${buffs.rerollCharges} LƯỢT ĐỔI KHAY MÀN NÀY`
        : `${buffs.rerollCharges} REROLL LEFT THIS STAGE`;
    case 'TIME_WARP': {
      const sec = lv * TIME_WARP_EXTRA_SECONDS;
      const moves = lv * TIME_WARP_EXTRA_MOVES;
      return vi ? `HIỆU LỰC: +${sec}s • +${moves} lượt đặt` : `ACTIVE: +${sec}s • +${moves} moves`;
    }
    case 'LINE_SHARPER': {
      const pct = Math.round(lv * LINE_SHARPER_STEP * 100);
      return vi ? `HIỆU LỰC: +${pct}% điểm khi ăn 2+ hàng` : `ACTIVE: +${pct}% on 2+ line clears`;
    }
    case 'SAFETY_BOMB':
      return vi
        ? `CÒN ${buffs.bombCharges} QUẢ BOM 3×3 MÀN NÀY`
        : `${buffs.bombCharges} BOMB CHARGES LEFT THIS STAGE`;
    case 'GOLDEN_TOUCH': {
      const left = Math.max(1, MIDAS_MOVE_INTERVAL - buffs.midasMoveCounter);
      return vi
        ? `+${lv} Ô VÀNG / ${MIDAS_MOVE_INTERVAL} LƯỢT (CÒN ${left} LƯỢT)`
        : `+${lv} GOLD / ${MIDAS_MOVE_INTERVAL} MOVES (${left} LEFT)`;
    }
    case 'AEGIS_SHIELD':
      return vi
        ? `CÒN ${buffs.shieldCharges} LẦN TỰ CỨU MÀN NÀY`
        : `${buffs.shieldCharges} AUTO-SAVE LEFT THIS STAGE`;
    case 'POCKET_MAGNET': {
      const pct = Math.round(lv * POCKET_MAGNET_WEIGHT_STEP * 100);
      return vi ? `HIỆU LỰC: +${pct}% tỉ lệ gạch nhỏ 1–3 ô` : `ACTIVE: +${pct}% compact 1–3 cell pieces`;
    }
  }
}

export function buildRelicTooltipModel(stack: BuffStack, buffs: BuffSnapshot, lang: Language): RelicTooltipModel {
  const def = getBuffDefinition(stack.id);
  const text = getBuffText(stack.id, lang);
  const icon = BUFF_ICONS[stack.id];
  return {
    id: stack.id,
    icon,
    title: `${icon} ${text.name}`,
    levelLabel: lang === 'vi' ? `CẤP ${stack.level}` : `LV.${stack.level}`,
    description: text.description,
    effectLine: formatRelicLiveEffect(stack, buffs, lang),
    tapHint: lang === 'vi' ? 'CHẠM ĐỂ ĐÓNG' : 'TAP TO CLOSE',
    accentColor: def.accentColor,
  };
}
