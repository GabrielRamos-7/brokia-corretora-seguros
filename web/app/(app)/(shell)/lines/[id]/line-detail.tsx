'use client';

// Detalhe do ramo (PRD, seções 8.4 e 12.3): dados, IOF e o catálogo de coberturas (básica
// primeiro). Cadastro e edição das coberturas em painel lateral.
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import type { LineDetailResponse } from '@brokia/shared';
import { DataTable, type Column } from '@/components/data/data-table';
import { RecordActions } from '@/components/domain/record-actions';
import { RecordStatusBadge } from '@/components/domain/record-status';
import { BackLink, DetailError, DetailSkeleton } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceDetail } from '@/hooks/use-resource';
import { formatDate, formatPercent } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';
import { LineDrawer } from '../line-drawer';
import { CoverageDrawer, type CatalogCoverage } from './coverage-drawer';

const columns: Column<CatalogCoverage>[] = [
  {
    key: 'name',
    header: 'Cobertura',
    cell: (c) => (
      <span className="flex flex-wrap items-center gap-2">
        {c.name}
        {c.isBasic && <Badge tone="solid">Básica</Badge>}
      </span>
    ),
  },
  { key: 'code', header: 'Código', cell: (c) => <span className="font-mono">{c.code}</span> },
  {
    key: 'description',
    header: 'Descrição',
    hideBelow: 'lg',
    cell: (c) => (c.description ? <span className="line-clamp-2">{c.description}</span> : '—'),
  },
  { key: 'status', header: 'Status', cell: (c) => <RecordStatusBadge status={c.status} /> },
];

export function LineDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { can } = usePermissions();
  const line = useResourceDetail<LineDetailResponse>(RESOURCES.lines, id);
  const [editing, setEditing] = useState(false);
  const [coverageDrawer, setCoverageDrawer] = useState<{ open: boolean; id?: string }>({
    open: false,
  });

  if (line.isPending) return <DetailSkeleton />;
  if (line.isError) {
    return (
      <DetailError
        error={line.error}
        backHref="/lines"
        backLabel="Voltar aos ramos"
        onRetry={() => line.refetch()}
      />
    );
  }
  const l = line.data;
  const canCreateCoverage = can('insurer', 'create');
  // A cobertura vem do detalhe do ramo, que recarrega depois de cada alteração.
  const selectedCoverage = l.coverages.find((c) => c.id === coverageDrawer.id);
  const coveragePage = {
    data: l.coverages,
    meta: { page: 1, pageSize: l.coverages.length, total: l.coverages.length, totalPages: 1 },
  };

  return (
    <div className="animate-rise">
      <BackLink href="/lines">Ramos</BackLink>
      <PageHeader
        eyebrow="Ramo"
        title={
          <span className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
            {l.name}
            <span className="font-mono text-2xl text-emerald-700 md:text-3xl">{l.code}</span>
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-3">
            <RecordStatusBadge status={l.status} />
            <span className="text-base text-forest-700">
              IOF{' '}
              <span className="font-mono text-forest-950">{formatPercent(l.iofRatePercent)}</span>
            </span>
          </span>
        }
        actions={
          <>
            <RecordActions
              resource={RESOURCES.lines}
              path={`/lines/${l.id}`}
              status={l.status}
              noun={{ article: 'o', name: 'ramo' }}
              canToggle={can('insurer', 'update')}
              canDelete={can('insurer', 'delete')}
              inactivateHint="Ramos inativos não aparecem para novas propostas, mas continuam nos registros antigos."
              alsoInvalidate={[RESOURCES.coverages]}
              onDeleted={() => router.push('/lines')}
            />
            {can('insurer', 'update') && (
              <Button variant="dark" icon="lucide:pencil" onClick={() => setEditing(true)}>
                Editar
              </Button>
            )}
          </>
        }
      />

      {l.description && (
        <p className="-mt-4 mb-8 max-w-3xl text-sm leading-relaxed whitespace-pre-line text-forest-700">
          {l.description}
        </p>
      )}

      <CardHeader
        title="Coberturas do catálogo"
        description="As coberturas que podem ser contratadas nos itens das propostas deste ramo."
        actions={
          canCreateCoverage && (
            <Button
              variant="dark"
              icon="lucide:plus"
              onClick={() => setCoverageDrawer({ open: true })}
            >
              Nova cobertura
            </Button>
          )
        }
      />
      <DataTable
        label={`Coberturas do ramo ${l.name}`}
        columns={columns}
        page={coveragePage}
        getRowId={(c) => c.id}
        onRowClick={(c) => setCoverageDrawer({ open: true, id: c.id })}
        onPageChange={() => undefined}
        empty={
          <EmptyState
            icon="lucide:shield-check"
            title="Nenhuma cobertura neste ramo"
            description="Cadastre ao menos a cobertura básica, que entra em todo item de proposta do ramo."
            action={
              canCreateCoverage && (
                <Button
                  variant="secondary"
                  icon="lucide:plus"
                  onClick={() => setCoverageDrawer({ open: true })}
                >
                  Cadastrar cobertura
                </Button>
              )
            }
          />
        }
      />
      <p className="mt-4 text-xs text-forest-600">
        Cadastrado em <span className="font-mono">{formatDate(l.createdAt)}</span> · atualizado em{' '}
        <span className="font-mono">{formatDate(l.updatedAt)}</span>
      </p>

      <LineDrawer open={editing} onClose={() => setEditing(false)} line={l} />
      <CoverageDrawer
        open={coverageDrawer.open}
        onClose={() => setCoverageDrawer((d) => ({ ...d, open: false }))}
        lineId={l.id}
        coverage={coverageDrawer.id ? selectedCoverage : undefined}
      />
    </div>
  );
}
