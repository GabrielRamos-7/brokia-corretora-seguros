'use client';

// Aba Relatórios (PRD, jornada J10): menu com os relatórios do papel (catálogo da API), filtros,
// prévia paginada com totais e a exportação PDF/CSV, que é sempre gerada em segundo plano: o
// pedido volta na hora com um aviso e a pessoa continua usando a tela.
import { useState } from 'react';
import {
  REPORT_MAX_ROWS,
  type ReportCatalogItem,
  type ReportFormat,
  type ReportType,
} from '@brokia/shared';
import {
  ReportFilters,
  type ReportFilterLabels,
  type ReportFilterValues,
} from '@/components/domain/reports/report-filters';
import {
  ReportBreakdowns,
  ReportRowsTable,
  ReportSummary,
} from '@/components/domain/reports/report-preview';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import type { IconName } from '@/components/ui/icons';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { useCreateReportExport, useReportPreview } from '@/hooks/use-reports';
import { errorMessage } from '@/lib/api-error';
import { cn } from '@/lib/cn';
import { formatDateOnly, formatInt } from '@/lib/format';

const TYPE_ICONS: Record<ReportType, IconName> = {
  PORTFOLIO: 'lucide:shield-check',
  PRODUCTION: 'solar:graph-new-linear',
  RENEWALS: 'lucide:repeat',
  CLAIMS: 'lucide:siren',
  COMMISSIONS: 'lucide:wallet',
  SPLITS: 'solar:wallet-money-linear',
};

const PAGE_SIZE = 20;

interface FilterState {
  values: ReportFilterValues;
  labels: ReportFilterLabels;
  page: number;
}

const EMPTY_STATE: FilterState = { values: {}, labels: {}, page: 1 };

