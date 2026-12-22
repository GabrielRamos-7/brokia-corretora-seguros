'use client';

// Relatórios (PRD, seções 8.16 e 9.16): catálogo do papel, prévia paginada (síncrona) e
// exportações (sempre em segundo plano). Chaves: ['reports', 'catalog'], ['reports', 'preview',
// tipo, params] e ['reports/exports', params].
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  ReportCatalogItem,
  ReportExportCreateBody,
  ReportExportCreated,
  ReportExportResponse,
  ReportPreviewResponse,
  ReportType,
} from '@brokia/shared';
import { api, type Paginated } from '@/lib/api-client';
import { RESOURCES } from '@/lib/query-client';

export const REPORTS_KEY = 'reports';

export function useReportCatalog() {
  return useQuery({
    queryKey: [REPORTS_KEY, 'catalog'],
    queryFn: ({ signal }) => api<ReportCatalogItem[]>('/reports/catalog', { signal }),
    staleTime: 5 * 60_000,
  });
}

export function useReportPreview(type: ReportType | null, params: Record<string, string | number>) {
  return useQuery({
    queryKey: [REPORTS_KEY, 'preview', type, params],
    queryFn: ({ signal }) =>
      api<ReportPreviewResponse>(`/reports/${type}`, { query: params, signal }),
    enabled: !!type,
    placeholderData: keepPreviousData,
  });
}

const IN_FLIGHT = new Set(['PENDING', 'PROCESSING']);

/** Lista de exportações; enquanto houver alguma na fila ou gerando, atualiza a cada 5 s. */
export function useReportExports(params: Record<string, string | number>) {
  return useQuery({
    queryKey: [RESOURCES.reportExports, params],
    queryFn: ({ signal }) =>
      api<Paginated<ReportExportResponse>>('/reports/exports', { query: params, signal }),
    placeholderData: keepPreviousData,
    refetchInterval: (query) =>
      query.state.data?.data.some((e) => IN_FLIGHT.has(e.status)) ? 5000 : false,
  });
}

export function useReportExport(id: string | null) {
  return useQuery({
    queryKey: [RESOURCES.reportExports, 'detail', id],
    queryFn: ({ signal }) => api<ReportExportResponse>(`/reports/exports/${id}`, { signal }),
    enabled: !!id,
    refetchInterval: (query) =>
      query.state.data && IN_FLIGHT.has(query.state.data.status) ? 5000 : false,
  });
}

export function useCreateReportExport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ReportExportCreateBody) =>
      api<ReportExportCreated>('/reports/exports', { method: 'POST', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [RESOURCES.reportExports] }),
  });
}

/** Caminho do download autenticado (o cookie da sessão vai junto). */
export function exportDownloadHref(id: string): string {
  return `/api/v1/reports/exports/${id}/download`;
}
