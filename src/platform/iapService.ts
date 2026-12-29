import { Capacitor, registerPlugin } from '@capacitor/core';
import {
  DEFAULT_FULL_UNLOCK_PRICE,
  FULL_UNLOCK_PRODUCT_ID,
  applyFullUnlock,
  canStartRun,
  type EntitlementState,
} from '../core/entitlements';
import type { StorageService } from './storage';

export interface IapProductInfo {
  readonly productId: string;
  readonly displayName: string;
  readonly displayPrice: string;
  readonly available: boolean;
}

export type IapPurchaseStatus = 'purchased' | 'cancelled' | 'pending' | 'unavailable' | 'error';

export interface IapPurchaseResult {
  readonly status: IapPurchaseStatus;
  readonly transactionId?: string;
  readonly errorMessage?: string;
}

export interface IapRestoreResult {
  readonly restored: boolean;
  readonly unlocked: boolean;
  readonly transactionId?: string;
  readonly errorMessage?: string;
}

export interface IapEntitlementCheckResult {
  readonly unlocked: boolean;
  readonly transactionId?: string;
}

export interface IapStoreBridge {
  readonly isNativeStore: boolean;
  getProduct(productId: string): Promise<IapProductInfo>;
  purchase(productId: string): Promise<IapPurchaseResult>;
  restorePurchases(productId: string): Promise<IapRestoreResult>;
  checkEntitlement(productId: string): Promise<IapEntitlementCheckResult>;
}

interface NativeStoreKitPlugin {
  getProduct(options: { readonly productId: string }): Promise<{
    readonly productId?: string; readonly displayName?: string;
    readonly displayPrice?: string; readonly available?: boolean;
  }>;
  purchase(options: { readonly productId: string }): Promise<{
    readonly status?: string; readonly transactionId?: string; readonly errorMessage?: string;
  }>;
  restorePurchases(options: { readonly productId: string }): Promise<{
    readonly restored?: boolean; readonly unlocked?: boolean;
    readonly transactionId?: string; readonly errorMessage?: string;
  }>;
  checkEntitlement(options: { readonly productId: string }): Promise<{
    readonly unlocked?: boolean; readonly transactionId?: string;
  }>;
}

const NativeStoreKit = registerPlugin<NativeStoreKitPlugin>('BlokbitStoreKit');

export interface IapService {
  readonly productId: string;
  readonly isNativeStore: boolean;
  getEntitlement(): EntitlementState;
  isFullUnlocked(): boolean;
  canStartNewRun(): boolean;
  getProductInfo(): IapProductInfo;
  loadProductInfo(): Promise<IapProductInfo>;
  refreshEntitlement(): Promise<EntitlementState>;
  recordRunPlayed(): EntitlementState;
  purchaseFullUnlock(): Promise<IapPurchaseResult>;
  restorePurchases(): Promise<IapRestoreResult>;
  subscribe(listener: (state: EntitlementState) => void): () => void;
}

export interface MockSandboxStoreOptions {
  readonly displayPrice?: string;
  readonly displayName?: string;
  readonly available?: boolean;
  readonly ownedInStore?: boolean;
  readonly nextPurchaseStatus?: IapPurchaseStatus;
}

export interface MockSandboxStoreBridge extends IapStoreBridge {
  setOwnedInStore(owned: boolean): void;
  setNextPurchaseOutcome(status: IapPurchaseStatus, errorMessage?: string): void;
  setDisplayPrice(price: string): void;
  setAvailable(available: boolean): void;
}

const DEFAULT_PRODUCT_INFO: IapProductInfo = Object.freeze({
  productId: FULL_UNLOCK_PRODUCT_ID,
  displayName: 'BLOKBIT Full Unlock',
  displayPrice: DEFAULT_FULL_UNLOCK_PRICE,
  available: false,
});

const normalizeStatus = (raw: unknown): IapPurchaseStatus =>
  raw === 'purchased' || raw === 'cancelled' || raw === 'pending' || raw === 'unavailable' || raw === 'error'
    ? raw
    : 'error';

