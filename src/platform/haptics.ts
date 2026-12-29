import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import type { EventBus, Unsubscribe } from '../shared/eventBus';
import type { DomainEventMap } from '../shared/types';

export type HapticImpactStyle = 'LIGHT' | 'MEDIUM' | 'HEAVY';
export type HapticNotificationType = 'SUCCESS' | 'WARNING' | 'ERROR';

/** Matches `@capacitor/haptics` plugin contract without requiring a static npm import before M5.1. */
export interface CapacitorHapticsPlugin {
  impact(options: { readonly style: HapticImpactStyle }): Promise<void> | void;
  notification(options: { readonly type: HapticNotificationType }): Promise<void> | void;
  selectionStart?(): Promise<void> | void;
  selectionChanged?(): Promise<void> | void;
  selectionEnd?(): Promise<void> | void;
}

export interface HapticsControllerOptions {
  readonly plugin?: CapacitorHapticsPlugin | null;
  readonly enabled?: boolean;
  readonly cooldownMs?: number;
  readonly nowMs?: () => number;
}

export interface HapticsController {
  isNativeAvailable(): boolean;
  isEnabled(): boolean;
  setEnabled(enabled: boolean): void;
  pickup(): void;
  place(cellCount: number): void;
  invalid(): void;
  clear(linesCleared: number, isAllClear?: boolean): void;
  coreBreak(): void;
  bombDetonate(): void;
  stageClear(): void;
  buffPick(): void;
  runOver(): void;
  bindEvents(eventBus: EventBus<DomainEventMap>): Unsubscribe;
  destroy(): void;
}

const DEFAULT_COOLDOWN_MS = 24;

export function resolvePlacementImpactStyle(cellCount: number): HapticImpactStyle {
  if (!Number.isFinite(cellCount) || cellCount <= 3) return 'LIGHT';
  return cellCount <= 6 ? 'MEDIUM' : 'HEAVY';
}

export function resolveClearImpactStyle(linesCleared: number, isAllClear = false): HapticImpactStyle {
  return isAllClear || linesCleared >= 3 ? 'HEAVY' : 'MEDIUM';
}

const IMPACT_STYLE_MAP: Readonly<Record<HapticImpactStyle, ImpactStyle>> = {
  LIGHT: ImpactStyle.Light,
  MEDIUM: ImpactStyle.Medium,
  HEAVY: ImpactStyle.Heavy,
};

const NOTIFICATION_TYPE_MAP: Readonly<Record<HapticNotificationType, NotificationType>> = {
  SUCCESS: NotificationType.Success,
  WARNING: NotificationType.Warning,
  ERROR: NotificationType.Error,
};

function createNativeCapacitorHapticsAdapter(): CapacitorHapticsPlugin {
  return {
    impact: ({ style }) => Haptics.impact({ style: IMPACT_STYLE_MAP[style] }),
    notification: ({ type }) => Haptics.notification({ type: NOTIFICATION_TYPE_MAP[type] }),
    selectionStart: () => Haptics.selectionStart(),
    selectionChanged: () => Haptics.selectionChanged(),
    selectionEnd: () => Haptics.selectionEnd(),
  };
}

export function detectCapacitorHaptics(host?: unknown): CapacitorHapticsPlugin | null {
  if (host === undefined) {
    try {
      if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Haptics')) {
        return createNativeCapacitorHapticsAdapter();
      }
    } catch {
      // Fall through to global bridge inspection.
    }
    host = typeof globalThis !== 'undefined' ? globalThis : null;
  }
  if (typeof host !== 'object' || host === null) return null;
  const cap = (host as {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: { Haptics?: unknown };
    };
  }).Capacitor;
  if (!cap) return null;
  if (typeof cap.isNativePlatform === 'function' && !cap.isNativePlatform()) return null;

  const haptics = cap.Plugins?.Haptics;
  if (
    typeof haptics === 'object' &&
    haptics !== null &&
    typeof (haptics as CapacitorHapticsPlugin).impact === 'function' &&
    typeof (haptics as CapacitorHapticsPlugin).notification === 'function'
  ) {
    return haptics as CapacitorHapticsPlugin;
  }
  return null;
}

