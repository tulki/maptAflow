/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';

// GitHub Pages serves the app from https://<user>.github.io/maptAflow/
const PAGES_BASE = '/maptAflow/';

export default defineConfig(({ command }) => ({
  base: command === 'build' ? PAGES_BASE : '/',
  plugins: [solid()],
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
