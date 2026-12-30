import type { Language } from '../shared/i18n';
import { getLeaderboardBoardLabel, getLeaderboardStrings } from '../shared/leaderboardI18n';
import type { LeaderboardBoard } from '../shared/leaderboardTypes';
import type { DifficultyMode, GameMode } from '../shared/types';

export interface ChallengeLinkParams {
  readonly seed: string;
  readonly gameMode?: GameMode;
  readonly difficulty?: DifficultyMode;
}

export function buildChallengeShareText(params: {
  readonly seed: number;
  readonly score: number;
  readonly board: LeaderboardBoard;
  readonly language: Language;
  readonly shareUrl?: string;
}): string {
  const modeLabel = getLeaderboardBoardLabel(params.board, params.language);
  const scoreStr = Math.max(0, Math.round(params.score)).toLocaleString('en-US');
  const base = params.language === 'vi'
    ? `BLOKBIT [${modeLabel}] — Mình vừa đạt ${scoreStr} điểm! Thử sức cùng mã Seed: ${params.seed}`
    : `BLOKBIT [${modeLabel}] — I just scored ${scoreStr}! Beat me on Seed: ${params.seed}`;
  return params.shareUrl ? `${base}\n${params.shareUrl}` : base;
}

export function buildChallengeShareUrl(seed: number, board: LeaderboardBoard, currentHref?: string): string | undefined {
  const href = currentHref ?? (typeof window !== 'undefined' ? window.location.href : '');
  if (!href || !/^https?:\/\//i.test(href)) return undefined;
  try {
    const url = new URL(href);
    url.search = '';
    url.searchParams.set('seed', String(seed));
    url.searchParams.set('board', board);
    return url.toString();
  } catch {
    return undefined;
  }
}

export function parseChallengeFromUrl(search?: string): ChallengeLinkParams | null {
  const raw = search ?? (typeof window !== 'undefined' ? window.location.search : '');
  if (!raw) return null;
  const params = new URLSearchParams(raw);
  const seed = params.get('seed')?.trim() ?? '';
  if (!seed) return null;
  const board = (params.get('board') ?? '').toUpperCase();
  if (board === 'CLASSIC') return { seed, gameMode: 'CLASSIC', difficulty: 'NORMAL' };
  if (board === 'DAILY') return { seed, gameMode: 'DAILY', difficulty: 'NORMAL' };
  if (board === 'HARD') return { seed, gameMode: 'ROGUELITE', difficulty: 'HARD' };
  if (board === 'ROGUELITE' || board === 'NORMAL') return { seed, gameMode: 'ROGUELITE', difficulty: 'NORMAL' };
  return { seed };
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* Ignore */ }
  return false;
}

export async function shareOrCopyChallenge(params: {
  readonly seed: number;
  readonly score: number;
  readonly board: LeaderboardBoard;
  readonly language: Language;
}): Promise<'shared' | 'copied' | 'failed'> {
  const shareUrl = buildChallengeShareUrl(params.seed, params.board);
  const text = buildChallengeShareText({ ...params, shareUrl });
  const title = getLeaderboardStrings(params.language).shareChallengeTitle;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({ title, text, url: shareUrl });
      return 'shared';
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') return 'failed';
  }
  return (await copyTextToClipboard(text)) ? 'copied' : 'failed';
}
