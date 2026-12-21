'use client';

// Cliente do Better Auth no navegador (PRD, seções 9.1 e 12.3). Endpoints relativos em /api/auth;
// só os da allowlist da API respondem (login, sessão, senha, verificação, corretora ativa).
import { createAuthClient } from 'better-auth/react';
import { adminClient, organizationClient } from 'better-auth/client/plugins';

export const authClient = createAuthClient({
  // No navegador a origem é a própria página; o cliente nunca é chamado no SSR.
  baseURL: typeof window === 'undefined' ? 'http://localhost' : window.location.origin,
  basePath: '/api/auth',
  // O login devolve `{ redirect: true, url: callbackURL }` e o cliente navegaria sozinho para lá.
  // Aqui o callbackURL só serve ao link de verificação reenviado (D-74); quem decide o destino
  // depois do login é o formulário (`?next=`).
  disableDefaultFetchPlugins: true,
  // Permissões vêm de GET /api/v1/me; o cliente não precisa da matriz de papéis.
  plugins: [organizationClient(), adminClient()],
});

/** Destino do link de verificação de e-mail (D-74): a página mostra o resultado. */
export const VERIFY_EMAIL_CALLBACK = '/verify-email?status=success';
