// Chamadas à API no SSR (PRD, seção 12.1): URL interna (API_INTERNAL_URL), repassando o cookie da
// requisição do navegador. Nunca acessa banco ou Redis; só a API REST.
import 'server-only';
import { cookies } from 'next/headers';
import { env } from '@/config/env';
import { ApiError, toApiError } from './api-error';

export async function serverApi<T>(path: string): Promise<T> {
  const cookieHeader = (await cookies())
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join('; ');
  const url = `${env.API_INTERNAL_URL}${path.startsWith('/api/') ? path : `/api/v1${path}`}`;
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { cookie: cookieHeader, accept: 'application/json' },
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'API indisponível.');
  }
  if (!response.ok) throw await toApiError(response);
  return (await response.json()) as T;
}
