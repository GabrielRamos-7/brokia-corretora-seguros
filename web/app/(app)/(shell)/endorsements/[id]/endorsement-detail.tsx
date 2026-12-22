'use client';

// Detalhe do endosso (PRD, seções 8.9 e 12.3): dados, valores calculados pela API (IOF e total),
// o que muda conforme o tipo, linha do tempo de status e as ações (solicitar, emitir, recusar,
// cancelar, editar rascunho).
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ENDORSEMENT_TYPE_LABELS,
  type CadastralChanges,
  type CoverageChangeChanges,
  type CoveredItemResponse,
  type EndorsementResponse,
  type ItemExclusionChanges,
  type ItemInclusionChanges,
  type LineDetailResponse,
  type PolicyResponse,
  type ProposalCoverageInput,
} from '@brokia/shared';
import type { ItemCoverageView, ItemView } from '@/components/domain/proposals/item-view';
import { ItemsList } from '@/components/domain/proposals/proposal-items-card';
import { DeltaValue } from '@/components/domain/post-sale/endorsement-columns';
import { EndorsementStatusBadge } from '@/components/domain/status-badge';
import { StatusTimeline, type TimelineStep } from '@/components/domain/status-timeline';
import { BackLink, DetailError, DetailSkeleton } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader } from '@/components/ui/card';
import { DetailList } from '@/components/ui/detail-list';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { useResourceDetail } from '@/hooks/use-resource';
import { formatDateOnly, formatDateTime, formatMoney } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';
import { ENDORSEMENT_TYPE_META } from '../endorsement-form';
import { EndorsementActions } from './endorsement-actions';

function endorsementTimeline(e: EndorsementResponse): TimelineStep[] {
  const steps: TimelineStep[] = [
    {
      key: 'draft',
      label: e.status === 'DRAFT' ? 'Rascunho em preparação' : 'Rascunho criado',
      state: e.status === 'DRAFT' ? 'current' : 'done',
      date: formatDateTime(e.createdAt),
    },
  ];
  if (e.requestedAt) {
    steps.push({
      key: 'requested',
      label: e.status === 'REQUESTED' ? 'Aguardando a seguradora' : 'Solicitado à seguradora',
      state: e.status === 'REQUESTED' ? 'current' : 'done',
      date: formatDateTime(e.requestedAt),
    });
  }
  switch (e.status) {
    case 'DRAFT':
      steps.push({ key: 'requested', label: 'Solicitação à seguradora', state: 'upcoming' });
      steps.push({ key: 'issued', label: 'Emissão', state: 'upcoming' });
      break;
    case 'REQUESTED':
      steps.push({ key: 'issued', label: 'Emissão', state: 'upcoming' });
      break;
    case 'ISSUED':
      steps.push({
        key: 'issued',
        label: 'Emitido pela seguradora',
        state: 'done',
        date: formatDateOnly(e.issueDate),
        description: e.insurerEndorsementNumber
          ? `Nº na seguradora: ${e.insurerEndorsementNumber}`
          : undefined,
      });
      break;
    case 'REJECTED':
      steps.push({
        key: 'rejected',
        label: 'Recusado pela seguradora',
        state: 'failed',
        date: formatDateTime(e.updatedAt),
        description: e.rejectionReason,
      });
      break;
    case 'CANCELLED':
      steps.push({
        key: 'cancelled',
        label: 'Cancelado',
        state: 'failed',
        date: formatDateTime(e.updatedAt),
        description: e.cancellationReason,
      });
      break;
  }
  return steps;
}

/** Coberturas informadas no endosso, com nome e código do ramo (cobertura desconhecida: só o id). */
function coverageViews(
  inputs: ProposalCoverageInput[],
  line: LineDetailResponse | undefined,
): ItemCoverageView[] {
  return inputs.map((input) => {
    const meta = line?.coverages.find((c) => c.id === input.coverageId);
    return {
      coverageId: input.coverageId,
      code: meta?.code ?? '—',
      name: meta?.name ?? 'Cobertura',
      isBasic: meta?.isBasic ?? false,
      insuredAmount: input.insuredAmount,
      deductibleAmount: input.deductibleAmount ?? null,
      premiumAmount: input.premiumAmount ?? null,
    };
  });
}

