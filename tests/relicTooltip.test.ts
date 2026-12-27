import { describe, expect, it } from 'vitest';
import { ALL_BUFF_IDS } from '../src/core/rewardCatalog';
import type { BuffSnapshot } from '../src/shared/types';
import {
  BUFF_ICONS,
  buildRelicTooltipModel,
  formatBadgePillLabel,
  formatRelicLiveEffect,
} from '../src/ui/relicTooltipModel';

function makeSnapshot(overrides: Partial<BuffSnapshot> = {}): BuffSnapshot {
  return {
    stacks: [],
    rerollCharges: 2,
    bombCharges: 1,
    shieldCharges: 1,
    midasMoveCounter: 2,
    pendingChoices: [],
    pendingOffers: [],
    queuedStageBoosts: [],
    activeStageBoosts: [],
    queuedPacts: [],
    activePacts: [],
    queuedMysteryOutcome: null,
    activeMysteryOutcome: null,
    lastRewardSummary: null,
    ...overrides,
  };
}

describe('relicTooltipModel', () => {
  it('provides an icon and formatted pill label for every Relic in EN and VI', () => {
    for (const id of ALL_BUFF_IDS) {
      expect(BUFF_ICONS[id].length).toBeGreaterThan(0);
      const viPill = formatBadgePillLabel({ id, level: 2 }, 'vi');
      const enPill = formatBadgePillLabel({ id, level: 2 }, 'en');
      expect(viPill).toContain(BUFF_ICONS[id]);
      expect(viPill).toContain('×2');
      expect(enPill).toContain(BUFF_ICONS[id]);
      expect(enPill).toContain('×2');
    }
  });

  it('builds complete bilingual tooltip descriptions and live per-level status for all 8 Relics', () => {
    const buffs = makeSnapshot({ rerollCharges: 2, bombCharges: 1, shieldCharges: 1, midasMoveCounter: 3 });

    for (const id of ALL_BUFF_IDS) {
      const vi = buildRelicTooltipModel({ id, level: 2 }, buffs, 'vi');
      const en = buildRelicTooltipModel({ id, level: 2 }, buffs, 'en');

      expect(vi.title).toContain(BUFF_ICONS[id]);
      expect(vi.levelLabel).toBe('CẤP 2');
      expect(vi.description.length).toBeGreaterThan(10);
      expect(vi.effectLine.length).toBeGreaterThan(8);
      expect(vi.tapHint).toBe('CHẠM ĐỂ ĐÓNG');

      expect(en.title).toContain(BUFF_ICONS[id]);
      expect(en.levelLabel).toBe('LV.2');
      expect(en.description.length).toBeGreaterThan(10);
      expect(en.effectLine.length).toBeGreaterThan(8);
      expect(en.tapHint).toBe('TAP TO CLOSE');
    }
  });

  it('reflects live remaining charges and Midas move countdown accurately', () => {
    const buffs = makeSnapshot({ shieldCharges: 0, bombCharges: 2, midasMoveCounter: 4 });

    expect(formatRelicLiveEffect({ id: 'AEGIS_SHIELD', level: 1 }, buffs, 'vi')).toContain('0');
    expect(formatRelicLiveEffect({ id: 'SAFETY_BOMB', level: 2 }, buffs, 'en')).toContain('2');
    expect(formatRelicLiveEffect({ id: 'GOLDEN_TOUCH', level: 3 }, buffs, 'vi')).toContain('+3');
    expect(formatRelicLiveEffect({ id: 'GOLDEN_TOUCH', level: 3 }, buffs, 'vi')).toContain('1 LƯỢT');
    expect(formatRelicLiveEffect({ id: 'COMBO_AMPLIFIER', level: 2 }, buffs, 'vi')).toContain('+1.0x');
    expect(formatRelicLiveEffect({ id: 'LINE_SHARPER', level: 2 }, buffs, 'en')).toContain('+80%');
  });
});
