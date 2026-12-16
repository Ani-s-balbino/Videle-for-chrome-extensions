import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  publicDir: false,
  build: {
    outDir: resolve(import.meta.dirname, 'dist'),
    emptyOutDir: false,
    target: 'chrome120',
    lib: {
      entry: resolve(import.meta.dirname, 'src/content/video-bridge.ts'),
      formats: ['iife'],
      name: 'VideleBridge',
      fileName: () => 'video-bridge.js',
    },
  },
});
