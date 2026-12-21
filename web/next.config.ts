import path from 'node:path';
import type { NextConfig } from 'next';
import { readEnv } from './config/env.schema';

const env = readEnv();
const isDev = env.NODE_ENV === 'development';

// CSP da seção 13.3 do PRD. Em desenvolvimento o React precisa de `eval` (pilhas de chamada) e o
// HMR usa WebSocket; as duas liberações NUNCA vão para produção.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${isDev ? ' ws: wss:' : ''}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
];

const nextConfig: NextConfig = {
  output: 'standalone',
  // Raiz do monorepo: o standalone precisa rastrear @brokia/shared e o node_modules do pnpm.
  outputFileTracingRoot: path.join(import.meta.dirname, '..'),
  transpilePackages: ['@brokia/shared'],
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    root: path.join(import.meta.dirname, '..'),
    // @brokia/shared sempre pelo build (dist), também no `next dev`: o código-fonte usa
    // especificadores NodeNext ('./x.js') que o Turbopack não mapeia para '.ts' ao seguir a
    // condição `development` do package.json. O `pnpm dev` do web compila o pacote antes.
    resolveAlias: { '@brokia/shared': './../packages/shared/dist/index.js' },
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  // Só em desenvolvimento: em produção o Traefik roteia /api/* direto para a API (seção 12.1).
  async rewrites() {
    if (!isDev) return [];
    return [{ source: '/api/:path*', destination: `${env.API_INTERNAL_URL}/api/:path*` }];
  },
};

export default nextConfig;
