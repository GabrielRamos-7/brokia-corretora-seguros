'use client';

// Detalhe do cliente (PRD, seção 12.3) com as abas Dados, Itens cobertos, Propostas, Apólices,
// Sinistros e Anexos. A aba Dados abre com o cartão de resumo com IA.
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { PERSON_TYPE_LABELS, type ClientResponse } from '@brokia/shared';
import { AiSummaryCard } from '@/components/ai/ai-summary-card';
import { AttachmentsPanel } from '@/components/domain/attachments-panel';
import { ClientClaimsTable } from '@/components/domain/post-sale/post-sale-tables';
import {
  ClientPoliciesTable,
  ClientProposalsTable,
} from '@/components/domain/client-records-tables';
import { CoveredItemDrawer } from '@/components/domain/covered-items/covered-item-drawer';
import { CoveredItemsTable } from '@/components/domain/covered-items/covered-items-table';
import { RecordActions } from '@/components/domain/record-actions';
import { RecordStatusBadge } from '@/components/domain/record-status';
import { BackLink, DetailError, DetailSkeleton } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { ButtonLink } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { DetailList } from '@/components/ui/detail-list';
import { TabPanel, Tabs } from '@/components/ui/tabs';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceDetail } from '@/hooks/use-resource';
import {
  formatDate,
  formatDateOnly,
  formatPersonDocument,
  formatPhone,
  formatZipCode,
} from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';

type Tab = 'data' | 'items' | 'proposals' | 'policies' | 'claims' | 'attachments';
const TABS: Tab[] = ['data', 'items', 'proposals', 'policies', 'claims', 'attachments'];
const TAB_ID = 'client';

function addressLine(c: ClientResponse): string {
  const first = [c.street, c.number].filter(Boolean).join(', ');
  return [first, c.complement].filter(Boolean).join(' — ');
}

function Summary({ client }: { client: ClientResponse }) {
  const counts = [
    { label: 'Itens cobertos', value: client.counts.coveredItems },
    { label: 'Propostas', value: client.counts.proposals },
    { label: 'Apólices', value: client.counts.policies },
    { label: 'Sinistros', value: client.counts.claims },
    { label: 'Negociações', value: client.counts.deals },
    { label: 'Anexos', value: client.counts.attachments },
  ];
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
            Produtor responsável
          </p>
          <p className="mt-1 text-base font-medium">
            {client.producer ? client.producer.name : 'Direto da corretora'}
          </p>
          {client.agent && (
            <p className="mt-0.5 text-sm text-forest-200">Agente: {client.agent.name}</p>
          )}
        </div>
        <ul className="grid grid-cols-2 gap-3 border-t border-white/10 pt-6">
          {counts.map((count) => (
            <li
              key={count.label}
              className="rounded-xl border border-white/5 bg-white/5 px-3 py-2.5"
            >
              <span className="block font-display text-2xl font-light">{count.value}</span>
              <span className="text-[10px] font-medium tracking-wider text-forest-200 uppercase">
                {count.label}
              </span>
            </li>
          ))}
        </ul>
        <dl className="grid grid-cols-2 gap-3 border-t border-white/10 pt-6 text-sm">
          <div>
            <dt className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
              Cadastrado em
            </dt>
            <dd className="mt-1 font-mono">{formatDate(client.createdAt)}</dd>
          </div>
          <div>
            <dt className="text-[10px] font-semibold tracking-widest text-forest-300 uppercase">
              Atualizado em
            </dt>
            <dd className="mt-1 font-mono">{formatDate(client.updatedAt)}</dd>
          </div>
        </dl>
      </div>
    </aside>
  );
}

function DataTab({ client }: { client: ClientResponse }) {
  const isCompany = client.type === 'COMPANY';
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="flex flex-col gap-6">
        <AiSummaryCard resource={RESOURCES.clients} id={client.id} subject="do cliente" />
        <Card>
          <CardHeader title="Identificação" />
          <DetailList
            items={[
              { label: isCompany ? 'Razão social' : 'Nome', value: client.name },
              {
                label: isCompany ? 'CNPJ' : 'CPF',
                value: formatPersonDocument(client.document, client.type),
                mono: true,
              },
              ...(isCompany
                ? [
                    { label: 'Nome fantasia', value: client.tradeName },
                    {
                      label: 'Inscrição estadual',
                      value: client.stateRegistration,
                      mono: true,
                    },
                  ]
                : [
                    {
                      label: 'Data de nascimento',
                      value: formatDateOnly(client.birthDate),
                      mono: true,
                    },
                    { label: 'Profissão', value: client.occupation },
                  ]),
            ]}
          />
        </Card>
        <Card>
          <CardHeader title="Contato" />
          <DetailList
            columns={3}
            items={[
              {
                label: 'E-mail',
                value: client.email && (
                  <a href={`mailto:${client.email}`} className="text-emerald-700 hover:underline">
                    {client.email}
                  </a>
                ),
              },
              { label: 'Telefone', value: formatPhone(client.phone), mono: true },
              { label: 'Celular', value: formatPhone(client.mobile), mono: true },
            ]}
          />
        </Card>
        <Card>
          <CardHeader title="Endereço" />
          <DetailList
            columns={3}
            items={[
              { label: 'Logradouro', value: addressLine(client) },
              { label: 'Bairro', value: client.district },
              {
                label: 'Cidade',
                value: client.city ? `${client.city}${client.state ? `/${client.state}` : ''}` : '',
              },
              { label: 'CEP', value: formatZipCode(client.zipCode), mono: true },
            ]}
          />
        </Card>
        {client.notes && (
          <Card>
            <CardHeader title="Observações" />
            <p className="text-sm leading-relaxed whitespace-pre-line text-forest-800">
              {client.notes}
            </p>
          </Card>
        )}
      </div>
      <Summary client={client} />
    </div>
  );
}

