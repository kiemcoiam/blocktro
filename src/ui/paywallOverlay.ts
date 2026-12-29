import { DEFAULT_FULL_UNLOCK_PRICE } from '../core/entitlements';
import type { IapPurchaseStatus, IapRestoreResult } from '../platform/iapService';
import { DEFAULT_LANGUAGE, type Language } from '../shared/i18n';
import { getIapStrings, type PaywallTrigger } from '../shared/iapI18n';
import './paywallOverlay.css';

export interface PaywallCallbacks {
  readonly onPurchase: () => Promise<IapPurchaseStatus>;
  readonly onRestore: () => Promise<IapRestoreResult>;
  readonly onDismiss?: () => void;
}

export interface PaywallOverlayHandle {
  open(trigger: PaywallTrigger, price?: string): void;
  hide(): void;
  isVisible(): boolean;
  setPrice(price: string): void;
  setLanguage(lang: Language): void;
  destroy(): void;
}

type StatusTone = 'ok' | 'info' | 'warn';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Transparent Retro CRT Lifetime Unlock modal (0% Ads, prominent Restore Purchases per Apple 3.1.1). */
export function createPaywallOverlay(
  callbacks: PaywallCallbacks,
  mountParent: HTMLElement = document.body,
): PaywallOverlayHandle {
  const abort = new AbortController();
  const { signal } = abort;
  let lang: Language = DEFAULT_LANGUAGE;
  let trigger: PaywallTrigger = 'settings';
  let displayPrice = DEFAULT_FULL_UNLOCK_PRICE;
  let busyMode: 'idle' | 'purchasing' | 'restoring' = 'idle';
  let autoCloseTimer: number | null = null;

  const backdrop = el('div', 'iap-overlay');
  backdrop.hidden = true;
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');

  const panel = el('section', 'iap-panel');
  const badge = el('div', 'iap-badge');
  const titleEl = el('h2', 'iap-title');
  const subtitleEl = el('p', 'iap-subtitle');
  const listEl = el('ul', 'iap-bullets');
  const bulletEls = [0, 1, 2, 3].map(() => {
    const li = el('li', 'iap-bullet');
    const mark = el('span', 'iap-bullet-mark', '✦');
    const text = el('span', 'iap-bullet-text');
    li.append(mark, text);
    listEl.appendChild(li);
    return text;
  });

  const statusEl = el('p', 'iap-status');
  statusEl.hidden = true;

  const unlockBtn = el('button', 'crt-btn crt-btn--primary iap-btn-unlock');
  unlockBtn.type = 'button';
  const restoreBtn = el('button', 'crt-btn crt-btn--secondary iap-btn-restore');
  restoreBtn.type = 'button';
  const dismissBtn = el('button', 'crt-btn crt-btn--ghost iap-btn-dismiss');
  dismissBtn.type = 'button';
  const actions = el('div', 'iap-actions');
  actions.append(unlockBtn, restoreBtn, dismissBtn);

  const finePrint = el('p', 'iap-fineprint');
  panel.append(badge, titleEl, subtitleEl, listEl, statusEl, actions, finePrint);
  backdrop.appendChild(panel);
  mountParent.appendChild(backdrop);

  const clearTimer = (): void => {
    if (autoCloseTimer !== null) {
      window.clearTimeout(autoCloseTimer);
      autoCloseTimer = null;
    }
  };

  const setStatus = (text: string | null, tone: StatusTone = 'info'): void => {
    if (!text) {
      statusEl.hidden = true;
      return;
    }
    statusEl.textContent = text;
    statusEl.className = `iap-status iap-status--${tone}`;
    statusEl.hidden = false;
  };

  const syncCopy = (): void => {
    const t = getIapStrings(lang);
    badge.textContent = t.badgeOneTime;
    titleEl.textContent = trigger === 'trial_limit' ? t.titleTrialLimit : t.titleSettings;
    subtitleEl.textContent = trigger === 'trial_limit' ? t.subtitleTrialLimit : t.subtitleSettings;
    t.bullets.forEach((line, idx) => {
      const node = bulletEls[idx];
      if (node) node.textContent = line;
    });
    unlockBtn.textContent = busyMode === 'purchasing' ? t.btnUnlocking : t.btnUnlock(displayPrice);
    restoreBtn.textContent = busyMode === 'restoring' ? t.btnRestoring : t.btnRestore;
    dismissBtn.textContent = t.btnDismiss;
    finePrint.textContent = t.finePrint;
    const isBusy = busyMode !== 'idle';
    unlockBtn.disabled = isBusy;
    restoreBtn.disabled = isBusy;
    dismissBtn.disabled = isBusy;
  };

  const hide = (): void => {
    clearTimer();
    if (backdrop.hidden) return;
    backdrop.hidden = true;
    busyMode = 'idle';
    setStatus(null);
    callbacks.onDismiss?.();
  };

  const scheduleClose = (): void => {
    clearTimer();
    autoCloseTimer = window.setTimeout(() => {
      autoCloseTimer = null;
      backdrop.hidden = true;
      busyMode = 'idle';
      setStatus(null);
    }, 900);
  };

  unlockBtn.addEventListener('click', () => {
    if (busyMode !== 'idle') return;
    busyMode = 'purchasing';
    setStatus(null);
    syncCopy();
    void callbacks.onPurchase().then((status) => {
      busyMode = 'idle';
      const t = getIapStrings(lang);
      if (status === 'purchased') {
        setStatus(t.statusUnlocked, 'ok');
        syncCopy();
        scheduleClose();
        return;
      }
      if (status === 'cancelled') setStatus(t.statusCancelled, 'info');
      else if (status === 'pending') setStatus(t.statusPending, 'info');
      else if (status === 'unavailable') setStatus(t.statusUnavailable, 'warn');
      else setStatus(t.statusError, 'warn');
      syncCopy();
    });
  }, { signal });

  restoreBtn.addEventListener('click', () => {
    if (busyMode !== 'idle') return;
    busyMode = 'restoring';
    setStatus(null);
    syncCopy();
    void callbacks.onRestore().then((res) => {
      busyMode = 'idle';
      const t = getIapStrings(lang);
      if (res.unlocked) {
        setStatus(t.statusRestored, 'ok');
        syncCopy();
        scheduleClose();
        return;
      }
      setStatus(res.errorMessage ? t.statusError : t.statusNothingToRestore, res.errorMessage ? 'warn' : 'info');
      syncCopy();
    });
  }, { signal });

  dismissBtn.addEventListener('click', hide, { signal });
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop && busyMode === 'idle') hide();
  }, { signal });

  syncCopy();

  return {
    open(nextTrigger: PaywallTrigger, price?: string): void {
      clearTimer();
      trigger = nextTrigger;
      if (price && price.trim().length > 0) displayPrice = price.trim();
      busyMode = 'idle';
      setStatus(null);
      syncCopy();
      backdrop.hidden = false;
    },
    hide,
    isVisible: () => !backdrop.hidden,
    setPrice(price: string): void {
      if (price && price.trim().length > 0) {
        displayPrice = price.trim();
        syncCopy();
      }
    },
    setLanguage(nextLang: Language): void {
      lang = nextLang;
      syncCopy();
    },
    destroy(): void {
      clearTimer();
      abort.abort();
      backdrop.remove();
    },
  };
}
