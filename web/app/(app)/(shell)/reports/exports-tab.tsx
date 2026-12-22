'use client';

// Aba "Minhas exportações" (PRD, seção 8.16): pedidos com status, linhas, tamanho e validade, e
// o download autenticado dos prontos. Atualiza sozinha enquanto algum está na fila ou gerando e
// também quando chega REPORT_READY/REPORT_FAILED pelo SSE. A notificação traz `exportId`, que
// ganha um destaque no topo com o botão de baixar.
import {
  EXPORT_STATUS_LABELS,
  REPORT_TYPE_LABELS,
  type ReportExportResponse,
} from '@brokia/shared';
import { useState } from 'react';
import { DataTable, type Column } from '@/components/data/data-table';
import { StatusBadge } from '@/components/domain/status-badge';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { exportDownloadHref, useReportExport, useReportExports } from '@/hooks/use-reports';
import { cn } from '@/lib/cn';
import { formatDateTime, formatFileSize, formatInt, formatRelative } from '@/lib/format';

/** Pronto e dentro da validade (a API ainda decide: expirado responde 410). */
function canDownload(item: ReportExportResponse, now: number): boolean {
  return (
    item.status === 'COMPLETED' && (!item.expiresAt || new Date(item.expiresAt).getTime() > now)
  );
}

function DownloadLink({ item, compact }: { item: ReportExportResponse; compact?: boolean }) {
  return (
    <a
      href={exportDownloadHref(item.id)}
      download={item.fileName ?? undefined}
      aria-label={`Baixar ${item.fileName ?? 'arquivo'}`}
      className={
        compact
          ? 'inline-flex size-9 items-center justify-center rounded-xl text-emerald-700 transition-colors hover:bg-emerald-50 hover:text-emerald-800'
          : buttonClasses('primary', 'md')
      }
    >
      <Icon name="lucide:download" size={18} />
      {!compact && 'Baixar'}
    </a>
  );
}

function columns(showRequester: boolean): Column<ReportExportResponse>[] {
  const cols: Column<ReportExportResponse>[] = [
    {
      key: 'report',
      header: 'Relatório',
      cell: (e) => (
        <span className="flex flex-col gap-1">
          <span className="flex items-center gap-2">
            {REPORT_TYPE_LABELS[e.type]}
            <span className="rounded-md bg-emerald-100/50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
              {e.format}
            </span>
          </span>
          {e.status === 'FAILED' && e.error && (
            <span className="text-xs font-normal text-danger-700">{e.error}</span>
          )}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (e) => <StatusBadge status={e.status}>{EXPORT_STATUS_LABELS[e.status]}</StatusBadge>,
    },
    {
      key: 'createdAt',
      header: 'Pedido em',
      cell: (e) => (
        <span className="font-mono whitespace-nowrap">{formatDateTime(e.createdAt)}</span>
      ),
    },
    {
      key: 'rows',
      header: 'Linhas',
      align: 'right',
      hideBelow: 'lg',
      cell: (e) => (
        <span className="font-mono">{e.rowCount === null ? '—' : formatInt(e.rowCount)}</span>
      ),
    },
    {
      key: 'size',
      header: 'Tamanho',
      align: 'right',
      hideBelow: 'xl',
      cell: (e) => (
        <span className="font-mono whitespace-nowrap">
          {e.sizeBytes === null ? '—' : formatFileSize(e.sizeBytes)}
        </span>
      ),
    },
    {
      key: 'expiresAt',
      header: 'Disponível até',
      hideBelow: 'lg',
      cell: (e) =>
        e.expiresAt ? (
          <span className="font-mono whitespace-nowrap">{formatDateTime(e.expiresAt)}</span>
        ) : (
          '—'
        ),
    },
  ];
  if (showRequester) {
    cols.splice(3, 0, {
      key: 'requestedBy',
      header: 'Pedido por',
      hideBelow: 'xl',
      cell: (e) => e.requestedBy?.name ?? '—',
    });
  }
  return cols;
}

function FocusedExport({ id, onDismiss }: { id: string; onDismiss: () => void }) {
  const query = useReportExport(id);
  const item = query.data;
  if (!item) return null;
  const ready = canDownload(item, query.dataUpdatedAt);
  const failed = item.status === 'FAILED';
  return (
    <section
      aria-live="polite"
      className={cn(
        'relative mb-6 flex flex-col gap-4 overflow-hidden rounded-panel border p-5 md:flex-row md:items-center md:justify-between md:p-6',
        failed
          ? 'border-danger-200 bg-danger-50'
          : ready
            ? 'border-emerald-500/20 bg-emerald-50/70'
            : 'border-forest-900/5 bg-white shadow-card',
      )}
    >
      <div className="flex min-w-0 items-start gap-4">
        <span
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-xl bg-white',
            failed ? 'text-danger-700' : 'text-emerald-700',
          )}
        >
          <Icon
            name={
              failed ? 'lucide:circle-alert' : ready ? 'lucide:file-check' : 'lucide:loader-circle'
            }
            size={22}
            className={cn(!failed && !ready && 'animate-spin')}
          />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <p className="font-display text-lg font-light tracking-tight text-forest-950">
            {REPORT_TYPE_LABELS[item.type]} em {item.format}
            {' · '}
            {failed
              ? 'não foi gerado'
              : ready
                ? 'pronto para baixar'
                : item.status === 'EXPIRED'
                  ? 'expirado'
                  : 'sendo gerado'}
          </p>
          <p className="text-sm text-forest-700">
            {failed
              ? (item.error ?? 'Tente pedir de novo.')
              : ready
                ? `${item.fileName ?? ''}${item.sizeBytes ? ` · ${formatFileSize(item.sizeBytes)}` : ''}`
                : item.status === 'EXPIRED'
                  ? 'O arquivo passou da validade. Peça a exportação de novo.'
                  : `Pedido ${formatRelative(item.createdAt)}. Avisaremos quando ficar pronto.`}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {ready && <DownloadLink item={item} />}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Fechar destaque"
          className="flex size-10 items-center justify-center rounded-xl text-forest-600 transition-colors hover:bg-white hover:text-forest-950"
        >
          <Icon name="lucide:x" size={18} />
        </button>
      </div>
    </section>
  );
}

export function ExportsTab({
  focusId,
  onDismissFocus,
  showRequester,
  onNewReport,
}: {
  focusId: string | null;
  onDismissFocus: () => void;
  showRequester: boolean;
  onNewReport: () => void;
}) {
  const [page, setPage] = useState(1);
  const list = useReportExports({ page, pageSize: 20 });
  // Momento da última resposta: decide se o "Baixar" ainda vale sem ler o relógio no render.
  const now = list.dataUpdatedAt;

  return (
    <>
      {focusId && <FocusedExport key={focusId} id={focusId} onDismiss={onDismissFocus} />}
      <DataTable
        label="Minhas exportações"
        columns={columns(showRequester)}
        page={list.data}
        loading={list.isFetching}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(e) => e.id}
        rowActions={(e) => (canDownload(e, now) ? <DownloadLink item={e} compact /> : null)}
        onPageChange={setPage}
        empty={
          <EmptyState
            icon="lucide:file-down"
            title="Nenhuma exportação ainda"
            description="Escolha um relatório, ajuste os filtros e exporte em PDF ou CSV. O arquivo é gerado em segundo plano e fica disponível aqui."
            action={
              <button type="button" onClick={onNewReport} className={buttonClasses('dark', 'md')}>
                <Icon name="lucide:chart-bar" size={18} />
                Ver relatórios
              </button>
            }
          />
        }
      />
    </>
  );
}
