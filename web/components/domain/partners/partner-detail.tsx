'use client';

// Detalhe de agente ou produtor (PRD, seções 8.5 e 12.3): dados, repasse, login vinculado
// (vincular um membro com o papel correspondente ou desfazer) e a hierarquia: o agente lista os
// produtores dele; o produtor mostra o agente.
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  PARTNER_KIND_LABELS,
  PERSON_TYPE_LABELS,
  type PartnerKind,
  type PartnerResponse,
} from '@brokia/shared';
import { AsyncSelect } from '@/components/forms/async-select';
import { RecordActions } from '@/components/domain/record-actions';
import { RecordStatusBadge } from '@/components/domain/record-status';
import { BackLink, DetailError, DetailSkeleton } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DetailList } from '@/components/ui/detail-list';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { toast } from '@/components/ui/toast';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceDetail, useResourceMutation } from '@/hooks/use-resource';
import { ApiError, errorMessage } from '@/lib/api-error';
import { formatPercent, formatPersonDocument, formatPhone } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';
import { loadMembers } from '../option-loaders';
import { PartnerDrawer } from './partner-drawer';
import { PARTNER_ROUTES } from './partners-list';

function LinkUserDialog({
  open,
  onClose,
  partner,
}: {
  open: boolean;
  onClose: () => void;
  partner: PartnerResponse;
}) {
  const [userId, setUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | undefined>();
  const role = partner.kind === 'AGENT' ? 'agent' : 'producer';
  const link = useResourceMutation<PartnerResponse, string>(
    RESOURCES.partners,
    (id) => ({ path: `/partners/${partner.id}`, method: 'PATCH', body: { userId: id } }),
    {
      alsoInvalidate: [RESOURCES.members],
      onSuccess: () => {
        toast.success('Login vinculado.');
        setUserId(null);
        onClose();
      },
      onError: (e) => setError(errorMessage(e)),
    },
  );

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!link.isPending) onClose();
      }}
      title="Vincular login"
      description={`Escolha um membro da corretora com o papel ${PARTNER_KIND_LABELS[partner.kind]} que ainda não tenha cadastro vinculado. Ele passa a ver a carteira deste cadastro.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={link.isPending}>
            Cancelar
          </Button>
          <Button
            variant="dark"
            icon="lucide:link"
            loading={link.isPending}
            disabled={!userId}
            onClick={() => userId && link.mutate(userId)}
          >
            Vincular
          </Button>
        </>
      }
    >
      <Field label="Membro" error={error}>
        <AsyncSelect
          value={userId}
          onChange={(option) => {
            setUserId(option?.value ?? null);
            setError(undefined);
          }}
          loadOptions={loadMembers(role)}
          queryKey={['members', 'select', role]}
          placeholder="Selecione o membro"
          searchPlaceholder="Buscar por nome ou e-mail"
          emptyText={`Nenhum membro com o papel ${PARTNER_KIND_LABELS[partner.kind]}. Convide em Configurações › Membros.`}
          clearable={false}
        />
      </Field>
    </Dialog>
  );
}

function LoginCard({ partner, canEdit }: { partner: PartnerResponse; canEdit: boolean }) {
  const [linking, setLinking] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const unlink = useResourceMutation<PartnerResponse, void>(
    RESOURCES.partners,
    () => ({ path: `/partners/${partner.id}`, method: 'PATCH', body: { userId: null } }),
    {
      alsoInvalidate: [RESOURCES.members],
      onSuccess: () => {
        setUnlinking(false);
        toast.success('Login desvinculado.');
      },
      onError: (e) => {
        setUnlinking(false);
        toast.error(errorMessage(e));
      },
    },
  );

  return (
    <div className="relative overflow-hidden rounded-panel bg-forest-950 p-8 text-white">
      <div aria-hidden className="bg-grid-dark pointer-events-none absolute inset-0 opacity-60" />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-emerald-500/15 blur-[90px]"
      />
      <div className="relative flex flex-col gap-6">
        <div>
          <p className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
            Repasse
          </p>
          <p className="mt-1 font-display text-5xl font-light tracking-tight">
            {formatPercent(partner.commissionSharePercent)}
          </p>
          <p className="mt-1 text-xs text-forest-200">da comissão da corretora</p>
        </div>
        <div className="border-t border-white/10 pt-6">
          <p className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
            Login vinculado
          </p>
          {partner.user ? (
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-white/5 bg-white/5 px-4 py-3">
              <Icon name="lucide:link" size={18} className="shrink-0 text-emerald-400" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{partner.user.name}</span>
                <span className="block truncate text-xs text-forest-200">{partner.user.email}</span>
              </span>
            </div>
          ) : (
            <p className="mt-2 text-sm text-white/70">
              Sem login. O cadastro existe para a carteira e os repasses, mesmo sem acesso ao
              sistema.
            </p>
          )}
          {canEdit && (
            <div className="mt-4">
              {partner.user ? (
                <Button
                  variant="outline-dark"
                  size="sm"
                  icon="lucide:unlink"
                  onClick={() => setUnlinking(true)}
                >
                  Desvincular
                </Button>
              ) : (
                <Button
                  variant="outline-dark"
                  size="sm"
                  icon="lucide:link"
                  onClick={() => setLinking(true)}
                >
                  Vincular login
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
      <LinkUserDialog open={linking} onClose={() => setLinking(false)} partner={partner} />
      <ConfirmDialog
        open={unlinking}
        onClose={() => setUnlinking(false)}
        onConfirm={() => unlink.mutate()}
        loading={unlink.isPending}
        title="Desvincular login?"
        description={`${partner.user?.name ?? 'O usuário'} continua membro da corretora, mas deixa de ver a carteira deste cadastro.`}
        confirmLabel="Desvincular"
      />
    </div>
  );
}

function Producers({ partner }: { partner: PartnerResponse }) {
  const producers = partner.producers ?? [];
  return (
    <Card>
      <CardHeader
        title="Produtores do agente"
        description="Para cada produtor, o repasse do agente somado ao dele não passa de 100%."
      />
      {producers.length === 0 ? (
        <p className="flex items-center gap-3 rounded-2xl border border-forest-900/5 bg-forest-50 p-4 text-sm text-forest-700">
          <Icon name="lucide:info" size={18} className="shrink-0 text-forest-600" />
          Nenhum produtor ligado a este agente.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-forest-900/5">
          {producers.map((p) => (
            <li key={p.id}>
              <Link
                href={`/producers/${p.id}`}
                className="group/producer flex items-center justify-between gap-3 py-3 transition-colors hover:text-emerald-700"
              >
                <span className="min-w-0 truncate text-sm font-medium text-forest-950 group-hover/producer:text-emerald-700">
                  {p.name}
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  <span className="font-mono text-sm text-forest-700">
                    {formatPercent(p.commissionSharePercent)}
                  </span>
                  <RecordStatusBadge status={p.status} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function PartnerDetail({ kind }: { kind: PartnerKind }) {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { can } = usePermissions();
  const [editing, setEditing] = useState(false);
  const base = PARTNER_ROUTES[kind];
  const listLabel = kind === 'AGENT' ? 'Agentes' : 'Produtores';
  const query = useResourceDetail<PartnerResponse>(RESOURCES.partners, id);

  if (query.isPending) return <DetailSkeleton />;
  // Um id de produtor aberto em /agents (ou o contrário) também é "não encontrado".
  if (query.isError || query.data.kind !== kind) {
    return (
      <DetailError
        error={query.error ?? new ApiError(404, 'NOT_FOUND', '')}
        backHref={base}
        backLabel={`Voltar a ${listLabel.toLowerCase()}`}
        onRetry={() => query.refetch()}
      />
    );
  }
  const p = query.data;
  const canEdit = can('partner', 'update');

  return (
    <div className="animate-rise">
      <BackLink href={base}>{listLabel}</BackLink>
      <PageHeader
        eyebrow={`${PARTNER_KIND_LABELS[kind]} · ${PERSON_TYPE_LABELS[p.type]}`}
        title={p.name}
        description={
          <span className="flex flex-wrap items-center gap-3">
            {p.document && (
              <span className="font-mono text-base text-forest-700">
                {formatPersonDocument(p.document, p.type)}
              </span>
            )}
            <RecordStatusBadge status={p.status} />
          </span>
        }
        actions={
          <>
            <RecordActions
              resource={RESOURCES.partners}
              path={`/partners/${p.id}`}
              status={p.status}
              noun={{ article: 'o', name: PARTNER_KIND_LABELS[kind].toLowerCase() }}
              canToggle={canEdit}
              canDelete={can('partner', 'deactivate')}
              inactivateHint={`${listLabel} inativos não entram em novas propostas e negociações, e o login vinculado deixa de ver a carteira até a reativação.`}
              alsoInvalidate={[RESOURCES.members]}
              onDeleted={() => router.push(base)}
            />
            {canEdit && (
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
            <CardHeader title="Dados" />
            <DetailList
              items={[
                { label: 'Tipo de pessoa', value: PERSON_TYPE_LABELS[p.type] },
                {
                  label: p.type === 'COMPANY' ? 'CNPJ' : 'CPF',
                  value: p.document && formatPersonDocument(p.document, p.type),
                  mono: true,
                },
                { label: 'Código SUSEP', value: p.susepCode, mono: true },
                { label: 'Chave PIX', value: p.pixKey, mono: true },
                { label: 'E-mail', value: p.email },
                { label: 'Telefone', value: formatPhone(p.phone), mono: true },
                { label: 'Observações', value: p.notes, wide: true },
              ]}
            />
          </Card>
          {kind === 'AGENT' ? (
            <Producers partner={p} />
          ) : (
            <Card>
              <CardHeader title="Agente" />
              {p.parent ? (
                <Link
                  href={`/agents/${p.parent.id}`}
                  className="group/agent flex items-center gap-3 rounded-2xl border border-forest-900/5 p-4 transition-colors hover:border-emerald-500/30 hover:bg-emerald-50/40"
                >
                  <span className="flex size-10 items-center justify-center rounded-xl bg-forest-50 text-forest-600">
                    <Icon name="lucide:briefcase" size={20} />
                  </span>
                  <span className="flex-1 text-sm font-medium text-forest-950">
                    {p.parent.name}
                  </span>
                  <Icon
                    name="lucide:arrow-right"
                    size={16}
                    className="text-forest-500 transition-transform group-hover/agent:translate-x-1"
                  />
                </Link>
              ) : (
                <p className="text-sm text-forest-700">Trabalha direto para a corretora.</p>
              )}
            </Card>
          )}
        </div>
        <LoginCard partner={p} canEdit={canEdit} />
      </div>

      <PartnerDrawer open={editing} onClose={() => setEditing(false)} kind={kind} partner={p} />
    </div>
  );
}
