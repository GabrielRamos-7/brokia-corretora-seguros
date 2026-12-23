'use client';

// Detalhe do sinistro (PRD, seções 8.10 e 12.3): dados da ocorrência e do item, valores
// (reclamado, aprovado, franquia, pago), histórico com as transições e as notas, campo para nova
// nota e anexos. Transições e edição ficam em ClaimActions. O resumo com IA chega na sprint de IA.
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import {
  CLAIM_FINAL_STATUSES,
  CLAIM_STATUS_LABELS,
  COVERED_ITEM_TYPE_LABELS,
  claimNoteBodySchema,
  type ClaimHistoryResponse,
  type ClaimResponse,
} from '@brokia/shared';
import { AiSummaryCard } from '@/components/ai/ai-summary-card';
import { AttachmentsPanel } from '@/components/domain/attachments-panel';
import { COVERED_ITEM_ICONS } from '@/components/domain/covered-items/fields';
import { ClaimStatusBadge, statusTone } from '@/components/domain/status-badge';
import { StatusTimeline, type TimelineStep } from '@/components/domain/status-timeline';
import { BackLink, DetailError, DetailSkeleton } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { DetailList } from '@/components/ui/detail-list';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { TabPanel, Tabs } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceDetail } from '@/hooks/use-resource';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/api-error';
import { translateKnownMessage } from '@/lib/api-messages';
import { formatDateOnly, formatDateTime, formatMoney } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';
import { ClaimActions } from './claim-actions';

type Tab = 'summary' | 'attachments';
const TABS: Tab[] = ['summary', 'attachments'];
const TAB_ID = 'claim';

/** Histórico (mais recente primeiro) como linha do tempo: transições e notas. */
function historySteps(history: ClaimHistoryResponse[]): TimelineStep[] {
  return history.map((entry, index) => {
    const author = entry.user?.name ?? 'Sistema';
    if (!entry.toStatus) {
      return {
        key: entry.id,
        label: `Nota de ${author}`,
        state: 'note',
        date: formatDateTime(entry.createdAt),
        description: <span className="whitespace-pre-line">{entry.note}</span>,
      };
    }
    const negative = statusTone(entry.toStatus) === 'danger';
    return {
      key: entry.id,
      label: entry.fromStatus ? `${CLAIM_STATUS_LABELS[entry.toStatus]}` : `Sinistro comunicado`,
      state: negative ? 'failed' : index === 0 ? 'current' : 'done',
      date: formatDateTime(entry.createdAt),
      description: (
        <span className="flex flex-col gap-1">
          <span className="text-forest-600">
            {entry.fromStatus
              ? `${CLAIM_STATUS_LABELS[entry.fromStatus]} → ${CLAIM_STATUS_LABELS[entry.toStatus]} · ${author}`
              : `Aberto por ${author}`}
          </span>
          {entry.note && <span className="whitespace-pre-line">{entry.note}</span>}
        </span>
      ),
    };
  });
}

function NoteComposer({ claimId }: { claimId: string }) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async () => {
    const parsed = claimNoteBodySchema.safeParse({ note });
    if (!parsed.success) {
      setError(
        note.trim()
          ? translateKnownMessage(parsed.error.issues[0]?.message ?? 'Valor inválido.')
          : 'Escreva a nota.',
      );
      return;
    }
    setPending(true);
    try {
      await api(`/claims/${claimId}/notes`, { method: 'POST', body: parsed.data });
      await queryClient.invalidateQueries({ queryKey: [RESOURCES.claims] });
      setNote('');
      setError(null);
      toast.success('Nota adicionada ao histórico.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="flex flex-col gap-3 border-b border-forest-900/5 pb-6"
    >
      <Field label="Nova nota" error={error ?? undefined}>
        <Textarea
          rows={3}
          value={note}
          placeholder="Contato com o regulador, documentos enviados, retorno do cliente..."
          onChange={(event) => {
            setNote(event.target.value);
            setError(null);
          }}
        />
      </Field>
      <Button
        type="submit"
        variant="secondary"
        size="sm"
        icon="lucide:message-square"
        loading={pending}
        className="self-end"
      >
        Adicionar nota
      </Button>
    </form>
  );
}

function SummaryTab({ claim: c, canNote }: { claim: ClaimResponse; canNote: boolean }) {
  const item = c.policyItem.coveredItem;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <AiSummaryCard resource={RESOURCES.claims} id={c.id} subject="do sinistro" />
        <Card>
          <CardHeader title="Ocorrência" />
          <DetailList
            columns={3}
            items={[
              { label: 'Data da ocorrência', value: formatDateOnly(c.occurrenceDate), mono: true },
              { label: 'Comunicado em', value: formatDateOnly(c.reportedDate), mono: true },
              { label: 'Local', value: c.location },
              { label: 'Descrição', value: c.description, wide: true },
            ]}
          />
        </Card>

        <Card>
          <CardHeader title="Item e apólice" />
          <div className="mb-6 flex items-start gap-3 rounded-tile border border-forest-900/5 bg-forest-50/50 p-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-forest-900/5 bg-white text-forest-600">
              <Icon name={COVERED_ITEM_ICONS[item.type]} size={20} />
            </span>
            <div className="min-w-0">
              <Link
                href={`/covered-items/${item.id}`}
                className="text-sm font-medium text-forest-950 hover:text-emerald-700"
              >
                {item.description}
              </Link>
              <p className="text-xs text-forest-600">
                {COVERED_ITEM_TYPE_LABELS[item.type]}
                {item.identifier && (
                  <>
                    {' · '}
                    <span className="font-mono">{item.identifier}</span>
                  </>
                )}
              </p>
            </div>
          </div>
          <DetailList
            columns={3}
            items={[
              {
                label: 'Apólice',
                value: (
                  <Link
                    href={`/policies/${c.policy.id}`}
                    className="font-mono text-emerald-700 hover:underline"
                  >
                    {c.policy.policyNumber}
                  </Link>
                ),
              },
              {
                label: 'Cliente',
                value: (
                  <Link
                    href={`/clients/${c.client.id}`}
                    className="text-emerald-700 hover:underline"
                  >
                    {c.client.name}
                  </Link>
                ),
              },
              { label: 'Seguradora', value: c.insurer.name },
              { label: 'Ramo', value: `${c.line.name} (${c.line.code})` },
              { label: 'Nº na seguradora', value: c.insurerClaimNumber, mono: true },
            ]}
          />
        </Card>

        <Card>
          <CardHeader title="Valores" description="Informados pela seguradora a cada etapa." />
          <DetailList
            columns={3}
            items={[
              { label: 'Reclamado', value: formatMoney(c.claimedAmount), mono: true },
              { label: 'Aprovado', value: formatMoney(c.approvedAmount), mono: true },
              { label: 'Franquia', value: formatMoney(c.deductibleAmount), mono: true },
              { label: 'Pago', value: formatMoney(c.paidAmount), mono: true },
              { label: 'Data do pagamento', value: formatDateOnly(c.paidDate), mono: true },
              {
                label: 'Encerrado em',
                value: c.closedAt ? formatDateTime(c.closedAt) : null,
                mono: true,
              },
            ]}
          />
        </Card>
      </div>

      <Card className="lg:sticky lg:top-24">
        <CardHeader
          title="Histórico"
          description="Transições de status e notas do atendimento, das mais recentes."
        />
        <div className="flex flex-col gap-6">
          {canNote && <NoteComposer claimId={c.id} />}
          <StatusTimeline label="Histórico do sinistro" steps={historySteps(c.history)} />
        </div>
      </Card>
    </div>
  );
}