export function ClientDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { can } = usePermissions();
  const [creatingItem, setCreatingItem] = useState(false);
  const client = useResourceDetail<ClientResponse>(RESOURCES.clients, id);
  const requested = searchParams.get('tab') as Tab | null;
  const tab: Tab = requested && TABS.includes(requested) ? requested : 'data';

  const setTab = (next: Tab) => {
    router.replace(next === 'data' ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  };

  if (client.isPending) return <DetailSkeleton />;
  if (client.isError) {
    return (
      <DetailError
        error={client.error}
        backHref="/clients"
        backLabel="Voltar aos clientes"
        onRetry={() => client.refetch()}
      />
    );
  }
  const c = client.data;
  const canPropose = can('proposal', 'create') && c.status === 'ACTIVE';

  return (
    <div className="animate-rise">
      <BackLink href="/clients">Clientes</BackLink>
      <PageHeader
        eyebrow={PERSON_TYPE_LABELS[c.type]}
        title={c.name}
        description={
          <span className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-base text-forest-700">
              {formatPersonDocument(c.document, c.type)}
            </span>
            <RecordStatusBadge status={c.status} />
            {c.tradeName && <span className="text-base text-forest-700">{c.tradeName}</span>}
          </span>
        }
        actions={
          <>
            <RecordActions
              resource={RESOURCES.clients}
              path={`/clients/${c.id}`}
              status={c.status}
              noun={{ article: 'o', name: 'cliente' }}
              canToggle={can('client', 'update')}
              canDelete={can('client', 'delete')}
              inactivateHint="Clientes inativos continuam nos registros antigos, mas não recebem novas propostas nem negociações."
              onDeleted={() => router.push('/clients')}
            />
            {can('client', 'update') && (
              <ButtonLink href={`/clients/${c.id}/edit`} variant="ghost" icon="lucide:pencil">
                Editar
              </ButtonLink>
            )}
            {canPropose && (
              <ButtonLink
                href={`/proposals/new?clientId=${c.id}`}
                variant="dark"
                icon="lucide:file-pen-line"
              >
                Nova proposta
              </ButtonLink>
            )}
          </>
        }
      />

      <Tabs<Tab>
        idPrefix={TAB_ID}
        label="Seções do cliente"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'data', label: 'Dados' },
          { value: 'items', label: 'Itens cobertos', count: c.counts.coveredItems },
          { value: 'proposals', label: 'Propostas', count: c.counts.proposals },
          { value: 'policies', label: 'Apólices', count: c.counts.policies },
          { value: 'claims', label: 'Sinistros', count: c.counts.claims },
          { value: 'attachments', label: 'Anexos', count: c.counts.attachments },
        ]}
        className="mb-6"
      />

      <TabPanel idPrefix={TAB_ID} value={tab}>
        {tab === 'data' && <DataTab client={c} />}
        {tab === 'items' && (
          <CoveredItemsTable
            clientId={c.id}
            canCreate={can('coveredItem', 'create')}
            onCreate={() => setCreatingItem(true)}
          />
        )}
        {tab === 'proposals' && <ClientProposalsTable clientId={c.id} canCreate={canPropose} />}
        {tab === 'policies' && <ClientPoliciesTable clientId={c.id} />}
        {tab === 'claims' && <ClientClaimsTable clientId={c.id} />}
        {tab === 'attachments' && (
          <AttachmentsPanel
            ownerType="CLIENT"
            ownerId={c.id}
            canUpload={can('client', 'update')}
            description="Documentos do cliente: RG, CNH, comprovantes, contratos e fotos."
          />
        )}
      </TabPanel>

      <CoveredItemDrawer
        open={creatingItem}
        onClose={() => setCreatingItem(false)}
        clientId={c.id}
        onSaved={() => setTab('items')}
      />
    </div>
  );
}
