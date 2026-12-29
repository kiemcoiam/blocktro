import { Style } from '@capacitor/status-bar';
import { describe, expect, it, vi } from 'vitest';
import {
  GAME_CENTER_LEADERBOARD_IDS,
  createGameCenterBridge,
  detectCapacitorGameCenter,
  getGameCenterLeaderboardId,
  type CapacitorGameCenterPlugin,
} from '../src/platform/gameCenter';
import { createNativeShell, isDebugEnabled } from '../src/platform/nativeBootstrap';
import { TOMOBYTE_BRAND, buildTomoByteShieldSvg } from '../src/ui/tomobyteCredit';

describe('M5.1 Game Center Bridge', () => {
  it('maps all 4 leaderboard boards to com.tomobyte.blokbit IDs', () => {
    expect(getGameCenterLeaderboardId('DAILY')).toBe('com.tomobyte.blokbit.lb.daily');
    expect(getGameCenterLeaderboardId('CLASSIC')).toBe('com.tomobyte.blokbit.lb.classic');
    expect(getGameCenterLeaderboardId('NORMAL')).toBe('com.tomobyte.blokbit.lb.normal');
    expect(getGameCenterLeaderboardId('HARD')).toBe('com.tomobyte.blokbit.lb.hard');
    expect(Object.keys(GAME_CENTER_LEADERBOARD_IDS)).toHaveLength(4);
  });

  it('guards non-native hosts and detects valid native GameCenter plugins', () => {
    const plugin: CapacitorGameCenterPlugin = {
      authenticate: vi.fn(async () => ({ authenticated: true, alias: 'CRT_ACE' })),
      submitScore: vi.fn(async () => ({ submitted: true })),
      openLeaderboard: vi.fn(async () => ({ opened: true })),
    };

    expect(detectCapacitorGameCenter(null)).toBeNull();
    expect(
      detectCapacitorGameCenter({
        Capacitor: { isNativePlatform: () => false, Plugins: { GameCenter: plugin } },
      }),
    ).toBeNull();
    expect(
      detectCapacitorGameCenter({
        Capacitor: {
          isNativePlatform: () => true,
          isPluginAvailable: (name: string) => name === 'GameCenter',
          Plugins: { GameCenter: plugin },
        },
      }),
    ).toBe(plugin);
  });

  it('auto-authenticates before submitting valid scores and opening native leaderboards', async () => {
    const authenticate = vi.fn(async () => ({ authenticated: true, playerId: 'GC-1', alias: 'ACE' }));
    const submitScore = vi.fn(async () => ({ submitted: true }));
    const openLeaderboard = vi.fn(async () => ({ opened: true }));
    const bridge = createGameCenterBridge({ plugin: { authenticate, submitScore, openLeaderboard } });

    expect(bridge.isAvailable()).toBe(true);
    expect(await bridge.submitScore('DAILY', 0)).toBe(false);
    expect(submitScore).not.toHaveBeenCalled();

    expect(await bridge.submitScore('DAILY', 12450.9)).toBe(true);
    expect(authenticate).toHaveBeenCalledTimes(1);
    expect(submitScore).toHaveBeenCalledWith({
      leaderboardId: 'com.tomobyte.blokbit.lb.daily',
      score: 12450,
    });

    expect(await bridge.openNativeLeaderboard('HARD')).toBe(true);
    expect(authenticate).toHaveBeenCalledTimes(1);
    expect(openLeaderboard).toHaveBeenCalledWith({
      leaderboardId: 'com.tomobyte.blokbit.lb.hard',
    });
  });

  it('gracefully no-ops when unavailable or when native bridge rejects', async () => {
    const offline = createGameCenterBridge({ plugin: null });
    expect(offline.isAvailable()).toBe(false);
    expect(await offline.submitScore('CLASSIC', 5000)).toBe(false);
    expect(await offline.openNativeLeaderboard('CLASSIC')).toBe(false);

    const broken = createGameCenterBridge({
      plugin: {
        authenticate: async () => { throw new Error('GC unavailable'); },
        submitScore: async () => { throw new Error('submit failed'); },
        openLeaderboard: async () => { throw new Error('open failed'); },
      },
    });
    expect((await broken.authenticate()).authenticated).toBe(false);
    expect(await broken.submitScore('NORMAL', 999)).toBe(false);
  });
});

