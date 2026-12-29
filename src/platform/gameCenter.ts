import { Capacitor, registerPlugin } from '@capacitor/core';
import type { GameCenterBridge, LeaderboardBoard } from '../shared/leaderboardTypes';

export const GAME_CENTER_LEADERBOARD_IDS: Readonly<Record<LeaderboardBoard, string>> = Object.freeze({
  DAILY: 'com.tomobyte.blokbit.lb.daily',
  CLASSIC: 'com.tomobyte.blokbit.lb.classic',
  NORMAL: 'com.tomobyte.blokbit.lb.normal',
  HARD: 'com.tomobyte.blokbit.lb.hard',
});

export interface GameCenterAuthResult {
  readonly authenticated: boolean;
  readonly playerId?: string;
  readonly alias?: string;
}

export interface CapacitorGameCenterPlugin {
  authenticate(): Promise<GameCenterAuthResult>;
  submitScore(options: { readonly leaderboardId: string; readonly score: number }): Promise<{ readonly submitted: boolean }>;
  openLeaderboard(options: { readonly leaderboardId: string }): Promise<{ readonly opened: boolean }>;
}

export interface NativeGameCenterBridge extends GameCenterBridge {
  readonly authenticate: () => Promise<GameCenterAuthResult>;
  readonly isAuthenticated: () => boolean;
  readonly getLeaderboardId: (board: LeaderboardBoard) => string;
}

export interface GameCenterBridgeOptions {
  readonly plugin?: CapacitorGameCenterPlugin | null;
  readonly host?: unknown;
}

let cachedNativePlugin: CapacitorGameCenterPlugin | null | undefined;

export function getGameCenterLeaderboardId(board: LeaderboardBoard): string {
  return GAME_CENTER_LEADERBOARD_IDS[board];
}

function isGameCenterPluginLike(value: unknown): value is CapacitorGameCenterPlugin {
  if (typeof value !== 'object' || value === null) return false;
  const p = value as Partial<CapacitorGameCenterPlugin>;
  return (
    typeof p.authenticate === 'function' &&
    typeof p.submitScore === 'function' &&
    typeof p.openLeaderboard === 'function'
  );
}

export function detectCapacitorGameCenter(host?: unknown): CapacitorGameCenterPlugin | null {
  if (host !== undefined) {
    if (typeof host !== 'object' || host === null) return null;
    const cap = (host as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        isPluginAvailable?: (name: string) => boolean;
        Plugins?: { GameCenter?: unknown };
      };
    }).Capacitor;
    if (!cap) return null;
    if (typeof cap.isNativePlatform === 'function' && !cap.isNativePlatform()) return null;
    if (typeof cap.isPluginAvailable === 'function' && !cap.isPluginAvailable('GameCenter')) return null;
    return isGameCenterPluginLike(cap.Plugins?.GameCenter) ? cap.Plugins.GameCenter : null;
  }

  if (cachedNativePlugin !== undefined) return cachedNativePlugin;
  try {
    if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('GameCenter')) {
      cachedNativePlugin = null;
      return null;
    }
    cachedNativePlugin = registerPlugin<CapacitorGameCenterPlugin>('GameCenter');
    return cachedNativePlugin;
  } catch {
    cachedNativePlugin = null;
    return null;
  }
}

export function createGameCenterBridge(options: GameCenterBridgeOptions = {}): NativeGameCenterBridge {
  const plugin = options.plugin !== undefined ? options.plugin : detectCapacitorGameCenter(options.host);
  let authenticated = false;
  let authInFlight: Promise<GameCenterAuthResult> | null = null;

  const authenticate = async (): Promise<GameCenterAuthResult> => {
    if (!plugin) return { authenticated: false };
    if (authenticated) return { authenticated: true };
    if (authInFlight) return authInFlight;
    authInFlight = Promise.resolve()
      .then(() => plugin.authenticate())
      .then((res) => {
        authenticated = Boolean(res?.authenticated);
        return {
          authenticated,
          playerId: typeof res?.playerId === 'string' ? res.playerId : undefined,
          alias: typeof res?.alias === 'string' ? res.alias : undefined,
        };
      })
      .catch(() => ({ authenticated: false }))
      .finally(() => { authInFlight = null; });
    return authInFlight;
  };

  return {
    isAvailable: () => plugin !== null,
    isAuthenticated: () => authenticated,
    getLeaderboardId: getGameCenterLeaderboardId,
    authenticate,
    async submitScore(board: LeaderboardBoard, score: number): Promise<boolean> {
      if (!plugin) return false;
      const cleanScore = Math.max(0, Math.floor(Number.isFinite(score) ? score : 0));
      if (cleanScore <= 0) return false;
      try {
        if (!authenticated) {
          const auth = await authenticate();
          if (!auth.authenticated) return false;
        }
        const res = await plugin.submitScore({
          leaderboardId: getGameCenterLeaderboardId(board),
          score: cleanScore,
        });
        return Boolean(res?.submitted);
      } catch {
        return false;
      }
    },
    async openNativeLeaderboard(board: LeaderboardBoard): Promise<boolean> {
      if (!plugin) return false;
      try {
        if (!authenticated) {
          const auth = await authenticate();
          if (!auth.authenticated) return false;
        }
        const res = await plugin.openLeaderboard({
          leaderboardId: getGameCenterLeaderboardId(board),
        });
        return Boolean(res?.opened);
      } catch {
        return false;
      }
    },
  };
}
