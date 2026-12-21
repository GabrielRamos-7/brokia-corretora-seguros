// @ts-check
// Configuração da raiz: api/, packages/ e docs/.
// No ESLint 10 cada arquivo usa o eslint.config.mjs mais próximo, então web/ é coberto por
// web/eslint.config.mjs (eslint-config-next + prettier), mesmo quando `pnpm lint` roda na raiz.
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores([
    '**/node_modules/**',
    '**/dist/**',
    '**/.next/**',
    '**/generated/**',
    'docs/.vitepress/cache/**',
    'docs/.vitepress/dist/**',
    '.storage/**',
  ]),
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{js,mjs,cjs,ts,mts,cts}'],
    languageOptions: { globals: { ...globals.node } },
  },
  prettier,
]);
