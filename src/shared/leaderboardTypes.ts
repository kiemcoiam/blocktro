import type { DifficultyMode, GameMode, RewardCardId, RunFailReason, RunPhase } from './types';

export const RUN_REPLAY_VERSION = 1;
export const MAX_PLAYER_NICKNAME_LENGTH = 16;
export const MIN_PLAYER_NICKNAME_LENGTH = 2;
export const MAX_PENDING_SUBMISSIONS = 10;

export type LeaderboardBoard = 'DAILY' | 'ROGUELITE' | 'CLASSIC';
export type LeaderboardScope = 'GLOBAL' | 'COUNTRY';

export const LEADERBOARD_BOARDS: readonly LeaderboardBoard[] = ['DAILY', 'ROGUELITE', 'CLASSIC'];
export const LEADERBOARD_SCOPES: readonly LeaderboardScope[] = ['GLOBAL', 'COUNTRY'];

export interface CountryOption {
  readonly code: string;
  readonly flag: string;
  readonly nameEn: string;
  readonly nameVi: string;
}

export const COUNTRY_OPTIONS: readonly CountryOption[] = Object.freeze([
  { code: 'VN', flag: '🇻🇳', nameEn: 'Vietnam', nameVi: 'Việt Nam' },
  { code: 'US', flag: '🇺🇸', nameEn: 'United States', nameVi: 'Hoa Kỳ' },
  { code: 'JP', flag: '🇯🇵', nameEn: 'Japan', nameVi: 'Nhật Bản' },
  { code: 'KR', flag: '🇰🇷', nameEn: 'South Korea', nameVi: 'Hàn Quốc' },
  { code: 'SG', flag: '🇸🇬', nameEn: 'Singapore', nameVi: 'Singapore' },
  { code: 'GB', flag: '🇬🇧', nameEn: 'United Kingdom', nameVi: 'Anh' },
  { code: 'AU', flag: '🇦🇺', nameEn: 'Australia', nameVi: 'Úc' },
  { code: 'CA', flag: '🇨🇦', nameEn: 'Canada', nameVi: 'Canada' },
  { code: 'DE', flag: '🇩🇪', nameEn: 'Germany', nameVi: 'Đức' },
  { code: 'FR', flag: '🇫🇷', nameEn: 'France', nameVi: 'Pháp' },
  { code: 'TH', flag: '🇹🇭', nameEn: 'Thailand', nameVi: 'Thái Lan' },
  { code: 'ID', flag: '🇮🇩', nameEn: 'Indonesia', nameVi: 'Indonesia' },
  { code: 'PH', flag: '🇵🇭', nameEn: 'Philippines', nameVi: 'Philippines' },
  { code: 'TW', flag: '🇹🇼', nameEn: 'Taiwan', nameVi: 'Đài Loan' },
  { code: 'BR', flag: '🇧🇷', nameEn: 'Brazil', nameVi: 'Brazil' },
  { code: 'IN', flag: '🇮🇳', nameEn: 'India', nameVi: 'Ấn Độ' },
  { code: 'ZZ', flag: '🌐', nameEn: 'Global', nameVi: 'Toàn cầu' },
]);

export const DEFAULT_COUNTRY_CODE = 'VN';
export const DEFAULT_NICKNAME = 'PLAYER';

export type RunReplayAction =
  | { readonly t: 'P'; readonly s: 0 | 1 | 2; readonly r: number; readonly c: number }
  | { readonly t: 'R' }
  | { readonly t: 'B'; readonly r: number; readonly c: number }
  | { readonly t: 'K'; readonly id: RewardCardId }
  | { readonly t: 'S' }
  | { readonly t: 'T'; readonly dt: number };

export interface RunReplayPayload {
  readonly version: typeof RUN_REPLAY_VERSION;
  readonly gameMode: GameMode;
  readonly difficulty: DifficultyMode;
  readonly seed: number;
  readonly dailyDateKey: string | null;
  readonly actions: readonly RunReplayAction[];
}

export interface ReplayVerificationResult {
  readonly ok: boolean;
  readonly code:
    | 'OK'
    | 'INVALID_PAYLOAD'
    | 'INVALID_DAILY_SEED'
    | 'ILLEGAL_ACTION'
    | 'SCORE_MISMATCH'
    | 'RUN_NOT_FINISHED';
  readonly message: string;
  readonly board?: LeaderboardBoard;
  readonly seed?: number;
  readonly dailyDateKey?: string | null;
  readonly verifiedScore?: number;
  readonly verifiedStage?: number;
  readonly verifiedLines?: number;
  readonly verifiedMaxCombo?: number;
  readonly phase?: RunPhase;
  readonly failReason?: RunFailReason | null;
  readonly actionCount?: number;
  readonly failedAtStep?: number;
}

