/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import pkg from './package.json' with { type: 'json' };

// Backend address for the dev/preview proxy (FF_API_PORT lets several servers run side by side).
const API = `http://127.0.0.1:${process.env.FF_API_PORT ?? '8000'}`;

export default defineConfig({
  plugins: [react()],
  // Single source of the application version shown in the UI.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  server: {
    port: Number(process.env.FF_UI_PORT ?? 5173),
    proxy: { '/api': API }
  },
  preview: {
    port: 4173,
    proxy: { '/api': API }
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}']
  }
});
