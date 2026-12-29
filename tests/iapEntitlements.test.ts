import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_ENTITLEMENT_STATE,
  DEFAULT_FULL_UNLOCK_PRICE,
  FREE_TRIAL_RUN_LIMIT,
  FULL_UNLOCK_PRODUCT_ID,
  applyFullUnlock,
  canStartRun,
  getRemainingFreeRuns,
  isTrialExhausted,
  mergeEntitlementStates,
  recordTrialRun,
  sanitizeEntitlementState,
} from '../src/core/entitlements';
import {
  createCapacitorStoreKitBridge,
  createIapService,
  createMockSandboxStoreBridge,
} from '../src/platform/iapService';
import {
  BLOCKTRO_STORAGE_KEY,
  createMemoryStorageAdapter,
  createStorageService,
} from '../src/platform/storage';
import { getIapStrings } from '../src/shared/iapI18n';

describe('M5.2 Free-to-Try Entitlements & StoreKit 2 IAP', () => {
  it('allows exactly 20 free trial runs before requiring lifetime unlock', () => {
    let state = { ...DEFAULT_ENTITLEMENT_STATE };
    expect(FREE_TRIAL_RUN_LIMIT).toBe(20);
    expect(canStartRun(state)).toBe(true);
    expect(getRemainingFreeRuns(state)).toBe(20);

    for (let i = 1; i <= 19; i += 1) {
      state = recordTrialRun(state);
      expect(state.freeRunsUsed).toBe(i);
      expect(canStartRun(state)).toBe(true);
      expect(isTrialExhausted(state)).toBe(false);
    }

    state = recordTrialRun(state);
    expect(state.freeRunsUsed).toBe(20);
    expect(canStartRun(state)).toBe(false);
    expect(isTrialExhausted(state)).toBe(true);
    expect(getRemainingFreeRuns(state)).toBe(0);

    // Extra calls stay clamped at 20.
    expect(recordTrialRun(state).freeRunsUsed).toBe(20);

    // Applying Full Unlock immediately restores unlimited runs.
    const unlocked = applyFullUnlock(state, 'storekit', '2026-12-29T12:00:00.000Z');
    expect(unlocked.fullUnlocked).toBe(true);
    expect(canStartRun(unlocked)).toBe(true);
    expect(isTrialExhausted(unlocked)).toBe(false);
    expect(getRemainingFreeRuns(unlocked)).toBe(Number.POSITIVE_INFINITY);
    expect(recordTrialRun(unlocked)).toBe(unlocked);
  });

  it('sanitizes malformed entitlement payloads and merges monotonically', () => {
    const clean = sanitizeEntitlementState({
      fullUnlocked: false,
      freeRunsUsed: 999,
      source: 'storekit',
      unlockedAt: '2026-01-01',
    });
    expect(clean.fullUnlocked).toBe(false);
    expect(clean.freeRunsUsed).toBe(FREE_TRIAL_RUN_LIMIT);
    expect(clean.source).toBe('none');
    expect(clean.unlockedAt).toBeNull();

    const neg = sanitizeEntitlementState({ freeRunsUsed: -7 });
    expect(neg.freeRunsUsed).toBe(0);

    const a = applyFullUnlock(DEFAULT_ENTITLEMENT_STATE, 'restore', '2026-12-29T10:00:00.000Z');
    const b = { ...DEFAULT_ENTITLEMENT_STATE, freeRunsUsed: 12 };
    const merged = mergeEntitlementStates(b, a);
    expect(merged.fullUnlocked).toBe(true);
    expect(merged.freeRunsUsed).toBe(12);
    expect(merged.source).toBe('restore');
    expect(merged.unlockedAt).toBe('2026-12-29T10:00:00.000Z');
  });

  it('remains backward-compatible with legacy storage and persists trial runs + unlock', async () => {
    const adapter = createMemoryStorageAdapter({
      [BLOCKTRO_STORAGE_KEY]: JSON.stringify({
        version: 1,
        bestScore: 4200,
        bestStage: 6,
      }),
    });
    const storage = createStorageService(adapter);
    await storage.load();
    expect(storage.getBestScore('NORMAL')).toBe(4200);
    expect(storage.getEntitlement().fullUnlocked).toBe(false);
    expect(storage.getEntitlement().freeRunsUsed).toBe(0);

    storage.recordTrialRunUsed();
    storage.recordTrialRunUsed();
    await storage.flush();

    const reloaded = createStorageService(adapter);
    await reloaded.load();
    expect(reloaded.getEntitlement().freeRunsUsed).toBe(2);
    expect(reloaded.getEntitlement().fullUnlocked).toBe(false);
  });

  it('handles Mock Sandbox StoreKit purchase outcomes (cancel, pending, error, success)', async () => {
    const adapter = createMemoryStorageAdapter();
    const storage = createStorageService(adapter);
    await storage.load();

    const sandbox = createMockSandboxStoreBridge({ displayPrice: '$3.49' });
    const service = createIapService({
      storage,
      bridge: sandbox,
      now: () => new Date('2026-12-29T15:00:00.000Z'),
    });

    const info = await service.loadProductInfo();
    expect(info.productId).toBe(FULL_UNLOCK_PRODUCT_ID);
    expect(info.displayPrice).toBe('$3.49');
    expect(info.available).toBe(true);

    // Exhaust 20 free runs.
    for (let i = 0; i < FREE_TRIAL_RUN_LIMIT; i += 1) service.recordRunPlayed();
    expect(service.canStartNewRun()).toBe(false);

    // User cancels -> stays locked.
    sandbox.setNextPurchaseOutcome('cancelled');
    const cancelled = await service.purchaseFullUnlock();
    expect(cancelled.status).toBe('cancelled');
    expect(service.isFullUnlocked()).toBe(false);

    // Ask-to-Buy pending -> stays locked.
    sandbox.setNextPurchaseOutcome('pending');
    const pending = await service.purchaseFullUnlock();
    expect(pending.status).toBe('pending');
    expect(service.isFullUnlocked()).toBe(false);

    // Store error -> stays locked safely.
    sandbox.setNextPurchaseOutcome('error', 'Network timeout');
    const failed = await service.purchaseFullUnlock();
    expect(failed.status).toBe('error');
    expect(service.isFullUnlocked()).toBe(false);

    // Purchase succeeds -> unlocks forever & notifies subscriber.
    const listener = vi.fn();
    const unsub = service.subscribe(listener);
    sandbox.setNextPurchaseOutcome('purchased');
    const ok = await service.purchaseFullUnlock();
    expect(ok.status).toBe('purchased');
    expect(service.isFullUnlocked()).toBe(true);
    expect(service.canStartNewRun()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    unsub();

    await storage.flush();
    const freshStorage = createStorageService(adapter);
    await freshStorage.load();
    expect(freshStorage.getEntitlement().fullUnlocked).toBe(true);
    expect(freshStorage.getEntitlement().unlockedAt).toBe('2026-12-29T15:00:00.000Z');
  });

  it('supports Apple Guideline 3.1.1 Restore Purchases & silent startup verification', async () => {
    const adapter = createMemoryStorageAdapter();
    const storage = createStorageService(adapter);
    await storage.load();

    const sandbox = createMockSandboxStoreBridge({ ownedInStore: false });
    const service = createIapService({ storage, bridge: sandbox });

    // No previous purchase -> restore reports false without unlocking.
    const emptyRestore = await service.restorePurchases();
    expect(emptyRestore.restored).toBe(false);
    expect(emptyRestore.unlocked).toBe(false);
    expect(service.isFullUnlocked()).toBe(false);

    // Simulate Apple ID owning the non-consumable purchase on a fresh install.
    sandbox.setOwnedInStore(true);
    const restored = await service.restorePurchases();
    expect(restored.restored).toBe(true);
    expect(restored.unlocked).toBe(true);
    expect(service.isFullUnlocked()).toBe(true);
    expect(service.getEntitlement().source).toBe('restore');

    // Silent startup check unlocks fresh device storage automatically.
    const device2Storage = createStorageService(createMemoryStorageAdapter());
    await device2Storage.load();
    const device2Service = createIapService({ storage: device2Storage, bridge: sandbox });
    expect(device2Service.isFullUnlocked()).toBe(false);
    await device2Service.refreshEntitlement();
    expect(device2Service.isFullUnlocked()).toBe(true);

    // Offline startup never revokes an already verified cached purchase.
    sandbox.setOwnedInStore(false);
    await device2Service.refreshEntitlement();
    expect(device2Service.isFullUnlocked()).toBe(true);
  });

  it('wraps native Capacitor StoreKit 2 plugin calls safely and survives thrown errors', async () => {
    const nativeMock = {
      getProduct: vi.fn(async () => ({
        productId: FULL_UNLOCK_PRODUCT_ID,
        displayName: 'BLOKBIT Full Unlock',
        displayPrice: '79.000 ₫',
        available: true,
      })),
      purchase: vi.fn(async () => ({ status: 'purchased', transactionId: 'tx-99' })),
      restorePurchases: vi.fn(async () => ({ restored: true, unlocked: true, transactionId: 'tx-99' })),
      checkEntitlement: vi.fn(async () => ({ unlocked: true, transactionId: 'tx-99' })),
    };

    const bridge = createCapacitorStoreKitBridge(nativeMock);
    expect(bridge.isNativeStore).toBe(true);
    expect((await bridge.getProduct(FULL_UNLOCK_PRODUCT_ID)).displayPrice).toBe('79.000 ₫');
    expect((await bridge.purchase(FULL_UNLOCK_PRODUCT_ID)).status).toBe('purchased');
    expect((await bridge.restorePurchases(FULL_UNLOCK_PRODUCT_ID)).unlocked).toBe(true);
    expect((await bridge.checkEntitlement(FULL_UNLOCK_PRODUCT_ID)).unlocked).toBe(true);

    // Error resilience.
    const brokenBridge = createCapacitorStoreKitBridge({
      getProduct: async () => { throw new Error('offline'); },
      purchase: async () => { throw new Error('storekit down'); },
      restorePurchases: async () => { throw new Error('sync error'); },
      checkEntitlement: async () => { throw new Error('entitlement error'); },
    });
    expect((await brokenBridge.getProduct(FULL_UNLOCK_PRODUCT_ID)).displayPrice).toBe(DEFAULT_FULL_UNLOCK_PRICE);
    expect((await brokenBridge.purchase(FULL_UNLOCK_PRODUCT_ID)).status).toBe('error');
    expect((await brokenBridge.restorePurchases(FULL_UNLOCK_PRODUCT_ID)).unlocked).toBe(false);
    expect((await brokenBridge.checkEntitlement(FULL_UNLOCK_PRODUCT_ID)).unlocked).toBe(false);
  });

  it('provides complete bilingual EN/VI copy mentioning 20 free runs, 0% ads & Restore Purchases', () => {
    for (const lang of ['en', 'vi'] as const) {
      const t = getIapStrings(lang);
      expect(t.badgeOneTime).toContain('0%');
      expect(t.subtitleTrialLimit).toContain(String(FREE_TRIAL_RUN_LIMIT));
      expect(t.bullets).toHaveLength(4);
      expect(t.btnUnlock('$2.99')).toContain('$2.99');
      expect(t.btnRestore.length).toBeGreaterThan(5);
      expect(t.settingRestoreLabel.length).toBeGreaterThan(5);
      expect(t.finePrint.length).toBeGreaterThan(10);
    }
  });
});
