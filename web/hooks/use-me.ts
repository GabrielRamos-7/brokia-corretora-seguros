'use client';

// Usuário autenticado, corretora ativa, papel e permissões (GET /api/v1/me, seção 9.3).
// O shell semeia o cache com a resposta do SSR; as demais telas só leem.
import { useQuery } from '@tanstack/react-query';
import type { MeResponse } from '@brokia/shared';
import { api } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-client';

export function fetchMe() {
  return api<MeResponse>('/me');
}

export function useMe(initialData?: MeResponse) {
  return useQuery({ queryKey: queryKeys.me, queryFn: fetchMe, initialData });
}

/** Versão para telas dentro do shell, onde `me` já está garantido no cache. */
export function useMeData(): MeResponse {
  const { data } = useMe();
  if (!data) throw new Error('useMeData usado fora do AppShell.');
  return data;
}
