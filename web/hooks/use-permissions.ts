'use client';

// Permissões do papel na corretora ativa, só para ESCONDER botões e itens de menu (PRD, seção
// 12.1). A decisão final é sempre da API.
import { useMemo } from 'react';
import type { Action, Resource, TenantRole } from '@brokia/shared';
import { useMe } from './use-me';

export interface Permissions {
  role: TenantRole | null;
  can: <R extends Resource>(resource: R, action: Action<R>) => boolean;
}

export function usePermissions(): Permissions {
  const { data } = useMe();
  return useMemo(() => {
    const map = (data?.permissions ?? {}) as Record<string, readonly string[] | undefined>;
    return {
      role: data?.role ?? null,
      can: (resource, action) => map[resource]?.includes(action as string) ?? false,
    };
  }, [data]);
}
