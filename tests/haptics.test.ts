import { describe, expect, it } from 'vitest';
import {
  createHapticsController,
  detectCapacitorHaptics,
  resolveClearImpactStyle,
  resolvePlacementImpactStyle,
  type CapacitorHapticsPlugin,
  type HapticImpactStyle,
  type HapticNotificationType,
} from '../src/platform/haptics';
import { createDomainEventBus } from '../src/shared/eventBus';

interface RecordedHaptic {
  readonly kind: 'impact' | 'notification' | 'selectionStart' | 'selectionChanged';
  readonly value?: HapticImpactStyle | HapticNotificationType;
}

function createMockHapticsPlugin(): { readonly plugin: CapacitorHapticsPlugin; readonly calls: RecordedHaptic[] } {
  const calls: RecordedHaptic[] = [];
  const plugin: CapacitorHapticsPlugin = {
    impact: ({ style }) => { calls.push({ kind: 'impact', value: style }); },
    notification: ({ type }) => { calls.push({ kind: 'notification', value: type }); },
    selectionStart: () => { calls.push({ kind: 'selectionStart' }); },
    selectionChanged: () => { calls.push({ kind: 'selectionChanged' }); },
  };
  return { plugin, calls };
}

describe('M4.3 Capacitor-Ready Haptics Bridge', () => {
  it('safely no-ops on Windows/Web browsers without Capacitor native runtime', () => {
    expect(detectCapacitorHaptics({})).toBeNull();
    expect(
      detectCapacitorHaptics({
        Capacitor: {
          isNativePlatform: () => false,
          Plugins: { Haptics: createMockHapticsPlugin().plugin },
        },
      }),
    ).toBeNull();

    const haptics = createHapticsController({ plugin: null });
    expect(haptics.isNativeAvailable()).toBe(false);
    expect(() => {
      haptics.pickup();
      haptics.place(9);
      haptics.invalid();
      haptics.clear(4, true);
      haptics.coreBreak();
      haptics.bombDetonate();
      haptics.stageClear();
      haptics.buffPick();
      haptics.runOver();
    }).not.toThrow();
  });

  it('detects Capacitor native Haptics plugin and maps weight, line clears, and notifications accurately', () => {
    const { plugin, calls } = createMockHapticsPlugin();
    const detected = detectCapacitorHaptics({
      Capacitor: { isNativePlatform: () => true, Plugins: { Haptics: plugin } },
    });
    expect(detected).toBe(plugin);

    expect(resolvePlacementImpactStyle(1)).toBe('LIGHT');
    expect(resolvePlacementImpactStyle(3)).toBe('LIGHT');
    expect(resolvePlacementImpactStyle(5)).toBe('MEDIUM');
    expect(resolvePlacementImpactStyle(9)).toBe('HEAVY');

    expect(resolveClearImpactStyle(1, false)).toBe('MEDIUM');
    expect(resolveClearImpactStyle(2, false)).toBe('MEDIUM');
    expect(resolveClearImpactStyle(3, false)).toBe('HEAVY');
    expect(resolveClearImpactStyle(1, true)).toBe('HEAVY');

    let clock = 0;
    const haptics = createHapticsController({ plugin, cooldownMs: 24, nowMs: () => clock });
    expect(haptics.isNativeAvailable()).toBe(true);

    haptics.pickup(); clock += 30;
    haptics.place(1); clock += 30;
    haptics.place(5); clock += 30;
    haptics.place(9); clock += 30;
    haptics.invalid(); clock += 30;
    haptics.stageClear(); clock += 30;
    haptics.buffPick(); clock += 30;
    haptics.runOver();

    expect(calls).toEqual([
      { kind: 'selectionStart' },
      { kind: 'impact', value: 'LIGHT' },
      { kind: 'impact', value: 'MEDIUM' },
      { kind: 'impact', value: 'HEAVY' },
      { kind: 'notification', value: 'WARNING' },
      { kind: 'notification', value: 'SUCCESS' },
      { kind: 'selectionChanged' },
      { kind: 'notification', value: 'ERROR' },
    ]);
  });

  it('applies priority cooldown to avoid muddy double-buzzes while allowing stronger hits to escalate', () => {
    const { plugin, calls } = createMockHapticsPlugin();
    let clock = 100;
    const haptics = createHapticsController({ plugin, cooldownMs: 24, nowMs: () => clock });

    // Light placement followed immediately (0ms) by heavy Triple Clear -> escalates cleanly
    haptics.place(2);
    haptics.clear(3, false);
    // Immediate weaker event within 24ms -> skipped
    clock += 10;
    haptics.coreBreak();
    // After cooldown expires -> fires again
    clock += 20;
    haptics.coreBreak();

    expect(calls).toEqual([
      { kind: 'impact', value: 'LIGHT' },
      { kind: 'impact', value: 'HEAVY' },
      { kind: 'impact', value: 'MEDIUM' },
    ]);

    // Respects setEnabled(false)
    haptics.setEnabled(false);
    clock += 100;
    haptics.bombDetonate();
    expect(calls).toHaveLength(3);
  });

  it('binds cleanly to EventBus and swallows native plugin rejections without interrupting gameplay', () => {
    const bus = createDomainEventBus();
    const { plugin, calls } = createMockHapticsPlugin();
    let clock = 0;
    const haptics = createHapticsController({ plugin, cooldownMs: 0, nowMs: () => (clock += 50) });
    const unbind = haptics.bindEvents(bus);

    bus.emit('PIECE_PLACED', { pieceId: 'SQ3', originRow: 0, originCol: 0, colorId: 1, placedCells: Array.from({ length: 9 }, (_, i) => ({ row: Math.floor(i / 3), col: i % 3 })) });
    bus.emit('LINES_CLEARED', { rows: [0, 1, 2], cols: [], clearedCells: [], linesCleared: 3, clearedCoreCount: 0, clearedGoldCount: 0, isAllClear: false });
    bus.emit('BOMB_DETONATED', { centerRow: 2, centerCol: 2, destroyedCells: [{ row: 2, col: 2 }], clearedCoreCount: 0, clearedGoldCount: 0, bonusPoints: 50, remainingCharges: 0 });
    bus.emit('STAGE_CLEARED', { stageNumber: 1, stageScore: 500, stageBonus: 250, runScore: 750 });
    bus.emit('RUN_FAILED', { stageNumber: 1, runScore: 750, reason: 'TIME_UP' });

    expect(calls.map((c) => c.value)).toEqual(['HEAVY', 'HEAVY', 'HEAVY', 'SUCCESS', 'ERROR']);

    unbind();
    bus.emit('STAGE_CLEARED', { stageNumber: 2, stageScore: 900, stageBonus: 500, runScore: 1400 });
    expect(calls).toHaveLength(5);

    const faulty = createHapticsController({
      plugin: {
        impact: () => Promise.reject(new Error('Taptic unavailable')),
        notification: () => { throw new Error('Native error'); },
      },
    });
    expect(() => { faulty.place(4); faulty.invalid(); }).not.toThrow();
  });
});
