import type { CapacitorConfig } from '@capacitor/cli';

// Nama dan id paket dari /replica-brand (replica/brand.md). appId tidak bisa diganti setelah terbit di Play.
const config: CapacitorConfig = {
  appId: 'com.kitargame.app',
  appName: 'KITAR',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    // webContentsDebuggingEnabled tidak diisi: Capacitor menyalakannya hanya di build debug (chrome://inspect).
  },
};

export default config;
