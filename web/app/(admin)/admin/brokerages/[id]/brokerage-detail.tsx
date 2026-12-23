'use client';

// Detalhe da corretora para o superadmin (PRD, seção 9.19; jornada J11): dados cadastrais,
// volume, equipe e as ações de suspender/reativar (com confirmação) e trocar o plano. Suspensa,
// os membros passam a receber 403 BROKERAGE_SUSPENDED e veem a tela "Corretora suspensa".
// Abrir este detalhe gera a auditoria `admin.read`.
import { useParams } from 'next/navigation';
import { useState } from 'react';
import {
  ROLE_LABELS,
  TENANT_ROLES,
  type AdminBrokerageDetail,
  type AdminBrokerageUpdateBody,
  type PlanCode,
} from '@brokia/shared';
import { BrokerageStatusBadge, PlanBadge, planName } from '@/components/admin/admin-badges';
import { PLAN_OPTIONS } from '@/components/admin/admin-options';
import { BackLink, DetailError, DetailSkeleton } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { ArrowLink, Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DetailList } from '@/components/ui/detail-list';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Select } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import { useResourceDetail, useResourceMutation } from '@/hooks/use-resource';
import { errorMessage } from '@/lib/api-error';
import {
  formatDate,
  formatDateTime,
  formatDocument,
  formatInt,
  formatPhone,
  formatZipCode,
} from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';

function address(b: AdminBrokerageDetail): string | null {
  const street = [b.street, b.number].filter(Boolean).join(', ');
  const parts = [street, b.complement, b.district].filter(Boolean).join(' · ');
  const city = b.city ? `${b.city}${b.state ? `/${b.state}` : ''}` : null;
  const full = [parts, city, b.zipCode ? formatZipCode(b.zipCode) : null].filter(Boolean);
  return full.length ? full.join(' — ') : null;
}

