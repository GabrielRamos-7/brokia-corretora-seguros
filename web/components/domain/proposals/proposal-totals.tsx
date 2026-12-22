'use client';

// Prévia de totais do formulário de proposta (PRD, seções 8.7.1 e 12.1): IOF, prêmio total e
// plano de parcelas vêm SEMPRE de POST /proposals/calculate; a tela nunca calcula. A consulta sai
// 400 ms depois da última mudança e só quando os campos têm formato válido. Painel escuro do DS
// (forest-950 com grade), documentado em "Componentes da aplicação".
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  proposalCalculateBodySchema,
  type ProposalCalculateBody,
  type ProposalCalculateResponse,
} from '@brokia/shared';
import { Icon } from '@/components/ui/icon';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/api-error';
import { cn } from '@/lib/cn';
import { formatDateOnly, formatMoney, formatPercent } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';

export interface PricingInput {
  lineId: string | null;
  netPremium: string;
  policyFee: string;
  installmentsCount: string;
  firstDueDate: string;
}

const MISSING: Record<string, string> = {
  lineId: 'ramo',
  netPremium: 'prêmio líquido',
  policyFee: 'custo de apólice',
  installmentsCount: 'parcelas',
  firstDueDate: '1º vencimento',
};

function parse(input: PricingInput) {
  return proposalCalculateBodySchema.safeParse({
    lineId: input.lineId ?? undefined,
    netPremium: input.netPremium,
    policyFee: input.policyFee || '0',
    installmentsCount: input.installmentsCount,
    firstDueDate: input.firstDueDate,
  });
}

export function useProposalCalculation(input: PricingInput) {
  const parsed = parse(input);
  const body: ProposalCalculateBody | null = parsed.success ? parsed.data : null;
  const debounced = useDebouncedValue(body ? JSON.stringify(body) : null, 400);
  const query = useQuery({
    queryKey: [RESOURCES.proposals, 'calculate', debounced],
    queryFn: ({ signal }) =>
      api<ProposalCalculateResponse>('/proposals/calculate', {
        method: 'POST',
        body: JSON.parse(debounced!) as ProposalCalculateBody,
        signal,
      }),
    enabled: !!debounced && !!body,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
  const missing = parsed.success
    ? []
    : [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))]
        .map((key) => MISSING[key])
        .filter(Boolean);
  return { query, ready: !!body, missing, stale: !!body && JSON.stringify(body) !== debounced };
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-sm text-forest-200">{label}</dt>
      <dd className={cn('font-mono', strong ? 'text-white' : 'text-forest-200')}>{value}</dd>
    </div>
  );
}

export function ProposalTotals({ input }: { input: PricingInput }) {
  const { query, ready, missing, stale } = useProposalCalculation(input);
  const data = ready ? query.data : undefined;
  const loading = ready && (query.isFetching || stale);

  return (
    <aside
      aria-live="polite"
      aria-busy={loading || undefined}
      className="relative overflow-hidden rounded-panel bg-forest-950 p-6 text-white md:p-8"
    >
      <div aria-hidden className="bg-grid-dark pointer-events-none absolute inset-0 opacity-60" />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-emerald-500/15 blur-[90px]"
      />
      {loading && (
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 h-0.5 animate-shimmer bg-linear-to-r from-transparent via-emerald-400 to-transparent"
        />
      )}
      <div className="relative flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-emerald-400">
            <Icon name="lucide:calculator" size={18} />
          </span>
          <div>
            <p className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
              Totais calculados
            </p>
            <p className="text-xs text-forest-200">IOF e parcelas pela regra do ramo</p>
          </div>
        </div>

        {!ready ? (
          <p className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm leading-relaxed text-forest-200">
            Preencha {missing.length > 0 ? missing.join(', ') : 'os valores'} para ver o IOF, o
            prêmio total e as parcelas.
          </p>
        ) : query.isError && !data ? (
          <p className="flex items-start gap-2 rounded-2xl border border-danger-200/30 bg-danger-600/15 p-4 text-sm text-white">
            <Icon name="lucide:circle-alert" size={18} className="mt-px shrink-0 text-danger-200" />
            {errorMessage(query.error)}
          </p>
        ) : !data ? (
          <div className="flex flex-col gap-3">
            <div aria-hidden className="h-4 animate-shimmer rounded-xl bg-white/10" />
            <div aria-hidden className="h-4 animate-shimmer rounded-xl bg-white/10" />
            <div aria-hidden className="h-10 animate-shimmer rounded-xl bg-white/10" />
          </div>
        ) : (
          <>
            <dl className="flex flex-col gap-2.5">
              <Row label="Prêmio líquido" value={formatMoney(input.netPremium)} />
              <Row label="Custo de apólice" value={formatMoney(input.policyFee || '0')} />
              <Row
                label={`IOF (${formatPercent(data.iofRatePercent)})`}
                value={formatMoney(data.iofAmount)}
              />
            </dl>
            <div className="border-t border-white/10 pt-5">
              <p className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
                Prêmio total
              </p>
              <p className="mt-1 font-display text-4xl font-light tracking-tight text-white">
                {formatMoney(data.totalPremium)}
              </p>
            </div>
            <div className="border-t border-white/10 pt-5">
              <p className="mb-3 text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
                {data.installments.length === 1
                  ? 'Pagamento à vista'
                  : `${data.installments.length} parcelas`}
              </p>
              <ol className="flex max-h-72 flex-col gap-1.5 overflow-y-auto pr-1">
                {data.installments.map((installment) => (
                  <li
                    key={installment.sequence}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-white/5 px-3 py-2 text-sm"
                  >
                    <span className="flex items-center gap-3">
                      <span className="font-mono text-[10px] font-bold text-emerald-400">
                        {String(installment.sequence).padStart(2, '0')}
                      </span>
                      <span className="font-mono text-forest-200">
                        {formatDateOnly(installment.dueDate)}
                      </span>
                    </span>
                    <span className="font-mono text-white">{formatMoney(installment.amount)}</span>
                  </li>
                ))}
              </ol>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
