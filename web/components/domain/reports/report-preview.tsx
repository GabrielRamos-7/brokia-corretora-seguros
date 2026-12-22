'use client';

// Prévia de um relatório (PRD, seção 8.16): totais do filtro inteiro (stat pills sobre
// forest-950), quebras (por mês, seguradora, produtor...) e as linhas paginadas pela API.
// Nenhuma soma é feita aqui.
import type {
  ReportBreakdown,
  ReportColumn,
  ReportPreviewResponse,
  ReportRow,
  ReportSummaryItem,
} from '@brokia/shared';
import { DataTable, type Column } from '@/components/data/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/cn';
import { isNumericKind, ReportCell } from './report-cell';

type Row = ReportRow & { __rowId: string };

function toColumns(columns: ReportColumn[]): Column<Row>[] {
  return columns.map((column, index) => ({
    key: column.key,
    header: column.label,
    align: isNumericKind(column.kind) ? 'right' : 'left',
    className: column.kind === 'text' ? 'max-w-72 truncate' : 'whitespace-nowrap',
    // Tabelas largas: as colunas do fim somem em telas médias (continuam no cartão do celular).
    hideBelow: index >= 7 ? '2xl' : index >= 5 ? 'xl' : undefined,
    cell: (row) => <ReportCell value={row[column.key]} kind={column.kind} labels={column.labels} />,
  }));
}

export function ReportSummary({ items }: { items: ReportSummaryItem[] }) {
  if (items.length === 0) return null;
  return (
    <section
      aria-label="Totais do relatório"
      className="relative overflow-hidden rounded-panel bg-forest-950 p-5 md:p-6"
    >
      <div aria-hidden className="bg-grid-dark pointer-events-none absolute inset-0 opacity-60" />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 right-10 size-64 rounded-full bg-emerald-500/15 blur-[90px]"
      />
      <p className="relative mb-4 text-[10px] font-semibold tracking-widest text-emerald-400 uppercase">
        Totais do filtro
      </p>
      <dl
        className={cn(
          'relative grid grid-cols-2 gap-3',
          items.length >= 5
            ? 'lg:grid-cols-5'
            : items.length === 3
              ? 'lg:grid-cols-3'
              : 'lg:grid-cols-4',
        )}
      >
        {items.map((item) => (
          <div
            key={item.key}
            className="group/pill flex min-w-0 flex-col gap-1 rounded-lg border border-white/10 bg-forest-950/90 px-4 py-3 shadow-lg backdrop-blur-md transition-all duration-500 hover:scale-[1.02]"
          >
            <dt className="truncate text-xs font-medium text-emerald-200/80">{item.label}</dt>
            <dd className="text-lg tracking-wider text-white">
              <ReportCell value={item.value} kind={item.kind} dark />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function BreakdownCard({ breakdown }: { breakdown: ReportBreakdown }) {
  return (
    <section className="flex min-w-0 flex-col rounded-panel border border-forest-900/5 bg-white shadow-card">
      <h3 className="px-5 pt-5 pb-3 font-display text-lg font-normal tracking-tight text-forest-950">
        {breakdown.label}
      </h3>
      {breakdown.rows.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-forest-600">Sem dados.</p>
      ) : (
        <div className="max-h-80 overflow-auto px-2 pb-3">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-white">
              <tr className="border-b border-forest-900/5">
                {breakdown.columns.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    className={cn(
                      'px-3 py-2.5 text-[10px] font-semibold tracking-widest whitespace-nowrap text-forest-600 uppercase',
                      isNumericKind(column.kind) && 'text-right',
                    )}
                  >
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-forest-900/5">
              {breakdown.rows.map((row, index) => (
                <tr key={index} className="transition-colors hover:bg-forest-50">
                  {breakdown.columns.map((column, i) => (
                    <td
                      key={column.key}
                      className={cn(
                        'px-3 py-2.5 text-forest-700',
                        i === 0 && 'font-medium text-forest-950',
                        isNumericKind(column.kind) && 'text-right',
                      )}
                    >
                      <ReportCell
                        value={row[column.key]}
                        kind={column.kind}
                        labels={column.labels}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function ReportBreakdowns({ breakdowns }: { breakdowns: ReportBreakdown[] }) {
  if (breakdowns.length === 0) return null;
  return (
    <div
      className={cn(
        'grid gap-6',
        breakdowns.length > 1 && 'lg:grid-cols-2',
        breakdowns.length > 2 && '2xl:grid-cols-3',
      )}
    >
      {breakdowns.map((breakdown) => (
        <BreakdownCard key={breakdown.key} breakdown={breakdown} />
      ))}
    </div>
  );
}

export function ReportRowsTable({
  preview,
  loading,
  error,
  onRetry,
  onPageChange,
}: {
  preview: ReportPreviewResponse | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  onPageChange: (page: number) => void;
}) {
  const page = preview
    ? {
        data: preview.data.map((row, index) => ({
          ...row,
          __rowId: `${preview.meta.page}-${index}`,
        })),
        meta: preview.meta,
      }
    : undefined;

  return (
    <DataTable<Row>
      label="Linhas do relatório"
      columns={preview ? toColumns(preview.columns) : []}
      page={page}
      loading={loading}
      error={error}
      onRetry={onRetry}
      getRowId={(row) => row.__rowId}
      onPageChange={onPageChange}
      empty={
        <EmptyState
          icon="lucide:search"
          title="Nenhuma linha para estes filtros"
          description="Ajuste os filtros ou limpe-os para ampliar o relatório."
        />
      }
    />
  );
}
