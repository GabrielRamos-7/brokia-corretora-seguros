'use client';

// Auditoria global (PRD, seção 9.19): registros de todas as corretoras e as ações de plataforma
// (bloqueios, suspensões, consultas do superadmin). Aceita `?brokerageId=` vindo do detalhe da
// corretora.
import { BrokerageFilterChip } from '@/components/admin/brokerage-filter-chip';
import { AuditLogsView } from '@/components/domain/audit/audit-logs-view';
import { PageHeader } from '@/components/layout/page-header';

export function PlatformAudit() {
  return (
    <AuditLogsView
      scope="platform"
      header={
        <PageHeader
          eyebrow="Operação"
          title={
            <>
              Auditoria <span className="text-forest-800">da plataforma</span>
            </>
          }
          description="Tudo o que foi feito em todas as corretoras e pelo superadmin, do mais recente ao mais antigo."
        />
      }
      trailing={(params, rows) =>
        params.filters.brokerageId ? (
          <BrokerageFilterChip
            name={rows.find((r) => r.brokerage?.id === params.filters.brokerageId)?.brokerage?.name}
            onClear={() => params.setFilter('brokerageId', '')}
          />
        ) : undefined
      }
    />
  );
}
