// Colunas das listas de apólices (tela /policies e aba Apólices do cliente).
import type { PolicyListItem } from '@brokia/shared';
import type { Column } from '@/components/data/data-table';
import { PolicyStatusBadge } from '@/components/domain/status-badge';
import { formatMoney, formatTerm } from '@/lib/format';

export function policyColumns({
  showClient,
  today,
}: {
  showClient: boolean;
  /** Hoje (`AAAA-MM-DD`, São Paulo), para mostrar "A iniciar". */
  today: string;
}): Column<PolicyListItem>[] {
  return [
    {
      key: 'policyNumber',
      header: 'Apólice',
      sortField: 'policyNumber',
      cell: (p) => (
        <span className="flex flex-col">
          <span className="font-mono whitespace-nowrap">{p.policyNumber}</span>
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
      sortField: 'endDate',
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
    {
      key: 'status',
      header: 'Status',
      cell: (p) => <PolicyStatusBadge status={p.status} startDate={p.startDate} today={today} />,
    },
  ];
}
