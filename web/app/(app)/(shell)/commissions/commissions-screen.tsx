'use client';

// Gestão financeira da corretora (PRD, seções 8.12, 9.13 e 12.3): abas Comissões (totais, filtros,
// liquidar) e Repasses (totais, seleção, pagar e pagar em lote). Só owner, admin e manager; agente
// e produtor usam /my-splits. A aba fica na query string (`?tab=splits`).
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { NoAccess } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { TabPanel, Tabs } from '@/components/ui/tabs';
import { usePermissions } from '@/hooks/use-permissions';
import { CommissionsTab } from './commissions-tab';
import { SplitsTab } from './splits-tab';

type Tab = 'commissions' | 'splits';
const TAB_ID = 'finance';

export function CommissionsScreen() {
  const { can } = usePermissions();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tab: Tab = searchParams.get('tab') === 'splits' ? 'splits' : 'commissions';

  if (!can('commission', 'read')) return <NoAccess />;

  // Trocar de aba limpa os filtros da outra (cada aba tem os seus).
  const setTab = (next: Tab) =>
    router.replace(next === 'commissions' ? pathname : `${pathname}?tab=${next}`, {
      scroll: false,
    });

  return (
    <div className="animate-rise">
      <PageHeader
        eyebrow="Financeiro"
        title={
          <>
            Comissões <span className="text-forest-800">e repasses</span>
          </>
        }
        description="A comissão nasce quando a parcela é paga. Liquide o que a seguradora pagou para liberar os repasses de agentes e produtores."
      />

      <Tabs<Tab>
        idPrefix={TAB_ID}
        label="Comissões e repasses"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'commissions', label: 'Comissões' },
          { value: 'splits', label: 'Repasses' },
        ]}
        className="mb-6"
      />

      <TabPanel idPrefix={TAB_ID} value={tab}>
        {tab === 'commissions' ? (
          <CommissionsTab canSettle={can('commission', 'settle')} />
        ) : (
          <SplitsTab canPay={can('commissionSplit', 'mark-paid')} />
        )}
      </TabPanel>
    </div>
  );
}