function VolumeGrid({ b }: { b: AdminBrokerageDetail }) {
  const items = [
    { label: 'Clientes', value: b.counts.clients },
    { label: 'Propostas', value: b.counts.proposals },
    { label: 'Apólices', value: b.counts.policies },
    { label: 'Vigentes', value: b.counts.activePolicies },
    { label: 'Sinistros', value: b.counts.claims },
    { label: 'Negociações', value: b.counts.deals },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {items.map((item) => (
        <div
          key={item.label}
          className="flex flex-col gap-1 rounded-2xl border border-forest-900/5 bg-forest-50/60 p-4"
        >
          <dt className="text-[10px] font-semibold tracking-widest text-forest-600 uppercase">
            {item.label}
          </dt>
          <dd className="font-display text-2xl font-light tracking-tight text-forest-950 tabular-nums">
            {formatInt(item.value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function PlanDialog({
  open,
  current,
  loading,
  onClose,
  onConfirm,
}: {
  open: boolean;
  current: PlanCode;
  loading: boolean;
  onClose: () => void;
  onConfirm: (plan: PlanCode) => void;
}) {
  const [plan, setPlan] = useState<PlanCode>(current);
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      onConfirm={() => onConfirm(plan)}
      title="Alterar plano"
      description="Os planos ainda não aplicam limites no MVP; a troca fica registrada na auditoria."
      confirmLabel="Salvar plano"
      loading={loading}
    >
      <Field label="Plano">
        <Select
          value={plan}
          onChange={(event) => setPlan(event.target.value as PlanCode)}
          options={PLAN_OPTIONS}
        />
      </Field>
    </ConfirmDialog>
  );
}

export function BrokerageDetail() {
  const { id } = useParams<{ id: string }>();
  const detail = useResourceDetail<AdminBrokerageDetail>(RESOURCES.adminBrokerages, id);
  const [dialog, setDialog] = useState<'status' | 'plan' | null>(null);

  const update = useResourceMutation<AdminBrokerageDetail, AdminBrokerageUpdateBody>(
    RESOURCES.adminBrokerages,
    (body) => ({ path: `/admin/brokerages/${id}`, method: 'PATCH', body }),
    {
      alsoInvalidate: [RESOURCES.adminMetrics, RESOURCES.adminAuditLogs],
      onSuccess: (data, body) => {
        setDialog(null);
        if (body.status) {
          toast.success(
            body.status === 'SUSPENDED'
              ? `${data.name} foi suspensa. Os membros perderam o acesso.`
              : `${data.name} foi reativada.`,
          );
        } else if (body.plan) {
          toast.success(`Plano de ${data.name} alterado para ${planName(body.plan)}.`);
        }
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  if (detail.error && !detail.data) {
    return (
      <>
        <BackLink href="/admin/brokerages">Corretoras</BackLink>
        <DetailError
          error={detail.error}
          backHref="/admin/brokerages"
          backLabel="Voltar às corretoras"
          onRetry={() => detail.refetch()}
        />
      </>
    );
  }
  const b = detail.data;
  if (!b) return <DetailSkeleton />;

  const suspended = b.status === 'SUSPENDED';
  const filterLink = (path: string) => `${path}?brokerageId=${b.id}`;

  return (
    <div className="animate-rise">
      <BackLink href="/admin/brokerages">Corretoras</BackLink>
      <PageHeader
        eyebrow="Corretora"
        title={b.name}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span>{b.legalName}</span>
            <span className="font-mono text-base text-forest-600">{formatDocument(b.cnpj)}</span>
            <BrokerageStatusBadge status={b.status} />
            <PlanBadge plan={b.plan} />
          </span>
        }
        actions={
          <>
            <Button variant="secondary" icon="lucide:crown" onClick={() => setDialog('plan')}>
              Alterar plano
            </Button>
            {suspended ? (
              <Button variant="dark" icon="lucide:power" onClick={() => setDialog('status')}>
                Reativar
              </Button>
            ) : (
              <Button variant="danger" icon="lucide:ban" onClick={() => setDialog('status')}>
                Suspender
              </Button>
            )}
          </>
        }
      />

      {suspended && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-danger-200 bg-danger-50 p-4 text-sm text-danger-700">
          <Icon name="solar:shield-warning-linear" size={20} className="mt-0.5 shrink-0" />
          <p>
            Corretora suspensa: os membros veem a tela “Corretora suspensa” e a API recusa as
            operações com <span className="font-mono">403 BROKERAGE_SUSPENDED</span>. Os dados
            continuam preservados.
          </p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader title="Dados cadastrais" />
            <DetailList
              items={[
                { label: 'Nome fantasia', value: b.name },
                { label: 'Razão social', value: b.legalName },
                { label: 'CNPJ', value: formatDocument(b.cnpj), mono: true },
                { label: 'Código SUSEP', value: b.susepCode, mono: true },
                { label: 'E-mail', value: b.email },
                { label: 'Telefone', value: b.phone ? formatPhone(b.phone) : null, mono: true },
                { label: 'Endereço', value: address(b), wide: true },
                { label: 'Identificador', value: b.slug, mono: true },
                { label: 'Criada em', value: formatDate(b.createdAt), mono: true },
                {
                  label: 'Última atividade',
                  value: b.lastActivityAt ? formatDateTime(b.lastActivityAt) : null,
                  mono: true,
                },
                { label: 'Atualizada em', value: formatDateTime(b.updatedAt), mono: true },
              ]}
            />
          </Card>
          <Card>
            <CardHeader
              title="Volume da carteira"
              description="Contagens de toda a corretora (somente leitura)."
            />
            <VolumeGrid b={b} />
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader title="Proprietário" />
            {b.owner ? (
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium text-forest-950">{b.owner.name}</span>
                <span className="text-sm break-all text-forest-700">{b.owner.email}</span>
              </div>
            ) : (
              <p className="text-sm text-forest-600">Sem proprietário ativo.</p>
            )}
          </Card>
          <Card>
            <CardHeader
              title="Equipe"
              description={`${formatInt(b.counts.members)} membro(s) · ${formatInt(b.counts.pendingInvitations)} convite(s) pendente(s)`}
            />
            <ul className="flex flex-col divide-y divide-forest-900/5">
              {TENANT_ROLES.map((role) => (
                <li key={role} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="text-forest-800">{ROLE_LABELS[role]}</span>
                  <span className="font-mono text-forest-950">
                    {formatInt(b.membersByRole[role] ?? 0)}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Consultar" />
            <div className="flex flex-col gap-4">
              <ArrowLink href={filterLink('/admin/users')}>Usuários</ArrowLink>
              <ArrowLink href={filterLink('/admin/entities')}>Entidades</ArrowLink>
              <ArrowLink href={filterLink('/admin/audit-logs')}>Auditoria</ArrowLink>
            </div>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={dialog === 'status'}
        onClose={() => setDialog(null)}
        onConfirm={() => update.mutate({ status: suspended ? 'ACTIVE' : 'SUSPENDED' })}
        title={suspended ? 'Reativar corretora?' : 'Suspender corretora?'}
        description={
          suspended
            ? `Os membros de ${b.name} voltam a acessar a corretora imediatamente.`
            : `Os ${formatInt(b.counts.members)} membro(s) de ${b.name} perdem o acesso na próxima ação e passam a ver a tela "Corretora suspensa". Nenhum dado é apagado.`
        }
        confirmLabel={suspended ? 'Reativar' : 'Suspender'}
        tone={suspended ? 'default' : 'danger'}
        loading={update.isPending}
      />
      {dialog === 'plan' && (
        <PlanDialog
          open
          current={b.plan}
          loading={update.isPending}
          onClose={() => setDialog(null)}
          onConfirm={(plan) => (plan === b.plan ? setDialog(null) : update.mutate({ plan }))}
        />
      )}
    </div>
  );
}
