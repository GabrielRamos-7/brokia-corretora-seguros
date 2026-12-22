'use client';

// Detalhe do item coberto (PRD, seções 8.6 e 12.3): dados por tipo, cliente dono, onde o item
// aparece (propostas e apólices) e edição em painel lateral. Editar afeta todas as propostas e
// apólices que usam o item; o histórico fica na auditoria.
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  COVERED_ITEM_TYPE_LABELS,
  POLICY_STATUS_LABELS,
  PROPOSAL_STATUS_LABELS,
  type CoveredItemResponse,
  type PolicyStatus,
  type ProposalStatus,
} from '@brokia/shared';
import { CoveredItemDrawer } from '@/components/domain/covered-items/covered-item-drawer';
import {
  COVERED_ITEM_ICONS,
  DETAIL_FIELDS,
  formatDetailValue,
} from '@/components/domain/covered-items/fields';
import { RecordActions } from '@/components/domain/record-actions';
import { RecordStatusBadge } from '@/components/domain/record-status';
import { StatusBadge } from '@/components/domain/status-badge';
import { BackLink, DetailError, DetailSkeleton } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { DetailList } from '@/components/ui/detail-list';
import { Icon } from '@/components/ui/icon';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceDetail } from '@/hooks/use-resource';
import { formatDate, formatPersonDocument } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';

function Usage({ item }: { item: CoveredItemResponse }) {
  const proposals = item.proposals ?? [];
  const policies = item.policies ?? [];
  const empty = proposals.length === 0 && policies.length === 0;
  return (
    <Card>
      <CardHeader
        title="Onde aparece"
        description="Alterar o item muda o que aparece em todas as propostas e apólices abaixo."
      />
      {empty ? (
        <p className="flex items-center gap-3 rounded-2xl border border-forest-900/5 bg-forest-50 p-4 text-sm text-forest-700">
          <Icon name="lucide:info" size={18} className="shrink-0 text-forest-600" />
          Este item ainda não está em nenhuma proposta ou apólice.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-forest-900/5">
          {proposals.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-3">
              <Link
                href={`/proposals/${p.id}`}
                className="text-sm text-forest-800 hover:text-emerald-700"
              >
                Proposta <span className="font-mono text-forest-950">{p.number}</span>
              </Link>
              <StatusBadge status={p.status}>
                {PROPOSAL_STATUS_LABELS[p.status as ProposalStatus] ?? p.status}
              </StatusBadge>
            </li>
          ))}
          {policies.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-3">
              <Link
                href={`/policies/${p.id}`}
                className="text-sm text-forest-800 hover:text-emerald-700"
              >
                Apólice <span className="font-mono text-forest-950">{p.policyNumber}</span>
              </Link>
              <StatusBadge status={p.status}>
                {POLICY_STATUS_LABELS[p.status as PolicyStatus] ?? p.status}
              </StatusBadge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function CoveredItemDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { can } = usePermissions();
  const [editing, setEditing] = useState(false);
  const item = useResourceDetail<CoveredItemResponse>(RESOURCES.coveredItems, id);

  if (item.isPending) return <DetailSkeleton />;
  if (item.isError) {
    return (
      <DetailError
        error={item.error}
        backHref="/clients"
        backLabel="Voltar aos clientes"
        onRetry={() => item.refetch()}
      />
    );
  }
  const it = item.data;
  const clientHref = `/clients/${it.client.id}?tab=items`;
  const fields = DETAIL_FIELDS[it.type];

  return (
    <div className="animate-rise">
      <BackLink href={clientHref}>{it.client.name}</BackLink>
      <PageHeader
        eyebrow={COVERED_ITEM_TYPE_LABELS[it.type]}
        title={it.description}
        description={
          <span className="flex flex-wrap items-center gap-3">
            {it.identifier && (
              <span className="font-mono text-base text-forest-700">{it.identifier}</span>
            )}
            <RecordStatusBadge status={it.status} />
          </span>
        }
        actions={
          <>
            <RecordActions
              resource={RESOURCES.coveredItems}
              path={`/covered-items/${it.id}`}
              status={it.status}
              noun={{ article: 'o', name: 'item' }}
              canToggle={can('coveredItem', 'update')}
              canDelete={can('coveredItem', 'delete')}
              inactivateHint="Itens inativos continuam nas propostas e apólices em que já aparecem."
              alsoInvalidate={[RESOURCES.clients]}
              onDeleted={() => router.push(clientHref)}
            />
            {can('coveredItem', 'update') && (
              <Button variant="dark" icon="lucide:pencil" onClick={() => setEditing(true)}>
                Editar
              </Button>
            )}
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title="Dados do item" />
            <DetailList
              items={fields.map((field) => ({
                label: field.label,
                value: formatDetailValue(field, it.details[field.name]),
                mono: ['plate', 'chassis', 'zip', 'cpf', 'year', 'date'].includes(field.kind),
                wide: field.wide,
              }))}
            />
          </Card>
          <Usage item={it} />
        </div>

        <aside className="flex flex-col gap-6">
          <Card padding="sm">
            <p className="text-[10px] font-semibold tracking-widest text-forest-600 uppercase">
              Cliente
            </p>
            <Link
              href={`/clients/${it.client.id}`}
              className="group/client mt-3 flex items-center gap-3 rounded-2xl border border-forest-900/5 p-4 transition-colors hover:border-emerald-500/30 hover:bg-emerald-50/40"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-forest-50 text-forest-600">
                <Icon name="lucide:user-round" size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-forest-950">
                  {it.client.name}
                </span>
                <span className="block font-mono text-xs text-forest-600">
                  {formatPersonDocument(it.client.document)}
                </span>
              </span>
              <Icon
                name="lucide:arrow-right"
                size={16}
                className="text-forest-500 transition-transform group-hover/client:translate-x-1"
              />
            </Link>
          </Card>
          <div className="relative overflow-hidden rounded-panel bg-forest-950 p-6 text-white">
            <div
              aria-hidden
              className="bg-grid-dark pointer-events-none absolute inset-0 opacity-60"
            />
            <div className="relative flex items-center gap-4">
              <span className="flex size-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-emerald-400">
                <Icon name={COVERED_ITEM_ICONS[it.type]} size={24} />
              </span>
              <div>
                <p className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
                  Cadastrado em
                </p>
                <p className="font-mono text-sm">{formatDate(it.createdAt)}</p>
                <p className="mt-2 text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
                  Atualizado em
                </p>
                <p className="font-mono text-sm">{formatDate(it.updatedAt)}</p>
              </div>
            </div>
          </div>
        </aside>
      </div>

      <CoveredItemDrawer
        key={it.updatedAt}
        open={editing}
        onClose={() => setEditing(false)}
        item={it}
      />
    </div>
  );
}
