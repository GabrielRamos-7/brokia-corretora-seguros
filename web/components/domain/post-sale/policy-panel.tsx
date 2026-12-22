// Painel escuro com a apólice de referência dos formulários de pós-venda (endosso e sinistro):
// número, cliente, vigência, prêmio atual e itens ativos, mais uma nota de quem usa. Mesmo
// padrão do resumo da apólice (forest-950, grade escura e brilho emerald).
import type { ReactNode } from 'react';
import { POLICY_STATUS_LABELS, type PolicyResponse } from '@brokia/shared';
import { Icon } from '@/components/ui/icon';
import { formatDateOnly, formatMoney, formatTerm } from '@/lib/format';

export function PolicyPanel({ policy, note }: { policy: PolicyResponse; note?: ReactNode }) {
  const active = policy.items.filter((item) => item.status === 'ACTIVE').length;
  return (
    <aside className="relative overflow-hidden rounded-panel bg-forest-950 p-8 text-white">
      <div aria-hidden className="bg-grid-dark pointer-events-none absolute inset-0 opacity-60" />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-emerald-500/15 blur-[90px]"
      />
      <div className="relative flex flex-col gap-6">
        <div>
          <p className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
            Apólice · {POLICY_STATUS_LABELS[policy.status]}
          </p>
          <p className="mt-1 font-mono text-lg tracking-tight">{policy.policyNumber}</p>
          <p className="mt-1 text-sm text-forest-200">
            {policy.client.name} · {policy.insurer.name}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-3 border-t border-white/10 pt-6 text-sm">
          <div className="col-span-2">
            <dt className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
              Vigência
            </dt>
            <dd className="mt-1 font-mono">{formatTerm(policy.startDate, policy.endDate)}</dd>
          </div>
          {policy.cancellationDate && (
            <div className="col-span-2">
              <dt className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
                Cancelada em
              </dt>
              <dd className="mt-1 font-mono">{formatDateOnly(policy.cancellationDate)}</dd>
            </div>
          )}
          <div>
            <dt className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
              Prêmio líquido atual
            </dt>
            <dd className="mt-1 font-mono">{formatMoney(policy.currentNetPremium)}</dd>
          </div>
          <div>
            <dt className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
              Itens ativos
            </dt>
            <dd className="mt-1 font-mono">{active}</dd>
          </div>
        </dl>
        {note && (
          <p className="flex items-start gap-2 border-t border-white/10 pt-6 text-xs leading-relaxed text-forest-200">
            <Icon name="lucide:info" size={16} className="mt-px shrink-0 text-emerald-400" />
            <span>{note}</span>
          </p>
        )}
      </div>
    </aside>
  );
}
