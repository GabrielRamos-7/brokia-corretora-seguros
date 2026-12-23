'use client';

// Peças comuns do log de auditoria (PRD, seção 8.20): colunas da tabela e o painel de detalhe com
// as alterações `{ before, after }`. Usadas em /settings/audit (corretora) e /admin/audit-logs
// (global, com a coluna da corretora).
import type { AdminAuditLogResponse, AuditLogResponse } from '@brokia/shared';
import type { Column } from '@/components/data/data-table';
import { Badge } from '@/components/ui/badge';
import { Drawer } from '@/components/ui/dialog';
import { DetailList } from '@/components/ui/detail-list';
import { ACTOR_TYPE_LABELS, auditActionLabel, auditEntityLabel } from '@/lib/audit';
import { formatDateTime } from '@/lib/format';

/** Registro da corretora ou da auditoria global (que traz a corretora). */
export type AuditLogRow = AuditLogResponse & { brokerage?: AdminAuditLogResponse['brokerage'] };

function ActorCell({ log }: { log: AuditLogResponse }) {
  if (!log.actor) {
    return <span className="text-forest-600">{ACTOR_TYPE_LABELS[log.actorType]}</span>;
  }
  return (
    <span className="flex min-w-0 flex-col">
      <span className="flex items-center gap-2">
        <span className="truncate">{log.actor.name}</span>
        {log.actorType === 'superadmin' && <Badge tone="forest">Superadmin</Badge>}
      </span>
      <span className="truncate text-xs font-normal text-forest-600">{log.actor.email}</span>
    </span>
  );
}

export function auditColumns<T extends AuditLogResponse>(
  options: { brokerage?: (log: T) => string | null } = {},
): Column<T>[] {
  const columns: Column<T>[] = [
    {
      key: 'createdAt',
      header: 'Quando',
      cell: (log) => (
        <span className="font-mono text-xs whitespace-nowrap text-forest-800">
          {formatDateTime(log.createdAt)}
        </span>
      ),
    },
    {
      key: 'action',
      header: 'Ação',
      cell: (log) => (
        <span className="flex min-w-0 flex-col">
          <span>{auditActionLabel(log.action)}</span>
          <span className="truncate font-mono text-xs font-normal text-forest-600">
            {log.action}
          </span>
        </span>
      ),
    },
    // Mostra o final do ID: os UUID v7 começam pelo instante de criação e se repetem no início.
    {
      key: 'entity',
      header: 'Registro',
      hideBelow: 'lg',
      cell: (log) => (
        <span className="flex min-w-0 flex-col">
          <span>{auditEntityLabel(log.entityType)}</span>
          {log.entityId && (
            <span className="truncate font-mono text-xs text-forest-600" title={log.entityId}>
              …{log.entityId.slice(-8)}
            </span>
          )}
        </span>
      ),
    },
    { key: 'actor', header: 'Quem', cell: (log) => <ActorCell log={log} /> },
  ];
  if (options.brokerage) {
    const brokerage = options.brokerage;
    columns.splice(3, 0, {
      key: 'brokerage',
      header: 'Corretora',
      hideBelow: 'xl',
      cell: (log) => brokerage(log) ?? <span className="text-forest-600">Plataforma</span>,
    });
  }
  return columns;
}

interface ChangeRow {
  field: string;
  before: unknown;
  after: unknown;
}

function changeRows(changes: unknown): ChangeRow[] | null {
  if (!changes || typeof changes !== 'object') return null;
  const { before, after } = changes as { before?: unknown; after?: unknown };
  const isRecord = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === 'object' && !Array.isArray(v);
  if (!isRecord(before) && !isRecord(after)) return null;
  const b = isRecord(before) ? before : {};
  const a = isRecord(after) ? after : {};
  const fields = [...new Set([...Object.keys(b), ...Object.keys(a)])];
  return fields.map((field) => ({ field, before: b[field], after: a[field] }));
}

function show(value: unknown): string {
  if (value === undefined || value === null || value === '') return '—';
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}

function Changes({ changes }: { changes: unknown }) {
  if (changes === null || changes === undefined) {
    return <p className="text-sm text-forest-600">Esta ação não registrou alterações de campos.</p>;
  }
  const rows = changeRows(changes);
  if (!rows) {
    return (
      <pre className="overflow-x-auto rounded-2xl border border-forest-900/5 bg-forest-50 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap text-forest-900">
        {JSON.stringify(changes, null, 2)}
      </pre>
    );
  }
  return (
    <div className="overflow-hidden rounded-2xl border border-forest-900/5">
      <table className="w-full text-left text-sm">
        <thead className="bg-forest-50">
          <tr>
            {['Campo', 'Antes', 'Depois'].map((h) => (
              <th
                key={h}
                scope="col"
                className="px-4 py-3 text-[10px] font-semibold tracking-widest text-forest-600 uppercase"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-forest-900/5">
          {rows.map((row) => (
            <tr key={row.field} className="align-top">
              <td className="px-4 py-3 font-mono text-xs text-forest-800">{row.field}</td>
              <td className="px-4 py-3 font-mono text-xs break-all text-danger-700">
                {show(row.before)}
              </td>
              <td className="px-4 py-3 font-mono text-xs break-all text-emerald-700">
                {show(row.after)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AuditLogDrawer({
  log,
  open,
  onClose,
}: {
  log: AuditLogRow | null;
  open: boolean;
  onClose: () => void;
}) {
  const brokerage = log?.brokerage;
  return (
    <Drawer open={open} onClose={onClose} title="Registro de auditoria">
      {log && (
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-2">
            <p className="font-display text-2xl font-light tracking-tight text-forest-950">
              {auditActionLabel(log.action)}
            </p>
            <p className="font-mono text-xs text-forest-600">{log.action}</p>
          </div>
          <DetailList
            items={[
              { label: 'Quando', value: formatDateTime(log.createdAt), mono: true },
              { label: 'Origem', value: ACTOR_TYPE_LABELS[log.actorType] },
              {
                label: 'Quem',
                value: log.actor ? `${log.actor.name} (${log.actor.email})` : null,
                wide: true,
              },
              ...(brokerage !== undefined
                ? [{ label: 'Corretora', value: brokerage?.name ?? 'Plataforma', wide: true }]
                : []),
              { label: 'Registro', value: auditEntityLabel(log.entityType) },
              { label: 'ID do registro', value: log.entityId, mono: true },
              { label: 'IP', value: log.ip, mono: true },
              { label: 'Requisição', value: log.requestId, mono: true },
              { label: 'Navegador', value: log.userAgent, wide: true },
            ]}
          />
          <section className="flex flex-col gap-3">
            <h3 className="text-[10px] font-semibold tracking-widest text-forest-600 uppercase">
              Alterações
            </h3>
            <Changes changes={log.changes} />
          </section>
        </div>
      )}
    </Drawer>
  );
}
