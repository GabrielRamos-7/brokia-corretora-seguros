'use client';

// Lista de conversas do usuário (só as próprias), da mais recente para a mais antiga, com
// "Nova conversa", renomear e excluir. Na tela larga fica à esquerda; abaixo de 1024 px, numa
// gaveta aberta pelo cabeçalho da conversa.
import Link from 'next/link';
import { useState } from 'react';
import { CHAT_TITLE_MAX_LENGTH, type ChatSessionResponse } from '@brokia/shared';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { useChatSessions, useDeleteChatSession, useRenameChatSession } from '@/hooks/use-chat';
import { errorMessage } from '@/lib/api-error';
import { cn } from '@/lib/cn';
import { formatRelative } from '@/lib/format';

function RenameDialog({
  session,
  onClose,
}: {
  session: ChatSessionResponse | null;
  onClose: () => void;
}) {
  const rename = useRenameChatSession();
  const [title, setTitle] = useState(session?.title ?? '');
  const trimmed = title.trim();
  const valid = trimmed.length > 0 && trimmed.length <= CHAT_TITLE_MAX_LENGTH;

  const submit = () => {
    if (!session || !valid) return;
    rename.mutate(
      { id: session.id, title: trimmed },
      {
        onSuccess: () => {
          toast.success('Conversa renomeada.');
          onClose();
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  return (
    <Dialog
      open={!!session}
      onClose={() => !rename.isPending && onClose()}
      title="Renomear conversa"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={rename.isPending}>
            Cancelar
          </Button>
          <Button variant="dark" onClick={submit} loading={rename.isPending} disabled={!valid}>
            Salvar
          </Button>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Field label="Título" hint={`Até ${CHAT_TITLE_MAX_LENGTH} caracteres.`}>
          <Input
            value={title}
            maxLength={CHAT_TITLE_MAX_LENGTH}
            onChange={(event) => setTitle(event.target.value)}
            autoFocus
          />
        </Field>
      </form>
    </Dialog>
  );
}

export interface SessionListProps {
  activeId: string | null;
  onNew: () => void;
  /** Depois de navegar (fecha a gaveta no celular). */
  onNavigate?: () => void;
  /** A conversa aberta foi excluída. */
  onDeletedActive: () => void;
  /** Conversa com resposta em andamento (não pode ser excluída agora). */
  busyId?: string | null;
  className?: string;
}

export function SessionList({
  activeId,
  onNew,
  onNavigate,
  onDeletedActive,
  busyId,
  className,
}: SessionListProps) {
  const sessions = useChatSessions();
  const remove = useDeleteChatSession();
  const [renaming, setRenaming] = useState<ChatSessionResponse | null>(null);
  const [deleting, setDeleting] = useState<ChatSessionResponse | null>(null);
  const items = sessions.data?.pages.flatMap((page) => page.data) ?? [];

  const confirmDelete = () => {
    if (!deleting) return;
    const id = deleting.id;
    remove.mutate(id, {
      onSuccess: () => {
        toast.success('Conversa excluída.');
        setDeleting(null);
        if (id === activeId) onDeletedActive();
      },
      onError: (error) => toast.error(errorMessage(error)),
    });
  };

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      <div className="p-3">
        <Button variant="dark" icon="lucide:message-square-plus" className="w-full" onClick={onNew}>
          Nova conversa
        </Button>
      </div>
      <p className="px-5 pt-2 pb-2 text-[10px] font-semibold tracking-widest text-forest-500 uppercase">
        Conversas
      </p>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {sessions.isPending ? (
          <div className="flex flex-col gap-2 p-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex flex-col gap-1.5 rounded-xl p-2">
                <Skeleton className="h-3.5 w-4/5" />
                <Skeleton className="h-2.5 w-1/3" />
              </div>
            ))}
          </div>
        ) : sessions.isError ? (
          <div className="flex flex-col items-start gap-2 p-3 text-sm text-forest-700">
            {errorMessage(sessions.error)}
            <Button variant="ghost" size="sm" onClick={() => sessions.refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : items.length === 0 ? (
          <p className="px-3 py-6 text-sm leading-relaxed text-forest-600">
            Nenhuma conversa ainda. As conversas ficam salvas aqui e só você as vê.
          </p>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {items.map((session) => {
              const active = session.id === activeId;
              return (
                <li key={session.id} className="group/session relative">
                  <Link
                    href={`/chat/${session.id}`}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex flex-col gap-0.5 rounded-xl border py-2.5 pr-18 pl-3 transition-colors',
                      active
                        ? 'border-emerald-500/20 bg-emerald-50 text-forest-950'
                        : 'border-transparent text-forest-800 hover:bg-forest-50',
                    )}
                  >
                    <span className="truncate text-sm font-medium">{session.title}</span>
                    <span className="flex items-center gap-1.5 text-[11px] text-forest-500">
                      {busyId === session.id && (
                        <Icon
                          name="lucide:loader-circle"
                          size={11}
                          className="animate-spin text-emerald-600"
                        />
                      )}
                      {formatRelative(session.lastMessageAt)}
                    </span>
                  </Link>
                  <div className="absolute top-1/2 right-2 flex -translate-y-1/2 gap-0.5 opacity-0 transition-opacity group-focus-within/session:opacity-100 group-hover/session:opacity-100 [@media(hover:none)]:opacity-100">
                    <button
                      type="button"
                      onClick={() => setRenaming(session)}
                      aria-label={`Renomear "${session.title}"`}
                      className="flex size-8 items-center justify-center rounded-lg text-forest-600 transition-colors hover:bg-white hover:text-forest-950"
                    >
                      <Icon name="lucide:pencil" size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(session)}
                      disabled={busyId === session.id}
                      aria-label={`Excluir "${session.title}"`}
                      className="flex size-8 items-center justify-center rounded-lg text-forest-600 transition-colors hover:bg-white hover:text-danger-700 disabled:opacity-40"
                    >
                      <Icon name="lucide:trash-2" size={14} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {sessions.hasNextPage && (
          <div className="p-2">
            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              loading={sessions.isFetchingNextPage}
              onClick={() => sessions.fetchNextPage()}
            >
              Carregar mais
            </Button>
          </div>
        )}
      </div>

      {renaming && (
        <RenameDialog key={renaming.id} session={renaming} onClose={() => setRenaming(null)} />
      )}
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        title="Excluir conversa?"
        description={
          deleting ? `"${deleting.title}" e todas as mensagens serão apagadas.` : undefined
        }
        confirmLabel="Excluir"
        tone="danger"
        loading={remove.isPending}
      />
    </div>
  );
}
