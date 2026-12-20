import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { resolve } from 'node:path';

export default defineConfig({
  // BASE_PATH: subfolder hosting, mis. /<nama-repo>/ di GitHub Pages tanpa domain sendiri
  base: process.env.BASE_PATH || '/',
  plugins: [basicSsl()],
  server: { host: true },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: {
        // beranda situs hanya meneruskan ke /game/, tempat game berada
        root: resolve(import.meta.dirname, 'index.html'),
        main: resolve(import.meta.dirname, 'game/index.html'),
        design: resolve(import.meta.dirname, 'design.html'),
        tentang: resolve(import.meta.dirname, 'tentang/index.html'),
        privasi: resolve(import.meta.dirname, 'privasi/index.html'),
        ketentuan: resolve(import.meta.dirname, 'ketentuan/index.html'),
      },
    },
  },
});
