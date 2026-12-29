export const FULL_UNLOCK_PRODUCT_ID = 'com.tomobyte.blokbit.full_unlock';
export const DEFAULT_FULL_UNLOCK_PRICE = '$2.99';
export const FREE_TRIAL_RUN_LIMIT = 20;

export type EntitlementSource = 'none' | 'storekit' | 'restore' | 'sandbox';

export interface EntitlementState {
  readonly fullUnlocked: boolean;
  readonly freeRunsUsed: number;
  readonly unlockedAt: string | null;
  readonly productId: string;
  readonly source: EntitlementSource;
}

export const DEFAULT_ENTITLEMENT_STATE: EntitlementState = Object.freeze({
  fullUnlocked: false,
  freeRunsUsed: 0,
  unlockedAt: null,
  productId: FULL_UNLOCK_PRODUCT_ID,
  source: 'none',
});

const VALID_SOURCES: ReadonlySet<string> = new Set<EntitlementSource>([
  'none',
  'storekit',
  'restore',
  'sandbox',
]);

function clampTrialRuns(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return 0;
  return Math.min(FREE_TRIAL_RUN_LIMIT, Math.floor(value));
}

function sanitizeSource(value: unknown, unlocked: boolean): EntitlementSource {
  if (typeof value === 'string' && VALID_SOURCES.has(value)) {
    const src = value as EntitlementSource;
    if (!unlocked) return 'none';
    return src === 'none' ? 'storekit' : src;
  }
  return unlocked ? 'storekit' : 'none';
}

export function createDefaultEntitlementState(): EntitlementState {
  return { ...DEFAULT_ENTITLEMENT_STATE };
}

export function sanitizeEntitlementState(
  raw: unknown,
  fallback: EntitlementState = DEFAULT_ENTITLEMENT_STATE,
): EntitlementState {
  if (typeof raw !== 'object' || raw === null) return { ...fallback };
  const obj = raw as Record<string, unknown>;
  const fullUnlocked = typeof obj.fullUnlocked === 'boolean' ? obj.fullUnlocked : fallback.fullUnlocked;
  const freeRunsUsed = obj.freeRunsUsed !== undefined ? clampTrialRuns(obj.freeRunsUsed) : clampTrialRuns(fallback.freeRunsUsed);
  const unlockedAt =
    fullUnlocked && typeof obj.unlockedAt === 'string' && obj.unlockedAt.trim().length > 0
      ? obj.unlockedAt.trim().slice(0, 40)
      : fullUnlocked
        ? fallback.unlockedAt
        : null;
  const productId =
    typeof obj.productId === 'string' && obj.productId.trim().length > 0
      ? obj.productId.trim().slice(0, 80)
      : FULL_UNLOCK_PRODUCT_ID;
  return {
    fullUnlocked,
    freeRunsUsed,
    unlockedAt,
    productId,
    source: sanitizeSource(obj.source, fullUnlocked),
  };
}

/** Returns true when the player is allowed to start a new run (either Full Unlocked or within 20 free trial runs). */
export function canStartRun(state: EntitlementState): boolean {
  return state.fullUnlocked || state.freeRunsUsed < FREE_TRIAL_RUN_LIMIT;
}

/** Returns true once all 20 free trial runs have been used and Full Unlock is not owned yet. */
export function isTrialExhausted(state: EntitlementState): boolean {
  return !canStartRun(state);
}

/** Remaining free runs before the one-time Full Unlock prompt appears. */
export function getRemainingFreeRuns(state: EntitlementState): number {
  if (state.fullUnlocked) return Number.POSITIVE_INFINITY;
  return Math.max(0, FREE_TRIAL_RUN_LIMIT - clampTrialRuns(state.freeRunsUsed));
}

/** Records one played trial run (no-op once already Full Unlocked or already at cap). */
export function recordTrialRun(state: EntitlementState): EntitlementState {
  if (state.fullUnlocked) return state;
  const nextCount = Math.min(FREE_TRIAL_RUN_LIMIT, clampTrialRuns(state.freeRunsUsed) + 1);
  if (nextCount === state.freeRunsUsed) return state;
  return { ...state, freeRunsUsed: nextCount };
}

/** Applies a verified lifetime unlock from StoreKit 2, Restore Purchases, or Sandbox mock. */
export function applyFullUnlock(
  state: EntitlementState,
  source: Exclude<EntitlementSource, 'none'>,
  unlockedAtIso: string,
  productId: string = FULL_UNLOCK_PRODUCT_ID,
): EntitlementState {
  return {
    fullUnlocked: true,
    freeRunsUsed: clampTrialRuns(state.freeRunsUsed),
    unlockedAt: state.unlockedAt ?? (unlockedAtIso.trim().slice(0, 40) || null),
    productId: productId.trim().slice(0, 80) || FULL_UNLOCK_PRODUCT_ID,
    source: state.fullUnlocked && state.source !== 'none' ? state.source : source,
  };
}

/** Monotonic merge so a verified unlock or recorded trial run is never accidentally reverted on reload. */
export function mergeEntitlementStates(a: EntitlementState, b: EntitlementState): EntitlementState {
  const fullUnlocked = a.fullUnlocked || b.fullUnlocked;
  const freeRunsUsed = Math.min(FREE_TRIAL_RUN_LIMIT, Math.max(clampTrialRuns(a.freeRunsUsed), clampTrialRuns(b.freeRunsUsed)));
  const source: EntitlementSource = !fullUnlocked
    ? 'none'
    : a.fullUnlocked && a.source !== 'none'
      ? a.source
      : b.source !== 'none'
        ? b.source
        : 'storekit';
  return {
    fullUnlocked,
    freeRunsUsed,
    unlockedAt: fullUnlocked ? (a.unlockedAt ?? b.unlockedAt ?? null) : null,
    productId: a.productId || b.productId || FULL_UNLOCK_PRODUCT_ID,
    source,
  };
}
