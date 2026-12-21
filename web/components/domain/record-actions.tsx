'use client';

// Ações comuns dos cadastros: inativar/reativar (PATCH status) e excluir (DELETE), com
// confirmação. Os botões só aparecem com a permissão; a regra (vínculos, uso) é da API, e o 409
// "inative em vez de excluir" aparece como aviso.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import type { RecordStatus } from '@brokia/shared';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { toast } from '@/components/ui/toast';
import { useResourceMutation } from '@/hooks/use-resource';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/api-error';
import type { ResourceName } from '@/lib/query-client';

export interface RecordActionsProps {
  resource: ResourceName;
  /** Caminho do registro na API (ex.: `/clients/<id>`). */
  path: string;
  status: RecordStatus;
  /** Nome do registro com artigo, para as mensagens ("o cliente", "a seguradora"). */
  noun: { article: 'o' | 'a'; name: string };
  canToggle: boolean;
  canDelete: boolean;
  /** Efeito de inativar, mostrado na confirmação. */
  inactivateHint: ReactNode;
  onDeleted: () => void;
  alsoInvalidate?: ResourceName[];
  size?: 'sm' | 'md';
}

export function RecordActions({
  resource,
  path,
  status,
  noun,
  canToggle,
  canDelete,
  inactivateHint,
  onDeleted,
  alsoInvalidate = [],
  size = 'md',
}: RecordActionsProps) {
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState<'toggle' | 'delete' | null>(null);
  const active = status === 'ACTIVE';
  const subject = `${noun.article} ${noun.name}`;
  const Subject = subject.charAt(0).toUpperCase() + subject.slice(1);

  const toggle = useResourceMutation<unknown, RecordStatus>(
    resource,
    (next) => ({ path, method: 'PATCH', body: { status: next } }),
    {
      alsoInvalidate,
      onSuccess: (_data, next) => {
        setConfirm(null);
        toast.success(
          next === 'ACTIVE'
            ? `${Subject} foi reativad${noun.article}.`
            : `${Subject} foi inativad${noun.article}.`,
        );
      },
      onError: (error) => toast.error(errorMessage(error)),
    },
  );

  const remove = useMutation({
    mutationFn: () => api<void>(path, { method: 'DELETE' }),
    onSuccess: () => {
      setConfirm(null);
      toast.success(`${Subject} foi excluíd${noun.article}.`);
      onDeleted();
      // Depois de sair da tela: o detalhe some do cache e as listas recarregam.
      queryClient.removeQueries({ queryKey: [resource, 'detail'] });
      for (const name of [resource, ...alsoInvalidate]) {
        void queryClient.invalidateQueries({ queryKey: [name] });
      }
    },
    onError: (error) => {
      setConfirm(null);
      toast.error(errorMessage(error));
    },
  });

  if (!canToggle && !canDelete) return null;

  return (
    <>
      {canToggle && (
        <Button
          variant="ghost"
          size={size}
          icon="lucide:power"
          onClick={() => (active ? setConfirm('toggle') : toggle.mutate('ACTIVE'))}
          loading={toggle.isPending && confirm === null}
        >
          {active ? 'Inativar' : 'Reativar'}
        </Button>
      )}
      {canDelete && (
        <Button
          variant="ghost"
          size={size}
          icon="lucide:trash-2"
          onClick={() => setConfirm('delete')}
          className="text-danger-700 hover:bg-danger-50 hover:text-danger-700"
        >
          Excluir
        </Button>
      )}

      <ConfirmDialog
        open={confirm === 'toggle'}
        onClose={() => setConfirm(null)}
        onConfirm={() => toggle.mutate('INACTIVE')}
        loading={toggle.isPending}
        title={`Inativar ${noun.name}?`}
        description={inactivateHint}
        confirmLabel="Inativar"
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        onClose={() => setConfirm(null)}
        onConfirm={() => remove.mutate()}
        loading={remove.isPending}
        tone="danger"
        title={`Excluir ${noun.name}?`}
        description="A exclusão é definitiva e só é possível sem vínculos. Se houver, inative o cadastro em vez de excluir."
        confirmLabel="Excluir"
      />
    </>
  );
}
