import type { CapacitorConfig } from '@capacitor/cli';

// appId dan appName masih sementara: diganti setelah /replica-brand.
const config: CapacitorConfig = {
  appId: 'com.example.tembaktembak',
  appName: 'Tembak Tembak',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    // WebView debug hanya di build debug (chrome://inspect)
    webContentsDebuggingEnabled: true,
  },
};

export default config;
