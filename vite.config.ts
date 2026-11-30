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
  },
}));
