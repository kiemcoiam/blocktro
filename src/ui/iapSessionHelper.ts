import { createIapService, type IapService, type IapStoreBridge } from '../platform/iapService';
import type { StorageService } from '../platform/storage';
import { DEFAULT_LANGUAGE, type Language } from '../shared/i18n';
import { getIapStrings } from '../shared/iapI18n';
import { createPaywallOverlay } from './paywallOverlay';

export interface IapSessionCallbacks {
  readonly onEntitlementChanged?: (fullUnlocked: boolean) => void;
  readonly onSettingsRestoreStatus?: (text: string | null, ok?: boolean) => void;
}

export interface IapSessionHandle {
  readonly service: IapService;
  isFullUnlocked(): boolean;
  isPaywallVisible(): boolean;
  hidePaywall(): void;
  setLanguage(lang: Language): void;
  beginRun(): void;
  onPiecePlaced(): void;
  guardStartRun(startAction: () => void): void;
  openSettingsPaywall(): void;
  restoreFromSettings(): Promise<void>;
  destroy(): void;
}

/**
 * Coordinates the 20-free-run trial gate, StoreKit 2 paywall modal & Settings Restore flow
 * while keeping `src/render/app.ts` compact.
 */
export function createIapSession(
  storage: StorageService,
  callbacks: IapSessionCallbacks = {},
  bridge?: IapStoreBridge,
): IapSessionHandle {
  const service = createIapService({ storage, bridge });
  let lang: Language = DEFAULT_LANGUAGE;
  let currentRunCounted = false;
  let pendingStartAction: (() => void) | null = null;

  const flushPendingStart = (): void => {
    const action = pendingStartAction;
    pendingStartAction = null;
    if (action) action();
  };

  const paywall = createPaywallOverlay({
    onPurchase: async () => {
      const res = await service.purchaseFullUnlock();
      if (res.status === 'purchased') {
        callbacks.onEntitlementChanged?.(true);
        flushPendingStart();
      }
      return res.status;
    },
    onRestore: async () => {
      const res = await service.restorePurchases();
      if (res.unlocked) {
        callbacks.onEntitlementChanged?.(true);
        flushPendingStart();
      }
      return res;
    },
    onDismiss: () => {
      pendingStartAction = null;
    },
  });

  const unsub = service.subscribe((entitlement) => {
    callbacks.onEntitlementChanged?.(entitlement.fullUnlocked);
  });

  // Load localized App Store price and silently verify existing StoreKit 2 entitlements at startup.
  void service.loadProductInfo().then((info) => {
    paywall.setPrice(info.displayPrice);
  });
  void service.refreshEntitlement().then((entitlement) => {
    if (entitlement.fullUnlocked) callbacks.onEntitlementChanged?.(true);
  });

  return {
    service,
    isFullUnlocked: () => service.isFullUnlocked(),
    isPaywallVisible: () => paywall.isVisible(),
    hidePaywall: () => paywall.hide(),
    setLanguage(nextLang: Language): void {
      lang = nextLang;
      paywall.setLanguage(nextLang);
    },
    beginRun(): void {
      currentRunCounted = false;
    },
    onPiecePlaced(): void {
      if (currentRunCounted) return;
      currentRunCounted = true;
      service.recordRunPlayed();
    },
    guardStartRun(startAction: () => void): void {
      if (service.canStartNewRun()) {
        startAction();
        return;
      }
      pendingStartAction = startAction;
      paywall.open('trial_limit', service.getProductInfo().displayPrice);
    },
    openSettingsPaywall(): void {
      if (service.isFullUnlocked()) return;
      pendingStartAction = null;
      paywall.open('settings', service.getProductInfo().displayPrice);
    },
    async restoreFromSettings(): Promise<void> {
      const t = getIapStrings(lang);
      callbacks.onSettingsRestoreStatus?.(t.btnRestoring, true);
      const res = await service.restorePurchases();
      if (res.unlocked) {
        callbacks.onEntitlementChanged?.(true);
        callbacks.onSettingsRestoreStatus?.(t.statusRestored, true);
      } else {
        callbacks.onSettingsRestoreStatus?.(
          res.errorMessage ? t.statusError : t.statusNothingToRestore,
          false,
        );
      }
    },
    destroy(): void {
      unsub();
      paywall.destroy();
    },
  };
}
