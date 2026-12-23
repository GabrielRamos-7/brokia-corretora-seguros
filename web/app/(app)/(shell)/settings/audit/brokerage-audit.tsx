'use client';

// Auditoria da corretora (PRD, seções 8.20 e 12.3): owner e admin consultam o que foi feito na
// corretora ativa (GET /audit-logs). Os demais papéis veem "Acesso restrito".
import { AuditLogsView } from '@/components/domain/audit/audit-logs-view';
import { NoAccess } from '@/components/layout/detail-states';
import { PageHeader } from '@/components/layout/page-header';
import { usePermissions } from '@/hooks/use-permissions';

export function BrokerageAudit() {
  const { can } = usePermissions();
  if (!can('auditLog', 'read')) return <NoAccess />;
  return (
    <AuditLogsView
      scope="brokerage"
      header={
        <PageHeader
          eyebrow="Configurações"
          title={
            <>
              Auditoria <span className="text-forest-800">da corretora</span>
            </>
          }
          description="Quem fez o quê e quando: cadastros, mudanças de status, acessos e exportações. Os registros não podem ser alterados."
        />
      }
    />
  );
}