function detectNativeStorePlugin(): NativeStoreKitPlugin | null {
  try {
    if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('BlokbitStoreKit')) return NativeStoreKit;
  } catch { /* Fall through to global bridge inspection. */ }
  if (typeof globalThis === 'undefined') return null;
  const candidate = (globalThis as { Capacitor?: { Plugins?: { BlokbitStoreKit?: unknown } } }).Capacitor?.Plugins?.BlokbitStoreKit;
  if (
    typeof candidate === 'object' && candidate !== null &&
    typeof (candidate as NativeStoreKitPlugin).purchase === 'function' &&
    typeof (candidate as NativeStoreKitPlugin).restorePurchases === 'function'
  ) return candidate as NativeStoreKitPlugin;
  return null;
}

export function createWebUnavailableStoreBridge(): IapStoreBridge {
  return {
    isNativeStore: false,
    getProduct: async (productId) => ({ ...DEFAULT_PRODUCT_INFO, productId, available: false }),
    purchase: async () => ({ status: 'unavailable' }),
    restorePurchases: async () => ({ restored: false, unlocked: false }),
    checkEntitlement: async () => ({ unlocked: false }),
  };
}

export function createCapacitorStoreKitBridge(plugin: NativeStoreKitPlugin | null = detectNativeStorePlugin()): IapStoreBridge {
  if (!plugin) return createWebUnavailableStoreBridge();
  return {
    isNativeStore: true,
    async getProduct(productId: string): Promise<IapProductInfo> {
      try {
        const res = await plugin.getProduct({ productId });
        return {
          productId: typeof res?.productId === 'string' && res.productId ? res.productId : productId,
          displayName: typeof res?.displayName === 'string' && res.displayName ? res.displayName : DEFAULT_PRODUCT_INFO.displayName,
          displayPrice: typeof res?.displayPrice === 'string' && res.displayPrice ? res.displayPrice : DEFAULT_FULL_UNLOCK_PRICE,
          available: res?.available === true,
        };
      } catch {
        return { ...DEFAULT_PRODUCT_INFO, productId, available: false };
      }
    },
    async purchase(productId: string): Promise<IapPurchaseResult> {
      try {
        const res = await plugin.purchase({ productId });
        return {
          status: normalizeStatus(res?.status),
          transactionId: typeof res?.transactionId === 'string' ? res.transactionId : undefined,
          errorMessage: typeof res?.errorMessage === 'string' ? res.errorMessage : undefined,
        };
      } catch (err) {
        return { status: 'error', errorMessage: err instanceof Error ? err.message : 'StoreKit error' };
      }
    },
    async restorePurchases(productId: string): Promise<IapRestoreResult> {
      try {
        const res = await plugin.restorePurchases({ productId });
        return {
          restored: res?.restored === true,
          unlocked: res?.unlocked === true,
          transactionId: typeof res?.transactionId === 'string' ? res.transactionId : undefined,
          errorMessage: typeof res?.errorMessage === 'string' ? res.errorMessage : undefined,
        };
      } catch (err) {
        return { restored: false, unlocked: false, errorMessage: err instanceof Error ? err.message : 'Restore failed' };
      }
    },
    async checkEntitlement(productId: string): Promise<IapEntitlementCheckResult> {
      try {
        const res = await plugin.checkEntitlement({ productId });
        return { unlocked: res?.unlocked === true, transactionId: typeof res?.transactionId === 'string' ? res.transactionId : undefined };
      } catch {
        return { unlocked: false };
      }
    },
  };
}

