'use client';

// Consultas e mutações dos cadastros (PRD, seção 12.1): TanStack Query com chaves
// ['<recurso>', params] nas listas e ['<recurso>', 'detail', id] nos detalhes; toda mutação
// invalida o recurso inteiro (e os relacionados que mudam junto).
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
} from '@tanstack/react-query';
import { api, type ApiRequestOptions, type Paginated } from '@/lib/api-client';
import type { ResourceName } from '@/lib/query-client';

export type ListQuery = Record<string, string | number | boolean | null | undefined>;

export function resourceListKey(resource: ResourceName, params: ListQuery) {
  return [resource, params] as const;
}

export function resourceDetailKey(resource: ResourceName, id: string) {
  return [resource, 'detail', id] as const;
}

/** Lista paginada no servidor; mantém a página anterior na tela enquanto a próxima carrega. */
export function useResourceList<T>(
  resource: ResourceName,
  params: ListQuery,
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: resourceListKey(resource, params),
    queryFn: ({ signal }) => api<Paginated<T>>(`/${resource}`, { query: params, signal }),
    placeholderData: keepPreviousData,
    enabled: options.enabled ?? true,
  });
}

export function useResourceDetail<T>(
  resource: ResourceName,
  id: string | null | undefined,
  options: {
    enabled?: boolean;
    /** Ex.: a linha da lista, exibida enquanto o detalhe carrega. */ placeholder?: T;
  } = {},
) {
  return useQuery({
    queryKey: resourceDetailKey(resource, id ?? ''),
    queryFn: ({ signal }) => api<T>(`/${resource}/${id}`, { signal }),
    enabled: !!id && (options.enabled ?? true),
    // Com T genérico o TypeScript não resolve o NonFunctionGuard<T> do TanStack; o dado é um objeto.
    placeholderData: options.placeholder as never,
  });
}

interface ResourceMutationOptions<TData, TVars> extends Omit<
  UseMutationOptions<TData, Error, TVars>,
  'mutationFn'
> {
  /** Recursos invalidados no sucesso, além do principal. */
  alsoInvalidate?: ResourceName[];
}

/**
 * Mutação de um recurso: `request` monta a chamada a partir das variáveis. No sucesso invalida
 * o recurso (listas e detalhes) e os de `alsoInvalidate`.
 */
export function useResourceMutation<TData, TVars>(
  resource: ResourceName,
  request: (vars: TVars) => { path: string } & ApiRequestOptions,
  { alsoInvalidate = [], onSuccess, ...options }: ResourceMutationOptions<TData, TVars> = {},
) {
  const queryClient = useQueryClient();
  return useMutation<TData, Error, TVars>({
    ...options,
    mutationFn: (vars) => {
      const { path, ...rest } = request(vars);
      return api<TData>(path, rest);
    },
    onSuccess: async (data, vars, onMutateResult, context) => {
      await Promise.all(
        [resource, ...alsoInvalidate].map((name) =>
          queryClient.invalidateQueries({ queryKey: [name] }),
        ),
      );
      await onSuccess?.(data, vars, onMutateResult, context);
    },
  });
}
