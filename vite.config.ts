/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import solid from 'vite-plugin-solid';

// GitHub Pages serves the app from https://<user>.github.io/maptAflow/
const PAGES_BASE = '/maptAflow/';

export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? PAGES_BASE : '/',
  plugins: [
    solid(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'maptA',
        short_name: 'maptA',
        description: 'Цели деревьями и дни, потраченные на них. Данные — у вас.',
        lang: 'ru',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        background_color: '#f5f6f3',
        theme_color: '#0e5e52',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Everything the app needs works offline after the first load (TZ §9).
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: 'index.html',
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/core/**/*.ts', 'src/format/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/**/test-utils.ts', 'src/core/model.ts'],
      reporter: ['text-summary', 'text'],
      // TZ §9: core and format are covered for at least 90% of lines.
      thresholds: { lines: 90, statements: 90, functions: 90, branches: 85 },
    },
  },
}));
