import type { Language } from './i18nCatalog';
import { getCountryOption, type LeaderboardBoard, type LeaderboardScope } from './leaderboardTypes';

export interface LeaderboardUiStrings {
  readonly btnOpenLeaderboard: string;
  readonly btnShareSeed: string;
  readonly btnClose: string;
  readonly btnRefresh: string;
  readonly btnSaveProfile: string;
  readonly btnPlaySeed: string;
  readonly heading: string;
  readonly tabGlobal: string;
  readonly tabCountry: string;
  readonly boardDaily: string;
  readonly boardRoguelite: string;
  readonly boardClassic: string;
  readonly profileNicknameLabel: string;
  readonly profileNicknamePlaceholder: string;
  readonly profileCountryLabel: string;
  readonly statusOnline: string;
  readonly statusOffline: string;
  readonly statusLoading: string;
  readonly emptyGlobal: string;
  readonly emptyCountry: string;
  readonly yourRankLabel: string;
  readonly unrankedLabel: string;
  readonly colRank: string;
  readonly colPlayer: string;
  readonly colScore: string;
  readonly colDetail: string;
  readonly stageShort: string;
  readonly linesShort: string;
  readonly copiedToast: string;
  readonly sharedToast: string;
  readonly profileSavedToast: string;
  readonly submitVerifiedPrefix: string;
  readonly submitQueuedOffline: string;
  readonly submitRejected: string;
  readonly submitDailyLocked: string;
  readonly submitTainted: string;
  readonly shareChallengeTitle: string;
}

const EN_LEADERBOARD: LeaderboardUiStrings = {
  btnOpenLeaderboard: 'LEADERBOARD',
  btnShareSeed: 'SHARE SEED',
  btnClose: 'BACK',
  btnRefresh: 'SYNC',
  btnSaveProfile: 'SAVE',
  btnPlaySeed: 'PLAY',
  heading: 'LEADERBOARD',
  tabGlobal: 'GLOBAL',
  tabCountry: 'COUNTRY',
  boardDaily: 'DAILY',
  boardRoguelite: 'ROGUELITE',
  boardClassic: 'CLASSIC',
  profileNicknameLabel: 'NICKNAME',
  profileNicknamePlaceholder: '2-16 chars',
  profileCountryLabel: 'FLAG',
  statusOnline: 'ONLINE • REPLAY VERIFIED',
  statusOffline: 'OFFLINE • LOCAL FALLBACK',
  statusLoading: 'SYNCING SCORES...',
  emptyGlobal: 'No verified scores yet. Be the first on the board!',
  emptyCountry: 'No verified scores in this country yet.',
  yourRankLabel: 'YOUR RANK',
  unrankedLabel: 'UNRANKED',
  colRank: '#',
  colPlayer: 'PLAYER',
  colScore: 'SCORE',
  colDetail: 'RUN',
  stageShort: 'STG',
  linesShort: 'LN',
  copiedToast: 'COPIED!',
  sharedToast: 'CHALLENGE SHARED!',
  profileSavedToast: 'PROFILE SAVED',
  submitVerifiedPrefix: 'VERIFIED',
  submitQueuedOffline: 'OFFLINE • QUEUED FOR SYNC',
  submitRejected: 'REPLAY NOT ACCEPTED',
  submitDailyLocked: 'DAILY OFFICIAL ALREADY LOCKED',
  submitTainted: 'DEBUG RUN • NOT RANKED',
  shareChallengeTitle: 'BLOKBIT Challenge',
};

const VI_LEADERBOARD: LeaderboardUiStrings = {
  btnOpenLeaderboard: 'BẢNG XẾP HẠNG',
  btnShareSeed: 'CHIA SẺ SEED',
  btnClose: 'QUAY LẠI',
  btnRefresh: 'CẬP NHẬT',
  btnSaveProfile: 'LƯU',
  btnPlaySeed: 'CHƠI',
  heading: 'BẢNG XẾP HẠNG',
  tabGlobal: 'THẾ GIỚI',
  tabCountry: 'QUỐC GIA',
  boardDaily: 'HẰNG NGÀY',
  boardRoguelite: 'VƯỢT MÀN',
  boardClassic: 'CỔ ĐIỂN',
  profileNicknameLabel: 'BIỆT DANH',
  profileNicknamePlaceholder: '2-16 ký tự',
  profileCountryLabel: 'QUỐC KỲ',
  statusOnline: 'TRỰC TUYẾN • XÁC THỰC REPLAY',
  statusOffline: 'NGOẠI TUYẾN • LƯU TẠM CỤC BỘ',
  statusLoading: 'ĐANG ĐỒNG BỘ BẢNG XẾP HẠNG...',
  emptyGlobal: 'Chưa có điểm xác thực. Hãy là người đầu tiên lên bảng!',
  emptyCountry: 'Chưa có điểm xác thực ở quốc gia này.',
  yourRankLabel: 'HẠNG CỦA BẠN',
  unrankedLabel: 'CHƯA CÓ HẠNG',
  colRank: '#',
  colPlayer: 'NGƯỜI CHƠI',
  colScore: 'ĐIỂM',
  colDetail: 'LƯỢT',
  stageShort: 'MÀN',
  linesShort: 'HÀNG',
  copiedToast: 'ĐÃ SAO CHÉP!',
  sharedToast: 'ĐÃ CHIA SẺ THÁCH ĐẤU!',
  profileSavedToast: 'ĐÃ LƯU HỒ SƠ',
  submitVerifiedPrefix: 'ĐÃ XÁC THỰC',
  submitQueuedOffline: 'NGOẠI TUYẾN • CHỜ ĐỒNG BỘ',
  submitRejected: 'REPLAY KHÔNG HỢP LỆ',
  submitDailyLocked: 'ĐÃ CHỐT LƯỢT CHÍNH THỨC HÔM NAY',
  submitTainted: 'LƯỢT DEBUG • KHÔNG TÍNH HẠNG',
  shareChallengeTitle: 'Thách đấu BLOKBIT',
};

export function getLeaderboardStrings(language: Language): LeaderboardUiStrings {
  return language === 'vi' ? VI_LEADERBOARD : EN_LEADERBOARD;
}

export function getLeaderboardBoardLabel(board: LeaderboardBoard, language: Language): string {
  const s = getLeaderboardStrings(language);
  switch (board) {
    case 'DAILY': return s.boardDaily;
    case 'ROGUELITE': return s.boardRoguelite;
    case 'CLASSIC': return s.boardClassic;
  }
}

export function getLeaderboardScopeLabel(scope: LeaderboardScope, language: Language): string {
  const s = getLeaderboardStrings(language);
  switch (scope) {
    case 'GLOBAL': return s.tabGlobal;
    case 'COUNTRY': return s.tabCountry;
  }
}

export function formatCountryOptionLabel(code: string, language: Language): string {
  const opt = getCountryOption(code);
  return `${opt.flag} ${language === 'vi' ? opt.nameVi : opt.nameEn}`;
}

export function formatSubmitRankBadge(
  globalRank: number | null | undefined,
  countryRank: number | null | undefined,
  countryCode: string,
  language: Language,
): string {
  const s = getLeaderboardStrings(language);
  const flag = getCountryOption(countryCode).flag;
  const parts = [`✓ ${s.submitVerifiedPrefix}`];
  if (globalRank && globalRank > 0) parts.push(`🌐 #${globalRank}`);
  if (countryRank && countryRank > 0) parts.push(`${flag} #${countryRank}`);
  return parts.join('  •  ');
}
