import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.tomobyte.blokbit',
  appName: 'BLOKBIT',
  webDir: 'dist',
  backgroundColor: '#070913',
  ios: {
    contentInset: 'never',
    scrollEnabled: false,
    backgroundColor: '#070913',
    preferredContentMode: 'mobile',
    limitsNavigationsToAppBoundDomains: false,
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: false,
      backgroundColor: '#070913',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: 'DARK',
      overlaysWebView: true,
      backgroundColor: '#070913',
    },
  },
};

export default config;