function safeCall(fn: () => Promise<void> | void): void {
  try {
    void Promise.resolve(fn()).catch(() => {});
  } catch {
    // Ignore native bridge errors so gameplay is never interrupted.
  }
}

/**
 * Capacitor-ready iOS Taptic Engine bridge.
 * Safely no-ops on Windows/Web browsers and prevents muddy double-buzzes via priority cooldown.
 */
export function createHapticsController(options: HapticsControllerOptions = {}): HapticsController {
  const plugin = options.plugin !== undefined ? options.plugin : detectCapacitorHaptics();
  const cooldownMs = Math.max(0, options.cooldownMs ?? DEFAULT_COOLDOWN_MS);
  const nowMs = options.nowMs ?? (() => Date.now());

  let enabled = options.enabled ?? true;
  let lastTriggerAt = -Infinity;
  let lastPriority = 0;

  const canFire = (priority: number): boolean => {
    if (!enabled || !plugin) return false;
    const now = nowMs();
    if (now - lastTriggerAt < cooldownMs && priority <= lastPriority) return false;
    lastTriggerAt = now;
    lastPriority = priority;
    return true;
  };

  const fireImpact = (style: HapticImpactStyle, priority: number): void => {
    if (!canFire(priority) || !plugin) return;
    safeCall(() => plugin.impact({ style }));
  };

  const fireNotification = (type: HapticNotificationType, priority: number): void => {
    if (!canFire(priority) || !plugin) return;
    safeCall(() => plugin.notification({ type }));
  };

  const controller: HapticsController = {
    isNativeAvailable: () => plugin !== null,
    isEnabled: () => enabled,
    setEnabled(next: boolean): void { enabled = next; },

    pickup(): void {
      if (!canFire(1) || !plugin) return;
      if (typeof plugin.selectionStart === 'function') safeCall(() => plugin.selectionStart!());
      else safeCall(() => plugin.impact({ style: 'LIGHT' }));
    },

    place(cellCount: number): void {
      const style = resolvePlacementImpactStyle(cellCount);
      fireImpact(style, style === 'HEAVY' ? 2 : 1);
    },

    invalid(): void { fireNotification('WARNING', 2); },

    clear(linesCleared: number, isAllClear = false): void {
      const style = resolveClearImpactStyle(linesCleared, isAllClear);
      fireImpact(style, style === 'HEAVY' ? 3 : 2);
    },

    coreBreak(): void { fireImpact('MEDIUM', 2); },
    bombDetonate(): void { fireImpact('HEAVY', 3); },
    stageClear(): void { fireNotification('SUCCESS', 3); },

    buffPick(): void {
      if (!canFire(1) || !plugin) return;
      if (typeof plugin.selectionChanged === 'function') safeCall(() => plugin.selectionChanged!());
      else safeCall(() => plugin.impact({ style: 'LIGHT' }));
    },

    runOver(): void { fireNotification('ERROR', 3); },

    bindEvents(eventBus: EventBus<DomainEventMap>): Unsubscribe {
      const unsubs: Unsubscribe[] = [
        eventBus.on('PIECE_PLACED', (p) => controller.place(p.placedCells.length)),
        eventBus.on('LINES_CLEARED', (p) => controller.clear(p.linesCleared, p.isAllClear)),
        eventBus.on('CORE_BROKEN', () => controller.coreBreak()),
        eventBus.on('BOMB_DETONATED', () => controller.bombDetonate()),
        eventBus.on('STAGE_CLEARED', () => controller.stageClear()),
        eventBus.on('BUFF_ACQUIRED', () => controller.buffPick()),
        eventBus.on('RUN_FAILED', () => controller.runOver()),
      ];
      return () => { for (let i = 0; i < unsubs.length; i += 1) unsubs[i]!(); };
    },

    destroy(): void { enabled = false; },
  };

  return controller;
}
