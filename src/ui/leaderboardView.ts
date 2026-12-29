import { copyTextToClipboard } from '../platform/challengeShare';
import type { LeaderboardClient } from '../platform/leaderboardClient';
import type { StorageService } from '../platform/storage';
import { DEFAULT_LANGUAGE, type Language } from '../shared/i18n';
import { formatCountryOptionLabel, getLeaderboardBoardLabel, getLeaderboardScopeLabel, getLeaderboardStrings } from '../shared/leaderboardI18n';
import {
  COUNTRY_OPTIONS, LEADERBOARD_BOARDS, LEADERBOARD_SCOPES, MAX_FRIEND_IDS, getCountryOption, normalizeCountryCode,
  normalizeNickname, normalizePlayerId, type LeaderboardBoard, type LeaderboardEntry, type LeaderboardResponse, type LeaderboardScope,
} from '../shared/leaderboardTypes';
import './leaderboardView.css';

export interface LeaderboardViewCallbacks {
  readonly onClose: () => void;
  readonly onPlaySeed?: (seed: number, board: LeaderboardBoard) => void;
  readonly onOpenGameCenter?: (board: LeaderboardBoard) => void;
}
export interface LeaderboardViewController {
  open(initialBoard?: LeaderboardBoard): void; hide(): void; isVisible(): boolean; setLanguage(lang: Language): void; destroy(): void;
}
const fmtScore = (n: number): string => Math.max(0, Math.round(n)).toLocaleString('en-US');
function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node;
}
function makeBtn(className: string, text: string, onClick: () => void, signal: AbortSignal): HTMLButtonElement {
  const btn = el('button', className, text); btn.type = 'button'; btn.addEventListener('click', onClick, { signal }); return btn;
}

