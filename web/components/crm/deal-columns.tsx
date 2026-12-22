// Colunas da grade de negociações (PRD, seção 9.14: `GET /crm/deals`). Ordenáveis só os campos de
// `DEAL_SORT_FIELDS`. Agente e produtor aparecem só a partir de 1536 px; o cartão do celular
// mostra todos.
import type { DealListItem } from '@brokia/shared';
import type { Column } from '@/components/data/data-table';
import { DealStatusBadge } from '@/components/domain/status-badge';
import { formatDateOnly, formatMoney, formatRelative } from '@/lib/format';
import { dealPartyName } from './deal-card';
import { StagePill } from './stage';

export const dealColumns: Column<DealListItem>[] = [
  {
    key: 'title',
    header: 'Negociação',
    sortField: 'title',
    cell: (d) => (
      <span className="flex min-w-0 flex-col">
        <span className="wrap-break-word">{d.title}</span>
        <span className="text-xs font-normal text-forest-600">
          {dealPartyName(d)}
          {!d.client && d.leadName && ' · lead'}
        </span>
      </span>
    ),
    hideOnCard: true,
  },
  {
    key: 'stage',
    header: 'Etapa',
    cell: (d) => <StagePill stage={d.stage} className="max-w-48" />,
  },
  {
    key: 'status',
    header: 'Status',
    cell: (d) => <DealStatusBadge status={d.status} />,
    hideBelow: 'xl',
  },
  {
    key: 'expectedPremium',
    header: 'Prêmio previsto',
    sortField: 'expectedPremium',
    align: 'right',
    cell: (d) => (
      <span className="font-mono whitespace-nowrap text-forest-950">
        {d.expectedPremium ? formatMoney(d.expectedPremium) : '—'}
      </span>
    ),
  },
  {
    key: 'expectedCloseDate',
    header: 'Fechamento',
    sortField: 'expectedCloseDate',
    cell: (d) => (
      <span className="font-mono whitespace-nowrap">
        {d.expectedCloseDate ? formatDateOnly(d.expectedCloseDate) : '—'}
      </span>
    ),
  },
  {
    key: 'owner',
    header: 'Responsável',
    cell: (d) => d.owner?.name ?? '—',
    hideBelow: 'lg',
  },
  {
    key: 'partners',
    header: 'Agente · produtor',
    cell: (d) => [d.agent?.name, d.producer?.name].filter(Boolean).join(' · ') || '—',
    hideBelow: '2xl',
  },
  {
    key: 'updatedAt',
    header: 'Atualizada',
    sortField: 'updatedAt',
    cell: (d) => <span className="whitespace-nowrap">{formatRelative(d.updatedAt)}</span>,
    hideBelow: 'xl',
  },
];
