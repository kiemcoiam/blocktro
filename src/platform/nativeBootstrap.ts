import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { ThemeMode } from '../themes/themeRegistry';
import { createGameCenterBridge, type NativeGameCenterBridge } from './gameCenter';

export interface DebugEnvLike {
  readonly DEV?: boolean;
  readonly PROD?: boolean;
  readonly VITE_ENABLE_DEBUG?: string;
}

export interface NativeStatusBarLike {
  setStyle(options: { readonly style: Style }): Promise<void>;
  setOverlaysWebView(options: { readonly overlay: boolean }): Promise<void>;
  setBackgroundColor?(options: { readonly color: string }): Promise<void>;
}

export interface NativeSplashScreenLike {
  hide(options?: { readonly fadeOutDuration?: number }): Promise<void>;
}

export interface NativeAppPluginLike {
  addListener(
    eventName: 'appStateChange',
    listenerFunc: (state: { readonly isActive: boolean }) => void,
  ): Promise<{ remove(): Promise<void> }>;
}

export interface NativeShellOptions {
  readonly isNative?: boolean;
  readonly statusBar?: NativeStatusBarLike;
  readonly splashScreen?: NativeSplashScreenLike;
  readonly appPlugin?: NativeAppPluginLike;
  readonly gameCenter?: NativeGameCenterBridge;
  readonly onBackground?: () => void;
  readonly onForeground?: () => void;
}

export interface NativeShellHandle {
  readonly isNative: boolean;
  readonly gameCenter: NativeGameCenterBridge;
  syncThemeMode(mode: ThemeMode, backgroundHex?: string): void;
  markReady(): void;
  destroy(): void;
}

const SPLASH_FADE_MS = 220;

/**
 * Production builds ALWAYS strip debug UI unless `VITE_ENABLE_DEBUG=true|1` is explicitly passed.
 * When `VITE_ENABLE_DEBUG=false|0`, debug is force-disabled even in dev mode.
 */
export function isDebugEnabled(env: DebugEnvLike = import.meta.env ?? {}): boolean {
  if (env.VITE_ENABLE_DEBUG === 'false' || env.VITE_ENABLE_DEBUG === '0') return false;
  if (env.VITE_ENABLE_DEBUG === 'true' || env.VITE_ENABLE_DEBUG === '1') return true;
  return Boolean(env.DEV) && !env.PROD;
}

export function isNativeIosRuntime(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';
  } catch {
    return false;
  }
}

export function isNativeRuntime(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function swallow(promise: Promise<unknown>): void {
  void promise.catch(() => {});
}

/**
 * Coordinates native Capacitor iOS shell lifecycle:
 * - Full-bleed StatusBar overlay synced with Dark / Light ThemeMode
 * - Zero-flash SplashScreen hide after first PixiJS frame
 * - App background/foreground hooks (audio duck/pause)
 * - Silent Apple Game Center authentication
 * Safely no-ops on Web/Desktop browsers and pure Node tests.
 */
export function createNativeShell(options: NativeShellOptions = {}): NativeShellHandle {
  const isNative = options.isNative !== undefined ? options.isNative : isNativeRuntime();
  const statusBar = options.statusBar ?? StatusBar;
  const splashScreen = options.splashScreen ?? SplashScreen;
  const appPlugin = options.appPlugin ?? App;
  const gameCenter = options.gameCenter ?? createGameCenterBridge();

  let splashHidden = false;
  let disposed = false;
  let removeStateListener: (() => Promise<void>) | null = null;

  if (isNative) {
    swallow(statusBar.setOverlaysWebView({ overlay: true }));
    if (gameCenter.isAvailable()) {
      swallow(gameCenter.authenticate());
    }
    swallow(
      appPlugin
        .addListener('appStateChange', ({ isActive }) => {
          if (disposed) return;
          if (isActive) options.onForeground?.();
          else options.onBackground?.();
        })
        .then((handle) => {
          if (disposed) {
            swallow(handle.remove());
            return;
          }
          removeStateListener = () => handle.remove();
        }),
    );
  }

  return {
    isNative,
    gameCenter,
    syncThemeMode(mode: ThemeMode, backgroundHex?: string): void {
      if (!isNative) return;
      const style = mode === 'light' ? Style.Light : Style.Dark;
      swallow(statusBar.setStyle({ style }));
      if (backgroundHex && typeof statusBar.setBackgroundColor === 'function') {
        swallow(statusBar.setBackgroundColor({ color: backgroundHex }));
      }
    },
    markReady(): void {
      if (!isNative || splashHidden) return;
      splashHidden = true;
      swallow(splashScreen.hide({ fadeOutDuration: SPLASH_FADE_MS }));
    },
    destroy(): void {
      disposed = true;
      if (removeStateListener) {
        const fn = removeStateListener;
        removeStateListener = null;
        swallow(fn());
      }
    },
  };
}