export function createLeaderboardView(
  storage: StorageService,
  client: LeaderboardClient,
  callbacks: LeaderboardViewCallbacks,
  mountParent: HTMLElement = document.body,
): LeaderboardViewController {
  const abort = new AbortController();
  const { signal } = abort;

  let lang: Language = DEFAULT_LANGUAGE;
  let activeBoard: LeaderboardBoard = 'DAILY';
  let activeScope: LeaderboardScope = 'GLOBAL';
  let lastResponse: LeaderboardResponse | null = null;
  let requestSeq = 0;
  let profileEditing = false;
  let toastTimer: ReturnType<typeof setTimeout> | null = null;

  const backdrop = el('div', 'lb-overlay');
  backdrop.hidden = true;
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  const panel = el('section', 'lb-panel');
  backdrop.append(panel);

  const head = el('div', 'lb-head');
  const headingEl = el('h2', 'lb-heading');
  const headActions = el('div', 'lb-head-actions');
  const gameCenterBtn = callbacks.onOpenGameCenter
    ? makeBtn('lb-mini-btn lb-mini-btn--accent', 'GAME CENTER', () => callbacks.onOpenGameCenter?.(activeBoard), signal)
    : null;
  const refreshBtn = makeBtn('lb-icon-btn', '↻', () => void loadBoard(), signal);
  const closeBtn = makeBtn('lb-icon-btn lb-icon-btn--close', '✕', () => { hide(); callbacks.onClose(); }, signal);
  if (gameCenterBtn) headActions.append(gameCenterBtn);
  headActions.append(refreshBtn, closeBtn);
  head.append(headingEl, headActions);

  const boardRow = el('div', 'lb-board-row');
  const boardBtns = {} as Record<LeaderboardBoard, HTMLButtonElement>;
  for (const b of LEADERBOARD_BOARDS) {
    boardBtns[b] = makeBtn('lb-board-btn', b, () => { activeBoard = b; syncControls(); void loadBoard(); }, signal);
    boardRow.append(boardBtns[b]);
  }

  const scopeRow = el('div', 'lb-scope-row');
  const scopeBtns = {} as Record<LeaderboardScope, HTMLButtonElement>;
  for (const s of LEADERBOARD_SCOPES) {
    scopeBtns[s] = makeBtn('lb-scope-btn', s, () => { activeScope = s; syncControls(); void loadBoard(); }, signal);
    scopeRow.append(scopeBtns[s]);
  }

  const statusBar = el('div', 'lb-status-bar');
  const statusPill = el('span', 'lb-status-pill');
  const toastEl = el('span', 'lb-toast');
  toastEl.hidden = true;
  statusBar.append(statusPill, toastEl);

  const profileBox = el('div', 'lb-profile-box');
  const profileSummaryRow = el('div', 'lb-profile-summary');
  const profileSummaryText = el('span', 'lb-profile-summary-text');
  const profileSummaryActions = el('div', 'lb-profile-actions');
  const copyIdBtn = makeBtn('lb-mini-btn', '', () => void handleCopyId(), signal);
  const editProfileBtn = makeBtn('lb-mini-btn', '', () => {
    profileEditing = !profileEditing;
    syncProfileBar();
  }, signal);
  profileSummaryActions.append(copyIdBtn, editProfileBtn);
  profileSummaryRow.append(profileSummaryText, profileSummaryActions);

  const profileEditRow = el('div', 'lb-profile-row lb-profile-edit');
  profileEditRow.hidden = true;
  const nickInput = el('input', 'lb-input');
  nickInput.type = 'text'; nickInput.maxLength = 16; nickInput.autocomplete = 'off'; nickInput.spellcheck = false;
  const countrySelect = el('select', 'lb-select');
  const saveProfileBtn = makeBtn('lb-mini-btn lb-mini-btn--accent', '', () => void handleSaveProfile(), signal);
  profileEditRow.append(nickInput, countrySelect, saveProfileBtn);
  profileBox.append(profileSummaryRow, profileEditRow);

  const friendsBox = el('div', 'lb-friends-box');
  friendsBox.hidden = true;
  const friendAddRow = el('div', 'lb-profile-row');
  const friendInput = el('input', 'lb-input');
  friendInput.type = 'text'; friendInput.maxLength = 24; friendInput.autocomplete = 'off'; friendInput.spellcheck = false;
  const addFriendBtn = makeBtn('lb-mini-btn lb-mini-btn--accent', '', handleAddFriend, signal);
  friendAddRow.append(friendInput, addFriendBtn);
  const friendChips = el('div', 'lb-friend-chips');
  const friendsHintEl = el('p', 'lb-friends-hint');
  friendsBox.append(friendAddRow, friendChips, friendsHintEl);

  const listWrap = el('div', 'lb-list');
  const myRankFooter = el('div', 'lb-my-rank');

  panel.append(head, boardRow, scopeRow, statusBar, profileBox, friendsBox, listWrap, myRankFooter);
  mountParent.appendChild(backdrop);

  const showToast = (msg: string): void => {
    toastEl.textContent = msg; toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
  };
  const populateCountries = (): void => {
    const selected = storage.getPlayerProfile().countryCode; countrySelect.replaceChildren();
    for (const c of COUNTRY_OPTIONS) {
      const opt = el('option'); opt.value = c.code; opt.textContent = formatCountryOptionLabel(c.code, lang); countrySelect.append(opt);
    }
    countrySelect.value = selected;
  };
  const renderFriendChips = (): void => {
    const profile = storage.getPlayerProfile(); friendChips.replaceChildren();
    for (const fid of profile.friendIds) {
      const chip = el('span', 'lb-friend-chip');
      const removeBtn = makeBtn('lb-chip-x', '×', () => {
        storage.updatePlayerProfile({ friendIds: storage.getPlayerProfile().friendIds.filter((id) => id !== fid) });
        renderFriendChips(); void loadBoard();
      }, signal);
      chip.append(el('span', undefined, fid), removeBtn); friendChips.append(chip);
    }
  };
  const syncProfileBar = (): void => {
    const p = storage.getPlayerProfile();
    const flag = getCountryOption(p.countryCode).flag;
    profileSummaryText.textContent = `${flag} ${p.nickname}  •  ${p.playerId}`;
    editProfileBtn.textContent = profileEditing ? (lang === 'vi' ? 'ĐÓNG' : 'DONE') : (lang === 'vi' ? 'SỬA' : 'EDIT');
    editProfileBtn.className = profileEditing ? 'lb-mini-btn lb-mini-btn--accent' : 'lb-mini-btn';
    profileEditRow.hidden = !profileEditing;
  };
  const syncProfileInputs = (): void => {
    const p = storage.getPlayerProfile();
    nickInput.value = p.nickname; countrySelect.value = p.countryCode;
    syncProfileBar(); renderFriendChips();
  };
  async function handleSaveProfile(): Promise<void> {
    const s = getLeaderboardStrings(lang);
    const next = storage.updatePlayerProfile({
      nickname: normalizeNickname(nickInput.value, storage.getPlayerProfile().nickname),
      countryCode: normalizeCountryCode(countrySelect.value, storage.getPlayerProfile().countryCode),
    });
    profileEditing = false;
    syncProfileInputs(); showToast(s.profileSavedToast); await client.syncProfile(next); void loadBoard();
  }
  async function handleCopyId(): Promise<void> {
    if (await copyTextToClipboard(storage.getPlayerProfile().playerId)) showToast(getLeaderboardStrings(lang).copiedToast);
  }
  function handleAddFriend(): void {
    const s = getLeaderboardStrings(lang); const p = storage.getPlayerProfile();
    const clean = normalizePlayerId(friendInput.value);
    if (!clean || clean === p.playerId || p.friendIds.includes(clean) || p.friendIds.length >= MAX_FRIEND_IDS) { showToast(s.friendInvalidToast); return; }
    storage.updatePlayerProfile({ friendIds: [...p.friendIds, clean] }); friendInput.value = '';
    renderFriendChips(); showToast(s.friendAddedToast); void loadBoard();
  }

  const formatEntryDetail = (entry: LeaderboardEntry, board: LeaderboardBoard): string => {
    const s = getLeaderboardStrings(lang);
    return board === 'CLASSIC' ? `${entry.lines} ${s.linesShort}` : `${s.stageShort} ${entry.stage}`;
  };

  const renderRows = (res: LeaderboardResponse): void => {
    const s = getLeaderboardStrings(lang);
    const myId = storage.getPlayerProfile().playerId;
    statusPill.textContent = res.source === 'online' ? s.statusOnline : s.statusOffline;
    statusPill.className = res.source === 'online' ? 'lb-status-pill lb-status-pill--online' : 'lb-status-pill lb-status-pill--offline';

    listWrap.replaceChildren();
    if (res.entries.length === 0) {
      const emptyMsg = res.scope === 'GLOBAL' ? s.emptyGlobal : res.scope === 'COUNTRY' ? s.emptyCountry : s.emptyFriends;
      listWrap.append(el('p', 'lb-empty', emptyMsg));
    } else {
      for (const entry of res.entries) {
        const isMe = entry.playerId === myId;
        const row = el('div', isMe ? 'lb-row lb-row--me' : 'lb-row');
        const rankCls = entry.rank === 1 ? 'lb-rank lb-rank--1' : entry.rank === 2 ? 'lb-rank lb-rank--2' : entry.rank === 3 ? 'lb-rank lb-rank--3' : 'lb-rank';
        const rankEl = el('span', rankCls, `#${entry.rank}`);
        const flag = getCountryOption(entry.countryCode).flag;
        const nameEl = el('span', 'lb-name', `${flag} ${entry.nickname}`);
        const scoreEl = el('span', 'lb-score', fmtScore(entry.score));
        const detailEl = el('span', 'lb-detail', formatEntryDetail(entry, res.board));
        row.append(rankEl, nameEl, scoreEl, detailEl);
        listWrap.append(row);
      }
    }

    myRankFooter.replaceChildren();
    const myFlag = getCountryOption(storage.getPlayerProfile().countryCode).flag;
    if (res.myEntry) {
      myRankFooter.append(
        el('span', 'lb-my-label', `${s.yourRankLabel}: #${res.myEntry.rank} / ${res.totalPlayers}`),
        el('span', 'lb-my-val', `${myFlag} ${fmtScore(res.myEntry.score)}  (${formatEntryDetail(res.myEntry, res.board)})`),
      );
    } else {
      myRankFooter.append(
        el('span', 'lb-my-label', s.yourRankLabel),
        el('span', 'lb-my-val', s.unrankedLabel),
      );
    }
  };

  async function loadBoard(): Promise<void> {
    const seq = ++requestSeq;
    const s = getLeaderboardStrings(lang);
    statusPill.textContent = s.statusLoading;
    statusPill.className = 'lb-status-pill';
    const profile = storage.getPlayerProfile();
    const res = await client.fetchLeaderboard({
      board: activeBoard,
      scope: activeScope,
      countryCode: profile.countryCode,
    });
    if (seq !== requestSeq) return;
    lastResponse = res;
    renderRows(res);
  }

  const syncControls = (): void => {
    const s = getLeaderboardStrings(lang);
    headingEl.textContent = s.heading;
    refreshBtn.setAttribute('aria-label', s.btnRefresh);
    refreshBtn.title = s.btnRefresh;
    closeBtn.setAttribute('aria-label', s.btnClose);
    closeBtn.title = s.btnClose;
    saveProfileBtn.textContent = s.btnSaveProfile;
    copyIdBtn.textContent = lang === 'vi' ? 'CHÉP' : 'COPY';
    addFriendBtn.textContent = s.btnAddFriend;
    nickInput.placeholder = s.profileNicknamePlaceholder;
    friendInput.placeholder = s.friendInputPlaceholder;
    friendsHintEl.textContent = s.friendsHint;
    friendsBox.hidden = activeScope !== 'FRIENDS';
    syncProfileBar();

    for (const b of LEADERBOARD_BOARDS) {
      boardBtns[b].textContent = getLeaderboardBoardLabel(b, lang);
      boardBtns[b].className = b === activeBoard ? 'lb-board-btn lb-board-btn--active' : 'lb-board-btn';
    }
    for (const sc of LEADERBOARD_SCOPES) {
      scopeBtns[sc].textContent = getLeaderboardScopeLabel(sc, lang);
      scopeBtns[sc].className = sc === activeScope ? 'lb-scope-btn lb-scope-btn--active' : 'lb-scope-btn';
    }
  };

  function hide(): void {
    backdrop.hidden = true;
  }

  populateCountries();
  syncControls();

  return {
    open(initialBoard?: LeaderboardBoard): void {
      if (initialBoard) activeBoard = initialBoard;
      profileEditing = false;
      syncProfileInputs();
      syncControls();
      backdrop.hidden = false;
      void loadBoard();
    },
    hide,
    isVisible: () => !backdrop.hidden,
    setLanguage(nextLang: Language): void {
      lang = nextLang;
      populateCountries();
      syncProfileInputs();
      syncControls();
      if (lastResponse) renderRows(lastResponse);
    },
    destroy(): void {
      if (toastTimer) clearTimeout(toastTimer);
      abort.abort();
      backdrop.remove();
    },
  };
}