export function ClaimDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { can } = usePermissions();
  const claim = useResourceDetail<ClaimResponse>(RESOURCES.claims, id);
  const requested = searchParams.get('tab') as Tab | null;
  const tab: Tab = requested && TABS.includes(requested) ? requested : 'summary';

  const setTab = (next: Tab) => {
    router.replace(next === 'summary' ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  };

  if (claim.isPending) return <DetailSkeleton />;
  if (claim.isError) {
    return (
      <DetailError
        error={claim.error}
        backHref="/claims"
        backLabel="Voltar aos sinistros"
        onRetry={() => claim.refetch()}
      />
    );
  }
  const c = claim.data;
  const canNote = can('claim', 'add-note');
  const finished = CLAIM_FINAL_STATUSES.includes(c.status);

  return (
    <div className="animate-rise">
      <BackLink href="/claims">Sinistros</BackLink>
      <PageHeader
        eyebrow="Sinistro"
        title={<span className="font-mono tracking-tight">{c.number}</span>}
        description={
          <span className="flex flex-wrap items-center gap-3">
            <Link
              href={`/clients/${c.client.id}`}
              className="text-base text-forest-800 hover:text-emerald-700"
            >
              {c.client.name}
            </Link>
            <ClaimStatusBadge status={c.status} />
            <Link
              href={`/policies/${c.policy.id}`}
              className="font-mono text-base text-forest-700 hover:text-emerald-700"
            >
              {c.policy.policyNumber}
            </Link>
          </span>
        }
        actions={<ClaimActions claim={c} />}
      />

      {c.status === 'DENIED' && c.deniedReason && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-danger-200 bg-danger-50 p-4 text-sm text-danger-700">
          <Icon name="lucide:circle-alert" size={18} className="mt-0.5 shrink-0 text-danger-600" />
          <div className="leading-relaxed">
            <b>Negado pela seguradora:</b> {c.deniedReason}
          </div>
        </div>
      )}
      {c.status === 'PENDING_DOCUMENTS' && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-warning-200 bg-warning-50 p-4 text-sm text-warning-800">
          <Icon
            name="lucide:triangle-alert"
            size={18}
            className="mt-0.5 shrink-0 text-warning-600"
          />
          <div className="leading-relaxed">
            A seguradora aguarda documentos. Anexe-os na aba <b>Anexos</b> e use{' '}
            <b>Documentos entregues</b> para voltar à regulação.
          </div>
        </div>
      )}
      {finished && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-forest-900/5 bg-forest-50 p-4 text-sm text-forest-800">
          <Icon name="lucide:lock" size={18} className="mt-0.5 shrink-0 text-forest-600" />
          <div className="leading-relaxed">
            Sinistro {c.status === 'WITHDRAWN' ? 'encerrado por desistência' : 'encerrado'}
            {c.closedAt && <> em {formatDateTime(c.closedAt)}</>}. Ele não muda mais, mas aceita
            notas e anexos para o registro do atendimento.
          </div>
        </div>
      )}

      <Tabs<Tab>
        idPrefix={TAB_ID}
        label="Seções do sinistro"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'summary', label: 'Resumo' },
          { value: 'attachments', label: 'Anexos' },
        ]}
        className="mb-6"
      />

      <TabPanel idPrefix={TAB_ID} value={tab}>
        {tab === 'summary' && <SummaryTab claim={c} canNote={canNote} />}
        {tab === 'attachments' && (
          <AttachmentsPanel
            ownerType="CLAIM"
            ownerId={c.id}
            canUpload={canNote}
            description="Boletim de ocorrência, fotos, orçamentos, laudos e correspondências da seguradora."
          />
        )}
      </TabPanel>
    </div>
  );
}
