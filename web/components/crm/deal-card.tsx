// Card da negociação no quadro (PRD, seção 12.5): título, cliente ou lead, ramo e seguradora,
// prêmio previsto, previsão de fechamento (em atenção quando passou e a negociação segue aberta),
// tarefas abertas e o responsável. Só apresentação: o arraste fica em KanbanColumn.
import Link from 'next/link';
import type { DealCard as DealCardData } from '@brokia/shared';
import { cn } from '@/lib/cn';
import { formatDateOnly, formatMoney, initials } from '@/lib/format';
import { Icon } from '@/components/ui/icon';

export function dealPartyName(deal: Pick<DealCardData, 'client' | 'leadName'>): string {
  return deal.client?.name ?? deal.leadName ?? '';
}

export interface DealCardProps {
  deal: DealCardData;
  /** `AAAA-MM-DD` de hoje (São Paulo), para destacar previsões vencidas. */
  today: string;
  /** Cópia que acompanha o ponteiro durante o arraste. */
  overlay?: boolean;
  className?: string;
}

export function DealCard({ deal, today, overlay, className }: DealCardProps) {
  const party = dealPartyName(deal);
  const overdue =
    deal.status === 'OPEN' && !!deal.expectedCloseDate && deal.expectedCloseDate < today;
  const details = [deal.line?.name, deal.insurer?.name].filter(Boolean).join(' · ');

  return (
    <div
      className={cn(
        'relative flex flex-col gap-3 rounded-tile border border-forest-900/5 bg-white p-4 text-left shadow-card transition-[border-color,box-shadow] duration-300',
        overlay
          ? 'rotate-1 border-emerald-500/30 shadow-2xl shadow-forest-900/20'
          : 'group-hover/card:border-emerald-500/20',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <Link
            href={`/crm/deals/${deal.id}`}
            tabIndex={-1}
            draggable={false}
            className="text-sm leading-snug font-semibold tracking-tight wrap-break-word text-forest-950 hover:text-emerald-700"
          >
            {deal.title}
          </Link>
          {party && (
            <span className="flex min-w-0 items-center gap-1.5 text-xs text-forest-700">
              <span className="truncate">{party}</span>
              {!deal.client && (
                <span className="shrink-0 rounded border border-forest-900/10 px-1 text-[9px] font-semibold tracking-widest text-forest-600 uppercase">
                  Lead
                </span>
              )}
            </span>
          )}
        </div>
        {deal.hasProposal && (
          <span title="Com proposta" className="shrink-0 text-emerald-600">
            <Icon name="lucide:file-check" size={16} label="Com proposta" />
          </span>
        )}
      </div>

      {details && <p className="truncate text-xs text-forest-600">{details}</p>}

      <div className="flex items-center justify-between gap-3 border-t border-forest-900/5 pt-3">
        <span className="font-mono text-sm tracking-tight text-forest-950">
          {deal.expectedPremium ? formatMoney(deal.expectedPremium) : '—'}
        </span>
        <div className="flex items-center gap-2.5 text-xs text-forest-600">
          {deal.openTasksCount > 0 && (
            <span
              className="inline-flex items-center gap-1"
              title={`${deal.openTasksCount} tarefa(s) aberta(s)`}
            >
              <Icon name="lucide:list-todo" size={14} />
              <span className="font-mono">{deal.openTasksCount}</span>
              <span className="sr-only">tarefa(s) aberta(s)</span>
            </span>
          )}
          {deal.expectedCloseDate && (
            <span
              className={cn(
                'inline-flex items-center gap-1 font-mono',
                overdue && 'rounded-md bg-warning-50 px-1.5 py-0.5 text-warning-800',
              )}
              title={overdue ? 'Previsão de fechamento vencida' : 'Previsão de fechamento'}
            >
              <Icon name="lucide:calendar" size={13} />
              {formatDateOnly(deal.expectedCloseDate).slice(0, 5)}
            </span>
          )}
          {deal.owner && (
            <span
              title={`Responsável: ${deal.owner.name}`}
              className="flex size-6 items-center justify-center rounded-full bg-forest-100 text-[10px] font-semibold text-forest-800"
            >
              <span aria-hidden>{initials(deal.owner.name)}</span>
              <span className="sr-only">Responsável: {deal.owner.name}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
