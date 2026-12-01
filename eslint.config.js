// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import solid from 'eslint-plugin-solid/configs/typescript';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

// Layers depend only downwards (see CLAUDE.md). core and format are pure:
// no browser APIs, no Solid, Pixi or Dexie.
const pureLayerImports = {
  patterns: [
    { group: ['solid-js', 'solid-js/*'], message: 'core/format must not depend on Solid.' },
    { group: ['pixi.js', 'pixi.js/*'], message: 'core/format must not depend on Pixi.' },
    { group: ['dexie', 'dexie/*'], message: 'core/format must not depend on Dexie.' },
    { group: ['**/app/**', '**/ui/**', '**/storage/**'], message: 'Dependencies only point down.' },
  ],
};

export default tseslint.config(
  { ignores: ['dist/', 'coverage/', 'node_modules/', 'docs/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      // Contract stubs and callbacks often ignore some parameters.
      '@typescript-eslint/no-unused-vars': ['error', { args: 'none', ignoreRestSiblings: true }],
    },
  },
  {
    files: ['src/ui/**/*.{ts,tsx}'],
    ...solid,
  },
  {
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...pureLayerImports.patterns,
            { group: ['**/format/**'], message: 'core is the bottom layer.' },
          ],
        },
      ],
    },
  },
  {
    files: ['src/format/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', pureLayerImports] },
  },
  {
    files: ['src/storage/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/app/**', '**/ui/**', 'solid-js', 'pixi.js'],
              message: 'Dependencies only point down.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/app/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['**/ui/**'], message: 'Dependencies only point down.' }] },
      ],
    },
  },
  {
    files: ['*.config.{js,ts}'],
    languageOptions: { globals: { ...globals.node } },
  },
  prettier,
);