describe('M5.1 Production Debug Flag & Native iOS Shell', () => {
  it('forces debug UI off in production unless explicitly enabled', () => {
    expect(isDebugEnabled({ DEV: false, PROD: true })).toBe(false);
    expect(isDebugEnabled({ DEV: true, PROD: false })).toBe(true);
    expect(isDebugEnabled({ DEV: true, PROD: false, VITE_ENABLE_DEBUG: 'false' })).toBe(false);
    expect(isDebugEnabled({ DEV: true, PROD: false, VITE_ENABLE_DEBUG: '0' })).toBe(false);
    expect(isDebugEnabled({ DEV: false, PROD: true, VITE_ENABLE_DEBUG: 'true' })).toBe(true);
  });

  it('coordinates StatusBar, SplashScreen, Game Center and appStateChange on native iOS', async () => {
    const appStateListeners: Array<(state: { readonly isActive: boolean }) => void> = [];
    const removeListener = vi.fn(async () => {});
    const statusBar = {
      setStyle: vi.fn(async () => {}),
      setOverlaysWebView: vi.fn(async () => {}),
      setBackgroundColor: vi.fn(async () => {}),
    };
    const splashScreen = { hide: vi.fn(async () => {}) };
    const appPlugin = {
      addListener: vi.fn(async (_event: 'appStateChange', cb: (s: { readonly isActive: boolean }) => void) => {
        appStateListeners.push(cb);
        return { remove: removeListener };
      }),
    };
    const gcAuth = vi.fn(async () => ({ authenticated: true }));
    const gameCenter = createGameCenterBridge({
      plugin: {
        authenticate: gcAuth,
        submitScore: async () => ({ submitted: true }),
        openLeaderboard: async () => ({ opened: true }),
      },
    });
    const onBackground = vi.fn();
    const onForeground = vi.fn();

    const shell = createNativeShell({
      isNative: true,
      statusBar,
      splashScreen,
      appPlugin,
      gameCenter,
      onBackground,
      onForeground,
    });

    await Promise.resolve();
    expect(statusBar.setOverlaysWebView).toHaveBeenCalledWith({ overlay: true });
    expect(gcAuth).toHaveBeenCalledTimes(1);

    shell.syncThemeMode('light', '#FAF4EA');
    expect(statusBar.setStyle).toHaveBeenCalledWith({ style: Style.Light });
    expect(statusBar.setBackgroundColor).toHaveBeenCalledWith({ color: '#FAF4EA' });

    shell.syncThemeMode('dark', '#070913');
    expect(statusBar.setStyle).toHaveBeenCalledWith({ style: Style.Dark });

    shell.markReady();
    shell.markReady();
    expect(splashScreen.hide).toHaveBeenCalledTimes(1);

    appStateListeners[0]?.({ isActive: false });
    appStateListeners[0]?.({ isActive: true });
    expect(onBackground).toHaveBeenCalledTimes(1);
    expect(onForeground).toHaveBeenCalledTimes(1);

    shell.destroy();
    expect(removeListener).toHaveBeenCalledTimes(1);
  });

  it('safely no-ops on Web/Desktop runtime', () => {
    const statusBar = { setStyle: vi.fn(async () => {}), setOverlaysWebView: vi.fn(async () => {}) };
    const splashScreen = { hide: vi.fn(async () => {}) };
    const shell = createNativeShell({ isNative: false, statusBar, splashScreen });
    shell.syncThemeMode('dark', '#070913');
    shell.markReady();
    shell.destroy();
    expect(statusBar.setOverlaysWebView).not.toHaveBeenCalled();
    expect(statusBar.setStyle).not.toHaveBeenCalled();
    expect(splashScreen.hide).not.toHaveBeenCalled();
  });
});

describe('TomoByte Co-branding Invariants (BLOKBIT · by TomoByte)', () => {
  it('enforces locked studio name, domain, single English slogan and 4A-v2C shield geometry', () => {
    expect(TOMOBYTE_BRAND.appName).toBe('BLOKBIT');
    expect(TOMOBYTE_BRAND.studioName).toBe('TomoByte');
    expect(TOMOBYTE_BRAND.slogan).toBe('Kind tech, built together.');
    expect(TOMOBYTE_BRAND.url).toBe('https://tomobyte.com');

    const svg = buildTomoByteShieldSvg(20, 'test-tb');
    expect(svg).toContain('#271E1A');
    expect(svg).toContain('#1B1512');
    expect(svg).toContain('#120E0C');
    expect(svg).toContain('M 54 122 H 98');
    expect(svg).toContain('M 76 84 V 172 A 22 22 0 0 0 98 194 H 164');
    expect(svg).toContain('M 164 194 A 36 36 0 1 0 128 158');
    expect(svg).toContain('M 128 158 V 58');
    expect(svg).toContain('x="152" y="56" width="24" height="24" rx="7"');
  });
});