function ChangesBody({
  endorsement: e,
  policy,
}: {
  endorsement: EndorsementResponse;
  policy: PolicyResponse | undefined;
}) {
  const inclusion = e.type === 'ITEM_INCLUSION' ? (e.changes as ItemInclusionChanges) : null;
  const covered = useResourceDetail<CoveredItemResponse>(
    RESOURCES.coveredItems,
    inclusion?.coveredItemId,
  );
  const needsLine = e.type === 'ITEM_INCLUSION' || e.type === 'COVERAGE_CHANGE';
  const line = useResourceDetail<LineDetailResponse>(RESOURCES.lines, policy?.line.id, {
    enabled: needsLine,
  });

  if ((needsLine || e.type === 'ITEM_EXCLUSION') && !policy) {
    return <Skeleton className="h-32" />;
  }

  switch (e.type) {
    case 'CADASTRAL': {
      const { fields } = e.changes as CadastralChanges;
      return (
        <div className="overflow-x-auto rounded-tile border border-forest-900/5">
          <table className="w-full min-w-md text-left text-sm">
            <thead>
              <tr className="border-b border-forest-900/5 bg-forest-50/60">
                {['Campo', 'Valor anterior', 'Novo valor'].map((h) => (
                  <th
                    key={h}
                    scope="col"
                    className="px-4 py-2.5 text-[10px] font-semibold tracking-widest whitespace-nowrap text-forest-600 uppercase md:px-5"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-forest-900/5">
              {fields.map((f, i) => (
                <tr key={i}>
                  <td className="px-4 py-3 font-medium text-forest-950 md:px-5">{f.field}</td>
                  <td className="px-4 py-3 text-forest-600 md:px-5">{f.from || '—'}</td>
                  <td className="px-4 py-3 text-forest-950 md:px-5">{f.to}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case 'ITEM_INCLUSION': {
      if (covered.isPending || line.isPending) return <Skeleton className="h-32" />;
      const item: ItemView = {
        key: inclusion!.coveredItemId,
        coveredItem: covered.data
          ? {
              id: covered.data.id,
              type: covered.data.type,
              description: covered.data.description,
              identifier: covered.data.identifier,
            }
          : {
              id: inclusion!.coveredItemId,
              type: 'OTHER',
              description: 'Item coberto',
              identifier: null,
            },
        coverages: coverageViews(inclusion!.coverages, line.data),
        notes: null,
      };
      return <ItemsList items={[item]} itemBadge={() => <Badge tone="emerald">Incluir</Badge>} />;
    }
    case 'ITEM_EXCLUSION': {
      const { policyItemId } = e.changes as ItemExclusionChanges;
      const source = policy!.items.find((i) => i.id === policyItemId);
      if (!source)
        return <p className="text-sm text-forest-600">Item não encontrado na apólice.</p>;
      return (
        <ItemsList
          items={[
            {
              key: source.id,
              coveredItem: source.coveredItem,
              coverages: source.coverages,
              notes: null,
            },
          ]}
          itemBadge={() => (
            <Badge tone="danger">
              {e.status === 'ISSUED' ? `Excluído em ${formatDateOnly(e.effectiveDate)}` : 'Excluir'}
            </Badge>
          )}
        />
      );
    }
    case 'COVERAGE_CHANGE': {
      const spec = e.changes as CoverageChangeChanges;
      const source = policy!.items.find((i) => i.id === spec.policyItemId);
      if (line.isPending) return <Skeleton className="h-32" />;
      const removed = spec.remove.map(
        (id) =>
          source?.coverages.find((c) => c.coverageId === id)?.name ??
          line.data?.coverages.find((c) => c.id === id)?.name ??
          'Cobertura',
      );
      return (
        <div className="flex flex-col gap-4">
          {spec.upsert.length > 0 && source && (
            <ItemsList
              items={[
                {
                  key: source.id,
                  coveredItem: source.coveredItem,
                  coverages: coverageViews(spec.upsert, line.data),
                  notes: null,
                },
              ]}
              itemBadge={() => <Badge tone="warning">Incluir ou alterar</Badge>}
            />
          )}
          {removed.length > 0 && (
            <div className="rounded-tile border border-danger-200 bg-danger-50/60 p-4 text-sm text-danger-700 md:p-5">
              <p className="mb-2 text-[10px] font-semibold tracking-widest uppercase">
                Coberturas removidas
                {source && ` de ${source.coveredItem.description}`}
              </p>
              <ul className="flex flex-wrap gap-2">
                {removed.map((name, i) => (
                  <li key={i}>
                    <Badge tone="danger">{name}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      );
    }
    case 'PREMIUM_ADJUSTMENT':
      return (
        <p className="flex items-start gap-3 rounded-2xl border border-forest-900/5 bg-forest-50 p-4 text-sm text-forest-800">
          <Icon name="lucide:info" size={18} className="mt-0.5 shrink-0 text-forest-600" />
          Ajuste só de prêmio: itens e coberturas continuam iguais.
        </p>
      );
  }
}

export function EndorsementDetail() {
  const { id } = useParams<{ id: string }>();
  const endorsement = useResourceDetail<EndorsementResponse>(RESOURCES.endorsements, id);
  const policy = useResourceDetail<PolicyResponse>(RESOURCES.policies, endorsement.data?.policy.id);

  if (endorsement.isPending) return <DetailSkeleton />;
  if (endorsement.isError) {
    return (
      <DetailError
        error={endorsement.error}
        backHref="/endorsements"
        backLabel="Voltar aos endossos"
        onRetry={() => endorsement.refetch()}
      />
    );
  }
  const e = endorsement.data;
  const delta = Number(e.premiumDelta);
  const meta = ENDORSEMENT_TYPE_META[e.type];

  return (
    <div className="animate-rise">
      <BackLink href={`/policies/${e.policy.id}?tab=endorsements`}>
        <span className="font-mono">{e.policy.policyNumber}</span>
      </BackLink>
      <PageHeader
        eyebrow="Endosso"
        title={
          <>
            Endosso <span className="font-mono tracking-tight text-forest-800">nº {e.number}</span>
          </>
        }
        description={
          <span className="flex flex-wrap items-center gap-3">
            <Link
              href={`/policies/${e.policy.id}`}
              className="font-mono text-base text-forest-800 hover:text-emerald-700"
            >
              {e.policy.policyNumber}
            </Link>
            <EndorsementStatusBadge status={e.status} />
            <Link
              href={`/clients/${e.policy.client.id}`}
              className="text-base text-forest-700 hover:text-emerald-700"
            >
              {e.policy.client.name}
            </Link>
          </span>
        }
        actions={<EndorsementActions endorsement={e} />}
      />

      {e.status === 'DRAFT' && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-forest-900/5 bg-forest-50 p-4 text-sm text-forest-800">
          <Icon name="lucide:info" size={18} className="mt-0.5 shrink-0 text-forest-600" />
          <div className="leading-relaxed">
            Rascunho: nada mudou na apólice ainda. Solicite à seguradora e, com o documento em mãos,
            use <b>Emitir</b>; se a seguradora já emitiu, emita direto.
          </div>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader title="Dados do endosso" />
            <DetailList
              columns={3}
              items={[
                {
                  label: 'Tipo',
                  value: (
                    <span className="inline-flex items-center gap-2">
                      <Icon name={meta.icon} size={16} className="text-forest-600" />
                      {ENDORSEMENT_TYPE_LABELS[e.type]}
                    </span>
                  ),
                },
                { label: 'Data de efeito', value: formatDateOnly(e.effectiveDate), mono: true },
                { label: 'Nº na seguradora', value: e.insurerEndorsementNumber, mono: true },
                { label: 'Emissão', value: formatDateOnly(e.issueDate), mono: true },
                {
                  label: 'Solicitado em',
                  value: e.requestedAt ? formatDateTime(e.requestedAt) : null,
                  mono: true,
                },
                { label: 'Registrado em', value: formatDateTime(e.createdAt), mono: true },
                { label: 'Descrição', value: e.description, wide: true },
              ]}
            />
          </Card>

          <Card>
            <CardHeader
              title="O que muda"
              description={
                e.status === 'ISSUED'
                  ? 'Alterações aplicadas à apólice na emissão.'
                  : 'Alterações aplicadas à apólice quando o endosso for emitido.'
              }
            />
            <ChangesBody endorsement={e} policy={policy.data} />
          </Card>
        </div>

        <div className="flex flex-col gap-6 lg:sticky lg:top-24">
          <aside className="relative overflow-hidden rounded-panel bg-forest-950 p-8 text-white">
            <div
              aria-hidden
              className="bg-grid-dark pointer-events-none absolute inset-0 opacity-60"
            />
            <div className="relative flex flex-col gap-6">
              <div>
                <p className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
                  {delta > 0
                    ? 'Cobrança adicional'
                    : delta < 0
                      ? 'Restituição'
                      : 'Efeito financeiro'}
                </p>
                <p className="mt-1 font-display text-4xl font-light tracking-tight">
                  {delta === 0 ? 'Sem efeito' : formatMoney(Math.abs(Number(e.totalDelta)))}
                </p>
                {delta !== 0 && (
                  <p className="mt-1 text-sm text-forest-200">
                    Total com IOF, calculado pelo sistema
                  </p>
                )}
              </div>
              <dl className="grid grid-cols-2 gap-3 border-t border-white/10 pt-6 text-sm">
                <div>
                  <dt className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
                    Prêmio líquido
                  </dt>
                  <dd className="mt-1">
                    <DeltaValue value={e.premiumDelta} dark />
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
                    IOF
                  </dt>
                  <dd className="mt-1">
                    <DeltaValue value={e.iofDelta} dark />
                  </dd>
                </div>
                {delta > 0 && (
                  <>
                    <div>
                      <dt className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
                        Parcelas
                      </dt>
                      <dd className="mt-1 font-mono">{e.installmentsCount}</dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
                        1º vencimento
                      </dt>
                      <dd className="mt-1 font-mono">{formatDateOnly(e.firstDueDate)}</dd>
                    </div>
                  </>
                )}
              </dl>
            </div>
          </aside>
          <Card>
            <CardHeader title="Andamento" />
            <StatusTimeline label="Andamento do endosso" steps={endorsementTimeline(e)} />
          </Card>
        </div>
      </div>
    </div>
  );
}
