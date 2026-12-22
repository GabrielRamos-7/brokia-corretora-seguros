'use client';

// Relatórios (PRD, seções 8.16 e 12.3): abas "Relatórios" (menu do papel, filtros, prévia e
// exportação) e "Minhas exportações". Aba, relatório e exportação em destaque ficam na URL
// (`?tab=exports&exportId=` é o link da notificação REPORT_READY).
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { reportTypeSchema, type ReportType } from '@brokia/shared';
import { NoAccess } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { TabPanel, Tabs } from '@/components/ui/tabs';
import { usePermissions } from '@/hooks/use-permissions';
import { useReportCatalog } from '@/hooks/use-reports';
import { errorMessage } from '@/lib/api-error';
import { ExportsTab } from './exports-tab';
import { ReportTab } from './report-tab';

type Tab = 'reports' | 'exports';

function useReportsUrl() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tab: Tab = searchParams.get('tab') === 'exports' ? 'exports' : 'reports';
  const parsedType = reportTypeSchema.safeParse(searchParams.get('type'));
  const type = parsedType.success ? parsedType.data : null;
  const exportId = searchParams.get('exportId');

  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  return {
    tab,
    type,
    exportId,
    setTab: (value: Tab) => update({ tab: value === 'reports' ? null : value, exportId: null }),
    setType: (value: ReportType) => update({ type: value }),
    dismissExport: () => update({ exportId: null }),
  };
}

export function ReportsScreen() {
  const { can, role } = usePermissions();
  const allowed = can('report', 'portfolio') || can('report', 'splits');
  const url = useReportsUrl();
  const catalog = useReportCatalog();

  if (!allowed) return <NoAccess />;

  const items = catalog.data ?? [];
  const type =
    url.type && items.some((item) => item.type === url.type) ? url.type : (items[0]?.type ?? null);

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Análise"
        title={
          <>
            Relatórios <span className="text-forest-800">da corretora.</span>
          </>
        }
        description="Escolha um relatório, ajuste os filtros e confira a prévia. A exportação em PDF ou CSV é gerada em segundo plano: você é avisado quando o arquivo fica pronto."
      />

      <Tabs
        idPrefix="reports"
        label="Relatórios"
        value={url.tab}
        onChange={url.setTab}
        items={[
          { value: 'reports', label: 'Relatórios' },
          { value: 'exports', label: 'Minhas exportações' },
        ]}
        className="mb-6"
      />

      <TabPanel idPrefix="reports" value={url.tab}>
        {url.tab === 'exports' ? (
          <ExportsTab
            focusId={url.exportId}
            onDismissFocus={url.dismissExport}
            showRequester={role === 'owner' || role === 'admin'}
            onNewReport={() => url.setTab('reports')}
          />
        ) : catalog.error ? (
          <div className="rounded-panel border border-forest-900/5 bg-white shadow-card">
            <EmptyState
              icon="lucide:triangle-alert"
              title="Não foi possível carregar os relatórios"
              description={errorMessage(catalog.error)}
              action={
                <Button
                  variant="secondary"
                  icon="lucide:refresh-cw"
                  onClick={() => catalog.refetch()}
                >
                  Tentar de novo
                </Button>
              }
            />
          </div>
        ) : !catalog.data ? (
          <div aria-busy="true" className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
            <Skeleton className="h-96 rounded-panel" />
            <Skeleton className="h-96 rounded-panel" />
          </div>
        ) : type ? (
          <ReportTab
            catalog={items}
            type={type}
            onTypeChange={url.setType}
            onShowExports={() => url.setTab('exports')}
          />
        ) : (
          <div className="rounded-panel border border-forest-900/5 bg-white shadow-card">
            <EmptyState
              icon="lucide:lock"
              title="Nenhum relatório disponível"
              description="O seu papel nesta corretora não tem relatórios liberados."
            />
          </div>
        )}
      </TabPanel>
    </div>
  );
}
