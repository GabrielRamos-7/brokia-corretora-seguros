import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import prettier from 'eslint-config-prettier';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Caminho absoluto: o lint roda tanto em web/ quanto na raiz do monorepo.
    settings: { next: { rootDir: import.meta.dirname } },
  },
  prettier,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    // Design system (referência visual, não é código da aplicação):
    'design-system/**',
  ]),
]);

export default eslintConfig;