export interface PlayerProfile {
  readonly playerId: string;
  readonly nickname: string;
  readonly countryCode: string;
}

export interface PendingScoreSubmission {
  readonly id: string;
  readonly board: LeaderboardBoard;
  readonly dailyDateKey: string | null;
  readonly claimedScore: number;
  readonly stageReached: number;
  readonly linesCleared: number;
  readonly createdAt: string;
  readonly replay: RunReplayPayload;
}

export interface LeaderboardEntry {
  readonly rank: number;
  readonly playerId: string;
  readonly nickname: string;
  readonly countryCode: string;
  readonly score: number;
  readonly stage: number;
  readonly lines: number;
  readonly seed: number;
  readonly verified: boolean;
  readonly createdAt: string;
}

export interface LeaderboardResponse {
  readonly board: LeaderboardBoard;
  readonly scope: LeaderboardScope;
  readonly countryCode: string | null;
  readonly dailyDateKey: string | null;
  readonly entries: readonly LeaderboardEntry[];
  readonly myEntry: LeaderboardEntry | null;
  readonly totalPlayers: number;
  readonly source: 'online' | 'offline';
  readonly updatedAt: string;
}

export interface ScoreSubmitPayload {
  readonly playerId: string;
  readonly nickname: string;
  readonly countryCode: string;
  readonly board: LeaderboardBoard;
  readonly dailyDateKey: string | null;
  readonly claimedScore: number;
  readonly replay: RunReplayPayload;
}

export interface ScoreSubmitResult {
  readonly ok: boolean;
  readonly status: 'verified' | 'queued_offline' | 'rejected' | 'skipped';
  readonly message: string;
  readonly verifiedScore?: number;
  readonly globalRank?: number | null;
  readonly countryRank?: number | null;
  readonly isPersonalBest?: boolean;
  readonly dailyLocked?: boolean;
}

export interface ProfileUpdatePayload {
  readonly playerId: string;
  readonly nickname: string;
  readonly countryCode: string;
}

export interface GameCenterBridge {
  readonly isAvailable: () => boolean;
  readonly submitScore: (board: LeaderboardBoard, score: number) => Promise<boolean>;
  readonly openNativeLeaderboard: (board: LeaderboardBoard) => Promise<boolean>;
}

export function isLeaderboardBoard(value: unknown): value is LeaderboardBoard {
  return value === 'DAILY' || value === 'ROGUELITE' || value === 'CLASSIC';
}

export function normalizeLeaderboardBoard(value: unknown): LeaderboardBoard | null {
  if (typeof value !== 'string') return null;
  const upper = value.trim().toUpperCase();
  if (upper === 'DAILY' || upper === 'ROGUELITE' || upper === 'CLASSIC') return upper;
  if (upper === 'NORMAL' || upper === 'HARD') return 'ROGUELITE';
  return null;
}

export function isLeaderboardScope(value: unknown): value is LeaderboardScope {
  return value === 'GLOBAL' || value === 'COUNTRY';
}

export function resolveLeaderboardBoard(gameMode: GameMode, _difficulty?: DifficultyMode): LeaderboardBoard {
  if (gameMode === 'DAILY') return 'DAILY';
  if (gameMode === 'CLASSIC') return 'CLASSIC';
  return 'ROGUELITE';
}

export function getCountryOption(code: string): CountryOption {
  const upper = code.trim().toUpperCase();
  return COUNTRY_OPTIONS.find((item) => item.code === upper) ?? COUNTRY_OPTIONS[COUNTRY_OPTIONS.length - 1]!;
}

export function normalizeCountryCode(raw: unknown, fallback = DEFAULT_COUNTRY_CODE): string {
  if (typeof raw !== 'string') return fallback;
  const clean = raw.trim().toUpperCase();
  return COUNTRY_OPTIONS.some((item) => item.code === clean) ? clean : fallback;
}

export function normalizeNickname(raw: unknown, fallback = DEFAULT_NICKNAME): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001f\u007f<>`]/g, '').replace(/\s+/g, ' ').trim();
  if (cleaned.length < MIN_PLAYER_NICKNAME_LENGTH) return fallback;
  return cleaned.slice(0, MAX_PLAYER_NICKNAME_LENGTH);
}

export function normalizePlayerId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{4,24}$/.test(clean)) return null;
  return clean;
}

export function generatePlayerId(seedHint = Date.now()): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let state = (Math.floor(seedHint) ^ 0x9e3779b9) >>> 0;
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    state = (Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) + 0x7f4a7c15) >>> 0;
    suffix += alphabet[state % alphabet.length]!;
  }
  return `BLK-${suffix}`;
}
