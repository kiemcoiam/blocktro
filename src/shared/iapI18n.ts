import { FREE_TRIAL_RUN_LIMIT } from '../core/entitlements';
import type { Language } from './i18n';

export type PaywallTrigger = 'trial_limit' | 'settings';

export interface IapStrings {
  readonly badgeOneTime: string;
  readonly titleTrialLimit: string;
  readonly subtitleTrialLimit: string;
  readonly titleSettings: string;
  readonly subtitleSettings: string;
  readonly bullets: readonly [string, string, string, string];
  readonly btnUnlock: (price: string) => string;
  readonly btnUnlocking: string;
  readonly btnRestore: string;
  readonly btnRestoring: string;
  readonly btnDismiss: string;
  readonly finePrint: string;
  readonly settingFullVersionLabel: string;
  readonly settingUnlockPill: string;
  readonly settingUnlockedPill: string;
  readonly settingRestoreLabel: string;
  readonly settingRestorePill: string;
  readonly statusUnlocked: string;
  readonly statusRestored: string;
  readonly statusNothingToRestore: string;
  readonly statusCancelled: string;
  readonly statusPending: string;
  readonly statusUnavailable: string;
  readonly statusError: string;
}

const EN_IAP: IapStrings = {
  badgeOneTime: 'ONE-TIME PURCHASE  •  0% ADS',
  titleTrialLimit: 'THANK YOU FOR PLAYING BLOKBIT',
  subtitleTrialLimit: `You completed your ${FREE_TRIAL_RUN_LIMIT} free trial runs. Unlock the full game once to keep playing forever.`,
  titleSettings: 'UNLOCK FULL GAME',
  subtitleSettings: 'Pay once to keep BLOKBIT forever — unlimited runs across every mode with zero ads.',
  bullets: [
    'Unlimited runs in Roguelite (Normal & Hard), Classic Endless & Daily Challenge',
    'All 5+ Retro CRT Themes with Dark & Light Modes included forever',
    'Full Online Leaderboards & Apple Game Center support',
    '0% Ads  •  0% Tracking  •  No Subscriptions (support indie studio TomoByte)',
  ],
  btnUnlock: (price) => `UNLOCK LIFETIME  •  ${price}`,
  btnUnlocking: 'CONTACTING APP STORE...',
  btnRestore: 'RESTORE PURCHASES',
  btnRestoring: 'RESTORING...',
  btnDismiss: 'NOT NOW',
  finePrint: 'Non-consumable one-time purchase via Apple App Store. Restore anytime on your devices.',
  settingFullVersionLabel: 'FULL VERSION',
  settingUnlockPill: 'UNLOCK',
  settingUnlockedPill: 'LIFETIME',
  settingRestoreLabel: 'RESTORE PURCHASES',
  settingRestorePill: 'RESTORE',
  statusUnlocked: 'FULL GAME UNLOCKED! ENJOY UNLIMITED RUNS.',
  statusRestored: 'PURCHASE RESTORED! WELCOME BACK.',
  statusNothingToRestore: 'NO PREVIOUS PURCHASE FOUND FOR THIS APPLE ID.',
  statusCancelled: 'PURCHASE CANCELLED. NO CHARGE MADE.',
  statusPending: 'PURCHASE PENDING APPROVAL. IT WILL UNLOCK AUTOMATICALLY.',
  statusUnavailable: 'APP STORE PURCHASES ARE AVAILABLE IN THE IOS APP.',
  statusError: 'COULD NOT COMPLETE TRANSACTION. PLEASE TRY AGAIN.',
};

const VI_IAP: IapStrings = {
  badgeOneTime: 'MUA 1 LẦN TRỌN ĐỜI  •  0% QUẢNG CÁO',
  titleTrialLimit: 'CẢM ƠN BẠN ĐÃ CHƠI BLOKBIT',
  subtitleTrialLimit: `Bạn đã hoàn thành ${FREE_TRIAL_RUN_LIMIT} ván chơi thử miễn phí. Mua 1 lần duy nhất để tiếp tục chơi vô hạn mãi mãi.`,
  titleSettings: 'MỞ KHÓA BẢN ĐẦY ĐỦ',
  subtitleSettings: 'Mua 1 lần sở hữu BLOKBIT trọn đời — chơi vô hạn mọi chế độ, tuyệt đối không quảng cáo.',
  bullets: [
    'Chơi vô hạn mọi chế độ: Roguelite (Thường & Khó), Cổ Điển & Hằng Ngày',
    'Trọn bộ 5+ Chủ đề Retro CRT cùng chế độ Sáng / Tối vĩnh viễn',
    'Đầy đủ Bảng Xếp Hạng Online & Apple Game Center',
    '0% Quảng Cáo  •  0% Theo Dõi  •  Không Gia Hạn (ủng hộ studio độc lập TomoByte)',
  ],
  btnUnlock: (price) => `MỞ KHÓA TRỌN ĐỜI  •  ${price}`,
  btnUnlocking: 'ĐANG KẾT NỐI APP STORE...',
  btnRestore: 'KHÔI PHỤC GIAO DỊCH',
  btnRestoring: 'ĐANG KHÔI PHỤC...',
  btnDismiss: 'ĐỂ SAU',
  finePrint: 'Giao dịch mua 1 lần qua Apple App Store. Có thể khôi phục bất cứ lúc nào trên thiết bị của bạn.',
  settingFullVersionLabel: 'BẢN ĐẦY ĐỦ',
  settingUnlockPill: 'MỞ KHÓA',
  settingUnlockedPill: 'TRỌN ĐỜI',
  settingRestoreLabel: 'KHÔI PHỤC GIAO DỊCH',
  settingRestorePill: 'KHÔI PHỤC',
  statusUnlocked: 'ĐÃ MỞ KHÓA TRỌN ĐỜI! CHÚC BẠN CHƠI VUI.',
  statusRestored: 'KHÔI PHỤC THÀNH CÔNG! CHÀO MỪNG TRỞ LẠI.',
  statusNothingToRestore: 'CHƯA TÌM THẤY GIAO DỊCH CŨ TRÊN APPLE ID NÀY.',
  statusCancelled: 'ĐÃ HỦY GIAO DỊCH. KHÔNG TÍNH PHÍ.',
  statusPending: 'GIAO DỊCH ĐANG CHỜ DUYỆT. GAME SẼ TỰ MỞ KHI HOÀN TẤT.',
  statusUnavailable: 'MUA TRONG ỨNG DỤNG CHỈ HOẠT ĐỘNG TRÊN BẢN IOS.',
  statusError: 'KHÔNG THỂ HOÀN TẤT GIAO DỊCH. VUI LÒNG THỬ LẠI.',
};

export function getIapStrings(lang: Language): IapStrings {
  return lang === 'vi' ? VI_IAP : EN_IAP;
}
