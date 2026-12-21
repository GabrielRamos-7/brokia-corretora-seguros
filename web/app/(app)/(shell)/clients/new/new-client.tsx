'use client';

import { BackLink, NoAccess } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { usePermissions } from '@/hooks/use-permissions';
import { ClientForm } from '../client-form';

export function NewClient() {
  const { can } = usePermissions();
  if (!can('client', 'create')) return <NoAccess />;
  return (
    <div className="mx-auto max-w-5xl animate-rise">
      <BackLink href="/clients">Clientes</BackLink>
      <PageHeader
        eyebrow="Cadastro"
        title={
          <>
            Novo <span className="text-forest-800">cliente</span>
          </>
        }
        description="Só nome e documento são obrigatórios; o restante pode ser completado depois."
      />
      <ClientForm />
    </div>
  );
}