export function createMockSandboxStoreBridge(options: MockSandboxStoreOptions = {}): MockSandboxStoreBridge {
  let displayPrice = options.displayPrice ?? DEFAULT_FULL_UNLOCK_PRICE;
  const displayName = options.displayName ?? DEFAULT_PRODUCT_INFO.displayName;
  let available = options.available ?? true;
  let ownedInStore = options.ownedInStore ?? false;
  let nextStatus: IapPurchaseStatus = options.nextPurchaseStatus ?? 'purchased';
  let nextError: string | undefined;
  let txSeq = 1000;

  return {
    isNativeStore: false,
    setOwnedInStore(owned: boolean): void { ownedInStore = owned; },
    setNextPurchaseOutcome(status: IapPurchaseStatus, errorMessage?: string): void { nextStatus = status; nextError = errorMessage; },
    setDisplayPrice(price: string): void { displayPrice = price; },
    setAvailable(next: boolean): void { available = next; },
    getProduct: async (productId) => ({ productId, displayName, displayPrice, available }),
    async purchase(): Promise<IapPurchaseResult> {
      if (!available) return { status: 'unavailable' };
      if (nextStatus === 'purchased') { ownedInStore = true; txSeq += 1; return { status: 'purchased', transactionId: `sandbox-tx-${txSeq}` }; }
      return { status: nextStatus, errorMessage: nextError };
    },
    async restorePurchases(): Promise<IapRestoreResult> {
      if (!available || !ownedInStore) return { restored: false, unlocked: false };
      txSeq += 1;
      return { restored: true, unlocked: true, transactionId: `sandbox-restore-${txSeq}` };
    },
    checkEntitlement: async () => (ownedInStore ? { unlocked: true, transactionId: `sandbox-ent-${txSeq}` } : { unlocked: false }),
  };
}

export interface CreateIapServiceOptions {
  readonly storage: StorageService;
  readonly bridge?: IapStoreBridge;
  readonly productId?: string;
  readonly now?: () => Date;
}

export function createIapService(options: CreateIapServiceOptions): IapService {
  const { storage, productId = FULL_UNLOCK_PRODUCT_ID, now = () => new Date() } = options;
  const bridge = options.bridge ?? createCapacitorStoreKitBridge();
  const listeners = new Set<(state: EntitlementState) => void>();
  let productInfo: IapProductInfo = { ...DEFAULT_PRODUCT_INFO, productId, available: bridge.isNativeStore };
  let busy = false;

  const notify = (state: EntitlementState): void => { for (const fn of listeners) fn(state); };
  const commitUnlock = (source: 'storekit' | 'restore' | 'sandbox'): EntitlementState => {
    const saved = storage.setEntitlement(applyFullUnlock(storage.getEntitlement(), source, now().toISOString(), productId));
    notify(saved);
    return saved;
  };

  return {
    productId,
    isNativeStore: bridge.isNativeStore,
    getEntitlement: () => storage.getEntitlement(),
    isFullUnlocked: () => storage.getEntitlement().fullUnlocked,
    canStartNewRun: () => canStartRun(storage.getEntitlement()),
    getProductInfo: () => productInfo,
    async loadProductInfo(): Promise<IapProductInfo> {
      try { productInfo = await bridge.getProduct(productId); } catch { /* Keep fallback price. */ }
      return productInfo;
    },
    async refreshEntitlement(): Promise<EntitlementState> {
      try {
        const res = await bridge.checkEntitlement(productId);
        if (res.unlocked && !storage.getEntitlement().fullUnlocked) {
          return commitUnlock(bridge.isNativeStore ? 'storekit' : 'sandbox');
        }
      } catch { /* Offline-safe: preserve cached entitlement. */ }
      return storage.getEntitlement();
    },
    recordRunPlayed(): EntitlementState {
      const prev = storage.getEntitlement();
      if (prev.fullUnlocked) return prev;
      const next = storage.recordTrialRunUsed();
      if (next.freeRunsUsed !== prev.freeRunsUsed) notify(next);
      return next;
    },
    async purchaseFullUnlock(): Promise<IapPurchaseResult> {
      if (storage.getEntitlement().fullUnlocked) return { status: 'purchased' };
      if (busy) return { status: 'pending' };
      busy = true;
      try {
        const res = await bridge.purchase(productId);
        if (res.status === 'purchased') commitUnlock(bridge.isNativeStore ? 'storekit' : 'sandbox');
        return res;
      } finally { busy = false; }
    },
    async restorePurchases(): Promise<IapRestoreResult> {
      if (busy) return { restored: false, unlocked: storage.getEntitlement().fullUnlocked };
      busy = true;
      try {
        const res = await bridge.restorePurchases(productId);
        if (res.unlocked) commitUnlock('restore');
        return { ...res, unlocked: res.unlocked || storage.getEntitlement().fullUnlocked };
      } finally { busy = false; }
    },
    subscribe(listener: (state: EntitlementState) => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
