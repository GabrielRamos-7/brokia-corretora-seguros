'use client';

// Opções de seguradoras e ramos para os filtros das listas (propostas, apólices). Inclui os
// inativos: registros antigos continuam filtráveis. Até 100 por consulta (limite da API).
import { useQuery } from '@tanstack/react-query';
import type { InsurerResponse, LineResponse } from '@brokia/shared';
import type { SelectOption } from '@/components/ui/select';
import { api, type Paginated } from '@/lib/api-client';
import { RESOURCES } from '@/lib/query-client';

const FILTER_QUERY = { pageSize: 100, sort: 'name:asc' };

export function useInsurerOptions(): SelectOption[] {
  const { data } = useQuery({
    queryKey: [RESOURCES.insurers, 'filter-options'],
    queryFn: ({ signal }) =>
      api<Paginated<InsurerResponse>>('/insurers', { query: FILTER_QUERY, signal }),
    staleTime: 5 * 60_000,
  });
  return (data?.data ?? []).map((i) => ({ value: i.id, label: i.name }));
}

export function useLineOptions(): SelectOption[] {
  const { data } = useQuery({
    queryKey: [RESOURCES.lines, 'filter-options'],
    queryFn: ({ signal }) =>
      api<Paginated<LineResponse>>('/lines', { query: FILTER_QUERY, signal }),
    staleTime: 5 * 60_000,
  });
  return (data?.data ?? []).map((l) => ({ value: l.id, label: l.name }));
}
