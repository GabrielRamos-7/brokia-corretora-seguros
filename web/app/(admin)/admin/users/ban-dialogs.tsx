'use client';

// Bloquear e desbloquear usuário (PRD, seção 9.19). Bloquear revoga todas as sessões na hora; o
// fim é opcional (sem data = por tempo indeterminado) e precisa estar no futuro.
import { useState } from 'react';
import type { AdminUserBanBody, AdminUserItem } from '@brokia/shared';
import { DateInput } from '@/components/forms/date-input';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useResourceMutation } from '@/hooks/use-resource';
import { ApiError, errorMessage } from '@/lib/api-error';
import { todayDateOnly } from '@/lib/format';
import { RESOURCES } from '@/lib/query-client';

/** Fim do dia escolhido em São Paulo (UTC−3, sem horário de verão desde 2019). */
function endOfDaySaoPaulo(date: string): string {
  return `${date}T23:59:59-03:00`;
}

export function BanUserDialog({ user, onClose }: { user: AdminUserItem; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const [until, setUntil] = useState('');
  const [touched, setTouched] = useState(false);
  const ban = useResourceMutation<AdminUserItem, AdminUserBanBody>(
    RESOURCES.adminUsers,
    (body) => ({ path: `/admin/users/${user.id}/ban`, method: 'POST', body }),
    {
      alsoInvalidate: [RESOURCES.adminMetrics, RESOURCES.adminAuditLogs],
      onSuccess: () => {
        toast.success(`${user.name} foi bloqueado(a) e as sessões foram encerradas.`);
        onClose();
      },
    },
  );
  const trimmed = reason.trim();
  const reasonError =
    touched && trimmed.length < 3 ? 'Explique o motivo (mínimo de 3 caracteres).' : undefined;
  const apiError = ban.error instanceof ApiError ? errorMessage(ban.error) : undefined;

  return (
    <ConfirmDialog
      open
      onClose={onClose}
      onConfirm={() => {
        setTouched(true);
        if (trimmed.length < 3) return;
        ban.mutate({ reason: trimmed, expiresAt: until ? endOfDaySaoPaulo(until) : null });
      }}
      title="Bloquear usuário?"
      description={`${user.name} (${user.email}) perde o acesso imediatamente: as ${user.activeSessions} sessão(ões) ativa(s) são encerradas.`}
      confirmLabel="Bloquear"
      tone="danger"
      loading={ban.isPending}
    >
      <div className="flex flex-col gap-5">
        <Field label="Motivo" error={reasonError} hint="Fica registrado na auditoria.">
          <Textarea
            value={reason}
            maxLength={500}
            rows={3}
            onChange={(event) => setReason(event.target.value)}
            onBlur={() => setTouched(true)}
          />
        </Field>
        <Field label="Bloquear até" optional hint="Sem data, o bloqueio vale até ser desfeito.">
          <DateInput
            value={until}
            min={todayDateOnly()}
            onChange={(event) => setUntil(event.target.value)}
          />
        </Field>
        {apiError && (
          <p role="alert" className="text-sm text-danger-700">
            {apiError}
          </p>
        )}
      </div>
    </ConfirmDialog>
  );
}

export function UnbanUserDialog({ user, onClose }: { user: AdminUserItem; onClose: () => void }) {
  const unban = useResourceMutation<AdminUserItem, void>(
    RESOURCES.adminUsers,
    () => ({ path: `/admin/users/${user.id}/unban`, method: 'POST' }),
    {
      alsoInvalidate: [RESOURCES.adminMetrics, RESOURCES.adminAuditLogs],
      onSuccess: () => {
        toast.success(`${user.name} foi desbloqueado(a).`);
        onClose();
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );
  return (
    <ConfirmDialog
      open
      onClose={onClose}
      onConfirm={() => unban.mutate()}
      title="Desbloquear usuário?"
      description={`${user.name} (${user.email}) volta a poder entrar na plataforma.`}
      confirmLabel="Desbloquear"
      loading={unban.isPending}
    />
  );
}
