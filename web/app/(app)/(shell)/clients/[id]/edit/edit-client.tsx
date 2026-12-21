'use client';

import { useParams } from 'next/navigation';
import type { ClientResponse } from '@brokia/shared';
import { BackLink, DetailError, DetailSkeleton, NoAccess } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { usePermissions } from '@/hooks/use-permissions';
import { useResourceDetail } from '@/hooks/use-resource';
import { RESOURCES } from '@/lib/query-client';
import { ClientForm } from '../../client-form';

export function EditClient() {
  const { id } = useParams<{ id: string }>();
  const { can } = usePermissions();
  const client = useResourceDetail<ClientResponse>(RESOURCES.clients, id);

  if (!can('client', 'update')) return <NoAccess />;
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

  return (
    <div className="mx-auto max-w-5xl animate-rise">
      <BackLink href={`/clients/${id}`}>{client.data.name}</BackLink>
      <PageHeader
        eyebrow="Cadastro"
        title={
          <>
            Editar <span className="text-forest-800">cliente</span>
          </>
        }
      />
      {/* key: recarregar o cliente recria o formulário com os dados novos */}
      <ClientForm key={client.data.updatedAt} client={client.data} />
    </div>
  );
}
