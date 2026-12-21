'use client';

// Estado das listas na query string (PRD, seção 12.5: "FilterBar — busca + filtros sincronizados
// com a query string"): busca, filtros, página e ordenação sobrevivem ao recarregar, ao voltar do
// detalhe e podem ser compartilhados por link. Exige <Suspense> acima (useSearchParams).
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useMemo } from 'react';

export interface ListParamsConfig<F extends string> {
  /** Nomes dos filtros aceitos na URL (além de q, page e sort). */
  filters: readonly F[];
  /** Ordenação padrão (`campo:direcao`), omitida da URL quando igual. */
  defaultSort?: string;
  pageSize?: number;
}

export interface ListParams<F extends string> {
  q: string;
  page: number;
  sort: string | undefined;
  filters: Record<F, string>;
  /** Parâmetros prontos para a API (sem vazios). */
  query: Record<string, string | number>;
  setSearch: (q: string) => void;
  setFilter: (name: F, value: string) => void;
  setPage: (page: number) => void;
  setSort: (sort: string) => void;
  clear: () => void;
  /** Há busca ou filtro ativo? */
  hasActiveFilters: boolean;
}

export function useListParams<F extends string>({
  filters: filterNames,
  defaultSort,
  pageSize = 20,
}: ListParamsConfig<F>): ListParams<F> {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const q = searchParams.get('q') ?? '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const sort = searchParams.get('sort') ?? defaultSort;
  const filtersKey = filterNames.map((name) => searchParams.get(name) ?? '').join('|');

  const filters = useMemo(() => {
    const values = filtersKey.split('|');
    return Object.fromEntries(filterNames.map((name, i) => [name, values[i] ?? ''])) as Record<
      F,
      string
    >;
    // filterNames é constante por tela; a string evita recriar o objeto a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtersKey]);

  const update = useCallback(
    (changes: Record<string, string | null>, resetPage = true) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(changes)) {
        if (value === null || value === '') next.delete(key);
        else next.set(key, value);
      }
      if (resetPage) next.delete('page');
      if (next.get('sort') === defaultSort) next.delete('sort');
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [defaultSort, pathname, router, searchParams],
  );

  const query = useMemo(() => {
    const out: Record<string, string | number> = { page, pageSize };
    if (q.trim()) out.q = q.trim();
    if (sort) out.sort = sort;
    for (const [key, value] of Object.entries(filters) as [F, string][]) {
      if (value) out[key] = value;
    }
    return out;
  }, [filters, page, pageSize, q, sort]);

  return {
    q,
    page,
    sort,
    filters,
    query,
    setSearch: (value) => update({ q: value }),
    setFilter: (name, value) => update({ [name]: value }),
    setPage: (value) => update({ page: value > 1 ? String(value) : null }, false),
    setSort: (value) => update({ sort: value }),
    clear: () =>
      update(Object.fromEntries([['q', null], ...filterNames.map((name) => [name, null])])),
    hasActiveFilters: !!q || Object.values(filters).some(Boolean),
  };
}
