import { DEFAULT_LANGUAGE, type Language } from '../shared/i18n';
import { getIapStrings } from '../shared/iapI18n';

export interface IapSettingsCallbacks {
  readonly onOpenUnlock?: () => void;
  readonly onRestorePurchases?: () => void;
}

export interface IapSettingsSectionHandle {
  readonly root: HTMLDivElement;
  sync(fullUnlocked: boolean, lang: Language): void;
  setStatus(text: string | null, ok?: boolean): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * Compact Full Version + Restore Purchases controls inside Pause / Settings
 * (ensures Apple Guideline 3.1.1 Restore Purchases is always one tap away).
 */
export function createIapSettingsSection(
  callbacks: IapSettingsCallbacks,
  signal: AbortSignal,
): IapSettingsSectionHandle {
  let currentUnlocked = false;
  let currentLang: Language = DEFAULT_LANGUAGE;

  const root = el('div', 'crt-iap-settings');

  const unlockRow = el('button', 'crt-toggle-row');
  unlockRow.type = 'button';
  const unlockLabel = el('span');
  const unlockPill = el('span', 'crt-toggle-pill crt-iap-pill--gold');
  unlockRow.append(unlockLabel, unlockPill);
  unlockRow.addEventListener('click', () => {
    if (!currentUnlocked) callbacks.onOpenUnlock?.();
  }, { signal });

  const restoreRow = el('button', 'crt-toggle-row');
  restoreRow.type = 'button';
  const restoreLabel = el('span');
  const restorePill = el('span', 'crt-toggle-pill crt-toggle-pill--on');
  restoreRow.append(restoreLabel, restorePill);
  restoreRow.addEventListener('click', () => {
    callbacks.onRestorePurchases?.();
  }, { signal });

  const statusNote = el('p', 'crt-sync-note');
  statusNote.hidden = true;

  root.append(unlockRow, restoreRow, statusNote);

  const sync = (fullUnlocked: boolean, lang: Language = DEFAULT_LANGUAGE): void => {
    currentUnlocked = fullUnlocked;
    currentLang = lang;
    const t = getIapStrings(currentLang);
    unlockLabel.textContent = t.settingFullVersionLabel;
    unlockPill.textContent = fullUnlocked ? t.settingUnlockedPill : t.settingUnlockPill;
    unlockPill.className = fullUnlocked
      ? 'crt-toggle-pill crt-iap-pill--unlocked'
      : 'crt-toggle-pill crt-iap-pill--gold';
    unlockRow.disabled = fullUnlocked;
    restoreLabel.textContent = t.settingRestoreLabel;
    restorePill.textContent = t.settingRestorePill;
  };

  sync(false, DEFAULT_LANGUAGE);

  return {
    root,
    sync,
    setStatus(text: string | null, ok = true): void {
      if (!text) {
        statusNote.hidden = true;
        return;
      }
      statusNote.textContent = text;
      statusNote.className = ok ? 'crt-sync-note crt-sync-note--ok' : 'crt-sync-note crt-sync-note--offline';
      statusNote.hidden = false;
    },
  };
}