function ReportMenu({
  catalog,
  value,
  onChange,
}: {
  catalog: ReportCatalogItem[];
  value: ReportType;
  onChange: (type: ReportType) => void;
}) {
  return (
    <>
      {/* Celular e tablet: seletor nativo */}
      <div className="lg:hidden">
        <Select
          aria-label="Relatório"
          value={value}
          onChange={(event) => onChange(event.target.value as ReportType)}
          options={catalog.map((item) => ({ value: item.type, label: item.label }))}
        />
      </div>
      {/* Desktop: menu lateral */}
      <nav aria-label="Relatórios disponíveis" className="hidden lg:block">
        <ul className="flex flex-col gap-2">
          {catalog.map((item) => {
            const selected = item.type === value;
            return (
              <li key={item.type}>
                <button
                  type="button"
                  aria-current={selected ? 'page' : undefined}
                  onClick={() => onChange(item.type)}
                  className={cn(
                    'group flex w-full items-start gap-3 rounded-tile border p-4 text-left transition-all duration-300',
                    selected
                      ? 'border-forest-950 bg-forest-950 text-white shadow-lg shadow-forest-950/10'
                      : 'border-forest-900/5 bg-white hover:-translate-y-0.5 hover:border-emerald-500/20 hover:shadow-md hover:shadow-forest-900/5',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-xl transition-colors',
                      selected
                        ? 'bg-white/10 text-emerald-400'
                        : 'bg-forest-50 text-forest-700 group-hover:text-emerald-700',
                    )}
                  >
                    <Icon name={TYPE_ICONS[item.type]} size={18} />
                  </span>
                  <span className="flex min-w-0 flex-col gap-1">
                    <span
                      className={cn(
                        'text-sm font-semibold',
                        selected ? 'text-white' : 'text-forest-950',
                      )}
                    >
                      {item.label}
                    </span>
                    <span
                      className={cn(
                        'text-xs leading-snug',
                        selected ? 'text-forest-300' : 'text-forest-600',
                      )}
                    >
                      {item.description}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

/** Datas efetivas aplicadas pelo servidor (padrões incluídos), em chips. */
function AppliedDates({
  report,
  effective,
}: {
  report: ReportCatalogItem;
  effective: Record<string, unknown> | undefined;
}) {
  if (!effective) return null;
  const dates = report.filters
    .filter((f) => f.kind === 'date' && typeof effective[f.key] === 'string')
    .map((f) => ({ key: f.key, label: f.label, value: formatDateOnly(String(effective[f.key])) }));
  if (dates.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-forest-600">
      <span>Aplicado:</span>
      {dates.map((d) => (
        <span
          key={d.key}
          className="rounded-md border border-forest-900/5 bg-forest-100 px-2 py-0.5 text-forest-800"
        >
          {d.label} <span className="font-mono">{d.value}</span>
        </span>
      ))}
    </div>
  );
}

export function ReportTab({
  catalog,
  type,
  onTypeChange,
  onShowExports,
}: {
  catalog: ReportCatalogItem[];
  type: ReportType;
  onTypeChange: (type: ReportType) => void;
  onShowExports: () => void;
}) {
  const report = catalog.find((item) => item.type === type) ?? catalog[0]!;
  // Filtros e página por relatório: trocar de relatório e voltar mantém o que estava.
  const [states, setStates] = useState<Partial<Record<ReportType, FilterState>>>({});
  const state = states[report.type] ?? EMPTY_STATE;
  const update = (patch: Partial<FilterState>) =>
    setStates((current) => ({
      ...current,
      [report.type]: { ...(current[report.type] ?? EMPTY_STATE), ...patch },
    }));

  const activeFilters = Object.fromEntries(
    Object.entries(state.values).filter(([, value]) => value),
  );
  const preview = useReportPreview(report.type, {
    ...activeFilters,
    page: state.page,
    pageSize: PAGE_SIZE,
  });
  const exportMutation = useCreateReportExport();
  const [pendingFormat, setPendingFormat] = useState<ReportFormat | null>(null);

  const total = preview.data?.meta.total;
  const pdfTooBig = total !== undefined && total > REPORT_MAX_ROWS.PDF;

  const requestExport = (format: ReportFormat) => {
    setPendingFormat(format);
    exportMutation.mutate(
      { type: report.type, format, filters: activeFilters },
      {
        onSuccess: () =>
          toast.info({
            title: `Gerando o relatório de ${report.label.toLowerCase()} em ${format}`,
            description:
              'Você será notificado quando ficar pronto. Pode continuar usando o sistema.',
            action: { label: 'Minhas exportações', href: '/reports?tab=exports' },
            duration: 7000,
          }),
        onError: (error) =>
          toast.error({
            title: 'Não foi possível pedir a exportação',
            description: errorMessage(error),
          }),
        onSettled: () => setPendingFormat(null),
      },
    );
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[19rem_minmax(0,1fr)]">
      <ReportMenu catalog={catalog} value={report.type} onChange={onTypeChange} />

      <div className="flex min-w-0 flex-col gap-6">
        <ReportFilters
          filters={report.filters}
          values={state.values}
          labels={state.labels}
          onChange={(key, value, option) =>
            update({
              values: { ...state.values, [key]: value },
              labels: option ? { ...state.labels, [key]: option } : state.labels,
              page: 1,
            })
          }
          onClear={() => update(EMPTY_STATE)}
        />

        <section
          aria-label="Exportar"
          className="flex flex-col gap-4 rounded-panel border border-forest-900/5 bg-white p-5 shadow-card md:flex-row md:items-center md:justify-between md:p-6"
        >
          <div className="flex min-w-0 flex-col gap-2">
            <h2 className="font-display text-xl font-light tracking-tight text-forest-950">
              {report.label}
              {total !== undefined && (
                <span className="ml-3 rounded-md bg-emerald-100/50 px-1.5 py-0.5 align-middle font-mono text-xs font-bold text-emerald-700">
                  {total === 1 ? '1 linha' : `${formatInt(total)} linhas`}
                </span>
              )}
            </h2>
            <AppliedDates report={report} effective={preview.data?.filters} />
            {pdfTooBig && (
              <p className="flex items-center gap-1.5 text-xs text-warning-800">
                <Icon name="lucide:info" size={14} />
                PDF vai até {formatInt(REPORT_MAX_ROWS.PDF)} linhas: use CSV ou filtre mais.
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="dark"
              icon="lucide:file-down"
              loading={pendingFormat === 'PDF'}
              disabled={exportMutation.isPending || pdfTooBig || !preview.data}
              onClick={() => requestExport('PDF')}
            >
              Exportar PDF
            </Button>
            <Button
              variant="secondary"
              icon="lucide:file-spreadsheet"
              loading={pendingFormat === 'CSV'}
              disabled={exportMutation.isPending || !preview.data}
              onClick={() => requestExport('CSV')}
            >
              Exportar CSV
            </Button>
            <Button variant="ghost" icon="lucide:history" onClick={onShowExports}>
              Minhas exportações
            </Button>
          </div>
        </section>

        {preview.data ? (
          <ReportSummary items={preview.data.totals.summary} />
        ) : !preview.error ? (
          <Skeleton className="h-36 rounded-panel" />
        ) : null}

        <ReportRowsTable
          preview={preview.data}
          loading={preview.isFetching}
          error={preview.error}
          onRetry={() => preview.refetch()}
          onPageChange={(page) => update({ page })}
        />

        {preview.data && <ReportBreakdowns breakdowns={preview.data.totals.breakdowns} />}
      </div>
    </div>
  );
}
