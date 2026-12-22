// Colunas das listas de propostas (tela /proposals e aba Propostas do cliente).
import type { ProposalListItem } from '@brokia/shared';
import type { Column } from '@/components/data/data-table';
import { ProposalStatusBadge } from '@/components/domain/status-badge';
import { formatMoney, formatTerm } from '@/lib/format';

export function proposalColumns({
  showClient,
}: {
  showClient: boolean;
}): Column<ProposalListItem>[] {
  return [
    {
      key: 'number',
      header: 'Proposta',
      sortField: 'number',
      cell: (p) => (
        <span className="flex flex-col">
          <span className="font-mono whitespace-nowrap">{p.number}</span>
          {showClient && (
            <span className="text-xs font-normal text-forest-600">{p.client.name}</span>
          )}
        </span>
      ),
    },
    {
      key: 'insurer',
      header: 'Seguradora · ramo',
      cell: (p) => (
        <span className="flex flex-col">
          <span className="text-forest-800">{p.insurer.name}</span>
          <span className="text-xs text-forest-600">{p.line.name}</span>
        </span>
      ),
    },
    {
      key: 'term',
      header: 'Vigência',
      sortField: 'startDate',
      hideBelow: 'lg',
      cell: (p) => (
        <span className="font-mono text-xs whitespace-nowrap">
          {formatTerm(p.startDate, p.endDate)}
        </span>
      ),
    },
    {
      key: 'total',
      header: 'Prêmio total',
      sortField: 'totalPremium',
      align: 'right',
      cell: (p) => (
        <span className="font-mono whitespace-nowrap text-forest-950">
          {formatMoney(p.totalPremium)}
        </span>
      ),
    },
    { key: 'status', header: 'Status', cell: (p) => <ProposalStatusBadge status={p.status} /> },
  ];
}
